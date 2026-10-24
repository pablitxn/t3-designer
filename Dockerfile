# A complete static demo is the default; WEB_MODE=full adds the optional account UI.
ARG NODE_IMAGE=node:24.22.1-bookworm@sha256:6449e19d8184d84062525b6a7524def03146c2cb04a7f08b076680d0e8e4240a
ARG NGINX_IMAGE=nginx:1.30.5-alpine@sha256:0985e772fb9f729e6fa0980da05fca5d9c468e870eed43071545afa9d2e27d94
FROM ${NODE_IMAGE} AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.15.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts
ARG WEB_MODE=demo
RUN case "$WEB_MODE" in demo|full) ;; *) exit 1 ;; esac \
    && pnpm --filter @t3-designer/web exec vite build --mode "$WEB_MODE"

FROM ${NGINX_IMAGE}
ARG OCI_REVISION=dev
ARG OCI_SOURCE=""
LABEL org.opencontainers.image.title="T3 Designer" \
      org.opencontainers.image.source="${OCI_SOURCE}" \
      org.opencontainers.image.revision="${OCI_REVISION}"

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/entrypoint.sh /usr/local/bin/t3-entrypoint
COPY docker/api-location.conf.template /etc/t3/api-location.conf.template
COPY scripts/ci/smoke-runtime.sh /app/scripts/ci/smoke-runtime.sh
RUN mkdir -p /etc/nginx/t3-http.d /etc/nginx/t3-server.d \
    && chmod 755 /usr/local/bin/t3-entrypoint \
    && test -s /etc/ssl/certs/ca-certificates.crt
COPY --from=build --chown=1000:1000 /app/apps/web/dist/ /usr/share/nginx/html/

USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O - http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/t3-entrypoint"]
CMD ["nginx", "-g", "daemon off;"]
