import { test, expect, type BrowserContext } from '@playwright/test'
import sharp from 'sharp'

const LOCAL_ADMIN = 'http://127.0.0.1:5303'
const LOCAL_PUBLIC = 'http://127.0.0.1:5304'
const TAUTO_ORIGIN = 'https://tauto.fun'

interface MockState {
  vtSettings: {
    id: number
    site_code: string
    ui_version: string
    previous_ui_version: string | null
    auto_update_ui: boolean
    site_name: string
    slogan: string
    logo_url: string
    logo_height: number
    banner_enabled: boolean
    banner_images: string[]
    phone_display: string
    phone_raw: string
    car_request_enabled: boolean
  }
  partnerSite: {
    id: string
    brand_key: string
    origin: string
    name: string
    status: 'active'
    enabled: true
    ui_version: string
    previous_ui_version: string | null
    auto_update_ui: boolean
    updated_at: string
    branding: Record<string, unknown>
  }
  createdSites: Array<Record<string, unknown>>
  directPartnerVersionRejected: boolean
}

function createState(): MockState {
  return {
    vtSettings: {
      id: 1,
      site_code: 'vtauto',
      ui_version: 'vtauto-v2',
      previous_ui_version: 'vtauto-v1',
      auto_update_ui: false,
      site_name: 'VT AUTO',
      slogan: 'Xe cũ uy tín',
      logo_url: `${LOCAL_PUBLIC}/api/mock-logo.png`,
      logo_height: 52,
      banner_enabled: false,
      banner_images: [],
      phone_display: '010-2592-5885',
      phone_raw: '+821025925885',
      car_request_enabled: false,
    },
    partnerSite: {
      id: '1',
      brand_key: 't_auto',
      origin: TAUTO_ORIGIN,
      name: 'T-AUTO',
      status: 'active',
      enabled: true,
      ui_version: 'tauto-v1',
      previous_ui_version: null,
      auto_update_ui: false,
      updated_at: '2026-12-21T00:00:00.000Z',
      branding: {
        siteName: 'T-AUTO',
        slogan: 'T-AUTO Partner',
        logoUrl: `${LOCAL_PUBLIC}/api/mock-logo.png`,
        logoHeight: 50,
        phoneDisplay: '010-8888-9999',
        phoneRaw: '+821088889999',
        themePreset: 'neon-sport',
        primaryColor: '#2563eb',
      },
    },
    createdSites: [],
    directPartnerVersionRejected: false,
  }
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

let cachedPng: Buffer | null = null
async function getLogoPng() {
  if (!cachedPng) {
    cachedPng = await sharp({ create: { width: 160, height: 50, channels: 4, background: { r: 20, g: 36, b: 62, alpha: 1 } } }).png().toBuffer()
  }
  return cachedPng
}

async function setupRoutes(context: BrowserContext, state: MockState, role: 'admin' | 'partner') {
  const logoBuf = await getLogoPng()
  await context.routeWebSocket('**/*', (ws) => ws.close())

  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const apiPath = url.pathname.replace(/^\/functions\/v1\/vtauto-api/, '')

    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders })
    if (apiPath === '/api/mock-logo.png') return route.fulfill({ status: 200, headers: { ...corsHeaders, 'content-type': 'image/png' }, body: logoBuf })

    if (apiPath.startsWith('/api/')) {
      if (apiPath === '/api/auth/me') {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              user:
                role === 'admin'
                  ? { id: 'adm-1', name: 'Admin VT', fullName: 'Admin VT', email: 'admin@vtauto.kr', role: 'admin', status: 'approved', disabled: false }
                  : { id: 'prt-1', name: 'Partner T-AUTO', fullName: 'Partner T-AUTO', email: 'partner@tauto.fun', role: 'partner', status: 'approved', disabled: false, managedSitesCount: 1 },
            },
          },
        })
      }

      if (apiPath === '/api/public/vehicles') return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: VEHICLES } })
      if (apiPath === '/api/public/upcoming-vehicles' || apiPath === '/api/public/images' || apiPath === '/api/public/options') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
      }
      if (apiPath === '/api/public/settings') return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: state.vtSettings } })

      if (apiPath === '/api/public/branding') {
        const originParam = url.searchParams.get('origin') || ''
        if (originParam === TAUTO_ORIGIN || originParam === LOCAL_PUBLIC) {
          return route.fulfill({
            status: 200,
            headers: corsHeaders,
            json: {
              ok: true,
              data: {
                id: state.partnerSite.id,
                brand_key: state.partnerSite.brand_key,
                origin: originParam,
                name: state.partnerSite.name,
                enabled: true,
                uiVersion: state.partnerSite.ui_version,
                autoUpdateUi: state.partnerSite.auto_update_ui,
                branding: state.partnerSite.branding,
                siteAttributionToken: 'tok-1',
              },
            },
          })
        }
        return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
      }

      if (apiPath === '/api/website-settings' && req.method() === 'GET') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: state.vtSettings } })
      }

      if (apiPath === '/api/website-settings/ui-version' && req.method() === 'PUT') {
        if (role !== 'admin') return route.fulfill({ status: 403, headers: corsHeaders, json: { ok: false, error: 'forbidden' } })
        const body = req.postDataJSON() as { uiVersion?: string; autoUpdateUi?: boolean; rollback?: boolean }
        if (body.rollback && state.vtSettings.previous_ui_version) {
          const prev = state.vtSettings.ui_version
          state.vtSettings.ui_version = state.vtSettings.previous_ui_version
          state.vtSettings.previous_ui_version = prev
          state.vtSettings.auto_update_ui = false
        } else {
          if (body.uiVersion && body.uiVersion !== state.vtSettings.ui_version) {
            state.vtSettings.previous_ui_version = state.vtSettings.ui_version
            state.vtSettings.ui_version = body.uiVersion
          }
          if (typeof body.autoUpdateUi === 'boolean') {
            state.vtSettings.auto_update_ui = body.autoUpdateUi
          }
        }
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: state.vtSettings } })
      }

      if (apiPath === '/api/branding/sites' && req.method() === 'GET') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [state.partnerSite, ...state.createdSites] } })
      }
      if (apiPath === '/api/branding/sites' && req.method() === 'POST') {
        if (role !== 'admin') return route.fulfill({ status: 403, headers: corsHeaders, json: { ok: false, error: 'forbidden' } })
        const body = req.postDataJSON() as Record<string, unknown>
        const nextSite = {
          id: String(10 + state.createdSites.length + 1),
          brand_key: String(body.brand_key || ''),
          origin: body.origin ?? null,
          name: String(body.name || ''),
          status: 'draft',
          enabled: false,
          ui_version: String(body.ui_version || 'v1'),
          previous_ui_version: null,
          auto_update_ui: false,
          updated_at: new Date().toISOString(),
          branding: (body.branding as Record<string, unknown>) || { siteName: String(body.name || '') },
        }
        state.createdSites.push(nextSite)
        return route.fulfill({ status: 201, headers: corsHeaders, json: { ok: true, data: nextSite } })
      }
      if (apiPath.startsWith('/api/preview/sites/') && apiPath.endsWith('/token')) {
        const sid = apiPath.split('/')[4]
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: { token: `preview-${sid}` } } })
      }
      if (apiPath === '/api/preview/branding') {
        const auth = req.headers().authorization || ''
        const sid = auth.replace(/^Bearer\s+preview-/i, '').trim()
        const target = [state.partnerSite, ...state.createdSites].find((s) => String(s.id) === sid)
        if (!target) return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              id: target.id,
              brand_key: target.brand_key,
              name: target.name,
              uiVersion: target.ui_version,
              autoUpdateUi: Boolean(target.auto_update_ui),
              branding: target.branding,
              preview: true,
            },
          },
        })
      }

      if (apiPath === '/api/branding/sites/1/ui-version' && req.method() === 'PUT') {
        if (role !== 'admin') {
          state.directPartnerVersionRejected = true
          return route.fulfill({ status: 403, headers: corsHeaders, json: { ok: false, error: 'forbidden' } })
        }
        const body = req.postDataJSON() as { uiVersion?: string; autoUpdateUi?: boolean; rollback?: boolean }
        if (body.rollback && state.partnerSite.previous_ui_version) {
          const prev = state.partnerSite.ui_version
          state.partnerSite.ui_version = state.partnerSite.previous_ui_version
          state.partnerSite.previous_ui_version = prev
          state.partnerSite.auto_update_ui = false
        } else {
          if (body.uiVersion && body.uiVersion !== state.partnerSite.ui_version) {
            state.partnerSite.previous_ui_version = state.partnerSite.ui_version
            state.partnerSite.ui_version = body.uiVersion
          }
          if (typeof body.autoUpdateUi === 'boolean') {
            state.partnerSite.auto_update_ui = body.autoUpdateUi
            if (body.autoUpdateUi && state.partnerSite.ui_version !== 'v2') {
              state.partnerSite.previous_ui_version = state.partnerSite.ui_version
              state.partnerSite.ui_version = 'v2'
            }
          }
        }
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: state.partnerSite } })
      }

      if (apiPath.includes('/analytics')) {
        return route.fulfill({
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
      }

      if (apiPath === '/api/partner/sites') {
        return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [state.partnerSite] } })
      }
      if (apiPath === '/api/partner/sites/1/ui-version') {
        state.directPartnerVersionRejected = true
        return route.fulfill({ status: 403, headers: corsHeaders, json: { ok: false, error: 'forbidden' } })
      }

      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
    }

    if ((url.origin === LOCAL_PUBLIC || url.origin === TAUTO_ORIGIN) && req.method() === 'GET') {
      const response = await route.fetch({ url: LOCAL_PUBLIC + url.pathname + url.search })
      return route.fulfill({ response })
    }
    if (url.origin === LOCAL_ADMIN && req.method() === 'GET') {
      const response = await route.fetch({ url: LOCAL_ADMIN + url.pathname + url.search })
      return route.fulfill({ response })
    }
    return route.fulfill({ status: 204, body: '' })
  })
}

