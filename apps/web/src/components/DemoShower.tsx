import { useEffect, useMemo } from 'react'
import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { showerStep } from '../data/demo-preview'
import { floorSurface } from '../materials/surfaces'

// Local origin is the middle of the tray's back rim at floor level.
function showerHardware() {
  const across = (x: number, radius: number, length: number) =>
    new CylinderGeometry(radius, radius, length, 32).rotateZ(Math.PI / 2).translate(x, 1.15, -.077)
  const bracket = (x: number, y: number) => [
    new CylinderGeometry(.032, .036, .015, 32).rotateX(-Math.PI / 2).translate(x, y, -.0075),
    new CylinderGeometry(.014, .014, .077, 20).rotateX(-Math.PI / 2).translate(x, y, -.0385),
  ]
  const riser = new CatmullRomCurve3([
    new Vector3(0, 1.15, -.077), new Vector3(0, 2.11, -.077), new Vector3(0, 2.19, -.077),
    new Vector3(0, 2.24, -.097), new Vector3(0, 2.26, -.147), new Vector3(0, 2.26, -.35),
    new Vector3(0, 2.25, -.39), new Vector3(0, 2.22, -.4), new Vector3(0, 2.18, -.4),
  ])
  const metal = mergeGeometries([
    across(0, .023, .294), across(-.124, .026, .05), across(.124, .026, .05),
    ...bracket(-.075, 1.15), ...bracket(.075, 1.15), ...bracket(0, 1.95),
    new TubeGeometry(riser, 96, .011, 16, false),
    new CylinderGeometry(.023, .03, .04, 32).translate(0, 2.205, -.4),
    new CylinderGeometry(.108, .11, .018, 48).translate(0, 2.18, -.4),
  ])
  const rings = [6, 12, 18, 24].flatMap((count, i) => Array.from({ length: count }, (_, j) => {
    const angle = j * Math.PI * 2 / count, radius = .022 * (i + 1)
    return new CylinderGeometry(.0025, .002, .004, 8).translate(radius * Math.cos(angle), 2.17, -.4 + radius * Math.sin(angle))
  }))
  const rubber = mergeGeometries([across(-.097, .024, .004), across(.097, .024, .004), ...rings])
  return { metal, rubber }
}

function ShowerColumn() {
  const { metal, rubber } = useMemo(showerHardware, [])
  useEffect(() => () => { metal.dispose(); rubber.dispose() }, [metal, rubber])
  return <>
    <mesh name="Shower mixer, riser and rain head" geometry={metal} castShadow receiveShadow>
      <meshStandardMaterial color="#dbe2e4" roughness={.24} metalness={.84} />
    </mesh>
    <mesh name="Mixer seals and spray nozzles" geometry={rubber}>
      <meshStandardMaterial color="#353c3e" roughness={.63} />
    </mesh>
  </>
}

// Model the visible frosted panel against the rear wall, clear of the
// side entry. The hinge location and opening motion are unconfirmed.
function ShowerScreen({ cutaway }: { cutaway: boolean }) {
  const height = cutaway ? .80 : 1.84
  const tile = floorSurface('ivory-tile')
  return <group name="Frosted shower screen" position={[.4, 0, -.024]}>
    <mesh position={[0, .09, 0]} receiveShadow>
      <boxGeometry args={[.8, .18, .088]} />
      <meshStandardMaterial map={tile.color} roughness={.36} />
    </mesh>
    <mesh position={[0, .184, -.012]} castShadow receiveShadow>
      <boxGeometry args={[.8, .012, .023]} />
      <meshStandardMaterial color="#81796c" roughness={.37} metalness={.66} />
    </mesh>
    <mesh position={[0, .19 + height / 2, -.012]} receiveShadow>
      <boxGeometry args={[.784, height, .009]} />
      <meshStandardMaterial color="#cbd3ca" roughness={.34} metalness={.12} transparent opacity={.70} />
    </mesh>
    <mesh position={[-.389, .17 + height / 2, -.012]} castShadow receiveShadow>
      <boxGeometry args={[.026, height + .18, .035]} />
      <meshStandardMaterial color="#faf8e9" roughness={.42} />
    </mesh>
    <mesh position={[.397, .19 + height / 2, -.012]} receiveShadow>
      <boxGeometry args={[.006, height, .012]} />
      <meshStandardMaterial color="#555749" roughness={.32} metalness={.42} />
    </mesh>
  </group>
}

// Twin surface feeds turn up above the parked screen and down at the tray.
function SurfaceFeeds({ width }: { width: number }) {
  const geometry = useMemo(() => mergeGeometries([0, 1].flatMap(i => {
    const y = 2.065 + .048 * i, elbow = .53 + .048 * i
    const h = 2.29 + .048 * i, end = .17 - .048 * i
    const horizontal = (left: number, right: number, y: number) =>
      new CylinderGeometry(.011, .011, right - left + .02, 12).rotateZ(Math.PI / 2).translate((left + right) / 2, y, -.015)
    const riser = (x: number, start: number) =>
      new CylinderGeometry(.011, .011, h - start, 12).translate(x, (h + start) / 2, -.015)
    return [horizontal(elbow, width, y), riser(elbow, y), horizontal(end, elbow, h), riser(end, 2.055)]
  })), [width])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh name="Shower surface feeds" geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial color="#f0ede4" roughness={.5} />
  </mesh>
}

export function DemoShower({ position, cutaway, east, landing = showerStep }: {
  position: [number, number, number]; cutaway: boolean; east?: number; landing?: typeof showerStep
}) {
  const tile = floorSurface('ivory-tile')
  const alcove = east !== undefined
  const height = cutaway ? .885 : alcove ? 1.94 : 2.2
  const width = alcove ? east - position[0] + .40 : .9
  const step = landing.east - landing.west
  const panels = useMemo(() => {
    const back = new BoxGeometry(width, height, .02).translate(alcove ? width / 2 - .40 : -.03, .10 + height / 2, .01)
    const end = new BoxGeometry(.80, height, .02).rotateY(Math.PI / 2).translate(alcove ? -.41 : .41, .10 + height / 2, -.4)
    for (const panel of [back, end]) {
      const uv = panel.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * panel.parameters.width * 1.5, uv.getY(i) * height * 1.5)
    }
    return mergeGeometries([back, end])
  }, [height, width, alcove])
  useEffect(() => () => panels.dispose(), [panels])
  return <group name="Shower enclosure" position={position}>
    <mesh name="Glazed tile returns" geometry={panels} receiveShadow>
      <meshStandardMaterial color={alcove ? '#fffdf5' : '#d3edee'} map={tile.color} bumpMap={tile.relief} bumpScale={.004} roughness={.29} />
    </mesh>
    {alcove && <>
      <mesh name="Raised tiled step" position={[.40 + step / 2, .06, -.40]} castShadow receiveShadow>
        <boxGeometry args={[step, .12, .80]} />
        <meshStandardMaterial map={tile.color} color="#fffdf5" roughness={.34} />
      </mesh>
      <group position-x={.40 + step}>
        <ShowerScreen cutaway={cutaway} />
        {!cutaway && <SurfaceFeeds width={east - landing.east - .05} />}
      </group>
    </>}
    {!cutaway && (alcove
      ? <group position={[-.40, 0, -.40]} rotation-y={-Math.PI / 2}><ShowerColumn /></group>
      : <ShowerColumn />)}
  </group>
}
