import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { SiteShadowCoverage } from './site-shadows'
import { Line } from '@react-three/drei'
import { Color, DataTexture, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Object3D, RepeatWrapping } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SITE_BUILDINGS, SITE_PARCEL, SITE_ROADS, type BuildingFootprint } from '../data/building-site'
import { localSite } from '../data/local-site'
import { roofHeightAt, TARGET_SOLAR_ROOF } from '../energy/roof-layout'
import { previewPlacement, previewSections } from '../data/demo-preview'
import { siteToApartment, TARGET_STOREYS } from '../data/apartment-placement'
import { apartmentFacadeGeometry, apartmentFacadeTrim, apartmentSlab } from './apartment-facade'
import { SiteLandscape } from './SiteLandscape'
import { ShadowOnly } from './ShadowOnly'
import { neighborFinish, polygonShape, reverseFacadeEdges, roofGeometry } from './site-geometry'
import { NeighborDetails, WindowFinish } from './NeighborDetails'
import { siteRandom } from '../lib/site-trees'
import type { SolarPosition } from '@t3-designer/scene-model/solar'

export type BuildingCutaway = 'none' | 'floor' | 'apartment'

type Box = { position: [number, number, number]; scale: [number, number, number]; angle?: number }
const target = SITE_BUILDINGS.find(item => item.isTarget)!

const facadeBands = [3.45, 6.36, 9.27, 12.18]
const plasterSpan = 14

// A seamless horizontal field in site meters. Broad patches of limewash,
// fine grit and runoff below cornices modulate the same color and relief.
function plasterMap() {
  const size = 512, random = siteRandom(729)
  const pixels = new Uint8Array(size * size * 4)
  function field(columns: number, rows: number) {
    const values = Float32Array.from({ length: columns * (rows + 1) }, () => random() - .5)
    return (x: number, y: number) => {
      const u = x * columns / size, v = y * rows / size
      const left = Math.floor(u), right = (left + 1) % columns
      const bottom = Math.floor(v), fx = u - left, fy = v - bottom
      const sample = (row: number) => values[row * columns + left] * (1 - fx) + values[row * columns + right] * fx
      return sample(bottom) * (1 - fy) + sample(bottom + 1) * fy
    }
  }
  const wash = field(9, 10), grain = field(56, 64), streak = field(110, 8)
  const bands = localSite ? [15.28] : [...facadeBands, 15.28]
  for (let y = 0; y < size; y++) {
    const height = y / size * target.height
    const below = (bands.find(band => band >= height) ?? Infinity) - height
    const runoff = Math.max(0, 1 - below / .68) ** 2
    const weathering = 28 * Math.max(0, 1 - height / 2.4)
    for (let x = 0; x < size; x++) {
      const value = 228 + wash(x, y) * 21 + grain(x, y) * 16 + (random() - .5) * 24
        - runoff * (28 + 34 * streak(x, y)) - weathering
      const shade = Math.min(255, value)
      pixels.set([shade, shade, shade, 255], (y * size + x) * 4)
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Illustrative surface finish only. The physical shadow mesh stays unchanged.
function RoofFinish() {
  const map = useMemo(() => {
    const size = 128
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const row = Math.floor(y / 16)
      const offset = x + (row % 2) * 8
      const seam = offset % 16 < 2 || y % 16 < 2
      // The local roof has narrow standing seams running from ridge to gutter.
      const shade = localSite ? (x % 32 < 2 ? 165 : x % 32 === 2 ? 253 : 225 + Math.floor(x / 32) * 3)
        : seam ? 110 : 207 + (row * 17 + Math.floor(offset / 16) * 31) % 46
      pixels.set([shade, shade, shade, 255], (y * size + x) * 4)
    }
    const texture = new DataTexture(pixels, size, size)
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.generateMipmaps = true
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
  }, [])
  useEffect(() => () => map.dispose(), [map])
  if (localSite) return <meshStandardMaterial map={map} bumpMap={map} bumpScale={.009}
    color="#d3d4d0" metalness={.16} roughness={.52} side={DoubleSide} />
  return <meshStandardMaterial map={map} color="#626d85" roughness={.78} side={DoubleSide} />
}

function Volume({ building, base = 0, height = building.height, roof = true, roofDatum = building, castShadow = true, plaster = null, apartmentFacade = false }: {
  building: BuildingFootprint; base?: number; height?: number; roof?: boolean; roofDatum?: BuildingFootprint; castShadow?: boolean
  plaster?: DataTexture | null; apartmentFacade?: boolean
}) {
  const receiveShadow = useContext(SiteShadowCoverage)
  const geometry = useMemo(() => {
    const mass = new ExtrudeGeometry(polygonShape(building.footprint, building.holes), { depth: height, bevelEnabled: false })
    mass.rotateX(-Math.PI / 2)
    const wall = apartmentFacade ? mergeGeometries([mass, ...apartmentFacadeGeometry()]) : mass
    if (plaster) {
      // Project each face along its tangent. The same wall keeps continuous
      // UV coordinates where the building splits above and beside the flat.
      const { position, normal, uv } = wall.attributes
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), z = position.getZ(i)
        if (Math.abs(normal.getY(i)) > .5) uv.setXY(i, x / plasterSpan, z / plasterSpan)
        else uv.setXY(i, (x * normal.getZ(i) - z * normal.getX(i)) / plasterSpan, (base + position.getY(i)) / target.height)
      }
    }
    return wall
  }, [building, height, base, plaster, apartmentFacade])
  const roofMesh = useMemo(() => roof ? roofGeometry(building, roofDatum) : null, [building, roof, roofDatum])
  useEffect(() => () => { geometry.dispose(); roofMesh?.dispose() }, [geometry, roofMesh])
  // A common ground datum is deliberate: the source has building base altitudes,
  // but no terrain surface. It avoids inventing retaining walls or buried annexes.
  return <group>
    <mesh geometry={geometry} position={[0, base, 0]} castShadow={castShadow} receiveShadow={receiveShadow}>
      <meshStandardMaterial color={building.isTarget ? (localSite && !castShadow ? '#fff5db' : '#fbe4cb') : neighborFinish(building).plaster}
        map={plaster} bumpMap={plaster} bumpScale={.018} roughness={0.92} />
    </mesh>
    {roofMesh && <mesh geometry={roofMesh} castShadow={castShadow} receiveShadow={receiveShadow}>
      {building.isTarget && !castShadow ? <RoofFinish /> : <meshStandardMaterial vertexColors={!building.isTarget} roughness={0.8} side={DoubleSide} />}
    </mesh>}
  </group>
}

