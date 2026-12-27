import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { PlaneGeometry, ShapeGeometry } from 'three'
import type { Fixture } from '@t3-designer/scene-schema'
import { backendEnabled } from '../lib/build-mode'
import { walkMirror } from '../lib/walk-mirror'
import { mirrorCentre, mirrorOutline, mirrorSegments } from './visit/backlit-mirror'
import { useRenovations } from './visit/context'

// The reflective surface sits just in front of the GLB's silvered pane.
// Only the nearby walkthrough camera needs a second pass. Keep the existing
// material for distant rooms, the floor plan and the building.
export function DemoMirror({ fixture }: { fixture: Fixture }) {
  const [width, height, depth] = fixture.dimensions ?? [1.2, 1, .035]
  const fitted = !!fixture.dimensions
  const { backlitMirror } = useRenovations()
  const organic = backendEnabled && fitted && backlitMirror
  const mirror = useMemo(() => walkMirror(organic
    ? new ShapeGeometry(mirrorOutline(width, height), mirrorSegments)
    : new PlaneGeometry(fitted ? width - .012 : 1.109, fitted ? height - .012 : .909)),
  [fitted, width, height, organic])
  useFrame(({ camera }) => {
    const [x, , z] = fixture.position
    const dx = camera.position.x - x, dz = camera.position.z - z
    mirror.visible = dx > 0 && dx < 2.5 && dz > -2.1 && dz < 1.6
  })
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose() }, [mirror])
  return <group position={fixture.position} rotation-y={fixture.rotation}>
    <primitive object={mirror} name="Bathroom mirror reflection"
      position={[0, organic ? mirrorCentre(height) : height / 2, fitted ? depth / 2 + .001 : .010]} />
  </group>
}
