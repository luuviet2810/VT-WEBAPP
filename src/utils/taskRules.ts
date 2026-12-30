/**
 * Task Generation Rules Engine
 *
 * Given a CheckSheet, evaluates all rules and returns GeneratedTask[].
 * Each rule checks a specific condition on the checksheet and returns
 * a task to create if the condition is met.
 */

import type { CheckSheet } from '../types'

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskStatus = 'todo' | 'doing' | 'done'

export interface GeneratedTask {
  id: string
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  deferred: boolean
  vehicleId: string
  checklist: { id: string; text: string; done: boolean }[]
  ruleId: string
  source: 'rule_engine'
  createdAt: string
}

export interface RuleContext {
  sheet: CheckSheet
  vehiclePlate: string
}

export interface Rule {
  id: string
  title: string
  description: string
  priority: TaskPriority
  deferred?: boolean
  evaluate(ctx: RuleContext): boolean
  /** Dynamic title override — e.g. "Bọc lại 3 ghế" instead of static "Bọc lại ghế" */
  generateTitle?(ctx: RuleContext): string
  generateDescription?(ctx: RuleContext): string
}

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

// ====== INTERIOR RULES ======

function countDirtySeats(ctx: RuleContext): number {
  const { interior } = ctx.sheet
  if (!interior) return 0
  return [interior.driverSeat?.condition, interior.passengerSeat?.condition, interior.rearSeat?.condition]
    .filter((c) => c === 'dirty').length
}

function countTornSeats(ctx: RuleContext): number {
  const { interior } = ctx.sheet
  if (!interior) return 0
  return [interior.driverSeat?.condition, interior.passengerSeat?.condition, interior.rearSeat?.condition]
    .filter((c) => c === 'torn').length
}

const ruleInteriorDirty: Rule = {
  id: 'in_interior_dirty',
  title: 'Vệ sinh nội thất',
  description: 'Nội thất xe bẩn cần được vệ sinh',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    return countDirtySeats(ctx) > 0
  },
}

const ruleInteriorTorn: Rule = {
  id: 'in_interior_torn',
  title: 'Bọc lại ghế',
  description: 'Ghế xe bị rách cần được bọc lại',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    return countTornSeats(ctx) > 0
  },
  generateTitle(ctx: RuleContext) {
    const n = countTornSeats(ctx)
    return n > 1 ? `Bọc lại ${n} ghế` : 'Bọc lại ghế'
  },
}

// ====== ĐIỀU HÒA RULES ======

const ruleDieuHoaNeedGas: Rule = {
  id: 'in_dieuhoa_need_gas',
  title: 'Đổ ga điều hòa',
  description: 'Điều hòa hết gas cần được nạp ga',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputDieuHoa?.status === 'need_gas'
  },
}

// ====== SƯỞI GHẾ RULES ======

const ruleSuoiGheBroken: Rule = {
  id: 'in_suoi_ghe_broken',
  title: 'Sửa nút sưởi ghế',
  description: 'Nút sưởi ghế bị hỏng cần được sửa',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputSuoiGhe?.status === 'broken'
  },
}

// ====== CAMERA RULES ======

const ruleRearCameraBroken: Rule = {
  id: 'in_rear_camera_broken',
  title: 'Kiểm tra camera lùi',
  description: 'Camera lùi bị hỏng cần được kiểm tra/sửa',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.rearCamera === 'broken'
  },
}

const ruleRearCameraBlurry: Rule = {
  id: 'in_rear_camera_blurry',
  title: 'Thay cam lùi xe',
  description: 'Camera lùi bị mờ cần được thay thế',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.rearCamera === 'blurry'
  },
}

const ruleRearSensorBroken: Rule = {
  id: 'in_rear_sensor_broken',
  title: 'Sửa cảm biến lùi',
  description: 'Cảm biến lùi bị hỏng cần được sửa',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.rearSensor === 'broken'
  },
}

const ruleRearSensorNone: Rule = {
  id: 'in_rear_sensor_none',
  title: 'Lắp cảm biến lùi',
  description: 'Xe chưa có cảm biến lùi cần được lắp đặt',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.rearSensor === 'none'
  },
}

// ====== DASHCAM RULES ======

const ruleDashcamMaybe: Rule = {
  id: 'in_dashcam_maybe',
  title: 'Lắp thẻ nhớ camera hành trình',
  description: 'Camera hành trình cần thẻ nhớ để hoạt động',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.dashcam === 'maybe'
  },
}

