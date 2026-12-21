import { test, expect, type BrowserContext } from '@playwright/test'
import sharp from 'sharp'

const LOCAL_ADMIN = 'http://127.0.0.1:5305'
const LOCAL_PUBLIC = 'http://127.0.0.1:5306'
const VT_ORIGIN = 'https://vtautocustomer.vercel.app'

let cachedPng: Buffer | null = null
async function getMockPng(): Promise<Buffer> {
  if (!cachedPng) {
    cachedPng = await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 3,
        background: { r: 20, g: 36, b: 62 },
      },
    })
      .png()
      .toBuffer()
  }
  return cachedPng
}

interface MockAboutState {
  aboutConfig: Record<string, unknown>
  trackedPages: string[]
  lastAboutPutPayload: Record<string, unknown> | null
  siteMode: 'vtauto' | 'tauto'
}

const VEHICLES = [
  { id: 'v-1', model: 'Kia K8 Signature', brand: 'KIA', year: 2023, fuelType: 'Hybrid', mileage: '2.4', sellPrice: 31900000, updatedAt: '2026-12-20' },
  { id: 'v-2', model: 'Hyundai Sonata DN8', brand: 'HYUNDAI', year: 2021, fuelType: 'Xăng', mileage: '5.8', sellPrice: 17500000, updatedAt: '2026-12-20' },
]

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
}

async function setupRoutes(context: BrowserContext, state: MockAboutState) {
  const png = await getMockPng()
  await context.routeWebSocket('**/*', (ws) => ws.close())

  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const apiPath = url.pathname.replace(/^\/functions\/v1\/vtauto-api/, '')

    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders })
      return
    }

    if (url.origin === 'https://r2-mock.local' && req.method() === 'PUT') {
      await route.fulfill({ status: 200, headers: corsHeaders })
      return
    }

    if (apiPath === '/api/branding-assets/presigned-upload' && req.method() === 'POST') {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            uploadUrl: 'https://r2-mock.local/upload',
            key: 'branding/draft/11111111-1111-4111-8111-111111111111.png',
            path: '/api/branding-assets/draft/11111111-1111-4111-8111-111111111111.png',
          },
        },
      })
      return
    }

    if (apiPath === '/api/branding-assets/confirm-upload' && req.method() === 'POST') {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            verified: true,
            path: '/api/branding-assets/draft/11111111-1111-4111-8111-111111111111.png',
          },
        },
      })
      return
    }

    if (apiPath.startsWith('/api/branding-assets/')) {
      await route.fulfill({
        status: 200,
        headers: { ...corsHeaders, 'content-type': 'image/png' },
        body: png,
      })
      return
    }

    if (!apiPath.startsWith('/api/')) {
      if (url.origin === VT_ORIGIN) {
        const localUrl = req.url().replace(url.origin, LOCAL_PUBLIC)
        try {
          const resp = await route.fetch({ url: localUrl })
          const body = await resp.body()
          await route.fulfill({
            status: resp.status(),
            headers: resp.headers(),
            body,
          })
        } catch {
          await route.abort().catch(() => undefined)
        }
        return
      }
      await route.continue()
      return
    }

    if (apiPath === '/api/auth/me') {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            user: {
              id: '00000000-0000-4000-8000-000000000001',
              name: 'VT Admin',
              fullName: 'VT Admin',
              email: 'admin@vtauto.kr',
              role: 'admin',
              status: 'approved',
              disabled: false,
            },
          },
        },
      })
      return
    }

    if (apiPath === '/api/public/settings') {
      const vtSettings = {
        id: 1,
        site_code: 'vtauto',
        ui_version: 'vtauto-v2',
        previous_ui_version: 'vtauto-v1',
        auto_update_ui: false,
        site_name: 'VT AUTO',
        slogan: 'XE CŨ TẠI HÀN QUỐC',
        logo_url: `${LOCAL_PUBLIC}/api/branding-assets/draft/22222222-2222-4222-8222-222222222222.png`,
        logo_height: 44,
        address1: '대전광역시 유성구 유성대로 510, 339호',
        address2: '경기 수원시 권선구 세화로 49, 8호',
        phone_display: '010-2592-5885',
        phone_raw: '+821025925885',
        banner_enabled: false,
        banner_images: [],
        car_request_enabled: true,
        about_config: state.aboutConfig,
      }
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: { ok: true, data: vtSettings },
      })
      return
    }

    if (apiPath === '/api/public/branding') {
      const originParam = url.searchParams.get('origin') || ''
      if (originParam === LOCAL_PUBLIC || state.siteMode === 'tauto') {
        await route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              id: '1',
              brand_key: 't_auto',
              origin: originParam || LOCAL_PUBLIC,
              name: 'T-AUTO',
              enabled: true,
              uiVersion: 'tauto-v1',
              autoUpdateUi: false,
              siteAttributionToken: 'tok-1',
              branding: {
                siteName: 'T-AUTO',
                slogan: 'T-AUTO Partner',
                logoUrl: `${LOCAL_PUBLIC}/api/branding-assets/draft/22222222-2222-4222-8222-222222222222.png`,
                logoHeight: 44,
                phoneDisplay: '010-8888-9999',
                phoneRaw: '+821088889999',
                themePreset: 'neon-sport',
                primaryColor: '#2563eb',
              },
            },
          },
        })
        return
      }
      await route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
      return
    }

    if (apiPath === '/api/public/vehicles') {
      await route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: VEHICLES } })
      return
    }

    if (apiPath === '/api/public/upcoming-vehicles' || apiPath === '/api/public/images' || apiPath === '/api/public/options') {
      await route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
      return
    }

    if (apiPath === '/api/public/analytics/event') {
      try {
        const payload = req.postDataJSON() as { eventType?: string; pagePath?: string }
        if (payload?.eventType === 'page_view' && payload.pagePath) {
          state.trackedPages.push(payload.pagePath)
        }
      } catch {
        // ignore
      }
      await route.fulfill({ status: 202, headers: corsHeaders, json: { ok: true } })
      return
    }

    if (apiPath === '/api/website-settings/about' && req.method() === 'PUT') {
      const payload = req.postDataJSON() as Record<string, unknown>
      state.aboutConfig = payload
      state.lastAboutPutPayload = payload
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: { ok: true, data: { about_config: payload } },
      })
      return
    }

    if (apiPath === '/api/website-settings' && req.method() === 'GET') {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            id: 1,
            site_code: 'vtauto',
            ui_version: 'vtauto-v2',
            previous_ui_version: 'vtauto-v1',
            auto_update_ui: false,
            site_name: 'VT AUTO',
            slogan: 'XE CŨ TẠI HÀN QUỐC',
            logo_url: `${LOCAL_PUBLIC}/api/branding-assets/draft/22222222-2222-4222-8222-222222222222.png`,
            logo_height: 44,
            address1: '대전광역시 유성구 유성대로 510, 339호',
            address2: '경기 수원시 권선구 세화로 49, 8호',
            phone_display: '010-2592-5885',
            phone_raw: '+821025925885',
            banner_enabled: false,
            banner_images: [],
            about_config: state.aboutConfig,
          },
        },
      })
      return
    }

    if (apiPath === '/api/branding/sites') {
      await route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
      return
    }

    if (apiPath.includes('/analytics')) {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            retentionDays: 90,
            range: { preset: '30d', fromDate: '2026-11-20', toDate: '2026-12-21', tz: 'Asia/Seoul' },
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
      return
    }

    await route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
  })
}

