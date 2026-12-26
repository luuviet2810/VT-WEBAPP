import assert from 'node:assert/strict'
import express from 'express'
import { createPublicVehicleHandlers } from '../dist/controllers/public.controller.js'

const executedSql = []
const dbRows = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    model: 'Kia Carnival Upcoming Priced',
    plate_suffix: '0404',
    brand: 'KIA',
    year: 2024,
    fuel_type: 'Dầu',
    mileage: '1.2',
    color: 'Trắng',
    sell_price: 38500000,
    options: [],
    public_sort_order: 1,
    is_public: false,
    is_coming_soon: true,
    status: 'available',
    updated_at: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    model: 'Hyundai Grandeur Public Priced',
    plate_suffix: '8910',
    brand: 'HYUNDAI',
    year: 2022,
    fuel_type: 'Xăng',
    mileage: '3.5',
    color: 'Đen',
    sell_price: 29000000,
    options: [],
    public_sort_order: 2,
    is_public: true,
    is_coming_soon: false,
    status: 'available',
    updated_at: new Date().toISOString(),
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    model: 'Hyundai Avante Public Unpriced',
    plate_suffix: '9663',
    brand: 'HYUNDAI',
    year: 2021,
    fuel_type: 'Xăng',
    mileage: '4.1',
    color: 'Bạc',
    sell_price: null,
    options: [],
    public_sort_order: 3,
    is_public: true,
    is_coming_soon: false,
    status: 'available',
    updated_at: new Date().toISOString(),
  },
]

const fakeDbQuery = async (sql, params = []) => {
  executedSql.push(sql)
  if (/FROM vehicle_images/i.test(sql)) {
    return { rows: [], rowCount: 0 }
  }
  if (/AS plate_suffix/i.test(sql)) {
    return { rows: dbRows.map(({ id, model, plate_suffix }) => ({ id, model, plate_suffix })) }
  }
  if (/FROM vehicles/i.test(sql)) {
    return {
      rows: dbRows.filter((r) => r.status === 'available' && !r.is_public),
      rowCount: dbRows.filter((r) => r.status === 'available' && !r.is_public).length,
    }
  }
  if (/FROM public_vehicles/i.test(sql)) {
    const base = dbRows.filter((r) => r.is_public && r.status === 'available')
    const idFilter = params[0]
    const matched = idFilter ? base.filter((r) => r.id === idFilter) : base
    return {
      rows: matched.map((r) => ({
        ...r,
        sell_price: r.is_coming_soon ? null : r.sell_price,
      })),
      rowCount: matched.length,
    }
  }
  return { rows: [], rowCount: 0 }
}

const handlers = createPublicVehicleHandlers(fakeDbQuery)
const app = express()
app.get('/api/public/vehicles', handlers.getPublicVehicles)
app.get('/api/public/upcoming-vehicles', handlers.getPublicUpcomingVehicles)
app.get('/api/public/vehicles/:id', handlers.getPublicVehicleById)

const server = app.listen(0)
const port = server.address().port
const baseUrl = `http://127.0.0.1:${port}`

try {
  // 1. Unpublished upcoming vehicle: DB has sell_price=38,500,000, API MUST NOT query sell_price & MUST return sellPrice: null
  const upcomingRes = await fetch(`${baseUrl}/api/public/upcoming-vehicles`)
  assert.equal(upcomingRes.status, 200)
  const upcomingJson = await upcomingRes.json()
  assert.equal(upcomingJson.data.length, 1)
  assert.equal(upcomingJson.data[0].sellPrice, null)
  assert.equal('sell_price' in upcomingJson.data[0], false)
  assert.equal(upcomingJson.data[0].isPublic, false)
  const upcomingSelectSql = executedSql.find((s) => /FROM vehicles/i.test(s))
  assert.ok(upcomingSelectSql && !/\bsell_price\b/i.test(upcomingSelectSql), 'upcoming query must not select sell_price')

  // 2. Toggle Public ON in DB (simulating Admin enabling is_public=true, clearing is_coming_soon=false without altering sell_price)
  dbRows[0].is_public = true
  dbRows[0].is_coming_soon = false

  const pubRes = await fetch(`${baseUrl}/api/public/vehicles`)
  const pubJson = await pubRes.json()
  const activated = pubJson.data.find((v) => v.id === dbRows[0].id)
  assert.equal(activated.sellPrice, 38500000)

  const detailRes = await fetch(`${baseUrl}/api/public/vehicles/${dbRows[0].id}`)
  const detailJson = await detailRes.json()
  assert.equal(detailJson.data.sellPrice, 38500000)
  assert.equal(activated.publicSlug, 'Kia-Carnival-Upcoming-Priced.0404')
  assert.equal(detailJson.data.publicSlug, activated.publicSlug)
  assert.equal('plate_suffix' in detailJson.data, false)
  assert.equal('plate' in detailJson.data, false)
  const shortRes = await fetch(`${baseUrl}/api/public/vehicles/kia-carnival-upcoming-priced.0404`)
  assert.equal(shortRes.status, 200)
  assert.equal((await shortRes.json()).data.id, dbRows[0].id)
  // A duplicate historical car must not resolve to the wrong vehicle or expose its details.
  dbRows.push({ ...dbRows[0], id: '00000000-0000-4000-8000-000000000104', status: 'sold' })
  const ambiguous = await fetch(`${baseUrl}/api/public/vehicles/${activated.publicSlug}`)
  assert.equal(ambiguous.status, 404)
  const collisionDetail = await (await fetch(`${baseUrl}/api/public/vehicles/${dbRows[0].id}`)).json()
  assert.equal(collisionDetail.data.publicSlug, null)
  dbRows.pop()
  assert.equal((await fetch(`${baseUrl}/api/public/vehicles/invalid`)).status, 404)

  // Public vehicle with null sell_price keeps sellPrice: null
  const unpriced = pubJson.data.find((v) => v.id === dbRows[2].id)
  assert.equal(unpriced.sellPrice, null)

  // 3. Toggle Public OFF -> returns to upcoming with sellPrice: null while DB sell_price untouched
  dbRows[0].is_public = false
  assert.equal(dbRows[0].sell_price, 38500000)
  const revertedRes = await fetch(`${baseUrl}/api/public/upcoming-vehicles`)
  const revertedJson = await revertedRes.json()
  assert.equal(revertedJson.data[0].sellPrice, null)
  assert.equal((await fetch(`${baseUrl}/api/public/vehicles/${activated.publicSlug}`)).status, 404)
  assert.equal((await fetch(`${baseUrl}/api/public/vehicles/${dbRows[0].id}`)).status, 404)
} finally {
  server.close()
}

console.log('ALL upcoming-price-privacy tests passed')

