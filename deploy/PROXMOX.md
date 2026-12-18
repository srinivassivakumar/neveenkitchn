# Deploying on Proxmox (VM `naveenkitchen`)

## 1. Create the VM

| Stage | vCPU | RAM | Disk | Why |
|---|---|---|---|---|
| Setup / first build | 4 | 6-8 GB | 40 GB | `docker compose build` compiles two frontends and the API; it is the only heavy step |
| Steady state | 1-2 | 1-2 GB | 20 GB | The running app (Express + SQLite, ~100 live connections) is tiny |

Create the VM with 4 vCPU / 8 GB, finish setup, then shut down and lower CPU/RAM in Proxmox (VM → Hardware). Keep the disk; shrinking it is risky.

- OS: Ubuntu Server 24.04 LTS (or Debian 12).
- In VM → Options, enable **QEMU Guest Agent** and **Start at boot**. The guest agent is what makes the VM's IP, uptime and shutdown controls show up in the Proxmox dashboard.
- Name: `naveenkitchen`. Use SSH keys; do not reuse the setup password anywhere else, and change it after setup.

## 2. Install and start the app

```bash
sudo OWNER_PASSWORD='pick-a-strong-password' bash -c "$(curl -fsSL https://raw.githubusercontent.com/srinivassivakumar/neveenkitchn/main/deploy/setup-vm.sh)"
```

This installs Docker and the guest agent, clones the repo to `/opt/naveens-kitchen`, writes `.env` with a random `JWT_SECRET`, starts the stack, and enables two systemd timers:

- `nk-backup.timer`: nightly SQLite backup to `/var/backups/naveens-kitchen` (last 14 kept). Copy that folder off the VM too.
- `nk-update.timer`: every 10 minutes, pulls new commits from GitHub and redeploys only if something changed.

## 3. Monitoring and self-healing

- Docker `restart: unless-stopped` brings the app back after crashes and reboots.
- The image has a `HEALTHCHECK` on `/api/health`; the `autoheal` container restarts the app when it turns unhealthy (tested by pausing the container).
- Proxmox: tick **Start at boot**; with the guest agent the dashboard shows the VM as healthy/running.
- Point your uptime/dashboard tool at `GET /api/health` (returns `status`, `version`, `liveClients`, `uptime`).

## 4. Public access

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale funnel --bg 3000      # public https://<node>.<tailnet>.ts.net
```

Funnel has non-published bandwidth limits and only listens on ports 443/8443/10000. Load-test with ~150 live clients before launch. If you put CloudFront in front, use the Funnel URL as the origin, disable caching for `/api/*`, and raise the origin response timeout (the 15 s keep-alive covers the default).

The QR code and the Android app's `VITE_API_URL` must use that public https URL.
