import { createDemos } from './demos';
import { createGround } from './ground';
import { createSound } from './sound';
import alonePic from './img/alone.webp';
import aloneMask from './img/alone-m.webp';

/** Starts the front page inside `root` and returns how to stop it (every listener too). */
export function start(root) {
  const off = new AbortController(), { signal } = off, $ = (id) => document.getElementById(id);
  let G = null, dirty = true;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const step = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  // The words work at once; the pictures arrive when they have loaded. Until then there is a plain evening sky
  /* side by side on computers and on phones held sideways; one above the other on a phone or tablet held upright */
  const side2 = matchMedia('(min-width:821px) and (orientation:landscape),(min-width:560px) and (max-height:500px)'), low2 = matchMedia('(min-width:821px) and (max-height:600px),(min-width:560px) and (max-height:500px)');
  const view = $('view'), sound = createSound(signal); let armed = false;
  G = createGround(view, signal, () => { dirty = true; view.classList.add('on'); }); G.size();
  let lenis = null; if (!calm) import('lenis').then(({ default: Lenis }) => { if (!signal.aborted) { lenis = new Lenis({ lerp: .1, wheelMultiplier: .95 }); signal.addEventListener('abort', () => lenis.destroy()); } }, () => {});

  /* ---------- The match: the same splitting rule as the app. Captain first, then A to Z ---------- */
  // x is across the pitch, z along it, in metres
  const men = [['You', -2.3, 17, 'bowler'], ['Arjun', -1, -12.6, 'wicketkeeper'], ['Deepak', -12.8, -16, 'gully'], ['Imran', -26, -8, 'deep point'], ['Karan', 27, 5, 'deep midwicket'], ['Manish', -14.8, 3, 'cover'], ['Nikhil', 14, -2, 'midwicket'], ['Rohit', -14, 14.5, 'mid-off'], ['Sahil', 12, 19, 'mid-on'], ['Vikram', -17, -25, 'third man'], ['Yash', 17, -25, 'fine leg'],
    ...['Aman', 'Farhan', 'Gurpreet', 'Joseph', 'Pranav'].map((name) => [name, 0, 0, 'on the bench'])]   // cricket allows eleven on the field: the rest share the bill from the bench
    .map(([name, x, z, spot]) => ({ name, x, z, spot, s: '', due: 0, len: 1, on: 0, ring: 0 })), ELEVEN = 11;
  // The other side's two batters and the umpire: on the field, never on your bill
  const others = [['bat', .55, -7.7], ['bat', 2.3, 7.7], ['umpire', .4, 12.6]].map(([role, x, z]) => ({ role, x, z, len: 1, on: 1, ring: 0, s: '' })), all = [...men, ...others];
  Object.assign(men[0], { endtall: -3.3 }); Object.assign(others[1], { end: 4.4, endtall: 3.4 }); Object.assign(others[2], { tall: -.55 });
  // Only costs that a waiver covers in the app (ground, umpire, balls): food would need explaining (owner, 1 Jan 2027)
  const costs = [['Ground', 4400, true], ['Umpire', 1100, false], ['Two Balls', 1100, false]].map(([name, amount, on]) => ({ name, amount, on }));
  // `count`: how many played (typed by the visitor). `touched`: they changed the bill themselves, so scrolling no longer does. `sent`: the dues went out
  let fly = 0, count = 11, touched = false, playing = false, sent = false, w = -1, cards = [], ok = new Set(), waiting = null;
  const team = () => men.slice(0, count), payers = () => team().filter((m) => !m.s), bill = () => costs.reduce((a, c) => a + (c.on ? c.amount : 0), 0);
  function split() {
    const pay = payers(); men.forEach((m) => m.due = 0);
    for (const c of costs) if (c.on) { const each = Math.floor(c.amount / pay.length); let left = c.amount - each * pay.length; for (const m of pay) m.due += each + (left-- > 0 ? 1 : 0); }
    return pay;
  }
  const tell = (t) => { $('say').textContent = t; };
  const again = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }, pop = (m) => { if (!calm) again(m.el, 'pop'); };
  const field = $('field'); field.replaceChildren(); $('subs').replaceChildren();
  men.forEach((m, i) => {
    const b = m.el = document.createElement('button'); b.className = i < ELEVEN ? 'man' : 'sub'; b.type = 'button'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = m.name; b.lastChild.dataset.spot = m.spot[0].toUpperCase() + m.spot.slice(1);
    b.onclick = () => { const next = { '': 'waived', waived: 'out', out: '' }[m.s], you = m.name === 'You'; if (next === 'waived' && payers().length === 1) return tell('Someone has to pay for the ground.');
      touched = true; m.s = next; m.ring = calm ? 0 : 1; pop(m); sound.play(next === '' ? 'bat' : next === 'out' ? 'stumps' : 'clunk', next === 'out' ? .9 : .5, next === 'out' ? 1 : 1.1); where(m);
      show(next === 'waived' ? `${you ? `You're the ${m.spot}. You pay` : `${m.name}, ${m.spot}, pays`} nothing for this match. The others cover it.` : next === 'out' ? `${m.name} didn't play, so that's one fewer to share.` : `${you ? 'You are' : `${m.name} is`} back in.`); };
    (i < ELEVEN ? field : $('subs')).append(b);
  });
  /* tap a player and the tag also says where he fields */
  let spotted; const where = (m) => { clearTimeout(spotted); men.forEach((x) => x.el.classList.toggle('spot', x === m)); spotted = setTimeout(() => m.el.classList.remove('spot'), 2600); };
  /* tap the striker: he hits it out of the ground. Nobody is charged for the ball */
  const rival = document.createElement('button'); rival.className = 'man rival'; rival.type = 'button'; rival.innerHTML = '<span>Home XI</span>'; rival.setAttribute('aria-label', 'Home XI batter. Tap to see him hit a six.'); field.append(rival);
  rival.onclick = () => { if (fly > 0) return; fly = calm ? 0 : 1; dirty = true; sound.play('bat', 1); tell('Six, over the nets. The ball is lost, and the ground fee covers it.'); };
  $('costs').innerHTML = costs.map((c, i) => `<li><button type="button" data-i="${i}"><span class="tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 7"/></svg></span><span>${c.name}</span><b></b></button></li>`).join('');
  const costEls = [...$('costs').querySelectorAll('button')];
  costEls.forEach((b, i) => b.onclick = () => { const c = costs[i]; if (c.on && costs.filter((x) => x.on).length === 1) return tell('Keep at least one cost on the bill.');
    touched = true; c.on = !c.on; sound.play('clunk', .5, c.on ? 1.2 : .9); if (c.name === 'Umpire' && c.on && !calm) others[2].ring = 1;
    show(`${c.name}, ${inr(c.amount)}, ${c.on ? 'is shared by everyone who pays.' : 'is off the bill.'}`); });

  /* The scoreboard at the bottom: a plate turns only when its number changes */
  const plates = (el, text) => { const was = el.dataset.t; if (was === text) return; const old = (was || '').padStart(text.length); el.dataset.t = text; if (was && armed) sound.play('clunk', .22, 1.35);
    el.innerHTML = [...text].map((c, i) => /\d/.test(c) ? `<i${was && old[i] !== c ? ' class="turn"' : ''}>${c}</i>` : `<i class="s">${c}</i>`).join(''); };
  /* ---------- Who has paid, by this point (w: 0 the dues go out, to 1 all in; -1 before it) ---------- */
  const DAY = [0, .17, .40, .62, .75, .87];   // the six steps: share, pay, approve, a reminder, another, all in
  function paid(m) {
    if (m.s || w < DAY[1]) return false; if (w >= DAY[5] + .02 || m.name === 'You') return true; if (cards.includes(m)) return w >= DAY[2] && ok.has(m);
    const rest = payers().filter((x) => x.name !== 'You' && !cards.includes(x)), f = w < DAY[3] + .05 ? 0 : w < DAY[4] + .04 ? .5 * clamp((w - DAY[3] - .05) / .04) : .5 + .34 * clamp((w - DAY[4] - .04) / .04);
    return rest.indexOf(m) < Math.floor(rest.length * f);
  }
  function tags() {
    const pay = payers(), done = pay.filter(paid);
    men.forEach((m) => { const now = done.includes(m); if (now && !m.paid && armed && w < .9) { m.ring = calm ? 0 : 1; pop(m); } m.paid = now; const review = !m.paid && !m.s && cards.includes(m) && !m.no && (w >= DAY[2] && w < DAY[3] || m === waiting && w >= DAY[1] && w < DAY[3]);
      const state = m.paid ? 'paid' : m.s || (review ? 'review' : ''), text = m.paid ? 'Paid' : m.s === 'waived' ? 'Waived' : m.s ? 'Out' : review ? 'Check' : inr(m.due);
      if (m.el.dataset.s !== state) m.el.dataset.s = state; if (m.el.firstChild.textContent !== text) m.el.firstChild.textContent = text; m.el.tabIndex = playing ? 0 : -1;
      m.el.setAttribute('aria-label', playing ? `${m.name}: ${m.s === 'waived' ? 'waived' : m.s ? "didn't play" : `pays ${text}`}. Tap to change.` : `${m.name}: ${text}`); });
    plates($('got'), inr(done.reduce((a, m) => a + m.due, 0))); plates($('bill'), inr(bill())); const left = pay.filter((m) => !done.includes(m)); plates($('need'), inr(left.reduce((a, m) => a + m.due, 0))); plates($('togo'), String(left.length)); $('pl').textContent = left.length === 1 ? 'Player' : 'Players'; $('chase').classList.toggle('done', !left.length); dirty = true;
  }
  const owing = () => payers().filter((m) => !paid(m)).at(-1);
  function show(msg) {
    const pay = split(), lo = Math.min(...pay.map((m) => m.due)), hi = Math.max(...pay.map((m) => m.due));
    $('hbill').textContent = inr(bill()); $('hmen').textContent = count; $('p5').textContent = `Won by 4 runs on the ground, then ${inr(bill())} off it. Every rupee has a name, a match and a date.`;
    root.querySelectorAll('[data-each]').forEach((b) => { if (b.textContent !== inr(lo) && armed && !calm) again(b, 'bump'); b.textContent = inr(lo); b.style.fontSize = lo > 9999 ? '.62em' : ''; });
    root.querySelectorAll('[data-eachl]').forEach((b) => { b.textContent = hi > lo ? 'About' : 'Each owes'; });
    costEls.forEach((b, i) => { b.setAttribute('aria-pressed', costs[i].on); b.querySelector('b').textContent = inr(costs[i].amount); });
    $('reset').hidden = !touched; $('bench').hidden = count <= ELEVEN; root.classList.toggle('benched', count > ELEVEN); men.slice(ELEVEN).forEach((m, i) => { m.el.hidden = i + ELEVEN >= count; });
    if (msg) tell(msg + (hi > lo ? ` It doesn't divide evenly, so some pay ₹${hi - lo} more, captain first.` : ''));
    if (sent) unsend();
    // a changed bill starts the week again
    men.forEach((m) => m.no = false); ok = new Set(); waiting = null; cards = pay.filter((m) => m.name !== 'You').slice(0, 4); D.collect(cards); D.pay(cards[0]); tags(); words();
  }
  $('reset').onclick = () => { men.forEach((m) => m.s = ''); costs.forEach((c) => c.on = true); show('Back to everyone paying, with the umpire and the balls.'); $('reset').hidden = true; };

  /* The two questions on the first screen */
  const num = (el) => parseInt(el.value.replace(/\D/g, ''), 10) || 0;
  const setCost = (n, write = true) => { costs[0].amount = clamp(n, 100, 99900); if (write) $('cost').value = costs[0].amount.toLocaleString('en-IN'); show(); };
  const setCount = (n, write = true) => { count = clamp(n, 2, men.length); if (write || n > men.length) $('count').value = count; men.slice(count).forEach((m) => m.s = ''); if (!payers().length) men.forEach((m) => m.s = ''); show(); };
  $('cost').oninput = () => { const n = num($('cost')); if (n >= 100) setCost(n, false); }; $('cost').onblur = () => setCost(num($('cost')) || 4400);
  $('count').oninput = () => { const n = num($('count')); if (n >= 2) setCount(n, false); }; $('count').onblur = () => setCount(num($('count')) || 11);
  for (const el of [$('cost'), $('count')]) { el.onfocus = () => { el.select(); $('score').classList.add('away'); }; el.addEventListener('blur', () => $('score').classList.remove('away'), { signal }); el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; }
  root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { const d = +b.dataset.d; if (b.dataset.f === 'cost') setCost(costs[0].amount + d); else setCount(count + d); });

  /* ---------- After the match: share dues, pay, approve, reminders (demos.js) ---------- */
  const wa = (el, to, text) => { el.innerHTML = to ? '<svg viewBox="96 96 320 320" aria-hidden="true"><path d="M362.1 149.9A150 150 0 0 0 149.9 362.1Z"/><path d="M149.9 362.1A150 150 0 0 0 362.1 149.9Z"/></svg><span><b></b><span></span></span>' : ''; if (to) { el.querySelector('b').textContent = `To ${to}`; el.querySelector('span span').textContent = text; } };
  const D = createDemos(root, signal, {
    submitted(m, app) { waiting = m; sound.play('bat', .5, 1.1); D.paidWith(m, app); tags(); },
    approved(m) { ok.add(m); sound.play('bat', .9); tags(); }, refused(m) { m.no = true; sound.play('clunk', .7, .75); tags(); }
  });
  const dues = D.slider($('slide'), 'Slide to Share Dues', (say) => {
    sent = true; sound.play('bat', 1); $('d0').classList.add('sent'); const to = payers().filter((m) => m.name !== 'You'); say(to.length ? `Shared with ${to.length} player${to.length > 1 ? 's' : ''}` : 'Only you are paying');
    if (to[0]) wa($('wa0'), to[0].name, `Your share vs Home XI is ${inr(to[0].due)}. Scan the QR to pay.`);
  });
  function unsend() { sent = false; $('d0').classList.remove('sent'); dues.reset(); wa($('wa0')); }
  function words() {   // the reminders name someone who really hasn't paid yet
    const m = owing(), due = m && inr(m.due);
    $('p3').textContent = m ? `The first goes two days after you share the dues. You don't have to ask a friend for the same ${due} again.` : 'Nobody left to remind this time.'; $('p4').textContent = "The next goes on day five, then once a week, three more times at most. You can also remind someone yourself with a swipe.";
    for (const id of ['wa3', 'wa4']) wa($(id), m?.name, `Reminder: ${due} for the match vs Home XI is still to be paid.`);
  }
  D.onReset = () => $('reset').onclick();
  D.formInit(); D.list(); show();

  /* ---------- Where things go. t counts sections: 0 opening, 1 story, 2 split, 3 the week, 4 Form, 5 features, 6 the end ---------- */
  let fit = 1, centre = [0, 0], keep = 0, held = false, tilt = false, under = 0;
  function path() {
    const W = innerWidth, H = innerHeight, wide = side2.matches, short = low2.matches, bar = $('score').offsetHeight, nav = wide ? short ? 58 : 74 : 64, gut = Math.max(16, W * .044), side = $('panel').offsetWidth + gut + Math.min(gut, 34), tight = H < 720;
    held = wide && H <= 660; tilt = held && H <= 500 && W < 1000; root.classList.toggle('held', held); root.classList.toggle('tilt', tilt);
    /* From above. On a computer the ground stands beside the bill and may run up behind the menu; on a phone it gets all the room the bill leaves.
       `split` is the bill's own screen, `week` the six steps after it, whose words need more room on a phone */
    const ph = $('phone'), boxW = wide ? W - side : W, foot = $('panel').offsetHeight + (tight ? 24 : 34), tall = H - bar - 10, old = Math.min(H - 64 - bar - (tight ? 262 : 362), W);
    const big = Math.min(1.1 * Math.min(W - $('panel').offsetWidth - gut * 2, H - nav - bar) / 70, tall / 69, boxW / 69), room = H - 60 - bar - foot;
    const split = wide ? [boxW / 2, Math.min(nav + (H - nav - bar) / 2, H - bar - 4 - 34.4 * big), big] : [W / 2, 60 + room / 2, Math.min(W / 69.4, room / 69.4)], week = wide ? split : [W / 2, 64 + old / 2, old / 70];
    under = (wide ? short ? 48 : 58 : 56) + men[0].el.offsetHeight;
    // how big the demo phone is: it lies on its side when the window is low
    fit = held ? Math.min((H - nav - (tilt ? 10 : bar + 24)) / ph.offsetHeight, ((tilt ? W : boxW) - 24) / ph.offsetWidth, 1.25) : (wide ? Math.min(H - nav - bar - 40, 820) : Math.min(H - 150 - (tight ? 14 : bar + 10), 760, W * .92 * 1.87)) / ph.offsetHeight;
    centre = [tilt ? W / 2 : wide ? W - boxW / 2 : W / 2, held || wide ? nav + (H - nav - (tilt ? 0 : bar)) / 2 : 146 + fit * ph.offsetHeight / 2];
    { const q = root.querySelector('.ask'); keep = wide ? q.offsetLeft + q.offsetWidth : 0; }
    G.plan = [split, week];
    const sheet = (el, right) => Object.assign($(el).style, wide ? { top: '0', bottom: '0', left: right ? 'auto' : '0', right: right ? '0' : 'auto', width: `${side}px`, borderRadius: right ? '44px 0 0 44px' : '0 44px 44px 0' } : { left: '0', right: '0', width: 'auto', bottom: '0', top: `${right ? 60 + room : 64 + old - 12}px`, borderRadius: '30px 30px 0 0' });
    sheet('shR', true); sheet('shL', false);
  }

  /* six steps, six balls: an over. Tap one to go there */
  const balls6 = [...$('over').children]; balls6.forEach((b, i) => b.onclick = () => { const [a, h] = tops[3], y = a + (DAY[i] + (i === 1 ? .07 : .045)) * (h - innerHeight); if (lenis) lenis.scrollTo(y, { duration: .9 }); else scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }); });
  const scenes = [...root.querySelectorAll('main > section')], foot = root.querySelector('footer'); let tops = [], lead = 0;
  // `lead`: whatever stands above the front page (the gold Beta strip, an announcement). The menu starts under it, and the first screen is that much shorter.
  function measure() { if (signal.aborted) return; const top = (e) => e.getBoundingClientRect().top + scrollY; lead = top(root); root.style.setProperty('--lead', `${lead}px`); tops = [...scenes, foot].map((e) => [top(e), e.offsetHeight]); path();
    const [w, h] = G.dims(); if (view.clientWidth !== w || view.clientHeight !== h) G.size(); dirty = true; }
  measure(); addEventListener('resize', measure, { signal }); document.fonts?.ready.then(measure);
  const grown = new ResizeObserver(measure); grown.observe(document.body); grown.observe($('panel'));

  for (const up of root.querySelectorAll('.brand, .totop')) up.onclick = (e) => { e.preventDefault(); if (lenis) lenis.scrollTo(0, { duration: 1.6 }); else scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); if (up.matches('.totop')) root.querySelector('.brand').focus({ preventScroll: true }); };

  /* words that wake up as you read them */
  const told = []; if (!calm) root.querySelectorAll('.told p').forEach((p) => { p.innerHTML = p.textContent.split(' ').map((x) => `<b>${x}</b>`).join(' '); told.push(...p.children); });
  const note = root.querySelector('.arow p'), l1 = root.querySelector('.l1'), l2 = root.querySelector('.l2'), whyh = $('whyh'), endh = root.querySelector('.end h2'), alone = $('alone'), frameEl = alone.firstElementChild, shot = frameEl.firstElementChild, bill0 = root.querySelector('#start .fp-bill');
  let photo = shot; shot.loading = 'eager';
  G.dress(alonePic.src, aloneMask.src).then((c) => { if (signal.aborted) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', shot.alt); shot.replaceWith(c); photo = c; dirty = true; }, () => {});
  const thin = (el, v) => { v = Math.round(v / 8) * 8; if (el.wt !== v) { el.wt = v; el.style.fontWeight = v; } };
  /* a sheet arrives as a card and opens out to the edges, and closes again when it leaves */
  function sheetOf(el, vh) { const r = el.getBoundingClientRect(), a = 1 - clamp(1 - r.top / (vh * .75)), b = 1 - clamp((r.bottom - vh * .1) / (vh * .6)), W = innerWidth, key = `${a.toFixed(3)} ${b.toFixed(3)}`; if (calm || el.key === key) return; el.key = key;
    const x = Math.max(a, b) * (side2.matches ? W * .045 : 11), ra = a * 54, rb = b * 54; el.style.clipPath = a || b ? `inset(0 ${x.toFixed(1)}px round ${ra.toFixed(1)}px ${ra.toFixed(1)}px ${rb.toFixed(1)}px ${rb.toFixed(1)}px)` : 'none'; }
  let mx = 0, mxTo = 0;
  if (!calm && matchMedia('(hover:hover)').matches) root.addEventListener('pointermove', (e) => {
    mxTo = e.clientX / innerWidth * 2 - 1; const c = e.target.closest?.('.cta'); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--px', `${e.clientX - r.left}px`); c.style.setProperty('--py', `${e.clientY - r.top}px`); }
    if (cur < .8) { const r = bill0.getBoundingClientRect(), k = (v) => clamp(v, -1, 1); bill0.style.setProperty('--ry', `${(k((e.clientX - r.left - r.width / 2) / innerWidth * 2) * 5).toFixed(2)}deg`); bill0.style.setProperty('--rx', `${(k((r.top + r.height / 2 - e.clientY) / innerHeight * 2) * 4).toFixed(2)}deg`); }
  }, { signal, passive: true });

  const days = [0, 1, 2, 3, 4, 5].map((i) => $('d' + i));
  const set = (el, o, tf) => { el.style.opacity = o; el.style.visibility = o < .01 ? 'hidden' : ''; if (tf !== undefined) el.style.transform = tf; };
  let cur = null;
  function frame(now) {
    raf = requestAnimationFrame(frame); lenis?.raf(now);
    const y = scrollY, vh = innerHeight, END = scenes.length;
    if (!tops[0][1]) return; // hidden: a phone held sideways shows "Turn your phone upright"
    let goal = 0; tops.forEach(([a, h], i) => { if (y >= a && i < END) goal = Math.min(i + (y - a) / h, END); });
    if (cur === null || calm) { if (cur !== goal) dirty = true; cur = goal; }
    if (cur !== goal) { cur += (goal - cur) * (Math.abs(goal - cur) > 1.5 ? .34 : lenis ? .3 : .18); if (Math.abs(goal - cur) < 1e-4) cur = goal; dirty = true; }
    // a player's shadow is as long as what they owe: it moves when the bill does
    men.forEach((m, i) => { for (const [k, to] of [['on', i < Math.min(count, ELEVEN) ? 1 : 0], ['len', m.s || m.paid ? 0 : clamp(m.due / 600, .45, 1.7)]]) if (m[k] !== to) { m[k] = calm || Math.abs(m[k] - to) < .004 ? to : m[k] + (to - m[k]) * .13; dirty = true; } });
    all.forEach((m) => { if (m.ring > 0) { m.ring = Math.max(0, m.ring - .022); dirty = true; } }); if (fly > 0) { fly = Math.max(0, fly - .013); dirty = true; } if (Math.abs(mxTo - mx) > .004) { mx += (mxTo - mx) * .06; if (cur < 1.1 || cur > 4) dirty = true; }
    const t = cur, loc = (i) => { const [, h] = tops[i]; return (t - i) * h / (h - vh); };
    /* the week moves on with the scroll */
    const nw = t < 2.97 ? -1 : t >= 4 ? 1 : clamp(loc(3)); if (nw !== w) { const a = DAY.findLastIndex((d) => w >= d), back = nw < DAY[1] && w >= DAY[1]; w = nw; if (w > DAY[3] - .02) D.clear(); if (back) show(); tags(); if (DAY.findLastIndex((d) => w >= d) !== a) words(); }
    D.watch(w > DAY[1] + .035 && w < DAY[2] - .03, now);
    sound.mood(t < 1 ? .55 : t < 2 ? .14 : t < 2.9 ? .42 : t < 3.9 ? (w >= DAY[5] ? .6 : .10) : t < 5 ? .5 : t < 6 ? .15 : .6, now);
    if (!dirty) { G.rest(); return; } dirty = false;

    /* the menu: dark letters on the sky and on the sheets, light ones at night */
    const story = $('why').getBoundingClientRect(), sh = $('all').getBoundingClientRect(), on36 = (r) => r.top < 36 && r.bottom > 36, sheet = on36(sh) || on36(story), up1 = story.bottom < 36 && t < 4.08;
    const dark = up1 && t > 2.93;
    root.classList.toggle('night', dark); $('nav').style.top = `${Math.max(0, lead - y)}px`; $('nav').classList.toggle('solid', sheet); $('nav').classList.toggle('over', dark); $('nav').classList.toggle('pale', up1 && !dark);
    sheetOf($('why'), vh); sheetOf($('all'), vh);

    /* the words move with the scroll */
    if (!calm) {
      const out = clamp((t - .04) / .46), W = innerWidth, k = out * out; if (t < 1.1) { l1.style.transform = `translate(${-k * W * .16}px,${-k * 40}px)`; l2.style.transform = `translate(${k * W * .16}px,${-k * 10}px)`; note.style.opacity = l1.style.opacity = l2.style.opacity = 1 - step(out, .35, 1); }
      const wr = whyh.getBoundingClientRect(), a = 1 - clamp((wr.top - vh * .18) / (vh * .72)); if (wr.bottom > -50 && wr.top < vh + 50) { thin(whyh, 140 + 480 * step(a, 0, 1)); }
      if (told.length) { const a0 = told[0].getBoundingClientRect().top, b0 = told.at(-1).getBoundingClientRect().bottom, n = Math.ceil(clamp((vh * .80 - a0) / Math.max(1, b0 - a0)) * told.length * 1.02); if (told.n !== n) { told.n = n; told.forEach((e, i) => e.classList.toggle('on', i < n)); } }
      const fr = alone.getBoundingClientRect(); if (fr.bottom > -50 && fr.top < vh + 50) { const p = step(1 - (fr.top - vh * .05) / (vh * .9), 0, 1), g = parseFloat(getComputedStyle(alone).marginLeft) * -1; frameEl.style.clipPath = `inset(0 ${(g * (1 - p)).toFixed(1)}px round ${(28 * (1 - p)).toFixed(1)}px)`; photo.style.transform = `scale(${(1.32 - .32 * clamp((vh - fr.top) / (vh + fr.height))).toFixed(4)})`; }
      if (t > 5.5) thin(endh, 640 - 420 * step(loc(6), .05, .95));
    }

    /* split it: the umpire and the balls join the bill as you scroll, until you change something yourself */
    if (!touched) { const on = [t > 2.24, t > 2.38]; if (costs[1].on !== on[0] || costs[2].on !== on[1]) { const i = on[1] && !costs[2].on && costs[1].on ? 2 : on[0] && !costs[1].on ? 1 : 0; costs[1].on = on[0]; costs[2].on = on[1];
      if (i === 1 && !calm) others[2].ring = 1; if (i) { costEls[i].classList.remove('fresh'); void costEls[i].offsetWidth; costEls[i].classList.add('fresh'); } show(); dirty = false; } }
    const here = 1 - $('split').getBoundingClientRect().top / vh, pan = step(here, .72, 1) * (1 - step(t, 2.8, 2.9));
    const big = side2.matches, slideTo = (el, k) => { const e = $(el); e.style.visibility = k < .004 ? 'hidden' : 'visible'; e.style.transform = `translate${big ? 'X' : 'Y'}(${((el === 'shL' && big ? -1 : 1) * (1 - k) * 104).toFixed(2)}%)`; };
    set($('panel'), pan, big ? `translate(${(1 - pan) * 70}px,-50%)` : `translateY(${(1 - pan) * 40}px)`); slideTo('shR', t < 1.03 ? 0 : step(here, .5, .98) * (1 - step(t, 2.8, 2.93)));
    const play = here > .9 && t < 2.82; if (play !== playing) { playing = play; field.classList.toggle('play', play); tags(); dirty = false; }

    /* the week: one day at a time */
    const night = step(t, 2.84, 3.02) * (1 - step(t, 3.96, 4.14)), wide = side2.matches, tiny = !wide && vh < 720 || tilt, monday = w > DAY[1] && w < DAY[2];
    $('score').classList.toggle('off', sheet && sh.bottom > vh || tiny && monday);
    days.forEach((el, i) => { const a = DAY[i], b = DAY[i + 1] ?? 9, o = w < 0 && i ? 0 : (i ? step(w, a, a + .022) : step(t, 2.93, 3.02)) * (i < 5 ? 1 - step(w, b - .022, b - .002) : 1 - step(t, 3.93, 4)); set(el, o, `translateY(calc(${wide ? '-50%' : '0px'} + ${((w >= a + .03 || calm ? 0 : 1) * (1 - o) * 26 - (w >= a + .03 && !calm ? 1 - o : 0) * 26).toFixed(1)}px))`); el.style.pointerEvents = o > .6 ? 'auto' : 'none'; });
    { const at = Math.max(0, DAY.findLastIndex((d) => w >= d)); if (balls6.at !== at) { balls6.at = at; balls6.forEach((b, i) => { b.className = i < at ? 'was' : i === at ? 'now' : ''; if (i === at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); } const o = step(t, 2.95, 3.02) * (1 - step(t, 3.93, 4)); set($('over'), o); $('over').style.pointerEvents = o > .6 ? 'auto' : 'none'; }
    slideTo('shL', step(t, 2.88, 3.02) * (1 - step(t, 3.93, 4.06)));
    if (w > .11 && w < DAY[2] && !sent && goal >= t - .01) dues.auto();

    /* the ground, unless something solid covers it */
    const hidden = (r) => r.top <= 0 && r.bottom >= vh;
    const view1 = calm ? (t < 1.03 ? 0 : t < 2.9 ? 2.3 : t < 4 ? 3.5 : 6) : t; if (!hidden(story) && !hidden(sh)) G.draw({ t: view1, night, men: all, mx, keep, fly }, now); else G.rest();

    const on = monday ? step(w, DAY[1], DAY[1] + .035) * (1 - step(w, DAY[2] - .03, DAY[2])) : 0, seen = (t < 2.93 ? step(here, .94, 1.02) : 1 - step(t, 3.94, 4)) * (1 - (wide ? .82 : 1) * on);
    men.slice(0, ELEVEN).forEach((m) => { const o = seen * m.on; set(m.el, o); if (o < .01) return; const q = G.place(m.x, m.z - 2.1); q[1] = Math.max(q[1], under);
      m.el.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translateY(-100%)`; m.at = q; });
    { const q = G.place(others[0].x, others[0].z + 1.7), o = seen * (t < 2.93 ? 1 : 0); set(rival, o); rival.tabIndex = playing ? 0 : -1; rival.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; }

    /* Pay: a phone grows out of the player who is paying, and goes back to them */
    const ph = $('phone'), from = (cards[0] ?? men[0]).at ?? [innerWidth / 2, vh / 2]; ph.style.visibility = on < .01 ? 'hidden' : 'visible'; ph.classList.toggle('play', on > .9); $('shade').style.opacity = on;
    if (on > .01) { ph.style.opacity = Math.min(1, on * 3); ph.style.transform = `translate(${mix(from[0], centre[0], on)}px,${mix(from[1], centre[1], on)}px) translate(-50%,-50%) scale(${mix(.06, fit, on)})`; }
    if (!armed && now > 1500) armed = true; if (w >= DAY[5] + .02 && !allIn && t > 3.5 && t < 4.2) { allIn = true; sound.play('crowd', .9); } if (w < DAY[4]) allIn = false;
    const up = step(t, 4.12, 4.26); set($('board'), up, `translateY(${(1 - up) * 60}px)`);

    set($('end'), step(loc(6), -.1, .12) * (1 - step(loc(6), 1, 1.16)));
  }
  let allIn = false, raf = requestAnimationFrame(frame);
  return () => { off.abort(); cancelAnimationFrame(raf); grown.disconnect(); clearTimeout(spotted); };
}
