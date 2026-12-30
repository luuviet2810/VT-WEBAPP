import type { CheckSheet, Task, Vehicle } from '../types'
import { getVehiclePreparation, isPreparationTask } from './vehiclePreparation'
import type { PreparationKey } from './vehiclePreparation'

export const PREPARATION_TASK_TITLES = {
  documents: 'Chụp ảnh giấy tờ',
  input: 'Kiểm tra đầu vào',
  engineWash: 'Rửa máy',
  polish: 'Đánh bóng',
  songNung: 'Song Nưng final',
  photos: 'Chụp ảnh xe',
} satisfies Record<PreparationKey, string>

interface Actions {
  getTasks: () => Promise<Task[]>
  getInput: () => Promise<CheckSheet | undefined>
  ensureInput: () => Promise<CheckSheet>
  markWashed: (sheet: CheckSheet) => Promise<void>
  markSongNungPrinted: (sheet: CheckSheet) => Promise<void>
  finishTask: (task: Task) => Promise<boolean>
  createDoneTask: (key: PreparationKey) => Promise<Task>
}

/** Complete only the selected stage, using existing tasks/checksheet as the persisted evidence. */
export async function completePreparationStep(vehicle: Vehicle, key: PreparationKey, actions: Actions): Promise<void> {
  if (vehicle.status === 'sold' || vehicle.isComingSoon) throw new Error('Xe không còn trong quy trình chuẩn bị.')
  let [tasks, input] = await Promise.all([actions.getTasks(), actions.getInput()])
  if (key === 'input' && getVehiclePreparation(vehicle, input, tasks).missingInputFields.length > 0) {
    throw new Error('Phiếu đầu vào còn thiếu thông tin. Vui lòng hoàn thành phiếu.')
  }
  const before = getVehiclePreparation(vehicle, input, tasks).steps.find(s => s.key === key)
  if (before?.status !== 'pending') return

  if (key === 'engineWash') {
    const sheet = input ?? await actions.ensureInput()
    // Never turn a deliberate "Không cần rửa" into a new wash request.
    if (sheet.needsEngineWash === 'no') return
    await actions.markWashed(sheet)
    // The server closes the canonical engine wash task in the same transaction.
    tasks = await actions.getTasks()
  } else if (key === 'songNung') {
    const sheet = input ?? await actions.ensureInput()
    await actions.markSongNungPrinted(sheet)
    // Existing checksheet API reconciles both Song Nưng rules when printed.
    tasks = await actions.getTasks()
  }

  const related = tasks.filter(t => t.vehicleId === vehicle.id && isPreparationTask(t, key))
  for (const task of related.filter(t => t.status !== 'done')) {
    if (!(await actions.finishTask(task))) throw new Error('Không thể hoàn thành nhiệm vụ. Vui lòng thử lại.')
  }
  // No duplicate record if a corresponding task already exists.
  if (related.length === 0) {
    const created = await actions.createDoneTask(key)
    if (created.status !== 'done' && !(await actions.finishTask(created))) {
      throw new Error('Không thể hoàn thành nhiệm vụ. Vui lòng thử lại.')
    }
  }
}
