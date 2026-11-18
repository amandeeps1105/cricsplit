// App icons from the CricSplit mark (src/config/brand.mjs): the browser tab icon, the Home Screen
// icon on iPhone and Android, and the install icons. Run after changing the mark:
//   node scripts/brand-icons.mjs && node scripts/launch-images.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { tileSvg } from "../src/config/brand.mjs";

const png = (svg, file) => sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file).then(() => console.log(file));

writeFileSync("src/app/icon.svg", tileSvg());
writeFileSync("public/icon.svg", tileSvg());
console.log("src/app/icon.svg, public/icon.svg");
// iPhone rounds the corners itself, so its icon is a full square.
await png(tileSvg({ size: 180, rounded: false }), "src/app/apple-icon.png");
await png(tileSvg({ size: 192 }), "public/icon-192.png");
await png(tileSvg({ size: 512 }), "public/icon-512.png");
await png(tileSvg({ size: 512, maskable: true }), "public/icon-maskable-512.png");
