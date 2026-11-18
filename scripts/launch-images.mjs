// iPhone launch screens: what an iPhone shows the instant CricSplit is opened from the
// Home Screen, before the first page arrives (instead of a black screen). The morning sky
// with the CricSplit app icon, one picture per iPhone screen size.
//   node scripts/launch-images.mjs   → public/launch/*.png (sizes listed in src/config/launch.mjs)
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { LAUNCH_SCREENS } from "../src/config/launch.mjs";
import { tileSvg } from "../src/config/brand.mjs";

const mark = (s) => tileSvg({ size: s });

// The morning sky at the top of every screen, fading into the page colour.
const background = (w, h) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#c7dcea"/><stop offset=".55" stop-color="#dfeaf1"/><stop offset="1" stop-color="#f3f5f7"/>
    </linearGradient>
    <radialGradient id="c1" cx=".2" cy=".22" r=".35"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <radialGradient id="c2" cx=".82" cy=".16" r=".4"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/><rect width="${w}" height="${h}" fill="url(#c1)"/><rect width="${w}" height="${h}" fill="url(#c2)"/>
</svg>`;

mkdirSync("public/launch", { recursive: true });
for (const s of LAUNCH_SCREENS) {
  const w = s.width * s.ratio, h = s.height * s.ratio;
  const size = Math.round(Math.min(w, h) * 0.26);
  await sharp(Buffer.from(background(w, h)))
    .composite([{ input: Buffer.from(mark(size)), top: Math.round((h - size) / 2), left: Math.round((w - size) / 2) }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(`public/launch/${w}x${h}.png`);
  console.log(`public/launch/${w}x${h}.png`);
}
