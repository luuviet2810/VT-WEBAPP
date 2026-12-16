import type {
  CarRequestFormState,
  FuelOptionValue,
  PaymentMethodValue,
  SeatOptionValue,
  VisaTileValue,
} from '../types/carRequest'

export const PRIVACY_NOTICE_VERSION = '2026-12-09-v1'

export interface SeatConfigItem {
  value: SeatOptionValue
  label: string
}

export const SEAT_OPTIONS: SeatConfigItem[] = [
  { value: '4-5', label: '4–5 chỗ' },
  { value: '7', label: '7 chỗ' },
  { value: '9', label: '9 chỗ' },
  { value: '11-12', label: '11–12 chỗ' },
  { value: 'any', label: 'Không quan trọng' },
]

export interface BrandConfigItem {
  id: string
  label: string
  shortLabel?: string
  popular: boolean
  models: string[]
  otherModels?: string[]
}

/**
 * Cấu hình hãng xe và dòng xe dùng chung (Section 8.2, 8.3 & GĐ 1.1 Mục 4).
 * Thứ tự dòng xe giữ nguyên theo danh sách nghiệp vụ VT AUTO (không sắp xếp alphabet).
 */
export const CAR_BRAND_CATALOG: BrandConfigItem[] = [
  {
    id: 'kia',
    label: 'KIA',
    popular: true,
    models: [
      'Carnival',
      'K3',
      'K5',
      'K7',
      'Morning',
      'Sorento',
      'Sportage',
      'Ray',
      'Seltos',
    ],
    otherModels: ['K8', 'K9', 'Niro', 'Mohave'],
  },
  {
    id: 'hyundai',
    label: 'HYUNDAI',
    popular: true,
    models: [
      'Grandeur',
      'Sonata',
      'Santa Fe',
      'Tucson',
      'Avante',
      'Starex',
    ],
    otherModels: ['Accent', 'Palisade', 'Kona', 'Casper', 'Staria', 'Venue'],
  },
  {
    id: 'chevrolet',
    label: 'CHEVROLET',
    popular: true,
    models: ['Cruze', 'Malibu', 'Orlando'],
    otherModels: ['Spark', 'Trax', 'Impala', 'Trailblazer'],
  },
  {
    id: 'samsung_renault',
    label: 'SAMSUNG / RENAULT',
    shortLabel: 'SAMSUNG',
    popular: true,
    models: ['SM3', 'SM5', 'SM6', 'SM7', 'QM3', 'QM5'],
    otherModels: ['QM6', 'XM3'],
  },
  {
    id: 'bmw',
    label: 'BMW',
    popular: true,
    models: ['3 Series', '5 Series', '7 Series', 'X3', 'X5', 'X6'],
    otherModels: ['X1'],
  },
  {
    id: 'genesis',
    label: 'GENESIS',
    popular: true,
    models: ['G70', 'G80', 'G90', 'GV70', 'GV80', 'GV90'],
  },
  {
    id: 'mercedes',
    label: 'MERCEDES-BENZ',
    shortLabel: 'Mercedes',
    popular: false,
    models: ['A-Class', 'C-Class', 'E-Class', 'S-Class', 'GLA', 'GLC', 'GLE'],
  },
  {
    id: 'ssangyong_kgm',
    label: 'SSANGYONG / KGM',
    shortLabel: 'KGM',
    popular: false,
    models: ['Tivoli', 'Korando', 'Rexton', 'Torres', 'Actyon'],
  },
  {
    id: 'audi',
    label: 'AUDI',
    shortLabel: 'Audi',
    popular: false,
    models: ['A4', 'A6', 'A7', 'A8', 'Q3', 'Q5', 'Q7'],
  },
  {
    id: 'volkswagen',
    label: 'VOLKSWAGEN',
    shortLabel: 'Volkswagen',
    popular: false,
    models: ['Golf', 'Jetta', 'Passat', 'Tiguan'],
  },
  {
    id: 'mini',
    label: 'MINI',
    popular: false,
    models: ['Cooper', 'Countryman', 'Clubman'],
  },
  {
    id: 'porsche',
    label: 'PORSCHE',
    shortLabel: 'Porsche',
    popular: false,
    models: ['Cayenne', 'Macan', 'Panamera', 'Taycan', '911', '718'],
  },
]

export const BRAND_BY_ID: Record<string, BrandConfigItem> = Object.fromEntries(
  CAR_BRAND_CATALOG.map((b) => [b.id, b]),
)

