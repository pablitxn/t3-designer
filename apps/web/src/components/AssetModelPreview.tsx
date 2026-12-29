import { Component, memo, Suspense, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Bounds, ContactShadows, OrbitControls, useGLTF } from '@react-three/drei'
import { orientedDimensions, type Orientation } from '@t3-designer/scene-schema'
import { Box3, Mesh, PCFShadowMap, Vector3 } from 'three'
import { useTranslation } from 'react-i18next'
import { fitPendant } from '../lib/orane-model'
import { StorageLift } from './StorageLift'
import { studioReflection } from './studio-reflection'
import { useStorageControl, type StorageControl } from './useStorageControl'
import { WebGLGuard } from './WebGLGuard'

const neutral: Orientation = [0, 0, 0]
const previewShadows = { type: PCFShadowMap }
const previewCamera = { position: [2, 1.5, 3] as [number, number, number], fov: 34 }
const generatedCamera = { ...previewCamera, position: [1.56, 1.18, 3.2] as [number, number, number] }
const pendantCamera = { ...previewCamera, position: [.1, -.86, 4] as [number, number, number] }
const rugCamera = { ...previewCamera, position: [0, 4, 1.1] as [number, number, number] }
const bedCamera = { ...previewCamera, position: [-2, .8, 3] as [number, number, number] }
const nightstandCamera = { ...previewCamera, position: [1.32, 1.22, 3.35] as [number, number, number] }

// Set the elevation before Bounds measures the model. A lower view keeps
// the lamp profile legible, while a higher view shows the drawer interiors.
function PreviewAngle({ floorLamp }: { floorLamp: boolean }) {
  const camera = useThree(state => state.camera)
  useLayoutEffect(() => {
    if (floorLamp) camera.position.set(.9, .48, 4)
    else camera.position.set(-2.65, 1.84, 3)
    camera.lookAt(0, 0, 0)
  }, [camera, floorLamp])
  return null
}

export class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function StudioReflections({ strength }: { strength: number }) {
  const { gl, scene, invalidate } = useThree()
  useEffect(() => {
    const reflection = studioReflection(gl)
    const previous = scene.environment
    const intensity = scene.environmentIntensity
    scene.environment = reflection.texture
    scene.environmentIntensity = strength
    invalidate()
    return () => {
      scene.environment = previous
      scene.environmentIntensity = intensity
      reflection.dispose()
    }
  }, [gl, scene, invalidate, strength])
  return null
}

