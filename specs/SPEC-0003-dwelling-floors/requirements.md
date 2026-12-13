# SPEC-0003 · Describe a dwelling and its floors

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can record each floor separately. This keeps
the measurements, notes and plans for a basement distinct from those
for the ground floor or an upper floor.

## Scope

This spec covers an apartment or house during private project setup.
It covers the floors of one dwelling. Model review and alternative
designs are separate activities.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A person describes the dwelling. | Start with floor 0. Keep 1 to 30 floors. Give each floor a different whole number from −20 to 200. Keep its name, elevation, dimensions and notes together. | A basement can have a negative number. Unknown measurements stay empty. |
| R-02 | A person adds a plan to a floor. | Show the image on that floor. Save the assignment with the project. Count each floor with plans once. Each floor can have up to four PNG, JPEG or WebP images of up to 5 MB each. | Reject an unsupported or oversized file. Removing a plan from a floor leaves its stored image intact. |

## Functional acceptance criteria

### AC-01 · Record an upper floor (R-01)

- **Given** a new project with one ground floor
- **When** the owner selects a house, adds floor 2 and saves its name,
  elevation, ceiling height and notes
- **Then** both floors appear when the owner reopens the project.
  The upper floor keeps its details. Ground floor measurements stay empty.

### AC-02 · Correct a duplicate floor number (R-01)

- **Given** the dwelling already has floor 0
- **When** the owner gives a second floor the same number and tries to save
- **Then** T3 asks for a different number. The saved project stays unchanged.
  The owner can change the number to −1 and save the basement.

### AC-03 · Keep each plan with its floor (R-01, R-02)

- **Given** the owner has a separate plan for each of two floors
- **When** the owner adds the plans to their floors, saves and reopens the project
- **Then** the owner sees the plans on their respective floors.
  T3 reports that both floors have plans. Modeling is still pending.

### AC-04 · Make room for a different plan (R-02)

- **Given** the owner wants to add plans to one floor
- **When** the owner tries an oversized image and then adds four valid images
- **Then** T3 rejects the oversized image. The owner sees four previews
  and cannot add another image. Removing one plan enables upload again.
  A save keeps the three remaining assignments.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-01 | AC-01 | Check the initial floor and the empty measurements in a new project. |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-01, AC-02, AC-03, AC-04 | Check who can change floor data and when the project records those changes. |

**Context** — [SPEC-0005](../SPEC-0005-model-review/requirements.md) covers
review of a model based on the saved dwelling.
