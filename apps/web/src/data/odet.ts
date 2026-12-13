import type { BuildingFootprint, SitePoint } from './building-site.ts'

// The west portal faces the adapted square. The actual landmark is offset
// within the demo to clear the original road and preserve the study buildings.
export const cathedralPortal: SitePoint = [-47.7, -180.75]
export const cathedralYaw = 11 * Math.PI / 180
export function cathedralPoint(x: number, z: number): SitePoint {
  const c = Math.cos(cathedralYaw), s = Math.sin(cathedralYaw)
  return [cathedralPortal[0] + x * c + z * s, cathedralPortal[1] + z * c - x * s]
}
export const cathedral: BuildingFootprint = {
  id: 'quay-saint-corentin', rnbId: null, isTarget: false, label: 'Saint-Corentin',
  height: 19.3, roofHeight: 0, floors: null, groundAltitude: null, groundOffset: 0,
  planarAccuracy: null, verticalAccuracy: null, source: 'estimated',
  footprint: [
    [-17, 0], [17, 0], [17, 12], [12, 12], [12, 43], [18, 43], [18, 54], [12, 54],
    [12, 78], [10, 84], [6, 89], [0, 92.45], [-6, 89], [-10, 84], [-12, 78],
    [-12, 54], [-18, 54], [-18, 43], [-12, 43], [-12, 12], [-17, 12],
  ].map(([x, z]) => cathedralPoint(x, z)),
}

// Adapted from © IGN BD TOPO®, Licence Ouverte 2.0, 2026-12-12.
// The public centre's quays are rotated into the demo frame. The bend is
// redrawn around the preserved site. See docs/research/building-research.md.
// Section in metres along Z, with the west and east waterfronts in X.
export const odetSections: [number, number, number][] = [
  [-500, -449, -410], [-308, -294, -256], [-238, -231, -199], [-183, -180, -161],
  [-148, -161, -137], [-128, -150, -124], [-86, -131, -108],
  [-65, -124, -104], [-42, -117, -97], [-26, -104, -82],
  [-11, -90, -69], [5, -79, -60], [34, -67, -47], [53, -58, -39],
  [89, -42, -23], [120, -27, -8], [152, -12, 7], [196, 9, 28],
  [270, 44, 63], [500, 140, 164],
]

export const westBank: SitePoint[] = odetSections.map(([z, x]) => [x, z])
export const eastBank: SitePoint[] = odetSections.map(([z, , x]) => [x, z])
export const channel = [...westBank, ...eastBank.slice().reverse()]

export function bankX(bank: SitePoint[], z: number) {
  const end = bank.findIndex(p => p[1] >= z)
  if (end < 0) return bank[bank.length - 1][0]
  if (!end) return bank[0][0]
  const [x0, z0] = bank[end - 1], [x1, z1] = bank[end]
  return x0 + (x1 - x0) * (z - z0) / (z1 - z0)
}

export function shoreClearance([x, z]: SitePoint) {
  return Math.max(bankX(westBank, z) - x, x - bankX(eastBank, z))
}

// Selected crossings, snapped to both adapted banks. The centre pair
// connects the surviving paths. Deck widths and vertical profiles are illustrative.
export const bridges = [
  [-131, -121, 3], [-73, -66, 3], [-30, -20, 2.4], [-15, -6, 2.5],
  [34, 42, 2.8], [87, 97, 2.5], [119, 127, 2.5], [151, 159, 2.6], [194, 203, 3],
].map(([z, opposite, width]) => ({
  a: [bankX(eastBank, z), z] as SitePoint, b: [bankX(westBank, opposite), opposite] as SitePoint, width,
}))
