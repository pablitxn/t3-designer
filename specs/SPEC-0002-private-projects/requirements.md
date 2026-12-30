# SPEC-0002 · Create and share a private project

**Status** — `draft`

[Implementation and tests](tasks.md)

## Purpose

A person planning a home can save a project privately, show it to a
reviewer and let a collaborator make changes. The owner controls access
to the original project.

## Scope

This spec covers manual project creation, saving, sharing, changes of
permission, archiving, restoration and permanent deletion. It covers copies
only where they affect access to the original. Model generation and design
tools have separate rules.

## Project permissions

| Action on the original project | Owner | Editor | Viewer | Nonmember |
| --- | --- | --- | --- | --- |
| Open the project and its plans | Yes | Yes | Yes | No |
| Save changes | Yes | Yes | No | No |
| Make a separate copy | Yes | If allowed | If allowed | No |
| Read planning and prices | Yes | If allowed | If allowed | No |
| Edit planning and prices | Yes | If allowed | No | No |
| List, add, change or remove members | Yes | No | No | No |
| Archive, restore or permanently delete the project | Yes | No | No | No |

These roles apply to one project. An administrator has no automatic access
to another person's project. While a project is archived, only the owner
can see its archive entry. The owner must restore it before anyone can open
the project, use its plans, make a copy or change its content or membership.

## Business rules

| ID | Condition | Required result | Exception |
| --- | --- | --- | --- |
| R-01 | A signed-in person creates a project by name. | The creator owns a private project. It starts with a draft dwelling and building, with no model or data from the public demo. | A copy starts from the selected project. An explicit [example](../SPEC-0009-measured-home/requirements.md) selection starts with a private copy of that template. |
| R-02 | The owner shares the project by email address. | Require a verified address to give or increase access. The default is viewer. The owner can reduce or remove existing rights without verification. | An unknown or suspended account cannot join. Sharing cannot create a T3 account. |
| R-03 | A member works on the project. | Apply the permissions in the table. The owner or an editor must save changes explicitly. | If someone has saved a newer revision, keep that revision and offer to reload it. |
| R-04 | The owner removes a member. | Deny further access to the original project and its private plans. Keep the member's T3 account. | A copy made earlier belongs to its creator. Removing access to the original leaves the copy available. |
| R-05 | The owner archives a project. | Hide it from everyone's active list and suspend access. Keep the saved work and member roles so the owner can restore them together. | Archived projects still count toward the owner's project limit. |
| R-06 | The owner chooses permanent deletion from the active list or the archive. | Warn that everyone will lose the design, plan and saved versions. Require the exact current name and a separate confirmation action. Delete only the selected project. | A changed project requires a fresh decision. Independent copies and original library files remain available. |
| R-07 | The owner chooses a role. | Show what the role includes. Require separate choices for planning and independent copies. A copy includes the design and attached plans. It includes planning only with permission. | Keep all earlier rights and copies. An owner can change future access to the original. |
| R-08 | A member opens a shared plan image. | Show the oriented image without embedded location or camera details. | The picture and its file name may still show personal information. Warn the sender before upload. |

## Functional acceptance criteria

### AC-01 · Start a private project (R-01)

- **Given** a person has signed in
- **When** the person selects **New project** and supplies a name
- **Then** the new owner sees the dwelling and building setup.
  Other accounts cannot see the project in their list or open it by link.

### AC-02 · Share with a viewer (R-02, R-03)

- **Given** an owner has saved notes and a floor plan
- **When** the owner shares the project with a verified active account using the default role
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

- **Given** a viewer with copy permission made a separate copy with a floor plan
- **When** the owner removes that viewer
- **Then** the viewer cannot reopen the original or retrieve its plan.
  The viewer can still open the copy and its plan.

### AC-07 · Archive and restore a shared project (R-03, R-05)

- **Given** an editor can open a shared project with a saved plan
- **When** the owner chooses **Archive project** from the project's options
- **Then** the original disappears from both active lists and its links stop working.
  The owner can open **Archived projects** in **Settings** from the account avatar.
  Restoring it brings back the plan and the editor's access. An older draft
  cannot overwrite the restored project.

### AC-08 · Confirm permanent deletion (R-06)

- **Given** the owner selects **Delete project** for an active or archived project
- **When** the name is missing or differs in case, accents or spacing
- **Then** the confirmation stays disabled. Cancelling leaves the project intact.
  After entering the exact name, the owner must select **Delete permanently**.
  If the project has changed, the owner must review it again. Successful deletion
  leaves other projects with the same name intact.

### AC-09 · Preserve earlier rights (R-02, R-07)

- **Given** an existing member has yet to verify the address
- **When** the new rules take effect
- **Then** the member keeps current access. The owner can reduce or remove it.
  The member must verify the address before the owner gives more access.

### AC-10 · Select separate permissions (R-02, R-04, R-07)

- **Given** the owner selects a verified account
- **When** the owner reviews and saves the access summary
- **Then** each optional right applies only when selected. A copy made without
  planning permission contains no budget. An earlier copy stays independent.

### AC-11 · Inspect a shared plan (R-08)

- **Given** the owner attaches a plan with camera metadata
- **When** a member opens the plan or the owner sends it for analysis
- **Then** the image keeps its orientation and detail. The file contains no
  embedded location. A failure to prepare the image stops the transfer.

## Related features

| Rule owner | Rule ID | Affected criteria here | Effect of a change |
| --- | --- | --- | --- |
| [SPEC-0001](../SPEC-0001-account-access/requirements.md) | R-05, R-06 | AC-01, AC-02, AC-03, AC-04, AC-09 | Check what a new account can see before sharing and when it can receive a project role. |
