# SPEC-0006 · Compare architectural variants and furniture layouts · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [editor model](../../apps/web/src/editor/model.ts) tracks the active
variant and each variant's active layout. The [editor](../../apps/web/src/editor/ApartmentEditor.tsx)
keeps a viewer's selection local. The [project screen](../../apps/web/src/private/ProjectEditor.tsx)
saves the floor scenes. A scene without editor data opens with one original
variant and one original layout.

## Design and execution

Use the same floor for both comparisons. Check the original after each
change to a copy. Check the active pair after a save and reload. Repeat
selection with a viewer account. Keep each variant's proposed dividers
separate from its layout settings.

## Tasks

- [x] **T-01** · Check the divider in every layout of the copied variant. (AC-01)
- [x] **T-02** · Compare furniture and lighting before and after a layout change. (AC-02)
- [x] **T-03** · Reload the saved project with both copies selected. (AC-03)
- [x] **T-04** · Inspect a different layout as a viewer. (AC-04)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Duplicate a two-layout variant and add a divider. | Only the copy gains the wall and its geometry. Both layouts use it. Removal of a source wall fails. |
| TC-02 | AC-02 | Change a fixture position and lighting in a layout copy. | Switching layouts restores each set of values without changing the variant's walls. |
| TC-03 | AC-03 | Save and reload a nondefault variant and layout. | Both active IDs survive. The displayed scene matches the selected pair. |
| TC-04 | AC-04 | Change layout with read-only access. | The displayed fixture changes position. The editor sends no project write. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The [editor browser suite](../../tests/e2e/web/editor.spec.ts) uses a simulated
API. [OWNER-10](../../tests/e2e/web/owner-qa.spec.ts) uses the local API and
a test generator.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Architectural copies and partition removal](../../tests/integration/web/editor-model.test.ts). Copied variant with a divider in the browser. | Passed. Only the copy had the divider. A local browser check switched between both layouts in each variant. |
| AC-02, TC-02 | Independent layouts, [finishes and lighting](../../tests/integration/web/customization-model.test.ts) in the model and browser suites. | Passed. Separate browser cases restored the original fridge position and natural light when switching layouts. |
| AC-03, TC-03 | Saved layout selection in the browser and both IDs in OWNER-10. | Passed. OWNER-10 reopened the copied variant and layout with the chosen finish. |
| AC-04, TC-04 | Viewer inspection and zero writes in the browser suite. | Passed. The viewer saw the alternative without editing controls for copies or a project write. |
