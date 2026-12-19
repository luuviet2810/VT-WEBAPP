import { test, expect, type BrowserContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

const BASE = 'http://127.0.0.1:5302'
const VEHICLE_ID = '11111111-1111-4111-8111-111111111111'
const CHECKSHEET_ID = '22222222-2222-4222-8222-222222222222'

interface MockMediaStore {
  vehicle: {
    id: string
    plate: string
    model: string
    brand: string
    year: number
    status: 'available'
    positionId: string
    songNungExpiryDate: string | null
    registrationExpiryDate: string | null
    updatedAt: string
  }
  images: Array<Record<string, unknown>>
  documents: Array<Record<string, unknown>>
  checksheet: {
    id: string
    vehicle_id: string
    type: 'in'
    exterior_photos: Record<string, string[]>
    exterior: Record<string, unknown>
    interior: Record<string, unknown>
    created_at: string
    updated_at: string
  }
  r2Objects: Map<string, { bucketType: string; body: Buffer; mimeType: string }>
  lastPresigns: Array<{ fileName: string; fileSize: number; mimeType: string; bucketType: string }>
  r2FailAll: boolean
  confirmFailNext: boolean
  vehicleUpdateCalls: Array<Record<string, unknown>>
}

function createMediaStore(): MockMediaStore {
  return {
    vehicle: {
      id: VEHICLE_ID,
      plate: '5678',
      model: 'Kia Carnival',
      brand: 'KIA',
      year: 2023,
      status: 'available',
      positionId: '00000000-0000-0000-0000-000000000001',
      songNungExpiryDate: null,
      registrationExpiryDate: null,
      updatedAt: '2026-12-19T00:00:00.000Z',
    },
    images: [],
    documents: [],
    checksheet: {
      id: CHECKSHEET_ID,
      vehicle_id: VEHICLE_ID,
      type: 'in',
      exterior_photos: {},
      exterior: {},
      interior: {},
      created_at: '2026-12-19T00:00:00.000Z',
      updated_at: '2026-12-19T00:00:00.000Z',
    },
    r2Objects: new Map(),
    lastPresigns: [],
    r2FailAll: false,
    confirmFailNext: false,
    vehicleUpdateCalls: [],
  }
}

async function makeImageBuffer(
  format: 'jpeg' | 'png' | 'webp',
  width: number,
  height: number,
  rgb = { r: 30, g: 90, b: 170 },
) {
  const s = sharp({ create: { width, height, channels: 3, background: rgb } })
  if (format === 'png') return s.png().toBuffer()
  if (format === 'webp') return s.webp({ quality: 85 }).toBuffer()
  return s.jpeg({ quality: 88 }).toBuffer()
}

async function setupMobileMockNetwork(context: BrowserContext, store: MockMediaStore) {
  await context.routeWebSocket('**/*', (ws) => ws.close())
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }

    // Mock R2 PUT & GET
    if (url.hostname === 'r2.mobile.test') {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      const bucketType = url.pathname.split('/')[1]
      const key = decodeURIComponent(url.pathname.split('/').slice(2).join('/'))
      if (request.method() === 'PUT') {
        if (store.r2FailAll) {
          return route.fulfill({ status: 500, headers: cors, body: 'Simulated R2 network outage' })
        }
        const buf = request.postDataBuffer() || Buffer.alloc(0)
        const mimeType = request.headers()['content-type'] || 'image/jpeg'
        store.r2Objects.set(`${bucketType}:${key}`, { bucketType, body: buf, mimeType })
        return route.fulfill({ status: 200, headers: cors, body: '' })
      }
      if (request.method() === 'GET') {
        const obj = store.r2Objects.get(`${bucketType}:${key}`)
        if (!obj) return route.fulfill({ status: 404, headers: cors })
        return route.fulfill({ status: 200, headers: { ...cors, 'content-type': obj.mimeType }, body: obj.body })
      }
      return route.fulfill({ status: 405, headers: cors })
    }

    if (url.pathname.startsWith('/api/')) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })

      if (url.pathname === '/api/auth/me') {
        return route.fulfill({
          status: 200,
          headers: cors,
          json: {
            ok: true,
            data: {
              user: {
                id: 'staff-mobile-1',
                name: 'Mobile Tech',
                fullName: 'Mobile Tech',
                email: 'mobile@vtauto.test',
                role: 'admin',
                status: 'approved',
                disabled: false,
                passkeyEnabled: false,
                createdAt: '2026-01-01',
                updatedAt: '2026-01-01',
              },
            },
          },
        })
      }

      if (url.pathname === '/api/vehicles' && request.method() === 'GET') {
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: [store.vehicle] } })
      }
      if (url.pathname === `/api/vehicles/${VEHICLE_ID}` && request.method() === 'GET') {
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: store.vehicle } })
      }
      if (url.pathname === `/api/vehicles/${VEHICLE_ID}` && request.method() === 'PUT') {
        const patch = request.postDataJSON() as Record<string, unknown>
        store.vehicleUpdateCalls.push(patch)
        store.vehicle = { ...store.vehicle, ...patch, updatedAt: new Date().toISOString() }
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: store.vehicle } })
      }
      if (url.pathname === `/api/vehicles/${VEHICLE_ID}/images` && request.method() === 'GET') {
        return route.fulfill({
          status: 200,
          headers: cors,
          json: {
            ok: true,
            data: store.images.map((r) => ({
              ...r,
              downloadUrl: `https://r2.mobile.test/images/${r.path}`,
              url: `https://r2.mobile.test/images/${r.path}`,
            })),
          },
        })
      }
      if (url.pathname === `/api/vehicles/${VEHICLE_ID}/documents` && request.method() === 'GET') {
        return route.fulfill({
          status: 200,
          headers: cors,
          json: {
            ok: true,
            data: store.documents.map((d) => ({
              ...d,
              downloadUrl: `https://r2.mobile.test/documents/${d.path}`,
              url: `https://r2.mobile.test/documents/${d.path}`,
            })),
          },
        })
      }

      if (url.pathname === '/api/checksheets' && request.method() === 'GET') {
        return route.fulfill({
          status: 200,
          headers: cors,
          json: {
            ok: true,
            data: Object.keys(store.checksheet.interior).length > 0 ? [store.checksheet] : [],
          },
        })
      }
      if (url.pathname === '/api/checksheets' && request.method() === 'POST') {
        const body = request.postDataJSON() as Record<string, any>
        store.checksheet = {
          ...store.checksheet,
          ...body,
          id: CHECKSHEET_ID,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }
        return route.fulfill({ status: 201, headers: cors, json: { ok: true, data: store.checksheet } })
      }
      if (url.pathname === `/api/checksheets/${CHECKSHEET_ID}` && request.method() === 'PUT') {
        const body = request.postDataJSON() as Record<string, any>
        store.checksheet = { ...store.checksheet, ...body, updated_at: new Date().toISOString() }
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: store.checksheet } })
      }
      if (url.pathname === `/api/checksheets/${CHECKSHEET_ID}/photos` && request.method() === 'GET') {
        const formatted: Record<string, Array<{ key: string; downloadUrl: string }>> = {}
        for (const [spot, keys] of Object.entries(store.checksheet.exterior_photos)) {
          formatted[spot] = keys.map((k) => ({ key: k, downloadUrl: `https://r2.mobile.test/photos/${k}` }))
        }
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: { photos: formatted } } })
      }

      if (url.pathname === '/api/storage/presigned-upload' && request.method() === 'POST') {
        const body = request.postDataJSON() as {
          bucketType: string
          fileName: string
          fileSize: number
          mimeType: string
          spotKey?: string
        }
        store.lastPresigns.push({
          fileName: body.fileName,
          fileSize: body.fileSize,
          mimeType: body.mimeType,
          bucketType: body.bucketType,
        })
        const safeName = body.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
        const key = `${body.bucketType === 'documents' ? 'documents' : body.bucketType === 'photos' ? `checksheets/${CHECKSHEET_ID}/${body.spotKey || 'general'}` : `vehicles/${VEHICLE_ID}`}/${Date.now()}_${randomUUID().slice(0, 8)}_${safeName}`
        return route.fulfill({
          status: 200,
          headers: cors,
          json: {
            ok: true,
            data: {
              url: `https://r2.mobile.test/${body.bucketType}/${key}`,
              key,
              bucket: `vehicle-${body.bucketType}`,
              bucketType: body.bucketType,
              expiresInSeconds: 300,
              originalName: body.fileName,
              mimeType: body.mimeType,
              fileSize: body.fileSize,
            },
          },
        })
      }

      if (url.pathname === '/api/storage/confirm-upload' && request.method() === 'POST') {
        if (store.confirmFailNext) {
          store.confirmFailNext = false
          return route.fulfill({ status: 500, headers: cors, json: { ok: false, error: 'db_confirm_failed', message: 'Lỗi lưu metadata DB' } })
        }
        const body = request.postDataJSON() as Record<string, any>
        const objKey = `${body.bucketType}:${body.key}`
        if (!store.r2Objects.has(objKey)) {
          return route.fulfill({ status: 404, headers: cors, json: { ok: false, error: 'object_not_found_in_storage' } })
        }
        const downloadUrl = `https://r2.mobile.test/${body.bucketType}/${body.key}`
        if (body.bucketType === 'images') {
          const existing = store.images.find((r) => r.path === body.key)
          if (existing) {
            return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: { ...existing, downloadUrl } } })
          }
          const row = {
            id: randomUUID(),
            vehicle_id: VEHICLE_ID,
            path: body.key,
            bucket: 'vehicle-images',
            url: body.key,
            thumbnail: body.thumbnail || null,
            category: body.category || 'vehicle',
            sort_order: body.sortOrder ?? 0,
            song_nung_expiry_date: body.songNungExpiryDate || null,
            size_bytes: store.r2Objects.get(objKey)?.body.length ?? 0,
            mime_type: store.r2Objects.get(objKey)?.mimeType ?? 'image/jpeg',
            created_at: new Date().toISOString(),
          }
          store.images.push(row)
          return route.fulfill({ status: 201, headers: cors, json: { ok: true, data: { ...row, downloadUrl, url: downloadUrl } } })
        }
        if (body.bucketType === 'documents') {
          const row = {
            id: randomUUID(),
            vehicle_id: VEHICLE_ID,
            label: body.label || body.key,
            path: body.key,
            bucket: 'vehicle-documents',
            url: body.key,
            size_bytes: store.r2Objects.get(objKey)?.body.length ?? 0,
            mime_type: store.r2Objects.get(objKey)?.mimeType ?? 'image/jpeg',
            sort_order: body.sortOrder ?? 0,
            created_at: new Date().toISOString(),
          }
          store.documents.push(row)
          return route.fulfill({ status: 201, headers: cors, json: { ok: true, data: { ...row, downloadUrl, url: downloadUrl } } })
        }
        if (body.bucketType === 'photos') {
          const spot = body.spotKey || 'general'
          const cur = store.checksheet.exterior_photos[spot] || []
          if (!cur.includes(body.key)) cur.push(body.key)
          store.checksheet.exterior_photos[spot] = cur
          return route.fulfill({
            status: 200,
            headers: cors,
            json: { ok: true, data: { checksheetId: CHECKSHEET_ID, spotKey: spot, key: body.key, downloadUrl } },
          })
        }
      }

      if (url.pathname === '/api/storage/file' && request.method() === 'DELETE') {
        const body = request.postDataJSON() as { bucketType: string; key: string }
        store.r2Objects.delete(`${body.bucketType}:${body.key}`)
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: { r2Deleted: true } } })
      }

      if (url.pathname === '/api/vehicles/media-stats') {
        return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: { errorImages: [], totalErrors: 0, categoryImages: [] } } })
      }

      return route.fulfill({ status: 200, headers: cors, json: { ok: true, data: [] } })
    }

    if (url.origin === BASE && request.method() === 'GET') {
      return route.continue()
    }
    return route.fulfill({ status: 204, body: '' })
  })
}

