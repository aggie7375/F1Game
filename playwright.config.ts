import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 180000,
  expect: { timeout: 15000 },
  use: {
    baseURL: process.env.RACE_TEST_URL || 'https://f1game-xi.vercel.app',
    viewport: { width: 1280, height: 720 }
  }
})
