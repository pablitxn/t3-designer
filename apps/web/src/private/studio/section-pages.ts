import { allowPrefetch, workspacePage } from '../workspace-pages'
import type { Section } from './navigation'

export const ApartmentEditorPage = workspacePage(() => import('../../editor/ApartmentEditor').then(module => module.ApartmentEditor))
export const HomePlanning = workspacePage(() => import('../planning/HomePlanning').then(module => module.HomePlanning))
export const Dossier = workspacePage(() => import('./Dossier').then(module => module.Dossier))
export const RenovationTour = workspacePage(() => import('../../editor/RenovationTour').then(module => module.RenovationTour))
export const Walkthrough = workspacePage(() => import('../../walkthrough/Walkthrough').then(module => module.Walkthrough))

/** Match the mounted page's import, including direct entry through Planning.
 * Models and private data still wait for navigation. */
export function preloadSection(section: Section) {
  if (!allowPrefetch()) return
  if (section === 'planning') return HomePlanning.preload()
  ApartmentEditorPage.preload()
  if (section === 'info') Dossier.preload()
  if (section === 'renovations') RenovationTour.preload()
  if (section === 'walkthrough') Walkthrough.preload()
}
