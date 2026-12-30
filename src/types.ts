export type VehicleStatus = 'available' | 'deposited' | 'sold'

export interface Vehicle {
  id: string
  plate: string // 4 số cuối biển số
  model: string // Dòng xe
  brand?: string // Hãng xe (Hyundai, Kia, ...) — dùng cho Public Web
  year?: number
  fuelType?: 'Xăng' | 'Dầu' | 'Ga' | 'Hybrid' | 'Điện'
  displacement?: string
  mileage?: string
  color?: string
  costPrice?: number
  sellPrice?: number
  status: VehicleStatus
  positionId?: string | null
  assigneeId?: string | null
  note?: string
  images: string[]
  /** Maps original image URL → thumbnail URL (if available) */
  thumbnails?: Record<string, string>
  documents: string[]
  createdAt: string
  updatedAt: string
  soldDate?: string
  yardPosition?: string
  imagesDeletedAt?: string
  songNungExpiryDate?: string | null
  registrationExpiryDate?: string | null
  /** "Hiển thị trên website" — Admin toggle for the future Public Web.
   *  OFF only hides the vehicle publicly; Admin data is untouched. */
  isPublic?: boolean
  /** "Xe sắp về" — Xe chuẩn bị về Hàn Quốc, hiển thị trong section XE SẮP VỀ */
  isComingSoon?: boolean
  /** Thứ tự hiển thị riêng trên Public Web (NULL = cuối danh sách).
   *  Độc lập với created_at/updated_at/vị trí bãi. */
  publicSortOrder?: number | null
  /** Internal manual confirmation of a published Facebook post. */
  facebookPosted?: boolean
  /** Selected equipment — array of vehicle_option_defs.key. NULL/undefined
   *  for vehicles that have no options chosen (no fake data). */
  options?: string[]
  optionsChecked?: boolean | null
}

/** Master catalog row for vehicle equipment options ("Option xe").
 *  Stored in table vehicle_option_defs — single source of truth for
 *  both Admin UI and the future Public Web. */
export interface VehicleOptionDef {
  id: string
  groupKey: string
  groupLabel: string
  key: string
  label: string
  sortOrder: number
}

export interface Position {
  id: string
  name: string
  order: number
}

export interface MoveLog {
  id: string
  vehicleId: string
  fromPositionId: string | null
  toPositionId: string
  employeeId: string | null
  createdAt: string
}

export type TimelineItemType =
  | 'vehicle_created'
  | 'check_sheet_created'
  | 'task_generated'
  | 'task_status_changed'
  | 'move_log'
  | 'vehicle_status_changed'
  | 'vehicle_workflow_changed'
  | 'custom'

