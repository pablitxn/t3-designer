# SPEC-0001 · Account Registration and Access · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [invitation screen](../../apps/web/src/private/AccountHub.tsx) creates
a link for the sender to share. T3 does not send an email.
The [account form](../../apps/web/src/private/PrivateApp.tsx) reads the link,
removes the token from the address bar and checks the invitation.
The [account service](../../apps/api/src/accounts.ts) checks it again at
activation. It creates the account and records the use in one transaction.
The [capacity test](../../tests/integration/api/invitation-capacity.test.ts) checks
that a personal invitation and a shared link cannot both take the last place.

## Design and execution

This plan checks existing behavior. Use separate browser sessions for the
sender and recipient. Start with a project that belongs to the sender.
Check the recipient's project list before testing
[explicit sharing](../SPEC-0002-private-projects/tasks.md).

## Tasks

- [x] **T-01** · Check who can issue each invitation type. (AC-01)
- [x] **T-02** · Try a different email address before using a personal invitation. (AC-02)
- [x] **T-03** · Use the last place on a shared link. (AC-03)
- [x] **T-04** · Check rejection of unavailable invitations. (AC-04)
- [x] **T-05** · Reopen the private workspace after signing out. (AC-05)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Request invitations as an administrator, gifted premium member and standard member. | Only an administrator can offer premium access. A standard member receives 403 for both invitation types. |
| TC-02 | AC-02 | Try the wrong email, then submit two valid requests for one personal link. | The wrong email fails. Exactly one account is created. The link cannot be used again. |
| TC-03 | AC-03 | Try an existing email, then submit competing requests for the last place. | The duplicate consumes no place. Exactly one new account uses the last place. |
| TC-04 | AC-04 | Test expiry, revocation and loss of the sender's permission. | Activation fails in each case. The recipient cannot start a session with the invitation. |
| TC-05 | AC-05 | Activate the account, sign out and sign in. Try the sender's project URL before sharing. | The user can reach the workspace. The project is absent from the list and the URL does not open it. |

## Verification

The [test commands and results](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#business-workflows)
use local SQLite, disposable accounts and desktop Chromium.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Invitation rights](../../tests/integration/api/credit-invitations.test.ts) and [admin UI](../../tests/e2e/web/global-admin.browser.ts), personal invitations and invitation limits | Passed for all three account types. |
| AC-02, TC-02 | [Personal invitations](../../tests/integration/api/accounts-projects.test.ts) and [OWNER-01](../../tests/e2e/web/owner-qa.spec.ts) | Passed for a wrong email, a valid retry, concurrent activation and reuse. |
| AC-03, TC-03 | [Last place](../../tests/integration/api/credit-invitations.test.ts) and [Share links](../../tests/e2e/web/global-admin.browser.ts) | Passed. Two independent accounts used a two-place link. The third visitor saw an error. |
| AC-04, TC-04 | [Invalid links](../../tests/integration/api/credit-invitations.test.ts), [expiry](../../tests/e2e/web/global-admin.browser.ts) and [local checks](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#additional-local-checks) | Passed. The browser checks for revocation and loss of permission are local only. |
| AC-05, TC-05 | [OWNER-01](../../tests/e2e/web/owner-qa.spec.ts) and [two separate accounts](../../tests/e2e/web/private-auth.browser.ts) | Passed for return sign-in and project isolation before sharing. |
