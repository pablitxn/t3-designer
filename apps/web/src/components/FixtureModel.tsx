import { useEffect, useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Mesh, type BufferGeometry } from 'three'
import { fitInsert } from '../lib/worktop'
import { GlassTransom } from './GlassTransom'
import { mattressFrameUrl, mattressGeometry } from '../lib/demo-mattress'

function Mattress() {
  const geometry = useMemo(mattressGeometry, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh name="Quilted mattress and slatted base" geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.93} />
  </mesh>
}

/** Both apartment views dress the placed frame while the gallery retains its bare GLB. */
export function FixtureModel({ url, fullHeight, inset }: { url: string; fullHeight?: boolean; inset?: [number, number] }) {
  const { scene } = useGLTF(url)
  const gl = useThree(state => state.gl)
  const invalidate = useThree(state => state.invalidate)
  const [width, depth] = inset ?? []
  const { model, fitted } = useMemo(() => {
    // Clone nodes per instance. Geometry and immutable PBR materials are shared.
    const clone = scene.clone(true)
    const fitted: BufferGeometry[] = []
    clone.traverse(node => {
      if (!(node instanceof Mesh)) return
      node.castShadow = true
      node.receiveShadow = true
      if (!width || !depth) return
      const geometry = fitInsert(node.geometry, url, node.material.name ?? '', width, depth)
      if (geometry) { node.geometry = geometry; fitted.push(geometry) }
    })
    return { model: clone, fitted }
  }, [scene, url, width, depth])
  useEffect(() => () => fitted.forEach(geometry => geometry.dispose()), [fitted])
  useLayoutEffect(() => {
    // A suspended GLB can arrive after the initial shadow map was rendered.
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [model, gl, invalidate])
  return <>
    <primitive object={model} dispose={null} />
    {url === mattressFrameUrl && <Mattress />}
    {fullHeight && url === '/models/current/glass-block-screen.glb' && <GlassTransom model={model} />}
  </>
}
