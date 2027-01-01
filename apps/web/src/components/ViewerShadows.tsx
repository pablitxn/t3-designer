import { memo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Apartment, Fixture } from '@t3-designer/scene-schema'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import type { RoofSolarLayout } from '../energy/roof-layout'
import { useDemoLamp } from '../lib/demo-lamp'
import { useShadowUpdates } from './useShadowUpdates'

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
  const [lamp] = useDemoLamp()
  const hasShadow = sun.isDaylight || lamp
  // With no shadow-casting light Three skips the pass without clearing
  // needsUpdate. Clear pending requests before the occluders check the flag.
  useFrame(() => {
    if (!hasShadow) gl.shadowMap.needsUpdate = false
  }, -2)
  useShadowUpdates(!!editing && hasShadow)
  return null
})
