# ADR Workbench verification

On 2026-12-12, [ADR Workbench](../../.agents/skills/adr-workbench/SKILL.md)
and the [Project Structure draft](../workbench/adrs/0001-project-structure.md)
were checked against T3 Designer at `009ed80`. The checks concern the local
authoring workflow. ADR-0001 remains a draft.

## Discovery and document checks

- A fresh Codex CLI 0.177.3 app server with an isolated home returned one
  enabled repository skill named `adr-workbench` through `skills/list` with
  zero discovery errors. An existing session may have a cached skill list.
- Skill Creator's `quick_validate.py` passed. A separate check parsed the
  [interface](../../.agents/skills/adr-workbench/agents/openai.yaml),
  [template](../../.agents/skills/adr-workbench/assets/adr-template.md) and
  draft metadata, checked local links and verified the five file hashes against
  the reviewed copies.
- `node --test scripts/test/documentation.test.ts` checked relative Markdown
  paths in the documentation. It skips external URLs and heading anchors.
- `pnpm audit:english` and `pnpm audit:public` passed on the tracked baseline.
  No pre-existing failures were observed in these checks. The English check
  searches selected phrases. The new prose was also reviewed in English,
  retaining identifiers, file paths and product names.

## Isolated exercises

| Scenario | Observed result |
| --- | --- |
| Start a new record after ADR-0003 | The new draft used ADR-0004 and preserved an unresolved choice. |
| Resume a draft | ADR-0001 kept its original ID and creation date. Test locations were saved. Infrastructure stayed open. A discussion-only turn left the files unchanged. |
| Accept and then publish a sample record | The approval stayed in the workbench until a separate publication request. Publication preserved an agreed constraint, updated relative links and moved the sample once. Repeating the request left one unchanged record. |

The exercises used isolated fixtures and supplied the skill path explicitly.
Saving happens during active ADR work. There is no background watcher. These
checks do not cover the application, deployment, remote repository state or
the architectural choices under discussion.

## Follow-up audit (2026-12-13)

Reviewed the [structure](../workbench/adrs/0001-project-structure.md) and
[SDD](../workbench/adrs/0002-spec-driven-development.md) edits against local
`cde5833`. Both IDs remain unique and both records remain drafts. The new
prose is in English and retains command names, paths and test identifiers.
The workflow draft uses the working name `requirements.md` for the proposed
`requiriments.md` artifact. No existing file or interface was renamed.

`pnpm audit:english`, `pnpm audit:public`, `node --test scripts/test/documentation.test.ts`
and `git diff --check` on the edited documents passed. No pre-existing failures
surfaced in those checks. The link test checks local paths only.

### Spec template exercise

The [requirements](../../.agents/skills/spec-workbench/assets/requirements.md) and
[tasks](../../.agents/skills/spec-workbench/assets/tasks.md) templates were filled in for
two sample features outside the repository. Local checks verified both
file pairs, four-digit IDs, links between the features and references from
tasks and technical checks to functional criteria. The examples do not
allocate feature IDs.

`env -u TEST_DATABASE_URL node --test --test-skip-pattern='HTTP routes validate requests' apps/api/test/foundation-agent.test.ts`
reported 24 passes, including the parent test. The SQLite fixtures used a
test generator. The cancellation checks verified the restored balance, the
reservation state and the call count. The run excluded the HTTP route case
and did not cover PostgreSQL, the UI or a live provider.

The English audit scans tracked files for selected phrases. The new
templates were untracked and reviewed separately for meaning, identifiers
and clear instructions. These checks do not certify ASD-STE100 compliance.
The single skill and GitHub workflow remain design proposals. No issue was
created, no mirror was updated and no remote PR text was reviewed.
