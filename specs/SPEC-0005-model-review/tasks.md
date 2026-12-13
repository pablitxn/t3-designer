# SPEC-0005 · Review and accept a 3D model · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [workshop](../../apps/web/src/private/FoundationAgentWorkshop.tsx)
shows one history for each foundation. The [agent service](../../apps/api/src/foundation-agent.ts)
checks the final review. The [project service](../../apps/api/src/projects.ts)
checks the revision and the saved inputs on acceptance. It uses
[scene assembly](../../packages/scene-model/src/foundation-scenes.ts) to build
the floors. The [editor](../../apps/web/src/private/ProjectEditor.tsx)
checks [readiness](../../packages/scene-schema/src/foundations.ts) and the
alignment with the accepted dwelling.

## Design and execution

Use a private project with two floors and a building source. Check the
review history before applying a version. Compare the saved project after
each acceptance. Test the dwelling and building corrections separately.
Use a building with an explicit reference to the dwelling version for the
alignment check.

## Tasks

- [x] **T-01** · Check the question history after a reply. (AC-01)
- [x] **T-02** · Inspect review findings and acceptance controls as an owner and a viewer. (AC-02)
- [x] **T-03** · Try to apply a version after changing the saved inputs. (AC-03)
- [x] **T-04** · Reopen the editor after accepting both foundations. (AC-04)
- [x] **T-05** · Restore the project after replacing its dwelling. (AC-05)
- [x] **T-06** · Compare both interiors after a building correction. (AC-06)
- [x] **T-07** · Check the editor before and after the alignment correction. (AC-07)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Reply to a `needs_input` version. | The next attempt references the previous version. The original question persists. The project still has no scene. |
| TC-02 | AC-02 | Inspect an intermediate review, the final review and a building citation. Try to accept as a viewer. | Only the final result of a successful review is eligible. The viewer has no acceptance control. The API returns 403 for the viewer's request. |
| TC-03 | AC-03 | Submit a version with an obsolete input fingerprint or a stale project revision. | Each request returns 409. The saved project keeps its current revision and inputs. |
| TC-04 | AC-04 | Apply the two versions separately. Reload the project. | The first acceptance leaves `stage` at `setup` with a null scene. The second sets `stage` to `ready`. The two floor scenes and the floor selector persist. |
| TC-05 | AC-05 | Cancel the replacement, confirm it and restore its checkpoint. | Cancellation keeps the revision. Confirmation changes the dwelling version. Restoration recovers the original version ID and scene. |
| TC-06 | AC-06 | Replace the building while keeping the accepted dwelling. | The updated building appears on each floor. The prior interior edits and active floor remain. |
| TC-07 | AC-07 | Replace the dwelling referenced by the building. Try the old alignment before applying a corrected one. | The building returns to `draft`. The previous scene remains stored. The old alignment returns 409. The editor opens again with the replacement dwelling after correction. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The owner tests use desktop Chromium, the local API, SQLite and simulated
generation. The workshop and alignment browser tests use API fixtures.
These checks do not measure reconstruction accuracy from real plans.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [OWNER-05](../../tests/e2e/web/owner-qa.spec.ts) and [clarification history](../../tests/e2e/web/foundation-agent.spec.ts) | Passed. The new attempt referenced the earlier version. The original question remained in the history. |
| AC-02, TC-02 | [Review and viewer access](../../tests/integration/api/foundation-agent.test.ts) and [workshop controls](../../tests/e2e/web/foundation-agent.spec.ts) | Passed. The owner could inspect the correction and citation. The viewer had no acceptance action. The service rejected the viewer request. |
| AC-03, TC-03 | [Saved inputs and revisions](../../tests/integration/api/foundation-projects.test.ts) and [OWNER-15](../../tests/e2e/web/owner-qa.spec.ts) | Passed. The old proposal could not replace the changed inputs. |
| AC-04, TC-04 | [Independent floors](../../tests/integration/api/foundation-projects.test.ts), [OWNER-05](../../tests/e2e/web/owner-qa.spec.ts) and [two-floor editor](../../tests/e2e/web/foundation-agent.spec.ts) | Passed. The editor opened after both acceptances. Both floors were available after reload. |
| AC-05, TC-05 | [OWNER-05 and OWNER-15](../../tests/e2e/web/owner-qa.spec.ts) and [checkpoint restoration](../../tests/integration/api/foundation-projects.test.ts) | Passed. OWNER-05 checked cancellation and replacement. OWNER-15 recovered the previous scene. |
| AC-06, TC-06 | [Building correction](../../tests/integration/api/foundation-scenes.test.ts) and [replacement confirmation](../../tests/e2e/web/foundation-agent.spec.ts) | Passed. The scene tests covered all floors. A local browser check confirmed the new building height, the active floor and both retained interiors. |
| AC-07, TC-07 | [Version alignment](../../tests/integration/api/foundation-agent.test.ts) and [editor availability](../../tests/e2e/web/foundation-registration-status.spec.ts) | Passed. The API rejected the old alignment. Chromium showed the warning and hid the floor selector. The selector returned after reload with corrected data. |
