---
type: Spike
id: SPIKE-0001
title: Full backend migration to .NET
status: draft
created: "2026-12-13"
updated: "2026-12-13"
---

# SPIKE-0001 · Full backend migration to .NET

## Question

How can T3 retire the Node backend while keeping existing accounts, private
projects, generated files and credit balances usable throughout the migration?

**Agreed target.** Run two .NET processes. A backend for the frontend (BFF)
serves the web app. One worker process hosts several job handlers. Split a
handler into another process only when a workload needs it. The transition
plan and storage choices below are proposals.

**Proposed scope.** Keep React and the public demo. Node can still build the frontend
and run tests. The private backend must run, upgrade data, recover and support
operator commands without Node. Keep Blender and its Python recipes as
external rendering tools invoked by .NET. Test hosted generation and the
local provider separately. Replace the [local launcher](../../../apps/api/src/codex-local.mjs)
and verify that cancellation reaches the child process.

## What has to move

At `9740ec4`, [one entry point](../../../apps/api/src/index.ts) runs the HTTP
server, three generation workflows and recovery. The [production setup](../../deployment.md)
uses PostgreSQL for application data. A local installation can use
`accounts.sqlite`. Both still rely on four workshop databases and private files.

| Destination | Responsibilities to transfer | Failure to test |
| --- | --- | --- |
| BFF · [accounts](../../../apps/api/src/accounts.ts) | Sign-in, sessions, invitations, recovery, administration, suspension, origin checks and rate limits. | A returning user cannot sign in with the existing password, or a revoked session still works. |
| BFF · [projects](../../../apps/api/src/projects.ts) | Lists, membership, saves, cloning, checkpoints, private files and explicit acceptance of reviewed models. | A nonmember sees notes, a stale save overwrites newer work or revoking the original breaks a copy. |
| BFF · [HTTP](../../../apps/api/src/server.ts) | Keep the same origin and `/api` paths. Serve uploads, downloads, job commands, history and server-sent events (SSE). Preserve public liveness, private health and signed billing webhooks. | An event is lost on reconnect or reaches a user after session revocation. |
| BFF · [billing](../../../apps/api/src/billing.ts) | Checkout, subscriptions, credits, usage and job admission. Preserve disabled and sandbox modes. | A repeated webhook grants credit twice, or two requests reserve the same balance. |
| Worker · [project generation](../../../apps/api/src/project-generations.ts) | Generate and publish a new project with the job ID as its project ID. | A crash after publication creates another project or refunds an existing one. |
| Worker · [dwelling and building](../../../apps/api/src/foundation-agent.ts) | Resolve location data, generate and review proposals, retain questions and versions. Leave acceptance to the user through the BFF. | A retry replaces an accepted model or bypasses a revision check. |
| Worker · [assets](../../../apps/api/src/worker.ts) | Plan, render with Blender, review and publish models. Preserve clarification, revision and retry behavior. | A cancelled attempt publishes a partial model or loses its usage record. |
| Worker · [reconciliation](../../../apps/api/src/generation-credits.ts) | Recover interrupted operations and settle each reservation from durable evidence. | Recovery repeats inference or charges twice after a restart. |

Port the backend uses of [scene validation](../../../packages/scene-schema),
[asset validation](../../../packages/asset-schema), [geometry](../../../packages/geometry)
and [scene assembly](../../../packages/scene-model) to .NET. Compare saved
JSON, invalid inputs, units and rounding against the TypeScript fixtures.
A Node subprocess for these rules would keep the migration incomplete.

## Proposed handoff between the processes

```text
React ── HTTP / SSE ── ASP.NET Core BFF
                           │ submit, cancel, read status and events
                           ▼
                  durable jobs, events and reservations
                           ▲
                           │ claim, report progress, publish and settle
                      .NET Worker Service
                      ├── Projects
                      ├── Dwelling and building
                      ├── Assets ── Blender
                      └── Recovery and reconciliation
```

