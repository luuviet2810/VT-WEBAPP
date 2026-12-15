import { getApiBaseUrl } from '../../services/api.client'
import type { CarRequestFormState } from '../types/carRequest'
import { buildCarRequestPayload, isDemoPrototypeHost, submitCarRequestMock } from './carRequestMockService'

export interface CarRequestSubmitResult {
  mode: 'live_api' | 'demo_mock'
  requestId: string
  requestCode?: string
  deduplicated?: boolean
}

export class CarRequestSubmitError extends Error {
  public statusCode?: number
  public errorCode?: string

  constructor(message: string, statusCode?: number, errorCode?: string) {
    super(message)
    this.name = 'CarRequestSubmitError'
    this.statusCode = statusCode
    this.errorCode = errorCode
  }
}

declare global {
  interface Window {
    __VTAUTO_CAR_REQUEST_MOCK_MODE__?: boolean
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `vta-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`
}

/**
 * Chỉ kích hoạt chế độ mô phỏng khi chạy trong test suite cô lập ở DEV/localhost.
 * Trên production build (build / build:public) và môi trường thật, LUÔN sử dụng API thật.
 */
export function isCarRequestMockEnabled(): boolean {
  if (import.meta.env.PROD) return false
  if (import.meta.env.VITE_CAR_REQUEST_MOCK === 'true') return isDemoPrototypeHost()
  if (typeof window !== 'undefined' && window.__VTAUTO_CAR_REQUEST_MOCK_MODE__ === true) {
    return isDemoPrototypeHost()
  }
  return false
}

export async function submitCarRequest(
  form: CarRequestFormState,
  options: {
    idempotencyKey: string
    simulateError?: boolean
    siteAttributionToken?: string
  },
): Promise<CarRequestSubmitResult> {
  if (isCarRequestMockEnabled()) {
    const mockRes = await submitCarRequestMock(form, {
      simulateError: options.simulateError,
    })
    return {
      mode: 'demo_mock',
      requestId: mockRes.requestId,
    }
  }

  const baseUrl = getApiBaseUrl()
  const payload = buildCarRequestPayload(form)

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 45000)

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Idempotency-Key': options.idempotencyKey,
  }
  if (options.siteAttributionToken) {
    headers['X-Site-Attribution'] = options.siteAttributionToken
  }

  let response: Response
  try {
    response = await fetch(`${baseUrl}/api/public/vehicle-requests`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ...payload,
        _hp: '',
      }),
      signal: controller.signal,
    })
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new CarRequestSubmitError(
        'Kết nối máy chủ bị quá thời gian. Vui lòng bấm Thử lại để gửi tiếp mà không mất thông tin.',
        408,
        'timeout',
      )
    }
    throw new CarRequestSubmitError(
      'Không thể kết nối máy chủ VT AUTO. Vui lòng kiểm tra mạng và bấm Thử lại.',
      0,
      'network_error',
    )
  } finally {
    clearTimeout(timeoutId)
  }

  let body: any = null
  try {
    body = await response.json()
  } catch {
    body = null
  }

  if (!response.ok || !body?.ok) {
    const serverMsg =
      typeof body?.message === 'string' && body.message.trim()
        ? body.message
        : response.status === 429
          ? 'Bạn vừa gửi nhiều yêu cầu liên tiếp. Vui lòng thử lại sau ít phút.'
          : response.status === 413
            ? 'Nội dung yêu cầu vượt quá dung lượng cho phép.'
            : 'Gửi yêu cầu không thành công. Vui lòng kiểm tra thông tin và thử lại.'

    throw new CarRequestSubmitError(serverMsg, response.status, body?.error)
  }

  return {
    mode: 'live_api',
    requestId: String(body.data?.requestId || ''),
    requestCode: body.data?.requestCode ? String(body.data.requestCode) : undefined,
    deduplicated: Boolean(body.data?.deduplicated),
  }
}
