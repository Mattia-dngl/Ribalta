import { useLayoutEffect, useRef } from 'preact/hooks';
import { CATS, CAT_IDS } from './meta.js';
import F from './m/fogli.json';
/* Mascotte 3D: ogni animazione è un foglio di fotogrammi (public/m), disegnato su un canvas insieme all'accessorio.
   I fogli nascono dai modelli con tools/mascotte. Un solo ciclo disegna tutte le mascotte visibili. */
const INK = '#17122B', W = 384, H = 480, DIR = import.meta.env.BASE_URL + 'm/', RATE = { idle: 12, sad: 12, laugh: 24, giro: 24 }, MOODS = ['idle', 'happy', 'laugh', 'sad', 'angry', 'shock'];
const ONCE = { enter: 1, point: 1 }, STILL = { giro: 'happy', dance: 'laugh', enter: 'idle', talk: 'idle', point: 'happy' };
const DANCE = { salto: 'happy', giro: 'giro', dondolo: 'dance', capriola: 'laugh', ribalta: 'dance', disco: 'dance' };
// accessorio: posizione nella traccia (testa, occhi, orecchie, collo, alloro) e se è tondo, cioè uguale da ogni lato
const HAT = { tuba: [0, 1], party: [0, 1], crown: [0, 1], occhiali: [1], cuffie: [2], papillon: [3], alloro: [4] }, HU = 148.15, HX = 200, HY = 288.9;
const tracks = import.meta.glob(['./m/*.json', '!./m/fogli.json']), track = {};
const trackOf = id => track[id] || (track[id] = { d: null, p: tracks[`./m/${id}.json`]().then(x => { track[id].d = x.default; }).catch(() => { delete track[id]; }) });

// Immagini: decodificate una volta sola; i fogli non più in uso si liberano oltre un certo peso (figure ferme e accessori restano)
const imgs = new Map(), MAX = 30e6; let held = 0;
function get(name) {
  let e = imgs.get(name); if (e) { imgs.delete(name); imgs.set(name, e); return e; }
  e = { im: null, n: 0, px: 0, bad: 0 }; imgs.set(name, e);
  const load = async k => {
    const i = new Image(); i.decoding = 'async'; i.src = DIR + name + '.webp?v=' + F.v + (k ? '&r=' + k : '');
    try { await i.decode(); } catch (x) { if (k < 2) { await new Promise(r => setTimeout(r, 900 * (k + 1))); return load(k + 1); } throw x; }
    try { e.im = await createImageBitmap(i); } catch { e.im = i; }
    e.px = i.naturalWidth * i.naturalHeight; held += e.px;
    if (held > MAX) for (const [k2, o] of imgs) { if (held <= MAX) break; if (o.n || !o.im || o === e || k2 === 'ferme' || k2.startsWith('x-')) continue; imgs.delete(k2); held -= o.px; o.im.close?.(); }
  };
  e.p = load(0).catch(() => { e.bad = 1; imgs.delete(name); }); return e;
}
const slow = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); }; // rete lenta o risparmio dati: solo fogli piccoli
const sheet = (id, clip, small) => get(`${id}-${clip}${small ? '-s' : ''}`);
/** Scarica in anticipo le reazioni che stanno per servire. */
export const warm = (id, clips, small = false) => { if (F.c[id]) clips.forEach(c => sheet(id, c, small || slow())); };
const calmNow = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;

const all = new Set(); let raf = 0, calm = false, calmAt = 0;
const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };
function loop(now) {
  raf = 0; if (now - calmAt > 400) { calmAt = now; calm = calmNow(); }
  let live = false; for (const a of all) if (a.seen) try { if (a.tick(now)) live = true; } catch { a.use(null); a.last = ''; if (!a.failed && a.o) { a.failed = 1; a.go(a.o.clip); } } // una mascotte in difficoltà non ferma le altre
  if (live) wake();
}
const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) { const a = e.target.actor; if (a) a.seen = e.isIntersecting; } wake(); }, { rootMargin: '60px' }) : null;
const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) e.target.actor?.fit(); wake(); }) : null;

