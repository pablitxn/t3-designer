# Local release validation

Run the smallest useful test while editing. Run the complete release checks
once on the commit intended for publication. Nothing in these commands
pushes Git refs, uploads images or updates an installation.

| Command | Scope |
| --- | --- |
| `pnpm test:layout` | Measured rooms, fixtures, kitchen geometry and walkthroughs in the working tree |
| `pnpm ci:browser` | Build both previews once and run the hosted Chromium selections with disposable accounts |
| `pnpm ci:local --plan` | Print all groups without running them |
| `pnpm ci:local` | Check a clean commit, including PostgreSQL, recovery, image inventories and runtime tests |
| `pnpm ci:local --sign` | Run the same checks and create a local signed tag, or verify an existing receipt for that commit |
| `pnpm ci:verify artifacts/local-ci/run-EXAMPLE/release.json` | Verify the tag and the exact private image report before promotion |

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
The web image builds static assets on the builder's native architecture.
The Nginx and API runtimes still target Linux amd64. BuildKit retains pnpm
stores separately for web and API installs.
Failures prevent signing. Logs, inventories and image IDs stay under
`artifacts/local-ci/run-*`. Treat this directory as private.

## Enable signed reuse

Hosted checks are the default. The signer list ships empty. Enabling reuse
requires explicit approval of the release signer, CI configuration and the
operator workflow that consumes the result. A signature is the operator's
attestation. Anyone with the signing key can make that attestation.

1. Select a dedicated OpenPGP certificate with an identity approved for
   publication. Keep the private key on the trusted validation host.
2. Load the **public** ASCII-armored certificate into
   `T3_LOCAL_CI_PUBLIC_KEY` locally. Review its identity and the Git tagger
   name and email before publishing any tag. The following prints only the
   normalized public certificate digest.

   ```sh
   export T3_LOCAL_CI_PUBLIC_KEY="$(gpg --armor --export "$APPROVED_FINGERPRINT")"
   node --input-type=module -e 'import {sha256} from "./scripts/ci/local-proof.ts"
     console.log(sha256(process.env.T3_LOCAL_CI_PUBLIC_KEY.trim().replaceAll("\r\n","\n")))'
   ```

3. Review the digest as a separate change to
   [local-signers.txt](../../scripts/ci/local-signers.txt) using full hosted
   checks. Configure the identical public certificate as a GitHub Actions
   repository variable and a GitLab CI variable with the same name.
   Never supply private keys or passphrases to either workflow. If a
   protected variable is unavailable on a review branch, keep the full
   hosted checks for that branch.
4. Require the operator's release check to accept either the complete
   hosted result or a verified local result with the matching private
   report. Update any consumer that assumes a fixed number of jobs.
   Preserve existing review, branch, inventory and deployment requirements.

## Validate and hand off

For GitLab review branches that opt in, include the trailer
`Local-Validation: required` on a line of its own in the candidate commit.
Choose the trailer before running validation. Keep the branch up to date
with its target. Run `pnpm ci:local --sign` on a trusted, clean checkout.
The receipt binds the full 40-character commit ID, check set and SHA-256
of the private report. It expires after 24 hours. An existing tag is never
overwritten. A rejected or expired receipt requires a fresh candidate
or the full hosted path.

When publication is authorized, send the candidate and the annotated tag
`refs/tags/local-ci/<commit>` together to each forge. Use an atomic push
to the approved branch and preserve the existing review process. An
authorized GitLab default-branch push can request verification explicitly
with the push option `-o ci.variable=T3_LOCAL_CI=1`. That option requires
a valid receipt even if the public key or tag is missing. Neither a
trailer nor a push option can establish a successful result on its own.

| Event | Decision |
| --- | --- |
| GitHub push to main | Verify an available tag for the exact tip when the public key is configured. Otherwise run the hosted matrix. |
| GitHub same-repository pull request | Require the signed head to include the base and the synthetic merge to have exactly the expected parents and the same tree. Otherwise run the hosted matrix. |
| GitLab opted-in branch or same-project detached merge request | Verify the exact checked-out commit and keep the independent dependency inventory. |
| Fork review, manual workflow or ordinary unmarked GitLab push | Run the hosted checks. GitLab divides its five browser groups between two lanes. |
| Invalid proof on a selected verification path | Fail the gate. Investigate before retrying. |

Both verifiers audit the tag, reachable history, source files and English
prose. An actual merge, rebase or squash that changes the commit ID needs
its own validation. Prefer an approved fast-forward when available. Keep
the full hosted path wherever the review policy requires it.

Before deploying, run `pnpm ci:verify` with the private report path. Use
the checked images and match their scanned config digests. Local Docker
IDs and registry manifest digests have different meanings. Validate the
final immutable registry digests and inventories using the
[release checks](../security.md#browser-policy-and-releases), then follow
the installation's normal promotion, health and recovery procedures.
