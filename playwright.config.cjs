const { defineConfig } = require('@playwright/test')

module.exports = defineConfig({
  testDir: './test/browser',
  testMatch: '*.spec.cjs',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: {
    command: 'node test/browser/server.cjs',
    url: 'http://127.0.0.1:4173/test/browser/fixture.html',
  },
})
