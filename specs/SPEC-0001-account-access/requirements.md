# SPEC-0001 · Account Registration and Access

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person can create a T3 account to start a private workspace and sign
in again to return to it. Each project owner decides separately whether
to share a project.

## Scope

This spec covers registration, account activation, email verification and return sign-in.
It includes personal invitations and shared invitation links. The public
demo is available without an account. The first administrator account,
password recovery, billing and project permissions are outside this scope.

## Business rules

New members need a valid invitation to create a private account (R-04).

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A member wants to invite someone to T3. | An administrator can invite a standard or premium member. A member with gifted premium access can invite a standard member. The sender shares the link privately. | A standard account cannot issue invitations. A paid subscription alone gives no invitation rights. |
| R-02 | The sender selects a personal invitation. | One person can use the link with the specified email address within 24 hours. | A different email address cannot use the invitation. |
| R-03 | The sender creates a shared link. | Each new account uses one place. The sender sets the number of places and an expiry period of 1 to 30 days. | A failed attempt to create an account leaves the place available. |
| R-04 | A person opens or accepts an invitation. | The invitation must still be valid. The sender must still have permission to invite. | An expired, revoked or fully used link cannot create an account. |
| R-05 | A person accepts a valid invitation with a name, email address and password. | T3 creates the account and opens its empty workspace. The person can sign in again with the email address and password. | Activation grants no access to the sender's projects. |
| R-06 | A member wants to verify an email address. | Require a single-use code sent to that address. Accept it for 15 minutes. | A personal invitation and an active session alone do not verify an address. Without automatic delivery an operator can send the code to that mailbox. |

### Invitation limits (R-01, R-03)

| Sender | Maximum accounts per shared link | Maximum unused places across all invitations |
| --- | ---: | ---: |
| Administrator | 100 | 1,000 |
| Gifted premium member | 10 | 20 |

Each active personal invitation counts as one unused place. A shared
link counts only its remaining places. Expired and revoked invitations
use no places.

## Functional acceptance criteria

### AC-01 · Issue an invitation (R-01)

- **Given** a member wants to invite a new person
- **When** the member opens the workspace
- **Then** an administrator can select the account type. A gifted premium
  member can offer standard access. A standard member has no invitation action.

### AC-02 · Use a personal invitation once (R-02, R-04)

- **Given** an unused personal invitation
- **When** the recipient tries another email address and then the invited address
- **Then** the first attempt fails. The second can create the account.
  Opening the same link again cannot create another account.

### AC-03 · Use a shared link (R-03, R-04)

- **Given** a link with two places
- **When** two people activate separate accounts
- **Then** each person sees an empty workspace. The sender sees two places
  used. A third person cannot use that link.

### AC-04 · Refuse an unavailable invitation (R-04)

- **Given** an invitation has expired, was revoked or came from a member
  who can no longer invite
- **When** the recipient tries to activate an account
- **Then** the recipient cannot create the account with that link.

### AC-05 · Return to a private workspace (R-05)

- **Given** the sender already owns a project
- **When** the recipient activates an account, signs out and signs in again
- **Then** the recipient can use T3 without the invitation. The sender's
  project remains private until its owner shares it.

### AC-06 · Verify the address for sharing (R-06)

- **Given** a member has activated an account and has access to its mailbox
- **When** the member enters the current code in Security
- **Then** T3 marks the address as verified. This action grants no project access.
  A canceled, replaced, expired or previously used code does not work.

## Related features

**Context** — [SPEC-0002](../SPEC-0002-private-projects/requirements.md)
describes how the owner grants access to a project.