test('VT AUTO /about renders all A-G sections, hides empty album/policies, works on direct load + reload + navigation + analytics', async ({ page, context }, testInfo) => {
  const isMobile = testInfo.project.name.startsWith('mobile-')
  const state: MockAboutState = {
    aboutConfig: { enabled: true },
    trackedPages: [],
    lastAboutPutPayload: null,
    siteMode: 'vtauto',
  }
  await setupRoutes(context, state)

  await page.addInitScript(() => {
    localStorage.setItem('vtauto_welcome_dismissed_at', String(Date.now()))
    Object.defineProperty(navigator, 'webdriver', { get: () => false })
  })

  // 1. Load homepage -> verify nav item exists -> navigate to /about
  const startUrl = isMobile && testInfo.project.name === 'mobile-webkit' ? `${LOCAL_PUBLIC}/?mode=public&primary=1` : `${VT_ORIGIN}/`
  await page.goto(startUrl)
  await expect(page.locator('[data-ui-family="v2"][data-site-code="vtauto"]')).toBeVisible()

  if (isMobile) {
    await page.getByRole('button', { name: 'Mở menu' }).click()
    const mobileAbout = page.locator('#vt-mobile-menu').getByRole('link', { name: 'Về VT AUTO' })
    await expect(mobileAbout).toBeVisible()
    await mobileAbout.click()
  } else {
    const aboutLink = page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Về VT AUTO' })
    await expect(aboutLink).toBeVisible()
    await aboutLink.click()
  }

  await expect(page).toHaveURL(/\/about/)
  await expect(page.getByRole('heading', { level: 1, name: 'VT AUTO – Đồng hành cùng bạn trên mọi hành trình.' })).toBeVisible()

  // Empty album & draft policies must be completely hidden (no empty placeholder)
  await expect(page.getByRole('heading', { name: 'Hình ảnh thực tế tại VT AUTO' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Chính sách mua bán và bảo hành' })).toHaveCount(0)

  // 6 Why cards + 5 Process steps + 2 Offices + Bottom CTA
  await expect(page.getByRole('heading', { name: 'Tại sao lựa chọn VT AUTO?' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Quy trình mua xe' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'VT AUTO – Daejeon' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'VT AUTO – Suwon' })).toBeVisible()
  await expect(page.getByText('대전광역시 유성구 유성대로 510, 339호').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bạn đang tìm một chiếc xe phù hợp tại Hàn Quốc?' })).toBeVisible()

  // Centered headings, borderless 5-step process icons/arrows, and centered 5th step on mobile 2-col grid
  const uiLayoutCheck = await page.evaluate(() => {
    const hWhy = document.getElementById('about-why-heading')!
    const hProc = document.getElementById('about-process-heading')!
    const hOff = document.getElementById('about-offices-heading')!
    const step1 = document.querySelector('[data-testid="about-process-step-1"]')!
    const step5 = document.querySelector('[data-testid="about-process-step-5"]')!
    const list = document.querySelector('[data-testid="about-process-steps"]')!
    const arrows = Array.from(document.querySelectorAll('[data-testid="about-process-arrow"]'))
    const visibleArrows = arrows.filter((el) => getComputedStyle(el.parentElement!).display !== 'none').length
    const step1Svg = step1.querySelector('svg')!
    const step1Box = step1Svg.getBoundingClientRect()
    const listBox = list.getBoundingClientRect()
    const step5Box = step5.getBoundingClientRect()
    const listCenter = listBox.left + listBox.width / 2
    const step5Center = step5Box.left + step5Box.width / 2
    return {
      whyAlign: getComputedStyle(hWhy).textAlign,
      procAlign: getComputedStyle(hProc).textAlign,
      offAlign: getComputedStyle(hOff).textAlign,
      step1Border: getComputedStyle(step1).borderTopWidth,
      step1IconW: Math.round(step1Box.width),
      visibleArrows,
      step5CenterDiff: Math.abs(listCenter - step5Center),
    }
  })
  expect(uiLayoutCheck.whyAlign).toBe('center')
  expect(uiLayoutCheck.procAlign).toBe('center')
  expect(uiLayoutCheck.offAlign).toBe('center')
  expect(uiLayoutCheck.step1Border).toBe('0px')
  if (isMobile) {
    expect(uiLayoutCheck.visibleArrows).toBe(0)
    expect(uiLayoutCheck.step5CenterDiff).toBeLessThan(8)
  } else {
    expect(uiLayoutCheck.visibleArrows).toBe(4)
    expect(uiLayoutCheck.step1IconW).toBeGreaterThanOrEqual(64)
  }

  // Analytics tracked /about when running on real non-local origin
  if (testInfo.project.name !== 'mobile-webkit') {
    await expect.poll(() => state.trackedPages.includes('/about')).toBe(true)
  }

  // Direct reload preserves /about without redirecting
  await page.reload()
  await expect(page).toHaveURL(/\/about/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  // Horizontal overflow check at project width & 360px on mobile
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 })
    const overflow360 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow360).toBeLessThanOrEqual(0)
    await page.setViewportSize({ width: 390, height: 844 })
  }

  // Open CarRequestModal from bottom CTA
  await page.getByRole('button', { name: 'Tìm xe theo yêu cầu' }).first().click()
  const modal = page.getByRole('dialog')
  await expect(modal).toBeVisible()
  await modal.getByRole('button', { name: /Đóng/i }).click()
  await expect(modal).toHaveCount(0)

  // Back to vehicle list & browser Back button restores /about
  await page.getByRole('link', { name: /Xem danh sách xe/i }).first().click()
  await expect(page).not.toHaveURL(/\/about/)
  await page.goBack()
  await expect(page).toHaveURL(/\/about/)
})

test('Album lightbox, published policies, and T-AUTO V1 isolation work cleanly', async ({ page, context }, testInfo) => {
  const isMobile = testInfo.project.name.startsWith('mobile-')
  const state: MockAboutState = {
    aboutConfig: {
      enabled: true,
      heroEnabled: true,
      heroTitle: 'VT AUTO – Đồng hành cùng bạn trên mọi hành trình.',
      heroBody: 'Giới thiệu thử nghiệm.',
      heroImageUrl: `${LOCAL_PUBLIC}/api/branding-assets/draft/33333333-3333-4333-8333-333333333333.png`,
      albumEnabled: true,
      albumTitle: 'Hình ảnh thực tế tại VT AUTO',
      albumPhotos: [
        { id: 'img-1', url: `${LOCAL_PUBLIC}/api/branding-assets/draft/44444444-4444-4444-8444-444444444444.png`, caption: 'Văn phòng Daejeon', category: 'office' },
        { id: 'img-2', url: `${LOCAL_PUBLIC}/api/branding-assets/draft/55555555-5555-4555-8555-555555555555.png`, caption: 'Bãi xe VT AUTO', category: 'lot' },
      ],
      policiesEnabled: true,
      policiesTitle: 'Chính sách mua bán và bảo hành',
      policies: [
        { id: 'pol-deposit', title: 'Chính sách đặt cọc', content: 'Hoàn cọc theo thỏa thuận hợp đồng.', enabled: true },
        { id: 'pol-warranty', title: 'Chính sách bảo hành', content: '', enabled: true },
        { id: 'pol-hidden', title: 'Bản nháp nội bộ', content: 'Không được lộ', enabled: false },
      ],
    },
    trackedPages: [],
    lastAboutPutPayload: null,
    siteMode: 'vtauto',
  }
  await setupRoutes(context, state)

  await page.goto(`${LOCAL_PUBLIC}/about?mode=public&primary=1`)
  await expect(page.getByRole('heading', { name: 'Hình ảnh thực tế tại VT AUTO' })).toBeVisible()
  await page.getByRole('button', { name: 'Văn phòng Daejeon' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Only enabled & non-empty policy appears
  await expect(page.getByRole('button', { name: 'Chính sách đặt cọc' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Chính sách bảo hành' })).toHaveCount(0)
  await expect(page.getByText('Không được lộ')).toHaveCount(0)
  await page.getByRole('button', { name: 'Chính sách đặt cọc' }).click()
  await expect(page.getByText('Hoàn cọc theo thỏa thuận hợp đồng.')).toBeVisible()

  // Switch to T-AUTO (tauto-v1): no Về VT AUTO nav, /about safely redirects to /
  state.siteMode = 'tauto'
  await page.goto(`${LOCAL_PUBLIC}/`)
  await expect(page.locator('[data-ui-family="v1"][data-site-code="t_auto"]')).toBeVisible()
  if (isMobile) {
    await page.getByRole('button', { name: 'Mở menu' }).click()
    await expect(page.getByRole('link', { name: 'Về VT AUTO' })).toHaveCount(0)
  } else {
    await expect(page.getByRole('link', { name: 'Về VT AUTO' })).toHaveCount(0)
  }
  await page.goto(`${LOCAL_PUBLIC}/about`)
  await expect(page).not.toHaveURL(/\/about/)
})

test('Pre-Web Admin Giới thiệu tab saves config & uploads photo via R2 (Desktop)', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'Pre-Web Admin check runs once on Desktop')

  const png = await getMockPng()
  const state: MockAboutState = {
    aboutConfig: { enabled: true },
    trackedPages: [],
    lastAboutPutPayload: null,
    siteMode: 'vtauto',
  }
  await setupRoutes(context, state)

  await page.addInitScript(() => {
    localStorage.setItem('vtauto_auth_token', 'admin-token')
  })

  await page.goto(`${LOCAL_ADMIN}/pre-web?tab=main`)
  await page.getByRole('button', { name: 'Giới thiệu' }).click()
  await expect(page.getByText('Trang giới thiệu “Về VT AUTO” (/about)')).toBeVisible()

  // Upload hero photo via file input (.nth(1) — .first() is OG image upload)
  const heroUpload = page.locator('input[type="file"][accept*="image/png"]').nth(1)
  await heroUpload.setInputFiles({
    name: 'hero-cover.png',
    mimeType: 'image/png',
    buffer: png,
  })
  await expect(page.getByText('Đã tải ảnh lên R2 — bấm "Lưu trang giới thiệu" để xuất bản.')).toBeVisible()

  // Save configuration
  await page.getByRole('button', { name: 'Lưu trang giới thiệu' }).click()
  await expect(page.getByText('Đã lưu & cập nhật trang Giới thiệu VT AUTO.')).toBeVisible()
  expect(state.lastAboutPutPayload).toBeTruthy()
  expect(String(state.lastAboutPutPayload?.heroImageUrl || '')).toContain('/api/branding-assets/draft/')
})
