import { useContext, useEffect, useMemo } from 'react'
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Vector3 } from 'three'
import type { SitePoint } from '../data/building-site'
import { localSite, type LocalSite } from '../data/local-site'
import { siteRandom } from '../lib/site-trees'
import { SiteShadowCoverage } from './site-shadows'

const waterLevel = -1.65
const distance = ([x, z]: SitePoint, [u, v]: SitePoint) => Math.hypot(u - x, v - z)

function batch() {
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const tint = new Color()
  function vertex(p: Vector3, color: string, light = 1) {
    positions.push(p.x, p.y, p.z)
    tint.set(color).multiplyScalar(light).toArray(colors, colors.length)
    return positions.length / 3 - 1
  }
  function finish() {
    const mesh = new BufferGeometry()
    mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
    mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
    mesh.setIndex(indices)
    mesh.computeVertexNormals()
    return mesh
  }
  return { vertex, indices, finish }
}

function makeEdge({ banks, bridges, riverView }: LocalSite) {
  const soil = batch(), reeds = batch(), random = siteRandom(754)
  const patches: { lip: Vector3; foot: Vector3; across: Vector3; range: number }[] = []
  const rangeAt = (p: SitePoint) => Math.min(distance(p, riverView.eye), distance(p, riverView.target), distance(p, riverView.label))

  // Both banks follow the same direction. Share each profile with the next
  // span and bisect the turn so the bank stays closed around bends.
  banks.forEach((bank, side) => {
    const normals = bank.slice(1).map(([x, z], i) =>
      new Vector3(bank[i][1] - z, 0, x - bank[i][0]).normalize().multiplyScalar(side ? -1 : 1))
    let previous = -1, station = random() * 100
    for (let i = 0; i < normals.length; i++) {
      const start = bank[i], end = bank[i + 1], span = distance(start, end)
      const count = Math.ceil(span / (Math.min(rangeAt(start), rangeAt(end)) < 115 ? .9 : 5))
      for (let j = 0; j < count || (j === count && i === normals.length - 1); j++) {
        const t = j / count
        const p: SitePoint = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]
        const across = j || !i ? normals[i] : normals[i].clone().add(normals[i - 1]).normalize()
        const landing = bridges.some(b => distance(p, side ? b.b : b.a) < b.width * .5 + 1.5)
        const slope = .98 + .23 * Math.sin(station * .37) + .21 * random()
        const at = (out: number, y: number) => new Vector3(p[0], y, p[1]).addScaledVector(across, out)
        const crest = landing ? -.09 : .055 + .13 * random()
        const lip = at(.24 + random() * .18, crest)
        const foot = at(slope + .22, waterLevel - .26)
        const shade = .71 + .42 * random()
        const first = soil.vertex(at(-.68, -.12), '#758958', shade)
        soil.vertex(at(-.26, crest * .7), '#798b4c', shade)
        soil.vertex(lip, '#687a40', shade)
        soil.vertex(at(slope * .63, -.32 - .35 * random()), '#585536', shade)
        soil.vertex(at(slope, -1.12 - .25 * random()), '#574939', shade)
        soil.vertex(foot, '#282a21', shade)
        if (previous >= 0) {
          for (let k = 0; k < 5; k++) {
            const a = previous + k, b = first + k
            if (side) soil.indices.push(a, b, a + 1, b, b + 1, a + 1)
            else soil.indices.push(a, a + 1, b, b, a + 1, b + 1)
          }
        }
        previous = first
        if (!landing && rangeAt(p) < 126) patches.push({ lip, foot, across, range: rangeAt(p) })
        station += span / count
      }
    }
  })

  // Spend the fine detail budget near the river view, never per camera frame.
  patches.sort((a, b) => a.range - b.range)
  for (const { lip, foot, across, range } of patches) {
    const tangent = new Vector3(across.z, 0, -across.x)
    const lush = Math.sin(lip.x * .27 + lip.z * .37) + random() > .15
    if (soil.indices.length < 18500 * 3 && random() < (lush ? .43 : .86)) {
      const center = lip.clone().lerp(foot, .46 + .43 * random())
      const size = .19 + .29 * random()
      const top = soil.vertex(center.clone().addScaledVector(new Vector3(0, 1, 0), size * .72), lush ? '#7a7c54' : '#908873')
      const bottom = soil.vertex(center.clone().addScaledVector(new Vector3(0, -1, 0), size), '#373832')
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3, radius = size * (.8 + random() * .38)
        const rock = center.clone().addScaledVector(tangent, Math.cos(angle) * radius)
          .addScaledVector(across, Math.sin(angle) * radius * .78)
        rock.y += (random() - .5) * size * .38
        const a = soil.vertex(rock, '#625f51', .76 + random() * .43), b = i === 5 ? top + 2 : a + 1
        soil.indices.push(top, b, a, bottom, a, b)
      }
    }
    if (!lush && random() < .76) continue
    const tufts = range < 75 ? 3 : 1
    for (let clump = 0; clump < tufts && reeds.indices.length < 25800 * 3; clump++) {
      const wet = clump === 0 || random() < .38
      const root = (wet ? foot : lip).clone().addScaledVector(tangent, random() * .78 - .39)
        .addScaledVector(across, wet ? random() * .33 : -random() * .36)
      root.y = wet ? waterLevel - .1 : -.08
      const height = wet ? .56 + random() * .76 : .32 + random() * .44
      const tipColor = random() < .22 ? '#beb269' : wet ? '#99a852' : '#97aa60'
      for (let blade = 0; blade < 9; blade++) {
        const angle = random() * Math.PI * 2, h = height * (.53 + .49 * random())
        const bend = new Vector3(Math.cos(angle), 0, Math.sin(angle))
        const width = new Vector3(-bend.z, 0, bend.x).multiplyScalar(.026 + random() * .032)
        const base = root.clone().addScaledVector(bend, random() * .17)
        const mid = base.clone().addScaledVector(bend, .13 * h)
        mid.y += h * .57
        const tip = base.clone().addScaledVector(bend, h * (.22 + random() * .56))
        tip.y += h
        const i = reeds.vertex(base.clone().sub(width), '#383f21')
        reeds.vertex(base.add(width), '#434923')
        reeds.vertex(mid.clone().sub(width), '#728445')
        reeds.vertex(mid.add(width), '#75843d')
        reeds.vertex(tip, tipColor)
        reeds.indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4)
      }
    }
  }
  return { earth: soil.finish(), grass: reeds.finish() }
}

export function RiparianEdge() {
  const receiveShadow = useContext(SiteShadowCoverage)
  const edge = useMemo(() => localSite && makeEdge(localSite), [])
  useEffect(() => () => { edge?.earth.dispose(); edge?.grass.dispose() }, [edge])
  if (!edge) return null
  return <>
    <mesh name="river-bank" geometry={edge.earth} receiveShadow={receiveShadow} raycast={() => null}>
      <meshLambertMaterial vertexColors />
    </mesh>
    <mesh name="river-rushes" geometry={edge.grass} receiveShadow={receiveShadow} raycast={() => null}>
      <meshLambertMaterial vertexColors side={DoubleSide} />
    </mesh>
  </>
}
