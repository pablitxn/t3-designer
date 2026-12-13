import { useContext, useEffect, useMemo } from 'react'
import { SiteShadowCoverage } from './site-shadows'
import { polygonBounds } from '@t3-designer/geometry'
import type { Point2D, ProjectSnapshot } from '@t3-designer/scene-schema'
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { SiteTrees } from './SiteTrees'
import type { LocalGrounds } from '../data/local-site'
import type { LocalLandscape } from '../data/local-landscape'
import { surfaceGeometry } from './surface-geometry'
import { gardenBorder, mappedPlant, siteRandom, siteTrees, type Tree } from '../lib/site-trees'
import type { SolarPosition } from '@t3-designer/scene-model/solar'

type Site = Pick<ProjectSnapshot, 'buildings' | 'roads'> & {
  parcel: { footprint: Point2D[] }
  grounds?: LocalGrounds
  landscape?: LocalLandscape
}
const groundY = -.04

// Fine, stationary aggregate and grass tufts. Mipmaps filter this small tile
// independently of the much larger map of planting beds and paved edges.
function groundGrain() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const random = siteRandom(4721)
  const pixels = c.createImageData(size, size)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = random() * 255
    pixels.data[i + 3] = 255
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 14000; i++) {
    c.fillStyle = random() < .5 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.55)'
    c.beginPath()
    c.ellipse(random() * size, random() * size, 1 + random() * 3, 1, random() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }
  const map = new CanvasTexture(canvas)
  map.wrapS = map.wrapT = RepeatWrapping
  map.anisotropy = 4
  return map
}

