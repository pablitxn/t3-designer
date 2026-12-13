# SPEC-0008 · Walk through a home · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [editor](../../apps/web/src/editor/ApartmentEditor.tsx) passes its
current scene to the [walkthrough](../../apps/web/src/walkthrough/Walkthrough.tsx).
The [navigation code](../../apps/web/src/walkthrough/navigation.ts) checks
clearance. The [route planner](../../apps/web/src/walkthrough/route.ts)
uses the current obstacles. The [walkthrough guide](../../docs/__to_reconciliate/walkthrough.md)
describes the controls and limits of the model.

## Design and execution

Compare the editor selection, furniture positions and saved project before
and after a visit. Use the same doorway for the blocked route and manual
passage checks. Exercise the fallback separately with WebGL 2 disabled.

## Tasks

- [x] **T-01** · Return to the unsaved layout. (AC-01)
- [x] **T-02** · Preview a different layout as a viewer. (AC-02)
- [x] **T-03** · Compare passage through a closed and an open door. (AC-03)
- [x] **T-04** · Reset the visit after opening the door. (AC-04)
- [x] **T-05** · Use the return action without WebGL 2. (AC-05)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Move the fridge from 2 to 3.2 metres on the X axis. Visit and return. | The editor shows 3.2. The saved value is 2. Save and undo are available. No project write occurred. |
| TC-02 | AC-02 | Select the alternative in the paused visit. | The fridge moves one metre on the map. The visitor's position stays fixed. The original selection returns without a write. |
| TC-03 | AC-03 | Request a route through a closed door. Try manual movement before and after opening it. | The route fails without moving the visitor. Manual passage succeeds only with the door open. |
| TC-04 | AC-04 | Reset after opening the test door. | Door openness returns to zero. No project write occurred. |
| TC-05 | AC-05 | Load `/#walkthrough` without WebGL 2. | The explanation and return action appear. There is no 3D canvas or entry action. Return exits the walkthrough. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The [browser scenarios](../../tests/e2e/web/walkthrough.spec.ts) use a
project fixture that records writes. The rendered cases use software WebGL.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | Unsaved owner layout | Passed. The editor retained 3.2 m, save and undo. The saved position stayed at 2 m. |
| AC-02, TC-02 | Viewer selection, browser Back and rendered layout preview | Passed. The map changed without moving the visitor. The original editor selection returned without a write. |
| AC-03, TC-03 | [Route tests](../../tests/integration/web/walkthrough-route.test.ts), guided room navigation and rendered door interaction | Passed. The closed door blocked the route. Opening it allowed passage. |
| AC-04, TC-04 | [Door state tests](../../tests/integration/web/walkthrough-navigation.test.ts) and rendered door reset | Passed. Reset closed the door. The saved project stayed unchanged. |
| AC-05, TC-05 | Public walkthrough without WebGL 2 | Passed. The explanation and return action were visible. Return left the visit without loading a 3D canvas. |
