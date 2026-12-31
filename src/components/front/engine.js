import { createDemos } from './demos';

/** Starts the front page inside `root` and returns how to stop it (all of it: the 3D, every listener). */
export function start(root) {
  const off = new AbortController(), { signal } = off, $ = (id) => document.getElementById(id);
  let G = null, lenis = null, dirty = true;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const step = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  // The words work at once; the ground arrives when its code has. Where 3D can't run, or only as a slideshow, its pictures stand in.
  const ground = new AbortController(), flat = () => { G = null; $('sky')?.classList.add('flat'); dirty = true; }; signal.addEventListener('abort', () => ground.abort());
  import('./ground').then(({ createGround }) => { if (signal.aborted) return;
    G = createGround($('ground'), getComputedStyle(root).getPropertyValue('--font-saira').split(',')[0], ground.signal); if (!G) return flat(); measure(); $('view').classList.add('on'); }).catch(flat);

  /* ---------- The match: the same splitting rule as the app. Captain first, then A to Z ---------- */
  // x is across the pitch, z along it, in metres
  const men = [['You', 1.8, 10.5], ['Arjun', -2.2, -12.5], ['Deepak', -13, -9], ['Imran', -26, -2], ['Karan', 24, -5], ['Manish', -20, 13], ['Nikhil', 23, 8], ['Rohit', 2, 24], ['Sahil', 15, 21], ['Vikram', -15, -23], ['Yash', 15, -22], ['Aman', 11.5, -11.5], ['Farhan', -11, 5], ['Gurpreet', 11, 2], ['Joseph', -28, -15], ['Pranav', 28, 21]]
    .map(([name, x, z]) => ({ name, x, z, s: '', due: 0, len: 1, on: 0 }));
  const costs = [['Ground', 4400, true], ['Umpire', 1100, false], ['Two balls', 1100, false], ['Lunch', 1650, false]].map(([name, amount, on]) => ({ name, amount, on }));
  // `count`: how many played (typed by the visitor). `touched`: they changed the bill themselves, so scrolling no longer does. `sent`: the dues went out
  let count = 11, touched = false, playing = false, sent = false;
  const team = () => men.slice(0, count), payers = () => team().filter((m) => !m.s), bill = () => costs.reduce((a, c) => a + (c.on ? c.amount : 0), 0);
  function split() {
    const pay = payers(); men.forEach((m) => m.due = 0);
    for (const c of costs) if (c.on) { const each = Math.floor(c.amount / pay.length); let left = c.amount - each * pay.length; for (const m of pay) m.due += each + (left-- > 0 ? 1 : 0); }
    return pay;
  }
  const tell = (t) => { $('say').textContent = t; };
  const field = $('field'); field.replaceChildren();
  men.forEach((m) => {
    const b = m.el = document.createElement('button'); b.className = 'man'; b.type = 'button'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = m.name;
    b.onclick = () => { const next = { '': 'waived', waived: 'out', out: '' }[m.s], you = m.name === 'You'; if (next === 'waived' && payers().length === 1) return tell('Someone has to pay for the ground.');
      touched = true; m.s = next;
      show(next === 'waived' ? `${you ? 'You pay' : `${m.name} pays`} nothing for this match. The others cover it.` : next === 'out' ? `${m.name} didn't play, so that's one fewer to share.` : `${you ? 'You are' : `${m.name} is`} back in.`); };
    field.append(b);
  });
  $('costs').innerHTML = costs.map((c, i) => `<li><button type="button" data-i="${i}"><span class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7"/></svg></span><span>${c.name}</span><b></b></button></li>`).join('');
  const costEls = [...$('costs').querySelectorAll('button')];
  costEls.forEach((b, i) => b.onclick = () => { const c = costs[i]; if (c.on && costs.filter((x) => x.on).length === 1) return tell('Keep at least one cost on the bill.');
    touched = true; c.on = !c.on; show(`${c.name}, ${inr(c.amount)}, ${c.on ? 'is shared by everyone who pays.' : 'is off the bill.'}`); });

  /* The scoreboard at the bottom: a plate turns only when its number changes */
  const plates = (el, text) => { const was = el.dataset.t; if (was === text) return; const old = (was || '').padStart(text.length); el.dataset.t = text;
    el.innerHTML = [...text].map((c, i) => /\d/.test(c) ? `<i${was && old[i] !== c ? ' class="turn"' : ''}>${c}</i>` : `<i class="s">${c}</i>`).join(''); };
  function show(msg) {
    const pay = split(), lo = Math.min(...pay.map((m) => m.due)), hi = Math.max(...pay.map((m) => m.due));
    root.querySelectorAll('[data-each]').forEach((b) => { b.textContent = inr(lo); b.style.fontSize = lo > 9999 ? '.62em' : ''; });
    root.querySelectorAll('[data-eachl]').forEach((b) => { b.textContent = hi > lo ? 'About' : 'Each owes'; });
    costEls.forEach((b, i) => { b.setAttribute('aria-pressed', costs[i].on); b.querySelector('b').textContent = inr(costs[i].amount); });
    men.forEach((m) => { const text = m.s === 'waived' ? 'Waived' : m.s ? 'Out' : inr(m.due); m.el.dataset.s = m.s; m.el.firstChild.textContent = text;
      m.el.setAttribute('aria-label', `${m.name}: ${m.s === 'waived' ? 'waived' : m.s ? "didn't play" : `pays ${text}`}. Tap to change.`); });
    plates($('got'), inr(0)); plates($('bill'), inr(bill())); plates($('paid'), '0'); plates($('togo'), String(pay.length));
    $('reset').hidden = !touched;
    if (msg) tell(msg + (hi > lo ? ` It doesn't divide evenly, so some pay ₹${hi - lo} more, captain first.` : ''));
    if (sent) unsend();
    demos(); dirty = true;
  }
  $('reset').onclick = () => { men.forEach((m) => m.s = ''); costs.forEach((c, i) => c.on = i < 3); show('Back to everyone paying, with the umpire and the balls.'); $('reset').hidden = true; };

  /* The two questions on the first screen */
  const num = (el) => parseInt(el.value.replace(/\D/g, ''), 10) || 0;
  const setCost = (n, write = true) => { costs[0].amount = clamp(n, 100, 99900); if (write) $('cost').value = costs[0].amount.toLocaleString('en-IN'); show(); };
  const setCount = (n, write = true) => { count = clamp(n, 2, men.length); if (write || n > men.length) $('count').value = count; men.slice(count).forEach((m) => m.s = ''); if (!payers().length) men.forEach((m) => m.s = ''); show(); };
  $('cost').oninput = () => { const n = num($('cost')); if (n >= 100) setCost(n, false); }; $('cost').onblur = () => setCost(num($('cost')) || 4400);
  $('count').oninput = () => { const n = num($('count')); if (n >= 2) setCount(n, false); }; $('count').onblur = () => setCount(num($('count')) || 11);
  for (const el of [$('cost'), $('count')]) { el.onfocus = () => { el.select(); $('score').classList.add('away'); }; el.addEventListener('blur', () => $('score').classList.remove('away'), { signal }); el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; }
  root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { const d = +b.dataset.d; if (b.dataset.f === 'cost') setCost(costs[0].amount + d); else setCount(count + d); });

  /* ---------- Slide to share dues, then pay, approve, Form and the list (demos.js) ---------- */
  const D = createDemos(root, signal);
  const dues = D.slider($('slide'), 'Slide to share dues', (say) => {
    sent = true; const to = payers().filter((m) => m.name !== 'You'); say(to.length ? `Shared with ${to.length} player${to.length > 1 ? 's' : ''}` : 'Only you are paying');
    const few = innerWidth < 821 ? 2 : 3; $('msgs').innerHTML = to.slice(0, few).map((m, i) => `<li style="animation-delay:${.25 + i * .22}s"><svg viewBox="96 96 320 320" aria-hidden="true"><path d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z"/><path d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z"/></svg><span><b>To ${m.name}</b>Your share vs Home XI is ${inr(m.due)}. Scan the QR to pay.</span></li>`).join('');
  });
  function unsend() { sent = false; dues.reset(); $('msgs').innerHTML = ''; }
  function demos() { D.pay(payers().find((m) => m.name !== 'You')); D.setMen(team()); }
  D.onReset = () => $('reset').onclick();
  D.formInit(); D.list(); show();

  /* ---------- The camera's path. t counts sections: 0 opening, 1 story, 2 split, 3 dues, 4 pay, 5 collect, 6 Form, 7 features, 8 the end ---------- */
  let keys = [], fit = 600, plan = [0, 0, 1];
  function path() {
    const W = innerWidth, H = innerHeight, wide = W > 820, bar = wide ? 76 : 70, T19 = Math.tan(19 * Math.PI / 180);
    fit = wide ? Math.min(H * .84, 700) : Math.min(H * .73, 640, W * .9 * 1.82); // how tall the phone is
    // From above, the whole ground fits beside the ticket on a computer, and over it on a phone
    const boxH = wide ? H - 74 - bar : Math.min(H - 64 - bar - (H < 720 ? 214 : 326), W), boxW = wide ? W - Math.min(430, W * .36) - Math.max(16, W * .044) * 2 : W, d = 68, up = d * Math.max(H / boxH, H / boxW) / (2 * T19), mid = wide ? 74 + boxH / 2 : 64 + boxH / 2;
    plan = [boxW / 2, mid, Math.min(boxW, boxH) / d]; // the same view without 3D: the middle of the pitch, and pixels to a metre
    const top = [[0, up, up * .10], [0, 0, 0], 38, wide ? .5 - boxW / 2 / W : 0, (H / 2 - mid) / H];
    const low = wide ? [[5, 7.6, 57], [0, 6.4, -30], 40, -.05, 0] : [[3, 9.5, 61], [0, 2.6, -30], 54, 0, 0], nigh = wide ? [[5, 7.2, 52], [0, 6.4, -30], 40, -.05, 0] : [[3, 9, 57], [0, 2.6, -30], 54, 0, 0];
    const dusk = wide ? [[-8, 6, 50], [0, 9, -30], 44, 0, 0] : [[-3, 8, 58], [0, 8, -30], 56, 0, 0], end = wide ? [[-10, 7, 50], [0, 7.5, -30], 44, 0, 0] : [[-4, 9, 58], [0, 7.5, -30], 56, 0, 0];
    // The jump from the opening to the view from above happens behind the story, which covers the screen
    keys = [[0, ...low], [1.02, ...nigh], [1.04, ...top], [2.9, ...top], [3.24, ...dusk], [6.8, ...nigh], [7.5, ...end], [9, [end[0][0], end[0][1], end[0][2] - 3], ...end.slice(1)]];
  }
  const at = (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const A = keys[i], B = keys[i + 1], k = step(t, A[0], B[0]), v = (p, q) => p.map((x, j) => mix(x, q[j], k));
    return { pos: v(A[1], B[1]), to: v(A[2], B[2]), fov: mix(A[3], B[3], k), ox: mix(A[4], B[4], k), oy: mix(A[5], B[5], k) }; };

  const scenes = [...root.querySelectorAll('main > section')], foot = root.querySelector('footer'); let tops = [], lead = 0;
  // `lead`: whatever stands above the front page (the gold Beta strip, an announcement). The menu starts under it, and the first screen is that much shorter.
  function measure() { if (signal.aborted) return; const top = (e) => e.getBoundingClientRect().top + scrollY; lead = top(root); root.style.setProperty('--lead', `${lead}px`); tops = [...scenes, foot].map((e) => [top(e), e.offsetHeight]); path();
    if (G) { const [w, h] = G.dims(), v = $('view'); if (v.clientWidth !== w || Math.abs(v.clientHeight - h) > 120) G.size(); } dirty = true; }
  measure(); addEventListener('resize', measure, { signal }); document.fonts?.ready.then(measure);
  const grown = new ResizeObserver(measure); grown.observe(document.body);

  if (!calm) import('lenis').then(({ default: Lenis }) => { if (!signal.aborted) lenis = new Lenis({ lerp: .09 }); }).catch(() => {});
  root.querySelector('.brand').onclick = (e) => { e.preventDefault(); if (lenis) lenis.scrollTo(0, { duration: 2.5 }); else scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); };

  const set = (el, o, tf) => { el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : ''; if (tf !== undefined) el.style.transform = tf; };
  let cur = null;
  function frame(now) {
    raf = requestAnimationFrame(frame); lenis?.raf(now);
    const y = scrollY, vh = innerHeight, END = scenes.length;
    if (!tops[0][1]) return; // hidden: a phone held sideways shows "Turn your phone upright"
    let goal = 0; tops.forEach(([a, h], i) => { if (y >= a && i < END) goal = Math.min(i + (y - a) / h, END); });
    if (cur === null || calm) { if (cur !== goal) dirty = true; cur = goal; }
    if (cur !== goal) { cur += (goal - cur) * (Math.abs(goal - cur) > 1.5 ? .3 : .16); if (Math.abs(goal - cur) < 1e-4) cur = goal; dirty = true; }
    // a player's shadow is as long as what they owe: it moves when the bill does
    men.forEach((m, i) => { for (const [k, to] of [['on', i < count ? 1 : 0], ['len', m.s ? 0 : clamp(m.due / 600, .45, 1.7)]]) if (m[k] !== to) { m[k] = calm || Math.abs(m[k] - to) < .004 ? to : m[k] + (to - m[k]) * .13; dirty = true; } });
    const t = cur, loc = (i) => { const [, h] = tops[i]; return (t - i) * h / (h - vh); };
    D.watch(t > 4.19 && t < 4.74, now);
    if (!dirty) { G?.rest(); return; } dirty = false;

    /* the menu: dark letters on the evening sky and the sheet, light ones on everything else */
    const story = $('why').getBoundingClientRect(), sh = $('all').getBoundingClientRect(), sheet = sh.top < 36 && sh.bottom > 36, tin = story.top < 36 && story.bottom > 36;
    const dark = !sheet && story.top < 36 && sh.top >= 36;
    root.classList.toggle('night', dark); $('nav').style.top = `${Math.max(0, lead - y)}px`; $('nav').classList.toggle('solid', sheet); $('nav').classList.toggle('tin', tin); $('nav').classList.toggle('over', dark && !tin);

    /* split it: the umpire and the balls join the bill as you scroll, until you change something yourself */
    if (!touched) { const on = [t > 2.24, t > 2.38]; if (costs[1].on !== on[0] || costs[2].on !== on[1]) { const i = on[1] && !costs[2].on && costs[1].on ? 2 : on[0] && !costs[1].on ? 1 : 0; costs[1].on = on[0]; costs[2].on = on[1];
      if (i) { costEls[i].classList.remove('fresh'); void costEls[i].offsetWidth; costEls[i].classList.add('fresh'); } show(); dirty = false; } }
    const here = 1 - $('split').getBoundingClientRect().top / vh, pan = step(here, .72, 1) * (1 - step(t, 2.86, 2.95));
    set($('panel'), pan); $('shR').style.opacity = t < 1.03 ? 0 : 1 - step(t, 2.86, 2.95); // already dark behind the story
    const play = here > .9 && t < 2.9; if (play !== playing) { playing = play; field.classList.toggle('play', play); }
    $('score').classList.toggle('off', t > 2.9);

    /* the dues go out as the light goes */
    const p3 = loc(3), night = t < 7.4 ? step(t, 2.88, 3.2) : 0;
    set($('dues'), step(p3, .14, .24)); $('shade').classList.toggle('all', t > 3.98); $('shade').style.opacity = t < 3.98 ? step(p3, .06, .2) * (1 - step(t, 3.8, 3.97)) : t < 7.4 ? step(t, 4.0, 4.14) : 0;
    $('sky').classList.toggle('night', night > .5); $('sky').classList.toggle('top', t > 1.1 && t < 3);
    if (p3 > .84 && t < 4.3 && !sent && goal >= t - .01) dues.auto();

    /* the ground, unless something solid covers it */
    const hidden = (r) => r.top <= 0 && r.bottom >= vh;
    const c = at(calm ? (t < 1.03 ? 0 : t < 2.95 ? 2 : t < 7.4 ? 4 : 8.5) : t);
    if (G && !hidden(story) && !hidden(sh)) { if (!G.draw({ ...c, night, men }, now)) { ground.abort(); flat(); } } else G?.rest();

    const seen = pan > 0 ? step(here, .72, 1) * (1 - step(t, 2.84, 2.93)) : 0, wide = innerWidth > 820;
    men.forEach((m) => { const o = seen * m.on; set(m.el, o); if (o < .01) return; const q = G ? G.place(m.x, 0, m.z - 1.4) : [plan[0] + m.x * plan[2], plan[1] + (m.z + 1) * plan[2]];
      m.el.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translateY(-100%)`; });

    /* pay on the phone, approve, Form */
    const ph = $('phone'), on = step(t, 3.98, 4.12) * (1 - step(t, 4.78, 4.9)); ph.style.visibility = on < .01 ? 'hidden' : 'visible'; ph.classList.toggle('play', t > 4.1 && t < 4.78);
    if (on > .01) { ph.style.opacity = on; ph.style.transform = `translate(${innerWidth * (wide ? .69 : .5)}px,${vh * (wide ? .52 : .6) + (1 - on) * 60}px) translate(-50%,-50%) scale(${fit / ph.offsetHeight})`; }
    set($('payt'), step(t, 4.02, 4.12) * (1 - step(t, 4.74, 4.84)));
    set($('collt'), step(t, 4.96, 5.06)); $('collt').style.pointerEvents = t > 4.98 && t < 5.9 ? 'auto' : 'none';
    const up = step(t, 5.9, 6.06); set($('board'), up, `translateY(${(1 - up) * 60}px)`);

    /* the end: the bill comes back as nothing left to collect */
    const p8 = loc(8), z = step(p8, .30, .68); $('zero').textContent = inr(Math.round(D.total() * (1 - z) / 10) * 10);
    set($('end'), step(p8, .02, .16)); const ec = step(p8, .72, .84); set($('endc'), ec, `translateY(${(1 - ec) * 30}px)`);
  }
  let raf = requestAnimationFrame(frame);
  return () => { off.abort(); cancelAnimationFrame(raf); grown.disconnect(); lenis?.destroy(); G = null; };
}
