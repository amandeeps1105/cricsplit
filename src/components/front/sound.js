/* Sound is off until the visitor taps the button. Nothing is downloaded before that. */
const FILES = {
  murmur: new URL('./sounds/murmur.mp3', import.meta.url), bat: new URL('./sounds/bat.mp3', import.meta.url),
  crowd: new URL('./sounds/crowd.mp3', import.meta.url), clunk: new URL('./sounds/clunk.mp3', import.meta.url),
};
export function createSound(signal) {
  const btn = document.getElementById('snd'); let ac = null, on = false, bed, out, want = .5, last = 0; const buf = {};
  if (!(window.AudioContext || window.webkitAudioContext)) { btn.hidden = true; return { play() {}, mood() {} }; }
  async function load(n) { const r = await fetch(FILES[n]); if (!r.ok) throw new Error(n); buf[n] = await ac.decodeAudioData(await r.arrayBuffer()); }
  function paint() { btn.setAttribute('aria-pressed', on); btn.title = on ? 'Turn sound off' : 'Turn sound on'; }
  function play(n, vol = 1, rate = 1) { if (!on || !buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(out); s.start(); }
  btn.onclick = async () => {
    on = !on; paint();
    if (on && !ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); ac.resume();
      const got = await Promise.allSettled(['murmur', 'bat', 'crowd', 'clunk'].map(load));
      if (signal.aborted) return;
      if (got.every((x) => x.status === 'rejected')) { on = false; btn.hidden = true; return; }
      if (buf.murmur) { const s = ac.createBufferSource(); bed = ac.createGain(); bed.gain.value = want; s.buffer = buf.murmur; s.loop = true; s.loopStart = .25; s.loopEnd = 8.25; s.connect(bed).connect(out); s.start(); }
    }
    ac?.resume(); out?.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, on ? .5 : .08);
  };
  document.addEventListener('visibilitychange', () => { if (ac) { if (document.hidden) ac.suspend(); else if (on) ac.resume(); } }, { signal });
  signal.addEventListener('abort', () => { on = false; ac?.close(); });
  paint();
  return { play, on: () => on, bufs: () => Object.keys(buf),
    /* how loud the crowd murmurs, by scene */
    mood(v, now) { if (!bed || Math.abs(v - want) < .004 || now - last < 90) return; want = v; last = now; bed.gain.setTargetAtTime(v, ac.currentTime, .35); } };
}
