# Demo scale and landscape review · 12 December 2026

## What changed

The eight reference areas had been assigned to polygons ending on wall
axes. Centering the actual walls on those edges reduced the free floor by
4.7242 m², or 9.61% of the stated area. A separate integration of the wall
rectangles over the previous snapshot at `009ed80` and the regenerated
snapshot produced these results. Both runs exclude thresholds, skirting
and furnishings. Values below are in square meters.

| Space | Previous model | Revised model | Plan |
| --- | ---: | ---: | ---: |
| Living room | 15.2954 | 16.39 | 16.39 |
| Bedroom 1 | 10.8672 | 11.81 | 11.81 |
| Bedroom 2 | 8.4768 | 9.32 | 9.32 |
| Kitchen | 3.7005 | 4.26 | 4.26 |
| Bathroom | 2.7952 | 3.21 | 3.21 |
| Entrance | 1.8872 | 2.26 | 2.26 |
| WC | 0.6428 | 0.87 | 0.87 |
| Closet | 0.7907 | 1.06 | 1.06 |
| **Interior** | **44.4558** | **49.18** | **49.18** |
| Balcony, separate | 1.0440 | 1.26 | 1.26 |

The [calibration](../model/apartment-geometry.md) retains meter units,
nominal fixture sizes and estimated wall thicknesses. Several clear spans
anchor the fit. Many shapes can satisfy the same areas. Individual lengths,
opening positions and building registration still need field measurements.
The [plan](../reference/t3-plan.png) includes a 5 m scale bar.

An intermediate route test caught interference between the second bedroom
passage and the closet door. Moving the estimated passage 12 cm restored
access. Six recognized old fixture placements migrate to the new room
coordinates. The arrangement tool checks object origins and cannot guarantee
full furniture clearance. In landscape orientation only, the reference tour
now starts at a 60° vertical field of view instead of 70°. The camera setting
remains adjustable and is independent of the fit.

## WebGL observations

Local Chromium with SwiftShader rendered the public routes at 1250 × 850
CSS pixels, DPR 1, with shadows enabled. The daytime reference used 14:00
in Europe/Paris on 12 December 2026. Setting the time control to 21:00
activated the night view. The apartment layer switch added the landscape
and removed the grid. The tour was checked after all model placeholders
cleared. No WebGL context loss or page errors occurred on this pass.

- Building camera at (−49, 39, 51), target (0, 7, 0), 36° vertical field.
  Additional positions included (−27, 12, 16), (48, 34, −52), (53, 41, 46),
  (−55, 39, −50), (0, 31, 72) and (−85, 70, 100).
- Tour cameras covered the initial living room view, balcony at
  (4.254, 1.58, 7.648), bedroom at (2.1, 1.58, 1.2) and kitchen at
  (3.6, 1.55, 7.778). Interior comparisons include the camera change.
- Planting seed 143, leaf seed 983, ground seed 715, sky seed 902 and
  window seed 4527 keep the views reproducible. Tree clearance tests
  also used seeds 7 and 4294967295 and a fully occupied plot.
