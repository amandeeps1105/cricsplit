// The app's copy of the grass and rope that every screen ends on, with its top fading to nothing in the picture itself (the website does
// that with a CSS mask, which Android hasn't got; a colour drawn over it showed as a line across the page; owner, 30 Dec 2026).
//   node scripts/app-grass.mjs
import sharp from "sharp";

const STOPS = [[0, 0], [0.04, 0], [0.3, 0.5], [0.52, 1], [1, 1]];
for (const time of ["day", "night"]) {
  const src = sharp(`src/assets/under-lights/edge-${time}.webp`);
  const { width, height } = await src.metadata();
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${
    STOPS.map(([at, a]) => `<stop offset="${at}" stop-color="#fff" stop-opacity="${a}"/>`).join("")}</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  await src.ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).webp({ quality: 82, alphaQuality: 90 }).toFile(`mobile/assets/ul/edge-${time}.webp`);
}
