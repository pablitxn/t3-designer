import { CatmullRomCurve3, CylinderGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ease, type FixtureRig, type XYZ } from './fixture-rig.ts'

/** In the survey the valve is vertical at the low left supply. The standard
 * radiator takes its wheel on the exposed upper side fitting. */
export function valve(rig: FixtureRig, fitted: boolean) {
  const wheel = rig.group('Thermostatic valve')
  if (fitted) wheel.position.set(-rig.size[0] / 2 - .042, .118, 0)
  else {
    wheel.position.set(.447, .539, -.009)
    wheel.rotation.z = -Math.PI / 2
  }
  const cap = rig.mesh(wheel, new CylinderGeometry(.021, .021, .031, 24), '#e6e2d5')
  cap.position.y = .0155
  const mark = rig.mesh(wheel, new CylinderGeometry(.0215, .0215, .024, 4, 1, true, -.135, .27), '#385968')
  mark.position.y = .018
  rig.box(wheel, [0, .0315, .011], [.005, .001, .016], '#383c40')
  rig.action({ id: 'valve', kind: 'valve', sample(t) {
    // Spin about the stem in its own frame, including on the horizontal unit.
    wheel.rotation.order = 'ZYX'
    wheel.rotation.y = ease(t) * 2.45
    mark.material.color.set(t > .5 ? '#b65035' : '#385968')
  } }, wheel)
}

/** The shower column is a service, separate from the tray's GLB. Use the
 * actual outlet centres of visit/shower and DemoShower in the tray frame. */
export function shower(rig: FixtureRig, rotation: number, fitted: boolean) {
  const [w, h, d] = rig.size
  const west = -(Math.abs(w * Math.cos(rotation)) + Math.abs(d * Math.sin(rotation))) / 2
  const local = (x: number, y: number, z: number) => new Vector3(x, y, z)
    .applyAxisAngle(new Vector3(0, 1, 0), -rotation).toArray() as XYZ
  const head = fitted ? local(west + .207, h + 1.773, .04) : local(0, 2.168, 0)
  const mixer = fitted ? local(west + .082, h + .917, 0) : local(-.323, 1.15, 0)
  rig.hitArea(head, [.22, .17, .22])
  rig.hitArea(mixer, Math.abs(Math.sin(rotation)) > .7 ? [.33, .14, .14] : [.14, .14, .33])
  const jets: TubeGeometry[] = []
  for (const [radius, count] of (fitted ? [[.014, 12], [.029, 12]] : [[.022, 6], [.044, 12], [.066, 18], [.088, 24]])) {
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count, dx = radius * Math.cos(angle), dz = radius * Math.sin(angle)
      const off = fitted ? dx * Math.SQRT1_2 : 0
      const drop = head[1] + off - h + .016
      const path = [0, .18, .46, .74, 1].map(t => {
        const x = fitted ? off + (.435 + 3.5 * dx) * t : dx * (1 + t * .47)
        const y = off - drop * (fitted ? t * (.26 + .74 * t) : t)
        return new Vector3(...local(x, y, dz * (1 + t * (fitted ? 4.3 : .47))))
      })
      jets.push(new TubeGeometry(new CatmullRomCurve3(path), 8, .0016, 4))
    }
  }
  const water = rig.group('Shower spray')
  const mesh = rig.mesh(water, mergeGeometries(jets), '#bcdfed')
  mesh.material.transparent = true
  mesh.material.opacity = .58
  mesh.material.depthWrite = false
  mesh.castShadow = mesh.receiveShadow = false
  water.position.set(...head)
  water.visible = false
  rig.action({ id: 'shower', kind: 'shower', duration: .39, sample(t) {
    water.visible = t > 0
    water.scale.setScalar(t)
  } }, water)
}
