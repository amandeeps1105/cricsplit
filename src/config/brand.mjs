// The CricSplit mark (Pavilion, agreed 18 Nov 2026): a cricket ball split cleanly in two along a
// diagonal, the halves pulled slightly apart, each with a row of seam stitches beside the cut.
// One source for the in-app logo (components/Brand.tsx), the app icons (scripts/brand-icons.mjs)
// and the iPhone launch screens (scripts/launch-images.mjs). Drawn on a 512 x 512 grid.

const R = 150;            // ball radius
const C = 256;            // centre
const GAP = 15;           // how far each half moves away from the cut
const D = R / Math.SQRT2; // the cut runs bottom-left to top-right through the centre
const P1 = [C - D, C + D]; // bottom-left end of the cut
const P2 = [C + D, C - D]; // top-right end of the cut
const f = (n) => Math.round(n * 10) / 10;

/** Top-left half, then bottom-right half (each a half disc), pulled `gap` apart from the cut. */
export function halves(gap = GAP) {
  return [
    `M${f(P2[0] - gap)} ${f(P2[1] - gap)}A${R} ${R} 0 0 0 ${f(P1[0] - gap)} ${f(P1[1] - gap)}Z`,
    `M${f(P1[0] + gap)} ${f(P1[1] + gap)}A${R} ${R} 0 0 0 ${f(P2[0] + gap)} ${f(P2[1] + gap)}Z`,
  ];
}
export const HALVES = halves();

/** Seam stitches: a short dashed line inside each half, parallel to the cut. */
const S = 36; // distance of the stitches from the cut
const L = 0.62; // how much of the cut's length they run
const seam = (sign, gap = GAP) => {
  const o = sign * (S + gap) / Math.SQRT2;
  const k = D * L;
  return `M${f(C - k + o)} ${f(C + k + o)}L${f(C + k + o)} ${f(C - k + o)}`;
};
export const SEAMS = [seam(-1), seam(1)];
/** Seams for halves drawn `gap` apart (the splash animates them from 0). */
export const seams = (gap = GAP) => [seam(-1, gap), seam(1, gap)];

/** Just the mark, in one colour (for next to the word CricSplit). */
export function markSvg(color = "currentColor") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
    HALVES.map((d) => `<path d="${d}" fill="${color}"/>`).join("") +
    `</svg>`;
}

/**
 * The app icon: the white mark on the dark "obsidian" tile, with the colour glow in the top-right corner.
 * `maskable` leaves the 20% safe margin Android's round and squircle icon masks need, and fills the corners.
 */
export function tileSvg({ size = 512, maskable = false, rounded = true } = {}) {
  const scale = maskable ? 0.62 : 0.78;
  const t = (1 - scale) * 256;
  const rx = maskable || !rounded ? 0 : 116;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="0" cy="0" r="1.35"><stop offset="0" stop-color="#222c3c"/><stop offset=".62" stop-color="#0c1016"/></radialGradient>
    <radialGradient id="g1" cx=".82" cy=".14" r=".42"><stop offset="0" stop-color="#ff8fb8" stop-opacity=".85"/><stop offset="1" stop-color="#ff8fb8" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx=".98" cy=".34" r=".34"><stop offset="0" stop-color="#7febc4" stop-opacity=".6"/><stop offset="1" stop-color="#7febc4" stop-opacity="0"/></radialGradient>
    <radialGradient id="g3" cx=".6" cy="-.02" r=".36"><stop offset="0" stop-color="#ffc978" stop-opacity=".7"/><stop offset="1" stop-color="#ffc978" stop-opacity="0"/></radialGradient>
    <radialGradient id="g4" cx="1" cy=".02" r=".3"><stop offset="0" stop-color="#8faeff" stop-opacity=".75"/><stop offset="1" stop-color="#8faeff" stop-opacity="0"/></radialGradient>
    <clipPath id="tile"><rect width="512" height="512" rx="${rx}"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <rect width="512" height="512" fill="url(#g3)"/><rect width="512" height="512" fill="url(#g1)"/>
    <rect width="512" height="512" fill="url(#g4)"/><rect width="512" height="512" fill="url(#g2)"/>
    <g transform="translate(${f(t)} ${f(t)}) scale(${scale})">
      ${HALVES.map((d) => `<path d="${d}" fill="#ffffff"/>`).join("")}
      ${SEAMS.map((d) => `<path d="${d}" stroke="#0c1016" stroke-opacity=".38" stroke-width="10" stroke-linecap="round" stroke-dasharray="2 20" fill="none"/>`).join("")}
    </g>
  </g>
</svg>`;
}
