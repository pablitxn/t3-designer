---
name: spec-workbench
description: Identify, name, draft, revise or review T3 business capabilities in specs/. Use for feature scope, business rules, acceptance criteria, dependencies and verification plans, including when deciding whether to reuse a spec. Architecture decisions belong in ADR Workbench.
---

# Spec Workbench

Discuss the feature in the user's language. Write repository files in
English. Follow [ADR-0002](../../../docs/workbench/adrs/0002-spec-driven-development.md)
for this project's two-file specs. The ADR is a draft. Use the project's
`specs/` directory directly. Use the linked templates for new drafts.

## Work from the case

Read the request and previous decisions first. Check the working tree,
the [catalog](../../../docs/README.md#feature-specs) and relevant pairs
in `specs/`. Search by outcome as well as by ID or title. Check the
nearest workflow, code or test when the current behavior matters.
Distinguish what happens today, what the user decided and what is still
a proposal. An observed limitation can be a bug.

Use the capability criteria as internal checks. Identify who needs the
outcome and why. Look for its own rules, whether it can evolve independently
and how someone could observe success. Try a plausible change of policy
against the name. Make sure a reader can distinguish the closest related
capability. Keep concrete limits, mechanisms and exceptions in the rules.

Reuse the existing spec when the goal stays the same. For a distinct
capability, suggest a durable title and explain its boundary using the
current case. A technical task alone can stay in the existing plan.

## Decide what to ask

Never turn these checks into a questionnaire. Use answers already in the
conversation or repository. If the intended result is clear, proceed within
scope without a question. A review or exploratory question calls for an
answer only. An idea mentioned in passing is still tentative.

If a missing decision would change scope, a rule, an observable result
or a contract, ask about the most consequential gap first. Use the
actual people, objects and actions from this case. Show what they would
experience under the plausible choices. Recommend an option when the
evidence supports one. Ask one focused question in the user's words.
Continue independent work and leave the disputed outcome open.

For example, a viewer wants to try another furniture arrangement. If the
request already says the owner must see the original and the viewer must
keep the edit, check the existing copy flow. If persistence is unclear,
ask whether the viewer should find their arrangement when they return.
Adapt the question to the unresolved decision. Skip it if already answered.

## Maintain the spec

- For an authorized draft or edit, save confirmed decisions in the owning
  pair. Preserve IDs and unrelated work. Keep open questions separate
  from agreed rules. Keep draft status unless the user changes it.
- For a new spec, check the catalog and directories for collisions.
  Use the next available four-digit ID above the highest existing ID,
  unless the user reserved one. Create `specs/NNNN-<slug>/` from the
  [requirements](../../../docs/workbench/templates/spec/requirements.md)
  and [tasks](../../../docs/workbench/templates/spec/tasks.md) templates.
  Remove prompts and unused sections. Update the catalog and check links.
- Record each rule once. Give each functional criterion an observable
  result. Check references in both directions. For a dependency, link
  the owning spec, cite its exact rule ID and identify the affected local
  criteria. A link alone is enough for context.
- Map tasks and technical checks to functional criteria. Record an automated
  check for each criterion and an E2E check for each visible flow. Distinguish
  planned tests from results. Record commands, environment and limits for
  checks run. Leave missing or failed evidence open.

Before implementing a changed rule, functional criterion or contract,
obtain human review of the affected behavior. Respect decisions already
given. Technical work that preserves those agreements may proceed within
authorized scope. A spec request alone does not authorize product changes,
commits, GitHub updates or publication.

Verify the actual changes, links, IDs and affected criteria. Report the
outcome and any remaining decision or evidence gap in terms of the
workflow the user asked about.
