import { useContext, useMemo, type RefObject } from 'react'
import { Matrix4, Vector3, type Group } from 'three'
import { SITE_PARCEL } from '../data/building-site'
import { cathedralPortal, cathedralYaw } from '../data/odet'
import { localSite } from '../data/local-site'
import { viewerSite, viewerTrees } from '../lib/viewer-site'
import { siteRandom } from '../lib/site-trees'
import { polygonShape } from './site-geometry'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import { NeighborDetails } from './NeighborDetails'
import { LocalParking } from './LocalParking'
import { OdetBridges } from './OdetBridges'
import { QuayLanterns } from './QuayLanterns'
import { RiparianEdge } from './RiparianEdge'
import { RiverWater } from './RiverWater'
import { SaintCorentin } from './SaintCorentin'
import { SiteLandscape } from './SiteLandscape'
import { SiteShadowCoverage } from './site-shadows'
import { useInstances, type Part } from './useSiteInstances'

const { buildings, roads, outerBuildings, bridges, banks: [eastBank, westBank] } = viewerSite
const openings = [viewerSite.channel]
const granite = ['#9e988e', '#aba59c', '#97938b', '#a8a398', '#b0a599']
const iron = '#36454b'

// Work in metres along each bank. Both railings stop at the actual bridge
// landings, including spans that meet the wall at an oblique angle.
function quayParts() {
  const parts: Part[] = [], lanterns: Part[] = []
  const size = new Vector3(), random = siteRandom(1003)
  for (const bank of [eastBank, westBank]) {
    const east = bank === eastBank
    let needsPost = true
    const entrances = bridges.map(bridge => ({ z: (east ? bridge.a : bridge.b)[1], half: bridge.width / 2 + .34 }))
    for (let i = 1; i < bank.length; i++) {
      const [x, z] = bank[i - 1], [ex, ez] = bank[i]
      const dx = ex - x, dz = ez - z, length = Math.hypot(dx, dz)
      const frame = new Matrix4().makeRotationY(-Math.atan2(dz, dx)).setPosition(x, 0, z)
      function part(color: string, t: number, y: number, inset: number, w: number, h: number, d: number, slope = 0, batch = parts) {
        const matrix = new Matrix4().makeRotationZ(slope).scale(size.set(w, h, d))
        batch.push({ matrix: matrix.setPosition(t, y, east ? -inset : inset).premultiply(frame), color })
      }
      part('#655f54', length / 2, -1.02, .22, length + .14, 2, .4)
      // The local river has no continuous promenade. Keep only a low bank.
      if (localSite) {
        part('#767859', length / 2, -.24, .12, length + .16, .43, .46)
        continue
      }
      if (z < -190 || z > 210) continue
      for (let row = 0; row <= 5; row++) {
        const count = Math.ceil(length / (row ? .86 : 1.24))
        const pitch = length / count
        for (let j = 0; j < count; j++) {
          const t = (j + .5) * pitch
          if (!row) part('#d3c8b3', t, -.012, .16, pitch - .012, .18, .46)
          else part(row === 5 ? '#615e4b' : granite[Math.floor(random() * granite.length)],
            t, .068 - .32 * row, .09, pitch - .016, .304, .22 + random() * .025)
        }
      }
      const panels = Math.ceil(length / 2), pitch = length / panels
      for (let j = 0; j < panels; j++) {
        const t = (j + .5) * pitch
        if (entrances.some(gate => Math.abs(z + t * dz / length - gate.z) < gate.half + pitch / 2)) {
          needsPost = true
          continue
        }
        part(iron, t, 1.13, .17, pitch, .066, .068)
        part(iron, t, .27, .17, pitch, .044, .044)
        if (needsPost) part(iron, t - pitch / 2, .6, .17, .075, 1.1, .075)
        needsPost = false
        part(iron, t + pitch / 2, .6, .17, .075, 1.1, .075)
        for (const sign of [-1, 1]) part(iron, t, .7, .17 + sign * .017,
          Math.hypot(pitch, .86), .036, .034, sign * Math.atan2(.86, pitch))
      }
      // Leave space for the crossing approaches and for two people to pass.
      const bays = Math.max(1, Math.round(length / 18))
      for (let j = 0; j < bays; j++) {
        const t = (j + .5) * length / bays
        if (entrances.some(gate => Math.abs(z + t * dz / length - gate.z) < 4)) continue
        part(iron, t, .24, 2.65, .21, .56, .21)
        part(iron, t, 1.65, 2.65, .095, 3.35, .095)
        part(iron, t, 3.32, 2.65, .36, .09, .36)
        part('#fff1cf', t, 3.55, 2.65, .29, .4, .29, 0, lanterns)
        part(iron, t, 3.78, 2.65, .43, .08, .43)
        part(iron, t, 3.86, 2.65, .26, .09, .26)
        if ((i + j) % 2 || t < 4) continue
        for (const leg of [-.68, .68]) part(iron, t + 2 + leg, .21, 2.65, .085, .5, .47)
        for (const slat of [-.16, 0, .16]) part('#a26b41', t + 2, .46, 2.65 + slat, 1.86, .075, .14)
        part('#925e37', t + 2, .66, 2.87, 1.86, .37, .08)
      }
    }
  }
  return { parts, lanterns }
}

function Quays({ altitude }: { altitude: number }) {
  const { parts, lanterns } = useMemo(quayParts, [])
  const ref = useInstances(parts)
  const receiveShadow = useContext(SiteShadowCoverage)
  return <>
    <instancedMesh name="odet-quays" ref={ref} args={[undefined, undefined, parts.length]} receiveShadow={receiveShadow} raycast={() => null}>
      <boxGeometry />
      <meshStandardMaterial roughness={.89} />
    </instancedMesh>
    {lanterns.length > 0 && <QuayLanterns parts={lanterns} altitude={altitude} pavement />}
  </>
}

/** Building viewer only. All of these assets are outside the solar model. */
export function Riverside({ sun, showNeighbors, foreground }: {
  sun: SolarPosition; showNeighbors: boolean; foreground: RefObject<Group | null>
}) {
  const planting = useMemo(viewerTrees, [])
  const islands = useMemo(() => viewerSite.islands.map(ring => polygonShape(ring)), [])
  return <>
    <SiteLandscape sun={sun} buildings={buildings} roads={roads} parcel={SITE_PARCEL} grounds={localSite?.grounds}
      holes={openings} planting={planting} showNeighbors={showNeighbors} landscape={localSite?.landscape} />
    {showNeighbors && localSite?.grounds && <LocalParking grounds={localSite.grounds} landscape={localSite.landscape} />}
    {islands.map((shape, index) => <mesh key={index} rotation-x={-Math.PI / 2} position-y={-1.8} raycast={() => null}>
      <extrudeGeometry args={[shape, { depth: 1.65, bevelEnabled: false }]} />
      <meshStandardMaterial color="#728559" roughness={.96} />
    </mesh>)}
    {showNeighbors && <NeighborDetails buildings={outerBuildings} altitude={sun.altitude} flatDatum includeWalls />}
    {!localSite && showNeighbors && <group position={[cathedralPortal[0], 0, cathedralPortal[1]]} rotation={[0, cathedralYaw, 0]}>
      <SaintCorentin altitude={sun.altitude} />
    </group>}
    <Quays altitude={sun.altitude} />
    {showNeighbors && localSite?.landscape && <RiparianEdge />}
    <OdetBridges bridges={bridges} altitude={sun.altitude} />
    <RiverWater sun={sun} foreground={foreground} />
  </>
}
