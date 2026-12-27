# Blender rendering and optional Codex connection

The project has two independent Blender workflows: a reproducible background
pipeline for validation/rendering, and an optional MCP connection for editing an
open Blender session. The background pipeline does not need the GUI, an add-on,
MCP, `uv`, telemetry consent or external asset providers.

See [architecture](../architecture/architecture.md) for the data contract and extension
boundaries, and [solar assumptions](../__to_reconciliate/solar-model.md) for the study's limits.

## Headless prerequisites

Use Node.js 24+, the repository's pinned pnpm, an installed Blender executable,
and Python 3.10+ for the asset audit and Python tests. Blender runs scene scripts
with its own bundled Python. The implementation has been exercised with Blender
5.2.2 LTS on macOS.

`scripts/blender/run.mjs` chooses the executable in this order: `BLENDER_BIN`,
`/Applications/Blender.app/Contents/MacOS/Blender` on macOS when present, or
`blender` on `PATH`. For another installation:

```sh
BLENDER_BIN=/path/to/blender pnpm blender:render
```

The runner starts a separate process with `--background`, `--factory-startup`
and `--python-exit-code 1`. `assemble_project.py` also requires background mode
and never works on the open GUI session.

## Export and verify scene data

```sh
pnpm scene:snapshot
pnpm scene:verify
```

The exporter validates the project against schema version 1, checks that declared
render assets exist, and writes deterministic JSON. The default instant is
**2026-09-26 at 15:00 in Europe/Paris**. No browser state or current clock is read.
Without `--output`, it refreshes four tracked files:

| File | Contents |
| --- | --- |
| `docs/snapshots/t3-apartment.json` | Apartment geometry and metadata |
| `docs/snapshots/current-fixtures.json` | Asset catalog and fixture placements |
| `docs/snapshots/building-site.json` | Geographic context and solar samples for the older exterior adapter |
| `assets/scenes/t3-project.json` | Complete project, placement, physical wall/floor/ceiling solids, context sections and solar data |

Run from the repository root. Export options are:

| Option | Behavior |
| --- | --- |
| `--date YYYY-MM-DD` | Paris calendar day; defaults to `2026-09-26` |
| `--time HH:MM` | Paris local time from `00:00` to `23:59`; defaults to `15:00` |
| `--occurrence reject\|earlier\|later` | Resolve a repeated autumn clock time; defaults to `reject` |
| `--output path.json` | Write only the combined project snapshot to this path |
| `--check` | Compare selected files with expected bytes; write nothing and fail if missing or stale |
| `--help`, `-h` | Show exporter help |

A nonexistent time during the spring clock jump is rejected. The selected instant
is stored exactly, including minutes outside a quarter-hour. Separate daily
samples advance every 15 real minutes, so they retain the missing/repeated civil
hour. `defaultFrame` identifies the closest sample for timeline adapters; the
combined builder uses the exact selected instant, not that sampled frame.

For a seasonal variant without replacing the tracked defaults:

```sh
pnpm scene:snapshot --date 2026-12-21 --time 15:00 --output artifacts/scenes/winter.json
pnpm scene:snapshot --check --date 2026-12-21 --time 15:00 --output artifacts/scenes/winter.json
```

`pnpm scene:verify` is shorthand for `scene:snapshot --check` with the defaults.
After changing a tracked snapshot to another date, verify with those same
arguments or regenerate the defaults before running `pnpm check`.

## Audit tracked assets

```sh
pnpm blender:validate
```

This runs ordinary Python: `scripts/blender/validate_assets.py`. It audits the
Git-tracked `.blend` and `.glb` files and writes
`artifacts/reports/assets.json`. Each `.blend` is opened in an isolated Blender
background process with automatic script execution disabled. The audit checks
loadability, external resources, GLB structure and catalog dimensions; file hashes
confirm that the `.blend` inputs remain unchanged. It does not save or render.

The audit accepts `BLENDER_BIN`, or explicit options when invoked directly:

```sh
python3 scripts/blender/validate_assets.py --blender /path/to/blender --report artifacts/reports/assets-custom.json
```

Without `--report`, direct invocation creates a report in a temporary directory.
The report distinguishes errors from warnings, including optional Blender brush
libraries. A successful audit establishes file integrity and resource
portability; it does not establish parity with the current web scene or physical
lighting accuracy. If Blender is unavailable, `.blend` loading remains unverified
and the audit fails.

## Build and render the combined project

```sh
pnpm scene:snapshot
pnpm blender:scene
pnpm blender:render
```

Both Blender commands consume the saved `assets/scenes/t3-project.json`; they do
not regenerate it. `blender:scene` writes the combined scene and validation
report. `blender:render` also produces a PNG using Cycles CPU. The default outputs
are:

- `artifacts/blender/t3-project.blend`
- `artifacts/blender/t3-project.validation.json`
- `artifacts/renders/t3-project.png` when rendering

Everything under `artifacts/` is ignored by Git. The builder accepts these options
after either pnpm command:

| Option | Behavior |
| --- | --- |
| `--input path.json` | Combined project snapshot; defaults to `assets/scenes/t3-project.json` |
| `--output path.blend` | Scene output; defaults to `artifacts/blender/t3-project.blend` |
| `--render [path.png]` | Render a PNG; omitting the path uses `artifacts/renders/t3-project.png` |
| `--resolution N` | Image width, 64–8192 px; defaults to 960; height is rounded from width × 0.83 |
| `--samples N` | Cycles samples, 1–4096; defaults to 32 with denoising |
| `--context` | Show the physical building and neighbours to the camera |

For example:

```sh
pnpm blender:render --input artifacts/scenes/winter.json --output artifacts/blender/winter.blend --render artifacts/renders/winter.png --resolution 640 --samples 12 --context
```

Context always participates in shadows. `--context` changes camera visibility;
the apartment ceiling and wall tops are also hidden from camera rays while
remaining solar occluders. The builder uses exported wall solids around openings,
the same rigid apartment placement and the exported astronomical sun direction.
It loads the declared fixture GLBs and uses clear glazing. It does not recalculate
the sun with a separate Blender astronomy implementation.

The saved `.blend` embeds the complete source JSON and the builder's source. Scene
metadata records the input path/hash, selected UTC instant, timezone and placement
assumption. Its JSON validation report checks solar direction, fixture count,
apartment clearance and shadow participation of the context. A combined render
has passed with **Cycles CPU, 960 px width and 32 samples**, producing 21 fixture
instances in the 99-building context.

Materials, facade decorations, inferred roof forms and diffuse sky lighting are
renderer-specific approximations. Sharing geometry, placement and solar inputs
does not imply identical images between Three.js and Cycles. Dimensions and
registration remain estimated, so the result is a visual study, not a measured
or certified solar report.

## Preserved references and asset authoring

The combined builder refuses any `.blend` output inside `assets/blender`. These
four historical files remain separate editable references:

| Preserved file | Purpose |
| --- | --- |
| `assets/blender/asset-library.blend` | Editable library of 18 current-state assets |
| `assets/blender/door-frame.blend` | Original door-frame sample |
| `assets/blender/t3-current-state.blend` | Standalone apartment reference scene |
| `assets/blender/t3-building-context.blend` | Standalone exterior reference with a sampled solar timeline |

Their saved content reflects their respective checkpoints; asset integrity does
not imply that each reference contains the current combined scene. The older
reference builders are retained for explicit regeneration:

```sh
pnpm blender:sample     # Rebuild sample .blend, PNG and GLB
pnpm blender:assets     # Rebuild asset library, preview, 18 GLBs and manifest
pnpm blender:apartment  # Refresh snapshots and rebuild the standalone apartment
node scripts/blender/run.mjs assemble_building.py --render
```

