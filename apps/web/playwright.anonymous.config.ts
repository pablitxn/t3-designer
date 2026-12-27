import { guestServers } from './guest-servers'
import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

// Each invocation gets fresh accounts/assets and evidence. No .env or inference.
const webgl = process.env.T3_ANONYMOUS_WEBGL === '1'
const directory = process.env.T3_ANONYMOUS_RUN_DIR ?? (process.env.CI
  ? resolve('test-results/anonymous', webgl ? 'webgl' : 'ui')
  : mkdtempSync(join(tmpdir(), 't3-anonymous-')))
// CI uploads test-results, so session secrets and databases stay outside it.
const dataDirectory = process.env.T3_ANONYMOUS_DATA_DIR ?? mkdtempSync(join(tmpdir(), 't3-anonymous-data-'))
const port = Number(process.env.T3_ANONYMOUS_WEB_PORT ?? 4190)
const apiPort = Number(process.env.T3_ANONYMOUS_API_PORT ?? 8790)
const baseURL = `http://127.0.0.1:${port}`
// Compile before launching Chromium to keep the CI container within 2 GiB.
const prebuilt = process.env.CI === 'true' && process.env.T3_CI_PREBUILT === 'true'
const server = prebuilt
  ? `./node_modules/.bin/vite preview --mode full --outDir ${webgl ? 'artifacts/ci-webgl' : 'artifacts/ci-full'}`
  : 'pnpm exec vite --mode full'
const browserName = process.env.T3_ANONYMOUS_BROWSER === 'webkit' ? 'webkit' : 'chromium'
const executablePath = process.env.T3_ANONYMOUS_EXECUTABLE

// Avoid continuous screen recording during software WebGL. Keep explicit
// screenshots and retain DOM snapshots and sources for failed cases.
const trace = prebuilt && webgl
  ? { mode: 'retain-on-failure' as const, screenshots: false, snapshots: true, sources: true }
  : 'on' as const

export default defineConfig({
  testDir: '../../tests/e2e/web',
  testMatch: webgl ? ['anonymous-webgl.spec.ts', 'building-map.spec.ts', 'demo-drag.spec.ts'] : [
    'anonymous.spec.ts', 'anonymous-details.spec.ts', 'i18n.spec.ts', 'settings.spec.ts', 'public-assets.spec.ts',
    'demo-layout.spec.ts', 'arrangement-controls.spec.ts', 'apartment-viewer.spec.ts',
    'building-studio.spec.ts', 'energy.spec.ts',
  ],
  grepInvert: webgl ? undefined : /@webgl/,
  fullyParallel: false, workers: 1, retries: 0, forbidOnly: true,
  timeout: webgl ? 180_000 : 45_000,
  expect: { timeout: 10_000 },
  outputDir: join(directory, 'browser'),
  reporter: [['list'], ['json', { outputFile: join(directory, 'results.json') }], ['html', { outputFolder: join(directory, 'report'), open: 'never' }]],
  use: {
    baseURL, browserName, locale: 'en-GB', timezoneId: 'Europe/Paris',
    trace, screenshot: 'only-on-failure',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      ...(browserName === 'chromium' ? { args: webgl
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl', '--ignore-gpu-blocklist']
        : ['--disable-webgl'] } : {}),
    },
  },
  projects: [
    { name: `${browserName}-touch-320`, use: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true } },
    { name: `${browserName}-touch-430`, use: { viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true } },
    { name: `${browserName}-desktop`, use: { viewport: { width: 1440, height: 1000 }, hasTouch: false, isMobile: false } },
  ],
  webServer: guestServers(server, port, apiPort, dataDirectory),
})
