import { defineConfig } from '@playwright/test'

const hosted = process.env.RACE_TEST_URL
export default defineConfig({
  testDir: './tests',
  timeout: 90000,
  use: { baseURL: hosted || 'http://127.0.0.1:8097', viewport:{width:1280,height:720} },
  webServer: hosted ? undefined : {
    command: '.venv/bin/python server.py --port 8097',
    url: 'http://127.0.0.1:8097',
    reuseExistingServer: false,
    stderr:'ignore'
  }
})
