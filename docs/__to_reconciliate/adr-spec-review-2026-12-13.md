# ADR and feature spec review · 2026-12-13

Local review on `main` at `cde5833` with pre-existing edits, including both
ADR drafts, the spec templates and web changes. The two ADRs remain drafts
by request. All eight [feature specs](../README.md#feature-specs) describe
existing product behavior and remain drafts.

The commands below record the paths used during the original review.
The [structure migration](project-structure-2026-12-13.md) moved the
test files later that day. Follow the links for their current locations.

## Business workflows

The [two-account test](../../tests/e2e/web/private-auth.browser.ts) connects
the first two workflows. The recipient signs in and sees an empty workspace.
The owner's project becomes visible only after a separate sharing action.

| Workflow | Local evidence | Coverage limit |
| --- | --- | --- |
| [SPEC-0001 · Account Registration and Access](../../specs/SPEC-0001-account-access/tasks.md) | Personal and shared invitations, issuer permissions, failed activation, return sign-in and an empty workspace. | Link delivery was simulated. No email was sent. |
| [SPEC-0002 · Create and share a private project](../../specs/SPEC-0002-private-projects/tasks.md) | Private setup, viewer and editor roles, stale saves, removal and separate ownership of copies. | A browser timing failure required one isolated rerun. |

### Test commands

Node v26.15.0, pnpm 12.15.0, local API, SQLite and desktop Chromium.
The suites use disposable accounts. The owner suite simulates generation.

```sh
env -u TEST_DATABASE_URL node --test apps/api/test/accounts-projects.test.ts apps/api/test/invitation-capacity.test.ts apps/api/test/credit-invitations.test.ts apps/api/test/project-foundations.test.ts
pnpm test:accounts
env T3_QA_WEB_PORT=43687 T3_QA_API_PORT=43688 pnpm test:owner --grep 'OWNER-(02|03|04|05|07|15) ' --project chromium-desktop
env T3_QA_WEB_PORT=43695 T3_QA_API_PORT=43696 pnpm test:owner --grep 'OWNER-(01|11|14) ' --project chromium-desktop
env T3_ADMIN_EVIDENCE_DIR=../../artifacts/qa-business-basics/admin-20261213 pnpm test:admin --grep '^(.* )?(People: validation|People: response loss|Invitations:|Share links:|Isolation:)' --project chromium-desktop
env T3_QA_RESULTS=../../artifacts/qa-business-basics/editor-20261213/browser T3_QA_REPORT=../../artifacts/qa-business-basics/editor-20261213/results.json pnpm test:shared-editor --grep 'login validation|409 from an owner edit|revocation during edit|downgrade to viewer' --project chromium-desktop
env T3_QA_RESULTS=../../artifacts/qa-business-basics/editor-recheck-20261213/browser T3_QA_REPORT=../../artifacts/qa-business-basics/editor-recheck-20261213/results.json pnpm test:shared-editor --grep '409 from an owner edit' --project chromium-desktop
```

The API command passed 23 tests including parent tests. The browser runs
covered 19 distinct cases across account (1), owner (9), admin (5) and
shared editor (4) suites. OWNER-05 and OWNER-15 also cover model acceptance
and recovery in SPEC-0005. The shared editor conflict test reached the ten-second
limit waiting for the variants selector before it attempted the save.
It passed in isolation with unchanged settings. The cause remains open.
Chromium also reported a `THREE.Clock` deprecation warning.

### Additional local checks

`node artifacts/qa-business-basics/access-check.mjs` used the
[admin fixture](../../tests/e2e/web/global-admin-fixture.ts) with billing
disabled. Chromium rejected a revoked personal invitation and a shared
link after the sender lost invitation rights. Neither opened a session.
Sharing with an unknown address and a suspended account returned 404 in
both cases. The membership list stayed empty and the account count stayed
at four. This local script is outside CI.

## Home design workflows

The six additional drafts follow one design from the floor plans to a
walkthrough. The results describe local behavior on 2026-12-13. A checked
task records an observation about the current product. Approval of a
business rule or contract still requires review.

| Workflow | Automated evidence | Coverage limit |
| --- | --- | --- |
| [SPEC-0003 · Dwelling and floors](../../specs/SPEC-0003-dwelling-floors/tasks.md) | Floor numbers, measurements, plan assignments and upload limits. | Removing an assignment does not test deletion of the stored file. |
| [SPEC-0004 · Building and surroundings](../../specs/SPEC-0004-building-context/tasks.md) | Location, portal suggestions, source details and URL validation. | No live property records were requested. |
| [SPEC-0005 · Model review](../../specs/SPEC-0005-model-review/tasks.md) | Questions, corrections, approval, conflicts, floor availability and recovery. | The proposals were simulated. The tests do not measure reconstruction accuracy. |
| [SPEC-0006 · Variants and layouts](../../specs/SPEC-0006-variants-layouts/tasks.md) | Divider scope, lighting, active choices after reload and viewer access. | Separate tests check the lighting and furniture changes. |
| [SPEC-0007 · Furniture placement](../../specs/SPEC-0007-furniture-placement/tasks.md) | Pinned models, fixed objects, rejected moves, undo and redo. | The placement test checks the reference point. It does not measure full clearance. |
| [SPEC-0008 · Walkthrough](../../specs/SPEC-0008-walkthrough/tasks.md) | A draft on return, a viewer preview, door collisions, reset and fallback. | Three cases used software WebGL. The owner draft test used the fallback. |

### Repository checks for home design

The four Node commands passed 219 tests including parent tests
(105, 5, 99 and 10). Desktop Chromium passed 35 cases without the
`@webgl` tag, one owner case and three rendered walkthrough cases.
The [owner suite](../../tests/e2e/web/owner-qa.spec.ts) used a local API,
SQLite and a test generator. Other browser suites used local scenes or
simulated API responses. The earlier owner checks for upload, input,
approval and recovery (OWNER-02, 05, 14 and 15) are counted above only.

```sh
env -u TEST_DATABASE_URL node --test apps/api/test/project-foundations.test.ts apps/api/test/foundation-projects.test.ts apps/api/test/foundation-scenes.test.ts apps/api/test/foundation-agent.test.ts apps/api/test/foundation-agent-model.test.ts apps/api/test/foundation-geodata.test.ts packages/scene-schema/tests/foundations.test.ts packages/scene-schema/tests/foundation-agent.test.ts
node --test packages/scene-schema/tests/property-sources.test.ts
node --test apps/web/test/editor-model.test.ts apps/web/test/editor-circulation.test.ts apps/web/test/project-scene.test.ts apps/web/test/demo-layout.test.ts packages/scene-schema/tests/mobility.test.ts apps/web/test/walkthrough-*.test.ts
node --test apps/web/test/customization-model.test.ts
env T3_E2E_PORT=43701 T3_VITE_CACHE_DIR=../../artifacts/qa-business-basics/specs-3-8-vite pnpm --filter @t3-designer/web exec playwright test e2e/project-foundations.spec.ts e2e/official-research.spec.ts e2e/foundation-agent.spec.ts e2e/foundation-registration-status.spec.ts e2e/editor.spec.ts e2e/demo-layout.spec.ts e2e/walkthrough.spec.ts --grep-invert @webgl --workers=1
env T3_QA_WEB_PORT=43702 T3_QA_API_PORT=43703 pnpm test:owner --grep 'OWNER-10 ' --project chromium-desktop
env T3_E2E_PORT=43704 T3_VITE_CACHE_DIR=../../artifacts/qa-business-basics/walkthrough-vite pnpm --filter @t3-designer/web exec playwright test e2e/walkthrough.spec.ts --grep 'E operates a nearby door|room navigation respects closed doors|previewing a viewer layout' --workers=1
```

Chromium reported a `THREE.Clock` deprecation warning. The checks did
not cover a physical phone, hardware GPU performance or a live generator.

### Additional browser checks for home design

Six local Playwright cases passed in desktop Chromium with WebGL disabled.
They use the [project fixture](../../tests/e2e/web/foundation-agent-fixture.ts)
and simulated API responses. The script is in an ignored directory outside CI.

```sh
pnpm --filter @t3-designer/web exec playwright test --config ../../artifacts/qa-business-basics/home-design/playwright.config.ts
```

| Criteria | Setup and observed result |
| --- | --- |
| SPEC-0003 AC-01, AC-03 | Save floor 2 with elevation 5.4 m, ceiling height 2.6 m and a note. Reload. The two preview URLs matched their respective floors. The upper floor retained the measurements and note. Floor 0 kept both measurements empty. |
| SPEC-0004 AC-03 | Add an official source. After reload, its title, HTTPS link, type and date matched the saved values. |
| SPEC-0005 AC-06 | Increase the proposed building height by 1 m and accept it. Both scenes used the new height. The active floor stayed selected. The two fridges remained at 2 m and 3 m on the X axis. |
| SPEC-0006 AC-01 | Make two layouts before copying the variant. Only the two layouts in the copy showed the added divider. |
| SPEC-0007 AC-02 | Switch from the movable fridge to the fixed toilet. The position, rotation, duplication and removal controls were disabled. |
| SPEC-0007 AC-03 | Move the table from X = 5 m to X = 4 m inside a stair opening. The editor showed an alert, restored 5 m and sent no write. |

The first checks timed out locating the floor selector and the restored
notes field by label. The local script now selects both controls by role
and accessible name. All six cases passed together after this correction.

### Differences to review

The [form](../../apps/web/src/private/ProjectFoundations.tsx) allows 20
building sources, 200 characters per source title and 4,000 characters
per floor or building note. The [schema](../../packages/scene-schema/src/foundations.ts)
allows 50, 250 and 20,000 respectively. The form also uses narrower
measurement ranges. No limit changed in this review.

## Architecture workbench

| Record | Evidence | Work left |
| --- | --- | --- |
| [ADR-0001](../workbench/adrs/0001-project-structure.md) | At the first review, two API modules used geometry source paths. The subsequent local migration moved tests and verified the API image. | Define the .NET service boundaries before introducing the first service. |
| [ADR-0002](../workbench/adrs/0002-spec-driven-development.md) | The eight drafts exercise dependencies, review and evidence rules. Spec Workbench guides local authoring and review. | Align ADR filenames for new records. Build the issue templates. Test updates to the same sub-issue. |

### Spec Workbench

On 2026-12-13, a fresh Codex CLI 0.177.3 app server with an isolated home
returned one enabled repository skill named
[spec-workbench](../../.agents/skills/spec-workbench/SKILL.md) through
`skills/list` with zero discovery errors. Skill Creator's
`quick_validate.py .agents/skills/spec-workbench` passed using locally
cached PyYAML 6.0.3. Separate checks parsed the
[interface](../../.agents/skills/spec-workbench/agents/openai.yaml),
resolved the four skill links and compared both files with the trial copies.

Three independent exercises used the skill path explicitly and a temporary
copy of the catalog, templates, draft ADR and specs. The cases below are
test inputs. They do not change product policy.

| Request | Observed behavior |
| --- | --- |
| Discuss a project link for someone without an account. | The response distinguished registration from project access. It asked one question about whether the recipient could view the project before registration. It left the files unchanged. |
| Change the personal invitation lifetime to 48 hours in a draft. Keep shared links unchanged. | The edit reused SPEC-0001 without another question. It updated the deadline, affected criteria and planned checks in the two files. It separated earlier results from pending checks. |
| Draft account recovery with a privately delivered link. | The exercise identified recovery as outside SPEC-0001. It added a draft pair and an index entry in the copy, linked the sign-in rule and left the planned checks open. |

The eight repository spec pairs matched the originals after the exercises.
The tests did not allocate a new repository ID. Discovery in a new process
does not establish automatic selection in an existing session. These checks
did not exercise GitHub updates or rerun application tests.

## Earlier experiment on cancellation and credit refunds

The initial local examples had no published IDs. This section retains the
evidence outside the numbered catalog. The requested follow-up is to update
both workshop balances and the sidebar automatically after settlement,
without adding a visible refund state. The change remains unimplemented.

### Repository tests

```sh
env -u TEST_DATABASE_URL node --test apps/api/test/credits.test.ts apps/api/test/foundation-agent.test.ts apps/api/test/usage.test.ts
env T3_QA_WEB_PORT=43687 T3_QA_API_PORT=43688 pnpm test:owner --grep OWNER-06 --project chromium-desktop
```

The Node run passed 42 tests, including parent tests, with no skips.
The initial sandbox run blocked two loopback listeners with `EPERM`.
The complete rerun with loopback access passed. [OWNER-06](../../tests/e2e/web/owner-qa.spec.ts)
passed on desktop Chromium. It checks the balance through the API and the
cancelled run after a reload. It does not check all three displayed balances.

### Local experiments

These are separate from the repository suites. The following steps describe
the inputs and assertions of the local test scripts. The scripts use the
ignored `artifacts/adr-0002-review/` directory and do not run in CI.

```sh
node artifacts/adr-0002-review/credit-probe.mjs
node artifacts/adr-0002-review/ledger.mjs
pnpm --filter @t3-designer/web exec playwright test --config ../../artifacts/adr-0002-review/playwright.config.ts
```

The delayed case asserts the observed discrepancy to reproduce it. A pass
in that experiment means the defect is present. A regression test must
require the correct balance in all three views.

### Mixed reservation

1. Give the owner 20 trial credits and 30 credits with no expiry.
2. Start a dwelling run with a test generator. Hold the worker until released.
3. Advance the clock to the trial expiry. Cancel as an editor.
4. Check the run and reservation before the worker exits. The run was
   `cancelled` with 50 credits still reserved. A second cancellation returned 409.
5. Release the worker. The reservation changed to `refunded` and the owner
   had 30 available. The editor received no refund. No version was created.
6. Repeat the refund request. One refund entry remained. Usage still showed 30.

### Refund cases

In four separate in-memory SQLite accounts, reserve 50 credits for an
apartment. Request the same refund twice. Check the remaining hold, ledger
entry and Usage total. Replay each account summary and usage report in
Chromium. Open the credits page, check the balance and single refund row,
then navigate to Usage and compare the operation with the total.

| Grants at settlement | Hold | Refund entries | Returned and displayed |
| --- | --- | --- | --- |
| 50 valid | 0 | 1 | 50 |
| 20 expired and 30 valid | 0 | 1 | 30 |
| 50 expired | 0 | 1 | 0 |
| 50 revoked | 0 | 1 | 0 |

All four cases passed. The browser used responses from the isolated services.
Authentication and HTTP transport were simulated in these checks.

### Delayed settlement

Use the [foundation fixture](../../tests/e2e/web/foundation-agent-fixture.ts)
with one active dwelling run. Start with zero available and 50 reserved.
Check the initial balance in the building workshop. The active dwelling
workshop hides its balance until the run ends.

| Order of events in Chromium | Observed result |
| --- | --- |
| The credit reads after cancellation already return 30. | Both workshops show 30. |
| The credit reads return zero. The server fixture then makes 30 available. | No new credit request in five seconds. The sidebar updates to 30 on its periodic refresh. Both workshops still show zero. Refreshing each workshop manually displays 30. |
| A viewer opens an active run. | The run is visible. The cancel button is absent. |

The second case reproduces the stale balance. The [existing delayed response test](../../tests/e2e/web/foundation-agent-credits.spec.ts)
delays a response that already contains the new balance after failure.
Here, the response succeeds before the balance changes. The worker and
browser experiments isolate the two stages. They do not measure production
frequency or prove a lost credit.

## Document checks and limits

- The SPEC-0001 naming review used open registration as a hypothetical
  policy change. The new name still describes the same goal. Project
  sharing stays in SPEC-0002. The invitation requirement moved from scope
  to business rules. The five numbered rules and all acceptance criteria
  are unchanged. This documentation pass did not rerun product tests.
- `node --test scripts/test/documentation.test.ts` passed. It scans the root
  README and `docs/`. It skips links inside `specs/` and heading fragments.
- A local YAML check verified both ADR IDs, draft status, dates and empty
  decider lists. `python3 artifacts/qa-business-basics/check_docs.py` checked
  266 local links in 22 documents, draft status in each pair and index row,
  18 dependencies, 29 rules, 39 functional criteria, 39 tasks and 39
  technical criteria. Removing
  SPEC-0001 R-05 in memory exposed its dependency in SPEC-0002. Its affected
  criteria are AC-01, AC-02 and AC-03. These checks cover references only.
- `git diff --check -- docs/README.md docs/workbench`, `pnpm audit:english`
  and `pnpm audit:public` passed. At the time of this review the English
  check searched selected phrases in tracked files. The templates and new files received a separate review
  for English meaning, identifiers and whitespace. No ambiguous language
  exceptions surfaced. These checks do not certify ASD-STE100 compliance.
  The public audit checks configured patterns and excludes ignored artifacts.
  Its first run flagged the relative test directory named `home` in this
  report as a personal path. We renamed that directory to `home-design`
  and kept the audit rules unchanged.

No product changes, live provider calls, PostgreSQL checks, remote issue
updates, PR prose review, publication or deployment. The checks cover the
local worktree.

## Repository cleanup follow-up

The commands and artifact paths above record the original review. Its local
captures and temporary test harnesses were discarded during checkout cleanup.

- `TURBO_FORCE=true pnpm check`, `pnpm audit:english` and `git diff --check`
  passed. The uncached run used local loopback access for API test servers.
  The restricted run returned `EPERM` when those servers tried to bind.
  The English audit scans selected phrases. Reviewers assess meaning and
  exceptions.
- A local path check verified all eight renamed spec pairs and 56 links to
  them. The file comparison matched the preceding revision after updating
  cross-spec paths.
- A temporary directory exercised fresh Compose setup, migration of an existing
  environment file and repeated setup. The resolved Compose configuration
  matched before and after the migration, including both named volumes.
  `docker compose --env-file docker/.env config --quiet` passed and `ps`
  reported the existing local web, API and database containers healthy. The
  checks used the running containers and did not rebuild the local images.

## SPIKE-0001 baseline

The [backend migration investigation](../workbench/spikes/SPIKE-0001-dotnet-migration.md)
uses Node v26.15.0 at `9740ec4` as its starting point. The following
checks ran on 2026-12-13 with disposable data.

| Command | Result | Limits |
| --- | --- | --- |
| `env -u TEST_DATABASE_URL pnpm --filter @t3-designer/api test` | 361 passed, 0 skipped. | Current Node unit and integration suites. Database tests used SQLite. Provider failures and restarts used fixtures. |
| `env -u TEST_DATABASE_URL pnpm test:accounts` | One Chromium journey passed. | The test starts Node and its account CLI. It checks activation, login, persistence, sharing and revocation. |

Two preliminary runs failed to bind the local HTTP server with `EPERM`.
With loopback available, the account and project foundation suites passed
16 tests and the project generation suite passed 13. Both counts are
included in the full API run.

A separate in-memory SQLite probe called `projects.list` directly. The owner
saw a new project in `setup` and an existing scene in `ready`. A nonmember
and an unrelated administrator saw neither. The recipient saw the original
as a viewer, made a copy, then saw the original as an editor. Revocation
left only the owned copy. The probe checked the nine summary fields and
descending update times. It bypassed HTTP and changed the membership row
between reads. It is an exploratory observation, outside the test counts.

### Worker downtime comparison

An exploratory `node --input-type=module` probe ran eight cases in memory.
Each used a fresh standard account with 100 valid credits, a 50-credit
apartment request and the same request key for retries within the case.
It used [ProjectGenerations](../../apps/api/src/project-generations.ts),
the [credit service](../../apps/api/src/credits.ts), SQLite and a deterministic
one-room generator. It suppressed `kick()` to pause dispatch. The probe
simulated refusal by skipping creation for an unknown key while paused.
It replayed known requests through the actual creation method.

| Case | Accept while paused | Decline new work while paused |
| --- | --- | --- |
| Submit twice with the same key, then cancel if queued | One job and one hold. Cancellation returned 50 once. | No job, reservation or refund. |
| Resume dispatch, resubmit only if declined | One project and one charge, without resubmission. | One project and one charge after resubmission. |
| Lose the response to a request accepted before the pause, then retry | Same job ID, one generation and one charge. | Same job ID, one generation and one charge. |
| Call Node startup recovery twice instead of resuming | The queued job failed. One refund, no generation. | No job or credit operation. |

All eight cases matched those counts and ended with no outstanding hold.
No actual process stopped in this probe. The [existing restart test](../../tests/integration/api/project-generations.test.ts)
also reopens a file-backed queue and checks refunds for unpublished jobs.
The comparison excludes HTTP availability detection, a live provider,
expired grants and the browser. The .NET implementation, separate processes,
PostgreSQL migration and rollback remain untested.

### Spike document checks

- `node --test tests/integration/scripts/documentation.test.ts tests/integration/scripts/workspace.test.ts`
  passed both checks. A local YAML check confirmed the three distinct
  workbench IDs, dates and draft states. The supplementary link and
  dependency check above passed for the eight spec pairs.
- `pnpm audit:english --base cde5833`, `pnpm audit:public` and
  `git diff --check` passed. The audits search configured patterns.
  Manual review covered the English prose, preserved API names, file
  names and fixture data. No ambiguous language exceptions surfaced.
  Remote PR text, GitHub issue synchronization and deployment were outside
  this review.
