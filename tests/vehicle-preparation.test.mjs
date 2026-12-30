import test from 'node:test'
import assert from 'node:assert/strict'
import { EXTERIOR_SPOTS } from '../src/types.ts'
import { getInputChecksheetMissingFields, isInputChecksheetComplete } from '../src/utils/inputChecksheetCompletion.ts'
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

test('five steps are independent; no wash and no polish count without tasks', () => {
  const all = getVehiclePreparation(v, checked, [])
  assert.equal(all.completed, 5)
  assert.equal(step(all, 'engineWash').status, 'not_needed')
  assert.equal(step(all, 'polish').status, 'not_needed')
  const partial = getVehiclePreparation({ ...v, documents: [] }, { ...checked, screen: undefined }, [])
  assert.equal(partial.completed, 3)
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
  assert.equal(after.completed, 5)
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
