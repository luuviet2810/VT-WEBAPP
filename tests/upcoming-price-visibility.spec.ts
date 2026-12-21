import { test, expect, type BrowserContext } from '@playwright/test'

const LOCAL_PUBLIC = 'http://127.0.0.1:5307'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
}

interface MockVehicleRecord {
  id: string
  model: string
  brand: string
  year: number
  fuel_type: string
  mileage: string
  color: string
  sell_price: number | null
  is_public: boolean
  is_coming_soon: boolean
  status: 'available' | 'deposited' | 'sold'
  updated_at: string
}

async function setupRoutes(context: BrowserContext, db: MockVehicleRecord[], site: 'vtauto' | 'tauto') {
  await context.routeWebSocket('**/*', (ws) => ws.close())
  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const apiPath = url.pathname.replace(/^\/functions\/v1\/vtauto-api/, '')

    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders })
    if (!apiPath.startsWith('/api/')) return route.continue()

    if (apiPath === '/api/public/settings') {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            id: 1,
            site_code: 'vtauto',
            ui_version: 'vtauto-v2',
            site_name: 'VT AUTO',
            slogan: 'XE CŨ TẠI HÀN QUỐC',
            phone_display: '010-2592-5885',
            phone_raw: '+821025925885',
            banner_enabled: false,
            banner_images: [],
            car_request_enabled: false,
          },
        },
      })
    }

    if (apiPath === '/api/public/branding') {
      if (site === 'tauto') {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              id: '1',
              brand_key: 't_auto',
              origin: LOCAL_PUBLIC,
              name: 'T-AUTO',
              enabled: true,
              uiVersion: 'tauto-v1',
              autoUpdateUi: false,
              branding: {
                siteName: 'T-AUTO',
                slogan: 'T-AUTO Partner',
                phoneDisplay: '010-8888-9999',
                phoneRaw: '+821088889999',
                themePreset: 'neon-sport',
                primaryColor: '#2563eb',
              },
            },
          },
        })
      }
      return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
    }

    if (apiPath === '/api/public/vehicles') {
      const rows = db
        .filter((v) => v.is_public && v.status === 'available')
        .map((v) => ({
          id: v.id,
          model: v.model,
          brand: v.brand,
          year: v.year,
          fuelType: v.fuel_type,
          mileage: v.mileage,
          color: v.color,
          sellPrice: !v.is_coming_soon && v.sell_price != null && v.sell_price > 0 ? v.sell_price : null,
          isPublic: true,
          isComingSoon: v.is_coming_soon,
          updatedAt: v.updated_at,
        }))
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: rows } })
    }

    if (apiPath === '/api/public/upcoming-vehicles') {
      const rows = db
        .filter((v) => !v.is_public && v.status === 'available')
        .map((v) => ({
          id: v.id,
          model: v.model,
          brand: v.brand,
          year: v.year,
          fuelType: v.fuel_type,
          mileage: v.mileage,
          color: v.color,
          sellPrice: null,
          isPublic: false,
          isComingSoon: true,
          updatedAt: v.updated_at,
        }))
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: rows } })
    }

    const detailMatch = apiPath.match(/^\/api\/public\/vehicles\/([^/]+)$/)
    if (detailMatch) {
      const found = db.find((v) => v.id === detailMatch[1] && v.is_public && v.status === 'available')
      if (!found) return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            id: found.id,
            model: found.model,
            brand: found.brand,
            year: found.year,
            fuelType: found.fuel_type,
            mileage: found.mileage,
            color: found.color,
            sellPrice: !found.is_coming_soon && found.sell_price != null && found.sell_price > 0 ? found.sell_price : null,
            isPublic: true,
            isComingSoon: found.is_coming_soon,
            updatedAt: found.updated_at,
          },
        },
      })
    }

    return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
  })
}

