import { polygonBounds } from '@t3-designer/geometry'
import { previewApartment } from '../data/demo-preview.ts'

const living = polygonBounds(previewApartment.rooms.find(room => room.id === 'living')!.polygon)
const spine = previewApartment.walls.find(wall => wall.id === 'service-spine')!
const facade = previewApartment.walls.find(wall => wall.id === 'exterior-south')!
const entrance = previewApartment.doors.find(door => door.id === 'entrance-living')!
const balcony = previewApartment.windows.find(opening => opening.id === 'balcony-access')!

// Mount the light between the passage and the balcony, clear of the door swing.
export const pendant = {
  x: living.center[0], z: living.center[1] + .23, ceiling: spine.height,
  drop: .43, radius: .325, halfHeight: .133,
}

// Plate centers sit 6 mm proud of the finished wall, outside the casings.
export const demoSwitches = [
  { x: spine.from[0] + spine.thickness / 2 + .006, y: 1.10,
    z: spine.from[1] + entrance.offset + entrance.width + .22, yaw: Math.PI / 2 },
  { x: facade.from[0] - balcony.offset - balcony.width - .20, y: 1.10,
    z: facade.from[1] - facade.thickness / 2 - .006, yaw: Math.PI },
]
