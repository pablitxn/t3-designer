import { BoxGeometry, Color, Float32BufferAttribute } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// The v2 frame's centre bearer and side ledges end at 320 mm (gallery/bed.py).
export const mattressFrameUrl = '/demo-assets/fagelfjallet-v2/model.glb'
const ledge = .32, slatHeight = .016

// Height above the slats, edge inset and fabric colour. The upper fold rolls
// over the piping and into the quilted panel.
const profile = [
  [0, .024, '#c9bfad'],
  [.018, .004, '#b7afa2'],
  [.17, .004, '#c6bfb2'],
  [.18, .012, '#948a79'],
  [.184, .003, '#f8f2e7'],
  [.19, 0, '#d4c7b1'],
  [.209, .006, '#eee7db'],
  [.224, .027, '#faf6ef'],
] as const

export function mattressGeometry() {
  const rows = profile.length - 1
  const box = new BoxGeometry(2, 1, 2, 24, rows, 32)
  // Share vertices at the corners so the ticking wraps smoothly around them.
  const cover = mergeVertices(box.deleteAttribute('uv').deleteAttribute('normal'))
  const position = cover.getAttribute('position'), colors: number[] = []
  const tint = new Color()
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i), v = position.getZ(i)
    const row = Math.round((position.getY(i) + .5) * rows)
    const [height, inset, color] = profile[row]
    const x = u * (.7 - inset), z = v * (1 - inset)
    const radius = .095 - inset
    const dx = Math.max(0, Math.abs(x) - .605), dz = Math.max(0, Math.abs(z) - .905)
    const round = 1 - radius / Math.max(radius, Math.hypot(dx, dz))
    // Stagger the tuft depressions and fade them into a smooth perimeter.
    const edge = Math.min(1, (1 - Math.abs(u)) * 12, (1 - Math.abs(v)) * 16)
    const tuft = row === rows ? edge * ((1 + Math.cos(3 * Math.PI * u) * Math.cos(4 * Math.PI * v)) / 2) ** 4 : 0
    position.setXYZ(i, x - Math.sign(x) * dx * round, ledge + slatHeight + height - .011 * tuft, z - Math.sign(z) * dz * round)
    tint.set(color).multiplyScalar(1 - .18 * tuft).toArray(colors, colors.length)
  }
  cover.setAttribute('color', new Float32BufferAttribute(colors, 3))
  cover.computeVertexNormals()

  const slat = new BoxGeometry(1.39, slatHeight, .074).deleteAttribute('uv')
  const wood = new Color('#cead80'), rgb: number[] = []
  for (let i = 0; i < slat.attributes.position.count; i++) wood.toArray(rgb, rgb.length)
  slat.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  const slats = Array.from({ length: 17 }, (_, i) => slat.clone().translate(0, ledge + slatHeight / 2, (i - 8) * .112))
  return mergeGeometries([cover, ...slats])
}
