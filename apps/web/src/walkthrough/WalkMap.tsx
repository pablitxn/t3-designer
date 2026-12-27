import { Fragment, useId, useMemo, useState } from 'react'
import { polygonArea, polygonBounds, segmentWall, wallLength } from '@t3-designer/geometry'
import { fixtureDimensions, type DesignCustomization, type Point2D, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import { wardrobeSlot } from '../lib/wardrobe-slot'
import { ViewerPanel } from '../components/ViewerPanel'
import { walkCopy } from './copy'
import { walkEntityId, walkLevelOffset, type WalkDoorStates, type WalkFoundationContext, type WalkRoom, type WalkWorld } from './navigation'
import type { WalkWaypoint } from './route'
import type { WalkPose } from './WalkController'
import { WalkIcon } from './WalkIcon'

type MapProps = {
  snapshot: ProjectSnapshot
  context?: WalkFoundationContext
  levelId?: string
  pose: WalkPose | null
  world: WalkWorld
  doorStates: WalkDoorStates
  route?: WalkWaypoint[] | null
  highlight?: string
  previewFloors?: DesignCustomization['floors']
  wardrobe?: boolean
  select?: (id: string) => void
}

export function WalkMap({ snapshot, context, levelId, pose, world, doorStates, route, highlight, select, previewFloors, wardrobe }: MapProps) {
  const { locale } = useLocale()
  const gradient = useId()
  const level = context?.levels.find(item => item.id === levelId)
  const scene = level?.scene ?? snapshot
  const { apartment, fixtures, assets } = scene
  const slot = (wardrobe ?? scene.customization?.renovations?.wardrobe) && wardrobeSlot(apartment)
  const bounds = useMemo(() => polygonBounds(apartment.perimeter), [apartment])
  const geometry = useMemo(() => {
    const [dx, , dz] = context && levelId ? walkLevelOffset(context, levelId) : [0, 0, 0]
    const angle = scene.placement.rotationY - snapshot.placement.rotationY
    const cos = Math.cos(angle), sin = Math.sin(angle)
    const local = (x: number, z: number): Point2D => [cos * (x - dx) - sin * (z - dz), sin * (x - dx) + cos * (z - dz)]
    const walls = apartment.walls.flatMap(wall => {
      const length = wallLength(wall)
      const ux = (wall.to[0] - wall.from[0]) / length, uz = (wall.to[1] - wall.from[1]) / length
      return segmentWall(wall, [...apartment.doors, ...apartment.windows]).filter(segment => segment.bottom === 0)
        .map((segment, index) => <line key={wall.id + ':' + index} stroke="#213e32" strokeWidth={Math.max(wall.thickness, .105)} strokeLinecap="square"
          x1={wall.from[0] + ux * segment.offset} y1={wall.from[1] + uz * segment.offset}
          x2={wall.from[0] + ux * (segment.offset + segment.length)} y2={wall.from[1] + uz * (segment.offset + segment.length)} />)
    })
    const windows = apartment.windows.flatMap(opening => {
      const wall = apartment.walls.find(candidate => candidate.id === opening.wallId)
      if (!wall) return []
      const length = wallLength(wall)
      const dx = (wall.to[0] - wall.from[0]) / length, dz = (wall.to[1] - wall.from[1]) / length
      const x = wall.from[0] + dx * opening.offset, z = wall.from[1] + dz * opening.offset
      const endX = x + dx * opening.width, endZ = z + dz * opening.width
      return <Fragment key={opening.id}>
        <line x1={x} y1={z} x2={endX} y2={endZ} stroke="#d7e7e9" strokeWidth={Math.max(wall.thickness, .105)} />
        <line x1={x} y1={z} x2={endX} y2={endZ} stroke="#466772" strokeWidth={.046} />
      </Fragment>
    })
    const byId = new Map(assets.map(asset => [asset.id, asset]))
    const objects = fixtures.map(fixture => {
      const asset = byId.get(fixture.assetId)
      if (!asset) return null
      const [x, , z] = fixture.position, [w, , d] = fixtureDimensions(fixture, asset.dimensions)
      return <rect key={fixture.id} data-fixture-id={fixture.id} x={x - w / 2} y={z - d / 2} width={w} height={d}
        transform={`rotate(${-fixture.rotation * 180 / Math.PI} ${x} ${z})`} rx={.035} fill="#25382520" stroke="#30463159" strokeWidth={.032} />
    })
    return { local, angle, walls, windows, objects }
  }, [context, levelId, scene.placement, snapshot.placement, apartment, assets, fixtures])
  const { local, angle, walls, windows, objects } = geometry
  const visiblePose = pose && (pose.levelId ?? context?.activeLevelId) === levelId ? pose : null
  const point = visiblePose && local(visiblePose.x, visiblePose.z)
  const scale = Math.max(bounds.width, bounds.depth) / 8
  const padding = .35 * scale
  const target = route?.at(-1)
  const end = target && target.levelId === levelId && local(target.x, target.z)
  return <svg className={select ? 'walk-plan' : 'walk-map'} data-level-id={levelId} data-pitch={pose?.pitch ?? 0}
    data-feet-offset={pose?.feetOffset ?? 0} data-eye-height={pose?.eyeHeight ?? 1.65} data-grounded={pose?.grounded ?? true}
    viewBox={`${bounds.min[0] - padding} ${bounds.min[1] - padding} ${bounds.width + 2 * padding} ${bounds.depth + 2 * padding}`}
    role="img" aria-label={walkCopy[locale].map}>
    <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="white" stopOpacity=".05" /><stop offset="1" stopColor="white" stopOpacity=".96" /></linearGradient></defs>
    {apartment.rooms.map(room => {
      const id = levelId ? walkEntityId(levelId, room.id) : room.id
      return <polygon key={id} points={room.polygon.map(p => p.join(',')).join(' ')} data-room-id={id}
        fill={id === highlight ? '#80b798' : previewFloors?.[id]?.color ?? (id === visiblePose?.roomId ? '#aec3a1' : '#fffaf14d')} onClick={select && (() => select(id))} />
    })}
    {apartment.floorOpenings?.map(opening => <polygon key={opening.id} points={opening.polygon.map(p => p.join(',')).join(' ')}
      fill="#f3f5ed" stroke="#86927b" strokeWidth={.035} strokeDasharray=".1 .1" />)}
    {objects}
    {slot && <rect data-fixture-id="bedroom-wardrobe" x={slot.west} y={slot.north} width={slot.depth} height={slot.width}
      fill="#ddd1b9" stroke="#30463190" strokeWidth={.032} />}
    {walls}
    {windows}
    {world.blockers.map(leaf => {
      if (!leaf.doorId || (levelId && !world.doors.some(door => door.id === leaf.doorId && door.levelId === levelId))) return null
      const a = local(leaf.center[0] - leaf.cos * leaf.halfWidth, leaf.center[1] + leaf.sin * leaf.halfWidth)
      const b = local(leaf.center[0] + leaf.cos * leaf.halfWidth, leaf.center[1] - leaf.sin * leaf.halfWidth)
      return <line key={leaf.doorId} data-door-id={leaf.doorId} data-openness={doorStates[leaf.doorId]}
        x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#966b3b" strokeWidth={.07} strokeLinecap="round" />
    })}
    {route && <path d={route.map((p, index) => p.levelId === levelId
      ? (index && route[index - 1].levelId === levelId ? 'L' : 'M') + local(p.x, p.z).join(' ') : '').join(' ')}
      stroke="var(--walk-primary, #1b7049)" strokeWidth={.1 * scale} strokeDasharray={.18 * scale} fill="none" />}
    {end && <circle cx={end[0]} cy={end[1]} r={.21 * scale} fill="white" stroke="var(--walk-primary, #246640)" strokeWidth={.1 * scale} />}
    {point && visiblePose && <g transform={`translate(${point.join(' ')}) rotate(${(angle - visiblePose.yaw) * 180 / Math.PI})`}>
      <path d="M0 0 -1.05 -1.65 Q0 -2.22 1.05 -1.65Z" fill={`url(#${gradient})`} transform={`scale(${scale})`} />
      <circle r={.27 * scale} fill="var(--walk-primary, #206540)" stroke="white" strokeWidth={.085 * scale} />
    </g>}
  </svg>
}

type PickerProps = MapProps & {
  reference?: boolean
  roomName: (room: WalkRoom) => string
  details?: Record<string, string>
  onClose: () => void
  onWalk: (roomId: string) => void
  onStart: (roomId: string) => void
  canWalk: boolean
  notice: string
}

export function RoomPicker({ reference, roomName, details, onClose, onWalk, onStart, canWalk, notice, ...props }: PickerProps) {
  const { locale } = useLocale(), c = walkCopy[locale]
  const { formatArea } = useUnits()
  const [floor, setFloor] = useState(props.levelId)
  const [selection, setSelection] = useState<string>()
  const levelId = props.context?.levels.some(item => item.id === floor) ? floor : props.levelId
  const rooms = props.world.rooms.filter(room => room.levelId === levelId)
  const selected = rooms.find(room => room.id === selection) ?? rooms.find(room => room.id === props.pose?.roomId) ?? rooms[0]
  return <ViewerPanel id="walk-rooms" title={c.rooms} className="walk-rooms" onClose={onClose}>
    {props.context && <select aria-label={c.level} value={levelId} onChange={event => setFloor(event.target.value)}>
      {props.context.levels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>}
    <div className="walk-room-grid">
      <WalkMap {...props} levelId={levelId} highlight={selected?.id} select={setSelection} />
      <div className="walk-room-list">
        {rooms.map(room => <button key={room.id} type="button" aria-pressed={room === selected} data-room-id={room.id}
          onClick={() => setSelection(room.id)}>
          <span>{roomName(room)}</span><small>{details?.[room.id] ?? (reference ? formatArea(room.reportedArea) : formatArea(polygonArea(room.polygon), 1))}</small>
        </button>)}
      </div>
    </div>
    {notice && <p role="status">{notice}</p>}
    {selected && <div className="walk-room-actions">
      <button type="button" className="walk-button" onClick={() => onStart(selected.id)}><WalkIcon kind="pin" />{c.startHere}</button>
      <button type="button" className="walk-button walk-go" disabled={!canWalk} onClick={() => onWalk(selected.id)}><WalkIcon kind="walk" />{c.go}</button>
    </div>}
  </ViewerPanel>
}
