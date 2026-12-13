---
type: Architecture Decision Record
id: ADR-0002
title: Spec-Driven Development
description: "How to document business rules, plan implementation and keep related features consistent as they change."
status: draft
created: "2026-12-12"
updated: "2026-12-13"
deciders: []
tags: [architecture, engineering-practice, sdd]
supersedes: []
superseded_by: null
---

# ADR-0002 · Spec-Driven Development

## Context

T3 needs a consistent way to maintain business requirements and implementation
plans as features evolve. Related features can depend on the same rules.

## Problem statement

Which features need a spec, and how do we keep it useful after the first
implementation?

## Decision

Use Spec-Driven Development (SDD) for important business features with
substantial domain rules. A technical change alone does not require a spec.
Keep architectural decisions in ADRs. Name new ADR files
`ADR-NNNN-<slug>.md`. Keep the filenames of existing records.

### Identify and name a business capability

Start with the person who needs the feature. Describe what that person
can accomplish and why it matters. Check the existing specs for that
outcome. Update the same spec when only the policy changes.

Consider a separate spec when the outcome has its own business rules,
can change independently and has results that a user can verify.
Choose a title and directory name that describe the capability in
business terms. Put the current policy and its exceptions in the rules.

Use these questions to check the name internally.

- If the policy changed tomorrow, would the name still describe the goal?
- Can a reader tell which related outcome belongs to a different spec?

For example, *Account Registration and Access* covers creating an account
and signing in again. T3 currently requires an invitation to register.
If T3 allowed open registration, the title and ID would still apply.
The registration rules, affected criteria and tests would need review.
Sharing a project remains a separate decision for its owner.

### Discuss the case in context

[Spec Workbench](../../../.agents/skills/spec-workbench/SKILL.md) uses
the capability criteria to guide its work. Start with the user's example,
prior decisions, related specs and evidence of current behavior. Use what
is already known. Do not ask the user to answer a standard questionnaire.

When a decision is missing, describe its effect on the people in this
workflow. Ask one question about the choice that matters most. For example,
if a project owner wants to share with someone who has no account, ask
whether that person should see the project before registration. If the
user already specified the outcome, proceed within the agreed scope.

### One directory per feature

The project skill guides the work through versioned Markdown files.
Create each feature in `specs/SPEC-NNNN-<slug>/`. Use its four-digit ID with
leading zeros. Keep the feature ID when the feature changes.

```text
specs/
└── SPEC-NNNN-<slug>/
    ├── requirements.md
    └── tasks.md
```

| File | What it defines | Acceptance criteria |
| --- | --- | --- |
| [requirements.md](../../../.agents/skills/spec-workbench/assets/requirements.md) | Who needs the feature, what it must do and why. Include scope, business rules, exceptions and related features. | Describe results the user can observe. |
| [tasks.md](../../../.agents/skills/spec-workbench/assets/tasks.md) | How to implement the feature. Include technical context, design, execution order and individual tasks. | State the technical conditions, expected results and checks for each functional criterion. |

Both files must use [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/about_STE.html).
Use one term for each concept. Write one action per instruction.
Keep exact identifiers, commands and product names.

### Create and edit a feature

1. For a new feature, copy both templates from the Spec Workbench
   `assets/` directory into the numbered feature directory.
   For an edit, open the existing pair. Use Git history to see earlier versions.
2. Update `requirements.md` when the purpose, behavior or business rules change.
   Link related specs by ID and relative path.
3. Check both the links in this spec and references to its ID in other specs.
   Update any affected rules and acceptance criteria. Keep each rule in one place.
4. Update `tasks.md` with the technical changes and checks. Refer to the
   functional criteria by ID. For an implementation-only edit, keep the
   functional requirements unchanged.
5. Apply the review rule below before implementation.
6. When implementation is authorized, use the same skill to work through
   the tasks. Check both sets of criteria and the affected features.
   Record the results. Review code and spec changes together. Merge them
   together when authorized.

### Dependencies and context

When an outcome depends on another feature, link to the spec that owns
the rule. Name the exact rule ID in that spec and each affected acceptance
criterion in the current spec. Describe the effect without copying the rule.
If the link only gives context, the feature link is sufficient.

For example, [SPEC-0001](../../../specs/SPEC-0001-account-access/requirements.md)
R-05 defines what a new account can see. If activation ever grants project
access, review AC-01, AC-02 and AC-03 in
[SPEC-0002](../../../specs/SPEC-0002-private-projects/requirements.md).

### Review before implementation

Ask for human review when a change adds or modifies a business rule,
a functional acceptance criterion or a contract. Include the affected
features in the review. For example, allowing a viewer to change the
original project needs review.

Technical work that preserves those agreements can proceed within the
authorized scope. Adding a test for existing viewer permissions is one example.
If the test exposes a missing business decision, bring that decision back
for review before changing behavior.

### Evidence for each criterion

Require an automated test for each functional and technical acceptance
criterion. Require an end-to-end (E2E) test for each user-visible flow.
One test can cover several criteria if it checks each expected result.
Record the test, command, environment, result and limits in `tasks.md`.

