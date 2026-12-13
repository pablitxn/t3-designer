import { useContext, useEffect, useMemo } from 'react'
import { BufferGeometry, Color, Float32BufferAttribute, Matrix4, Vector3 } from 'three'
import { SiteShadowCoverage } from './site-shadows'
import { useInstances, type Part } from './useSiteInstances'

type Car = { x: number; z: number; yaw: number; color: string }

// Each model shares its stamped panels across the lot. Separate the glass,
// wheels and trim so the per-instance paint tint only affects the body.
class Panels {
  positions: number[] = []
  colors: number[] = []
  tint = new Color()

  face(color: string, a: Vector3, b: Vector3, c: Vector3, d?: Vector3) {
    this.tint.set(color)
    for (const p of d ? [a, b, c, a, c, d] : [a, b, c]) {
      p.toArray(this.positions, this.positions.length)
      this.tint.toArray(this.colors, this.colors.length)
    }
  }

  finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    return geometry
  }
}

// The nose points down +Z. Each horizontal section has two long sides
// and four clipped corners, wound upwards in the site's XZ plane.
function section(y: number, w: number, front: number, rear: number, bevel: number) {
  const c = w - bevel
  return [[c, front], [w, front - bevel], [w, rear + bevel], [c, rear],
    [-c, rear], [-w, rear + bevel], [-w, front - bevel], [-c, front]]
    .map(([x, z]) => new Vector3(x, y, z))
}

function model(hatch: boolean) {
  const paint = new Panels(), trim = new Panels()
  const bright = '#ffffff', rubber = '#1f2226', chrome = '#bcc3c6'
  const nose = hatch ? 1.97 : 2.11, rear = -nose
  const top = hatch ? 1.53 : 1.42
  function band(a: Vector3[], b: Vector3[], material: Panels, color: string) {
    a.forEach((v, i) => {
      const j = (i + 1) % a.length
      material.face(color, v, a[j], b[j], b[i])
    })
  }
  function cap(ring: Vector3[], center: Vector3, material: Panels, color: string) {
    ring.forEach((v, i) => material.face(color, v, ring[(i + 1) % ring.length], center))
  }
  const skirt = section(.15, .77, nose - .15, rear + .12, .23)
  const bumper = section(.27, .85, nose - .03, rear + .03, .22)
  const waist = section(.53, .885, nose, rear, .21)
  const shoulder = section(.74, .876, nose - .07, rear + .035, .18)
  const hood = section(.886, .811, nose - .39, rear + .109, .16)
  band(skirt, bumper, trim, rubber)
  band(bumper, waist, paint, '#dfdfdf')
  band(waist, shoulder, paint, bright)
  band(shoulder, hood, paint, bright)
  cap(hood, new Vector3(0, .886, 0), paint, bright)
  cap(skirt.reverse(), new Vector3(0, .15, 0), trim, rubber)

  // The hatch has an upright rear screen. The sedan has a separate boot.
  const sill = section(.886, .805, 1.19, hatch ? -1.79 : -1.55, .135)
  const roof = section(top - .072, .67, .43, hatch ? -1.39 : -.89, .14)
  const crown = section(top, .58, .26, hatch ? -1.22 : -.71, .15)
  band(roof, crown, paint, bright)
  cap(crown, new Vector3(0, top + .025, -.36), paint, bright)
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8
    if (i % 2 === 0) {
      paint.face(bright, sill[i], sill[j], roof[j], roof[i])
      continue
    }
    const side = i === 1 || i === 5
    function pane(left: number, right: number, color: string) {
      function at(u: number, v: number) {
        return sill[i].clone().lerp(sill[j], u).lerp(roof[i].clone().lerp(roof[j], u), v)
      }
      const a = at(left, .07), b = at(right, .07)
      trim.face(rubber, at(left, 0), at(right, 0), b, a)
      trim.face(color, a, b, at(right, 1), at(left, 1))
    }
    if (side) {
      const pillar = i === 1 ? .46 : .54
      pane(0, pillar - .032, i === 1 ? '#354d5c' : '#273947')
      pane(pillar - .032, pillar + .032, rubber)
      pane(pillar + .032, 1, i === 1 ? '#273947' : '#354d5c')
    } else pane(0, 1, i === 7 ? '#496476' : '#304753')
  }

  for (const side of [-1, 1]) {
    const mirror = section(.94, .104, .95, .76, .045).map(v => { v.x += side * .893; return v })
    const upper = mirror.map(v => new Vector3(v.x, 1.027, v.z))
    band(mirror, upper, trim, rubber)
    cap(upper, new Vector3(side * .893, 1.065, .855), paint, bright)
    // Headlights and tail lights wrap around their respective fenders.
    for (const i of side === 1 ? [0, 2] : [6, 4]) {
      const rearLight = i === 2 || i === 4
      const end = i === 0 || i === 4 ? i : i + 1
      const lip = (v: Vector3) => v.clone().multiply(new Vector3(1.012, 1, 1.006))
      const color = rearLight ? '#c12f2c' : '#dfe9eb'
      trim.face(color, lip(waist[i]), lip(waist[i + 1]), lip(shoulder[i + 1]), lip(shoulder[i]))
      const a = lip(waist[end]), b = lip(shoulder[end])
      const x = rearLight ? .425 : .36
      const c = new Vector3(x * side, .696, b.z + (rearLight ? -.02 : .025))
      const d = new Vector3(x * side, .583, a.z)
      if (end === i) trim.face(color, d, a, b, c)
      else trim.face(color, a, d, c, b)
    }

    for (const z of [-1.25, 1.25]) {
      // A multiple of four segments keeps a tread vertex on the pavement.
      function circle(width: number, radius: number) {
        return Array.from({ length: 16 }, (_, i) => {
          const angle = side * i * Math.PI / 8
          return new Vector3(side * width, .31 + radius * Math.sin(angle), z - radius * Math.cos(angle))
        })
      }
      const inner = circle(.69, .31), tread = circle(.884, .31)
      const wall = circle(.91, .27), rim = circle(.911, .202), hub = circle(.91, .105)
      band(inner, tread, trim, rubber)
      band(tread, wall, trim, '#28292c')
      band(wall, rim, trim, '#191a1c')
      band(rim, hub, trim, chrome)
      cap(hub, new Vector3(side * .93, .31, z), trim, '#62686c')
      const arch = circle(.891, .353), lip = circle(.894, .304)
      for (let i = side === 1 ? 0 : 8, stop = i + 8; i < stop; i++) {
        const j = (i + 1) % 16
        trim.face('#16191b', arch[i], arch[j], lip[j], lip[i])
      }
    }
  }
  trim.face(rubber, new Vector3(-.44, .298, nose - .019), new Vector3(.44, .298, nose - .019),
    new Vector3(.36, .494, nose + .009), new Vector3(-.36, .494, nose + .009))
  return { body: paint.finish(), details: trim.finish() }
}

