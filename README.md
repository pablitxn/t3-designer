# T3 Designer

**Walk through it. Make it yours. Follow the light.**

A 3D workspace for exploring a home and trying out what it could become.
Walk from room to room, rearrange furniture, compare finishes and lighting,
and turn a product link or photo into an editable 3D draft. Keep the surrounding
building, the sunlight and the evidence behind the reconstruction in the same
workspace.

Explore a complete two-bedroom demo apartment with **React, Three.js and Blender**.
The optional backend adds private projects and an **OpenAI-powered object workshop**.

[Take a tour](#take-a-tour) · [Run locally](#quick-start) · [Documentation](docs/README.md)

![Perspective cutaway of the apartment with its parquet, fixtures and room inspector](docs/media/apartment-overview.png)

## Take a tour

### Step inside

Switch from the cutaway to **Walkthrough** and explore at eye level. Walk around
furniture, look through windows and open a nearby door with **E**. Doors block
your path when closed; open them and continue into the next room. Change the
sun's time or your eye height to see the same space differently.

![First-person exploration of the apartment with movement and an interactive door](docs/media/walkthrough.gif)

**W/A/S/D** to move · **Mouse or arrow keys** to look · **E** for doors ·
**Shift** to run · **C** to crouch · **Space** to jump · **Esc** to pause.
Touch and on-screen controls are available too.
[Walkthrough controls and limits →](docs/__to_reconciliate/walkthrough.md)

### Try another arrangement

Open **Apartment → Rearrange furniture**. Use the catalog to include apartment
objects or any of 23 optional models. Filter the collection by furniture, plants,
art, rugs or decor. Drag movable objects in the floor
plan or 3D view, then rotate or nudge them into place. Undo, redo and
**Restore original layout** make it easy to experiment. Fixed installations can
be included or removed while their positions stay locked.

![Moving and rotating furniture in the public demo with undo and redo controls](docs/media/furniture-layout.gif)

The demo remembers your layout **in this browser**, and the walkthrough uses
that arrangement. No account is needed. Placement remains approximate; it does
not certify clearances or detect every collision.
[Public demo guide →](docs/__to_reconciliate/public-demo.md)

### Design a version of your own

With the optional backend enabled, **New project** starts with two foundations:
your dwelling's plans (one set per floor) and its building, address and sources.
Save and share this intake privately; no demo geometry is copied. Each foundation
has an agent workshop: interpret the plans or research public property sources,
inspect a 3D proposal and its review findings, then request corrections in chat.
The agent can improve a proposal through up to three generation/review rounds.
Missing scale or inaccessible evidence prompts a question instead of a ready model.
Accept reviewed versions of both foundations to open the editor and walkthrough,
with a separate editable scene for each floor, including basements. Source-based
stair flights, landings and slab openings join those scenes in a continuous
walkthrough; local floor regions preserve split levels and annex steps.

Reviews compare structured geometry with the attached plans and cited sources;
they do not certify a cadastral survey or claim a rendered-image audit. Building
geometry and alignment stay estimated. A connection documented only in notes
still needs supported geometry before it can be walked. Automatic furniture
reconstruction is not part of this foundation workflow.

For existing modeled projects, keep named apartment variants for different
dividers, and separate furniture layouts for each one.
Try wall colors, floor materials, door and window styles, curtains, blinds and
shutters. Add room lights or an emitter to a lamp, then compare brightness and
warm or cool light.

![Duplicating a private layout, changing finishes, curtains and warm lighting, then saving the design](docs/media/private-design.gif)

[Open the saved design as a still image →](docs/media/private-project.png)

- **Arrange precisely.** Drag with optional grid snapping, enter positions,
  rotate, duplicate or remove instances, and place objects from your library.
- **Keep alternatives.** Duplicate a layout for another furniture or finish
  scheme; duplicate a variant for a different partition arrangement.
- **Visit the draft.** Choose **Walk through this version** to explore the
  selected design, including unsaved edits, then return to the editor.
- **Save deliberately.** **Save changes** stores the project. Stale saves are
  blocked so another edit cannot be silently overwritten. Share a project
  with an invited member as a viewer or editor.

Private projects use explicit server saves; the public furniture demo uses
browser storage. [Apartment editor →](docs/__to_reconciliate/apartment-editor.md) ·
[Accounts, sharing and recovery →](docs/__to_reconciliate/private-projects.md)

### From a link or photo to a 3D object

Open **My assets** and paste a product link or photo into the first field.
You can also drop an image there or choose files under **Photos**. A single
photo is enough to start. **Remove link** keeps the photos, notes and
measurements you already entered.

Add the width, height and depth if you know them. If the scale is unclear,
the workshop can ask for measurements in **Activity**. Without a link,
OpenAI works from your photos and details. With a link, it can also check
the product page. Blender builds, renders and exports the resulting model.

![Local object workshop with a product URL and description prepared for submission](docs/media/object-workshop.png)

*The capture shows a prepared request. Generation runs separately and needs an
authenticated account, available credits and generation enabled on the backend.*

The workflow keeps the evidence beside the result:

1. **Research.** Collect product references and outer dimensions; ask for
   missing photos or measurements instead of inventing them.
2. **Build and compare.** Render perspective, front and side views, then compare
   them with the reference photos. Up to three review/correction rounds run
   per attempt.
3. **Refine.** Describe a mismatch with **Create improved version**. Reopen
   earlier versions without overwriting their files or recorded findings.
4. **Use it.** Download the **GLB**, editable **`.blend`** source and manifest,
   or add the selected version to a private project's library and place it.

From **My assets**, choose **View in my space** to try one object at its
authored size on a horizontal surface. No project is required. Use Chrome
on a compatible Android device or Safari on iPhone. **Compare in 3D** opens
a temporary preview in a saved layout without changing the project.
See [device setup, scale checks and limitations](docs/qa/asset-visit.md).

The public **Objects** gallery has 23 independent studies inspired by IKEA,
including a swivel pod chair, potted plants and two original framed prints.
Orbit the models, inspect rugs from above, compare dimensions and saved
versions, or download the GLBs.

![Public object library with interactive 3D previews and saved DYVLINGE versions](docs/media/object-library.gif)

These are independent approximations, not official manufacturer models.
Dimensions are checked, but shape and materials still need visual review;
DYVLINGE's outstanding corrections remain visible. The generator supports a
reviewed chair recipe, simple tables and bounded geometric furniture drafts.
[Local workshop setup, activity and limitations →](docs/__to_reconciliate/local-asset-workshop.md)

### Watch a day unfold

Scrub the timeline or press play to follow sunlight through the apartment and
across neighbouring buildings. Compare seasons, focus on a room, or switch to
the building view without losing the selected moment. The sun path, altitude
chart and sunrise/sunset times follow the same study.

![Accelerated study of the sun around the building and daylight through the living room](docs/media/sunlight.gif)

*The GIF samples the real time controls at an accelerated pace. Solar time uses
the demo's `Europe/Paris` timezone, including daylight-saving changes; nighttime
has no direct sunlight.*

### Explore what a solar roof could produce

Run the current source locally and open **Building and sun → Solar energy**
to try a hypothetical rooftop installation.
Change the number of panels, orientation, tilt and losses, then explore daily
and monthly generation, on-site consumption, costs and investment payback.
The roof preview and production calculation use the panels that actually fit.

![Rooftop solar scenario with panel settings, seasonal generation and investment assumptions](docs/media/solar-energy.gif)

Save the scenario explicitly in your demo browser or with a private project.
Climate factors and financial inputs remain visible and editable. This is a
scenario study, not an installation plan or guaranteed return; the energy
calculation does not measure the shadows shown in the 3D scene.
[Photovoltaic method and limits →](docs/__to_reconciliate/photovoltaic-model.md)

### Follow the evidence, from room to neighbourhood

Inspect rooms, dimensions, fixtures and individual GLBs. Reveal the apartment
inside its building, then explore the surrounding volumes. Open
**Property details** to search the complete fictional 2026 scenario, modeled
areas, visual inventory and source references. Energy, costs, lots, risks and
planning values are explicitly labeled sample data.

| Building and sun | Property dossier |
| --- | --- |
| ![Building cutaway revealing the apartment and neighbouring volumes](docs/media/building-context.png) | ![Example dossier with site map, modeled figures and overview cards](docs/media/property-dossier.png) |
| Understand where the apartment sits. | Explore modeled examples and their limitations. |

The interface is available in **English, Spanish and French**, with **light,
dark and system themes**. Language and appearance are saved in your browser.
All media above comes from the application; [the capture workflow](docs/workflows/readme-media.md)
explains how to reproduce it.

## Quick start

Use **Node.js 24+**, **pnpm 12.31.0** (the repository pin), and a browser with
**WebGL 2** enabled.

```sh
pnpm install
pnpm dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). This starts the complete public
demo: no account, API key, backend or Blender installation is needed. Furniture
layouts and saved energy scenarios stay in this browser. Solar studies calculate
locally; the bundled apartment, object models and previews are included.

For static hosting, run `pnpm build:demo` and publish `apps/web/dist` with SPA
fallback. The default bundle excludes the private application. See the
[deployment guide](docs/deployment.md) for hosting details.

| Try it | Where | Persistence |
| --- | --- | --- |
| Apartment, walkthrough, furniture, object gallery, daylight and dossier | Public demo | Furniture layout stays in your browser |
| Rooftop energy scenarios | Local demo or private project | Explicit browser or project save |
| Variants, finishes, lights, private objects and project sharing | **My projects**, with an invited account | Explicit server save |
| Research, generate and revise new objects | Local **Objects** workshop, with generation enabled | Local job history and asset files |

### Optional local backend

Use Docker Compose for local development with the API, PostgreSQL and Blender.
Run the setup command, then start the stack and create your administrator:

```sh
pnpm local:setup
pnpm local:up
pnpm local:account bootstrap you@example.com
```

Open [127.0.0.1:8080](http://127.0.0.1:8080). The account command writes a single-use
activation link; the [local backend guide](docs/local-backend.md) explains how to
read it, set your password, preserve your data and use the native development
alternative. Only the web port is exposed, on loopback. Generation and payments
start disabled; provide your own API key only if you enable generation.

Use `pnpm dev:full` for the native web + API development workflow after following
the account setup in that guide. Uploaded/generated files use a persistent local
volume. MinIO/S3 storage is not integrated into this stack.

### Accounts, credits and generation

To share a project with a new member, ask them to verify their email in
**Settings → Security**. Owners choose the role and separately allow budget
access and independent copies. See [security controls](docs/security.md)
for existing access, administrator activity and inference limits.

Administrators and gifted premium members can create invitation links. Standard
accounts start with **100 credits for 15 days**; gifted premium accounts receive
**1,000 credits each calendar month**. Manual projects, editing and viewing remain
free. The account screen shows the balance, reservations and transaction history.

Generation uses a server-side OpenAI API key and reserves credits before work
starts. Object drafts cost 20 credits and revisions 10. The separate conceptual
generator at `/app/generate` creates an editable project or apartment for 50
credits, or a building for 100. It is separate from the new-project intake.
Enter the footprint, height and location: the result models one interior floor
and an approximate building envelope. It is not a measured reconstruction.

The foundation workshops reserve 50 credits per dwelling attempt or 100 per
building attempt, including chat corrections and up to three internal review
rounds. A request for more evidence consumes credits only if inference started;
failed or cancelled attempts return their reservation. The foundation workshops
use the selected provider and validated scene data directly: the hosted API, or
the signed-in Codex CLI with a ChatGPT subscription on a local loopback server.
Architectural proposals do not require Blender.

Set `T3_GENERATION_ENABLED=true` and configure the chosen provider privately to
run generation locally. Furniture assets also require Blender. The
[workshop guide](docs/__to_reconciliate/local-asset-workshop.md) documents both adapters.
Public generation requires the hosted API adapter.

Subscriptions and top-ups have a configurable ARS catalog and a **development-only
Mercado Pago integration**. Payments are disabled until test credentials are
configured; publishing the app does not enable real charges.
[Credits, invitation privileges and payment states →](docs/__to_reconciliate/credits-billing.md)

### Follow generation and consumption

Open **Settings → Usage** to inspect credits and recorded model tokens by task.
The optional backend can also export generation traces through an OpenTelemetry
gateway to **Arize Phoenix**. Follow an attempt through research, model calls,
review and corrections, including its model, duration, token measurements and
credit outcome. Hosted OpenAI API calls and local Codex sessions keep their
provider and authentication mode visible.

Tracing is opt-in and records metadata; prompts, images, addresses and tool
payloads stay out of the exported traces. The existing credit ledger remains
the source of truth for account balances.
[Development tracing, setup and limitations →](docs/__to_reconciliate/observability.md)

## How it works

**Editable scene data, interactive exploration and reproducible assets.**
React and Three.js render the apartment in the browser. Projects store their
variants, layouts and customization alongside a validated scene snapshot.
Individual GLBs stay reusable; the apartment is not one opaque mesh.

The object workshop follows this pipeline:

```text
Product URL + references → OpenAI research → validated geometry recipe
    → Blender build + renders → photo/render review → versioned asset library
                                     ↳ corrections ↗
```

Blender also assembles the apartment and building from exported JSON snapshots
for offline renders. Both renderers share geometry, placement and solar inputs;
materials have separate implementations. **The offline assembler does not yet
render the editor's new finish/light overrides or photovoltaic installations.**

| Where | What it owns |
| --- | --- |
| [`apps/web`](apps/web) | React UI, Three.js scenes, editor, walkthrough and translations |
| [`apps/api`](apps/api) | Accounts, credits, invitations, OpenAI jobs, Blender worker and downloads |
| [`services`](services/README.md) | Reserved location for future .NET backends |
| [`apps/web/src/data`](apps/web/src/data) | Canonical apartment, fixtures, building context and dossier |
| [`packages/scene-model`](packages/scene-model) | Solar calculations, snapshots and multi-floor scene assembly shared by the API and web app |
| [`apps/web/src/energy`](apps/web/src/energy) | Rooftop layout, generation and financial scenarios |
| [`packages/scene-schema`](packages/scene-schema) | Validated scene, project and customization contracts |
| [`packages/asset-schema`](packages/asset-schema) | Product requests, recipes and asset-library contracts |
| [`packages/geometry`](packages/geometry) | Renderer-independent geometry helpers |
| [`scripts`](scripts/README.md) | Development, QA, publication checks, media, scene exports and [Blender tools](scripts/blender) |
| [`tests`](tests/README.md) | Unit, integration and E2E tests, plus local evaluations |

Geometry uses metres. See the [architecture guide](docs/architecture/architecture.md)
for data ownership, coordinates and extension boundaries.

## Development

The complete code and data check also requires **Python 3.10+**:

```sh
pnpm check
```

This runs lint, TypeScript checks, Node and Python tests, read-only snapshot
verification and the production build. It does not require Blender or MCP.

| Command | Purpose |
| --- | --- |
| `pnpm dev` / `pnpm demo` | Start the standalone public demo |
| `pnpm dev:full` | Start the native web + API development workflow |
| `pnpm local:up` | Start the optional Docker backend stack |
| `pnpm build:demo` / `pnpm build:full` | Build the static demo / frontend with backend features |
| `pnpm test` | Run package, script and Python tests |
| `pnpm test:layout` | Check rooms, fixtures and walkthroughs during editing |
| `pnpm ci:browser` | Run the complete browser selection on local previews |
| `pnpm ci:local --plan` | Inspect [affected checks and signed reuse](docs/workflows/local-validation.md) |
| `pnpm ci:local --sign` | Run affected checks on a clean commit and sign the complete local result |
| `pnpm scene:verify` | Check tracked snapshots without writing |
| `pnpm test:e2e:fast` | Browser flows excluding `@webgl`, with one worker |
| `pnpm test:e2e:webgl` | WebGL rendering and input checks, with one worker |
| `pnpm test:e2e` | All main Playwright browser tests |
| `pnpm test:analytics` | Analytics and consent browser checks |
| `pnpm test:accounts` | Real account/project browser flow |
| `pnpm test:demo` | Production demo without backend or external requests |
| `pnpm audit:public` | Scan source and binary metadata for private references |
| `pnpm audit:history` | Check every ancestor of the current revision before publishing |
| `pnpm check:all` | Quality, browser, analytics and account checks |

Install the browser once with
`pnpm --filter @t3-designer/web exec playwright install chromium`.
Browser release checks run locally; some WebGL checks use SwiftShader, so a
passing test is not proof of hardware-GPU behaviour. Inspect rendered captures
and verify the deployed UI as described in the
[release workflow](docs/deployment.md).

### Render with Blender

```sh
pnpm scene:snapshot    # Refresh the tracked JSON snapshots
pnpm blender:render    # Assemble and render with Cycles CPU
```

The default snapshot uses **2026-09-26 at 15:00, Europe/Paris**, independently of
the browser's selected time. Generated scenes, reports and images go under the
ignored `artifacts/` directory. Set `BLENDER_BIN` if needed.
[Blender setup, custom dates and render options →](docs/workflows/blender.md)

## About the reconstruction

This is a generalized demonstration scene derived from an authored apartment model. **Dimensions and building
placement are approximate.** The eight rooms total **49.18 m²** between estimated
wall faces, excluding thresholds. The [geometry notes](docs/model/apartment-geometry.md)
explain the assumptions and the separate balcony area.

The context contains **99 building footprints**, approximate heights,
roads and an example parcel. Geographic identifiers and labels are generalized;
the preserved geometry remains illustrative and is not anonymized survey data. Orientation, facade openings, roof forms and
some fixture dimensions are inferred. The bathroom still needs measurements;
the basement is not reconstructed. Ground is flat. Trees, distant ridges and neighboring facade
details are illustrative. They do not enter solar calculations or saved designs.

Sunlight, artificial lighting and energy results are exploratory studies.
They are not certified insolation, photometric or engineering reports.
The dossier distinguishes modeled examples, observations and missing evidence.
It is not a property record, diagnostic certificate or legal-lot confirmation.

[Apartment geometry](docs/model/apartment-geometry.md) ·
[Building placement](docs/model/apartment-placement.md) ·
[Solar model](docs/__to_reconciliate/solar-model.md) ·
[Source provenance](docs/reference/evidence.md)

## Documentation and privacy

The [documentation index](docs/README.md) collects the architecture, research,
workflows and checkpoints. Other useful starting points:

- [Building research and data attribution](docs/research/building-research.md)
- [Property dossier scope and sources](docs/research/property-dossier.md)
- [Internationalization](docs/__to_reconciliate/i18n.md)
- [Analytics and privacy](docs/__to_reconciliate/analytics.md)
- [Public code and private installations](docs/public-private-boundary.md)

The app includes a neutral `/privacy` notice. Analytics is disabled by default.
Operators can provide a public runtime `site-config.json` describing their own
identity, contact, hosting and retention policy; optional analytics additionally
requires valid settings, a matching hostname and visitor consent. The privacy
page itself is never measured. See [site configuration](docs/__to_reconciliate/site-configuration.md).
Infrastructure addresses, deployment jobs and operator records belong in a
separate private repository; credentials belong in secret storage.

## License and attribution

Original code, documentation, authored 3D geometry and generated textures are
available under the [MIT License](LICENSE). Copyright © 2026 Pablo Coronel.
Forks, modifications and commercial use are welcome; retain the required
copyright and license notices.

If you build on this work, credit **T3 Designer by Pablo Coronel (pablitxn)** and
link to the original repository. This is appreciated, not an additional license
condition.

Third-party dependencies, public datasets and externally supplied reference
material retain their own licenses and rights. Preserve the source attribution
and retrieval dates in the [building research](docs/research/building-research.md)
and [reference evidence](docs/reference/evidence.md).