- The landscape has no separate grading pass. Diagnostics isolated
  albedo, direct illumination, single-sided clay and the scene without
  trees or neighborhood details. Opposite footprint windings required
  reversing panel and gable edges. The final clay and lit views were
  rerendered after the fix. The decorative layers never cast shadows.
  See the [solar limits](../model/solar-model.md#landscape-in-webgl).
- The 8 × 8 median local luminance contrast rose from 0.43 to 4.28
  in the overview and from 0.44 to 3.82 in the balcony region
  (0.23, 0.28) to (0.72, 0.63). Overview saturation rose from 0.084
  to 0.209. The first luminance percentile fell from 58.8 to 14.1.
  Pixels with any channel at least 250 fell from 19.9% to 0.04%.
  Around the visible sun, mean luminance at radii 10, 25 and 50 pixels
  fell from 234.4 to 225.7 to 205.0. These describe the renders only.
- Before the winding correction, moving the projection 0.3 pixels
  horizontally gave mean absolute luminance changes of 1.72, 1.12 and
  1.36 on a 0–255 scale for overview, opposite orbit and close facade.
  This small sweep does not establish stability during continuous motion.
- The full daytime overview reported 4,008 calls, 679,729 triangles,
  1,568 geometries and 71 textures, including shadow work. The balcony
  view reported 111 calls and 78,455 triangles. The overview used a
  4096² directional shadow map. Warm diagnostic renders with static
  shadows took 0.69–1.17 s including software rendering and PNG readback.
  No hardware GPU timings or mobile frame rates were measured.

## Local checks and scope

- `cd apps/web && node --test --test-concurrency=2 test/*.test.ts` passed
  237 tests including all eight routes, area and opening checks, layout
  migration, planted-site clearance and roof winding.
- `pnpm --filter @t3-designer/web typecheck`, `pnpm --filter @t3-designer/web lint`,
  `pnpm scene:verify` and `git diff --check` passed. Five generated snapshots
  agree on eight rooms, 21 fixtures and 99 buildings.
- `pnpm --filter @t3-designer/web exec vite build --mode demo --outDir <temporary-directory>`
  passed with the large-chunk warning above 500 kB. Running
  `node scripts/audit_public_artifacts.mjs --build <temporary-directory>`
  checked 972 files with zero failures.
- `pnpm audit:english` passed its bounded phrase check. Its tracked-file
  scan does not cover every new file. Manual review covered the technical
  prose, comments and test descriptions in this change. Spanish and French
  product strings, reference labels, evidence and existing API identifiers
  keep their original language or contract. The local comparison page
  uses Spanish for its intended reader.
- No unresolved baseline failure was observed in these checks. Concurrent
  theme and UI work was present in the checkout. The private viewer was
  type-checked but was not exercised in a signed-in browser. The full
  end-to-end suite, hardware profiling, remote PR metadata and deployment
  were outside this local review.

## Follow-up on the living room and exterior

The public reference now includes a pleated linen pendant with a warm
diffuser, two wall switches at 1.10 m, curtains and a balcony planter.
These are illustrative furnishings. They do not change the measured
areas, the 21 catalogued fixtures, the editable project data or the solar
calculation. A full reload starts with the lamp off. The tour and the
apartment share its state while the page stays open. The lamp uses an
inverse-square point light, a 6.5 m range and a 512 px shadow map per face.
The effect approximates a diffused bulb and has no photometric calibration.

The shared landscape adds tree crowns, planting beds, contact shading and
terrain detail. Tree shadows are drawn on the ground using the solar
direction. They do not enter the building shadow calculation. Exterior
details include slate and metal roofs, chimney stacks, plaster, window
reveals and variations in the glass and evening lights. The landscape
remains an interpretation of the site.

- Chromium using ANGLE Metal on an Apple M4 rendered the tour at 1250 × 850
  and DPR 1. The window view reported 128 calls and 118,221 triangles.
  At 21:00, with the camera at (2.85, 1.53, 4.31) aimed at (4.36, 1.52, 8.52),
  median luminance rose from 49.2 to 123.2 on a 0–255 scale. Pixels with a
  channel at or above 250 went from 0% to 2.12%. The ceiling and floor
  visibly responded to the light.
- A browser check covered the toolbar, the lighting panel, L and two E
  presses at the entrance switch. It checked the button state against
  the WebGL light intensity. After an initial input timing issue the
  driver sent relative pointer movements to the canvas with pointer lock
  disabled. The second switch, occlusion, reach, head clearance and routes
  to every room were checked in the navigation tests.
- Browser viewport checks at 320, 375, 390, 530, 940 and 1150 CSS pixels
  found no overlap between the light control and the other toolbar items.
  These checks do not measure performance on physical phones.
- The same web unit-test command passed all 244 tests. Type checking,
  lint, scene verification, the bounded English audit and whitespace
  checks passed. The demo build retained its chunk-size warning. Its
  public artifact scan checked 1,005 files with no failures. Manual
  review preserved the localized control labels in Spanish, English
  and French. The comparison page is local and uses Spanish.
- All eight local comparison views passed image decoding, slider keyboard
  and horizontal overflow checks at 390 and 1220 CSS pixels. Both the
  building and the apartment rendered at 14:00 and 21:00 in Chromium
  with SwiftShader and Metal. The final Metal overview reported 3,922
  calls and 785,755 triangles with the sun path visible.
- The Playwright case `furnished public reference` in
  `e2e/walkthrough.spec.ts` now checks the initial state, L at desktop
  width and the toolbar button at 390 px. All three SwiftShader runs hit
  the existing 30 s canvas visibility timeout before attempting the lamp
  controls, including a retry at lower load. The same test passed with
  Metal in 48.3 s using a local Chromium launcher. The project keeps its
  standard SwiftShader configuration, assertions and time limits.

## First temporary enlargement

The first preview used a provisional width increase of 8% and a
depth increase of 5%. The second factor leaves the rear walls inside
the building while keeping the courtyard facade fixed. These factors
remain the starting point in `apps/web/src/data/demo-preview.ts`.
The follow-up below adjusts individual walls and openings.
Heights, wall thicknesses, balcony dimensions, appliance sizes, camera
settings and walking speed stay unchanged.

Integration between wall faces gives 56.11 m² for the preview, including
18.67 m² in the living room and 4.87 m² in the kitchen. The corresponding
plan values remain 49.18, 16.39 and 4.26 m². This is a subjective spacing
adjustment pending measured spans. The dossier, area labels, serialized
scene, private designs and stored layout coordinates keep the reference
values. Both the apartment and walkthrough footers explain the difference.

- Chromium on Metal rendered the enlarged building, apartment and tour
  by day and night. The living room comparison uses the same camera
  height, orientation, field of view and offsets from the entrance corner.
  The local comparison page passed slider, image and overflow checks in
  Chromium at 390 and 1220 CSS pixels.
- All 247 web unit tests passed, including room areas, facade containment,
  fixture round trips, both wall switches and navigation to all eight
  rooms. All three `pnpm test:demo` browser cases passed with WebGL
  disabled, including furniture persistence across a reload.
- Web type checking, lint, `pnpm scene:verify`, `git diff --check` and
  `pnpm audit:english` passed. Manual review covered the new technical
  comments and tests, including files outside the tracked phrase scan.
  The scale notices remain localized product copy. The demo build kept
  its chunk-size warning. The public artifact audit checked 1,014 files
  with no failures. Counts include concurrent work in the checkout.
- The enlarged tour loaded under SwiftShader and reached the desktop
  screenshot. That run stalled during concurrent development-server
  reloads and was interrupted. The same furnished desktop/mobile test
  passed in 9.0 s against the isolated demo build with Metal. This
  leaves software-only screenshot performance unresolved.

## Bathroom, kitchen and door revision

The public preview adds 0.60 m along the west side of the service rooms
and moves the kitchen partition 0.16 m north. The bedroom partition moves
0.18 m north to allow circulation past the open WC and entrance doors.
The estimated clear interior area is now 59.39 m². The original reference
remains 49.18 m². This intentional difference is a temporary visualization
choice pending measured spans. Private projects and the published source
scene retain the reference dimensions.

The kitchen increased from 4.87 to 6.57 m² between wall faces. Its two
counters now have a nominal 0.99 m aisle, previously 0.83 m, excluding
handles. Two additional 0.60 m base cabinets follow the visibility of the
adjoining modules. The fridge has room beside the window. The 0.80 m
shower tray and glass screen share one edge. The drain faces the tiled
corner and the head is centered over the tray. The narrowest passage
between the vanity and glass is approximately 0.54 m.

| Door | Wall opening | Approximate clear width |
| --- | ---: | ---: |
| Main entrance | 93 cm | 86 cm |
| Living room | 100 cm | 94 cm |
| Each bedroom and bathroom | 90 cm | 84 cm |
| WC | 80 cm | 73 cm |
| Closet | 86 cm | 79 cm |
| Kitchen | 200 cm | 194 cm |

These widths account for the modeled jambs and panel edges at 90 degrees.
They exclude handles and the turning area in the hall. The front door
starts closed in the tour. The closet leaf swings into the closet. The
WC door still swings into the hall and can be closed for more space.

- Chromium on Metal rendered the fixtures in plan and first person.
  Camera-matched comparisons cover the shower, kitchen and bedroom
  openings. Selecting the bathroom and kitchen in the room picker
  placed the camera just inside each opening at 1.65 m. The living room
  lamp responded to L and to two presses of E at the wall switch.
  The local comparison page passed image, slider and overflow checks
  at 390 and 1220 CSS pixels.
- All 265 web tests passed with Node and two test workers, including
  access to all eight rooms with the main door open and closed, access
  to the bathroom recess, and recovery from blocked starting views.
  All three `pnpm test:demo` cases passed with WebGL disabled. The
  furnished desktop and mobile Playwright test passed against the
  isolated demo build with Metal. The software renderer limitation
  recorded above remains outside this check.
- Web type checking and lint, `pnpm scene:verify` (five snapshots),
  `pnpm audit:english` and `git diff --check` passed. Manual review of the
  new comments and test descriptions supplemented the bounded phrase
  scan. The three translated notices are product copy. The demo build
  kept its chunk-size warning. The artifact audit checked 1,046 files
  with no failures. Counts include concurrent work in the checkout.
