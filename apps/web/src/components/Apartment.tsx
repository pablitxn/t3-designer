import { memo } from 'react'
import type { Apartment as ApartmentData, Fixture } from '@t3-designer/scene-schema'
import { Floor } from './Floor'
import { ApartmentWalls } from './ApartmentWalls'
import { Fixtures, type FixtureEditing } from './Fixtures'
import { ServiceDetails } from './ServiceDetails'
import { roomFinish } from '../materials/floor-finish'
import { ApartmentSolarEnvelope } from './ApartmentSolarEnvelope'
import { printWallSpans } from '../data/demo-decor'

type ApartmentProps = {
  apartment: ApartmentData
  cutaway: boolean
  showFixtures?: boolean
  solarStudy?: boolean
  fixtures?: Fixture[]
  editing?: FixtureEditing
}

export const Apartment = memo(function Apartment({ apartment, cutaway, showFixtures = true, solarStudy = false, fixtures, editing }: ApartmentProps) {
  return (
    <group>
      {solarStudy && <ApartmentSolarEnvelope apartment={apartment} showFixtures={showFixtures} fixtures={fixtures} />}
      <Floor polygon={apartment.perimeter} color="#d4d4c9" thickness={0.14} />
      {apartment.rooms.map((room) => (
        <Floor key={room.id} polygon={room.polygon} color={room.color} elevation={0.01} finish={roomFinish(room.id)} />
      ))}
      {apartment.balcony && (
        <Floor polygon={apartment.balcony.polygon} color="#c2c2b9" thickness={0.14} finish="balcony" />
      )}
      <ApartmentWalls apartment={apartment} cutaway={cutaway} railings={!solarStudy && cutaway ? 'cutaway' : 'full'} />
      {cutaway && showFixtures && fixtures && printWallSpans(apartment, fixtures).map(([key, span]) =>
        <mesh key={key} position={[span.center[0], 1 + span.size[1] / 2, span.center[1]]}
          rotation={[0, span.angle, 0]} receiveShadow>
          <boxGeometry args={span.size} />
          <meshStandardMaterial color={span.color} roughness={.94} />
        </mesh>)}
      {showFixtures && <><Fixtures fixtures={fixtures} editing={editing} /><ServiceDetails apartment={apartment} cutaway={cutaway} fixtures={fixtures} /></>}
    </group>
  )
})