test('Admin Pre-Web manages VT AUTO V2 and T-AUTO V1 independently + rollback + auto-update', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'Pre-Web management runs on desktop Chromium')
  const state = createState()
  await setupRoutes(context, state, 'admin')
  await page.addInitScript(() => localStorage.setItem('vtauto_auth_token', 'admin-token'))

  // 1. Verify VT AUTO public renders V2 and T-AUTO renders V1 simultaneously with identical shared inventory
  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  await expect(page.locator('[data-ui-family="v2"]')).toBeVisible()
  await expect(page.locator('[data-site-code="vtauto"][data-ui-version="vtauto-v2"]')).toBeVisible()
  await expect(page.getByText('Kia K8 Signature')).toBeVisible()

  await page.goto(`${TAUTO_ORIGIN}/`)
  await expect(page.locator('[data-ui-family="v1"]')).toBeVisible()
  await expect(page.locator('[data-site-code="t_auto"][data-ui-version="tauto-v1"]')).toBeVisible()
  await expect(page.getByText('Kia K8 Signature')).toBeVisible()

  // 2. Open Pre-Web -> VT AUTO (?tab=main) -> Cài đặt -> Quản lý giao diện
  await page.goto(`${LOCAL_ADMIN}/pre-web?tab=main`)
  await expect(page.getByRole('button', { name: 'Cài đặt' })).toBeVisible()
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await expect(page.getByTestId('ui-site-code')).toHaveText('vtauto')
  await expect(page.getByTestId('ui-current-version')).toHaveText('vtauto-v2')

  // Switch VT AUTO manually to vtauto-v1 and rollback
  await page.getByTestId('ui-version-select').selectOption('vtauto-v1')
  await page.getByTestId('ui-version-apply-btn').click()
  await expect(page.getByTestId('ui-current-version')).toHaveText('vtauto-v1')

  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  await expect(page.locator('[data-ui-family="v1"][data-ui-version="vtauto-v1"]')).toBeVisible()

  await page.goto(`${LOCAL_ADMIN}/pre-web?tab=main`)
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByTestId('ui-version-rollback-btn').click()
  await expect(page.getByTestId('ui-current-version')).toHaveText('vtauto-v2')

  // 3. Open Pre-Web -> Web T-AUTO -> Cài đặt -> auto_update_ui defaults OFF, upgrade & rollback
  await page.getByRole('button', { name: 'Web T-AUTO' }).click()
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await expect(page.getByTestId('ui-site-code')).toHaveText('t_auto')
  await expect(page.getByTestId('ui-current-version')).toHaveText('tauto-v1')
  await expect(page.getByTestId('ui-auto-update-switch')).toHaveAttribute('aria-checked', 'false')

  // Switch auto-update ON -> T-AUTO updates cleanly to v2 without changing VT AUTO or vehicles
  await page.getByTestId('ui-auto-update-switch').click()
  await expect(page.getByTestId('ui-current-version')).toHaveText('v2')
  await page.getByTestId('ui-version-rollback-btn').click()
  await expect(page.getByTestId('ui-current-version')).toHaveText('tauto-v1')

  // 4. Quick create new partner site ("+ Thêm website") using V2 template without domain
  await page.getByRole('button', { name: 'Thêm website' }).click()
  await expect(page.getByTestId('quick-create-site-form')).toBeVisible()
  // Default template is v1; Website Builder old editor must not be present
  await expect(page.getByTestId('quick-ui-template-v1')).toHaveAttribute('aria-pressed', 'true')

  // Type duplicate brand_key ('t_auto') -> warns and disables submit
  await page.getByTestId('quick-site-name-input').fill('Auto Seoul 88')
  await expect(page.getByTestId('quick-site-code-input')).toHaveValue('auto_seoul_88')
  await page.getByTestId('quick-site-code-input').fill('t_auto')
  await expect(page.getByTestId('quick-create-site-form')).toContainText('đã tồn tại')
  await expect(page.getByTestId('quick-create-site-submit')).toBeDisabled()

  // Switch back to unique code + pick V2 template + submit
  await page.getByTestId('quick-site-code-input').fill('auto_seoul_88')
  await page.getByTestId('quick-ui-template-v2').click()
  await expect(page.getByTestId('quick-ui-template-v2')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('quick-create-site-submit').click()

  // Automatically switches to new site workspace ('Web Auto Seoul 88') with standard 4 tabs
  await expect(page.getByRole('button', { name: 'Tổng quan' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Liên hệ & Mạng xã hội' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tài khoản' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cài đặt' })).toBeVisible()

  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await expect(page.getByTestId('ui-site-code')).toHaveText('auto_seoul_88')
  await expect(page.getByTestId('ui-current-version')).toHaveText('v2')
  await expect(page.getByTestId('ui-auto-update-switch')).toHaveAttribute('aria-checked', 'false')

  // Verify preview works immediately before domain setup, with V2 layout, shared vehicles, and zero T-AUTO/VT branding leak
  await page.goto(`${LOCAL_PUBLIC}/?mode=public&previewScope=11#preview=preview-11`)
  await expect(page.locator('[data-site-code="auto_seoul_88"][data-ui-version="v2"][data-ui-family="v2"]')).toBeVisible()
  await expect(page.getByText('Kia K8 Signature')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('010-2592-5885')
  await expect(page.locator('body')).not.toContainText('010-8888-9999')
  await expect(page.locator('body')).not.toContainText('T-AUTO')

  // Existing VT AUTO & T-AUTO remain isolated and untouched
  expect(state.vtSettings.ui_version).toBe('vtauto-v2')
  expect(state.partnerSite.ui_version).toBe('tauto-v1')
})

test('Partner Admin cannot access Cài đặt tab or mutate UI version via API', async ({ page, context }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'Partner RBAC test runs on desktop Chromium')
  const state = createState()
  await setupRoutes(context, state, 'partner')
  await page.addInitScript(() => localStorage.setItem('vtauto_auth_token', 'partner-token'))

  await page.goto(`${LOCAL_PUBLIC}/admin`)
  await expect(page.getByRole('button', { name: 'Tổng quan' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cài đặt' })).toHaveCount(0)

  const status = await page.evaluate(async (origin) => {
    const res = await fetch(`${origin}/api/partner/sites/1/ui-version`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: 'Bearer partner-token' },
      body: JSON.stringify({ uiVersion: 'v2' }),
    })
    return res.status
  }, LOCAL_PUBLIC)
  expect(status).toBe(403)
  expect(state.partnerSite.ui_version).toBe('tauto-v1')
})
