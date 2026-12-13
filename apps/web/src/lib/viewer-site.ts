import { polygonBounds } from '@t3-designer/geometry'
import { pointInEditorPolygon } from '@t3-designer/scene-schema'
import { localSite } from '../data/local-site'
import type { SitePoint } from '../data/building-site'
import { bridges, channel, eastBank, westBank } from '../data/odet'
import { outerBuildings } from '../data/odet-blocks'
import { district, districtRoads, riverTrees } from './riverside'
import { mappedPlant, nearTree, siteRandom, siteTrees, treeClearance } from './site-trees'

// Keep the plan and the two renderers in the same frame. The study, project
// snapshots and public dossier exports do not depend on this presentation layer.
export const viewerSite = localSite ?? {
  buildings: district, roads: districtRoads, outerBuildings,
  banks: [eastBank, westBank], channel, islands: [], water: [channel], bridges,
  riverName: 'Odet',
  riverView: { eye: [-42, 72], target: [-62.8, 22.5], label: [-74, 0] },
}

export function viewerTrees() {
  if (!localSite) return riverTrees()
  if (localSite.landscape) return localSite.landscape.trees.map(mappedPlant)
  const { buildings, roads, channel, groves, banks, grounds } = localSite
  const lots = grounds?.paving.map(footprint => ({ footprint, isTarget: false })) ?? []
  const paths = grounds?.paths.map(([width, points]) => ({ width, points })) ?? []
  const site = { buildings: [...buildings, ...lots, { footprint: channel, isTarget: false }], roads: [...roads, ...paths] }
  const trees = siteTrees(site)
  const random = siteRandom(519)
  const { nearRoad, nearBuilding } = treeClearance(site)
  // Dense riverside crowns can extend over the water. Keep trunks on land
  // and give bridge decks and buildings their own clearance.
  const land = treeClearance({ buildings: [...buildings, ...lots], roads: site.roads })
  for (const [index, bank] of banks.entries()) {
    bank.slice(1).forEach(([x, z], i) => {
      const [u, v] = bank[i]
      const length = Math.hypot(x - u, z - v)
      for (let d = 2; d < length; d += 4 + random() * 3) {
        const side = (index ? -1 : 1) * (1.3 + random() * 2.8)
        const position: SitePoint = [u + ((x - u) * d + (z - v) * side) / length, v + ((z - v) * d - (x - u) * side) / length]
        if (Math.hypot(...position) > 210 || land.nearRoad(position, 1.2) || pointInEditorPolygon(position, channel)) continue
        const radius = 3.2 + random() * 2.6
        if (!land.nearBuilding(position, radius) && !nearTree(position, trees, radius, .54)) {
          trees.push({ position, radius, height: radius * 2.7, seed: Math.floor(random() * 4294967296) })
        }
      }
    })
  }
  // Smaller garden trees occupy the gaps between detached houses.
  for (let i = 0; i < 1150 && trees.length < 280; i++) {
    const position: SitePoint = [random() * 460 - 230, random() * 440 - 240]
    const radius = 1.7 + random() * 2.2
    if (nearRoad(position, radius * .55) || nearBuilding(position, radius + .5, radius + 5)) continue
    if (!nearTree(position, trees, radius, .92)) {
      trees.push({ position, radius, height: radius * 2.65, seed: Math.floor(random() * 4294967296) })
    }
  }
  // IGN supplies canopy polygons. Individual trees are illustrative.
  for (const ring of groves) {
    const { min, width, depth } = polygonBounds(ring)
    for (let i = 0; i < Math.min(1200, width * depth / 10) && trees.length < 460; i++) {
      const position: SitePoint = [min[0] + width * random(), min[1] + depth * random()]
      const height = 7 + random() * 8, radius = height * .35
      if (!pointInEditorPolygon(position, ring) || nearRoad(position, 1) || nearBuilding(position, radius)) continue
      if (!nearTree(position, trees, radius, .8)) trees.push({ position, radius, height, seed: Math.floor(random() * 4294967296) })
    }
  }
  return trees
}
