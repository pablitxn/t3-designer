import { defineConfig, loadEnv } from 'vite'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { localSitePreview } from './local-site-preview.ts'

export default defineConfig(({ mode, command, isPreview }) => {
  const local = command === 'serve' && !isPreview && mode === 'demo'
    && loadEnv(mode, process.cwd(), 'T3_LOCAL_SITE').T3_LOCAL_SITE === '1'
  return {
    plugins: [react(), tailwindcss(), local && localSitePreview()],
    ...(process.env.T3_VITE_CACHE_DIR ? { cacheDir: process.env.T3_VITE_CACHE_DIR } : {}),
    define: { __T3_BACKEND_ENABLED__: JSON.stringify(mode === 'full'), __T3_LOCAL_SITE__: JSON.stringify(local) },
    // Keep prebuilt browser tests on the same policy as the packaged site.
    preview: { headers: { 'Content-Security-Policy': readFileSync(new URL('../../docker/content-security-policy.txt', import.meta.url), 'utf8').trim() } },
    server: {
      host: '127.0.0.1', port: 5173, strictPort: true,
      ...(mode === 'full' ? { proxy: { '/api': process.env.T3_API_PROXY_URL || 'http://127.0.0.1:8787' } } : {}),
    },
  }
})
