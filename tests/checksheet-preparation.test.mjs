import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getRequiredSongNungLocation as backendLocation,
  syncEngineWashTaskInTx, syncWindowTintTaskInTx, syncPreparationTaskStatus,
  ENGINE_WASH_RULE_ID, WINDOW_TINT_RULE_ID,
} from '../gara-bot-server/src/utils/engineWashSync.ts'
import { syncSongNungTaskInTx } from '../gara-bot-server/src/utils/songNungSync.ts'
import { getRequiredSongNungLocation, getEngineWashAnswer } from '../src/utils/preparationRules.ts'
import { generateTasks } from '../src/utils/taskRules.ts'

const inputs = [
  ['no', null, 'big_lot'],
  ['yes', 'couple', 'big_lot'],
  ['yes', 'upstairs', 'near_dirt_lot'],
  ['yes', null, null],
  [null, null, null],
]
test('Song nưng location mapping matches client and server', () => {
  for (const [wash, location, expected] of inputs) {
    assert.equal(getRequiredSongNungLocation(wash, location) ?? null, expected)
    assert.equal(backendLocation(wash, location), expected)
  }
  assert.equal(getEngineWashAnswer('yes', 'washed'), 'washed')
  assert.equal(getEngineWashAnswer('yes', 'not_washed'), 'yes')
  assert.equal(getEngineWashAnswer('no', null), 'no')
})

