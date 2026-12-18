#!/usr/bin/env bash
# Redeploys only when GitHub has new commits on the tracked branch.
set -euo pipefail
cd "${APP_DIR:-/opt/naveens-kitchen}"
git fetch --quiet origin
LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse '@{u}')"
if [ "$LOCAL" != "$REMOTE" ]; then
  git pull --ff-only
  docker compose up -d --build
  docker image prune -f >/dev/null
  echo "updated $LOCAL -> $(git rev-parse HEAD)"
fi
