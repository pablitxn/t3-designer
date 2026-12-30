# SPEC-0002 · Create and share a private project · Implementation

**Status** — `draft`

[Functional requirements](requirements.md)

## Technical context

The [project list](../../apps/web/src/private/Projects.tsx) creates a
project by name. The [project service](../../apps/api/src/projects.ts)
stores the owner and each member's role. The [editor](../../apps/web/src/private/ProjectEditor.tsx)
shows the actions available to that role. The service checks each request.
The [account service](../../apps/api/src/accounts.ts) handles sign-in.

## Design and execution

Check the existing flow with two accounts. Create the project before the
second person accepts an [invitation](../SPEC-0001-account-access/requirements.md).
Check access before sharing, after each role change and after removal.
Keep the original project and a viewer's copy open under separate IDs.
Check both the controls on screen and the saved data.

The [sharing form](../../apps/web/src/private/Sharing.tsx) starts with
both optional rights off. When editing a member it shows the saved choices.
The [migration](../../apps/api/src/app-database.ts) gives both rights to
members who joined before the change. It runs once per column. Serialize
grants, revocation, copies and saves for the same project. Keep plan
images available through the project route after metadata removal.

## Tasks

- [x] **T-01** · Create a private project and reopen it after saving. (AC-01)
- [x] **T-02** · Share with a verified active account using the default role. (AC-02)
- [x] **T-03** · Try to share with an unknown email address. (AC-03)
- [x] **T-04** · Change the viewer to an editor and check the saved notes. (AC-04)
- [x] **T-05** · Try to replace a newer save with an older revision. (AC-05)
- [x] **T-06** · Check the original and the copy after access ends. (AC-06)
- [x] **T-07** · Migrate existing projects, restrict access to active projects and expose the owner's archive in account settings. (AC-07)
- [x] **T-08** · Require the project name and revision on deletion, remove its grants and clean up its project history. (AC-08)
- [x] **T-09** · Preserve earlier grants, check mailbox proof and separate planning from copy rights. (AC-09, AC-10)
- [x] **T-10** · Re-encode plan images and test old and new uploads. (AC-11)

## Technical acceptance criteria

| ID | Functional criterion | Technical condition | Expected result |
| --- | --- | --- | --- |
| TC-01 | AC-01 | Create a project with a name. Read it as its owner and as a nonmember. | Creation returns 201, revision 1, stage `setup` and a null scene. The nonmember cannot list it and gets 404 on a direct read. |
| TC-02 | AC-02 | Share with the default role. Open the plan and attempt a save as the viewer. | The plan opens. The save control is absent. The service rejects a write with 403. |
| TC-03 | AC-03 | Submit an unknown email in the sharing form. | The owner sees an error. The service creates no membership. |
| TC-04 | AC-04 | Set the same member's role to `editor`. Save notes and try to change a role as that editor. | The notes persist. The membership request returns 403. |
| TC-05 | AC-05 | Submit two different edits with the same revision. | The first save advances the revision once. The second returns 409. Reload shows the first edit. |
| TC-06 | AC-06 | Duplicate as a viewer with copy permission. Remove the viewer from the original. | The original and its plan return 404. The copy has a different owner and its plan returns 200. |
| TC-07 | AC-07 | Archive and restore a shared project using the current revision. Check the directory, direct reads and writes in each role. | Only the owner sees the archive entry. Both transitions advance the revision. The restored plan and permissions match the saved state. An earlier save returns 409. |
| TC-08 | AC-08 | Submit a missing or incorrect name, a stale revision and a valid confirmation. Repeat from the archive and try as a non-owner. | Only an exact match from the owner on the current revision removes that ID. Memberships and checkpoints disappear with the project. Local cleanup can retry without affecting copies. |
| TC-09 | AC-09 | Migrate twice. Add an unverified account, lower its existing role and try increasing its rights. | Earlier rights survive once. A reduction persists. A new or broader grant returns 422 until verification. |
| TC-10 | AC-10 | Test all combinations of copy and budget permissions. | No copy permission returns 403. A permitted copy omits planning unless the source grant includes it. |
| TC-11 | AC-11 | Fetch new images and legacy derivatives. Test decoding failure. | Authorized reads return oriented pixels without EXIF, GPS, XMP or IPTC. Failed normalization never returns the source bytes. |

