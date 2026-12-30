import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// The collector profile is intercepted by origin in analytics.spec.ts.
// Both origins use the same production JS. Development disables analytics.
process.env.T3_ANALYTICS_E2E = '1'
const prebuilt = process.env.CI === 'true' && process.env.T3_CI_PREBUILT === 'true'
const outputDirectory = prebuilt ? 'artifacts/ci-full' : mkdtempSync(join(tmpdir(), 't3-analytics-'))
const port = Number(process.env.T3_ANALYTICS_E2E_PORT ?? 4175)
const disabledPort = Number(process.env.T3_ANALYTICS_DISABLED_E2E_PORT ?? 4176)
const baseURL = `http://127.0.0.1:${port}`
const disabledURL = `http://127.0.0.1:${disabledPort}`
// Two read-only preview servers intentionally share a build on distinct ports.
const preview = `./node_modules/.bin/vite preview --bypass-lock --outDir "${outputDirectory}" --host 127.0.0.1 --strictPort`
const build = prebuilt ? '' : `./node_modules/.bin/vite build --mode full --outDir "${outputDirectory}" --emptyOutDir && `

export default defineConfig({
  testDir: '../../tests/e2e/web',
  testMatch: 'analytics.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: 'list',
  outputDir: process.env.CI ? 'test-results/analytics' : join(outputDirectory, 'test-results'),
  use: {
    baseURL,
    locale: 'en-GB',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--disable-webgl'], ...(process.env.T3_PLAYWRIGHT_CHANNEL ? { channel: process.env.T3_PLAYWRIGHT_CHANNEL } : {}), ...(process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH } : {}) },
  },
  webServer: [{
    command: `${build}${preview} --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  }, {
    command: `${preview} --port ${disabledPort}`,
    url: disabledURL,
    reuseExistingServer: false,
    timeout: 120_000,
  }],
})
