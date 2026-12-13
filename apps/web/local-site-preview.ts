import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { landscapeSchema } from './src/data/local-landscape.ts'

type PreviewRequest = Pick<IncomingMessage, 'headers' | 'method' | 'url'> & {
  socket: Pick<IncomingMessage['socket'], 'localPort' | 'remoteAddress'>
}

export function previewRoute(req: PreviewRequest) {
  const host = '127.0.0.1:' + req.socket.localPort
  if (req.method !== 'POST' || req.socket.remoteAddress !== '127.0.0.1'
    || req.headers.host !== host || req.headers.origin !== 'http://' + host
    || req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['x-t3-preview'] !== '1') return null
  return req.url === '/scene' || req.url === '/address' || req.url === '/aerial' ? req.url : null
}

// Keep the private file outside the workspace and out of Vite's module graph.
export function localSitePreview(): Plugin {
  return {
    name: 'local-site-preview',
    apply: 'serve',
    configureServer(server) {
      if (server.config.server.host !== '127.0.0.1') throw new Error('The local site requires a loopback server')
      const directory = join(homedir(), '.config/t3-designer')
      const photo = join(directory, 'aerial.jpg')
      const bounds = join(directory, 'aerial.json')
      const surfaces = join(directory, 'grounds.json')
      const planting = join(directory, 'landscape.json')
      let data
      let aerial: { x: number; z: number; width: number; depth: number; year: number } | undefined
      let grounds
      let landscape
      try {
        data = JSON.parse(readFileSync(join(directory, 'site.json'), 'utf8'))
        if (existsSync(surfaces)) {
          const { paving, paths, bays, cars, walls, posts } = JSON.parse(readFileSync(surfaces, 'utf8'))
          grounds = { paving, paths, bays, cars, walls, posts }
        }
        if (existsSync(planting)) landscape = landscapeSchema.parse(JSON.parse(readFileSync(planting, 'utf8')))
        if (existsSync(photo) && existsSync(bounds)) {
          const { x, z, width, depth, year } = JSON.parse(readFileSync(bounds, 'utf8'))
          if ([x, z, width, depth, year].every(Number.isFinite) && width > 0 && depth > 0) {
            aerial = { x, z, width, depth, year }
          }
        }
      } catch {
        throw new Error('Local site unavailable. Check the private file or disable T3_LOCAL_SITE.')
      }
      const { address, scene } = data
      const { blocks, streets, banks, islands, groves, bridges, riverName, riverView } = scene
      const geometry = JSON.stringify({ blocks, streets, banks, islands, groves, bridges, riverName, riverView, aerial, grounds, landscape })
      server.middlewares.use('/__local-site', (req, res) => {
        res.setHeader('Cache-Control', 'private, no-store')
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        const route = previewRoute(req)
        if (!route) {
          res.writeHead(403).end()
          return
        }
        if (route === '/aerial') {
          if (!aerial) return res.writeHead(404).end()
          res.setHeader('Content-Type', 'image/jpeg')
          void readFile(photo).then(bytes => res.end(bytes), () => res.writeHead(404).end())
          return
        }
        const reveal = route === '/address'
        res.setHeader('Content-Type', reveal ? 'text/plain; charset=utf-8' : 'application/json')
        res.end(reveal ? address : geometry)
      })
    },
  }
}