## Verification

See the [commands, results and limits](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#business-workflows).
The browser tests use the local API, SQLite and desktop Chromium.

| Criteria | Automated checks | Result on 2026-12-13 |
| --- | --- | --- |
| AC-01, TC-01 | [Blank project](../../tests/integration/api/project-foundations.test.ts), [account isolation](../../tests/integration/api/accounts-projects.test.ts) and [OWNER-02](../../tests/e2e/web/owner-qa.spec.ts) | Passed. A new project had no scene. Reload retained the saved data. |
| AC-02, TC-02 | [Two-account workflow](../../tests/e2e/web/private-auth.browser.ts) and [OWNER-07](../../tests/e2e/web/owner-qa.spec.ts) | Passed. The viewer could inspect the shared plan and could not save. |
| AC-03, TC-03 | [OWNER-07](../../tests/e2e/web/owner-qa.spec.ts) and [local checks](../../docs/__to_reconciliate/adr-spec-review-2026-12-13.md#additional-local-checks) | Passed for an unknown email and a suspended account. The membership list check is local only. |
| AC-04, TC-04 | [Viewer and editor grants](../../tests/integration/api/accounts-projects.test.ts), [OWNER-07](../../tests/e2e/web/owner-qa.spec.ts) and [editor permissions](../../tests/e2e/web/shared-editor.spec.ts) | Passed. The editor could save content. Only the owner could change access. |
| AC-05, TC-05 | [Revision check](../../tests/integration/api/accounts-projects.test.ts), [OWNER-03](../../tests/e2e/web/owner-qa.spec.ts) and [shared editor conflict](../../tests/e2e/web/shared-editor.spec.ts) | Reload recovered the newer notes. The shared editor test passed on an isolated rerun after a timeout during setup. |
| AC-06, TC-06 | [Copy ownership](../../tests/integration/api/accounts-projects.test.ts) and [OWNER-14](../../tests/e2e/web/owner-qa.spec.ts) | Passed. The viewer kept the copy and lost access to the original plan. |

### Archive and deletion checks

- AC-07 and TC-07 use [account and project tests](../../tests/integration/api/accounts-projects.test.ts)
  for SQLite and PostgreSQL, [generation history](../../tests/integration/api/project-generations.test.ts)
  for active project links and the [real browser flow](../../tests/e2e/web/private-auth.browser.ts)
  for plan access before and after restoration.
- AC-08 and TC-08 use the same service checks plus [browser controls](../../tests/e2e/web/project-management.spec.ts),
  [asset grants](../../tests/integration/api/access-boundary.test.ts) and
  [modeling history and credit settlement](../../tests/integration/api/foundation-agent.test.ts).
  The browser controls use simulated responses to exercise keyboard dismissal,
  concurrent changes and confirmation within the settings dialog.

On 2026-12-26 the service checks passed locally with disposable data,
including an upgrade from a database without the archive column.
`pnpm test:accounts` passed against the local API and SQLite. The twelve
cases in `project-management.spec.ts` passed in Chromium, including the
320 px and 893 px layouts, mouse, keyboard and touch access to the menu,
archive links and signing back in after a session expires.
These checks cover local behavior. Production deployment remains unverified.

### Security regression checks

The requester confirmed the migration policy on 2026-12-29. Preserve current
access. Apply the new rules to new grants and increases in access. See the
[account and project suite](../../tests/integration/api/accounts-projects.test.ts)
for SQLite and PostgreSQL coverage. Run `pnpm test:accounts` with disposable
accounts for browser coverage. The [rollout guide](../../docs/security.md)
describes the operational limits and the remaining work.
