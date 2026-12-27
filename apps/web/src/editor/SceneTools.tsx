import { useEffect, useRef, type ComponentRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { OrbitControls } from '@react-three/drei'
import { PerspectiveCamera, Vector3, type Group, type WebGLRenderer } from 'three'
import { drawRulers, reservedAreas, type Box } from './ruler-projection'
import { extent, footprint, type Apartment, type Dimension } from '../private/studio/spatial'

type Orbit = ComponentRef<typeof OrbitControls>
export type CameraActions = { fit: () => void; zoom: (factor: number) => void }
export type SceneToolState = {
  grid: boolean; room: string | null; inspecting: boolean; lines: Dimension[]
  sheet: RefObject<SVGSVGElement | null>; zoomLabel: RefObject<HTMLSpanElement | null>; cameraApi: RefObject<CameraActions | null>
  locked: boolean; setRenderer: (renderer: WebGLRenderer | null) => void
}

// Fit the projected envelope, including the balcony and the space occupied by
// the floating tools. Room views use the same camera as the complete apartment.
function frame(camera: PerspectiveCamera, orbit: Orbit, mode: '3d' | 'top', width: number, height: number,
  apartment: Apartment, roomId: string | null, inspecting: boolean, elevation: number, wallHeight: number) {
  const room = apartment.rooms.find(r => r.id === roomId)
  const polygon = room?.polygon ?? footprint(apartment)
  const { x1, x2, z1, z2 } = extent(polygon)
  const center = new Vector3((x1 + x2) / 2, elevation + wallHeight * .41, (z1 + z2) / 2)
  const direction = (mode === 'top' ? new Vector3(0, 1, .001) : new Vector3(.82, 1.22, .84)).normalize()
  const compact = inspecting && matchMedia('(max-width:730px)').matches
  const usableX = width - (room ? 1.4 : 2) * (compact ? 16 : width < 550 ? 21 : 76)
  const usableY = height - (compact ? 34 : width < 610 ? 210 : room ? 152 : 148)
  camera.up.set(0, 1, 0)
  camera.zoom = 1
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  const points = polygon.flatMap(([x, z]) => [new Vector3(x, elevation, z), new Vector3(x, elevation + wallHeight, z)])
  const projected = new Vector3()
  function project(distance: number) {
    camera.position.copy(center).addScaledVector(direction, distance)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity
    for (const point of points) {
      projected.copy(point).project(camera)
      left = Math.min(left, projected.x)
      bottom = Math.min(bottom, projected.y)
      right = Math.max(right, projected.x)
      top = Math.max(top, projected.y)
    }
    return { left, right, bottom, top }
  }
  let hi = orbit.maxDistance, lo = Math.max(orbit.minDistance, Math.max(x2 - x1, z2 - z1, wallHeight) * .84)
  for (let i = 0; i < 20; i++) {
    const distance = (hi + lo) / 2
    const { left, right, bottom, top } = project(distance)
    if ((right - left) * width / 2 < Math.max(150, usableX) && (top - bottom) * height / 2 < Math.max(120, usableY)) hi = distance
    else lo = distance
  }
  const { left, right, bottom, top } = project(hi)
  const span = 2 * hi * Math.tan(Math.PI * camera.fov / 360)
  const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
  const across = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
  center.addScaledVector(across, (left + right) / 4 * span * width / height)
    .addScaledVector(up, ((top + bottom) / 4 - (width < 600 ? .016 : .008)) * span)
  orbit.enableDamping = false
  orbit.update()
  orbit.target.copy(center)
  camera.position.copy(center).addScaledVector(direction, hi)
  camera.lookAt(center)
  camera.updateMatrixWorld()
  orbit.update()
  orbit.enableDamping = true
  return hi
}

export function SceneTools({ tools, mode, controls, objects, selected, apartment, elevation, wallHeight, focused }: {
  tools: SceneToolState; mode: '3d' | 'top'; controls: RefObject<Orbit | null>; objects: RefObject<Map<string, Group>>
  selected: string | null; apartment: Apartment; elevation: number; wallHeight: number; focused: boolean
}) {
  const { camera, gl, size: { width, height }, invalidate } = useThree()
  const { setRenderer } = tools
  useEffect(() => {
    setRenderer(gl)
    return () => setRenderer(null)
  }, [setRenderer, gl])
  const baseline = useRef(0)
  const { room, inspecting, cameraApi, sheet, lines, zoomLabel } = tools
  // Layout updates clone the apartment even for a single furniture movement.
  // Reframe only for actual changes to the camera or the visible envelope.
  const shape = JSON.stringify(apartment.rooms.find(r => r.id === room)?.polygon ?? footprint(apartment))
  const currentApartment = useRef(apartment)
  useEffect(() => { currentApartment.current = apartment }, [apartment])
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return
    const arrange = () => {
      if (!controls.current || !width || !height) return
      baseline.current = frame(camera, controls.current, mode, width, height, currentApartment.current, room, inspecting, elevation, wallHeight)
      invalidate()
    }
    const zoom = (factor: number) => {
      const orbit = controls.current
      if (!orbit) return
      const vector = camera.position.clone().sub(orbit.target)
      vector.setLength(Math.max(orbit.minDistance, Math.min(orbit.maxDistance, vector.length() * factor)))
      camera.position.copy(orbit.target).add(vector)
      orbit.update()
      invalidate()
    }
    cameraApi.current = { fit: arrange, zoom }
    const tick = requestAnimationFrame(() => {
      if (!focused) arrange()
      else if (controls.current) {
        baseline.current = camera.position.distanceTo(controls.current.target)
        invalidate()
      }
    })
    return () => { cancelAnimationFrame(tick); cameraApi.current = null }
  }, [shape, camera, cameraApi, controls, mode, room, width, height, inspecting, focused, elevation, wallHeight, invalidate])

  const exclusions = useRef<Box[]>([])
  useEffect(() => {
    const svg = sheet.current
    if (!svg?.parentElement || !lines.length) return
    exclusions.current = reservedAreas(svg)
    invalidate()
  }, [tools, sheet, lines, width, height, invalidate])

  useFrame(() => {
    if (!controls.current) return
    const zoom = Math.round(baseline.current / camera.position.distanceTo(controls.current.target) * 100)
    if (zoomLabel.current && zoom > 0 && zoomLabel.current.textContent !== zoom + '%') zoomLabel.current.textContent = zoom + '%'
    const svg = sheet.current
    if (!svg || !lines.length) return
    camera.updateMatrixWorld()
    const project = (point: Dimension['start'], local?: boolean) => {
      const v = new Vector3(...point)
      const obj = local && selected && objects.current.get(selected)
      if (obj) v.applyQuaternion(obj.quaternion).add(obj.position)
      v.project(camera)
      return [(1 + v.x) * width * .5, (1 - v.y) * height * .5, v.z]
    }
    drawRulers(svg, lines, width, height, project, exclusions.current.slice())
  })
  return null
}
