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
