import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'facebook-post-export.spec.ts',
  reporter: 'list',
})
