/** Formatters riêng cho Public Web (không dùng formatCurrency 'đ' của Admin). */

export const PUBLIC_FUEL_LABELS: Record<string, string> = {
  'Xăng': 'Xăng', 'xăng': 'Xăng', gasoline: 'Xăng',
  'Dầu': 'Dầu', 'dầu': 'Dầu', diesel: 'Dầu',
  'Ga': 'Ga', 'ga': 'Ga', lpg: 'Ga',
  'Hybrid': 'Hybrid', hybrid: 'Hybrid', hev: 'Hybrid', phev: 'Hybrid', 'xăng/điện': 'Hybrid', 'xăng điện': 'Hybrid', 'xăng lai điện': 'Hybrid', '하이브리드': 'Hybrid',
  'Điện': 'Điện', 'điện': 'Điện', electric: 'Điện',
}

/**
 * Format giá Public Web — DÙNG CHUNG toàn bộ public components
 * (Home card, Banner, Vehicle Detail, Pre-Web card).
 *   3800000 -> "3.800.000 ₩"   (Intl vi-VN: dấu chấm ngăn nghìn, ₩ ở cuối)
 *   0/null  -> "Liên hệ"
 * Không dùng dạng rút gọn M/K.
 */
const KRW_FORMATTER = new Intl.NumberFormat('vi-VN')

export function formatKRW(price?: number | null): string {
  if (price == null || price <= 0) return 'Liên hệ'
  return `${KRW_FORMATTER.format(price)} ₩`
}

export interface PublicPriceInput {
  sellPrice?: number | null
  isComingSoon?: boolean
  isPublic?: boolean
}

export function hasPublicSellPrice(v: PublicPriceInput): boolean {
  if (v.isComingSoon || v.isPublic === false) return false
  return typeof v.sellPrice === 'number' && Number.isFinite(v.sellPrice) && v.sellPrice > 0
}

export function formatPublicVehiclePrice(v: PublicPriceInput): string {
  if (!hasPublicSellPrice(v)) return 'Liên hệ'
  return formatKRW(v.sellPrice)
}

export function fuelLabel(fuelType?: string | null): string | null {
  if (!fuelType) return null
  const trimmed = fuelType.trim()
  return PUBLIC_FUEL_LABELS[trimmed] ?? PUBLIC_FUEL_LABELS[trimmed.toLowerCase()] ?? trimmed
}

/** mileage lưu dạng chuỗi "13" (vạn km) → "13 vạn km" */
export function mileageLabel(mileage?: string | null): string | null {
  if (!mileage) return null
  return `${mileage} vạn km`
}

export function formatDay(dateStr: string | Date): string {
  return new Date(dateStr).toLocaleDateString('vi-VN')
}
