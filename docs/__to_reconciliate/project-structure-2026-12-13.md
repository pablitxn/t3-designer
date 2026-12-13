# Project structure review · 2026-12-13

This local check of [ADR-0001](../workbench/adrs/0001-project-structure.md)
started on `main` at `cde5833` with existing changes to the site, tests,
assets and documentation. Both ADRs remain drafts. No code was released.

## Migration scope

The [scene model](../../packages/scene-model/package.json) exports solar
calculations, solar snapshots and scene assembly. The API and web app
use those exports and the geometry package. The historical solar source
label stays in the serialized snapshots to preserve the file contract.

The [test layout](../../tests/README.md) replaces the old owner-local
test directories. The move covered 179 files including fixtures, benchmarks,
14 locally modified files and two untracked tests. A comparison against
the initial working copies checked each destination after rebasing imports,
file URLs and Python module paths.
Two files then received further edits. The documentation test now
checks the spec pairs and the test and service guides. The browser
helper opens collapsed solar controls when the energy study is restored.

The retired OpenSpec pilot contained 14 tracked files. Its generated
skills, target marker, configuration and two empty placeholders were removed.
The eight T3 spec pairs remain in place. Historical results retain the commands
used at the time. Current links and reproduction instructions use the new paths.
Private infrastructure, local data and design assets were outside this change.

## Verification

The project uses Node 26.15.0 and pnpm 12.15.0 for these local checks.
The filtered production installation runs in the pinned Node 24 API image.

- `pnpm install --frozen-lockfile --ignore-scripts` passed. Offline metadata
  was incomplete. A registry check verified 329 entries. The lockfile uses
  existing package versions and adds the new workspace links.
- The [API image](../../Dockerfile.api) built locally for `linux/amd64`.
  The [runtime smoke test](../../scripts/ci/smoke-api-runtime.mjs) passed
  with external networking disabled. It checked the absence of the web
  application, UID 1000, SQLite, startup and anonymous access. Blender
  5.2.3 rendered and validated the three sample recipes.
- Five serialized comparisons matched before and after the extraction.
  Cases covered a generated scene, a three-floor project, a solar update,
  a building replacement across time zones and both occurrences of a repeated
  Paris civil time. `pnpm scene:verify` matched all five stored snapshots.

### Test selection

The initial Turbo invocation detected the new package before installation.
Node ran the original files directly to capture the baseline. After the
move, `env -u TEST_DATABASE_URL pnpm exec turbo run test --force` ran the
same 686 app and package cases. An independent comparison checked the names
and counts, including nested tests. The two Python discovery commands
matched all 35 original Blender tests. Each of the 108 Node test files
matched one script.

The first script run passed 38 of 39 tests. The large Blender fixture in
the history audit exceeded its decoding bound. It passed alone before the
move and in the full script suite after the move. No timeout or validation
limit changed. The new [workspace check](../../tests/integration/scripts/workspace.test.ts)
brings the script suite to 40 passing tests. It checks declared dependencies
and public imports in app and package sources. Computed module paths are
outside the static check.

The local walkthrough evaluation ran with `node tests/evals/web/benchmark-walkthrough.ts`.
It checked reachable destinations on both sample scenes.
`node tests/evals/web/navigation.bench.mjs apps/web/dist 1 fallback` also
completed one browser sample. These checks verify the entry points only.

## Browser discovery

An isolated helper ran Playwright with `--list --reporter=json` for the
nine configurations and 21 combinations of filters and environment settings.
It compared configuration, project, filename, nested titles, case name
and multiplicity. After correcting extensionless helper imports, all
1,844 entries matched. The count includes overlapping configurations.

| CI invocation | Cases listed before and after |
| --- | ---: |
| Fast | 139 |
| Analytics | 31 |
| Demo | 3 |
| Anonymous | 60 |
| Anonymous WebGL | 36 |
| Admin | 42 |
| Owner | 54 |
| Owner WebGL | 3 |
| Shared editor on Chromium | 51 |
| Viewer | 66 |
| Total | 485 |

These are discovery counts. They include skipped cases. The Playwright
configurations retain their reporter paths and project filters. The
[GitHub](../../.github/workflows/ci.yml) and [GitLab](../../.gitlab-ci.yml)
jobs keep their existing commands and report locations. The Node browser
suite runs separately. `pnpm test:accounts` passed with a disposable local API.

## Browser execution

`pnpm test:e2e:fast` initially passed 136 cases. Two cadastre cases
skipped because the optional saved research inputs were absent. One
energy case failed after reload. The saved study opened with its date
control inside a closed panel. The [helper](../../tests/e2e/web/viewer-helpers.ts)
now expands that panel and still checks the date control. The focused
rerun of all 32 fast cases in the three affected files passed. Together
the two runs cover 137 distinct passing cases and the two skips.

Five role checks passed on desktop Chromium. The owner suite used a test
generator. Each run used a separate evidence directory. The commands below
omit the temporary port and output overrides.

```sh
pnpm test:e2e:fast energy.spec.ts i18n.spec.ts settings.spec.ts
pnpm test:admin --project chromium-desktop --grep 'People: validation'
pnpm test:owner --project chromium-desktop --grep 'OWNER-(05|10) '
pnpm test:shared-editor --project chromium-desktop --grep 'login validation'
pnpm test:viewer:non3d --project chromium-desktop --grep 'empty shared project'
```

## Build and audit limits

- `env -u TEST_DATABASE_URL pnpm check` passed with 726 Node tests and
  35 Python tests. The first lint run exposed missing browser globals
  for the navigation benchmark. Its ESLint configuration now covers
  callbacks that run in the page. A Turbo dry run checked that the moved
  TypeScript sources participate in their owners' cache keys.
- The demo build and `pnpm build:full` with a temporary output directory
  passed. Vite warned about chunks larger than 500 kB. Chromium also
  reported a `THREE.Clock` deprecation warning.
- `pnpm audit:english` initially tried to read deleted index paths.
  The audit now checks current tracked and untracked sources, excluding
  ignored files. A temporary Git fixture verified that a moved file is
  checked and a prohibited phrase still fails. The phrase list is limited.
  Manual review covered English technical prose, preserved identifiers,
  localized labels and historical evidence. No ambiguous exceptions arose.
- The English and public audits, documentation link test and
  `git diff --check` passed. A fresh Codex skills listing found both
  workbenches and no OpenSpec skills. The existing session may retain a
  cached list.

The checks cover the local worktree. They exclude remote CI, live generation,
the full browser matrix, .NET services, deployment and remote PR text.
