# Project studio UI and regression audit

Reviewed locally on 2026-12-27 against the working tree at `36013a2`, including
the pre-existing local changes. The implementation uses the existing private
project, scene, planning and account APIs. There is no data migration. All
automated writes used test projects or isolated databases. No sample costs,
names or layouts were seeded into an existing project.

## Scope and preservation checks

| Surface | Behavior checked |
| --- | --- |
| Design | Room focus, free furniture movement, camera-only navigation, existing selection and keyboard actions, dimension overlays, full walls, grid, object details, openings, lighting, finish controls, undo and redo. |
| Layouts | Each layout covers the entire apartment on its active floor. Layouts stay under the relevant architecture. Saved layout names are retained. The modular sofa changes configuration from its inspector without creating a layout. |
| Renovation | Room and floor views, optical zoom, reset, pause and continue, local edits per layout, priced and unpriced ideas, explicit application to a new layout, undo and save. |
| Planning | Existing categories, quantities and units, ideas, partial and final payments, links, price limits, filtered totals, keyboard editing, paste validation, CSV export and linked 3D trials. |
| Information | Floor plan and room details, measured and estimated dimensions, original records and review history, daylight, time-zone transitions, solar output, building context and existing energy settings. |
| Project tools | Library attachment and pinned versions, project notes, sharing, permissions, account access, foundation agents, recovery points, floor switching and conflict protection. |

The approved flow removes the comparison action. Existing version selection,
model previews, undo and the source layout remain available. Projects awaiting
accepted foundations retain their setup and planning screens. The WebGL
fallback is schematic. Measurements remain subject to the source survey.
Solar configuration feeds the existing energy model. Map shadows illustrate
sun direction and do not add another loss factor to generation.

## Verification

Run the following checks from the repository root. The browser suites use
Playwright from the web workspace. Local test runs used separate ports,
temporary output and isolated API data. Test counts below overlap across
roles, browsers and targeted reruns.

| Command or suite | Result |
| --- | --- |
| `pnpm --filter @t3-designer/web typecheck` and `pnpm --filter @t3-designer/web lint` | Passed. TypeScript includes the web tests. |
| `pnpm --filter @t3-designer/web test` | 347 passed, including eight new sheet and sofa checks. The initial local baseline had 339 passing tests. |
| `pnpm --filter @t3-designer/web exec playwright test --grep-invert @webgl --workers=2` | 197 passed. Two opt-in tests require saved official parcel responses. |
| `pnpm --filter @t3-designer/web test:e2e:webgl` | 35 passed and three skipped in headless Chromium. The pointer-lock case then passed using Chrome in an isolated profile. Two saved-data cases remain opt-in. |
| `playwright.viewer-non3d.config.ts` and `playwright.viewer.config.ts` | 17 passed on desktop and 17 on the 375 px phone profile. Five additional desktop WebGL checks passed, including a missing-model fallback. |
| `playwright.shared-editor.config.ts` | 19 passed on Chromium desktop. All 19 mobile Chromium scenarios passed across the initial run and targeted reruns. Seven selected narrow mobile WebKit scenarios passed. |
| `playwright.owner.config.ts` | All 18 desktop cases passed, as did five selected cases at 360 px. All three desktop WebGL cases passed with the isolated API, including previewing a library model and saving only the layout copy. |
| `pnpm --filter @t3-designer/web build:full` and `pnpm --filter @t3-designer/web build` | Both built successfully in separate temporary directories. Vite still warns about large chunks. |
| `pnpm --filter @t3-designer/web test:demo` | All three production demo tests passed. The default build works without an API and excludes account code. |
| `node scripts/audit/audit_public_artifacts.mjs --build "$DEMO_OUT"` | No findings across 1,600 source and public build files. This scanner checks known patterns. |
| `pnpm audit:english` and `git diff --check -- apps/web/src tests/e2e/web` | Passed. The language check covers a bounded list of phrases. |

To repeat a role suite, run
`pnpm --filter @t3-designer/web exec playwright test --config <config> --project <profile>`.
Set `T3_QA_WEBGL=true` for the owner
WebGL suite. For the native pointer test use `T3_PLAYWRIGHT_EXECUTABLE_PATH`
with a local Chrome executable and filter `walkthrough.spec.ts` by
`acquires native pointer lock`.

## Findings and limits

- A check against the unchanged public walkthrough reproduced the old
  cross-tab relocation failure. Its test mixed stored coordinates with the
  rendered demo scale. The fixture now targets the rendered table position
  and still checks safe relocation. The public movement rules are unchanged.
- Cold WebGL loading and isolated Vite cache paths affected two test probes.
  The viewer waits for model geometry. The energy probe locates the active
  module. Camera and rendering assertions remain in place.
- An owner test exposed a second successful foundation acceptance without a
  fresh confirmation. The notice now follows the saved revision in the
  open tools dialog. The test waits for the previous confirmation to expire.
- After changing the revision notice, all 46 selected editor, foundation,
  planning, solar and walkthrough UI tests passed again. Four additional
  WebGL reruns covered camera-only movement with dimensions, roof settings,
  an isolated building and the live renovation camera.
- An isolated owner asset test installed its second confirmation listener
  before the first cost prompt had appeared. Both handlers could act on the
  same prompt. The test now waits for each close and asserts the cost twice.
  The application continues to use the same charging and retry rules.
- A local responsive sweep covered seven sections in three languages across
  twelve viewport sizes from 320 to 1390 px, including 844 × 390 landscape.
  Chromium and WebKit each passed 252 checks of the main containers and
  controls with WebGL disabled. The checks used browser emulation. Separate
  WebGL runs and a visual review of the running private app covered the 3D
  workflow. The live inspection did not save any edits.
- The two parcel cases require `T3_CABA_RESEARCH_DIR`. The two optional 3D
  fixtures require a saved inference and the prepared Petersen source.
  No live acquisitions, paid inference, physical device certification,
  remote CI or deployment ran during the review. Three.js reports an existing
  clock deprecation. WebKit logged a delayed preload in the isolated preview.
- Technical comments, test names and this report are in English. Spanish
  and French UI copy, accessible names used in tests, fixture values,
  product names and existing API identifiers were preserved or localized
  intentionally. The checks do not certify every string. No remote pull
  request text was created or changed.
