import { useEffect, useMemo } from 'react'
import { RoundedBox } from '@react-three/drei'
import { CylinderGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { pendant, demoSwitches } from '../lib/demo-lamp-placement'
import { useDemoLamp } from '../lib/demo-lamp'
import { kelvinColor } from '../lib/design-lighting'

const folds = 64
const warmWhite = kelvinColor(2850)

// A double-curved pleated linen shade. Keep the two rims circular to seat
// the brass hoops. Shared seam normals hide the cylinder's texture join.
function makeShade() {
  const segments = folds * 4
  const shade = new CylinderGeometry(1, 1, pendant.halfHeight * 2, segments, 12, true)
  const vertex = shade.getAttribute('position'), uv = shade.getAttribute('uv')
  for (let i = 0; i < vertex.count; i++) {
    const t = uv.getY(i), angle = uv.getX(i) * Math.PI * 2
    const belly = Math.sin(Math.PI * t)
    const radius = pendant.radius * (.85 - .32 * t + .26 * belly) + .007 * Math.cos(angle * folds) * Math.sqrt(belly)
    vertex.setXYZ(i, radius * Math.sin(angle), vertex.getY(i), radius * Math.cos(angle))
  }
  shade.computeVertexNormals()
  const normals = shade.getAttribute('normal')
  for (let i = 0; i < vertex.count; i += segments + 1) {
    for (const index of [i, i + segments]) normals.setXYZ(index, 0, normals.getY(i), normals.getZ(i))
  }
  return shade
}

function linen() {
  const width = 1024, height = 128
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const weave = 1 - .08 * (x % 3 === 0 ? 1 : 0) - .095 * (y % 3 === 0 ? 1 : 0)
    const pleat = .78 + .19 * Math.cos(2 * Math.PI * folds * x / width)
    const value = Math.round(252 * weave * pleat * (.72 + .28 * Math.sin(Math.PI * y / height)))
    data.set([value, value, value, 255], (y * width + x) * 4)
  }
  const texture = new DataTexture(data, width, height)
  texture.wrapS = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function Suspension({ on }: { on: boolean }) {
  const shade = useMemo(makeShade, [])
  const fabric = useMemo(linen, [])
  useEffect(() => () => { shade.dispose(); fabric.dispose() }, [shade, fabric])
  const { drop, halfHeight, radius } = pendant
  return <group name="living-pendant">
    <mesh position={[0, drop - .017, 0]}>
      <cylinderGeometry args={[.067, .06, .034, 36]} />
      <meshStandardMaterial name="MAT_Metal_Canopy" color="#39342e" roughness={.49} metalness={.48} />
    </mesh>
    <mesh position={[0, (drop + halfHeight) / 2, 0]}>
      <cylinderGeometry args={[.004, .004, drop - halfHeight, 10]} />
      <meshStandardMaterial name="MAT_Cord" color="#3e352c" roughness={.86} />
    </mesh>
    <mesh position={[0, halfHeight, 0]}>
      <cylinderGeometry args={[.021, .034, .078, 28]} />
      <meshStandardMaterial name="MAT_Metal_Brass" color="#bf8954" metalness={.82} roughness={.38} />
    </mesh>
    <mesh geometry={shade}>
      <meshStandardMaterial name="MAT_Fabric_PleatedLinen" map={fabric} color="#f0dab6" roughness={.88} side={DoubleSide}
        emissive={warmWhite} emissiveMap={fabric} emissiveIntensity={on ? 2.45 : 0} />
    </mesh>
    {[-1, 1].map(side => <group key={side} position={[0, side * halfHeight, 0]} rotation={[Math.PI / 2, 0, 0]}>
      <mesh>
        <torusGeometry args={[radius * (side === 1 ? .53 : .85), .0045, 6, 96]} />
        <meshStandardMaterial name="MAT_Metal_Brass" color="#bf8954" metalness={.82} roughness={.38} />
      </mesh>
      <mesh position={[0, 0, side * .003]}>
        <circleGeometry args={[radius * (side === 1 ? .53 : .85), 96]} />
        <meshStandardMaterial name="MAT_Opal_Diffuser" color="#fff4e0" roughness={.62} side={DoubleSide}
          emissive={warmWhite} emissiveIntensity={on ? 3.2 : 0} />
      </mesh>
    </group>)}
  </group>
}

/** A local preview light. Its intensity uses the same scene exposure as the
 * daylight rig. Neither the diffuser nor the wall controls cast solar shadows. */
export function DemoPendant({ on, cutaway = false }: {
  on: boolean; cutaway?: boolean
}) {
  const { x, z, drop, ceiling } = pendant
  return <>
    <group position={[x, ceiling - drop, z]}>
      <Suspension on={on} />
      <pointLight name="living-lamp" intensity={on ? 5.4 : 0} color={kelvinColor(3250)} decay={2} distance={6.5}
        castShadow={on} shadow-mapSize={[512, 512]} shadow-camera-near={.06}
        shadow-bias={-.00035} shadow-normalBias={.009} shadow-radius={2.2} />
    </group>
    {!cutaway && demoSwitches.map((plate, index) =>
      <group key={index} name={`living-switch-${index}`} position={[plate.x, plate.y, plate.z]} rotation={[0, plate.yaw, 0]}>
        <RoundedBox args={[.09, .09, .013]} radius={.005} smoothness={2}>
          <meshStandardMaterial name="MAT_Switch_Porcelain" color="#f2f0e5" roughness={.33} />
        </RoundedBox>
        <RoundedBox args={[.064, .068, .006]} radius={.003} position={[0, 0, .006]} smoothness={1}>
          <meshStandardMaterial color="#615f56" roughness={.58} />
        </RoundedBox>
        <group rotation={[on ? -.12 : .12, 0, 0]} position={[0, 0, .012]}>
          <RoundedBox args={[.06, .065, .012]} radius={.003} smoothness={2}>
            <meshStandardMaterial name="MAT_Switch_Rocker" color="#faf8ef" roughness={.31} />
          </RoundedBox>
          <mesh position={[0, -.019, .0064]}>
            <boxGeometry args={[.017, .003, .001]} />
            <meshStandardMaterial color="#b4a893" emissive="#ffc277" emissiveIntensity={on ? .1 : .9} />
          </mesh>
        </group>
      </group>)}
  </>
}

export function ApartmentPendant({ cutaway }: { cutaway: boolean }) {
  const [on] = useDemoLamp()
  return <DemoPendant on={on} cutaway={cutaway} />
}
