import { useEffect, useMemo } from 'react'
import { RoundedBox } from '@react-three/drei'
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, PlaneGeometry, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { previewApartment } from '../data/demo-preview'
import { siteRandom } from '../lib/site-trees'

const opening = previewApartment.windows.find(window => window.id === 'balcony-access')!
const wall = previewApartment.walls.find(wall => wall.id === opening.wallId)!
const center = wall.from[0] - opening.offset - opening.width / 2
const inside = wall.from[1] - wall.thickness / 2
const rail = Math.max(...previewApartment.balcony!.polygon.map(point => point[1])) - .04
const rod = opening.height + opening.sillHeight + .24
const panelWidth = (side: number) => side === 1 ? .36 : .172
const panelEdge = opening.width / 2 - .135

// The two hanging panels gather above the hem. Mount them on the room side
// of the shutter box, with the switch plate and clear passage left exposed.
function drape(side: number) {
  const mesh = new PlaneGeometry(1, 1, 72, 24)
  const position = mesh.getAttribute('position'), uv = mesh.getAttribute('uv')
  const rgb = []
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const phase = u * Math.PI * 11 + .24 * Math.sin(v * 5 + u + side)
    const fold = Math.sin(phase)
    const edge = panelEdge + .065 * Math.sin((1 - v) * 2.7)
    const width = panelWidth(side) * (1.22 - .22 * v)
    const x = side * (edge + u * width), y = .038 + v * (rod - .066) + .008 * Math.cos(phase) * (1 - v)
    const z = .022 * fold + .009 * Math.sin(2 * phase + side) + .018 * (1 - v) ** 2
    position.setXYZ(i, x, y, z * Math.min(1, (1 - v) * 22))
    const hem = v < .042 || v > .95 || u < .025 || u > .975
    const light = (.81 - .17 * fold) * (hem ? .85 : 1) * (.8 + .2 * v)
    rgb.push(light, light, light)
  }
  mesh.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  mesh.computeVertexNormals()
  // Diffuse fabric scatters light across the narrow folds.
  const normal = mesh.getAttribute('normal')
  for (let i = 0; i < normal.count; i++) normal.setZ(i, normal.getZ(i) + side * .45)
  mesh.normalizeNormals()
  return mesh
}

function curtainRings() {
  const rings = [-1, 1].flatMap(side => Array.from({ length: 6 }, (_, index) => {
    const x = side * (panelEdge + (index + .5) * panelWidth(side) / 6)
    return new TorusGeometry(.023, .003, 6, 16).rotateY(Math.PI / 2).translate(x, rod - .007, 0)
  }))
  return mergeGeometries(rings)
}

function Curtains() {
  const cloth = useMemo(() => [drape(-1), drape(1)], [])
  const rings = useMemo(curtainRings, [])
  useEffect(() => () => { cloth.forEach(item => item.dispose()); rings.dispose() }, [cloth, rings])
  return <group name="living-curtains" position={[0, 0, inside - .141]}>
    <mesh geometry={rings}>
      <meshStandardMaterial color="#ae8d5f" metalness={.74} roughness={.43} />
    </mesh>
    <mesh position={[0, rod, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[.012, .012, opening.width + .58, 12]} />
      <meshStandardMaterial color="#836442" metalness={.73} roughness={.44} />
    </mesh>
    {cloth.map((geometry, index) => <mesh key={index} geometry={geometry} receiveShadow>
      <meshStandardMaterial color="#efe5cd" vertexColors side={DoubleSide} roughness={.97} />
    </mesh>)}
    {[-1, 1].map(side => <group key={side} position={[side * (opening.width / 2 + .275), rod, 0]}>
      <mesh>
        <sphereGeometry args={[.024, 16, 10]} />
        <meshStandardMaterial color="#ae8d5f" metalness={.74} roughness={.43} />
      </mesh>
      <mesh position={[-side * .085, 0, .07]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[.009, .009, .145, 8]} />
        <meshStandardMaterial color="#836442" metalness={.7} roughness={.45} />
      </mesh>
    </group>)}
  </group>
}

// Individual arched leaves share a single batch. Flower clusters use the
// same geometry with shorter, rounder petals and a warmer pigment.
function planting() {
  const random = siteRandom(131)
  const positions: number[] = [], colors: number[] = [], indices: number[] = []
  const tint = new Color()
  function leaf(x: number, y: number, z: number, angle: number, length: number, rise: number, width: number, arch: number) {
    const base = positions.length / 3, dx = Math.cos(angle), dz = Math.sin(angle)
    for (let step = 0; step < 5; step++) {
      const t = step / 4, h = Math.sin(t * Math.PI)
      for (let side = -1; side <= 1; side++) {
        const d = width * h * side
        positions.push(x + t * length * dx + d * dz, y + rise * t + h * (arch + Math.abs(d) * .27), z + t * length * dz - d * dx)
        const light = (.54 + .46 * t) * (side === 0 ? .8 : 1)
        colors.push(tint.r * light, tint.g * light, tint.b * light)
        const a = base + step * 3 + side + 1
        if (side < 1 && step < 4) indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
      }
    }
  }
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * .043, z = (random() - .5) * .1
    const height = .065 + random() * .1
    for (let j = 0; j < 17; j++) {
      tint.set(['#567443', '#829458', '#375d39', '#7b9942'][j % 4])
      leaf(x, 0, z, j * 2.4 + random(), .04 + .077 * random(), height * (random() * 1.45 - .35), .012 + .017 * random(), .052)
    }
    if (i % 3 === 1) continue
    tint.set('#49703b')
    leaf(x, 0, z, 0, .01, height + .055, .004, .008)
    for (let k = 0; k < 10; k++) {
      const angle = k * 2.4, r = Math.sqrt(k / 10) * .04
      tint.set(i % 3 === 0 ? '#de5b45' : '#f4947b').multiplyScalar(.7 + random() * .5)
      for (let j = 0; j < 5; j++) leaf(x + Math.sin(angle) * r, height + .068 - r, z + Math.cos(angle) * r, j * 1.257, .016, random() * .015, .009, .005)
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

function Planter() {
  const leaves = useMemo(planting, [])
  useEffect(() => () => leaves.dispose(), [leaves])
  return <group name="balcony-planter" position={[-.34, .94, rail + .114]}>
    <RoundedBox args={[.65, .16, .17]} radius={.018} smoothness={2}>
      <meshStandardMaterial color="#98543c" roughness={.87} />
    </RoundedBox>
    <RoundedBox args={[.676, .038, .196]} position={[0, .064, 0]} radius={.009} smoothness={2}>
      <meshStandardMaterial color="#bd714e" roughness={.83} />
    </RoundedBox>
    <mesh position={[0, .084, 0]}>
      <boxGeometry args={[.62, .006, .144]} />
      <meshStandardMaterial color="#3c2b21" roughness={1} />
    </mesh>
    {[-.205, .205].map(x => <mesh key={x} position={[x, .107, -.095]}>
      <boxGeometry args={[.026, .016, .112]} />
      <meshStandardMaterial color="#484239" metalness={.5} />
    </mesh>)}
    <mesh geometry={leaves} position={[0, .08, 0]} receiveShadow>
      <meshLambertMaterial vertexColors side={DoubleSide} />
    </mesh>
  </group>
}

export function DemoBalcony({ cutaway = false }: { cutaway?: boolean }) {
  return <group position={[center, 0, 0]} userData={{ ignoreFloorPick: true }}>
    {!cutaway && <Curtains />}
    <Planter />
  </group>
}
