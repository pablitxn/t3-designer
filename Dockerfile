# Local development image. WEB_MODE=full adds the optional account UI.
ARG NODE_IMAGE=node:26.15.1-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be
ARG NGINX_IMAGE=nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce
# Only static assets cross into the target image. Run Vite and gzip on the
# builder's native CPU even when the deployment uses a different architecture.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json scripts/ci/install-pnpm.mjs ./
RUN node install-pnpm.mjs /opt/t3-pnpm
ENV PATH="/opt/t3-pnpm:${PATH}"
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/asset-schema/package.json packages/asset-schema/package.json
COPY packages/scene-model/package.json packages/scene-model/package.json
COPY packages/scene-schema/package.json packages/scene-schema/package.json
COPY packages/geometry/package.json packages/geometry/package.json
RUN --mount=type=cache,id=t3-web-pnpm,target=/pnpm/store \
    pnpm install --store-dir /pnpm/store --prefer-offline --frozen-lockfile --ignore-scripts
# Backend and Blender edits leave the bundled web layer reusable.
COPY tsconfig.base.json ./
COPY docker/content-security-policy.txt docker/
COPY assets/scenes/t3-project.json assets/scenes/
COPY packages/ packages/
COPY apps/web/ apps/web/
ARG WEB_MODE=demo
# Build lossless variants once. Keep the originals for identity requests.
RUN case "$WEB_MODE" in demo|full) ;; *) exit 1 ;; esac \
    && pnpm --filter @t3-designer/web exec vite build --mode "$WEB_MODE" \
    && cd apps/web/dist \
    && find assets models demo-assets -type f -size +1023c \
       \( -name '*.glb' -o -name '*.js' -o -name '*.css' -o -name '*.wasm' \) \
       -exec gzip -6 -n -k -- {} +

FROM ${NGINX_IMAGE}
# Apply signed security fixes within the pinned Alpine release.
RUN apk upgrade --no-cache

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker/entrypoint.sh /usr/local/bin/t3-entrypoint
COPY docker/api-location.conf.template /etc/t3/api-location.conf.template
COPY docker/content-security-policy.txt /etc/t3/content-security-policy.txt
COPY scripts/ci/smoke-runtime.sh /app/scripts/ci/smoke-runtime.sh
RUN mkdir -p /etc/nginx/t3-http.d /etc/nginx/t3-server.d \
    && chmod 755 /usr/local/bin/t3-entrypoint \
    && test -s /etc/ssl/certs/ca-certificates.crt
COPY --from=build --chown=1000:1000 /app/apps/web/dist/ /usr/share/nginx/html/

ARG OCI_REVISION=dev
ARG OCI_SOURCE=""
LABEL org.opencontainers.image.title="T3 Designer" \
      org.opencontainers.image.source="${OCI_SOURCE}" \
      org.opencontainers.image.revision="${OCI_REVISION}"
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O - http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/usr/local/bin/t3-entrypoint"]
CMD ["nginx", "-g", "daemon off;"]
