// The phone app's launch screen picture (mobile/assets/splash-icon.png): the whole ball, halves
// still joined, exactly as the app's opening animation starts (mobile/src/components/Splash.tsx),
// so Android's launch screen and the animation look like one splash.
//   node scripts/app-splash-icon.mjs
import sharp from "sharp";
import { halves, seams } from "../src/config/brand.mjs";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="1024" height="1024">` +
  halves(0).map((d, i) => `<path d="${d}" fill="#fff"/>` +
    `<path d="${seams(0)[i]}" stroke="#0c1016" stroke-opacity=".38" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 20" fill="none"/>`).join("") +
  `</svg>`;
await sharp(Buffer.from(svg)).png().toFile("mobile/assets/splash-icon.png");
console.log("mobile/assets/splash-icon.png");
