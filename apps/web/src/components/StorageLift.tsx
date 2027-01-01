import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { AnimationMixer, LoopOnce, type AnimationAction, type AnimationClip, type Object3D } from 'three'
import type { StorageControl } from './useStorageControl'

export function StorageLift({ model, clip, open, onState }: StorageControl & { model: Object3D; clip: AnimationClip }) {
  const active = useRef<AnimationAction | null>(null)
  const gl = useThree(state => state.gl)
  const invalidate = useThree(state => state.invalidate)
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])
  useEffect(() => {
    const mixer = new AnimationMixer(model)
    const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
    action.clampWhenFinished = true
    action.paused = true
    active.current = action
    const mechanism = model.userData.t3Storage
    onState(mechanism === 'drawer' || mechanism === 'drawers' ? mechanism : 'lift')
    return () => {
      active.current = null
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
      onState(null)
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
  }, [model, clip, gl, invalidate, onState])
  useEffect(() => { invalidate() }, [invalidate, open])
  // Flag moving casters before ShadowOnly checks the current frame.
  useFrame((_, delta) => {
    const action = active.current
    const target = open ? clip.duration : 0
    if (!action || action.time === target) return
    // Sample one reversible clip on the clone. The first demand frame after
    // idle may have a long delta, so limit it to avoid skipping the motion.
    const step = reducedMotion.matches ? clip.duration : Math.min(delta, .06)
    action.time = open ? Math.min(target, action.time + step) : Math.max(target, action.time - step)
    action.getMixer().update(0)
    gl.shadowMap.needsUpdate = true
    if (action.time !== target) invalidate()
  }, -1)
  return null
}
