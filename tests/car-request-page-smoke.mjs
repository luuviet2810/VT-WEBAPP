import { chromium, expect } from '@playwright/test'

const base = 'http://127.0.0.1:4173'
const browser = await chromium.launch()
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': '*',
}

async function setup(width, uiVersion, enabled = true, social = {}) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, serviceWorkers: 'block' })
  const page = await context.newPage()
  const submissions = []
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const req = route.request()
    const u = new URL(req.url())
    if (u.origin === base) return route.continue()
    if (u.origin !== 'https://example.invalid') return route.abort()
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (req.method() === 'POST' && u.pathname === '/api/public/vehicle-requests') {
      submissions.push({ payload: req.postDataJSON(), key: req.headers()['idempotency-key'] })
      return route.fulfill({ status: 200, headers, json: { ok: true, data: { requestCode: 'TEST123', requestId: 'test' } } })
    }
    if (req.method() === 'POST' && u.pathname === '/api/public/events') {
      return route.fulfill({ status: 200, headers, json: { ok: true } })
    }
    if (req.method() !== 'GET') throw new Error('Unexpected non-GET API request: ' + u.pathname)
    const data = u.pathname === '/api/public/settings' ? {
      site_name: 'VT AUTO', car_request_enabled: enabled, ui_version: uiVersion,
      phone_display: '010-0000-0000', phone_raw: '+821000000000', ...social,
    } : []
    return route.fulfill({ status: 200, headers, json: { ok: true, data } })
  })
  return { context, page, submissions, errors }
}

try {
  // Links and handles originate solely from the current site's settings.
  for (const social of [{}, { tiktok_url: '', tiktok_display: '@stale' }, { tiktok_url: 'https://www.tiktok.com/@fixture', tiktok_display: '@fixture' }]) {
    const { context, page } = await setup(390, 'vtauto-v2', true, social)
    await page.goto(base)
    await expect(page.locator('footer')).toBeAttached()
    const footerLink = page.locator('footer a[href*="tiktok.com"]')
    const allLinks = page.locator('a[href*="tiktok.com"]')
    if (social.tiktok_url) {
      await expect(footerLink).toHaveAttribute('href', social.tiktok_url)
      expect(await allLinks.count()).toBeGreaterThan(1)
    } else {
      await expect(allLinks).toHaveCount(0)
    }
    await context.close()
  }
  console.log('PASS TikTok unset, cleared with stale handle, and configured (footer + contact bubble)')
  for (const [width, version] of [[320, 'vtauto-v2'], [390, 'vtauto-v2'], [1440, 'vtauto-v2'], [390, 'vtauto-v1'], [1440, 'vtauto-v1']]) {
    const { context, page, submissions, errors } = await setup(width, version)
    await page.goto(base)
    await expect(page.getByTestId('welcome-choice-browse')).toBeVisible()
    await page.getByTestId('welcome-choice-browse').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const header = page.locator('header[data-wb-id="header"]')
    if (width < 768) await header.getByRole('button', { name: 'Mở menu' }).click()
    await header.locator('nav:visible').getByRole('button', { name: 'Tìm xe', exact: true }).click()
    await expect(page).toHaveURL(base + '/tim-xe')
    await expect(page.getByTestId('car-request-page')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('open-car-request-trigger')).toHaveCount(0)
    await expect(page.getByTestId('step-indicator')).toHaveText('Bước 1/2')
    const nativeScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight > innerHeight && getComputedStyle(document.body).overflowY !== 'hidden')
    expect(nativeScroll).toBe(true)
    await page.getByTestId('seat-4-5').click()
    await page.getByTestId('step1-continue-btn').click()
    await expect(page.getByTestId('step-indicator')).toHaveText('Bước 2/2')
    await expect(page.getByTestId('submit-car-request-btn')).toBeDisabled()
    await page.getByTestId('step-back-btn').click()
    await expect(page.getByTestId('seat-4-5')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('step1-continue-btn').click()
    await page.getByTestId('fullname-input').fill('Fixture')
    await page.getByTestId('phone-input').fill('01012345678')
    await page.getByTestId('consent-checkbox').check()
    await expect(page.getByTestId('submit-car-request-btn')).toBeEnabled()
    await page.getByTestId('submit-car-request-btn').click()
    await expect(page.getByTestId('submitted-request-code')).toContainText('TEST123')
    expect(submissions).toHaveLength(1)
    expect(submissions[0].payload.seats).toBe('4-5')
    expect(submissions[0].key).toBeTruthy()
    await page.getByTestId('success-continue-browse-btn').click()
    await expect(page).toHaveURL(base + '/')
    await page.waitForTimeout(2200)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByTestId('open-car-request-trigger').click()
    await expect(page).toHaveURL(base + '/tim-xe')
    await expect(page.getByTestId('seat-4-5')).toHaveAttribute('aria-checked', 'false')
    await page.reload()
    await expect(page.getByTestId('car-request-page')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goBack()
    await expect(page).toHaveURL(base + '/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(errors).toEqual([])
    console.log('PASS page flow, submission, reload, back:', width, version)
    await context.close()
  }
  const initial = await setup(390, 'vtauto-v2')
  await initial.page.goto(base)
  await initial.page.getByTestId('welcome-choice-request').click()
  await expect(initial.page.getByRole('dialog', { name: 'Nhu cầu tìm xe' })).toBeVisible()
  await expect(initial.page).toHaveURL(base + '/')
  await initial.page.getByTestId('car-request-close-btn').click()
  await expect(initial.page.getByRole('dialog')).toHaveCount(0)
  expect(initial.submissions).toHaveLength(0)
  console.log('PASS existing welcome modal flow')
  await initial.context.close()
  const blocked = await setup(390, 'vtauto-v2', false)
  await blocked.page.goto(base + '/tim-xe')
  await expect(blocked.page).toHaveURL(base + '/')
  await expect(blocked.page.getByTestId('car-request-page')).toHaveCount(0)
  await expect(blocked.page.getByTestId('open-car-request-trigger')).toHaveCount(0)
  expect(blocked.submissions).toHaveLength(0)
  console.log('PASS feature switch prevents direct entry')
  await blocked.context.close()
} finally {
  await browser.close()
}
