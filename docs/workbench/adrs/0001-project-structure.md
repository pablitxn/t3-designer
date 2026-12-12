---
type: Architecture Decision Record
id: ADR-0001
title: Project Structure
description: "Where JavaScript applications, .NET backends, internal packages, tests and decision records belong during the backend migration."
status: draft
created: "2026-12-12"
updated: "2026-12-12"
deciders: []
tags: [architecture, monorepo, project-structure]
supersedes: []
superseded_by: null
---

# ADR-0001 · Project Structure

## Context

T3 Designer already ships a React web application and a Node.js API. The
[pnpm workspace](../../../pnpm-workspace.yaml) includes `apps/*` and `packages/*`.
[Turbo](../../../turbo.json) coordinates JavaScript tasks. The API will migrate
incrementally as .NET capabilities come online. A React microfrontend, a .NET
BFF and a background worker are planned.

## Problem statement

Where should a contributor put new code, tests and architectural decisions
while the JavaScript and .NET backends coexist?

## Decision drivers and constraints

- Keep existing clients working while one capability at a time moves to .NET.
- Give reusable code a named owner and a stable import boundary.
- Make tests discoverable across languages. Preserve the existing suites during
  any move, including their CI coverage and reports.
- Keep the specification process lightweight. A feature spec describes behavior.
  An ADR records a lasting design choice and the reasons behind it.

## Considered options

| Layout | Benefit | Cost |
| --- | --- | --- |
| Keep all executables in `apps/` and tests beside their owners | Minimal changes to current paths | The Node workspace would need to distinguish .NET projects and test discovery would stay distributed. |
| Separate application roots by runtime and group tests by purpose | Clear placement during migration and a single test entry point | Test runners and CI need explicit mapping to the components they cover. |
| Group everything by business capability | The UI, backend and tests for a feature stay together | Existing workspace paths and build inputs would need broader changes before the first migration. |

## Decision

**Proposed layout.** The table sets the target for new work. Existing files
can move independently as their owners update the corresponding tooling.

| Path | Responsibility | Example |
| --- | --- | --- |
| `apps/*` | Executable JavaScript or TypeScript applications, including the Node API during migration | `apps/web/`, `apps/api/` |
| `services/*` | .NET backends, their libraries, solutions and build configuration | BFF and worker, names pending |
| `packages/*` | Internal Node or TypeScript packages consumed through pnpm workspaces, with tasks coordinated by Turbo | `packages/scene-schema/`, `packages/asset-schema/`, `packages/geometry/` |
| `tests/units/` | Isolated rules and functions | Layout eligibility |
| `tests/integration/` | Boundaries between components or providers | BFF compatibility with the projects API |
| `tests/e2e/` | User journeys across applications | Request a comparison and retrieve it after reloading |
| `tests/evals/` | Quality evaluations with inputs and scoring criteria | Compare generated furniture against reference dimensions |
| `docs/workbench/adrs/` | Markdown records under discussion | This draft |
| `docs/decisions/` | Published architecture decisions | The same ID and filename after approval and publication |

## Rationale

The runtime split keeps the existing Node API in its current workspace.
Extracting a backend capability can then be reviewed separately from changing
the rest of the repository. Internal packages expose a public entry point.
A platform SDK owned by another team remains a versioned dependency. A local
adapter can isolate it from product code.

## Consequences

The [API image](../../../Dockerfile.api) currently copies solar calculation and
scene assembly modules from the web application. The [project API](../../../apps/api/src/projects.ts)
also imports a private web module. These are candidates for extraction when
their contracts are understood. Moving folders alone would leave the coupling
in place.

The [root scripts](../../../package.json) and [Playwright configuration](../../../apps/web/playwright.config.ts)
currently discover tests in several locations. A centralized test tree needs
explicit runner paths and ownership. Grouping by purpose takes precedence over
runtime for tests, including .NET test projects.

## Validation

- Before moving a suite, compare discovered test cases and CI report paths
  before and after the move. Check that the suite runs exactly once.
- For each migrated endpoint, exercise the same client contract against both
  implementations before switching traffic.
- Verify that a new internal package can be consumed through its public exports
  without importing another application's private source.

These are proposed checks for later implementation.

## Reconsideration criteria

Revisit the layout if separate teams need independent release boundaries that
the shared tree obstructs, or if central test discovery repeatedly loses coverage.

## Working notes

### Confirmed agreements

The JavaScript backend stays in `apps/` during migration. The .NET backends
belong under `services/`. Internal Node abstractions belong under `packages/`.
The four root test categories and both ADR locations are agreed. The record
itself remains open.

### Pending decisions

- **Next question.** Should Turbo invoke .NET tasks through root commands,
  or should Node and .NET keep independent build entry points?
- Choose a standard service naming convention and solution layout. Decide
  whether the BFF and worker share a domain in a separate architecture ADR.
- Decide whether this repository needs an `infra/` directory. Omit it from
  the proposed layout for now. Existing deployment files remain in place.
- Decide where lightweight feature specs live. Define the OKF documentation
  conventions separately. Hexagonal architecture and workflow orchestration
  also remain open.

### Discussion history

- 2026-12-12 — Expanded `apps/` to include the existing JavaScript API during
  migration. Moved the proposed test root out of `services/` so all runtimes
  follow the same categories. Chose `docs/decisions/` for published records.
