// The pictures in the app icon's long-press menu on Android: Pay, New match, Collect (mobile/assets/shortcut-*.png). White on nothing;
// app.config.ts puts CricSplit's green behind them. Android cuts the outer third off, so the drawing stays in the middle.
//   node scripts/shortcut-icons.mjs
import sharp from "sharp";

const ICONS = {
  pay: '<path d="M7 4h10M7 8.5h10M7 13h3.5a4.5 4.5 0 000-9M7 13l7 7"/>',
  match: '<path d="M12 5v14M5 12h14"/>',
  collect: '<path d="M12 3.5v10M8 9.8l4 4 4-4M4 14v4.2A1.8 1.8 0 005.8 20h12.4a1.8 1.8 0 001.8-1.8V14"/>',
};
for (const [name, path] of Object.entries(ICONS)) {
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432" viewBox="-18 -18 60 60"><g fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${path}</g></svg>`))
    .png().toFile(`mobile/assets/shortcut-${name}.png`);
}
