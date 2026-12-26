type AssistantCommand = 'ping' | 'begin' | 'photo' | 'open' | 'cancel'
interface AssistantResponse { ok: boolean; jobId?: string; version?: string; error?: string }

/** Only public post content and image bytes are passed to the installed Chrome extension. */
export function facebookAssistantRequest(command: AssistantCommand, payload: Record<string, unknown>, timeout = 30_000): Promise<AssistantResponse> {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID()
    const clean = () => {
      clearTimeout(timer)
      window.removeEventListener('message', receive)
    }
    const receive = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin
        || event.data?.type !== 'vtauto-facebook-response-v1' || event.data.requestId !== requestId) return
      clean()
      if (event.data.ok) resolve(event.data as AssistantResponse)
      else reject(new Error(event.data.error || 'Tiện ích Facebook không phản hồi.'))
    }
    const timer = setTimeout(() => {
      clean()
      reject(new Error(command === 'ping'
        ? 'Chưa thấy tiện ích VT AUTO Facebook Assistant. Cài tiện ích Chrome và tải lại trang.'
        : 'Tiện ích chuẩn bị bài quá lâu. Vui lòng thử lại.'))
    }, timeout)
    window.addEventListener('message', receive)
    window.postMessage({ type: 'vtauto-facebook-request-v1', requestId, command, payload }, window.location.origin)
  })
}

/** Chrome messages are JSON; encode one image at a time, avoiding giant spread calls. */
export function encodeFacebookPhoto(bytes: Uint8Array): string {
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)))
  return btoa(chunks.join(''))
}
