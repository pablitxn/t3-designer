import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type RefObject, type TouchEvent } from 'react'
import type { Point2D } from '@t3-designer/scene-schema'
import type { Point3 } from '../data/apartment-placement'
import './FallbackView.css'

export function path(points: Point2D[]) {
  return 'M' + points.map(([x, y]) => `${+x.toFixed(3)},${+y.toFixed(3)}`).join(' ')
}

/** An orthographic drafting projection. The SVG ground transform, elevations,
 * projected labels and hit testing all use the same metre-to-screen mapping. */
function projection(yaw: number, tilt: number) {
  const x = Math.cos(yaw), z = Math.sin(yaw), pitch = Math.sin(tilt), rise = Math.cos(tilt)
  const depth = ([east, south]: Point2D) => east * z + south * x
  const at = (point: Point2D, height = 0): Point2D =>
    [point[0] * x - point[1] * z, depth(point) * pitch - height * rise]
  return {
    at, depth, rise, pitch,
    site: ([east, up, south]: Point3) => at([east, south], up),
    floor: (height = 0) => `matrix(${x} ${z * pitch} ${-z} ${x * pitch} 0 ${-rise * height})`,
    groundDelta: (dx: number, dy: number): Point2D => [x * dx + z * dy / pitch, -z * dx + x * dy / pitch],
  }
}
export type Projection = ReturnType<typeof projection>
export type FallbackLabels = {
  labels: readonly { id: string; position: Point3 | Point2D }[]
  elements: RefObject<Map<string, HTMLDivElement>>
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const initial = { angle: 0, tilt: 0, panX: 0, panY: 0, zoom: 1 }
function touchDistance({ touches }: TouchEvent<SVGSVGElement>) {
  const [a, b] = [touches[0], touches[1]]
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

type ViewOptions = {
  top: boolean
  angle: number
  tilt: number
  center: Point3
  span: Point2D
  overlay?: FallbackLabels
  reserveTimeline?: 'apartment' | 'building'
  onDeselect?: (id: null) => void
}

export function useFallbackView({ top, angle, tilt, center, span, overlay, reserveTimeline, onDeselect }: ViewOptions) {
  const ref = useRef<SVGSVGElement>(null)
  const [dimensions, resize] = useState({ width: 1200, height: 720 })
  const [view, update] = useState(initial)
  const gesture = useRef<{ id: number; x: number; y: number; pan: boolean; start: typeof initial } | null>(null)
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const editing = !!onDeselect
  const yaw = top ? 0 : angle + view.angle
  const elevation = top ? Math.PI / 2 : clamp(tilt + view.tilt, .28, 1.48)
  const camera = useMemo(() => projection(yaw, elevation), [yaw, elevation])
  const { width, height } = dimensions
  // The wide site view already includes headroom for the solar arc. Stacked
  // controls need their own clearance in portrait and short landscapes.
  const narrow = width <= 635
  const reserve = reserveTimeline === 'apartment' || (reserveTimeline === 'building' && (narrow || height < 510))
  const header = reserve ? Math.min(height * .27, reserveTimeline === 'building' ? 110 : 65) : 0
  const footer = reserve ? Math.min(height * .36, narrow ? 146 : 120) : 0
  const scale = Math.min(width / span[0], (height - header - footer) / span[1]) * view.zoom
  const [cx, cy] = camera.site(center)
  const left = cx - (width / 2 + view.panX) / scale
  const up = cy - ((height + header - footer) / 2 + view.panY) / scale

  // Expansion changes the ancestor's class without remounting this drawing.
  // Keep the first view button at the start of its modal focus loop.
  useLayoutEffect(() => {
    const node = ref.current!
    if (!editing) node.tabIndex = node.closest('.is-expanded') ? -1 : 0
  })

  useLayoutEffect(() => {
    const node = ref.current!
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width > 0 && height > 0) resize({ width, height })
    })
    observer.observe(node)
    function wheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey) return
      event.preventDefault()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      update(current => ({ ...current, zoom: clamp(current.zoom * Math.exp(-delta * .0016), .6, 5) }))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => { observer.disconnect(); node.removeEventListener('wheel', wheel) }
  }, [])

  useLayoutEffect(() => {
    // Both furniture editors already provide a focus stop and use the arrow
    // keys for placement. Reuse that stop instead of adding a second one.
    const target: EventTarget = ref.current!.closest('[tabindex]') ?? ref.current!
    function keyDown(event: Event) {
      if (!(event instanceof KeyboardEvent) || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
      const { key } = event
      if (key === '0') update(initial)
      else if (['+', '=', '-'].includes(key)) {
        update(current => ({ ...current, zoom: clamp(current.zoom * (key === '-' ? 1 / 1.15 : 1.15), .6, 5) }))
      } else if (!editing && key.startsWith('Arrow')) {
        const x = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft')
        const y = Number(key === 'ArrowDown') - Number(key === 'ArrowUp')
        const pan = top || event.shiftKey
        update(current => pan
          ? { ...current, panX: current.panX + x * 24, panY: current.panY + y * 24 }
          : { ...current, angle: current.angle - x * .12, tilt: clamp(current.tilt + y * .08, .28 - tilt, 1.48 - tilt) })
      } else return
      event.preventDefault()
    }
    target.addEventListener('keydown', keyDown)
    return () => target.removeEventListener('keydown', keyDown)
  }, [editing, top, tilt])

  // Label refs live in a sibling after the SVG, so wait for all refs to attach.
  useEffect(() => {
    if (!overlay) return
    for (const { id, position } of overlay.labels) {
      const node = overlay.elements.current.get(id)
      if (!node) continue
      const [x, y] = position.length === 2 ? camera.at(position) : camera.site(position)
      node.style.visibility = 'visible'
      node.style.transform = `translate3d(${(x - left) * scale}px, ${(y - up) * scale}px, 0) translate(-50%, -50%)`
    }
  }, [overlay, camera, scale, left, up])

  function down(event: PointerEvent<SVGSVGElement>) {
    if (!event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, pan: top || event.button === 2 || event.shiftKey, start: view }
  }
  function move(event: PointerEvent<SVGSVGElement>) {
    const drag = gesture.current
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    update(drag.pan
      ? { ...drag.start, panX: drag.start.panX + dx, panY: drag.start.panY + dy }
      : { ...drag.start, angle: drag.start.angle - dx * .006, tilt: drag.start.tilt + dy * .004 })
  }
  function startPinch(event: TouchEvent<SVGSVGElement>) {
    if (event.touches.length !== 2) return
    gesture.current = null
    pinch.current = { distance: Math.max(1, touchDistance(event)), zoom: view.zoom }
  }
  function zoomPinch(event: TouchEvent<SVGSVGElement>) {
    const start = pinch.current
    if (!start || event.touches.length !== 2) return
    const zoom = clamp(start.zoom * touchDistance(event) / start.distance, .6, 5)
    update(current => ({ ...current, zoom }))
  }
  function endPinch() { pinch.current = null }
  return {
    zoom: view.zoom,
    zoomBy: (distanceFactor: number) => update(current => ({ ...current, zoom: clamp(current.zoom / distanceFactor, .6, 5) })),
    fit: () => update(initial),
    camera, scale, bounds: { x: left, y: up, width: width / scale, height: height / scale },
    svgProps: {
      ref, className: 'fallback-drawing', viewBox: `${left} ${up} ${width / scale} ${height / scale}`,
      tabIndex: editing ? undefined : -1,
      'aria-keyshortcuts': editing ? undefined : 'ArrowLeft ArrowRight ArrowUp ArrowDown Plus - 0',
      onTouchStartCapture: startPinch, onTouchMoveCapture: zoomPinch, onTouchCancel: endPinch, onTouchEnd: endPinch,
      onPointerDown: down, onPointerMove: move, onLostPointerCapture: () => { gesture.current = null },
      onPointerUp: (event: PointerEvent<SVGSVGElement>) => {
        const drag = gesture.current
        if (event.button === 0 && drag?.id === event.pointerId && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) onDeselect?.(null)
      },
      onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
    },
  }
}
