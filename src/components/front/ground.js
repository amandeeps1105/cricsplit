/* The home ground, from pictures made for this page (no stock photos, nobody real): a rendered ground, and the fielding
   side, two batters and an umpire each on a clear background, already turned towards the pitch. Players, kits and shadows are put together live, so the picture always shows the bill. Sizes are in metres. */
import low from './img/low.webp';
import tall from './img/tall.webp';
import end from './img/end.webp';
import endtall from './img/endtall.webp';
import sky from './img/sky.webp';
import cast from './img/cast.webp';
import mask from './img/mask.webp';
import top from './img/top.webp';
import topS from './img/top-s.webp';
import ctop from './img/ctop.webp';
import mtop from './img/mtop.webp';
import topn from './img/topn.webp';
import topnS from './img/topn-s.webp';

const PIC = { low, tall, end, endtall, sky, cast, mask, top, 'top-s': topS, ctop, mtop, topn, 'topn-s': topnS };
const VIEWS = {   // the same cameras the pictures were made with
  low: { pos: [3.5, 4.3, 43], to: [0, 5.2, -30], fov: 38, w: 2400, h: 1350, y: .5 }, tall: { pos: [2.5, 5.4, 48], to: [0, 3.6, -30], fov: 52, w: 1200, h: 2000, y: .5 },
  end: { pos: [-7, 2.6, 40], to: [1, 7, -30], fov: 44, w: 2400, h: 1350, y: .5 }, endtall: { pos: [-3, 3.4, 46], to: [0, 8, -30], fov: 56, w: 1200, h: 2000, y: .5 } };
