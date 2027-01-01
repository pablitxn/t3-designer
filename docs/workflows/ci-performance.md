# CI and test performance audit

For the current commands, local proof requirements and remote verification, see
[Local release validation](local-validation.md). The measurements below describe
the earlier hosted workflow.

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

The first local pass did not dispatch any workflows. A partial failed run
cannot establish a full-pipeline speedup.

## GitLab follow-up

The push of `d04fa97` started pipeline 1426. Both quality jobs passed.
Queue time is separate from the time GitLab reports for a running job.

| Metric | 1425 at `712bdc1` | 1426 at `d04fa97` |
| --- | ---: | ---: |
| Quality job | 500.96s | 347.12s |
| History scan inside quality | 142.66s | 18.02s |

Pipeline 1426 spent 74.25s queued before quality. Checkout took 32.8s,
lint 41.0s, type checking 74.8s and Node and Python tests 102.4s. The
preceding collaboration job failed five cases on its first viewport.
An API response could arrive within 200ms while the browser took nearly
30s to complete the click that initiated it.

The next iteration runs ESLint once over the same 509 paths. The two
file lists matched exactly. In a one-CPU Linux container with Node 24.20,
all 262 Web tests and all 36 scene-schema tests passed, with one process
per suite. API and tooling tests keep process isolation. A Turbo dry run
covered the local TypeScript import graphs. In a disposable checkout, a
Web browser test change invalidated Web type checking and the root tests
without invalidating package unit tests. The root tests still cover
documentation links. Keep external fixture and import paths in sync with
the package inputs in `turbo.json`.

GitLab caches small Turbo entries by ref, protection status, CI definition
and lockfile. A hit also requires the task input hash to match. The demo
archive exceeds the 1 MiB transfer cutoff. The history, scene and output
audits and Playwright still run on every pipeline. The browser image pins
the Playwright version including both Chromium executables. The first
image pull can add latency on a new runner.

On the loaded Mac, `pnpm check` with an empty Turbo directory took 150.33s.
All 730 Node tests and 35 Python tests passed. Running the GitLab export
script in Linux copied 212 KiB of small records. After restoring those
records into a fresh directory, the same command took 28.30s. Turbo
reported hits for lint, all seven type checks and all seven test tasks.
Only the Web build missed during the build stage. The scene and distribution
checks ran again. This local comparison excludes checkout, dependency
installation, the history scan, full build, artifact upload and browsers.

GitLab CI Lint simulated all six jobs without warnings. The shell blocks
passed `sh -n` and ShellCheck. The public file audit, English audit and
whitespace check passed. Human review preserved localized UI selectors
and test inputs. The English check cannot verify meaning or remote prose.
No pull request text changed.

GitLab preview runs use the WebGL fallback for 84 UI-only collaboration
cases. The 117 editor and viewer cases retain their names, viewports,
assertions and timeouts. Cases that inspect rendered content still use
Chromium software rendering. The first local editor and viewer profiles
passed 17/17 and 22/22 respectively. The editor fixture creates two extra
users only when the scenario needs them. GitLab keeps failure traces and
screenshots alongside explicit captures for admin, owner and viewer.
Local evidence settings stay unchanged.

### Results on the shared runner

Pipeline 1430 at `1dc6842` had a cold cache. Quality passed in 268.51s
after a separate 270.12s queue. The runner successfully saved the Turbo
entries. Checkout fell from 32.8s to 13.6s. Lint fell from 41.0s to 21.7s
and test execution from 102.4s to 72.7s. The main browser job reached its
first shard after 55s including image startup, down from 81s. Pipeline
1426 had already passed its main browser job in 689.78s with 137 passes
and two optional acquisitions skipped when the next push superseded it.

The interrupted WebGL job on 1426 had recorded a 90s screenshot timeout
after the apartment controls responded. The next local experiment reused
the viewer's frame freeze and lossless viewport capture for the apartment,
building and walking interactions. Both runs passed all three cases at
320 by 568 pixels. The original took 138.0s and the new capture took 98.5s.
The three desktop cases passed in 83.1s. These are single runs with changing
host load. They do not establish the result on a one-CPU runner. The
anonymous capture deadline remains 90s and the viewer default remains 15s.

Four alternating runs of the main settings, localization and building
studio files passed 36/36 each. Keeping failure screenshots, DOM snapshots
and sources while omitting the continuous screenshot stream reduced total
CPU time across the two runs from 106.1s to 93.9s and elapsed time from
51.1s to 49.2s. Only GitLab's prebuilt main suite uses this trace change.

API type checking and building both invoke `tsc --noEmit`. Reusing local
compiler metadata reduced the second invocation from 1.80s to 0.57s.
A temporary input with an incompatible assignment caused TS2322 on the
next incremental check and passed after correction. The metadata stays in
the workspace. A local `pnpm check` with the previous small cache reran
lint, the API and Web type checks, API tests, root tests and both builds.
That check, the public file and English audits and `git diff --check` passed.

The main browser job on 1430 passed in 673.35s. Management failed on
the second admin profile. The trace showed navigation to the people page,
a 10ms user-list response and two unfinished invitation requests while
the usage refresh was intercepted. The test now pauses that single refresh
at the disposable Vite proxy instead of enabling browser interception
during navigation. It checks the destination URL before releasing the
request and retains the original visibility and back-navigation checks.
The cause of the two incomplete requests is not proven. The focused case
passed nine preview runs across three viewports and one development run.
All 42 admin cases passed locally in 71.95s without skips or retries.
The same local quality and language checks passed with the fixture change.

## Measurement protocol

Compare runs on the same revision, machine and toolchain. Time the history
scanner on a fixed revision before and after the change and compare counts
and findings. For the test suite, record the elapsed time and cache-hit
count from `time pnpm test --force`, then repeat `time pnpm test` twice.
Report a warm cache separately from a cold run. Compare successful CI
pipelines including queue time, job duration, executed tests and retries.
Do not extrapolate a single fixture speedup to a full pipeline.
