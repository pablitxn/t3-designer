import assert from 'node:assert/strict'
import test from 'node:test'
import { Color } from 'three'
import { polygonArea } from '@t3-designer/geometry'
import { neighborGeometry } from '../src/components/neighbor-geometry.ts'
import { neighborFinish, roofGeometry } from '../src/components/site-geometry.ts'
import { SITE_BUILDINGS, type SitePoint } from '../src/data/building-site.ts'

test('all site roofs have finite geometry and matching material attributes', () => {
  for (const building of SITE_BUILDINGS) {
    const roof = roofGeometry(building)
    const positions = roof.getAttribute('position')
    assert.ok(positions.count > 0, building.id)
    assert.equal(positions.count % 3, 0)
    for (const name of ['position', 'normal', building.isTarget ? 'uv' : 'color']) {
      const attribute = roof.getAttribute(name)
      assert.equal(attribute.count, positions.count, building.id)
      assert.ok(attribute.array.every(Number.isFinite), building.id)
    }
    roof.computeBoundingBox()
    assert.ok(Math.abs(roof.boundingBox!.min.y - building.height) < 1e-5, building.id)
    assert.ok(roof.boundingBox!.max.y <= building.height + 5.00001, building.id)
    roof.dispose()
  }
})

test('neighboring gables continue the plaster up to the ridge without recoloring the slopes', () => {
  const building = SITE_BUILDINGS.find(item => !item.isTarget && item.roofHeight > 1)!
  const finish = neighborFinish(building)
  const roof = roofGeometry(building)
  const rgb = roof.getAttribute('color')
  const color = (index: number) => new Color(rgb.getX(index), rgb.getY(index), rgb.getZ(index)).getHexString()
  assert.equal(color(0), finish.slate.slice(1))
  assert.equal(color(rgb.count - 1), finish.plaster.slice(1))
  roof.dispose()
})

test('gable normals point outwards for both footprint windings', () => {
  const ring: SitePoint[] = [[-6, -3], [6, -3], [6, 3], [-6, 3]]
  for (const footprint of [ring, [...ring].reverse()]) {
    const roof = roofGeometry({ ...SITE_BUILDINGS[0], footprint, holes: [], roofHeight: 2, roofRidgeAzimuthDeg: 90 })
    const points = roof.getAttribute('position'), normals = roof.getAttribute('normal')
    const ends = new Set<number>()
    for (let i = 0; i < points.count; i++) {
      if (Math.abs(normals.getX(i)) < .99) continue
      assert.ok(points.getX(i) * normals.getX(i) > 0)
      ends.add(Math.sign(points.getX(i)))
    }
    assert.equal(ends.size, 2)
    roof.dispose()
  }
})

test('visible neighbor roof batches cover each footprint once, leaving the target and courtyards clear', () => {
  for (const building of SITE_BUILDINGS) {
    const batches = neighborGeometry([building], true)
    if (building.isTarget) {
      for (const mesh of Object.values(batches)) assert.equal(mesh.getAttribute('position').count, 0)
    } else {
      let area = 0
      for (const roof of [batches.slate, batches.zinc]) {
        const points = roof.getAttribute('position')
        for (let i = 0; i < points.count; i += 3) {
          area += polygonArea([i, i + 1, i + 2].map(j => [points.getX(j), points.getZ(j)]))
        }
      }
      const expected = polygonArea(building.footprint) - (building.holes ?? []).reduce((sum, hole) => sum + polygonArea(hole), 0)
      assert.ok(Math.abs(area - expected) < .005, building.id)
    }
    for (const mesh of Object.values(batches)) mesh.dispose()
  }
})

test('outward-facing glazing and roof tiles follow the saved or flat site datum', () => {
  const ring: SitePoint[] = [[-6, -3], [6, -3], [6, 3], [-6, 3]]
  for (const footprint of [ring, [...ring].reverse()]) {
    const building = { ...SITE_BUILDINGS[0], isTarget: false, footprint, height: 9, floors: 3, groundOffset: 2, roofHeight: 2 }
    const flat = neighborGeometry([building], true), placed = neighborGeometry([building], false)
    const windows = flat.windows.getAttribute('position'), normals = flat.windows.getAttribute('normal')
    assert.ok(windows.count > 0)
    for (let i = 0; i < windows.count; i++) {
      assert.ok(windows.getX(i) * normals.getX(i) + windows.getZ(i) * normals.getZ(i) > 0)
    }
    assert.deepEqual(flat.windows.getAttribute('roomStyle').array, placed.windows.getAttribute('roomStyle').array)
    for (const name of ['windows', 'slate'] as const) {
      const a = flat[name].getAttribute('position'), b = placed[name].getAttribute('position')
      assert.equal(a.count, b.count)
      assert.ok(a.count > 0)
      for (let i = 0; i < a.count; i++) assert.ok(Math.abs(b.getY(i) - a.getY(i) - building.groundOffset) < 1e-5)
    }
    for (const mesh of [...Object.values(flat), ...Object.values(placed)]) mesh.dispose()
  }
})

test('the demo neighborhood uses bounded, complete, finite material batches', () => {
  for (const flat of [true, false]) {
    const batches = neighborGeometry(SITE_BUILDINGS, flat)
    let triangles = 0
    for (const mesh of Object.values(batches)) {
      const count = mesh.getAttribute('position').count
      assert.ok(count > 0)
      for (const attribute of Object.values(mesh.attributes)) {
        assert.equal(attribute.count, count)
        assert.ok(attribute.array.every(Number.isFinite))
      }
      if (mesh.index) assert.ok(mesh.index.array.every(i => i >= 0 && i < count))
      triangles += (mesh.index?.count ?? count) / 3
      mesh.dispose()
    }
    assert.ok(triangles < 50_000, `${triangles} triangles`)
  }
})
