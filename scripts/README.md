# Repository scripts

Run commands from the repository root. Start with the shortcuts in
[package.json](../package.json). Each directory groups the commands and
helpers for one task.

| Directory | Purpose | Where to start |
| --- | --- | --- |
| [dev/](dev/) | Start the web app and API or prepare local Compose settings | `pnpm dev:full` or `pnpm local:setup` · [Local backend](../docs/local-backend.md) |
| [scene/](scene/) | Build, export and compare scene snapshots | `pnpm scene:verify` reads the snapshots. `pnpm scene:snapshot` rewrites them. |
| [blender/](blender/) | Generate models, validate assets and assemble scenes | `pnpm blender:validate` · [Blender guide](../docs/workflows/blender.md) |
| [media/](media/) | Capture the UI, render the demo plan and strip PNG metadata | [Capture guide](../docs/workflows/readme-media.md) · `pnpm media:plan` |
| [qa/](qa/) | Launch disposable accounts and visitor scenarios or report browser failures | `pnpm qa:anonymous`, `pnpm qa:admin` or `node scripts/qa/project-viewer-scenario.mjs` |
| [audit/](audit/) | Check technical English, public files, build output and Git history | `pnpm audit:english`, `pnpm audit:public`, `pnpm audit:dist` and `pnpm audit:history` |
| [hooks/](hooks/) | Provide the optional pre-push check | [Installation and scanner updates](../docs/workflows/publication-history.md#optional-local-pre-push-hook) |
| [ci/](ci/) | Validate a local candidate, exercise browsers and check the web, API and Blender runtimes | [Local validation](../docs/workflows/local-validation.md) · `pnpm ci:local --plan` |

Blender keeps its command files beside [run.mjs](blender/run.mjs).
The [current](blender/current/) builders model apartment fixtures.
The [gallery](blender/gallery/) builders model furniture and decor.
[Job fixtures](blender/fixtures/) are example inputs to `pnpm blender:generate`.

For media previews, set `README_MEDIA_DIR=artifacts/readme-preview` or
`README_REFERENCE_DIR=artifacts/reference-preview` before running a capture.
The [PNG sanitizer](media/sanitize-png-metadata.mjs) rewrites its input files
in place. Run it on copies if you need to keep the original metadata.

## Adding a script

Keep helpers and type declarations beside their callers. Put automated
tests in the [test tree](../tests/README.md). If an app or package test
imports a script, include the dependency in [Turbo's inputs](../turbo.json).
Keep the two publication scanners together so the hook can run from a
standalone copy. Check [Docker inputs](../.dockerignore) when changing
files that run inside an image.
