# SPEC-0002 · Create and share a private project

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can save a project privately, show it to a
reviewer and let a collaborator make changes. The owner controls access
to the original project.

## Scope

This spec covers manual project creation, saving, sharing, changes of
permission and removal of access. It covers copies only where they affect
access to the original. Model generation and design tools have separate rules.

## Project permissions

| Action on the original project | Owner | Editor | Viewer | Nonmember |
| --- | --- | --- | --- | --- |
| Open the project and its plans | Yes | Yes | Yes | No |
| Save changes | Yes | Yes | No | No |
| Make a separate copy | Yes | Yes | Yes | No |
| List, add, change or remove members | Yes | No | No | No |

These roles apply to one project. An administrator has no automatic access
to another person's project.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A signed-in person creates a project by name. | The creator owns a private project. It starts with a draft dwelling and building, with no model or data from the public demo. | A copy starts from the selected project. An explicit [example](../SPEC-0009-measured-home/requirements.md) selection starts with a private copy of that template. |
| R-02 | The owner shares the project by email address. | Give an existing active account the selected role. The default is viewer. Selecting a different role for the same person changes their permission. | An unknown or suspended account cannot join. Sharing cannot create a T3 account. |
| R-03 | A member works on the project. | Apply the permissions in the table. The owner or an editor must save changes explicitly. | If someone has saved a newer revision, keep that revision and offer to reload it. |
| R-04 | The owner removes a member. | Deny further access to the original project and its private plans. Keep the member's T3 account. | A copy made earlier belongs to its creator. Removing access to the original leaves the copy available. |

## Functional acceptance criteria

### AC-01 · Start a private project (R-01)

- **Given** a person has signed in
- **When** the person selects **New project** and supplies a name
- **Then** the new owner sees the dwelling and building setup.
  Other accounts cannot see the project in their list or open it by link.

### AC-02 · Share with a viewer (R-02, R-03)

- **Given** an owner has saved notes and a floor plan
- **When** the owner shares the project with an active account using the default role
- **Then** the viewer can read the notes and inspect the plan.
  The viewer cannot change the original or manage its members.

### AC-03 · Share with an unknown account (R-02)

- **Given** a person has no active T3 account
- **When** the owner tries to share the project with that person's email address
- **Then** the owner sees an error. The person gets no project access.

### AC-04 · Change a viewer to an editor (R-02, R-03)

- **Given** a viewer needs to help edit the project
- **When** the owner changes that person's role to editor
- **Then** the editor can save new notes. The owner sees the saved notes
  when the project reopens. Only the owner can change membership.

### AC-05 · Protect a newer save (R-03)

- **Given** two people opened the same revision
- **When** one saves changes and the other tries to save the older revision
- **Then** the second person sees a conflict and can load the newer revision.
  The first person's changes remain intact.

### AC-06 · Remove access to the original (R-04)

- **Given** a viewer made a separate copy with a floor plan
- **When** the owner removes that viewer
- **Then** the viewer cannot reopen the original or retrieve its plan.
  The viewer can still open the copy and its plan.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0001](../SPEC-0001-account-access/requirements.md) | R-05 | AC-01, AC-02, AC-03 | Check what a new account can see before sharing and when it can receive a project role. |
