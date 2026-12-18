#!/usr/bin/env bash
# One-shot setup for the Proxmox VM "naveenkitchen" (Ubuntu 24.04 / Debian 12).
# Run as a sudo-capable user:  curl -fsSL <raw url of this file> | sudo bash
# or:                          sudo bash deploy/setup-vm.sh
#
# Idempotent: safe to re-run. It never overwrites an existing .env.
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/srinivassivakumar/neveenkitchn.git}"
APP_DIR="${APP_DIR:-/opt/naveens-kitchen}"

echo "==> Installing Docker, git, qemu-guest-agent (Proxmox dashboard visibility)"
apt-get update -y
apt-get install -y ca-certificates curl git qemu-guest-agent unattended-upgrades
systemctl enable --now qemu-guest-agent
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "==> Fetching the app from ${REPO_URL}"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

if [ ! -f .env ]; then
  echo "==> Creating .env (random JWT secret; set OWNER_PASSWORD below)"
  : "${OWNER_PASSWORD:?Run as: sudo OWNER_PASSWORD='choose-one' bash deploy/setup-vm.sh}"
  umask 077
  cat > .env <<EOF
JWT_SECRET=$(head -c 48 /dev/urandom | base64 | tr -d '\n/+=')
OWNER_USERNAME=${OWNER_USERNAME:-naveen}
OWNER_PASSWORD=${OWNER_PASSWORD}
HOST_PORT=3000
EOF
fi

echo "==> Starting the app (restart policy + autoheal are in docker-compose.yml)"
docker compose up -d --build

echo "==> Nightly backup + auto-update timers"
install -m 0755 deploy/backup.sh /usr/local/bin/nk-backup
install -m 0755 deploy/update.sh /usr/local/bin/nk-update
cat > /etc/systemd/system/nk-backup.service <<'EOF'
[Unit]
Description=Naveen's Kitchen SQLite backup
[Service]
Type=oneshot
ExecStart=/usr/local/bin/nk-backup
EOF
cat > /etc/systemd/system/nk-backup.timer <<'EOF'
[Unit]
Description=Nightly Naveen's Kitchen backup
[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/nk-update.service <<EOF
[Unit]
Description=Pull latest Naveen's Kitchen from GitHub and redeploy
[Service]
Type=oneshot
Environment=APP_DIR=$APP_DIR
ExecStart=/usr/local/bin/nk-update
EOF
cat > /etc/systemd/system/nk-update.timer <<'EOF'
[Unit]
Description=Check GitHub for new Naveen's Kitchen versions
[Timer]
OnBootSec=5min
OnUnitActiveSec=10min
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now nk-backup.timer nk-update.timer

echo "==> Monitoring services and checks for the Proxmox monitor"
bash "$APP_DIR/deploy/install-monitoring.sh"

echo "==> Done. Health check:"
sleep 5
curl -fsS "http://127.0.0.1:3000/api/health" && echo
echo "Next: install Tailscale (https://tailscale.com/download) and run: tailscale funnel --bg 3000"