const ruleDashcamNone: Rule = {
  id: 'in_dashcam_none',
  title: 'Lắp camera hành trình',
  description: 'Xe chưa có camera hành trình cần được lắp đặt',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.dashcam === 'none'
  },
}

// ====== BATTERY RULES ======

const ruleAcquySOCLow: Rule = {
  id: 'in_battery_soc_low',
  title: 'Sạc ắc quy',
  description: 'SOH hoặc SOC ắc quy đầu vào dưới 50%, cần sạc pin',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    // Missing SOH/SOC = unchecked, never creates a task.
    return ctx.sheet.inputAcquySOH !== undefined &&
      ctx.sheet.inputAcquySOC !== undefined &&
      (ctx.sheet.inputAcquySOH < 50 || ctx.sheet.inputAcquySOC < 50)
  },
}

// ====== TIRE RULES ======

const ruleTireBad: Rule = {
  id: 'in_tire_bad',
  title: 'Kiểm tra lốp',
  description: 'Lốp xe mòn hoặc hỏng cần được kiểm tra',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputTireState?.status === 'none'
  },
}

// ====== BƠM LỐP CHƯA? RULES ======

const ruleInputTireNotInflated: Rule = {
  id: 'in_tire_not_inflated',
  title: 'Bơm lốp',
  description: 'Lốp xe chưa được bơm (kiểm tra đầu vào), cần bơm lốp',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputTireInflated === 'not_yet'
  },
}

// ====== LỌC GIÓ TRONG / DẦU MÁY / LỌC GIÓ DẦU MÁY ======

// Lọc gió trong Bẩn → task "Thay lọc gió trong".
// Done → ruleFieldMap sync silent: dirty → replaced.
const ruleCabinAirFilterDirty: Rule = {
  id: 'in_cabin_air_filter_dirty',
  title: 'Thay lọc gió trong',
  description: 'Lọc gió trong bẩn, cần thay lọc mới',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.cabinAirFilter === 'dirty'
  },
}

// Dầu máy thiếu → task "Thiếu dầu máy" priority cao nhất (high).
// Done → ruleFieldMap sync silent: needs_topup → sufficient.
const ruleEngineOilLow: Rule = {
  id: 'in_engine_oil_low',
  title: 'Thiếu dầu máy',
  description: 'Mức dầu máy thiếu (cần đổ thêm)',
  priority: 'high',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.engineOilLevel === 'needs_topup'
  },
}

// Lọc gió dầu máy: CHỈ lưu kết quả — không tạo task (không có rule).

// ====== 4 HẠNG MỤC THIẾT BỊ ĐẦU VÀO ======
// 'error' → task; 'ok'/'none' → không task.
// Done → ruleFieldMap silent-sync: 'error' → 'ok'.

const ruleInputDenPhaCotError: Rule = {
  id: 'in_den_pha_cot_error',
  title: 'Lỗi đèn (Pha, Cốt, Cảnh báo, Phanh)',
  description: 'Đèn (Pha, Cốt, Cảnh báo, Phanh) báo lỗi cần kiểm tra',
  priority: 'high',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputDenPhaCot === 'error'
  },
}

const ruleInputMotorGuongError: Rule = {
  id: 'in_motor_guong_nut_bam_error',
  title: 'Lỗi Motor Gương, Nút bấm',
  description: 'Motor Gương, Nút bấm báo lỗi cần kiểm tra',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputMotorGuongNutBam === 'error'
  },
}

const ruleInputCuaSoError: Rule = {
  id: 'in_cua_so_error',
  title: 'Lỗi cửa sổ',
  description: 'Cửa sổ báo lỗi cần kiểm tra',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputCuaSo === 'error'
  },
}

const ruleInputGheChinhDienError: Rule = {
  id: 'in_ghe_chinh_dien_error',
  title: 'Lỗi ghế chỉnh điện',
  description: 'Ghế chỉnh điện báo lỗi cần kiểm tra',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.inputGheChinhDien === 'error'
  },
}

// ====== SCREEN RULES ======

const ruleScreenBroken: Rule = {
  id: 'in_screen_broken',
  title: 'Sửa màn hình',
  description: 'Màn hình xe bị hỏng cần được sửa',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.screen === 'broken'
  },
}

