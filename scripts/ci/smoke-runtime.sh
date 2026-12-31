#!/bin/sh
set -eu
[ "$(id -u)" = 1000 ]
T3_CSP_MODE=report-only T3_CSP_ANALYTICS_ORIGIN=https://metrics.example.test /usr/local/bin/t3-entrypoint nginx -t
grep -Fq 'Content-Security-Policy-Report-Only' /tmp/t3-csp.conf
grep -Fq "script-src 'self' https://metrics.example.test 'wasm-unsafe-eval';" /tmp/t3-csp.conf
grep -Fq "connect-src 'self' https://metrics.example.test " /tmp/t3-csp.conf
for bad in http://metrics.example.test https://metrics.example.test/path 'https://*.example.test' 'https://a.test https://b.test'; do
  if T3_CSP_ANALYTICS_ORIGIN="$bad" /usr/local/bin/t3-entrypoint true 2>/dev/null; then
    echo 'Accepted an invalid analytics origin' >&2; exit 1
  fi
done
/usr/local/bin/t3-entrypoint nginx -t
/usr/local/bin/t3-entrypoint nginx -g 'daemon off;' &
server_pid=$!
cleanup() {
  kill "$server_pid" 2>/dev/null || true
  wait "$server_pid" 2>/dev/null || true
}
trap cleanup EXIT
wait_for_health() {
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if wget -q -O /tmp/t3-health http://127.0.0.1:8080/healthz; then
      grep -qx ok /tmp/t3-health
      return
    fi
    kill -0 "$server_pid"
    sleep 1
  done
  return 1
}
wait_for_health
check_policy() {
  grep -Fiq "Content-Security-Policy: default-src 'none'; script-src 'self' 'wasm-unsafe-eval';" /tmp/t3-headers
  grep -Fiq "frame-ancestors 'none'" /tmp/t3-headers
  grep -Fiq 'X-Frame-Options: DENY' /tmp/t3-headers
  grep -Fiq 'Referrer-Policy: no-referrer' /tmp/t3-headers
  grep -Fiq 'X-Content-Type-Options: nosniff' /tmp/t3-headers
  [ "$(grep -ic 'X-Content-Type-Options:' /tmp/t3-headers)" = 1 ]
  grep -Fiq 'Permissions-Policy: camera=(), geolocation=(), microphone=()' /tmp/t3-headers
}
wget -S -O /tmp/t3-index http://127.0.0.1:8080/ 2>/tmp/t3-headers
check_policy
grep -q '<div id="root"></div>' /tmp/t3-index
wget -q -O /tmp/t3-privacy http://127.0.0.1:8080/privacy
cmp /tmp/t3-index /tmp/t3-privacy
for path in /app /app/security /login /invite /recover; do
  wget -S -O /tmp/t3-spa "http://127.0.0.1:8080$path" 2>/tmp/t3-headers
  check_policy
  cmp /tmp/t3-index /tmp/t3-spa
done
wget -q -O /tmp/t3-manifest http://127.0.0.1:8080/models/current/manifest.json
grep -q 'fridge-freezer' /tmp/t3-manifest
wget -q -O /tmp/t3-demo-catalog http://127.0.0.1:8080/demo-assets/catalog.json
grep -q 'dyvlinge-v2' /tmp/t3-demo-catalog
wget -q -O /tmp/t3-demo-model http://127.0.0.1:8080/demo-assets/strandmon-v1/model.glb
[ -s /tmp/t3-demo-model ]
wget -q -O /tmp/t3-demo-preview http://127.0.0.1:8080/demo-assets/strandmon-v1/preview.png
[ -s /tmp/t3-demo-preview ]
# Compare the negotiated bytes with an ordinary client, including behind a proxy.
entry=$(sed -n 's|.*src="\(/assets/[^"]*\.js\)".*|\1|p' /tmp/t3-index | head -n 1)
test -n "$entry"
for path in "$entry" /models/current/fridge-freezer.glb /demo-assets/strandmon-v1/model.glb; do
  wget -q --header='Accept-Encoding: identity' -O /tmp/t3-identity "http://127.0.0.1:8080$path"
  printf 'GET %s HTTP/1.1\r\nHost: localhost\r\nAccept-Encoding: gzip\r\nVia: 1.1 local\r\nConnection: close\r\n\r\n' "$path" \
    | nc -w 4 127.0.0.1 8080 > /tmp/t3-response
  sed '/^[[:space:]]*$/q' /tmp/t3-response > /tmp/t3-headers
  grep -q '^HTTP/1.1 200 ' /tmp/t3-headers
  grep -Fiq 'Content-Encoding: gzip' /tmp/t3-headers
  grep -Fiq 'Vary: Accept-Encoding' /tmp/t3-headers
  check_policy
  size=$(awk 'tolower($1) == "content-length:" { print $2 + 0 }' /tmp/t3-headers)
  test "$size" -lt "$(wc -c < /tmp/t3-identity)"
  tail -c "$size" /tmp/t3-response | gzip -dc > /tmp/t3-inflated
  cmp /tmp/t3-identity /tmp/t3-inflated
done
# The generic demo image has neither backend nor analytics upstreams.
for path in /models/missing.glb /demo-assets/missing.glb /demo-assets/strandmon-v1/request.json /models/current/fridge-freezer.glb.gz \
            /umami/api/websites /umami/ /api/me /umami/script.js /umami/api/send; do
  # BusyBox wget stops reading after a non-2xx status line.
  printf 'GET %s HTTP/1.1\r\nHost: 127.0.0.1:8080\r\nConnection: close\r\n\r\n' "$path" \
    | nc -w 4 127.0.0.1 8080 > /tmp/t3-response
  sed '/^[[:space:]]*$/q' /tmp/t3-response > /tmp/t3-headers
  grep -q '^HTTP/1.1 404 ' /tmp/t3-headers
  check_policy
done
kill -0 "$server_pid"
printf '%s\n' 'Static image smoke passed: nonroot, health, routes, models, gallery; API and analytics disabled.'

# Run a loopback-only upstream with the same response headers as the API.
# Check the effective policy on a proxied denial, including duplicate fields.
cleanup
sed '/^http {$/a\
  server { listen 127.0.0.1:8787; add_header Cache-Control no-store always; add_header X-Content-Type-Options nosniff always; return 401; }
' /etc/nginx/nginx.conf > /tmp/t3-proxy-test.conf
T3_API_UPSTREAM=127.0.0.1:8787 /usr/local/bin/t3-entrypoint nginx -c /tmp/t3-proxy-test.conf -g 'daemon off;' &
server_pid=$!
wait_for_health
# BusyBox nc half-closes as soon as stdin ends. Keep the write side open
# until the upstream request completes or Nginx records a client disconnect.
{ printf 'GET /api/me HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n'; sleep 1; } \
  | nc -w 4 127.0.0.1 8080 > /tmp/t3-response
sed '/^[[:space:]]*$/q' /tmp/t3-response > /tmp/t3-headers
grep -q '^HTTP/1.1 401 ' /tmp/t3-headers
check_policy
grep -Fiq 'Cache-Control: private, no-store' /tmp/t3-headers
[ "$(grep -ic 'Cache-Control:' /tmp/t3-headers)" = 1 ]
printf '%s\n' 'The proxy returned one copy of each required header on the API denial.'
