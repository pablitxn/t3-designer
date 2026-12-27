import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { useLocale } from '../i18n/useLocale'
import type { ReviewCameraProps } from '../walkthrough/Walkthrough'
import { Button } from '../private/studio/controls'
import { designCopy, studioCopy } from '../private/studio/copy'

const min = 80, max = 240, limit = Math.PI * .46
const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
type Point = { x: number; y: number }
const length = ([a, b]: Point[]) => Math.hypot(a.x - b.x, a.y - b.y)
const center = ([a, b]: Point[]) => b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a
const directions: Record<string, number[]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

const help = {
  es: 'Arrastrá o usá las flechas para mirar alrededor. Ajustá el zoom con la rueda, dos dedos o las teclas más y menos. Inicio restablece el encuadre.',
  en: 'Drag or use the arrow keys to look around. Zoom with the wheel, pinch or plus and minus. Home resets the view.',
  fr: 'Glissez ou utilisez les flèches pour regarder autour de vous. Zoomez avec la molette, deux doigts ou les touches plus et moins. Début rétablit la vue.',
}

// Optical zoom keeps the walker's eye position and all collision constraints.
// One lens per visit, including the pause/resume cycle, reset on a room jump.
export function ReviewCamera({ canvas, input, active, panel, entered }: ReviewCameraProps) {
  const { locale } = useLocale(), c = studioCopy[locale], d = designCopy[locale]
  const lens = useRef({ percent: 100, yaw: 0, pitch: 0, fov: 78, center: false, origin: null as Point | null })
  const [shown, show] = useState(100)
  const ui = useRef<HTMLDivElement>(null)
  const change = useCallback((value: number) => {
    const s = lens.current
    s.percent = clamp(value, min, max)
    show(Math.round(s.percent))
    input.current.requestFrame?.()
  }, [input])
  const step = useCallback((direction: number) => {
    const n = Math.round(lens.current.percent)
    change(20 * (direction > 0 ? Math.floor(n / 20) + 1 : Math.ceil(n / 20) - 1))
  }, [change])
  const fit = useCallback(() => {
    Object.assign(lens.current, { center: true, yaw: 0, pitch: 0 })
    change(100)
  }, [change])
  useLayoutEffect(() => {
    const s = lens.current, channel = input.current
    channel.reviewLens = (body, camera, running) => {
      if (!(camera instanceof PerspectiveCamera)) return
      s.fov = camera.fov
      if (camera.zoom !== s.percent / 100) {
        camera.zoom = s.percent / 100
        camera.updateProjectionMatrix()
      }
      if (!s.origin) s.origin = { x: body.yaw, y: body.pitch }
      if (s.center) {
        body.yaw = s.origin.x
        body.pitch = s.origin.y
        s.center = false
      }
      if (s.yaw || s.pitch) {
        body.yaw = Math.atan2(Math.sin(body.yaw + s.yaw), Math.cos(body.yaw + s.yaw))
        body.pitch = clamp(body.pitch + s.pitch, -limit, limit)
        s.yaw = 0
        s.pitch = 0
      }
      if (running) s.origin = null
    }
    channel.requestFrame?.()
    return () => { delete channel.reviewLens }
  }, [input])
  useLayoutEffect(() => {
    const surface = canvas.current
    if (!surface || panel || active) return
    const points = new Map<number, Point>()
    const s = lens.current
    function rotate(yaw: number, pitch: number) {
      s.yaw += yaw
      s.pitch += pitch
      input.current.requestFrame?.()
    }
    const signals = new AbortController()
    const opts = { signal: signals.signal }
    surface.addEventListener('pointerdown', event => {
      if (event.button !== 0 || points.size >= 2) return
      try { surface.setPointerCapture(event.pointerId) } catch { return }
      event.preventDefault()
      surface.focus({ preventScroll: true })
      points.set(event.pointerId, { x: event.clientX, y: event.clientY })
      surface.classList.add('reviewDragging')
    }, opts)
    surface.addEventListener('pointermove', event => {
      if (!points.has(event.pointerId)) return
      const before = [...points.values()]
      points.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const after = [...points.values()], a = center(before), b = center(after)
      const focal = Math.max(1, surface.clientHeight * s.percent / 200 / Math.tan(s.fov * Math.PI / 360))
      if (after.length === 2 && length(before) > 3 && length(after) > 3) change(s.percent * length(after) / length(before))
      rotate(Math.atan((b.x - a.x) / focal), Math.atan((b.y - a.y) / focal))
    }, opts)
    const release = (id: number) => {
      points.delete(id)
      if (surface.hasPointerCapture(id)) surface.releasePointerCapture(id)
      if (!points.size) surface.classList.remove('reviewDragging')
    }
    const clear = () => [...points.keys()].forEach(release)
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      surface.addEventListener(name, event => release(event.pointerId), opts)
    }
    surface.addEventListener('wheel', event => {
      if (event.metaKey || !event.deltaY || points.size > 1) return
      event.preventDefault()
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientHeight : 1)
      change(s.percent * Math.exp(clamp(-pixels * (event.ctrlKey ? .009 : .00182), -.23, .23)))
    }, { ...opts, passive: false })
    window.addEventListener('blur', clear, opts)
    window.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || !ui.current) return
      if (event.target !== surface && !(event.target instanceof Node && ui.current.contains(event.target))) return
      const direction = directions[event.key]
      if (direction) {
        const scale = (event.shiftKey ? 2 : 8) * Math.PI / 180 * 100 / s.percent
        rotate(direction[0] * scale, direction[1] * scale)
      } else if (['+', '=', '-'].includes(event.key)) step(event.key === '-' ? -1 : 1)
      else if (event.key === '0') change(100)
      else if (event.key === 'Home') fit()
      else return
      event.preventDefault()
    }, opts)
    const oldTitle = surface.title, oldHelp = surface.getAttribute('aria-description')
    surface.title = help[locale]
    surface.setAttribute('aria-description', help[locale])
    return () => {
      signals.abort()
      clear()
      if (oldHelp === null) surface.removeAttribute('aria-description')
      else surface.setAttribute('aria-description', oldHelp)
      if (oldTitle) surface.title = oldTitle
      else surface.removeAttribute('title')
    }
  }, [active, panel, canvas, locale, step, fit, change, input])
  if (active || panel) return null
  return <div ref={ui} className="reviewCamera" role="group" aria-label={{ es: 'Cámara 3D', en: '3D camera', fr: 'Caméra 3D' }[locale]}>
    <div className="glass group">
      <Button icon="min" label={c.smaller} aria-keyshortcuts="-" disabled={shown <= min} onClick={() => step(-1)} />
      <Button className="zoomNum" label={c.zoomReset} aria-keyshortcuts="0" onClick={() => change(100)}>
        <span aria-live="polite">{shown}%</span>
      </Button>
      <Button icon="plus" label={c.greater} aria-keyshortcuts="+" disabled={shown >= max} onClick={() => step(1)} />
    </div>
    <Button icon="fit" className="glass" label={d.resetView} title={entered ? {
      es: 'Volver a la vista de la pausa', en: 'Return to the paused view', fr: 'Retrouver la vue à la pause',
    }[locale] : d.resetView} aria-keyshortcuts="Home" onClick={fit} />
  </div>
}
