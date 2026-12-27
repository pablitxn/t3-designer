import { useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Group, Object3D } from 'three'
import type { Fixture, Wall } from '@t3-designer/scene-schema'

type Focus = Pick<Fixture, 'position' | 'rotation'>

// The normal one-metre cut still hides the pulls behind a low wall or a
// door leaf. In close-up, cut the camera side of the room as it orbits.
// Wall art follows the plane of its backing. The overview, saved geometry
// and the navigation world retain every wall.
export function InspectionWall({ wall, focus, children }: { wall: Wall | Focus; focus: Focus; children: ReactNode }) {
  const ref = useRef<Group>(null)
  const [x, z] = 'from' in wall ? wall.from : [wall.position[0], wall.position[2]]
  const dx = 'to' in wall ? wall.to[0] - x : Math.cos(wall.rotation)
  const dz = 'to' in wall ? wall.to[1] - z : -Math.sin(wall.rotation)
  const side = dx * (focus.position[2] - z) - dz * (focus.position[0] - x)
  useFrame(({ camera }) => {
    const eye = dx * (camera.position.z - z) - dz * (camera.position.x - x)
    if (ref.current) ref.current.visible = side * eye >= 0
  })
  return <group ref={ref}>{children}</group>
}

// A room-sized shadow map resolves the recessed white panels and the gap
// under each pull. This light only belongs to the studio preview.
export function DrawerBedStudio({ focus, compact = false }: { focus: Focus; compact?: boolean }) {
  const target = useMemo(() => new Object3D(), [])
  // Keep the 1024 px budget and tighten the filter for the smaller front.
  const extent = compact ? 1.18 : 2.8
  return <group position={focus.position} rotation-y={focus.rotation}>
    <primitive object={target} />
    <ambientLight intensity={.4} />
    <hemisphereLight args={['#f5f9ff', '#dec7b2', 1.22]} />
    <directionalLight position={[3, 1.4, .45]} color="#e1edff" intensity={.64} target={target} />
    <directionalLight position={[-2.2, 4.8, 2.4]} target={target} intensity={2.75} color="#fff4e8"
      castShadow shadow-mapSize={[1024, 1024]} shadow-radius={compact ? 1.5 : 4}
      shadow-camera-left={-extent} shadow-camera-right={extent} shadow-camera-top={extent} shadow-camera-bottom={-extent}
      shadow-camera-near={.1} shadow-camera-far={12} shadow-normalBias={.003} shadow-bias={-.00012} />
  </group>
}
