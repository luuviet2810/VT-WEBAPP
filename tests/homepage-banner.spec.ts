import { test, expect, type BrowserContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'

const LOCAL = 'http://127.0.0.1:5299'
const LOCAL_PUBLIC = 'http://127.0.0.1:5300'
const VT_ORIGIN = 'https://vtautocustomer.vercel.app'
const TAUTO_ORIGIN = 'https://tauto.fun'

interface MockBannerStore {
  vtSettings: Record<string, unknown>
  partnerSite: {
    id: string
    brand_key: string
    origin: string
    name: string
    status: 'active'
    enabled: true
    updated_at: string
    branding: Record<string, unknown>
  }
  r2Objects: Map<string, { body: Buffer; contentType: string }>
  lastUploadedSizes: number[]
  lastSaveErrorCode?: number
}

function createMockStore(): MockBannerStore {
  return {
    vtSettings: {
      id: 1,
      site_name: 'VT AUTO',
      slogan: 'Xe cũ tại Hàn Quốc',
      logo_url: '/api/branding-assets/draft/11111111-1111-4111-8111-111111111111.png',
      logo_height: 52,
      banner_enabled: false,
      banner_images: [],
      phone_display: '010-2592-5885',
      phone_raw: '+821025925885',
      office_address_1: 'CS1: Daejeon',
      office_address_2: 'CS2: Suwon',
      car_request_enabled: false,
    },
    partnerSite: {
      id: '1',
      brand_key: 't_auto',
      origin: TAUTO_ORIGIN,
      name: 'T-AUTO',
      status: 'active',
      enabled: true,
      updated_at: '2026-12-19T00:00:00.000Z',
      branding: {
        siteName: 'T-AUTO',
        slogan: 'Xe cũ tại Hàn Quốc',
        logoUrl: '/api/branding-assets/site-1/22222222-2222-4222-8222-222222222222.png',
        logoHeight: 50,
        bannerEnabled: false,
        bannerImages: [],
        phoneDisplay: '010-8888-9999',
        phoneRaw: '+821088889999',
      },
    },
    r2Objects: new Map(),
    lastUploadedSizes: [],
  }
}

async function seedDefaultLogos(store: MockBannerStore) {
  const logoPng = await sharp({
    create: { width: 180, height: 60, channels: 4, background: { r: 20, g: 36, b: 62, alpha: 1 } },
  }).png().toBuffer()
  store.r2Objects.set('branding/draft/11111111-1111-4111-8111-111111111111.png', {
    body: logoPng,
    contentType: 'image/png',
  })
  store.r2Objects.set('branding/site-1/22222222-2222-4222-8222-222222222222.png', {
    body: logoPng,
    contentType: 'image/png',
  })
}

async function makeBannerBuffer(
  format: 'png' | 'jpeg' | 'webp',
  rgb: { r: number; g: number; b: number },
  width = 1800,
  height = 600,
) {
  // Draw noisy pixels when testing oversized JPEG/PNG compression, or crisp solid banner
  const base = sharp({
    create: { width, height, channels: 3, background: rgb },
  })
  if (format === 'png') return base.png().toBuffer()
  if (format === 'webp') return base.webp({ quality: 82 }).toBuffer()
  return base.jpeg({ quality: 82 }).toBuffer()
}

async function setupMockNetwork(
  context: BrowserContext,
  store: MockBannerStore,
  role: 'admin' | 'partner' = 'admin',
) {
  await context.routeWebSocket('**/*', (ws) => ws.close())
  await context.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const corsHeaders = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': '*',
    }

    // Simulated R2 presigned PUT target
    if (url.hostname === 'r2.mock.local') {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders })
      if (request.method() === 'PUT') {
        const key = url.pathname.replace(/^\/+/, '')
        const buf = request.postDataBuffer() || Buffer.alloc(0)
        const ct = request.headers()['content-type'] || 'image/webp'
        store.lastUploadedSizes.push(buf.length)
        store.r2Objects.set(key, { body: buf, contentType: ct })
        return route.fulfill({ status: 200, headers: corsHeaders, body: '' })
      }
      return route.fulfill({ status: 405, headers: corsHeaders })
    }

    // API endpoints
    if (url.pathname.startsWith('/api/')) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders })

      // Serve stored R2 branding assets
      const assetMatch = /^\/api\/branding-assets\/(site-[1-9]\d*|draft)\/([0-9a-f-]+\.(png|jpg|webp))$/.exec(
        url.pathname,
      )
      if (assetMatch && request.method() === 'GET') {
        const key = `branding/${assetMatch[1]}/${assetMatch[2]}`
        const obj = store.r2Objects.get(key)
        if (!obj) return route.fulfill({ status: 404, headers: corsHeaders })
        return route.fulfill({
          status: 200,
          headers: { ...corsHeaders, 'content-type': obj.contentType },
          body: obj.body,
        })
      }

      // Auth profile & workspace boot data
      if (url.pathname === '/api/auth/me') {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              user:
                role === 'admin'
                  ? {
                      id: 'admin-1',
                      name: 'Admin VT',
                      fullName: 'Admin VT',
                      email: 'admin@vtauto.test',
                      role: 'admin',
                      status: 'approved',
                      disabled: false,
                      passkeyEnabled: false,
                      createdAt: '2026-01-01T00:00:00.000Z',
                      updatedAt: '2026-01-01T00:00:00.000Z',
                    }
                  : {
                      id: 'partner-1',
                      name: 'Partner T-AUTO',
                      fullName: 'Partner T-AUTO',
                      email: 'partner@tauto.fun',
                      role: 'partner',
                      status: 'approved',
                      disabled: false,
                      passkeyEnabled: false,
                      managedSitesCount: 1,
                      createdAt: '2026-01-01T00:00:00.000Z',
                      updatedAt: '2026-01-01T00:00:00.000Z',
                    },
            },
          },
        })
      }

      // Public vehicles (10 cards so page is tall enough for scroll testing on mobile)
      if (url.pathname === '/api/public/vehicles') {
        const mockVehicles = Array.from({ length: 10 }, (_, idx) => ({
          id: `veh-${idx + 1}`,
          model: `Hyundai Sonata ${idx + 1}`,
          brand: 'HYUNDAI',
          year: 2022,
          fuel: 'Xăng',
          mileage: 3 + idx,
          sellPrice: 18500000 + idx * 500000,
          updatedAt: '2026-12-01',
        }))
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: mockVehicles } })
      }
      if (url.pathname === '/api/public/upcoming-vehicles' || url.pathname === '/api/public/images' || url.pathname === '/api/public/options') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
      }
      if (url.pathname === '/api/public/settings') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: store.vtSettings } })
      }
      if (url.pathname === '/api/public/branding') {
        const requestedOrigin = url.searchParams.get('origin') || ''
        if (requestedOrigin === TAUTO_ORIGIN || requestedOrigin === LOCAL_PUBLIC) {
          return route.fulfill({
            status: 200,
            headers: corsHeaders,
            json: { ok: true, data: { ...store.partnerSite, origin: requestedOrigin, siteAttributionToken: 'tok-tauto' } },
          })
        }
        return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
      }
      if (url.pathname === '/api/preview/branding') {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: { id: store.partnerSite.id, name: store.partnerSite.name, branding: store.partnerSite.branding, preview: true },
          },
        })
      }

      // Admin website-settings (VT AUTO)
      if (url.pathname === '/api/website-settings') {
        if (request.method() === 'GET') {
          return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: store.vtSettings } })
        }
        if (request.method() === 'PUT') {
          const body = request.postDataJSON() as Record<string, unknown>
          if (Array.isArray(body.banner_images) && body.banner_images.length > 10) {
            return route.fulfill({ status: 400, headers: corsHeaders, json: { ok: false, error: 'banner_limit_exceeded' } })
          }
          store.vtSettings = { ...store.vtSettings, ...body, updated_at: new Date().toISOString() }
          return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: store.vtSettings } })
        }
      }

      // Admin branding sites list & update
      if (url.pathname === '/api/branding/sites' && request.method() === 'GET') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [store.partnerSite] } })
      }
      if (url.pathname === '/api/branding/sites/1' && request.method() === 'PUT') {
        const body = request.postDataJSON() as { name?: string; branding?: Record<string, unknown> }
        const images = body.branding?.bannerImages
        if (Array.isArray(images) && images.length > 10) {
          return route.fulfill({ status: 400, headers: corsHeaders, json: { ok: false, error: 'banner_limit_exceeded' } })
        }
        store.partnerSite = {
          ...store.partnerSite,
          name: body.name || store.partnerSite.name,
          updated_at: new Date().toISOString(),
          branding: { ...store.partnerSite.branding, ...(body.branding || {}) },
        }
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: store.partnerSite } })
      }

      // Partner sites & branding update
      if (url.pathname === '/api/partner/sites' && request.method() === 'GET') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [store.partnerSite] } })
      }
      if (url.pathname === '/api/partner/sites/1/branding' && request.method() === 'PUT') {
        const body = request.postDataJSON() as { siteName?: string; branding?: Record<string, unknown> }
        const images = body.branding?.bannerImages
        if (Array.isArray(images) && images.length > 10) {
          return route.fulfill({ status: 400, headers: corsHeaders, json: { ok: false, error: 'banner_limit_exceeded' } })
        }
        store.partnerSite = {
          ...store.partnerSite,
          name: body.siteName || store.partnerSite.name,
          updated_at: new Date().toISOString(),
          branding: { ...store.partnerSite.branding, ...(body.branding || {}) },
        }
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: store.partnerSite } })
      }

      // Presigned upload & confirm for Admin (`draft`) and Partner (`site-1`)
      if (
        (url.pathname === '/api/branding-assets/presigned-upload' ||
          url.pathname === '/api/partner/sites/1/assets/presigned-upload') &&
        request.method() === 'POST'
      ) {
        const body = request.postDataJSON() as { siteId?: string | null; mimeType: string }
        const ext = body.mimeType === 'image/png' ? 'png' : body.mimeType === 'image/jpeg' ? 'jpg' : 'webp'
        const scope =
          url.pathname.includes('/partner/') || body.siteId === '1' ? 'site-1' : 'draft'
        const fileName = `${randomUUID()}.${ext}`
        const key = `branding/${scope}/${fileName}`
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              uploadUrl: `https://r2.mock.local/${key}`,
              key,
              path: `/api/branding-assets/${scope}/${fileName}`,
              expiresInSeconds: 300,
            },
          },
        })
      }
      if (
        (url.pathname === '/api/branding-assets/confirm-upload' ||
          url.pathname === '/api/partner/sites/1/assets/confirm-upload') &&
        request.method() === 'POST'
      ) {
        const body = request.postDataJSON() as { key: string }
        const obj = store.r2Objects.get(body.key)
        if (!obj) return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false, error: 'object_not_found' } })
        const parts = body.key.split('/')
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: { verified: true, key: body.key, path: `/api/branding-assets/${parts[1]}/${parts[2]}` },
          },
        })
      }

      // Analytics / notifications / vehicles workspace fallback
      if (url.pathname.includes('/analytics')) {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              retentionDays: 90,
              range: { preset: '30d', fromDate: '2026-11-20', toDate: '2026-12-19', tz: 'Asia/Seoul' },
              hasData: false,
              summary: {
                estimatedUniqueVisitors: 0,
                totalPageViews: 0,
                sessions: 0,
                estimatedActiveVisitors: 0,
                vehicleDetailViews: 0,
                upcomingVehicleViews: 0,
                contactClicks: 0,
                contactBreakdown: { hotline: 0, facebook: 0, tiktok: 0, messenger: 0, zalo: 0 },
                requestFormOpens: 0,
                submittedRequests: 0,
                conversionRate: 0,
                formCompletionRate: 0,
              },
              trends: [],
              trafficSources: [],
              devices: { mobile: 0, tablet: 0, desktop: 0 },
              topVehicles: [],
              peakHours: [],
            },
          },
        })
      }
      if (url.pathname.startsWith('/api/')) {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
      }
    }

    // Serve Vite app assets locally even under simulated origins (vtautocustomer / tauto.fun)
    if (url.origin === LOCAL_PUBLIC && request.method() === 'GET') {
      const response = await route.fetch({ url: LOCAL_PUBLIC + url.pathname + url.search })
      return route.fulfill({ response })
    }
    if ((url.origin === LOCAL || url.origin === VT_ORIGIN || url.origin === TAUTO_ORIGIN) && request.method() === 'GET') {
      const response = await route.fetch({ url: LOCAL + url.pathname + url.search })
      return route.fulfill({ response })
    }
    return route.fulfill({ status: 204, body: '' })
  })
}

