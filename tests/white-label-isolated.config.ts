import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'white-label-isolated.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 30000,
  use: { browserName: 'chromium', channel: 'chrome', serviceWorkers: 'block' },
})
