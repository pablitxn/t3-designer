# SPEC-0009 · Calibrate a private home from a furnished example · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The owner selected a local private project based on the public example.
The public tour expands the reference geometry. It cannot supply measured
lengths. The private template must retain its own evidence and saved edits.
The default foundation workflow keeps its review rules.

## Design and execution

Use the authenticated project service and its revision checks. Start with
the bundled reference and allow only pinned catalog models. Store field
evidence with the private scene. Rebuild wall solids and collision bounds
in metres. Keep the public example and source data out of each other's
persistence paths.

Use the existing editor history for corrections. A field observation can
have a measured, provisional or derived value. Store changes separately,
including an explicit confirmation when a measurement matches an estimate.
An incomplete projection remains in the worksheet. Only a located footprint
with enough vertical data can affect the walk. Reuse the same installed
fixture bounds for rendering, the plan, movement and clearance estimates.

Keep the current installation private to the workstation. Use the existing
account bootstrap and a persistent database outside the served tree.
Do not include real worksheets, session material or local account details
in the repository, public assets or client build.

## Tasks

- [x] **T-01** · Add an explicit private template and test access. (AC-01)
- [x] **T-02** · Bind supported measurements to a dimensioned plan. (AC-02)
- [x] **T-03** · Update the private model and preserve layout edits. (AC-03)
- [x] **T-04** · Check persistence, navigation and public isolation. (AC-04)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Create a template and a blank project. | Independent IDs. Only the template has a scene. |
| TC-02 | AC-02 | Supply contradictory spans. | Preserve source values and show the difference. |
| TC-03 | AC-03 | Resize a room and try an invalid opening. | Keep the layout edits and reject the invalid model. |
| TC-04 | AC-04 | Save, reload and walk. | Keep the active design and reach the rooms. |

## Verification

| Criteria | Automated test and command | Environment, result and limits |
| --- | --- | --- |
| AC-01 | `node --test tests/integration/api/private-template.test.ts` | Local database. Verified ownership, stale saves and pinned catalog paths. |
| AC-02 to AC-04 | `node --test tests/integration/web/measured-home.test.ts` | Synthetic inputs. Verified geometry, bounds, visit history, corrections, routes and independent layouts. |
| AC-01 to AC-04 | `pnpm --filter @t3-designer/web exec playwright test private-auth.spec.ts editor.spec.ts --workers=1` | Chromium with mocked endpoints. Verified sign-in, the file-free workflow, invalid import, draft protection, save and reload. |
| AC-01, AC-04 | `pnpm test:accounts` and `pnpm test:demo` | Local API and public production build. Verified access, revocation and public isolation. |
| AC-02 to AC-04 | Local browser exercise | Reopened a private worksheet after an API restart, switched layouts, checked the exported worksheet and visited all rooms. Software WebGL and a mobile viewport. No claim of physical verification. |
