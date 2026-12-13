import { Component, memo, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Bounds, Center, ContactShadows, OrbitControls, useGLTF } from '@react-three/drei'
import { Box3, Mesh, PCFShadowMap, PMREMGenerator, Vector3 } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { useTranslation } from 'react-i18next'
import { WebGLGuard } from './WebGLGuard'

const previewShadows = { type: PCFShadowMap }
const previewCamera = { position: [2, 1.5, 3] as [number, number, number], fov: 34 }
const rugCamera = { ...previewCamera, position: [0, 4, 1.1] as [number, number, number] }

class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function StudioReflections() {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => {
    const studio = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    const reflection = generator.fromScene(studio, .04)
    studio.dispose()
    generator.dispose()
    const previous = scene.environment
    const intensity = scene.environmentIntensity
    scene.environment = reflection.texture
    scene.environmentIntensity = .42
    invalidate()
    return () => {
      scene.environment = previous
      scene.environmentIntensity = intensity
      reflection.dispose()
    }
  }, [gl, scene, invalidate])
  return null
}

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url)
  const { clone, height, span } = useMemo(() => {
    const result = scene.clone(true)
    result.traverse(node => { if (node instanceof Mesh) { node.castShadow = true; node.receiveShadow = true } })
    const size = new Box3().setFromObject(result, true).getSize(new Vector3())
    return { clone: result, height: size.y, span: Math.max(size.x, size.y, size.z) }
  }, [scene])
  // Keep the receiver outside Bounds so framing follows the model alone.
  return <>
    <Bounds fit clip observe margin={1.3 + .32 * height / span}>
      <Center><primitive object={clone} dispose={null} /></Center>
    </Bounds>
    <directionalLight position={[-2 * span, 4 * span, 3 * span]} color="#fff1df" intensity={2.45}
      castShadow shadow-mapSize={[1024, 1024]} shadow-radius={9} shadow-normalBias={span * .002}
      shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span}
      shadow-camera-bottom={-span} shadow-camera-near={span} shadow-camera-far={span * 8} />
    <ContactShadows frames={1} position-y={-height / 2 - .001} scale={span * 1.65}
      far={height * .58} resolution={256} blur={3} opacity={.55} color="#41362d" />
    <mesh rotation-x={-Math.PI / 2} position-y={-height / 2} receiveShadow>
      <planeGeometry args={[span * 4, span * 4]} />
      <shadowMaterial transparent color="#433d37" opacity={.085} depthWrite={false} />
    </mesh>
  </>
}

export const AssetModelPreview = memo(function AssetModelPreview({ url, background = '#e9e9e2', overhead = false }: { url: string; background?: string; overhead?: boolean }) {
  const { t } = useTranslation('assets')
  return <div className="workshop-model" aria-label={t('library.model')}>
    <PreviewBoundary key={url} fallback={<p className="workshop-canvas-message" role="status">{t('library.modelFailed')}</p>}>
      <WebGLGuard fallback={<p className="workshop-canvas-message">{t('library.noWebGL')}</p>}>
        <Canvas shadows={previewShadows} camera={overhead ? rugCamera : previewCamera} dpr={[1, 1.75]} frameloop="demand">
          <color attach="background" args={[background]} />
          <StudioReflections />
          <directionalLight position={[3, 2, -3]} intensity={1.45} color="#dce8ff" />
          <Suspense fallback={null}>
            <Model url={url} />
          </Suspense>
          <OrbitControls makeDefault minPolarAngle={0.15} maxPolarAngle={Math.PI * .9} />
        </Canvas>
        <p className="workshop-model-guide">{t('library.drag')}</p>
      </WebGLGuard>
    </PreviewBoundary>
  </div>
})
