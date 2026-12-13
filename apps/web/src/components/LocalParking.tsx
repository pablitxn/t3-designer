import { useContext, useMemo } from 'react'
import { Matrix4, Vector3 } from 'three'
import type { LocalGrounds } from '../data/local-site'
import type { LocalLandscape } from '../data/local-landscape'
import { siteRandom } from '../lib/site-trees'
import { ParkedCars } from './ParkedCars'
import { SiteShadowCoverage } from './site-shadows'
import { useInstances, type Part } from './useSiteInstances'

const paints = ['#414a50', '#a8afb4', '#e4e6df', '#646b74', '#774739', '#353d44', '#b33430', '#364d68']

function parkingDetails(grounds: LocalGrounds, landscape?: LocalLandscape) {
  const parts: Part[] = []
  const size = new Vector3(), frame = new Matrix4()
  const random = siteRandom(905)
  function box(color: string, x: number, y: number, width: number, height: number, depth: number) {
    const matrix = new Matrix4().makeScale(width, height, depth).setPosition(size.set(x, y, 0)).premultiply(frame)
    parts.push({ matrix, color })
  }
  for (const [x, z, yaw, width] of grounds.bays) {
    frame.makeRotationY(yaw).setPosition(x, 0, z)
    box('#e4dfcd', -width / 2, .009, .095, .012, 4.7)
  }
  // Fine markings would blur at the resolution of the district ground map.
  // Use the same instance batch as the parking dividers and entrance walls.
  for (const [[x, z], [u, v]] of landscape?.crossings ?? []) {
    const length = Math.hypot(u - x, v - z)
    const stripes = Math.max(1, Math.round(length))
    frame.makeRotationY(-Math.atan2(v - z, u - x)).setPosition(x, 0, z)
    for (let i = 0; i < stripes; i++) {
      box('#e4dfcd', (i + .5) * length / stripes, .009, .52 * length / stripes, .012, 2.65)
    }
  }
  for (const ring of landscape?.beds ?? []) {
    ring.forEach(([x, z], index) => {
      const [u, v] = ring[(index + 1) % ring.length]
      const length = Math.hypot(u - x, v - z)
      if (length < .01) return
      frame.makeRotationY(-Math.atan2(v - z, u - x)).setPosition(x, 0, z)
      box('#bbb6a2', length / 2, .035, length + .03, .11, .13)
    })
  }
  for (const [[x, z], [u, v]] of grounds.walls) {
    frame.makeRotationY(-Math.atan2(v - z, u - x)).setPosition(x, 0, z)
    const length = Math.hypot(u - x, v - z)
    box('#635f55', length / 2, .31, length, .62, .32)
    for (let row = 0; row < 3; row++) {
      const count = Math.ceil(length / .64) + row % 2, width = length / count
      for (let i = 0; i < count; i++) {
        const stone = ['#92846f', '#968d7c', '#a19882', '#888072'][Math.floor(random() * 4)]
        box(stone, (i + .5) * width, row * .2 + .11, width - .019, .185, .36)
      }
    }
    box('#bab19d', length / 2, .65, length, .08, .42)
    for (const offset of [.17, length - .17]) {
      box('#8b8276', offset, .65, .4, 1.3, .46)
      box('#b2a898', offset, 1.31, .45, .09, .5)
    }
    for (const y of [.82, 1.16]) box('#8f3c30', length / 2, y, length, .051, .051)
  }
  for (const [x, z] of grounds.posts) {
    frame.identity().setPosition(x, 0, z)
    box('#d7d4ca', 0, .35, .19, .7, .19)
    box('#8e8982', 0, .57, .2, .065, .2)
  }
  const cars = grounds.cars.map(([x, z, yaw]) => ({ x, z, yaw, color: paints[Math.floor(random() * paints.length)] }))
  return { cars, parts }
}

export function LocalParking({ grounds, landscape }: { grounds: LocalGrounds; landscape?: LocalLandscape }) {
  const { cars, parts } = useMemo(() => parkingDetails(grounds, landscape), [grounds, landscape])
  const ref = useInstances(parts)
  const receive = useContext(SiteShadowCoverage)
  return <group position-y={-.04}>
    <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} receiveShadow={receive} raycast={() => null}>
      <boxGeometry />
      <meshStandardMaterial roughness={.9} />
    </instancedMesh>
    <ParkedCars cars={cars} />
  </group>
}
