import { CircleGeometry, CylinderGeometry, RingGeometry, type Box3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { casingY } from '../lib/worktop.ts'
import { shell } from './cabinet-actions.ts'
import { ease, hinge, type FixtureRig } from './fixture-rig.ts'

export function refrigerator(rig: FixtureRig) {
  const top = rig.group('Fridge'), bottom = rig.group('Freezer')
  rig.split(({ min, max }) => {
    if (min.z > .225 && min.y > .075) return min.y > .635 ? top : bottom
    if (max.y - min.y > 1.8) return 'omit'
  })
  const white = '#e9ebe5'
  const inside = shell(rig, [0, .027, .226], .596, 1.805, .54, white, 0, .033)
  rig.box(inside, [0, .635, -.043], [.53, .048, .536], white)
  for (const y of [.264, .445, .86, 1.088, 1.316, 1.544]) {
    rig.box(inside, [0, y, -.088], [.53, .012, .384], '#b1c8cc')
    rig.box(inside, [0, y, .107], [.53, .021, .011], white)
  }
  for (const panel of [top, bottom]) {
    const fridge = panel === top
    const low = fridge ? .641 : .075, high = fridge ? 1.841 : .63
    rig.box(panel, [0, (high + low) / 2, .223], [.51, high - low - .08, .036], white)
    for (const y of fridge ? [.745, 1.16, 1.55] : [.19]) {
      rig.box(panel, [0, y, .172], [.45, .012, .079], white)
      rig.box(panel, [0, y + .045, .134], [.45, .09, .006], '#c3d6d5')
      for (const side of [-1, 1]) rig.box(panel, [side * .222, y + .045, .174], [.006, .09, .08], white)
    }
    rig.action({ id: panel.name, kind: fridge ? 'fridge' : 'freezer', sample: hinge(panel, [.29, 0, .242], 1.54),
      extension: [-.30, low, .32, .316, high, .845], duration: .68 }, panel)
  }
  rig.fallback = p => rig.actions[p.y > .635 ? 0 : 1]
}

export function cooking(rig: FixtureRig, microwave: boolean) {
  const door = rig.group(microwave ? 'Microwave' : 'Oven')
  const cavity = '#393b3e'
  if (microwave) {
    rig.split(({ min, max }) => {
      if (min.z > .121 && max.x < .118) return door
      if (max.x - min.x > .46) return 'omit'
    })
    const body = shell(rig, [0, .014, .116], .479, .276, .302, cavity, 0)
    rig.box(body, [.175, .152, -.034], [.105, .244, .30], cavity)
    const plate = rig.mesh(body, new CylinderGeometry(.123, .12, .008, 32), '#bcbdb3')
    plate.position.set(-.054, .038, -.03)
    rig.action({ id: door.name, kind: 'microwave', sample: hinge(door, [-.23, 0, .137], -1.51),
      extension: [-.24, .02, .19, .117, .284, .49] }, door)
  } else {
    const zones = new Map<number, Box3>()
    const quadrant = (x: number, z: number) => Number(x > 0) + 2 * Number(z > -.01443)
    rig.split((bounds, mesh) => {
      const { min, max } = bounds
      if (mesh.name.endsWith('_burner')) {
        const key = quadrant(min.x + max.x, (min.z + max.z) / 2)
        const zone = zones.get(key)
        if (zone) zone.union(bounds)
        else zones.set(key, bounds.clone())
      }
      if (min.z > .23 && min.y > .182 && max.y < .704) return door
      if (max.y - min.y > .78 || (min.z > .20 && max.y - min.y > .52)) return 'omit'
    })
    const body = shell(rig, [0, .0315, .205], .584, .797, .5, cavity, 0, .03)
    for (const y of [.192, .693]) rig.box(body, [0, y, -.027], [.525, .026, .46], '#282828')
    for (const y of [.308, .492]) {
      for (let j = -7; j <= 7; j++) rig.box(body, [j * .033, y, -.035], [.004, .004, .405], '#bcbec1', .78)
      for (const z of [-.24, .17]) rig.box(body, [0, y, z], [.524, .008, .006], '#bcbec1', .78)
    }
    rig.action({ id: door.name, kind: 'oven', sample: hinge(door, [0, .186, .242], 1.48, 'x'),
      extension: [-.295, .12, .3, .295, .7, .76], duration: .66 }, door)
    // The survey may resize just the hob. Read all four printed rings after
    // fitting so the glowing coils coincide with the glass markings.
    const burners = new Map([...zones].map(([key, { min, max }]) => {
      const rings = Array.from({ length: 6 }, (_, i) => new RingGeometry(.21 + i * .12, .26 + i * .12, 48))
      const coil = rig.mesh(rig.model, mergeGeometries(rings).rotateX(-Math.PI / 2)
        .scale((max.x - min.x) / 2, 1, (max.z - min.z) / 2), '#521b13')
      rig.release(() => coil.removeFromParent())
      coil.position.set((min.x + max.x) / 2, max.y + .0005, (min.z + max.z) / 2)
      coil.visible = coil.castShadow = false
      coil.material.emissive.set('#ff4518')
      const action = rig.action({ id: 'burner-' + key, kind: 'burner', duration: .56, sample(t) {
        coil.visible = t > 0
        coil.material.emissiveIntensity = ease(t) * 2.8
      } }, coil)
      return [key, action] as const
    }))
    rig.fallback = p => p.y > .868 ? burners.get(quadrant(p.x, p.z)) : undefined
  }
}

export function washer(rig: FixtureRig) {
  const door = rig.group('Porthole'), tray = rig.group('Detergent')
  rig.split(({ min, max }) => {
    if (min.z > .249 && min.y > .7 && max.x < -.08) return tray
    if (min.z > .244 && min.y > .17 && max.y < .605) return door
  })
  const body = rig.group('Drum')
  rig.mesh(body, new CircleGeometry(.185, 48), '#232427').position.set(0, .389, .246)
  for (const radius of [.129, .151, .174]) {
    rig.mesh(body, new RingGeometry(radius, radius + .01, 48), '#64696b', .56).position.set(0, .389, .248)
  }
  rig.box(tray, [-.18, .712, .168], [.174, .006, .17], '#dfdfd7')
  for (const x of [-.264, -.202, -.15, -.096]) rig.box(tray, [x, .74, .168], [.006, .055, .17], '#dfdfd7')
  const hatch = rig.action({ id: door.name, kind: 'washer', sample: hinge(door, [-.205, .389, .257], -1.55),
    extension: [-.25, .17, .30, .217, .606, .682] }, door)
  const drawer = rig.action({ id: tray.name, kind: 'detergent', sample(t) { tray.position.z = .153 * ease(t) },
    extension: [-.275, .703, .30, -.085, .795, .423] }, tray)
  rig.fallback = p => p.y > .68 && p.x < -.055 ? drawer : hatch
}

export function toilet(rig: FixtureRig, fitted: boolean) {
  const lid = rig.group('Seat lid')
  rig.split(({ min, max }) => {
    if (min.z > -.154 && max.z < -.061 && min.y > .41 && max.y > .51) return lid
  })
  rig.action({ id: lid.name, kind: 'lid', sample: hinge(lid, [0, fitted ? .425 : .422, fitted ? -.083 : -.106], fitted ? 1.66 : 1.63, 'x') }, lid)
}

export function boiler(rig: FixtureRig, casing = false) {
  const height = (y: number) => casing ? casingY(y) : y
  const cover = rig.group('Control cover')
  rig.split(({ min, max }) => {
    if (min.z > .139 && min.y > .16 && max.y < .266) return cover
  })
  const face = rig.group('Boiler controls')
  for (const x of [-.055, .055]) {
    rig.parts(face).add(new CylinderGeometry(.02, .02, .002, 24).rotateX(Math.PI / 2).translate(x, .214, .142), '#cfcec9')
    rig.box(face, [x, .225, .1435], [.002, .009, .001], '#30363a')
  }
  rig.box(face, [0, .214, .142], [.047, .027, .001], '#91a4a0')
  rig.action({ id: cover.name, kind: 'cover', sample: hinge(cover, [0, .164, .146], 1.92, 'x'),
    extension: [-.094, height(.117), .15, .094, height(.266), .25] }, cover)
}

/** Move the switch tabs on both the stock panel and fitted installation. */
export function breakerPanel(rig: FixtureRig, fitted: boolean) {
  const switches = rig.group('Light switches')
  switches.position.y = -.016
  rig.split(({ min, max }) => {
    if (fitted ? min.z > rig.size[2] / 2 + .013 && max.y - min.y > .014
      : min.z > .038 && max.x - min.x < .019 && max.z > .044) return switches
  })
  rig.action({ id: switches.name, kind: 'circuit', duration: .12,
    sample(t) { switches.position.y = -.016 * (1 - ease(t)) } }, switches)
}
