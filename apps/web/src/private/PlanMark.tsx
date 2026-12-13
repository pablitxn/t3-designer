import { apartmentBounds, segmentWall } from '@t3-designer/geometry'
import { demoGeometry } from '../data/t3-geometry'

// Use only the public demo geometry for this illustration, including on sign-in.
const { rooms, perimeter, walls, doors } = demoGeometry
const { center, width, depth } = apartmentBounds(demoGeometry)
const span = (width + depth) / 2 + 1
const transform = `matrix(1 .5 -1 .5 0 0) translate(${-center[0]} ${-center[1]})`
const segments = walls.flatMap(wall => {
  const dx = wall.to[0] - wall.from[0], dy = wall.to[1] - wall.from[1]
  const length = Math.hypot(dx, dy)
  const point = (at: number) => [wall.from[0] + dx * at / length, wall.from[1] + dy * at / length]
  return segmentWall(wall, doors).filter(segment => segment.bottom === 0)
    .map(({ offset, length }) => {
      const [x, y] = point(offset)
      const [u, v] = point(offset + length)
      return { x, y, u, v, thickness: wall.thickness }
    })
}).sort((a, b) => a.x + a.y + a.u + a.v - (b.x + b.y + b.u + b.v))

export function PlanMark() {
  const outline = perimeter.map(pair => pair.join(',')).join(' ')
  return <svg className="account-plan" aria-hidden="true" viewBox={`${-span} ${-span * .5 - 2} ${span * 2} ${span + 4}`} fill="none" stroke="currentColor">
    <g transform={`translate(0 1.8) ${transform}`} strokeWidth=".04">
      <polygon points={outline} fill="var(--settings-bg)" />
      {rooms.map(room => <polygon key={room.id} points={room.polygon.map(pair => pair.join(',')).join(' ')} fill="currentColor" fillOpacity={room.id === 'living' ? .22 : .04} />)}
      {segments.map(({ x, y, u, v, thickness }, index) => <line key={index} x1={x} y1={y} x2={u} y2={v} strokeWidth={thickness} />)}
    </g>
    <g transform={transform} strokeWidth=".03" strokeDasharray=".17 .11" opacity=".75">
      {perimeter.map(([x, y], i) => <line key={i} x1={x - 1.8} y1={y - 1.8} x2={x + 1.8} y2={y + 1.8} />)}
    </g>
    <g transform={`translate(0 -1.5) ${transform}`} strokeWidth=".035">
      <polygon points={outline} fill="var(--settings-bg)" />
      {segments.map(({ x, y, u, v }, index) => <g key={index}>
        <path d={`M${x} ${y}l-.8-.8L${u - .8} ${v - .8}l.8.8Z`} fill="var(--settings-bg)" />
        <path d={`M${x} ${y}l-.8-.8L${u - .8} ${v - .8}l.8.8Z`} fill="currentColor" fillOpacity={x === u ? .25 : .08} />
      </g>)}
    </g>
  </svg>
}
