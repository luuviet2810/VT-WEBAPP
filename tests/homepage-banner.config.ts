import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'homepage-banner.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 60000,
  use: {
    serviceWorkers: 'block',
  },
  webServer: [
    {
      command: 'npx vite --host 127.0.0.1 --port 5299 --strictPort',
      cwd: '..',
      url: 'http://127.0.0.1:5299',
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
    {
      command: 'npx vite --mode publicweb --host 127.0.0.1 --port 5300 --strictPort',
      cwd: '..',
      url: 'http://127.0.0.1:5300',
      reuseExistingServer: !process.env.CI,
      timeout: 60000,
    },
  ],
  projects: [
    {
      name: 'desktop-chrome',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'mobile-chrome',
      use: {
        ...devices['Pixel 7'],
        channel: 'chrome',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'mobile-webkit',
      use: {
        ...devices['iPhone 13 Pro'],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
})
