# syntax=docker/dockerfile:1

# Stage 1: production dependencies only
FROM node:22.23.5-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: runtime image
FROM node:22.23.5-alpine AS runtime

# npm, npx, corepack and yarn are not needed at runtime. They ship their own
# dependencies, which scanners flag, so remove them from the final image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
# package.json is required at runtime for "type": "module"
COPY package.json ./
COPY src/ ./src/

ARG VERSION=dev
ARG GIT_SHA=unknown
ARG BUILD_TIME=unknown
ENV APP_VERSION=${VERSION} GIT_SHA=${GIT_SHA} BUILD_TIME=${BUILD_TIME}

LABEL org.opencontainers.image.source="https://github.com/SwapnajXD/gitops-platform-app" \
      org.opencontainers.image.title="GitOps Deploy Platform App" \
      org.opencontainers.image.licenses="MIT"

EXPOSE 3000
USER 10001:10001
CMD ["node","src/index.js"]