function Model({ url, storage, orientation = neutral, softLighting }: { url: string; storage?: StorageControl; orientation?: Orientation; softLighting: boolean }) {
  const { scene, animations } = useGLTF(url)
  const { clone, size, offset, travel } = useMemo(() => {
    const result = scene.clone(true)
    let travel = 0
    result.traverse(node => {
      if (!(node instanceof Mesh)) return
      node.castShadow = true
      node.receiveShadow = true
      if (result.userData.t3Storage === 'drawers' && Number.isFinite(node.userData.travelMetres)) {
        travel = Math.max(travel, Math.abs(node.userData.travelMetres))
      }
    })
    const box = new Box3().setFromObject(result, true)
    return { clone: result, size: box.getSize(new Vector3()).toArray(), offset: box.getCenter(new Vector3()).negate(), travel }
  }, [scene])
  const dimensions = orientedDimensions(size, orientation)
  const height = dimensions[1], span = Math.max(...dimensions)
  const fit = travel ? orientedDimensions([size[0] + 2 * travel, size[1], size[2]], orientation) : dimensions
  const pose = orientation.join(',')
  const hanging = scene.userData.t3Pendant === 'orane-78'
  const floorLamp = scene.userData.t3FloorLamp === 'hm-1277534002'
  useLayoutEffect(() => fitPendant(clone), [clone])
  // Use one fixed envelope for both poses to prevent jumps during a resize.
  const aspect = useThree(state => state.size.width / Math.max(1, state.size.height))
  const drawers = scene.userData.t3Storage === 'drawers'
  const mirror = scene.userData.t3Mirror === 'laia'
  const margin = drawers ? 1.35 / Math.min(1.19, Math.max(1, aspect)) : mirror ? 1.12 : hanging || floorLamp ? 1.21 : 1.3 + .32 * height / span
  return <>
    <group rotation={[...orientation, 'YXZ']}>
      <group position={offset}>
        <primitive object={clone} dispose={null} />
        {storage && animations[0] && <StorageLift model={clone} clip={animations[0]} {...storage} />}
      </group>
    </group>
    {(drawers || floorLamp) && <PreviewAngle floorLamp={floorLamp} />}
    <Bounds key={pose} fit clip observe margin={margin}>
      <mesh visible={false}><boxGeometry args={fit} /></mesh>
    </Bounds>
    <directionalLight position={softLighting ? [-2.35 * span, 3.2 * span, 3 * span] : [-2 * span, 4 * span, 3 * span]}
      color="#fff1df" intensity={softLighting ? 1.85 : 2.45}
      castShadow shadow-mapSize={[1024, 1024]} shadow-radius={9} shadow-normalBias={span * .002}
      shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span}
      shadow-camera-bottom={-span} shadow-camera-near={span} shadow-camera-far={span * 8} />
    {!hanging && <ContactShadows key={'shadow-' + pose} frames={drawers ? Infinity : 1} position-y={-height / 2 - .001} scale={span * 1.65}
      far={height * .58} resolution={256} blur={3} opacity={.55} color="#41362d" />}
    {!hanging && <mesh rotation-x={-Math.PI / 2} position-y={-height / 2} receiveShadow>
      <planeGeometry args={[span * 4, span * 4]} />
      <shadowMaterial transparent color="#433d37" opacity={.085} depthWrite={false} />
    </mesh>}
  </>
}

type PreviewProps = { url: string; orientation?: Orientation; background?: string; overhead?: boolean; storageKind?: 'storage-bed' | 'nightstand'; pendant?: boolean; softLighting?: boolean }

export const AssetModelPreview = memo(function AssetModelPreview({ url, orientation, background = '#e9e9e2', overhead = false, storageKind, pendant = false, softLighting = false }: PreviewProps) {
  const { t } = useTranslation('assets')
  const storage = useStorageControl()
  const camera = overhead ? rugCamera : storageKind === 'storage-bed' ? bedCamera
    : storageKind === 'nightstand' ? nightstandCamera : pendant ? pendantCamera : softLighting ? generatedCamera : previewCamera
  return <div className="workshop-model" data-suspended={pendant || undefined} aria-label={t('library.model')}>
    <PreviewBoundary key={url} fallback={<p className="workshop-canvas-message" role="status">{t('library.modelFailed')}</p>}>
      <WebGLGuard fallback={<p className="workshop-canvas-message">{t('library.noWebGL')}</p>}>
        <Canvas shadows={previewShadows} camera={camera} dpr={[1, 1.75]} frameloop="demand">
          <color attach="background" args={[background]} />
          {/* Match the softer studio renders for generated upholstery. Keep the
              environment as the main fill and the rear light as a rim. */}
          <StudioReflections strength={softLighting ? .35 : .42} />
          <directionalLight position={[3, 2, -3]} intensity={softLighting ? .42 : 1.45} color="#dce8ff" />
          <Suspense fallback={null}>
            <Model url={url} softLighting={softLighting} storage={storageKind ? storage.control : undefined} orientation={orientation} />
          </Suspense>
          <OrbitControls makeDefault minPolarAngle={0.15} maxPolarAngle={Math.PI * .9} />
        </Canvas>
        {storage.kind && <button className="workshop-lift" type="button" onClick={storage.toggle}>
          {t(storage.label)}
        </button>}
        <p className="workshop-model-guide">{t('library.drag')}</p>
      </WebGLGuard>
    </PreviewBoundary>
  </div>
})
