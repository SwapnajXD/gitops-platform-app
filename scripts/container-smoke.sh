#!/usr/bin/env bash
set -euo pipefail

image="${1:?usage: container-smoke.sh IMAGE[:TAG]}"
name="gitops-platform-smoke-${RANDOM}-${RANDOM}"
port="${SMOKE_PORT:-18080}"
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --name "$name" -p "127.0.0.1:${port}:3000" \
  -e APP_VERSION=smoke -e GIT_SHA=smoke-test -e APP_ENV=smoke \
  -e LOG_LEVEL=silent "$image" >/dev/null

for attempt in $(seq 1 30); do
  if curl --fail --silent "http://127.0.0.1:${port}/readyz" >/dev/null; then
    break
  fi
  if [ "$attempt" -eq 30 ]; then
    docker logs "$name"
    exit 1
  fi
  sleep 1
done

curl --fail --silent "http://127.0.0.1:${port}/" | grep -q 'GitOps Deploy Platform'
curl --fail --silent "http://127.0.0.1:${port}/healthz" | grep -q 'ok'
curl --fail --silent "http://127.0.0.1:${port}/readyz" | grep -q 'ready'
curl --fail --silent "http://127.0.0.1:${port}/version" | grep -q 'smoke-test'
curl --fail --silent "http://127.0.0.1:${port}/metrics" | grep -q 'process_cpu'

uid="$(docker exec "$name" id -u)"
test "$uid" = 10001

docker stop --time 10 "$name" >/dev/null
test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" = 0
echo "Container smoke test passed: endpoints, non-root uid=$uid, graceful stop."
