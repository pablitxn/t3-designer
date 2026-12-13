// Run with Node from either checkout. The optional argument points to a
// second apps/web/src/walkthrough directory with dependencies available.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { previewScene } from '../../../apps/web/src/lib/preview-scene.ts'
import { withDemoPendant } from '../../../apps/web/src/walkthrough/demo-switches.ts'
import { buildWalkWorld, findWalkSpawn, frameWalkRoom } from '../../../apps/web/src/walkthrough/navigation.ts'
import { planWalkRoute } from '../../../apps/web/src/walkthrough/route.ts'

const current = { findWalkSpawn, planWalkRoute }
type Planner = typeof current
const baseline = process.argv[2]
const previous: Planner | undefined = baseline ? {
  findWalkSpawn: (await import(pathToFileURL(resolve(baseline, 'navigation.ts')).href)).findWalkSpawn,
  planWalkRoute: (await import(pathToFileURL(resolve(baseline, 'route.ts')).href)).planWalkRoute,
} : undefined
const reference: ProjectSnapshot = JSON.parse(readFileSync(new URL('../../../assets/scenes/t3-project.json', import.meta.url), 'utf8'))
const preview = previewScene(reference, reference.fixtures)
const runs = 15

// Keep scene creation, correctness checks and result formatting outside the
// timed section. Alternate execution order to limit warm-up and load bias.
function measure(name: string, sweep: (planner: Planner) => unknown[]) {
  const expected = sweep(previous ?? current)
  assert.ok(expected.every(Boolean), `Unreachable destination in ${name}`)
  const timings = new Map<Planner, number[]>([[current, []]])
  if (previous) timings.set(previous, [])
  for (let run = -3; run < runs; run++) {
    const order = [...timings.keys()]
    for (const planner of run % 2 ? order : order.reverse()) {
      const start = performance.now()
      const actual = sweep(planner)
      const elapsed = performance.now() - start
      assert.deepEqual(actual, expected)
      if (run >= 0) timings.get(planner)!.push(elapsed)
    }
  }
  const median = (planner: Planner) => timings.get(planner)!.sort((a, b) => a - b)[Math.floor(runs / 2)]
  const after = median(current)
  console.log({ name, destinations: expected.length, runs, medianMs: after,
    ...(previous && { previousMedianMs: median(previous), speedup: median(previous) / after }) })
}

for (const snapshot of [preview, reference]) {
  const label = snapshot === preview ? 'preview' : 'reference'
  const world = snapshot === preview ? withDemoPendant(buildWalkWorld(snapshot)) : buildWalkWorld(snapshot)
  const living = world.rooms.find(room => room.id === 'living')!
  const entrance = findWalkSpawn(world)!
  const opening = frameWalkRoom(world, living, snapshot, 1.65, findWalkSpawn(world, living.id)!)
  measure(label + ' spawn', planner => world.rooms.map(room => planner.findWalkSpawn(world, room.id)))
  for (const origin of [entrance, opening]) {
    const [x, z] = origin.position
    const from = { x, z, feetOffset: origin.feetOffset ?? 0, eyeHeight: 1.65 }
    measure(label + (origin === entrance ? ' from entrance' : ' from living room'),
      planner => world.rooms.map(room => planner.planWalkRoute(world, from, { roomId: room.id })))
  }
}
