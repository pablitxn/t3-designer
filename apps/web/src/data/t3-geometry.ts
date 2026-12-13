import type { Apartment, Point2D, Wall } from '@t3-designer/scene-schema'

// The reference gives room areas only. Treat the estimated dimensions below
// as clear spans and solve the wall axes around them, in meters.
const estimated = {
  bedroomDepth: 3.5,
  westStripWidth: 2.2,
  closetWidth: 1.1,
  wcWidth: 0.72,
  balconyWidth: 2.4,
  wallHeight: 2.7,
  exteriorThickness: 0.18,
  interiorThickness: 0.1,
}

// Values transcribed from the supplied image, not independently verified against
// the diagnostic report referenced in its footer. Areas are square meters.
export const reported = {
  living: 16.39,
  kitchen: 4.26,
  bedroom1: 11.81,
  bedroom2: 9.32,
  bathroom: 3.21,
  entrance: 2.26,
  wc: 0.87,
  closet: 1.06,
  balcony: 1.26,
  basement: 8.54,
  carrez: 49.18,
}

// Plan coordinates are [X, Z]: right is +X, down is +Z. The schema's east/south
// labels are historical plan-axis labels, not surveyed compass bearings.
// The origin is the upper-left corner of the bounding rectangle, outside the
// stepped footprint; Y is height above its finished floor. The provisional
// true-north registration now lives in apartment-placement.ts.
const exterior = estimated.exteriorThickness / 2
const interior = estimated.interiorThickness / 2
const mixed = exterior + interior
const partition = estimated.interiorThickness
const serviceWidth = estimated.westStripWidth
const xService = serviceWidth + mixed
const xWc = estimated.wcWidth + mixed
const zBedroomsSouth = estimated.bedroomDepth + mixed
const zClosetSouth = zBedroomsSouth + mixed + reported.closet / estimated.closetWidth
const wcDepth = reported.wc / estimated.wcWidth
// The L-shaped bathroom wraps both WC partitions. Their axes end at the
// junction, leaving the outer half-thickness square on the bathroom side.
const wcRecess = (estimated.wcWidth + partition) * (wcDepth + partition) - interior ** 2
const bathroomDepth = (reported.bathroom + wcRecess) / serviceWidth
const kitchenDepth = reported.kitchen / serviceWidth
const bedroomSpan = (reported.bedroom1 + reported.bedroom2) / estimated.bedroomDepth + 2 * mixed

// The entrance's north wall changes thickness at the bedroom step. Its depth
// sets the living room width, which in turn locates that step. Solve the two
// short returns together so the polygons still tile exactly to the wall axes.
function solvePlan(bedroomWest: number) {
  const extraThickness = exterior - interior
  const entranceReturn = (bedroomWest - exterior) * extraThickness
  const zEntranceSouth = zBedroomsSouth + partition + (reported.entrance + entranceReturn) / serviceWidth
  const zBathroomSouth = zEntranceSouth + partition + bathroomDepth
  const zSouth = zBathroomSouth + mixed + kitchenDepth
  const livingReturn = (zClosetSouth - zBedroomsSouth - interior) * extraThickness
  const xLivingEast = xService + mixed + (reported.living - livingReturn) / (zSouth - zBedroomsSouth - mixed)
  const xEast = xLivingEast + mixed + estimated.closetWidth
  return { zEntranceSouth, zBathroomSouth, zSouth, xLivingEast, xEast, xBedroomsWest: xEast - bedroomSpan }
}

let plan = solvePlan(exterior)
for (let step = 0; step < 8; step++) {
  const next = solvePlan(plan.xBedroomsWest)
  if (Math.abs(plan.xBedroomsWest - next.xBedroomsWest) < 1e-12) break
  plan = next
}
const { xBedroomsWest, xEast, xLivingEast, zEntranceSouth, zBathroomSouth, zSouth } = plan
const xBedroomDivider = xBedroomsWest + mixed + reported.bedroom1 / estimated.bedroomDepth
const zWcSouth = zEntranceSouth + partition + wcDepth

function rectangle(west: number, north: number, east: number, south: number): Point2D[] {
  return [[west, north], [east, north], [east, south], [west, south]]
}

const perimeter: Point2D[] = [
  [xBedroomsWest, 0],
  [xEast, 0],
  [xEast, zClosetSouth],
  [xLivingEast, zClosetSouth],
  [xLivingEast, zSouth],
  [0, zSouth],
  [0, zBedroomsSouth],
  [xBedroomsWest, zBedroomsSouth],
]

