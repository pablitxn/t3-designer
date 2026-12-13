# CI and test performance audit

## What changed

The December 13, 2026 review started at `1060204`. The working tree also
includes the separate capture and trace changes from `712bdc1`. The baseline
for runner timings is GitLab pipeline 1424 at `75c1908`, before the workspace
reorganization. It records failures and cannot serve as a successful full run.

| GitLab job | Observed time | Outcome |
| --- | ---: | --- |
| Quality | 7m 08s | Passed, including 103s for the history audit |
| Main browser suite | 11m 26s | Passed |
| Public and anonymous | 11m 57s | Passed |
| Collaboration | 14m 27s | Five failures in the first shared-editor project |
| Anonymous WebGL | 15m 30s | Three failures in the first project, including two screenshot timeouts |
| Management | 20m 14s | Passed all admin, owner and owner WebGL groups |

GitLab reported 4,841 seconds for this failed run. Even its successful
management job alone exceeded the 484-second target for a tenfold reduction.
Removing setup work alone cannot make this runner ten times faster.
Measure rendering and fixture startup separately on a successful run. Then
compare splitting the slowest projects across independent runners against
running them on a faster graphics-capable host. A 20-fold target would allow
242 seconds in total. Neither runner capacity nor quotas changed here.

Five sequential GitLab browser jobs each spent roughly 100 seconds checking
out the repository, downloading the demo, installing tools and compiling a
preview. The browser jobs now fetch a shallow checkout and skip the unused
demo download. The quality job still scans the complete history and retains
the audited demo. The full build writes to a separate directory. The viewer
needs full Chromium, and other configurations use the headless shell.
GitLab keeps one worker and fresh processes between groups to respect the
existing CPU and memory limits.

GitHub runs quality, the main browser tests, the public tests and three
anonymous viewports independently. Each anonymous viewport uses its own API
to avoid coupling login attempts across projects. The original `check` job
requires every one of these jobs to pass. The six role checks remain separate.
Admin, shared-editor and viewer can run two isolated workers. Anonymous
WebGL and owner projects keep one worker per job. Extra jobs can increase runner
minutes even when the time to feedback falls.

## Cache and coverage

Turbo handles the root lint, TypeScript, script and Python checks as well as
the existing package tasks. The root test task includes the whole tracked
workspace because it validates documentation links, imports and assets.
Use `pnpm test --force` for fresh execution, including after changing local
tools. The live history, scene and distribution checks and all browser
tests still execute on every invocation of their respective commands.
The [test guide](../../tests/README.md) lists the reproduction commands.

The main browser selection retains the two module-loading tests on Vite
and runs the other non-WebGL cases on a full build. The separate anonymous
and owner WebGL suites do not cover every case in `pnpm test:e2e:webgl`.
That broader local selection remains outside both CI definitions.

## Local results

These are individual measurements on a busy 10-core Mac with Node 26.15.0
and pnpm 12.15.0. Other sessions competed for CPU. CI uses Node 24.
The history comparison pins both revisions of the scanner to the same Git tip.

| Scope | Before | After | Interpretation |
| --- | ---: | ---: | --- |
| History at `1060204` | 1,049.74s | 32.024s | 32.8x wall time, 247.20s to 9.77s of CPU time. Both checked 2,191 blobs, 66 commits, no tags and no failures. |
| Warm test rerun | 27.87s | 0.91s | 30.6x in a paired comparison on the same sources. The previous command reused six tasks and reran the root checks. The new one reused all seven. |
| Owner WebGL API startup | 168.307s | 11.139s | 15.1x from import to listening on fresh SQLite stores. Both accepted a real login. This excludes browser interactions. |

`pnpm test --force` completed all seven tasks in 53.12s with no cache hits.
All 730 Node tests and 35 Python tests passed. Two immediate reruns took
0.39s and 0.41s with seven cache hits each. The paired warm comparison above
ran separately, using `pnpm exec turbo run test` followed by the previous
Node and Python commands as its baseline. None of these test timings include
Playwright. They do not measure a cold-suite speedup.

The CLI smoke fixture originally exceeded its 10-second child deadline under
load. Moving `AccountError` to a small module lets usage reporting load without
initializing Better Auth. The original export and error identity remain intact.
The smoke test uses a fake executable. The API suite passed after this change.

The scanner tests include malformed objects, renamed blobs, fixture exceptions,
batch boundaries and compressed payloads. A differential check of 2,257
objects using a representative filename per object with and without a
synthetic policy found no difference in 4,514 comparisons.

## Verification and limits

- `pnpm check`, `pnpm build:full --outDir artifacts/ci-full`, the WebGL build,
  `pnpm audit:history`, `pnpm audit:public`, `pnpm audit:english` and
  `git diff --check` passed locally. Vite still warns about large chunks.
  The history command covers the committed tip. The source check also covers
  uncommitted changes. Review of the new technical text retained existing
  localized labels, synthetic fixture strings and API names. The English
  scanner only detects selected phrases. No remote PR prose was changed.
- Both workflow files parsed as YAML. The GitLab shell functions passed
  `sh -n` and ShellCheck. Playwright discovery matched the original 139
  main cases exactly (137 preview and two development cases) and all 54
  owner UI cases (18 per project), plus three owner WebGL cases.
- The main selection took 136.31s locally, excluding build and installation.
  The three-worker preview passed 135 cases. Two cadastre cases kept their
  existing skip because the optional saved acquisitions were absent. Both
  module-loading cases passed with the Vite development server.
- All 31 analytics tests passed with a single local build. Two explicit
  origin checks and the account activation, persistence, sharing and
  revocation flow also passed against the prebuilt full app.
- The five shared-editor cases that failed in pipeline 1424 and one owner
  WebGL case initially timed out locally. All six passed on a fresh WebGL
  build under lower load with unchanged deadlines. This leaves load
  sensitivity unresolved.
- The three failing anonymous WebGL cases from that pipeline passed on
  Chromium at 320 pixels. Applying the existing software-rendering settings
  before the first frame took 89.4s across the three cases, compared with
  148.3s when applying them after canvas visibility. Host load fell between
  these runs. This is an observation from one pair, with no change to the
  production renderer or assertions. The separate public movement, jump,
  landing and pause test also passed with the early settings.

The complete browser matrix and the modified workflows on hosted runners
remain unverified. A partial failed run cannot establish a full-pipeline
speedup. No workflow was dispatched as part of this audit.

## Measurement protocol

Compare runs on the same revision, machine and toolchain. Time the history
scanner on a fixed revision before and after the change and compare counts
and findings. For the test suite, record the elapsed time and cache-hit
count from `time pnpm test --force`, then repeat `time pnpm test` twice.
Report a warm cache separately from a cold run. Compare successful CI
pipelines including queue time, job duration, executed tests and retries.
Do not extrapolate a single fixture speedup to a full pipeline.
