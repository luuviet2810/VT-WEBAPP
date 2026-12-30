import test from 'node:test'
import assert from 'node:assert/strict'
import { EXTERIOR_SPOTS } from '../src/types.ts'
import { getInputChecksheetMissingFields, isInputChecksheetComplete } from '../src/utils/inputChecksheetCompletion.ts'
import { completePreparationStep } from '../src/utils/completePreparationStep.ts'
import { buildVehiclePreparation, getVehiclePreparation, getDashboardPreparation, sortPreparationWorkflow } from '../src/utils/vehiclePreparation.ts'

const checked = {
  type: 'in', vehicleId: 'a', createdAt: '2026-12-01', songNungResultStatus: 'printed',
  needsEngineWash: 'no', undercarriageStatus: 'ok', keyType: 'mechanical',
  fuelLevel: 'half', screen: 'normal', rearCamera: 'ok', hipass: 'device', rearSensor: 'ok', dashcam: 'good',
  inputDieuHoa: { status: 'not_checked' }, inputSuoiGhe: { status: 'good' }, inputTireState: { status: 'ok' },
  inputTireInflated: 'ok', engineOilLevel: 'sufficient', cabinAirFilter: 'clean', engineAirFilter: 'clean',
  inputDenPhaCot: 'ok', inputMotorGuongNutBam: 'ok', inputCuaSo: 'ok', inputGheChinhDien: 'ok',
  interior: Object.fromEntries(['driverSeat', 'passengerSeat', 'rearSeat'].map(k => [k, { condition: 'good' }])),
  exterior: Object.fromEntries(EXTERIOR_SPOTS.map(([k]) => [k, { condition: 'good' }]))
}
const v = { id: 'a', plate: '0034', model: 'K5', status: 'available', createdAt: '2026-12-01', documents: ['doc'], images: ['photo'] }
const task = (title, status, extra = {}) => ({ title, status, vehicleId: 'a', ...extra })
const step = (row, key) => row.steps.find(s => s.key === key)

test('explicit or blank legacy A/C Chưa check counts as answered, invalid value and other missing fields do not', () => {
  for (const status of ['not_checked', '', '   ', undefined, null, 'good', 'need_gas']) {
    assert(isInputChecksheetComplete({ ...checked, inputDieuHoa: { status } }))
  }
  assert(isInputChecksheetComplete({ ...checked, inputDieuHoa: undefined }))
  assert(getInputChecksheetMissingFields({ ...checked, inputDieuHoa: { status: 'invalid' } }).includes('Điều hòa'))
  assert(!isInputChecksheetComplete({ ...checked, screen: undefined }))
  assert(!isInputChecksheetComplete(undefined))
})

test('six steps are independent; no wash and no polish count without tasks', () => {
  const all = getVehiclePreparation(v, checked, [])
  assert.equal(all.completed, 6)
  assert.deepEqual(all.steps.map(s => s.key), ['documents', 'input', 'engineWash', 'polish', 'songNung', 'photos'])
  assert.equal(step(all, 'engineWash').status, 'not_needed')
  assert.equal(step(all, 'polish').status, 'not_needed')
  const partial = getVehiclePreparation({ ...v, documents: [] }, { ...checked, screen: undefined }, [])
  assert.equal(partial.completed, 4)
  assert.equal(step(partial, 'photos').status, 'done')
  const noInput = getVehiclePreparation(v, undefined, [])
  assert.equal(noInput.completed, 2)
  assert.equal(step(noInput, 'polish').status, 'pending')
})

test('wash and polishing completion and reopening use existing evidence', () => {
  const needs = { ...checked, needsEngineWash: 'yes', engineWashLocation: 'couple', exterior: { ...checked.exterior, frontBumper: { condition: 'polish' } } }
  const before = getVehiclePreparation(v, needs, [])
  assert.equal(before.missing, 2)
  const after = getVehiclePreparation(v, { ...needs, engineWashStatus: 'washed' }, [task('Đánh bóng', 'done')])
  assert.equal(after.completed, 6)
  const reopened = getVehiclePreparation(v, { ...needs, engineWashStatus: 'washed' }, [task('Đánh bóng', 'done'), task('Đánh bóng lại', 'todo')])
  assert.equal(step(reopened, 'polish').status, 'pending')
})

test('photo tasks distinguish paperwork, car photos and undercarriage', () => {
  const noMedia = { ...v, documents: [], images: [] }
  const row = getVehiclePreparation(noMedia, checked, [task('Chụp ảnh gầm', 'done'), task('Chụp ảnh giấy tờ', 'done')])
  assert.equal(step(row, 'documents').status, 'done')
  assert.equal(step(row, 'photos').status, 'pending')
  assert.equal(step(getVehiclePreparation(v, checked, [task('Chụp ảnh xe', 'todo')]), 'photos').status, 'pending')
})

