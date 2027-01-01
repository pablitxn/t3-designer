#!/bin/sh
# Build locally or check an already pulled release by its immutable digest.
# Nothing is published. Only the public DB download process has network access.
set -eu
target=$1
case "$target" in
  api|full|demo) ;;
  *) echo 'Expected api, full or demo' >&2; exit 2 ;;
esac
scanner='aquasec/trivy:0.77.0@sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36'
report=${T3_SECURITY_REPORT_DIR:-artifacts/security}/$target
mkdir -p "$report"
report=$(cd "$report" && pwd)
# Keep the scanner's bind mounts under the shared report directory. Docker
# Desktop cannot always mount the host's per-user temporary directory.
scratch=$(mktemp -d "$report/.scan-XXXXXXXX")
trap 'rm -rf "$scratch"' EXIT
if [ "$#" = 1 ]; then
  if [ "$target" = api ]; then
    set -- --file Dockerfile.api
  else
    set -- --file Dockerfile --build-arg "WEB_MODE=$target"
  fi
  if [ -n "${T3_OCI_REVISION:-}" ]; then
    test "$T3_OCI_REVISION" = "$(git rev-parse --verify HEAD)"
    set -- "$@" --build-arg "OCI_REVISION=$T3_OCI_REVISION"
  fi
  docker build --platform linux/amd64 --iidfile "$scratch/iid" "$@" .
  ref=$(cat "$scratch/iid")
elif [ "$#" = 2 ] && printf '%s' "$2" | grep -Eq '^[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}$'; then
  ref=$2
else
  echo 'An existing release must use a pinned repository digest' >&2; exit 2
fi
id=$(docker image inspect --format '{{.Id}}' "$ref")
test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$ref")" = linux/amd64
if [ -n "${T3_OCI_REVISION:-}" ]; then
  test "$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$ref")" = "$T3_OCI_REVISION"
fi
printf '%s\n' "$ref" "$id" > "$report/image.txt"

# Never give the scanner a Docker socket, checkout, registry credentials or
# application secrets. Download the database before exposing the image archive.
cache=${T3_TRIVY_CACHE_DIR:-$scratch/cache}
mkdir -p "$cache"
cache=$(cd "$cache" && pwd)
scanner_run() {
  docker run --rm --user "$(id -u):$(id -g)" --cap-drop=ALL --security-opt=no-new-privileges \
    --env HOME=/tmp --env TRIVY_DISABLE_TELEMETRY=true "$@"
}
scanner_run -v "$cache:/cache" "$scanner" image --cache-dir /cache --download-db-only --no-progress
docker image save --platform linux/amd64 --output "$scratch/image.tar" "$id"
# The scanner runs without privileges. The enclosing scratch directory stays
# private even when the host and Docker VM map file owners differently.
chmod 0444 "$scratch/image.tar"
# Docker may name a manifest index, while Trivy reports the selected image's
# config digest. Read it directly from the same immutable export that we scan.
tar -xOf "$scratch/image.tar" manifest.json > "$report/manifest.json"
scanner_run --network none -v "$cache:/cache" -v "$scratch/image.tar:/image.tar:ro" \
  -v "$report:/report" "$scanner" image --input /image.tar --timeout 15m --no-progress \
  --cache-dir /cache --skip-db-update --skip-java-db-update --offline-scan --scanners vuln \
  --list-all-pkgs --format json --output /report/scan.json
scanner_run --network none -v "$report:/report" "$scanner" convert --format cyclonedx \
  --output /report/sbom.cdx.json /report/scan.json
node scripts/ci/check-image.ts "$report" "$target"

if [ "$target" = api ]; then
  set -- scripts/ci/smoke-api-runtime.mjs
else
  set -- sh /app/scripts/ci/smoke-runtime.sh
fi
docker run --rm --platform linux/amd64 --network none --read-only --tmpfs /tmp:rw,nosuid,nodev,size=1g \
  --cap-drop=ALL --security-opt=no-new-privileges --env HOME=/tmp "$id" "$@"
