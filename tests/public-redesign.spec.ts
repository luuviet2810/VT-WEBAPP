import { test, expect, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const LOCAL_PUBLIC = 'http://127.0.0.1:5301'
const SCREENSHOT_DIR = 'C:/Users/luuvi/.gemini/antigravity/brain/148ea679-ee80-4b13-9d0f-5b237457f990/scratch/public-redesign'

interface MockOptions {
  partnerMode?: boolean
  bannerEnabled?: boolean
  withCarRequest?: boolean
}

const MOCK_VEHICLES = [
  {
    id: 'veh-1',
    model: 'Hyundai Grandeur IG',
    brand: 'HYUNDAI',
    year: 2021,
    fuelType: 'Xăng',
    mileage: '8.5',
    sellPrice: 21500000,
    updatedAt: '2026-12-01',
  },
  {
    id: 'veh-2',
    model: 'Kia Morning Urban Signature Siêu Dài Tên Xe Để Kiểm Tra Căn Đều',
    brand: 'KIA',
    year: 2020,
    fuelType: 'Xăng',
    mileage: '4.2',
    sellPrice: 9800000,
    updatedAt: '2026-12-02',
  },
  {
    id: 'veh-3',
    model: 'Kia Carnival Hi-Limousine',
    brand: 'KIA',
    year: 2022,
    fuelType: 'Dầu',
    mileage: null,
    sellPrice: 42000000,
    updatedAt: '2026-12-03',
  },
  {
    id: 'veh-4',
    model: 'Hyundai Sonata LPi',
    brand: null,
    year: null,
    fuelType: 'Ga',
    mileage: '12',
    sellPrice: null, // Chưa có giá ("Liên hệ")
    updatedAt: '2026-12-04',
  },
  {
    id: 'veh-5',
    model: 'Kia K8 Hybrid Noblesse',
    brand: 'KIA',
    year: 2023,
    fuelType: 'Hybrid',
    mileage: '2.1',
    sellPrice: 31900000,
    updatedAt: '2026-12-05',
  },
  {
    id: 'veh-6',
    model: 'Genesis G80 2.5T AWD',
    brand: 'GENESIS',
    year: 2022,
    fuelType: 'Xăng',
    mileage: '5.5',
    sellPrice: 48500000,
    updatedAt: '2026-12-06',
  },
  {
    id: 'veh-7',
    model: 'Kia Ray Prestige',
    brand: 'KIA',
    year: 2021,
    fuelType: 'Xăng',
    mileage: '3.9',
    sellPrice: 12400000,
    updatedAt: '2026-12-07',
  },
  {
    id: 'veh-8',
    model: 'Hyundai Casper Inspiration',
    brand: 'HYUNDAI',
    year: 2023,
    fuelType: 'Xăng',
    mileage: '1.8',
    sellPrice: 14900000,
    updatedAt: '2026-12-08',
  },
]

const MOCK_UPCOMING = [
  {
    id: 'up-1',
    model: 'Kia Sorento Hybrid Sắp Về',
    brand: 'KIA',
    year: 2023,
    fuelType: 'Hybrid',
    mileage: '3.4',
    sellPrice: 35000000,
    isComingSoon: true,
    updatedAt: '2026-12-10',
  },
  {
    id: 'up-2',
    model: 'Hyundai Avante CN7',
    brand: 'HYUNDAI',
    year: 2022,
    fuelType: 'Xăng',
    mileage: '6.0',
    sellPrice: null,
    isComingSoon: true,
    updatedAt: '2026-12-11',
  },
]

let cachedImgBuf: Buffer | null = null
let cachedBannerBuf: Buffer | null = null

async function getImgBuffers() {
  if (!cachedImgBuf) {
    cachedImgBuf = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 30, g: 58, b: 95 } },
    }).png().toBuffer()
  }
  if (!cachedBannerBuf) {
    cachedBannerBuf = await sharp({
      create: { width: 1800, height: 600, channels: 3, background: { r: 20, g: 36, b: 62 } },
    }).png().toBuffer()
  }
  return { imgBuf: cachedImgBuf, bannerBuf: cachedBannerBuf }
}

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
}

