import { useMemo } from 'react'
import type { Apartment, Fixture } from '@t3-designer/scene-schema'
import { Batches } from './Batches'
import { Parts } from './parts'
import { bathroom, bathroomCounter, kitchenReturns, toilet } from './services'
import { hallServices, heating } from './utilities'
import { useRenovations } from './context'
import { wardrobeSlot } from '../../lib/wardrobe-slot'
import { wardrobe } from './wardrobe'

export function VisitDetails({ apartment, fixtures, cutaway }: { apartment: Apartment; fixtures: Fixture[]; cutaway: boolean }) {
  const { kitchenTerrazzo, bathroomTerrazzo, backlitMirror, wardrobe: fitted } = useRenovations()
  const closet = useMemo(() => {
    const slot = fitted && wardrobeSlot(apartment)
    if (!slot) return
    const parts = new Parts()
    wardrobe(parts, slot.width, slot.height, slot.depth, slot.nicheWidth, slot.projectionDepth, cutaway)
    return { parts, slot }
  }, [apartment, cutaway, fitted])
  const kitchen = useMemo(() => {
    const parts = new Parts()
    kitchenReturns(parts, fixtures, cutaway, kitchenTerrazzo)
    return parts
  }, [fixtures, cutaway, kitchenTerrazzo])
  const bath = useMemo(() => {
    const parts = new Parts()
    bathroom(parts, apartment, fixtures, cutaway, backlitMirror)
    return parts
  }, [apartment, fixtures, cutaway, backlitMirror])
  const counter = useMemo(() => bathroomCounter(fixtures, bathroomTerrazzo), [fixtures, bathroomTerrazzo])
  const installation = useMemo(() => {
    const wc = new Parts()
    toilet(wc, apartment, fixtures, cutaway)
    const hall = new Parts()
    if (!cutaway) hallServices(hall, apartment, fixtures)
    const rooms = ['bedroom-1', 'bedroom-2'].map(id => {
      const parts = new Parts()
      heating(parts, apartment, fixtures, id, cutaway)
      return { id, parts }
    })
    return { wc, hall, rooms }
  }, [apartment, fixtures, cutaway])
  const vanity = fixtures.find(f => f.id === 'b-vanity' && f.assetId === 'bathroom-vanity')
  return <group name="Fitted services">
    {closet && <group rotation-y={Math.PI / 2} position={[(closet.slot.west + closet.slot.east) / 2, closet.slot.bottom, (closet.slot.north + closet.slot.south) / 2]}>
      <Batches parts={closet.parts} name="Fitted bedroom wardrobe" />
    </group>}
    <Batches parts={kitchen} name="Counter returns and backsplash" />
    <Batches parts={bath} name="Shower fittings and wall tiling" />
    <Batches parts={installation.wc} name="Cistern inlet and recess" />
    <Batches parts={installation.hall} name="Service cupboard and intercom" />
    {installation.rooms.map(({ id, parts }) => <Batches key={id} parts={parts} name={id + ' services'} />)}
    {vanity && <group position={vanity.position} rotation-y={vanity.rotation}>
      <Batches parts={counter} name="Laundry counter" />
    </group>}
  </group>
}