test('workflow and dashboard use different tie breaks; latest input sheet wins; sold and coming soon excluded from dashboard', () => {
  const rows = buildVehiclePreparation([
    {...v, id:'b', plate:'0099', createdAt:'2026-12-02', documents:[], images:[]},
    {...v, id:'a', plate:'0034', createdAt:'2026-12-01', documents:[], images:[]},
    {...v, id:'c', plate:'0022', status:'sold', documents:[], images:[]},
    {...v, id:'d', plate:'0011', isComingSoon:true, documents:[], images:[]},
    {...v, id:'e', plate:'7777', documents:[], images:['photo']},
    {...v, id:'f', plate:'1111'},
  ], [checked, {...checked, createdAt:'2026-12-02', screen:undefined}, {...checked, vehicleId:'f'}], [])
  assert.equal(rows.find(r => r.vehicle.id === 'a').missingInputFields.includes('Màn hình'), true)
  const ties = rows.filter(r=>['b','c','d'].includes(r.vehicle.id))
  assert.deepEqual(sortPreparationWorkflow(ties).map(r=>r.vehicle.plate), ['0011','0022','0099'])
  const top = getDashboardPreparation(rows)
  assert.equal(top.length,3)
  assert(!top.some(r=>['c','d','f'].includes(r.vehicle.id)))
  const equal = ['0034','0099'].map((plate,i)=>({...rows[0], vehicle:{...v, plate, id:plate, createdAt:'2026-12-0'+(i+1)}, missing:3}))
  assert.equal(getDashboardPreparation(equal)[0].vehicle.plate,'0099')
  assert.equal(sortPreparationWorkflow(equal)[0].vehicle.plate,'0034')
})

function mockCompletion(initialSheet, initialTasks) {
  let input = initialSheet
  const tasks = initialTasks.map(t => ({ ...t }))
  const calls = []
  const actions = {
    async getTasks() { return tasks.map(t => ({...t})) },
    async getInput() { return input },
    async ensureInput() { calls.push('create-input'); input = { type: 'in', vehicleId: 'a' }; return input },
    async markWashed(sheet) {
      calls.push('washed')
      input = { ...sheet, needsEngineWash: 'yes', engineWashStatus: 'washed' }
      for (const t of tasks) if (t.ruleId === 'in_engine_wash') t.status = 'done'
    },
    async markSongNungPrinted(sheet) {
      calls.push('printed')
      input = { ...sheet, songNungResultStatus: 'printed' }
      for (const t of tasks) if (['song_nung_needed', 'song_nung_draft'].includes(t.ruleId)) t.status = 'done'
    },
    async finishTask(t) { calls.push(t.title); tasks.find(x => x.id === t.id).status = 'done'; return true },
    async createDoneTask(key) {
      calls.push('create-' + key)
      const t = task({documents:'Chụp ảnh giấy tờ',photos:'Chụp ảnh xe',polish:'Đánh bóng',engineWash:'Rửa máy',songNung:'Song Nưng final'}[key], 'done', {id:'created'})
      tasks.push(t); return t
    },
  }
  return { actions, tasks, calls, sheet: () => input }
}

test('tick wash synchronizes checksheet and existing canonical task without closing other tasks', async () => {
  const initial = { ...checked, needsEngineWash:'yes', engineWashLocation:'upstairs' }
  const m = mockCompletion(initial, [task('Rửa máy – Trên kia','todo',{ id:'wash',ruleId:'in_engine_wash'}), task('Bơm lốp','todo',{id:'tire'})])
  await completePreparationStep(v, 'engineWash', m.actions)
  assert.equal(m.sheet().engineWashStatus, 'washed')
  assert.equal(m.sheet().engineWashLocation, 'upstairs')
  assert.deepEqual(m.calls, ['washed'])
  assert.equal(m.tasks[0].status, 'done')
  assert.equal(m.tasks[1].status, 'todo')
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'engineWash').status,'done')
})

test('wash without input creates an empty sheet and a completed task; retry is idempotent', async () => {
  const m = mockCompletion(undefined, [])
  await completePreparationStep(v, 'engineWash', m.actions)
  await completePreparationStep(v, 'engineWash', m.actions)
  assert.deepEqual(m.calls, ['create-input','washed','create-engineWash'])
  assert.equal(m.tasks.length, 1)
  assert.equal(m.sheet().engineWashStatus, 'washed')
  assert(getInputChecksheetMissingFields(m.sheet()).length > 0)
})

