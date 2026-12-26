const TTL = 15 * 60_000;
const MAX_PHOTOS = 100;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_JOB_BYTES = 250 * 1024 * 1024;
const allowedAdmin = new Set(['https://admin-vtauto.vercel.app', 'http://localhost:5173', 'http://127.0.0.1:5173']);
let database;
function db() {
  if (!database) database = new Promise((resolve, reject) => {
    const r = indexedDB.open('vtauto-facebook-drafts', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('jobs', { keyPath: 'id' });
      r.result.createObjectStore('photos', { keyPath: 'key' }).createIndex('jobId', 'jobId');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return database;
}
const req = r => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
async function tx(stores, mode, fn) {
  const d = await db();
  const t = d.transaction(stores, mode);
  const completed = new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onabort = t.onerror = () => reject(t.error || new Error('Không lưu được bản nháp.'));
  });
  // Attach the rejection handler immediately, then wait for the transaction result.
  completed.catch(() => {});
  try {
    const result = await fn(t);
    await completed;
    return result;
  } catch (error) {
    try { t.abort(); } catch { /* transaction may already be closed */ }
    throw error;
  }
}
async function getJob(id) {
  return tx(['jobs'], 'readonly', t => req(t.objectStore('jobs').get(id)));
}
async function deleteJob(id) {
  return tx(['jobs', 'photos'], 'readwrite', async t => {
    const photos = t.objectStore('photos');
    const keys = await req(photos.index('jobId').getAllKeys(id));
    for (const key of keys) photos.delete(key);
    t.objectStore('jobs').delete(id);
  });
}
async function cleanup() {
  const jobs = await tx(['jobs'], 'readonly', t => req(t.objectStore('jobs').getAll()));
  for (const job of jobs) if (job.expires <= Date.now()) await deleteJob(job.id);
}
chrome.alarms.create('expire-drafts', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'expire-drafts') cleanup().catch(console.error); });
chrome.tabs.onRemoved.addListener(tabId => {
  tx(['jobs'], 'readonly', t => req(t.objectStore('jobs').getAll()))
    .then(jobs => Promise.all(jobs.filter(j => j.tabId === tabId || (j.owner === tabId && j.status === 'upload')).map(j => deleteJob(j.id))))
    .catch(console.error);
});
function origin(sender) {
  try { return new URL(sender.url).origin; } catch { return ''; }
}
function requireJob(job, tabId, fromFacebook) {
  if (!job || job.expires <= Date.now() || (fromFacebook ? job.tabId : job.owner) !== tabId) {
    throw new Error('Bản nháp không tồn tại hoặc đã hết hạn.');
  }
  return job;
}
function decodePhoto(photo) {
  if (typeof photo.base64 !== 'string' || photo.base64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4
    || !/^\d{2,3}\.(jpg|png)$/.test(photo.name)) throw new Error('Ảnh không hợp lệ hoặc vượt quá 20 MB.');
  const raw = atob(photo.base64);
  const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b);
  const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if ((!png && !jpg) || (png !== photo.name.endsWith('.png')) || bytes.length > MAX_IMAGE_BYTES) {
    throw new Error('Ảnh không đúng JPEG/PNG.');
  }
  return bytes.length;
}
async function admin(command, p, tabId) {
  if (command === 'ping') return { version: chrome.runtime.getManifest().version };
  if (command === 'begin') {
    if (typeof p?.text !== 'string' || !p.text.trim() || p.text.length > 30000
      || !Number.isInteger(p.count) || p.count < 1 || p.count > MAX_PHOTOS) throw new Error('Nội dung/số lượng ảnh không hợp lệ.');
    await cleanup();
    const id = crypto.randomUUID();
    await tx(['jobs'], 'readwrite', t => req(t.objectStore('jobs').add({
      id, owner: tabId, tabId: null, text: p.text, count: p.count, received: 0, bytes: 0,
      expires: Date.now() + TTL, status: 'upload', photoAttempted: false
    })));
    return { jobId: id };
  }
  const job = requireJob(await getJob(p?.jobId), tabId, false);
  if (command === 'cancel') {
    if (job.status === 'upload') await deleteJob(job.id);
    return {};
  }
  if (command === 'photo') {
    const length = decodePhoto(p);
    await tx(['jobs', 'photos'], 'readwrite', async t => {
      const jobs = t.objectStore('jobs');
      const current = requireJob(await req(jobs.get(job.id)), tabId, false);
      if (current.status !== 'upload' || p.index !== current.received || p.index >= current.count
        || current.bytes + length > MAX_JOB_BYTES) throw new Error('Ảnh không đúng thứ tự hoặc vượt giới hạn 250 MB.');
      t.objectStore('photos').add({ key: current.id + ':' + p.index, jobId: current.id, index: p.index, name: p.name, base64: p.base64 });
      jobs.put({ ...current, bytes: current.bytes + length, received: current.received + 1, expires: Date.now() + TTL });
    });
    return {};
  }
  if (command === 'open') {
    // Reserve before creating the tab, to ensure a double click cannot create duplicate drafts.
    await tx(['jobs'], 'readwrite', async t => {
      const jobs = t.objectStore('jobs');
      const current = requireJob(await req(jobs.get(job.id)), tabId, false);
      if (current.status !== 'upload' || current.received !== current.count) throw new Error('Chưa nhận đủ ảnh hoặc bản nháp đã mở.');
      jobs.put({ ...current, status: 'opening' });
    });
    let tab;
    try {
      tab = await chrome.tabs.create({ url: 'about:blank', active: true });
      await tx(['jobs'], 'readwrite', async t => {
        const jobs = t.objectStore('jobs');
        const current = await req(jobs.get(job.id));
        if (!current || current.status !== 'opening') throw new Error('Bản nháp đã bị hủy.');
        jobs.put({ ...current, tabId: tab.id, status: 'ready', expires: Date.now() + TTL });
      });
      // Only this tab is allowed to retrieve the draft.
      await chrome.tabs.update(tab.id, { url: 'https://www.facebook.com/' });
      return {};
    } catch (error) {
      if (tab?.id) await chrome.tabs.remove(tab.id).catch(() => {});
      await deleteJob(job.id);
      throw error;
    }
  }
  throw new Error('Lệnh không được hỗ trợ.');
}
async function facebook(command, p, tabId) {
  if (command === 'get') {
    const jobs = await tx(['jobs'], 'readonly', t => req(t.objectStore('jobs').getAll()));
    const job = jobs.find(j => j.tabId === tabId && j.status === 'ready' && j.expires > Date.now());
    return { draft: job ? { id: job.id, text: job.text, count: job.count, photoAttempted: job.photoAttempted } : null };
  }
  const job = requireJob(await getJob(p?.jobId), tabId, true);
  if (job.status !== 'ready') throw new Error('Bản nháp chưa sẵn sàng.');
  if (command === 'image') {
    if (!Number.isInteger(p.index) || p.index < 0 || p.index >= job.count) throw new Error('Ảnh không tồn tại.');
    const photo = await tx(['photos'], 'readonly', t => req(t.objectStore('photos').get(job.id + ':' + p.index)));
    if (!photo) throw new Error('Ảnh đã hết hạn.');
    return { name: photo.name, base64: photo.base64 };
  }
  if (command === 'markPhotos') {
    await tx(['jobs'], 'readwrite', async t => {
      const jobs = t.objectStore('jobs');
      const current = requireJob(await req(jobs.get(job.id)), tabId, true);
      if (current.photoAttempted) throw new Error('Đã gửi ảnh vào Facebook. Kiểm tra trước khi tiếp tục.');
      jobs.put({ ...current, photoAttempted: true });
    });
    return {};
  }
  if (command === 'finish') {
    await deleteJob(job.id);
    return {};
  }
  throw new Error('Lệnh không được hỗ trợ.');
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const tabId = sender.tab?.id;
  const from = origin(sender);
  if (sender.frameId !== 0 || tabId == null) return;
  let work;
  if (message?.channel === 'admin' && allowedAdmin.has(from)) work = admin(message.command, message.payload, tabId);
  else if (message?.channel === 'facebook' && from === 'https://www.facebook.com') work = facebook(message.command, message.payload, tabId);
  else return;
  work.then(result => reply({ ok: true, ...result })).catch(error => reply({ ok: false, error: error.message || 'Không thể chuẩn bị bài.' }));
  return true;
});
