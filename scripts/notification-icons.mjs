// The small icon of the app's notifications (mobile/assets/notification-icon.png): the split ball, filling the picture
// (the app icon's own one has a wide empty edge, so it came out as a dot), painted with the colours of the logo's glow.
// Most Android phones use only its shape and paint it in one colour; phones that keep the colours show them.
//   node scripts/notification-icons.mjs
import sharp from "sharp";
import { HALVES } from "../src/config/brand.mjs";

const paths = HALVES.map((h) => `<path d="${typeof h === "string" ? h : h.d}"/>`).join("");
const flat = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="1024" height="1024"><g fill="#fff">${paths}</g></svg>`))
  .trim().resize(352, 352, { fit: "contain", background: "#0000" }).png().toBuffer();
const paint = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="352" height="352"><defs>
  <linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2b3f63"/><stop offset=".38" stop-color="#a8456f"/>
  <stop offset=".68" stop-color="#e0774f"/><stop offset="1" stop-color="#e2a23c"/></linearGradient></defs><rect width="352" height="352" fill="url(#g)"/></svg>`);
const ball = await sharp(paint).composite([{ input: flat, blend: "dest-in" }]).png().toBuffer();
await sharp({ create: { width: 384, height: 384, channels: 4, background: "#0000" } })
  .composite([{ input: ball, left: 16, top: 16 }]).png().toFile("mobile/assets/notification-icon.png");
