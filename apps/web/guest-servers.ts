import { join } from 'node:path'
import type { PlaywrightTestConfig } from '@playwright/test'

// Full builds check the session even on the home page. Never use a developer's
// running API or account data as the anonymous baseline for browser tests.
export function guestServers(server: string, port: number, apiPort: number, dataDirectory: string): PlaywrightTestConfig['webServer'] {
  const baseURL = `http://127.0.0.1:${port}`
  // The local CI runner finishes both builds before starting read-only
  // previews. Their distinct ports and disposable APIs can share the output.
  const sharedPreview = process.env.T3_PARALLEL_PREVIEWS === 'true'
    && process.env.T3_CI_PREBUILT === 'true' && server.startsWith('./node_modules/.bin/vite preview ')
  return [
    {
      command: 'node ../../apps/api/src/index.ts', url: `http://127.0.0.1:${apiPort}/api/live`, reuseExistingServer: false,
      env: { NODE_ENV: 'development', T3_API_HOST: '127.0.0.1', T3_API_PORT: String(apiPort), T3_PUBLIC_URL: baseURL,
        T3_ACCOUNT_DATA_DIR: join(dataDirectory, 'accounts'), T3_ASSET_DATA_DIR: join(dataDirectory, 'assets'), T3_DATABASE_URL: '',
        T3_GENERATION_ENABLED: 'false', T3_BILLING_MODE: 'disabled', T3_INFERENCE_PROVIDER: 'openai', OPENAI_API_KEY: '',
        T3_AUTH_SECRET: '', OTEL_EXPORTER_OTLP_ENDPOINT: '', OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: '' },
    },
    {
      command: `${server}${sharedPreview ? ' --bypass-lock' : ''} --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: false,
      env: { T3_VITE_CACHE_DIR: join(dataDirectory, 'vite-cache'), T3_API_PROXY_URL: `http://127.0.0.1:${apiPort}` },
    },
  ]
}
