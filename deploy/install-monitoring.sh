#!/usr/bin/env bash
# Installs the services and the monitoring description used by the Proxmox monitor
# (/opt/pve-monitor on the host: URL watch -> restart_services via the guest agent, manifest checks).
# Run inside the VM as root from the repo checkout:  sudo bash deploy/install-monitoring.sh
# Idempotent.
set -euo pipefail
cd "$(dirname "$0")/vm"

command -v jq >/dev/null || { apt-get update -y && apt-get install -y jq; }

install -m 0644 naveens-kitchen.service naveen-funnel.service /etc/systemd/system/
install -d -m 0755 /usr/local/lib/naveens-kitchen/checks /etc/pve-manifest.d
install -m 0755 checks/*.sh /usr/local/lib/naveens-kitchen/checks/
install -m 0755 pve-manifest /usr/local/bin/pve-manifest
install -m 0644 10-naveen.json /etc/pve-manifest.d/10-naveen.json

systemctl daemon-reload
systemctl enable --now naveens-kitchen.service naveen-funnel.service

# the backup-fresh check needs at least one backup; make the first one now
if ! find /var/backups/naveens-kitchen -name 'kitchen-*.db' 2>/dev/null | grep -q .; then
  /usr/local/bin/nk-backup || true
fi
echo "monitoring installed; manifest:"
/usr/local/bin/pve-manifest | jq -c '{services, checks: [.checks[].name], urls: [.urls[].name]}'
