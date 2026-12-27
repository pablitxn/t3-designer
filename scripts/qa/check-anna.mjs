/** Check an exported ANNA in metres using the same glTF loader as the editor. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector2, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const folder = process.argv[2]
assert.ok(folder, 'Usage: node scripts/qa/check-anna.mjs <generated directory>')
const jsonFile = async name => JSON.parse(await readFile(join(folder, name), 'utf8'))
const job = AssetRequestSchema.parse(await jsonFile('request.json'))
assert.equal(job.kind, 'dining-chair')
assert.equal(job.parameters.sku, '516394-005')
await validateArtifacts(folder, job, true)
const { generator, supportSurfaces, validation } = await jsonFile('manifest.json')
assert.equal(generator.recipe, 'sostrene-grene-anna')
assert.equal(generator.sku, job.parameters.sku)
assert.equal(generator.seatDepth, .47)
assert.equal(generator.seatHeight, .48)
assert.deepEqual(supportSurfaces, [])
assert.ok(validation.triangles < 35000)
const glb = await readFile(join(folder, 'model.glb'))
assert.ok(glb.length < 3000000)
const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'AnnaGeometryCheck',
  beforeRoot() {
    assert.equal(json.meshes.length, 3)
    assert.ok(json.meshes.every(m => m.primitives.length === 1))
    assert.ok(!json.cameras && !json.extensions?.KHR_lights_punctual)
    assert.ok(json.buffers.every(b => !b.uri))
    assert.equal(json.images.length, 7)
    assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView]?.byteLength))
    assert.ok(json.materials.every(m => !m.doubleSided))
    const textured = json.materials.filter(m => m.normalTexture)
    assert.equal(textured.length, 2)
    assert.ok(textured.every(m => m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture))
    const cloth = textured.find(m => m.extensions?.KHR_materials_sheen)
    assert.ok(cloth.extensions.KHR_materials_sheen.sheenColorFactor[1] > 0)
    assert.equal(cloth.occlusionTexture.texCoord, 1)
    // Browser checks decode the maps. Node only needs their bindings and the geometry.
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
scene.updateMatrixWorld(true)
const bounds = new Box3().setFromObject(scene, true)
const near = (x, y, tolerance = 1e-5) => assert.ok(Math.abs(x - y) < tolerance, 'Expected ' + y + ', got ' + x)
near(bounds.getSize(new Vector3()).distanceTo(new Vector3(...job.dimensions)), 0)
near(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .405, 0)), 0)
const ray = (point, direction) => new Raycaster(new Vector3(...point), new Vector3(...direction)).intersectObject(scene, true)[0]
const top = (x, z) => ray([x, 1, z], [0, -1, 0])?.point.y
near(top(0, 0), generator.seatHeight, .001)
const back = ray([0, generator.seatHeight, -.04], [0, 0, -1])
near(bounds.max.z - back.point.z, generator.seatDepth, .001)
near(top(0, -.265), bounds.max.y, .001)
assert.ok(top(0, .22) > .46)
assert.equal(ray([0, .18, 0], [0, 1, 0]).object.name, 'AnnaTrim')
for (const sign of [-1, 1]) {
  const x = .25 * sign
  assert.ok(top(x, 0) > .69 && top(x, .08) > .59 && top(x, .08) < top(x, 0))
  assert.equal(top(x, .2), undefined)
}

const feet = [[-.199, .227], [.199, .227], [-.206, -.207], [.206, -.207]]
const contacts = new Set()
scene.traverse(node => {
  if (!node.isMesh) return
  const { index, attributes: { position, uv, uv1, color } } = node.geometry
  if (node.name === 'AnnaVelvet') {
    assert.ok(uv && uv1 && color)
    // The exported first colour layer must carry the varying nap of the velvet.
    const pile = Array.from({ length: color.count }, (_, i) => color.getX(i))
    assert.ok(Math.min(...pile) < .5 && Math.max(...pile) > .95)
  }
  if (uv) {
    const coord = i => new Vector2().fromBufferAttribute(uv, index.getX(i))
    for (let i = 0; i < index.count; i += 3) {
      const a = coord(i)
      const area = coord(i + 1).sub(a).cross(coord(i + 2).sub(a))
      assert.ok(Math.abs(area) > 1e-10, 'Collapsed UV triangle on ' + node.name)
    }
  }
  for (let i = 0; i < position.count; i++) {
    const v = new Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
    if (v.y > 1e-5) continue
    assert.equal(node.name, 'AnnaTrim')
    const leg = feet.findIndex(([x, z]) => Math.hypot(v.x - x, v.z - z) < .006)
    assert.notEqual(leg, -1, 'Unexpected floor contact')
    contacts.add(leg)
  }
})
assert.equal(contacts.size, 4)
for (const [x, z] of feet) near(ray([x, -.1, z], [0, 1, 0]).point.y, 0)
console.log('ANNA verified,', glb.length, 'bytes,', validation.triangles, 'triangles, three draws, four level glides.')
