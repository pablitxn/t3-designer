# Object workshop: hosted API and local development

The Objects workspace creates furniture drafts from a product URL or photos. The API, job
queue, Blender modelling/rendering and private asset storage run on the backend.
Production uses the OpenAI Responses API with a server-side API key. Each attempt
reserves application credits; model inference and web research use the Internet.
An optional local Codex adapter supports private operator development.

## Private application update

The workshop now requires an individual account and is available at `/app/assets`.
The public Objects tab explains the feature without querying private APIs.
Generation is disabled by default. Follow [private accounts and projects](private-projects.md)
to activate the first administrator, assign an existing library and enable
generation with credits and request limits. The same pipeline runs locally and
in the single-worker production container.

Select the avatar and open [Usage](credits-billing.md#consumo-privado-de-generaciones)
in **Settings** or follow `/app/usage` to see credits and model usage, with one
row per attempt and its individual calls. It only covers generations invoked by
T3, not the total usage of the operator's Codex account. Keep `usage.sqlite` with
the account/job databases and library files when backing up or restoring.
`/app/credits` shows T3 application credits. OpenAI dollar charges and the API
balance are separate; follow the [funding and cost guide](../local-backend.md#api-funding-and-costs).

## Start

Prerequisites: Node 24+, pnpm 12.15.0, Blender and an OpenAI API key configured
privately as `OPENAI_API_KEY` in the ignored root `.env`. Use
`T3_INFERENCE_PROVIDER=openai`. Keep any existing local settings in `.env`.
The API image pins Blender 5.2.3 LTS. Never place the key in frontend variables,
source files, logs or links.

The asset workshop uses `T3_ASSET_OPENAI_MODEL=gpt-6.3-astra` and
`T3_ASSET_REASONING=persistent` for planning, corrections and visual review.
Each call uses the hosted clock and the [Persistent reasoning beta](https://developers.openai.com/api/docs/guides/persistent-reasoning).
The provider accepts a 24-hour reasoning horizon. The worker limits each call to
30 minutes and 32,000 output tokens including reasoning. A job can make one plan
and up to three comparisons. The operator can select `max` explicitly before
switching to a model that supports that effort. No automatic fallback occurs.
The general `T3_OPENAI_MODEL` stays at `gpt-6-astra` with maximum effort for
project and foundation tasks.

The authenticated workshop checks model access and Blender before accepting a
new request. See [generation settings](../local-backend.md#generation) for the
health cache and the difference between provider funding and T3 credits.
For consistent reconstructions, supply front, side and three-quarter views plus
the measured width, height and depth. With a link alone, the workshop tries
product metadata, then a social preview if product downloads fail. A direct
PNG, JPEG or WebP link also works. If no valid image is available, the worker
asks for a photo before calling the model.

Enable `T3_GENERATION_ENABLED=true` in `.env`, then keep the API running in one
terminal:

```sh
pnpm install --frozen-lockfile
pnpm start:api
```

Start the frontend in a second terminal:

```sh
pnpm --filter @t3-designer/web dev:full --host 127.0.0.1 --port 5173
```

After activating your administrator account, open
`http://127.0.0.1:5173/app/assets` and sign in. The API prints
`T3 private backend: http://127.0.0.1:8787`. Vite proxies `/api` to the loopback
backend. The private workshop reports whether generation is enabled, the inference provider is
configured and Blender is available. Configuration presence is not a live API
connectivity or account-quota check. The public `/#assets` page explains the
workshop without accessing private data.

`pnpm dev:full` and `pnpm dev:api` use Node watch mode for backend development.
Editing backend files restarts the process and interrupts an active job; retry
it afterwards. Keep `start:api` during manual generation sessions, and restart
it after configuration changes once active jobs have finished.

The API validates sessions, ownership and Host/Origin and rejects cross-site
requests. Local development binds loopback. The production configuration requires
HTTPS and PostgreSQL; the local Codex subscription adapter cannot be enabled
in production. See the private-projects deployment boundary before exposure.

## Create and review

1. Paste a public HTTP(S) product link or a photo into the first field.
   You can also drop photos there or use **Photos** to attach up to four
   PNG, JPEG or WebP images (5 MB each). A photo alone is enough to start.
   Without a link, the planner works from your photos, notes and measurements.
   With a link alone, the backend looks for product photos in JSON-LD or
   Open Graph metadata. The job pauses if it needs clearer photos.
2. Optionally enter **width, height, depth in centimetres**. The backend stores
   metres in that order. Explicit dimensions take precedence over website data
   and are labelled as user supplied.
3. Select the cube button and confirm the credit cost. Once the server accepts
   the request, the form clears and **Activity** selects it. A failed submission keeps
   your draft, and edits made while submitting are preserved. A single worker
   researches one job at a time; other jobs remain queued. A maximum of 20
   active/queued jobs prevents accidental floods.
4. If reliable outer dimensions or visual references are missing, answer the
   questions shown in the job card. Attach photos or add dimensions as needed.
   You can reply with just measurements or photos.
5. The worker renders perspective, front and side views and sends those images
   together with the product photos to a separate model call for visual review. The
   review can accept, return a corrected recipe, or ask for missing evidence.
   Up to three render/review rounds run per attempt. Dimensions stay fixed.
6. Review the side-by-side photos and preview, findings and interactive 3D view.
   Use **Create improved version** to describe a mismatch and optionally attach
   better references. The next job receives that feedback, the previous recipe
   and its renders. Versions share a library card; a selector reopens each one.
   The original files remain immutable. Download GLB, editable Blender
   source and manifest. Source URLs, measurement status and limitations remain
   attached to the asset.

Use the magnifying glass in **Library** to search. Press Escape or select
the magnifying glass again to close the search and restore the full list.
Open an object and choose **Edit details** to set its **Default orientation**.
Choose a preset or enter X, Y and Z angles in degrees. The 3D preview and
measurements update as you edit. Saving changes the default for new
[project placements](apartment-editor.md#try-an-arrangement) and leaves the
original model files intact.

Cancellation aborts the active inference request or Blender process and prevents publication.
Failed or cancelled jobs can be retried. Every attempt gets a fresh workspace
and output directory. Previously completed assets remain intact. Creating
an improved version creates a linked asset without overwriting the original or
inserting anything into the apartment. If three comparisons still find visible
differences, the last candidate is published explicitly as an unresolved draft.
Automated acceptance is a model judgment, not a guarantee of product fidelity.

The activity panel shows timestamped web-tool actions, source links, the model
plan, Blender geometry/export/render milestones, visual findings and corrections.
Expand a
row to inspect its details. Updates arrive over a server-sent event stream;
periodic requests take over if that connection drops. Scrolling back pauses
automatic following; **Follow latest** returns to new events. The creation
selector reopens saved histories, including separate attempts after a retry or
answer. **View object** takes you to the resulting model, and **New object**
focuses the product-link field.

These are recorded actions and results, not internal model reasoning or raw
process logs. At most 500 events are retained per job. Creations made before
activity recording was introduced have no detailed trace; the screen states
this instead of reconstructing an invented history.

## What can be generated

The AI returns a validated data recipe. It never supplies executable Python.
The repository's trusted generator supports:

- The already authored IKEA **STRANDMON** chair recipe, with original fabric
  texture and sculpted panels. The test product's overall dimensions are
  82 cm wide × 101 cm high × 96 cm deep. Its source text/drawing disagree on
  seat width/height; that discrepancy remains part of the review notes.
- Simple rectangular tables with four straight legs.
- Other furniture as **1–128 geometric parts**: bevelled boxes, ellipsoids,
  cylinders, tapered cones and shaped upholstery cushions, with PBR materials.
  Cushions support squared/rounded profiles, piping, tufted button grids and
  original embedded woven/corduroy textures. They remain parameterized geometry.

The procedural recipe normalizes the whole mesh to the declared outer size.
The export audit checks actual bounds, floor-centered origin, Y-up/Z-front
convention, portable resources and artifact hashes before publication. These
checks establish a technical export contract, not a faithful product replica.
Complex freeform surfaces, logos and exact manufacturer textile patterns remain
outside the current recipe vocabulary. A feedback loop cannot guarantee a
faithful reconstruction of a shape the generator cannot express.

Website access can fail or expose only text. The backend asks for photos in
that case. Photos and renders are attached as actual SDK image inputs rather
than being represented by URLs in a text prompt. This is not a dedicated
image-to-3D network. All output remains labelled as a draft for user review,
even when the automatic visual comparison accepts it.

## Architecture and files

```text
React Objects screen → authenticated HTTP API → credit reservation + SQLite queue
    → reference photos + hosted OpenAI Responses API → JSON recipe
    → Blender → export audit → photo/render visual review
          ↑ revised recipe ← differences (up to three rounds)
    → local library (GLB + blend + previews + provenance)
```

`packages/asset-schema` defines the shared input and recipe contract. The
frontend calls `apps/api`; the production API uses a bounded JSON response
schema and `scripts/blender/generate_asset.py`. The optional local adapter uses
`@openai/codex-sdk` and the installed Codex CLI. Blender does not use the GUI session
or its MCP server. Rendering uses Cycles CPU by default and requires no GPU.

The default data directory is **`artifacts/asset-library/`**, ignored by Git:

```text
library.sqlite          Durable jobs and asset metadata (WAL enabled)
.backend-lock.sqlite    OS-released exclusive lock: one backend per library
references/             Uploaded/acquired product photos and metadata
jobs/<job>/<attempt>/   Analysis, per-round recipe, candidate files and review
assets/<asset>/         model.glb, source.blend, preview.png,
                        request.json, manifest.json, front.png, side.png,
                        review.json (new visually reviewed jobs)
```

SQLite completion and asset publication happen in one transaction. On restart,
queued jobs resume; interrupted jobs are marked failed for an explicit retry.
Partial output is never served as a completed asset. A force-killed process can
leave an unreferenced attempt/output folder, which is not exposed by the API.
Keep SQLite metadata, references, jobs and assets when moving the library;
asset directory paths in SQLite are currently absolute, so changing the library
root after creation requires a metadata migration. There is no remote storage
or automatic backup in this iteration.

The same database also stores ordered job events. Browser reconnects request
only events after the last received sequence number, so reloading the page
does not discard the recorded activity. Candidate checkpoints also persist:
answering a question or retrying after review reuses the most recent valid
candidate and observed differences rather than starting without context.

For `T3_INFERENCE_PROVIDER=codex-local`, install the Codex CLI and authenticate
with the ChatGPT subscription (`codex login` on a machine where you manage the
CLI login; use the platform's supported authentication in a managed cloud runtime).
Keep both the API host and browser origin on loopback.
This adapter supports furniture and foundation workshops locally and
is rejected in production. Hosted project generation still requires the API
provider. This is an explicit local choice: a missing `OPENAI_API_KEY` never
automatically enables the Codex adapter.
For a subscription-only session, set the provider explicitly and launch the API
without inherited `OPENAI_API_KEY` or `CODEX_API_KEY`. The package start/dev commands
load the root `.env`; use a dedicated sanitized launcher or invoke
`node apps/api/src/index.ts` without `--env-file` instead. Keep the backend out of
watch mode during long generations. There is no fallback to a paid API request.
Its runner inherits an allowlist of environment variables and the existing
Codex auth location, but removes API-key credentials. The wrapper ignores user
configuration, project rules, MCP servers and hooks for these jobs. Codex uses
a read-only sandbox, no approvals, no shell tools, and hosted web research.
Only explicitly selected product photos, foundation plans and generated renders
are attached to the hosted Codex service for comparison. Local asset calls retain
the Codex timeout below. No credentials are copied into the library or sent to the
browser. A failed generation exposes a bounded, readable error instead of a raw
Codex transcript.

Verify a private development environment with an explicit inference check:

```bash
T3_INFERENCE_PROVIDER=codex-local T3_CODEX_MODEL=gpt-6-astra pnpm codex:check
```

This makes one small real subscription request through the selected workshop
transport and isolation settings, without web research or file attachments.
It can consume subscription usage. It exits successfully only after validating
the model's structured reply; stored login and inference results are reported
separately. The requested model is a preference, not proof of the effective model.
Do not run it in recurring health checks. `/api/health` and `codex login status`
only recognize stored authentication; they do not validate service access.

A cloud environment may recognize a stored ChatGPT session while the service
rejects its token with 401. Test with `codex doctor --json` when supported by the
installed CLI. If the same rejection occurs independently of T3, investigate the
platform's managed authentication for child CLI processes. Changing application
code or allowing a hostname does not repair a rejected token. Do not copy tokens,
overwrite managed credentials, or substitute an API key. The CLI also needs
writable runtime state in its existing session directory, even with ephemeral
turns; use the environment's supported process permissions. The model's own
sandbox remains read-only.

### Cloud device login with an in-memory session

When managed CLI credentials are rejected, opt into the official
[device authorization flow](https://developers.openai.com/codex/auth/)
using `codex app-server` (tested protocol: CLI 0.159.2):

```bash
export T3_INFERENCE_PROVIDER=codex-local
export T3_CODEX_TRANSPORT=app-server
export T3_CODEX_MODEL=gpt-6-astra
node apps/api/src/index.ts
```

Startup prints the official verification URL and a short-lived device code.
Authorize that code with ChatGPT in your browser; T3 starts the backend after
login completes. If requested by OpenAI, enable device authorization in your
ChatGPT security settings or ask your workspace administrator. No login endpoint
is exposed by the application. The backend and browser origin must be loopback,
and production continues to require the API provider.

The backend owns one app-server for all local inference calls. It uses
`cli_auth_credentials_store=ephemeral`: credentials remain in that process's
memory, while HOME, CODEX_HOME and managed authentication files are preserved.
Restarting, watch mode or publishing/restoring a cloud environment requires
another browser login. A separate `codex exec` cannot inherit this session.
If the app-server stops, new calls fail; T3 never silently switches to another
login or the API. Cancellation interrupts the active turn; calls from the two
workshops share a serial queue. Provider-reported totals are recorded once per
call with source `codex.app-server`.
Threads are unsubscribed after each call, but the protocol does not promise that
the server releases their memory immediately. Restart the backend between long
development sessions when needed; this also requires another device login.

For a standalone script using T3's `runVisualTurn`, keep authorization and the
script in the same process:

```bash
T3_INFERENCE_PROVIDER=codex-local T3_CODEX_TRANSPORT=app-server \
  T3_CODEX_MODEL=gpt-6-astra pnpm codex:session /absolute/path/to/script.mjs
```

The script must await its work at module scope; the launcher closes the session
when it finishes. `pnpm codex:check` also supports this transport and requests its
own device login before making a small inference call. Health checks read the
backend's current app-server account, without triggering login or inference.

## Configuration

Set variables in the launching shell or the root `.env`, which API commands load.
Vite's `T3_API_PROXY_URL` override must be set in its launching shell. See
`.env.example` and the private-projects guide for account and generation limits.

Foundation attempts have a thirty-minute overall timeout by default for either
provider. Local loopback development can set `T3_FOUNDATION_TIMEOUT_MS=7200000`
for up to two hours overall, allowing multiple rendering/review rounds. This
does not extend each hosted API call's thirty-minute timeout.

| Variable | Default / purpose |
| --- | --- |
| `T3_INFERENCE_PROVIDER` | `openai`; requires an API key. Select `codex-local` explicitly for the local CLI signed in with ChatGPT |
| `T3_CODEX_TRANSPORT` | `exec` (default): existing local CLI login. `app-server`: explicit device login with credentials held in the backend process's memory |
| `OPENAI_API_KEY` | Server-only API credential; never included in model inputs or Blender environment |
| `T3_OPENAI_MODEL` | `gpt-6-astra` for general hosted generation |
| `T3_ASSET_OPENAI_MODEL` | `gpt-6.3-astra` for workshop plans, corrections and review |
| `T3_ASSET_REASONING` | `persistent` by default, or `max` for explicit rollback |
| `T3_FOUNDATION_TIMEOUT_MS` | `1800000` overall; local loopback development may override up to `7200000` (two hours); rejected outside local development |
| `T3_LIBRARY_MAX_MIB` | `1536`; combined artifact budget with 256 MiB reserved before rendering |
| `T3_API_PORT` | `8787` |
| `T3_API_PROXY_URL` | `http://127.0.0.1:8787`; set for the Vite process if using another local API port |
| `T3_ASSET_DATA_DIR` | `artifacts/asset-library`, relative to repository root or absolute |
| `BLENDER_BIN` | macOS app path when present, otherwise `blender` on PATH |
| `T3_CODEX_BIN` | `codex` on PATH; use the existing signed-in CLI |
| `T3_CODEX_MODEL` | omitted for `exec` (Codex's default); `gpt-6-astra` for `app-server` |
| `T3_CODEX_TIMEOUT_MS` | 180000; configurable from 10000 to a maximum of 600000 |
| `CODEX_HOME` | existing CLI auth location if customized; never copy its credentials into this repo |

Blender has a ten-minute timeout and renders 512 px previews at 24 samples.
One generation pipeline runs at a time across furniture, foundation and conceptual
project workshops. Shutdown aborts active work and releases the library lock.
The hosted adapter requires an API key; the application never creates keys.
Asset drafts cost 20 credits and revisions 10 by default. Automatic visual
corrections stay within the same attempt price. An analysis that asks for more
information consumes its attempt only if inference ran; answering starts a new
attempt. Failure or cancellation refunds an unsettled reservation. Replaying
the same `Idempotency-Key` returns the original operation without another debit.

## API

| Method | Path | Response / behavior |
| --- | --- | --- |
| GET | `/api/live` | public liveness only; no account or workshop details |
| GET | `/api/health` | inference configuration, Blender availability and current job |
| GET / POST | `/api/jobs` | `{jobs}` / create with `{url,notes,dimensions?,referenceImageIds?}` → `{job}` |
| POST | `/api/references` | `{name,dataUrl}` → `{reference}` with persistent image ID |
| GET | `/api/references/:id` | `{reference}` metadata |
| GET / HEAD | `/api/references/:id/image` | Stored raster image |
| GET | `/api/jobs/:id` | `{job}` |
| GET | `/api/jobs/:id/events?after=0` | `{events}` ordered by persistent sequence |
| GET | `/api/jobs/:id/events/stream?after=0` | SSE `activity` events; supports `Last-Event-ID` on reconnect |
| POST | `/api/jobs/:id/cancel` | JSON `{}` → `{job}` |
| POST | `/api/jobs/:id/retry` | JSON `{}` → `{job}` |
| POST | `/api/jobs/:id/answers` | `{notes,dimensions?,referenceImageIds?}` → `{job}` |
| GET | `/api/assets` | `{assets}` |
| GET | `/api/assets/:id` | `{asset}` |
| POST | `/api/assets/:id/revisions` | `{feedback,referenceImageIds?}` → new `{job}` linked to this asset |
| GET / HEAD | `/api/assets/:id/files/:filename` | allowlisted generated artifact |

All workshop routes require a valid session and ownership of the resource.
Mutation requests require the configured same-origin application. POST bodies
must be JSON and at most 64 KiB, except the reference upload's
7 MB encoded-body allowance. Product URLs cannot contain credentials, local
hostnames, raw IPs or custom ports. Photo acquisition checks and pins public
DNS addresses at every redirect, bounds response sizes and timeouts, and
accepts raster formats only. Manufacturer research also uses the hosted web search tool.

## Verify and recover

```sh
pnpm check
pnpm test:e2e
curl http://127.0.0.1:8787/api/live
```

Automated tests use injected planners/renderers, so they do not spend subscription
usage. Real Codex and Blender runs are separate integration checks. Unit tests
cover bounded recipes, persistence/restart, cancellation, job transitions,
artifact integrity, HTTP request isolation and the subscription adapter.

Verified on 2026-10-03: a STRANDMON job submitted through the browser completed
using the real local ChatGPT session and Blender in about 71 seconds. The saved
GLB measured approximately `[0.82, 1.01, 0.96]` metres with no audit errors;
GLB/Blender/preview downloads matched their manifest hashes. The asset survived
backend restarts and rendered in the browser's WebGL viewer. `pnpm check`,
24 browser tests and 29 analytics/privacy tests passed. Local evidence lives
under `artifacts/backend-smoke/` and is not checked into Git. This timing is a
single local observation, not a promised latency or a visual-fidelity score.

The same day's visual-loop check revised an existing DYVLINGE using the user's
product screenshot and an automatically acquired IKEA photo, plus all three
previous renders. It completed three render/review rounds in 8m37s, recorded
actual recipe changes, and saved a linked version while preserving the original.
The final reviewer still requested shape/material corrections; the app shows
that verdict and issues rather than claiming a faithful replica. The new files
retain the 0.63 × 0.68 × 0.75 m envelope. Evidence is in
`artifacts/feedback-smoke/`; `pnpm check`, 34 browser tests and 29 analytics tests
passed. Runtime is one observation, not a promise for other products.

- **Backend offline:** start `pnpm start:api` and use the local Vite page.
- **Codex unavailable/authentication rejected:** verify `codex login status` and
  run the explicit `codex:check` above in the backend's environment. A recognized
  login alone does not prove usable authentication. Use normal login on your own
  machine or the supported platform flow for a managed runtime; never paste
  credentials into the app.
- **Codex connection/proxy/TLS failure:** check the environment's egress policy,
  proxy and trusted certificates. A proxy CONNECT 403 is not proof of an expired
  ChatGPT session. A service 403 may instead require account or model permissions.
- **Usage limit:** wait for the subscription window to reset, then retry.
- **Blender missing:** set `BLENDER_BIN` to the installed executable and restart.
- **Blender SIGSEGV before Python on macOS:** during agent testing, an outer
  tool sandbox can prevent Metal initialization. Run the trusted backend in a
  normal local terminal. The app does not disable machine security settings.
- **Library already in use:** stop its other backend before restarting. A dead
  process's PID lock is recovered at startup; do not remove a live lock.
- **Need to stop:** Ctrl-C the backend. Completed assets persist; interrupted
  jobs show a recoverable failure on the next start.

Production uses hosted identity, account isolation and private persistent storage.
See the [API deployment requirements](../deployment.md#optional-backend). Shared
object storage and multi-worker scaling remain future work.
See [credits and development payments](credits-billing.md) for account grants,
trials, invitation privileges and the disabled-by-default payment adapter.

References: [Codex SDK](https://learn.chatgpt.com/docs/codex-sdk),
[Codex authentication](https://learn.chatgpt.com/docs/auth), and the
[feasibility report](../research/server-asset-generation.md).
