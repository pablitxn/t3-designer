import assert from 'node:assert/strict'
import test from 'node:test'
import { ShapeGeometry } from 'three'
import { backlitMirrorParts, mirrorCentre, mirrorOutline, mirrorSegments, mirrorWash } from '../../../apps/web/src/components/visit/backlit-mirror.ts'

test('the asymmetric reflection fits the bevel and stays above the tap on different vanity spans', () => {
  for (const width of [.99, 1.21, 1.45]) {
    const pane = new ShapeGeometry(mirrorOutline(width, 1), mirrorSegments).translate(0, mirrorCentre(1), 0)
    const points = pane.getAttribute('position')
    const indices = Array.from({ length: points.count }, (_, i) => i).sort((a, b) => points.getY(a) - points.getY(b))
    assert.ok(points.getX(indices[0]) < -.05 && points.getX(indices.at(-1)!) > .05)
    pane.computeBoundingBox()
    const [glass, mount] = backlitMirrorParts([width, 1, .035]).finish()
    const bounds = glass.geometry.boundingBox!
    assert.ok(bounds.min.x > -width / 2 && bounds.max.x < width / 2)
    assert.ok(.925 + bounds.min.y > 1.019 + .08 && bounds.max.y < 1)
    assert.ok(Math.abs(bounds.max.z - .0175) < 1e-6)
    assert.ok(Math.abs(mount.geometry.boundingBox!.max.z - bounds.min.z) < 1e-6)
    for (const end of ['min', 'max'] as const) {
      for (const axis of ['x', 'y'] as const) {
        const bevel = Math.abs(pane.boundingBox![end][axis] - bounds[end][axis])
        assert.ok(bevel > .001 && bevel < .002)
      }
    }
    pane.dispose()
    glass.geometry.dispose()
    mount.geometry.dispose()
  }
})

test('the LED spill faces the room and fades to zero before the tile ends', () => {
  const width = 1.21, wash = mirrorWash(width, 1)
  wash.computeVertexNormals()
  const { position, normal, color } = wash.attributes
  const steps = position.count / (mirrorSegments * 4)
  for (let i = 0; i < position.count; i++) {
    assert.ok(normal.getZ(i) > .999 && position.getZ(i) < 0)
    assert.ok(Math.abs(position.getX(i)) < width / 2)
    if (i % steps === 0) assert.equal(color.getW(i), 1)
    else assert.ok(color.getW(i) <= color.getW(i - 1))
    if ((i + 1) % steps === 0) assert.equal(color.getW(i), 0)
  }
  wash.dispose()
})
