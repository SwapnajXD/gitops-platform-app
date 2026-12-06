FROM node:22.16.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22.16.0-alpine AS runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src/ ./src/
ARG VERSION=dev
ARG GIT_SHA=unknown
ARG BUILD_TIME=unknown
ENV APP_VERSION=${VERSION} GIT_SHA=${GIT_SHA} BUILD_TIME=${BUILD_TIME}
LABEL org.opencontainers.image.source="https://github.com/SwapnajXD/gitops-platform-app" \
      org.opencontainers.image.title="GitOps Deploy Platform App" \
      org.opencontainers.image.licenses="MIT"
EXPOSE 3000
USER 10001
CMD ["node","src/index.js"]