export function makeModelKey(brandId: string, modelName: string): string {
  return `${brandId}::${modelName}`
}

export function parseModelKey(key: string): { brandId: string; modelName: string } | null {
  const idx = key.indexOf('::')
  if (idx <= 0) return null
  return { brandId: key.slice(0, idx), modelName: key.slice(idx + 2) }
}

/**
 * Thang ngân sách phi tuyến (KRW):
 * - 0–2 triệu: 10% chiều dài thanh kéo (step 500.000 ₩)
 * - 2–10 triệu: 70% chiều dài thanh kéo (step 500.000 ₩)
 * - 10–20 triệu: 6% chiều dài thanh kéo (step 1.000.000 ₩)
 * - 20–100 triệu: 14% chiều dài thanh kéo (step 10.000.000 ₩)
 */
export const BUDGET_MIN_LIMIT_KRW = 0
export const BUDGET_MAX_LIMIT_KRW = 100_000_000
export const DEFAULT_BUDGET_MIN_KRW = 5_000_000
export const DEFAULT_BUDGET_MAX_KRW = 10_000_000

export const BUDGET_STEPS_KRW: number[] = (() => {
  const values: number[] = []
  for (let v = 0; v <= 10_000_000; v += 500_000) values.push(v)
  for (let v = 11_000_000; v <= 20_000_000; v += 1_000_000) values.push(v)
  for (let v = 30_000_000; v <= 100_000_000; v += 10_000_000) values.push(v)
  return values
})()

export function budgetKrwToPercent(amountKrw: number): number {
  const v = Math.min(Math.max(amountKrw, BUDGET_MIN_LIMIT_KRW), BUDGET_MAX_LIMIT_KRW)
  if (v <= 2_000_000) return (v / 2_000_000) * 10
  if (v <= 10_000_000) return 10 + ((v - 2_000_000) / 8_000_000) * 70
  if (v <= 20_000_000) return 80 + ((v - 10_000_000) / 10_000_000) * 6
  return 86 + ((v - 20_000_000) / 80_000_000) * 14
}

export function percentToBudgetKrw(percent: number): number {
  const p = Math.min(Math.max(percent, 0), 100)
  if (p <= 10) return (p / 10) * 2_000_000
  if (p <= 80) return 2_000_000 + ((p - 10) / 70) * 8_000_000
  if (p <= 86) return 10_000_000 + ((p - 80) / 6) * 10_000_000
  return 20_000_000 + ((p - 86) / 14) * 80_000_000
}

export function findNearestBudgetStepIndex(amountKrw: number): number {
  const clamped = Math.min(Math.max(amountKrw, BUDGET_MIN_LIMIT_KRW), BUDGET_MAX_LIMIT_KRW)
  let bestIdx = 0
  let bestDiff = Infinity
  for (let i = 0; i < BUDGET_STEPS_KRW.length; i++) {
    const diff = Math.abs(BUDGET_STEPS_KRW[i] - clamped)
    if (diff < bestDiff) {
      bestDiff = diff
      bestIdx = i
    }
  }
  return bestIdx
}

export interface BudgetPresetItem {
  label: string
  minKrw: number
  maxKrw: number
}

export const BUDGET_PRESETS: BudgetPresetItem[] = [
  { label: '0–5 triệu', minKrw: 0, maxKrw: 5_000_000 },
  { label: '5–10 triệu', minKrw: 5_000_000, maxKrw: 10_000_000 },
  { label: '10–15 triệu', minKrw: 10_000_000, maxKrw: 15_000_000 },
  { label: '15–20 triệu', minKrw: 15_000_000, maxKrw: 20_000_000 },
  { label: '20–30 triệu', minKrw: 20_000_000, maxKrw: 30_000_000 },
  { label: '30–100 triệu', minKrw: 30_000_000, maxKrw: 100_000_000 },
]

export const KRW_NUMBER_FORMATTER = new Intl.NumberFormat('vi-VN')