function Fleet({ cars, hatch }: { cars: Car[]; hatch: boolean }) {
  const receive = useContext(SiteShadowCoverage)
  const { body, details } = useMemo(() => model(hatch), [hatch])
  useEffect(() => () => { body.dispose(); details.dispose() }, [body, details])
  const parts: Part[] = useMemo(() => cars.map(({ x, z, yaw, color }) => ({
    matrix: new Matrix4().makeRotationY(yaw).setPosition(x, 0, z), color,
  })), [cars])
  const plain = useMemo(() => parts.map(({ matrix }) => ({ matrix, color: '#ffffff' })), [parts])
  const panels = useInstances(parts), trim = useInstances(plain), shade = useInstances(plain)
  return <>
    <instancedMesh ref={panels} args={[body, undefined, cars.length]} receiveShadow={receive} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={.37} metalness={.18} />
    </instancedMesh>
    <instancedMesh ref={trim} args={[details, undefined, cars.length]} receiveShadow={receive} raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={.44} />
    </instancedMesh>
    <instancedMesh ref={shade} args={[undefined, undefined, cars.length]} raycast={() => null}>
      <planeGeometry args={[2.45, 4.85]} />
      <shaderMaterial transparent depthWrite={false} polygonOffset polygonOffsetFactor={-1}
        vertexShader={`
          varying vec2 offset;
          void main() {
            offset = uv * 2. - 1.;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position.x, .014, -position.y, 1.);
          }
        `}
        fragmentShader={`
          varying vec2 offset;
          void main() {
            vec2 d = max(abs(offset) - vec2(.46, .64), 0.);
            gl_FragColor = vec4(.025, .021, .016, .57 * (1. - smoothstep(.015, .35, length(d))));
          }
        `} />
    </instancedMesh>
  </>
}

export function ParkedCars({ cars }: { cars: Car[] }) {
  const [compact, sedan] = useMemo(() => [cars.filter((_, i) => i % 3 !== 1), cars.filter((_, i) => i % 3 === 1)], [cars])
  return <group name="parked-cars">
    {compact.length > 0 && <Fleet cars={compact} hatch />}
    {sedan.length > 0 && <Fleet cars={sedan} hatch={false} />}
  </group>
}
