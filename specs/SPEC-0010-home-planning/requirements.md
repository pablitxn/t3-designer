# SPEC-0010 · Plan home purchases and renovation work

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

Project members need one place to collect ideas, decide what to fund and
check a proposed model in the home. A kitchen renovation can include
cabinets, appliances, paint and installation. Only some of these items
have a 3D model.

## Scope

Include a project list, a wishlist, estimates, actual costs and a design
trial. A project can start the list before it has a floor plan. Buying
items, paying suppliers, currency conversion and certification of fit
are outside this feature.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A member with planning access opens planning. | Use one list for the private project across floors and layouts. Apply the project permissions and save rules. | A separate project copy starts without the list if the member has no planning access. |
| R-02 | An editor records a purchase or work. | Keep its name, room, category, quantity, unit, optional unit estimate, supplier, link and notes. Support changes, removal and search by room or category. | A price, a room and a model can be unknown. An explicit zero price means free. |
| R-03 | An item is on the wishlist. | Keep it out of the budget and spending totals until the editor includes it. Moving an item keeps the same entry. | An item with actual spending must have that amount cleared before it can return to the wishlist. |
| R-04 | A member reviews costs. | Use one currency for the plan. Sum quantity times unit estimate per included item. Keep actual amounts as line totals. For work in progress, project at least the spend to date. For completed work, use the actual total instead of the estimate. Show any balance or excess against an optional limit. | Flag unknown amounts. Keep known subtotals visible. Filters must leave the project totals intact. |
| R-05 | An editor associates a model with an item. | Use the catalog of the selected project floor. Adding a personal model uses the project's existing sharing action. Linking alone changes neither the layout nor budget membership. | An unavailable model leaves the entry and costs accessible. |
| R-06 | An editor tries a replacement. | Show the change in a copy of the active layout. Keep the original, other layouts, walls, location and rotation. An accepted trial can be saved with the project. Canceling leaves the design intact. | For a fixed installation, fit the model to the installed dimensions in the copy and keep it locked. Show that this is a visual adjustment. A rejected trial must leave the source intact. |

## Functional acceptance criteria

### AC-01 · Plan before modeling (R-01, R-02)

- **Given** a blank project
- **When** the owner adds kitchen work, a door, a window, paint, furniture and an appliance
- **Then** the owner can edit, filter and remove entries. Reopening after a save shows the retained entries, including a service without a model.

### AC-02 · Choose what to fund (R-02, R-03)

- **Given** two cabinet options on the wishlist
- **When** an editor includes one option in the budget
- **Then** only that option contributes to the estimate. Returning it to the wishlist removes that contribution without losing its supplier or price.

### AC-03 · Review the forecast (R-03, R-04)

- **Given** a limit of 500, ten litres of paint at 12.50 per litre and installation estimated at 300
- **When** the editor records 100 toward installation
- **Then** the estimate is 425, actual spending is 100 and the forecast is 425. Completing the installation at 400 changes the forecast to 525 and shows an excess of 25. An unpriced planned item adds a warning.

### AC-04 · Compare models (R-05, R-06)

- **Given** a kitchen with a fridge and a second model in the catalog
- **When** the editor links the model, previews a replacement and keeps the copy
- **Then** the new model appears in the copy. The original fridge is still in the original layout after saving and reopening. The item stays in its previous budget state.

### AC-05 · Try a fitted cabinet (R-05, R-06)

- **Given** a locked kitchen cabinet and a model with different dimensions
- **When** the editor previews a change
- **Then** the trial shows the installed and catalog sizes. Canceling keeps the original layout count. Keeping the trial preserves the installed size, position, orientation and lock in the copy.

### AC-06 · Protect the shared plan (R-01, R-05)

- **Given** two members of a private project
- **When** one saves while the other has an older draft
- **Then** the older draft cannot overwrite that save. A viewer with planning permission can inspect costs and cannot edit the plan. A nonmember cannot read it. Editing a project copy leaves the original intact.

### AC-07 · Share only the design (R-01)

- **Given** an editor works on a shared project with a budget
- **When** the owner removes planning permission and the project refreshes
- **Then** the editor cannot see the purchases, prices or suppliers.
  The editor can still save design changes without changing the budget.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-01, R-03, R-04, R-07 | AC-01 to AC-07 | Check access, copies, saves and revision conflicts. |
| [SPEC-0005](../SPEC-0005-model-review/requirements.md) | R-03, R-04 | AC-01, AC-04 | Check catalog availability after model acceptance and preserve costs across design corrections. |
| [SPEC-0006](../SPEC-0006-variants-layouts/requirements.md) | R-02, R-03 | AC-04, AC-05 | Check layout independence and the saved selection. |
| [SPEC-0007](../SPEC-0007-furniture-placement/requirements.md) | R-01, R-02, R-03 | AC-04, AC-05 | Check model identity, ordinary placement locks and valid positions. |
| [SPEC-0009](../SPEC-0009-measured-home/requirements.md) | R-03 | AC-05 | Recheck both the original and the fitted alternative when installed measurements change. |
