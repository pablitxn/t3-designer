# SPEC-0006 · Compare architectural variants and furniture layouts

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a renovation can try a bedroom divider and compare two
furniture arrangements with that divider. The original design remains
available for comparison.

## Scope

This spec covers alternatives for one floor in the private editor. A variant
defines the walls. Each layout in that variant defines the furniture, finishes
and lighting settings. A floor is a physical part of the home. A variant or
layout is a design choice for that floor.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | An editor copies a variant. | Copy the architecture and all its layouts. A proposed divider applies to every layout in the new variant. | Other variants keep their own walls. Only proposed dividers can be removed in the editor. |
| R-02 | An editor copies a layout. | Keep the walls of the same variant. Give the copy independent furniture positions, finishes, opening styles and light settings. | The date and time of the solar study stay common across layouts. |
| R-03 | A member selects a variant and layout. | Show the selected pair. A project save keeps the alternatives and the active selection. | A viewer's selection is temporary. It cannot change the saved selection. |

## Functional acceptance criteria

### AC-01 · Try a bedroom divider (R-01)

- **Given** a floor with two furniture layouts
- **When** the editor copies the variant and adds a divider in the copy
- **Then** the divider appears in both layouts of the copy. Neither layout
  of the original variant has the new divider.

### AC-02 · Compare two arrangements with the same walls (R-02)

- **Given** a layout with a fridge and natural light
- **When** the editor copies the layout, moves the fridge and turns off
  natural light in the copy
- **Then** switching back restores the original position and lighting.
  The two layouts have the same walls.

### AC-03 · Reopen the chosen design (R-03)

- **Given** an editor has selected a copied variant and a copied layout
- **When** the editor saves the project and reopens it
- **Then** the same variant and layout are active. The editor can still
  select the original design.

### AC-04 · Inspect an alternative as a viewer (R-03)

- **Given** a viewer has access to a project with two saved layouts
- **When** the viewer selects the second layout
- **Then** the viewer sees its furniture positions. The saved design stays
  unchanged. The viewer cannot create a layout or add a divider.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0005](../SPEC-0005-model-review/requirements.md) | R-03 | AC-01, AC-02, AC-03, AC-04 | Check which modeled floors can open in the editor. |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-01, AC-02, AC-03, AC-04 | Check who can change and save each alternative. |

**Context** — [SPEC-0007](../SPEC-0007-furniture-placement/requirements.md)
describes individual placements. [SPEC-0008](../SPEC-0008-walkthrough/requirements.md)
describes how to visit a selected design.