function Boxes({ boxes, color, castShadow = true, panes, altitude = 90 }: {
  boxes: Box[]; color?: string; castShadow?: boolean; panes?: Float32Array; altitude?: number
}) {
  const receiveShadow = useContext(SiteShadowCoverage)
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    const object = new Object3D()
    boxes.forEach((box, i) => {
      object.position.set(...box.position)
      object.scale.set(...box.scale)
      object.rotation.set(0, box.angle ?? 0, 0)
      object.updateMatrix()
      ref.current!.setMatrixAt(i, object.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [boxes])
  if (!boxes.length) return null
  return <instancedMesh ref={ref} args={[undefined, undefined, boxes.length]} castShadow={castShadow} receiveShadow={receiveShadow}>
    {panes ? <>
      <planeGeometry>
        <instancedBufferAttribute attach="attributes-roomStyle" args={[panes, 4]} />
      </planeGeometry>
      <WindowFinish altitude={altitude} modeledMullions />
    </> : <>
      <boxGeometry />
      <meshStandardMaterial color={color} roughness={.85} />
    </>}
  </instancedMesh>
}

function Facades({ cutaway = 'none', castShadow = true, altitude = 90 }: {
  cutaway?: BuildingCutaway; castShadow?: boolean; altitude?: number
}) {
  const local = Boolean(localSite) && !castShadow
  const details = useMemo(() => {
    const glass: Box[] = [], frames: Box[] = [], rails: Box[] = [], shutters: Box[] = [], trim: Box[] = [], zinc: Box[] = []
    const recesses: Box[] = []
    const styles: number[] = []
    const points = target.footprint
    const occupancy = siteRandom(4527)
    const finish = siteRandom(7531)
    const reverse = reverseFacadeEdges(points)
    points.forEach((a, edge) => {
      const b = points[(edge + 1) % points.length], length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const dx = (b[0] - a[0]) / length, dz = (b[1] - a[1]) / length
      const nx = reverse ? dz : -dz, nz = reverse ? -dx : dx
      const angle = Math.atan2(nx, nz)
      const add = (collection: Box[], t: number, y: number, width: number, height: number, depth: number, offset = 0.06) => collection.push({ position: [a[0] + dx * t + nx * offset, y, a[1] + dz * t + nz * offset], scale: [width, height, depth], angle })
      if (local) {
        const street = edge === 6, courtyard = edge === 2
        add(trim, length / 2, .41, length, .82, .075, .02)
        add(frames, length / 2, 15.38, length + .13, .21, .29, .1)
        add(zinc, length / 2, 15.5, length + .14, .08, .18, .19)
        if (street) {
          for (const fraction of [.14, .48, .82]) {
            const t = length * fraction
            const height = roofHeightAt(TARGET_SOLAR_ROOF, [a[0] + dx * t - nx * 3.2, a[1] + dz * t - nz * 3.2])
            add(recesses, t, height + .014, .78, .13, .42, -3.2)
            add(zinc, t, height + .095, .87, .05, .49, -3.2)
          }
        }
        if (length < 4 || edge === 1) return
        // The narrow stair bays separate groups of four full-height windows.
        // The courtyard balconies line up with the apartment's existing slab.
        const columns = street ? 15 : courtyard ? 18 : Math.max(1, Math.floor(length / 2.8))
        for (let column = 0; column < columns; column++) {
          const t = length * (column + .5) / columns
          const stair = street && column % 5 === 2
          const balcony = courtyard && column % 6 === 4
          if (stair) {
            add(recesses, t, 1.16, 1.36, 2.32, .14, .09)
            add(zinc, t, 1.13, .055, 2.24, .06, .18)
            add(zinc, t, 1.9, 1.33, .05, .06, .18)
            add(trim, t, 2.36, 1.84, .12, .56, .26)
          } else if (street) {
            add(recesses, t, .45, .96, .29, .04, .075)
            add(zinc, t, .45, .97, .035, .04, .105)
          }
          for (let floor = 0; floor < TARGET_STOREYS - Number(stair); floor++) {
            const width = stair ? .89 : balcony ? 1.65 : 1.21
            const height = stair ? .9 : balcony ? 2.16 : 1.82
            const y = (stair ? 3.53 : balcony ? 1.88 : 2.1) + floor * 2.91
            const light = occupancy() < .36 ? .45 + .62 * finish() : 0
            const warmth = finish(), curtain = stair ? 0 : finish()
            const blind = !stair && finish() < .44 ? height * (.15 + finish() * .8) : 0
            const span = balcony ? 2.4 : width + .28
            if (!keep({ position: [a[0] + dx * t, y, a[1] + dz * t], scale: [span, height + .25, 1], angle })) continue
            add(frames, t, y, width + .2, height + .18, .12)
            add(glass, t, y, width, height, .04, .13)
            styles.push(light, warmth, curtain, 0)
            add(frames, t, y, .048, height, .04, .16)
            if (blind) {
              const bottom = y + height / 2 - blind
              add(shutters, t, bottom + blind / 2, width, blind, .035, .205)
              add(zinc, t, bottom, width, .027, .04, .21)
            }
            const sill = y - height / 2
            if (balcony) add(frames, t, sill - .06, span, .15, .81, .36)
            else add(trim, t, sill - .03, span, .105, .29, .12)
            if (stair) continue
            const depth = balcony ? .72 : .32, railHeight = balcony ? 1 : .53
            for (const side of [-1, 1]) {
              add(rails, t + side * (span / 2 - .06), sill + railHeight / 2, .04, railHeight, .045, depth)
              if (balcony) add(rails, t + side * (span / 2 - .06), sill + railHeight, .045, .05, depth, depth / 2)
            }
            for (const row of [.32, .65, 1]) add(rails, t, sill + railHeight * row, span - .09, row === 1 ? .05 : .029, .042, depth)
          }
        }
        return
      }
      add(trim, length / 2, 15.28, length + .12, .18, .27, .1)
      add(trim, length / 2, .45, length, .8, .08, .015)
      if (!castShadow) {
        for (const y of facadeBands) add(trim, length / 2, y, length, .085, .16)
        add(zinc, length / 2, 15.43, length, .093, .14, .16)
      }
      // The short gable is blind as in the photos.
      if (length < 4 || (edge === 1)) return
      const columns = Math.max(1, Math.floor(length / (length > 20 ? 2.65 : 2.8)))
      if (!castShadow && length > 12) {
        for (let bay = 0; bay <= columns; bay += 5) {
          const center = Math.max(.26, Math.min(length - .26, length * bay / columns))
          add(zinc, center, 7.81, .10, 15.18, .10, .18)
        }
      }
      for (let column = 0; column < columns; column++) {
        const t = length * (column + .5) / columns
        const staircase = length > 20 && column % 5 === 2
        for (let floor = 0; floor < TARGET_STOREYS; floor++) {
          const width = staircase ? .72 : 1.14, height = staircase ? .85 : 1.58
          const y = 2.05 + floor * 2.91 - (staircase ? .35 : 0)
          const covered = (column * 3 + floor + edge) % 7 === 0 && !staircase
          // Sample every pane before culling so a section never changes
          // the lights or curtains on another part of the elevation.
          const light = occupancy() < .36 ? .45 + .62 * finish() : 0
          const warmth = finish(), curtain = staircase ? 0 : finish()
          // Cull whole visible window assemblies to avoid isolated railing bars
          // along the apartment cutout. Leave the solar pass unchanged.
          if (!castShadow && !keep({ position: [a[0] + dx * t + nx * .2, y, a[1] + dz * t + nz * .2],
            scale: [width + .32, height + .26, .45], angle })) continue
          add(frames, t, y, width + .22, height + .22, .12)
          if (!castShadow) {
            add(glass, t, y, width, height, .04, .16)
            styles.push(light, warmth, curtain, covered ? (height - .4) / height : 0)
            add(trim, t, y + height / 2 + .055, width + .24, .11, .23, .115)
          }
          if (covered) {
            if (castShadow) add(shutters, t, y + .2, width, height - .4, .04, .17)
          }
          else {
            add(frames, t, y, .05, height, .04, .17)
            add(frames, t, y + .24, width, .055, .04, .17)
          }
          add(trim, t, y - height / 2, width + .3, .09, .28, .15)
          if (!staircase) {
            add(rails, t, y - .36, width + .28, .045, .055, .37)
            if (!castShadow) for (let bar = -2; bar <= 2; bar++) {
              add(rails, t + bar * width / 6, y - .57, .025, .42, .035, .37)
            }
            add(rails, t - width / 2, y - .57, .035, .42, .045, .37)
            add(rails, t + width / 2, y - .57, .035, .42, .045, .37)
          }
          if (staircase && floor === 0) add(rails, t, 1.05, .95, 2, .12, .19)
        }
      }
    })
    function keep(box: Box) {
      const [x, y] = siteToApartment(box.position)
      const top = y + box.scale[1] / 2, bottom = y - box.scale[1] / 2
      if (cutaway === 'floor' && top > -apartmentSlab) return false
      // Approximate façade windows must never paint over the real apartment's
      // openings. Test the whole decoration's longitudinal extent, not only its
      // centre; long cornices would otherwise bridge a section opening.
      const angle = (box.angle ?? 0) - previewPlacement.rotationY
      const halfWidth = Math.abs(Math.cos(angle)) * box.scale[0] / 2 + Math.abs(Math.sin(angle)) * box.scale[2] / 2
      const overlaps = x + halfWidth > previewPlacement.bounds.minX - .2
        && x - halfWidth < previewPlacement.bounds.maxX + .2
      if (!overlaps) return true
      if (cutaway === 'apartment' && top > -apartmentSlab) return false
      return top <= 0 || bottom >= previewPlacement.wallHeight
    }
    const surrounds = !castShadow && cutaway === 'none' ? apartmentFacadeTrim() : { frames: [], trim: [] }
    return { glass, panes: new Float32Array(styles), frames: frames.filter(keep).concat(surrounds.frames), rails: rails.filter(keep), recesses: recesses.filter(keep),
      shutters: shutters.filter(keep), trim: trim.filter(keep).concat(surrounds.trim), zinc: zinc.filter(keep) }
  }, [cutaway, castShadow, local])
  return <>
    <Boxes boxes={details.glass} panes={details.panes} altitude={altitude} castShadow={false} />
    {local && <Boxes boxes={details.recesses} color="#323738" castShadow={false} />}
    <Boxes boxes={details.zinc} color={local ? '#aaaca8' : '#707778'} castShadow={false} />
    <Boxes boxes={details.frames} color="#fff9ef" castShadow={castShadow} />
    <Boxes boxes={details.rails} color={local ? '#913e32' : '#323d59'} castShadow={castShadow} />
    <Boxes boxes={details.shutters} color={local ? '#f8f6e9' : '#c9cfd9'} castShadow={castShadow} />
    <Boxes boxes={details.trim} color={local ? '#d2b58b' : '#ddc8b6'} castShadow={castShadow} />
  </>
}

export function SiteGround({ sun, showNeighbors = true, children }: { sun: SolarPosition; showNeighbors?: boolean; children?: React.ReactNode }) {
  return <>
    {children ?? <SiteLandscape sun={sun} buildings={SITE_BUILDINGS} roads={SITE_ROADS} parcel={SITE_PARCEL} showNeighbors={showNeighbors} />}
    <Line points={[...SITE_PARCEL.footprint, SITE_PARCEL.footprint[0]].map(([x, z]) => [x, .01, z])} color="#f0ebd7" lineWidth={1} dashed dashSize={.6} gapSize={.4} />
  </>
}

/** Keep the full cross-depth aperture in the solar pass. In the closed
 * exterior view, the plaster follows the building around the stepped plan
 * and leaves the apartment's own windows and balcony open. */
function TargetStructure({ cutaway, castShadow }: { cutaway: BuildingCutaway; castShadow: boolean }) {
  const plaster = useMemo(() => castShadow ? null : plasterMap(), [castShadow])
  useEffect(() => () => plaster?.dispose(), [plaster])
  const sections = useMemo(() => {
    const { before, apartmentBand, after } = previewSections
    return {
      sides: [before, after].filter(footprint => footprint.length >= 3).map((footprint, index) => ({ ...target, id: `${target.id}-side-${index}`, footprint })),
      middle: { ...target, id: `${target.id}-apartment-band`, footprint: apartmentBand },
    }
  }, [])
  const below = previewPlacement.floorElevation - apartmentSlab
  const ceiling = previewPlacement.floorElevation + previewPlacement.wallHeight
  return <>
    <Volume building={target} height={below} roof={false} castShadow={castShadow} plaster={plaster} />
    {cutaway !== 'floor' && sections.sides.map(building => <Volume key={building.id} building={building}
      base={below} height={target.height - below} roofDatum={target} castShadow={castShadow} plaster={plaster} />)}
    {cutaway === 'none' && <Volume building={sections.middle} base={ceiling} height={target.height - ceiling}
      roofDatum={target} castShadow={castShadow} plaster={plaster} apartmentFacade={!castShadow} />}
  </>
}

// The fixed neighbors share a ground datum and never move independently.
// Bake their original plaster colors into the wall vertices. Both passes
// can share one buffer, including the courtyards and exact roof outlines.
function neighborVolumes(buildings: BuildingFootprint[]) {
  const walls = buildings.map(building => {
    const wall = new ExtrudeGeometry(polygonShape(building.footprint, building.holes), { depth: building.height, bevelEnabled: false })
    wall.rotateX(-Math.PI / 2)
    const tint = new Color(neighborFinish(building).plaster)
    const colors = new Float32Array(wall.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    return wall.setAttribute('color', new Float32BufferAttribute(colors, 3))
  })
  const roofs = buildings.map(building => roofGeometry(building))
  return { walls: mergeGeometries(walls), roofs: mergeGeometries(roofs) }
}

/** Site-space building context. Turning context off or cutting the visible
 * building never changes the physical obstacles used by the sunlight pass. */
export function BuildingContext({ visible = true, cutaway = 'none', showNeighbors = true, altitude }: {
  altitude: number
  visible?: boolean
  cutaway?: BuildingCutaway
  showNeighbors?: boolean
}) {
  const neighbors = useMemo(() => SITE_BUILDINGS.filter(building => !building.isTarget), [])
  const receiveShadow = useContext(SiteShadowCoverage)
  const { walls, roofs } = useMemo(() => neighborVolumes(neighbors), [neighbors])
  useEffect(() => () => { walls.dispose(); roofs.dispose() }, [walls, roofs])
  const physical = useMemo(() => <>
    <TargetStructure cutaway="none" castShadow />
    <Facades />
    <mesh geometry={walls} castShadow><meshBasicMaterial /></mesh>
    <mesh geometry={roofs} castShadow><meshBasicMaterial side={DoubleSide} /></mesh>
  </>, [walls, roofs])
  return <>
    <ShadowOnly>{physical}</ShadowOnly>
    {visible && <>
      <TargetStructure cutaway={cutaway} castShadow={false} />
      <Facades cutaway={cutaway} castShadow={false} altitude={altitude} />
      {showNeighbors && <NeighborDetails buildings={neighbors} altitude={altitude} flatDatum local={Boolean(localSite)} />}
      {showNeighbors && <mesh geometry={walls} receiveShadow={receiveShadow}>
        <meshStandardMaterial vertexColors roughness={.92} />
      </mesh>}
    </>}
  </>
}