async function setupPublicMocks(page: Page, options: MockOptions = {}) {
  const { partnerMode = false, bannerEnabled = false, withCarRequest = true } = options
  const { imgBuf, bannerBuf } = await getImgBuffers()

  const bannerImages = bannerEnabled
    ? [
        `${LOCAL_PUBLIC}/api/mock-banner-1.png`,
        `${LOCAL_PUBLIC}/api/mock-banner-2.png`,
      ]
    : []

  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const apiPath = url.pathname.replace(/^\/functions\/v1\/vtauto-api/, '')

    if (req.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders })
    }

    if (apiPath.startsWith('/api/mock-banner')) {
      return route.fulfill({ status: 200, headers: { ...corsHeaders, 'content-type': 'image/png' }, body: bannerBuf })
    }
    if (apiPath.startsWith('/api/mock-img')) {
      return route.fulfill({ status: 200, headers: { ...corsHeaders, 'content-type': 'image/png' }, body: imgBuf })
    }
    if (apiPath === '/api/public/vehicles') {
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: MOCK_VEHICLES } })
    }
    if (apiPath === '/api/public/upcoming-vehicles') {
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: MOCK_UPCOMING } })
    }
    if (apiPath === '/api/public/images') {
      const imgs = [...MOCK_VEHICLES, ...MOCK_UPCOMING].map((v, i) => ({
        id: `img-${v.id}`,
        vehicleId: v.id,
        url: `${LOCAL_PUBLIC}/api/mock-img-${i}.png`,
        thumbnail: `${LOCAL_PUBLIC}/api/mock-img-${i}.png`,
        sortOrder: 0,
      }))
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: imgs } })
    }
    if (apiPath === '/api/public/options') {
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
    }
    if (apiPath === '/api/public/settings') {
      return route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: {
          ok: true,
          data: {
            site_name: 'VT AUTO',
            slogan: 'Xe cũ uy tín tại Hàn Quốc',
            logo_url: `${LOCAL_PUBLIC}/api/mock-img-logo.png`,
            logo_height: 72,
            banner_enabled: bannerEnabled,
            banner_images: bannerImages,
            phone_display: '010-2592-5885',
            phone_raw: '+821025925885',
            kakao_url: 'https://open.kakao.com/o/vtauto',
            office_address_1: 'CS1: Daejeon',
            car_request_enabled: withCarRequest,
          },
        },
      })
    }
    if (apiPath === '/api/public/branding') {
      if (partnerMode) {
        return route.fulfill({
          status: 200,
          headers: corsHeaders,
          json: {
            ok: true,
            data: {
              id: 'site-1',
              brand_key: 't_auto',
              origin: LOCAL_PUBLIC,
              name: 'T-AUTO',
              status: 'active',
              enabled: true,
              siteAttributionToken: 'tok-tauto',
              branding: {
                siteName: 'T-AUTO',
                slogan: 'Xe đẹp giá tốt',
                logoUrl: `${LOCAL_PUBLIC}/api/mock-img-logo.png`,
                logoHeight: 72,
                bannerEnabled,
                bannerImages,
                phoneDisplay: '010-8888-9999',
                phoneRaw: '+821088889999',
                kakaoUrl: 'https://open.kakao.com/o/tauto',
                officeAddress1: 'Seoul Gangnam',
                themePreset: 'neon-sport',
                primaryColor: '#2563eb',
                secondaryColor: '#0f172a',
              },
            },
          },
        })
      }
      return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
    }
    if (apiPath === '/api/public/events') {
      return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true } })
    }

    return route.continue()
  })

  // Prevent WelcomePopup from auto-opening and obscuring home checks during redesign tests
  await page.addInitScript(() => {
    try {
      localStorage.setItem('vt_auto_welcome_dismissed_at', String(Date.now()))
      localStorage.setItem('vt_welcome_popup_v1_seen_at', String(Date.now()))
    } catch {
      // ignore
    }
  })
}

async function dismissWelcomeIfOpen(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Hôm nay bạn muốn làm gì?' })
  try {
    await dialog.waitFor({ state: 'visible', timeout: 3000 })
    await page.waitForTimeout(200)
    await dialog.getByRole('button', { name: 'Bỏ qua' }).click()
    await expect(dialog).toBeHidden()
  } catch {
    // popup did not open (e.g., disabled or already handled)
  }
}

