# Documents pending reconciliation

This directory holds [mixed documents](#what-goes-where) that need to be
split and [historical material](#historical-material) that needs a retention
decision. Keep new work in the appropriate section of the
[documentation index](../README.md). [ADR-0003](../workbench/adrs/0003-documentation-structure.md)
records the placement rule.

## What goes where

The table suggests how to split each source. Existing spec IDs point to
drafts. A question in the last column identifies a possible decision for
review. It carries no approval and reserves no ADR number.

| Original | Feature rules to reconcile | Documentation to keep | Possible ADR question |
| --- | --- | --- | --- |
| [Credits and billing](credits-billing.md) | Check invitations against [SPEC-0001](../../specs/SPEC-0001-account-access/requirements.md) R-01. Review grants, reservations, refunds and payments separately. | Catalog, test configuration, endpoints and recovery | How should retries and restarts preserve a single credit balance? |
| [Private projects](private-projects.md) | Compare invitations, permissions and model setup with [SPEC-0001 through SPEC-0005](../README.md#feature-specs). | Bootstrap, account recovery and library assignment | Which service enforces project access and revision checks? |
| [Object workshop](local-asset-workshop.md) | Review attempts, clarification, cancellation and charging with billing. Model creation is outside SPEC-0007. | Setup, API, job inspection and troubleshooting | How should the worker recover interrupted jobs? See [SPIKE-0001](../workbench/spikes/SPIKE-0001-dotnet-migration.md). |
| [Generation tracing](observability.md) | Reconcile unknown usage and refunded credits with the billing source. | Collector setup, trace fields and verification | Which data must survive telemetry loss? |
| [Apartment editor](apartment-editor.md) | Compare copies and saves with [SPEC-0006](../../specs/SPEC-0006-variants-layouts/requirements.md) and placement with [SPEC-0007](../../specs/SPEC-0007-furniture-placement/requirements.md). | Controls, integration and rendering limits | Where should a draft become a persisted revision? |
| [Asset mobility](asset-mobility.md) | Check fixed placements against SPEC-0007 R-02. | Catalog metadata and schema compatibility | Which layer owns the mobility classification? |
| [Public demo](public-demo.md) | Review browser persistence and reset separately from private placement in SPEC-0007. | Demo controls and curated object history | — |
| [Walkthrough](walkthrough.md) | Check temporary changes against [SPEC-0008](../../specs/SPEC-0008-walkthrough/requirements.md) R-03 and R-04. | Controls, collision limits and browser checks | — |
| [Property sources](property-sources.md) | Compare portal suggestions and approval with [SPEC-0004](../../specs/SPEC-0004-building-context/requirements.md) and [SPEC-0005](../../specs/SPEC-0005-model-review/requirements.md). | Provider directory, geographic coverage and source quality | How should imported geometry constrain model corrections? |
| [Private dossier proposal](property-dossier-architecture.md) | Keep proposed access and review rules separate from current demo behavior. | Public example limits and research on storage options | Which store would own each kind of evidence? The design is optional. |
| [Solar model](solar-model.md) | Compare time zone and daylight-saving behavior in the demo, editor and walkthrough. | Equations, coordinate transforms and accuracy | — |
| [Photovoltaic model](photovoltaic-model.md) | Review edit permissions and shared installations across variants. | Study instructions, climate data and formulas | — |
| [Settings](settings.md) | Review persistence, cross-tab changes and usage visibility. | Dialog composition and preference adapters | — |
| [Internationalization](i18n.md) | Check language selection and fallback against settings. | Catalog structure, translation keys and tests | — |
| [Analytics](analytics.md) | Reconcile consent, withdrawal and route exclusions with site configuration. | Operator checks and event fields | — |
| [Site configuration](site-configuration.md) | Resolve consent invalidation and missing-profile behavior with analytics. | Public profile schema and installation steps | — |

## Finishing a split

1. Compare each rule with the existing spec and tests. Link matching rules
   by ID. Flag conflicts for review before changing behavior. If no spec
   covers the outcome, apply [ADR-0002](../workbench/adrs/0002-spec-driven-development.md).
2. Keep procedures, technical contracts and dated evidence in their own
   document types. Record a lasting design choice through the
   [ADR Workbench](../../.agents/skills/adr-workbench/SKILL.md) when needed.
3. Check every section against its destination. Preserve provenance and
   anchors. Update incoming links, including any compatibility links at
   earlier paths. Remove the source and its row once all parts are covered.
4. Run `node --test tests/integration/scripts/documentation.test.ts` and
   check heading fragments and literal paths separately.

## Historical material

The former QA and checkpoint directories are retired. The anonymous visitor
report moved here from `workflows/` with the other role reports. Keep the
dates, revisions, test results and limitations together during review.
Use the links below to locate evidence for a specific revision. Check the
current code before reusing a procedure.

| Material | Originals awaiting review |
| --- | --- |
| Reconstruction milestones | [Initial state](t3-current-state-v1.md), [apartment pipeline](checkpoint.md), [building and sunlight](t3-building-sun-v1.md) |
| October role reports | [Anonymous](anonymous-qa.md), [administrator](2026-10-13-global-admin.md), [owner](owner-20261013.md), [owner matrix](owner-matrix-20261013.csv), [editor](shared-project-editor-2026-10-13.md), [viewer](project-viewer-2026-10-13.md) |
| October integration | [Receipt](integration-20261013/README.md), [source revisions](integration-20261013/sources.json), [role notes](integration-20261013/predocumentation/), [flow matrix](integration-20261013/flow-matrix.csv), [run matrix](integration-20261013/run-matrix.csv), [CI follow-up](integration-20261013/ci-followup-english.md) |
| October reviews | [Five-role results](current-20261016.md), [handoff](intake-20261016.md), [English audit](english-audit-20261013.md) |
| Navigation | [Performance review](2026-12-12-navigation-performance.md) and [samples](2026-12-12-navigation-samples.json) |
| Demo and assets | [Furniture](demo-furniture-2026-12-13.md), [decor](demo-decor-2026-12-13.md), [scale and landscape](demo-scale-landscape-2026-12-12.md), [district](odet-2026-12-12.md), [asset design](t3-asset-design-2026-12-12.md), [design skills](t3-design-skills-2026-12-12.md) |
| Engineering | [ADR Workbench](adr-workbench-2026-12-12.md), [spec verification](adr-spec-review-2026-12-13.md), [project structure](project-structure-2026-12-13.md), [documentation structure](documentation-structure-2026-12-13.md) |
