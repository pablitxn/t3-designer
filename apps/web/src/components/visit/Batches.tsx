import { useEffect, useMemo } from 'react'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { type Finish, type Parts } from './parts'
import { terrazzoMaps } from './terrazzo'

const surfaceMaps = new Map<string, CanvasTexture>()

/** A small, shared set of metric, repeatable surfaces. Keep image data out of
 * the scene document and bump maps in a linear colour space. */
function grain(kind: 'oak' | 'timber' | 'stone' | 'glaze') {
  const prior = surfaceMaps.get(kind)
  if (prior) return prior
  let seed = 49123
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const canvas = document.createElement('canvas')
  const oak = kind === 'oak'
  canvas.width = canvas.height = kind === 'timber' || oak ? 1024 : 512
  const size = canvas.width, c = canvas.getContext('2d')!
  if (kind === 'timber' || oak) {
    for (let y = 0; y < size; y += 32) {
      let x = -random() * 420
      while (x < size) {
        const length = oak ? size * 2 : 200 + random() * 440
        const hue = 16 + random() * 17
        c.fillStyle = oak ? `hsl(35 17% ${82 + random() * 5}%)` : `hsl(${hue} 19% ${60 + random() * 28}%)`
        c.fillRect(x, y, length + 1, 32)
        c.save()
        c.beginPath()
        c.rect(x, y, length, 32)
        c.clip()
        for (let n = 0; n < 52; n++) {
          const start = y + random() * 32, delta = (random() - .5) * 7
          c.beginPath()
          c.moveTo(x, start)
          c.bezierCurveTo(x + 75, start + delta, x + length * .82, start - delta, x + length, start)
          c.strokeStyle = random() < .5 ? 'rgba(255,244,218,.17)' : 'rgba(77,42,19,.09)'
          c.lineWidth = .4 + random() * .8
          c.stroke()
        }
        c.restore()
        x += length
      }
    }
  } else {
    const pixels = c.createImageData(size, size)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = kind === 'stone' ? 88 + random() * 45 + (random() > .958 ? 120 : 0) : 180 + random() * 22
      pixels.data.fill(value, i, i + 3)
      pixels.data[i + 3] = 255
    }
    c.putImageData(pixels, 0, 0)
  }
  const map = new CanvasTexture(canvas)
  if (kind !== 'glaze') map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  map.repeat.setScalar(kind === 'timber' ? 1.36 : 1.8)
  surfaceMaps.set(kind, map)
  return map
}

function Surface({ kind }: { kind: Finish }) {
  switch (kind) {
    case 'chrome': return <meshStandardMaterial vertexColors metalness={.92} roughness={.18} />
    case 'satin': return <meshStandardMaterial vertexColors metalness={.78} roughness={.31} />
    case 'enamel': return <meshStandardMaterial vertexColors roughness={.32} />
    case 'opal': return <meshStandardMaterial vertexColors roughness={.19} emissive="#faf1d9" emissiveIntensity={.18} />
    case 'glass': return <meshPhysicalMaterial vertexColors transparent opacity={.48} roughness={.18} depthWrite={false} clearcoat={.85} />
    case 'frost': return <meshStandardMaterial vertexColors transparent opacity={.78} roughness={.52} depthWrite={false} />
    case 'oak':
    case 'timber': return <meshStandardMaterial vertexColors map={grain(kind)} bumpMap={grain(kind)} bumpScale={.00035} roughness={kind === 'oak' ? .53 : .36} />
    case 'stone': return <meshStandardMaterial vertexColors map={grain(kind)} bumpMap={grain(kind)} bumpScale={.00048} roughness={.32} />
    case 'terrazzo': return <meshStandardMaterial {...terrazzoMaps()} />
    case 'glaze': return <meshStandardMaterial vertexColors bumpMap={grain(kind)} bumpScale={.0006} roughness={.24} />
    default: return <meshStandardMaterial vertexColors roughness={.62} />
  }
}

export function Batches({ parts, name }: { parts: Parts; name: string }) {
  const batches = useMemo(() => parts.finish(), [parts])
  useEffect(() => () => batches.forEach(batch => batch.geometry.dispose()), [batches])
  return <group name={name}>
    {batches.map(({ geometry, surface }) => <mesh key={surface} geometry={geometry}
      name={name + ' · ' + surface} castShadow={!['glass', 'frost', 'opal', 'joint'].includes(surface)} receiveShadow>
      <Surface kind={surface} />
    </mesh>)}
  </group>
}
