import { createDemos } from './demos';
import { chooseMode, isNight } from './mode';
import { createSound } from './sound';

/** Starts the front page inside `root` and returns how to stop it (all of it: the 3D, the sound, every listener). */
export function start(root) {
  const off = new AbortController(), { signal } = off, $ = (id) => document.getElementById(id);
  const Snd = createSound(signal);
  let S = null, lenis = null;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const part = (t, a, b) => clamp((t - a) / (b - a)), ease = (t) => t * t * (3 - 2 * t), step = (t, a, b) => ease(part(t, a, b));
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  // The words work at once; the ground arrives when its code has. Where 3D can't run, or only as a slideshow, the app's pictures stand in.
  const ground = new AbortController(), flat = () => $('sky')?.classList.add('flat'); signal.addEventListener('abort', () => ground.abort());
  import('./stadium').then(({ createStadium }) => { if (signal.aborted) return;
    S = createStadium($('ground'), getComputedStyle(root).getPropertyValue('--font-urbanist').split(',')[0], ground.signal); if (S) $('view').classList.add('on'); else flat(); }).catch(flat);

  /* ---------- The match: the same splitting rule as the app ---------- */
  // Captain first, then A to Z. x is across the pitch, z along it, in metres.
  const men = [['You', 0, 13], ['Arjun', 0, -25], ['Deepak', -28, -24], ['Imran', -54, -10], ['Karan', 54, -10], ['Manish', -46, 21], ['Nikhil', 46, 21], ['Rohit', -21, 43], ['Sahil', 21, 43], ['Vikram', -37, -47], ['Yash', 37, -47]]
    .map(([name, x, z]) => ({ name, x, z, s: 0, due: 600 }));
  const base = [['Ground', 4400], ['Umpire', 1100], ['Two balls', 1100]], extra = [['Kit', 1980], ['Scorer', 330], ['Travel', 1100]];
  const added = new Set(); let sent = false;
  const costs = () => [...base, ...extra.filter(([n]) => added.has(n))];
  function split() {
    const pay = men.filter((m) => !m.s); men.forEach((m) => m.due = 0);
    for (const [, a] of costs()) { const each = Math.floor(a / pay.length); let left = a - each * pay.length; for (const m of pay) m.due += each + (left-- > 0 ? 1 : 0); }
    return pay;
  }
  const field = $('field'); field.replaceChildren(); $('chips').replaceChildren();
  men.forEach((m) => {
    const b = m.el = document.createElement('button'); b.className = 'man'; b.type = 'button'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = m.name;
    b.onclick = () => { const n = (m.s + 1) % 3; if (n === 1 && men.filter((x) => !x.s).length === 1) return tell('Someone has to pay for the ground.');
      m.s = n; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      const who = m.name === 'You' ? 'You' : m.name;
      show(n === 1 ? `${who} ${who === 'You' ? 'pay' : 'pays'} nothing for this match. The others cover it.` : n === 2 ? `${who} didn't play, so ${who === 'You' ? "you're" : "he's"} off the bill.` : `${who} ${who === 'You' ? 'are' : 'is'} back in.`); };
    field.append(b);
  });
  extra.forEach(([n, a]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `+ ${n}`; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => { const has = added.has(n); if (has) added.delete(n); else added.add(n); show(has ? `${n} is off the bill.` : `${n}, ${inr(a)}, shared by everyone who pays.`, has ? '' : n); }; b.dataset.n = n; $('chips').append(b); });
  const tell = (t) => { $('say').textContent = t; };
  function count(el, to, wrap = inr) { const from = el._v ?? to, t0 = performance.now(); el._v = to; cancelAnimationFrame(el._r); if (calm || from === to) { el.textContent = wrap(to); return; }
    const go = (t) => { const k = clamp((t - t0) / 420); el.textContent = wrap(mix(from, to, 1 - (1 - k) ** 3)); if (k < 1) el._r = requestAnimationFrame(go); }; el._r = requestAnimationFrame(go); }
  function show(msg, fresh) {
    const pay = split(), hi = Math.max(...pay.map((m) => m.due)), lo = Math.min(...pay.map((m) => m.due));
    men.forEach((m) => { const i = m.el.firstChild; m.el.dataset.s = m.s; m.el.setAttribute('aria-label', `${m.name}: ${['pays ' + inr(m.due), 'waived', "didn't play"][m.s]}. Tap to change.`);
      if (m.s) { cancelAnimationFrame(i._r); i._v = undefined; i.textContent = m.s === 1 ? 'Waived' : 'Out'; } else count(i, m.due); });
    $('costs').innerHTML = costs().map(([n, a]) => `<li${n === fresh ? ' class="new"' : ''}><span>${n}</span><span>${inr(a)}</span></li>`).join('');
    root.querySelectorAll('#chips button').forEach((b) => { const o = added.has(b.dataset.n); b.setAttribute('aria-pressed', o); b.textContent = (o ? '✓ ' : '+ ') + b.dataset.n; });
    count($('each'), lo); $('eachl').textContent = hi > lo ? 'About' : 'Each pays'; $('paying').textContent = `${pay.length} paying`; $('reset').hidden = !(added.size || men.some((m) => m.s));
    if (msg) tell(msg + (hi > lo ? ` It doesn't divide evenly, so some pay ₹${hi - lo} more, captain first.` : ''));
    if (sent) unsend();
    demos();
  }
  $('reset').onclick = () => { men.forEach((m) => m.s = 0); added.clear(); show('Back to one bill and eleven players.'); };
  /* ---------- Slide to share dues ---------- */
  const D = createDemos(root, Snd, signal);
  const dues = D.slider($('slide'), 'Slide to share dues', (say) => {
    sent = true; const to = men.filter((m) => !m.s && m.name !== 'You'); say(to.length ? `Shared with ${to.length} player${to.length > 1 ? 's' : ''}` : 'Only you are paying');
    const few = innerWidth < 821 ? 2 : 3; $('msgs').innerHTML = to.slice(0, few).map((m, i) => `<li style="animation-delay:${.25 + i * .22}s"><svg viewBox="96 96 320 320" aria-hidden="true"><path d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z"/><path d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z"/></svg><span><b>To ${m.name}</b>Your share vs Home XI is ${inr(m.due)}. Scan the QR to pay.</span></li>`).join('');
  });
  function unsend() { sent = false; dues.reset(); $('msgs').innerHTML = ''; }
  function demos() { D.pay(men.find((m) => !m.s && m.name !== 'You')); D.setMen(men); }
  D.onReset = () => $('reset').onclick();
  D.formInit(); D.list(); show();
  if (innerWidth < 821 && innerHeight <= 700) tell($('split').querySelector('.hint').textContent);

  /* ---------- The camera's path. t counts scenes: 1.5 is halfway through the bill ---------- */
  let keys, fit = 600; const PH = { y: .088, z: 10.11, h: .16 }; // the phone: where it stands, and how tall it is
  function path() {
    const a = innerWidth / innerHeight, tall = a < 1, wide = innerWidth > 820;
    // On a computer the fielders (up to 54 m out, from 31.5% across) keep clear of the ticket on the right
    const W = innerWidth, room = (W * .685 - Math.min(430, W * .4) - Math.max(W * .05, 20) - 54) * 2 * 74 / (54 * innerHeight);
    const over = 74 / (Math.tan(19 * Math.PI / 180) * Math.min(wide ? Math.min(.94, room) : innerHeight < 700 ? .50 : .60, a * 1.02));
    fit = innerWidth > 820 ? Math.min(innerHeight * .84, 700) : Math.min(innerHeight * .73, 640, innerWidth * .9 * 1.82);
    const near = PH.h / (2 * Math.tan(19 * Math.PI / 180) * fit / innerHeight);
    const low = [tall ? -.62 : -1.15, .42, tall ? 13.6 : 13.0], look = [tall ? -.30 : -.62, tall ? 1.75 : 1.62, 9.2];
    // t, camera position, looking at, field of view, sideways and up/down shift of the picture
    keys = [
      [0,    [0, tall ? 150 : 96, tall ? 395 : 268], [0, tall ? 78 : 52, 0], 38, wide ? -.17 : 0, 0],
      [.22,  [4, 88, 165], [0, 26, 0], 40, 0, 0],
      [.36,  [2, 34, 72], [-2, 10, -14], 46, 0, 0],
      [.48,  [-1.6, 1.3, 17.5], [-.6, 4.6, 0], 50, 0, 0],
      [.60,  low, look, 58, 0, 0],
      [1.0,  [low[0], .44, 12.7], look, 58, 0, 0],
      [1.45, [0, over * .86, 40], [0, 0, 0], 38, 0, 0],
      [1.62, [0, over, 14], [0, 0, 0], 38, 0, 0],
      [1.95, [0, over, 14], [0, 0, 0], 38, 0, 0],
      [2.12, [0, over, 14], [0, 0, 0], 38, wide ? .185 : 0, wide ? 0 : innerHeight < 700 ? .175 : .20],
      [2.80, [0, over, 14], [0, 0, 0], 38, wide ? .185 : 0, wide ? 0 : innerHeight < 700 ? .175 : .20],
      [3.07, [0, 60, 96], [0, 14, -40], 46, 0, 0],
      [3.25, [0, 9, 70], [0, tall ? 40 : 33, -100], tall ? 60 : 50, 0, 0],
      [3.74, [0, 6, 46], [0, tall ? 44 : 38, -100], tall ? 60 : 50, 0, 0],
      // down to a phone leaning on the stumps, until it fills the screen
      [4.0,  [0, .75, 15.5], [0, .55, 0], 42, 0, 0],
      [4.18, [0, PH.y, PH.z + near], [0, PH.y, 0], 38, wide ? -.19 : 0, wide ? -.02 : -.12],
      [4.72, [0, PH.y, PH.z + near], [0, PH.y, 0], 38, wide ? -.19 : 0, wide ? -.02 : -.12],
      // back up to the bails
      [5.0,  [0, .56, 11.5], [0, wide ? .84 : .60, 10.06], wide ? 44 : 50, wide ? .17 : 0, wide ? 0 : .06],
      [5.68, [0, .60, 11.3], [0, wide ? .86 : .62, 10.06], wide ? 44 : 50, wide ? .17 : 0, wide ? 0 : .06],
      [6.0,  [0, 7, 30], [0, 30, -100], 52, 0, 0],
      [6.66, [0, 10, 44], [0, 34, -100], 52, 0, 0],
      // the empty ground after the game, for the story
      [7.0,  [0, 5, 40], [0, 15, -100], 50, 0, 0],
      [7.95, [0, 2.2, 24], [0, 11, -100], 48, 0, 0],
      [8.99, [0, 5, 30], [0, 22, -100], 56, 0, 0],
      [9.12, [0, 14, 44], [0, 24, -100], 54, 0, 0],
      [9.32, [0, 66, 112], [0, 26, -30], 48, 0, 0],
      [9.62, [0, tall ? 150 : 100, tall ? 395 : 300], [0, 112, 0], 40, 0, 0],
      [10.0, [0, tall ? 156 : 106, tall ? 405 : 310], [0, 104, 0], 40, 0, 0]
    ].map(([t, p, q, f, ox, oy]) => ({ t, v: [...p, ...q, f, ox, oy] }));
    // Speed at each stop, limited so the camera never overshoots (or dips below the grass)
    keys.forEach((k, i) => { const A = keys[i - 1], B = keys[i + 1]; k.m = k.v.map((v, j) => { if (!A || !B) return 0; const l = (v - A.v[j]) / (k.t - A.t), r = (B.v[j] - v) / (B.t - k.t); return l * r <= 0 ? 0 : 2 * l * r / (l + r); }); });
  }
  function at(t) {
    let i = 0; while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const A = keys[i], B = keys[i + 1], h = B.t - A.t, u = clamp((t - A.t) / h), u2 = u * u, u3 = u2 * u;
    return A.v.map((v, j) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * h * A.m[j] + (3 * u2 - 2 * u3) * B.v[j] + (u3 - u2) * h * B.m[j]);
  }

  const scenes = [...root.querySelectorAll('main > section')], foot = root.querySelector('footer'); let tops = [], lead = 0;
  // `lead`: whatever stands above the front page (the gold Beta strip, an announcement). The menu starts under it.
  function measure() { if (signal.aborted) return; const at = (e) => e.getBoundingClientRect().top + scrollY; lead = at(root); tops = [...scenes, foot].map((e) => [at(e), e.offsetHeight]); path(); }
  measure(); addEventListener('resize', measure, { signal }); document.fonts?.ready.then(measure);
  const grown = new ResizeObserver(measure); grown.observe(document.body);

  const go = (to, y) => { if (lenis) lenis.scrollTo(y, { duration: to ? 5 : 2.5 }); else scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }); };
  if (!calm) import('lenis').then(({ default: Lenis }) => { if (!signal.aborted) lenis = new Lenis({ lerp: .09 }); }).catch(() => {});
  root.querySelectorAll('a[href^="#"]').forEach((a) => a.onclick = (e) => { e.preventDefault(); const to = a.getAttribute('href') === '#split' ? tops[2][0] + innerHeight * .35 : 0; go(to, to); });

  /* ---------- Day/Night, for this page only ----------
     `dk` goes from 0 (day) to 1 (night) in half a second. A night match starts under the moon with the floodlights off, so they still
     come on in scene 4, and it ends with all of them on instead of a sunrise. */
  let dk = isNight() ? 1 : 0, before = 0;
  const paintMode = () => { const n = isNight(), b = $('mode'); b.setAttribute('aria-pressed', n); b.title = n ? 'Switch to day' : 'Switch to night';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = n ? '#0b1119' : '#a3c4e0'; }); };
  $('mode').onclick = () => { chooseMode(!isNight()); paintMode(); }; paintMode();

  const set = (el, o, tf) => { el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : ''; if (tf !== undefined) el.style.transform = tf; };
  let cur = null, was = 0, clunkAt = 0;
  const adds = [...$('adds').children];
  function frame(now) {
    raf = requestAnimationFrame(frame); lenis?.raf(now);
    const y = scrollY, vh = innerHeight;
    if (!tops[0][1]) return; // hidden: a phone held sideways shows "Turn your phone upright"
    let goal = 0; tops.forEach(([a, h], i) => { if (y >= a && i < 10) goal = Math.min(i + (y - a) / h, 10); });
    if (cur === null || calm) cur = goal; cur += (goal - cur) * (Math.abs(goal - cur) > 1.5 ? .3 : .16); if (Math.abs(goal - cur) < 1e-4) cur = goal;
    { const to = isNight() ? 1 : 0, by = before && !calm ? Math.min(now - before, 50) / 500 : 1; dk = to > dk ? Math.min(to, dk + by) : Math.max(to, dk - by); before = now; }
    const t = cur, loc = (i) => { const [, h] = tops[i]; return (t - i) * h / (h - vh); };

    /* scene 1: the headline spreads and thins as the camera passes through it */
    const p1 = loc(0), k = part(p1, .02, .34);
    set($('hero'), 1 - part(p1, .2, .34), `translateY(${-k * 70}px)`); $('hero').style.pointerEvents = p1 > .2 ? 'none' : '';
    $('h1a').style.cssText = `font-weight:${mix(520, 180, k)};transform:scale(${1 + k * .16})`; $('h1b').style.cssText = `font-weight:${mix(520, 860, k)};transform:scale(${1 + k * .10})`;
    const six = step(p1, .60, .68), wk = step(p1, .82, .90);
    set($('six'), six * (1 - step(p1, .76, .82)), `translateY(${(1 - six) * 40 - step(p1, .76, .82) * 40}px)`); $('six').style.fontWeight = mix(200, 560, six);
    set($('week'), wk, `translateY(${(1 - wk) * 40}px)`); $('week').style.fontWeight = mix(200, 560, wk);

    /* scene 2: three costs make the total, then it breaks into eleven */
    const p2 = loc(1); let sum = 0;
    adds.forEach((li, i) => { const a = step(p2, .10 + i * .09, .18 + i * .09); set(li, a * (1 - step(p2, .44, .52)), `translateY(${(1 - a) * 24}px)`); sum += [4400, 1100, 1100][i] * a; });
    const br = step(p2, .50, .78), n = br > 0 ? mix(6600, 600, br) : sum;
    $('totaln').textContent = (Math.round(n / 20) * 20).toLocaleString('en-IN');
    $('total').style.fontWeight = Math.round(mix(640, 120, br)); set($('total'), part(p2, .07, .14) * (1 - part(p2, .66, .80)), `scale(${mix(mix(.82, 1, step(p2, .08, .4)), .22, br)})`);
    set($('under'), step(p2, .84, .93));

    /* scene 3 */
    const pan = step(t, 2.02, 2.14);
    set($('panel'), pan); $('panel').style.pointerEvents = pan > .6 ? 'auto' : 'none';
    field.classList.toggle('play', t > 2.02 && t < 2.72);

    /* scene 4: the sun goes, then the lights come on one tower at a time */
    const p4 = loc(3), dawn = t >= 8.5, p9 = loc(9), night = mix(dawn ? .3 * (1 - step(p9, 0, .2)) : step(p4, -.02, .52), 1, dk), warm = (1 - dk) * (dawn ? 1 - .8 * step(p9, .1, .75) : step(p4, -.2, .12) * (1 - step(p4, .30, .55)));
    const order = [2, 0, 5, 7, 8, 9, 6, 4, 3, 1];
    const lights = order.map((o) => { if (dawn) return dk; if (t > 6.5) return o === 7 ? 1 : 1 - step(t, 6.72 + o * .012, 6.8 + o * .012); const a = part(p4, .42 + o * .035, .45 + o * .035); return a <= 0 || a >= 1 || calm ? Math.round(a) : (Math.sin(a * 40 + o) > -.1 ? .35 + a * .65 : .08); });
    set($('dues'), step(p4, .14, .24)); $('shade').classList.toggle('all', t > 3.98); $('shade').style.opacity = t < 3.98 ? step(p4, .10, .24) * (1 - step(t, 3.8, 3.97)) : step(t, 4.0, 4.14) * (1 - .45 * step(t, 4.8, 5.0)) * (1 - step(t, 5.86, 5.98)) + (t < 8.5 ? .82 * step(t, 6.72, 6.95) : 0);
    const sh = $('all').getBoundingClientRect(), sheet = sh.top < 36 && sh.bottom > 36, hide = sh.top <= 0 && sh.bottom >= vh;
    const lum = mix(sheet || t >= 8.9 ? 0 : t < .7 ? step(t, .27, .32) * (1 - step(t, .42, .47)) : step(t, 1.06, 1.16), 1, dk);
    const c = Math.round(mix(11, 246, lum)); root.style.setProperty('--ink', `rgb(${c},${c + 3},${c + 6})`); root.classList.toggle('night', lum > .5); $('nav').style.top = `${Math.max(0, lead - y)}px`; $('nav').classList.toggle('solid', sheet); $('nav').classList.toggle('dim', !sheet && $('why').getBoundingClientRect().top < -40 && t < 8.5); $('sky').classList.toggle('night', night > .5); $('sky').classList.toggle('above', t < 3.2 || dawn);

    /* sound: a clunk for each tower that comes on, and a murmur that follows the camera */
    { const lit = lights.filter((l) => l > .05).length; if (lit > was && t > 3 && t < 4 && now - clunkAt > 60) { Snd.play('clunk', .55, .92 + (lit % 4) * .05); clunkAt = now; } was = lit;
      Snd.mood(sheet ? .015 : t < 1 ? mix(.10, .42, step(t, .1, .5)) : t < 3 ? .26 : t < 6 ? .36 : t < 8.5 ? mix(.30, .03, step(t, 6.6, 7)) : .12, now); }

    if (p4 > .84 && t < 4.3 && !sent && goal >= t - .01) dues.auto();

    if (!S) $('sky').style.setProperty('--dim', Math.max(step(t, 1.0, 1.16) * (1 - step(t, 3.2, 3.4)), t < 3.2 || dawn ? .55 * dk : 0));

    /* camera */
    const s = at(calm ? (t < .4 ? 0 : t < 1.12 ? 1 : t < 2.02 ? 1.9 : t < 3 ? 2.4 : t < 3.9 ? 3.7 : t < 4.8 ? 4.4 : t < 5.85 ? 5.4 : t < 6.9 ? 6.5 : t < 8.5 ? 7.4 : 9.7) : t);
    if (S && !hide && !S.draw({ pos: [s[0], Math.max(.05, s[1]), s[2]], to: s.slice(3, 6), fov: s[6], ox: s[7], oy: s[8], night, warm, moon: dawn ? 0 : dk * (1 - step(p4, .42, .72)), focus: step(t, 1.42, 1.62) * (1 - step(t, 2.86, 3.02)), sun: dawn ? mix(.07, .62, step(p9, 0, .8)) : mix(.80, .04, step(p4, -.3, .3)), lights, zing: D.zing(), pop: t > 4.9 && t < 6.1 ? D.pop(now) : 0 }, now)) { S = null; ground.abort(); flat(); }

    /* the players fly from the middle of the bill to their places */
    const seen = step(p2, .50, .56) * (1 - step(t, 2.76, 2.92)); field.style.visibility = seen < .01 ? 'hidden' : '';
    if (seen > .01) { const [W, H] = S ? S.size() : [innerWidth, innerHeight];
      men.forEach((m, i) => { const f = step(p2, .50 + (i % 6) * .022, .74 + (i % 6) * .022); let q = S ? S.place(m.x, m.z) : [W * (innerWidth > 820 ? .3 : .5) + m.x * W * (innerWidth > 820 ? .0037 : .0066), innerWidth > 820 ? H * .5 + m.z * H * .0062 : H * .33 + m.z * H * .0043];
        const arc = Math.sin(f * Math.PI) * -46; m.el.style.opacity = seen; m.el.style.transform = `translate(${mix(W / 2, q[0], f)}px,${mix(vh / 2, q[1], f) + arc}px) scale(${mix(.5, 1, f)})`; }); }

    /* scene 5: the phone starts as a speck against the stumps and grows as the camera reaches it */
    const ph = $('phone'), on = step(t, 3.86, 3.94) * (1 - step(t, 4.9, 4.97)); ph.style.visibility = on < .01 ? 'hidden' : 'visible';
    if (on > .01) { let c = [innerWidth * (innerWidth > 820 ? .69 : .5), vh * .6], hh = fit;
      if (S) { const u = S.place(0, PH.z, PH.y + PH.h / 2), d = S.place(0, PH.z, PH.y - PH.h / 2); hh = d[1] - u[1]; c = [(u[0] + d[0]) / 2, (u[1] + d[1]) / 2]; }
      ph.style.opacity = on; ph.style.transform = `translate(${c[0]}px,${c[1]}px) translate(-50%,-50%) scale(${hh / ph.offsetHeight})`; ph.classList.toggle('play', t > 4.1 && t < 4.78); }
    D.watch(t > 4.19 && t < 4.74, now);
    set($('payt'), step(t, 4.02, 4.12) * (1 - step(t, 4.74, 4.84)));
    set($('collt'), step(t, 4.96, 5.06)); $('collt').style.pointerEvents = t > 4.98 && t < 5.9 ? 'auto' : 'none';
    const up = step(t, 5.9, 6.06); set($('board'), up, `translateY(${(1 - up) * 60}px)`);

    /* scene 9: the bill comes back as nothing left to collect */
    const z = step(p9, .30, .68), owed = D.total(); $('zero').textContent = inr(Math.round(owed * (1 - z) / 10) * 10); $('zero').style.fontWeight = Math.round(mix(640, 200, z));
    set($('end'), step(p9, .12, .26)); const ec = step(p9, .72, .84); set($('endc'), ec, `translateY(${(1 - ec) * 30}px)`);
  }
  let raf = requestAnimationFrame(frame);
  return () => { off.abort(); cancelAnimationFrame(raf); grown.disconnect(); lenis?.destroy(); S = null; };
}
