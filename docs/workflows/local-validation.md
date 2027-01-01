# Local release validation

Run the smallest useful test while editing. Run the complete release checks
once on the commit intended for publication. Only the explicit `ci:sync --push`
command updates remote Git refs. Image publication and deployment stay separate.

| Command | Scope |
| --- | --- |
| `pnpm test:layout` | Measured rooms, fixtures, kitchen geometry and walkthroughs in the working tree |
| `pnpm ci:browser` | Build both previews once and run the release Chromium selections with disposable accounts |
| `pnpm ci:local --plan` | Print all groups without running them |
| `pnpm ci:local` | Check a clean commit, including PostgreSQL, recovery, image inventories and runtime tests |
| `pnpm ci:local --sign` | Run the same checks and create a local signed tag, or verify an existing receipt for that commit |
| `pnpm ci:verify artifacts/local-ci/run-EXAMPLE/release.json` | Verify the tag and the exact private image report before promotion |

Run `pnpm ci:sync origin gh` to check two application remotes without
writing. Add `--push` before the aliases only for an authorized publication.

Use the pinned pnpm version from `package.json`, Node 26, Python 3 and Git.
Install dependencies with `pnpm install --frozen-lockfile --ignore-scripts`.
Install both Chromium variants with
`pnpm --filter @t3-designer/web exec playwright install chromium`.
The release command also requires Docker BuildKit with Linux amd64 support and
network access for dependency audits, image pulls and vulnerability data.

The release runner checks out the commit in a temporary clone. It uses
the local pnpm store, Turbo cache, Node compile cache, Docker layers and
Trivy database. It runs source checks, preview builds and a database
restore independently. The next groups share read-only previews and keep
separate API data and output directories. Image scans run one at a time
to bound disk use. The module-loading checks still use a development server.
On macOS, the runner probes WebGL2 in both Chromium variants before
using Metal for the editor and viewer. On machines with at least ten
logical CPUs it can run all three viewports for each role in parallel.
The runner falls back to software rendering if either probe fails.
Dedicated software rendering and WebGL-disabled scenarios keep their
original modes.
The web image builds static assets on the builder's native architecture.
The Nginx and API runtimes still target Linux amd64. BuildKit retains pnpm
stores separately for web and API installs.
Failures prevent signing. Logs, inventories and image IDs stay under
`artifacts/local-ci/run-*`. Treat this directory as private.

## Publish the same commit once

For a trusted change, reconcile both main branches and review the final diff
before running any code with access to local tools. Run the tests on one
clean candidate. The following example assumes that both aliases point to
the intended application repositories and allow a fast-forward to main.

```sh
pnpm ci:local --sign
pnpm ci:sync origin gh
# Only after authorization to update both main branches
pnpm ci:sync --push origin gh
```

The signing step requires GnuPG and access to the authorized operator's
signing key. The public verification [certificate](../../scripts/ci/local-signer.asc)
and [digest](../../scripts/ci/local-signers.txt) are versioned together.
No private key, passphrase or CI signing secret belongs in the checkout.
Review certificate updates with the operator before expiry. Validate the
fingerprint independently, confirm the public identity, update the normalized
certificate and its SHA-256 pin, then run a fresh validation. An environment
variable cannot replace the trusted certificate.

A successful run creates an annotated OpenPGP tag named
`local-ci/<40-character commit ID>`. It binds the commit, the full check set
and the SHA-256 of the private release report. The receipt is valid for 24
hours. The verifier rejects unsigned, stale and altered receipts. The
signature records the operator's attestation. Restrict signing to a
trusted checker. An existing tag is never overwritten. Use a new candidate
if a receipt has expired.

The sync command requires a clean checkout, a valid receipt and two
different remotes with matching fetch and push URLs. It checks both tips
and tag identities before pushing. It updates the branch and receipt
atomically per remote and reads both back. If a remote has moved, fetch
the new tip and reconcile it without rewriting published history. A retry
skips an already synchronized side. Preserve required reviews wherever
they apply. The command never changes branch protections.

For a reviewed branch, publish the tested candidate and its tag together
to the approved branch instead. A pull request must contain its current
base and match the merge preview. A merge that produces a different commit
needs a fresh validation before release. Review external contributions
in isolation before granting access to a trusted signing environment.

## Verify the result

- GitHub `check` and GitLab `verified-local` verify the receipt and audit
  the tag, reachable history, public source and technical English. An
  invalid or absent receipt fails promptly. The forges do not reinstall
  dependencies, launch browsers or rebuild images.
- GitLab `dependency-inventory` still publishes the lockfile inventory.
  Check the component set and advisories for the exact revision.
- Verify the source SHA and named job results on both forges. Do not rely
  on a historical job count. Fast-forward authorized clean checkouts to
  the same tip. A synchronized ref alone says nothing about deployment.
- Before a separately authorized deployment, run `pnpm ci:verify` with
  the exact private report. Use the checked images and match the scanned
  config digests. Local Docker IDs and registry manifest digests have
  different meanings. Validate the final registry digests and inventories
  using the [release checks](../security.md#browser-policy-and-releases),
  then follow the installation's promotion, health and recovery procedures.
