---
type: Architecture Decision Record
id: ADR-0003
title: Documentation Structure
description: "How contributors classify documents and how readers find them in the documentation index."
status: draft
created: "2026-12-13"
updated: "2026-12-13"
deciders: []
tags: [architecture, documentation]
supersedes: []
superseded_by: null
---

# ADR-0003 · Documentation Structure

## Context

Before this change the index opened with QA results from October and listed
deployment instructions alongside product guides. The [walkthrough guide](../../__to_reconciliate/walkthrough.md)
and the [anonymous visitor QA report](../../__to_reconciliate/anonymous-qa.md) shared
`workflows/`. A [future dossier design](../../__to_reconciliate/property-dossier-architecture.md)
sat beside the [implemented architecture](../../architecture/architecture.md).

Some individual files have the same problem. [Credits and billing](../../__to_reconciliate/credits-billing.md)
combines invitation rules, the credit ledger, API endpoints and recovery steps.
A change to invitation rights also affects [SPEC-0001](../../../specs/SPEC-0001-account-access/requirements.md).

## Problem statement

Which rule should tell a contributor where to put a new document and a reader
where to look for it?

## Decision

### Agreements from 2026-12-13

- Organize both the directories under `docs/` and the sections of
  `docs/README.md` by document type.
- Move each original that needs to be split across feature specs,
  documentation or ADRs into [`docs/__to_reconciliate/`](../../__to_reconciliate/README.md).
  Repair references when moving the file.
