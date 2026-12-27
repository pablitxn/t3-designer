import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  isWalkPositionFree,
  moveWalkBody,
  roomAtPosition,
  walkLevelAtPosition,
  WALK_CROUCH_HEIGHT,
  WALK_EYE_HEIGHT,
  stepWalkVertical,
  type WalkWorld,
  type WalkSpawn,
} from './navigation'
import type { WalkDestination, WalkWaypoint } from './route'
import {
  advanceWalkGuide, captureWalkPointer, restoreWalkBody, pickWalkFloor, walkCameraOffset, walkStride,
  type WalkBody, type WalkGuide, type WalkPose, type WalkRouteEnd,
} from './walk-motion'

export type { WalkPose } from './walk-motion'

export type WalkInput = {
  /** Wake the demand-rendered canvas from the overlay controls. */
  requestFrame?: () => void
  /** Optional optical controls while reviewing a room at the walker's eye position. */
  reviewLens?: (body: WalkBody, camera: import('three').Camera, active: boolean) => void
  forward: number
  right: number
  /** Positive values turn right; look deltas are consumed after each frame. */
  turn: number
  lookX: number
  lookY: number
  fast: boolean
  crouch: boolean
  /** One-shot request, consumed by the next active frame. */
  jump: boolean
  /** One-shot use action, consumed by the next active frame. */
  interact: boolean
}

type WalkControllerProps = {
  world: WalkWorld
  /** Door leaves can change without resetting the visit's spawn or orientation. */
  collisionWorld: WalkWorld
  active: boolean
  input: RefObject<WalkInput>
  spawn: WalkSpawn | null
  resetKey: number
  initialPose?: WalkPose | null
  onRelocate?: () => void
  route?: WalkWaypoint[] | null
  onRouteEnd?: (reason: WalkRouteEnd) => void
  onFloorPick?: (destination: WalkDestination | null, pose: WalkPose) => void
  eyeHeight: number
  sensitivity: number
  onPose: (pose: WalkPose) => void
  onPause: () => void
  onInteract: (pose: WalkPose) => void
}

const MOVEMENT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'KeyE', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyC',
  'Space',
])
const MAX_PITCH = Math.PI * .46
const WALK_SPEED = 1.45
const FAST_SPEED = 2.6
const CROUCH_SPEED = .8
const TURN_SPEED = 1.65

function isEditing(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
}

function finite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value))
}

/** Raise only into free space, including the body and clearance above the eyes. */
function safeHeight(world: WalkWorld, position: [number, number], current: number, desired: number, feetOffset: number): number {
  if (desired <= current || isWalkPositionFree(world, position, desired, feetOffset)) return desired
  let low = current
  let high = desired
  for (let iteration = 0; iteration < 8; iteration += 1) {
    const middle = (low + high) / 2
    if (isWalkPositionFree(world, position, middle, feetOffset)) low = middle
    else high = middle
  }
  return low
}

function bodyPose(world: WalkWorld, body: WalkBody): WalkPose {
  const { position, yaw, pitch, height, vertical } = body
  return { x: position[0], z: position[1], yaw, pitch, eyeHeight: height, feetOffset: vertical.offset,
    grounded: vertical.grounded, roomId: roomAtPosition(world, position, vertical.offset)?.id,
    levelId: walkLevelAtPosition(world, position, vertical.offset) }
}

