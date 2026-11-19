// iPhone launch screens: what an iPhone shows the instant CricSplit is opened from the
// Home Screen, before the first page arrives (instead of a black screen). The morning sky
// with the CricSplit app icon, one picture per iPhone screen size.
//   node scripts/launch-images.mjs   → public/launch/*.png (sizes listed in src/config/launch.mjs)
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { LAUNCH_SCREENS } from "../src/config/launch.mjs";
import { tileSvg } from "../src/config/brand.mjs";

const mark = (s) => tileSvg({ size: s });

// The sky at the top of every screen, fading into the page colour: the morning sky for
// phones in Light mode, the night sky for Dark mode (so the switch from iOS's own white or
// black first frame is soft either way). The light one starts a little paler than the
// app's header so it blends with the white first frame.
const SKIES = {
  light: { file: (w, h) => `${w}x${h}.png`, stops: ["#d6e5ef", "#e4edf3", "#f3f5f7"], glow: "#fff", glowOpacity: [0.7, 0.6] },
  dark: { file: (w, h) => `dark-${w}x${h}.png`, stops: ["#0d1a30", "#09111e", "#06080b"], glow: "#6e8cc8", glowOpacity: [0.12, 0.1] },
};

const background = (w, h, sky) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${sky.stops[0]}"/><stop offset=".55" stop-color="${sky.stops[1]}"/><stop offset="1" stop-color="${sky.stops[2]}"/>
    </linearGradient>
    <radialGradient id="c1" cx=".2" cy=".22" r=".35"><stop offset="0" stop-color="${sky.glow}" stop-opacity="${sky.glowOpacity[0]}"/><stop offset="1" stop-color="${sky.glow}" stop-opacity="0"/></radialGradient>
    <radialGradient id="c2" cx=".82" cy=".16" r=".4"><stop offset="0" stop-color="${sky.glow}" stop-opacity="${sky.glowOpacity[1]}"/><stop offset="1" stop-color="${sky.glow}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/><rect width="${w}" height="${h}" fill="url(#c1)"/><rect width="${w}" height="${h}" fill="url(#c2)"/>
</svg>`;

mkdirSync("public/launch", { recursive: true });
for (const s of LAUNCH_SCREENS) {
  const w = s.width * s.ratio, h = s.height * s.ratio;
  const size = Math.round(Math.min(w, h) * 0.26);
  for (const sky of Object.values(SKIES)) {
    const out = `public/launch/${sky.file(w, h)}`;
    await sharp(Buffer.from(background(w, h, sky)))
      .composite([{ input: Buffer.from(mark(size)), top: Math.round((h - size) / 2), left: Math.round((w - size) / 2) }])
      .png({ compressionLevel: 9, palette: true })
      .toFile(out);
    console.log(out);
  }
}
