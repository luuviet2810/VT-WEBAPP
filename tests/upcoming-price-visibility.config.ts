import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'upcoming-price-visibility.spec.ts',
  workers: 1,
  reporter: 'list',
  timeout: 60000,
  use: {
    serviceWorkers: 'block',
  },
  webServer: [
    {
      command: 'npx vite --mode publicweb --host 127.0.0.1 --port 5307 --strictPort',
      cwd: '..',
      url: 'http://127.0.0.1:5307',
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
  ],
})
