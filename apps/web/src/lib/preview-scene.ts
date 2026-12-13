import type { Fixture, ProjectSnapshot } from '@t3-designer/scene-schema'
import { previewApartment, previewLayout, previewPlacement, previewSections } from '../data/demo-preview.ts'
import { rebuildApartmentGeometry } from '../editor/model.ts'

/** Apply the public preview before building collision and navigation data. */
export function previewScene(reference: ProjectSnapshot, fixtures: Fixture[]): ProjectSnapshot {
  const snapshot = { ...reference, apartment: previewApartment, placement: previewPlacement, fixtures: previewLayout(fixtures) }
  delete snapshot.editor
  snapshot.geometry = rebuildApartmentGeometry(snapshot)
  snapshot.geometry.contextSections = { ...reference.geometry.contextSections, ...previewSections }
  return snapshot
}
