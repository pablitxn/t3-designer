/** Check an exported SELJE against the physical features used in the editor. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { AnimationMixer, Box3, FrontSide, LoopOnce, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const directory = process.argv[2]
assert.ok(directory, 'Usage: node scripts/qa/check-selje.mjs <generated directory>')
const json = async name => JSON.parse(await readFile(join(directory, name), 'utf8'))
const request = AssetRequestSchema.parse(await json('request.json'))
assert.equal(request.kind, 'nightstand')
await validateArtifacts(directory, request, true)
const { validation, supportSurfaces } = await json('manifest.json')
assert.ok(validation.bytes < 500_000 && validation.triangles < 8000)
assert.deepEqual(validation.externalResources, [])
assert.equal(validation.cameras + validation.lights, 0)
const glb = await readFile(join(directory, 'model.glb'))
const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'SeljeGeometryCheck',
  beforeRoot() {
    assert.ok(json.buffers.every(buffer => !buffer.uri))
    assert.equal(json.images.length, 1)
    assert.ok(!json.images[0].uri && json.bufferViews[json.images[0].bufferView].byteLength > 0)
    const paint = json.materials.find(material => material.occlusionTexture)
    assert.equal(json.textures[paint.occlusionTexture.index].source, 0)
    assert.ok(!paint.pbrMetallicRoughness.baseColorTexture)
    // Node has no HTML image decoder. The geometry test needs only material sidedness.
    delete paint.occlusionTexture
  },
}))
const { scene, animations } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
assert.equal(scene.userData.t3Storage, 'drawer')
assert.equal(animations.length, 1)
const [clip] = animations
assert.deepEqual(clip.tracks.map(track => track.name), ['SeljeDrawer.position'])
let calls = 0
scene.traverse(node => {
  if (!node.isMesh) return
  calls++
  assert.equal(node.material.side, FrontSide)
})
assert.ok(calls > 0 && calls <= 6)
const model = scene.clone(true), neighbor = scene.clone(true)
const bounds = object => new Box3().setFromObject(object, true)
const closed = bounds(model)
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} should be ${expected}`)
close(closed.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)), 0)
close(closed.getCenter(new Vector3()).distanceTo(new Vector3(0, .2775, 0)), 0)
const frame = model.getObjectByName('SeljeFrame')
const drawer = model.getObjectByName('SeljeDrawer')
const hit = (o, p, d) => new Raycaster(new Vector3(...p), new Vector3(...d)).intersectObject(o)[0]?.point
const front = (x, y) => hit(drawer, [x, y, .65], [0, 0, -1])?.z
const back = x => hit(frame, [x, .51, -.65], [0, 0, 1])?.z
// A hole in the upper left and a real cable entry in the rear sheet.
assert.equal(front(-.128, .52), undefined)
for (const [x, y] of [[-.128, .47], [.128, .52], [0, .515]]) close(front(x, y), .184)
assert.equal(back(0), undefined)
close(back(.09), -.1848)
const [surface] = supportSurfaces
assert.deepEqual(surface.position, [0, .555, 0])
assert.deepEqual(surface.polygon, [[-.167, -.182], [.167, -.182], [.167, .182], [-.167, .182]])
for (const [x, z] of surface.polygon) {
  close(hit(frame, [x, 1, z], [0, -1, 0]).y, .555)
  const foot = [Math.sign(x) * .2175, -.01, Math.sign(z) * .17225]
  close(hit(frame, foot, [0, 1, 0]).y, 0)
}
assert.equal(hit(frame, [.195, 1, 0], [0, -1, 0]), undefined)

const mixer = new AnimationMixer(model)
const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
action.paused = action.clampWhenFinished = true
const fixed = bounds(frame)
const path = []
for (let i = 0; i <= 200; i++) {
  const phase = i <= 100 ? i : 200 - i
  action.time = clip.duration * phase / 100
  mixer.update(0)
  model.updateMatrixWorld(true)
  close(drawer.position.x, 0)
  close(drawer.position.y, 0)
  assert.ok(bounds(frame).equals(fixed))
  if (i === 100) {
    assert.ok(bounds(neighbor).equals(closed))
    assert.ok(bounds(scene).equals(closed))
  }
  const z = front(0, .515)
  if (i <= 100) {
    if (i) assert.ok(z > path[i - 1], 'The drawer must move continuously toward the viewer')
    path.push(z)
  } else close(z, path[phase])
}
close(path[100] - path[0], .22)
for (const fixture of [model, neighbor, scene]) assert.ok(bounds(fixture).equals(closed))
mixer.stopAllAction()
mixer.uncacheRoot(model)
console.log(`SELJE passed. ${calls} primitives, four feet, two openings, 201 poses and independent clones.`)
