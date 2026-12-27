/** Check the geometry of one portable Kana, shared by four apartment fixtures. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const folder = process.argv[2]
assert.ok(folder, 'Usage: node scripts/qa/check-kana.mjs <generated directory>')
const jsonFile = async name => JSON.parse(await readFile(join(folder, name), 'utf8'))
const request = AssetRequestSchema.parse(await jsonFile('request.json'))
assert.equal(request.kind, 'dining-chair')
assert.equal(request.parameters.sku, '219117-616528')
await validateArtifacts(folder, request, true)
const { generator, supportSurfaces } = await jsonFile('manifest.json')
assert.equal(generator.recipe, 'sklum-kana')
assert.equal(generator.packSize, 4)
assert.deepEqual(supportSurfaces, [])

const glb = await readFile(join(folder, 'model.glb'))
const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'KanaGeometryCheck',
  beforeRoot() {
    assert.equal(json.meshes.length, 3)
    assert.equal(json.images.length, 4)
    assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView]?.byteLength))
    assert.ok(json.materials.every(m => !m.doubleSided))
    const velvet = json.materials.find(m => m.extensions?.KHR_materials_sheen)
    assert.ok(velvet?.normalTexture && velvet.pbrMetallicRoughness.baseColorTexture && velvet.pbrMetallicRoughness.metallicRoughnessTexture)
    const print = json.materials.find(m => m.name.includes('steel'))
    assert.ok(print.pbrMetallicRoughness.baseColorTexture)
    // WebGL verifies texture decoding separately.
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
const bounds = new Box3().setFromObject(scene, true)
const close = (x, y, tolerance = 1e-5) => assert.ok(Math.abs(x-y) < tolerance, `Expected ${y}, got ${x}`)
close(bounds.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)), 0)
close(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .395, 0)), 0)
function hit(origin, direction) {
  return new Raycaster(new Vector3(...origin), new Vector3(...direction)).intersectObject(scene)[0]
}
const seat = hit([0, 1, .125], [0, -1, 0])
close(seat.point.y, .46, .001)
assert.ok(seat.face.normal.y > .98)
// The back should lean away from the sitter and curve around both sides.
const shell = (x, y) => hit([x, y, .5], [0, 0, -1]).point.z
assert.ok(shell(0, .7) < shell(0, .5) - .025)
for (const sign of [-1, 1]) {
  assert.ok(shell(sign*.18, .56) > shell(0, .56) + .05)
  for (const [x, z] of [[.181, .2], [.172, -.223]]) {
    const sole = hit([x*sign, -.01, z], [0, 1, 0])
    close(sole.point.y, 0)
    assert.ok(sole.object.material.name.includes('glides'))
    const leg = hit([x*sign, .002, z], [0, 1, 0])
    assert.ok(leg.point.y < .006 && leg.object.material.name.includes('steel'))
  }
}
console.log(`Kana verified, ${glb.length} bytes, four floor contacts, 46 cm seat and curved back.`)