These older commands regenerate their named files under `assets/blender` and
`apps/web/public/models`; save authored variants under different names first.
The exterior adapter reads `docs/snapshots/building-site.json` and its sampled timeline.
See [the preserved building geometry](../research/building-research.md#what-is-preserved).

### Catalog models and previews

The [current apartment](../../scripts/blender/current/) groups the joinery,
appliance and fixture builders. The [gallery](../../scripts/blender/gallery/)
groups furniture and decor. The [shared finish generator](../../scripts/blender/current/finishes.py)
uses Blender's bundled NumPy to create tileable color, normal and packed
roughness/metallic maps.
Color maps use sRGB. Normal and packed maps use linear data. The exported GLBs
embed their images and use a floor-centred pivot with +Y up and +Z front.

Run the following from the repository root with Blender on PATH. The December
catalog was built with Blender 5.3.1. Exporter and renderer versions can change
the exact bytes even when the dimensions and finish seeds remain the same.

```sh
pnpm blender:assets
python3 scripts/blender/validate_current_assets.py
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/blender/render_current_asset_previews.py -- --samples 20
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python scripts/blender/create_gallery_assets.py
pnpm --filter @t3-designer/web test
pnpm scene:verify
pnpm blender:validate
```

The preview renderer reopens the apartment GLBs for transparent 384 px
thumbnails. Add `--asset sink-cabinet` after the sample count to inspect one.
The gallery command rebuilds the 23 authored models in
`apps/web/public/demo-assets`. Append `-- --asset micke-v2 --asset marius-v2`
to rebuild just those two models. It reads the metric envelope of each revision
from `catalog.json`, renders three 512 px views per object and updates their
byte counts and SHA-256 digests along with the GLB records. Front and side cameras use
1.3 times the longest dimension to match the measurement overlay. The two
rugs use an overhead camera for `front.png` with the width along the image
X axis. Keep the gallery dimensions and camera orientation in sync. The script
preserves all earlier gallery revisions. For a subsequent release, allocate
new revision IDs and update the gallery metadata and translations together.

Review the latest furniture at room scale and at close range. Check that
the grain follows the boards, fabric seams follow the upholstery, and painted
metal, plastic and timber have distinct roughness. Reopen the GLB to inspect
the underside, rear connections, floor contact and narrow gaps. Verify both
the standalone viewer and the furnished walkthrough. Preserve the floor pivot,
measurement envelope, layout keys and documented uncertainty.

The eight second editions and twelve decorative additions use a long-lens
studio view with per-product angles.
Only this view uses a transparent contact receiver. Orthographic views keep
the measurement framing, and the apartment supplies its own shadows. Set
`contactShadow` on previews that already contain the receiver to avoid
stacking a second drop shadow in the gallery.

The sample generator, `scripts/blender/create_door_frame.py`, exports
`apps/web/public/models/door-frame.glb` and
`assets/blender/door-frame.png`. Its opening is **0.80 × 2.10 m**, with 0.06 m trim
and 0.14 m depth; outside bounds are **0.92 × 2.16 × 0.14 m** in Three.js XYZ. These
are sample values, not surveyed apartment dimensions. The sample is not placed
in the apartment. Its original validation covered GLB loading, three meshes,
PBR material, metric bounds and a floor-level origin.

Asset conventions:

- One unit is one meter; apply object scale before export.
- Origins are floor-centered, with asset fronts facing +Z in the web.
- Web/site points `[x,y,z]` become Blender `(x,-z,y)`. Export with
  `export_yup=True` to return to glTF/Three.js Y-up coordinates.
- Export only the asset selection, apply modifiers and use glTF-compatible PBR
  materials. Bake procedural textures before using them as web assets.
- The apartment geometry in `apps/web/src/data/t3-geometry.ts` is validated
  by `apps/web/src/data/t3.ts`. Dimensions remain estimates after asset creation.

## Generate an isolated asset job

The asset worker accepts a metric JSON request and builds a parametric table,
a photo-informed STRANDMON chair draft, articulated Cameron and BRIMNES beds,
or bounded declarative furniture parts.
The script itself does not fetch
websites or call an AI service. It runs in
Blender background mode and refuses an existing output directory or a repository
destination outside `artifacts/`:

```sh
pnpm blender:generate --input scripts/blender/fixtures/table-job.json --output-dir artifacts/generated-assets/my-table-v1
```

Use a new directory for each attempt. Outputs are `model.glb`, `source.blend`,
`preview.png`, `request.json`, and `manifest.json`. The manifest records source
evidence, measured export bounds, hashes, Blender/recipe versions and a tabletop
support polygon in web coordinates. It is written only after export validation
and any requested preview succeed. `validated` means this technical check passed,
not that a commercial product has been reproduced or visually approved.

Options: `--resolution` (64–1024, default 384), `--samples` (1–256, default 16),
and `--skip-preview`. The fixture requests width × height × depth of
1.20 × 0.75 × 0.70 m. Tests of request validation run with the existing Python
test suite; no Blender import is needed for them.

### Atmosphera Orane pendant

The [Orane 202688 product sheet](https://www.atmosphera.com/fr/p/suspension--orane--92365.html)
specifies a 780 × 120 mm raffia shade, a 120 × 25 mm steel ceiling rose,
a 57 × 71 mm E27 socket and 800 mm of usable cable. The reference photos
guide the asymmetric rim, the two intermediate hoops and the folded strips.
The weave, finishes and example G95 filament bulb are estimates. Atmosphera
sells the bulb separately.

The `pendant-light` fixture uses width, **total installed drop** and depth in
metres. Its default drop of 0.85 m includes the rose and the globe. This recipe
supports 0.30–1.00 m with 0.246 m reserved for fittings and the lower assembly.
Its origin is the lowest point of the globe. The editor places that origin
at the local ceiling elevation minus the drop. Raising or lowering the
fixture changes only the exposed lead and the local position of the rose.
The GLB contains no light. A project placement uses a warm preview emitter
at the centre of the globe, subject to the design's lighting controls.

```sh
pnpm blender:generate --input scripts/blender/fixtures/orane-job.json --output-dir artifacts/generated-assets/orane-v1 --resolution 900 --samples 20
node scripts/qa/check-orane.mjs artifacts/generated-assets/orane-v1
```

The check validates the manifest, mesh bounds, openings, UVs and per-instance
cord transforms. Inspect the exported GLB in the browser as well. Compare the
front lip, seated underside and edge ties with the reference, then switch the
lamp off and on and check that the room receives one light at the filament.

### IDMarket GAIA

The [Amazon France listing](https://www.amazon.fr/dp/B0DSR63V1T) and
[IDMarket reference 16481](https://www.idmarket.com/10711-table-a-manger-ovale-gaia-4-personnes-plateau-blanc-pieds-bois-110-cm-3662897097630.html)
give an envelope of 1.10 × 0.75 × 1.00 m in web axis order. The gallery and
full description show three pine legs despite a sales bullet listing four.
The `dining-table` recipe follows the photographs. It estimates the curve,
18 mm thickness, panel joint, apron and taper. The broader span faces +Z.
The placement polygon follows the rim inside the bevel. It describes the
usable area across both panels for objects with a base spanning the join.

```sh
pnpm blender:generate --input scripts/blender/fixtures/gaia-job.json --output-dir artifacts/generated-assets/gaia-v1 --resolution 1024 --samples 32
node scripts/qa/check-gaia.mjs artifacts/generated-assets/gaia-v1
```

The Blender source keeps a vertex group for each panel, leg and rail.
The GLB batches the eight pieces by finish. The check verifies the dimensions,
three foot contacts, panel gap, support contour and embedded material maps.
Review the shading in WebGL. In a private layout, the inspection link opens
a close-up and the overview control returns to the floor plan camera.

### Søstrene Grene ANNA in Pine Green

The [French chair listing](https://sostrenegrene.com/fr/produits/mobilier/chaise-en-velours-p-621382e?variant=516394-005)
selects variant `516394-005`. The [ANNA specifications](https://atmosphaere.sostrenegrene.com/da/produkter/moebler/anna-spisebordsstol-i-velour-med-armlaen-p-621382e)
distinguish the 47 cm usable seat depth from the 56.5 cm overall depth.
The floor model measures 0.54 × 0.81 × 0.565 m in XYZ order. The seat
centre sits 48 cm above the floor. The shell profile, seams and underside
are photographic estimates. The tapered legs reproduce the visible grain.
The product copy leaves their core material uncertain.

```sh
pnpm blender:generate --input scripts/blender/fixtures/anna-job.json --output-dir artifacts/generated-assets/anna-v1 --resolution 1024 --samples 24
node scripts/qa/check-anna.mjs artifacts/generated-assets/anna-v1
```

The Blender source keeps a vertex group for each of the 15 parts.
The GLB combines them into three meshes by finish. The check probes
the seat, back, arms, underside and four level glides. It also checks
the embedded maps, sheen, pile colour and UV triangles. Review the
upholstery under both soft and grazing light in WebGL. Use one project
asset and a distinct fixture ID for each chair so every placement can
move independently. Include the fixture ID in individual inspection links.

### SKLUM Kana dining chairs

The [Kana set in fir green velvet and natural wood finish](https://www.sklum.com/fr/acheter-lot-de-4-chaises/219117-pack-de-4-chaises-de-salle-a-manger-rembourrees-et-en-acier-kana.html?id_c=616528)
uses the same model for all four seats. Generate one chair, then attach it
once and add four fixtures with independent IDs, positions and rotations.
Use a fixture ID as well as the asset ID in inspection links.

```sh
pnpm blender:generate --input scripts/blender/fixtures/kana-job.json --output-dir artifacts/generated-assets/kana-616528 --resolution 1024 --samples 24
node scripts/qa/check-kana.mjs artifacts/generated-assets/kana-616528
```

In web coordinates each chair measures 0.49 × 0.79 × 0.51 m. The seat is
0.46 m above the floor. SKLUM lists a ±3 cm tolerance. The curved shell,
stitching, velvet colour, printed grain on the tapered steel legs and sockets
are visual estimates. The Blender source keeps separate vertex groups for
the padded back, seat, legs, sockets and glides. The GLB shares three finishes.
The check measures the exported envelope, seat height, four floor contacts
and back curvature. Review the sheen in WebGL and check the pullback of
each chair against the actual table legs and surrounding walls.

### Other furniture

For the chair selected during research:

```sh
pnpm blender:generate --input scripts/blender/fixtures/strandmon-job.json --output-dir artifacts/generated-assets/my-strandmon-v1 --resolution 640 --samples 32
```

This recipe adds `front.png` and `side.png` when previews are enabled. Its source
records the exact IKEA variant and references, the conflicting published seat
measurements, and inferred details. The manifest distinguishes the draft's
visual-review status from its technical export validation. Its outside dimensions
are 0.82 × 1.01 × 0.96 m; no claim of manufacturer CAD or verified visual fidelity
is made. The original generated fabric texture is embedded in the GLB.

For the [sweeek Cameron in nude bouclé](https://www.sweeek.fr/product/lit-coffre-sommier-a-lattes-et-tete-de-lit-nude-1)
use the fixture for SKU `IBEDCAM140BCND`. Run both commands from the repository root.

```sh
pnpm blender:generate --input scripts/blender/fixtures/cameron-job.json --output-dir artifacts/generated-assets/cameron-v1 --resolution 1024 --samples 48
node scripts/qa/check-cameron.mjs artifacts/generated-assets/cameron-v1
```

The closed frame measures 1.535 × 1.02 × 2.06 m in web coordinates (width,
height, depth). The main preview shows the open chest. Front and side renders
show the closed frame. The headboard profile, fabric finish and 29° lift are
estimates from product photos. Play frames 0–36 at 24 fps in Blender. The GLB
contains one reversible clip, with the feet at floor level in its rest pose.
The check verifies the manifest, embedded resources, slat spacing, linkage
alignment through the lift, return to rest and isolation of the animated clone.
Review the materials separately in the WebGL viewer.

The gallery displays the bare frame. In an apartment, the GLB scene property
`t3Bedding=cameron-140x190` selects a separate 1.40 × 1.90 m mattress.
The furnished visit adds linen. Select the bed in the 3D editor to operate
the lift. The mattress follows `CameronDeck` and the pose stays local to the
viewer. A private project link ending in `#inspect?layout=<layout-id>&asset=<project-asset-id>`
previews a unique placement within the active architecture without changing
the saved layout. It requires the usual project access.

For the [white IKEA BRIMNES with LURÖY](https://www.ikea.com/fr/fr/p/brimnes-cadre-lit-avec-rangement-blanc-luroey-s19928288/),
use combination `199.282.88`. Preserve the exact product path when removing
share parameters. Generate into a new directory and check the exported clip.

```sh
pnpm blender:generate --input scripts/blender/fixtures/brimnes-job.json --output-dir artifacts/generated-assets/brimnes-v1 --resolution 1024 --samples 48
node scripts/qa/check-brimnes.mjs artifacts/generated-assets/brimnes-v1
```

The frame measures 1.86 × 0.47 × 2.06 m in web coordinates. The two
[LURÖY bases](https://www.ikea.com/fr/fr/p/luroey-sommier-a-lattes-90160211/)
carry 17 curved slats each. The four drawers travel 0.41 m per side for a
total width of 2.68 m. The recipe uses the listed 20 cm of usable height
and interprets the 21 cm in the drawing as the side height. The
[assembly manual](https://www.ikea.com/fr/fr/assembly_instructions/brimnes-cadre-lit-avec-rangement-blanc__AA-473492-22-101.pdf)
guides the support layout. Profiles, hardware and the mounting height are
estimates. The GLB contains original geometry and embedded material maps.

Play frames 0–36 at 24 fps. The gallery shows the bare frame and uses the
signed `travelMetres` on each drawer to frame the open pose. In an apartment,
`t3Bedding=brimnes-180x200` adds a stationary mattress. The furnished visit
also adds the textiles. The close-up selector shows the made bed, mattress
or slatted base without interrupting drawer motion or saving a layout edit.
The `t3Storage=drawers` control operates only on the selected instance.
Check clearances to other furniture and the door swing in the target room
separately. In a walkthrough, each open drawer reserves the space it sweeps
until the closing movement ends.

For the [Atmosphera Laia mirror](https://www.atmosphera.com/fr/p/miroir-corde-organique--laia--87883.html),
the vertical export supports every placement. To check compatibility with
older horizontal exports, build both from the same curve in fresh directories.

```sh
pnpm blender:generate --input scripts/blender/fixtures/laia-job.json --output-dir artifacts/generated-assets/laia-vertical --resolution 1024 --samples 32
pnpm blender:generate --input scripts/blender/fixtures/laia-horizontal-job.json --output-dir artifacts/generated-assets/laia-horizontal --resolution 1024 --samples 32
node scripts/qa/check-laia.mjs artifacts/generated-assets/laia-vertical artifacts/generated-assets/laia-horizontal
```

The vertical envelope is 0.58 × 1.14 × 0.05 m. The 3.3 mm pane and 3 mm MDF
back follow the product sheet. The profile, recess, hanging hardware and paper
cord pitch are estimates from photographs. Three embedded maps describe the
wraps. The studio cards stay in Blender. In a walkthrough or a close-up, the
viewer reads the `t3Mirror=laia` scene marker and uses the flat `LaiaGlass`
face for a nearby planar reflection. The GLB itself uses a silver finish.

Attach the mirror once. In the placement inspector, select **Orientation**
and **On its side** to turn the same model by a quarter turn. The fixture
keeps its ID and facing. A raised mirror rotates around its centre. Check
clearance at adjacent doors and trim. Older horizontal files already contain
the quarter turn, so the editor accounts for it when applying the chosen pose.
An inspection link previews the change locally. Editing supports undo and save.

Generate the [H&M HOME rice paper floor lamp](https://www2.hm.com/fr_fr/productpage.1277534002.html)
in a fresh directory. Check both the package and the actual Three.js mesh.

```sh
pnpm blender:generate --input scripts/blender/fixtures/hm-rice-lamp-job.json --output-dir artifacts/generated-assets/hm-1277534002 --resolution 1024 --samples 24
node scripts/qa/check-hm-rice-lamp.mjs artifacts/generated-assets/hm-1277534002
```

The published envelope is 0.369 × 1.214 × 0.369 m. The 1.6 m cord coils
under the shade so the switch and plug travel with the floor pivot. The five
connected forms, 144 ribs, overlaps and internal support are estimates from
the product views. The three example E14 bulbs are sold separately. Each
component has an editable vertex group in Blender.

The first UV set repeats the paper grain and folds. The second runs the full
height of the shade and controls the three diffuse highlights. When attached
from the private library, the fixture consumes one movable light. Its preview
colour and brightness are illustrative. Check the lit and unlit states in the
editor and walkthrough and verify the paper retains its ribs at room scale.

For the [Couchie Single Wine](https://couchies.eu/products/couchie?variant=52495204876626),
generate each configuration as a separate floor-centred GLB. The editor and
walkthrough can then use the correct footprint for each layout. Use fresh
output directories for each run.

```sh
(
  set -e
  for mode in sofa lounge single double
  do
    output="artifacts/generated-assets/couchie-wine-${mode}"
    pnpm blender:generate \
      --input "scripts/blender/fixtures/couchie-${mode}-job.json" \
      --output-dir "$output" --resolution 960 --samples 24
    node scripts/qa/check-couchie.mjs "$output"
  done
)
```

| Mode | Width × height × depth (m) | Configuration |
| --- | --- | --- |
| `sofa` | 2 × 0.72 × 1 | Stacked pads, two corner cushions and steel retainers |
| `lounge` | 2 × 0.54 × 2 | Adjacent pads with the cushions at opposite corners |
| `single` | 2 × 0.36 × 1 | Stacked pads with the cushions and retainers removed |
| `double` | 2 × 0.18 × 2 | Adjacent pads with the cushions and retainers removed |

The closed envelope comes from the product page. The other poses assume two
equal 0.18 m pads. The fabric colour, rib spacing, cushion profiles and steel
bends are visual estimates. The recipe synthesizes the fabric maps and bakes
contact occlusion on a second UV set. Each removable part has its own vertex
group in `source.blend`. The exporter batches the meshes by finish. The check
verifies the manifest, texture references and actual surface heights. Inspect
the shading separately in WebGL. Keep the rear edge fixed when switching
depths and check nearby furniture and door swings in each layout.

The [local asset backend](../__to_reconciliate/local-asset-workshop.md) now wraps this building block
with a persistent SQLite queue, cancellation, timeouts, local storage and a Codex
SDK adapter. It spawns Blender asynchronously; the synchronous repository runner
is not used in an HTTP request handler. Remote deployment still needs service
authentication, worker isolation, quotas and shared storage. See the
[research and proposed architecture](../research/server-asset-generation.md).

### Maisons du Monde Twins nesting tables

Generate both sizes of [Twins 166089](https://www.maisonsdumonde.com/FR/fr/p/tables-gigognes-en-marbre-et-chene-twins-166089.htm)
in fresh directories. Each model has its own floor-centred pivot, tabletop
support polygon and editable Blender source. Keep them separate in the editor.

```sh
pnpm blender:generate --input scripts/blender/fixtures/twins-large-job.json --output-dir artifacts/generated-assets/twins-large --resolution 960 --samples 32
pnpm blender:generate --input scripts/blender/fixtures/twins-small-job.json --output-dir artifacts/generated-assets/twins-small --resolution 960 --samples 32
node scripts/qa/check-twins.mjs artifacts/generated-assets/twins-large artifacts/generated-assets/twins-small
```

The large table measures 0.50 m across by 0.45 m high. The small table
measures 0.40 m across by 0.40 m high. Both have a 14 mm marble slab.
The [assembly guide](https://assets.maisonsdumonde.com/technical-docs/166089_fiche-de-montage.pdf)
informs the frame, fasteners and pads. Leg profiles, grain, veining and
the relative placement are estimates from product photographs.

To reproduce the checked pose, place the small table 0.394 m along the
large table's negative local X axis at the same floor elevation and yaw.
The tops overlap by 56 mm in plan with 36 mm of vertical clearance.
The check uses exported geometry to verify ground contact, support height
and clearance from the larger frame. Recheck clearance after rotating
either table independently.

### Lorena Canals Monstera Leaf

Use the [green Monstera Leaf](https://www.vertbaudet.fr/tapis-xl-coton-lavable-feuille-monstera-vert.htm?ProductId=341003745&FiltreCouleur=1321)
request in a fresh directory. The [manufacturer](https://lorenacanals.com/fr-fr/products/washable-rug-monstera-leaf)
lists 120 × 160 cm and a thickness of 1.5, interpreted here as centimetres.
The stem fits inside that envelope. The outline, cotton pile, embroidery
and backing are estimates from photographs.

```sh
pnpm blender:generate --input scripts/blender/fixtures/monstera-job.json --output-dir artifacts/generated-assets/monstera-leaf --resolution 1024 --samples 56
node scripts/qa/check-monstera.mjs artifacts/generated-assets/monstera-leaf
```

The pivot sits at the floor centre with the tip towards +Z. Four edge
clefts and two interior slits expose the woven canvas beneath the pile.
Check the overhead view in `front.png` and the bound edge in `side.png`.
Place the rug on the finished floor and check each furniture foot against
the raised fabric. Its bounding rectangle includes bare floor at the corners.

## Optional live MCP editing

The following local connection was configured and verified on **2026-09-26**:

- Blender **5.2.2 LTS**, `/Applications/Blender.app`.
- Community integration **mcp-for-blender 2.1.0**, installed with `uv tool`.
- Matching bundled add-on, protocol **11**, enabled in saved Blender preferences.
- Codex server `blender`, registered in `~/.codex/config.toml` using the expanded
  absolute path to `~/.local/bin/mcp-for-blender`.
- Local socket **127.0.0.1:9876**. Keep it local: it executes Python inside Blender
  and has no authentication.
- `DISABLE_TELEMETRY=true` in the MCP environment and **Allow Telemetry** disabled
  in Blender. External asset/generation providers remain disabled.

For live editing, open Blender and run `pnpm blender:check`. This performs an MCP
handshake, checks the matching add-on and disabled consent, and lists available
tools. It fails if the open Blender instance is unreachable. Save important work
before requesting scene edits.

If disconnected, use the 3D Viewport sidebar (`N`) → **MCP for Blender** → start
the server. Some upstream labels mention Claude; the connection also works with
Codex. A Codex session opened before registration may need reopening to load the
server configuration. The original setup was tested with an MCP client and
`execute_blender_code`, not only a socket probe.

To reinstall that recorded version on another Mac with Blender and `uv`:

```sh
DISABLE_TELEMETRY=true uv tool install mcp-for-blender==2.1.0
DISABLE_TELEMETRY=true "$HOME/.local/bin/mcp-for-blender" install-addon
codex mcp add blender \
  --env DISABLE_TELEMETRY=true \
  --env BLENDER_HOST=127.0.0.1 \
  --env BLENDER_PORT=9876 \
  -- "$HOME/.local/bin/mcp-for-blender"
```

Enable the matching add-on, keep **Allow Telemetry** off and save preferences.
Run `pnpm blender:check`. Upgrade the MCP package and its bundled Blender add-on
together deliberately. This optional connection is independent of the headless
commands above.

References: [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) and
[Codex MCP configuration](https://developers.openai.com/codex/mcp).
