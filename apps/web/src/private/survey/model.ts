import { HomeSurveySchema, type Apartment, type ArchitectureVariant, type Fixture, type HomeSurvey, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { defaultDemoFixtures, demoAssets } from '../../data/demo-catalog.ts'
import { ensureEditor, getActiveArchitecture, selectArchitecture, type EditorSnapshot } from '../../editor/model.ts'
import { previewScene } from '../../lib/preview-scene.ts'
import { measuredApartment } from './geometry.ts'
import { design, installed, roomEdges } from './furnish.ts'

/** Only newly opted-in templates pass here. Never read a public browser layout
 * or change a stored private design when the demonstration later changes. */
export function furnishedTemplate(reference: ProjectSnapshot): EditorSnapshot {
  if (reference.apartment.id !== 't3-template' || reference.editor) return ensureEditor(reference)
  const preview = previewScene(reference, defaultDemoFixtures)
  const snapshot = ensureEditor({
    ...preview,
    apartment: { ...preview.apartment, id: 't3-demo-reference' },
    assets: [...reference.assets, ...demoAssets.filter(asset => !reference.assets.some(saved => saved.id === asset.id))
      .map(asset => ({ ...asset, repoPath: 'apps/web/public' + asset.url }))],
  })
  const original = getActiveArchitecture(snapshot)
  original.name = 'Demo · T3'
  original.layouts[0].name = 'Demo'
  return snapshot
}

function newArchitecture(apartment: Apartment, survey: HomeSurvey): ArchitectureVariant {
  const fixtures = installed(apartment, survey)
  return {
    id: 'measured-home', name: survey.title.slice(0, 80), apartment, survey, partitionWallIds: [],
    activeLayoutId: 'home', layouts: [
      { id: 'current', name: 'Estado actual', fixtures },
      { id: 'home', name: 'Casa', fixtures: design(apartment, fixtures, false) },
      { id: 'guest', name: 'Airbnb', fixtures: design(apartment, fixtures, true) },
    ],
  }
}

function recalibrate(previous: ArchitectureVariant, apartment: Apartment, survey: HomeSurvey): ArchitectureVariant {
  const prior = newArchitecture(previous.apartment, previous.survey!)
  const updated = newArchitecture(apartment, survey)
  // Refit built-ins, keep relative user edits to movable pieces, and preserve
  // removals, duplicates, custom assets, finishes and authored partitions.
  const layouts = previous.layouts.map(layout => {
    const baseline = layout.fixtures.some(item => item.id === 'guest-bed') ? 'guest' : layout.id
    const before = prior.layouts.find(item => item.id === baseline) ?? prior.layouts[1]
    const after = updated.layouts.find(item => item.id === baseline) ?? updated.layouts[1]
    const fixtures = layout.fixtures.map((item): Fixture => {
      // Planning can change the model inside a fixed installation. Its slot
      // still belongs to the same measured appliance or cabinet.
      const match = (other: Fixture) => other.id === item.id && (other.assetId === item.assetId
        || (item.mobility === 'fixed' && !!item.dimensions && other.mobility === 'fixed'))
      const old = before.fixtures.find(match), fitted = after.fixtures.find(match)
      if (old && fitted && old.roomId === item.roomId) {
        const position = item.position.map((value, i) => value + (fitted.position[i] - old.position[i])) as Fixture['position']
        const rotation = item.rotation + (fitted.rotation - old.rotation)
        return { ...item, position, rotation, ...(fitted.dimensions ? { dimensions: fitted.dimensions } : {}) }
      }
      const from = roomEdges(previous.apartment, item.roomId), to = roomEdges(apartment, item.roomId)
      const [x, y, z] = item.position
      // Changing only partition thickness moves the kitchen axis. Keep even
      // unmatched, user-added kitchen pieces anchored to its finished face.
      if (item.roomId === 'kitchen' && (survey.inputs.bathAisleWidth || previous.survey!.inputs.bathAisleWidth)) {
        const face = (a: Apartment) => {
          const wall = a.walls.find(w => w.id === 'bathroom-south')!
          return wall.from[1] + wall.thickness / 2
        }
        return { ...item, position: [x + (to.west - from.west), y, z + (face(apartment) - face(previous.apartment))] }
      }
      return { ...item, position: [x + (to.west - from.west), y, z + (to.north - from.north)] }
    })
    // Add the new module only on first fitting. A later intentional removal
    // must survive a recalculation, just like removals of other appliances.
    if (survey.inputs.boilerReturnLength && !previous.survey!.inputs.boilerReturnLength &&
      fixtures.some(f => f.id === 'k-oven') && !fixtures.some(f => f.id === 'k-prep')) {
      fixtures.push(after.fixtures.find(f => f.id === 'k-prep')!)
    }
    if (previous.apartment.id !== 't3-visit' && apartment.id === 't3-visit') {
      for (const item of after.fixtures) {
        if (item.roomId === 'closet' && !fixtures.some(f => f.id === item.id)) fixtures.push(item)
      }
    }
    return { ...layout, fixtures }
  })
  const partitions = previous.apartment.walls.filter(wall => previous.partitionWallIds.includes(wall.id))
  return { ...previous, apartment: { ...apartment, walls: [...apartment.walls, ...partitions] }, survey, layouts }
}

export function applySurvey(snapshot: ProjectSnapshot, input: unknown, profile?: 'visit'): EditorSnapshot {
  const current = furnishedTemplate(snapshot), active = getActiveArchitecture(current)
  const survey = HomeSurveySchema.parse(input)
  const visit = active.apartment.id === 't3-visit'
  const apartment = measuredApartment(survey, visit || profile === 'visit')
  const architectures = current.editor.architectures
  const editing = (active.apartment.id === 't3-measured' || visit) && active.survey
  if (!editing && (active.apartment.id !== 't3-demo-reference' || architectures.some(a => a.id === 'measured-home'))) {
    throw new Error('Select the surveyed architecture to revise its measurements')
  }
  const next = editing ? recalibrate(active, apartment, survey) : newArchitecture(apartment, survey)
  return selectArchitecture({ ...current, editor: { ...current.editor,
    architectures: editing ? architectures.map(arch => arch.id === active.id ? next : arch) : [...architectures, next],
  } }, next.id)
}
