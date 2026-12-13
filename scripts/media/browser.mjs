import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

// Use the same Playwright and Vite versions as the web workspace.
export const root = fileURLToPath(new URL('../../', import.meta.url))
export const requireWeb = createRequire(new URL('../../apps/web/package.json', import.meta.url))
export const { chromium, expect } = requireWeb('@playwright/test')
