import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Masc, Coin } from './mascots.jsx';
import { play } from './sound.js';
import { FONDI } from './meta.js';
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const Btn = ({ k = '', icon, children, onClick, snd = 'tap', ...r }) => <button type="button" class={'btn ' + k} onClick={e => { play(snd); onClick?.(e); }} {...r}>{icon && <Icon n={icon} />}{children && <span>{children}</span>}</button>;
export const Logo = ({ size }) => <div class="logo" style={size ? { fontSize: size } : null} role="img" aria-label="Ribalta">{'RIBALT'.split('').map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}<span class="turn" aria-hidden="true">A</span></div>;
export const Ava = ({ av, s = 44, mood = 'idle', off, live }) => <span class={'ava' + (off ? ' off' : '') + (live ? ' live' : '')} style={{ width: s + 'px', height: s + 'px', backgroundColor: FONDI[av?.bg]?.c || '#FFCB1F' }}><Masc id={av?.m} hat={av?.hat} mood={mood} still={!live} shadow={false} /></span>;
/** Numero che scorre fino al nuovo valore. `k` ricorda l'ultimo valore visto anche tra una schermata e l'altra. */
const last = new Map(); export const lastSeen = (k, v) => last.has(k) ? last.get(k) : v; export const forget = () => last.clear(), remember = (k, v) => last.set(k, v);
export function Count({ k, v }) {
  const [n, set] = useState(() => k ? lastSeen(k, v) : v), from = useRef(n);
  useEffect(() => {
    if (k) last.set(k, v); const a = from.current; if (a === v) { set(v); return; }
    if (document.hidden || document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches) { from.current = v; set(v); return; }
    let h; const t0 = performance.now(), f = () => { const x = Math.min(1, (performance.now() - t0) / 700); from.current = Math.round(a + (v - a) * (1 - (1 - x) ** 3)); set(from.current); if (x < 1) h = requestAnimationFrame(f); };
    h = requestAnimationFrame(f); return () => cancelAnimationFrame(h);
  }, [v]);
  return <>{fmt(n)}</>;
}
export const Purse = ({ n }) => <span class="purse" aria-label={fmt(n) + ' gettoni'}><Coin /><b>{fmt(n)}</b></span>;
export const Bar = ({ v, max, c }) => <span class="bar" role="progressbar" aria-valuenow={Math.min(v, max)} aria-valuemin={0} aria-valuemax={max}><i style={{ width: Math.min(100, v / max * 100) + '%', background: c }} /></span>;
const open = []; export const topModal = () => open[open.length - 1];
export function Modal({ title, children, onClose, wide }) {
  const r = useRef(), cl = useRef(); cl.current = onClose;
  useEffect(() => {
    const prev = document.activeElement, me = () => cl.current?.(); open.push(me); r.current?.focus();
    const k = e => {
      if (topModal() !== me) return;
      if (e.key === 'Escape') me();
      if (e.key === 'Tab') { const f = [...r.current.querySelectorAll('button:not(:disabled),input,a,select')]; if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
    };
    addEventListener('keydown', k); return () => { open.splice(open.indexOf(me), 1); removeEventListener('keydown', k); prev?.focus?.(); };
  }, []);
  return <div class="veil" onClick={e => e.target === e.currentTarget && onClose?.()}><div class={'sheet' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={r}>
    <header><h2>{title}</h2>{onClose && <button type="button" class="round" aria-label="Chiudi" onClick={onClose}><Icon n="x" /></button>}</header>{children}</div></div>;
}
let tell; export const toast = m => m && tell?.(m);
export function Toasts() {
  const [m, set] = useState(null), t = useRef();
  tell = x => { clearTimeout(t.current); set({ x, k: Date.now() }); t.current = setTimeout(() => set(null), 2600); };
  return <div class="toasts" aria-live="polite">{m && <div key={m.k} class="toast">{m.x}</div>}</div>;
}
export const Seg = ({ label, value, onChange, items, disabled }) => <fieldset class="seg" disabled={disabled}><legend>{label}</legend><div>{items.map(([v, l]) => <button type="button" key={v} aria-pressed={value === v} onClick={() => { play('tap'); onChange(v); }}>{l}</button>)}</div></fieldset>;
/** Luci della ribalta: il timer. Le lampadine si spengono una a una. */
export function Lights({ room, n = 11 }) {
  const [, f] = useState(0), last = useRef(-1);
  useEffect(() => { const i = setInterval(() => f(x => x + 1), 100); return () => clearInterval(i); }, []);
  const tot = room.qEnd - room.qAt, left = Math.max(0, Math.min(tot, room.qEnd - room.now())), on = Math.ceil(left / tot * n), sec = Math.ceil(left / 1000);
  if (last.current !== sec) { if (sec <= 5 && sec > 0 && last.current > 0) play('tick'); last.current = sec; }
  return <div class={'lights' + (sec <= 5 ? ' low' : '')} role="timer" aria-label={sec + ' secondi'}>{Array.from({ length: n }, (_, i) => <i key={i} class={i < on ? 'on' : ''} />)}<b>{sec}</b></div>;
}
export const Confetti = () => <div class="conf" aria-hidden="true">{Array.from({ length: 44 }, (_, i) => <i key={i} style={{ left: (i * 37 % 100) + '%', background: ['#E3263A', '#FFCB1F', '#4C9BFF', '#3CC777', '#FF5C8D', '#FFF6E0'][i % 6], animationDelay: (i * 73 % 160) / 100 + 's', animationDuration: 2.4 + (i * 31 % 20) / 10 + 's' }} />)}</div>;