function wall(id: string, from: Point2D, to: Point2D, kind: Wall['kind']): Wall {
  return {
    id, from, to, kind,
    height: estimated.wallHeight,
    thickness: kind === 'exterior' ? estimated.exteriorThickness : estimated.interiorThickness,
    estimated: true,
  }
}

const exteriorWallIds = [
  'exterior-north', 'exterior-east', 'exterior-closet-south',
  'exterior-living-east', 'exterior-south', 'exterior-west',
  'exterior-entrance-north', 'exterior-bedroom-west',
]

// Keep the decorative sign-in plan independent of the runtime validation library.
// Scene consumers use the validated apartment exported by t3.ts.
export const demoGeometry: Pick<Apartment, 'perimeter' | 'rooms' | 'walls' | 'doors' | 'windows' | 'balcony'> = {
  perimeter,
  rooms: [
    {
      id: 'bedroom-1', name: 'Chambre 1', reportedArea: reported.bedroom1,
      polygon: rectangle(xBedroomsWest, 0, xBedroomDivider, zBedroomsSouth),
      color: '#dfc7bf',
    },
    {
      id: 'bedroom-2', name: 'Chambre 2', reportedArea: reported.bedroom2,
      polygon: rectangle(xBedroomDivider, 0, xEast, zBedroomsSouth),
      color: '#c9d2bd',
    },
    {
      id: 'living', name: 'Salon / séjour', reportedArea: reported.living,
      polygon: rectangle(xService, zBedroomsSouth, xLivingEast, zSouth),
      color: '#e3d5bd',
    },
    {
      id: 'entrance', name: 'Entrée', reportedArea: reported.entrance,
      polygon: rectangle(0, zBedroomsSouth, xService, zEntranceSouth),
      color: '#ded6c3',
    },
    {
      id: 'wc', name: 'WC', reportedArea: reported.wc,
      polygon: rectangle(0, zEntranceSouth, xWc, zWcSouth),
      color: '#c9dadb',
    },
    {
      id: 'bathroom', name: 'Salle d’eau', reportedArea: reported.bathroom,
      // L-shaped: the WC occupies the northwest corner of this service block.
      polygon: [
        [xWc, zEntranceSouth], [xService, zEntranceSouth],
        [xService, zBathroomSouth], [0, zBathroomSouth],
        [0, zWcSouth], [xWc, zWcSouth],
      ],
      color: '#c1d3d2',
    },
    {
      id: 'kitchen', name: 'Cuisine', reportedArea: reported.kitchen,
      polygon: rectangle(0, zBathroomSouth, xService, zSouth),
      color: '#cfbea3',
    },
    {
      id: 'closet', name: 'Placard', reportedArea: reported.closet,
      polygon: rectangle(xLivingEast, zBedroomsSouth, xEast, zClosetSouth),
      color: '#ccc9bc',
    },
  ],
  walls: [
    ...perimeter.map((from, index) => wall(
      exteriorWallIds[index], from, perimeter[(index + 1) % perimeter.length], 'exterior',
    )),
    wall('bedroom-divider', [xBedroomDivider, 0], [xBedroomDivider, zBedroomsSouth], 'interior'),
    wall('bedroom-1-south', [xBedroomsWest, zBedroomsSouth], [xBedroomDivider, zBedroomsSouth], 'interior'),
    wall('bedroom-2-south', [xBedroomDivider, zBedroomsSouth], [xEast, zBedroomsSouth], 'interior'),
    wall('service-spine', [xService, zBedroomsSouth], [xService, zBathroomSouth], 'interior'),
    wall('entrance-service', [0, zEntranceSouth], [xService, zEntranceSouth], 'interior'),
    wall('wc-east', [xWc, zEntranceSouth], [xWc, zWcSouth], 'interior'),
    wall('wc-south', [0, zWcSouth], [xWc, zWcSouth], 'interior'),
    wall('bathroom-south', [0, zBathroomSouth], [xService, zBathroomSouth], 'interior'),
    wall('kitchen-living', [xService, zBathroomSouth], [xService, zSouth], 'interior'),
    wall('closet-west', [xLivingEast, zBedroomsSouth], [xLivingEast, zClosetSouth], 'interior'),
    // Video V04 shows a cased kitchen opening, with short returns and a lintel.
  ],
  // The six visible door swings are schematic. Positions, widths, heights, and
  // the renderer's open angle are estimates. Offsets follow each wall's direction.
  doors: [
    {
      id: 'main-entry', appearance: 'panel', finish: 'blue-gray', wallId: 'exterior-west',
      // Leave room for both perpendicular wall thicknesses in this narrow zone.
      offset: zSouth - (zBedroomsSouth + 0.11 + 0.68), width: 0.68, height: 2.04,
      hinge: 'end', opensToward: 1, locationConfidence: 'schematic', estimated: true,
    },
    {
      id: 'entrance-living', appearance: 'passage', finish: 'blue-gray', wallId: 'service-spine',
      offset: 0.08, width: 0.68, height: 2.04,
      hinge: 'end', opensToward: 1, locationConfidence: 'schematic', estimated: true,
    },
    {
      id: 'bedroom-1-entry', appearance: 'passage', finish: 'gray', wallId: 'bedroom-1-south',
      offset: xService + 0.22 - xBedroomsWest, width: 0.73, height: 2.04,
      hinge: 'end', opensToward: -1, locationConfidence: 'schematic', estimated: true,
    },
    {
      id: 'bedroom-2-entry', appearance: 'passage', finish: 'gray', wallId: 'bedroom-2-south',
      // Keep the passage clear of the closet leaf when it swings into the living room.
      offset: 0.26, width: 0.73, height: 2.04,
      hinge: 'start', opensToward: -1, locationConfidence: 'schematic', estimated: true,
    },
    {
      id: 'bathroom-entry', appearance: 'passage', finish: 'blue-gray', wallId: 'entrance-service',
      offset: xService - 0.14 - 0.68, width: 0.68, height: 2.04,
      hinge: 'end', opensToward: 1, locationConfidence: 'schematic', estimated: true,
    },
    {
      id: 'closet-entry', appearance: 'panel', finish: 'gray', condition: 'damaged-panel', wallId: 'closet-west',
      offset: 0.08, width: 0.73, height: 2.04,
      hinge: 'start', opensToward: 1, locationConfidence: 'schematic', estimated: true,
    },
    {
      // P03 confirms the separate WC door opening outward into the entrance.
      id: 'wc-entry', wallId: 'entrance-service',
      offset: 0.10, width: 0.55, height: 2.04,
      hinge: 'start', opensToward: -1, locationConfidence: 'observed', estimated: true,
      appearance: 'panel', finish: 'blue-gray', evidence: 'P03 and V04: separate WC opens from entrance; dimensions estimated.',
    },
    { id: 'kitchen-passage', wallId: 'kitchen-living', offset: 0.18, width: 1.55, height: 2.16,
      hinge: 'start', opensToward: 1, locationConfidence: 'observed', estimated: true,
      appearance: 'passage', finish: 'white', evidence: 'V04 40-44s: kitchen opening under lintel with short returns.' },
  ],
  // Presence is observed; exact placement/size is photo-aligned and estimated.
  windows: [
    { id: 'bedroom-1-window', wallId: 'exterior-north', offset: 0.78, width: 1.48, height: 1.36, sillHeight: 0.83, estimated: true, kind: 'casement', locationConfidence: 'observed', evidence: 'P07/P09/P10 and V04: two-leaf white window, radiator below.' },
    { id: 'bedroom-2-window', wallId: 'exterior-north', offset: xBedroomDivider - xBedroomsWest + 0.62, width: 1.40, height: 1.36, sillHeight: 0.83, estimated: true, kind: 'casement', locationConfidence: 'observed', evidence: 'P07 and V04: second bedroom window; exact room identity provisional.' },
    { id: 'kitchen-window', wallId: 'exterior-south', offset: xLivingEast - 1.66, width: 1.30, height: 1.12, sillHeight: 1.02, estimated: true, kind: 'casement', locationConfidence: 'observed', evidence: 'P06/P11 and V02: window along counter, partly obscured by fridge.' },
    { id: 'balcony-access', wallId: 'exterior-south', offset: 0.63, width: 1.46, height: 2.18, sillHeight: 0.02, estimated: true, kind: 'balcony-door', locationConfidence: 'observed', evidence: 'V04 40-44s: white double French door with opaque lower panels.' },
  ],
  balcony: {
    id: 'balcony', name: 'Balcon', reportedArea: reported.balcony,
    polygon: rectangle(
      xLivingEast - estimated.balconyWidth, zSouth + exterior,
      xLivingEast, zSouth + exterior + reported.balcony / estimated.balconyWidth,
    ),
  },
}
