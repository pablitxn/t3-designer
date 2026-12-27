import { fixtureLightPosition, type LightSource, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { enabledFixtureLight } from '../lib/design-lighting.ts'
import { pendantDrop } from '../lib/pendant-light.ts'
import { isRiceLamp } from '../lib/rice-paper-lamp.ts'
import { walkEntityId, type WalkFoundationContext } from './navigation.ts'
import type { FixtureAction, FixtureRig } from './fixture-rig.ts'
import type { FixtureStates, Rigs } from './fixture-target.ts'

export type WalkLamp = Pick<LightSource, 'lumens' | 'kelvin'> & {
  id: string; fixture: boolean; diffused: boolean; position: [number, number, number]
}

export function walkLighting(snapshot: ProjectSnapshot, context: WalkFoundationContext | undefined, master: boolean, rigs: Rigs, overrides: FixtureStates) {
  const sources = new Map<string | undefined, WalkLamp[]>()
  const lit = new Map<string, LightSource>()
  const full = new Set<FixtureAction>()
  const levels = context?.levels ?? [{ id: undefined, scene: snapshot }]
  for (const [index, { scene, id }] of levels.entries()) {
    const limit = Math.floor(8 / levels.length) + Number(index < 8 % levels.length)
    const lights: WalkLamp[] = master ? (scene.customization?.lighting.lights ?? [])
      .filter(light => light.enabled && light.lumens > 0).slice(0, limit)
      .map(light => ({ ...light, fixture: false, diffused: false })) : []
    const off: FixtureRig[] = []
    for (const fixture of scene.fixtures) {
      const key = id ? walkEntityId(id, fixture.id) : fixture.id
      const rig = rigs.get(key)
      const action = rig?.actions.find(item => item.kind === 'light')
      const source = fixture.light ?? rig?.light
      if (!source) continue
      const on = (action && overrides.get(action)) ?? (master && source.enabled && source.lumens > 0)
      if (!on || lights.length >= limit) {
        if (rig) off.push(rig)
        continue
      }
      const asset = scene.assets.find(entry => entry.id === fixture.assetId)
      const light = enabledFixtureLight(source, asset?.light)
      lights.push({ ...light, id: fixture.id, fixture: true, position: fixtureLightPosition({ ...fixture, light }, asset?.dimensions)!,
        diffused: isRiceLamp(asset) || !!(asset && pendantDrop(asset, fixture)) })
      lit.set(key, light)
    }
    if (lights.length >= limit) for (const rig of off) {
      for (const action of rig.actions) if (action.kind === 'light') full.add(action)
    }
    sources.set(id, lights)
  }
  return { sources, lit, full }
}
