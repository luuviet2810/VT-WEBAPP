import { EXTERIOR_SPOTS } from '../types'
import type { CheckSheet, Task, Vehicle } from '../types'
import { getInputChecksheetMissingFields } from './inputChecksheetCompletion'

export const PREPARATION_KEYS = ['documents', 'input', 'engineWash', 'polish', 'songNung', 'photos'] as const
export const PREPARATION_COUNT = PREPARATION_KEYS.length
export type PreparationKey = typeof PREPARATION_KEYS[number]
export type PreparationStatus = 'done' | 'not_needed' | 'pending'
export interface PreparationStep {
  key: PreparationKey
  status: PreparationStatus
  detail: string
}
export interface VehiclePreparation {
  vehicle: Vehicle
  steps: PreparationStep[]
  completed: number
  missing: number
  missingInputFields: string[]
  pendingTasks: Task[]
}

function normalizedTitle(title: string) {
  return title.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim()
}

export function isPreparationTask(task: Task, key: PreparationKey) {
  const title = normalizedTitle(task.title)
  if (/\bkhong can\b/.test(title)) return false
  if (key === 'engineWash') return task.ruleId === 'in_engine_wash' || /^rua may\b/.test(title)
  if (key === 'input') return /^kiem tra dau vao\b/.test(title)
  if (key === 'songNung') return ['song_nung_needed', 'song_nung_draft'].includes(task.ruleId ?? '') || /^(?:(?:di|can in|in|can di|lam|can lam) )?song nung\b/.test(title)
  if (key === 'polish') {
    return ['in_polish', 'polish', 'polish_needed', 'in_polish_needed'].includes(task.ruleId ?? '') || /\bdanh bong\b/.test(title)
  }
  if (key === 'documents') return /\bchup anh giay to\b/.test(title)
  // Do not confuse check-sheet spot photos, undercarriage or paperwork with car photos.
  return /\bchup anh xe\b/.test(title) || /^chup anh(?:\s*[-–:]?\s*\d+)?$/.test(title)
}

function mediaStep(key: 'documents' | 'photos', media: string[], tasks: Task[]): PreparationStep {
  const related = tasks.filter(t => isPreparationTask(t, key))
  if (related.some(t => t.status !== 'done')) return { key, status: 'pending', detail: 'Còn nhiệm vụ chụp ảnh' }
  if (media.some(url => typeof url === 'string' && url.trim().length > 0)) return { key, status: 'done', detail: 'Đã có ảnh lưu trên xe' }
  if (related.some(t => t.status === 'done')) return { key, status: 'done', detail: 'Nhiệm vụ chụp ảnh đã hoàn thành' }
  return { key, status: 'pending', detail: 'Chưa có ảnh' }
}

