#!/bin/bash
# SQLite database passes an integrity check (read-only, safe while the app is running).
docker exec naveens-kitchen node -e "
const D = require('better-sqlite3');
const db = new D('/data/kitchen.db', { readonly: true });
process.exit(db.pragma('quick_check', { simple: true }) === 'ok' ? 0 : 1);
"
