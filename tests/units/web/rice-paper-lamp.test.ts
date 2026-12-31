import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { AssetRequestSchema } from '@t3-designer/asset-schema'
import { ProjectSnapshotSchema } from '@t3-designer/scene-schema'
import { Group, Mesh, MeshStandardMaterial, ShaderLib, Texture, type WebGLRenderer } from 'three'
import { addFixture, setFixtureLight } from '../../../apps/web/src/editor/model.ts'
import { kelvinColor } from '../../../apps/web/src/lib/design-lighting.ts'
import { lightRicePaper } from '../../../apps/web/src/lib/rice-paper-shade.ts'
import { isRiceLamp, riceLampDefaults } from '../../../apps/web/src/lib/rice-paper-lamp.ts'
import { walkLighting } from '../../../apps/web/src/walkthrough/fixture-lights.ts'

const lamp = AssetRequestSchema.parse(JSON.parse(readFileSync(
  new URL('../../../scripts/blender/fixtures/hm-rice-lamp-job.json', import.meta.url), 'utf8',
)))
const defaults = riceLampDefaults(lamp)!

test('only the H&M HOME article receives a warm movable source when attached', () => {
  assert.equal(riceLampDefaults(), undefined)
  assert.equal(riceLampDefaults({ ...lamp, kind: 'table' }), undefined)
  assert.equal(riceLampDefaults({ ...lamp, source: { ...lamp.source, url: 'https://example.com' } }), undefined)
  assert.ok(defaults.evidence.includes(lamp.source.url!))
  assert.deepEqual(defaults.light.offset, [0, .612, 0])
  assert.equal(defaults.light.kelvin, 2700)
  assert.ok(defaults.light.enabled && defaults.light.lumens > 0)
  const scene = ProjectSnapshotSchema.parse(JSON.parse(readFileSync(
    new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8',
  )))
  scene.project.id = '28c4abf5-561b-4899-b811-820b81efbd40'
  const id = 'bbc4615a-f97c-45fb-9a7c-59d9f57b97c5'
  const asset = {
    id, label: 'Reading light', url: `/api/projects/${scene.project.id}/assets/${id}/files/model.glb`,
    repoPath: `private/${id}/model.glb`, dimensions: lamp.dimensions, mobility: 'movable' as const,
    dimensionalStatus: 'estimated' as const, ...defaults,
  }
  assert.ok(isRiceLamp(asset))
  assert.equal(isRiceLamp({ ...asset, url: '/models/demo.glb' }), false)
  assert.equal(isRiceLamp({ ...asset, dimensions: [.369, 1, .369] }), false)
  assert.equal(isRiceLamp({ ...asset, evidence: defaults.evidence + '.other' }), false)
  const placed = addFixture({ ...scene, assets: [...scene.assets, asset] }, asset.id, 'new-lamp', 'living')
  assert.deepEqual(placed.fixtures.at(-1)?.light, defaults.light)
  assert.notEqual(placed.fixtures.at(-1)?.light, defaults.light)
  const sources = walkLighting(placed, undefined, true, new Map(), new Map()).sources.get(undefined)
  assert.equal(sources?.find(source => source.id === 'new-lamp')?.diffused, true)
  assert.ok(sources?.every(source => source.fixture || !source.diffused))
  const off = setFixtureLight(placed, 'new-lamp', { ...defaults.light, enabled: false })
  assert.equal(ProjectSnapshotSchema.parse(off).fixtures.at(-1)?.light?.enabled, false)
  assert.equal(asset.light.enabled, true)
})

function sample() {
  const model = new Group()
  const paper = new Mesh(undefined, new MeshStandardMaterial({ emissiveMap: new Texture() }))
  const glass = new Mesh(undefined, new MeshStandardMaterial())
  const steel = new Mesh(undefined, new MeshStandardMaterial())
  paper.name = 'RicePaper'
  glass.name = 'OpalBulbs'
  steel.name = 'BlackSteel'
  paper.castShadow = glass.castShadow = steel.castShadow = true
  model.add(paper, glass, steel)
  return { model, paper, glass, steel }
}

test('lamp lighting is per instance, keeps the diffusion map and releases temporary materials', () => {
  const { model, paper, glass, steel } = sample()
  const originals = [paper.material, glass.material, steel.material]
  assert.equal(lightRicePaper(model, defaults.light), undefined)
  assert.equal(paper.material, originals[0])
  model.userData.t3FloorLamp = 'hm-1277534002'
  const otherInstance = paper.clone()
  const release = lightRicePaper(model, defaults.light)!
  assert.notEqual(paper.material, originals[0])
  assert.equal(paper.material.emissiveMap, originals[0].emissiveMap)
  assert.equal('#' + paper.material.emissive.getHexString(), kelvinColor(2700))
  assert.ok(glass.material.emissiveIntensity > paper.material.emissiveIntensity && paper.material.emissiveIntensity > 0)
  assert.equal(paper.castShadow, false)
  assert.equal(glass.castShadow, false)
  assert.equal(steel.castShadow, false)
  assert.equal(steel.material, originals[2])
  assert.equal(otherInstance.material, originals[0])
  assert.equal(otherInstance.material.emissive.getHex(), 0)
  let disposed = 0
  for (const mesh of [paper, glass]) mesh.material.addEventListener('dispose', () => disposed++)
  release()
  assert.equal(disposed, 2)
  assert.equal(paper.material, originals[0])
  assert.equal(glass.material, originals[1])
  assert.ok(paper.castShadow && glass.castShadow && steel.castShadow)
})

test('global disable, zero power and per-lamp switch all darken the shade and restore shadows', () => {
  const { model, paper, glass } = sample()
  model.userData.t3FloorLamp = 'hm-1277534002'
  for (const source of [undefined, { ...defaults.light, enabled: false }, { ...defaults.light, lumens: 0 }]) {
    const release = lightRicePaper(model, source)!
    assert.equal(paper.material.emissiveIntensity, 0)
    assert.equal(glass.material.emissiveIntensity, 0)
    assert.ok(paper.castShadow && glass.castShadow)
    release()
  }
  const release = lightRicePaper(model, { ...defaults.light, lumens: defaults.light.lumens / 4, kelvin: 5100 })!
  assert.equal('#' + paper.material.emissive.getHexString(), kelvinColor(5100))
  const dim = paper.material.emissiveIntensity
  release()
  const restore = lightRicePaper(model, defaults.light)!
  assert.ok(dim > 0 && dim < paper.material.emissiveIntensity)
  restore()
})

test('only the shade filters its own point source from the current Three.js light loop', () => {
  const { model, paper, glass } = sample()
  model.userData.t3FloorLamp = 'hm-1277534002'
  const release = lightRicePaper(model, defaults.light)!
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  paper.material.onBeforeCompile(shader, {} as WebGLRenderer)
  assert.deepEqual(shader.uniforms.lampOffset.value.toArray(), defaults.light.offset)
  assert.match(shader.vertexShader, /vLampPosition = \(modelViewMatrix \* vec4\(lampOffset/)
  assert.match(shader.fragmentShader, /getPointLightInfo[\s\S]+distance\(pointLight.position, vLampPosition\)/)
  assert.match(shader.fragmentShader, /RE_Direct\(/)
  assert.equal(glass.material.onBeforeCompile, MeshStandardMaterial.prototype.onBeforeCompile)
  release()
  assert.equal(paper.material.onBeforeCompile, MeshStandardMaterial.prototype.onBeforeCompile)
})
