/** Validate the actual generated lamp using the same mesh loader as the editor. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'
import { lightRicePaper, riceLampDefaults } from '../../apps/web/src/lib/rice-paper-lamp.ts'

const [directory] = process.argv.slice(2)
assert.ok(directory, 'Usage: node scripts/qa/check-hm-rice-lamp.mjs <generated directory>')
const request = AssetRequestSchema.parse(JSON.parse(await readFile(join(directory, 'request.json'), 'utf8')))
assert.equal(request.kind, 'floor-lamp')
await validateArtifacts(directory, request, true)
const { generator } = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
assert.equal(generator.pleats, 144)
assert.equal(generator.cordLength, 1.6)
assert.equal(generator.socket, 'E14')
const glb = await readFile(join(directory, 'model.glb'))
assert.ok(glb.length < 2_500_000, 'Review the model budget')

const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'RicePaperCheck',
  beforeRoot() {
    assert.equal(json.meshes.length, 5)
    assert.equal(json.materials.length, 5)
    assert.equal(json.images.length, 3)
    assert.ok(json.buffers.every(buffer => !buffer.uri))
    assert.ok(json.images.every(image => !image.uri && json.bufferViews[image.bufferView]?.byteLength > 0))
    assert.ok(json.materials.every(material => !material.doubleSided))
    const paper = json.materials.find(m => m.emissiveTexture)
    assert.ok(paper.normalTexture && paper.pbrMetallicRoughness.baseColorTexture)
    assert.equal(paper.emissiveTexture.texCoord, 1)
    // WebGL verifies actual shading. Node can skip bitmap decoding after checking the maps.
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
// A job can have a user-defined ID. The renderer recognizes this particular article.
assert.equal(scene.userData.t3FloorLamp, 'hm-1277534002')
const bounds = new Box3().setFromObject(scene, true)
assert.ok(bounds.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)) < .00001)
assert.ok(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .607, 0)) < .00001)

const paper = scene.getObjectByName('RicePaper')
const glass = scene.getObjectByName('OpalBulbs')
const cable = scene.getObjectByName('SwitchAndCable')
assert.ok(paper.geometry.attributes.uv && paper.geometry.attributes.uv1)
assert.ok(scene.getObjectByName('BlackSteel') && scene.getObjectByName('Binding'))
function depth(mesh, x, height) {
  const ray = new Raycaster(new Vector3(x, height, 1), new Vector3(0, 0, -1))
  return ray.intersectObject(mesh)[0]?.point.z
}
// Alternate five wide sections with four pinches. Check the physical mesh in metres.
for (const [height, radius] of [
  [.140, .161], [.263, .105], [.369, .158], [.479, .110], [.616, .1845],
  [.759, .1055], [.869, .1585], [.976, .102], [1.110, .144],
]) {
  const actual = depth(paper, 0, height)
  assert.ok(Math.abs(actual - radius) < .002, `Unexpected radius ${actual} m at ${height} m`)
}
const vertical = (x, z) => new Raycaster(new Vector3(x, 1.3, z), new Vector3(0, -1, 0))
assert.equal(vertical(0, 0).intersectObject(paper).length, 0, 'Open collars expected')
assert.deepEqual(generator.exampleBulbHeights, [.213, .612, 1.024])
for (const height of generator.exampleBulbHeights) assert.ok(Math.abs(depth(glass, 0, height) - .022) < .001)
for (let i = 0; i < 3; i++) {
  const angle = Math.PI * (1 + 2 * i) / 3
  const foot = vertical(.1518 * Math.sin(angle), .1518 * Math.cos(angle)).intersectObject(cable)
  assert.ok(Math.abs(foot[0]?.point.y - .0048) < .0001, 'Expected one rubber foot')
}
assert.ok(Math.abs(vertical(0, .135).intersectObject(cable)[0]?.point.y - .0206) < .0001)
const { light } = riceLampDefaults(request)
assert.deepEqual(light.offset, generator.lightOffset)
const cached = paper.material
const release = lightRicePaper(scene, light)
assert.ok(paper.material !== cached && paper.material.emissiveIntensity > 0)
release()
assert.equal(paper.material, cached)
console.log(`H&M HOME 1277534002 passed geometry, texture, floor contact and light checks (${glb.length} bytes).`)