/** Hiển thị khoảng ngân sách rõ ràng (vd: "5 – 10 triệu ₩") */
export function formatBudgetRangeDisplay(minKrw: number, maxKrw: number): string {
  const fmtPart = (v: number): string => {
    if (v === 0) return '0'
    if (v % 1_000_000 === 0) return String(v / 1_000_000)
    if (v % 500_000 === 0) return `${(v / 1_000_000).toFixed(1).replace('.', ',')}`
    return KRW_NUMBER_FORMATTER.format(v)
  }
  const minIsMillionOrZero = minKrw === 0 || minKrw % 500_000 === 0
  const maxIsMillionOrZero = maxKrw === 0 || maxKrw % 500_000 === 0
  if (minIsMillionOrZero && maxIsMillionOrZero) {
    return `${fmtPart(minKrw)} – ${fmtPart(maxKrw)} triệu ₩`
  }
  return `${KRW_NUMBER_FORMATTER.format(minKrw)} – ${KRW_NUMBER_FORMATTER.format(maxKrw)} ₩`
}

export interface FuelConfigItem {
  value: FuelOptionValue
  label: string
}

export const FUEL_OPTIONS: FuelConfigItem[] = [
  { value: 'gasoline', label: 'Xăng' },
  { value: 'diesel', label: 'Dầu' },
  { value: 'lpg', label: 'Ga (LPG)' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'electric', label: 'Điện' },
  { value: 'any', label: 'Không quan trọng' },
]

export interface PaymentConfigItem {
  value: PaymentMethodValue
  label: string
}

export const PAYMENT_OPTIONS: PaymentConfigItem[] = [
  { value: 'cash', label: 'Trả thẳng' },
  { value: 'installment', label: 'Trả góp' },
  { value: 'downpayment_installment', label: 'Trả trước + góp' },
]

export interface VisaConfigItem {
  value: VisaTileValue
  label: string
  group: 'top' | 'grid' | 'bottom'
}

export const VISA_OPTIONS: VisaConfigItem[] = [
  { value: 'cosigner_request', label: 'Nhờ người đứng tên hộ', group: 'top' },
  { value: 'D-4', label: 'D-4', group: 'grid' },
  { value: 'D-2', label: 'D-2', group: 'grid' },
  { value: 'D-10', label: 'D-10', group: 'grid' },
  { value: 'E-7', label: 'E-7', group: 'grid' },
  { value: 'E-9', label: 'E-9', group: 'grid' },
  { value: 'E-8', label: 'E-8', group: 'grid' },
  { value: 'E-10', label: 'E-10', group: 'grid' },
  { value: 'H-2', label: 'H-2', group: 'grid' },
  { value: 'F-1', label: 'F-1', group: 'grid' },
  { value: 'F-2', label: 'F-2', group: 'grid' },
  { value: 'F-3', label: 'F-3', group: 'grid' },
  { value: 'F-4', label: 'F-4', group: 'grid' },
  { value: 'F-5', label: 'F-5', group: 'grid' },
  { value: 'F-6', label: 'F-6', group: 'grid' },
  { value: 'G-1', label: 'G-1', group: 'grid' },
  { value: 'KR_CITIZEN', label: 'Quốc tịch', group: 'grid' },
  { value: 'other', label: 'Visa khác', group: 'grid' },
  { value: 'prefer_not_to_say', label: 'Không cung cấp', group: 'grid' },
]

export function createInitialCarRequestState(): CarRequestFormState {
  return {
    step1: {
      seats: null,
      brands: [],
      otherBrand: '',
      models: [],
      otherModel: '',
      budgetMinKrw: DEFAULT_BUDGET_MIN_KRW,
      budgetMaxKrw: DEFAULT_BUDGET_MAX_KRW,
      fuels: [],
      paymentMethod: null,
      downPaymentKrw: null,
      otherNotes: '',
    },
    step2: {
      fullName: '',
      selectedVisaTile: null,
      otherVisa: '',
      phoneInput: '',
      consentAccepted: false,
    },
  }
}

export function isCarRequestDirty(state: CarRequestFormState): boolean {
  const { step1: s1, step2: s2 } = state
  return (
    s1.seats !== null ||
    s1.brands.length > 0 ||
    s1.otherBrand.trim() !== '' ||
    s1.models.length > 0 ||
    s1.otherModel.trim() !== '' ||
    s1.budgetMinKrw !== DEFAULT_BUDGET_MIN_KRW ||
    s1.budgetMaxKrw !== DEFAULT_BUDGET_MAX_KRW ||
    s1.fuels.length > 0 ||
    s1.paymentMethod !== null ||
    s1.downPaymentKrw !== null ||
    s1.otherNotes.trim() !== '' ||
    s2.fullName.trim() !== '' ||
    s2.selectedVisaTile !== null ||
    s2.otherVisa.trim() !== '' ||
    s2.phoneInput.trim() !== '' ||
    s2.consentAccepted
  )
}
