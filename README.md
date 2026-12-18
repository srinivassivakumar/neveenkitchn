# Naveen's Kitchen

Live menu for Naveen's canteen. Naveen edits the menu in an Android app; customers scan a QR code and see the current menu instantly (installable PWA or plain website).

```
apps/
  backend/       Express + SQLite (Drizzle) + SSE live updates + JWT login
  owner-app/     React + Vite + Tailwind, packaged as an Android APK with Capacitor
  customer-pwa/  React + Vite + Tailwind + PWA (QR landing page and live menu)
packages/
  types/         Shared types, input validation, time formatting
  ui/            Shared logo, theme and the "sri" watermark
deploy/          VM setup, backup and auto-update scripts
```

## Run locally

```bash
npm install
cp .env.example .env            # then edit the values
docker compose up -d --build    # app on http://localhost:3000
```

Development without Docker (needs `JWT_SECRET`, `OWNER_USERNAME`, `OWNER_PASSWORD` in the environment):

```bash
npm run dev:backend    # API on :3000
npm run dev:pwa        # customer app on :5173
npm run dev:owner      # owner app on :5174
npm test               # backend tests
```

> The customer PWA build runs service-worker tooling that fails when the checkout path contains an apostrophe (for example `C:\Naveen's\...`). Build in Docker or from a path without one.

## How it behaves

- `GET /api/menu` public; `PUT /api/menu` owner only. One **Update menu** press replaces the whole menu and bumps `version`.
- `GET /api/menu/events` is a Server-Sent Events stream: customers get the new menu instantly. The server sends a keep-alive comment every 15 s so proxies don't close the stream.
- `GET /api/health` for monitoring.
- Availability times are plain labels; dishes are never removed automatically.
- Login is limited to 10 attempts / 15 min per IP. The owner account is created on first start from `OWNER_USERNAME` / `OWNER_PASSWORD` and the password can then be changed in the app.

## Android APK (owner)

```bash
cd apps/owner-app
# VITE_API_URL must be the public https URL of the server
VITE_API_URL=https://your-public-url npm run build
npx cap add android      # first time only
npx cap sync android
cd android && ./gradlew assembleDebug   # APK under app/build/outputs/apk/debug/
```

Sideload the APK onto Naveen's phone. No Play Store account is needed. Keep any release keystore out of git and back it up.

## Deploy

See [deploy/PROXMOX.md](deploy/PROXMOX.md).