function createDb(): MockVehicleRecord[] {
  return [
    {
      id: 'v-up-priced',
      model: 'Kia Carnival Sắp Về',
      brand: 'KIA',
      year: 2024,
      fuel_type: 'Dầu',
      mileage: '1.2',
      color: 'Trắng',
      sell_price: 38500000,
      is_public: false,
      is_coming_soon: true,
      status: 'available',
      updated_at: '2026-12-21T00:00:00.000Z',
    },
    {
      id: 'v-pub-valid',
      model: 'Hyundai Sonata DN8',
      brand: 'HYUNDAI',
      year: 2022,
      fuel_type: 'Xăng',
      mileage: '4.0',
      color: 'Đen',
      sell_price: 18500000,
      is_public: true,
      is_coming_soon: false,
      status: 'available',
      updated_at: '2026-12-21T00:00:00.000Z',
    },
    {
      id: 'v-pub-nobrandsameheight',
      model: 'Kia K5 No Brand',
      brand: '',
      year: 2020,
      fuel_type: 'Ga',
      mileage: '8.0',
      color: 'Trắng',
      sell_price: 12000000,
      is_public: true,
      is_coming_soon: false,
      status: 'available',
      updated_at: '2026-12-21T00:00:00.000Z',
    },
    {
      id: 'v-pub-noprice',
      model: 'Genesis G80 Chưa Có Giá',
      brand: 'GENESIS',
      year: 2021,
      fuel_type: 'Xăng',
      mileage: '5.5',
      color: 'Xám',
      sell_price: null,
      is_public: true,
      is_coming_soon: false,
      status: 'available',
      updated_at: '2026-12-21T00:00:00.000Z',
    },
  ]
}

