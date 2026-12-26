import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const base = process.env.TEST_PUBLIC_URL || 'http://127.0.0.1:4173'
const id = '57837f56-f9fc-4d26-a83a-fc47d6801a7f'
const otherId = '00000000-0000-4000-8000-000000000002'
const vehicles = [
  { id, publicSlug: 'Cruze.0404', model: 'Cruze', year: 2016, brand: 'Chevrolet', sellPrice: 3800000, isPublic: true, updatedAt: '2026-12-26T00:00:00Z' },
  { id: otherId, publicSlug: null, model: 'K5', year: 2013, sellPrice: 5600000, isPublic: true, updatedAt: '2026-12-26T00:00:00Z' },
]
const image = { id: 'image-1', vehicleId: id, url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#ccc"/></svg>'), sortOrder: 0 }
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
try {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 600 })
    const page = await context.newPage()
    const imageRequests = []
    await page.route('**/*', async route => {
      const req = route.request()
      const u = new URL(req.url())
      if (!u.pathname.startsWith('/api/')) return u.origin === base ? route.continue() : route.abort()
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': '*' }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const detail = u.pathname.match(/^\/api\/public\/vehicles\/([^/]+)(\/images)?$/)
      let data
      if (detail) {
        const ref = decodeURIComponent(detail[1])
        if (detail[2]) {
          imageRequests.push(ref)
          data = ref === id ? [image] : []
        } else {
          data = vehicles.find(v => v.id === ref || v.publicSlug?.toLowerCase() === ref.toLowerCase())
          if (!data) return route.fulfill({ status: 404, headers, json: { ok: false, error: 'not_found' } })
        }
      } else if (u.pathname === '/api/public/vehicles') data = vehicles
      else if (u.pathname === '/api/public/images') data = [image]
      else if (u.pathname === '/api/public/branding') data = { id: 'vtauto', brand_key: 'vtauto', name: 'VT AUTO', origin: base, enabled: true, uiVersion: 'vtauto-v2', carRequestEnabled: false, branding: { siteName: 'VT AUTO' } }
      else if (u.pathname === '/api/public/settings') data = { site_name: 'VT AUTO', site_code: 'vtauto', ui_version: 'vtauto-v2', carRequestEnabled: false }
      else data = []
      return route.fulfill({ status: 200, headers, json: { ok: true, data } })
    })
    await page.goto(base + '/')
    const card = page.locator('a[href="/Cruze.0404"]')
    await expect(card).toBeVisible()
    await expect(page.locator('a[href="/xe/' + otherId + '"]')).toBeVisible()
    await card.click()
    await expect(page).toHaveURL(base + '/Cruze.0404')
    await expect(page.getByRole('heading', { name: 'Cruze', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Cruze', exact: true })).toBeVisible()
    await page.goto(base + '/xe/' + id + '?from=facebook')
    await expect(page).toHaveURL(base + '/Cruze.0404?from=facebook')
    await expect(page.getByRole('heading', { name: 'Cruze', exact: true })).toBeVisible()
    assert.ok(imageRequests.length >= 3)
    assert.ok(imageRequests.every(ref => ref === id), 'Image calls must use UUID, never slug')
    await page.goto(base + '/Unknown.9999')
    await expect(page.getByText('Xe không tồn tại hoặc đã được bán')).toBeVisible()
    await page.goto(base + '/xe/' + otherId)
    await expect(page.getByRole('heading', { name: 'K5', exact: true })).toBeVisible()
    await expect(page).toHaveURL(base + '/xe/' + otherId)
    await context.close()
    console.log('PASS slug routes at viewport ' + width)
  }
} finally { await browser.close() }
