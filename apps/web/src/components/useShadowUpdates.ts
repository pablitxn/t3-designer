import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'

/** Rebuild after scene commits and context recovery. Camera controls operate
 * between commits. Imperative changes to casters must also set needsUpdate. */
export function useShadowUpdates(continuous: boolean) {
  const gl = useThree(state => state.gl)
  const invalidate = useThree(state => state.invalidate)
  useLayoutEffect(() => {
    const previous = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = continuous
    const restore = () => {
      gl.shadowMap.autoUpdate = continuous
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    gl.domElement.addEventListener('webglcontextrestored', restore)
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', restore)
      gl.shadowMap.autoUpdate = previous
    }
  }, [gl, continuous, invalidate])
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    invalidate()
  })
}
