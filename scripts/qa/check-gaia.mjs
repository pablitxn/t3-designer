/** Verify the two panels, planar support and tripod of an exported GAIA in Three.js. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const folder = process.argv[2]
assert.ok(folder, 'Usage: node scripts/qa/check-gaia.mjs <generated directory>')
const jsonFile = async name => JSON.parse(await readFile(join(folder, name), 'utf8'))
const request = AssetRequestSchema.parse(await jsonFile('request.json'))
assert.equal(request.kind, 'dining-table')
await validateArtifacts(folder, request, true)
const { supportSurfaces, generator } = await jsonFile('manifest.json')
assert.equal(generator.recipe, 'idmarket-gaia')
const glb = await readFile(join(folder, 'model.glb'))
const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'GaiaGeometryCheck',
  beforeRoot() {
    assert.equal(json.meshes.length, 2)
    assert.equal(json.images.length, 3)
    assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView]?.byteLength))
    const pine = json.materials.find(m => m.normalTexture)
    assert.ok(pine.pbrMetallicRoughness.baseColorTexture && pine.pbrMetallicRoughness.metallicRoughnessTexture)
    assert.ok(json.materials.every(m => !m.doubleSided))
    // Node tests geometry only. Decode the embedded images in the WebGL viewer.
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
const bounds = new Box3().setFromObject(scene, true)
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `Expected ${y}, got ${x}`)
close(bounds.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)), 0)
close(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .375, 0)), 0)
const cast = (x, z, from = 1, direction = -1) =>
  new Raycaster(new Vector3(x, from, z), new Vector3(0, direction, 0)).intersectObject(scene)[0]
const [surface] = supportSurfaces
assert.deepEqual(surface.position, [0, .75, 0])
assert.deepEqual(surface.normal, [0, 1, 0])
for (const [x, z] of surface.polygon) {
  // At the two seam endpoints, probe the bearing faces on either side.
  for (const offset of x === 0 ? [-.002, .002] : [x]) close(cast(offset, z).point.y, .75)
}
for (const sign of [-1, 1]) {
  close(cast(sign * .1, 0, .6, 1).point.y, .732)
  close(cast(sign * .48, .3).point.y, .75)
  assert.equal(cast(sign * .48, -.3), undefined)
}
assert.equal(cast(0, 0), undefined)
const feet = [[-.484, .36], [.484, .36], [0, -.476]]
const contacts = new Set()
scene.traverse(node => {
  if (!node.isMesh) return
  const p = node.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld)
    if (v.y > 1e-5) continue
    const leg = feet.findIndex(([x, z]) => Math.hypot(v.x - x, v.z - z) < .016)
    assert.notEqual(leg, -1, 'Unexpected floor contact')
    contacts.add(leg)
  }
})
assert.equal(contacts.size, 3)
for (const [x, z] of feet) close(cast(x, z, -.1, 1).point.y, 0)
console.log(`GAIA verified, ${glb.length} bytes, ${surface.polygon.length} support points, three feet.`)
