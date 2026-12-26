// Isolated world: only pass the explicit draft protocol, never read app auth or storage.
const requestType = 'vtauto-facebook-request-v1';
const responseType = 'vtauto-facebook-response-v1';
const commands = new Set(['ping', 'begin', 'photo', 'open', 'cancel']);
window.addEventListener('message', async (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const data = event.data;
  if (data?.type !== requestType || typeof data.requestId !== 'string' || !commands.has(data.command)) return;
  try {
    const result = await chrome.runtime.sendMessage({ channel: 'admin', command: data.command, payload: data.payload });
    window.postMessage({ type: responseType, requestId: data.requestId, ...result }, location.origin);
  } catch {
    window.postMessage({ type: responseType, requestId: data.requestId, ok: false, error: 'Tiện ích đã ngắt kết nối. Tải lại trang Admin.' }, location.origin);
  }
});
