import { useCallback, useMemo, useState } from 'react'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import type { WalkPose } from './walk-motion'
import type { WalkFoundationContext, WalkWorld } from './navigation'
import type { FixtureAction, FixtureRig } from './fixture-rig'
import { findFixtureTarget, withFixtureStates } from './fixture-target'
import { walkLighting } from './fixture-lights'

type Changes = Map<FixtureAction, boolean>
type Target = NonNullable<ReturnType<typeof findFixtureTarget>>
const empty: Changes = new Map()

export function useWalkFixtures(snapshot: ProjectSnapshot, context: WalkFoundationContext | undefined, master: boolean, base: WalkWorld) {
  const [rigs, setRigs] = useState(() => new Map<string, FixtureRig>())
  const [changes, setChanges] = useState<Changes>(empty)
  const [deployed, setDeployed] = useState(() => new Set<FixtureAction>())
  const [last, setLast] = useState<{ hit: Target; pose: WalkPose }>()
  const register = useCallback((id: string, rig: FixtureRig) => {
    setRigs(previous => new Map(previous).set(id, rig))
    return () => {
      setLast(previous => previous?.hit.id === id ? undefined : previous)
      setDeployed(previous => rig.actions.some(action => previous.has(action))
        ? new Set([...previous].filter(action => !rig.actions.includes(action))) : previous)
      setRigs(previous => {
        if (previous.get(id) !== rig) return previous
        const next = new Map(previous)
        next.delete(id)
        return next
      })
      setChanges(previous => {
        if (!rig.actions.some(action => previous.has(action))) return previous
        const next = new Map(previous)
        for (const action of rig.actions) next.delete(action)
        return next
      })
    }
  }, [])
  const reset = useCallback(() => { setChanges(empty); setLast(undefined); setDeployed(new Set()) }, [])
  const resetLights = useCallback(() => setChanges(previous => new Map([...previous].filter(([a]) => a.kind !== 'light'))), [])
  const lighting = useMemo(() => walkLighting(snapshot, context, master, rigs, changes), [snapshot, context, master, rigs, changes])
  const states = useMemo(() => {
    const next = new Map(changes)
    for (const [id, rig] of rigs) for (const action of rig.actions) {
      if (action.kind === 'light') next.set(action, lighting.lit.has(id))
      if (action.kind === 'circuit') next.set(action, master)
    }
    return next
  }, [changes, rigs, lighting, master])
  const world = useMemo(() => withFixtureStates(base, rigs, states, deployed), [base, rigs, states, deployed])
  const target = useCallback((pose: WalkPose) => {
    // A sliding chair or a retracting hood can leave the crosshair. The same
    // stationary view may undo that action until the visitor turns or moves.
    const previous = last?.pose
    if (previous && previous.levelId === pose.levelId &&
      previous.x === pose.x && previous.z === pose.z && previous.eyeHeight === pose.eyeHeight && previous.feetOffset === pose.feetOffset &&
      previous.pitch === pose.pitch && Math.abs(previous.yaw - pose.yaw) < 1e-6) {
      if (last.hit.nextMode) return findFixtureTarget(world, rigs, states, pose, last.hit.id)
      if (states.get(last.hit.action)) return { ...last.hit, open: true }
    }
    return findFixtureTarget(world, rigs, states, pose)
  }, [world, rigs, states, last])
  const toggle = useCallback((hit: Target, pose: WalkPose) => {
    if (hit.blocked || lighting.full.has(hit.action)) return
    if (hit.action.deployed || hit.nextMode) setDeployed(previous => {
      const next = new Set(previous)
      next.delete(hit.action)
      return next
    })
    setLast((hit.nextMode || !hit.open) && hit.action.sample ? { hit, pose } : undefined)
    setChanges(previous => new Map(previous).set(hit.action, !hit.open))
  }, [lighting])
  const settled = useCallback((action: FixtureAction, open: boolean) => {
    if (open) {
      if (action.deployed || action.kind === 'bolsters') setDeployed(previous => new Set(previous).add(action))
      return
    }
    setChanges(previous => {
      if (previous.get(action) !== false) return previous
      const next = new Map(previous)
      next.delete(action)
      return next
    })
  }, [])
  const controls = useMemo(() => ({ register, rigs, states, deployed, lighting, settled }), [register, rigs, states, deployed, lighting, settled])
  return { world, controls, target, toggle, reset, resetLights }
}

export type WalkFixtureControls = ReturnType<typeof useWalkFixtures>['controls']
