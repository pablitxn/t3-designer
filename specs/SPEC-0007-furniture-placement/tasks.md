# SPEC-0007 · Choose and place furniture · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [project screen](../../apps/web/src/private/ProjectEditor.tsx) attaches
the selected model to the project. The [editor model](../../apps/web/src/editor/model.ts)
places a fixture with its own ID and a reference to that model.
The [mobility rules](../../packages/scene-schema/src/apartment.ts) use the
fixture setting first. The [editor controls](../../apps/web/src/editor/ApartmentEditor.tsx)
apply those rules to the current selection.

## Design and execution

Start with an editable floor, a movable object and a fixed installation.
Check the selected layout and the catalog separately. Use the floor model
with a stair opening to check invalid moves. Check undo and redo before
saving. Compare the saved placements after reload.

## Tasks

- [x] **T-01** · Place a second object from the same model. (AC-01)
- [x] **T-02** · Check the disabled controls on a fixed installation in the private editor. (AC-02)
- [x] **T-03** · Check the retained position after a rejected move into a stair opening. (AC-03)
- [x] **T-04** · Reverse and repeat a numeric move. (AC-04)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Add a second placement and reload the saved layout. | Two distinct fixture IDs reference the same project asset and model URL. Editing one position preserves the other. |
| TC-02 | AC-02 | Select a fixed fixture as an editor. Try to move, rotate, duplicate and remove it. | The controls are disabled. The model rejects these operations even when the asset is movable. |
| TC-03 | AC-03 | Move the fixture origin into a stair opening. | The editor rejects the coordinates. The stored fixture keeps its previous position. |
| TC-04 | AC-04 | Change X from 2 to 3, then undo and redo. | The inspector shows 2 and then 3. No save is needed between actions. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The [private editor browser tests](../../tests/e2e/web/editor.spec.ts) use a
simulated API. [OWNER-10](../../tests/e2e/web/owner-qa.spec.ts) uses a local API
with a test generator.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Model references and copies](../../tests/integration/web/editor-model.test.ts), project asset placement in the browser and OWNER-10 | Passed. The browser reopened two placements with one model reference. OWNER-10 verified the project model URL. |
| AC-02, TC-02 | [Mobility overrides](../../tests/units/scene-schema/mobility.test.ts) and fixed objects in the editor model | Passed. The model rejected edits. A local private browser check found all movement, copy and removal controls disabled. The [demo test](../../tests/e2e/web/demo-layout.spec.ts) covers the public controls separately. |
| AC-03, TC-03 | [Regional floor, ceiling and stair opening](../../tests/integration/web/editor-circulation.test.ts) | Passed. The model rejected the move. A local browser check showed the warning, restored X to 5 m and found no project write. |
| AC-04, TC-04 | Numeric movement, undo and redo in the private editor browser suite | Passed. Undo restored 2 m. Redo restored 3 m before saving. |
