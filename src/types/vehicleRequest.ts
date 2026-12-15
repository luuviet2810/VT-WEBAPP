import type { CarRequestStatus } from '../public/types/carRequest'

export type { CarRequestStatus }

export interface AdminVehicleRequestItem {
  id: string
  requestCode: string
  siteId?: string | null
  siteName?: string
  brandKey?: string | null
  status: CarRequestStatus
  assignedTo: string | null
  assignedToName: string | null
  contactedAt: string | null
  completedAt: string | null
  seatPreference: string | null
  preferredBrands: string[]
  preferredModels: string[]
  customBrand: string | null
  customModel: string | null
  budgetMinKrw: number
  budgetMaxKrw: number
  fuelPreferences: string[]
  paymentMethod: 'cash' | 'installment' | 'downpayment_installment' | null
  downPaymentKrw: number | null
  customerNote: string | null
  customerName: string
  phoneRaw: string
  phoneNormalized: string
  phoneFormatted: string
  visaType: string | null
  customVisa: string | null
  needsCosigner: boolean
  consentGiven: boolean
  consentAt: string
  privacyPolicyVersion: string
  createdAt: string
  updatedAt: string
}

export interface VehicleRequestLogItem {
  id: string
  requestId: string
  actorUserId: string | null
  actorName: string
  action: 'created' | 'status_change' | 'assign_change' | 'note'
  fromStatus: CarRequestStatus | null
  toStatus: CarRequestStatus | null
  fromAssignedTo: string | null
  toAssignedTo: string | null
  fromAssignedToName: string | null
  toAssignedToName: string | null
  note: string | null
  createdAt: string
}

export interface VehicleRequestStats {
  newCount: number
  processingCount: number
  searchingCount: number
  wonCount: number
  cancelledCount: number
  totalCount: number
}

export interface VehicleRequestListResponse {
  items: AdminVehicleRequestItem[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface VehicleRequestDetailResponse {
  request: AdminVehicleRequestItem
  logs: VehicleRequestLogItem[]
}

export interface MatchedVehicleItem {
  id: string
  plate: string
  brand: string | null
  model: string
  year: number | null
  fuelType: string | null
  mileage: string | null
  color: string | null
  sellPrice: number | null
  isPublic: boolean
  isComingSoon: boolean
  matchCategory: 'exact' | 'matched_pending_seats' | 'near'
  score: number
  matchReasons: string[]
  mismatchReasons: string[]
}

export interface VehicleRequestMatchesResponse {
  requestId: string
  requestCode: string
  seatPreference: string | null
  seatVerificationRequired: boolean
  seatVerificationNote: string | null
  totalAvailableChecked: number
  matchedVehicles: MatchedVehicleItem[]
  nearMatchedVehicles: MatchedVehicleItem[]
}
