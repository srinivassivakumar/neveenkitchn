#!/usr/bin/env bash
# Consistent online backup of the SQLite database; keeps the last 14 copies.
set -euo pipefail
BACKUP_DIR="${BACKUP_DIR:-/var/backups/naveens-kitchen}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
# The container image has no sqlite3 CLI, so use node + better-sqlite3's online backup API.
docker exec naveens-kitchen node -e "
const D=require('better-sqlite3');
new D('/data/kitchen.db').backup('/data/backup-tmp.db').then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})"
docker cp naveens-kitchen:/data/backup-tmp.db "$BACKUP_DIR/kitchen-$STAMP.db"
docker exec naveens-kitchen rm -f /data/backup-tmp.db
ls -1t "$BACKUP_DIR"/kitchen-*.db | tail -n +15 | xargs -r rm -f
echo "backup written: $BACKUP_DIR/kitchen-$STAMP.db"
