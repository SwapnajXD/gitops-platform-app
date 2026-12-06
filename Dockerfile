FROM node:22.23.5-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Remove package managers and their bundled dependencies from runtime.
RUN npm ci --omit=dev && npm cache clean --force && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

FROM node:22.23.5-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/node_modules ./node_modules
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