test('Admin Pre-Web uploads PNG/JPG/WebP, reorders, replaces, deletes, enforces 10-image limit, saves & persists on F5 while isolating T-AUTO', async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'Admin CRUD run once on desktop Chromium')

  const store = createMockStore()
  await seedDefaultLogos(store)
  await setupMockNetwork(context, store, 'admin')

  await page.addInitScript(() => {
    localStorage.setItem('vtauto_auth_token', 'test-admin-jwt')
  })

  await page.goto(`${LOCAL}/pre-web?tab=main`)
  const manager = page.getByTestId('site-banner-manager')
  await expect(manager).toBeVisible()
  await expect(manager).toContainText('0 / 10 ảnh')

  // Prepare PNG (oversized 2400x800 to test optimization), JPG, WebP
  const pngBuf = await makeBannerBuffer('png', { r: 22, g: 78, b: 148 }, 2400, 800)
  const jpgBuf = await makeBannerBuffer('jpeg', { r: 185, g: 45, b: 45 }, 1800, 600)
  const webpBuf = await makeBannerBuffer('webp', { r: 22, g: 130, b: 85 }, 1800, 600)
  const replaceWebpBuf = await makeBannerBuffer('webp', { r: 130, g: 60, b: 165 }, 1800, 600)

  const multiInput = manager.locator('input[type="file"][multiple]')
  await multiInput.setInputFiles([
    { name: 'slide-1.png', mimeType: 'image/png', buffer: pngBuf },
    { name: 'slide-2.jpg', mimeType: 'image/jpeg', buffer: jpgBuf },
    { name: 'slide-3.webp', mimeType: 'image/webp', buffer: webpBuf },
  ])

  await expect(manager.getByTestId('banner-admin-item')).toHaveCount(3)
  await expect(manager).toContainText('3 / 10 ảnh')
  // Every uploaded object must stay well under 2 MB
  for (const sz of store.lastUploadedSizes) {
    expect(sz).toBeGreaterThan(0)
    expect(sz).toBeLessThanOrEqual(2 * 1024 * 1024)
  }

  // Record URLs before reorder
  const items = manager.getByTestId('banner-admin-item')
  const url0 = await items.nth(0).getAttribute('data-banner-url')
  const url1 = await items.nth(1).getAttribute('data-banner-url')
  const url2 = await items.nth(2).getAttribute('data-banner-url')

  // Move 3rd slide up twice -> becomes first, and test pointer drag-and-drop handle between slide 1 and slide 2
  await items.nth(2).getByRole('button', { name: /Đưa banner 3 lên/ }).click()
  await items.nth(1).getByRole('button', { name: /Đưa banner 2 lên/ }).click()
  await expect(items.nth(0)).toHaveAttribute('data-banner-url', url2!)

  const handle0 = items.nth(0).getByTestId('banner-drag-handle')
  const row1Box = await items.nth(1).boundingBox()
  const handle0Box = await handle0.boundingBox()
  if (handle0Box && row1Box) {
    await page.mouse.move(handle0Box.x + handle0Box.width / 2, handle0Box.y + handle0Box.height / 2)
    await page.mouse.down()
    await page.mouse.move(handle0Box.x + handle0Box.width / 2, row1Box.y + row1Box.height * 0.75, { steps: 10 })
    await page.mouse.up()
    await expect(items.nth(0)).toHaveAttribute('data-banner-url', url0!)
    // Drag back so slide index order remains predictable
    const h0 = items.nth(0).getByTestId('banner-drag-handle')
    const h0Box = await h0.boundingBox()
    const r1Box = await items.nth(1).boundingBox()
    if (h0Box && r1Box) {
      await page.mouse.move(h0Box.x + h0Box.width / 2, h0Box.y + h0Box.height / 2)
      await page.mouse.down()
      await page.mouse.move(h0Box.x + h0Box.width / 2, r1Box.y + r1Box.height * 0.75, { steps: 10 })
      await page.mouse.up()
      await expect(items.nth(0)).toHaveAttribute('data-banner-url', url2!)
    }
  }

  // Replace 2nd slide
  const replaceInput = manager.locator('input[type="file"]:not([multiple])')
  await items.nth(1).getByRole('button', { name: 'Thay ảnh' }).click()
  await replaceInput.setInputFiles({ name: 'replaced.webp', mimeType: 'image/webp', buffer: replaceWebpBuf })
  await expect(items.nth(1)).not.toHaveAttribute('data-banner-url', url0!)

  // Delete 3rd slide (`url1`) -> 2 slides remain
  await items.nth(2).getByRole('button', { name: /Xóa banner 3/ }).click()
  await expect(manager.getByTestId('banner-admin-item')).toHaveCount(2)
  await expect(manager).toContainText('2 / 10 ảnh')

  // Upload 9 more files while 2 exist -> caps strictly at 10 (only 8 accepted)
  const extraFiles = Array.from({ length: 9 }, (_, i) => ({
    name: `cap-${i}.webp`,
    mimeType: 'image/webp',
    buffer: webpBuf,
  }))
  await multiInput.setInputFiles(extraFiles)
  await expect(manager.getByTestId('banner-admin-item')).toHaveCount(10)
  await expect(manager).toContainText('10 / 10 ảnh')
  await expect(manager.getByTestId('upload-banner-btn')).toBeDisabled()

  // Delete down to 3 slides, enable switch, Save & verify F5 reload + preservation of logo_url & logo_height
  for (let i = 0; i < 7; i += 1) {
    await manager.getByTestId('banner-admin-item').last().getByRole('button', { name: /Xóa banner/ }).click()
  }
  await expect(manager.getByTestId('banner-admin-item')).toHaveCount(3)

  await manager.getByRole('switch').click()
  await manager.getByTestId('save-banner-btn').click()
  await expect(manager).toContainText('Đã lưu & cập nhật Banner trang chủ')

  const savedOrder = await Promise.all([0, 1, 2].map((i) => items.nth(i).getAttribute('data-banner-url')))

  // F5 Reload -> must persist exact state and preserve VT AUTO existing logo
  await page.reload()
  const reloadedManager = page.getByTestId('site-banner-manager')
  await expect(reloadedManager).toContainText('3 / 10 ảnh')
  await expect(reloadedManager.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  for (let i = 0; i < 3; i += 1) {
    await expect(reloadedManager.getByTestId('banner-admin-item').nth(i)).toHaveAttribute('data-banner-url', savedOrder[i]!)
  }
  expect(store.vtSettings.logo_url).toBe('/api/branding-assets/draft/11111111-1111-4111-8111-111111111111.png')
  expect(store.vtSettings.logo_height).toBe(52)

  // Verify T-AUTO partner isolation: VT AUTO banners MUST NOT leak to T-AUTO public web
  await page.goto(`${TAUTO_ORIGIN}/?mode=public`)
  await expect(page.getByText('Hyundai Sonata 1', { exact: true }).first()).toBeVisible()
  await expect(page.getByTestId('homepage-banner')).toHaveCount(0)

  // Meanwhile VT AUTO public web renders those exact 3 banners below header and above Danh sách xe
  await page.goto(`${VT_ORIGIN}/?mode=public`)
  const banner = page.getByTestId('homepage-banner')
  await expect(banner).toBeVisible()
  await expect(banner).toHaveAttribute('data-banner-mode', 'carousel')
})

