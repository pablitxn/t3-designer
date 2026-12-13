import { ApartmentSchema, SCENE_SCHEMA_VERSION } from '@t3-designer/scene-schema'
import { demoGeometry, reported } from './t3-geometry.ts'

export const t3Apartment = ApartmentSchema.parse({
  schemaVersion: SCENE_SCHEMA_VERSION,
  id: 'demo-t3',
  name: 'T3 · Demonstration apartment',
  units: 'meters',
  coordinateSystem: { x: 'east', y: 'up', z: 'south' },
  ...demoGeometry,
  metadata: {
    source: 'Generalized demonstration model. The public plan is rendered from this model; supplied reference documents and identifying metadata are not included.',
    description: 'Reusable authored apartment geometry with preserved illustrative area values and furnishings. Local dimensions and placements remain approximate; this demo is not a property diagnosis or survey.',
    reportedCarrezArea: reported.carrez,
    reportedBasementArea: reported.basement,
    assumptions: [
      'All polygon coordinates, wall lengths, thicknesses, heights, opening sizes, offsets, door swings, and balcony dimensions are estimated.',
      'Estimated clear spans: bedroom depth 3.50 m, west strip width 2.20 m (revised for U kitchen), closet width 1.10 m, WC width 0.72 m, balcony width 2.40 m. Remaining dimensions follow from reported areas.',
      'Estimated floor areas between wall faces total 49.18 m², excluding thresholds. The room polygons extend to wall axes for continuous finishes. This reconstruction is not a survey or a Carrez certificate.',
      'Wall height 2.70 m (estimated to accommodate observed utility recess above doors), exterior thickness 0.18 m, interior thickness 0.10 m, door height 2.04 m, and door widths 0.55–0.73 m are assumptions.',
      'Openings combine the schematic with visual evidence: bedroom portals widened apart, WC access confirmed, kitchen passage and balcony access observed. Unseen leaf swings remain estimates.',
      'The kitchen has a cased opening to the living room. Its estimated clear depth is 1.936 m, allowing two 0.60 m cabinet runs and a roughly 0.74 m nominal aisle before handles and appliances. Actual clearances require measurement.',
      'Material colors and surface grain are visual approximations. Wear/damage is selectively represented, not a complete condition survey.',
      'Stored plan axes use the historical east/south labels: +X is drawing-right, +Z is drawing-down, +Y is up. The drawing arrow is not a surveyed compass alignment. The separate apartment-placement transform provisionally aligns the living/kitchen to the southwest courtyard and bedrooms to the northeast as an illustrative placement.',
    ],
    unresolved: [
      'Surveyed wall lengths, angles, thicknesses, ceiling heights, and true room shapes are unavailable.',
      'Window presence/type is visually observed, but exact positions, dimensions and sill heights require measurement.',
      'Balcony French door and metal railing are visible in V04; exact balcony proportions and rail spacing remain estimates.',
      'Door dimensions, exact offsets and hidden hinge details need measurement. Model is photo-aligned rather than surveyed.',
      'The 8.54 m² basement is an illustrative annex area outside the apartment total but has no plan, location, or level data; it is not reconstructed.',
    ],
  },
})
