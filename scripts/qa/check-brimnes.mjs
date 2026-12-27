/** Check an actual workshop package, including the drawer travel seen by Three.js. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { AnimationMixer, Box3, LoopOnce, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'
import { brimnesMattressGeometry } from '../../apps/web/src/lib/demo-mattress.ts'

const directory = process.argv[2]
assert.ok(directory, 'Usage: node scripts/qa/check-brimnes.mjs <generated directory>')
const jsonFile = async name => JSON.parse(await readFile(join(directory, name), 'utf8'))
const request = AssetRequestSchema.parse(await jsonFile('request.json'))
assert.equal(request.kind, 'storage-bed')
assert.equal(request.parameters.sku, '199.282.88')
await validateArtifacts(directory, request, true)
const manifest = await jsonFile('manifest.json')
assert.equal(manifest.generator.recipe, 'brimnes-luroy-180')
const glb = await readFile(join(directory, 'model.glb'))
const loader = new GLTFLoader()
// Node has no browser image decoder. Verify the embedded maps before
// loading untextured, single-sided meshes and the original animation.
loader.register(({ json }) => ({
  name: 'BrimnesGeometryCheck',
  beforeRoot() {
    assert.ok(json.buffers.every(buffer => !buffer.uri))
    assert.equal(json.images.length, 4)
    assert.ok(json.images.every(image => !image.uri && json.bufferViews[image.bufferView]?.byteLength > 0))
    assert.ok(json.materials.every(material => !material.doubleSided))
    assert.ok(!json.cameras && !json.extensions?.KHR_lights_punctual)
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene, animations } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
assert.equal(scene.userData.t3Bedding, 'brimnes-180x200')
assert.equal(scene.userData.t3Storage, 'drawers')
assert.equal(animations.length, 1)
const clip = animations[0], model = scene.clone(true)
assert.equal(clip.duration, 1.5)
assert.equal(clip.tracks.length, 4)
const bounds = object => new Box3().setFromObject(object, true)
const closed = bounds(model)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < .00001, `${actual} differs from ${expected}`)
close(closed.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)), 0)
close(closed.getCenter(new Vector3()).distanceTo(new Vector3(0, .235, 0)), 0)
const cast = (object, start, dir) => new Raycaster(new Vector3(...start), new Vector3(...dir)).intersectObject(object)
const frame = model.getObjectByName('BrimnesFrame')
const slats = model.getObjectByName('LuroySlats')
const mattress = brimnesMattressGeometry()
mattress.computeBoundingBox()
for (const side of [-1, 1]) {
  // A solid head end, a central stile and two recessed fields at the foot.
  close(cast(frame, [.4 * side, .23, -2], [0, 0, 1])[0].point.z, -1.03)
  close(cast(frame, [.4 * side, .23, 2], [0, 0, -1])[0].point.z, 1.012)
  close(cast(frame, [0, .23, 2], [0, 0, -1])[0].point.z, 1.03)
  for (let i = -8; i <= 8; i++) {
    const z = i * .12
    const down = x => cast(slats, [side * x, 1, z], [0, -1, 0])[0].point.y
    close(down(.451), mattress.boundingBox.min.y)
    assert.ok(down(.02) < .375 && down(.88) < .375)
    assert.equal(cast(slats, [side * .451, 1, z + .06], [0, -1, 0]).length, 0)
  }
}
mattress.dispose()

const drawers = ['Left', 'Right'].flatMap((side, i) => ['Head', 'Foot'].map((end, j) => {
  const box = model.getObjectByName('Brimnes' + side + end)
  const sign = i ? 1 : -1, z = (j ? 1 : -1) * .503
  assert.equal(box.userData.travelMetres, sign * .41)
  const inside = dir => cast(box, [sign * .6, .16, z], dir)[0].distance
  close(inside([1, 0, 0]) + inside([-1, 0, 0]), .54)
  close(inside([0, 0, 1]) + inside([0, 0, -1]), .94)
  const lip = cast(box, [sign * .6, 1, z + .476], [0, -1, 0])[0].point.y
  close(lip - (.16 - inside([0, -1, 0])), .20)
  return { box, rails: box.getObjectByName(box.name + 'Rails'), sign, previous: 0 }
}))
const mixer = new AnimationMixer(model)
const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
action.paused = action.clampWhenFinished = true
function sample(time) {
  action.time = time
  mixer.update(0)
  model.updateMatrixWorld(true)
}
// Scrub a cloned instance as the editor does, including subframe interpolation.
for (let i = 0; i <= 144; i++) {
  sample(i / 96)
  for (const drawer of drawers) {
    const { box, rails, sign, previous } = drawer
    const travel = sign * box.position.x
    assert.ok(travel >= previous - .000001 && travel <= .410001)
    close(box.position.y, 0)
    close(box.position.z, 0)
    close(box.quaternion.angleTo(scene.getObjectByName(box.name).quaternion), 0)
    assert.ok(rails.matrixWorld.equals(box.matrixWorld))
    drawer.previous = travel
  }
  assert.ok(slats.matrixWorld.equals(scene.getObjectByName(slats.name).matrixWorld))
}
for (const { previous } of drawers) close(previous, .41)
close(bounds(model).getSize(new Vector3()).x, 2.68)
assert.ok(bounds(scene).equals(closed))
sample(0)
close(bounds(model).min.distanceTo(closed.min), 0)
close(bounds(model).max.distanceTo(closed.max), 0)
mixer.stopAllAction()
mixer.uncacheRoot(model)
console.log(`BRIMNES passed. 34 slats, four 94 × 54 × 20 cm drawers, 145 poses, 268 cm open, ${glb.length} bytes.`)
