# GitOps Deploy Platform App

A small Fastify sample application for demonstrating Kubernetes GitOps deployments and continuous delivery, including controllable readiness and startup behavior. The service exposes release identity and telemetry so a deployment can be checked against reviewed Git desired state.

The [primary project README](https://github.com/SwapnajXD/gitops-platform-config#readme) documents the complete delivery architecture, accepted deployments, observability, rollback evidence and limitations.

This application belongs to an independent, reproducible GitOps project. Its historical Kubernetes acceptance deployment temporarily used the HomeLab Hermes cluster for learning and testing; continued hosting is not part of project completion. Screenshots and acceptance results are historical evidence, not a current service-status report.

## Run locally

Use Node.js 22 and run `npm ci`, then `npm start`. The app listens on port 3000 by default.
Node 22 is expected (see `.nvmrc`). For watch mode use `npm run dev`.

```sh
npm ci
npm run dev
# In another terminal:
curl -fsS http://localhost:3000/healthz
curl -fsS http://localhost:3000/readyz
curl -fsS http://localhost:3000/version
curl -fsS http://localhost:3000/metrics
```

`npm run lint` and `npm test` run the local lint and coverage checks.

## Runtime architecture

`src/config.js` reads and validates runtime configuration. `src/main.js` starts the Fastify server from `src/server.js`, with readiness state in `src/state.js`; `src/index.js` is the process entry point. Pino emits JSON logs to stdout and prom-client exports HTTP counters/histograms and process metrics. Startup delay and shutdown handling change readiness independently from liveness. SIGTERM marks the service unready, waits the configured grace period, and closes the server. The homepage and `/version` expose build/environment metadata.

The shared Helm chart, resource/security controls, ingress, namespaces and DeployLab integration live in the config repository. This repository contains the reference Node application; DeployLab is a separate application/image.

## CI

The GitHub Actions workflow runs lint and coverage tests, builds the container image, and applies a Trivy vulnerability gate. It pushes to GHCR only for pushes to `main`. The image is `ghcr.io/swapnajxd/gitops-platform-app`, tagged `sha-<full commit SHA>` for traceability and `main` for the latest successful main build; deployment identity uses the verified immutable digest. It never publishes `latest`. Dependabot updates dependencies weekly, and a weekly Trivy rescan checks the published `main` image.

After successful publication and digest verification, the workflow opens
separate dev and prod promotion PRs in the config repository. It never writes
config `main`, approves a PR, or merges one. A current-source check prevents
outdated builds from creating promotion branches. Configure
`CONFIG_REPO_DEPLOY_KEY` as a write deploy key limited to the config repository
for feature-branch pushes, and `CONFIG_REPO_PR_TOKEN` as a fine-grained token
with only that repository's Pull requests read/write and Metadata read access.
Protect config `main` against direct pushes and require human review plus the
`gitops/promotion-policy` status; grant no automation bypass. Argo CD reconciles
only after a reviewed merge while the project Applications are registered. Keep the Argo read-only repository key separate;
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
| `GREETING` | `Hello from GitOps Deploy Platform test 1` | Homepage greeting |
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

Inspect OCI metadata and a published manifest digest without printing credentials (set `SOURCE_SHA` to the full published source commit first):

```sh
docker image inspect "$IMAGE" --format '{{json .Config.Labels}}'
docker buildx imagetools inspect "ghcr.io/swapnajxd/gitops-platform-app:sha-${SOURCE_SHA}" --format '{{json .Manifest}}'
```

The immutable manifest digest reported by GHCR is the image identity; tags remain human-readable pointers. The Dockerfile pins both stages to the verified Node `22.23.5-alpine` multi-platform index digest while retaining the readable tag. To update it, select the desired official Node version tag, verify its full index digest from Docker Hub/registry metadata (and architecture manifests), update both `FROM` references together, then build, smoke-test and scan before merging.

## Execute a container

After the local build above:

```sh
docker run --rm --name gitops-app -p 127.0.0.1:3000:3000 \
  --read-only --cap-drop ALL --security-opt no-new-privileges \
  -e APP_ENV=local gitops-platform-app:local
```

The runtime image runs Node directly as UID/GID 10001; npm and build tooling are removed. Use the localhost endpoint checks above. For a published image, replace the local tag with `ghcr.io/swapnajxd/gitops-platform-app@sha256:<verified-digest>`; obtain the complete digest from publication evidence rather than copying a mutable tag.

## Configuration integration and promotion

The [config repository](https://github.com/SwapnajXD/gitops-platform-config) records `image.tag` and `image.digest` in `envs/dev/values.yaml` and `envs/prod/values.yaml`. Helm selects `repository@digest` when a digest is populated. A full-SHA tag is traceability metadata and is not a substitute for the immutable digest.

CI creates separate dev/prod PRs after successful publication. Accept development and verify it, then review production promotion of that same image; no rebuild is required. The config repository's trusted base-branch policy checks approved source freshness and registry digest, and publishes `gitops/promotion-policy` for the exact PR head. A reviewed merge is reconciled only while the project Applications remain registered on a target cluster. After teardown, repository activity alone does not recreate a detached root Application. CI does not deploy directly to Kubernetes.

[Rollback and trusted policy](https://github.com/SwapnajXD/gitops-platform-config/blob/main/docs/promotion-policy.md) support exact historical environment references with explicit rollback metadata. The accepted development demonstration was A → B → A → B while production stayed on A. Source-to-image provenance is not fully established by these controls; signed build provenance and atomic cross-repository freshness are not claimed.

## Deployment lifecycle

The application can run locally, as a container, or through the retained Kubernetes manifests on a supplied cluster. The platform lifecycle includes registering GitOps, validating a deployment, retiring it and redeploying later. Keep the release digests and historical evidence when retiring cluster resources; no application rebuild is required merely to reproduce an available accepted image.

Use the config [teardown and redeployment runbook](https://github.com/SwapnajXD/gitops-platform-config/blob/main/docs/teardown-redeployment.md) for ownership inventory, root reconciliation, shared-service boundaries and new verification. The operator verified teardown on 2026-12-13: the project deployment was retired and shared HomeLab services retained. That result is recorded from supplied evidence; the documentation agent did not perform teardown or repeat live checks. For an interview deployment, restore repository/observer access, NodePort protection and monitoring as the runbook describes; the retained Grafana dashboard alone does not supply live telemetry. Historical screenshots/results and all limitations remain preserved.

## Project documentation

- [Primary architecture, setup and evidence](https://github.com/SwapnajXD/gitops-platform-config#readme)
- [Infrastructure bootstrap](https://github.com/SwapnajXD/gitops-platform-infra#readme)
