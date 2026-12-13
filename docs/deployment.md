# Deployment contract

T3 Designer has two build modes. `pnpm build:demo` produces a complete static
application without accounts or backend calls. `pnpm build:full` additionally
includes account routes and private project UI; it requires an independently
configured API. Both outputs are written to `apps/web/dist/`.

## Static demo

```sh
pnpm install --frozen-lockfile
pnpm build:demo
```

Publish `apps/web/dist/` on a static host. Serve missing model/image files as 404,
and route client-side page paths such as `/privacy` to `index.html`. No API key,
Blender process, database, S3 service, private repository or cluster access is
required. Included geometry and examples are generalized demonstration data;
consult the model documentation for provenance and approximation limits.

## Optional backend

Use `pnpm build:full` for the web application with account access. For local
development with Docker Compose, follow the [local backend guide](local-backend.md).

The API production contract is:

- `NODE_ENV=production`, `T3_PUBLIC_URL=https://your-site.example`, a dedicated
  PostgreSQL database/role in `T3_DATABASE_URL`, and an independently generated
  `T3_AUTH_SECRET` with at least 32 characters.
- Bind the API to a private address using `T3_API_HOST`. Serve it under `/api`
  on the same origin as the web application. Preserve Host and Origin.
- Mount persistent private storage at `T3_ACCOUNT_DATA_DIR` and
  `T3_ASSET_DATA_DIR`.
- Keep one API/worker instance while workshop jobs and locking use SQLite.
  PostgreSQL accounts/projects do not make the workshop horizontally scalable.
- Leave generation disabled until setting your own server-side API key, limits
  and storage budget. Billing is disabled unless separately configured/tested.
- Keep credentials in a secret manager.

Trust only verified proxy peers and restrict direct access to the API. Configure
their exact IP addresses in `T3_TRUSTED_PROXY_IPS`.

## Public profile and analytics

Supply [site-config.json](__to_reconciliate/site-configuration.md) from your instance configuration.
The file is browser-visible and contains only public notice/configuration data.
A missing profile keeps the neutral notice and analytics disabled. Configure
analytics proxy routes in the installation if you enable analytics.

Infrastructure manifests, actual domains, proxy trust, retention evidence and
release records belong to the operator's private repository. Public CI validates
the source and builds on ordinary runners.

## Validation and release

```sh
pnpm check
pnpm build:full
pnpm test:e2e:fast
pnpm test:analytics
pnpm test:accounts
pnpm test:demo
```

Install the pinned Playwright Chromium with
`pnpm --filter @t3-designer/web exec playwright install --with-deps chromium`.
Rendered WebGL coverage is available separately through `pnpm test:e2e:webgl`;
record the environment and browser used when retaining visual evidence.

Test the default demo with backend and operator networks unavailable. Test the
full mode with disposable accounts and your reverse proxy: activation/login,
project save/reload, cross-user isolation, invitation revocation, logout and API
responses marked `private, no-store`. Use the anonymous `/api/live` endpoint for
API liveness checks.

A release record should identify the exact source revision, test outcome,
configuration revision and recovery procedure. Preserve private project revisions
and asset IDs through storage/schema changes. A recovery copy of the relevant DB
and workshop must be verified before a migration; do not restore a DB in isolation
from its referenced artifacts or roll back authorization changes blindly.
