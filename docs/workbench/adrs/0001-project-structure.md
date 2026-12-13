---
type: Architecture Decision Record
id: ADR-0001
title: Project Structure
description: "Where JavaScript applications, .NET backends, internal packages, tests and decision records belong during the backend migration."
status: draft
created: "2026-12-12"
updated: "2026-12-13"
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
| Separate application roots by runtime and group tests by purpose | Clear placement during migration and a shared test directory | Test runners and CI need explicit mapping to the components they cover. |
| Group everything by business capability | The UI, backend and tests for a feature stay together | Existing workspace paths and build inputs would need broader changes before the first migration. |

## Decision

**Project layout.** Use the directory that owns the code. Group tests by
purpose, then by the application, package or tool that they exercise.

| Path | Responsibility | Example |
| --- | --- | --- |
| `apps/*` | Executable JavaScript or TypeScript applications, including the Node API during migration | `apps/web/`, `apps/api/` |
| [`services/*`](../../../services/README.md) | .NET backends, their libraries, solutions and build configuration | BFF and worker, names pending |
| `packages/*` | Internal Node or TypeScript packages consumed through pnpm workspaces, with tasks coordinated by Turbo | `scene-schema`, `asset-schema`, `geometry` and `scene-model` |
| `tests/units/` | Isolated rules and functions | Solar position |
| `tests/integration/` | Boundaries between components or providers | Project storage and scene assembly |
| `tests/e2e/` | User journeys across applications | Sign in, share a project and revoke access |
| `tests/evals/` | Quality evaluations with inputs and scoring criteria | Compare route planning times and reachable rooms |
| `specs/SPEC-NNNN-<slug>/` | Business requirements and implementation plans under [ADR-0002](0002-spec-driven-development.md) | `requirements.md` and `tasks.md` |
| `docs/workbench/adrs/` | Markdown records under discussion | This draft |
| [`docs/decisions/`](../../decisions/README.md) | Published architecture decisions | The same ID and filename after approval and publication |

**Build and test commands.** Node and .NET have independent entry points.
Turbo coordinates JavaScript and TypeScript tasks only. Contributors build
and test .NET projects directly with `dotnet build` and `dotnet test`.

**Infrastructure.** Keep sensitive pipeline and deployment details in a private
`infra/` directory outside the open-source T3 Designer repository. Existing
public build and deployment files stay in place.

## Rationale

The runtime split keeps the existing Node API in its current workspace.
Extracting a backend capability can then be reviewed separately from changing
the rest of the repository. Internal packages expose a public entry point.
A platform SDK owned by another team remains a versioned dependency. A local
adapter can isolate it from product code.

## Consequences

The [generation model](../../../apps/api/src/project-generation-model.ts)
and [foundation model](../../../apps/api/src/foundation-agent-model.ts)
use the public [geometry package](../../../packages/geometry/package.json).
The [API manifest](../../../apps/api/package.json) declares both geometry
and [scene-model](../../../packages/scene-model/package.json). The latter
owns solar calculations and the scene assembly used by the
[project API](../../../apps/api/src/projects.ts) and web editor.
The [API image](../../../Dockerfile.api) can run without the web application.

The [test guide](../../../tests/README.md) maps the central tree to the
[root scripts](../../../package.json) and package commands. Keep the
[Playwright configuration](../../../apps/web/playwright.config.ts) with
the web application to preserve the server working directory and report paths.
Include external test paths in TypeScript projects and Turbo cache inputs.
Apply the same test categories to future .NET test projects.

## Validation

- When the first .NET service lands, verify that its build and tests run
  without pnpm or Turbo and that the Node build runs without the .NET SDK.
- Before moving a suite, record the runner, configuration, project, cases
  and [CI report paths](../../../.github/workflows/ci.yml). Compare them
  after the move. Each intended combination must run exactly once.
  For example, [Playwright](../../../apps/web/playwright.admin.config.ts)
  runs `global-admin.browser.ts` while [Node](../../../apps/web/package.json)
  runs `private-auth.browser.ts`. A shared file suffix cannot select the runner.
- For each migrated endpoint, exercise the same client contract against both
  implementations before switching traffic.
- For the geometry migration, check both API imports and the dependency
  declaration. Run the API tests in the workspace. Run the [image smoke test](../../../scripts/ci/smoke-api-runtime.mjs)
  in the built image. The filtered production install must resolve the package.

The [local migration report](../../__to_reconciliate/project-structure-2026-12-13.md)
records the checks that apply to the current Node and Python code.
Service builds and endpoint comparisons remain pending until a .NET
implementation exists.

## Reconsideration criteria

Revisit the layout if separate teams need independent release boundaries that
the shared tree obstructs, or if central test discovery repeatedly loses coverage.

## Working notes

### Confirmed agreements

The JavaScript backend stays in `apps/` during migration. The .NET backends
belong under `services/`. Internal Node abstractions belong under `packages/`.
The four root test categories and both ADR locations are agreed. The record
itself remains open.

[SPIKE-0001](../spikes/SPIKE-0001-dotnet-migration.md) investigates how
to retire the Node backend. The target has two .NET processes, a BFF
and a worker that runs several types of job. Split the worker further
when a workload needs independent deployment.

### Decisions deferred to other ADRs

- Choose service names and the .NET solution layout when defining the backend
  and service architecture. Decide then whether the BFF and worker share a domain.
- Address OKF documentation conventions, hexagonal architecture and workflow
  orchestration in later ADRs.

### Discussion history

- 2026-12-12 — Expanded `apps/` to include the existing JavaScript API during
  migration. Moved the proposed test root out of `services/` so all runtimes
  follow the same categories. Chose `docs/decisions/` for published records.
- 2026-12-13 — Kept build commands independent across runtimes and placed
  sensitive infrastructure outside the public repository.
- 2026-12-13 — Applied the shared package boundaries and test layout locally.
  Kept the record in draft. Reserved the service and publication directories.
