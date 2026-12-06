# GitOps Deploy Platform App

A small Fastify sample application for demonstrating Kubernetes GitOps deployments and continuous delivery, including controllable readiness and startup behavior.

## Run locally

Use Node.js 22 and run `npm ci`, then `npm start`. The app listens on port 3000 by default.
Node 22 is expected (see `.nvmrc`).

## CI

The GitHub Actions workflow runs lint and coverage tests, builds the container image, and applies a Trivy vulnerability gate. It pushes to GHCR only for pushes to `main`. The image is `ghcr.io/swapnajxd/gitops-platform-app`, tagged `sha-<7 chars>` for an immutable commit reference and `main` for the latest successful main build; it never uses `latest`. Dependabot updates dependencies weekly, and a weekly Trivy rescan checks the published `main` image.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `APP_VERSION` | `dev` | Displayed application version |
| `GIT_SHA` | `unknown` | Source revision |
| `BUILD_TIME` | `unknown` | Image build time |
| `APP_ENV` | `local` | Environment name |
| `GREETING` | `Hello from GitOps Deploy Platform` | Homepage greeting |
| `LOG_LEVEL` | `info` | Pino log level |
| `ENABLE_ADMIN` | `false` | Enable readiness control routes |
| `FAIL_ON_START` | `false` | Exit with code 1 before listening |
| `STARTUP_DELAY_MS` | `0` | Delay readiness after startup |
| `SHUTDOWN_GRACE_MS` | `5000` | Wait before closing during shutdown |

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Application information |
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe |
| `GET` | `/version` | Build and runtime metadata |
| `GET` | `/metrics` | Prometheus metrics |
| `POST` | `/admin/break-ready` | Mark not ready (admin enabled only) |
| `POST` | `/admin/fix-ready` | Mark ready (admin enabled only) |

## Part of GitOps Deploy Platform

- `gitops-platform-app` (this repository)
- `gitops-platform-config` (coming)
- `gitops-platform-infra` (coming)
