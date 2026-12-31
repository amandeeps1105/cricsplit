/* Sound is off until the visitor taps the button. Nothing is downloaded before that. */
const FILES = {
  murmur: new URL('./sounds/murmur.mp3', import.meta.url), bat: new URL('./sounds/bat.mp3', import.meta.url), crowd: new URL('./sounds/crowd.mp3', import.meta.url),
  clunk: new URL('./sounds/clunk.mp3', import.meta.url), stumps: new URL('./sounds/stumps.mp3', import.meta.url),
};
export function createSound(signal) {
  const btn = document.getElementById('snd'); let ac = null, on = false, bed, out, want = .5, last = 0; const buf = {}, at = {};
  if (!(window.AudioContext || window.webkitAudioContext)) { btn.hidden = true; return { play() {}, mood() {} }; }
  async function load(n) { const r = await fetch(FILES[n]); if (!r.ok) throw new Error(n); buf[n] = await ac.decodeAudioData(await r.arrayBuffer()); }
  function paint() { btn.setAttribute('aria-pressed', on); btn.title = on ? 'Turn sound off' : 'Turn sound on'; }
  /* never the same sound twice within a blink */
  function play(n, vol = 1, rate = 1) { if (!on || !buf[n]) return; const t = ac.currentTime; if (t - (at[n] ?? -1) < .07) return; at[n] = t; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(out); s.start(); }
  /* a browser can refuse to start sound (no speaker, or another app holds it): the button goes back to off, and a tap tries again */
  function wake() { Promise.resolve(ac.resume()).catch(() => { if (on) { on = false; out.gain.setTargetAtTime(0, ac.currentTime, .08); paint(); } }); }
  const quiet = (p) => Promise.resolve(p).catch(() => {});
  btn.onclick = async () => {
    on = !on; paint();
    if (on && !ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); wake();
      const got = await Promise.allSettled(Object.keys(FILES).map(load));
      if (signal.aborted) return;
      if (got.every((x) => x.status === 'rejected')) { on = false; btn.hidden = true; return; }
      if (buf.murmur) { const s = ac.createBufferSource(); bed = ac.createGain(); bed.gain.value = want; s.buffer = buf.murmur; s.loop = true; s.loopStart = .25; s.loopEnd = 8.25; s.connect(bed).connect(out); s.start(); }
      if (on) setTimeout(() => play('bat', .8), 250);   // so you hear at once that it works
    }
    if (on) wake();
    out?.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, on ? .4 : .08);
  };
  document.addEventListener('visibilitychange', () => { if (ac) { if (document.hidden) quiet(ac.suspend()); else if (on) wake(); } }, { signal });
  signal.addEventListener('abort', () => { on = false; if (ac) quiet(ac.close()); });
  paint();
  return { play, state: () => ({ on, loaded: Object.keys(buf), want }), /* how loud the crowd murmurs, by scene */
    mood(v, now) { if (Math.abs(v - want) < .004 || now - last < 90) return; want = v; last = now; bed?.gain.setTargetAtTime(v, ac.currentTime, .35); } };
}
