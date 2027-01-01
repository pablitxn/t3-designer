# Test layout

Choose the category by the behavior under test. The next directory names
the application, package or tool that owns the suite. A command in a
workspace package runs with that package as its working directory.

| Category | Scope | Example |
| --- | --- | --- |
| [units](units/) | Isolated rules and calculations | [Solar position](units/scene-model/solar.test.ts) |
| [integration](integration/) | Boundaries between components, storage or external contracts | [Project saves](integration/api/project-foundations.test.ts) |
| [e2e](e2e/) | User flows and the fixtures that run them | [Editor](e2e/web/editor.spec.ts) |
| [evals](evals/) | Measured comparisons with defined inputs | [Walkthrough routing](evals/web/benchmark-walkthrough.ts) |

## Runners

Run these commands from the repository root.

| Command | Selection |
| --- | --- |
| `pnpm test` | Turbo runs the app and package suites, then the root Node and Python checks in `test:tools`. Use `pnpm test --force` to rerun all seven tasks. |
| `pnpm --filter @t3-designer/api test` | Node unit and integration tests for the API, including its isolated QA server checks. |
| `pnpm --filter @t3-designer/scene-model test` | Solar calculations and the shared snapshot comparison. |
| `pnpm test:accounts` | Node runs [private-auth.browser.ts](e2e/web/private-auth.browser.ts) with Chromium and a disposable API. |
| `pnpm test:e2e:fast` and `pnpm test:e2e:webgl` | Playwright splits the main suite by the `@webgl` tag. Use `pnpm test:e2e` to run both groups together. |
| `pnpm test:admin` | Playwright runs [global-admin.browser.ts](e2e/web/global-admin.browser.ts) with the [admin configuration](../apps/web/playwright.admin.config.ts). |
| `pnpm test:analytics`, `pnpm test:demo`, `pnpm test:anonymous`, `pnpm test:anonymous:webgl` | Separate production builds or disposable servers for each browser suite. |
| `pnpm test:owner`, `pnpm test:shared-editor`, `pnpm test:viewer` | Role suites with isolated fixtures. Set `T3_QA_WEBGL=true` for the owner rendering cases. |

Keep Playwright configurations in [apps/web](../apps/web/) so that server
commands and evidence directories resolve as before. Use the same config,
environment and project filters as the [local browser runner](../scripts/ci/browser.ts). Append `--list --reporter=list` to a
Playwright command to inspect its cases. The two `.browser.ts` files use
different runners. Check the command before moving a file.

For a new suite, update the owner's test script and TypeScript includes.
The [root manifest](../package.json) declares development dependencies used
directly from this tree. The [Turbo inputs](../turbo.json) include tests
outside the package directories. Keep future .NET test projects in the
same categories and run them with `dotnet test`.

Web and scene-schema Node tests share one process per package. Keep global
state isolated between tests. To check for order dependencies, also run
`node --test tests/units/web/*.test.ts tests/integration/web/*.test.ts`
from the repository root. Replace `web` with `scene-schema` for that suite.
The API tests still run in separate processes.

## Reproduce the release browser runs

Run `pnpm ci:browser` to build both previews and exercise all browser groups.
The normal local commands start their own servers. To reproduce one preview,
run the build and its tests from the same checkout. Rebuild after source or
asset changes. Both preview directories live outside the publishable demo.

```sh
pnpm build:full --outDir artifacts/ci-full
CI=true T3_CI_PREBUILT=true pnpm test:analytics
CI=true T3_CI_PREBUILT=true pnpm test:accounts

(cd apps/web && node ci-webgl.mjs)
CI=true T3_CI_PREBUILT=true NODE_ENV=development T3_QA_OWNER_PROFILE=360 \
  pnpm test:owner --project=chromium-touch-360
CI=true T3_CI_PREBUILT=true NODE_ENV=development T3_QA_WEBGL=true pnpm test:owner
```

The two analytics origins share JavaScript and intercept the operator profile
separately. The demo has its own manifest. Keep `workspace-loading.spec.ts`
on the development server because it inspects individual module requests.
The WebGL and role build exposes Fiber and the private client to the tests.
Each owner project can seed only its viewport. Omitting `T3_QA_OWNER_PROFILE`
seeds all three. WebGL needs only the bootstrap administrator and standard owner.

With `GITLAB_CI=true`, `CI=true` and `T3_CI_PREBUILT=true`, collaboration
cases tagged `@non3d` use the existing WebGL fallback. Leave rendering
checks untagged. All other runs keep the normal rendering path, including
the explicit fallback scenarios. When upgrading Playwright, update both
package manifests, the lockfile and the local Chromium installation together.

See [local release validation](../docs/workflows/local-validation.md) for
publication and the historical [CI timing audit](../docs/workflows/ci-performance.md) for measurements,
cache boundaries and coverage limits.

## Local evaluations

Run `node tests/evals/web/benchmark-walkthrough.ts` to measure median spawn
and route times on the preview and reference scenes. An optional path to
another checkout's walkthrough source enables a comparison.

After `pnpm build:demo`, run
`node tests/evals/web/navigation.bench.mjs apps/web/dist 5 fallback`
to measure navigation in Chromium without WebGL. Use `software` or `metal`
for a rendered comparison. Record the mode and inputs with the measurements.
