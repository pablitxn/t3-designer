# SPEC-0009 · Calibrate a private home from a furnished example

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

An owner wants to use a familiar apartment as a starting point. The owner
can use measurements from visits to plan a home or a guest stay. The owner
must be able to check assumptions before deciding which furniture fits.

## Scope

This feature covers the T3 example, the measurement record, the model and
its layouts. The surrounding building stays illustrative. Online transfer,
automatic reconstruction from private photos and certification are outside
the scope.

The example has its own illustrative dimensions. A new measurement sheet
starts with estimates. The owner can instead load a saved worksheet. A
worksheet includes the observations, corrections, visit notes and locations
of projections. Transferring furniture, project members, private assets and
other project content between installations is a separate feature.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A signed-in person selects the example. | Create an independent private project. Keep the public demo, saved public layouts and other projects unchanged. | The default creation flow still starts empty. |
| R-02 | The owner supplies measurements. | Keep the entries, their sources and missing values. Use clear spans in the model. Distinguish assumptions and discrepancies from confirmed inputs. | Do not place an obstruction without a location. |
| R-03 | An editor corrects a dimension. | Update the private plan, 3D view and walk. Keep the previous source readings, the reference and the independent layouts. Reject invalid geometry. | A viewer can inspect the model only. |
| R-04 | A member reopens a saved project. | Show the saved measurements and the selected design. Keep a separate view of the original example. | A stale save must not overwrite newer measurements. |

## Functional acceptance criteria

### AC-01 · Start from the example (R-01)

- **Given** a signed-in owner
- **When** the owner selects the example during project creation
- **Then** the owner can edit a private copy. Another account cannot read it.
- **And** opening the project link while signed out requires sign-in and a
  fresh membership check before showing its contents.

### AC-02 · Review field evidence (R-02)

- **Given** a visit with dimensions, partial spans and missing readings
- **When** the owner loads the measurements
- **Then** the owner sees which values determine the plan and which still need a check.
- **And** the owner can record a new observation, reopen a check, confirm
  an estimate or correct a reading without losing the source.
- **And** cross-checks distinguish clear spans from reported floor areas
  and show the effect of appliance placement on the kitchen aisle.

### AC-03 · Correct the home (R-03)

- **Given** two layouts for the same home
- **When** an editor applies a valid correction
- **Then** both layouts use the new shell. Each keeps its own furniture. An invalid correction leaves both layouts intact.
- **And** the editor can switch worksheet tabs without losing an unfinished
  entry. Project saves wait until the entry has been applied or discarded.

### AC-04 · Continue the design (R-04)

- **Given** the owner saved a guest layout
- **When** the owner reopens the project
- **Then** the guest layout, home layout, measurement record and reference are available. The owner can walk through the selected version.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-01, R-03 | AC-01, AC-03, AC-04 | Check the default project, membership and explicit revision saves. |
| [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md) | R-01, R-02, R-03 | AC-03, AC-04 | Check layout independence and selection. |
