// Video introduttivo: sul telefono dopo l'accesso, sullo schermo grande prima della partita.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Btn, toast } from './ui.jsx';
import { Icon, Masc } from './mascots.jsx';
import { audio, music } from './sound.js';

const SAY = [[1.6, 'Signore e signori, benvenuti a Ribalta! Io sono Lumina!'], [4.6, 'Stasera il palco è vostro: squadre in scena, e una classifica da ribaltare!'], [8.3, 'Rispondete bene!'], [9.7, 'Rispondete in fretta!'], [11.2, 'E fate più punti di tutti!'], [12.8, 'Occhio: anche l\'ultimo può ribaltare tutto!'], [15.5, 'E il vincitore assoluto…'], [17.5, 'porterà a casa il premio!'], [19.2, 'Sì, dico proprio a te!'], [21.1, 'Pronti a giocare?'], [23.5, '']];
const still = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches;
let el = null;
/** Un solo elemento video, sbloccato da un tocco: Safari lo lascia poi partire con l'audio anche se il server risponde dopo. */
export function prime(big) {
  if (!el) { el = document.createElement('video'); el.playsInline = true; el.setAttribute('playsinline', ''); el.disableRemotePlayback = true; el.preload = 'auto'; el.poster = './v/intro.jpg'; }
  const n = navigator.connection, src = `./v/intro-${__ONLINE__ && big && innerWidth * devicePixelRatio > 1400 && !n?.saveData ? 1080 : 720}.mp4`;
  if (el.error || !el.src.endsWith(src.slice(1))) el.src = src;
  if (el.networkState !== 2 && el.readyState < 3) el.load();
  return el;
}
/** big = schermo grande; from() = secondi già passati; onDone(true) = visto o saltato, onDone(false) = il video non si vede qui. */
export function Film({ big, from, onDone, wait }) {
  const box = useRef(), root = useRef(), t0 = useRef(performance.now()), done = useRef(false), [st, setSt] = useState('load'), [mute, setMute] = useState(false), [t, setT] = useState(0), [out, setOut] = useState(false);
  const fin = ok => { if (done.current) return; done.current = true; setOut(true); onDone(ok); };
  const go = quiet => {
    const v = el; v.muted = !!quiet; setMute(!!quiet); setSt(s => s === 'tap' ? 'load' : s);
    v.play()?.catch(e => { if (done.current || e.name === 'AbortError') return; if (e.name !== 'NotAllowedError') return fin(false); if (big) { if (quiet) fin(false); else go(true); } else setSt('tap'); });
  };
  useEffect(() => {
    const v = prime(big), on = (n, f) => { v.addEventListener(n, f); return () => v.removeEventListener(n, f); }; music(false);
    box.current.prepend(v); root.current.focus();
    const seek = () => { const s = from?.() || 0; try { v.currentTime = s > 2.5 ? s : 0; } catch { /* non ancora caricato */ } };
    if (v.readyState) seek(); const off = [on('loadedmetadata', seek), on('playing', () => setSt('play')), on('waiting', () => setSt('load')), on('timeupdate', () => setT(v.currentTime)), on('ended', () => fin(true)), on('error', () => fin(false))];
    if (v.error) { fin(false); } else if (!big && still()) setSt('tap'); else go(!audio.sfx && !audio.music);
    const vis = () => { if (document.hidden) { if (!big) v.pause(); } else if (!done.current && v.paused && !v.ended) { if (big) seek(); if (v.currentTime > 0) go(v.muted); } };
    document.addEventListener('visibilitychange', vis);
    return () => { done.current = true; off.forEach(f => f()); document.removeEventListener('visibilitychange', vis); v.pause(); v.remove(); };
  }, []);
  // Mai un caricamento infinito: se dopo 20 secondi non è partito si va avanti
  useEffect(() => { if (st !== 'load' || out) return; const h = setTimeout(() => fin(false), 20000); return () => clearTimeout(h); }, [st, out]);
  const skip = () => { if (performance.now() - t0.current > 450) fin(true); }, line = SAY.reduce((a, [s, x]) => t >= s ? x : a, '');
  return <div class={'film' + (big ? ' big' : '') + (mute ? ' mute' : '')} role="dialog" aria-label="Video introduttivo" tabIndex={-1} ref={root}>
    <div class="fbox" ref={box}>{st === 'load' && !out && <p class="fload" role="status">Carico il video…</p>}{st === 'tap' && <button type="button" class="ftap" aria-label="Guarda il video" onClick={() => go(!audio.sfx && !audio.music)}><span><Icon n="play" s={44} /></span></button>}<i class="fbar" style={{ transform: `scaleX(${Math.min(1, t / 26.5)})` }} /></div>
    <p class="fsay">{st === 'tap' ? 'Lumina ti presenta il gioco in 26 secondi' : line}</p>
    <div class="fbtn">{mute && !out && <Btn onClick={() => { el.muted = false; setMute(false); }}>Attiva l'audio</Btn>}<Btn k="pri" onClick={skip} disabled={out}>{out ? wait || 'Un attimo…' : 'Salta'}</Btn></div></div>;
}
/** Sullo schermo grande: quando finisce, o chi ospita lo salta, la partita comincia per tutti. */
export function ScreenFilm({ room }) {
  const end = async () => { for (let k = 0; k < 8 && room.v.video && !room.dead; k++) { const r = await room.act({ t: 'via' }); if (!r.net) { if (r.err) toast(r.err); return; } await new Promise(f => setTimeout(f, 700)); } };
  return <Film big from={() => room.v.video ? (room.now() - room.v.video.at) / 1000 : 0} onDone={end} wait="Si comincia…" />;
}
/** Sui telefoni, mentre il video va sullo schermo grande. */
export function Watch({ me }) {
  useEffect(() => { let l, off = false; navigator.wakeLock?.request('screen').then(x => { if (off) x.release(); else l = x; }).catch(() => {}); return () => { off = true; l?.release().catch(() => {}); }; }, []);
  return <section class="mid watch"><Masc id={me?.av.m} hat={me?.av.hat} mood="happy" size={190} extra={['point', 'dance']} /><h1>Guarda lo schermo</h1><p class="lead">Lumina sta presentando il gioco. Tieni il telefono a portata di mano: la partita comincia subito dopo.</p></section>;
}
