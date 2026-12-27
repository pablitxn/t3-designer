/** Verify one or more complete Couchie exports, including the actual seating surfaces. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const directories = process.argv.slice(2)
assert.ok(directories.length, 'Usage: node scripts/qa/check-couchie.mjs <generated directory> ...')

for (const directory of directories) {
  const request = AssetRequestSchema.parse(JSON.parse(await readFile(join(directory, 'request.json'), 'utf8')))
  assert.equal(request.kind, 'modular-sofa')
  await validateArtifacts(directory, request, true)
  const { mode } = request.parameters
  const seated = mode === 'sofa' || mode === 'lounge'
  const open = mode === 'lounge' || mode === 'double'
  const glb = await readFile(join(directory, 'model.glb'))
  assert.ok(glb.length < 2_000_000, 'Check the mobile asset budget')
  const loader = new GLTFLoader()
  loader.register(({ json }) => ({
    name: 'CouchieGeometryCheck',
    beforeRoot() {
      assert.equal(json.meshes.length, seated ? 2 : 1)
      assert.equal(json.materials.length, seated ? 2 : 1)
      assert.ok(json.buffers.every(buffer => !buffer.uri))
      assert.equal(json.images.length, 4)
      assert.ok(json.images.every(image => !image.uri && json.bufferViews[image.bufferView]?.byteLength > 0))
      const cloth = json.materials.find(material => material.normalTexture)
      assert.ok(cloth.pbrMetallicRoughness.baseColorTexture && cloth.pbrMetallicRoughness.metallicRoughnessTexture)
      assert.equal(cloth.occlusionTexture.texCoord, 1)
      assert.ok(json.materials.every(material => !material.doubleSided))
      // Inspect maps before bypassing image decoding in Node. Check shading in WebGL.
      json.materials = json.materials.map(({ name }) => ({ name }))
    },
  }))
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
  const bounds = new Box3().setFromObject(scene, true)
  assert.ok(bounds.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)) < .00001)
  assert.ok(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, request.dimensions[1] / 2, 0)) < .00001)

  const pads = scene.getObjectByName('Upholstery')
  const rails = scene.getObjectByName('Retainers')
  assert.equal(Boolean(rails), seated)
  assert.ok(pads.geometry.attributes.uv && pads.geometry.attributes.uv1)
  function surface(mesh, x, z, height) {
    const ray = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0))
    const top = ray.intersectObject(mesh)[0]?.point.y
    assert.ok(Math.abs(top - height) < .022, `${mode} at (${x}, ${z}) expected ${height} m, got ${top}`)
  }
  for (const sign of [-1, 1]) {
    surface(pads, .24 * sign, .25, open ? .18 : .36)
    if (mode === 'sofa') {
      surface(pads, .28 * sign, -.33, .72)
      surface(pads, .8 * sign, .24, .72)
      surface(rails, sign * .992, 0, .45)
    } else if (mode === 'lounge') {
      surface(pads, .78 * sign, -.28 * sign, .54)
      surface(pads, .25 * sign, -.8 * sign, .54)
      surface(pads, .78 * sign, .28 * sign, .18)
    } else {
      surface(pads, .73 * sign, -.35, open ? .18 : .36)
    }
  }
  if (mode === 'lounge') {
    surface(rails, .992, -.5, .45)
    surface(rails, -.5, .992, .45)
  }
  console.log(`Couchie ${mode} passed geometry, pose and texture checks (${glb.length} bytes).`)
}
