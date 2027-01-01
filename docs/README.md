# Documentation

[Guides](#guides) · [Runbooks](#runbooks) · [Reference](#reference) · [Architecture](#architecture) ·
[Research](#research) · [Decisions](#decisions) · [Workbench](#workbench) ·
[Feature specs](#feature-specs) · [Pending reconciliation](#pending-reconciliation)

## Guides

- [Run the local backend](local-backend.md) with Docker or a native process, create the first administrator and keep data between runs.
- [Deploy the application](deployment.md) with static hosting, optional API requirements and release validation.
- [Operate security controls](security.md) for mailbox proof, sharing, activity, retention, inference limits and image checks.
- [Configure an installation](__to_reconciliate/site-configuration.md), [check analytics and privacy](__to_reconciliate/analytics.md) and [trace generation attempts](__to_reconciliate/observability.md).
- [Try the public demo](__to_reconciliate/public-demo.md), [share a private project](__to_reconciliate/private-projects.md), [edit a layout](__to_reconciliate/apartment-editor.md) and [walk through it](__to_reconciliate/walkthrough.md).
- [Generate objects in the workshop](__to_reconciliate/local-asset-workshop.md), [assemble a Blender scene](workflows/blender.md) and [capture README media](workflows/readme-media.md).
- [Run the test suites](../tests/README.md) and [check publication history](workflows/publication-history.md).
- [Validate a release locally](workflows/local-validation.md) and reuse its signed result in CI.

## Runbooks

[Check API liveness](runbooks/api-liveness.md) when the local web page loads
but API requests fail. See the [publication boundary](public-private-boundary.md#runbooks)
before contributing a procedure.

## Reference

- [Public code and private installations](public-private-boundary.md) covers publication checks and ownership.
- [Credits and test payments](__to_reconciliate/credits-billing.md) covers trials, invitation privileges, reservations, subscriptions and credit packs.
- [Apartment geometry](model/apartment-geometry.md), [building placement](model/apartment-placement.md) and [asset mobility](__to_reconciliate/asset-mobility.md) describe measurements, assumptions and metadata.
- [Solar calculations](__to_reconciliate/solar-model.md) and [rooftop photovoltaics](__to_reconciliate/photovoltaic-model.md) describe time rules, climate assumptions and scenario limits.
- [Property sources](__to_reconciliate/property-sources.md), [demo dossier](research/property-dossier.md) and [visual evidence](reference/evidence.md) explain coverage and provenance.

The [scene snapshots](snapshots/) are generated JSON inputs for Blender.
Run `pnpm scene:snapshot` to regenerate them or `pnpm scene:verify` to compare
them with the source data. The [README media](media/) contains published captures.

## Architecture

- [System architecture](architecture/architecture.md) describes the shared model, rendering adapters and extension points.
- [Application settings](__to_reconciliate/settings.md) and [internationalization](__to_reconciliate/i18n.md) cover preference storage, language selection and catalogs.

## Research

- [Building research](research/building-research.md) records geographic sources and attribution.
- [Property dossier research](research/property-dossier-research.md) and the [private dossier proposal](__to_reconciliate/property-dossier-architecture.md) explore future use of authorized records.
- [Server asset generation](research/server-asset-generation.md) covers feasibility and the first headless prototype.

## Decisions

See [published architecture decisions](decisions/README.md) for the decision record.
Drafts appear in the [workbench](#workbench).

## Workbench

- [ADR-0001 · Project Structure (draft)](workbench/adrs/0001-project-structure.md)
- [ADR-0002 · Spec-Driven Development (draft)](workbench/adrs/0002-spec-driven-development.md)
- [ADR-0003 · Documentation Structure (draft)](workbench/adrs/0003-documentation-structure.md)
- [SPIKE-0001 · Full backend migration to .NET (draft)](workbench/spikes/SPIKE-0001-dotnet-migration.md)

Use [ADR Workbench](../.agents/skills/adr-workbench/SKILL.md) for decisions and
[Spec Workbench](../.agents/skills/spec-workbench/SKILL.md) for feature specs.
Each skill maintains its own templates in `assets/`.

## Feature specs

The drafts describe existing behavior. Each spec links its business rules to
observable results. Checked tasks record local verification. The spec stays
in draft until review.

| ID | Business workflow | Status | Technical evidence |
| --- | --- | --- | --- |
| SPEC-0001 | [Account Registration and Access](../specs/SPEC-0001-account-access/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0001-account-access/tasks.md) |
| SPEC-0002 | [Create and share a private project](../specs/SPEC-0002-private-projects/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0002-private-projects/tasks.md) |
| SPEC-0003 | [Describe a dwelling and its floors](../specs/SPEC-0003-dwelling-floors/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0003-dwelling-floors/tasks.md) |
| SPEC-0004 | [Describe the building and its surroundings](../specs/SPEC-0004-building-context/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0004-building-context/tasks.md) |
| SPEC-0005 | [Review and accept a 3D model](../specs/SPEC-0005-model-review/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0005-model-review/tasks.md) |
| SPEC-0006 | [Compare architectural variants and furniture layouts](../specs/SPEC-0006-variants-layouts/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0006-variants-layouts/tasks.md) |
| SPEC-0007 | [Choose and place furniture](../specs/SPEC-0007-furniture-placement/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0007-furniture-placement/tasks.md) |
| SPEC-0008 | [Walk through a home](../specs/SPEC-0008-walkthrough/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0008-walkthrough/tasks.md) |
| SPEC-0009 | [Calibrate a private home from a furnished example](../specs/SPEC-0009-measured-home/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0009-measured-home/tasks.md) |
| SPEC-0010 | [Plan home purchases and renovation work](../specs/SPEC-0010-home-planning/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0010-home-planning/tasks.md) |
| SPEC-0011 | [Review security activity](../specs/SPEC-0011-security-activity/requirements.md) | draft | [Tasks and tests](../specs/SPEC-0011-security-activity/tasks.md) |

## Pending reconciliation

The [review inventory](__to_reconciliate/README.md) lists documents that
need to be split and [historical material](__to_reconciliate/README.md#historical-material)
awaiting review. Each feature's tasks link to its verification evidence.