function mockDb(sheet, initialTasks = [], status = 'in_stock') {
  const tasks = initialTasks.map(t => ({ ...t }))
  const calls = []
  const tx = { async query(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim()
    calls.push({ q, params })
    if (q.startsWith('SELECT model, plate, status FROM public.vehicles')) return { rows: [{ model: 'SM5', plate: '5506', status }] }
    if (q.startsWith('SELECT * FROM public.tasks')) {
      if (q.includes('rule_id IN')) return { rows: tasks.filter(t => params.slice(1).includes(t.rule_id) && t.status !== 'done') }
      return { rows: tasks.filter(t => t.rule_id === params[1]).sort((a,b) => Number(a.status === 'done') - Number(b.status === 'done')).slice(0,1) }
    }
    if (q.startsWith('INSERT INTO public.tasks')) {
      assert(!tasks.some(t => t.rule_id === params[4]), 'canonical task must not duplicate')
      tasks.push({ id: 'task-' + tasks.length, title: params[0], status: 'todo', rule_id: params[4], vehicle_id: params[3] })
      return { rows: [] }
    }
    if (q.startsWith('UPDATE public.tasks SET title = $1')) {
      if (q.includes('rule_id = $2')) {
        const task = tasks.find(t => t.id === params[5]); task.title = params[0]; task.rule_id = params[1]
      } else {
        const task = tasks.find(t => t.id === params[1]); task.title = params[0]; if (task.status === 'done') task.status = 'todo'
      }
      return { rows: [] }
    }
    if (q.startsWith("UPDATE public.tasks SET status = 'done'")) {
      for (const t of tasks) if (params.slice(1).includes(t.rule_id) && t.status !== 'done') t.status = 'done'
      return { rows: [] }
    }
    if (q.startsWith('DELETE FROM public.tasks')) {
      for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].rule_id === params[1] && tasks[i].status !== 'done') tasks.splice(i, 1)
      return { rows: [] }
    }
    if (q.startsWith('UPDATE public.check_sheets SET engine_wash_status = NULL')) {
      sheet.engine_wash_status = null; sheet.engine_wash_location = null
      return { rows: [{ ...sheet }] }
    }
    if (q.startsWith('UPDATE public.check_sheets SET engine_wash_status = $1')) {
      sheet.engine_wash_status = params[0]; return { rows: [{ ...sheet }] }
    }
    if (q.startsWith('UPDATE public.check_sheets SET needs_window_tint = $1')) {
      sheet.needs_window_tint = params[0]; return { rows: [{ ...sheet }] }
    }
    if (q.startsWith('UPDATE public.check_sheets SET song_nung_location = $1')) {
      sheet.song_nung_location = params[0]; return { rows: [{ ...sheet }] }
    }
    throw new Error('Unmocked SQL: ' + q)
  }}
  return { tx, tasks, calls }
}
const base = { id: 'sheet', type: 'in', vehicle_id: 'vehicle', needs_engine_wash: 'yes', engine_wash_status: 'not_washed' }
test('wash requires location, updates same task on location change, completes and reopens', async () => {
  const sheet = { ...base, engine_wash_location: null }
  const { tx, tasks } = mockDb(sheet)
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks.length, 0)
  sheet.engine_wash_location = 'upstairs'
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks[0].title, 'Rửa máy – Trên kia')
  const id = tasks[0].id
  sheet.engine_wash_location = 'couple'
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks[0].title, 'Rửa máy – 2 vợ chồng')
  assert.equal(tasks[0].id, id)
  assert.equal(tasks.length, 1)
  tasks[0].status = 'done'
  await syncPreparationTaskStatus(tx, tasks[0], 'todo')
  assert.equal(sheet.engine_wash_status, 'washed')
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks[0].status, 'done')
  assert.equal(tasks.length, 1)
  // Reopening after an explicit new request retains canonical id/history.
  sheet.engine_wash_status = 'not_washed'
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks[0].status, 'todo')
  assert.equal(tasks[0].id, id)
  sheet.needs_engine_wash = 'no'
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks.length, 0)
  assert.equal(sheet.engine_wash_location, null)
})
test('manual washed answer closes pending task; no wash preserves completed history', async () => {
  const sheet = { ...base, engine_wash_location: 'upstairs', engine_wash_status: 'washed' }
  const { tx, tasks } = mockDb(sheet, [{ id: 'old', rule_id: ENGINE_WASH_RULE_ID, status: 'doing', vehicle_id: 'vehicle' }])
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks[0].status, 'done')
  sheet.needs_engine_wash = 'no'
  await syncEngineWashTaskInTx(tx, sheet)
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].status, 'done')
})
test('Song nưng draft location follows washer; printed location stays historical', async () => {
  const sheet = { ...base, song_nung_result_status: 'draft', song_nung_location: 'big_lot', engine_wash_location: 'upstairs' }
  const { tx, tasks } = mockDb(sheet, [{ id: 'draft-task', title: 'old', rule_id: 'song_nung_draft', status: 'todo' }])
  const updated = await syncSongNungTaskInTx(tx, sheet)
  assert.equal(updated.song_nung_location, 'near_dirt_lot')
  assert.equal(tasks[0].title, 'Cần in Song nưng gần bãi đất')
  sheet.engine_wash_location = 'couple'
  await syncSongNungTaskInTx(tx, sheet)
  assert.equal(sheet.song_nung_location, 'big_lot')
  assert.equal(tasks[0].title, 'Cần in Song nưng Bãi lớn')
  sheet.song_nung_result_status = 'printed'
  sheet.engine_wash_location = 'upstairs'
  await syncSongNungTaskInTx(tx, sheet)
  assert.equal(sheet.song_nung_location, 'big_lot')
})
test('tint generates one task and completion clears need; sold vehicles do not get new tasks', async () => {
  const sheet = { ...base, needs_window_tint: 'yes' }
  const { tx, tasks } = mockDb(sheet)
  await syncWindowTintTaskInTx(tx, sheet)
  await syncWindowTintTaskInTx(tx, sheet)
  assert.equal(tasks.length, 1)
  assert.equal(tasks[0].rule_id, WINDOW_TINT_RULE_ID)
  assert.equal(tasks[0].title, 'Dán kính')
  tasks[0].status = 'done'
  await syncPreparationTaskStatus(tx, tasks[0], 'doing')
  assert.equal(sheet.needs_window_tint, 'no')
  await syncWindowTintTaskInTx(tx, sheet)
  assert.equal(tasks[0].status, 'done')
  tasks[0].status = 'todo'
  await syncPreparationTaskStatus(tx, tasks[0], 'done')
  assert.equal(sheet.needs_window_tint, 'yes')
  const sold = mockDb(sheet, [], 'sold')
  await syncWindowTintTaskInTx(sold.tx, sheet)
  await syncEngineWashTaskInTx(sold.tx, { ...sheet, engine_wash_location: 'couple' })
  assert.equal(sold.tasks.length, 0)
})
test('rule classification and titles match persisted workflow', () => {
  const sheet = { type: 'in', vehicleId: 'vehicle', needsEngineWash: 'yes', engineWashStatus: 'not_washed', engineWashLocation: 'upstairs', needsWindowTint: 'yes', songNungResultStatus: 'draft', songNungLocation: 'near_dirt_lot' }
  const tasks = generateTasks(sheet, '5506')
  assert.equal(tasks.find(t => t.ruleId === ENGINE_WASH_RULE_ID)?.title, 'Rửa máy – Trên kia')
  assert.equal(tasks.find(t => t.ruleId === WINDOW_TINT_RULE_ID)?.title, 'Dán kính')
  assert.equal(tasks.find(t => t.ruleId === 'song_nung_draft')?.title, 'Cần in Song nưng gần bãi đất')
  const completed = generateTasks({ ...sheet, engineWashStatus: 'washed', needsWindowTint: 'no' }, '5506')
  assert(!completed.some(t => [ENGINE_WASH_RULE_ID, WINDOW_TINT_RULE_ID].includes(t.ruleId)))
})