A manual observation can help explain a failure. Leave the criterion open
until its automated checks pass. For a visible flow, also check the outcome
in the user interface. An API assertion alone cannot show what the user saw.

### GitHub mirrors

GitHub mirrors the code. The repository files are the source of truth.
Use GitHub Issues for visibility, assignment and discussion. The workflow
uses no story points, effort estimates or capacity calculations.

| Skill action | GitHub record |
| --- | --- |
| Specify a feature | Create a parent issue from the template and link to `requirements.md`. |
| Plan or edit implementation | Mirror `tasks.md` in one sub-issue under the parent issue. |
| Record a decision | Create an issue from the ADR template and link to the versioned ADR. |
| Investigate an uncertainty | Create a spike issue from its template. |
| Track technical work | Create a technical task issue from its template. |

The proposed integration uses the same skill to refresh the mirror.
When the plan changes, update the existing sub-issue from `tasks.md`.
Preserve assignments and discussion. An issue edit alone cannot change the
versioned plan. Spec work alone gives no permission to update GitHub.

## Rationale and consequences

The feature directory gives reviewers a single set of current business
rules across implementations. A plan for each change would keep the initial
review small, but a contributor would have to reconstruct the current rules
from several plans. Keeping only an issue would separate the reviewed rules
from the code revision that implements them.

The two-file approach costs time when a shared rule changes. Stable IDs
make it possible to find the affected criteria before editing the code.
The [two-account test](../../../tests/e2e/web/private-auth.browser.ts)
checks both sides of the boundary. The recipient can sign in, but cannot
open the sender's project until the owner shares it.

## Validation

- Try a case with a clear decision and a case with an open choice. Check
  that the first uses the decision and the second asks about its effect
  on the specific workflow.
- Trace each functional criterion to its tasks, technical checks and automated
  results. Check that each visible flow has an E2E assertion for its outcome.
- Change a shared rule in a sample spec. Verify that the links identify the
  affected features and their acceptance criteria.
- Update the same sub-issue from `tasks.md`. Check that it retains its
  assignee and comments.

## Reconsideration criteria

Revisit the workflow if related features repeatedly miss rule changes or if
the issue mirror causes contributors to implement an obsolete plan.

## Related decisions

[ADR-0001 · Project Structure](0001-project-structure.md) delegates the
location of feature specs to this ADR.

## Working notes

### Technical investigation

[SPIKE-0001 · Full backend migration to .NET](../spikes/SPIKE-0001-dotnet-migration.md)
explores how a BFF and one worker process can replace the Node backend.
Use the existing project and account specs to check both implementations.
If the split changes what a user can do during a restart, bring that
behavior back for review before implementation.

### Open question

Keep the GitHub failure policy open during the SPIKE-0001 discussion.

What should happen if the repository plan changes but the GitHub update
fails? Retrying the update later keeps delivery independent of GitHub
availability. Blocking the merge until the mirror is current reduces the
risk that someone starts work from an old plan.

### Discussion history

- 2026-12-13 — Chose a living spec for each important business feature.
  Version both files so the rules and plan can evolve with the code.
- 2026-12-13 — Excluded OpenSpec. It was an option under consideration.
  The project skill and Markdown templates define the workflow.
- 2026-12-13 — Chose rule and criterion IDs for dependencies. A link to
  the feature is sufficient for context.
- 2026-12-13 — Limited pre-implementation review to changes in business
  rules, functional criteria or contracts.
- 2026-12-13 — Required automated tests for each criterion and E2E tests
  for each user-visible flow.
- 2026-12-13 — Started the numbered catalog with existing business
  workflows. Account activation comes first, then project creation and
  sharing. The earlier refund experiment remains in the QA record.
- 2026-12-13 — Added six drafts for the home design workflow, from floor
  plans to the walkthrough. All eight specs remain drafts for review.
- 2026-12-13 — Named specs after business capabilities so a change in
  policy can stay in the same spec. SPEC-0001 keeps invitations in the
  registration rules and distinguishes account access from project access.
- 2026-12-13 — Use the criteria to guide Spec Workbench. Adapt each
  question to the unresolved decision in the user's case.
- 2026-12-13 — Removed the unused OpenSpec pilot configuration, empty
  directories and generated skills. Kept the eight project specs.

### Governance follow-up

Design these project guidelines separately.

```text
governance/
├── constitution.md
├── architecture.md
├── security.md
├── coding-standards.md
├── testing-strategy.md
├── quality-gates.md
├── agent-policies.md
├── change-management.md
└── exceptions.md
```

### Template review

The draft templates use `SPEC-NNNN` for feature links. They use local IDs
for rules, functional criteria, tasks and technical criteria. For example,
`AC-01` refers to rule `R-01`. Task `T-01` and check `TC-01` refer to `AC-01`.

### Implementation gaps

- Spec Workbench guides local authoring and review of the
  [feature specs](../../README.md#feature-specs). GitHub issue templates
  and updates to an existing sub-issue still need implementation and tests.
- [ADR Workbench](../../../.agents/skills/adr-workbench/SKILL.md) currently
  creates `NNNN-<slug>.md`. Align new records with `ADR-NNNN-<slug>.md`
  while checking both formats for duplicate IDs. Keep existing filenames.
