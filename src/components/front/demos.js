/* The demos in scenes 5 to 8. Nothing here leaves the page: made-up players, a QR that isn't real, nothing sent. */
export function createDemos(root, Snd, signal) {
  const $ = (id) => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* A slider that has to be pulled to the end, like the app's. Enter, Space or the right arrow works too. */
  function slider(track, text, done) {
    const knob = track.querySelector('button'), label = track.querySelector('span'); let x0 = null, dx = 0, sent = false, off = false, k = 1;
    const room = () => track.clientWidth - knob.offsetWidth - knob.offsetLeft * 2;
    const put = (x) => { dx = clamp(x, 0, room()); knob.style.transform = `translateX(${dx}px)`; label.style.opacity = sent ? 1 : 1 - dx / Math.max(room(), 1); };
    const go = () => { if (sent || off) return; sent = true; knob.classList.add('back'); put(room()); track.classList.add('sent'); label.style.opacity = 1; navigator.vibrate?.(12); done((t) => label.textContent = t); };
    knob.onpointerdown = (e) => { if (sent || off) return; k = track.getBoundingClientRect().width / track.offsetWidth || 1; x0 = e.clientX - dx * k; knob.setPointerCapture(e.pointerId); knob.classList.remove('back'); };
    knob.onpointermove = (e) => { if (x0 !== null) put((e.clientX - x0) / k); };
    knob.onpointerup = knob.onpointercancel = () => { if (x0 === null) return; x0 = null; if (dx > room() * .8) go(); else { knob.classList.add('back'); put(0); } };
    knob.onkeydown = (e) => { if (['Enter', ' ', 'ArrowRight'].includes(e.key)) { e.preventDefault(); go(); } };
    const auto = (ms = 620, along) => { if (sent || off || x0 !== null || track.dataset.auto) return; track.dataset.auto = 1; if (calm) return go(); const t0 = performance.now(), from = dx; knob.classList.remove('back');
      (function step(t) { if (sent || x0 !== null) { delete track.dataset.auto; return; } const k = clamp((t - t0) / ms, 0, 1); put(from + (room() - from) * (k * k * (3 - 2 * k))); along?.(dx); if (k < 1) requestAnimationFrame(step); else { delete track.dataset.auto; go(); } })(t0); };
    const api = { auto, reset(t = text) { sent = false; track.classList.remove('sent'); label.textContent = t; put(0); }, lock(v, t) { off = v; track.classList.toggle('off', v); knob.disabled = v; if (!sent) label.textContent = t; } };
    api.reset(); return api;
  }

  /* ---------- Scene 5: pay as a player ---------- */
  const qr = (() => { const n = 25; let s = 11, d = ''; const r = () => (s = s * 48271 % 2147483647) / 2147483647, eye = (x, y) => x < 8 && y < 8 || x > n - 9 && y < 8 || x < 8 && y > n - 9;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!eye(x, y) && !(x > 6 && x < 18 && y > 9 && y < 15) && r() > .5) d += `M${x} ${y}h1v1h-1z`;
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) d += `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
    return `<svg viewBox="-1.5 -1.5 28 28" role="img" aria-label="A sample QR code that can't be paid"><rect x="-1.5" y="-1.5" width="28" height="28" rx="2.4" fill="#fff"/><path d="${d}" fill="#0b0f14"/><text x="12.5" y="13.4" text-anchor="middle" font-size="2.6" font-weight="650" fill="#0b0f14">Sample</text></svg>`; })();
  const APPS = ['Google Pay', 'PhonePe', 'Paytm', 'CRED', 'Other UPI App', 'Cash'];
  let payer = null, app = 'Google Pay', proof = false, onReset = () => {};
  function pay(m, step = 1) {
    payer = m; const el = $('screen');
    if (!m) { el.innerHTML = '<div class="empty"><b>Nobody owes you anything.</b><p>You are covering the whole bill yourself.</p><button class="pbtn" id="undo">Bring them back</button></div>'; $('undo').onclick = onReset; return; }
    const top = `<div class="ptop"><small>${step < 3 ? `Step ${step} of 2` : 'Sent for review'}</small><span>${m.name}, you ${step < 3 ? 'owe' : 'sent'} your captain</span><b><i>₹</i>${m.due.toLocaleString('en-IN')}</b></div>`;
    if (step === 1) {
      el.innerHTML = top + `<div class="pbody"><div class="pt"><div>${qr}</div><p><span>Amount</span><b>${inr(m.due)}</b><span>Reference</span><em>CS-1912DD</em></p></div>
        <ol><li>Save the QR to your gallery.</li><li>In any UPI app, tap Scan and pick it.</li><li>Pay with your PIN, then come back.</li></ol><button class="pbtn" id="paid">I've Paid</button></div>`;
      $('paid').onclick = () => { proof = false; pay(m, 2); if (!ghost) $('screen').querySelector('.apps6 button')?.focus({ preventScroll: true }); };
    } else if (step === 2) {
      el.innerHTML = top + `<div class="pbody"><h3>How did you pay?</h3><div class="apps6">${APPS.map((a) => `<button aria-pressed="${a === app}">${a}</button>`).join('')}</div>
        <button class="proof" id="proof"></button><div class="slide" id="psl"><span class="slabel"></span><button aria-label="Submit for review"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div><p class="tiny">Your payment time is locked when you submit.</p></div>`;
      const s = psl = slider($('psl'), '', () => { Snd.play('bat', .8); setTimeout(() => signal.aborted || pay(m, 3), calm ? 0 : 650); });
      const draw = () => { const cash = app === 'Cash'; $('proof').hidden = cash; $('proof').classList.toggle('on', proof); $('proof').innerHTML = proof ? '<b>✓ Screenshot added</b><span>Only you and whoever collects can see it</span>' : '<b>+ Add the payment screenshot</b><span>Tap to add a pretend one</span>'; s.lock(!cash && !proof, cash || proof ? 'Submit for review' : 'Add your proof first'); };
      $('proof').onclick = () => { proof = !proof; draw(); };
      el.querySelectorAll('.apps6 button').forEach((b) => b.onclick = () => { app = b.textContent; el.querySelectorAll('.apps6 button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); }); draw();
    } else {
      const now = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
      el.innerHTML = top + `<div class="pbody"><div class="rc"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><path d="M24 12v12l8 5"/></svg><b>In Review</b><p>Waiting for your captain to approve.</p><dl><dt>Paid with</dt><dd>${app}</dd><dt>Time locked</dt><dd>${now}</dd></dl></div><p class="tiny">Even if the captain checks it tomorrow, you paid on time.</p><button class="pbtn ghost" id="again">${ghost ? "Now you try" : "Pay again"}</button></div>`;
      $('again').onclick = () => pay(m, 1); el.querySelector('.rc').setAttribute('role', 'status');
    }
  }

  /* If nobody touches the phone it shows how it's done, with a fingertip. The first touch stops it and hands the phone over. */
  let ghost = null, mine = false, seen = false, since = 0, psl = null;
  const say = (t) => { if ($('turn').textContent !== t) $('turn').textContent = t; };
  const stop = () => { ghost = null; $('finger').className = ''; };
  signal.addEventListener('abort', () => { ghost = null; });
  for (const ev of ['pointerdown', 'keydown']) $('phone').addEventListener(ev, (e) => { if (!e.isTrusted || ev === 'keydown' && e.key === 'Tab') return; mine = true; stop(); say('Go on, pay on the phone.'); }, true);
  async function show() {
    const me = ghost = {}, f = $('finger'), wait = (ms) => new Promise((ok, no) => setTimeout(() => ghost === me ? ok() : no(me), ms));
    const spot = (el, x = .5) => { const p = $('phone').getBoundingClientRect(), k = p.width / $('phone').offsetWidth, r = el.getBoundingClientRect(); return [(r.left - p.left + r.width * x) / k, (r.top - p.top + r.height * .55) / k]; };
    const to = (el, ms) => { const [x, y] = spot(el); f.style.transitionDuration = ms + 'ms'; f.style.transform = `translate(${x}px,${y}px)`; return wait(ms + 60); };
    const tap = async (el, ms = 700) => { await to(el, ms); f.classList.add('down'); await wait(170); el.click(); f.classList.remove('down'); await wait(420); };
    try {
      say("Or watch: it's showing you how."); f.style.transitionDuration = '0ms'; f.style.transform = 'translate(300px,600px)'; f.className = 'on'; await wait(260);
      await tap($('paid'), 800); await tap($('screen').querySelectorAll('.apps6 button')[1]); await tap($('proof')); await wait(250);
      const knob = $('psl').querySelector('button'); await to(knob, 700); f.classList.add('down'); await wait(200);
      const [x, y] = spot(knob); f.style.transitionDuration = '0ms'; psl.auto(1000, (d) => { if (ghost === me) f.style.transform = `translate(${x + d}px,${y}px)`; }); await wait(1060);
      f.className = ''; await wait(1100); seen = true; say('Now you try.'); ghost = null;
    } catch (e) { if (e !== me) throw e; }
  }
  /* called every frame: is the phone in front of the visitor? */
  function watch(near, now) {
    if (!near) { since = 0; if (ghost) { stop(); say('Go on, pay on the phone.'); if (!mine && payer) pay(payer, 1); } return; }
    if (!since) since = now; if (!calm && !mine && !seen && !ghost && $('paid') && now - since > 3200) show();
  }

  /* ---------- Scene 6: collect as captain ---------- */
  let deck = [], owe = [], total = 0, inn = 0, zing = 0, popAt = 0, nudged = false;
  const UTR = ['5123 4567 8901', '6018 2245 7730', '5240 9981 1206', '6107 3358 4419'];
  function count(el, to) { const from = el._v ?? to, t0 = performance.now(); el._v = to; cancelAnimationFrame(el._r); if (calm) { el.textContent = inr(to); return; }
    const go = (t) => { const k = clamp((t - t0) / 600, 0, 1); el.textContent = inr(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) el._r = requestAnimationFrame(go); }; el._r = requestAnimationFrame(go); }
  function collect(men) {
    const pays = men.filter((m) => !m.s); total = pays.reduce((a, m) => a + m.due, 0);
    deck = pays.filter((m) => m.name !== 'You').slice(0, 4).map((m, i) => ({ m, app: APPS[i % 4], utr: UTR[i] })); owe = []; popAt = 0; nudged = false;
    inn = total - deck.reduce((a, c) => a + c.m.due, 0); board('');
  }
  function board(msg) {
    count($('inn'), inn); $('of').textContent = `of ${inr(total)} collected`; $('bar').style.transform = `scaleX(${total ? inn / total : 1})`;
    if (msg !== undefined && msg !== null) $('csay').textContent = msg;
    const el = $('deck'); el.innerHTML = '';
    deck.slice(0, 3).reverse().forEach((c, i, a) => { const d = a.length - 1 - i, t = document.createElement('div'); t.className = 'fp-ticket pc'; t.style.setProperty('--d', d); if (d) t.setAttribute('aria-hidden', 'true');
      t.innerHTML = `<div class="tmain"><span>Look for this in your bank</span><b>${inr(c.m.due)}</b><span>From ${c.m.name}, vs Home XI</span></div><div class="tstub"><span>${c.app}</span><span>UTR</span><em>${c.utr}</em></div>`; el.append(t); if (!d) drag(t); });
    const acts = $('acts'); acts.innerHTML = '';
    if (deck.length) { acts.innerHTML = '<button class="cta yes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg>Approve</button><button class="ghostb no">Not received</button>'; acts.children[0].onclick = () => act(true); acts.children[1].onclick = () => act(false); }
    else if (owe.length) { el.innerHTML = `<div class="done"><b>${owe.map((c) => c.m.name).join(' and ')} still ${owe.length > 1 ? 'owe' : 'owes'} ${inr(owe.reduce((a, c) => a + c.m.due, 0))}.</b><p>CricSplit reminds late payers by itself. Or you can do it now.</p></div>`;
      acts.innerHTML = '<button class="cta">Remind on WhatsApp</button>'; acts.firstChild.onclick = () => { deck = owe; owe = []; nudged = true; board('Reminder sent. This time they paid.'); }; }
    else { el.innerHTML = `<div class="done"><b>Every rupee is in.</b><p>${nudged ? 'One reminder did it.' : 'And nobody had to be chased.'}</p></div>`; acts.innerHTML = '<button class="ghostb">Play it again</button>'; acts.firstChild.onclick = () => collect(last); }
  }
  let last = []; const setMen = (men) => { last = men; collect(men); };
  function act(yes) {
    const c = deck[0], t = $('deck').lastElementChild; if (!c || t.classList.contains('off')) return;
    t.classList.add('off'); t.style.transform = `translate(${yes ? 130 : -130}%,${yes ? -30 : 20}px) rotate(${yes ? 14 : -14}deg)`; t.style.opacity = 0;
    setTimeout(() => { if (signal.aborted) return; deck.shift(); if (yes) { inn += c.m.due; zing = 1; navigator.vibrate?.(18); if (!deck.length && !owe.length) { popAt = performance.now(); Snd.play('crowd', .75); } } else owe.push(c);
      board(yes ? `${c.m.name} is told his ${inr(c.m.due)} is approved.` : `${c.m.name} is told it hasn't arrived, and he still owes it.`); if (document.activeElement === document.body) $('acts').firstChild?.focus({ preventScroll: true }); }, calm ? 0 : 260);
  }
  function drag(t) { let x0 = null, dx = 0;
    t.onpointerdown = (e) => { x0 = e.clientX; t.setPointerCapture(e.pointerId); t.style.transition = 'none'; };
    t.onpointermove = (e) => { if (x0 === null) return; dx = e.clientX - x0; t.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`; t.dataset.v = dx > 40 ? 'yes' : dx < -40 ? 'no' : ''; };
    t.onpointerup = () => { if (x0 === null) return; x0 = null; t.style.transition = ''; if (Math.abs(dx) > 90) act(dx > 0); else { t.style.transform = ''; t.dataset.v = ''; } dx = 0; };
    t.onpointercancel = () => { x0 = null; dx = 0; t.style.transition = ''; t.style.transform = ''; t.dataset.v = ''; }; }

  /* ---------- Scene 7: Form, worked out as in the app: last matches, the newest counting most ---------- */
  const G = ['A+', 'A', 'B', 'C', 'D', 'E'], WORD = ['Exceptional', 'Excellent', 'Good', 'Average', 'Slow', 'Very slow'], HINT = ['Never paid late', 'Pays within a day or two', 'Usually pays within the week', 'Often takes a week or more', 'Regularly pays late', 'Rarely pays on time'];
  const DAYS = [1, 5, 10, 20, 40], pts = (d) => d <= 1 ? 1 : d <= 3 ? .85 : d <= 7 ? .65 : d <= 14 ? .35 : d <= 30 ? .1 : 0;
  let days = [1, 1, 1, 1, 1], shown = 0, flipT;
  function form(first) {
    $('balls').innerHTML = days.map((d, i) => `<button data-l="${DAYS.indexOf(d)}" aria-label="Match ${i + 1} of 5${i === 4 ? ', the newest' : ''}: paid after ${d} day${d > 1 ? 's' : ''}. Tap to change."><b>${d}</b><span>day${d > 1 ? 's' : ''}</span></button>`).join('');
    [...$('balls').children].forEach((b, i) => b.onclick = () => { days[i] = DAYS[(DAYS.indexOf(days[i]) + 1) % DAYS.length]; form(); $('balls').children[i].focus({ preventScroll: true }); $('balls').children[i].classList.add('hit'); });
    let w = 1, a = 0, b = 0; for (const d of [...days].reverse()) { a += w * pts(d); b += w; w *= .9; } const v = a / b;
    const g = days.every((d) => d <= 3) ? 0 : v >= .8 ? 1 : v >= .6 ? 2 : v >= .4 ? 3 : v >= .2 ? 4 : 5;
    clearTimeout(flipT); if (first || calm) { shown = g; flap(g); } else (function turn() { if (shown === g || signal.aborted) return; shown += Math.sign(g - shown); flap(shown); flipT = setTimeout(turn, 170); })();
  }
  function flap(g) { const f = $('flap'), old = f.dataset.g ?? G[g]; f.dataset.g = G[g];
    f.innerHTML = `<i class="up"><b>${G[g]}</b></i><i class="dn"><b>${old}</b></i>` + (old === G[g] || calm ? '' : `<i class="up fall"><b>${old}</b></i><i class="dn rise"><b>${G[g]}</b></i>`); if (old === G[g] || calm) f.children[1].firstChild.textContent = G[g];
    $('gw').textContent = WORD[g]; $('gh').textContent = HINT[g]; }
  function formInit() { form(true); root.querySelectorAll('#presets button').forEach((b) => b.onclick = () => { days = b.dataset.d.split(',').map(Number); form(); }); }

  /* ---------- Scene 8: everything else. c: captains and treasurers, p: players, b: both ---------- */
  const F = [
    ['Your team', [['Start a team', 'Give it a name and a logo, and you become captain.', 'c'], ['Add players', 'By name and mobile number. New players get a WhatsApp invite.', 'c'], ['Team join link', 'One link for the WhatsApp group. Players ask to join, you approve.', 'c'], ['Appoint a treasurer', 'Someone else can collect the money. You stay captain.', 'c'], ['Hand over captaincy', 'Pass the team on. You stay in it as a player.', 'c'], ['Player cards', "Tap a teammate to see his photo, playing role and Form. Never his number.", 'b'], ['Remove a player', 'He leaves the team. What he owes stays on the books.', 'c'], ['Close a team', 'Its history is kept, and you can open it again.', 'c']]],
    ["Who's playing", [['Ask the team', 'Opponent, ground, start time and how many you need.', 'c'], ['In, Maybe or Out', 'One tap to answer. The team sees where it stands.', 'p'], ['Straight to a match', "Everyone who said In is already ticked when you create it.", 'c']]],
    ['Match costs', [['Every kind of cost', 'Ground, balls, umpire, food, drinks, travel, kit and anything else.', 'c'], ['Shared by everyone, some or one', 'Lunch for nine, a cold drink for one. Each cost has its own list.', 'c'], ['Someone else paid first', 'Record who paid upfront, and it comes off what he owes.', 'c'], ['Waive a player', "Player of the match skips the ground, balls and umpire. The others cover him.", 'c'], ['Reduce a fee', 'Set a smaller amount for one player.', 'c'], ['Repeat last match', 'Same players, same ground, same costs. Change what is different.', 'c'], ['The whole split as a table', 'Every cost, every player, every sum, in one place.', 'b'], ['Reopen a match', 'Fix a mistake in the first 14 days.', 'c'], ['Late costs and refunds', 'Add one to a finished match, with a reason players can see.', 'c'], ['Match log', 'Who changed what, and when.', 'c']]],
    ['Paying', [['QR with the amount in it', 'Works with Google Pay, PhonePe, Paytm, CRED and other UPI apps.', 'p'], ['QR on WhatsApp', 'Sent to each player who owes, the moment dues are shared.', 'p'], ['Cash', 'Say you paid in cash. The captain confirms he has it.', 'p'], ['Pay part of it', "Pay some now and the rest later.", 'p'], ['Payment time is locked', "It counts from when you submit, not from when the captain checks.", 'p'], ['Take it back', "Sent it by mistake? Take it back while it's In Review.", 'p'], ['Payment history', 'Every payment, and which match it paid for.', 'p']]],
    ['Collecting', [['One payment at a time', "The amount, the UTR and the screenshot, side by side with your bank.", 'c'], ['Paid another way', 'He picked UPI but gave you cash? Approve it as cash.', 'c'], ['Record a payment', 'For the player who never opens an app.', 'c'], ['Automatic reminders', 'On WhatsApp, 2 and 5 days after the oldest unpaid match. You can turn them off.', 'c'], ['Remind someone now', 'Swipe his name.', 'c'], ['Pay players back', 'See who the team owes, and settle once the money is in.', 'c'], ['Dues by match', 'Who still owes for which game.', 'c'], ['Forgive a due', 'Choose who covers it: one player or the whole team.', 'c'], ['Hand over team money', 'Move what you hold to the treasurer.', 'c']]],
    ['Your own page', [['What you owe, across teams', 'One amount on Home, with a Pay button.', 'p'], ['Form and streaks', 'How fast you pay, and how many matches in a row you paid on time.', 'p'], ['How we got your share', 'Each cost, what it was divided by, and your part.', 'p'], ['Notifications', 'Dues, approvals and changes in one list.', 'b'], ['Hide amounts', 'Blur the numbers when someone is looking over your shoulder.', 'b'], ['Day and night', "Follows your phone, or you choose.", 'b']]],
    ['Safety and privacy', [['Money never passes through CricSplit', "Players pay the captain or treasurer directly.", 'b'], ['No password', 'Log in with a code on WhatsApp, or with Google.', 'b'], ['Numbers and UPI IDs are masked', "Your email is visible only to you.", 'b'], ['See where you are logged in', 'And end a login you do not recognise.', 'b'], ['Raise a dispute', "Say if an amount is wrong or a payment wasn't counted. CricSplit looks into it.", 'b'], ['Delete your account', 'From your profile, whenever you want.', 'b']]]
  ];
  const WHO = { c: 'Captain', p: 'Player', b: 'Everyone' }, N = F.reduce((a, g) => a + g[1].length, 0);
  function list() { let who = 'all'; const q = $('q'), out = $('list');
    out.innerHTML = F.map(([g, items]) => `<section><h3>${g}</h3><ul>${items.map(([n, d, w]) => `<li data-w="${w}"><b>${n}</b><span>${d}</span><i>${WHO[w]}</i></li>`).join('')}</ul></section>`).join('');
    const run = () => { const words = q.value.toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
      out.querySelectorAll('section').forEach((s) => { let any = 0; s.querySelectorAll('li').forEach((li) => { const t = (s.firstChild.textContent + ' ' + li.textContent).toLowerCase(), ok = (who === 'all' || li.dataset.w === who || li.dataset.w === 'b') && words.every((w) => t.includes(w)); li.hidden = !ok; any += ok; }); s.hidden = !any; n += any; });
      $('n').textContent = n ? `${n} feature${n > 1 ? 's' : ''}` : 'Nothing by that name'; $('none').hidden = !!n; dispatchEvent(new Event('resize')); };
    q.oninput = run; root.querySelectorAll('#who button').forEach((b) => b.onclick = () => { who = b.dataset.w; root.querySelectorAll('#who button').forEach((x) => x.setAttribute('aria-pressed', x === b)); run(); });
    const TEN = [['Team join link', 'Post one link in the WhatsApp group. Players ask to join, you approve.'], ["Who's playing", 'Ask before the match. Players answer In, Maybe or Out.'], ['Different costs for different players', 'Lunch for nine, a cold drink for one, the ground for all.'], ['Repeat last match', 'Same players, same ground, same costs, already filled in.'], ['QR on WhatsApp', 'Every player who owes gets his own, with his amount in it.'], ['Cash counts too', 'A player says he paid in cash, and you confirm you have it.'], ['Automatic reminders', "CricSplit asks for the money, so you don't have to."], ['Pay players back', 'If someone paid for the ground, you can see what the team owes him.'], ['A record of every payment', 'Who paid, when, how and for which match.'], ['Numbers and UPI IDs stay masked', 'They are only ever shown in part.']];
    $('ten').innerHTML = TEN.map(([n, d]) => `<li><b>${n}</b><span>${d}</span></li>`).join(''); $('more').textContent = `See all ${N} features`;
    const open = (o) => { $('full').hidden = !o; $('ten').hidden = o; $('more').hidden = o; $('more').setAttribute('aria-expanded', o); dispatchEvent(new Event('resize')); };
    $('more').onclick = () => { open(true); $('q').focus({ preventScroll: true }); };
    $('less').onclick = () => { q.value = ''; root.querySelector('#who button').click(); open(false); $('all').scrollIntoView(); $('more').focus({ preventScroll: true }); };
    $('clear').onclick = () => { q.value = ''; root.querySelector('#who button').click(); q.focus(); }; run(); }

  return { slider, pay, watch, ghost: () => !!ghost, setMen, formInit, list, total: () => total, set onReset(f) { onReset = f; },
    zing() { zing *= calm ? 0 : .955; return zing < .01 ? 0 : zing; }, pop: (now) => popAt && !calm ? (now - popAt) / 1000 : 0 };
}
