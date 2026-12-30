# Optional local backend

The complete public demo works with `pnpm demo` and does not require this guide.
Use the backend when you want accounts, private projects, invitations or Blender
generation. Your installation uses your own database, storage and API credentials.
See [security controls](security.md) to enable email verification by SMTP or
deliver one-time codes manually before sharing a project.

## Docker Compose

Prerequisites: Docker with Compose v2, Node.js 24+ and pnpm 12.31.0. The pinned
Blender image is `linux/amd64`; ARM hosts need Docker's x64 emulation. CPU rendering
can be slower under emulation. Provide several GiB of disk and RAM for image builds.

From the repository root:

```sh
pnpm local:setup
pnpm local:up
pnpm local:account bootstrap owner@example.com
docker compose --env-file docker/.env exec api cat /data/accounts/bootstrap-link.txt
```

The setup command creates `docker/.env` with independent random secrets and mode
0600. On upgrade it moves the previous Compose settings to that path. Running it
again preserves the file. Replace the sample email with the administrator email
you want to activate. Open the generated single-use link locally, set a password,
and sign in. No invitation email is sent automatically.
Treat activation and recovery links as credentials; do not post them in issues.

Open `http://127.0.0.1:8080` using that exact origin. The web container is the only
published port and is bound to host loopback. PostgreSQL and the API are available
only on the Compose network. `T3_LOCAL_CONTAINER=true` permits the API bridge bind
only in development with a loopback browser origin. The Compose stack and both
Dockerfiles in this repository are for local development.

If port 8080 is occupied, change `T3_WEB_PORT` in `docker/.env` before starting.
Restart the stack after changing configuration. Existing activation links contain
the old origin and should be regenerated instead of edited.

```sh
docker compose --env-file docker/.env ps
pnpm local:logs
pnpm local:down
```

`local:down` stops the containers and preserves the named database/workshop volumes.
Do not add `--volumes` unless you intentionally want to delete that local dataset.

## Generation

Generation and payments start disabled. Set these values in the ignored local file
and restart with `pnpm local:up` when you want paid provider inference:

```dotenv
T3_GENERATION_ENABLED=true
T3_INFERENCE_PROVIDER=openai
T3_OPENAI_MODEL=gpt-6-astra
T3_ASSET_OPENAI_MODEL=gpt-6.3-astra
T3_ASSET_REASONING=persistent
OPENAI_API_KEY=your-own-server-key
```

Never put API keys in `VITE_*`, the static configuration or the browser. Generation
uses credits and provider quotas; local accounts can be managed with the account
CLI. The API image includes Blender. Product references and selected render views
may be sent to the configured provider as documented in the workshop guide.
Mercado Pago remains disabled in this reference stack.

The asset workshop uses `T3_ASSET_OPENAI_MODEL=gpt-6.3-astra` and
`T3_ASSET_REASONING=persistent` for planning, corrections and visual review.
Each call uses the hosted clock and the [Persistent reasoning beta](https://developers.openai.com/api/docs/guides/persistent-reasoning).
The provider accepts a 24-hour reasoning horizon. The worker limits each call to
30 minutes and 32,000 output tokens including reasoning. A job can make one plan
and up to three comparisons. The operator can select `max` explicitly before
switching to a model that supports that effort. No automatic fallback occurs.
The general `T3_OPENAI_MODEL` stays at `gpt-6-astra` with maximum effort for
project and foundation tasks.

When generation is enabled, the server checks that it can read the selected
model and run Blender. Provision model-read and Responses permissions for the
server key. The authenticated health endpoint shares checks for 30 seconds.
A new request fails before reserving T3 credits or daily capacity during a known
outage. An idempotent retry can still retrieve its accepted job. The model check
cannot verify the provider balance. A provider rejection during generation
temporarily pauses new workshop submissions for one minute. Check **Settings →
3D generation** for the selected model and the reason for an outage.

The optional `codex-local` provider must be selected explicitly for local use;
a missing API key never switches providers automatically.

## Native development without Docker

Preserve an existing root `.env`: it may already contain your API key and local
database configuration. Only create it from the example when it is absent:

```sh
pnpm install --frozen-lockfile
if [ ! -f .env ]; then cp .env.example .env; fi
```

Edit the existing `.env` to enable generation and select OpenAI/Astra using the
values above. For a new local installation, create the initial account once:

```sh
pnpm account bootstrap owner@example.com
```

Keep the API running in one terminal:

```sh
pnpm start:api
```

Start the full application in a second terminal:

```sh
pnpm --filter @t3-designer/web dev:full --host 127.0.0.1 --port 5173
```

Open the activation link in `artifacts/accounts/bootstrap-link.txt` if this is a
new account, then sign in at `http://127.0.0.1:5173`. This mode uses local SQLite
unless `T3_DATABASE_URL` is set.

Use the same hostname when returning. The browser keeps separate sessions and
preferences for `127.0.0.1` and `localhost`. In the full application, signing in
turns the home page into **My projects**. Only signed-out visitors see the demo.

Install Blender only if you want to generate assets, and set `BLENDER_BIN` if it is
not found on PATH or in the standard macOS application location. Demo browsing
never launches Blender.

Use these separate commands for manual generation sessions. `pnpm dev:full` and
`pnpm dev:api` use backend watch mode; source edits can restart the API and
interrupt an active job. Restart `start:api` yourself after changing `.env`, once
active jobs have finished.

Foundation attempts have a thirty-minute overall timeout by default, including
generation, rendering and review rounds. For local loopback development only,
`T3_FOUNDATION_TIMEOUT_MS=7200000` allows up to two hours overall so multiple
reviews can finish; individual hosted calls still have thirty-minute timeouts.
This override is rejected in production or with a non-loopback browser origin.

For a manual object check, sign in at `/app/assets`, create an object with the
required references, and inspect both the generated preview and the recorded
activity. Select the avatar to open **Settings**. The `/app/usage` link opens
the section with T3 attempts, provider models and tokens. The `/app/credits`
link opens application credits, which are separate from OpenAI billing.

## API funding and costs

An API key authenticates requests; the OpenAI organization holds the API balance.
In [OpenAI Billing](https://platform.openai.com/settings/organization/billing/overview),
select the organization used by your key, review its existing balance, and follow
the portal to add a payment method or credits. ChatGPT/Codex subscription usage
is [separate from API-key billing](https://learn.chatgpt.com/docs/pricing).

Check dollar costs in [OpenAI Usage](https://platform.openai.com/settings/organization/usage)
and current model and tool rates in [API pricing](https://developers.openai.com/api/docs/pricing).
Reasoning tokens count as output tokens. In organization or project settings,
spend alerts notify you while a hard spend limit stops affected API traffic;
see [spend limits](https://developers.openai.com/api/docs/guides/spend-limits).
Usage reporting and enforcement can lag while requests are in flight. Inspect
the organization balance and the project spending limit separately.

## Data and storage boundary

Compose persists accounts/projects in PostgreSQL and the workshop library in a
private volume. Workshop jobs and locks still use SQLite and require one API/worker
instance. Keep that volume together with the account/project database when
recovering an installation. Do not place either in the web root or Git.

An S3-compatible storage backend is a separate migration and is not implemented by
adding a MinIO container to this stack. The browser demo always loads its bundled
public models. Promoting a generated model into the public catalog requires an
explicit export, metadata sanitization, rights/provenance review and new hashes.

For remote hosting, use [the deployment contract](deployment.md); for the notice
and optional analytics, use [site configuration](__to_reconciliate/site-configuration.md).