// Paint once in site meters. Rounded paths join at intersections without
// overlapping road meshes, depth flicker or extra draw calls per segment.
function terrainMap({ buildings, roads, parcel, grounds, landscape }: Site, showNeighbors: boolean, plantings: Tree[], mask?: Point2D[][]) {
  const { center: [x, z], width, depth } = polygonBounds([
    ...parcel.footprint, ...roads.flatMap(road => road.points), ...buildings.flatMap(b => b.footprint),
  ])
  const span = Math.max(240, width + 12, depth + 12)
  const canvas = document.createElement('canvas')
  const size = 2048, scale = size / span
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#879963'
  ctx.fillRect(0, 0, size, size)
  ctx.setTransform(scale, 0, 0, scale, size / 2 - x * scale, size / 2 - z * scale)
  ctx.lineJoin = ctx.lineCap = 'round'
  function outline(points: Point2D[], closed = true, append = false) {
    if (!append) ctx.beginPath()
    points.forEach(([px, pz], i) => i ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz))
    if (closed) ctx.closePath()
  }
  function stroke(color: string, width: number) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  outline(parcel.footprint)
  ctx.fillStyle = '#99aa72'
  ctx.fill()
  // Mown stripes follow the long axis of the parcel.
  ctx.save()
  ctx.clip()
  const lot = polygonBounds(parcel.footprint)
  ctx.translate(...lot.center)
  const edge = parcel.footprint.reduce((best, point, index, ring) => {
    const next = ring[(index + 1) % ring.length]
    const dx = next[0] - point[0], dz = next[1] - point[1]
    return dx * dx + dz * dz > best[0] ** 2 + best[1] ** 2 ? [dx, dz] : best
  }, [0, 0])
  ctx.rotate(Math.atan2(edge[1], edge[0]))
  const extent = Math.min(500, Math.hypot(lot.width, lot.depth))
  ctx.fillStyle = 'rgba(61,87,49,.11)'
  for (let i = -extent; i < extent; i += 2.8) ctx.fillRect(-extent, i, 2 * extent, 1.4)
  ctx.restore()
  const visible = buildings.filter(building => showNeighbors || building.isTarget)
  // Paint shared aprons layer by layer. Finishing the outlines of individual
  // garages first would leave circular seams where their paving overlaps.
  for (const layer of [0, 1, 2]) for (const building of visible) {
    outline(building.footprint)
    const pavement = building.height < 4.5 ? 5.6 : building.isTarget ? 3.8 : 1.6
    if (layer === 0) stroke('#696e51', pavement + .28)
    if (layer === 1) stroke('#ccc4ae', pavement)
    if (layer === 2) stroke(building.height < 4.5 ? '#b1ad9f' : '#beb9ab', pavement - .28)
  }
  if (grounds) {
    for (const layer of [0, 1]) for (const lot of grounds.paving) {
      outline(lot)
      if (!layer) stroke('#c3bdb0', .75)
      else {
        ctx.fillStyle = '#85827b'
        ctx.fill()
        stroke('#85827b', .15)
      }
    }
    for (const [width, points] of grounds.paths) {
      outline(points, false)
      stroke('#c8c0af', width + .36)
      stroke('#969187', width)
    }
  }
  if (landscape) {
    // The paths and planting islands share the ground texture. Paint them
    // before streets so a crossing path cannot cover the carriageway.
    for (const patch of landscape.gravel) {
      outline(patch)
      ctx.fillStyle = '#c9bea4'
      ctx.fill()
    }
    for (const bed of landscape.beds) {
      outline(bed)
      stroke('#d0cbb8', .63)
      ctx.fillStyle = '#82975f'
      ctx.fill()
    }
  }
  // Draw all pavement borders first so side streets merge with the carriageway.
  for (let layer = 0; layer < 5; layer++) for (const road of roads) {
    outline(road.points, false)
    const path = road.isPath
    if (layer === 0) stroke('#696d54', road.width + (path ? .48 : 2.45))
    if (layer === 1) stroke(path ? '#b6a384' : '#c6c1b5', road.width + (path ? .24 : 2.2))
    if (layer === 2) stroke(path ? '#d6cbb6' : '#ece5d1', road.width + (path ? 0 : .38))
    if (layer === 3 && !path) stroke('#52585a', road.width)
    if (layer === 4 && !path) stroke('#787d7e', Math.max(.1, road.width - .38))
  }
  // One contact mask per distance also keeps shared walls from darkening twice.
  ctx.beginPath()
  for (const building of visible) outline(building.footprint, true, true)
  for (const width of [2.4, 1.3, .65, .35]) stroke('rgba(42,36,23,.14)', width)
  // Bake contact into the actual ground. The soil collar remains visible
  // under the trunk even when the solar projection is far away or disabled.
  for (const { position: [px, pz], radius, seed } of plantings) {
    const size = radius * 1.38
    const contact = ctx.createRadialGradient(px, pz, 0, px, pz, size)
    contact.addColorStop(0, 'rgba(31,29,18,.95)')
    contact.addColorStop(.12, 'rgba(53,42,19,.63)')
    contact.addColorStop(.36, 'rgba(29,48,18,.35)')
    contact.addColorStop(1, 'rgba(37,54,23,0)')
    ctx.fillStyle = contact
    ctx.fillRect(px - size, pz - size, size * 2, size * 2)
    if (landscape && (radius < 1.5 || px * px + pz * pz > 105 ** 2)) continue
    const scatter = siteRandom(seed)
    for (let i = 0; i < 36; i++) {
      const angle = scatter() * Math.PI * 2, r = radius * scatter() * .74
      ctx.fillStyle = i % 2 ? 'rgba(62,64,37,.32)' : 'rgba(196,162,94,.36)'
      ctx.fillRect(px + Math.sin(angle) * r, pz + Math.cos(angle) * r, .16, .08)
    }
  }
  ctx.resetTransform()
  const random = siteRandom(715)
  const layer = document.createElement('canvas')
  const noise = layer.getContext('2d')!
  ctx.globalCompositeOperation = 'soft-light'
  for (const resolution of [24, 96, 384, 768]) {
    layer.width = layer.height = resolution
    const pixels = noise.createImageData(resolution, resolution)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = random() * 255
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = resolution === 24 ? 56 : 33
    }
    noise.putImageData(pixels, 0, 0)
    ctx.drawImage(layer, 0, 0, size, size)
  }
  // Use the spare alpha channel to clip the transparent crown projections
  // to the same banks as the terrain. The ground material itself is opaque.
  if (mask) {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.setTransform(scale, 0, 0, scale, size / 2 - x * scale, size / 2 - z * scale)
    ctx.fillStyle = '#000'
    for (const hole of mask) {
      outline(hole)
      ctx.fill()
    }
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  // surfaceGeometry uses [X,Z] directly as UV. CanvasTexture flips its Y axis.
  map.repeat.set(1 / span, -1 / span)
  map.offset.set(.5 - x / span, .5 + z / span)
  map.updateMatrix()
  return map
}

