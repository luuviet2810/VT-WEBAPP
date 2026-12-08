/**
 * Types cho Customer Car Request & Welcome Popup (Giai đoạn 1 + nền tảng CRM Giai đoạn 2–3).
 */

export type SeatOptionValue = '4-5' | '7' | '9' | '11-12' | 'any'

export type FuelOptionValue = 'gasoline' | 'diesel' | 'lpg' | 'hybrid' | 'electric' | 'any'

export type PaymentMethodValue = 'cash' | 'installment' | 'downpayment_installment'

export type VisaOptionValue =
  | 'D-4'
  | 'D-2'
  | 'D-10'
  | 'E-7'
  | 'E-9'
  | 'E-8'
  | 'E-10'
  | 'H-2'
  | 'F-1'
  | 'F-2'
  | 'F-3'
  | 'F-4'
  | 'F-5'
  | 'F-6'
  | 'G-1'
  | 'KR_CITIZEN'
  | 'other'
  | 'prefer_not_to_say'

export type VisaTileValue = 'cosigner_request' | VisaOptionValue

export type CarRequestStatus =
  | 'new'
  | 'contacted'
  | 'searching'
  | 'suggested'
  | 'won'
  | 'cancelled'

export interface CarRequestStep1State {
  seats: SeatOptionValue | null
  brands: string[] // brand ids or ['any'] | may contain 'other'
  otherBrand: string
  models: string[] // 'brandId::ModelName' | ['any'] | may contain 'other'
  otherModel: string
  budgetMinKrw: number
  budgetMaxKrw: number
  fuels: FuelOptionValue[] // empty or ['any'] or subset of fuels
  paymentMethod: PaymentMethodValue | null
  downPaymentKrw: number | null
  otherNotes: string
}

export interface CarRequestStep2State {
  fullName: string
  selectedVisaTile: VisaTileValue | null
  otherVisa: string
  phoneInput: string
  consentAccepted: boolean
}

export interface CarRequestFormState {
  step1: CarRequestStep1State
  step2: CarRequestStep2State
}

/**
 * Payload chuẩn để gửi về backend (Giai đoạn 2/3) — tách riêng nhu cầu đứng tên hộ
 * khỏi visaType, lưu ngân sách dạng số nguyên KRW và SĐT đã chuẩn hóa.
 */
export interface CarRequestPayload {
  seats: SeatOptionValue | null
  brands: string[]
  otherBrand: string | null
  models: string[]
  otherModel: string | null
  budgetMinKrw: number
  budgetMaxKrw: number
  fuels: FuelOptionValue[]
  paymentMethod: PaymentMethodValue | null
  downPaymentKrw: number | null
  otherNotes: string | null
  fullName: string
  visaType: VisaOptionValue | null
  otherVisa: string | null
  needsCosigner: boolean
  phoneRaw: string
  phoneNormalized: string
  consentAccepted: boolean
  privacyNoticeVersion: string
  submittedAt: string
}

export interface WelcomePopupConfig {
  enabled: boolean
  delayMs: number
  cooldownHours: number
  storageKey: string
}
