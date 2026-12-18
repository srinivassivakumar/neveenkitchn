// Generates the canteen QR code (PNG + print-ready SVG) for a URL.
// Usage: node scripts/make-qr.mjs https://your-public-url/
import QRCode from "qrcode";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const url = process.argv[2];
if (!url || !/^https:\/\//.test(url)) {
  console.error("usage: node scripts/make-qr.mjs https://your-public-url/");
  process.exit(1);
}

const dir = fileURLToPath(new URL("../assets/qr/", import.meta.url));
mkdirSync(dir, { recursive: true });
const opts = { errorCorrectionLevel: "H", margin: 4, color: { dark: "#2B2D31", light: "#FFFFFF" } };

await QRCode.toFile(dir + "naveens-kitchen-qr.png", url, { ...opts, width: 1200 });
await QRCode.toFile(dir + "naveens-kitchen-qr.svg", url, { ...opts, type: "svg" });
console.log(`QR for ${url} written to assets/qr/`);