test('manual legacy wash task also completes, and no-wash leaves data alone', async () => {
  const m = mockCompletion({...checked,needsEngineWash:'yes'}, [task('Rửa máy','todo',{id:'manual'}), task('Rửa xe','todo',{id:'other'})])
  await completePreparationStep(v,'engineWash',m.actions)
  assert.deepEqual(m.calls,['washed','Rửa máy'])
  assert.equal(m.tasks[1].status,'todo')
  const skip = mockCompletion(checked,[])
  await completePreparationStep(v,'engineWash',skip.actions)
  assert.deepEqual(skip.calls,[])
})

test('tick photos only finishes its linked photo task; ticking polish without task persists a done task', async () => {
  const m = mockCompletion({...checked, exterior: {...checked.exterior, frontBumper: {condition:'polish'}}}, [task('Chụp ảnh xe','todo',{id:'photo'}),task('Chụp ảnh giấy tờ','todo',{id:'doc'}),task('Chụp ảnh gầm','todo',{id:'floor'})])
  await completePreparationStep(v,'photos',m.actions)
  await completePreparationStep(v,'polish',m.actions)
  await completePreparationStep(v,'polish',m.actions)
  assert.deepEqual(m.calls,['Chụp ảnh xe','create-polish'])
  assert.deepEqual(m.tasks.slice(0,3).map(t=>t.status),['done','todo','todo'])
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'polish').status,'done')
})

test('a failed update is not falsely counted complete and the incomplete input form is never fabricated', async () => {
  const m = mockCompletion({...checked, screen: undefined}, [task('Chụp ảnh giấy tờ','todo',{id:'doc'})])
  m.actions.finishTask = async () => false
  await assert.rejects(() => completePreparationStep(v,'documents',m.actions), /Không thể/)
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'documents').status,'pending')
  await assert.rejects(() => completePreparationStep(v,'input',m.actions), /còn thiếu/)
  assert.deepEqual(m.calls,[])
})

test('Song Nưng final is independent and only printed counts, not draft or a completed draft task', () => {
  for (const status of ['none', 'draft', undefined]) {
    const row = getVehiclePreparation(v, {...checked, songNungResultStatus:status}, [task('Đi Song nưng – Bãi lớn','done',{ruleId:'song_nung_needed'})])
    assert.equal(step(row,'songNung').status,'pending')
    assert.equal(step(row,'photos').status,'done')
  }
  assert.equal(step(getVehiclePreparation(v, checked, []),'songNung').status,'done')
  const reopened = getVehiclePreparation(v, checked, [task('Cần in Song nưng – Bãi lớn','todo',{ruleId:'song_nung_draft'})])
  assert.equal(step(reopened,'songNung').status,'pending')
})

test('tick Song Nưng final synchronizes canonical and legacy tasks, preserves location and leaves wash and repair unchanged', async () => {
  const m = mockCompletion({...checked, songNungResultStatus:'draft', songNungLocation:'near_dirt_lot', needsEngineWash:'yes', engineWashLocation:'upstairs'}, [
    task('Đi Song nưng – Gần bãi đất','todo',{id:'needed',ruleId:'song_nung_needed'}),
    task('Cần in Song nưng gần bãi đất','todo',{id:'draft',ruleId:'song_nung_draft'}),
    task('Song Nưng final','todo',{id:'legacy'}),
    task('Rửa máy','todo',{id:'wash',ruleId:'in_engine_wash'}),
    task('Sửa điều hòa','todo',{id:'repair'}),
  ])
  await completePreparationStep(v,'songNung',m.actions)
  await completePreparationStep(v,'songNung',m.actions)
  assert.equal(m.sheet().songNungResultStatus,'printed')
  assert.equal(m.sheet().songNungLocation,'near_dirt_lot')
  assert.deepEqual(m.calls,['printed','Song Nưng final'])
  assert.deepEqual(m.tasks.map(t=>t.status),['done','done','done','todo','todo'])
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'songNung').status,'done')
})

test('tick Song Nưng without existing sheet creates only partial sheet and one completed task', async () => {
  const m = mockCompletion(undefined,[])
  await completePreparationStep(v,'songNung',m.actions)
  await completePreparationStep(v,'songNung',m.actions)
  assert.deepEqual(m.calls,['create-input','printed','create-songNung'])
  assert.equal(m.tasks.length,1)
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'input').status,'pending')
  assert.equal(step(getVehiclePreparation(v,m.sheet(),m.tasks),'songNung').status,'done')
})
