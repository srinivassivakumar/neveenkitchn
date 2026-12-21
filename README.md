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

## Downloads

- **Owner Android app (debug build):** [latest release](https://github.com/srinivassivakumar/neveenkitchn/releases/latest) -> `NaveensKitchen-owner-debug.apk`. Sideload it on Naveen's phone. It talks to the live server through CloudFront and needs the owner login.
- **Print-ready QR code:** same release (`naveens-kitchen-qr.png`) or `assets/qr/` in this repo.
- **Live site:** https://d142zvqo4sj9pg.cloudfront.net/ (customers) and https://d142zvqo4sj9pg.cloudfront.net/owner/ (owner).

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

- Menu has four meals (Breakfast, Lunch, Snacks, Dinner). A dish can be in several meals; each meal has its own time window and on/off switch. The customer app marks the meal whose window contains the device clock as Live; overlapping windows are rejected (400). Apps older than meals still work: a PUT without `meals` keeps the saved meal setup.
- `GET /api/menu` public; `PUT /api/menu` owner only. One **Update menu** press replaces the whole menu and bumps `version`.
- Customers poll `GET /api/menu` about every 5 s; it is cached for 2 s at the CDN, so a change shows up in roughly 2-8 s and 100+ customers cost the server almost nothing. `GET /api/menu/events` (Server-Sent Events, keep-alive every 15 s) remains for direct connections but is not used through the free Funnel tunnel.
- `GET /api/health` for monitoring.
- Availability times are plain labels; dishes are never removed automatically.
- Login is limited to 10 attempts / 15 min per IP. The owner account is created on first start from `OWNER_USERNAME` / `OWNER_PASSWORD` and the password can then be changed in the app.

## Android APK (owner)

The Android project is committed in `apps/owner-app/android`. Requirements: JDK 21 and the Android SDK (platform 35). Build from a folder path **without an apostrophe**.

```bash
export JAVA_HOME=<jdk-21>  ANDROID_HOME=<android-sdk>
cd apps/owner-app
VITE_API_URL=https://d142zvqo4sj9pg.cloudfront.net npm run build   # the public URL is baked into the app
npx cap sync android
cd android && ./gradlew assembleDebug        # gradlew.bat on Windows
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Sideload the APK onto Naveen's phone (no Play Store account needed). The project sets `adjustMarginsForEdgeToEdge: "force"` and dark status-bar icons so the app is not drawn under the Android 15 status bar. Keep any release keystore out of git and back it up.

## QR code

`npm run qr -- https://d142zvqo4sj9pg.cloudfront.net/` writes `assets/qr/naveens-kitchen-qr.png` and `.svg`. Regenerate it if the public URL ever changes.

## Deploy

See [deploy/PROXMOX.md](deploy/PROXMOX.md).
