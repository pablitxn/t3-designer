import { memo, useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Apartment, Fixture } from '@t3-designer/scene-schema'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import type { RoofSolarLayout } from '../energy/roof-layout'
import { useDemoLamp } from '../lib/demo-lamp'

type ShadowInputs = {
  sun: SolarPosition
  apartment?: Apartment
  fixtures?: Fixture[]
  showFixtures?: boolean
  editing?: boolean
  cutaway: boolean | 'none' | 'floor' | 'apartment'
  showContext?: boolean
  focusApartment?: boolean
  showNeighbors?: boolean
  solarLayout?: RoofSolarLayout
}

// Only pass lights, casters and the shadow-camera crop here. A camera orbit,
// label change or panel resize can reuse the full-resolution shadow maps.
export const ViewerShadows = memo(function ViewerShadows({ editing, sun }: ShadowInputs) {
  const gl = useThree(state => state.gl)
  const invalidate = useThree(state => state.invalidate)
  const [lamp] = useDemoLamp()
  const hasShadow = sun.isDaylight || lamp
  // With no shadow-casting light Three skips the pass without clearing
  // needsUpdate. Clear pending requests before the occluders check the flag.
  useFrame(() => {
    if (!hasShadow) gl.shadowMap.needsUpdate = false
  }, -2)
  useLayoutEffect(() => {
    const previous = gl.shadowMap.autoUpdate
    // Furniture drags move meshes imperatively before the layout is committed.
    gl.shadowMap.autoUpdate = !!editing && hasShadow
    return () => { gl.shadowMap.autoUpdate = previous }
  }, [gl, editing, hasShadow])
  useLayoutEffect(() => {
    // Restoring a context recreates the GPU targets, even on a paused canvas.
    const restore = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    gl.domElement.addEventListener('webglcontextrestored', restore)
    return () => gl.domElement.removeEventListener('webglcontextrestored', restore)
  }, [gl, invalidate])
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    invalidate()
  })
  return null
})
