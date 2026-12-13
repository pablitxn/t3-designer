import { SITE_BUILDINGS, SITE_ROADS, type SitePoint, type SiteRoad } from '../data/building-site.ts'
import { outerBuildings, outerRoads } from '../data/odet-blocks.ts'
import { bankX, bridges, cathedral, eastBank, shoreClearance, westBank } from '../data/odet.ts'
import { nearTree, siteRandom, siteTrees, treeClearance, type Tree } from './site-trees.ts'

export const district = [...SITE_BUILDINGS, ...outerBuildings, cathedral]

// The public dataset ends at the original 110 m crop. These short links
// join the two street networks visually. They have no routing semantics.
const links: SitePoint[][] = [
  [[-108.7, -115.8], [-109.7, -108.7], [-102.8, -103.6]],
  [[-92.2, -81.6], [-87.1, -70.8]], [[-11.2, -115.6], [-3.5, -110]],
  [[24.4, -120.1], [15.4, -110]], [[83.8, -91.4], [83, -81]],
  [[110, -8.6], [118, -4], [121, 3]], [[60.7, 110], [61.6, 112], [78, 106.5], [82, 105]],
  [[-106.3, 81.1], [-91.7, 74.5]], [[-71.8, 65.6], [-66, 62]],
]
// The original crop includes two paths across the water. Stop the painted
// segments at the nearest bridge entrance and omit the submerged stub.
const approaches = SITE_ROADS.map(road => {
  const land = road.points.filter(p => shoreClearance(p) >= 0)
  if (!land.length || land.length === road.points.length) return { ...road, points: land }
  const start = land[0] !== road.points[0]
  const [x, z] = start ? land[0] : land[land.length - 1]
  const distance = ([u, v]: SitePoint) => Math.hypot(u - x, v - z)
  const landing = bridges.flatMap(({ a, b }) => [a, b]).sort((a, b) => distance(a) - distance(b))[0]
  return { ...road, points: start ? [landing, ...land] : [...land, landing] }
}).filter(road => road.points.length > 1)

const streets = [...approaches, ...outerRoads, ...links.map((points, i) => ({
  id: 'connection-' + i, name: '', width: 4, isPath: false, points,
}))]

const walks: SiteRoad[] = [eastBank, westBank].map((bank, i) => ({
  id: 'promenade-' + i, name: '', isPath: true, width: 3.8,
  points: bank.slice(3, -2).map(([x, z]) => [x + (i ? -1.65 : 1.65), z]),
}))

export const districtRoads = [...streets, ...walks]

export function riverTrees(seed = 413) {
  const random = siteRandom(seed)
  const trees: Tree[] = siteTrees({ buildings: district, roads: districtRoads })
    .filter(tree => shoreClearance(tree.position) > tree.radius + 6)
  const { nearBuilding, nearRoad } = treeClearance({ buildings: district, roads: streets })
  function plant(position: SitePoint, height: number) {
    const radius = height * (.26 + random() * .1)
    if (nearRoad(position, .9) || nearBuilding(position, radius + .8)) return
    if (nearTree(position, trees, radius)) return
    trees.push({ position, radius, height, seed: Math.floor(random() * 4294967296) })
  }
  for (const bank of [eastBank, westBank]) {
    const side = bank === eastBank ? 1 : -1
    for (let z = -172; z < 186; z += 8.5) {
      if (bridges.some(({ a, b }) => Math.abs(z - (side > 0 ? a : b)[1]) < 4)) continue
      plant([bankX(bank, z) + side * 5.3, z], 8 + random() * 5)
    }
  }
  // Soften the transition from the dense inner blocks to the distant skyline.
  for (let i = 0; i < 580 && trees.length < 310; i++) {
    const angle = random() * 2 * Math.PI, distance = 102 + random() * 218
    const position: SitePoint = [Math.cos(angle) * distance, Math.sin(angle) * distance]
    if (shoreClearance(position) > 10) plant(position, 6 + random() * 9)
  }
  return trees
}