test('Song nưng failure guard, small-screen modal, sharp document compression, F5 persistence & all 6 categories', async ({
  page,
  context,
}, testInfo) => {
  const store = createMediaStore()
  await setupMobileMockNetwork(context, store)

  await page.addInitScript(() => {
    localStorage.setItem('vtauto_auth_token', 'mobile-test-jwt')
  })

  await page.goto(`${BASE}/xe/${VEHICLE_ID}?tab=photos`)
  await expect(page.getByText('Ảnh Song nưng')).toBeVisible()

  // 1. Verify BOTH camera (`capture="environment"`) and gallery (`multiple`, `.heic/.heif`) inputs exist
  const snCameraInput = page.getByTestId('camera-input-song_nung')
  const snGalleryInput = page.getByTestId('file-input-song_nung')
  await expect(snCameraInput).toHaveAttribute('capture', 'environment')
  await expect(snGalleryInput).toHaveAttribute('accept', 'image/*,.heic,.heif')
  await expect(snGalleryInput).toHaveAttribute('multiple', '')

  // 2. Test Song nưng upload FAILURE flow: modal MUST stay open, show error, NOT update expiry, NO duplicate records!
  const oversizedDocBuf = await makeImageBuffer('jpeg', 4000, 3000, { r: 220, g: 225, b: 235 })
  await snGalleryInput.setInputFiles({
    name: 'song_nung_20270515.jpg',
    mimeType: 'image/jpeg',
    buffer: oversizedDocBuf,
  })

  const modal = page.getByTestId('song-nung-expiry-modal')
  await expect(modal).toBeVisible()

  // Check small viewport layout safety (modal fits inside viewport without horizontal clipping)
  const modalBox = await modal.locator('> div').boundingBox()
  const vp = page.viewportSize()!
  expect(modalBox).not.toBeNull()
  if (modalBox) {
    expect(modalBox.width).toBeLessThanOrEqual(vp.width)
    expect(modalBox.height).toBeLessThanOrEqual(vp.height)
  }

  // Fill both Song nưng and Đăng kiểm dates
  const dateInputs = modal.locator('input[type="date"]')
  await dateInputs.nth(0).fill('2027-05-15')
  await dateInputs.nth(1).fill('2027-08-20')

  // Simulate R2 failure -> click Lưu
  store.r2FailAll = true
  await page.getByTestId('song-nung-modal-save').click()

  // Must remain OPEN with visible persistent error and 0 vehicle expiry updates
  await expect(modal).toBeVisible()
  const modalErr = page.getByTestId('song-nung-modal-error')
  await expect(modalErr).toBeVisible()
  expect(store.vehicleUpdateCalls.length).toBe(0)
  expect(store.images.length).toBe(0)
  expect(store.r2Objects.size).toBe(0)

  // Recover R2 PUT, but simulate DB confirm failure -> MUST rollback orphaned R2 objects & keep modal open!
  store.r2FailAll = false
  store.confirmFailNext = true
  await page.getByTestId('song-nung-modal-save').click()
  await expect(modal).toBeVisible()
  await expect(modalErr).toBeVisible()
  await expect.poll(() => store.r2Objects.size, { timeout: 5000 }).toBe(0)
  expect(store.vehicleUpdateCalls.length).toBe(0)
  expect(store.images.length).toBe(0)

  // Retry cleanly with healthy R2 & DB -> succeeds, updates expiry dates, closes modal, persists crisp scaled image!
  await page.getByTestId('song-nung-modal-save').click()
  await expect(modal).toHaveCount(0)

  expect(store.images.filter((i) => i.category === 'song_nung').length).toBe(1)
  expect(store.vehicleUpdateCalls.length).toBe(1)
  expect(store.vehicle.songNungExpiryDate).toBe('2027-05-15')
  expect(store.vehicle.registrationExpiryDate).toBe('2027-08-20')

  // Check uploaded Song nưng image size & dimensions kept sharp (>= 1600px wide, proportional 4:3, NOT cropped 16:9!)
  const snPresign = store.lastPresigns.filter((p) => !p.fileName.startsWith('thumb_')).pop()
  expect(snPresign).toBeDefined()
  expect(snPresign!.fileSize).toBeGreaterThan(5000)
  expect(snPresign!.fileSize).toBeLessThan(10 * 1024 * 1024)
  const storedBody = store.r2Objects.get(`images:${store.images[0].path}`)!.body
  if (storedBody.length > 0) {
    const snMeta = await sharp(storedBody).metadata()
    expect(snMeta.width).toBeGreaterThanOrEqual(1600)
    expect(snMeta.height).toBeGreaterThanOrEqual(1200)
    expect(Math.abs((snMeta.width! / snMeta.height!) - 4 / 3)).toBeLessThan(0.05)
  }

  // 3. Upload remaining Photo Categories (`website`, `documents`, `error`, `vehicle`) sequentially with PNG, JPG, WebP via camera & gallery
  const pngBuf = await makeImageBuffer('png', 1600, 1200, { r: 20, g: 110, b: 190 })
  const webpBuf = await makeImageBuffer('webp', 1600, 1000, { r: 180, g: 70, b: 40 })
  const jpgBuf = await makeImageBuffer('jpeg', 1400, 1050, { r: 30, g: 150, b: 90 })

  await page.getByTestId('file-input-website').setInputFiles({ name: 'web.webp', mimeType: 'image/webp', buffer: webpBuf })
  await expect.poll(() => store.images.length, { timeout: 15000 }).toBe(2)
  await expect(page.getByTestId('gallery-upload-documents')).toBeEnabled()

  await page.getByTestId('file-input-documents').setInputFiles({ name: 'doc.png', mimeType: 'image/png', buffer: pngBuf })
  await expect.poll(() => store.images.length, { timeout: 15000 }).toBe(3)
  await expect(page.getByTestId('camera-upload-error')).toBeEnabled()

  await page.getByTestId('camera-input-error').setInputFiles({ name: 'scratch.jpg', mimeType: 'image/jpeg', buffer: jpgBuf })
  await expect.poll(() => store.images.length, { timeout: 15000 }).toBe(4)
  await expect(page.getByTestId('gallery-upload-vehicle')).toBeEnabled()

  await page.getByTestId('file-input-vehicle').setInputFiles({ name: 'car.jpg', mimeType: 'image/jpeg', buffer: jpgBuf })
  await expect.poll(() => store.images.length, { timeout: 15000 }).toBe(5)
  await expect(page.getByTestId('gallery-upload-vehicle')).toBeEnabled()

  // Verify F5 reload persistence & NO duplicate DB/R2 records
  await page.reload()
  await expect(page.getByText('5 ảnh')).toBeVisible()
  expect(store.images.length).toBe(5)

  // 4. Test Checksheet (`checkin`) photo upload on the same vehicle (`bucketType: 'photos'`)
  await page.goto(`${BASE}/xe/${VEHICLE_ID}?tab=checkin`)
  await expect(page.getByRole('button', { name: 'Chụp ảnh' }).first()).toBeEnabled()
  const csCamera = page.locator('input[type="file"][capture="environment"]').first()
  await expect(csCamera).toBeAttached()
  await csCamera.setInputFiles({ name: 'front_bumper.jpg', mimeType: 'image/jpeg', buffer: jpgBuf })
  await expect.poll(() => Object.values(store.checksheet.exterior_photos).flat().length, { timeout: 15000 }).toBe(1)

  // 5. Verify persistent error + Retry card on non-Song-nung category when broken HEIC is rejected, AND tiny 320x568 viewport fit on Song nung modal
  await page.goto(`${BASE}/xe/${VEHICLE_ID}?tab=photos`)
  const badHeic = Buffer.from('not-a-valid-heic-stream')
  await page.getByTestId('file-input-vehicle').setInputFiles({
    name: 'bad_photo.HEIC',
    mimeType: 'image/heic',
    buffer: badHeic,
  })
  await expect(page.getByTestId('upload-error-vehicle')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đóng' }).first()).toBeVisible()

  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByTestId('file-input-song_nung').setInputFiles({
    name: 'small_screen_sn.jpg',
    mimeType: 'image/jpeg',
    buffer: jpgBuf,
  })
  const tinyModal = page.getByTestId('song-nung-expiry-modal')
  await expect(tinyModal).toBeVisible()
  const tinyBox = await tinyModal.locator('> div').boundingBox()
  expect(tinyBox).not.toBeNull()
  if (tinyBox) {
    expect(tinyBox.width).toBeLessThanOrEqual(320)
    expect(tinyBox.height).toBeLessThanOrEqual(568)
  }
  await tinyModal.getByRole('button', { name: 'Hủy' }).click()
  await expect(tinyModal).toHaveCount(0)

  // 6. Test VehicleDocumentManager (`docs` tab) accepts camera & image/document upload
  await page.goto(`${BASE}/xe/${VEHICLE_ID}?tab=docs`)
  await expect(page.getByRole('button', { name: /Chụp ảnh/ })).toBeVisible()
  await page.locator('input[type="file"][multiple]').setInputFiles({ name: 'dang_kiem.png', mimeType: 'image/png', buffer: pngBuf })
  await expect(page.getByText('dang_kiem.png')).toBeVisible()
  await page.reload()
  await expect(page.getByText('dang_kiem.png')).toBeVisible()
  expect(store.documents.length).toBe(1)
})
