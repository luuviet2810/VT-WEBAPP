(() => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const visible = el => el instanceof HTMLElement && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const normalize = text => String(text || '').replace(/[\s\u200b]+/g, ' ').trim();
  // Facebook localizes and personalizes its home launcher, e.g. "Việt ơi, bạn đang nghĩ gì thế?".
  const launcherNames = /^(?:(?:[^,!?]{1,80}\s+ơi\s*[,，]\s*)?bạn đang nghĩ gì(?:\s+(?:thế|vậy))?[?!.…]*|what['’]s on your mind(?:[,\s]+[^?!]{1,80})?[?!.…]*|(?:무슨 생각을 하고 계신가요|무슨 생각을 하고 있나요)[?!.…]*)$/i;
  const isHome = () => location.pathname === '/' || location.pathname === '/home.php';
  const photoNames = /^(?:(?:add|thêm)\s+)?(?:photos?\s*(?:\/|or|and)\s*videos?|ảnh\s*(?:\/|hoặc|và)\s*video|사진\s*\/\s*동영상)$/i;
  const cleanText = text => String(text || '').replace(/\r\n?/g, '\n').replace(/\u200b/g, '');
  // Comparing each non-empty line catches the old bug where Facebook swallowed every line break.
  const lineText = text => cleanText(text).split('\n').map(normalize).filter(Boolean).join('\n');
  const matchesText = (el, expected) => lineText(el.innerText) === lineText(expected);
  const labelsOf = el => [
    el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('data-tooltip-content'),
    ...((el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(id => document.getElementById(id)?.textContent)),
    ...[...el.querySelectorAll('[aria-label], [title], svg title, [data-tooltip-content]')].flatMap(child =>
      [child.getAttribute('aria-label'), child.getAttribute('title'), child.getAttribute('data-tooltip-content'), child.matches('title') ? child.textContent : '']),
    el.textContent
  ].filter(Boolean);
  const isPhotoButton = el => labelsOf(el).some(label => photoNames.test(normalize(label)));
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
        [...dialog.querySelectorAll('input[type="file"],[role="button"],button')].some(el => el.matches('input[type="file"]') || isPhotoButton(el));
    });
    return verified.length === 1 ? verified[0] : null;
  }
  function launcher() {
    if (!isHome()) return null;
    // The top composer can be outside <main> during a Facebook rollout. Accept only a uniquely
    // matched clickable prompt, not a comment, Messenger textbox, navigation or publishing button.
    const candidates = [...document.querySelectorAll('[role="button"],button,[tabindex="0"]')]
      .filter(el => visible(el) && !el.closest('article,[role="article"],[role="dialog"],nav,aside,[role="navigation"],[contenteditable="true"]')
        && el.getAttribute('aria-disabled') !== 'true' && !el.disabled
        && labelsOf(el).some(label => launcherNames.test(normalize(label))));
    const buttons = candidates.filter(el => !candidates.some(other => other !== el && el.contains(other)));
    if (buttons.length === 1) return buttons[0];
    // Never guess if there are two genuinely distinct matching launchers.
    return null;
  }
  function eligibleInput(input, count) {
    if (input.disabled || input.getAttribute('aria-disabled') === 'true' || (count > 1 && !input.multiple)) return false;
    return /image\/|\.jpg|\.jpeg|\.png|\.webp/i.test(input.accept || '');
  }
  function fileInput(dialog, count, newlyAdded = null) {
    const inside = [...dialog.querySelectorAll('input[type="file"]')].filter(input => eligibleInput(input, count));
    if (inside.length === 1) return inside[0];
    if (inside.length > 1 || !newlyAdded) return null;
    // FB can mount the input in a portal; only accept one created after clicking the composer photo control.
    const candidates = [...document.querySelectorAll('input[type="file"]')]
      .filter(input => !newlyAdded.has(input) && eligibleInput(input, count));
    return candidates.length === 1 ? candidates[0] : null;
  }
  function photoButton(dialog) {
    const matches = [...dialog.querySelectorAll('[role="button"],button')].filter(el => visible(el) && isPhotoButton(el));
    const buttons = matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
    return buttons.length === 1 ? buttons[0] : null;
  }
  function setCaret(el) {
    el.focus();
    if (normalize(el.innerText)) return;
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('p, [data-lexical-text]') || el);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
  async function insertDraftText(target, expected) {
    if (matchesText(target.el, expected)) return true;
    if (normalize(target.el.innerText)) return false;
    // Lexical/Draft.js handle paste as a document insertion, rather than treating newlines as spaces.
    setCaret(target.el);
    const paste = new DataTransfer();
    paste.setData('text/plain', cleanText(expected));
    target.el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: paste, bubbles: true, cancelable: true, composed: true }));
    await sleep(350);
    let current = editor();
    if (!current) return false;
    if (matchesText(current.el, expected)) return true;
    if (normalize(current.el.innerText)) return false;
    // If paste was ignored, insert paragraphs separately so a multiline text command cannot flatten them.
    setCaret(current.el);
    const lines = cleanText(expected).split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (i) document.execCommand('insertParagraph', false, null);
      if (lines[i]) document.execCommand('insertText', false, lines[i]);
    }
    await sleep(350);
    current = editor();
    return Boolean(current && matchesText(current.el, expected));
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
    async function fill() {
      if (busy || cancelled) return;
      busy = true; retry.disabled = manual.disabled = true;
      try {
        update('Đang tìm ô tạo bài viết…');
        let target = editor();
        if (!target && !attempted && isHome()) {
          // First run and manual retry both reacquire the UI; wait for Facebook's delayed hydration.
          const found = await waitFor(() => {
            const current = editor();
            if (current) return { current };
            const button = launcher();
            return button ? { button } : null;
          }, 18000);
          if (cancelled) return;
          if (!found && !editor()) {
            update('Chưa tìm thấy ô đăng bài. Hãy đợi trang tải xong rồi bấm Điền bài / thử lại; tiện ích sẽ tự tìm lại.');
            return;
          }
          if (found?.current) target = found.current;
          else if (found?.button && !editor()) {
            update('Đã tìm thấy ô đăng bài, đang mở…');
            found.button.scrollIntoView?.({ block: 'nearest' });
            found.button.click();
          }
        }
        target = target || await waitFor(editor, 15000);
        if (cancelled) return;
        if (!target) {
          update('Hãy mở ô Tạo bài viết tại nơi bạn muốn đăng rồi bấm Điền bài / thử lại.');
          return;
        }
        const expected = draft.text;
        const canUse = t => t && (!normalize(t.el.innerText) || matchesText(t.el, expected));
        if (!canUse(target)) {
          update('Ô soạn bài đã có nội dung khác hoặc xuống dòng chưa đúng. Không ghi đè: hãy mở một bài mới hoặc dùng Sao chép chữ rồi tự dán.');
          return;
        }
        if (!attempted) {
          // Add photos before inserting the URL, so the automatic link preview does not compete with the photo composer.
          update('Đang tìm nút Ảnh/video…');
          let baseline = null;
          let input = fileInput(target.dialog, draft.count);
          if (!input) {
            const button = photoButton(target.dialog);
            if (button) {
              baseline = new Set(document.querySelectorAll('input[type="file"]'));
              button.click();
            }
            input = await waitFor(() => {
              const next = editor();
              return canUse(next) ? fileInput(next.dialog, draft.count, baseline) : null;
            }, 6500);
          }
          if (!input) {
            update('Chưa nhận diện được ô tải ảnh. Bấm biểu tượng Ảnh/video màu xanh trong ô tạo bài viết, đóng hộp chọn tệp nếu nó hiện, rồi bấm Điền bài / thử lại. Nội dung chưa được dán để tránh xem trước link.');
            return;
          }
          target = editor();
          if (!canUse(target) || input.files?.length || target.dialog.querySelector('img[src^="blob:"], img[src^="data:image/"]')) {
            update('Bài đã có nội dung hoặc ảnh khác. Không chèn thêm để tránh trùng. Hãy mở bài mới.');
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
          if (!canUse(target) || fileInput(target.dialog, draft.count, baseline) !== input || input.files?.length) {
            throw new Error('Ô soạn bài hoặc ảnh đã thay đổi. Không tự chèn ảnh.');
          }
          await ask('markPhotos', { jobId: draft.id });
          attempted = true;
          if (cancelled) return;
          input.files = transfer.files;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          update('Đã đưa ' + draft.count + ' ảnh vào ô tải. Đang đợi Facebook cập nhật…');
          await sleep(1000);
        }
        if (cancelled) return;
        target = await waitFor(editor);
        if (!canUse(target)) {
          update('Ảnh đã được gửi vào ô tải. Không ghi đè nội dung khác; hãy dùng Sao chép chữ nếu cần.');
          return;
        }
        update('Đang dán nội dung có xuống dòng…');
        const textOk = await insertDraftText(target, expected);
        if (!textOk) {
          update('Ảnh đã được gửi vào ô tải, nhưng Facebook chưa giữ đúng bố cục chữ. Bấm Sao chép chữ, chọn nội dung trong ô soạn bài rồi Ctrl+V. Không gửi lại ảnh tự động.');
          return;
        }
        update('Đã dán nội dung đúng các dòng và gửi ' + draft.count + ' ảnh vào ô tải. Đợi Facebook xử lý, kiểm tra đủ ảnh và đối tượng xem rồi tự bấm Đăng.');
      } catch (error) {
        update(error.message || 'Không chuẩn bị được bài. Hãy thử lại.');
      } finally { busy = false; retry.disabled = manual.disabled = false; }
    }
    retry.onclick = () => fill();
    if (attempted) update('Ảnh đã được gửi trước đó. Kiểm tra ảnh; bấm Điền bài / thử lại nếu nội dung còn trống. Không tự gửi ảnh lần nữa.');
    else await fill();
  }
  start().catch(console.error);
})();
