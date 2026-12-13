import { SITE_BUILDINGS, type BuildingFootprint, type SitePoint, type SiteRoad } from './building-site'
import type { LocalLandscape } from './local-landscape'

declare const __T3_LOCAL_SITE__: boolean

export type LocalGrounds = {
  paving: SitePoint[][]
  paths: [width: number, points: SitePoint[]][]
  bays: [x: number, z: number, yaw: number, width: number][]
  cars: [x: number, z: number, yaw: number][]
  walls: [SitePoint, SitePoint][]
  posts: SitePoint[]
}

// Local metres only. The address is requested separately, on demand.
type Survey = {
  grounds?: LocalGrounds
  landscape?: LocalLandscape
  blocks: [number, number, number | null, SitePoint[], ...SitePoint[][]][]
  streets: [number, boolean, SitePoint[]][]
  banks: [SitePoint[], SitePoint[]]
  islands: SitePoint[][]
  groves: SitePoint[][]
  bridges: { a: SitePoint; b: SitePoint; width: number; pedestrian: boolean }[]
  riverName: string
  riverView: { eye: SitePoint; target: SitePoint; label: SitePoint }
  aerial?: { x: number; z: number; width: number; depth: number; year: number }
}

async function request(part: 'scene' | 'address' | 'aerial') {
  const response = await fetch('/__local-site/' + part, {
    method: 'POST', mode: 'same-origin', cache: 'no-store', redirect: 'error',
    headers: { 'X-T3-Preview': '1' },
  })
  if (!response.ok) throw new Error('Local preview unavailable')
  return response
}

async function loadSite() {
  const { blocks, streets, banks, islands, groves, bridges, riverName, riverView, aerial, grounds, landscape }: Survey = await (await request('scene')).json()
  const outerBuildings: BuildingFootprint[] = blocks.map(([height, roofHeight, floors, footprint, ...holes], i) => ({
    id: 'local-building-' + i, rnbId: null, isTarget: false, label: '', footprint, holes,
    height, roofHeight, floors, groundAltitude: null, groundOffset: 0,
    planarAccuracy: null, verticalAccuracy: null, source: 'ign-bdtopo',
  }))
  const roads: SiteRoad[] = streets.map(([width, isPath, points], i) => ({
    id: 'local-road-' + i, name: '', width, isPath, points,
  }))
  const channel = [...banks[0], ...banks[1].slice().reverse()]
  return {
    buildings: [...SITE_BUILDINGS, ...outerBuildings], outerBuildings, roads,
    banks, islands, channel, water: [channel, ...islands], groves, bridges, riverName, riverView, aerial, grounds, landscape,
  }
}

export type LocalSite = Awaited<ReturnType<typeof loadSite>>
export const localSite = typeof __T3_LOCAL_SITE__ !== 'undefined' && __T3_LOCAL_SITE__ && import.meta.env.DEV
  ? await loadSite() : null

export async function readLocalAddress() {
  if (!localSite) throw new Error('Local preview is disabled')
  return (await request('address')).text()
}

export async function readLocalPhoto() {
  if (!localSite?.aerial) throw new Error('Local imagery is unavailable')
  return (await request('aerial')).blob()
}
