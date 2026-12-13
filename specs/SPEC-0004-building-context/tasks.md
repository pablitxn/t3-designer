# SPEC-0004 · Describe the building and its surroundings · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [setup form](../../apps/web/src/private/ProjectFoundations.tsx)
reads the [portal directory](../../packages/scene-schema/src/property-sources.ts)
by country code. For Argentina, the form also accepts a cadastral reference.
The [schema](../../packages/scene-schema/src/foundations.ts) checks source
IDs, dates and links. The [project service](../../apps/api/src/projects.ts)
stores the building data with the project revision.

The form allows 20 sources, 200 characters per title and 4,000 characters
for building notes. The schema allows 50 sources, 250 characters per
title and 20,000 characters for notes. These limits need review.

## Design and execution

Start with an empty location. Check the directory before adding a source.
Use a fictional address and a test link. Compare the saved building with
the form after reload. Check the project revision after an invalid edit.
These checks do not require a live property search.

## Tasks

- [x] **T-01** · Check the location after a save and reload. (AC-01)
- [x] **T-02** · Check the suggested portals before entering a source. (AC-02)
- [x] **T-03** · Check all four source fields in the reopened form. (AC-03)
- [x] **T-04** · Replace an invalid link with an HTTPS link. (AC-04)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Save country code `AR`, a region and an address. Check the optional cadastral reference in a second case. | The saved building contains all three location values and has status `draft`. The form retains the country and any saved reference after reload. |
| TC-02 | AC-02 | Compare directory results for `AR`, an empty code and a country outside the directory. Select Argentina in the form. | Only `AR` returns portals. The form shows ARBA. The directory supplies no parcel data or geometry. |
| TC-03 | AC-03 | Save a source with kind `official`, a title, an HTTPS link and a date. Read the project and reopen the form. | The service and the form retain the four values for the same source. |
| TC-04 | AC-04 | Try a link with an unsupported protocol at revision 1. Correct the link and save again. | The first attempt leaves revision 1 intact. The next save stores the HTTPS link. |

## Verification

See the [commands and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
The owner tests use the local API and SQLite. The
[building form tests](../../tests/e2e/web/project-foundations.spec.ts)
use simulated API responses in desktop Chromium.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Initial location](../../tests/units/scene-schema/foundations.test.ts), [project data](../../tests/integration/api/project-foundations.test.ts), [building form](../../tests/e2e/web/project-foundations.spec.ts) and [cadastral reference](../../tests/e2e/web/official-research.spec.ts) | Passed. The saved building stayed in draft. Argentina and the optional reference appeared after reload. |
| AC-02, TC-02 | [Portal directory](../../tests/units/scene-schema/property-sources.test.ts) and [country selection](../../tests/e2e/web/project-foundations.spec.ts) | Passed. The five directory tests covered the country choices. Chromium showed ARBA before the owner added a source. |
| AC-03, TC-03 | [Saved source](../../tests/integration/api/project-foundations.test.ts) and [OWNER-02](../../tests/e2e/web/owner-qa.spec.ts) | Passed. The service retained the source and OWNER-02 checked the URL. A local browser check read all four fields after reload. |
| AC-04, TC-04 | [Source validation](../../tests/units/scene-schema/foundations.test.ts) and [OWNER-02](../../tests/e2e/web/owner-qa.spec.ts) | Passed. The invalid link left the revision unchanged. The corrected link persisted. |
