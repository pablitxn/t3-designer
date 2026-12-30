import assert from 'node:assert/strict'
import test from 'node:test'
import { checkImage, configDigest } from '../../../scripts/ci/check-image.ts'

const hex = 'a'.repeat(64)
const image = 'sha256:' + hex
const inventory = { bomFormat: 'CycloneDX', components: [{}],
  metadata: { component: { properties: [{ name: 'aquasecurity:trivy:ImageID', value: image }] } } }
const scan = (severity: string, version?: string) => ({
  ArtifactType: 'container_image', Metadata: { ImageID: image },
  Results: [{ Class: 'os-pkgs', Packages: [{}], Vulnerabilities: [{ Severity: severity, FixedVersion: version }] }],
})

test('runtime reports must identify the only image in the immutable Docker export', () => {
  for (const Config of [hex + '.json', 'blobs/sha256/' + hex]) assert.equal(configDigest([{ Config }]), image)
  for (const manifest of [[], [{ Config: 'latest' }], [{ Config: hex + '.json' }, { Config: hex + '.json' }]]) {
    assert.throws(() => configDigest(manifest))
  }
  assert.throws(() => checkImage(scan('LOW'), inventory, image.replace('aa', 'bb')), /match/)
  assert.throws(() => checkImage(scan('LOW'), { ...inventory, metadata: {} }, image), /SBOM/)
  assert.throws(() => checkImage(scan('LOW'), { ...inventory, metadata: {
    component: { properties: [{ name: 'aquasecurity:trivy:ImageID', value: image.replace('aa', 'bb') }] },
  } }, image), /SBOM/)
  assert.throws(() => checkImage(scan('LOW'), inventory, image, 'api'), /Missing API inventory/)
  assert.throws(() => checkImage({ ...scan('LOW'), Metadata: { ImageID: image, OS: { EOSL: true } } }, inventory, image), /out of support/)
  assert.throws(() => checkImage(scan('LOW'), { ...inventory, components: [] }, image), /inventory/)
  assert.throws(() => checkImage({ ...scan('LOW'), Results: [] }, inventory, image), /inventory/)
})

test('runtime gate blocks critical and high findings even when no fix has been published', () => {
  assert.throws(() => checkImage(scan('CRITICAL'), inventory, image), /1 critical/)
  assert.throws(() => checkImage(scan('HIGH', '1.2.3'), inventory, image), /1 high/)
  assert.throws(() => checkImage(scan('HIGH'), inventory, image), /1 high/)
  assert.deepEqual(checkImage(scan('MEDIUM'), inventory, image), { components: 1, findings: 1, fixable: 0 })
  assert.equal(checkImage(scan('LOW', '1.2.3'), inventory, image).fixable, 1)
})
