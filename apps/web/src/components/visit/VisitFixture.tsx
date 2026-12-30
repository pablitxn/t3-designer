import { casingScale, casingY, type WorktopInset } from '../../lib/worktop.ts'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { AdditiveBlending, type Group } from 'three'
import type { BindFixture } from '../FixtureModel'
import type { Asset, Fixture, LightSource } from '@t3-designer/scene-schema'
import { Batches } from './Batches'
import { backlitMirrorParts, mirrorWash } from './backlit-mirror'
import { useRenovations, useSteppedKitchen } from './context'
import { fittedParts, slots } from './fitted-parts'
import type { XYZ } from './parts'

function MirrorWash({ size: [width, height] }: { size: XYZ }) {
  const geometry = useMemo(() => mirrorWash(width, height), [width, height])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh name="Mirror LED wall wash" geometry={geometry} raycast={() => {}}>
    <meshBasicMaterial vertexColors color="#ffe7bf" blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
  </mesh>
}

/** Use the installation only for its original catalog model. A replacement
 * retains its own GLB, interaction target and fitted parent transform. */
export function VisitFixture({ fixture, asset, inset, cutaway, url, children, bindFixture, lightActive, walkLight }: {
  fixture: Fixture; asset: Asset; inset?: WorktopInset; cutaway: boolean; url: string; children: ReactNode
  bindFixture?: BindFixture; lightActive?: boolean; walkLight?: LightSource
}) {
  const [width, depth, offset] = inset ?? []
  const renovations = useRenovations()
  const stepped = useSteppedKitchen()
  const mirror = fixture.id === 'b-mirror' && renovations.backlitMirror
  const terrazzo = ['k-drawers', 'k-prep', 'k-south-cabinet', 'k-sink'].includes(fixture.id) && renovations.kitchenTerrazzo
  const parts = useMemo(() => {
    if (slots[fixture.id] !== fixture.assetId || url !== '/models/current/' + fixture.assetId + '.glb') return null
    if (mirror) return backlitMirrorParts(fixture.dimensions ?? asset.dimensions)
    return fittedParts(fixture, asset, cutaway, width && depth ? [width, depth, offset] : undefined, terrazzo, stepped)
  }, [fixture, asset, url, width, depth, offset, cutaway, mirror, terrazzo, stepped])
  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    if (parts && root.current) return bindFixture?.(root.current, undefined, true)
  }, [bindFixture, parts])
  if (stepped && fixture.id === 'k-boiler' && url === '/models/current/boiler.glb') {
    return <group position-y={casingY(0)} scale-y={casingScale}>{children}</group>
  }
  if (!parts) return children
  // The host scales catalog units into the slot. These parts already use
  // physical metres, including hardware which must not stretch with a cabinet.
  const scale = fixture.dimensions?.map((value, i) => asset.dimensions[i] / value) as XYZ | undefined
  const lit = fixture.light ? !!walkLight || lightActive : renovations.artificialEnabled
  return <group ref={root} scale={scale ?? [1, 1, 1]}>
    <Batches parts={parts} name={fixture.id} />
    {mirror && lit && !cutaway && <MirrorWash size={fixture.dimensions ?? asset.dimensions} />}
  </group>
}