class Actor {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.seen = !io; this.small = true; this.last = ''; cv.actor = this; all.add(this); this.fit(); io?.observe(cv); ro?.observe(cv); }
  end() { all.delete(this); io?.unobserve(this.cv); ro?.unobserve(this.cv); this.use(null); this.over = 1; }
  fit() {
    const h = this.cv.offsetHeight; if (!h) return; const px = Math.round(Math.min(600, h * Math.min(devicePixelRatio || 1, 2.5)) / 5) * 5, small = px <= 235 || slow();
    if (this.cv.height !== px) { this.cv.height = px; this.cv.width = px * .8; this.last = ''; }
    if (small !== this.small) { this.small = small; if (this.o) this.go(this.o.enter && this.cur?.clip === 'enter' ? 'enter' : this.o.clip, 1); }
  }
  set(o) {
    const p = this.o; this.o = o; this.last = '';
    if (o.hat !== 'none' && HAT[o.hat]) { this.hat = get('x-' + o.hat); this.tr = trackOf(o.id); this.hat.p.then(() => this.dirty()); this.tr.p.then(() => this.dirty()); } else this.hat = this.tr = null;
    if (!this.st) { this.st = get('ferme'); this.st.p.then(() => { this.dirty(); if (this.st.bad && !this.over && this.o.still) this.go(this.o.clip); }); }
    if (p && p.id === o.id && p.clip === o.clip && p.still === o.still) { wake(); return; }
    if (p && p.id !== o.id) this.use(null);
    this.go(!p && o.enter && !calmNow() ? 'enter' : o.clip); if (!this.cur && this.want?.clip !== 'enter' && this.st.im && this.cv.height) this.freeze(); wake();
  }
  dirty() { this.last = ''; wake(); }
  /** Passa a un'animazione appena il suo foglio è pronto; fino ad allora continua quella di prima. */
  go(clip, keep) {
    const { id, still } = this.o; this.want = null; if (still && !this.st?.bad) { this.use(null); return; }
    const w = { id, clip, e: sheet(id, clip, this.small) }; this.want = w; w.e.n++;
    const on = () => { if (this.over || this.want !== w) { w.e.n--; return; } this.want = null; if (w.e.bad) { w.e.n--; if (clip !== this.o.clip) this.go(this.o.clip); return; } const t = keep && this.cur ? this.cur.t : performance.now() - (clip === 'idle' ? Math.random() * 3000 : 0); this.use(w); w.t = t; this.last = ''; wake(); };
    w.e.im ? on() : w.e.p.then(on);
  }
  use(w) { if (this.cur) this.cur.e.n--; this.cur = w; }
  tick(now) {
    const { id, hat, extra, speed = 1 } = this.o || {}, c = this.cur; if (!id || !this.cv.height) return false;
    if (!c) { if (this.st?.im && !(this.want?.clip === 'enter' && now - (this.t0 ??= now) < 1500)) this.freeze(); return !!this.want; }
    const s = F.c[c.id][c.clip], rate = (RATE[c.clip] || 16) * speed, n = Math.max(0, Math.floor((now - c.t) / 1000 * rate)); let f = n % s[0];
    if (calm || this.o.still) { f = c.clip === 'enter' ? s[0] - 1 : F.key[MOODS.indexOf(c.clip)] ?? 0; }
    else if (ONCE[c.clip] || c.extra) { if (n >= s[0]) { f = s[0] - 1; if (!this.want && c.clip !== this.o.clip) this.go(this.o.clip); else if (c.clip === this.o.clip && c.clip === 'point' && !this.want) this.go('happy'); } }
    else if (extra && c.clip === 'idle' && !this.want && n >= s[0] * 2.4) { this.xi = ((this.xi ?? Math.floor(Math.random() * extra.length)) + 1) % extra.length; this.go(extra[this.xi]); if (this.want) this.want.extra = 1; else if (this.cur) this.cur.extra = 1; }
    const key = c.clip + f; if (key !== this.last) { this.last = key; this.draw(c.e.im, c.id, c.clip, f, s, this.small ? 3 : 1, hat); }
    return !calm && !this.o.still;
  }
  freeze() { const clip = MOODS.includes(this.o.clip) ? this.o.clip : STILL[this.o.clip], m = MOODS.indexOf(clip); if (this.last === 'f' + m) return; this.last = 'f' + m; this.draw(this.st.im, this.o.id, clip, F.key[m], [1, 1, 0, 0, W, H], 2.4, this.o.hat, m * 160, CAT_IDS.indexOf(this.o.id) * 200); }
  draw(im, id, clip, f, [, cols, x, y, w, h], z, hat, sx = f % cols * w / z, sy = Math.floor(f / cols) * h / z) {
    const g = this.g, k = this.cv.width / W; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.imageSmoothingQuality = 'high';
    if (this.o.shadow) { g.fillStyle = INK; g.globalAlpha = .17; g.beginPath(); g.ellipse(W / 2 * k, 463 * k, 74 * k, 11 * k, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.drawImage(im, sx, sy, w / z, h / z, x * k, y * k, w * k, h * k);
    if (clip === 'enter') { const G = g.createLinearGradient(0, 0, 0, 130 * k); G.addColorStop(0, '#000'); G.addColorStop(1, '#0000'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = G; g.fillRect(0, 0, this.cv.width, 130 * k); g.globalCompositeOperation = 'source-over'; }
    const T = this.hat?.im && this.tr?.d?.[clip]; if (!T) return;
    const [slot, round] = HAT[hat]; let [a, b, c, d, e, i] = T.slice((f * 5 + slot) * 6, (f * 5 + slot) * 6 + 6); if ((slot === 1 || slot === 3) && a <= 0) return;
    if (round) { a = d; b = -c; } else if (slot === 2) { const m = .5 * Math.hypot(c, d) / (Math.hypot(a, b) || 1); if (m > 1) { a *= m; b *= m; } } const q = k / HU; g.setTransform(a * q, b * q, c * q, d * q, e * k - (HX * a + HY * c) * q, i * k - (HX * b + HY * d) * q); g.drawImage(this.hat.im, 0, 0);
  }
}
/** mood: umore o animazione (idle, happy, laugh, sad, angry, shock, talk, point, giro). dance: balletto del Camerino.
    enter: arriva dall'alto. extra: ogni tanto fa anche queste. still: figura ferma.
    L'elemento ha un nome suo perché gli stili delle schermate parlano di span e i. */
export function Masc({ id = 'cultura', mood = 'idle', hat = 'none', dance = '', size, cls = '', label, enter, extra, still, shadow = true }) {
  const ref = useRef(), who = CATS[id] ? id : 'cultura', clip = DANCE[dance] || mood;
  useLayoutEffect(() => { const a = new Actor(ref.current); return () => a.end(); }, []);
  useLayoutEffect(() => { ref.current.actor.set({ id: who, clip, hat, enter, extra, still, shadow, speed: dance === 'disco' ? 1.5 : 1 }); }, [who, clip, hat, dance, still, shadow, !!extra]);
  return <m-asc class={`masc ${mood} ${dance ? 'd-' + dance : ''} ${cls}`} style={size ? { width: size + 'px' } : null} role={label ? 'img' : null} aria-label={label ? CATS[who].m : null} aria-hidden={label ? null : 'true'}><canvas class="body" ref={ref} width="0" height="0" /></m-asc>;
}
const P = {
  play: 'M7 4.500v15l12.500-7.500z', check: 'M4.500 12.500l5 5 10-11', x: 'M6 6l12 12M18 6L6 18', back: 'M14.500 5l-7 7 7 7', trophy: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3.500 5.500M17 6h3c0 4-1 5-3.500 5.500M12 15v4M8 20h8', hanger: 'M12 9V7.500a2.200 2.200 0 1 1 2.200-2.200M12 9l9 7.500c1 1 .500 2.500-1 2.500H4c-1.500 0-2-1.500-1-2.500z', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20.500c1-5 4-6.500 8-6.500s7 1.500 8 6.500', gear: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100', book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13', pause: 'M8 5v14M16 5v14', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', share: 'M12 15V4M8 7.500L12 3.500l4 4M5 12v8h14v-8', flip: 'M7 4v14M3.500 14.500L7 18l3.500-3.500M17 20V6M13.500 9.500L17 6l3.500 3.500', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', wifi: 'M3 9c5-5 13-5 18 0M6 12.500c3.500-3.500 8.500-3.500 12 0M9 16c2-2 4-2 6 0M12 19.500v.01', phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2', tv: 'M3 5h18v12H3zM8 21h8', users: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c.500-4.500 3-6 6.500-6s6 1.500 6.500 6M16 4.500a3.500 3.500 0 0 1 0 6M18 14.500c2 .800 3 2.500 3.500 5.500',
};
export const Icon = ({ n, s = 22 }) => <svg class="ic" width={s} height={s} viewBox="0 0 24 24" fill={n === 'play' || n === 'bolt' ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;
export const Shape = ({ i, s = 22 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{[<circle cx="12" cy="12" r="9.500" />, <path d="M12 2.500l10.500 18.500h-21z" />, <rect x="3" y="3" width="18" height="18" rx="2.500" />, <path d="M12 1.500l3.200 6.900 7.300.900-5.400 5.100 1.400 7.400-6.500-3.700-6.500 3.700 1.400-7.400L1.500 9.300l7.300-.900z" />][i]}</svg>;
export const Coin = ({ s = 20 }) => <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500" fill="#F0A800" /><circle cx="12" cy="11" r="9.500" fill="#FFCB1F" stroke={INK} stroke-width="1.500" /><path d="M12 5.500l1.700 3.600 3.900.500-2.900 2.700.700 3.900-3.400-1.900-3.400 1.900.700-3.900-2.900-2.700 3.900-.500z" fill={INK} /></svg>;
