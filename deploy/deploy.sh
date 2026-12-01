#!/bin/sh
# Builds the committed backend and frontend on this machine and runs them on the server.
# Usage: ./deploy.sh user@host [ssh key]
# The server has too little memory to build, so the images are built here for its CPU
# (PLATFORM, default linux/amd64) and copied over SSH. The server keeps its own .env.
set -eu

host=$1
key=${2:-$HOME/.ssh/id_ed25519}
platform=${PLATFORM:-linux/amd64}
deploy_dir=$(cd "$(dirname "$0")" && pwd)
backend=$(cd "$deploy_dir/.." && pwd)
frontend=$(cd "$deploy_dir/../../frontend" && pwd)

remote() { ssh -i "$key" -o BatchMode=yes "$host" "$@"; }

if ! docker info >/dev/null 2>&1; then
  echo "Docker isn't running on this Mac. Open Docker Desktop and run the deploy again." >&2
  exit 1
fi

# Only committed code goes out, so the server always matches a commit
for repo in "$backend" "$frontend"; do
  if [ -n "$(git -C "$repo" status --porcelain)" ]; then
    echo "Uncommitted changes in $repo, commit or stash them first." >&2
    exit 1
  fi
done
echo "Deploying backend $(git -C "$backend" rev-parse --short HEAD), frontend $(git -C "$frontend" rev-parse --short HEAD) to $host"

docker buildx build --platform "$platform" --load -t ets-api:deploy "$backend"
docker buildx build --platform "$platform" --load -t ets-web:deploy "$frontend"

# New migrations run when the API starts, so take a backup first
remote 'mkdir -p ~/ets/deploy && ~/ets/deploy/backup.sh'

scp -q -i "$key" "$deploy_dir/compose.yml" "$deploy_dir/Caddyfile" "$deploy_dir/backup.sh" "$host:ets/deploy/"

for service in api web; do
  echo "Copying the $service image"
  docker save "ets-$service:deploy" | gzip | remote "gunzip | docker load -q && docker tag ets-$service:deploy employment-tracking-system-$service:latest"
done

remote 'cd ~/ets/deploy && docker compose up -d --no-build && docker image prune -f >/dev/null'

echo "Waiting for the API"
for attempt in $(seq 1 30); do
  if remote 'port=$(grep -E "^HTTP_PORT=" ~/ets/deploy/.env | cut -d= -f2); curl -fsS -o /dev/null -H "Host: localhost" "http://127.0.0.1:${port:-80}/api/health/live"'; then
    remote 'cd ~/ets/deploy && docker compose ps --format "{{.Service}} {{.Status}}"'
    echo "Deployed."
    exit 0
  fi
  sleep 3
done

echo "The API didn't come up, recent logs:" >&2
remote 'cd ~/ets/deploy && docker compose logs api --tail 30' >&2
exit 1
