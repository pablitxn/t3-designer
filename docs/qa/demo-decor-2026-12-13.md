# Objects and colour in the public demo

## References and scope

The twelve additions bring the optional catalog to 23 models and 35 saved
revisions. The apartment still starts with 21 fixtures. All new models are
independent studies. The IKEA Spain listings were checked on 13 December 2026.
Sizes below give the model width × height × depth in centimetres. Profiles,
finishes, hardware, foliage and patterns include artistic estimates.

| Reference | Size | Interpretation |
| --- | --- | --- |
| [IKEA PS LÖMSK](https://www.ikea.com/es/es/p/ikea-ps-lomsk-sillon-giratorio-infantil-blanco-beige-rojo-30609237/) | 59 × 82 × 62 | White shell, pleated hood and red seat. The 82 cm height includes the canopy. |
| [IKEA PS 2026](https://www.ikea.com/es/es/p/ikea-ps-2026-mesa-auxiliar-rojo-oscuro-80621067/) | 50 × 71 × 40 | Dark red tray at 51 cm with a raised handle. The folding mechanism is static. |
| [MAMMUT](https://www.ikea.com/es/es/p/mammut-taburete-infantil-interior-exterior-amarillo-20382324/) | 35 × 30 × 35 | The seat is 30 cm across. Depth follows the published width by symmetry. |
| [MONSTERA](https://www.ikea.com/es/es/p/monstera-planta-ceriman-30349490/) | 68 × 65 × 64 | Height follows the listing. Leaf spread and the fluted blue pot were designed for this scene. |
| [SANSEVIERIA](https://www.ikea.com/es/es/p/sansevieria-trifasciata-planta-sansevieria-00421029/) | 29 × 40 × 26 | Height follows the listing. Leaf spread and the orange pot were designed for this scene. |
| [RÖDALM](https://www.ikea.com/es/es/p/rodalm-marco-efecto-roble-60566401/) | 52 × 72 × 3 | Oak-effect rails around Orbit, an original print with blue arches and orange circles. |
| [FISKBO](https://www.ikea.com/es/es/p/fiskbo-marco-negro-50295655/) | 43 × 53 × 1 | Black rails around Tide, an original print with a yellow sun and cobalt waves. |
| [ELSYSTEM](https://www.ikea.com/es/es/p/elsystem-alfombra-pelo-corto-multicolor-30580922/) | 133 × 0.7 × 195 | Original patchwork inspired by the reference. The 7 mm pile profile uses a bound edge. |
| [LOHALS](https://www.ikea.com/es/es/p/lohals-alfombra-natural-10504024/) | 230 × 1.4 × 230 | Round jute rug with a procedural weave and a 14 mm profile. |
| [VARMBLIXT](https://www.ikea.com/es/es/p/varmblixt-lampara-mesa-pared-led-naranja-vidrio-redondo-80499199/) | 30 × 11 × 30 | Table orientation. The ring has a constant emissive finish without a light or switch. |
| [PÄRLHÄGG](https://www.ikea.com/es/es/p/parlhagg-florero-jarron-rosa-claro-30637725/) | 10 × 14 × 10 | The pink vase uses a curved profile, a rolled lip and a recessed opening. |
| [KONSTRUNDA](https://www.ikea.com/es/es/p/konstrunda-adorno-negro-10613546/) | 26 × 10 × 22 | The black bowl has an asymmetric rim and a polished surface. |

## Placement review

- The gallery and furniture panel filter the same five categories. Filters
  affect the list only. All twelve additions use new version 1 fixture keys.
  A comparison against the earlier local build found the first 23 revision
  records unchanged, including the SHA-256 hashes of all their files.
- Both prints were moved through all eight rooms and reloaded. The placement
  checks cover the full width of each print, the wall normal, a 1 mm gap,
  openings and the transformed preview shell. In the cutaway view the wall
  behind each print remains visible up to 2.04 m. The physical walls are unchanged.
- The three tabletop objects fit together on the original low table. Their
  displayed base is 49.5 cm with the table present. Moving them past an edge or
  removing the support restores floor height. The stored height stays fixed.
- Both rugs use the overhead orthographic image for the width and depth
  overlay. The side view retains the thickness. Walkthrough tests compare the
  blockers with and without rugs, then place a chair on the same coordinates.
- Free placement still permits overlaps with other objects. The editor does
  not certify mounting, furniture clearances or a real installation.

## Visual review and cost

Blender produced 12 self-contained GLBs and 36 square 512 px previews.
The GLBs total 4,553,540 bytes, 65,280 triangles and 39 embedded images.
The 48 files together total 10,169,664 bytes. All geometry uses metre units
and a centred bottom pivot. The new files contain no external resources.

An offline Three.js review included five single-sided clay views, albedo and
two lit views per model. Chrome loaded each model in the individual viewer.
Close views of the cutaway exposed a missing wall behind the art. The final
review confirmed both supporting spans and the placement of the lamp, vase
and bowl. All twelve models also loaded together in the walkthrough after
reloading the saved arrangement. The default apartment requested none of
the optional GLBs.

On Chrome with ANGLE Metal on an Apple M4 at 1120 × 646 and DPR 1, the same
apartment camera went from 563 to 629 draw calls, 372,694 to 503,302 rendered
triangles and 65 to 104 textures after adding these twelve objects. Median
frame interval went from 16.7 to 17.1 ms over 26 frames with a small camera
movement. This local sample includes scheduling. Mobile checks used a
390 px browser viewport. Hardware performance on phones remains unmeasured.

## Validation and language

- The web type check, ESLint and 269 web unit tests passed before the final
  help text and its mobile assertions. Under high load the repeated type
  check was stopped after 11 minutes, before the chained lint step. These
  two checks remain unconfirmed for the last copy change. Unit tests cover
  packaged hashes, metric envelopes, pivot locations, material maps,
  local storage, mounting, surface placement and walkthrough collision.
- All 14 Playwright tests for public assets, arrangement controls and layout
  persistence passed on the initial run. After adding contextual placement
  help, the mobile checks passed, including the two new help messages.
  The repeat run passed 12 of 14. The reload and multi-object selection tests
  at `demo-layout.spec.ts:45` and `:84` exceeded 30 seconds, including on a
  focused retry under heavy host load. Neither reported a mismatched value.
  The last run did not complete those flows within the original time budget.
- The production demo suite passed all three tests. An offline browser check
  covered the 35 version images, selectors and GLB links, plus restoring all
  23 choices together. Both checks preceded the contextual help copy.
- `pnpm scene:verify` verified five snapshots. The 35 Blender Python tests
  and `pnpm blender:validate` passed. The latter checks tracked assets only.
  The art director's `inspect_glb.py` also checked every new catalog GLB.
- `pnpm audit:public` and the separate built-output audit passed. Vite still
  warns about JavaScript chunks over 500 kB. No deployment was performed.
- `pnpm audit:english` checks a bounded phrase list. Manual review covered
  the new technical prose, names and localized copy. The product names,
  Spanish and French interface text, fixture inputs and localized browser
  assertions are intentional. No remote pull request was created or reviewed.
