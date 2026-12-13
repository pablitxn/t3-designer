# Documentation structure review · 2026-12-13

The local working tree started on `main` at `15037a7` with existing edits,
including the spec directory rename. [ADR-0003](../workbench/adrs/0003-documentation-structure.md)
records the choice to organize the [index](../README.md) and directories by
type. The permanent directory names remain open.

## Initial selection and preservation

The initial inventory counted 90 tracked files in `docs/`, including 65
Markdown files. The [reconciliation inventory](README.md)
lists 16 originals with independently useful rules, procedures or design
questions. Their content remains together for review. Each source kept its
filename. Only relative links changed during the move. The source versions
include local edits to analytics, site configuration, the object workshop and
the walkthrough.

The [anonymous visitor report](anonymous-qa.md) initially remained under
`workflows/`. The [server generation study](../research/server-asset-generation.md)
preserves dated research and options. It remains in place. The project
README, spec links, configuration comments, solar and energy comments and
the Blender-generated readme now use the moved paths where applicable.

Eight former paths contain a short link for a historical review whose
checksum must remain intact. Each points directly to its original. The
current index bypasses those pages. Update their targets when splitting
the sources, so old citations keep working.

## Initial local checks

| Check | Result and coverage |
| --- | --- |
| `node --test tests/integration/scripts/documentation.test.ts` | Passed before and after the move. This test checks relative file paths and skips fragments. |
| `pnpm scene:verify` | All five snapshots matched. This check compares generated data without starting Blender. |
| `pnpm audit:english` | Passed before and after the move. The script looks for selected technical phrases and requires a separate prose review. |
| `pnpm audit:public` | Passed before and after the move. The audit checks known patterns and cannot establish that all content is safe to publish. |
| `git diff --check` | Passed. A separate whitespace check covered the new Markdown files. |

A separate local Markdown check parsed the project, services and tests
READMEs, both workbench skills, `docs/` and `specs/`. It checked 640 local
links across 97 files, including 45 fragments, using heading slugs and
explicit HTML anchors. The initial fragment check found a stale Blender
guide link to `#escena-blender-editable`. The guide now links to the
preserved geometry section. No broken local links remained in this sample.

The three ADR IDs were unique across both locations. All three are drafts.
ADR-0003 follows the current workbench filename convention. ADR-0002
records the pending change to the `ADR-NNNN-` filename prefix.

Each moved file matched the SHA-256 of its working copy after applying only
the expected link substitutions. All 16 appear once in the main index and
once in the inventory. The eight compatibility links and five literal
paths in source and example files resolved. The Blender script parsed as
Python. These additional checks ran locally outside the repository test suite.

## Language and scope

The new technical prose is in English. The directory spelling
`__to_reconciliate` is the requested identifier. Existing localized UI
labels, quoted evidence, product names, legacy HTML anchors and historical
paths in audit records retain their original meaning. The move changes no
business rule, approval state, generated scene or release configuration.
The review excluded external URLs, remote PR text, browser sessions,
Blender execution, service behavior and deployment.

## Follow-up · Historical material, templates and runbooks

The second pass retired the QA and checkpoint directories. The inventory
now covers the 16 mixed originals, 30 files from QA, three milestones and
the anonymous visitor report. The integration bundle kept its internal
structure. Link updates included 57 report paths in the owner matrix and
five in the integration source list. Historical branch names, result data,
commit references and quoted paths were preserved. Two paths in a separate
immutable October report are historical citations. The current external
index points to the relocated milestones.

Both spec templates moved unchanged to the skill's `assets/` directory.
SHA-256 comparisons verified the pair. The documentation test now includes
both authoring skills. The following checks apply to this follow-up.

- The documentation test, `pnpm exec eslint tests/integration/scripts/documentation.test.ts`,
  both audits above, snapshot verification and `git diff --check` passed.
  The local Markdown check found no missing targets across 101 Markdown
  files, including the 53 links to heading fragments.
- Skill Creator's `quick_validate.py` passed for both skills with cached
  PyYAML 6.0.3. The default interpreter lacked that module. This check covers
  skill metadata. No new spec or ADR was generated to exercise the templates.
- The public runbook's curl request returned HTTP 200 and `{"status":"ok"}`
  from the local API handler on a disposable loopback port. The anonymous
  case in `tests/integration/api/access-boundary.test.ts` also passed after
  the initial sandbox denied a local listener. The checks did not exercise
  a live installation, a Compose proxy or dependency health.
- The public example uses only the local development origin, public response
  and synthetic instructions. The pattern audits cannot establish that an
  arbitrary log or screenshot is suitable for publication.
