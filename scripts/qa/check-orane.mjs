/** Measure the exported pendant with the same Three.js transforms as the app. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'
import { fitPendant } from '../../apps/web/src/lib/orane-model.ts'
import { pendantDefaults } from '../../apps/web/src/lib/pendant-light.ts'

const directories = process.argv.slice(2)
assert.ok(directories.length, 'Usage: node scripts/qa/check-orane.mjs <generated directory> ...')
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `Expected ${y} m, got ${x} m`)
const bounds = object => new Box3().setFromObject(object, true)
const size = object => bounds(object).getSize(new Vector3())
const part = (model, name) => model.getObjectByName('Orane' + name)

for (const directory of directories) {
  const jsonFile = async name => JSON.parse(await readFile(join(directory, name), 'utf8'))
  const request = AssetRequestSchema.parse(await jsonFile('request.json'))
  assert.equal(request.kind, 'pendant-light')
  await validateArtifacts(directory, request, true)
  const manifest = await jsonFile('manifest.json')
  const height = request.dimensions[1]
  assert.equal(manifest.generator.sku, '202688')
  assert.equal(manifest.generator.hoops, 4)
  assert.equal(manifest.generator.raffiaBundles, 416)
  assert.ok(manifest.validation.triangles < 60_000)
  assert.ok(manifest.generator.exposedCord <= manifest.generator.availableCord)
  assert.deepEqual(manifest.supportSurfaces, [])
  const glb = await readFile(join(directory, 'model.glb'))
  assert.ok(glb.length < 2_000_000)
  const loader = new GLTFLoader()
  loader.register(({ json }) => ({
    name: 'OraneGeometryCheck',
    beforeRoot() {
      assert.equal(json.meshes.length, 8)
      assert.equal(json.meshes.flatMap(m => m.primitives).length, 9)
      assert.equal(json.materials.length, 6)
      assert.ok(json.buffers.every(b => !b.uri))
      assert.equal(json.images.length, 3)
      assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView].byteLength > 0))
      const amber = json.materials.find(m => m.name === 'AmberGlass')
      assert.equal(amber.alphaMode, 'BLEND')
      assert.ok(!json.extensionsUsed?.includes('KHR_materials_transmission'))
      const straw = json.materials.find(m => m.name === 'OraneRaffia')
      assert.ok(straw.normalTexture && straw.pbrMetallicRoughness.baseColorTexture && straw.pbrMetallicRoughness.metallicRoughnessTexture)
      // The WebGL check decodes embedded pixels. Node validates bindings and geometry.
      delete straw.normalTexture
      delete straw.pbrMetallicRoughness.baseColorTexture
      delete straw.pbrMetallicRoughness.metallicRoughnessTexture
    },
  }))
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
  assert.equal(scene.userData.t3Pendant, 'orane-78')
  close(size(scene).distanceTo(new Vector3(...request.dimensions)), 0)
  close(bounds(scene).getCenter(new Vector3()).distanceTo(new Vector3(0, height / 2, 0)), 0)
  const shade = part(scene, 'Shade')
  close(size(shade).distanceTo(new Vector3(.78, .12, .78)), 0)
  close(size(part(scene, 'Glass')).x, .095)
  close(size(part(scene, 'Socket')).x, .057)
  close(size(part(scene, 'Rose')).x, .12)
  close(bounds(part(scene, 'Glass')).min.y, 0)
  close(size(part(scene, 'Cord')).y, manifest.generator.exposedCord)
  const { position, uv, normal } = shade.geometry.attributes
  const index = shade.geometry.index
  assert.equal(uv.count, position.count)
  for (const attr of [uv, position, normal]) assert.ok(attr.array.every(Number.isFinite))
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    const determinant = (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a))
      - (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a))
    assert.ok(Math.abs(determinant) > 1e-12, 'Collapsed UV triangle')
  }
  // Detect accidental opaque caps and excessively open weave at two radii.
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const openings = [.19, .32].map(radius => {
    let gaps = 0
    for (let i = 0; i < 521; i++) {
      const angle = i * 2 * Math.PI / 521
      ray.ray.origin.set(radius * Math.cos(angle), .3, radius * Math.sin(angle))
      if (!ray.intersectObject(shade).length) gaps++
    }
    assert.ok(gaps > 2 && gaps < 120, 'Review woven openings')
    return gaps
  })
  const light = pendantDefaults(request).light
  assert.deepEqual(light.offset, manifest.generator.lightOffset)
  assert.ok(bounds(part(scene, 'Filaments')).containsPoint(new Vector3(...light.offset)))
  for (const drop of [.3, height, 1]) {
    const model = scene.clone()
    const release = fitPendant(model, height, drop, light)
    model.updateMatrixWorld(true)
    close(bounds(model).max.y, drop)
    close(bounds(part(model, 'Cord')).min.y, .195)
    close(bounds(part(model, 'Cord')).max.y, bounds(part(model, 'Rose')).min.y)
    close(size(part(model, 'Shade')).distanceTo(size(shade)), 0)
    close(size(part(model, 'Glass')).distanceTo(size(part(scene, 'Glass'))), 0)
    assert.ok(part(model, 'Filaments').material.emissiveIntensity > 0)
    assert.equal(part(model, 'Glass').material.depthWrite, false)
    release()
    close(size(model).y, height)
    assert.equal(part(model, 'Glass').material, part(scene, 'Glass').material)
  }
  console.log({ height, openings, samplesPerRadius: 521, triangles: manifest.validation.triangles, bytes: glb.length })
}
