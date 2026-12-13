import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

/** Queue the scene's shader programs together before the first draw asks
 * for uniforms. Run after lights, materials and environment are mounted.
 * Browsers without parallel compilation keep Three's on-demand path. */
export function PrepareShaders() {
  const started = useRef(false)
  useFrame(({ gl, scene, camera }) => {
    if (started.current) return
    started.current = true
    if (gl.extensions.has('KHR_parallel_shader_compile')) gl.compile(scene, camera)
  })
  return null
}
