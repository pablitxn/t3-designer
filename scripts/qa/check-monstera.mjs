/** Check the exported C-MONSTERA through the same glTF loader as the viewer. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { Box3, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { validateArtifacts } from '../../apps/api/src/worker.ts'

const directory = process.argv[2]
assert.ok(directory, 'Usage: node scripts/qa/check-monstera.mjs <generated directory>')
const jsonFile = async name => JSON.parse(await readFile(join(directory, name), 'utf8'))
const request = AssetRequestSchema.parse(await jsonFile('request.json'))
const manifest = await jsonFile('manifest.json')
assert.equal(request.kind, 'rug')
assert.equal(manifest.generator.sku, 'C-MONSTERA')
assert.deepEqual(manifest.supportSurfaces, [])
await validateArtifacts(directory, request, true)
const glb = await readFile(join(directory, 'model.glb'))
assert.ok(glb.length < 3_000_000)
assert.equal(createHash('sha256').update(glb).digest('hex'), manifest.validation.sha256)
const loader = new GLTFLoader()
loader.register(({ json }) => ({
  name: 'MonsteraCheck',
  beforeRoot() {
    assert.equal(json.meshes.length, 1)
    assert.equal(json.meshes[0].primitives.length, 3)
    assert.equal(json.materials.length, 3)
    assert.equal(json.images.length, 7)
    assert.ok(json.nodes.every(n => !n.camera && !n.matrix && !n.scale && !n.rotation && !n.translation))
    assert.ok(json.buffers.every(b => !b.uri))
    assert.ok(json.images.every(i => !i.uri && json.bufferViews[i.bufferView]?.byteLength > 0))
    assert.ok(json.materials.every(m => !m.doubleSided && (!m.alphaMode || m.alphaMode === 'OPAQUE')
      && m.normalTexture && m.pbrMetallicRoughness.baseColorTexture))
    const pile = json.materials.find(m => m.name.includes('Emerald'))
    assert.equal(pile.normalTexture.texCoord, 1)
    assert.equal(pile.pbrMetallicRoughness.metallicRoughnessTexture.texCoord, 1)
    // Keep material names and front faces for ray casts without DOM image APIs.
    json.materials = json.materials.map(({ name }) => ({ name }))
  },
}))
const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')
assert.ok(scene.getObjectByName('MonsteraLeaf'), 'The walkthrough needs the named leaf group')
const bounds = new Box3().setFromObject(scene, true)
assert.ok(bounds.getSize(new Vector3()).distanceTo(new Vector3(...request.dimensions)) < 1e-6)
assert.ok(bounds.getCenter(new Vector3()).distanceTo(new Vector3(0, .0075, 0)) < 1e-6)

// Weld only identical positions across material and UV splits. Every directed
// edge must have a unique return, including the lip of each canvas recess.
const points = new Map(), edges = new Set()
let triangles = 0
// The walkthrough curls local +Z past 435 mm around a 125 mm radius.
// Check the maximum chord deviation on the backing as well as the pile.
function curled(y, z) {
  if (z <= .435) return [y, z]
  const angle = 8 * (z - .435), radius = .125 - y
  return [.125 - radius * Math.cos(angle), .435 + radius * Math.sin(angle)]
}
let maxBendError = 0
scene.traverse(node => {
  if (!node.isMesh) return
  const { index, attributes: { position, uv, uv1, normal } } = node.geometry
  assert.ok(uv && normal && index && (!node.material.name.includes('Emerald') || uv1))
  const ids = Array.from({ length: position.count }, (_, i) => {
    const xyz = new Vector3().fromBufferAttribute(position, i).toArray()
    assert.ok([...xyz, uv.getX(i), uv.getY(i)].every(Number.isFinite))
    assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal, i).length() - 1) < .001)
    const key = xyz.join(',')
    if (!points.has(key)) points.set(key, points.size)
    return points.get(key)
  })
  for (let i = 0; i < index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const start = index.getX(i+k), end = index.getX(i+(k+1)%3)
      const a = ids[start], b = ids[end]
      assert.notEqual(a, b)
      const edge = a+','+b
      assert.ok(!edges.has(edge), 'Duplicate or inverted face')
      edges.add(edge)
      const z0 = position.getZ(start), z1 = position.getZ(end)
      if (Math.max(z0, z1) > .435) {
        const y0 = position.getY(start), y1 = position.getY(end)
        const [ay, az] = curled(y0, z0), [by, bz] = curled(y1, z1)
        const [my, mz] = curled((y0+y1)/2, (z0+z1)/2)
        maxBendError = Math.max(maxBendError, Math.hypot((ay+by)/2-my, (az+bz)/2-mz))
      }
    }
    triangles++
  }
})
for (const edge of edges) assert.ok(edges.has(edge.split(',').reverse().join(',')), 'Open seam')
assert.equal(points.size - edges.size / 2 + triangles, 2)
assert.equal(triangles, manifest.validation.triangles)
assert.ok(triangles < 25_000)
assert.ok(maxBendError < .0006, 'The underside cuts through the canvas when the tip curls')

// Samples in the horizontal reference image, normalized to the published
// aspect ratio. Rays must meet cloth below the pile in every pale opening.
function sample(u, v, underside = false) {
  const x = (v - 879.5) * 1.2 / 755, z = (660 - u) * 1.6 / 1144
  const ray = new Raycaster(new Vector3(x, underside ? -1 : 1, z), new Vector3(0, underside ? 1 : -1, 0))
  return ray.intersectObject(scene, true)[0]
}
for (const [u, v] of [[506, 679], [862, 642], [803, 1040], [471, 1026], [337, 752], [642, 1054]]) {
  const hit = sample(u, v)
  assert.match(hit?.object.material.name, /canvas/i)
  assert.ok(Math.abs(hit.point.y - .0024) < 1e-6)
  assert.match(sample(u, v, true)?.object.material.name, /reverse/i)
}
for (const [u, v] of [[138, 903], [507, 827], [735, 870], [915, 912], [1154, 850]]) {
  const hit = sample(u, v)
  assert.match(hit?.object.material.name, /emerald/i)
  assert.ok(hit.point.y > .013 && hit.point.y < .01501)
  assert.ok(Math.abs(sample(u, v, true).point.y) < 1e-6)
}
for (const p of [[100, 550], [1140, 800], [1127, 893], [1190, 1170]]) assert.equal(sample(...p), undefined)
console.log('Monstera Leaf passed.', { triangles, bytes: glb.length, closedVertices: points.size, canvasRecesses: 6, maxBendError })
