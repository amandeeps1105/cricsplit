// iPhone launch screens: what an iPhone shows the instant CricSplit is opened from the
// Home Screen, before the first page arrives (instead of a black screen). The header green
// with the CricSplit mark, one picture per iPhone screen size.
//   node scripts/launch-images.mjs   → public/launch/*.png (sizes listed in src/config/launch.mjs)
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { LAUNCH_SCREENS } from "../src/config/launch.mjs";

const mark = (s) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#11734a"/><stop offset="1" stop-color="#083a24"/></linearGradient>
    <radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ef5a4c"/><stop offset=".6" stop-color="#d02f25"/><stop offset="1" stop-color="#8f1b14"/></radialGradient>
    <clipPath id="ul"><polygon points="0,0 512,0 0,512"/></clipPath>
    <clipPath id="lr"><polygon points="512,0 512,512 0,512"/></clipPath>
    <clipPath id="c"><circle cx="256" cy="256" r="148"/></clipPath>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  <g transform="translate(-16,-16)" clip-path="url(#ul)"><g clip-path="url(#c)"><circle cx="256" cy="256" r="148" fill="url(#ball)"/>
    <path d="M90 390 L390 90" stroke="#fff" stroke-opacity=".9" stroke-width="9" stroke-linecap="round" stroke-dasharray="3 19" transform="translate(-26,-26)"/></g></g>
  <g transform="translate(16,16)" clip-path="url(#lr)"><g clip-path="url(#c)"><circle cx="256" cy="256" r="148" fill="url(#ball)"/>
    <path d="M90 390 L390 90" stroke="#fff" stroke-opacity=".9" stroke-width="9" stroke-linecap="round" stroke-dasharray="3 19" transform="translate(26,26)"/></g></g>
  <path d="M150 362 L362 150" stroke="#e7b43c" stroke-width="10" stroke-linecap="round"/>
</svg>`;

const background = (w, h) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f6b40"/><stop offset=".55" stop-color="#0a8f57"/><stop offset="1" stop-color="#16b36e"/>
    </linearGradient>
    <pattern id="s" width="${Math.round(w / 8)}" height="${Math.round(w / 8)}" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
      <rect width="${Math.round(w / 16)}" height="${Math.round(w / 8)}" fill="#fff" fill-opacity=".07"/>
    </pattern>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/><rect width="${w}" height="${h}" fill="url(#s)"/>
</svg>`;

mkdirSync("public/launch", { recursive: true });
for (const s of LAUNCH_SCREENS) {
  const w = s.width * s.ratio, h = s.height * s.ratio;
  const size = Math.round(Math.min(w, h) * 0.32);
  await sharp(Buffer.from(background(w, h)))
    .composite([{ input: Buffer.from(mark(size)), top: Math.round((h - size) / 2), left: Math.round((w - size) / 2) }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(`public/launch/${w}x${h}.png`);
  console.log(`public/launch/${w}x${h}.png`);
}
