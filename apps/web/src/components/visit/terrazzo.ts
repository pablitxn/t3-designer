import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type BufferGeometry } from 'three'
import type { Fixture } from '@t3-designer/scene-schema'

/** Match the grain across the two returns, the rotated sink and the cooktop.
 * The GLB is still in catalogue units. All other pieces already use metres.
 * Project each triangle as a whole so a bevel never stretches across a tile. */
export function projectTerrazzo(mesh: BufferGeometry, fixture?: Fixture, scale: [number, number, number] = [1, 1, 1]) {
  const [ox, oy, oz] = fixture?.position ?? [0, 0, 0]
  const c = Math.cos(fixture?.rotation ?? 0), s = Math.sin(fixture?.rotation ?? 0)
  const pos = mesh.getAttribute('position'), normal = mesh.getAttribute('normal'), uv = mesh.getAttribute('uv')
  for (let i = 0; i < pos.count; i += 3) {
    const top = Math.abs(normal.getY(i)) > .7
    const side = Math.abs(c * normal.getX(i) + s * normal.getZ(i)) > .7
    for (let j = i; j < i + 3; j++) {
      const x = pos.getX(j) * scale[0], z = pos.getZ(j) * scale[2]
      const u = ox + c * x + s * z, v = oz - s * x + c * z
      uv.setXY(j, !top && side ? v : u, top ? v : oy + pos.getY(j) * scale[1])
    }
  }
}

let shared: { map: CanvasTexture; roughnessMap: CanvasTexture } | undefined

/** A honed white matrix with pale quartz and smaller graphite fragments.
 * Chips are flush with the slab and slightly smoother than the binder. */
export function terrazzoMaps() {
  if (shared) return shared
  const size = 512, span = .42
  let seed = 39117
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  function layer(fill: string) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = fill
    ctx.fillRect(0, 0, size, size)
    return ctx
  }
  const stone = layer('#eeeee9'), polish = layer('#595959')
  const chips = ['#fcfcf8', '#f8faf8', '#d2d3cc', '#c4c6bf', '#aaada9', '#959891', '#6e7371']
  for (let i = 0; i < 8200; i++) {
    const x = random() * size, y = random() * size
    const radius = (1 + 4.7 * random() ** 2) * size / (span * 1000)
    const sides = 4 + Math.floor(random() * 4), angle = random() * Math.PI
    const path = new Path2D()
    for (let j = 0; j < sides; j++) {
      const a = angle + (j + random() * .45) * Math.PI * 2 / sides
      const r = radius * (.58 + random() * .42)
      path.lineTo(x + r * Math.cos(a), y + r * Math.sin(a))
    }
    path.closePath()
    stone.fillStyle = chips[Math.floor(random() * (radius < 4 ? chips.length : 5))]
    polish.fillStyle = random() < .5 ? '#3d3d3d' : '#494949'
    // Wrap fragments crossing any edge, including the four corners.
    const dx = x < radius ? size : x + radius > size ? -size : 0
    const dy = y < radius ? size : y + radius > size ? -size : 0
    function stamp(u: number, v: number) {
      stone.setTransform(1, 0, 0, 1, u, v)
      polish.setTransform(1, 0, 0, 1, u, v)
      stone.fill(path)
      polish.fill(path)
    }
    stamp(0, 0)
    if (dx) stamp(dx, 0)
    if (dy) stamp(0, dy)
    if (dx && dy) stamp(dx, dy)
  }
  const map = new CanvasTexture(stone.canvas), roughnessMap = new CanvasTexture(polish.canvas)
  map.colorSpace = SRGBColorSpace
  for (const texture of [map, roughnessMap]) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.anisotropy = 4
    texture.repeat.setScalar(1 / span)
  }
  return shared = { map, roughnessMap }
}
