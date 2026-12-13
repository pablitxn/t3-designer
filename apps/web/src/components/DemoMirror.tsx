import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { PlaneGeometry } from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import type { Fixture } from '@t3-designer/scene-schema'

// The reflective surface sits just in front of the GLB's silvered pane.
// Only the nearby walkthrough camera needs a second pass. Keep the existing
// material for distant rooms, the floor plan and the building.
export function DemoMirror({ fixture }: { fixture: Fixture }) {
  const mirror = useMemo(() => {
    const pane = new Reflector(new PlaneGeometry(1.109, .909), {
      color: 0xb5b7b2, textureWidth: 768, textureHeight: 768, multisample: 0,
    })
    const reflect = pane.onBeforeRender
    pane.onBeforeRender = function (renderer, scene, camera, ...args) {
      if (renderer.getRenderTarget() || scene.overrideMaterial) return
      reflect.call(this, renderer, scene, camera, ...args)
    }
    return pane
  }, [])
  useFrame(({ camera }) => {
    const [x, , z] = fixture.position
    const dx = camera.position.x - x, dz = camera.position.z - z
    mirror.visible = dx > 0 && dx < 2.5 && dz > -2.1 && dz < 1.6
  })
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose() }, [mirror])
  return <group position={fixture.position} rotation-y={fixture.rotation}>
    <primitive object={mirror} name="Bathroom mirror reflection" position={[0, .50, .010]} raycast={() => null} />
  </group>
}
