import test from 'node:test'
import assert from 'node:assert/strict'
import { comparePriceListVehicles, compareVehiclesDefault, hasVehicleSellPrice } from '../src/utils/vehicleSort.ts'

const cars = [
  { plate: '0334', model: 'K5', sellPrice: 0 },
  { plate: '0404', model: 'Cruze', sellPrice: 3800000 },
  { plate: '0932', model: 'Grandeur', sellPrice: null },
  { plate: '1018', model: 'Veloster', sellPrice: 5500000 },
  { plate: '1029', model: 'Avante', sellPrice: 4500000 },
  { plate: '1150', model: 'Cruze' },
]
const sort = (key, asc, list = cars) => [...list].sort((a,b) => comparePriceListVehicles(a,b,key,asc))
const plates = list => list.map(v=>v.plate)

test('default plate order matches vehicle list: unpriced at bottom', () => {
  assert.deepEqual(plates(sort('plate', true)), ['0404','1018','1029','0334','0932','1150'])
  assert.deepEqual(plates(sort('plate', true)), plates([...cars].sort(compareVehiclesDefault)))
})
test('unpriced stays at bottom for every column and direction', () => {
  for (const key of ['plate','model','sellPrice']) {
    for (const asc of [true,false]) {
      assert.deepEqual(sort(key,asc).map(hasVehicleSellPrice), [true,true,true,false,false,false])
    }
  }
  assert.deepEqual(plates(sort('sellPrice',true)).slice(0,3), ['0404','1029','1018'])
  assert.deepEqual(plates(sort('sellPrice',false)).slice(0,3), ['1018','1029','0404'])
  assert.deepEqual(plates(sort('model',true)).slice(0,3), ['1029','0404','1018'])
})
test('entering or removing a price repositions vehicle on next sort', () => {
  const edited = cars.map(v=>v.plate==='0334'?{...v,sellPrice:4800000}:v)
  assert.deepEqual(plates(sort('plate',true,edited)),['0334','0404','1018','1029','0932','1150'])
  const removed = edited.map(v=>v.plate==='0404'?{...v,sellPrice:0}:v)
  assert.deepEqual(plates(sort('plate',true,removed)),['0334','1018','1029','0404','0932','1150'])
})
test('empty, invalid or nonpositive prices are unpriced', () => {
  for (const sellPrice of [0, null, undefined, '', '0', -10, NaN, Infinity, 'invalid']) {
    assert.equal(hasVehicleSellPrice({sellPrice}),false)
    assert.equal(comparePriceListVehicles({sellPrice},{sellPrice:1},'sellPrice',false),1)
  }
  assert.equal(hasVehicleSellPrice({sellPrice:'4500000'}),true)
})
