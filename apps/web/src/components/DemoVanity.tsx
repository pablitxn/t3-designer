import { useEffect, useMemo } from 'react'
import { Color } from 'three'
import type { Fixture } from '@t3-designer/scene-schema'
import { mirrorCanopy, vanityWorktop } from '../lib/demo-vanity'
import { floorSurface } from '../materials/surfaces'

const honeyOak = new Color('#ffe9d2').multiplyScalar(1.6)

function Board({ shelf = false, basin }: { shelf?: boolean; basin?: number }) {
  const oak = floorSurface('parquet')
  const geometry = useMemo(() => shelf ? mirrorCanopy() : vanityWorktop(basin), [shelf, basin])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh name={shelf ? 'Oak mirror canopy' : 'P02 butcher-block washer cap'}
    geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial map={oak.color} color={honeyOak} roughness={.39} bumpMap={oak.relief} bumpScale={.001} />
  </mesh>
}

export function DemoVanity({ fixtures, cutaway }: { fixtures: Fixture[]; cutaway: boolean }) {
  const washer = fixtures.find(item => item.id === 'b-washer')
  const vanity = fixtures.find(item => item.id === 'b-vanity')
  const mirror = fixtures.find(item => item.id === 'b-mirror')
  // The cabinet and washer face east. Removing the cabinet removes its
  // portion of the worktop and its cutout, leaving the washer covered.
  const basin = vanity && washer ? washer.position[2] - vanity.position[2] : undefined
  return <>
    {washer && <group position={washer.position} rotation-y={washer.rotation}>
      <Board basin={basin} />
    </group>}
    {vanity && <group position={vanity.position} rotation-y={vanity.rotation}>
      <mesh name="Raised vanity plinth" position={[0, -.014, -.023]} castShadow receiveShadow>
        <boxGeometry args={[.586, .214, .45]} />
        <meshStandardMaterial color="#dedcd3" roughness={.52} />
      </mesh>
    </group>}
    {mirror && !cutaway && <group position={mirror.position} rotation-y={mirror.rotation}>
      <Board shelf />
      {[-.436, .436].map(x => <group key={x} position={[x, 1, .123]}>
        <mesh name="Recessed spotlight trim">
          <cylinderGeometry args={[.04, .039, .006, 32]} />
          <meshStandardMaterial color="#d2cabc" metalness={.7} roughness={.28} />
        </mesh>
        <mesh name="Warm white diffuser" position-y={-.0035} rotation-x={Math.PI / 2}>
          <circleGeometry args={[.031, 32]} />
          <meshBasicMaterial color="#fff4d8" toneMapped={false} />
        </mesh>
      </group>)}
    </group>}
  </>
}
