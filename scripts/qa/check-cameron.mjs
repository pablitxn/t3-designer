/** Run on a complete Cameron export. Exercise the same GLB and clone used in the editor. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { AnimationMixer, Box3, LoopOnce, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const directory = process.argv[2]
assert.ok(directory, 'Usage: node scripts/qa/check-cameron.mjs <generated directory>')
const request = AssetRequestSchema.parse(JSON.parse(await readFile(join(directory, 'request.json'), 'utf8')))
assert.equal(request.kind, 'storage-bed')
await validateArtifacts(directory, request, true)
const glb = await readFile(join(directory, 'model.glb'))
const loader = new GLTFLoader()
// Node does not provide an HTML image decoder. Check embedding before
// loading the actual meshes, morph targets and keyframes without shading.
loader.register(({ json }) => ({
  name: 'CameronGeometryCheck',
  beforeRoot() {
    assert.ok(json.buffers.every(buffer => !buffer.uri))
    assert.equal(json.images.length, 4)
    assert.ok(json.images.every(image => !image.uri && json.bufferViews[image.bufferView]?.byteLength > 0))
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene, animations } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
assert.equal(scene.userData.t3Bedding, 'cameron-140x190')
assert.equal(animations.length, 1)
assert.equal(animations[0].duration, 1.5)
const model = scene.clone(true)
const bounds = object => new Box3().setFromObject(object, true)
const closed = bounds(model)
assert.ok(closed.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)) < .00001)
assert.ok(closed.getCenter(new Vector3()).distanceTo(new Vector3(0, .51, 0)) < .00001)

// Each side has twelve separate bowed slats with open air between them.
const slats = model.getObjectByName('CameronSlats')
for (const x of [-.34, .34]) {
  const cast = z => new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0)).intersectObject(slats)
  for (let row = 0; row < 12; row++) {
    const z = .015 + (row - 5.5) * .155
    assert.ok(Math.abs(cast(z)[0]?.point.y - .343) < .0001, 'Check mattress support height')
    assert.equal(cast(z + .0775).length, 0, 'Check spacing between slats')
  }
}

const mixer = new AnimationMixer(model)
const action = mixer.clipAction(animations[0]).setLoop(LoopOnce, 1).play()
action.paused = action.clampWhenFinished = true
function sample(time) {
  action.time = time
  mixer.update(0)
  model.updateMatrixWorld(true)
}
const pin = (part, point) => point.clone().applyMatrix4(model.getObjectByName(part).matrixWorld)
const base = new Vector3(0, .14, -.69), hinge = new Vector3(0, .298, -.89)
const stay = new Vector3(0, .298, -.341), strap = new Vector3(0, .302, .966)
let maxError = 0
// Quarter-frame samples include interpolation between Blender's keys.
for (let i = 0; i <= 144; i++) {
  sample(i / 96)
  maxError = Math.max(maxError,
    pin('CameronDeck', hinge).distanceTo(pin('SwingArms', hinge)),
    pin('CameronDeck', stay).distanceTo(pin('GasTubes', stay)),
    pin('PistonRods', base).distanceTo(base),
    pin('CameronDeck', strap).distanceTo(pin('CameronPull', strap)))
  const reach = pin('GasTubes', stay).distanceTo(base)
  assert.ok(reach > .35 && reach < .685, 'Gas stay outside travel')
}
assert.ok(maxError < .0001, 'Joint drift exceeds 0.1 mm')
assert.ok(bounds(model).max.y > 1.25)
assert.ok(model.getObjectByName('CameronPull').morphTargetInfluences.at(-1) > .999)
assert.ok(bounds(scene).equals(closed), 'The library scene changed along with its clone')
sample(0)
assert.ok(bounds(model).max.distanceTo(closed.max) < .00001)
assert.ok(bounds(model).min.distanceTo(closed.min) < .00001)
assert.ok(model.getObjectByName('CameronPull').morphTargetInfluences.every(weight => weight === 0))
mixer.stopAllAction()
mixer.uncacheRoot(model)
console.log(`Cameron passed. 24 slats, 145 poses, maximum joint drift ${(maxError * 1000).toFixed(3)} mm.`)
