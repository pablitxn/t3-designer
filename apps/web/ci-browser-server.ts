import { createServer, preview, type InlineConfig } from 'vite'

// The QA fixture allocates its own port and proxy for each disposable API.
export async function startQaServer(config: InlineConfig) {
  if (process.env.CI === 'true' && process.env.T3_CI_PREBUILT === 'true') {
    const { host, port, strictPort, proxy } = config.server ?? {}
    if (config.mode !== 'full' || host !== '127.0.0.1') throw new Error('Expected a local full-app QA fixture')
    return preview({ ...config, build: { outDir: 'artifacts/ci-webgl' }, preview: { host, port, strictPort, proxy } })
  }
  const server = await createServer(config)
  await server.listen()
  return server
}
