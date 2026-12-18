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

## 5. AWS CloudFront in front (as deployed)

Customers reach `https://d142zvqo4sj9pg.cloudfront.net`; CloudFront forwards to the Funnel address of the VM (`https://naveen.tail9671e7.ts.net`).

| Path | Behaviour |
|---|---|
| `/api/menu` | Cached 2 s at the edge (the app sends `s-maxage=2`); all methods allowed so the owner's `PUT` still passes through |
| `/api/*` | Never cached; all methods; viewer headers (including `Authorization`) forwarded |
| everything else | Cached per the app's headers; HTML, `sw.js` and the manifest are `no-cache` |

**Why polling, not live streams:** Tailscale Funnel dropped about half of 100 simultaneous long-lived SSE streams. The customer app therefore checks the menu every ~5 s and CloudFront absorbs the load. A change reaches customers in about 2-8 s. Load test (100 customers, 3 live changes, 60 s hold): 300/300 updates delivered, 0 drops, p95 7.1 s; 300 customers also passed with the VM at under 1% CPU.

```bash
# re-run the load test any time (publishes real changes, then restores the menu)
OWNER_USER=naveen OWNER_PASS=... MODE=poll RAMP_MS=50 node scripts/load-test.mjs https://<cloudfront-url> 100 3 60
```

Keep `s-maxage` low: it is also how long an edge may show the previous menu after Naveen presses Update menu.

## 6. How it plugs into the server's monitor and auto-fix (as deployed, VM 116 `naveen`)

The Proxmox host runs `/opt/pve-monitor` for every VM. For this project it is wired in at four levels:

| Level | What | Speed |
|---|---|---|
| App down | `urlwatch` probes `http://<tailscale-ip>:3000/api/health` (fallback to `192.168.1.116`). After 2 failures it runs `systemctl restart naveens-kitchen` inside the VM through the QEMU guest agent and verifies | noticed in ~25 s, back ~20 s later (tested) |
| Public address down | `public_checks` "naveen-public" probes `https://naveen.tail9671e7.ts.net/api/health` from the internet side; restarts `naveen-funnel`, then `tailscaled` if it persists | a few minutes |
| Project functions | `pve-manifest` + `/etc/pve-manifest.d/10-naveen.json`: menu API, login path, database integrity, backup freshness, timers, CloudFront edge; plus host-side checks of the CloudFront landing page, `/api/menu` and `/owner/` | each main monitor cycle |
| VM stopped | main monitor starts it (`should_run`). That timer is **hourly** on this server, so a fully stopped VM can wait up to an hour | up to 1 h |

Reinstall or repair the VM side at any time: `sudo bash /opt/naveens-kitchen/deploy/install-monitoring.sh`.

- **Address:** `192.168.1.116`, static through the Proxmox cloud-init drive (`qm set 116 --ipconfig0 ip=192.168.1.116/24,gw=192.168.1.1`). Make a DHCP reservation for it in the router so no other device can take it.
- **Sizing:** set by the server's own `onboard-vm.sh` (2 vCPU / 2 GB floor that grows under load), not by hand.
- **Backups:** the VM is in the nightly Proxmox backup job; the in-VM nightly SQLite copy (`/var/backups/naveens-kitchen`) is a second, faster restore point.
- **CloudFront is not auto-repaired** on purpose: an AWS-side problem must not trigger tailscaled restarts. It is checked (alert only) from the manifest.
