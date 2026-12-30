# SPEC-0010 · Plan home purchases and renovation work · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

On 2026-12-26 the requester reviewed project permissions, room and category
organization, wishlist exclusion, estimates, suppliers, actual costs and a
3D trial in a separate layout. The requester also approved a model change
for a fixed installation in that copy if size, position and lock stay intact.

The [project editor](../../apps/web/src/private/ProjectEditor.tsx) owns a
draft across floors. The [project service](../../apps/api/src/projects.ts)
checks membership and saves a revision. The [editor model](../../apps/web/src/editor/model.ts)
materializes the active layout in the floor scene.

## Design and execution

Store a validated planning document on the project. Keep the same save
boundary as other project edits. Support older clients that omit the new
field. Keep private costs out of the public scene and plan geometry.
Represent money in minor units and quantity in thousandths. Derive totals
from entries. Keep asset references local to the corresponding floor.
Reuse the [project asset picker](../../apps/web/src/private/ProjectAssetPicker.tsx)
and store the project attachment ID for an imported model. Use the editor
renderer for a temporary comparison before applying a copy.

Honor the separate planning permission on reads, saves and copies.
Refresh the permission on focus and while the project stays open. Remove
planning views and financial drafts when permission ends. A design-only
save must preserve the owner's stored plan.

## Tasks

- [x] **T-01** · Validate the plan and its monetary calculations. (AC-01 to AC-03)
- [x] **T-02** · Persist the plan with project saves and copies. (AC-01, AC-06)
- [x] **T-03** · Add the list, item form, filters and budget view. (AC-01 to AC-03, AC-06)
- [x] **T-04** · Preview catalog items in an independent layout. (AC-04, AC-05)
- [x] **T-05** · Exercise the full workflow and record local evidence. (AC-01 to AC-06)
- [x] **T-06** · Check the planning permission separately from the project role. (AC-07)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Save with a null scene. Read, edit and remove items. | A round trip retains the list and the empty scene. Invalid fields and duplicate IDs fail. |
| TC-02 | AC-02 | Move a priced item between lists. | The same ID occurs once. Only included amounts count. |
| TC-03 | AC-03 | Test fractional quantities, partial and final costs, missing prices and a zero limit. | Round once per line. Count actual spending once. Preserve the difference between zero and missing. |
| TC-04 | AC-04 | Preview a different pinned model. Reload both layouts. | Only one placement changes in the copy. Reject references from outside the floor catalog. |
| TC-05 | AC-05 | Fit a replacement to a fixed object. Cancel or confirm. | Cancel leaves the active layout, its objects and the number of layouts unchanged. The confirmed fixture retains its transform, size and fixed mobility even for a movable model. |
| TC-06 | AC-06 | Save as owner, editor, viewer and nonmember. Send an old revision and clone the project. | Enforce role checks and reject stale edits. A copy uses independent data and its own asset references. |
| TC-07 | AC-07 | Remove planning permission from an editor. Try the planning URL, a direct write and a design-only save. | Hide planning. Omit the field from the response. Reject the financial write with 403. Preserve the plan through the design save. |

## Verification and English audit

Local working tree on 2026-12-26. Node 26.15.1, pnpm 12.15.0 and
Playwright 1.63 on macOS. Tests used temporary projects, isolated accounts
and local servers. No production data, external modeling service or
payments were involved. The working tree includes ongoing measured-home
work. These results cover the combined tree.

| Criteria | Automated checks | Result |
| --- | --- | --- |
| AC-01, AC-02, AC-03 and TC-01 to TC-03 | [Schema and arithmetic](../../tests/units/scene-schema/home-plan.test.ts) and [input handling](../../tests/integration/web/home-planning.test.ts) in `pnpm test` | Passed. Unknown prices, explicit zero, fractional quantities, rounding, advances, final spending, unsafe links, duplicate IDs and invalid amounts. |
| AC-01, AC-04, AC-06 and TC-01, TC-04, TC-06 | `node --test tests/integration/api/accounts-projects.test.ts` with a disposable `TEST_DATABASE_URL` | All 31 checks passed across SQLite and PostgreSQL 17. Includes a blank project, legacy saves, stale revisions, role boundaries and project-specific model IDs on a copy. |
| AC-04, AC-06 and TC-04, TC-06 | [Project foundations](../../tests/integration/api/foundation-projects.test.ts) and [agent](../../tests/integration/api/foundation-agent.test.ts) in `pnpm test` | Passed. A floor rebuild can retire a link. Existing costs stay editable. A restored design leaves current spending alone. The modeling agent does not receive the plan. |
| AC-04, AC-05 and TC-04, TC-05 | [Editor trials](../../tests/integration/web/home-planning.test.ts) and [survey corrections](../../tests/integration/web/measured-home.test.ts) in `pnpm test` | Passed. Covers new objects, movable replacements, fitted models, invalid choices and changes to installed dimensions after a trial. |
| AC-01 to AC-06 and TC-01 to TC-06 | `pnpm --filter @t3-designer/web exec playwright test home-planning.spec.ts --workers=1` | All ten [browser scenarios](../../tests/e2e/web/home-planning.spec.ts) passed with a simulated API. They include mobile input errors, wishlist undo, overruns, large ARS totals, currency confirmation, retrying an attachment, the schematic fallback, saving alternatives and concurrent edits. |
| AC-01, AC-02, AC-06 and TC-01, TC-02, TC-06 | `pnpm test:accounts` and `pnpm --filter @t3-designer/web exec playwright test --config playwright.shared-editor.config.ts --grep AC-06` | [Account flow](../../tests/e2e/web/private-auth.browser.ts) passed with the real local API, including direct access after sign-in. The [shared editor](../../tests/e2e/web/shared-editor.spec.ts) passed on all six Chromium and WebKit profiles. Demotion closes an open quote and revocation clears the read-only dialog. |
| AC-04, AC-05, AC-06 and TC-04, TC-05, TC-06 | `T3_QA_WEBGL=true pnpm test:owner` with temporary ports, [WebGL inspection](../../tests/e2e/web/owner-webgl.spec.ts) | All nine passed on Chromium at 360 × 800, 430 × 932 and 1440 × 1000. Each profile rendered an existing GLB, compared a catalog model and tried a private library model. The project copy served its own model from the new attachment. |

