#!/bin/sh
# Both forges accept only the exact, signed local result. No package install.
set -eu
test "$#" -eq 1
test "$1" = "$(git rev-parse --verify HEAD)"
ref="refs/tags/local-ci/$1"
git show-ref --verify --quiet "$ref" || git fetch --no-tags origin "$ref:$ref"
node scripts/ci/local-proof.ts --commit "$1"
node scripts/audit/audit_public_history.mjs "$ref"
node scripts/audit/audit_public_artifacts.mjs
node scripts/audit/audit_english.mjs
