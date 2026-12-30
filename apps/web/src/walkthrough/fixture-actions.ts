import { Box3, Box3Helper, Color, Mesh, MeshStandardMaterial, Vector3, type AnimationClip, type Object3D } from 'three'
import type { Asset, Fixture, ProjectSnapshot } from '@t3-designer/scene-schema'
import { ricePaperSource } from '../lib/rice-paper-lamp.ts'
import { boilerBacking } from '../lib/worktop.ts'
import { oraneSource } from '../lib/pendant-light.ts'
import { boiler, breakerPanel, cooking, refrigerator, toilet, washer } from './appliance-actions.ts'
import { hemnes, joinery, micke } from './cabinet-actions.ts'
import { ease, FixtureRig } from './fixture-rig.ts'
import { foldingTable, swivel } from './folding-actions.ts'
import { chair, movableTable } from './movable-actions.ts'
import { shower, valve } from './service-actions.ts'
import { addCushions, books, flowers, fruit, turnPlanter } from './styling-actions.ts'
import { dressBed, hangTowel } from './textile-actions.ts'
import { couchie, liftRug, setTable, storage } from './workshop-actions.ts'

function measures(rig: FixtureRig) {
  const [w, h, d] = rig.size
  const lines = new Box3Helper(new Box3(new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, h, d / 2)), new Color('#ffab79'))
  lines.visible = false
  lines.raycast = () => {}
  rig.model.add(lines)
  rig.release(() => { lines.removeFromParent(); lines.dispose() })
  rig.action({ id: 'bounds', kind: 'measure', sample(t) { lines.visible = t > 0 }, duration: .01 })
}

function tray(rig: FixtureRig) {
  const top = rig.group('Removable tray')
  rig.split(({ min }) => min.y > .4969 ? top : undefined)
  rig.action({ id: 'tray', kind: 'tray', sample(t) { top.position.y = ease(t) * .18 },
    extension: [-.225, .53, -.225, .225, .71, .225] })
}

function builtInLight(rig: FixtureRig, hood: boolean) {
  if (!hood) rig.hitArea([0, .056, 0], [.12, .06, .12])
  rig.light = hood ? { enabled: false, kelvin: 3000, lumens: 64, offset: [0, -.035, .159] }
    : { enabled: false, kelvin: 2200, lumens: 28, offset: [0, .13, 0] }
  rig.model.traverse(node => {
    if (!(node instanceof Mesh) || !node.name.endsWith(hood ? '_white' : 'Amber_diffuser') || !(node.material instanceof MeshStandardMaterial)) return
    const original = node.material, material = original.clone()
    node.material = material
    material.emissive.set(hood ? '#ffda9d' : '#ff7923')
    material.emissiveIntensity = 0
    rig.release(() => { node.material = original; material.dispose() })
    rig.action({ id: 'light', kind: 'light', sample(t) { material.emissiveIntensity = 2.2 * t }, duration: .15 })
  })
}

/** Workshop project IDs are opaque and labels are editable. Inspect authored
 * nodes and markers only after a real model loads. A slot can be replaced. */
export function buildFixtureRig(model: Object3D, fixture: Fixture, asset: Asset, clip?: AnimationClip, fitted = false, scene?: ProjectSnapshot) {
  const rig = new FixtureRig(model, fitted && fixture.dimensions ? fixture.dimensions : asset.dimensions)
  const id = asset.id
  const current = asset.url === '/models/current/' + id + '.glb'
  const demo = asset.url.match(/^\/demo-assets\/([a-z0-9]+)-v\d+\/model\.glb$/)?.[1]
  const has = (name: string) => !!model.getObjectByName(name)
  const twins = has('Marble') && has('Oak') && has('Pads')
  if (clip) storage(rig, clip)
  if (model.userData.t3FloorLamp === 'hm-1277534002') rig.light = ricePaperSource
  if (model.userData.t3Pendant === 'orane-78') rig.light = oraneSource
  if (demo === 'varmblixt' || (current && id === 'extractor-hood')) builtInLight(rig, current)
  if (fixture.light) rig.light = fixture.light
  if (rig.light && !rig.actions.length) rig.action({ id: 'light', kind: 'light' })
  if (rig.actions.length) return rig

  if (model.userData.t3Mirror === 'laia' || (current && id === 'wall-mirror')) {
    rig.action({ id: 'mirror', kind: 'mirror' })
  } else if (has('MonsteraLeaf')) liftRug(rig)
  else if (demo === 'elsystem' || demo === 'lohals') liftRug(rig, demo)
  else if (has('Upholstery')) couchie(rig)
  else if (demo === 'marius' || demo === 'mammut') chair(rig, true)
  else if (has('AnnaLegs') || has('Kana_·_Upholstery') || has('Upholstered_lower_apron') || demo === 'strandmon') chair(rig, false)
  else if (has('GAIA_·_White_tabletop') || has('Tabletop') || twins || demo === 'lisabo' || (current && id === 'low-table')) setTable(rig)
  else if (demo === 'dyvlinge' || demo === 'lomsk') swivel(rig, demo === 'lomsk')
  else if (demo === 'ps2026') foldingTable(rig)
  else if (demo === 'fagelfjallet') dressBed(rig)
  else if (demo === 'klippan') addCushions(rig)
  else if (demo === 'ekrar') hangTowel(rig, false, true)
  else if (demo === 'kallax') books(rig, 'cubes')
  else if (demo === 'parlhagg') flowers(rig)
  else if (demo === 'konstrunda') fruit(rig)
  else if (demo === 'monstera' || demo === 'sansevieria') turnPlanter(rig)
  else if (demo === 'rodalm' || demo === 'fiskbo') rig.action({ id: 'print', kind: 'picture' })
  else if (demo === 'gladom') tray(rig)
  else if (demo === 'hemnes') hemnes(rig)
  else if (demo === 'micke') micke(rig)
  else if (current) {
    switch (id) {
      case 'fridge-freezer': refrigerator(rig); break
      case 'boiler': boiler(rig, fixture.id === 'k-boiler' && !!scene && !!boilerBacking(scene.apartment)); break
      case 'electrical-panel': breakerPanel(rig, fitted); break
      case 'towel-rail': hangTowel(rig, fitted); break
      case 'radiator': valve(rig, fitted); break
      case 'shower-tray':
        if (fixture.id === 'b-shower' && (fitted || scene?.apartment.id === 'demo-t3' || scene?.apartment.id === 't3-demo-reference' || scene?.apartment.id === 't3-measured')) {
          shower(rig, fixture.rotation, fitted)
        }
        break
      case 'washing-machine': washer(rig); break
      case 'microwave': case 'oven-cooktop': cooking(rig, id === 'microwave'); break
      case 'toilet': toilet(rig, fitted); break
      case 'sink-cabinet': case 'bathroom-vanity': case 'wall-cabinet': case 'base-cabinet':
        if (fitted && fixture.id.startsWith('closet-')) books(rig, fixture.id === 'closet-slats' ? 'slats' : 'rack')
        else {
          const drawers = fitted ? fixture.id === 'k-drawers' : id === 'base-cabinet' || id === 'bathroom-vanity'
          const single = fitted && fixture.id === 'k-prep' ? 'right'
            : fitted && fixture.id === 'k-sink' && scene && boilerBacking(scene.apartment) ? 'left' : undefined
          joinery(rig, id, fitted, fixture.position[1], drawers, single)
        }
    }
  }
  if (scene && (twins || demo === 'gladom')) movableTable(rig, fixture, scene, twins)
  if (!rig.actions.length) measures(rig)
  return rig.finish()
}
