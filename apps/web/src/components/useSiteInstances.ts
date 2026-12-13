import { useLayoutEffect, useRef } from 'react'
import { Color, InstancedMesh, type Matrix4 } from 'three'

export type Part = { matrix: Matrix4; color: string }

export function useInstances(parts: Part[]) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const tint = new Color()
    parts.forEach(({ matrix, color }, index) => {
      mesh.setMatrixAt(index, matrix)
      mesh.setColorAt(index, tint.set(color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [parts])
  return ref
}
