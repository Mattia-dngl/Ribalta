// Suoni sintetizzati: nessun file audio da scaricare.
let ctx, out, mus, step = 0, timer = null;
export const audio = { sfx: true, music: true };
export function unlock() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); mus = ctx.createGain(); mus.gain.value = .22; mus.connect(out); }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { /* audio non disponibile */ }
}
document.addEventListener('visibilitychange', () => { try { if (document.hidden) ctx?.suspend(); else ctx?.resume(); } catch { /* ignora */ } });
function note(f, t, d, type = 'triangle', v = .3, to = null, dst = out) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(dst); o.start(t); o.stop(t + d + .03);
}
function noise(t, d, v = .2, f = 3000, dst = out) {
  const n = ctx.sampleRate * d | 0, b = ctx.createBuffer(1, n, ctx.sampleRate), c = b.getChannelData(0); for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; g.gain.value = v; s.connect(q).connect(g).connect(dst); s.start(t);
}
const S = {
  tap: t => note(520, t, .07, 'square', .08, 700), lock: t => { note(330, t, .08, 'square', .1); note(494, t + .07, .12, 'square', .1); },
  tick: t => note(1200, t, .04, 'square', .06), right: t => [523, 659, 784, 1047].forEach((f, i) => note(f, t + i * .075, .25, 'triangle', .32)),
  wrong: t => { note(196, t, .28, 'sawtooth', .16, 120); note(147, t + .2, .4, 'sawtooth', .16, 82); }, whoosh: t => noise(t, .35, .25, 1400),
  drum: t => { for (let i = 0; i < 16; i++) noise(t + i * .055, .06, .08 + i * .012, 900); noise(t + .92, .5, .35, 6000); },
  wheel: t => { let x = 0, d = .045; while (x < 3.300) { note(900, t + x, .03, 'square', .07); d *= 1.075; x += d; } }, coin: t => { note(988, t, .08, 'square', .1); note(1319, t + .08, .3, 'square', .1); },
  fan: t => { [[392, 0], [523, .14], [659, .28], [784, .42], [659, .62], [784, .76]].forEach(([f, x]) => { note(f, t + x, x > .7 ? .9 : .18, 'sawtooth', .13); note(f / 2, t + x, x > .7 ? .9 : .18, 'triangle', .2); }); noise(t + .76, .9, .25, 7000); },
  flip: t => note(700, t, .4, 'sine', .25, 160), rib: t => { note(220, t, .5, 'sawtooth', .13, 880); noise(t + .4, .4, .25, 6000); },
};
export function play(n) { if (!audio.sfx || !ctx || ctx.state !== 'running') return; try { S[n]?.(ctx.currentTime + .005); } catch { /* ignora */ } }
export const buzz = p => { try { audio.sfx && navigator.vibrate?.(p); } catch { /* ignora */ } };
// Giro di basso swing in stile varietà
const BASS = [131, 165, 196, 220, 233, 220, 196, 165, 175, 220, 262, 294, 196, 185, 175, 147];
export function music(on, fast) {
  clearTimeout(timer); timer = null; if (!on || !audio.music || !ctx) return;
  const beat = fast ? .24 : .36; let next = ctx.currentTime + .05;
  const loop = () => {
    if (ctx.state === 'running') while (next < ctx.currentTime + .4) {
      const i = step++ % 16; note(BASS[i] / 2, next, beat * .9, 'triangle', .7, null, mus); noise(next + beat * .660, .04, .25, 8000, mus); if (i % 2) noise(next, .07, .3, 5000, mus);
      if (i % 8 === 3 || i % 8 === 6) { note(BASS[i] * 2, next + beat * .660, .12, 'square', .1, null, mus); note(BASS[i] * 2.520, next + beat * .660, .12, 'square', .08, null, mus); }
      next += beat;
    } else next = ctx.currentTime + .1;
    timer = setTimeout(loop, 120);
  };
  loop();
}
