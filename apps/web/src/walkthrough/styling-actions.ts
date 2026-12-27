import { SphereGeometry, type Group } from 'three'
import { ease, type ActionKind, type FixtureRig, type XYZ } from './fixture-rig.ts'

/** These removable accessories live on the visit clone in local metres. */
function place(rig: FixtureRig, group: Group, kind: ActionKind, axis: 'y' | 'z', travel: number) {
  group.visible = false
  rig.action({ id: kind, kind, duration: .32, sample(t) {
    group.visible = t > 0
    group.position[axis] = travel * (1 - ease(t))
  } }, group)
}

export function books(rig: FixtureRig, style: 'slats' | 'rack' | 'cubes') {
  const [w, h, d] = rig.size
  const bundle = rig.group('Books')
  const palette = ['#486556', '#e4d8c0', '#903f2e', '#826042', '#263e50', '#a2a690', '#ba8454']
  const cubes = style === 'cubes', slats = style === 'slats'
  const bases = cubes ? [.0405, .3915] : [1, 2].map(row => .095 + (h - .14) * row / 4 + (slats ? .009 : .0125))
  const depth = Math.min(d - .065, .18), front = d / 2 - .034
  for (const [row, y] of bases.entries()) {
    let edge = cubes ? (row ? .012 : -.34) : -w / 2 + .055
    const end = cubes ? edge + .329 : Math.min(edge + .36, w / 2 - .055)
    const gap = cubes ? .335 : (h - .14) / 4 - .07
    rig.hitArea([(edge + end) / 2, y + gap / 2, front - .06], [end - edge, gap, .12])
    for (let i = 0; i < 10; i++) {
      const width = .023 + (i * 3 + row) % 5 * .005
      if (edge + width > end) break
      const x = edge + width / 2, z = front - .003 * ((i * 7) % 5)
      const height = Math.min(gap - .008, .193 + ((5 * i + row) % 7) * .014)
      const jacket = palette[(i + 2 * row) % palette.length]
      rig.box(bundle, [x, y + height / 2, z - depth / 2], [width - .003, height - .004, depth], '#dfd4bb')
      for (const side of [-1, 1]) rig.box(bundle, [x + side * (width - .002) / 2, y + height / 2, z - depth / 2], [.002, height, depth], jacket)
      rig.box(bundle, [x, y + height / 2, z], [width, height, .005], jacket)
      for (const line of [.02, .78]) rig.box(bundle, [x, y + height * line, z + .003], [width * .84, .003, .001], '#c3a467', .45)
      edge += width + .001
    }
  }
  place(rig, bundle, 'books', 'z', .115)
}

export function addCushions(rig: FixtureRig) {
  const pair = rig.group('Throw pillows')
  for (const side of [-1, 1]) {
    const shape = new SphereGeometry(1, 32, 16)
    const p = shape.getAttribute('position')
    const pillow = (a: number) => Math.sign(a) * Math.pow(Math.abs(a), .35)
    for (let i = 0; i < p.count; i++) {
      const x = pillow(p.getX(i)), y = pillow(p.getY(i))
      const z = p.getZ(i) * (1 - .2 * Math.exp(-7 * (x * x + y * y)))
      p.setXYZ(i, x * .169, y * .155, z * .089)
    }
    shape.computeVertexNormals()
    shape.rotateX(-.29).rotateZ(-side * .14).translate(.527 * side, .58, .049)
    rig.parts(pair).add(shape, side < 0 ? '#b37650' : '#ced0ae')
  }
  place(rig, pair, 'cushions', 'y', .16)
}

export function flowers(rig: FixtureRig) {
  const bouquet = rig.group('Cut flowers')
  const parts = rig.parts(bouquet)
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, r = i ? .048 : .006
    const x = r * Math.cos(a), z = r * Math.sin(a), height = i ? .283 + i * .013 : .351
    const tip: XYZ = [x, height, z]
    parts.curve([[0, .051, 0], [x * .08, .14, z * .08], [x * .62, .225, z * .62], tip], .0019, '#66754a', 'paint', 10)
    for (let j = 0; j < 8; j++) {
      const angle = j * Math.PI / 4
      const petal = new SphereGeometry(1, 8, 5).scale(.008, .005, .012)
        .translate(0, .002, .011).rotateX(-.45).rotateY(angle).translate(...tip)
      parts.add(petal, i % 2 ? '#f6e5bb' : '#dc9974')
    }
    parts.ball(tip, [.008, .009, .008], '#a26b32')
  }
  rig.aimHeight = .372
  place(rig, bouquet, 'flowers', 'y', .08)
}

export function fruit(rig: FixtureRig) {
  const group = rig.group('Citrus')
  const fruit: XYZ[] = [[-.045, .081, -.024], [.03, .082, -.033], [-.004, .086, .038], [0, .139, -.007]]
  for (const [i, at] of fruit.entries()) {
    rig.parts(group).ball(at, [.037, .035, .036], i === 1 ? '#cabe4c' : '#e8902d')
    rig.parts(group).ball([at[0], at[1] + .034, at[2]], [.006, .0025, .006], '#626232')
  }
  rig.aimHeight = .178
  place(rig, group, 'fruit', 'y', .075)
}

export function turnPlanter(rig: FixtureRig) {
  const home = rig.model.rotation.y
  rig.action({ id: 'pot', kind: 'plant', sample(t) { rig.model.rotation.y = home + ease(t) * Math.PI / 2 } })
  rig.release(() => { rig.model.rotation.y = home })
}
