# SPEC-0005 · Review and accept a 3D model

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can check how T3 reconstructed the dwelling and
its building. The person can correct each part before using the combined
model to try different designs.

## Scope

This spec covers the two foundations of a private project, from the first
proposal to an editable model. It includes corrections and recovery of a
previous model. The review checks the proposals against the available
plans and sources. Building dimensions and alignment can remain estimates.
The public demo, concept generation and credit charges are outside this scope.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | The owner or an editor requests a reconstruction of the dwelling or the building. | Prepare a proposal for the requested part. Show the review findings, assumptions and available sources. | When the review needs more information, show the question. Keep the answer and the earlier version in the project history. |
| R-02 | A member wants to use a proposal. | The owner or an editor must explicitly accept a version that passed its final review. Check the saved inputs and project revision at acceptance. | A viewer can inspect the history only. An incomplete review or a conflict leaves the project unchanged. |
| R-03 | The project has an accepted dwelling and an accepted building. | Combine the two foundations. Open the editor when the model has an editable scene for each floor. | With only one accepted foundation, keep the project in setup. If the building alignment refers to a previous dwelling, follow R-04. |
| R-04 | The owner or an editor requests a correction to an accepted model. | Keep the current model until the person confirms a replacement. Save a recovery point before replacement. A building correction alone keeps the interior designs. | Replacing the dwelling can reset the interiors. If the building alignment still refers to the old dwelling, keep the previous scene as a reference. Return to setup until the person accepts the corrected alignment. |

## Functional acceptance criteria

### AC-01 · Supply a missing measurement (R-01, R-02)

- **Given** T3 needs a wall measurement to reconstruct the dwelling
- **When** the owner answers the question
- **Then** T3 prepares another version. The earlier question remains in
  the history. The answer alone does not open the editor.

### AC-02 · Inspect a proposal before accepting it (R-01, R-02)

- **Given** a review found a misplaced door and a later review passed
- **When** the owner inspects both reviews and the building proposal
- **Then** the owner can see the door correction, assumptions and cited
  building sources. Only the final reviewed result can be accepted.
  A viewer can inspect the versions but cannot accept them.

### AC-03 · Protect newer project information (R-02)

- **Given** a dwelling proposal is ready for acceptance
- **When** the owner changes a floor name, saves it and tries to accept the old proposal
- **Then** the owner sees a conflict. The new name remains. The owner
  can request a proposal that uses the saved information.

### AC-04 · Open the editor for two floors (R-03)

- **Given** a dwelling has two floors
- **When** the owner accepts the dwelling and then the building
- **Then** the editor stays closed after the first acceptance. After the
  second, both floors are available in the editor and remain available
  when the owner reopens the project.

### AC-05 · Recover the previous dwelling (R-04)

- **Given** an owner has requested a correction to an editable dwelling
- **When** the owner declines the replacement, then accepts it and restores
  the recovery point
- **Then** declining keeps the original model. Acceptance applies the new
  version. Restoration recovers the earlier dwelling and its scene.

### AC-06 · Correct only the building (R-04)

- **Given** the owner has edited the interior on two floors
- **When** the owner accepts a correction to the building alone
- **Then** the building changes. Both floors keep their interior designs.

### AC-07 · Align the building with a replacement dwelling (R-03, R-04)

- **Given** the building uses an explicit alignment with the old dwelling
- **When** the owner accepts a replacement dwelling
- **Then** T3 explains why the alignment needs correction. The editor
  stays closed until the owner accepts a building aligned with the new dwelling.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-02, AC-03, AC-05 | Check who can apply a version or restore a model and how to handle concurrent edits. |
| [SPEC-0003](../SPEC-0003-dwelling-floors/requirements.md) | R-01 | AC-03, AC-04, AC-06 | Check how the review identifies floors and keeps each design on the correct floor. |
| [SPEC-0003](../SPEC-0003-dwelling-floors/requirements.md) | R-02 | AC-01, AC-02 | Check which plans the review can use to interpret measurements and openings. |
| [SPEC-0004](../SPEC-0004-building-context/requirements.md) | R-01 | AC-04, AC-07 | Check how the building and dwelling fit together at the selected location. |
| [SPEC-0004](../SPEC-0004-building-context/requirements.md) | R-02 | AC-02, AC-06 | Check which sources the member can inspect before accepting a building correction. |

**Context** — [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md)
describes the designs a member can try after the editor opens.
