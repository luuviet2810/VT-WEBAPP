import { PRIVACY_NOTICE_VERSION } from '../config/carCatalog'
import type { CarRequestFormState, CarRequestPayload, VisaOptionValue } from '../types/carRequest'
import { parseAndValidateKoreanPhone } from '../utils/phoneKr'

export interface MockSubmissionResult {
  mode: 'demo_mock'
  requestId: string
  payload: CarRequestPayload
}

declare global {
  interface Window {
    __VTAUTO_MOCK_CAR_REQUEST_FAIL__?: boolean
  }
}

export function buildCarRequestPayload(form: CarRequestFormState): CarRequestPayload {
  const { step1, step2 } = form
  const phone = parseAndValidateKoreanPhone(step2.phoneInput)
  const needsCosigner = step2.selectedVisaTile === 'cosigner_request'
  const visaType: VisaOptionValue | null =
    step2.selectedVisaTile && step2.selectedVisaTile !== 'cosigner_request'
      ? step2.selectedVisaTile
      : null

  return {
    seats: step1.seats,
    brands: step1.brands,
    otherBrand: step1.brands.includes('other') ? step1.otherBrand.trim() || null : null,
    models: step1.models,
    otherModel: step1.models.includes('other') ? step1.otherModel.trim() || null : null,
    budgetMinKrw: Math.round(step1.budgetMinKrw),
    budgetMaxKrw: Math.round(step1.budgetMaxKrw),
    fuels: step1.fuels,
    paymentMethod: step1.paymentMethod,
    downPaymentKrw:
      step1.paymentMethod === 'downpayment_installment' && step1.downPaymentKrw !== null
        ? Math.round(step1.downPaymentKrw)
        : null,
    otherNotes: step1.otherNotes.trim() || null,
    fullName: step2.fullName.trim(),
    visaType,
    otherVisa: visaType === 'other' ? step2.otherVisa.trim() || null : null,
    needsCosigner,
    phoneRaw: step2.phoneInput.trim(),
    phoneNormalized: phone.normalized,
    consentAccepted: step2.consentAccepted,
    privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    submittedAt: new Date().toISOString(),
  }
}

export function isDemoPrototypeHost(): boolean {
  if (import.meta.env.DEV) return true
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '::1'
}

/**
 * Giai đoạn 1 (Frontend Prototype):
 * Chỉ mô phỏng gửi yêu cầu trên môi trường dev/localhost — cách ly hoàn toàn khỏi production,
 * tuyệt đối KHÔNG cho phép giả lập thành công trên domain production thật.
 */
export async function submitCarRequestMock(
  form: CarRequestFormState,
  options?: { simulateError?: boolean; delayMs?: number },
): Promise<MockSubmissionResult> {
  if (!isDemoPrototypeHost()) {
    throw new Error(
      'Tính năng gửi yêu cầu tìm xe đang hoàn thiện kết nối máy chủ. Quý khách vui lòng liên hệ trực tiếp qua SĐT hoặc nút Liên hệ góc dưới.',
    )
  }

  const delayMs = options?.delayMs ?? 600
  await new Promise((resolve) => setTimeout(resolve, delayMs))

  const shouldFail =
    Boolean(options?.simulateError) ||
    (typeof window !== 'undefined' && Boolean(window.__VTAUTO_MOCK_CAR_REQUEST_FAIL__))

  if (shouldFail) {
    throw new Error('Không thể kết nối máy chủ thử nghiệm. Vui lòng thử lại.')
  }

  const payload = buildCarRequestPayload(form)
  const requestId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `demo-${crypto.randomUUID()}`
      : `demo-${Date.now()}`

  return {
    mode: 'demo_mock',
    requestId,
    payload,
  }
}