test('Upcoming price privacy + Public toggle + Filter/Sort + Detail consistency across VT AUTO (V2) & T-AUTO (V1)', async ({ page, context }) => {
  const db = createDb()
  await setupRoutes(context, db, 'vtauto')

  // 1. Unpublished upcoming vehicle on VT AUTO V2:
  // Removes duplicate "Liên hệ" text line at price slot, keeps "Sắp về" badge + "Liên hệ tư vấn" button
  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  const upCard = page.getByTestId('upcoming-vehicle-card-v-up-priced')
  await expect(upCard).toBeVisible()
  await expect(upCard.locator('[data-wb-id="vehicle-price"]')).toHaveCount(0)
  await expect(upCard.getByText('Liên hệ tư vấn')).toBeVisible()
  await expect(upCard.getByText('Sắp về', { exact: true })).toBeVisible()

  // Verify Navy & White VT AUTO V2 computed palette
  const v2Colors = await page.evaluate(() => {
    const shell = document.querySelector('[data-site-code="vtauto"][data-ui-version="vtauto-v2"]')!
    const card = document.querySelector('[data-wb-id="vehicle-card"]')!
    const cards = Array.from(document.querySelectorAll('#available-vehicles [data-wb-id="vehicle-card"]'))
    const cardHeights = cards.map((c) => Math.round(c.getBoundingClientRect().height))
    const brandYear = card.querySelector('[data-testid="vt-card-brand-year"]')!
    const fuelOdo = card.querySelector('[data-testid="vt-card-fuel-odo"]')!
    const bSpans = brandYear.querySelectorAll('span')
    const fSpans = fuelOdo.querySelectorAll('span')
    const brandLeft = Math.round(bSpans[0].getBoundingClientRect().left)
    const fuelLeft = Math.round(fSpans[0].getBoundingClientRect().left)
    const yearRight = Math.round(bSpans[bSpans.length - 1].getBoundingClientRect().right)
    const odoRight = Math.round(fSpans[fSpans.length - 1].getBoundingClientRect().right)
    const imgBox = card.querySelector('[data-wb-id="vehicle-image"]')!
    const badge = document.querySelector('.vt-upcoming-badge')!
    const ctaBtn = document.querySelector('[data-testid="upcoming-vehicle-card-v-up-priced"] .public-theme-action')!
    const chatBtn = document.querySelector('.public-theme-chat-btn')!
    const footerPanel = document.querySelector('#vt-footer-panel')!
    return {
      hasMiddleDot: brandYear.textContent?.includes('·') ?? false,
      brandLeftDiff: Math.abs(brandLeft - fuelLeft),
      yearRightDiff: Math.abs(yearRight - odoRight),
      sameHeight: cardHeights.length >= 2 && cardHeights.every((h) => h === cardHeights[0]),
      pageBg: getComputedStyle(shell).backgroundColor,
      cardBg: getComputedStyle(card).backgroundColor,
      cardBorder: getComputedStyle(card).borderTopColor,
      placeholderBg: getComputedStyle(imgBox).backgroundColor,
      badgeBg: getComputedStyle(badge).backgroundColor,
      badgeColor: getComputedStyle(badge).color,
      ctaBg: getComputedStyle(ctaBtn).backgroundColor,
      ctaBgImage: getComputedStyle(ctaBtn).backgroundImage,
      chatBg: getComputedStyle(chatBtn).backgroundColor,
      chatColor: getComputedStyle(chatBtn).color,
      footerPanelBg: getComputedStyle(footerPanel).backgroundColor,
    }
  })
  expect(v2Colors.hasMiddleDot).toBe(false)
  expect(v2Colors.brandLeftDiff).toBeLessThanOrEqual(1)
  expect(v2Colors.yearRightDiff).toBeLessThanOrEqual(1)
  expect(v2Colors.sameHeight).toBe(true)
  expect(v2Colors.pageBg).toBe('rgb(242, 246, 249)')
  expect(v2Colors.cardBg).toBe('rgb(255, 255, 255)')
  expect(v2Colors.cardBorder).toBe('rgb(201, 215, 225)')
  expect(v2Colors.placeholderBg).toBe('rgb(233, 237, 243)')
  expect(v2Colors.badgeBg).toBe('rgb(253, 233, 184)')
  expect(v2Colors.badgeColor).toBe('rgb(89, 51, 68)')
  expect(v2Colors.ctaBg).toBe('rgb(19, 35, 59)')
  expect(v2Colors.ctaBgImage).toBe('none')
  expect(v2Colors.chatBg).toBe('rgb(255, 255, 255)')
  expect(v2Colors.chatColor).toBe('rgb(19, 35, 59)')
  expect(v2Colors.footerPanelBg).toBe('rgb(255, 255, 255)')

  // Unpriced public vehicle shows "Liên hệ"
  await expect(page.locator('[data-wb-id="vehicle-card"]', { hasText: 'Genesis G80 Chưa Có Giá' }).locator('[data-wb-id="vehicle-price"]')).toHaveText('Liên hệ')

  // 2. Turn Public ON (is_public=true, is_coming_soon=false): real price 38.500.000 ₩ appears in listing, sort, search & detail
  db[0].is_public = true
  db[0].is_coming_soon = false
  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  const pubCard = page.locator('[data-wb-id="vehicle-card"]', { hasText: 'Kia Carnival Sắp Về' })
  await expect(pubCard).toBeVisible()
  await expect(pubCard.locator('[data-wb-id="vehicle-price"]')).toHaveText('38.500.000 ₩')

  // Sort high-to-low places 38.500.000 ₩ first and "Liên hệ" last
  await page.getByTestId('price-sort-button').click()
  await page.getByRole('menuitemradio', { name: 'Giá cao đến thấp' }).click()
  const orderedPrices = await page.locator('#available-vehicles [data-wb-id="vehicle-card"] [data-wb-id="vehicle-price"]').allInnerTexts()
  expect(orderedPrices).toEqual(['38.500.000 ₩', '18.500.000 ₩', '12.000.000 ₩', 'Liên hệ'])

  // Search finds activated vehicle by model and preserves exact price
  await page.getByRole('textbox', { name: /Tìm kiếm/i }).fill('Carnival')
  await expect(page.locator('#available-vehicles [data-wb-id="vehicle-card"]')).toHaveCount(1)
  await expect(page.locator('#available-vehicles [data-wb-id="vehicle-card"] [data-wb-id="vehicle-price"]')).toHaveText('38.500.000 ₩')
  await page.getByRole('textbox', { name: /Tìm kiếm/i }).fill('')

  // Detail page matches real price
  await pubCard.click()
  await expect(page).toHaveURL(/\/xe\/v-up-priced/)
  await expect(page.getByText('38.500.000 ₩')).toBeVisible()

  // 3. Turn Public OFF again -> back to Upcoming section with duplicate price removed, sell_price untouched in DB
  db[0].is_public = false
  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  await expect(page.getByTestId('upcoming-vehicle-card-v-up-priced').locator('[data-wb-id="vehicle-price"]')).toHaveCount(0)
  await expect(page.getByTestId('upcoming-vehicle-card-v-up-priced').getByText('Liên hệ tư vấn')).toBeVisible()
  expect(db[0].sell_price).toBe(38500000)

  // 4. Verify T-AUTO (tauto-v1) stays untouched: keeps V1 "Liên hệ" label & neon-sport palette
  await setupRoutes(context, db, 'tauto')
  await page.goto(`${LOCAL_PUBLIC}/`)
  await expect(page.locator('[data-ui-family="v1"][data-site-code="t_auto"]')).toBeVisible()
  const tautoUpCard = page.getByTestId('upcoming-vehicle-card-v-up-priced')
  await expect(tautoUpCard.locator('[data-wb-id="vehicle-price"]')).toHaveText('Liên hệ')
  await expect(tautoUpCard.getByText('Liên hệ tư vấn')).toBeVisible()
})
