# SPEC-0007 · Choose and place furniture

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person furnishing a home can try several placements of the same model
and keep the arrangement that works best for the room.

## Scope

This spec covers the project catalog and the objects in the selected
private layout. Creating a 3D model and buying furniture are outside scope.
Placement is approximate. An accepted position does not guarantee that the
entire object fits or leaves a clear path.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | An editor places a model from the project catalog. | Create a separate object in the active layout. Keep the chosen model version. Moving or removing one object leaves the model and other objects intact. | Adding a model to the catalog alone places no object. |
| R-02 | An editor selects an object. | Allow movement, rotation, duplication and removal for movable objects. Keep fixed installations available for inspection with those actions disabled. | A fixed placement stays locked even if the same model can move elsewhere. |
| R-03 | An editor changes a position. | Keep the object's reference point inside the floor plan and outside stair openings. Keep the object between the local floor and ceiling. | A rejected move leaves the previous position intact. |
| R-04 | An editor tries a move or rotation. | Allow undo and redo in the current editing session. | Reloading a saved project restores the saved placement without the undo history. |

The [public demo](../../docs/__to_reconciliate/public-demo.md) stores its layout in
the browser. It can hide or show a fixed installation while keeping its
position locked. This visibility option does not remove an installation
from a private project.

## Functional acceptance criteria

### AC-01 · Reuse the same model (R-01)

- **Given** a room already contains one object from the project catalog
- **When** the editor places the same model again and moves one object
- **Then** the other object stays in place. After a save and reload, both
  objects still use the chosen model.

### AC-02 · Inspect a fixed installation (R-02)

- **Given** an editor can move a fridge but the toilet is fixed
- **When** the editor selects the toilet
- **Then** its details are visible. The controls to move, rotate, duplicate
  and remove it are disabled.

### AC-03 · Keep a valid position (R-03)

- **Given** a low table stands beside a stair opening
- **When** the editor tries to move its reference point into the opening
- **Then** the move fails and the table stays in its previous position.

### AC-04 · Compare positions before saving (R-02, R-04)

- **Given** a movable object is at 2 m on the X axis
- **When** the editor moves it to 3 m and selects **Undo**
- **Then** the position returns to 2 m. **Redo** restores 3 m.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md) | R-02 | AC-01, AC-04 | Check which layout receives a placement change and which layouts retain their objects. |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-01, AC-02, AC-03, AC-04 | Check who can change the arrangement and save it. |

**Context** — [SPEC-0010](../SPEC-0010-home-planning/requirements.md) R-06
covers a model trial in a separate layout. Check AC-02 here if the trial
changes how a fixed installation stays locked.
[SPEC-0008](../SPEC-0008-walkthrough/requirements.md) covers
visits to the current arrangement.
