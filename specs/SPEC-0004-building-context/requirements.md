# SPEC-0004 · Describe the building and its surroundings

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can record where the building stands and which
sources describe the site. Other project members can see where the
information came from and what still needs review.

## Scope

This spec covers the location, notes, suggested portals and sources that
members enter during private project setup. It excludes searches for
property records, model generation and design changes.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A person describes the site. | Keep the selected country or territory, region, address and notes with the building. For Argentina, allow an optional cadastral reference. Suggest portals for the selected country. | Leave unknown details empty. If the directory has no entry, show no substitute portals. The person can still add sources. |
| R-02 | A person records a source. | Keep its title, type, link and optional consultation date together. Distinguish official sources from information supplied by a person. A portal suggestion alone adds no evidence. | A link can be empty. A supplied link must use HTTP or HTTPS. Saving a source does not verify the property or approve a model. |

## Functional acceptance criteria

### AC-01 · Record a location (R-01)

- **Given** a new project with no country or address
- **When** the owner selects Argentina, enters a region and an address,
  saves and reopens the project
- **Then** the form shows Argentina. The owner can also save a cadastral
  reference. The building stays in draft.

### AC-02 · Find a portal for the selected country (R-01, R-02)

- **Given** the owner has yet to add a source
- **When** the owner selects Argentina
- **Then** T3 offers links to Argentine portals with their areas of coverage.
  A suggestion does not add a property record to the project.

### AC-03 · Keep the details of a source (R-02)

- **Given** the owner has a link to an official parcel record
- **When** the owner saves the title, link, source type and consultation date
- **Then** the owner can read all four details after reopening the project.
  The source remains separate from the suggested portals.

### AC-04 · Correct an invalid link (R-02)

- **Given** the owner added a source with a link that uses an unsupported protocol
- **When** the owner tries to save
- **Then** the saved project stays unchanged. The owner can replace the
  link with an HTTPS address and save the source.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-01 | AC-01 | Check which location fields are empty when setup starts. |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-03 | AC-01, AC-02, AC-03, AC-04 | Check who can enter a location, select a country and save sources. |

**Context** — [SPEC-0005](../SPEC-0005-model-review/requirements.md) covers
review of a model based on the saved building information.
