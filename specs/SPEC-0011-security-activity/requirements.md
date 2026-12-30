# SPEC-0011 · Review security activity

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

An administrator needs to check who changed access, when the change
occurred and whether it succeeded. A member must be able to keep project
content private during that review.

## Scope

This feature covers recent confirmation of an administrator's identity,
the activity list and the information that the list can show. It includes
notices about hosted generation limits. It excludes external monitoring,
billing decisions and sign-in with a second factor or a passkey.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | An administrator changes an account, grants credits, changes a tier, revokes sessions or manages invitations. | Require a sign-in or password confirmation in this session within the last 15 minutes. | A member can review their settings without this confirmation. A successful confirmation does not repeat the requested action. |
| R-02 | T3 processes a security action. | Record the action, result and UTC time. Use account and project IDs when available. Record the role and separate permissions for a new grant. | Exclude addresses, credentials, links, messages, file names and project content. An operator or unknown visitor can have no account ID. |
| R-03 | An administrator opens Security. | Show the last 90 days of events, newest first. Permit a filter by result and navigation to earlier events. | Other accounts cannot see this list. Access to the list gives no access to another person's project. |
| R-04 | Estimated usage reaches 80 percent of an account or installation limit, or the next hosted request exceeds a limit. | Record a warning or refusal. Refuse an over-limit request before sending it. Show the account's estimates in Usage. | Only an administrator can see the installation total. Show a monetary estimate only when all rates and limits are available. |

## Functional acceptance criteria

### AC-01 · Confirm and retry a change (R-01, R-02)

- **Given** an administrator signed in more than 15 minutes ago
- **When** the administrator requests an invitation and confirms the password
- **Then** the email address remains in the form. T3 creates the invitation
  only when the administrator requests it again. A different session still
  needs confirmation. An incorrect password makes no change.

### AC-02 · Inspect a change of access (R-02, R-03)

- **Given** a project owner has changed a member's rights
- **When** an administrator opens the event
- **Then** the administrator can identify the action and accounts without
  seeing the plan or the member's email. The administrator cannot open the
  project through the list.

### AC-03 · Review denied actions (R-02, R-03)

- **Given** the list contains different results and dates
- **When** an administrator selects denied actions and opens an earlier page
- **Then** the list keeps the filter and shows no duplicate or expired entry.
  A standard or premium member cannot open the list.

### AC-04 · Check generation limits (R-04)

- **Given** a member has a hosted generation request in progress
- **When** a second request exceeds the available allowance
- **Then** T3 refuses the second request before inference. The member sees
  only their own usage. An administrator can identify the affected scope.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0001](../SPEC-0001-account-access/requirements.md) | R-01, R-05, R-06 | AC-01, AC-03 | Check invitations, account identity and recorded mailbox confirmation. |
| [SPEC-0002](../SPEC-0002-private-projects/requirements.md) | R-02, R-04, R-07 | AC-02, AC-03 | Check the recorded role, separate permissions, denial and removal. |