### Regression checks

- `pnpm check` passed lint, type checks, all 758 automated tests, scene
  verification, the default build and its public artifact audit.
  `pnpm --filter @t3-designer/web exec vite build --mode full` passed
  with an isolated output directory. The private planning module loads
  on demand and adds about 14 kB of compressed JavaScript.
- The [shared editor](../../tests/e2e/web/shared-editor.spec.ts) suite
  passed all 18 Chromium desktop tests. [Owner cases 10 and 18](../../tests/e2e/web/owner-qa.spec.ts)
  also passed after reusing the picker. They check existing project
  attachments, pinned revisions and library privacy. Run with
  `pnpm --filter @t3-designer/web exec playwright test --config playwright.shared-editor.config.ts --project chromium-desktop`
  and `pnpm --filter @t3-designer/web exec playwright test --config playwright.owner.config.ts --project chromium-desktop --grep 'OWNER-(10|18)'`.
- `pnpm test:e2e:fast` passed 149 browser cases. Two independent
  Argentina cadastre scenarios were skipped because the optional saved
  acquisition directory was unset. After adding a narrow-screen currency
  case, the targeted suite passed all ten planning scenarios.
- `pnpm --filter @t3-designer/web exec playwright test --config playwright.viewer.config.ts --project chromium-desktop`
  passed all 22 [viewer scenarios](../../tests/e2e/web/project-viewer.spec.ts).
  The missing-model test deliberately exercises a failed model load.
- `pnpm audit:public`, `pnpm audit:english` and `git diff --check` passed.
  A local link and ID check resolved both spec files, the catalog entry,
  referenced rules and the mapping of all six criteria to browser tests.

### Visual review

- Compared the Spanish desktop view with the approved flow and the local
  design reference. The tab strip, action order, four totals, progress
  bar, wishlist counts, filters, column order and status indicators match.
  The implementation uses the existing project shell, its denser type and
  the actual catalog previews. It shows an edit action for a configured
  limit. The shorter search placeholder has a descriptive accessible label.
- Inspected the populated plan, empty state, wish inclusion and undo,
  form, fallback and WebGL previews. The local browser sweep covered
  widths from 320 to 1440 px, Spanish and dark French in Chromium and
  English in WebKit. It found no horizontal overflow in those flows.
  The project shortcut opened planning without mounting the design editor.
- A new mobile hit test reproduced the library picker appearing under
  the sticky footer. Scrolling after the options load brought the action
  into view. The test now checks the actual hit target before any click.
- Large amounts used to break inside cents or the currency code.
  An ARS fixture reproduced this on a 320 px viewport. The compact
  summary now aligns long amounts by row. Totals fit on one line each
  from 320 to 1024 px in that regression case.
- Checked aligned kitchen views with the same camera. The mesh changes
  while the slot position, rotation and installed size stay fixed.
  Switching back restores the original scale. For a sink and cabinet
  comparison, `measure.py` from Three.js Visual Validation reported
  p1 9.2, p95 241.9 and zero clipping in both kitchen regions. Median
  luminance changed from 111.0 to 111.6 and local contrast from 3.35 to
  3.18. These are comparison checks for existing models and lighting.
  They do not certify manufacturing tolerances, material quality or
  performance on physical devices. WebGL used Chromium SwiftShader.

### Scope and limits

- Technical documentation, test names and code comments were reviewed
  in English. Spanish and French UI strings, existing API messages and
  fixture values exercise localized behavior. They are intentional.
  `pnpm audit:english` checks a bounded phrase list. No remote PR text
  was created or reviewed.
- A project uses EUR initially. A member can change the currency with
  confirmation when amounts exist. This changes the unit for the whole
  plan and preserves the numbers. It does not apply an exchange rate.
- Browser diagnostics included the existing Three.js Clock deprecation.
  Vite reported the existing large-chunk advisory. Neither is a failed
  assertion. A local port restriction required running the server tests
  with loopback access. The initial account URL expectation and shared
  category locator were corrected and both flows passed on rerun.
- When rendering multiple suites concurrently, a software WebGL run
  exceeded the 20-second action timeout while switching from Design.
  The isolated run passed with the same limit. The direct planning flow
  can now attach a private model without starting a background canvas.

### Security regression checks

The requester confirmed the migration policy on 2026-12-29. Preserve current
access. Apply the new rules to new grants and increases in access. See the
[account and project suite](../../tests/integration/api/accounts-projects.test.ts)
for SQLite and PostgreSQL coverage. Run `pnpm test:accounts` with disposable
accounts for browser coverage. The [rollout guide](../../docs/security.md)
describes the operational limits and the remaining work.