export function getVehiclePreparation(vehicle: Vehicle, input: CheckSheet | undefined, tasks: Task[]): VehiclePreparation {
  const missingInputFields = getInputChecksheetMissingFields(input)
  const songNungTasks = tasks.filter(t => isPreparationTask(t, 'songNung'))
  const songNungPending = songNungTasks.some(t => t.status !== 'done')
  const songNung: PreparationStep = {
    key: 'songNung',
    status: input?.songNungResultStatus === 'printed' && !songNungPending ? 'done' : 'pending',
    detail: songNungPending ? 'Còn nhiệm vụ Song Nưng' : input?.songNungResultStatus === 'printed' ? 'Đã in Song Nưng' : input?.songNungResultStatus === 'draft' ? 'Đã có bản nháp, cần in bản chính' : 'Chưa có kết quả Song Nưng',
  }
  const washPendingTask = tasks.some(t => isPreparationTask(t, 'engineWash') && t.status !== 'done')
  const wash = input?.needsEngineWash === 'no'
    ? { status: 'not_needed' as const, detail: 'Không cần rửa máy' }
    : input?.engineWashStatus === 'washed' && !washPendingTask
      ? { status: 'done' as const, detail: 'Đã rửa máy' }
      : { status: 'pending' as const, detail: input?.needsEngineWash === 'yes'
          ? input.engineWashLocation === 'couple' ? 'Rửa ở 2 vợ chồng' : input.engineWashLocation === 'upstairs' ? 'Rửa trên kia' : 'Chưa chọn nơi rửa'
          : 'Chưa xác định có cần rửa' }

  const polishTasks = tasks.filter(t => isPreparationTask(t, 'polish'))
  const conditions = EXTERIOR_SPOTS.map(([key]) => input?.exterior?.[key]?.condition)
  const exteriorKnown = conditions.every(c => c !== undefined && ['good', 'polish', 'dent', 'discolor', 'touchup'].includes(c))
  let polish: PreparationStep = { key: 'polish', status: 'pending', detail: 'Chưa xác định có cần đánh bóng' }
  if (polishTasks.some(t => t.status !== 'done')) {
    polish = { key: 'polish', status: 'pending', detail: 'Còn nhiệm vụ đánh bóng' }
  } else if (polishTasks.some(t => t.status === 'done')) {
    polish = { key: 'polish', status: 'done', detail: 'Nhiệm vụ đánh bóng đã hoàn thành' }
  } else if (conditions.includes('polish')) {
    polish = { key: 'polish', status: 'pending', detail: 'Phiếu đầu vào cần đánh bóng' }
  } else if (exteriorKnown) {
    polish = { key: 'polish', status: 'not_needed', detail: 'Không có hạng mục cần đánh bóng' }
  }

  const steps: PreparationStep[] = [
    mediaStep('documents', vehicle.documents ?? [], tasks),
    { key: 'input', status: missingInputFields.length === 0 ? 'done' : 'pending', detail: missingInputFields.length === 0 ? 'Đã hoàn thành phiếu đầu vào' : 'Còn thiếu: ' + missingInputFields.join(', ') },
    { key: 'engineWash', ...wash },
    polish,
    songNung,
    mediaStep('photos', vehicle.images ?? [], tasks),
  ]
  const completed = steps.filter(step => step.status !== 'pending').length
  return { vehicle, steps, completed, missing: steps.length - completed, missingInputFields, pendingTasks: tasks.filter(t => t.status !== 'done') }
}

/** Latest input sheet only. Do not infer completion from the order or current yard position. */
export function buildVehiclePreparation(vehicles: Vehicle[], sheets: CheckSheet[], tasks: Task[]): VehiclePreparation[] {
  const latest = new Map<string, CheckSheet>()
  for (const sheet of sheets) {
    if (sheet.type !== 'in') continue
    const previous = latest.get(sheet.vehicleId)
    if (!previous || sheet.createdAt > previous.createdAt) latest.set(sheet.vehicleId, sheet)
  }
  const byVehicle = new Map<string, Task[]>()
  for (const task of tasks) {
    if (!task.vehicleId) continue
    const group = byVehicle.get(task.vehicleId) ?? []
    group.push(task)
    byVehicle.set(task.vehicleId, group)
  }
  return vehicles.map(v => getVehiclePreparation(v, latest.get(v.id), byVehicle.get(v.id) ?? []))
}

const comparePlate = (a: VehiclePreparation, b: VehiclePreparation) =>
  a.vehicle.plate.localeCompare(b.vehicle.plate, 'vi', { numeric: true }) || a.vehicle.id.localeCompare(b.vehicle.id)

export function sortPreparationWorkflow(rows: VehiclePreparation[]): VehiclePreparation[] {
  return [...rows].sort((a, b) => b.missing - a.missing || comparePlate(a, b))
}
export function getDashboardPreparation(rows: VehiclePreparation[]): VehiclePreparation[] {
  return rows.filter(row => row.vehicle.status !== 'sold' && !row.vehicle.isComingSoon && row.missing > 0)
    .sort((a, b) => b.missing - a.missing || b.vehicle.createdAt.localeCompare(a.vehicle.createdAt) || comparePlate(a, b))
    .slice(0, 3)
}
