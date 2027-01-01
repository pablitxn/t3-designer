# Local release validation

Run the smallest useful test while editing. On a clean publication commit
run `pnpm ci:local --sign`. It selects the checks affected by the new inputs
and reuses the rest from a verified local report. Only the explicit
`ci:sync --push` command updates remote Git refs. Image publication and
deployment stay separate.

| Command | Scope |
| --- | --- |
| `pnpm test:layout` | Measured rooms, fixtures, kitchen geometry and walkthroughs in the working tree |
| `pnpm ci:browser` | Build both previews once and run the release Chromium selections with disposable accounts |
| `pnpm ci:local --plan` | Show the plan for the committed tree and the number of reusable groups |
| `pnpm ci:local` | Run affected groups without signing or publishing |
| `pnpm ci:local --sign` | Validate affected groups and sign the complete result, or verify an existing receipt for this commit |
| `pnpm ci:local --full` | Run every group regardless of cached results. Add `--sign` for a new unsigned commit. |
| `pnpm ci:verify artifacts/local-ci/run-EXAMPLE/release.json` | Verify the tag and the exact private image report before promotion |

Run `pnpm ci:sync origin gh` to check two application remotes without
writing. Add `--push` before the aliases only for an authorized publication.

Use the pinned pnpm version from `package.json`, Node 26, Python 3, Git and
GnuPG. The receipt integration test uses a disposable, isolated keyring.
Prepare the publishing workspace once with
`pnpm install --frozen-lockfile --ignore-scripts`. The outer pnpm command
checks that workspace. In its disposable clone, the runner invokes the
history and English audits directly with Node. A documentation-only
change with fresh evidence also runs the link test with Node and skips
dependency installation in the clone.
Install both Chromium variants with
`pnpm --filter @t3-designer/web exec playwright install chromium`.
Affected database and image checks need Docker with Linux amd64 support.
Dependency audits, image pulls and vulnerability updates require network access.

## What runs after an edit

The [input map](../../scripts/ci/impact.ts) computes one fingerprint per
group from committed paths, file modes, Git object IDs and the local tool
environment. A removal invalidates the old group. A move can invalidate
both the old and new groups. The preview command excludes uncommitted
edits and warns when the tree is dirty. A real release rejects a dirty tree.

| Change with fresh evidence | Local work |
| --- | --- |
| Guide or agent instructions | History, language and documentation link checks without package installation or Docker |
| Kitchen survey form | Cached workspace checks, full build audit, editor, home session and walkthrough browser files, and the full web image |
| Shared measurements, visit geometry or editor behavior | Related role, WebGL and workspace checks, plus affected images |
| Shared survey schema | Includes PostgreSQL recovery and the API image, in addition to the web consumers |
| One recognized browser spec | That spec or its role suite, its preview and workspace checks |
| Public asset catalog | Both web images, API image, storage checks and affected application tests |
| API implementation | Database, API image and browser consumers. Existing web images can be reused. |
| Lockfile, shared build settings, validation code or an unknown path | All groups |

The workspace check uses Turbo's own task caches. Checks run at the group
or file level. One changed line can affect multiple scenarios. The local
runner compares the names and bytes of the compiled demo files whenever
the workspace check runs. A changed output adds a demo browser check and
image scan even if only private source files changed. The displayed plan
precedes that comparison. History and English checks always run for a new
receipt. Links are checked by the workspace tests or directly with Node
when the workspace result can be reused. The hosted jobs also check
public source and history.

The runner searches up to 512 reachable commits for a local version 2
report with a valid tag signed by the currently authorized certificate.
It verifies the exact report digest before considering any entries. An
initial run, an incompatible format or a missing trusted report requires
all groups. Older receipts remain valid for their exact SHA but cannot
seed incremental runs. A changed input or a result older than 24 hours
requires a new check. Reuse preserves the original execution time and
source commit. Repeated edits cannot keep a stale result alive.
Unsigned reports are diagnostic only. Keep the private `artifacts/local-ci`
directory available in the checkout used for publication. Never commit it.

### If a small edit selects every group

Check `pnpm ci:local --plan` before starting the run. A plan with no
verified baseline can mean the checkout lacks the prior private report
or its matching signed Git tag. A new worktree has its own ignored files
even when it shares Git tags. Prefer validating in the existing trusted
checkout on the same host after reconciling its clean branch. Never
overwrite another task's changes to do this.

If the plan found a baseline, review the changed paths, the toolchain
and the age of the checks. Keep using the same pnpm entry point across
edits. Direct Node invocations can supply a different package manager
identity and invalidate otherwise identical inputs.

The group count describes the inputs covered
by signed results. It excludes the publication audits and does not
predict elapsed time. One 3D suite can take longer than several file
checks combined. Let the runner refresh anything it cannot verify.

A new feature can introduce a dependency across an existing group boundary.
Update the input map and its tests in the same change. When in doubt, use
`pnpm ci:local --full --sign` before signing a new commit. Existing signed
tags are immutable. Use `--full` alone for a diagnostic rerun.

The release runner checks out the commit in a temporary clone. It uses
the local pnpm store, Turbo cache, Node compile cache, Docker layers and
Trivy database. It runs source checks, preview builds and a database
restore independently. On machines with at least nine logical CPUs, a
focused run of the editor, home session or walkthrough files can use four
workers as soon as the full preview is ready. It overlaps the workspace
and image checks when the run needs neither WebGL nor PostgreSQL.
On machines with at least ten logical CPUs and 16 GiB of RAM, the
release checkout can also run the software WebGL and UI suites for a
role side by side. They share read-only previews and keep separate
loopback ports, API data and output directories. The two CPU-intensive
software renderers take turns in one lane. Image scans run one at a time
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
The first failed task prevents signing and stops new work. The runner
interrupts its own Playwright processes and waits for cleanup. Database
and image jobs already in progress finish their cleanup before returning.
Logs, inventories and image IDs stay under
`artifacts/local-ci/run-*`. Treat this directory as private.

## Publish the same commit once

For a trusted change, reconcile both main branches and review the final diff
before running any code with access to local tools. Run the tests on one
clean candidate. For an authorized publication, the push command checks
both remote tips itself before writing. Run the following only after
confirming both aliases and permission to fast-forward both main branches.

```sh
pnpm ci:local --sign && pnpm ci:sync --push origin gh
```

Retry the same command after an interrupted push. A current signed
receipt for the same commit skips validation and the sync command checks
which remote still needs an update.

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
  the exact private report. Each `images[target].revision` identifies the
  commit that built that particular image. Reused images retain the earlier
  revision, Docker ID and scanned config digest. Match each original image
  and its revision. If it is unavailable or the installation requires all
  labels to match the release SHA, validate a new candidate with `--full`.
  Local Docker IDs and registry manifest digests have
  different meanings. Validate the final registry digests and inventories
  using the [release checks](../security.md#browser-policy-and-releases),
  then follow the installation's promotion, health and recovery procedures.
