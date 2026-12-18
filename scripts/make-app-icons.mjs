// Builds every app icon from the real logo (packages/ui/src/assets/logo.png):
// the full Naveen's Kitchen logo (pan, flame and wordmark) centred on the brand cream.
//   customer PWA : apps/customer-pwa/public/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
//   Android app  : apps/owner-app/android/app/src/main/res/mipmap-*/ic_launcher*.png (+ adaptive foreground)
// Usage: node scripts/make-app-icons.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL("../" + p, import.meta.url));
const CREAM = { r: 0xfc, g: 0xf5, b: 0xea, alpha: 1 };
const LOGO = root("packages/ui/src/assets/logo.png");

const MASTER = 1024;

/** The full logo, centred on a transparent MASTER x MASTER canvas,  = share of the width it may use. */
async function markLayer(fillW) {
  const w = Math.round(MASTER * fillW);
  const logo = await sharp(LOGO).resize({ width: w, kernel: "lanczos3" }).toBuffer();
  const h = (await sharp(logo).metadata()).height;
  return sharp({ create: { width: MASTER, height: MASTER, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: logo, left: Math.round((MASTER - w) / 2), top: Math.round((MASTER - h) / 2) }])
    .png()
    .toBuffer();
}

const withBg = async (layer) => sharp({ create: { width: MASTER, height: MASTER, channels: 4, background: CREAM } }).composite([{ input: layer }]).png().toBuffer();

const anyLayer = await markLayer(0.92); // regular icons
const safeLayer = await markLayer(0.6); // maskable / adaptive: stays inside the 66% safe zone
const anyIcon = await withBg(anyLayer);
const maskableIcon = await withBg(safeLayer);

const out = async (buf, size, file) => {
  mkdirSync(file.replace(/[\\/][^\\/]+$/, ""), { recursive: true });
  await sharp(buf).resize(size, size, { kernel: "lanczos3" }).png().toFile(file);
};

// ---- customer PWA
const pub = root("apps/customer-pwa/public/");
await out(anyIcon, 192, pub + "icon-192.png");
await out(anyIcon, 512, pub + "icon-512.png");
await out(maskableIcon, 512, pub + "icon-maskable-512.png");
await out(anyIcon, 180, pub + "apple-touch-icon.png");
await out(anyIcon, 64, pub + "favicon.png");

// ---- Android launcher icons
const res = root("apps/owner-app/android/app/src/main/res/");
const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const adaptive = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
for (const [d, s] of Object.entries(legacy)) {
  await out(anyIcon, s, `${res}mipmap-${d}/ic_launcher.png`);
  const round = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}" fill="#fff"/></svg>`);
  const sq = await sharp(anyIcon).resize(s, s, { kernel: "lanczos3" }).png().toBuffer();
  await sharp(sq).composite([{ input: round, blend: "dest-in" }]).png().toFile(`${res}mipmap-${d}/ic_launcher_round.png`);
}
for (const [d, s] of Object.entries(adaptive)) {
  await out(safeLayer, s, `${res}mipmap-${d}/ic_launcher_foreground.png`);
}
console.log("icons written: PWA (192, 512, maskable, apple, favicon) + Android (legacy, round, adaptive foreground)");
