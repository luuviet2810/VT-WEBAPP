import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: '.', testMatch: /(?:mobile-facebook-share|facebook-post-export)\.spec\.ts$/, workers: 1, reporter: 'list' })