// ====== EXTERIOR PAINT RULES ======

function countPaintIssues(ctx: RuleContext): number {
  const { exterior } = ctx.sheet
  if (!exterior) return 0
  return Object.values(exterior).filter((v) => v?.condition === 'dent' || v?.condition === 'discolor').length
}

const rulePaintNeeded: Rule = {
  id: 'in_paint_needed',
  title: 'Cần sơn',
  description: 'Ngoại thất có vết móp hoặc đổi màu cần sơn lại',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return countPaintIssues(ctx) > 0
  },
  generateTitle(ctx: RuleContext) {
    const n = countPaintIssues(ctx)
    return n > 1 ? `Cần sơn ${n} tấm` : 'Cần sơn'
  },
}

// ====== FUEL RULES ======

const ruleFuelEmpty: Rule = {
  id: 'in_fuel_empty',
  title: 'Đổ nhiên liệu',
  description: 'Mức nhiên liệu thấp cần được đổ thêm',
  priority: 'low',
  deferred: true,
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.fuelLevel === 'empty'
  },
}

// ====== SONG NƯNG RULES ======

export function getSongNungDraftTitle(location?: CheckSheet['songNungLocation']): string {
  if (location === 'big_lot') return 'Cần in Song nưng Bãi lớn'
  if (location === 'near_dirt_lot') return 'Cần in Song nưng gần bãi đất'
  return 'Cần in Song nưng – Chưa chọn địa điểm'
}

export function inferSongNungLocationFromTitle(title?: string | null): 'big_lot' | 'near_dirt_lot' | null {
  if (!title) return null
  const lower = title.toLowerCase()
  if (lower.includes('bãi lớn')) return 'big_lot'
  if (lower.includes('gần bãi đất')) return 'near_dirt_lot'
  return null
}

function formatSongNungLocation(loc?: CheckSheet['songNungLocation']): string | null {
  if (loc === 'big_lot') return 'Bãi lớn'
  if (loc === 'near_dirt_lot') return 'Gần bãi đất'
  return null
}

const ruleSongNungNeeded: Rule = {
  id: 'song_nung_needed',
  title: 'Đi song nưng ngay',
  description: 'Song nưng chưa có kết quả, cần đi kiểm định',
  priority: 'high',
  evaluate(ctx: RuleContext) {
    return ctx.sheet.songNungResultStatus === 'none'
  },
  generateTitle(ctx: RuleContext) {
    const loc = formatSongNungLocation(ctx.sheet.songNungLocation)
    return loc ? `Đi Song nưng – ${loc}` : 'Đi song nưng ngay'
  },
  generateDescription(ctx: RuleContext) {
    const loc = formatSongNungLocation(ctx.sheet.songNungLocation)
    return loc ? `Song nưng chưa có kết quả, cần đi kiểm định (${loc})` : 'Song nưng chưa có kết quả, cần đi kiểm định'
  },
}

const ruleSongNungDraft: Rule = {
  id: 'song_nung_draft',
  title: 'Cần in Song nưng',
  description: 'Đã có bản nháp song nưng, cần in bản chính',
  priority: 'high',
  evaluate(ctx: RuleContext) {
    return ctx.sheet.songNungResultStatus === 'draft'
  },
  generateTitle(ctx: RuleContext) {
    return getSongNungDraftTitle(ctx.sheet.songNungLocation)
  },
  generateDescription(ctx: RuleContext) {
    const loc = formatSongNungLocation(ctx.sheet.songNungLocation)
    return loc ? `Đã có bản nháp song nưng tại ${loc}, cần in bản chính` : 'Đã có bản nháp song nưng, cần in bản chính'
  },
}

// ====== RỬA MÁY RULES ======

const ruleEngineWashNeeded: Rule = {
  id: 'in_engine_wash',
  title: 'Rửa máy',
  description: 'Rửa máy theo Checksheet đầu vào',
  priority: 'high',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.needsEngineWash === 'yes' && ctx.sheet.engineWashStatus !== 'washed'
      && (ctx.sheet.engineWashLocation === 'couple' || ctx.sheet.engineWashLocation === 'upstairs')
  },
  generateTitle(ctx: RuleContext) {
    return ctx.sheet.engineWashLocation === 'couple' ? 'Rửa máy – 2 vợ chồng' : 'Rửa máy – Trên kia'
  },
}

