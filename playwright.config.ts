import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 90000,
  use: { baseURL: 'http://127.0.0.1:8097', viewport:{width:1280,height:720} },
  webServer: {
    command: '.venv/bin/python server.py --port 8097',
    url: 'http://127.0.0.1:8097',
    reuseExistingServer: false,
    stderr:'ignore'
  }
})