Use [ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/apis?view=aspnetcore-10.0)
for HTTP and a [.NET Worker Service](https://learn.microsoft.com/en-us/dotnet/core/extensions/workers)
for the handlers. Keep the two entry points under [services](../../../services/README.md).
Test a single implementation of the project and credit rules with both
entry points. Service names, solution layout and package boundaries remain open.

One worker process keeps the shared generation limit in one place. A failed
render can still affect other jobs. Measure queue wait by job type and
record which tasks stop together during a failure. Consider a separate
render process if asset jobs repeatedly delay project requests or interrupt
unrelated work. First move coordination across processes and test
[duplicate delivery](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers).

### Data and ownership

- **Job admission.** Try a job table in the application database before
  introducing a broker. Use PostgreSQL in production and test the local
  SQLite path separately. In one transaction check limits, reserve credits
  and record the job and its request key. Return the existing job on a
  matching retry. Reject a changed payload with the same key. Return a
  success response only after commit. A broker would still need a reliable
  handoff from the reservation transaction and support for duplicate delivery.
- **Execution.** Claim only a pending job. Assign an attempt ID and an
  expiry time in the same update. Keep the current
  [single generation slot](../../../apps/api/src/generation-coordinator.ts)
  across the three handlers. Check cancellation, permission and reservation
  before expensive work and again before publication. Reject completion by
  a worker that lost ownership by checking the attempt ID at publication.
  Use the same operation ID for usage, output
  and settlement. A second delivery must leave at most one result and one
  charge. Preserve the existing rules for questions after inference starts.
- **Recovery.** Distinguish a job awaiting its first claim from an interrupted
  inference. Check for a published result before deciding whether to charge
  or refund. Never rerun an uncertain provider call solely because the worker
  restarted. Keep one owner for reconciliation.
- **Progress.** Replace the [in-memory subscription](../../../apps/api/src/store.ts)
  with ordered, persisted job events. The BFF resumes after the larger of
  `after` and `Last-Event-ID`. Recheck the session before delivering an event.
- **Files.** Keep private files outside the web root. Coordinate [quota
  reservations](../../../apps/api/src/references.ts) across user uploads
  and worker downloads. Stage and verify files before exposing them. Test
  concurrent uploads, a full volume, an interrupted write and a cloned plan.
  Preserve file IDs and access rights independently of physical paths.

### Open decision · New requests during a worker restart

The BFF is reachable. A person has 100 valid credits, room in the queue
and a request that costs 50. The worker has stopped before claiming it.
Both policies below remain open. The [local comparison](../../__to_reconciliate/adr-spec-review-2026-12-13.md#worker-downtime-comparison)
models the admission decision and uses the existing Node credit service.

| What the person does | Accept and queue | Decline new requests |
| --- | --- | --- |
| Submit during downtime | See a pending job, 50 available and 50 reserved. | See that generation is unavailable. Keep 100 available with no job. |
| Cancel before the worker returns | Cancel the job and release the hold once. All 100 credits are available in this fixture. | There is no job to cancel or hold to release. |
| Wait for recovery | A worker must claim the pending request without another submission. | The person must try again. Capacity and credits are checked again. |
| Retry after losing a response to an already accepted request | Return the existing job and reservation. | Look up the request key before declining new work. Return the existing job and reservation. |
| Face a long outage | Pending jobs hold credits and use capacity. Decide how long a request can wait and what happens if a grant expires. | Credits remain free. A stale availability check can reject valid work or accept work just before a crash. |

**A pause and a restart differ today.** Resuming the paused Node queue
completed the request. Running its startup recovery on an unpublished
queued project marked it failed and refunded the hold. Accepting during
downtime would require a recovery rule that distinguishes unclaimed work
from an interrupted attempt. Declining new work still needs a recovery
rule for requests accepted just before the worker stopped.

For either option, stop the worker before and after the BFF commits a
request. Retry with the same key, cancel from the browser and restart both
processes in different orders. Check the visible status, available balance,
reserved amount, remaining quota, project count and ledger. Bring the
behavior and the HTTP response back for review before implementation.

## Migration sequence

Move one capability at a time behind the same URL, following the
[incremental replacement pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig).
Keep a single writer for each operation. Compare alternative implementations
on isolated data. Never replay a real payment or provider request to compare
the two backends.

1. **Establish the baseline.** Inventory methods, paths, request and response
   bodies, status codes, cookies, file headers and event cursors. Change the
   [browser harness](../../../tests/e2e/web/private-auth.browser.ts) to target
   either backend. Several integration tests import Node modules directly.
   Keep them as references and add tests across the HTTP boundary.
2. **Introduce the BFF.** Route unmigrated requests to Node. Start with a
   read-only comparison of `GET /api/projects` on identical fixtures. Keep
   session validation in Node for this step. Review the identity handoff
   before connecting the processes. Restore the Node route on a mismatch.
3. **Transfer account and project ownership.** Prove existing password,
   invitation, recovery and session compatibility before switching the
   identity authority. Review any forced sign-in or password reset. Test
   sign-out and suspension. Move project writes with revision checks, file
   grants, checkpoints and model acceptance. While Node owns generation,
   keep a single path for publishing generated projects. If that path
   cannot stay compatible, defer the write transfer to the next step.
4. **Transfer job and credit ownership.** Rehearse imports of `library.sqlite`,
   `usage.sqlite`, `project-generations.sqlite` and `foundation-agent.sqlite`
   alongside the application database and files. Include billing state,
   request keys, outstanding holds, event sequences and previous versions.
   Keep the source files private. Map job state and metadata to their target
   tables. Verify that every file reference resolves after the import.
   At cutover, pause admission, drain active jobs and reconcile reservations.
   Pause affected writes and retain incoming billing events for replay.
   Stop the old consumers and recovery timers before handing off the
   [library lock](../../../apps/api/src/lock.ts). Import a consistent final
   snapshot. Compare IDs, owners, revisions, balances and file hashes before
   enabling .NET writes. Switch admission, handlers and settlement together.
   Replay retained events once per event ID. Never run both recovery loops
   against the same operations.
5. **Retire Node.** Port [operator commands](../../../apps/api/src/account-cli.ts)
   for bootstrap, recovery and legacy library claims. Replace the
   [API image](../../../Dockerfile.api), [Compose wiring](../../../compose.yaml),
   [development launcher](../../../scripts/dev/start-full.mjs) and
   [runtime checks](../../../scripts/ci/smoke-api-runtime.mjs). Verify migrations,
   startup, telemetry, shutdown and restart with the old API unavailable.
   Remove forwarding and the obsolete runtime after the checks pass.

**Rollback after writes.** Stop admission and workers, account for every
in-flight job and reconcile completed results. Prove the previous version
can read all new writes and outstanding reservations before returning control.
If formats differ, rehearse a reverse conversion and verify the same counts,
balances and hashes before cutover. A route change alone cannot restore data.

## Evidence needed to retire Node

| Check | Expected result |
| --- | --- |
| [Account access](../../../specs/SPEC-0001-account-access/requirements.md) R-05, AC-05 and [private projects](../../../specs/SPEC-0002-private-projects/requirements.md) R-01 to R-04, AC-01 to AC-06 | A new account starts empty. A nonmember, including an unrelated administrator, sees no private notes. Verify viewer, editor, stale save, revocation and copy access through the API and browser. |
| [Model review](../../../specs/SPEC-0005-model-review/requirements.md) R-01 to R-04, AC-01 to AC-07 | A proposal survives a restart. Only explicit acceptance of a reviewed, current version changes the model. Check both foundations, floor selection and recovery. |
| [Project](../../../tests/integration/api/project-generations.test.ts), [foundation](../../../tests/integration/api/foundation-agent.test.ts) and [asset](../../../tests/integration/api/generation-credits.test.ts) failures | Interrupt each workflow before execution and after publication. Repeat the request and reconciliation. Verify outputs, charges, refunds and usage after each interruption. |
| [Access and event delivery](../../../tests/integration/api/access-boundary.test.ts) | Restart the BFF during a job, reconnect from the last event, then revoke access. No duplicate progress, missing retained event or further private update. |
| [Billing](../../../tests/integration/api/billing.test.ts), [credits](../../../tests/integration/api/credits.test.ts) and [usage](../../../tests/integration/api/usage.test.ts) | Replay a signed test webhook, retry settlement and compare grants, available credit, holds, ledger entries and usage totals. Keep unknown metrics distinct from zero. |
| Independent deployment | Build and test both processes with `dotnet build` and `dotnet test`. Run the browser flows and operator commands against .NET alone, with no Node runtime in either backend image. Test rollback on a disposable installation. |

Follow [ADR-0001](../adrs/0001-project-structure.md) for placement and
[ADR-0002](../adrs/0002-spec-driven-development.md) for review and evidence.
Record each affected criterion and its automated check in the owning spec.
Include E2E evidence for every visible flow. Review changed rules, functional
criteria and contracts before implementation.

The [local baseline](../../__to_reconciliate/adr-spec-review-2026-12-13.md#spike-0001-baseline)
covers Node only. The .NET implementation, migration rehearsal and rollback
remain pending.
