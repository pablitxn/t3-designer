# T3 asset review · 12 December 2026

This local review covers 18 current fixture models and three new public gallery
revisions. The [authoring workflow](../workflows/blender.md#catalog-models-and-previews)
describes the build. The [library render](../../assets/blender/current-assets.png)
shows the 18 apartment models together. No publication or deployment was performed
as part of this review.

## Decisions and evidence

- The apartment references support the inset steel sink and drainer, a square
  oak table with flush legs, a reeded vanity beside a front loader, glass blocks
  and a tubular towel rail. The hidden joints, rear surfaces, control readings,
  material parameters and textile tension are interpretations. The nominal
  envelopes, origin, facing, mobility and placements are unchanged. Reference
  imagery was kept out of the models and public directory.
- The gallery adds STRANDMON v2, DYVLINGE v3 and FÅGELFJÄLLET v2. The four
  earlier workshop entries and their hashes are unchanged. The new revisions
  retain the source dimensions, provenance and draft status. DYVLINGE v3 keeps
  the correction flag pending an independent reference check. The bed stays
  an open frame. The new studies do not certify manufacturing accuracy.
- Reimporting DYVLINGE v2 into Cycles produced black fabric. The archived GLB
  points its color and normal slots at the same image. Disconnecting just those
  normal inputs in a diagnostic scene restored the beige fabric. The local
  comparison shows that diagnostic view by default and offers the unmodified
  import. The new export uses separate color, normal and packed data textures.
- Checked all 21 forms in front and rear/underside clay views. Reviewed all three
  gallery meshes from six additional WebGL angles, including underneath. Checked
  framing at 1440 × 1000 and 390 × 844. The studio uses its own lighting and
  contact shadows. The apartment retains the time-dependent sun. The mirror uses
  environment reflections, so it cannot reproduce an exact view of the room.

## Size and rendering cost

Each column sums one file per distinct model. The active set excludes previews
and retained gallery history. The historical files still ship with the gallery.
The default apartment includes 21 instances of 18 models. Gallery furniture only
appears when added to a layout.

| Set | GLB bytes | Triangles | Material slots | Embedded images |
| --- | ---: | ---: | ---: | ---: |
| Apartment before | 9,266,588 | 137,380 | 72 | 8 |
| Apartment after | 7,082,580 | 111,552 | 84 | 48 |
| Gallery defaults before | 4,421,064 | 188,092 | 11 | 2 |
| Gallery defaults after | 2,594,536 | 67,588 | 14 | 10 |
| Combined before | 13,687,652 | 325,472 | 83 | 10 |
| Combined after | 9,677,116 | 179,140 | 98 | 58 |

The active set uses 29.3% fewer bytes and 45.0% fewer triangles. Shared satin
hardware uses vertex colors. The separate finish maps increase texture count.
In the furnished viewer the renderer reported 24 textures before and 64 after.

### Matched local WebGL checks

Chromium on Apple M4 with ANGLE Metal, 1284 × 926 viewport, 1284 × 814 canvas,
DPR 1, vertical FOV 61°, cutaway, 12 December at 14:00 GMT+1. Both runs use the
same viewer and service details. Only the apartment GLB responses change.
For each view the camera moved ±7 cm along X over 59 animation frames. Discarded
the first ten intervals and took the median of three run medians per version.
The interval includes frame scheduling. It is not a GPU timer or a device budget.

| View | Camera → target in metres | Draw calls before → after | Rendered triangles before → after | Interval in ms before → after |
| --- | --- | ---: | ---: | ---: |
| Kitchen | (1.42, 1.58, 7.77) → (1.03, 1.155, 6.66) | 2,085 → 2,122 | 553,679 → 410,623 | 16.7 → 17.2 |
| Bathroom | (2.04, 1.491, 5.559) → (1.06, .77, 5.26) | 1,485 → 1,522 | 386,597 → 318,457 | 16.7 → 16.7 |
| Sink | (2.015, 1.54, 7.53) → (.5, .84, 7.31) | 1,163 → 1,202 | 423,147 → 329,291 | 16.7 → 16.7 |

Kitchen run medians ranged from 16.5 to 17.5 ms before and 16.6 to 23.7 ms
after. The higher cost and variation merit checking on lower-powered devices.
In the matched kitchen captures, the median 8 × 8 luma deviation in the sink
region (normalized corners 0, .56 to .27, .87) increased from 3.49 to 4.59.
The fraction of frame pixels with any channel at least 250 rose from 6.84%
to 8.19%. These are diagnostic observations, not fidelity scores.

## Validation

- Local Blender 5.3.1 built the library, preview images and gallery revisions.
  The pinned 5.2.3 worker was not exercised. Blender warned about the future
  removal of `use_nodes` and shared sampler selection for packed channels.
- `python3 scripts/blender/validate_current_assets.py` passed for all 18 fixtures.
  `pnpm blender:validate` passed for 4 tracked Blender files and 23 tracked GLBs.
  Its tracked-file scope excludes the three new GLBs until added to Git.
  The catalog inspector covered all 25 fixture and gallery GLBs. Direct
  `audit_glb` checks also verified all three new envelopes, baked transforms,
  floor pivots and embedded resources. All 35 Blender Python unit tests passed.
- `pnpm scene:verify` verified five snapshots, eight rooms, 21 placements and
  99 buildings. Historical apartment and context reference scenes were left at
  their existing checkpoints.
- The web package passed lint, type checking and all 227 unit tests. The full
  Vite build in a temporary directory passed its public artifact scan. Vite
  reported the large chunk warning. The three production demo tests passed.
- Playwright passed 10 targeted catalog, history and layout cases, 12 anonymous
  gallery cases and six SwiftShader cases for orbit and error recovery across
  desktop and two emulated touch widths. A separate Metal check placed all three
  new GLBs, reloaded and opened the walkthrough. All three kept their coordinates.
  Hiding the washer removed its cap. Test-only browser probes were retried after
  a renderer readiness race and an interrupted run. Three.js logged a Clock
  deprecation warning. The local Vite favicon request returned 404.
- `pnpm audit:public`, `pnpm audit:english` and `git diff --check` cover their
  configured file sets. English scanning uses selected phrases in tracked files.
  Manual review covered the new scripts, tests and technical notes. Localized
  UI text, external product names, archived evidence, French catalog labels
  and existing Spanish manifest notes retain their original roles.
- No physical mobile device, production endpoint, private generation job, full
  cross-browser matrix or remote pull request was tested in this review.
