// The phone app's launch frame (mobile/assets/splash-icon.png): the split ball with "CricSplit"
// below it, centred as one group, in the app's own font. Android shows it the instant the app
// opens; the opening animation (mobile/src/components/Splash.tsx) draws this same picture in the
// same place and carries on from it, using the positions written to mobile/assets/splash-frame.json.
//   node scripts/app-splash-icon.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { HALVES, SEAMS } from "../src/config/brand.mjs";

const FRAME = 184;          // dp: the picture's size on the phone (app.config.ts imageWidth). Android only shows
                            // what's inside a 192 dp circle, so the group stays inside it.
const PX = 1024;            // png size
const K = PX / FRAME;       // px per dp
const BALL_BOX = 100;       // dp: the 512-grid mark drawn at this size (ball about 59 dp across)
const FONT = 30;            // dp
const GAP = 12;             // dp between the ball and the name
const FONTFILE = "mobile/node_modules/@expo-google-fonts/urbanist/600SemiBold/Urbanist_600SemiBold.ttf";

// The mark's visible top and bottom inside its 512 grid (ball radius 150, halves pulled 15 apart).
const markTop = (256 - 150 - 15) / 512 * BALL_BOX, markBottom = (256 + 150 + 15) / 512 * BALL_BOX;

const text = await sharp({ text: { text: `<span foreground="white">CricSplit</span>`, fontfile: FONTFILE, font: `Urbanist SemiBold ${FONT * K}px`, rgba: true, dpi: 72 } })
  .png().toBuffer({ resolveWithObject: true });
const textW = text.info.width / K, textH = text.info.height / K;

const groupH = (markBottom - markTop) + GAP + textH;
const top = (FRAME - groupH) / 2;
const box = { x: (FRAME - BALL_BOX) / 2, y: top - markTop };
const name = { x: (FRAME - textW) / 2, y: top + (markBottom - markTop) + GAP, w: textW, h: textH };

const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${Math.round(BALL_BOX * K)}" height="${Math.round(BALL_BOX * K)}">` +
  HALVES.map((d, i) => `<path d="${d}" fill="#fff"/><path d="${SEAMS[i]}" stroke="#0c1016" stroke-opacity=".38" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 20" fill="none"/>`).join("") +
  `</svg>`;

await sharp({ create: { width: PX, height: PX, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([
    { input: Buffer.from(mark), left: Math.round(box.x * K), top: Math.round(box.y * K) },
    { input: text.data, left: Math.round(name.x * K), top: Math.round(name.y * K) },
  ])
  .png().toFile("mobile/assets/splash-icon.png");

const r = (n) => Math.round(n * 10) / 10;
writeFileSync("mobile/assets/splash-frame.json", JSON.stringify({
  frame: FRAME, ballBox: { x: r(box.x), y: r(box.y), size: BALL_BOX }, name: { x: r(name.x), y: r(name.y), w: r(name.w), h: r(name.h) },
}, null, 2) + "\n");
console.log("mobile/assets/splash-icon.png", { textW: r(textW), textH: r(textH), box, name });
