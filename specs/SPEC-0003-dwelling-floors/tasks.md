# SPEC-0003 · Describe a dwelling and its floors · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [setup form](../../apps/web/src/private/ProjectFoundations.tsx)
uses a stable ID for each floor, even when its number changes.
The [schema](../../packages/scene-schema/src/foundations.ts) checks
floor IDs and numbers separately. The [project service](../../apps/api/src/projects.ts)
checks each plan reference before it saves the floor assignments.

The form limits floor notes to 4,000 characters. The schema accepts
20,000. The form also shows narrower ranges for measurements than the
schema accepts. These differences need review before either limit changes.

## Design and execution

Start with a new private project. Save two floors with different data.
Check the saved revision after a rejected edit. Use distinct plan names
to check the assignments after reload. An upload stores the image before
the user saves its assignment to a floor.

## Tasks

- [x] **T-01** · Check the details of both floors after reload. (AC-01)
- [x] **T-02** · Correct a duplicate number with a negative floor number. (AC-02)
- [x] **T-03** · Check the plan previews and the number of floors with plans. (AC-03)
- [x] **T-04** · Check upload limits and the removal of one assignment. (AC-04)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Save floor 2 with an elevation of 5.4 m and a ceiling height of 2.6 m. Leave floor 0 unchanged. | The two IDs differ. The measurements and notes belong to floor 2. The ground floor retains null measurements. Reload shows both floors. |
| TC-02 | AC-02 | Try to save two floors numbered 0 at revision 1. Change the second number to −1. | The invalid save leaves revision 1 intact. The next valid save stores both 0 and −1. |
| TC-03 | AC-03 | Upload one named image per floor. Save both assignments. Reload the project. | The project has two floors with plans. The previews use project image URLs. The scene remains null. |
| TC-04 | AC-04 | Try an SVG, a PNG of 5,242,881 bytes and four small PNGs. Remove one of the four plans. | The form rejects the first two files. Upload stops at four images and resumes after removal. The saved floor has three references. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The owner tests use the local API and SQLite. The
[floor form tests](../../tests/e2e/web/project-foundations.spec.ts)
use simulated API responses in desktop Chromium.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Floor schema](../../tests/units/scene-schema/foundations.test.ts), [saved floors](../../tests/integration/api/project-foundations.test.ts) and [floor form](../../tests/e2e/web/project-foundations.spec.ts) | Passed. The upper floor kept its details after reload. A local browser check also compared the floor IDs and the empty elevation and ceiling height on floor 0. |
| AC-02, TC-02 | [OWNER-02](../../tests/e2e/web/owner-qa.spec.ts) and [duplicate numbers](../../tests/units/scene-schema/foundations.test.ts) | Passed. The duplicate left revision 1 intact. The correction saved floors 0 and −1. |
| AC-03, TC-03 | [Plan references](../../tests/integration/api/project-foundations.test.ts) and [two floors with plans](../../tests/e2e/web/project-foundations.spec.ts) | Passed. The service rejected an unrelated reference. The form counted two floors with plans. A local browser check matched each preview to its floor after reload. |
| AC-04, TC-04 | [OWNER-02 and OWNER-14](../../tests/e2e/web/owner-qa.spec.ts) | Passed for the invalid files, the four-image limit and three saved assignments. This check does not inspect the removed image in storage. |