const ruleWindowTintNeeded: Rule = {
  id: 'in_window_tint',
  title: 'Dán kính',
  description: 'Dán kính theo Checksheet đầu vào',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    return ctx.sheet.type === 'in' && ctx.sheet.needsWindowTint === 'yes'
  },
}

// ====== KIỂM TRA GẦM RULES ======

const ruleUndercarriageVeryRusty: Rule = {
  id: 'in_undercarriage_very_rusty',
  title: 'Xử lý gầm bị gỉ',
  description: 'Gầm xe gỉ nhiều cần được xử lý / thay thế',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    return ctx.sheet.undercarriageStatus === 'very_rusty'
  },
}

// ====== KEY STATUS RULES ======

const ruleSmartkeyDamaged: Rule = {
  id: 'in_smartkey_damaged',
  title: 'Kiểm tra chìa khóa hỏng',
  description: 'Chìa khóa thông minh bị hỏng cần được kiểm tra và thay thế',
  priority: 'medium',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'in') return false
    return ctx.sheet.smartkeyStatus === 'damaged'
  },
}

const ruleOutSmartkeyDamaged: Rule = {
  id: 'out_smartkey_damaged',
  title: 'Kiểm tra chìa khóa hỏng',
  description: 'Chìa khóa đầu ra bị hỏng cần được kiểm tra và thay thế',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outSmartkeyStatus === 'damaged'
  },
}

// ====== ĐẦU RA RULES ======

const ruleOutDauMayEmpty: Rule = {
  id: 'out_dau_may_empty',
  title: 'Bổ sung dầu máy',
  description: 'Dầu máy hết cần được bổ sung',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outCheck?.dauMay?.status === 'empty'
  },
}

const ruleOutNuocLamMatEmpty: Rule = {
  id: 'out_nuoc_lam_mat_empty',
  title: 'Bổ sung nước làm mát',
  description: 'Nước làm mát hết cần được bổ sung',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outCheck?.nuocLamMat?.status === 'empty'
  },
}

const ruleOutDieuHoaNeedGas: Rule = {
  id: 'out_dieuhoa_need_gas',
  title: 'Đổ ga điều hòa',
  description: 'Điều hòa đầu ra hết gas cần được nạp ga',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outCheck?.dieuHoa?.status === 'need_gas'
  },
}

const ruleOutSuoiGheBroken: Rule = {
  id: 'out_suoi_ghe_broken',
  title: 'Sửa nút sưởi ghế',
  description: 'Nút sưởi ghế đầu ra bị hỏng cần được sửa',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outCheck?.suoiGhe?.status === 'broken'
  },
}

const ruleOutConSeongnyeongCanRepair: Rule = {
  id: 'out_con_seongnyeong_can_repair',
  title: 'Song nưng xe',
  description: 'Cần sửa song nưng xe',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outCheck?.conSeongnyeong?.status === 'can_repair'
  },
}

const ruleOutTireBad: Rule = {
  id: 'out_tire_bad',
  title: 'Kiểm tra lốp',
  description: 'Lốp xe đầu ra mòn hoặc hỏng cần được kiểm tra',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    const tire = ctx.sheet.outCheck?.tinhTrangLop
    return tire?.status === 'none' || tire?.status === 'error'
  },
}

const ruleOutputTireNotInflated: Rule = {
  id: 'out_tire_not_inflated',
  title: 'Bơm lốp',
  description: 'Lốp xe chưa được bơm (kiểm tra đầu ra), cần bơm lốp',
  priority: 'low',
  evaluate(ctx: RuleContext) {
    if (ctx.sheet.type !== 'out') return false
    return ctx.sheet.outputTireInflated === 'not_yet'
  },
}

// ====== OUT CHECK GENERIC ITEMS ======

