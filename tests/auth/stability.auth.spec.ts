import { test, expect } from '@playwright/test'

test('transient restoration failure retains token and offers retry', async ({ page }) => {
  let calls = 0
  await page.addInitScript(() => localStorage.setItem('vtauto_auth_token', 'test-token'))
  await page.route('**/api/auth/me', async route => { calls++; await route.fulfill({ status: 503, json: {} }) })
  await page.goto('/login')
  await expect(page.getByText('Thử khôi phục phiên')).toBeVisible()
  expect(calls).toBe(2)
  expect(await page.evaluate(() => localStorage.getItem('vtauto_auth_token'))).toBe('test-token')
})

test('rejected session is cleared without retry', async ({ page }) => {
  let calls = 0
  await page.addInitScript(() => localStorage.setItem('vtauto_auth_token', 'test-token'))
  await page.route('**/api/auth/me', async route => { calls++; await route.fulfill({ status: 401, json: {} }) })
  await page.goto('/login')
  await expect(page.getByText(/Phiên đăng nhập đã hết hạn/)).toBeVisible()
  expect(calls).toBe(1)
  expect(await page.evaluate(() => localStorage.getItem('vtauto_auth_token'))).toBeNull()
})

test('rate-limited login displays a specific error and stops loading', async ({ page }) => {
  await page.route('**/api/auth/login', route => route.fulfill({ status: 429, json: {} }))
  await page.goto('/login')
  await page.getByPlaceholder('email@example.com').fill('test@example.com')
  await page.getByPlaceholder('Nhập mật khẩu').fill('password')
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  await expect(page.getByText(/Quá nhiều lần thử/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeEnabled()
})