test.describe('Public Web Mobile-first Redesign', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })
  })

  test('Header, search + filter icon, 5-in-row fuel chips, price sort & uniform 3-col cards (VT AUTO)', async ({ page }, testInfo) => {
    const isMobileProj = testInfo.project.name !== 'desktop-chrome'
    await setupPublicMocks(page, { partnerMode: false, bannerEnabled: false })
    await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
    await expect(page.getByRole('heading', { name: 'Danh sách xe' })).toBeVisible()
    await dismissWelcomeIfOpen(page)

    // 1. Header check: uniform white background, no dark-navy mobile search bar
    const header = page.locator('header[data-wb-id="header"]')
    await expect(header).toBeVisible()
    await expect(page.locator('.public-theme-header-bar')).toHaveCount(0)
    const headerBg = await header.evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(headerBg).toBe('rgb(255, 255, 255)')

    if (isMobileProj) {
      // Menu left, Logo center, Phone right, compact height <= 64px even with logoHeight=72
      const headerBox = await header.boundingBox()
      expect(headerBox).toBeTruthy()
      expect(headerBox!.height).toBeLessThanOrEqual(64)

      const menuBtn = header.getByRole('button', { name: /Mở menu|Đóng menu/ })
      const logoLink = header.locator('a[data-wb-id="logo"]:visible')
      const phoneLink = header.locator('a[href^="tel:"]:visible')
      const [mBox, lBox, pBox] = await Promise.all([
        menuBtn.boundingBox(),
        logoLink.boundingBox(),
        phoneLink.boundingBox(),
      ])
      expect(mBox && lBox && pBox).toBeTruthy()
      expect(mBox!.x).toBeLessThan(lBox!.x)
      expect(lBox!.x + lBox!.width).toBeLessThan(pBox!.x + 4)
      const vpW = page.viewportSize()!.width
      expect(Math.abs(lBox!.x + lBox!.width / 2 - vpW / 2)).toBeLessThanOrEqual(24)

      // Open mobile menu and verify links
      await menuBtn.click()
      await expect(page.locator('#vt-mobile-menu')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('#vt-mobile-menu')).toHaveCount(0)
    }

    // 2. Search input + icon-only Filter button matching height (44-48px) and border radius
    const searchInput = page.locator('[data-wb-id="search-bar"] input[type="text"]')
    const filterBtn = page.locator('[data-wb-id="search-bar"] button[title="Bộ lọc nâng cao"]')
    await expect(searchInput).toBeVisible()
    await expect(filterBtn).toBeVisible()
    expect((await filterBtn.innerText()).trim()).toBe('')

    const [sBox, fBox, radii] = await Promise.all([
      searchInput.boundingBox(),
      filterBtn.boundingBox(),
      Promise.all([
        searchInput.evaluate((el) => getComputedStyle(el).borderRadius),
        filterBtn.evaluate((el) => getComputedStyle(el).borderRadius),
      ]),
    ])
    expect(sBox && fBox).toBeTruthy()
    expect(sBox!.height).toBeGreaterThanOrEqual(44)
    expect(sBox!.height).toBeLessThanOrEqual(48)
    expect(Math.abs(sBox!.height - fBox!.height)).toBeLessThanOrEqual(1)
    expect(radii[0]).toBe(radii[1])
    // Filter sits directly to the right of search input
    expect(fBox!.x).toBeGreaterThan(sBox!.x + sBox!.width - 2)

    // Apply brand filter and verify badge count appears on Filter icon
    await filterBtn.click()
    await page.locator('[data-wb-id="search-bar"] select').first().selectOption('hyundai')
    await expect(filterBtn.getByTestId('active-filter-count')).toHaveText('1')
    // Close panel and reset filter before sort tests
    await page.getByRole('button', { name: /Đặt lại bộ lọc/i }).click()
    await filterBtn.click()

    // 4. Quick Fuel Filter: 5 compact buttons in 1 horizontal row
    const fuelGroup = page.locator('[aria-label="Lọc nhanh theo nhiên liệu"]')
    const fuelButtons = fuelGroup.locator('button')
    await expect(fuelButtons).toHaveCount(5)
    await expect(fuelButtons).toHaveText(['Tất cả', 'Xăng', 'Ga', 'Dầu', 'Hybrid'])
    const fuelTops = await fuelButtons.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
    expect(Math.max(...fuelTops) - Math.min(...fuelTops)).toBeLessThanOrEqual(2)

    // 3. Heading & Price Sort + filter/search combination + unpriced/upcoming safety
    const sortBtn = page.getByTestId('price-sort-button')
    await expect(sortBtn).toBeVisible()
    expect((await sortBtn.innerText()).trim()).toBe('')
    expect(await sortBtn.getAttribute('data-sort-state')).toBe('default')

    const cardTitles = page.locator('[data-wb-id="vehicle-listing"] [data-wb-id="vehicle-name"]')

    // Initial default order matches source array
    await expect(cardTitles).toHaveText(MOCK_VEHICLES.map((v) => v.model))

    // Sort: Giá thấp đến cao (null-price Hyundai Sonata LPi must stay last)
    await sortBtn.click()
    await expect(page.getByTestId('price-sort-menu')).toBeVisible()
    await page.getByRole('menuitemradio', { name: 'Giá thấp đến cao' }).click()
    expect(await sortBtn.getAttribute('data-sort-state')).toBe('price_asc')
    const ascTitles = await cardTitles.allInnerTexts()
    expect(ascTitles[0]).toContain('Kia Morning')
    expect(ascTitles[ascTitles.length - 2]).toContain('Genesis G80')
    expect(ascTitles[ascTitles.length - 1]).toContain('Sonata LPi')

    // Screenshot with sort state active
    if (testInfo.project.name === 'mobile-chrome') {
      await sortBtn.click()
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'vt-mobile-390-sort-menu.png') })
      await page.keyboard.press('Escape')
    }

    // Sort: Giá cao đến thấp (null-price still last)
    await sortBtn.click()
    await page.getByRole('menuitemradio', { name: 'Giá cao đến thấp' }).click()
    expect(await sortBtn.getAttribute('data-sort-state')).toBe('price_desc')
    const descTitles = await cardTitles.allInnerTexts()
    expect(descTitles[0]).toContain('Genesis G80')
    expect(descTitles[descTitles.length - 2]).toContain('Kia Morning')
    expect(descTitles[descTitles.length - 1]).toContain('Sonata LPi')

    // Combine sort + Quick Fuel 'Xăng' + search 'Hyundai'
    await fuelGroup.getByRole('button', { name: 'Xăng' }).click()
    await expect(cardTitles).toHaveText([
      'Genesis G80 2.5T AWD',
      'Hyundai Grandeur IG',
      'Hyundai Casper Inspiration',
      'Kia Ray Prestige',
      'Kia Morning Urban Signature Siêu Dài Tên Xe Để Kiểm Tra Căn Đều',
    ])
    await searchInput.fill('Hyundai')
    await expect(cardTitles).toHaveText([
      'Hyundai Grandeur IG',
      'Hyundai Casper Inspiration',
    ])
    // Upcoming section stays visible & independent with 2 upcoming vehicles
    await expect(page.getByTestId('upcoming-vehicles-count')).toHaveText('2 xe')

    // Clear search and fuel back to 'Tất cả', switch back to Mặc định
    await searchInput.fill('')
    await fuelGroup.getByRole('button', { name: 'Tất cả' }).click()
    await sortBtn.click()
    await page.getByRole('menuitemradio', { name: 'Mặc định' }).click()
    await expect(cardTitles).toHaveText(MOCK_VEHICLES.map((v) => v.model))

    // 5. Uniform Card Heights & 4:3 Images & Price pinned at bottom
    const cardMetrics = await page.locator('[data-wb-id="vehicle-listing"] [data-wb-id="vehicle-card"]').evaluateAll((cards) =>
      cards.map((c) => {
        const rect = c.getBoundingClientRect()
        const imgRect = c.querySelector('[data-wb-id="vehicle-image"]')!.getBoundingClientRect()
        const priceRect = c.querySelector('[data-wb-id="vehicle-price"]')!.getBoundingClientRect()
        return {
          top: Math.round(rect.top),
          height: Math.round(rect.height),
          imgRatio: imgRect.width / imgRect.height,
          priceGapFromBottom: Math.round(rect.bottom - priceRect.bottom),
        }
      }),
    )
    for (const m of cardMetrics) {
      expect(Math.abs(m.imgRatio - 4 / 3)).toBeLessThan(0.08)
    }
    // Check cards on same row have matching height and bottom price alignment
    const byRow = new Map<number, typeof cardMetrics>()
    for (const m of cardMetrics) {
      const row = byRow.get(m.top) ?? []
      row.push(m)
      byRow.set(m.top, row)
    }
    for (const [, row] of byRow) {
      const expectedCols = isMobileProj ? 3 : 4
      if (row.length === expectedCols) {
        const heights = row.map((r) => r.height)
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1)
        const priceGaps = row.map((r) => r.priceGapFromBottom)
        expect(Math.max(...priceGaps) - Math.min(...priceGaps)).toBeLessThanOrEqual(2)
      }
    }
  })

  test('Responsive multi-width (360..1440), Partner neon-sport theme, Banner & Scroll bottom clearance', async ({ page }, testInfo) => {
    const projectName = testInfo.project.name
    const widthsToCheck = projectName === 'desktop-chrome' ? [768, 1440] : [360, 390, 412, 430]

    for (const partnerMode of [false, true]) {
      await setupPublicMocks(page, { partnerMode, bannerEnabled: partnerMode })
      await page.goto(partnerMode ? LOCAL_PUBLIC : `${LOCAL_PUBLIC}/?mode=public&primary=1`)
      await expect(page.getByRole('heading', { name: 'Danh sách xe' })).toBeVisible()
      await dismissWelcomeIfOpen(page)

      if (partnerMode) {
        // Partner sites stay on V1 (tauto-v1) unless VT AUTO Admin upgrades them
        await expect(page.locator('[data-ui-family="v1"]')).toBeVisible()
        await expect(page.locator('[data-ui-version="tauto-v1"]')).toBeVisible()
        await expect(page.locator('.public-theme-neon-sport')).toBeVisible()
        const firstCardAccentHeight = await page.locator('.public-card-accent').first().evaluate((el) => getComputedStyle(el).height)
        expect(firstCardAccentHeight).toBe('3px')
        if (projectName !== 'desktop-chrome') {
          await expect(page.locator('.public-theme-header-bar')).toBeVisible()
        }
        await expect(page.locator('[data-testid="price-sort-button"]')).toHaveCount(0)
        await expect(page.locator('[aria-label="Lọc nhanh theo nhiên liệu"] button').nth(1)).toHaveText('Xe xăng')
      } else {
        await expect(page.locator('[data-ui-family="v2"]')).toBeVisible()
        await expect(page.locator('[data-ui-version="vtauto-v2"]')).toBeVisible()
      }

      for (const width of widthsToCheck) {
        const height = width >= 768 ? 900 : 844
        await page.setViewportSize({ width, height })
        await page.waitForTimeout(120)

        // No horizontal overflow
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }))
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth)

        // Scrollable vertically all the way down & copyright clears floating buttons cleanly
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        await page.waitForTimeout(100)

        const clearance = await page.evaluate(() => {
          const req = document.querySelector('[data-testid="open-car-request-trigger"]')?.getBoundingClientRect()
          const contact = document.querySelector('button[aria-label="Liên hệ"]')?.getBoundingClientRect()
          const copyright = document.querySelector('[data-wb-id="footer-copyright"]')?.getBoundingClientRect()
          return {
            scrollY: window.scrollY,
            req: req ? { left: req.left, right: req.right, top: req.top, bottom: req.bottom, height: req.height } : null,
            contact: contact ? { left: contact.left, right: contact.right, top: contact.top, bottom: contact.bottom, height: contact.height } : null,
            copyrightTop: copyright?.top ?? null,
          }
        })
        expect(clearance.scrollY).toBeGreaterThan(100)
        expect(clearance.req).toBeTruthy()
        expect(clearance.contact).toBeTruthy()
        if (!partnerMode) {
          expect(clearance.req!.height).toBeLessThanOrEqual(46)
          expect(clearance.contact!.height).toBeLessThanOrEqual(50)
          const footerBrand = await page.evaluate(() => {
            const brand = document.querySelector('[data-testid="vtauto-v2-footer-brand"]')
            const img = brand?.querySelector('img')?.getBoundingClientRect()
            const slogan = document.querySelector('[data-testid="vtauto-v2-footer-slogan"]')
            const sRect = slogan?.getBoundingClientRect()
            const sStyle = slogan ? getComputedStyle(slogan) : null
            return img && sRect && sStyle
              ? {
                  gap: Math.round(sRect.left - img.right),
                  imgHeight: Math.round(img.height),
                  sameRow: Math.abs(img.top + img.height / 2 - (sRect.top + sRect.height / 2)) <= 3,
                  fontSize: parseFloat(sStyle.fontSize),
                  fontWeight: Number(sStyle.fontWeight),
                }
              : null
          })
          expect(footerBrand).toBeTruthy()
          expect(footerBrand!.sameRow).toBe(true)
          expect(footerBrand!.gap).toBeGreaterThanOrEqual(10)
          expect(footerBrand!.gap).toBeLessThanOrEqual(14)
          expect(footerBrand!.fontSize).toBeGreaterThanOrEqual(12)
          expect(footerBrand!.fontSize).toBeLessThanOrEqual(13)
          expect(footerBrand!.fontWeight).toBe(600)
          if (width < 768) {
            expect(footerBrand!.imgHeight).toBeGreaterThanOrEqual(28)
            expect(footerBrand!.imgHeight).toBeLessThanOrEqual(32)
          }
          if (width === 360 || width === 390) {
            await page.screenshot({ path: path.join(SCREENSHOT_DIR, `vt-footer-${projectName}-${width}.png`) })
          }
        } else {
          await expect(page.getByTestId('vtauto-v2-footer-brand')).toHaveCount(0)
        }
        // Floating buttons never collide horizontally even on 360px
        expect(clearance.req!.right + 12).toBeLessThan(clearance.contact!.left)
        // Scrolled to bottom, floating buttons do not overlap footer copyright
        if (clearance.copyrightTop != null && !partnerMode) {
          expect(clearance.copyrightTop).toBeLessThanOrEqual(clearance.req!.top + 8)
        }

        // Scroll back to top and capture screenshot for key widths
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.waitForTimeout(100)

        // Verify 3:1 banner ratio and vertical touch-scroll freedom when touching over banner
        if (partnerMode && projectName !== 'desktop-chrome' && width === 390) {
          const bannerViewport = page.getByTestId('banner-viewport')
          await expect(bannerViewport).toBeVisible()
          const bannerBox = await bannerViewport.boundingBox()
          expect(bannerBox).toBeTruthy()
          expect(Math.abs(bannerBox!.width / bannerBox!.height - 3)).toBeLessThan(0.1)
          const touchAction = await bannerViewport.evaluate((el) => getComputedStyle(el).touchAction)
          expect(touchAction).toContain('pan-y')
          if (projectName !== 'mobile-webkit') {
            await page.mouse.move(bannerBox!.x + bannerBox!.width / 2, bannerBox!.y + bannerBox!.height / 2)
            await page.mouse.wheel(0, 240)
            await page.waitForTimeout(120)
            const scrolledAfterWheel = await page.evaluate(() => window.scrollY)
            expect(scrolledAfterWheel).toBeGreaterThan(20)
            await page.evaluate(() => window.scrollTo(0, 0))
            await page.waitForTimeout(100)
          }
        }

        if (!partnerMode && (width === 360 || width === 390 || width === 768 || width === 1440)) {
          await page.screenshot({ path: path.join(SCREENSHOT_DIR, `vt-${projectName}-${width}.png`) })
        }
        if (partnerMode && (width === 390 || width === 1440)) {
          await page.screenshot({ path: path.join(SCREENSHOT_DIR, `tauto-${projectName}-${width}.png`) })
        }
      }
    }
  })
})
