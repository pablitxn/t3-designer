import { Color, DoubleSide, Float32BufferAttribute, Mesh, PlaneGeometry } from 'three'
import { beddingGeometry, linenName } from '../components/visit/bedding.ts'
import { ease, type FixtureRig } from './fixture-rig.ts'

/** Standard beds have no built-in lift. Preserve the existing visit linen
 * when present and reuse that same textile pattern in the public apartment. */
export function dressBed(rig: FixtureRig) {
  const existing = rig.model.parent?.getObjectByName(linenName)
  const dressed = existing instanceof Mesh && existing.visible
  const bundle = rig.group('Bed linen')
  let cloth = existing
  if (existing) rig.release(() => { existing.visible = dressed; existing.position.y = 0 })
  rig.action({ id: 'linen', kind: dressed ? 'unmake' : 'make', duration: .32, sample(t) {
    if (!cloth) {
      const linen = rig.mesh(bundle, beddingGeometry('standard'), '#ffffff')
      linen.material.vertexColors = true
      linen.material.roughness = .96
      cloth = linen
    }
    const a = dressed ? 1 - t : t
    cloth.visible = a > 0
    cloth.position.y = .12 * (1 - ease(a))
  } })
}

/** A continuous folded cotton strip straddles the highest rail, with a
 * shorter rear flap, two woven stripes and shallow vertical pleats. */
export function hangTowel(rig: FixtureRig, fitted: boolean, scarf = false) {
  const [w, h, d] = rig.size
  const group = rig.group(scarf ? 'Scarf' : 'Towel')
  const geometry = new PlaneGeometry(1, 1, 28, 48)
  const { position, uv } = geometry.attributes
  const colors: number[] = []
  const stripe = new Color('#e0d9b7'), cotton = new Color(scarf ? '#a65738' : '#60847d')
  for (let i = 0; i < position.count; i++) {
    const x = uv.getX(i) - .5, s = uv.getY(i) * 2 - 1
    const a = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, s * 12))
    const fold = .005 * Math.sin(22 * x) + .002 * Math.sin(41 * x)
    const drop = Math.max(0, Math.abs(s) - Math.PI / 24) * (s < 0 ? .43 : .55) * (scarf ? 1.22 : h)
    position.setXYZ(i, x * (scarf ? .112 : w * .62), .022 * Math.cos(a) - drop + fold * Math.abs(s), .022 * Math.sin(a) + fold)
    const dye = Math.abs(s) > .84 && Math.abs(s) < .94 ? stripe : cotton
    dye.toArray(colors, colors.length)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const cloth = rig.mesh(group, geometry, '#ffffff')
  cloth.material.side = DoubleSide
  cloth.material.vertexColors = true
  cloth.material.roughness = .96
  group.visible = false
  if (scarf) {
    group.position.set(-.192, 1.59, .028)
    rig.hitArea([-.051, 1.25, 0], [.35, .78, .18])
  } else group.position.set(0, fitted ? h * .961 : .68, fitted ? d / 2 - .017 : .04)
  const kind = scarf ? 'scarf' : 'towel'
  rig.action({ id: kind, kind, duration: .34, sample(t) {
    group.visible = t > 0
    group.scale.y = ease(t)
  } }, group)
}