function buildOutCheckGenericRules(): Rule[] {
  const items: { key: keyof NonNullable<CheckSheet['outCheck']>; label: string; priority: TaskPriority }[] = [
    { key: 'camHanhTrinh', label: 'Kiểm tra camera hành trình', priority: 'low' },
    { key: 'manHinhBluetooth', label: 'Kiểm tra màn hình & Bluetooth', priority: 'low' },
    { key: 'cameraLui', label: 'Kiểm tra camera lùi', priority: 'low' },
    { key: 'denPhaCot', label: 'Kiểm tra đèn pha cốt', priority: 'low' },
    { key: 'motorGuongNutBam', label: 'Kiểm tra motor gương & nút bấm', priority: 'low' },
    { key: 'cuaSo', label: 'Kiểm tra cửa sổ', priority: 'low' },
    { key: 'gheChinhDien', label: 'Kiểm tra ghế chỉnh điện', priority: 'low' },
  ]

  return items.map(({ key, label, priority }) => ({
    id: `out_check_${key}`,
    title: label,
    description: `${label} — phát hiện lỗi khi kiểm tra đầu ra`,
    priority,
    evaluate(ctx: RuleContext) {
      if (ctx.sheet.type !== 'out') return false
      return ctx.sheet.outCheck?.[key]?.status === 'error'
    },
  }))
}

const OUT_CHECK_GENERIC_RULES = buildOutCheckGenericRules()

// ====== ALL RULES REGISTRY ======

const ALL_RULES: Rule[] = [
  // Đầu vào
  ruleInteriorDirty,
  ruleInteriorTorn,
  ruleDieuHoaNeedGas,
  ruleSuoiGheBroken,
  ruleRearCameraBroken,
  ruleRearCameraBlurry,
  ruleRearSensorBroken,
  ruleRearSensorNone,
  ruleDashcamMaybe,
  ruleDashcamNone,
  ruleAcquySOCLow,
  ruleTireBad,
  ruleInputTireNotInflated,
  ruleCabinAirFilterDirty,
  ruleEngineOilLow,
  ruleInputDenPhaCotError,
  ruleInputMotorGuongError,
  ruleInputCuaSoError,
  ruleInputGheChinhDienError,
  ruleScreenBroken,
  rulePaintNeeded,
  ruleFuelEmpty,
  // Song nưng
  ruleSongNungNeeded,
  ruleSongNungDraft,
  // Rửa máy
  ruleEngineWashNeeded,
  ruleWindowTintNeeded,
  // Kiểm tra gầm
  ruleUndercarriageVeryRusty,
  // Chìa khóa
  ruleSmartkeyDamaged,
  // Đầu ra
  ruleOutDauMayEmpty,
  ruleOutNuocLamMatEmpty,
  ruleOutDieuHoaNeedGas,
  ruleOutSuoiGheBroken,
  ruleOutConSeongnyeongCanRepair,
  ruleOutTireBad,
  ruleOutputTireNotInflated,
  ruleOutSmartkeyDamaged,
  // Đầu ra generic
  ...OUT_CHECK_GENERIC_RULES,
]

// ====== MAIN EXPORT ======

const RULE_BY_ID = new Map(ALL_RULES.map((r) => [r.id, r]))

export function escalateDepositedClassification(
  priority: TaskPriority,
  deferred: boolean,
): { priority: TaskPriority; deferred: boolean } {
  const nextPriority: TaskPriority =
    priority === 'low' ? 'medium' : priority === 'medium' ? 'high' : priority
  return { priority: nextPriority, deferred: false }
}

export function getRuleClassification(
  ruleId: string,
  options?: { isDeposited?: boolean },
): { priority: TaskPriority; deferred: boolean } {
  const rule = RULE_BY_ID.get(ruleId)
  const basePriority: TaskPriority = rule?.priority ?? 'low'
  const baseDeferred = Boolean(rule?.deferred)
  if (options?.isDeposited) {
    return escalateDepositedClassification(basePriority, baseDeferred)
  }
  return { priority: basePriority, deferred: baseDeferred }
}

export function generateTasks(
  sheet: CheckSheet,
  vehiclePlate: string,
  options?: { isDeposited?: boolean },
): GeneratedTask[] {
  const ctx: RuleContext = { sheet, vehiclePlate }

  const triggered = ALL_RULES.filter((rule) => rule.evaluate(ctx))

  const result = triggered.map((rule) => {
    const classification = getRuleClassification(rule.id, options)
    return {
      id: uid('task'),
      title: rule.generateTitle ? rule.generateTitle(ctx) : rule.title,
      description: rule.generateDescription ? rule.generateDescription(ctx) : rule.description,
      priority: classification.priority,
      status: 'todo' as TaskStatus,
      deferred: classification.deferred,
      vehicleId: sheet.vehicleId,
      checklist: [],
      ruleId: rule.id,
      source: 'rule_engine' as const,
      createdAt: new Date().toISOString(),
    }
  })

  return result
}