/* shirt, trousers, cap and trim */
export const KITS = [['#2b4f8f', '#22385f', '#f0b429'], ['#7d2036', '#2b2f38', '#e8c074'], ['#4b97d1', '#20426b', '#f4f6f8'], ['#df6f2c', '#262c36', '#262c36'], ['#e6b52f', '#223a63', '#223a63'], ['#55438f', '#2a2742', '#f0b429'], ['#c9333a', '#24344f', '#f4f6f8']], WHITE = ['#ffffff', '#ffffff', '#22314d'], CREAM = ['#ead9a8', '#ead9a8', '#6d1f2c'], UMPIRE = ['#ffffff', '#20252d', '#ffffff'];
const CW = 240, CH = 344, FX = 120, FY = 336, PM = 160;            // one player's cell: where the feet are, and pixels to a metre
const SUN = [.439, .898], K = 1.36, KT = 2.5;                      // which way shadows fall (x, z); players are a little larger than life so they read on a phone
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, step = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const cam = (v) => { const n = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, f = n(v.to.map((x, i) => x - v.pos[i])), r = n([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = v.h / 2 / Math.tan(v.fov * Math.PI / 360), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return (x, y, z) => { const d = [x - v.pos[0], y - v.pos[1], z - v.pos[2]], D = dot(d, f); return [v.w / 2 + dot(d, r) / D * k, v.h / 2 - dot(d, u) / D * k, k / D]; }; };
for (const v of Object.values(VIEWS)) v.at = cam(v);
/* the 30-yard circle: half a circle round each set of stumps, joined by straight lines. This is a small ground, so it is drawn in scale with the rope */
const RING = Array.from({ length: 121 }, (_, i) => { const a = i / 120 * 2 * Math.PI, z = Math.sin(a) * 16; return [Math.cos(a) * 16, z + (i > 60 && i < 120 ? -8.86 : 8.86)]; }); RING.push([16, 8.86]);

export function createGround(canvas, signal, ready) {
  const x = canvas.getContext('2d'), I = {}, small = Math.min(innerWidth, innerHeight) < 700; let W = 0, H = 0, dpr = Math.min(devicePixelRatio || 1, small ? 2.5 : 2), wide = true, plan = [[0, 0, 1], [0, 0, 1]], slow = 0, last = 0;
  const load = (n, f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { I[n] = i; ok(); }; i.onerror = no; i.src = PIC[f].src; });
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const px = (i) => { const [c, g] = paper(i.width, i.height); g.drawImage(i, 0, 0); return [c, g, g.getImageData(0, 0, i.width, i.height)]; };
  /* white cloth takes the kit's colours; faces, bats and gloves keep their own */
  function dress(img, mask, kit, gain = 1, cast = false) {
    const [c, g, D] = px(img), d = D.data, m = px(mask)[2].data, rgb = (k) => k.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)), pale = (k) => k === WHITE || k === CREAM || k === UMPIRE, w8 = img.width / 8, h3 = img.height / 3, wear = [kit, foe, UMPIRE].map((k) => [rgb(k), pale(k)]);
    for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const at = i / 4, [C, white] = wear[!cast || Math.floor(at / img.width) < h3 * 2 ? 0 : (at % img.width) < w8 * 2 ? 1 : 2]; const a = m[i] / 255, b = m[i + 1] / 255, e = m[i + 2] / 255, s = Math.min(1, a + b + e); if (s < .02) { if (gain > 1) continue; const y = (d[i] + d[i + 1] + d[i + 2]) / 3; for (let j = 0; j < 3; j++) d[i + j] += (y - d[i + j]) * .22; continue; }
      const lit = Math.pow(Math.min(1, (d[i] + d[i + 1] + d[i + 2]) * gain / 690), white ? 1.15 : 2.1); for (let j = 0; j < 3; j++) { const k = a * C[0][j] + b * C[1][j] + e * C[2][j]; d[i + j] = d[i + j] * (1 - s) + (k * lit * 255 * (white ? 1 : 1.06) + (white ? 0 : 9 * lit)) * s; } }
    g.putImageData(D, 0, 0); return c;
  }
  const tint = (c, colour) => { const [n, g] = paper(c.width, c.height); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = colour; g.fillRect(0, 0, n.width, n.height); return n; };
  /* the shadow a player throws: his own outline, softer and lighter towards the head */
  function outline(img) { const [n, g] = paper(img.width / 2, img.height / 2); g.filter = 'blur(1.6px)'; g.drawImage(img, 0, 0, n.width, n.height); g.filter = 'none'; g.globalCompositeOperation = 'source-in';
    const q = g.createLinearGradient(0, 0, 0, n.height); for (const r of [0, 1, 2]) { q.addColorStop((r + .003) / 3, 'rgb(12 20 22/.42)'); q.addColorStop((r + .994) / 3, 'rgb(12 20 22/.88)'); } g.fillStyle = q; g.fillRect(0, 0, n.width, n.height); return n; }
  // One toss per visit: whites, or one of the colours. The whole page wears it, and it is never the same twice running
  let had = null; try { had = sessionStorage.getItem('kit'); } catch { /* private window */ }
  const all = [WHITE, WHITE, WHITE, ...KITS], left = all.filter((k) => k.join() !== had), kit = left[Math.floor(Math.random() * left.length)]; try { sessionStorage.setItem('kit', kit.join()); } catch { /* fine */ }
  // The two batters are the other side, so they never match. Against whites they wear cream, as in red-ball cricket
  const far = (a, b) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a[0].slice(i, i + 2), 16) - parseInt(b[0].slice(i, i + 2), 16))), rivals = KITS.filter((k) => far(k, kit) > 165), foe = kit === WHITE ? CREAM : rivals[Math.floor(Math.random() * rivals.length)];
  let team = null; const above = [];
  const f = matchMedia('(max-aspect-ratio:1/1)').matches ? 'tall' : 'low';
  const start = Promise.all([load(f, f), load('sky', 'sky'), load('cast', 'cast'), load('mask', 'mask')]).then(() => { I.shadow = outline(I.cast); team = dress(I.cast, I.mask, kit, 1, true); ready(); });
  start.then(() => Promise.all([load('top', small ? 'top-s' : 'top'), load('ctop', 'ctop'), load('mtop', 'mtop'), load('topn', small ? 'topn-s' : 'topn')])).then(() => { above[0] = dress(I.ctop, I.mtop, kit, 1, true); above[1] = tint(above[0], 'rgb(14 30 62/.34)'); ready(); const e = f === 'tall' ? 'endtall' : 'end'; return load(e, e); }).then(ready).catch(() => {});
  const other = () => { const n = wide ? 'low' : 'tall', e = wide ? 'end' : 'endtall'; for (const k of [n, e]) if (!I[k] && !I['~' + k] && I.end | I.endtall | !!I[wide ? 'tall' : 'low']) { I['~' + k] = 1; load(k, k).then(ready, () => {}); } };  // the phone was turned

  function size() { W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); wide = W > H; if (I.sky) other(); }
  const cell = (i) => [i % 8 * CW, Math.floor(i / 8) * CH];

  /* A view from the ground. z: how far it has zoomed in. The sky is its own picture, further away, so it moves less */
  function low(name, z, men, alpha, slide, mx = 0, keep = 0, clear = 1) {
    const v = VIEWS[name]; if (!I[name] || !I.sky || !team) return false;
    /* beside the bill: move in just far enough for the bowler to stand clear of it, with the pitch to his right */
    const [hx, hy] = [v.w / 2, v.h * .56], fill = Math.max(W / v.w, H / v.h), flat = H < 500, run = v.at(...(flat ? [.4, 0, 12.6] : [-2.3, 0, 17]))[0] - hx, spare = (q) => [v.w * q / 2 - W / 2 - 12, keep + 24 + 40 * Math.min(1.3, W / 1440) - (W / 2 + run * q)]; let near = keep ? flat ? 1.6 : 1.13 : 1.015;
    if (keep && !flat) while (near < 1.75) { const [a, b] = spare(fill * near); if (a >= b) break; near += .02; }
    const s = fill * z * near, [room, need] = spare(s), ox = W / 2 - hx * s - mx * 9 + (name === 'low' ? Math.max(0, Math.min(room, keep ? need : (1300 - W) * .62)) : 0), oy = H * .5 + (v.h * .56 - v.h * .5) * Math.max(W / v.w, H / v.h) - hy * s + slide;
    x.save(); x.globalAlpha = alpha; const zs = 1 + (z - 1) * .35, sw = Math.max(W, H * I.sky.width / I.sky.height) * zs * 1.04, sh = sw * I.sky.height / I.sky.width; x.drawImage(I.sky, (W - sw) / 2 - mx * 3, Math.min(0, (H * .66 - sh) * .5) + slide * .4, sw, Math.max(sh, H * .72));
    x.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy); x.drawImage(I[name], 0, 0, v.w, v.h);
    { let a = null; x.strokeStyle = '#fff'; x.lineCap = 'butt'; x.globalAlpha = alpha * .62; for (const [X, Z] of RING) { const p = v.at(X, 0, Z); if (a) { x.lineWidth = Math.max(1 / s, p[2] * .085); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(p[0], p[1]); x.stroke(); } a = p; } }
    // Each view nudges a player or two so nobody hides a batter; whoever stands behind the bill on the first screen waits until it has scrolled away
    const X = (m) => m[name] ?? m.x, veil = (m) => keep && !m.role && (W < 1000 || m.z > 10) && ox + v.at(X(m), 0, m.z)[0] * s < keep + 24 ? m.on * clear : m.on;
    const list = men.map((m, i) => [m, i]).filter(([m]) => m.z < 25 && veil(m) > .01).sort((a, b) => a[0].z - b[0].z), base = x.getTransform(), front = list.at(-1)?.[0], aside = (m, p) => keep && m === front ? Math.max(0, keep + 14 + 62 * p[2] * K / PM * s - (ox + p[0] * s)) / s : 0;
    for (const [m, i] of list) { const L = 7.4 * m.len; if (L < .1) continue; const p = v.at(X(m), 0, m.z), q = v.at(X(m) + SUN[0] * L, 0, m.z + SUN[1] * L), k = p[2] * K / PM, up = 1.85 * PM, [cx, cy] = cell(i), a = aside(m, p); p[0] += a; q[0] += a; x.globalAlpha = alpha * .66 * veil(m);
      x.transform(k, 0, (p[0] - q[0]) / up, (p[1] - q[1]) / up, p[0], p[1]); x.drawImage(I.shadow, cx / 2, cy / 2, CW / 2, FY / 2, -FX, -FY, CW, FY); x.setTransform(base); }
    for (const [m, i] of list) { const p = v.at(X(m), 0, m.z), k = p[2] * K / PM * (.55 + .45 * veil(m)), [cx, cy] = cell(i); p[0] += aside(m, p); x.globalAlpha = alpha * veil(m); x.fillStyle = 'rgb(14 22 20/.34)'; x.beginPath(); x.ellipse(p[0], p[1], 48 * k, 9 * k, 0, 0, 7); x.fill();
      x.drawImage(team, cx, cy, CW, CH, p[0] - FX * k, p[1] - FY * k, CW * k, CH * k); }
    x.restore(); return true;
  }
  /* From straight above: this is the split, so a shadow is as long as what that player still owes */
  let cx = 0, cy = 0, S = 1;
  /* the fields go on past the edge of the picture: a very wide or very tall window sees it mirrored */
  function tiles(im, w, h) { const l = cx - w / 2, t = cy - h / 2; for (let i = -Math.ceil(Math.max(0, l) / w); l + i * w < W; i++) for (let j = -Math.ceil(Math.max(0, t) / h); t + j * h < H; j++) { x.save(); x.translate(l + (i + .5) * w, t + (j + .5) * h); x.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1); x.drawImage(im, -w / 2 - .5, -h / 2 - .5, w + 1, h + 1); x.restore(); } }
  function top(t, night, men, alpha, z, fly = 0) {
    if (!I.top || !above[1]) return false; const [a, b] = [I.top, I.topn], w = 180 * S, h = 120 * S;
    x.save(); x.globalAlpha = alpha; x.fillStyle = night > .5 ? '#0d1622' : '#8b9282'; x.fillRect(0, 0, W, H); tiles(a, w, h); if (night > 0) { x.globalAlpha = alpha * night; tiles(b, w, h); }
    const base = x.getTransform(), at = (X, Z) => [cx + X * S, cy + Z * S], list = men.map((m, i) => [m, i]).filter(([m]) => m.on > .01);
    x.globalAlpha = alpha * mix(.78, .5, night); x.strokeStyle = '#fff'; x.lineWidth = Math.max(1.2, S * .16); x.beginPath(); RING.forEach(([X, Z], i) => x[i ? 'lineTo' : 'moveTo'](...at(X, Z))); x.stroke();
    for (const [m, i] of list) { const L = m.role ? 2.6 : 9.2 * m.len, p = at(m.x, m.z); if (m.ring > 0) { const r = (1 - m.ring) * 5.2 * S; x.globalAlpha = alpha * m.ring; x.strokeStyle = m.s ? '#fff' : '#35c98d'; x.lineWidth = 3; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.stroke(); }
      if (L < .1) continue; const k = S * KT / PM * 1.05, up = 1.85 * PM, [u, v] = cell(i); x.globalAlpha = alpha * mix(.72, .95, night) * m.on; x.transform(k * SUN[1], -k * SUN[0], -SUN[0] * L * S / up, -SUN[1] * L * S / up, p[0], p[1]); x.drawImage(I.shadow, u / 2, v / 2, CW / 2, FY / 2, -FX, -FY, CW, FY); x.setTransform(base); }
    for (const [m, i] of list) { const p = at(m.x, m.z), k = S * KT / PM * (.5 + .5 * m.on), [u, v] = cell(i); for (const [n, o] of [[0, 1 - night], [1, night]]) if (o > 0) { x.globalAlpha = alpha * m.on * (n ? 1 : o); if (n && o < 1) x.globalAlpha = alpha * m.on * o; const q = above[n].width / (8 * CW); x.drawImage(above[n], u * q, v * q, CW * q, CH * q, p[0] - CW / 2 * k, p[1] - CH / 2 * k, CW * k, CH * k); } }
    /* a six: off the striker's bat, over the nets, into the fields. Nearer to us at the top of its flight, so it looks bigger */
    if (fly > 0) { const k = 1 - fly, at2 = (u) => { const y = Math.sin(Math.PI * Math.min(1, u * .94)) * 15, [a, b] = at(mix(.4, -58, u), mix(-7.7, 0, u)); return [a, b, y]; }, [a, b, y] = at2(k), r = Math.max(3.2, S * .34) * (1 + y * .085); x.globalAlpha = .45; x.fillStyle = '#0c1416'; x.beginPath(); x.ellipse(a + SUN[0] * y * S * .55, b + SUN[1] * y * S * .55, r * .8, r * .6, 0, 0, 7); x.fill();
      x.lineCap = 'round'; for (let i = 1; i < 14; i++) { const [c, d] = at2(Math.max(0, k - i * .012)); x.globalAlpha = .42 * (1 - i / 14); x.fillStyle = '#fff'; x.beginPath(); x.arc(c, d, r * .7 * (1 - i / 18), 0, 7); x.fill(); }
      x.globalAlpha = 1; const q = x.createRadialGradient(a - r * .3, b - r * .35, r * .1, a, b, r); q.addColorStop(0, '#ef6a60'); q.addColorStop(1, '#a01a20'); x.fillStyle = q; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); x.strokeStyle = '#f6e3d6'; x.lineWidth = Math.max(1, r * .16); x.beginPath(); x.arc(a, b, r * .55, k * 30, k * 30 + 2.4); x.stroke(); }
    x.restore(); return true;
  }
  return {
    size, dims: () => [W, H], /* the captain in the photograph wears the same kit */ async dress(...files) { const [i, m] = files.map((f) => Object.assign(new Image(), { src: f })); await Promise.all([i.decode(), m.decode()]); return dress(i, m, kit, kit === WHITE ? 1.08 : 1.35); }, rest() { last = 0; }, set plan(p) { plan = p; },
    draw({ t, night, men, mx = 0, keep = 0, fly = 0 }, now) {
      // A phone that can't keep up gets fewer pixels
      if (last && now - last < 400) { slow = Math.max(0, slow + (now - last > 60 ? 3 : now - last > 30 ? 1 : -.5)); if (slow > 30 && dpr > 1) { dpr = Math.max(1, dpr * .75); slow = 0; size(); } } last = now;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      const side = step(t, 2.84, 3.02), z = t < 2 ? 1 + .28 * (1 - step(t, 1.5, 2.12)) : t > 3.94 ? 1 + step(t, 3.94, 4.16) * .9 : 1 + .045 * step(t, 3.02, 3.94);
      const [a, b] = plan; cx = mix(a[0], W - b[0], side); cy = mix(a[1], b[1], side); S = mix(a[2], b[2], side) * z;
      const go = step(t, 3.98, 4.16);
      if (t < 1.03) low(wide ? 'low' : 'tall', 1 + .34 * step(t, 0, 1.05), men, 1, 0, mx, keep, step(t, .3, .62));
      else { if (go < 1) top(t, night, men, 1, z, fly); if (go > 0) low(wide ? 'end' : 'endtall', 1.22 - .22 * step(t, 4.0, 5.2), men, go, 0, mx); }
    },
    kits: () => [kit, foe],
    place: (X, Z) => [cx + X * S, cy + Z * S]
  };
}
