import { useEffect, useLayoutEffect, useMemo } from 'react'
import { createPortal, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Mesh, MeshStandardMaterial, type AnimationClip, type BufferGeometry, type Object3D } from 'three'
import type { Asset, Fixture, LightSource } from '@t3-designer/scene-schema'
import { backendEnabled } from '../lib/build-mode'
import { useRenovations, useSteppedKitchen, useVisitMode } from './visit/context'
import { projectTerrazzo, terrazzoMaps } from './visit/terrazzo'
import { fixtureScale } from '../lib/fixture-sizing'
import { VisitFixture } from './visit/VisitFixture'
import { beddingGeometry, linenName } from './visit/bedding'
import { fitInsert, type WorktopInset } from '../lib/worktop'
import { glassMirror } from '../lib/walk-mirror'
import { fitPendant } from '../lib/orane-model'
import { lightRicePaper } from '../lib/rice-paper-shade'
import { pendantDrop } from '../lib/pendant-light'
import { GlassTransom } from './GlassTransom'
import { StorageLift } from './StorageLift'
import type { BedLayer, StorageControl } from './useStorageControl'
import { brimnesMattressGeometry, cameronMattressGeometry, mattressFrameUrl, mattressGeometry } from '../lib/demo-mattress'

const mattresses = {
  standard: { build: mattressGeometry, name: 'Quilted mattress and slatted base' },
  cameron: { build: cameronMattressGeometry, name: 'Quilted mattress 140 × 190' },
  brimnes: { build: brimnesMattressGeometry, name: 'Quilted mattress 180 × 200' },
}

function BedLinen({ frame, visible }: { frame: keyof typeof mattresses; visible: boolean }) {
  const linen = useMemo(() => beddingGeometry(frame), [frame])
  useEffect(() => () => linen.dispose(), [linen])
  return <mesh name={linenName} geometry={linen} visible={visible} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.96} />
  </mesh>
}

function Mattress({ frame, layer = 'dressed' }: { frame: keyof typeof mattresses; layer?: BedLayer }) {
  const geometry = useMemo(() => mattresses[frame].build(), [frame])
  const visit = useVisitMode()
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh name={mattresses[frame].name} geometry={geometry} visible={layer !== 'slats'} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.93} />
    {backendEnabled && visit && <BedLinen frame={frame} visible={layer === 'dressed'} />}
  </mesh>
}

function LaiaMirror({ face }: { face: BufferGeometry }) {
  const mirror = useMemo(() => glassMirror(face), [face])
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose() }, [mirror])
  return <primitive object={mirror} name="Laia mirror reflection" />
}

export type BindFixture = (model: Object3D, clip?: AnimationClip, fitted?: boolean) => () => void
type ModelProps = { url: string; fullHeight?: boolean; inset?: WorktopInset; storage?: StorageControl; liveReflection?: boolean; lightActive?: boolean; fixture?: Fixture; asset?: Asset; bindFixture?: BindFixture; walkLight?: LightSource }

export function FixtureModel({ fixture, asset, ...props }: ModelProps) {
  const visit = useVisitMode(fixture?.roomId)
  const catalog = <CatalogModel {...props} fixture={fixture} asset={asset} />
  return backendEnabled && visit && fixture && asset
    ? <VisitFixture fixture={fixture} asset={asset} {...props} cutaway={visit === 'cutaway'}>{catalog}</VisitFixture>
    : catalog
}

/** Both apartment views dress the placed frame while the gallery retains its bare GLB. */
function CatalogModel({ url, fullHeight, inset, storage, liveReflection, lightActive, fixture, asset, bindFixture, walkLight }: ModelProps) {
  const { scene, animations } = useGLTF(url)
  const frame = scene.userData.t3Bedding === 'cameron-140x190' ? 'cameron'
    : scene.userData.t3Bedding === 'brimnes-180x200' ? 'brimnes'
      : url === mattressFrameUrl ? 'standard' : null
  const gl = useThree(state => state.gl)
  const invalidate = useThree(state => state.invalidate)
  const [width, depth] = inset ?? []
  const { kitchenTerrazzo } = useRenovations()
  const flush = useSteppedKitchen() && fixture?.id === 'k-oven'
  const oven = backendEnabled && kitchenTerrazzo && fixture?.id === 'k-oven' && url === '/models/current/oven-cooktop.glb' ? fixture : undefined
  const ovenAsset = oven && asset
  const { model, fitted } = useMemo(() => {
    // Clone nodes per instance. Geometry and immutable PBR materials are shared.
    const clone = scene.clone(true)
    const fitted: (BufferGeometry | MeshStandardMaterial)[] = []
    clone.traverse(node => {
      if (!(node instanceof Mesh)) return
      node.castShadow = true
      node.receiveShadow = true
      if (width && depth) {
        const geometry = fitInsert(node.geometry, url, node.material.name ?? '', width, depth, flush)
        if (geometry) { node.geometry = geometry; fitted.push(geometry) }
      }
      if (oven && ovenAsset && node.material.name?.endsWith(' · stone')) {
        const slab = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone()
        projectTerrazzo(slab, oven, fixtureScale(oven, ovenAsset))
        node.geometry = slab
        node.material = new MeshStandardMaterial(terrazzoMaps())
        fitted.push(slab, node.material)
      }
    })
    return { model: clone, fitted }
  }, [scene, url, width, depth, oven, ovenAsset, flush])
  useEffect(() => () => fitted.forEach(resource => resource.dispose()), [fitted])
  const drop = asset && pendantDrop(asset, fixture)
  const originalDrop = asset?.dimensions[1]
  const source = walkLight ?? (lightActive ? fixture?.light : undefined)
  useLayoutEffect(() => {
    const release = fitPendant(model, originalDrop, drop, source) ?? lightRicePaper(model, source)
    // A suspended GLB can arrive after the initial shadow map was rendered.
    gl.shadowMap.needsUpdate = true
    invalidate()
    return release
  }, [model, gl, invalidate, originalDrop, drop, source])
  useLayoutEffect(() => bindFixture?.(model, animations[0]), [bindFixture, model, animations])
  const deck = frame === 'cameron' && (storage || bindFixture) ? model.getObjectByName('CameronDeck') : undefined
  const glass = backendEnabled && liveReflection && scene.userData.t3Mirror === 'laia' && model.getObjectByName('LaiaGlass')
  return <>
    <primitive object={model} dispose={null} />
    {glass instanceof Mesh && createPortal(<LaiaMirror face={glass.geometry} />, glass)}
    {storage && animations[0] && (deck || frame === 'brimnes' || model.userData.t3Storage === 'drawer') &&
      <StorageLift model={model} clip={animations[0]} {...storage} />}
    {frame && (deck ? createPortal(<Mattress frame={frame} />, deck) : <Mattress frame={frame} layer={storage?.bedLayer} />)}
    {fullHeight && url === '/models/current/glass-block-screen.glb' && <GlassTransom model={model} />}
  </>
}
