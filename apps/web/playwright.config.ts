import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { guestServers } from './guest-servers'
import { defineConfig } from '@playwright/test'

const port = Number(process.env.T3_E2E_PORT ?? 4173)
const baseURL = `http://127.0.0.1:${port}`
// Compile before launching Chromium to keep the CI container within 2 GiB.
const prebuilt = process.env.CI === 'true' && process.env.T3_CI_PREBUILT === 'true'
// Render checks read the active Fiber store from the dedicated QA build.
// Direct Playwright invocations can select the same build as the package script.
const webgl = process.env.npm_lifecycle_event === 'test:e2e:webgl' || process.env.T3_QA_WEBGL === 'true'
const server = prebuilt
  ? `./node_modules/.bin/vite preview --mode full --outDir ${webgl ? 'artifacts/ci-webgl' : 'artifacts/ci-full'}`
  : 'pnpm dev:full'

export default defineConfig({
  testDir: '../../tests/e2e/web',
  // Analytics has a separate production-only server/configuration.
  // Role suites own their disposable API and separate configurations.
  testIgnore: ['**/analytics.spec.ts', '**/demo.spec.ts', '**/anonymous*.spec.ts', '**/shared-editor.spec.ts', '**/project-viewer.spec.ts', '**/owner-qa.spec.ts', '**/owner-webgl.spec.ts'],
  // Concurrent work in this checkout must not delete another run's traces.
  outputDir: process.env.CI ? 'test-results/i18n' : `/tmp/t3-designer-i18n-results-${process.pid}`,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    trace: prebuilt && process.env.GITLAB_CI === 'true'
      ? { mode: 'retain-on-failure', screenshots: false, snapshots: true, sources: true }
      : 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Exercise the documented fallback without depending on a host GPU.
    launchOptions: { args: ['--disable-webgl'], ...(process.env.T3_PLAYWRIGHT_CHANNEL ? { channel: process.env.T3_PLAYWRIGHT_CHANNEL } : {}), ...(process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.T3_PLAYWRIGHT_EXECUTABLE_PATH } : {}) },
  },
  webServer: guestServers(server, port, Number(process.env.T3_E2E_API_PORT ?? 8773), mkdtempSync(join(tmpdir(), 't3-web-data-'))),
})
