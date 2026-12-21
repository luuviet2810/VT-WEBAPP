import { test, expect, type BrowserContext } from '@playwright/test'

const LOCAL_PUBLIC = 'http://127.0.0.1:5308'

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
}

async function setupRoutes(context: BrowserContext, site: 'vtauto' | 'tauto') {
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
            car_request_enabled: true,
            about_config: { enabled: true },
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
                themePreset: 'default',
                primaryColor: '#2563eb',
              },
            },
          },
        })
      }
      return route.fulfill({ status: 404, headers: corsHeaders, json: { ok: false } })
    }

    return route.fulfill({ status: 200, headers: corsHeaders, json: { ok: true, data: [] } })
  })
}

test('VT AUTO V2 /tinh-tra-gop menu order, formula, chart, table, and T-AUTO V1 isolation', async ({ page, context }, testInfo) => {
  const isMobile = testInfo.project.name.startsWith('mobile-')
  await setupRoutes(context, 'vtauto')

  // Suppress welcome popup
  await page.addInitScript(() => {
    localStorage.setItem('vtauto_welcome_dismissed_at', String(Date.now()))
  })

  await page.goto(`${LOCAL_PUBLIC}/?mode=public&primary=1`)
  await expect(page.locator('[data-ui-family="v2"][data-site-code="vtauto"]')).toBeVisible()

  // 1. Verify menu order: "Tính trả góp" sits between "Tìm xe" and "Về VT AUTO"
  if (isMobile) {
    await page.getByRole('button', { name: 'Mở menu' }).click()
    const items = await page.locator('#vt-mobile-menu > a, #vt-mobile-menu > button').allInnerTexts()
    expect(items.slice(0, 4)).toEqual(['Danh sách xe', 'Tìm xe', 'Tính trả góp', 'Về VT AUTO'])
    await page.locator('#vt-mobile-menu').getByRole('link', { name: 'Tính trả góp' }).click()
  } else {
    const items = await page.getByRole('navigation', { name: 'Điều hướng chính' }).locator('a, button').allInnerTexts()
    expect(items).toEqual(['Danh sách xe', 'Tìm xe', 'Tính trả góp', 'Về VT AUTO'])
    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Tính trả góp' }).click()
  }

  await expect(page).toHaveURL(/\/tinh-tra-gop/)

  // 2. Centered heading, default rate 10.5%, both 24 & 36 terms selected on same row
  const heading = page.getByRole('heading', { level: 1, name: 'Tính trả góp' })
  await expect(heading).toBeVisible()
  const align = await heading.evaluate((el) => getComputedStyle(el).textAlign)
  expect(align).toBe('center')
  await expect(page.getByTestId('installment-rate-input')).toHaveValue('10.5')
  await expect(page.getByTestId('installment-term-24')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('installment-term-36')).toHaveAttribute('aria-pressed', 'true')

  const sameRow = await page.evaluate(() => {
    const b24 = document.querySelector('[data-testid="installment-term-24"]')!.getBoundingClientRect()
    const b36 = document.querySelector('[data-testid="installment-term-36"]')!.getBoundingClientRect()
    return Math.abs(b24.top - b36.top) < 4
  })
  expect(sameRow).toBe(true)

  // 3. Exact reference formula verification: P=5,500,000 KRW, 12%, 24m -> 258.904 ₩ / total interest 713.698 ₩
  const amountInput = page.getByTestId('installment-amount-input')
  const rateInput = page.getByTestId('installment-rate-input')
  await amountInput.fill('5500000')
  await expect(amountInput).toHaveValue('5.500.000')
  await rateInput.fill('12')

  // Table strictly has 3 columns and no total P+I
  const headers = await page.locator('[data-testid="installment-result-table"] thead th').allInnerTexts()
  expect(headers).toEqual(['Kỳ hạn', 'Trả hàng tháng', 'Tổng lãi'])
  await expect(page.getByTestId('installment-row-24')).toContainText('258.904 ₩')
  await expect(page.getByTestId('installment-row-24')).toContainText('713.698 ₩')
  await expect(page.getByTestId('installment-bar-24')).toHaveCSS('background-color', 'rgb(19, 35, 59)')
  await expect(page.getByText('Kết quả mang tính tham khảo. Lãi suất thực tế phụ thuộc công ty tài chính.')).toBeVisible()

  // Early repayment card & support CTA
  const earlyCard = page.getByTestId('early-repayment-card')
  await expect(earlyCard).toBeVisible()
  await expect(earlyCard.getByRole('heading', { name: 'Trả nợ trước hạn – Tiết kiệm tiền lãi' })).toBeVisible()
  await expect(earlyCard.getByText('15.000 ₩ / 1 triệu won')).toBeVisible()
  await expect(earlyCard.getByRole('link', { name: 'Liên hệ hỗ trợ trả trước' })).toHaveAttribute('href', 'tel:+821025925885')

  // Toggle 36m off -> only 24m shown; 0% rate -> A = P / n
  await page.getByTestId('installment-term-36').click()
  await expect(page.getByTestId('installment-row-36')).toHaveCount(0)
  await rateInput.fill('0')
  await expect(page.getByTestId('installment-row-24')).toContainText('229.167 ₩')
  await expect(page.getByTestId('installment-row-24')).toContainText('0 ₩')

  // Negative sign blocked in inputs
  await rateInput.fill('-5')
  await expect(rateInput).toHaveValue('0')

  // Responsive overflow check at 390px/360px/1440px
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  if (isMobile) {
    await page.setViewportSize({ width: 360, height: 800 })
    const overflow360 = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow360).toBeLessThanOrEqual(0)
    await page.setViewportSize({ width: 390, height: 844 })
  }

  // 4. T-AUTO V1 isolation: no "Tính trả góp" menu, /tinh-tra-gop redirects to /
  await setupRoutes(context, 'tauto')
  await page.goto(`${LOCAL_PUBLIC}/`)
  await expect(page.locator('[data-ui-family="v1"][data-site-code="t_auto"]')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tính trả góp' })).toHaveCount(0)
  await page.goto(`${LOCAL_PUBLIC}/tinh-tra-gop`)
  await expect(page).not.toHaveURL(/\/tinh-tra-gop/)
})
