(() => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const visible = el => el instanceof HTMLElement && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const normalize = text => String(text || '').replace(/[\s\u200b]+/g, ' ').trim();
  const launcherNames = /^(what['’]s on your mind|bạn đang nghĩ gì|무슨 생각을 하고 계신가요|무슨 생각을 하고 있나요)(?:[?,.!\s].*)?$/i;
  const photoNames = /^(photo\/video|photo\/video(s)?|photos?\/videos?|ảnh\/video|ảnh\/video(s)?|사진\/동영상)$/i;
  async function ask(command, payload = {}) {
    const response = await chrome.runtime.sendMessage({ channel: 'facebook', command, payload });
    if (!response?.ok) throw new Error(response?.error || 'Tiện ích không phản hồi.');
    return response;
  }
  async function waitFor(find, timeout = 7000) {
    const end = Date.now() + timeout;
    do {
      const found = find();
      if (found) return found;
      await sleep(200);
    } while (Date.now() < end);
    return null;
  }
  function editor() {
    // Only touch a single writable editor inside a visible dialog, never a feed comment or Messenger.
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter(visible);
    const candidates = dialogs.flatMap(dialog => [...dialog.querySelectorAll('[contenteditable="true"][role="textbox"], [contenteditable="true"][data-lexical-editor="true"]')]
      .filter(el => visible(el) && !el.closest('[aria-hidden="true"]'))
      .map(el => ({ dialog, el })));
    const unique = candidates.filter((x, i) => candidates.findIndex(y => y.el === x.el) === i);
    // Only accept a composer with an image upload control or a create-post dialog label.
    const verified = unique.filter(({ dialog }) => {
      const labels = [dialog.getAttribute('aria-label'), ...[...dialog.querySelectorAll('h1,h2,h3,[role="heading"]')].map(el => el.textContent)].filter(Boolean);
      return labels.some(label => /^(create post|tạo bài viết|게시물 만들기|게시글 작성)$/i.test(normalize(label))) ||
        [...dialog.querySelectorAll('input[type="file"],[role="button"],button')].some(el => el.matches('input[type="file"]') || photoNames.test(normalize(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent)));
    });
    return verified.length === 1 ? verified[0] : null;
  }
  function launcher() {
    const buttons = [...document.querySelectorAll('main [role="button"], [role="main"] [role="button"], main button, [role="main"] button')]
      .filter(el => visible(el) && launcherNames.test(normalize(el.getAttribute('aria-label') || el.textContent)));
    // Do not click a button if the page has ambiguous matches.
    return buttons.length === 1 ? buttons[0] : null;
  }
  function fileInput(dialog, count) {
    const inputs = [...dialog.querySelectorAll('input[type="file"]')].filter(input => {
      if (input.disabled || input.getAttribute('aria-disabled') === 'true' || (count > 1 && !input.multiple)) return false;
      return /image\/|\.jpg|\.jpeg|\.png/i.test(input.accept || '');
    });
    return inputs.length === 1 ? inputs[0] : null;
  }
  function photoButton(dialog) {
    const buttons = [...dialog.querySelectorAll('[role="button"],button')].filter(el =>
      visible(el) && photoNames.test(normalize(el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent)));
    return buttons.length === 1 ? buttons[0] : null;
  }
  async function start() {
    let draft;
    try { ({ draft } = await ask('get')); } catch { return; }
    if (!draft) return; // Ordinary Facebook tabs are unchanged.
    const host = document.createElement('div');
    host.id = 'vtauto-facebook-assistant';
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = ':host{all:initial}section{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(345px,calc(100vw - 32px));box-sizing:border-box;background:white;border:1px solid #dbe2e9;border-radius:12px;box-shadow:0 8px 32px #13233b33;padding:14px;color:#13233b;font:14px/1.45 Arial,sans-serif}header{display:flex;justify-content:space-between;align-items:center;gap:10px;font-weight:bold}p{margin:8px 0 12px;white-space:pre-line}div{display:flex;gap:6px;flex-wrap:wrap}button{font:inherit;color:#13233b;background:white;border:1px solid #c9d7e1;border-radius:7px;padding:7px 9px;cursor:pointer}button.primary{background:#13233b;color:#fff;border-color:#13233b}button:disabled{opacity:.5;cursor:default}';
    const section = document.createElement('section');
    const header = document.createElement('header');
    header.textContent = 'VT AUTO · Soạn bài Facebook';
    const close = document.createElement('button');
    close.textContent = 'Đóng'; header.append(close);
    const status = document.createElement('p');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const actions = document.createElement('div');
    const retry = document.createElement('button');
    retry.className = 'primary'; retry.textContent = 'Điền bài / thử lại';
    const copy = document.createElement('button'); copy.textContent = 'Sao chép chữ';
    const manual = document.createElement('button'); manual.textContent = 'Tải từng ảnh';
    actions.append(retry, copy, manual);
    section.append(header, status, actions); root.append(style, section); document.documentElement.append(host);
    let busy = false;
    let cancelled = false;
    let attempted = draft.photoAttempted;
    const update = message => { status.textContent = message; };
    close.onclick = async () => {
      cancelled = true;
      host.remove();
      await ask('finish', { jobId: draft.id }).catch(() => {});
    };
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(draft.text); update('Đã sao chép nội dung. Bạn có thể dán vào ô soạn bài.'); }
      catch { update('Không thể sao chép. Hãy thử lại khi tab Facebook đang được chọn.'); }
    };
    // Manual file fallback is opt-in. No ZIP and no download by default.
    manual.onclick = async () => {
      if (busy) return;
      busy = true;
      manual.disabled = retry.disabled = true;
      try {
        for (let index = 0; index < draft.count && !cancelled; index++) {
          const image = await ask('image', { jobId: draft.id, index });
          const bytes = Uint8Array.from(atob(image.base64), char => char.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: image.name.endsWith('.png') ? 'image/png' : 'image/jpeg' }));
          const a = document.createElement('a'); a.href = url; a.download = image.name; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        update('Đã yêu cầu tải các ảnh. Nếu Chrome hỏi quyền tải nhiều tệp, hãy cho phép rồi chọn ảnh trong Facebook.');
      } catch (error) { update(error.message); }
      finally { busy = false; manual.disabled = retry.disabled = false; }
    };
    async function fill(auto) {
      if (busy || cancelled) return;
      if (attempted) {
        update('Ảnh đã được gửi vào ô soạn bài. Kiểm tra nội dung và số ảnh trước khi tự bấm Đăng. Không gửi lại để tránh trùng ảnh.');
        return;
      }
      busy = true; retry.disabled = manual.disabled = true;
      try {
        update('Đang tìm ô tạo bài viết…');
        let target = editor();
        if (!target && auto && location.pathname === '/') {
          const startButton = await waitFor(launcher, 8000);
          if (startButton && !cancelled) startButton.click();
        }
        target = target || await waitFor(editor);
        if (cancelled) return;
        if (!target) {
          update('Hãy đăng nhập nếu cần, hoặc mở ô “Tạo bài viết” tại trang cá nhân, hội nhóm hay Fanpage bạn muốn. Sau đó bấm Điền bài / thử lại.');
          return;
        }
        const currentText = normalize(target.el.innerText);
        const expected = normalize(draft.text);
        if (currentText && currentText !== expected) {
          update('Ô soạn bài đã có nội dung khác. Tiện ích không ghi đè. Hãy mở một bài mới, rồi thử lại.');
          return;
        }
        if (!currentText) {
          target.el.focus();
          document.execCommand('insertText', false, draft.text.replace(/\r\n/g, '\n'));
          await sleep(250);
          if (normalize(target.el.innerText) !== expected) {
            update('Facebook chưa nhận đủ nội dung. Hãy kiểm tra ô soạn bài hoặc dùng Sao chép chữ. Tiện ích không tự ghi đè.');
            return;
          }
        }
        // Re-resolve after React re-renders, then restrict the upload to the same composer.
        target = editor();
        if (!target || normalize(target.el.innerText) !== expected) throw new Error('Ô soạn bài đã thay đổi. Hãy mở lại rồi thử.');
        let input = fileInput(target.dialog, draft.count);
        if (!input) {
          const button = photoButton(target.dialog);
          if (button) button.click();
          input = await waitFor(() => {
            const next = editor();
            return next && normalize(next.el.innerText) === expected ? fileInput(next.dialog, draft.count) : null;
          }, 6000);
        }
        if (!input) {
          update('Nội dung đã điền. Hãy bấm Ảnh/video trong ô soạn bài, rồi bấm Điền bài / thử lại.');
          return;
        }
        if (input.files?.length || target.dialog.querySelector('img[src^="blob:"], img[src^="data:image/"]')) {
          update('Ô tải ảnh đã có tệp. Tiện ích không ghi đè. Hãy kiểm tra trước khi đăng.');
          return;
        }
        const transfer = new DataTransfer();
        for (let index = 0; index < draft.count; index++) {
          if (cancelled) return;
          update('Đang chuẩn bị ảnh ' + (index + 1) + '/' + draft.count + '…');
          const image = await ask('image', { jobId: draft.id, index });
          const bytes = Uint8Array.from(atob(image.base64), char => char.charCodeAt(0));
          transfer.items.add(new File([bytes], image.name, { type: image.name.endsWith('.png') ? 'image/png' : 'image/jpeg' }));
        }
        target = editor();
        if (cancelled) return;
        if (!target || normalize(target.el.innerText) !== expected || fileInput(target.dialog, draft.count) !== input || input.files?.length) {
          throw new Error('Ô soạn bài hoặc ảnh đã thay đổi. Không tự chèn ảnh.');
        }
        // Mark before dispatch: after any uncertain upload, never retry automatically.
        await ask('markPhotos', { jobId: draft.id });
        attempted = true;
        if (cancelled) return;
        input.files = transfer.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        update('Đã gửi nội dung và ' + draft.count + ' ảnh vào ô soạn bài. Đợi Facebook xử lý, kiểm tra ảnh và nội dung rồi tự bấm Đăng. Tiện ích không tự đăng.');
      } catch (error) {
        update(error.message || 'Không chuẩn bị được bài. Hãy thử lại.');
      } finally { busy = false; retry.disabled = manual.disabled = false; }
    }
    retry.onclick = () => fill(false);
    if (attempted) update('Ảnh đã được gửi trước đó. Hãy kiểm tra bài hoặc tải từng ảnh nếu cần. Không gửi tự động lần nữa.');
    else await fill(true);
  }
  start().catch(console.error);
})();
