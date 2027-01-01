# Deployment contract

T3 Designer has two build modes. `pnpm build:demo` produces a complete static
application without accounts or backend calls. `pnpm build:full` additionally
includes account routes and private project UI; it requires an independently
configured API. Both outputs are written to `apps/web/dist/`.

Review the [security and migration guide](security.md) before upgrading. Keep
the web application and API on compatible versions. Validate both the final
image digest and its inventory before deployment.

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
release records belong to the operator's private repository. Hosted checks
verify the signed local result and the public source boundary.

## Validation and release

Run `pnpm ci:local --sign` on the clean publication candidate. The
[local validation guide](workflows/local-validation.md) explains how the
runner selects affected checks and retains each image's build revision.
Publication, final digest checks and deployment remain separate operator actions.

Linux image builders install the native pnpm executable from
the platform archive. This avoids launching the shell fallback through Turbo.
When updating `packageManager`, update the version and the SHA-512 digests for
both Linux architectures in `scripts/ci/install-pnpm.mjs`. Verify each against
the corresponding npm registry integrity value before running the build.
Workspace installs use the frozen lockfile with dependency scripts disabled.
For diagnostics, individual local checks are also available.

```sh
pnpm audit:dependencies
pnpm audit:english
pnpm audit:history
pnpm check
pnpm build:full --outDir artifacts/ci-full
pnpm audit:full
pnpm test:e2e:fast
pnpm test:analytics
pnpm test:accounts
pnpm test:demo
```

The full build uses a separate output directory to keep the audited demo
intact. For packaged deployments run the [database and image
checks](security.md#browser-policy-and-releases) as well.

Install the pinned Playwright Chromium with
`pnpm --filter @t3-designer/web exec playwright install --with-deps chromium`.
Use `pnpm test:e2e:webgl` for rendered WebGL checks during development.
To test the browser policy with the production bundler, run the following
from the repository root. The QA build exposes the active React Three Fiber
module for the tests. Keep it separate from the published build.

```sh
(cd apps/web && node ci-webgl.mjs)
CI=true T3_CI_PREBUILT=true pnpm test:e2e:webgl
```

For direct Playwright invocations, also set `T3_QA_WEBGL=true` when running
only the rendered tests. Record the environment and browser with the results.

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
