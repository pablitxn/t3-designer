#!/bin/sh
set -eu
umask 077
policy=$(cat /etc/t3/content-security-policy.txt)
case "${T3_CSP_MODE:-enforce}" in
  enforce) header=Content-Security-Policy ;;
  report-only) header=Content-Security-Policy-Report-Only ;;
  *) echo 'Invalid CSP mode' >&2; exit 1 ;;
esac
# Default to a same-origin tracker. A cross-origin installation must opt in
# to one concrete HTTPS host for its script and collector. Never trust a URL
# supplied through the browser or a site profile as an executable origin.
if [ -n "${T3_CSP_ANALYTICS_ORIGIN:-}" ]; then
  case "$T3_CSP_ANALYTICS_ORIGIN" in
    *[!a-zA-Z0-9.:/-]*) echo 'Invalid analytics origin' >&2; exit 1 ;;
  esac
  printf '%s' "$T3_CSP_ANALYTICS_ORIGIN" | grep -Eq '^https://[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$' || {
    echo 'Expected a single HTTPS analytics origin without a port or path' >&2; exit 1;
  }
  policy=$(printf '%s' "$policy" | sed "s|script-src 'self'|script-src 'self' $T3_CSP_ANALYTICS_ORIGIN|;s|connect-src 'self'|connect-src 'self' $T3_CSP_ANALYTICS_ORIGIN|")
fi
printf 'add_header %s "%s" always;\n' "$header" "$policy" > /tmp/t3-csp.conf
if [ -n "${T3_API_UPSTREAM:-}" ]; then
  # An operator-controlled authority only: never interpolate Nginx directives.
  case "$T3_API_UPSTREAM" in
    *[!a-zA-Z0-9._:-]*) echo 'T3_API_UPSTREAM contains invalid characters' >&2; exit 1 ;;
  esac
  printf '%s' "$T3_API_UPSTREAM" | grep -Eq '^[a-zA-Z0-9][a-zA-Z0-9._-]*:[0-9]{1,5}$' || {
    echo 'T3_API_UPSTREAM must be a hostname:port authority' >&2; exit 1;
  }
  upstream_port=${T3_API_UPSTREAM##*:}
  [ "$upstream_port" -ge 1 ] && [ "$upstream_port" -le 65535 ] || {
    echo 'T3_API_UPSTREAM port must be between 1 and 65535' >&2; exit 1;
  }
  export T3_API_UPSTREAM
  envsubst "\${T3_API_UPSTREAM}" < /etc/t3/api-location.conf.template > /tmp/t3-api.conf
else
  printf '%s\n' 'location = /api { return 404; }' 'location ^~ /api/ { return 404; }' > /tmp/t3-api.conf
fi
exec "$@"