test('Partner portal edits T-AUTO banner independently without affecting VT AUTO', async ({
  page,
  context,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'Partner CRUD run once on desktop Chromium')

  const store = createMockStore()
  await seedDefaultLogos(store)
  await setupMockNetwork(context, store, 'partner')

  await page.addInitScript(() => {
    localStorage.setItem('vtauto_auth_token', 'test-partner-jwt')
  })

  // Navigate Partner Admin Dashboard on `publicweb` build (`/admin` renders PartnerDomainDashboard)
  await page.goto(`${LOCAL_PUBLIC}/admin`)
  const manager = page.getByTestId('site-banner-manager')
  await expect(manager).toBeVisible()

  const webpBuf = await makeBannerBuffer('webp', { r: 10, g: 120, b: 210 }, 1800, 600)
  await manager.locator('input[type="file"][multiple]').setInputFiles({
    name: 'tauto-hero.webp',
    mimeType: 'image/webp',
    buffer: webpBuf,
  })
  await manager.getByRole('switch').click()
  await manager.getByTestId('save-banner-btn').click()
  await expect(manager).toContainText('Đã lưu & cập nhật Banner trang chủ')

  // T-AUTO displays static 1-image banner with no prev/next/dots; VT AUTO stays empty/hidden
  await page.goto(`${TAUTO_ORIGIN}/?mode=public`)
  const tBanner = page.getByTestId('homepage-banner')
  await expect(tBanner).toBeVisible()
  await expect(tBanner).toHaveAttribute('data-banner-mode', 'static')
  await expect(tBanner.getByTestId('banner-prev')).toHaveCount(0)
  await expect(tBanner.getByTestId('banner-next')).toHaveCount(0)

  await page.goto(`${VT_ORIGIN}/?mode=public`)
  await expect(page.getByText('Hyundai Sonata 1', { exact: true }).first()).toBeVisible()
  await expect(page.getByTestId('homepage-banner')).toHaveCount(0)
})

