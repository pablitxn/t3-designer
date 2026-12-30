import { HomeSurveySchema, type Apartment } from '@t3-designer/scene-schema'
import { roomEdges } from './furnish.ts'
import type { Spans } from './measurements.ts'

/** Bootstrap a worksheet without importing a file or another owner's notes.
 * Dimensions come from the selected reference's walls and its example joinery.
 * Keep even the known model dimensions provisional until measured on site. */
export function starterSurvey(apartment: Apartment, title: string, source: string) {
  if (apartment.id !== 't3-demo-reference') throw new Error('Expected the furnished reference')
  const room = (id: string, endX = .14, endZ = .14) => {
    const bounds = roomEdges(apartment, id)
    return { ...bounds, width: bounds.east - bounds.west - endX, length: bounds.south - bounds.north - endZ }
  }
  const large = room('bedroom-1'), small = room('bedroom-2'), living = room('living'), kitchen = room('kitchen')
  const closet = room('closet'), hall = room('entrance', .14, .10), wc = room('wc', .14, .10)
  const opening = (id: string) => {
    const window = apartment.windows.find(item => item.id === id)!
    const wall = apartment.walls.find(item => item.id === window.wallId)!
    const left = wall.from[0] + (wall.to[0] > wall.from[0] ? window.offset : -window.offset - window.width)
    return { ...window, left, right: left + window.width }
  }
  const first = opening('bedroom-1-window'), second = opening('bedroom-2-window')
  const sink = opening('kitchen-window'), balcony = opening('balcony-access')
  const deck = apartment.balcony!.polygon
  const door = apartment.doors.find(d => d.id === 'bedroom-2-entry')!
  const leaf = apartment.doors.find(d => d.id === 'closet-entry')!
  const height = apartment.walls.find(w => w.kind === 'exterior')!.height
  const sizes: Partial<Spans> = {
    largeWidth: large.width, largeDepth: large.length, largeHeight: height,
    largeFrameWidth: first.width, largeFrameHeight: first.height, largeSill: first.sillHeight,
    largeLeft: first.left - large.west - .09, largeRight: large.east - .05 - first.right,
    largeClearWidth: first.width - .09, largeClearHeight: first.height - .09,
    smallWidth: small.width, smallDepth: small.length, smallHeight: height,
    smallFrameWidth: second.width, smallFrameHeight: second.height, smallSill: second.sillHeight,
    smallLeft: second.left - small.west - .05, smallRight: small.east - .09 - second.right,
    smallClearWidth: second.width - .09, smallClearHeight: second.height - .09,
    smallDoorWidth: door.width - .056, smallDoorHeight: door.height - .026,
    smallDoorRight: small.width + .05 - door.offset - door.width + .028,
    smallRadiatorWidth: .90, smallRadiatorHeight: .60, smallRadiatorBase: .14, smallRadiatorDepth: .10,
    smallRadiatorLeft: second.left - small.west - .05 + (second.width - .90) / 2,
    closetWidth: closet.length, closetDepth: closet.width, closetHeight: height, closetLeaf: leaf.width - .045,
    livingWidth: living.width, livingMinimum: living.width, livingDepth: living.length, livingHeight: height,
    balconyFrameWidth: balcony.width, balconyFrameHeight: balcony.height, balconySill: balcony.sillHeight,
    balconySide: living.east - .09 - balcony.right, balconyHead: height - balcony.sillHeight - balcony.height,
    livingRadiatorWidth: .90, livingRadiatorHeight: .60, livingRadiatorDepth: .10, livingRadiatorTop: .78,
    kitchenWidth: kitchen.length, kitchenEffective: kitchen.length, kitchenLength: kitchen.width, kitchenHeight: height,
    kitchenFrameWidth: sink.width, kitchenFrameHeight: sink.height, kitchenSill: sink.sillHeight,
    kitchenLeft: sink.left - kitchen.west - .09, frameGap: balcony.left - sink.right, facadeSpan: living.east - kitchen.west - .18,
    counterWindow: .60, counterSink: .60, counterCooktop: .60, counterHeight: .915, upperHeight: .70,
    sinkWidth: .814, sinkDepth: .414, cooktopWidth: .579, cooktopDepth: .5195,
    boilerWidth: .40, boilerHeight: .75, boilerDepth: .30, boilerSide: .20, boilerHead: height - 1.95,
    hallDepth: hall.length, wcWidth: wc.width, wcDepth: wc.length,
    balconyWidth: Math.max(...deck.map(p => p[0])) - Math.min(...deck.map(p => p[0])),
    balconyDepth: Math.max(...deck.map(p => p[1])) - Math.min(...deck.map(p => p[1])),
  }
  return HomeSurveySchema.parse({
    title, version: 1, unit: 'cm', sources: [source], records: [], corrections: [],
    inputs: Object.fromEntries(Object.entries(sizes).map(([key, span]) => [
      key, { cm: Math.round(span * 10000) / 100, status: 'provisional', source },
    ])),
  })
}
