import { useEffect, useMemo } from 'react'
import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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

export function DemoShower({ position, cutaway }: { position: [number, number, number]; cutaway: boolean }) {
  const tile = floorSurface('ivory-tile')
  const height = cutaway ? .885 : 2.2
  const panels = useMemo(() => {
    // Both 20 mm returns meet the raised lip and clear the skirting.
    const back = new BoxGeometry(.90, height, .02).translate(-.03, .10 + height / 2, .01)
    const side = new BoxGeometry(.80, height, .02).rotateY(Math.PI / 2).translate(.41, .10 + height / 2, -.4)
    for (const panel of [back, side]) {
      const uv = panel.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * panel.parameters.width * 1.5, uv.getY(i) * height * 1.5)
    }
    return mergeGeometries([back, side])
  }, [height])
  useEffect(() => () => panels.dispose(), [panels])
  return <group name="Shower enclosure" position={position}>
    <mesh name="Glazed tile returns" geometry={panels} receiveShadow>
      <meshStandardMaterial color="#d3edee" map={tile.color} bumpMap={tile.relief} bumpScale={.004} roughness={.29} />
    </mesh>
    {!cutaway && <ShowerColumn />}
  </group>
}
