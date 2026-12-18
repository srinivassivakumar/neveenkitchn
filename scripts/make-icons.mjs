// Renders apps/customer-pwa/public/icon.svg to the PNG sizes the PWA manifest needs.
// Usage: node scripts/make-icons.mjs   (needs the `sharp` dev dependency)
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const pub = (f) => fileURLToPath(new URL(`../apps/customer-pwa/public/${f}`, import.meta.url));
const svg = readFileSync(pub("icon.svg"));
for (const size of [192, 512]) {
  await sharp(svg).resize(size, size).png().toFile(pub(`icon-${size}.png`));
}
console.log("icons written");
