import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Fixture } from '@t3-designer/scene-schema'
import type { SchematicView } from '../../../apps/web/src/components/ApartmentFallback'
import type { SceneToolState } from '../../../apps/web/src/editor/SceneTools'
import { schematicTools } from '../../../apps/web/src/editor/ruler-projection.ts'

test('plan rulers match the 3D fixture transform and keep world measurements fixed', () => {
  const fixture: Fixture = {
    id: 'cabinet', assetId: 'sideboard', roomId: 'living', label: 'Cabinet', placementStatus: 'estimated',
    evidence: 'Test fixture', position: [1.2, .8, -2.4], rotation: 0,
  }
  const line = { key: 'world', start: [.3, .2, -.8], end: [-.5, 1, .9], text: '1 m' } as const
  const points: Vector3[] = []
  // Capture the world coordinates before SVG label placement and collision testing.
  const view = {
    camera: { at([x, z]: [number, number], y: number) { points.push(new Vector3(x, y, z)); return [0, 0] } },
    bounds: { x: 0, y: 0, width: 10, height: 10 }, scale: 1, zoom: 1,
  } as unknown as SchematicView
  const tools = {
    cameraApi: { current: null }, zoomLabel: { current: null },
    sheet: { current: { children: [{ style: {} }, { style: {} }] } },
    lines: [line, { ...line, key: 'local', local: true }],
  } as unknown as SceneToolState
  for (const rotation of [0, Math.PI / 2, -Math.PI / 2, Math.PI, .73]) {
    points.length = 0
    const cleanup = schematicTools(tools, { ...fixture, rotation })(view)
    const world = [new Vector3(...line.start), new Vector3(...line.end)]
    assert.deepEqual(points.slice(0, 2), world)
    world.forEach((point, index) => {
      point.applyAxisAngle(new Vector3(0, 1, 0), rotation).add(new Vector3(...fixture.position))
      assert.ok(points[index + 2].distanceTo(point) < 1e-12)
    })
    cleanup()
    assert.equal(tools.cameraApi.current, null)
  }
})