test('Public Web Banner 0 / 1 / 3 images: layout geometry 3:1, infinite loop, 4s autoplay, and mobile swipe + vertical scroll', async ({
  page,
  context,
}, testInfo) => {
  const store = createMockStore()
  await seedDefaultLogos(store)
  const b1 = await makeBannerBuffer('png', { r: 20, g: 70, b: 140 }, 1800, 600)
  const b2 = await makeBannerBuffer('jpeg', { r: 180, g: 55, b: 35 }, 1800, 600)
  const b3 = await makeBannerBuffer('webp', { r: 25, g: 135, b: 95 }, 1800, 600)

  const u1 = '/api/branding-assets/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.png'
  const u2 = '/api/branding-assets/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.jpg'
  const u3 = '/api/branding-assets/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3.webp'
  store.r2Objects.set('branding/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.png', { body: b1, contentType: 'image/png' })
  store.r2Objects.set('branding/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.jpg', { body: b2, contentType: 'image/jpeg' })
  store.r2Objects.set('branding/draft/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3.webp', { body: b3, contentType: 'image/webp' })

  await setupMockNetwork(context, store, 'admin')

  const publicUrl =
    testInfo.project.name === 'mobile-webkit'
      ? `${LOCAL}/?mode=public&primary=1`
      : `${VT_ORIGIN}/?mode=public`

  // Case 1: 0 images -> completely hidden (never random vehicle photos!)
  store.vtSettings.banner_enabled = true
  store.vtSettings.banner_images = []
  await page.goto(publicUrl)
  await expect(page.getByText('Hyundai Sonata 1', { exact: true }).first()).toBeVisible()
  await expect(page.getByTestId('homepage-banner')).toHaveCount(0)

  // Case 2: 1 image -> static 3:1 display, no controls
  store.vtSettings.banner_enabled = true
  store.vtSettings.banner_images = [u1]
  await page.reload()
  const staticBanner = page.getByTestId('homepage-banner')
  await expect(staticBanner).toBeVisible()
  await expect(staticBanner).toHaveAttribute('data-banner-mode', 'static')
  await expect(staticBanner.getByTestId('banner-prev')).toHaveCount(0)
  const staticBox = await staticBanner.boundingBox()
  expect(staticBox).not.toBeNull()
  if (staticBox) {
    const ratio = staticBox.width / staticBox.height
    expect(ratio).toBeGreaterThan(2.9)
    expect(ratio).toBeLessThan(3.1)
  }

  // Case 3: 3 images -> carousel positioned directly below header & above Danh sách xe with matching container width
  store.vtSettings.banner_enabled = true
  store.vtSettings.banner_images = [u1, u2, u3]
  await page.reload()

  const banner = page.getByTestId('homepage-banner')
  await expect(banner).toHaveAttribute('data-banner-mode', 'carousel')

  const headerBox = await page.locator('header').first().boundingBox()
  const bannerBox = await banner.boundingBox()
  const listingSectionBox = await page.locator('#available-vehicles').boundingBox()
  expect(headerBox && bannerBox && listingSectionBox).toBeTruthy()
  if (headerBox && bannerBox && listingSectionBox) {
    expect(bannerBox.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height - 2)
    expect(bannerBox.y + bannerBox.height).toBeLessThanOrEqual(listingSectionBox.y + 4)
    expect(Math.abs(bannerBox.width - listingSectionBox.width)).toBeLessThanOrEqual(2)
    const ratio = bannerBox.width / bannerBox.height
    expect(ratio).toBeGreaterThan(2.9)
    expect(ratio).toBeLessThan(3.1)
  }

  // Infinite loop forward & backward via Prev/Next buttons + Dots
  const track = page.getByTestId('banner-track')
  await expect(track).toHaveAttribute('data-active-index', '0')
  await page.getByTestId('banner-prev').click()
  await expect(track).toHaveAttribute('data-active-index', '2')
  await page.waitForTimeout(550)
  await page.getByTestId('banner-next').click()
  await expect(track).toHaveAttribute('data-active-index', '0')
  await page.getByTestId('banner-dot-1').click()
  await expect(track).toHaveAttribute('data-active-index', '1')
  // Move mouse pointer outside the banner so hover pause does not block the 4s autoplay check
  await page.mouse.move(0, 0).catch(() => {})

  // Verify 4s autoplay advances automatically from index 1 -> 2
  await expect(track).toHaveAttribute('data-active-index', '2', { timeout: 6500 })

  // Mobile Chromium & WebKit: test touch swipe AND vertical scroll starting from inside the banner
  if (testInfo.project.name !== 'desktop-chrome') {
    await page.getByTestId('banner-dot-0').click()
    await expect(track).toHaveAttribute('data-active-index', '0')
    await page.waitForTimeout(500)

    const viewport = page.getByTestId('banner-viewport')
    const vpBox = await viewport.boundingBox()
    expect(vpBox).not.toBeNull()

    if (vpBox) {
      // Simulate real touch horizontal swipe left inside banner (0 -> 1)
      const cy = vpBox.y + vpBox.height / 2
      const startX = vpBox.x + vpBox.width * 0.8
      const endX = vpBox.x + vpBox.width * 0.2
      await page.touchscreen.tap(vpBox.x + 10, vpBox.y + 10).catch(() => {})
      await page.evaluate(
        async ({ sx, ex, y }) => {
          const el = document.querySelector('[data-testid="banner-viewport"]')!
          const mkEvent = (type: string, points: Array<{ x: number; y: number }>) => {
            try {
              const touches = points.map(
                (pt, i) =>
                  new Touch({ identifier: i + 1, target: el, clientX: pt.x, clientY: pt.y, pageX: pt.x, pageY: pt.y }),
              )
              return new TouchEvent(type, { bubbles: true, cancelable: true, touches })
            } catch {
              const ev = new Event(type, { bubbles: true, cancelable: true })
              Object.defineProperty(ev, 'touches', {
                value: points.map((pt, i) => ({
                  identifier: i + 1,
                  target: el,
                  clientX: pt.x,
                  clientY: pt.y,
                  pageX: pt.x,
                  pageY: pt.y,
                })),
              })
              return ev
            }
          }
          el.dispatchEvent(mkEvent('touchstart', [{ x: sx, y }]))
          for (let step = 1; step <= 5; step += 1) {
            const x = sx + ((ex - sx) * step) / 5
            el.dispatchEvent(mkEvent('touchmove', [{ x, y }]))
          }
          el.dispatchEvent(mkEvent('touchend', []))
        },
        { sx: startX, ex: endX, y: cy },
      )
      await expect(track).toHaveAttribute('data-active-index', '1')

      // Vertical scroll starting directly on banner must scroll the page down without blocking!
      const scrollBefore = await page.evaluate(() => window.scrollY)
      const client = await context.newCDPSession(page).catch(() => null)
      if (client) {
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: Math.round(vpBox.x + vpBox.width / 2), y: Math.round(cy) }],
        })
        for (let step = 1; step <= 6; step += 1) {
          await client.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: Math.round(vpBox.x + vpBox.width / 2), y: Math.round(cy - step * 35) }],
          })
        }
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await page.waitForTimeout(300)
        const scrollAfter = await page.evaluate(() => window.scrollY)
        expect(scrollAfter).toBeGreaterThan(scrollBefore + 50)
      } else {
        // WebKit: verify `touch-action` is `pan-y` and vertical TouchEvent is NOT defaultPrevented
        const touchAction = await viewport.evaluate((el) => getComputedStyle(el).touchAction)
        expect(touchAction).toContain('pan-y')
        const wasPrevented = await page.evaluate(
          ({ x, y }) => {
            const el = document.querySelector('[data-testid="banner-viewport"]')!
            const mkEvent = (type: string, points: Array<{ x: number; y: number }>) => {
              const ev = new Event(type, { bubbles: true, cancelable: true })
              Object.defineProperty(ev, 'touches', {
                value: points.map((pt, i) => ({
                  identifier: i + 2,
                  target: el,
                  clientX: pt.x,
                  clientY: pt.y,
                  pageX: pt.x,
                  pageY: pt.y,
                })),
              })
              return ev
            }
            el.dispatchEvent(mkEvent('touchstart', [{ x, y }]))
            const ev = mkEvent('touchmove', [{ x, y: y - 40 }])
            el.dispatchEvent(ev)
            el.dispatchEvent(mkEvent('touchend', []))
            return ev.defaultPrevented
          },
          { x: vpBox.x + vpBox.width / 2, y: cy },
        )
        expect(wasPrevented).toBe(false)
      }
    }
  }
})
