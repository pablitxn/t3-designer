/** Inspect both exported Twins GLBs, including their overlap in the fitted pose. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const [large, small] = process.argv.slice(2)
assert.ok(large && small, 'Usage: node scripts/qa/check-twins.mjs <large directory> <small directory>')
const close = (x, y) => Math.abs(x - y) < 1e-5
const bounds = mesh => new Box3().setFromObject(mesh, true)
const readJson = async path => JSON.parse(await readFile(path, 'utf8'))

async function inspect(directory, size) {
  const request = AssetRequestSchema.parse(await readJson(join(directory, 'request.json')))
  assert.equal(request.kind, 'nesting-table')
  assert.equal(request.parameters.size, size)
  await validateArtifacts(directory, request, true)
  const manifest = await readJson(join(directory, 'manifest.json'))
  const glb = await readFile(join(directory, 'model.glb'))
  assert.equal(manifest.validation.bytes, glb.length)
  assert.equal(manifest.validation.sha256, createHash('sha256').update(glb).digest('hex'))
  assert.ok(glb.length < 1_500_000)
  const loader = new GLTFLoader()
  loader.register(({ json }) => ({
    name: 'TwinsGeometryCheck',
    beforeRoot() {
      assert.equal(json.meshes.length, 4)
      assert.equal(json.materials.length, 4)
      assert.equal(json.cameras?.length ?? 0, 0)
      assert.equal(json.extensions?.KHR_lights_punctual?.lights?.length ?? 0, 0)
      assert.ok(json.materials.every(m => !m.doubleSided))
      assert.ok(json.buffers.every(b => !b.uri))
      assert.ok(json.nodes.every(n => !n.matrix && !n.translation && !n.rotation && !n.scale && n.camera === undefined))
      assert.equal(json.images.length, 5)
      assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView]?.byteLength > 0))
      assert.equal(json.materials.filter(m => m.pbrMetallicRoughness.baseColorTexture && m.pbrMetallicRoughness.metallicRoughnessTexture).length, 2)
      assert.ok(json.materials.some(m => m.normalTexture))
      // Decode geometry in Node. The browser checks the actual samplers and textures.
      json.materials = json.materials.map(({ name }) => ({ name }))
    },
  }))
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
  assert.deepEqual(scene.children.map(o => o.name).sort(), ['Fasteners', 'Marble', 'Oak', 'Pads'])
  const triangles = scene.children.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
  assert.equal(triangles, manifest.validation.triangles)
  assert.ok(triangles < 8_000)
  const marble = scene.getObjectByName('Marble')
  const wood = scene.getObjectByName('Oak')
  const pads = scene.getObjectByName('Pads')
  const [diameter, height] = request.dimensions
  const slab = bounds(marble)
  assert.ok(bounds(scene).getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)) < 1e-5)
  assert.ok(bounds(scene).getCenter(new Vector3()).distanceTo(new Vector3(0, height / 2, 0)) < 1e-5)
  assert.ok(close(slab.min.y, height - .014) && close(slab.max.y, height))
  assert.ok(close(slab.max.x - slab.min.x, diameter) && close(slab.max.z - slab.min.z, diameter))
  assert.ok(close(bounds(wood).max.y, slab.min.y))
  assert.ok(close(bounds(pads).min.y, 0) && close(bounds(pads).max.y, .002) && close(bounds(wood).min.y, .002))
  assert.ok(marble.geometry.attributes.uv && wood.geometry.attributes.uv)
  const [surface] = manifest.supportSurfaces
  assert.deepEqual(surface.position, [0, height, 0])
  assert.deepEqual(surface.normal, [0, 1, 0])
  assert.equal(surface.polygon.length, 64)
  for (const [x, z] of surface.polygon) {
    assert.ok(close(Math.hypot(x, z), diameter/2 - .003))
    const ray = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0))
    assert.ok(close(ray.intersectObject(marble)[0]?.point.y, height))
    const underside = new Raycaster(new Vector3(x, 0, z), new Vector3(0, 1, 0))
    assert.ok(close(underside.intersectObject(marble)[0]?.point.y, height - .014))
  }
  for (let i = 0; i < 3; i++) {
    const radius = size === 'large' ? .229 : .1865
    const theta = (120*i + (size === 'large' ? 8 : -7)) * Math.PI / 180
    const ray = new Raycaster(new Vector3(radius * Math.cos(theta), -.01, -radius * Math.sin(theta)), new Vector3(0, 1, 0))
    assert.ok(close(ray.intersectObject(pads)[0]?.point.y, 0))
    assert.ok(close(ray.intersectObject(wood)[0]?.point.y, .002))
  }
  console.log(`Twins ${size} passed at ${glb.length} bytes and ${triangles} triangles.`)
  return scene
}

const high = await inspect(large, 'large')
const low = await inspect(small, 'small')
// The photo pose uses 394 mm between centres. The two marble discs overlap
// in plan, with the smaller one entirely outside the high table's frame.
low.position.x = -.394
low.updateMatrixWorld(true)
const lowTop = bounds(low.getObjectByName('Marble'))
const highTop = bounds(high.getObjectByName('Marble'))
assert.ok(close(lowTop.max.x - highTop.min.x, .056))
assert.ok(close(highTop.min.y - lowTop.max.y, .036))
for (const part of high.children.filter(o => o.name !== 'Marble')) {
  assert.ok(bounds(part).min.x > lowTop.max.x, 'Frame extends into the smaller table')
}
console.log('Pair passed at 56 mm overlap and 36 mm clear between slab faces.')