export function WalkController({
  world, collisionWorld, active, input, spawn, resetKey, eyeHeight, sensitivity, initialPose, route,
  onPose, onPause, onInteract, onFloorPick, onRouteEnd, onRelocate,
}: WalkControllerProps) {
  const { camera, gl, scene, invalidate } = useThree()
  const keys = useRef(new Set<string>())
  const look = useRef({ x: 0, y: 0 })
  const drag = useRef<{ pointerId: number; x: number; y: number; distance: number; start: number } | null>(null)
  const hover = useRef<{ x: number; y: number } | null>(null)
  const edgeLook = useRef({ x: 0, y: 0 })
  const jumpQueued = useRef(false)
  const interactQueued = useRef(false)
  const hadPointerLock = useRef(false)
  const pauseRequested = useRef(false)
  const callbacks = useRef({ onPose, onPause, onInteract, onFloorPick, onRouteEnd, onRelocate })
  const body = useRef<WalkBody | null>(null)
  const velocity = useRef<[number, number]>([0, 0])
  const moving = useRef(false)
  const support = useRef<{ world: WalkWorld; vertical: WalkBody['vertical']; height: number } | null>(null)
  const cameraOffset = useRef(0)
  const guide = useRef<WalkGuide | null>(null)
  const reducedMotion = useRef(false)
  const poseElapsed = useRef(0)
  const lastPose = useRef<WalkPose | null>(null)
  const previous = useRef<{ world: WalkWorld; resetKey: number; spawn: WalkSpawn | null } | null>(null)
  const spawnX = spawn?.position[0], spawnZ = spawn?.position[1]
  const spawnYaw = spawn?.yaw, spawnPitch = spawn?.pitch ?? 0, spawnFeet = spawn?.feetOffset ?? 0
  const standingHeight = clamp(finite(eyeHeight, WALK_EYE_HEIGHT), WALK_CROUCH_HEIGHT, 2.1)

  useLayoutEffect(() => {
    callbacks.current = { onPose, onPause, onInteract, onFloorPick, onRouteEnd, onRelocate }
  })

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => { reducedMotion.current = preference.matches }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useLayoutEffect(() => {
    const before = previous.current
    if (before && before.world === world && before.resetKey === resetKey && before.spawn === spawn) return
    previous.current = { world, resetKey, spawn }
    // A changed model may move the safe entrance. Keep the actual visitor in
    // place when possible, except on explicit reset or a new starting room.
    const pose = !before ? initialPose : before.world !== world && before.resetKey === resetKey && body.current
      ? bodyPose(before.world, body.current) : null
    const restored = restoreWalkBody(collisionWorld, spawn, standingHeight, pose)
    body.current = restored.body
    if (restored.relocated) callbacks.current.onRelocate?.()
    if (guide.current) {
      guide.current = null
      callbacks.current.onRouteEnd?.('cancelled')
    }
    look.current = { x: 0, y: 0 }
    velocity.current = [0, 0]
    cameraOffset.current = body.current?.vertical.offset ?? 0
    jumpQueued.current = false
    interactQueued.current = false
    // The safe spawn is already known. Publish it before the first render
    // can block on shader compilation, then suppress the duplicate frame.
    poseElapsed.current = 0
    lastPose.current = restored.body ? bodyPose(world, restored.body) : null
    if (lastPose.current) callbacks.current.onPose(lastPose.current)
    invalidate()
  }, [world, resetKey, spawnX, spawnZ, spawnYaw, spawnPitch, spawnFeet, invalidate])

  useLayoutEffect(() => {
    const cancelled = !active && guide.current
    guide.current = active && route ? { route, index: 0, speed: 0 } : null
    hover.current = null
    velocity.current = [0, 0]
    look.current = { x: 0, y: 0 }
    edgeLook.current = { x: 0, y: 0 }
    poseElapsed.current = .1
    if (cancelled) callbacks.current.onRouteEnd?.('cancelled')
    invalidate()
  }, [active, route, invalidate])

  useEffect(() => {
    const canvas = gl.domElement
    const oldTouchAction = canvas.style.touchAction
    const oldTabIndex = canvas.getAttribute('tabindex')
    canvas.style.touchAction = 'none'
    if (oldTabIndex === null) canvas.tabIndex = 0
    pauseRequested.current = false

    const releaseDrag = () => {
      const pointer = drag.current
      drag.current = null
      if (pointer && canvas.hasPointerCapture(pointer.pointerId)) canvas.releasePointerCapture(pointer.pointerId)
    }
    const clearInput = () => {
      keys.current.clear()
      velocity.current = [0, 0]
      look.current = { x: 0, y: 0 }
      hover.current = null
      edgeLook.current = { x: 0, y: 0 }
      jumpQueued.current = false
      interactQueued.current = false
      Object.assign(input.current, { forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, fast: false, crouch: false, jump: false, interact: false })
      releaseDrag()
    }
    const pause = () => {
      clearInput()
      if (!active || pauseRequested.current) return
      pauseRequested.current = true
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      callbacks.current.onPause()
    }
    const keyDown = (event: KeyboardEvent) => {
      if (!active || pauseRequested.current || event.defaultPrevented || isEditing(event.target) || isEditing(document.activeElement)) return
      if (event.code === 'Escape') {
        event.preventDefault()
        pause()
        return
      }
      if (event.metaKey || event.altKey || !MOVEMENT_KEYS.has(event.code)) return
      // Focused HUD buttons keep Space/Enter activation instead of jumping twice.
      if (event.code === 'Space' && event.target instanceof Element && event.target.closest('button')) return
      event.preventDefault()
      // A quick key tap can begin and end between two rendered frames.
      if (guide.current) {
        guide.current = null
        poseElapsed.current = .1
        callbacks.current.onRouteEnd?.('cancelled')
      }
      if (event.code === 'Space' && !event.repeat && !keys.current.has('Space')) jumpQueued.current = true
      if (event.code === 'KeyE' && !event.repeat && !keys.current.has('KeyE')) interactQueued.current = true
      keys.current.add(event.code)
      invalidate()
    }
    const keyUp = (event: KeyboardEvent) => { if (keys.current.delete(event.code)) invalidate() }
    const focusIn = (event: FocusEvent) => { if (isEditing(event.target)) clearInput() }
    // Editing a project field temporarily suspends the guide and gravity.
    const focusOut = (event: FocusEvent) => { if (active && isEditing(event.target)) invalidate() }
    const visibilityChange = () => { if (document.hidden) pause() }
    const pointerLockChange = () => {
      const ownsLock = document.pointerLockElement === canvas
      const lostLock = hadPointerLock.current && !ownsLock
      hadPointerLock.current = ownsLock
      hover.current = null
      edgeLook.current = { x: 0, y: 0 }
      if (ownsLock) releaseDrag()
      if (lostLock) pause()
    }
    const mouseMove = (event: MouseEvent) => {
      if (!active || pauseRequested.current || document.pointerLockElement !== canvas) return
      if (guide.current && !drag.current) return
      if (drag.current) drag.current.distance += Math.hypot(event.movementX, event.movementY)
      look.current.x += finite(event.movementX)
      look.current.y += finite(event.movementY)
      invalidate()
    }
    const pointerDown = (event: PointerEvent) => {
      if (!active || pauseRequested.current || drag.current || event.button !== 0) return
      event.preventDefault()
      canvas.focus({ preventScroll: true })
      edgeLook.current = { x: 0, y: 0 }
      if (document.pointerLockElement !== canvas && !captureWalkPointer(canvas, event.pointerId)) return
      drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, distance: 0, start: event.timeStamp }
    }
    const pointerMove = (event: PointerEvent) => {
      if (!active || pauseRequested.current || document.pointerLockElement === canvas) return
      const pointer = drag.current
      if (pointer && pointer.pointerId === event.pointerId) {
        const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y
        pointer.distance += Math.hypot(dx, dy)
        pointer.x = event.clientX
        pointer.y = event.clientY
        if (event.pointerType === 'mouse') hover.current = { x: pointer.x, y: pointer.y }
        if (pointer.distance > 6) {
          look.current.x += dx
          look.current.y += dy
          invalidate()
        }
        return
      }
      if (event.pointerType === 'mouse' && !guide.current) {
        const previous = hover.current
        hover.current = { x: event.clientX, y: event.clientY }
        if (previous) {
          look.current.x += clamp(event.clientX - previous.x, -120, 120)
          look.current.y += clamp(event.clientY - previous.y, -120, 120)
        }
        const rect = canvas.getBoundingClientRect()
        const edge = 24
        // Edge turning permits a complete rotation even without Pointer Lock;
        // entering/leaving UI resets it, so controls never steer the camera.
        const edgeAxis = (position: number, size: number) => position < edge ? -(1 - Math.max(0, position) / edge)
          : position > size - edge ? 1 - Math.max(0, size - position) / edge : 0
        edgeLook.current = { x: edgeAxis(event.clientX - rect.left, rect.width), y: edgeAxis(event.clientY - rect.top, rect.height) }
        invalidate()
        return
      }
    }
    const pointerUp = (event: PointerEvent) => {
      const pointer = drag.current
      if (!pointer || pointer.pointerId !== event.pointerId) return
      releaseDrag()
      const current = body.current, model = previous.current?.world
      const distance = pointer.distance + Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y)
      if (!active || pauseRequested.current || event.type === 'pointercancel' || distance > 6 || event.timeStamp - pointer.start > 500
        || !current || !model || !callbacks.current.onFloorPick) return
      const locked = document.pointerLockElement === canvas
      const rect = canvas.getBoundingClientRect()
      const x = locked ? 0 : (event.clientX - rect.left) * 2 / rect.width - 1
      const y = locked ? 0 : 1 - (event.clientY - rect.top) * 2 / rect.height
      if (Math.abs(x) > 1 || Math.abs(y) > 1) return
      const destination = pickWalkFloor(camera, scene, x, y, model.floorElevation)
      callbacks.current.onFloorPick(destination, bodyPose(model, current))
    }
    const lostPointerCapture = (event: PointerEvent) => {
      if (event.pointerId === drag.current?.pointerId) drag.current = null
    }
    const pointerEnter = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && !guide.current) hover.current = { x: event.clientX, y: event.clientY }
    }
    const pointerLeave = () => { hover.current = null; edgeLook.current = { x: 0, y: 0 } }

    hadPointerLock.current = document.pointerLockElement === canvas
    if (!active) {
      clearInput()
      if (hadPointerLock.current) document.exitPointerLock()
    }
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', pause)
    document.addEventListener('focusin', focusIn)
    document.addEventListener('focusout', focusOut)
    document.addEventListener('visibilitychange', visibilityChange)
    document.addEventListener('pointerlockchange', pointerLockChange)
    document.addEventListener('mousemove', mouseMove)
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('pointermove', pointerMove)
    canvas.addEventListener('pointerenter', pointerEnter)
    canvas.addEventListener('pointerleave', pointerLeave)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('pointercancel', pointerUp)
    canvas.addEventListener('lostpointercapture', lostPointerCapture)
    return () => {
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', pause)
      document.removeEventListener('focusin', focusIn)
      document.removeEventListener('focusout', focusOut)
      document.removeEventListener('visibilitychange', visibilityChange)
      document.removeEventListener('pointerlockchange', pointerLockChange)
      document.removeEventListener('mousemove', mouseMove)
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointermove', pointerMove)
      canvas.removeEventListener('pointerenter', pointerEnter)
      canvas.removeEventListener('pointerleave', pointerLeave)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', pointerUp)
      canvas.removeEventListener('lostpointercapture', lostPointerCapture)
      clearInput()
      if (active && document.pointerLockElement === canvas) document.exitPointerLock()
      canvas.style.touchAction = oldTouchAction
      if (oldTabIndex === null) canvas.removeAttribute('tabindex')
    }
  }, [active, camera, gl, input, invalidate, scene])

  useFrame((_, elapsed) => {
    const current = body.current
    if (!current) return
    // The first frame after a pause includes idle time in the renderer's
    // clock. Avoid applying that time to a newly pressed direction.
    const delta = clamp(finite(elapsed), 0, moving.current ? .05 : 1 / 60)
    moving.current = false
    const controls = input.current
    controls.reviewLens?.(current, camera, active)
    if (active && !pauseRequested.current && !isEditing(document.activeElement)) {
      const held = keys.current
      const forward = clamp(finite(controls.forward) + Number(held.has('KeyW')) - Number(held.has('KeyS')), -1, 1)
      const right = clamp(finite(controls.right) + Number(held.has('KeyD')) - Number(held.has('KeyA')), -1, 1)
      const turn = clamp(finite(controls.turn) + Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft')), -1, 1)
      const tilt = Number(held.has('ArrowUp')) - Number(held.has('ArrowDown'))
      if (guide.current && (keys.current.size || forward || right || turn || look.current.x || look.current.y ||
        controls.lookX || controls.lookY || controls.jump || controls.crouch || controls.interact || jumpQueued.current || interactQueued.current)) {
        guide.current = null
        poseElapsed.current = .1
        callbacks.current.onRouteEnd?.('cancelled')
      }
      const lookSensitivity = .0022 * clamp(finite(sensitivity, 1), .2, 3)
      current.yaw -= (look.current.x + finite(controls.lookX)) * lookSensitivity + (turn + edgeLook.current.x) * TURN_SPEED * delta
      current.yaw = Math.atan2(Math.sin(current.yaw), Math.cos(current.yaw))
      current.pitch = clamp(current.pitch - (look.current.y + finite(controls.lookY)) * lookSensitivity + (tilt - edgeLook.current.y) * TURN_SPEED * delta, -MAX_PITCH, MAX_PITCH)
      look.current.x = 0
      look.current.y = 0
      controls.lookX = 0
      controls.lookY = 0

      const crouching = controls.crouch || held.has('KeyC') || held.has('ControlLeft') || held.has('ControlRight')
      const targetHeight = crouching ? Math.min(standingHeight, WALK_CROUCH_HEIGHT) : standingHeight
      const height = reducedMotion.current || Math.abs(targetHeight - current.height) < .001
        ? targetHeight
        : current.height + (targetHeight - current.height) * (1 - Math.exp(-12 * delta))
      const previousHeight = current.height
      current.height = safeHeight(collisionWorld, current.position, current.height, height, current.vertical.offset)
      if (guide.current) {
        const result = advanceWalkGuide(collisionWorld, current, guide.current, delta, reducedMotion.current)
        if (result) {
          guide.current = null
          poseElapsed.current = .1
          callbacks.current.onRouteEnd?.(result)
        }
      } else if (forward || right || velocity.current[0] || velocity.current[1]) {
        const speed = crouching || current.height < standingHeight - .12
          ? CROUCH_SPEED
          : controls.fast || held.has('ShiftLeft') || held.has('ShiftRight') ? FAST_SPEED : WALK_SPEED
        const scale = speed / Math.max(1, Math.hypot(forward, right))
        const stride = walkStride(velocity.current, [
          (-Math.sin(current.yaw) * forward + Math.cos(current.yaw) * right) * scale,
          (-Math.cos(current.yaw) * forward - Math.sin(current.yaw) * right) * scale,
        ], delta, reducedMotion.current)
        velocity.current = stride.velocity
        if (stride.displacement[0] || stride.displacement[1]) {
          const movement = moveWalkBody(collisionWorld, current.position, stride.displacement, current.height, current.vertical)
          current.position = movement.position
          current.vertical = movement.vertical
          if (!velocity.current[0] && !velocity.current[1]) poseElapsed.current = .1
        }
      }
      // Turning in place cannot change support. Every horizontal move and
      // reset supplies a new vertical state, even on a level floor.
      const jump = jumpQueued.current || controls.jump
      const last = support.current
      if (jump || !current.vertical.grounded || last?.world !== collisionWorld || last.vertical !== current.vertical || last.height !== current.height) {
        current.vertical = stepWalkVertical(collisionWorld, current.position, current.height, current.vertical, delta, jump)
        support.current = { world: collisionWorld, vertical: current.vertical, height: current.height }
      }
      jumpQueued.current = false
      controls.jump = false
      if (interactQueued.current || controls.interact) callbacks.current.onInteract(bodyPose(world, current))
      interactQueued.current = false
      controls.interact = false
      // Input events wake a stationary tour. Continue only while a held
      // control, movement, braking, jump or height transition needs time.
      moving.current = Boolean(guide.current || forward || right || turn || tilt || edgeLook.current.x || edgeLook.current.y
        || velocity.current[0] || velocity.current[1] || !current.vertical.grounded
        || (current.height !== targetHeight && (current.height !== previousHeight || !delta)))
    }

    const [x, z] = current.position
    cameraOffset.current = walkCameraOffset(cameraOffset.current, current.vertical, delta, reducedMotion.current || !active)
    if (moving.current || cameraOffset.current !== current.vertical.offset) invalidate()
    camera.position.set(x, world.floorElevation + cameraOffset.current + current.height, z)
    camera.rotation.set(current.pitch, current.yaw, 0, 'YXZ')
    poseElapsed.current += finite(elapsed)
    const old = lastPose.current
    if (old && old.x === x && old.z === z && old.yaw === current.yaw && old.pitch === current.pitch &&
      Math.abs(old.eyeHeight - current.height) < .001 && Math.abs(old.feetOffset - current.vertical.offset) < .001 &&
      old.grounded === current.vertical.grounded) return
    // Publish the last change even after a single short mouse movement.
    if (poseElapsed.current < .1) { invalidate(); return }
    poseElapsed.current = 0
    const pose = bodyPose(world, current)
    lastPose.current = pose
    callbacks.current.onPose(pose)
  })

  return null
}
