# SPEC-0011 · Review security activity · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

On 2026-12-29 the requester asked for a single activity log and deferred
administrator MFA and passkeys. The requester chose to preserve existing
access. See [project permissions](../SPEC-0002-private-projects/requirements.md)
for the scope of new and extended grants.

The [account service](../../apps/api/src/accounts.ts) uses Better Auth sessions.
The [security event service](../../apps/api/src/security-events.ts) uses the
same database as accounts and memberships. The [inference budget](../../apps/api/src/inference-budget.ts)
uses the local usage database.

## Design and execution

Check the current account and session before administrative writes.
Commit each account or membership change with its event when they share a
transaction. Record a denial after the transaction ends. Keep an independent
reporting path for completed authentication, local files and budget notices.
Report storage failure without logging the rejected input.

The [security panel](../../apps/web/src/private/SecuritySettings.tsx) uses a
cursor with a time and an ID. Check the current administrator role on each
page. Limit each result to 40 entries. Apply retention at read time and
remove expired rows on startup and during hourly maintenance.

## Tasks

- [x] **T-01** · Require recent proof in the same session and an explicit retry. (AC-01)
- [x] **T-02** · Record typed results for identity, membership and account changes. (AC-01, AC-02)
- [x] **T-03** · Filter the list, page through results and expire old records. (AC-02, AC-03)
- [x] **T-04** · Reserve each hosted turn and deduplicate daily warnings by scope. (AC-04)
- [ ] **T-05** · Review administrator MFA, passkeys, enrollment and recovery separately. The requester deferred this work. (AC-01)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Age two sessions. Fail and then pass the password check in one. | An old session gets 428. Only the confirmed session can retry. A password reset invalidates both. |
| TC-02 | AC-02 | Record changes with synthetic private data and inspect the persisted rows. | The rows include IDs and fixed action names. They contain no email, tokens, credit notes or property data. |
| TC-03 | AC-03 | Test cursor boundaries, expiry and a nonadministrator request. | No repeated event. An invalid cursor returns 400. A signed-in nonadministrator gets 403. |
| TC-04 | AC-04 | Simulate requests with and without rates. Restart with an unknown measurement. | Held requests count until measured or until the next UTC day. A refused turn does not call the provider. |

## Verification

Run the [account tests](../../tests/integration/api/accounts-projects.test.ts)
with disposable SQLite and PostgreSQL databases. Run the
[budget tests](../../tests/integration/api/inference-budget.test.ts)
with a simulated provider. Use `pnpm test:accounts` to exercise the browser
with an owner and a recipient. See the [security guide](../../docs/security.md)
for deployment checks. No external monitoring or billing service is required
for the local tests.
