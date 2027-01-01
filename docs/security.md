# Operating security controls

These instructions apply to the full web application and its single API and
worker instance. The static demo uses the same browser policy. For installation
settings see [deployment](deployment.md) and [the local backend](local-backend.md).

## Sharing and address verification

An account invitation admits a person to the installation. It does not prove
that they control a mailbox or grant access to projects. A recipient must have
an active account with a verified address to receive a new project membership,
move from viewer to editor, or gain either optional permission. An unsuccessful
grant leaves access unchanged. The owner must try again after verification.

| Choice | What the recipient can do |
| --- | --- |
| Viewer | Read the saved design, notes and attached plans. |
| Editor | Also edit project content. The owner manages sharing. |
| Include planning and budget | See purchases, prices and suppliers. An editor can also change the plan. |
| Allow independent copies | Duplicate the saved project and plans, including planning only when permitted. |

New shares start with viewer access and both options off. Review the summary
before submitting. A recipient can retain whatever they see. An independent
copy survives loss of access and deletion of the original. Check notes and
images for sensitive details even when the budget is hidden. Administrator
status alone gives no access to private projects.

**Migration.** On the first schema upgrade existing memberships retain both
previous capabilities. No account is marked verified by the migration. Removing
a member or reducing existing rights does not require mailbox proof. A revoked
membership must meet the new rules to be granted again. The membership API
replaces a grant. Send both `canDuplicate` and `canViewBudget` explicitly.
Missing booleans default to false. Upgrade web and API together. An older API
would ignore these restrictions. Do not mix versions during an upgrade or
route traffic back to an older API over restricted memberships.

**Delivery.** In Settings → Security request a code, then confirm it from the
same account. A code is bound to the account and address, expires after 15
minutes, and can be used once. Cancellation and replacement invalidate it.
Allow a minute between requests. A failed delivery invalidates the code too.

- For self-service delivery, configure `T3_SMTP_HOST`, `T3_SMTP_USER`,
  `T3_SMTP_PASSWORD` and `T3_SMTP_FROM` on the server. Port 465 uses TLS
  directly. Other values of `T3_SMTP_PORT` require STARTTLS. Use a valid
  certificate and a dedicated sender. Partial configuration stops startup.
- To use operator delivery, leave every SMTP variable unset. Run
  `pnpm account verification recipient@example.test` or
  `pnpm local:account verification recipient@example.test` for Compose.
  The command reports a private file path. Deliver the code **only to that
  exact mailbox**, then remove the file promptly. Never post the code to a
  ticket, send it to a different address or read it to a caller. Restrict
  operator access to command history and the account directory.

## Administrative actions and activity

A recent sign-in or password confirmation in the same session is required for
sensitive administrative changes. After 15 minutes a write can return HTTP 428.
Confirm the password and explicitly repeat the action. Password confirmation
is a single factor. Administrator MFA, passkeys, enrollment and recovery remain
deferred. Keep operator and database access restricted separately.

Only active administrators can open Security activity. The application records
access to this history and to the user directory. Results are ordered by
UTC time and event ID, with 40 rows per page and a result filter. Review
denied and failed actions as well as successful changes. Identify accounts
by their account IDs. Events can include opaque actor, target and project IDs,
the action, result, role or tier, and permission flags. An unknown actor or a
server-side operation can have no actor ID. Do not add email addresses, IPs,
request URLs, invitation links, notes, images, passwords or codes to the log.

Account and membership changes record their event in the same transaction
where possible. Authentication, local files and budget notifications cross
store boundaries and can only report on a best-effort basis. Monitor storage
errors separately. This log is not a request log or an immutable ledger.
Malformed and rate-limited requests need not produce entries.

## Images and inference

New PNG, JPEG and WebP uploads are decoded, auto-oriented and re-encoded
without embedded GPS, EXIF, XMP, IPTC and color profiles. Limits are 5 MiB,
8,192 pixels per side and 24 megapixels. The service keeps pixel dimensions
after orientation. It can recompress a photograph or reject an oversized
result. Check fine plan annotations and scale before use. Existing library
images get a sanitized derivative on demand. Older original files remain
private on disk. Both provider adapters check attachments again, including
local preview renders. The local adapter removes staged files after a turn.

Review the data notice before starting inference. Metadata removal cannot hide
an address visible in a photograph or an identifying file name, URL or prompt.
Redact sensitive content before uploading. The local subscription adapter can
send data to its provider. It is restricted to local development.

### Daily limits

Hosted requests reserve input, output and possible search calls before dispatch.
These checks supplement credits and attempt quotas. The day starts at 00:00 UTC.
The defaults are 10,000,000 global tokens and 2,000,000 per user. Adjust
`T3_AI_GLOBAL_DAILY_TOKENS` and `T3_AI_USER_DAILY_TOKENS` for the installation.
`T3_AI_INPUT_RESERVE` defaults to 128,000 per turn. Leave room for the maximum
output and multiple review turns. A request exceeding either limit is refused.

To enable estimated USD limits, set all five positive values together.

| Variable | Unit |
| --- | --- |
| `T3_AI_GLOBAL_DAILY_USD` | USD per installation per day |
| `T3_AI_USER_DAILY_USD` | USD per user per day |
| `T3_AI_INPUT_USD_PER_MILLION` | USD per million input tokens |
| `T3_AI_OUTPUT_USD_PER_MILLION` | USD per million output tokens |
| `T3_AI_SEARCH_USD_PER_THOUSAND` | USD per thousand search calls |

