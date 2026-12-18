// Lengthens the pan handle in the logo so the wok no longer reads as a lamp at small sizes.
// Reads packages/ui/src/assets/logo-base.png (the plain crop made by make-logo.mjs) and writes logo.png.
import sharp from "sharp";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../packages/ui/src/assets/", import.meta.url));
const EXTRA = 64; // pixels added on the left for the longer handle
const DARK = "#263132"; // sampled from the "K" of Kitchen

const { data, info } = await sharp(dir + "logo-base.png").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

// Erase the old short stub end (the blob at the far left of the handle).
for (let y = 108; y <= 131; y++) {
  for (let x = 0; x <= 15; x++) data[(y * W + x) * 4 + 3] = 0;
}

const W2 = W + EXTRA;
const base = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
  .extend({ left: EXTRA, background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

// New handle: same angle as the old one, continued up and to the left from where the old stub was cut.
const sx = 16 + EXTRA, sy = 126.5; // start (joins the remaining thin stub)
const ex = 9, ey = sy - 0.4 * (sx - ex); // end of handle (slope 0.4)
const angle = (Math.atan2(ey - sy, ex - sx) * 180) / Math.PI;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W2}" height="${H}">
  <line x1="${sx + 1}" y1="${sy + 0.4}" x2="${ex}" y2="${ey}" stroke="${DARK}" stroke-width="4.6" stroke-linecap="round"/>
  <ellipse cx="${ex + 1}" cy="${ey}" rx="7.5" ry="4.6" transform="rotate(${angle - 180} ${ex + 1} ${ey})" fill="${DARK}"/>
  <circle cx="${ex + 1}" cy="${ey}" r="1.6" fill="#FCF5EA"/>
</svg>`;

await sharp(base)
  .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
  .png()
  .toFile(dir + "logo.png");
console.log(`logo.png written: ${W2}x${H}`);
