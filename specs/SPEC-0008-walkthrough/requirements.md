# SPEC-0008 · Walk through a home

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can walk through a layout at eye level to see
how the furniture affects movement between rooms. A viewer can explore
the owner's alternatives without changing the saved design.

## Scope

This spec covers entering a private design, moving between rooms, trying
another layout and returning to the editor. The public demo also has a
direct entrance. Furniture dimensions and model geometry can be estimates.
The walkthrough cannot certify physical clearance in the real home.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A member starts a visit from the editor. | Show the selected variant and layout, including the editor's unsaved changes. | A viewer can choose among saved alternatives only. The public route opens the demo apartment. |
| R-02 | The visitor enters a room or follows a route. | Use a free starting position. Respect walls, furniture, closed doors and changes in floor height. | If no free route is found, keep the current position. A guided walk cannot open a door. |
| R-03 | The visitor opens a door or previews a different layout. | Update the passage or furniture for this visit. Keep the visitor's position if it still has enough space. | Block a door movement that would hit the visitor. Find a new free position if the layout obstructs the old one. |
| R-04 | The visitor returns to the editor. | Keep the editor's original selection and draft. Leave the saved project unchanged. | Reloading the whole page loads the saved design and can discard unsaved edits. |
| R-05 | The browser cannot display the 3D visit. | Show the floor plan, explain the limitation and let the visitor return. | Entry into the 3D scene is unavailable. |

## Functional acceptance criteria

### AC-01 · Visit a draft before saving it (R-01, R-04)

- **Given** an owner has copied a layout and moved a fridge without saving
- **When** the owner visits the copy, changes the visit time and returns
- **Then** the editor still shows the copy with the moved fridge.
  The owner can undo or save the edit. The saved project has not changed.

### AC-02 · Inspect two alternatives as a viewer (R-01, R-03, R-04)

- **Given** a viewer is standing in a spot that is free in both layouts
- **When** the viewer pauses the visit and previews the other layout
- **Then** the furniture moves to its other positions. The visitor stays
  in place. Returning restores the editor selection and leaves it read-only.

### AC-03 · Reach a room behind a door (R-02, R-03)

- **Given** a closed door blocks the only route to a room
- **When** the visitor asks to walk there
- **Then** the visit reports that it found no route. The visitor stays
  in place. After opening the door from a clear position, the visitor
  can walk through the doorway.

### AC-04 · Restart the visit (R-03, R-04)

- **Given** a visitor opened a door that was closed at entry
- **When** the visitor pauses and returns to the start
- **Then** the door is closed again. Its saved position stays unchanged.

### AC-05 · Leave a visit without 3D support (R-05)

- **Given** the browser cannot use WebGL 2
- **When** the visitor opens the public walkthrough
- **Then** the visitor sees the limitation and can return to the design
  without entering a 3D scene.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-01, AC-02 | Check who can save after a visit. |
| [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md) | R-02 | AC-01, AC-02, AC-04 | Check which positions and door settings belong to each layout. |
| [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md) | R-03 | AC-01, AC-02 | Check which alternative appears on entry and return. |
| [SPEC-0007](../SPEC-0007-furniture-placement/requirements.md) | R-03 | AC-02, AC-03 | Check whether a moved object changes the available space. |
