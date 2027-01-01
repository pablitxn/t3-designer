import { chromium } from '@playwright/test'
import { metalWebGLArgs } from './playwright-webgl.ts'

// The editor uses headless shell. The viewer uses full Chromium. Launching
// successfully alone cannot distinguish Metal from a software fallback.
for (const options of [{}, { channel: 'chromium' }]) {
  const browser = await chromium.launch({ ...options, args: metalWebGLArgs, timeout: 10_000 })
  try {
    const page = await browser.newPage()
    const supported = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return Boolean(info && /Metal/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
    })
    if (!supported) {
      process.exitCode = 1
      break
    }
  } finally { await browser.close() }
}
