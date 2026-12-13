import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Mesh, Raycaster, Vector3 } from 'three'
import { apartmentFacadeGeometry, apartmentFacadeTrim, apartmentSlab } from '../../../apps/web/src/components/apartment-facade.ts'
import { apartmentDirectionToSite, apartmentToSite, siteToApartment } from '../../../apps/web/src/data/apartment-placement.ts'
import { previewApartment, previewPlacement, previewSections } from '../../../apps/web/src/data/demo-preview.ts'

const { bounds, floorElevation, wallHeight } = previewPlacement
const panels = apartmentFacadeGeometry().map(geometry => {
  const mesh = new Mesh(geometry)
  mesh.position.y = floorElevation + wallHeight
  mesh.updateMatrixWorld()
  return mesh
})
const { frames, trim } = apartmentFacadeTrim()
const surrounds = [...frames, ...trim].map(({ scale, angle, position }) => {
  const mesh = new Mesh(new BoxGeometry(...scale))
  mesh.position.set(...position)
  mesh.rotation.y = angle
  mesh.updateMatrixWorld()
  return mesh
})

function ray(x: number, y: number, courtyard: boolean) {
  const z = courtyard ? bounds.maxZ + 2 : bounds.minZ - 2
  const origin = new Vector3(...apartmentToSite([x, y, z]))
  const direction = new Vector3(...apartmentDirectionToSite([0, 0, courtyard ? -1 : 1]))
  return new Raycaster(origin, direction, 0, 3)
}

test('both elevations close the stepped apartment band from the slab to the ceiling', () => {
  const edges = previewSections.apartmentBand.map(([x, z]) => siteToApartment([x, 0, z])[0])
  for (const courtyard of [true, false]) {
    for (let x = Math.min(...edges) + .01; x < Math.max(...edges); x += .04) {
      for (const y of [-apartmentSlab / 2, wallHeight - .01]) {
        assert.ok(ray(x, y, courtyard).intersectObjects(panels).length, `missing plaster at ${x}, ${y}`)
      }
    }
  }
  const living = previewApartment.walls.find(wall => wall.id === 'exterior-living-east')!
  const gap = (living.from[0] + bounds.maxX) / 2
  assert.ok(ray(gap, 1.5, true).intersectObjects(panels).length, 'no exposed slab beside the balcony')
})

test('the plaster and trim leave each real window and the entire balcony passage open', () => {
  for (const window of previewApartment.windows) {
    const wall = previewApartment.walls.find(item => item.id === window.wallId)!
    const courtyard = wall.from[1] === bounds.maxZ
    const direction = courtyard ? -1 : 1
    const center = wall.from[0] + direction * (window.offset + window.width / 2)
    for (const dx of [-1, 0, 1]) {
      const x = center + dx * (window.width / 2 - .025)
      for (const y of [window.sillHeight + .025, window.sillHeight + window.height - .025]) {
        assert.equal(ray(x, y, courtyard).intersectObjects([...panels, ...surrounds]).length, 0, window.id)
      }
    }
    for (const side of [-1, 1]) {
      const jamb = ray(center + side * (window.width / 2 + .05), window.sillHeight + window.height / 2, courtyard)
      assert.ok(jamb.intersectObjects(panels).length, window.id)
      assert.ok(jamb.intersectObjects(surrounds).length, window.id)
    }
  }
})
