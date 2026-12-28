import { test, expect, type BrowserContext } from '@playwright/test'

const local = 'http://127.0.0.1:5298'
const vt = 'https://vtautocustomer.vercel.app'
const vehicle = { id: 'car-1', model: 'Mock Sedan', brand: 'Mock Brand', year: 2023, updatedAt: '2026-01-01' }

async function isolate(context: BrowserContext, options: { invalid?: boolean } = {}) {
  const calls: { path: string; authorization?: string }[] = []
  await context.routeWebSocket('**/*', ws => ws.close())
  await context.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.pathname.startsWith('/api/')) {
      calls.push({ path: url.pathname, authorization: request.headers().authorization })
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      let data: unknown = []
      if (url.pathname === '/api/preview/branding') {
        if (options.invalid) return route.fulfill({ status: 401, headers, json: { ok: false } })
        data = { preview: true, name: 'T-auto', branding: { siteName: 'T-auto', tagline: 'Customer preview', phoneDisplay: '0900 000 111', phoneRaw: '0900000111' } }
      } else if (url.pathname === '/api/public/branding') {
        return route.fulfill({ status: 404, headers, json: { ok: false } })
      } else if (url.pathname === '/api/public/settings') data = { car_request_enabled: false }
      else if (url.pathname === '/api/public/vehicles') data = [vehicle]
      else if (url.pathname === '/api/public/vehicles/car-1') data = vehicle
      return route.fulfill({ status: 200, headers, json: { ok: true, data } })
    }
    // All static app assets come exclusively from the local Vite process, even for the simulated VT origin.
    if ((url.origin === local || url.origin === vt) && request.method() === 'GET') {
      const response = await route.fetch({ url: local + url.pathname + url.search })
      return route.fulfill({ response })
    }
    return route.fulfill({ status: 204, body: '' })
  })
  return calls
}

for (const viewport of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
  test.describe(viewport.name, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, serviceWorkers: 'block' })
    test('domainless preview isolates branding and supports listing/detail and reload', async ({ page, context }, testInfo) => {
      const calls = await isolate(context)
      await page.goto(local + '/?mode=public#preview=test-preview-token')
      await expect(page).toHaveTitle('T-auto — Customer preview')
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow, noarchive')
      await expect(page.locator('body')).not.toContainText(/VT AUTO|DXEHAN/)
      await expect(page.getByText('Mock Sedan').first()).toBeVisible()
      await page.screenshot({ path: testInfo.outputPath('preview.png'), fullPage: true })
      expect(new URL(page.url()).hash).toBe('')
      expect(await page.evaluate(() => sessionStorage.getItem('whiteLabelPreviewToken'))).toBe('test-preview-token')
      await page.getByRole('link', { name: /Mock Sedan/ }).first().click()
      await expect(page).toHaveURL(/\/xe\/car-1\?mode=public/)
      await expect(page.getByText('Mock Sedan').first()).toBeVisible()
      await page.reload()
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow, noarchive')
      await expect(page).toHaveTitle('T-auto — Customer preview')
      await expect(page.getByText('Mock Sedan').first()).toBeVisible()
      await page.getByRole('button', { name: /Danh sách/ }).click()
      await expect(page.getByText('Mock Sedan').first()).toBeVisible()
      const preview = calls.filter(c => c.path === '/api/preview/branding')
      expect(preview.length).toBeGreaterThan(0)
      expect(preview.every(c => c.authorization === 'Bearer test-preview-token')).toBeTruthy()
      expect(calls.some(c => c.path === '/api/public/settings')).toBeFalsy()
    })
    test('legacy VT origin renders legacy identity and inventory', async ({ page, context }) => {
      const calls = await isolate(context)
      await page.goto(vt + '/?mode=public')
      await expect(page).toHaveTitle(/DXEHAN/)
      await expect(page.getByText('Mock Sedan').first()).toBeVisible()
      expect(calls.some(c => c.path === '/api/public/settings')).toBeTruthy()
      expect(calls.some(c => c.path === '/api/preview/branding')).toBeFalsy()
    })
  })
}

test('invalid preview token fails closed without legacy fallback', async ({ page, context }) => {
  const calls = await isolate(context, { invalid: true })
  await page.goto(local + '/?mode=public#preview=invalid')
  await expect(page.getByRole('alert')).toContainText('Trang web hiện không khả dụng')
  await expect(page.locator('body')).not.toContainText(/VT AUTO|DXEHAN/)
  expect(calls.some(c => c.path === '/api/public/settings')).toBeFalsy()
  expect(calls.some(c => c.path === '/api/public/vehicles')).toBeFalsy()
})

test('VT legacy renders when session storage throws', async ({ page, context }) => {
  const calls = await isolate(context)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Blocked', 'SecurityError') } })
  })
  await page.goto(vt + '/?mode=public')
  await expect(page).toHaveTitle(/DXEHAN/)
  await expect(page.getByText('Mock Sedan').first()).toBeVisible()
  expect(calls.some(c => c.path === '/api/public/settings')).toBeTruthy()
})

test('preview on VT fails closed when session storage throws', async ({ page, context }) => {
  const calls = await isolate(context)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Blocked', 'SecurityError') } })
  })
  await page.goto(vt + '/?mode=public#preview=test-preview-token')
  await expect(page.locator('body')).toContainText('Không thể mở bản xem trước trong trình duyệt này.')
  await expect(page.locator('body')).not.toContainText(/VT AUTO|DXEHAN/)
  expect(new URL(page.url()).hash).toBe('')
  expect(calls.some(c => c.path === '/api/public/settings' || c.path === '/api/public/vehicles')).toBeFalsy()
})

test('preview overrides VT legacy identity', async ({ page, context }) => {
  const calls = await isolate(context)
  await page.goto(vt + '/?mode=public#preview=test-preview-token')
  await expect(page).toHaveTitle('T-auto — Customer preview')
  await expect(page.locator('body')).not.toContainText(/VT AUTO|DXEHAN/)
  expect(calls.some(c => c.path === '/api/public/settings')).toBeFalsy()
})
