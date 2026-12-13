---
type: Architecture Decision Record
id: ADR-0002
title: Spec-Driven Development
description: "When T3 needs a written specification and how the team verifies the behavior it describes."
status: draft
created: "2026-12-12"
updated: "2026-12-12"
deciders: []
tags: [architecture, engineering-practice, sdd]
supersedes: []
superseded_by: null
---

# ADR-0002 · Spec-Driven Development

## Context

T3 already describes behavior in workflow guides and tests. As the Node.js
backend migrates incrementally to .NET, the same rule may apply to two
implementations. A new feature may also span the React microfrontend, BFF and
worker. Contributors need to know which behavior to preserve and which choices
are still open.

## Problem statement

When does a change need a written spec, and what is the least information a
reviewer needs to verify the result?

## Decision drivers and constraints

- Keep routine changes inexpensive to explain and review.
- Preserve observable contracts across runtimes and teams.
- Give developers and coding agents enough context to identify a missing
  requirement before choosing an implementation.
- Keep architectural rationale in ADRs and feature behavior in specs.

## Considered options

| When to write a spec | Benefit | Cost or limitation |
| --- | --- | --- |
| For every change | Predictable review process | A small refactor may repeat existing evidence. |
| For new or changed behavior | Clear focus on user and API outcomes | A migration can affect compatibility even when the intent is unchanged. |
| For behavior changes and risky integrations | Covers migrations and cross-team contracts | Reviewers need a shared definition of risk. |

## Decision

**Open.** Try OpenSpec for lightweight Spec-Driven Development (SDD) in T3.
Use the project-scoped Codex integration with the core profile for the pilot.
The trigger for a spec, its minimum contents and long-term tooling remain open.

One candidate is a short description of the outcome, exclusions and observable
acceptance scenarios. Each scenario would link to a test or a reproducible
manual check. A separate plan could explain sequencing when a change spans
multiple components.

## Validation

Use a real compatibility case to compare the options.

> **Given** two people opened revision 1 and an editor saved revision 2,
> **when** the owner submits a rename based on revision 1,
> **then** the API returns HTTP 409 and preserves the newer revision.

The [private projects guide](../../workflows/private-projects.md) describes the
rule. The [API tests](../../../apps/api/test/accounts-projects.test.ts) exercise
the stale save. If this endpoint moved to .NET with unchanged behavior, would
a new spec clarify anything beyond the existing rule and a shared contract test?

For a pilot, compare that migration with a new comparison feature. Check whether
a reviewer can identify the expected outcome, a failure case and evidence for
each without asking the implementer to reconstruct the intent.

## Reconsideration criteria

Revisit the approach if reviewers repeatedly miss compatibility requirements
or if contributors maintain conflicting copies of the same rule.

## Related decisions

[ADR-0001 · Project Structure](0001-project-structure.md) is also a draft.
It leaves the location of specs open.

## Working notes

### Confirmed agreements

- Start with OpenSpec and refine the workflow through actual work.
- Keep this ADR in the workbench while the team evaluates the pilot.

### Research findings

On 2026-12-12, OpenSpec 2.4.1 initialized the [project configuration](../../../openspec/config.yaml)
with the `spec-driven` schema. The [Codex integration](https://github.com/Fission-AI/OpenSpec/blob/main/docs/supported-tools.md)
provides project-local skills alongside ADR Workbench. The pilot leaves
architectural decisions in the workbench.

An isolated exercise used the stale-save rule above as an existing capability.
A change that only extracted a contract test failed strict validation without
a spec delta. Declaring `skip_specs: true` in the change's `.openspec.yaml`
made validation pass. The default workflow still expected a proposal, a design
and tasks. The exercise checked planning artifacts only. It did not run the API
test or add a sample change to T3.

The project should be able to organize specs and work in progress under its
own documentation paths. The current preference is to avoid `openspec/` and
design a T3 workflow. Renaming skills is an option under discussion.

In an isolated 2.4.1 trial, `pnpm exec openspec` ran strict validation using
a local CLI with the global executable off PATH. Generated Codex skills invoke
`openspec` directly. They need a resolvable command for normal work, including
status, instructions and validation. T3 currently relies on the global CLI.

OpenSpec supports [custom workflows](https://github.com/Fission-AI/OpenSpec/blob/main/docs/customization.md).
Its [directory name](https://github.com/Fission-AI/OpenSpec/blob/main/src/core/project-dir.ts)
is fixed in this version. Moving the same test project data to
`docs/workbench/sdd/` or `.openspec/` left the CLI unable to discover a root.
Reinitializing the core profile after renaming one generated skill restored the
original alongside the renamed copy.

### Pending decisions

1. Which changes warrant a spec when the intended behavior stays the same?
2. Should specs remain current by capability or describe one change at a time?
3. What needs human review before implementation, and what evidence closes a spec?
4. Which OpenSpec artifacts earn their maintenance cost during the pilot?
5. Should T3 retain the OpenSpec engine and its paths, or own the workflow,
   skill names and validation rules under the documentation tree?