- Retire `docs/qa/` and `docs/checkpoints/`. Keep the existing reports,
  supporting files and milestones in the [review inventory](../../__to_reconciliate/README.md#historical-material)
  until their disposition is decided.
- Each authoring skill owns its templates. [ADR Workbench](../../../.agents/skills/adr-workbench/SKILL.md)
  keeps the [ADR template](../../../.agents/skills/adr-workbench/assets/adr-template.md).
  [Spec Workbench](../../../.agents/skills/spec-workbench/SKILL.md) keeps the
  [requirements](../../../.agents/skills/spec-workbench/assets/requirements.md)
  and [tasks](../../../.agents/skills/spec-workbench/assets/tasks.md) templates together.
- Use `docs/runbooks/` for procedures that operators can reuse across installations.

### Boundaries

[ADR-0001](0001-project-structure.md) distinguishes working ADRs in
`docs/workbench/adrs/` from published decisions in `docs/decisions/`.
[ADR-0002](0002-spec-driven-development.md) places functional rules and
implementation tasks in `specs/SPEC-NNNN-<slug>/`. Both records remain drafts.
Link to those files from the index. Keep private installation details outside this
public repository under the [publication boundary](../../public-private-boundary.md).

### Public and private runbooks

A guide teaches someone to use or configure T3. A runbook starts from
an operational question, gives a check, explains the expected result and
states when to stop. Apply the [publication test](../../public-private-boundary.md#runbooks)
to the entire procedure, including sample output and links.

For example, [checking API liveness](../../runbooks/api-liveness.md) uses the
local development origin and the public response contract. Finding the
specific deployment behind a failed check belongs to the operator. Keep
that part in a private runbook. The private procedure can link to the public
check. The public check must stand on its own.

### Proposed directory map

Use the question a document answers to choose its type. The [index](../../README.md)
uses these headings. The directory map is a proposal. Paths are relative to
`docs/` unless stated otherwise.

| Index heading | Directory | Question | Example |
| --- | --- | --- | --- |
| Guides | `guides/` | How do I complete a task? | Start the local backend or walk through a home |
| Runbooks | `runbooks/` | What should I check and how do I interpret the result? | Verify API liveness |
| Reference | `reference/` | Which value, formula or contract applies? | Site configuration fields and solar calculations |
| Architecture | `architecture/` | How does the current system work? | Scene ownership and adapter boundaries |
| Research | `research/` | Which sources or alternatives informed the work? | Building data provenance and possible dossier designs |
| Decisions | `decisions/` | Why was a design chosen? | Published ADRs and their history |
| Workbench | `workbench/` | What is under discussion? | Drafts in `adrs/` and investigations in `spikes/` |
| Feature specs | Repository root `specs/` | Which behavior and acceptance criteria apply? | SPEC-0008 and its implementation tasks |
| Pending reconciliation | `__to_reconciliate/` | Which originals still need review? | Mixed documents and dated evidence |

The target keeps the index at the root of `docs/` and groups the other
documents in subdirectories. For example, `local-backend.md` would move
to `guides/` and `model/apartment-geometry.md` to `reference/`.

Preserve report dates, ADR status and the [feature catalog](../../README.md#feature-specs)
anchor used by Spec Workbench. For immutable external citations, update
the current source index and preserve the original capture.

Keep `media/` and `snapshots/` as supporting files. The [capture scripts](../../../scripts/media/capture-readme.mjs)
write images for the [project README](../../../README.md). The [exporter](../../../scripts/scene/export-scene.ts)
writes JSON that [Blender](../../../scripts/blender/assemble_apartment.py) reads.
The [plan renderer](../../../scripts/media/render-demo-plan.mjs) also writes files
under `reference/`. Preserve these paths and link the files from their guides.

## Considered options

| Directories / index | Benefit | Cost |
| --- | --- | --- |
| Feature / feature | A reader can explore one capability in one place. | A report covering eight capabilities needs an arbitrary home or several copies. |
| Type / feature | Authors have a clear location for a shared report. | Readers must learn a second structure when browsing the repository. |
| Type / type | The same question leads to the same section and path. | Related documents need explicit links across types. |

## Rationale

Consider a closed door during a walkthrough. The [guide](../../__to_reconciliate/walkthrough.md#controls)
explains how to open it. [SPEC-0008](../../../specs/SPEC-0008-walkthrough/requirements.md)
defines the blocked route in AC-03. The [implementation plan](../../../specs/SPEC-0008-walkthrough/tasks.md)
links to the [dated results](../../__to_reconciliate/adr-spec-review-2026-12-13.md#home-design-workflows).
One report covers several features. A link from each plan preserves that shared evidence.

## Consequences

The temporary directory lets a contributor relocate a mixed source without
settling every rule it contains. The cost is a second link update when the
split lands. Readers can still reach each source through its primary type.

For example, compare invitation rights in the billing file with SPEC-0001
R-01. Keep the operator steps in a guide and the endpoint list in reference.
If the team needs a lasting decision on retry handling, discuss it in a
separate ADR. A description of the current implementation alone cannot
establish that a choice was approved.

For new work, record verification results with the relevant spec tasks or
decision. A historical report can cover several features. Link to it once
from each affected plan and retain its date, revision and limits. Keep
the original reports intact while they await review.

## Validation

- Check that the inventory distinguishes sources to split from historical
  material under review. Check links after each move.
- Verify that each skill can locate its templates from its own directory.
  Run the public procedure using a disposable local environment.
- Trace a reader's question from the index to the walkthrough controls,
  SPEC-0008 and dated QA evidence. Check that the index distinguishes these
  from drafts and published decisions.
- Run the [documentation test](../../../tests/integration/scripts/documentation.test.ts).
  Check fragments, literal paths and known external consumers separately.
  Run `pnpm scene:verify` to check the generated scene data.

## Reconsideration criteria

Revisit the directory map if contributors routinely disagree about the type
of a single-purpose document. Revisit the temporary directory if new rules
start accumulating there or completed splits leave competing copies behind.

## Working notes

The [local review](../../__to_reconciliate/documentation-structure-2026-12-13.md)
records the initial migration. On 2026-12-13 the design dropped separate
report and milestone directories. A historical test result can outlive
the version it describes, so it needs a date and a clear link to its source.
The remaining question is which records need long-term retention once their
reusable material has been extracted.