/** Presentation layer only. Keep the actual slab openings clear, including
 * overlapping storeys. The terrain and plantings never cast solar shadows. */
export function SiteLandscape({ buildings, roads, parcel, holes, showNeighbors = true, sun, planting, grounds, landscape }: Site & {
  holes?: Point2D[][]; showNeighbors?: boolean; sun?: SolarPosition; planting?: Tree[]
}) {
  const receiveShadow = useContext(SiteShadowCoverage)
  const trees = useMemo(() => showNeighbors ? planting ?? siteTrees({ buildings, roads }) : [], [buildings, roads, showNeighbors, planting])
  const border = useMemo(() => {
    if (!showNeighbors) return []
    if (landscape) return landscape.shrubs.map(mappedPlant)
    const lots = grounds?.paving.map(footprint => ({ footprint, isTarget: false })) ?? []
    return gardenBorder({ buildings: [...buildings, ...lots], roads }, parcel.footprint)
  }, [buildings, roads, parcel, grounds, showNeighbors, landscape])
  const mask = planting ? holes : undefined
  const map = useMemo(() => terrainMap({ buildings, roads, parcel, grounds, landscape }, showNeighbors,
    [...trees, ...border], mask), [buildings, roads, parcel, grounds, landscape, showNeighbors, trees, border, mask])
  const grain = useMemo(groundGrain, [])
  const surface = useMemo(() => surfaceGeometry([[-500, -500], [500, -500], [500, 500], [-500, 500]], holes ?? [], undefined, 0), [holes])
  useEffect(() => () => map.dispose(), [map])
  useEffect(() => () => grain.dispose(), [grain])
  useEffect(() => () => surface.dispose(), [surface])
  return <>
    <mesh name="site-terrain" geometry={surface} position={[0, groundY, 0]} receiveShadow={receiveShadow} raycast={() => null}>
      <meshStandardMaterial map={map} roughness={.96} onBeforeCompile={shader => {
        shader.uniforms.groundGrain = { value: grain }
        shader.vertexShader = 'varying vec2 groundUV;\n' + shader.vertexShader.replace('#include <uv_vertex>', `
          #include <uv_vertex>
          groundUV = position.xz / 26.;
        `)
        shader.fragmentShader = 'varying vec2 groundUV; uniform sampler2D groundGrain;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          float grass = smoothstep(.01, .08, diffuseColor.g - diffuseColor.r);
          float detail = texture2D(groundGrain, groundUV).r;
          diffuseColor.rgb *= 1. + (detail - .5) * mix(.35, .9, grass);
        `).replace('#include <fog_fragment>', `
          #include <fog_fragment>
          #if defined(USE_FOG) && !defined(FOG_EXP2)
            // Continue the terrain under the distant haze. The same noise
            // tile describes groups of trees at scales from 16 m to 0.45 m.
            float radius = length(groundUV) * 26.;
            float distant = smoothstep(80., 146., radius) * (1. - smoothstep(155., 445., radius));
            if (distant > 0.) {
              vec2 p = groundUV / 315.;
              float cover = .42 * texture2D(groundGrain, p).r
                          + .26 * texture2D(groundGrain, p * 2.8).r
                          + .17 * texture2D(groundGrain, p * 6.7).r
                          + .10 * texture2D(groundGrain, p * 15.).r
                          + .05 * texture2D(groundGrain, p * 36.).r;
              vec3 fields = mix(vec3(1.08, 1.05, .86), vec3(.68, .75, .59), smoothstep(.27, .73, cover));
              gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * fields, distant * fogFactor * .47);
            }
          #endif
        `)
      }} />
    </mesh>
    {(trees.length > 0 || border.length > 0) && <SiteTrees trees={trees} border={border} groundY={groundY}
      sun={sun} groundMask={mask ? map : undefined} surveyed={!!landscape} />}
  </>
}
