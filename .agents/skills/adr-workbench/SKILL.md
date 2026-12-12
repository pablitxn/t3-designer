---
name: adr-workbench
description: Draft, resume, challenge, review or publish an Architecture Decision Record (ADR) in this repository. Use for an active ADR discussion, including incremental agreements and corrections. General architecture questions and requests to design the workflow alone do not open a draft.
---

# ADR Workbench

Help the architect make and defend one decision at a time. Discuss it in the
user's language. Write technical files in English, following repository guidance.
Keep the record proportional to the decision.

## Find the record

- Read the relevant repository instructions and check the working tree. Search
  `docs/workbench/adrs/` and `docs/decisions/` by ID, filename, title and topic.
  Resolve short IDs such as `1` or `001` to `ADR-0001`. Reuse the matching file.
  If ownership, identity or concurrent edits are ambiguous, clarify only the
  affected point. Keep unrelated work intact.
- When asked to start a new ADR, use [the template](assets/adr-template.md).
  Choose the next unused number above the highest ID in both locations, starting
  at 0001. Honor an explicitly reserved free ID. Create
  `docs/workbench/adrs/NNNN-kebab-case-title.md` exclusively. Preserve the ID and
  filename through later edits and moves. Never overwrite another record.
- Read the current draft before continuing. Identify the question being decided,
  previous agreements, open points and any related decisions. For a request to
  resume, briefly recap the next unresolved choice. A read-only turn changes nothing.

## Iterate and save

1. Ground the discussion in the relevant files, contracts and earlier decisions.
   Distinguish current behavior, target design, constraints and hypotheses.
   Ask one useful question at a time. Where the user wants practice, let them
   defend a choice before offering a counterexample or trade-off.
2. While an ADR is active, **save material agreements automatically** in the same
   Markdown file during the turn. Respect instructions to discuss only, pause
   saving or defer a change. A question, tentative remark or suggestion from
   the assistant is not an agreement. Do not write during a read-only review.
3. Update the relevant section in place. Keep assumptions and unresolved issues
   in Working Notes. Record a meaningful change of direction and its reason once.
   Remove stale open questions when resolved. Keep the date of creation stable.
   Update `updated` on content or status changes only, using the user's calendar
   date. Repeating an agreement should produce no diff.
4. Save useful research with its source and uncertainty. Compare realistic
   alternatives against the same constraints. Explain consequences, a way to
   validate the decision and a signal to revisit it. Drop irrelevant headings
   and template hints. Never fabricate evidence, authors or approvals.
5. Check the actual diff or new file after writing. Report what changed, current
   status and the most useful remaining question. Do not claim a save on error.

## Review and disposition

Use the [review checklist](references/review-checklist.md) for a challenge,
review or requested promotion. A request to critique alone returns findings.
A request to prepare for review can mark a coherent draft `proposed`. Keep it
`draft` if a material choice remains unresolved. Changes to the substance of a
proposal reopen it for discussion.

| Intent | Action |
| --- | --- |
| Start or iterate | Keep the working copy under `docs/workbench/adrs/`. |
| Explicitly accept | Record the actual decider and date if known. Mark `accepted`. Approval alone leaves the file in place. |
| Explicitly reject | Record `rejected` and the reason supplied. Preserve the record. |
| Publish an accepted decision | Move it to `docs/decisions/` once. Acceptance and publication may be requested together. |
| Change an accepted decision | Discuss a successor with a fresh ID. Preserve the original rationale. Link both records and mark the earlier one `superseded` when replacement is explicitly adopted. |
| Explicitly retire without replacement | Mark `deprecated` and retain the reason. |

Before publishing, check for conflicting IDs and destinations. Retain the
reasoning, evidence and important limitations when folding Working Notes into
the final text. Rebase relative links, fix inbound references and update the
existing relevant indexes. Verify the destination, links and absence of duplicate
copies. If already published, report that state without recreating it.

Publication here means a local documentation change. Do not implement the ADR,
commit, push or update external systems as a side effect of this workflow.
