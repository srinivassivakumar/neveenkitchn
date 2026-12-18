// Crops the brand logo out of a mockup/photo and makes the background transparent.
// Usage: node scripts/make-logo.mjs <source.png> <left> <top> <width> <height>
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [src, left, top, width, height] = process.argv.slice(2);
if (!src || !height) {
  console.error("usage: node scripts/make-logo.mjs <source.png> <left> <top> <width> <height>");
  process.exit(1);
}

const { data, info } = await sharp(src)
  .extract({ left: +left, top: +top, width: +width, height: +height })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

// Background colour = top-left pixel. Alpha grows with distance from it, so anti-aliased edges stay smooth.
const [br, bg, bb] = [data[0], data[1], data[2]];
for (let i = 0; i < data.length; i += 4) {
  const d = Math.max(Math.abs(data[i] - br), Math.abs(data[i + 1] - bg), Math.abs(data[i + 2] - bb));
  data[i + 3] = Math.min(255, Math.max(0, (d - 6) * 6));
}

const out = fileURLToPath(new URL("../packages/ui/src/assets/", import.meta.url));
mkdirSync(out, { recursive: true });
await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
  .trim()
  .png()
  .toFile(out + "logo.png");
console.log("wrote packages/ui/src/assets/logo.png");
