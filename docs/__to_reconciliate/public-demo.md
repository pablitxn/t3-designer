# Public demo: furniture placement and object history

The standalone demo works without an account or API. In the full application,
`/` and demo bookmarks check `GET /api/me` before loading a scene. Only a
confirmed guest sees the demo. A signed-in visitor goes to **My projects**.
An unavailable session service offers a retry without loading the demo.

Open **Apartment → Rearrange furniture** to edit the demo layout. Select furniture in
the scene or the floating catalog, then drag it or use the rotation buttons.
To move with the keyboard, select an object and focus the viewer. Arrows move
it and R rotates it. The catalog includes 21 apartment objects and 23 optional
models. Filter the latter by furniture, plants, art, rugs or decor. Changing
filters preserves the layout. **In the scene** adds or removes each object.
Selecting an absent object adds it at its original catalog placement. The
starting layout includes twelve editable catalog pieces. Other models are optional.
Floor plan and perspective share one renderer, camera state and solar lighting;
opening the furniture or sunlight panel keeps the current view. Expand the
viewer to give the scene more room. The catalog and keyboard controls remain
available when WebGL is unavailable, with no rendered placement preview.

## View settings

The browser remembers apartment and building cameras and layers, the building
study mode, and the walkthrough eye height, field of view and sensitivity.
Open **User options → Settings → Reset view settings** to restore these
choices, the theme, icon family and solar timeline design. The selected
workspace, furniture edits, energy study, avatar and privacy choices are
preserved.

## Placement and persistence

- Asset/fixture `mobility` metadata distinguishes movable furniture from fixed
  installations; see [asset mobility](asset-mobility.md). The published fridge,
  microwave, low table and all 23 gallery drafts can move. Plumbing, fitted
  cabinets, heating and other installations have fixed positions. All catalog
  objects can be included or removed independently of their mobility.
- Public edits preserve object identity, assets, stored elevation and architecture.
  Movement snaps to 10 cm. Arrows move 10 cm, Shift+arrows 50 cm and R rotates 90°.
  Escape cancels an active drag. A completed drag is one undo step. Ctrl/Cmd+Z
  and Ctrl/Cmd+Shift+Z undo/redo up to 50 in-session edits.
- Drop a framed print in a room to snap it to a solid wall. Turning a print
  follows the next available wall orientation, skipping doors and windows.
  Both rugs remain walkable. VARMBLIXT, PÄRLHÄGG and KONSTRUNDA start on the
  low table. They also rest on LISABO, MICKE, HEMNES and KALLAX when their full
  footprint fits. If a support moves away or is hidden, the pieces stay at
  their horizontal coordinates and return to floor height.
- The normal apartment view and walkthrough use the same modified fixtures.
  The building/site reference and downloadable baseline snapshots remain canonical.
- Version 2 stores allowlisted IDs for hidden originals and every active catalog
  piece, plus changed positions/rotations, under the existing
  `t3-designer.demo-layout.v1` key. Previously saved version 2 layouts retain their
  exact membership. Version 1 placement overrides load on the starting layout
  and migrate on the next saved change. No private project, model URL, free text or account
  identifier is written. Public edits are never sent to the API or analytics.
- Reload restores the layout; same-origin tabs synchronize changes. The most
  recent completed edit wins. Undo/redo history is not persisted and is reset
  when another tab changes the layout.
- **Restore original layout** removes only that key and restores the furnished
  starting layout. It preserves
  language, theme, consent and all unrelated storage.
  Reset itself can be undone during the current session.
- Invalid JSON, unsupported versions, unknown catalog IDs, movement of fixed
  objects, non-finite values and outside-room placements are rejected. Each saved
  override includes its original placement. For the wall calibration, six known
  earlier placements migrate by exact ID, position and rotation. Moves retain
  their relative position within the destination room. Rotations in place use
  the new starting point. Other baseline mismatches trigger recovery and the
  stale override is ignored.
- Storage denial/quota errors leave the editor usable and visibly report that
  changes are temporary. They never claim successful persistence.

This is an approximate arrangement tool. It checks object centers against room
polygons, not full furniture footprints, collision-free paths, service connection
reach or access clearances. Moving furniture does not establish feasibility of
physical installation.

## Curated public history

`/#assets` contains 35 saved revisions across 23 products. Twelve have one
version, ten have two and DYVLINGE has three. Updated models identify their
predecessors with `derivedFrom`. DYVLINGE v2 and v3 still need visual correction.
All examples are independent approximations.

The [twelve additional objects](demo-decor-2026-12-13.md) include
three playful pieces of furniture, two plants with custom pots, two original
prints, two rugs and three tabletop pieces. The top view replaces the front
view for rugs to show width and depth. The side view retains the thickness.

The eight second editions use IKEA Spain measurements checked on 13 December 2026.
Version 2 is selected by default. Use the history to compare the earlier mesh,
material response and construction details at the same physical size.
The [catalog review](demo-furniture-2026-12-13.md) records their sources,
dimensions and estimates. The starting layout pairs MICKE with MARIUS in the
second bedroom and places HEMNES beside the bed in the first. KALLAX faces into
the second bedroom. The living room starts with KLIPPAN, STRANDMON and GLADOM,
plus ELSYSTEM and RÖDALM. LISABO and EKRAR have optional placements in the living
room and closet respectively.

`apps/web/src/data/public-assets.ts` is the allowlisted public metadata; ES/EN/FR
descriptions explain provenance and limitations. `apps/web/public/demo-assets/`
contains selected model GLBs, perspective/front/side PNGs and a hash catalog.
Public files omit private identifiers, raw prompts, jobs, uploaded references,
account data, source requests and workshop logs. The gallery does not call
`/api/assets`, `/api/jobs` or any other private API.

`apps/web/src/data/demo-catalog.ts` adds each product's latest curated revision
to the apartment catalog. Layout storage keeps the original fixture IDs
(including `demo-strandmon-v1`, `demo-dyvlinge-v2` and `demo-klippan-v1`) so existing
placements survive a model update. The new meshes retain the original footprint
and floor pivot. See the [Blender workflow](../workflows/blender.md#catalog-models-and-previews)
for rendering the apartment thumbnails and gallery views.

The create/sign-in links target `/app/assets`; project links target `/app`.
Existing authentication returns visitors to their requested destination after
login. Public layouts do not silently become private projects. Private project
creation, architecture/layout alternatives and server persistence retain their
existing behavior. Production account invitations and generation availability
remain controlled by the [deployment configuration](../deployment.md).

## Verification

Run `pnpm check`, then the public browser tests:

```sh
T3_E2E_PORT=4193 pnpm --filter @t3-designer/web exec playwright test \
  demo-layout.spec.ts demo-drag.spec.ts public-assets.spec.ts --workers=1
```

`demo-drag.spec.ts` uses real SwiftShader WebGL and pointer events in plan and
perspective. `demo-layout.spec.ts` covers persistence, undo/redo, reset, locked
installations, invalid positions, denied storage, tab synchronization and mobile
overflow. Gallery tests verify available revisions, login boundary, languages and
mobile layout; unit tests verify packaged hashes and allowed files.

Before publishing the combined release, also run the full E2E, analytics and real
account suites described in [deployment](../deployment.md). After publication,
verify the actual public pages and assets, local reload/reset, and anonymous 401
responses on private APIs. A successful local build alone is not a deployment.