export interface TimelineItem {
  id: string
  time: string
  type: TimelineItemType
  title: string
  description: string
  user?: string
  userId?: string | null
  vehicleId?: string
  checkSheetId?: string
  taskId?: string
  moveLogId?: string
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskStatus = 'todo' | 'doing' | 'done'
export type TaskSource = 'rule_engine' | 'manual'

export interface TaskChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface TaskActivityLogEntry {
  id: string
  taskId: string
  action: string
  employeeId: string | null
  createdAt: string
}

export interface Task {
  id: string
  title: string
  description?: string
  checklist: TaskChecklistItem[]
  priority: TaskPriority
  status: TaskStatus
  assigneeId?: string | null
  vehicleId?: string | null
  dueDate?: string | null
  dueTime?: string | null
  ruleId?: string | null
  source?: TaskSource
  deferred?: boolean
  /** User deliberately moved this task out of the sold-vehicle Kanban column. */
  soldHandled?: boolean
  /** Snapshots preserve display after the linked vehicle is deleted. */
  vehicleModelSnapshot?: string | null
  vehiclePlateSnapshot?: string | null
  createdAt: string
}

export interface Employee {
  id: string
  name: string
  phone?: string
  isAdmin: boolean
  disabled: boolean
}

export interface AttendanceEntry {
  id: string
  employeeId: string
  date: string
  checkIn?: string | null
  checkOut?: string | null
  note?: string
}

export interface Settings {
  workStartHour: string
  workEndHour: string
  workHoursPerDay: number
  gpsRadiusMeters: number
  overtimeMultiplier: number
  nightOvertimeMultiplier: number
  latePenalty30Min: boolean
  companyName: string
  companyPhone: string
}

export interface Notification {
  id: string
  type: NotificationType
  title: string
  body: string
  read: boolean
  createdAt: string
  data?: {
    vehicleId?: string
    vehicleModel?: string
    plateNumber?: string
    employeeName?: string
    taskId?: string
    taskName?: string
    locationName?: string
    imageCount?: number
    checksheetId?: string
    tab?: string
  }
}

export type FuelLevel = 'empty' | 'quarter' | 'half' | 'full'

export type ScreenState = 'normal' | 'android' | 'broken'
export type CameraState = 'ok' | 'blurry' | 'broken'
export type HipassState = 'mirror' | 'device' | 'none'
export type SensorState = 'ok' | 'broken' | 'none'
export type DashcamState = 'good' | 'maybe' | 'none'
export type FuelType = 'Xăng' | 'Dầu' | 'Ga' | 'Hybrid' | 'Điện'

export type InteriorCondition = 'good' | 'dirty' | 'torn'
export type ExteriorCondition = 'good' | 'polish' | 'dent' | 'discolor' | 'touchup'

export interface ConditionEntry<T extends string> {
  condition: T
  note?: string
}

export interface InteriorCheck {
  driverSeat: ConditionEntry<InteriorCondition>
  passengerSeat: ConditionEntry<InteriorCondition>
  rearSeat: ConditionEntry<InteriorCondition>
}

export const EXTERIOR_SPOTS = [
  ['frontBumper', 'Cản trước'],
  ['rearBumper', 'Cản sau'],
  ['leftFender', 'Càng A trái'],
  ['rightFender', 'Càng A phải'],
  ['driverDoor', 'Cửa lái'],
  ['passengerDoor', 'Cửa phụ'],
  ['rearLeftDoor', 'Cửa sau trái'],
  ['rearRightDoor', 'Cửa sau phải'],
] as const

export type ExteriorSpotKey = (typeof EXTERIOR_SPOTS)[number][0]

export type ExteriorCheck = Record<ExteriorSpotKey, ConditionEntry<ExteriorCondition>>

// Check out items - 12 items from the paper form
export type CheckOutStatus = 'ok' | 'error' | 'none'
/** Input-only equipment status. `not_checked` is distinct from legacy `none`. */
export type InputEquipmentStatus = CheckOutStatus | 'not_checked'

export interface CheckOutItem {
  status: CheckOutStatus
  detail?: string
}

// Còn Song nưng: con | can_repair
export type ConSeongnyeongStatus = 'con' | 'can_repair'

// Dầu máy: replacing | good | empty
export type DauMayStatus = 'replacing' | 'good' | 'empty'

// Nước làm mát: replacing | good | empty
export type NuocLamMatStatus = 'replacing' | 'good' | 'empty'

// Điều hòa: good | need_gas | not_checked
export type DieuHoaStatus = 'good' | 'need_gas' | 'not_checked'

// Sưởi ghế: good | broken | none
export type SuoiGheStatus = 'good' | 'broken' | 'none'

// Bơm lốp chưa?: ok (OK/Bình thường) | not_yet (Chưa — lỗi)
export type TireInflatedStatus = 'ok' | 'not_yet'

// Kiểm tra lọc gió trong: clean | replaced | dirty | not_checked
export type CabinAirFilterStatus = 'clean' | 'replaced' | 'dirty' | 'not_checked'

// Kiểm tra dầu máy: sufficient | between_marks | needs_topup | not_checked
export type EngineOilLevelStatus = 'sufficient' | 'between_marks' | 'needs_topup' | 'not_checked'

// Kiểm tra lọc gió dầu máy: clean | dirty | not_checked
export type EngineAirFilterStatus = 'clean' | 'dirty' | 'not_checked'

export interface ConSeongnyeongItem {
  status: ConSeongnyeongStatus
}

export interface DauMayItem {
  status: DauMayStatus
}

export interface NuocLamMatItem {
  status: NuocLamMatStatus
}

export interface DieuHoaItem {
  status: DieuHoaStatus
}

export interface SuoiGheItem {
  status: SuoiGheStatus
}

export type TireCondition = 'good' | 'worn' | 'badd' // Còn ngon | Hơi mòn | Mòn lắm

export interface CheckOutCheck {
  conSeongnyeong: ConSeongnyeongItem        // Còn Song nưng không?
  dauMay: DauMayItem                       // Dầu máy
  nuocLamMat: NuocLamMatItem               // Nước làm mát
  camHanhTrinh: CheckOutItem               // Cam hành trình
  manHinhBluetooth: CheckOutItem          // Màn hình, Bluetooth
  cameraLui: CheckOutItem                  // Camera lùi
  denPhaCot: CheckOutItem                  // Đèn (Pha, Cốt, Cảnh báo, Phanh)
  motorGuongNutBam: CheckOutItem           // Motor Gương, Nút bấm (Cụp mở, chỉnh điện)
  dieuHoa: DieuHoaItem                      // Điều hòa
  suoiGhe: SuoiGheItem                     // Sưởi ghế
  cuaSo: CheckOutItem                      // Cửa sổ (Tất cả các cửa)
  gheChinhDien: CheckOutItem               // Ghế chỉnh điện
  tinhTrangLop: CheckOutItem               // Tình trạng lốp
}

export interface CheckSheet {
  id: string
  vehicleId: string
  type: 'in' | 'out'
  checkerId?: string | null
  checkDate: string
  fuelLevel: FuelLevel
  screen: ScreenState
  rearCamera: CameraState
  hipass: HipassState
  rearSensor: SensorState
  dashcam: DashcamState
  interior: InteriorCheck
  exterior: ExteriorCheck
  exteriorPhotos?: Partial<Record<ExteriorSpotKey, string[]>>
  // Đầu vào - các field riêng cho input
  inputDieuHoa?: DieuHoaItem
  inputSuoiGhe?: SuoiGheItem
  inputTireState?: CheckOutItem
  inputTireInflated?: TireInflatedStatus
  cabinAirFilter?: CabinAirFilterStatus
  engineOilLevel?: EngineOilLevelStatus
  engineAirFilter?: EngineAirFilterStatus
  // 4 hạng mục thiết bị đầu vào: OK | Lỗi | legacy Không có | Chưa check
  inputDenPhaCot?: InputEquipmentStatus
  inputMotorGuongNutBam?: InputEquipmentStatus
  inputCuaSo?: InputEquipmentStatus
  inputGheChinhDien?: InputEquipmentStatus
  inputAcquySOH?: number
  inputAcquySOC?: number
  acquySOH?: number
  acquySOC?: number
  // Đầu ra - kiểm tra theo checklist 12 hạng mục
  outCheck?: CheckOutCheck
  outNotes?: string
  outTireState?: CheckOutItem
  outputTireInflated?: TireInflatedStatus
  outKeyType?: 'smartkey' | 'mechanical' | 'both'
  outSmartkeyStatus?: 'one' | 'two' | 'damaged'
  // Ghi chú đầu vào
  inputNotes?: string
  // Song nưng result + key info
  songNungResultStatus?: 'draft' | 'printed' | 'none'
  songNungLocation?: 'big_lot' | 'near_dirt_lot' | null
  needsEngineWash?: 'yes' | 'no' | null
  engineWashStatus?: 'not_washed' | 'washed' | null
  engineWashLocation?: 'couple' | 'upstairs' | null
  needsWindowTint?: 'yes' | 'no' | null
  keyType?: 'smartkey' | 'mechanical' | 'both'
  smartkeyStatus?: 'one' | 'two' | 'damaged'
  // Kiểm tra gầm
  undercarriageStatus?: 'ok' | 'slightly_rusty' | 'very_rusty'
  createdAt: string
}

// ====== AUTH TYPES ======

export type UserRole = 'admin' | 'staff' | 'partner'
export type UserStatus = 'pending' | 'approved' | 'rejected' | 'disabled'

export interface User {
  id: string
  fullName: string
  email: string
  passwordHash: string
  role: UserRole
  status: UserStatus
  passkeyEnabled: boolean
  avatar?: string
  phone?: string
  disabled?: boolean
  createdAt: string
  updatedAt: string
}

// Task template types
export type TaskTemplateType =
  | 'general_inspection'
  | 'oil_change'
  | 'interior_cleaning'
  | 'exterior_detailing'
  | 'paint_repair'
  | 'full_service'
  | 'custom'

export interface TaskTemplate {
  id: string
  name: string
  description: string
  type: TaskTemplateType
  estimatedDurationMinutes: number
  defaultAssigneeId: string | null
  isFavorite: boolean
  usageCount: number
  createdAt: string
  updatedAt: string
  tasks: TaskTemplateTask[]
}

export interface TaskTemplateTask {
  id: string
  title: string
  description?: string
  checklist: { id: string; text: string; done: boolean }[]
  priority: TaskPriority
  assigneeId?: string | null
  dueDate?: string | null
  dueTime?: string | null
}

// Vehicle workflow status
export type VehicleWorkflowStatus = 'new' | 'input' | 'working' | 'final_check' | 'ready' | 'sold'

export interface Passkey {
  id: string
  userId: string
  credentialId: string
  publicKey: string
  counter: number
  deviceName: string
  createdAt: string
}

export interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
}

// Notification types
export type NotificationType =
  | 'task_created'
  | 'task_done'
  | 'vehicle_added'
  | 'vehicle_deleted'
  | 'vehicle_status'
  | 'attendance_edited'
  | 'system'
  | 'success'
  | 'user_registered'
  | 'user_approved'
  | 'user_rejected'
  | 'error'
  | 'checksheet_in'
  | 'checksheet_out'
