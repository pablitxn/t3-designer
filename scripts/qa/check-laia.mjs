/** Check both Laia exports against the wall mounting and reflection contracts. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const [vertical, horizontal] = process.argv.slice(2)
assert.ok(vertical && horizontal, 'Usage: node scripts/qa/check-laia.mjs <vertical> <horizontal>')
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `Expected ${y} m, got ${x} m`)

async function load(directory, orientation) {
  const request = AssetRequestSchema.parse(JSON.parse(await readFile(join(directory, 'request.json'), 'utf8')))
  assert.equal(request.kind, 'wall-mirror')
  assert.equal(request.parameters.orientation, orientation)
  await validateArtifacts(directory, request, true)
  const buffer = await readFile(join(directory, 'model.glb'))
  const loader = new GLTFLoader()
  loader.register(({ json }) => ({
    name: 'LaiaGeometryCheck',
    beforeRoot() {
      assert.ok(json.buffers.every(b => !b.uri))
      assert.equal(json.images.length, 3)
      assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView].byteLength > 0))
      const wrap = json.materials.find(m => m.normalTexture)
      assert.ok(wrap.pbrMetallicRoughness.baseColorTexture && wrap.pbrMetallicRoughness.metallicRoughnessTexture)
      assert.ok(json.materials.every(m => !m.doubleSided))
      // Decode embedded textures in WebGL. Node checks only their bindings.
      for (const mat of json.materials) {
        delete mat.normalTexture
        delete mat.pbrMetallicRoughness.baseColorTexture
        delete mat.pbrMetallicRoughness.metallicRoughnessTexture
      }
    },
  }))
  const { scene } = await loader.parseAsync(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length), '')
  assert.equal(scene.userData.t3Mirror, 'laia')
  const [width, height, depth] = request.dimensions
  const bounds = new Box3().setFromObject(scene, true)
  close(bounds.getSize(new Vector3()).distanceTo(new Vector3(width, height, depth)), 0)
  close(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, height / 2, 0)), 0)
  const pane = scene.getObjectByName('LaiaGlass')
  assert.ok(pane.material.metalness > .95 && pane.material.roughness < .05)
  const { position, normal } = pane.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    close(position.getZ(i), -.0097)
    close(normal.getZ(i), 1)
  }
  const extent = name => new Box3().setFromObject(scene.getObjectByName(name), true)
  const board = extent('LaiaBack'), glass = extent('LaiaEdge')
  close(board.max.z - board.min.z, .003)
  close(glass.max.z - glass.min.z, .0033)
  close(board.max.z, glass.min.z)
  close(glass.max.z, position.getZ(0))
  assert.ok(extent('LaiaHangers').min.z < board.min.z)
  assert.ok(scene.getObjectByName('LaiaRim').geometry.attributes.uv)
  console.log(`Laia ${orientation} verified (${buffer.length} bytes).`)
  return scene
}

const upright = await load(vertical, 'vertical')
const across = await load(horizontal, 'horizontal')
for (const name of ['LaiaRim', 'LaiaGlass', 'LaiaBack', 'LaiaEdge', 'LaiaHangers']) {
  // Compare point sets independently of triangulation and vertex order.
  const source = upright.getObjectByName(name).geometry.attributes.position
  const target = across.getObjectByName(name).geometry.attributes.position
  const points = Array.from({ length: target.count }, (_, i) => new Vector3().fromBufferAttribute(target, i))
  for (let i = 0; i < source.count; i++) {
    const p = new Vector3(source.getY(i) - .57, .29 - source.getX(i), source.getZ(i))
    assert.ok(points.some(q => q.distanceToSquared(p) < 1e-10), name + ' moved relative to the centre')
  }
}
