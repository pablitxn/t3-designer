import { memo, useLayoutEffect, useRef } from 'react'
import type { Group } from 'three'
import type { Apartment, DesignCustomization } from '@t3-designer/scene-schema'
import { batchArchitecture } from '../lib/architecture-batches'
import { ArchitecturalDetails } from './ArchitecturalDetails'
import { Wall } from './Wall'

export const ApartmentWalls = memo(function ApartmentWalls({ apartment, cutaway, railings, customization }: {
  apartment: Apartment
  cutaway: boolean
  railings?: 'full' | 'cutaway'
  customization?: DesignCustomization
}) {
  const root = useRef<Group>(null)
  useLayoutEffect(() => {
    if (root.current) return batchArchitecture(root.current)
  }, [apartment, cutaway, railings, customization])
  return <group ref={root}>
    {apartment.walls.map(wall => <Wall key={wall.id} wall={wall}
      doors={apartment.doors.filter(door => door.wallId === wall.id)}
      windows={apartment.windows.filter(window => window.wallId === wall.id)} cutaway={cutaway} customization={customization} />)}
    {railings && <ArchitecturalDetails apartment={apartment} cutaway={railings === 'cutaway'} />}
  </group>
})
