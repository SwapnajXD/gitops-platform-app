# GitOps Deploy Platform App

A small Fastify sample application for demonstrating Kubernetes GitOps deployments and continuous delivery, including controllable readiness and startup behavior.

## Run locally

Use Node.js 22 and run `npm ci`, then `npm start`. The app listens on port 3000 by default.
Node 22 is expected (see `.nvmrc`).

## CI

The GitHub Actions workflow runs lint and coverage tests, builds the container image, and applies a Trivy vulnerability gate. It pushes to GHCR only for pushes to `main`. The image is `ghcr.io/swapnajxd/gitops-platform-app`, tagged `sha-<full commit SHA>` for traceability and `main` for the latest successful main build; deployment identity uses the verified immutable digest. It never uses `latest`. Dependabot updates dependencies weekly, and a weekly Trivy rescan checks the published `main` image.

After successful publication and digest verification, the workflow opens
separate dev and prod promotion PRs in the config repository. It never writes
config `main`, approves a PR, or merges one. A current-source check prevents
outdated builds from creating promotion branches. Configure
`CONFIG_REPO_DEPLOY_KEY` as a write deploy key limited to the config repository
for feature-branch pushes, and `CONFIG_REPO_PR_TOKEN` as a fine-grained token
with only that repository's Pull requests read/write and Metadata read access.
Protect config `main` against direct pushes and require human review plus the
`verify-image-promotion` check; grant no automation bypass. Argo CD reconciles
only after a reviewed merge. Keep the Argo read-only repository key separate;
CI has no Kubernetes credentials.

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

## Container build and verification

Build one local image with release metadata (requires Docker Buildx):

```sh
IMAGE=gitops-platform-app:local
VERSION="$(node -p "require('./package.json').version")"
GIT_SHA="$(git rev-parse --short=7 HEAD)"
BUILD_TIME="$(date -u +%FT%TZ)"
docker buildx build --load -t "$IMAGE" \
  --build-arg VERSION="$VERSION" \
  --build-arg GIT_SHA="$GIT_SHA" \
  --build-arg BUILD_TIME="$BUILD_TIME" .
./scripts/container-smoke.sh "$IMAGE"
```

The smoke check verifies the homepage, `/healthz`, `/readyz`, `/version`, `/metrics`, UID 10001 and clean SIGTERM shutdown. CI builds once; main-branch builds push the tested image after smoke and vulnerability scan, while pull requests build locally without registry write permission. CI uploads Trivy JSON and SPDX SBOM evidence.

Inspect OCI metadata and a published manifest digest without printing credentials:

```sh
docker image inspect "$IMAGE" --format '{{json .Config.Labels}}'
docker buildx imagetools inspect ghcr.io/swapnajxd/gitops-platform-app:sha-<commit> --format '{{json .Manifest}}'
```

The immutable manifest digest reported by GHCR is the image identity; tags remain human-readable pointers. The Dockerfile pins both stages to the verified Node `22.23.5-alpine` multi-platform index digest while retaining the readable tag. To update it, select the desired official Node version tag, verify its full index digest from Docker Hub/registry metadata (and architecture manifests), update both `FROM` references together, then build, smoke-test and scan before merging.

## Part of GitOps Deploy Platform

- `gitops-platform-app` (this repository)
- `gitops-platform-config`
- `gitops-platform-infra`
