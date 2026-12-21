export type InstallmentTerm = 24 | 36

export const INSTALLMENT_TERMS: readonly InstallmentTerm[] = [24, 36]
export const DEFAULT_PRINCIPAL_KRW = 10_000_000
export const DEFAULT_ANNUAL_INTEREST_RATE = 10.5
export const MAX_PRINCIPAL_KRW = 1_000_000_000_000
export const MAX_ANNUAL_INTEREST_RATE = 100

export interface InstallmentResult {
  termMonths: InstallmentTerm
  monthlyPaymentExact: number
  totalInterestExact: number
  monthlyPaymentRounded: number
  totalInterestRounded: number
}

const KRW_INT_FORMATTER = new Intl.NumberFormat('vi-VN')

/**
 * Định dạng số nguyên KRW với dấu phân cách hàng nghìn (vd: 5.500.000).
 */
export function formatKrwDigits(value: number): string {
  if (!Number.isFinite(value) || value < 0) return ''
  return KRW_INT_FORMATTER.format(Math.round(value))
}

/**
 * Trích xuất chuỗi số nguyên dương từ input định dạng hàng nghìn.
 */
export function parseKrwInput(raw: string): { valid: boolean; amount: number | null; formatted: string; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { valid: false, amount: null, formatted: '', error: 'Vui lòng nhập số tiền trả góp.' }
  }
  if (trimmed.includes('-')) {
    return { valid: false, amount: null, formatted: raw, error: 'Số tiền trả góp không được âm.' }
  }
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) {
    return { valid: false, amount: null, formatted: '', error: 'Vui lòng nhập số tiền trả góp hợp lệ.' }
  }
  const amount = Number(digits)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { valid: false, amount: null, formatted: digits === '0' ? '0' : '', error: 'Số tiền trả góp phải lớn hơn 0 ₩.' }
  }
  if (amount > MAX_PRINCIPAL_KRW) {
    return {
      valid: false,
      amount: null,
      formatted: formatKrwDigits(MAX_PRINCIPAL_KRW),
      error: 'Số tiền vượt quá giới hạn tính toán.',
    }
  }
  return {
    valid: true,
    amount,
    formatted: formatKrwDigits(amount),
  }
}

/**
 * Kiểm tra và chuẩn hóa lãi suất %/năm (cho phép 0% hoặc số thập phân, chặn âm).
 */
export function parseInterestRateInput(raw: string): { valid: boolean; rate: number | null; error?: string } {
  const normalized = raw.trim().replace(',', '.')
  if (!normalized) {
    return { valid: false, rate: null, error: 'Vui lòng nhập lãi suất (%/năm).' }
  }
  if (normalized.startsWith('-')) {
    return { valid: false, rate: null, error: 'Lãi suất không được âm.' }
  }
  if (!/^\d+(?:\.\d*)?$/.test(normalized)) {
    return { valid: false, rate: null, error: 'Vui lòng nhập lãi suất hợp lệ (vd: 10.5).' }
  }
  const rate = Number(normalized)
  if (!Number.isFinite(rate) || rate < 0) {
    return { valid: false, rate: null, error: 'Lãi suất không được âm.' }
  }
  if (rate > MAX_ANNUAL_INTEREST_RATE) {
    return { valid: false, rate: null, error: `Lãi suất tối đa ${MAX_ANNUAL_INTEREST_RATE}%/năm.` }
  }
  return { valid: true, rate }
}

/**
 * Công thức trả góp đều gốc & lãi hàng tháng theo dư nợ giảm dần (원리금균등상환):
 *   r = annualRatePercent / 100 / 12
 *   A = P * r / (1 - (1 + r)^(-n))   (nếu r = 0 thì A = P / n)
 *   Tổng lãi = A * n - P
 * Giữ nguyên giá trị thực khi tính Tổng lãi, chỉ làm tròn đến won khi hiển thị.
 */
export function calculateEqualPrincipalInterest(
  principalKrw: number,
  annualRatePercent: number,
  termMonths: InstallmentTerm,
): InstallmentResult | null {
  if (!Number.isFinite(principalKrw) || principalKrw <= 0) return null
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0) return null
  if (termMonths !== 24 && termMonths !== 36) return null

  let monthlyPaymentExact: number
  if (annualRatePercent === 0) {
    monthlyPaymentExact = principalKrw / termMonths
  } else {
    const r = annualRatePercent / 100 / 12
    const denom = 1 - Math.pow(1 + r, -termMonths)
    if (!Number.isFinite(denom) || denom <= 0) return null
    monthlyPaymentExact = (principalKrw * r) / denom
  }

  const totalInterestExact = Math.max(0, monthlyPaymentExact * termMonths - principalKrw)

  return {
    termMonths,
    monthlyPaymentExact,
    totalInterestExact,
    monthlyPaymentRounded: Math.round(monthlyPaymentExact),
    totalInterestRounded: Math.round(totalInterestExact),
  }
}
