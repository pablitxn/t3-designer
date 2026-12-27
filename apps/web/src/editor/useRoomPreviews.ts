import { useCallback, useEffect, useState } from 'react'
import { PerspectiveCamera } from 'three'
import { renderPreview } from './preview-render'
import { useProgress } from '@react-three/drei'
import type { RootState } from '@react-three/fiber'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { findWalkSpawn, frameWalkRoom, type WalkWorld } from '../walkthrough/navigation'
import { renovationView } from '../walkthrough/demo-service-view'

const width = 216, height = 152

// Use the current project's own models. These small images live only in
// component memory. No project image is sent to a service or browser storage.
async function thumbnail({ gl, scene }: RootState, world: WalkWorld, project: ProjectSnapshot, id: string) {
  const room = world.rooms.find(item => item.id === id)
  const eye = 1.65
  const spawn = findWalkSpawn(world, id, eye)
  if (!room || !spawn || gl.getContext().isContextLost()) return
  // The bedroom's installation camera faces the wardrobe niche. The
  // navigation tile should identify the room even before it is fitted.
  const detail = id !== 'bedroom-1' ? renovationView(world, id, project, eye) : undefined
  const pose = detail ?? frameWalkRoom(world, room, project, eye, spawn)
  const camera = new PerspectiveCamera(71, width / height, .04, 600)
  camera.position.set(pose.position[0], world.floorElevation + (pose.feetOffset ?? 0) + eye, pose.position[1])
  camera.rotation.set(pose.pitch ?? -.3, pose.yaw, 0, 'YXZ')
  return renderPreview(gl, scene, camera, width, height)
}

export function useRoomPreviews(project: ProjectSnapshot, ids: string[]) {
  const [view, setView] = useState<{ root: RootState; world: WalkWorld }>()
  const onReady = useCallback((root: RootState, world: WalkWorld) => setView({ root, world }), [])
  const loading = useProgress(state => state.active)
  const [images, setImages] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!view || loading) return
    let cancelled = false
    const queue = ids.slice()
    let handle = window.setTimeout(next, 350)
    async function next() {
      const id = queue.shift()
      if (cancelled || !id || !view) return
      try {
        const image = await thumbnail(view.root, view.world, project, id)
        if (!cancelled && image) setImages(current => ({ ...current, [id]: image }))
      } catch {
        // A missing texture or unavailable readback keeps the room's icon.
      }
      if (!cancelled && queue.length) handle = window.setTimeout(next, 85)
    }
    return () => { cancelled = true; window.clearTimeout(handle) }
  }, [ids, view, project, loading])
  return { onReady, images }
}