Use the provider's current rates for the configured model. With these values
unset only token limits apply. Unknown measurements keep a conservative hold,
including after restart. Usage shows personal exposure and administrators can
see the global total. At 80% an alert is recorded. Blocks and warnings are
deduplicated per day and scope. Turn estimates, cached tokens, pricing changes
and unmeasured usage can differ from invoices. Configure independent provider
limits and billing notifications. Local subscription turns do not use this
hosted budget.

## Retention and deletion

The full application's privacy page describes private sharing, the security
log, image processing, provider transfers and generation retention. Update
all three translations and the policy version for material changes. A version
change requires a fresh choice before optional analytics resumes. Hosting,
operator contact and external retention statements come from the site profile.

| Data | Lifetime and cleanup |
| --- | --- |
| Security events | 90 days. The read cutoff applies immediately. Maintenance also caps unsuccessful unidentified events at 10,000. |
| Sessions, password confirmations, recovery codes, verification codes and rate limits | Remove expired database rows during maintenance. Delivery files use mode 0600. Verification and recovery files expire after 15 minutes and bootstrap files after 24 hours. |
| Invitations, redemptions and bootstrap records | Remove 90 days after invitation expiry. |
| Project, memberships, checkpoints, references and modeling history | Archiving preserves data. Permanent deletion removes project rows and queues cleanup of dependent workshop state and grants. Reconcile about every 30 seconds. |
| Conceptual generation inputs and history | Remove terminal jobs after 30 days or on project cleanup. Wait for in-flight work and credit settlement. Retain a hashed retry receipt for 90 more days. |
| Workshop assets, source references and independent copies | Retain while part of the creator's library or another project's independent copy. Deleting the source project does not erase the library. Review these separately for an erasure request. |
| Usage and credit accounting | Keep accounting IDs and measurements. Remove the project label on cleanup. Keep the current and preceding UTC day of budget reservations and warnings. |
| External logs, traces, mail and provider data | The operator owns retention and deletion at each destination. Document limits and verify expiry before enabling export. Avoid request bodies, raw paths, query strings, credentials and identifying labels. |

The API runs maintenance at startup and hourly. Monitor cleanup failures and
reconcile before declaring an erasure complete. Account suspension and project
archiving are reversible access changes. Neither erases data.

## Browser policy and releases

The [policy](../docker/content-security-policy.txt) is enforced by default in
the packaged web server. Apply it on static hosts as well, including errors and
assets. It permits WebAssembly for the 3D viewer, inline style attributes for
layout, local blob workers and OpenStreetMap tiles. It excludes general script
evaluation, inline scripts, framing and plugins. Keep `/tmp` writable for the
non-root server's generated configuration. For a staged compatibility check use
`T3_CSP_MODE=report-only` and inspect browser violations locally. This mode does
not enforce the policy or upload reports. Restore `enforce` before release.

Use a same-origin analytics proxy where possible. If a separate tracker and
collector are required, `T3_CSP_ANALYTICS_ORIGIN` accepts one trusted HTTPS
origin without a port or path. It authorizes scripts from that host. Confirm
consent and private-route exclusions separately. Do not send unredacted CSP
reports to a third party.

Before promoting a build, run the source checks in [deployment](deployment.md)
and the following on an isolated Docker runner with Node and a current advisory
database. Builds target Linux x86-64. The commands do not publish artifacts.

```sh
pnpm audit:dependencies
pnpm test:postgres
sh scripts/ci/check-runtime.sh demo
sh scripts/ci/check-runtime.sh full
sh scripts/ci/check-runtime.sh api
```

The PostgreSQL check starts an isolated loopback database, runs integration
tests and restores synthetic PostgreSQL, SQLite and plan data to fresh paths.
It does not read an installation's database or demonstrate its recoverability.
The dependency check covers production and the full lockfile. Both web outputs
must pass their publication audits. The [local release runner](workflows/local-validation.md)
saves each new scan, image identity and CycloneDX inventory in
`artifacts/local-ci/run-*/security/<target>`. A reused image retains its
original build revision and config digest in the signed report. Find its
scan under that original run and verify the identity before promotion.
A new source receipt does not relabel an existing image. The GitLab
`dependency-inventory` job generates a lockfile inventory without a Docker daemon.
Download `artifacts/security/workspace.cdx.json` from the exact release job within
seven days. Compare its resolved components with the release lockfile and
review the reported advisories. The runtime gate separately matches the scan and
SBOM to the exported image configuration digest. It requires an OS inventory,
checks Node and Python coverage for the API, and blocks an unsupported OS
or any critical or high advisory, including unpatched ones. Review every
remaining advisory. Document any proposed
exception with the affected version, rationale, compensating controls, owner,
approval and expiry. There is no automatic bypass.

- For an existing release, pull the exact repository digest first and pass
  `repository@sha256:…` as the second argument to the image check. Compare the
  approved source and build provenance with that digest, the desired deployment
  and the running platform image ID. A local rebuild cannot prove this match.
- Verify required checks, network policy enforcement, restricted egress, proxy
  trust, log minimization and CSP headers at the actual ingress. Exercise
  uploads, maps, 3D, sign-in, mail and optional analytics with test data.
- Quiesce writes for a coordinated recovery point across PostgreSQL, workshop
  SQLite databases and private files. Rehearse restore to an isolated instance.
  Verify grants, attachments, accounting, pending operations and revocation
  before resuming traffic. Keep release and recovery evidence private.
