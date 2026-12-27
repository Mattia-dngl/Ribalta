import { render } from 'preact';
import { Component } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource/bowlby-one/latin-400.css';
import '@fontsource-variable/figtree/index.css';
import './style.css';
import { CATS, CAT_IDS, MODES, ROUNDS, WHEEL, HATS, DANCES, FONDI, BADGES, MISSIONS, levelOf, xpFor, owns, dailyGift } from './meta.js';
import { Masc, Icon, Coin } from './mascots.jsx';
import { topModal, Btn, Logo, Ava, Purse, Bar, Modal, Toasts, Seg, toast, fmt } from './ui.jsx';
import { audio, unlock, play } from './sound.js';
import { call, db, saveDb, wipe, watch, roll, online, today, LocalRoom, OnlineRoom, cleanName, botNames } from './rooms.js';
import { Game } from './game.jsx';
import { OptionsForm, sizes } from './lobby.jsx';
import { TEAMS } from './meta.js';
import { Film, prime } from './film.jsx';

Object.assign(audio, { sfx: db.set.sfx, music: db.set.music });
addEventListener('pointerdown', unlock, { capture: true }); addEventListener('keydown', unlock, { capture: true });
const shuffle = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

function App() {
  const [scr, setScr] = useState([{ n: 'home' }]), [room, setRoom] = useState(null), [, tick] = useState(0), [shut, setShut] = useState(true), [sharing, setSharing] = useState(null), [busy, setBusy] = useState(false);
  const cur = scr[scr.length - 1], p = db.p, [old, setOld] = useState(null), [film, setFilm] = useState(false), now = useRef(); now.current = { room, n: cur.n, len: scr.length };
  // Il video si vede una volta sola, subito dopo l'accesso. Chi arriva con un invito entra prima in partita
  const touched = useRef(false), entered = boot => {
    if (db.p && !db.p.intro && db.film && db.film === db.p.user) { db.p.intro = 1; call('seen'); } // la conferma si era persa in rete
    const n = now.current, free = boot !== true || (!touched.current && n.n === 'home' && n.len === 1); // non interrompe chi sta già navigando o deve rientrare in partita
    if (db.p && !db.p.intro && !db.join && !db.room && !n.room && free) setFilm(true); re();
  }, showFilm = () => { prime(); setFilm(true); };
  const filmEnd = ok => { setFilm(false); if (ok && db.p && !db.p.intro) { db.p.intro = 1; db.film = db.p.user; saveDb(); call('seen').then(re); } };
  // Come in partita: un doppio tocco non deve premere ciò che compare nella schermata dopo
  const sk = cur.n + scr.length + !!room + film, fresh = useRef({ k: sk, t: -1e9 }), viaNav = useRef(false); if (fresh.current.k !== sk) { fresh.current = { k: sk, t: viaNav.current ? -1e9 : performance.now() }; viaNav.current = false; }
  const guard = e => { if (performance.now() - fresh.current.t < 320) { e.stopPropagation(); e.preventDefault(); } };
  const go = (n, x = {}) => { setScr(s => [...s, { n, ...x }]); document.querySelector('.scr')?.scrollTo(0, 0); };
  const back = () => setScr(s => s.length > 1 ? s.slice(0, -1) : s), tab = n => setScr([{ n }]);
  const re = () => tick(x => x + 1);
  const api = async (f, a) => { const r = await call(f, a); if (r.err) toast(r.err); re(); return r; };
  const share = async (text, url) => { const t = text + (url ? '\n' + url : online ? '\n' + location.href.split('#')[0] : ''); try { if (online && navigator.share) { await navigator.share({ text: t }); return; } } catch (e) { if (e?.name === 'AbortError') return; } try { await navigator.clipboard.writeText(t); toast('Copiato: incollalo dove vuoi'); } catch { setSharing(t); } };
  const exit = () => { if (room && !room.local) call('leave', { code: room.code }).then(() => call('me')).then(re); /* premi appena vinti */ room?.close(); setRoom(null); setScr([{ n: 'home' }]); };
  const openRoom = async (f, a) => { if (busy) return; setBusy(true); const r = await api(f, a); setBusy(false); if (r.v) setRoom(new OnlineRoom(r)); else if (r.gone && a.code === db.room) { db.room = null; saveDb(); re(); } return r; };
  // L'invito resta in memoria finché non si entra davvero: se cade la rete non si perde
  const invited = async () => { const code = db.join, r = await openRoom('join', { code }); if (r && !r.net && db.join === code) { db.join = null; saveDb(); re(); } };
  const startLocal = async (o, sure) => {
    const { mode, opts, names, bots, lv } = o; if (busy) return; if ((!online || names) && db.game && !sure) return setOld(o);
    if (online && !names) return openRoom('solo', { mode, opts, bots, lv });
    const humans = names ? names.map((n, i) => ({ id: 'p' + i, name: n.name, av: n.av })) : [{ id: 'me', name: p.name, av: p.av }];
    const r = new LocalRoom({ mode, opts, humans, bots, lv }), g = db.game; setBusy(true); const e = await r.begin(); setBusy(false); if (e) { r.close(); db.game = g; saveDb(); toast(e); return; } setRoom(r);
  };
  useEffect(() => { const t = setTimeout(() => setShut(false), 900); if (online && db.tok) call('me').then(r => r.me ? entered(true) : re()); else if (!online) entered(true); addEventListener('pointerdown', () => { touched.current = true; }, { once: true, capture: true }); if (roll()) re(); const i = setInterval(() => roll() && re(), 30000); watch(re); return () => { clearTimeout(t); clearInterval(i); }; }, []);
  // Tasto Indietro del telefono: chiude la finestra aperta, poi la partita, poi la schermata; dalla home esce davvero
  const nav = useRef(); nav.current = () => { const m = topModal(); if (m) m(); else if (film) filmEnd(true); else if (room) Game.back?.(); else if (scr.length > 1) back(); else if (cur.n !== 'home') tab('home'); else return false; return true; };
  useEffect(() => {
    let armed = false; const arm = () => { if (armed) return; try { history.pushState({ rib: 1 }, ''); armed = true; } catch { /* non disponibile */ } };
    const h = () => { if (location.hash.startsWith('#g-') && !history.state) return; armed = false; if (nav.current()) arm(); };
    addEventListener('click', arm); addEventListener('popstate', h); return () => { removeEventListener('click', arm); removeEventListener('popstate', h); };
  }, []);
  useEffect(() => { if (!online || room) return; const m = location.hash.match(/^#g-([A-Z0-9]{4})$/i); if (m) { try { history.replaceState(null, '', location.href.split('#')[0]); } catch { location.hash = ''; } db.join = m[1].toUpperCase(); saveDb(); if (!p) re(); } if (p && db.join) invited(); }, [!!p, room, location.hash]);
  useEffect(() => { if (room) setFilm(false); }, [room]);
  useEffect(() => { addEventListener('hashchange', re); return () => removeEventListener('hashchange', re); }, []);
  useEffect(() => { document.documentElement.classList.toggle('calm', !!db.set.calm); });
  const resume = sv => { try { setRoom(new LocalRoom({ saved: sv })); } catch { db.game = null; saveDb(); re(); toast('Questa partita non si può riprendere'); } };
  const X = { p, showFilm, invited, resume, go, back, tab, api, re, share, startLocal, openRoom, busy };
  const S = { home: Home, modes: Modes, squadre: Squadre, setup: Setup, premi: Premi, camerino: Camerino, profilo: Profilo, regole: Regole, set: Settings, troupe: Troupe, board: Boards, amici: Friends, code: Code }[cur.n];
  return <>
    {room ? <Game room={room} exit={exit} share={share} key={room} /> : film && p ? <Film onDone={filmEnd} /> : !p ? <Welcome api={api} re={entered} /> : <div class={'app s-' + cur.n} onClickCapture={guard}>
      <div class="scr" key={cur.n + scr.length}><S {...X} a={cur} /></div>
      <nav aria-label="Principale">{[['home', 'play', 'Gioca'], ['premi', 'trophy', 'Premi'], ['camerino', 'hanger', 'Camerino'], ['profilo', 'user', 'Profilo']].map(([n, i, l]) => <button type="button" key={n} aria-current={scr[0].n === n ? 'page' : null} onClick={() => { play('tap'); viaNav.current = cur.n !== n || scr.length > 1; tab(n); }}><Icon n={i} /><span>{l}</span>{n === 'premi' && (p.day.last !== p.day.d || p.day.m.some(m => !m.done && m.v >= MISSIONS[m.id].goal)) && <i class="dot" aria-label="Premi da ritirare" />}</button>)}</nav></div>}
    {old && !room && <Modal title="Hai una partita in sospeso" onClose={() => setOld(null)}><p>Se ne cominci un'altra, quella vecchia si perde.</p><div class="row"><Btn k="pri" icon="play" onClick={() => { setOld(null); resume(db.game); }}>Riprendi quella</Btn><Btn onClick={() => { setOld(null); startLocal(old, true); }}>Comincia da capo</Btn></div></Modal>}
    {sharing && <Modal title="Condividi" onClose={() => setSharing(null)}><p>Copia il testo e mandalo a chi vuoi.</p><textarea id="share-text" readOnly rows={4} onFocus={e => e.currentTarget.select()}>{sharing}</textarea></Modal>}
    <div class={'curtain' + (shut ? '' : ' open')} aria-hidden="true"><i /><i /><div><Logo /></div></div><Toasts /></>;
}
const Top = ({ t, back, right }) => <header class="top">{back && <button type="button" class="round" aria-label="Indietro" onClick={back}><Icon n="back" /></button>}<h1>{t}</h1>{right}</header>;

const Ideas = ({ list, pick }) => list?.length > 0 && <div class="ideas"><p class="small">Nomi liberi, toccane uno:</p><div class="chips">{list.map(n => <button type="button" class="chip" key={n} onClick={() => { play('tap'); pick(n); }}>{n}</button>)}</div></div>;
/** Versione online: si entra solo registrati, con un nome che non ha nessun altro. */
// Riconosce chi ripete la registrazione perché la conferma si è persa in rete
const once = Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 12)).join('').padEnd(16, '0');
function Access({ re }) {
  const [reg, setReg] = useState(!db.known), [name, setName] = useState(db.known || ''), [pw, setPw] = useState(''), [see, setSee] = useState(false), [m, setM] = useState('cultura'), [err, setErr] = useState(null), [busy, setBusy] = useState(false), code = db.join;
  const send = async e => { e.preventDefault(); if (busy) return; if (!code) prime(); setBusy(true); setErr(null); const r = await call(reg ? 'signup' : 'login', reg ? { name, pw, av: { m }, once } : { name, pw }); setBusy(false); if (r.err) return setErr(r); db.known = r.me.name; saveDb(); toast(reg ? `Benvenuto in teatro, ${r.me.name}!` : `Bentornato, ${r.me.name}!`); re(); };
  return <div class="app welcome"><div class="scr"><div class="val"><Logo /></div><form class="card" onSubmit={send}>
    {code && <p class="ribon"><Icon n="users" />Ti aspettano nella partita {code}: {reg ? 'registrati' : 'accedi'} ed entri subito.</p>}
    <div class="seg"><div>{[[true, 'Registrati'], [false, 'Accedi']].map(([v, l]) => <button type="button" key={l} aria-pressed={reg === v} onClick={() => { play('tap'); setReg(v); setErr(null); }}>{l}</button>)}</div></div>
    <h1>{reg ? 'Chi va in scena?' : 'Bentornato in scena'}</h1>
    <label for="stage-name">Nome</label><input id="stage-name" maxLength={14} value={name} aria-invalid={!!err} onInput={e => { setName(e.currentTarget.value); setErr(null); }} placeholder="Per esempio: Elisa 01" autocomplete="username" autocapitalize="words" spellcheck={false} />
    {err && <p class="err" role="alert">{err.err}{err.ideas ? ': esiste già un giocatore che si chiama così. Se sei tu, scegli Accedi.' : ''}</p>}{err?.ideas && <Ideas list={err.ideas} pick={n => { setName(n); setErr(null); }} />}
    <label for="stage-pw">Password{reg && ', almeno 6 caratteri'}</label><div class="pw"><input id="stage-pw" type={see ? 'text' : 'password'} value={pw} onInput={e => { setPw(e.currentTarget.value); if (!err?.ideas) setErr(null); }} autocomplete={reg ? 'new-password' : 'current-password'} autocapitalize="none" /><button type="button" onClick={() => setSee(!see)}>{see ? 'Nascondi' : 'Mostra'}</button></div>
    {reg && <><p id="mascl">Scegli la tua mascotte</p><div class="pick" role="group" aria-labelledby="mascl">{CAT_IDS.map(c => <button type="button" key={c} aria-pressed={m === c} aria-label={CATS[c].m} style={{ '--k': CATS[c].c }} onClick={() => { play('tap'); setM(c); }}><Masc id={c} mood={m === c ? 'happy' : 'idle'} /></button>)}</div></>}
    <button class="btn pri big" type="submit" disabled={busy || !cleanName(name) || pw.length < 6}><span>{busy ? 'Un attimo…' : reg ? 'Entra in teatro' : 'Accedi'}</span></button>
    <p class="small">{reg ? 'Il nome è solo tuo: nessun altro potrà usarlo. Segnati la password: non chiediamo l\'e-mail, quindi non possiamo recuperarla.' : 'Usa il nome e la password con cui ti sei registrato.'}</p></form></div></div>;
}
function Welcome({ api, re }) {
  const [name, setName] = useState(''), [m, setM] = useState('cultura'), [busy, setBusy] = useState(false);
  if (online) return <Access re={re} />;
  return <div class="app welcome"><div class="scr"><div class="val"><Logo /></div><form class="card" onSubmit={async e => { e.preventDefault(); if (busy) return; prime(); setBusy(true); await api('guest', { name, av: { m } }); setBusy(false); re(); }}>
    <h1>Chi va in scena?</h1><label for="stage-name">Il tuo nome d'arte</label><input id="stage-name" maxLength={14} value={name} onInput={e => setName(e.currentTarget.value)} placeholder="Per esempio: Vale" autocomplete="nickname" />
    <p id="mascl">Scegli la tua mascotte</p><div class="pick" role="group" aria-labelledby="mascl">{CAT_IDS.map(c => <button type="button" key={c} aria-pressed={m === c} aria-label={CATS[c].m} style={{ '--k': CATS[c].c }} onClick={() => { play('tap'); setM(c); }}><Masc id={c} mood={m === c ? 'happy' : 'idle'} /></button>)}</div>
    <p class="who1"><b>{CATS[m].m}</b> {CATS[m].job}</p>
    <button class="btn pri big" type="submit" disabled={busy || !cleanName(name)}><span>Entra in teatro</span></button></form></div></div>;
}
function Home({ p, go, tab, startLocal, openRoom, busy, resume, invited }) {
  const [happy, setHappy] = useState(''), lv = levelOf(p.xp), others = shuffle0(p.av.m), sv = db.game && Date.now() - db.game.w < 216e5 ? db.game : null;
  const [inv, setInv] = useState([]);
  useEffect(() => { if (!online) return; let on = true; const f = () => !document.hidden && call('invites').then(r => on && setInv(r.invites || [])); f(); const i = setInterval(f, 15000); return () => { on = false; clearInterval(i); }; }, []);
  return <><div class="val"><div class="hud"><button type="button" class="lvl" onClick={() => tab('premi')} aria-label={`Livello ${lv}, vai ai premi`}><b>{lv}</b><Bar v={p.xp - xpFor(lv)} max={xpFor(lv + 1) - xpFor(lv)} /></button><Purse n={p.coins} /><button type="button" class="round" aria-label="Impostazioni" onClick={() => go('set')}><Icon n="gear" /></button></div><Logo /></div>
    <button type="button" class="stage" aria-label="Le mascotte: conosci la compagnia" onClick={() => { if (happy) return go('troupe'); setHappy(1); play('right'); setTimeout(() => setHappy(''), 1800); }}><Masc id={others[0]} mood={happy ? 'laugh' : 'idle'} extra={SHOW} /><Masc id={p.av.m} hat={p.av.hat} mood={happy ? 'happy' : 'idle'} dance={happy ? p.av.dance : ''} cls="lead1" enter extra={LEAD} /><Masc id={others[1]} mood={happy ? 'dance' : 'idle'} extra={SHOW} /></button>
    <div class="homeb">
      {inv.map(i => <Btn key={i.code} k="ink big" icon="users" onClick={() => openRoom('join', { code: i.code })}>{i.name} ti invita: entra</Btn>)}
      {online && db.join && <Btn k="ink big" icon="users" disabled={busy} onClick={invited}>Entra nella partita {db.join}</Btn>}
      {online && db.room && <Btn k="ink big" icon="play" disabled={busy} onClick={() => openRoom('join', { code: db.room })}>Rientra nella partita {db.room}</Btn>}
      {sv && <Btn k="ink big" icon="play" onClick={() => { resume(sv); }}>Riprendi la partita</Btn>}
      {online ? <><button type="button" class="tile sq" onClick={() => go('squadre')}><SqArt /><b>Crea una sfida a squadre</b><span>Da 2 a 4 squadre, ognuno col suo telefono</span></button>
        <Btn k="pri big" icon="phone" onClick={() => go('code')}>Ho il codice di una partita</Btn><p class="hint">Ogni partita ha il suo codice: ne potete giocare quante volete insieme.</p></> : <a class="tile sq link" href="https://mattia-dngl.github.io/Ribalta/" target="_blank" rel="noopener"><SqArt /><b>Sfida a squadre</b><span>Più telefoni nella stessa partita: si gioca sul sito</span></a>}
      <h2 class="or">Altri modi di giocare</h2>
      <Btn k={online ? 'big' : 'pri huge'} icon="play" disabled={busy} onClick={() => startLocal({ mode: 'mix', opts: {}, bots: shuffle(botNames.filter(b => b !== p.av.m)).slice(0, 3), lv: 1 })}>Gioca subito</Btn><p class="hint">Gran Varietà contro tre mascotte</p>
      {online && <div class="grid2"><button type="button" class="tile t-blu" onClick={() => go('modes', { k: 'quick' })}><Icon n="bolt" s={30} /><b>Sfida online</b><span>Avversari a caso</span></button><button type="button" class="tile t-ros" onClick={() => go('modes', { k: 'room' })}><Icon n="users" s={30} /><b>Tutti contro tutti</b><span>Stanza con codice, senza squadre</span></button></div>}
      <div class="grid2"><button type="button" class="tile t-cre" onClick={() => go('modes', { k: 'solo' })}><Icon n="user" s={30} /><b>Scegli la modalità</b><span>Da solo o contro le mascotte</span></button><button type="button" class="tile t-cre" onClick={() => go('modes', { k: 'pass' })}><Icon n="phone" s={30} /><b>Passa il telefono</b><span>Da 2 a 8, stessa stanza</span></button>{online && <button type="button" class="tile t-ara" onClick={() => go('modes', { k: 'screen' })}><Icon n="tv" s={30} /><b>Schermo grande</b><span>Telefoni come pulsantiere</span></button>}</div>
      <Btn k="link" icon="book" onClick={() => go('regole')}>Come si gioca</Btn>
    </div></>;
}
const LEAD = ['point', 'talk', 'dance'], SHOW = ['talk', 'laugh', 'dance'];
const SqArt = () => <span class="sqm" aria-hidden="true">{['sport', 'cibo', 'gaming'].map((c, i) => <i key={c} style={{ '--k': TEAMS[i].c, '--i': i }}><Masc id={c} mood="happy" /></i>)}</span>;
const shuffle0 = m => { const o = CAT_IDS.filter(c => c !== m), d = +today().slice(-2); return [o[d % 9], o[(d + 4) % 9]]; };
/** Creazione guidata di una sfida a squadre su più telefoni. */
function Squadre({ back, go, openRoom, busy, p }) {
  const [n, setN0] = useState(2), [sz, setSz] = useState(0), setN = x => { setN0(x); if (sz * x > MODES.teams.max) setSz(0); }, [scr, setScr] = useState(false), ms = [p.av.m, ...CAT_IDS.filter(c => c !== p.av.m)];
  return <><Top t="Sfida a squadre" back={back} /><div class="setup sqs"><p class="lead">Crea la partita, manda il link o fai inquadrare il QR: ognuno entra col proprio telefono e sceglie la squadra.</p>
    <Seg label="Quante squadre?" value={n} onChange={setN} items={[[2, '2 squadre'], [3, '3 squadre'], [4, '4 squadre']]} />
    <Seg label="Quanti giocatori per squadra?" value={sz} onChange={setSz} items={sizes(n)} />
    <p class="small">{sz ? `Si parte quando ogni squadra ha ${sz} giocatori: ${n * sz} in tutto. Se manca qualcuno potete aggiungere le mascotte.` : 'Ogni squadra può avere un numero diverso di giocatori: conta la media.'}</p>
    <div class="arena" aria-hidden="true">{TEAMS.slice(0, n).map((t, i) => <div key={i} style={{ '--k': t.c, '--i': i }}><span><Masc id={ms[i * 2]} mood="happy" /><Masc id={ms[i * 2 + 1]} mood="laugh" /></span><b>{t.n}</b></div>)}</div>
    <Seg label="Dove leggete le domande?" value={scr} onChange={setScr} items={[[false, 'Su ogni telefono'], [true, 'Su uno schermo grande']]} />
    {scr && <p class="small">Apri il gioco su computer, tablet o TV e crea lì la partita. La domanda si legge solo su quello schermo: sui telefoni restano le risposte e i punteggi.</p>}</div>
    <div class="cta"><Btn k="pri big" icon="play" disabled={busy} onClick={() => openRoom('create', { mode: 'teams', opts: { nteams: n, tsize: sz, screen: scr } })}>Crea la partita</Btn><Btn k="link" onClick={() => go('code')}>Ho già un codice</Btn></div></>;
}
const KT = { solo: 'Che spettacolo fai?', pass: 'Passa il telefono', quick: 'Sfida online', room: 'Crea una stanza', screen: 'Schermo grande' };
const MM = { mix: 'cultura', classic: 'storia', fastest: 'sport', attack: 'gaming', sudden: 'cinema', double: 'musica', steal: 'attualita', mystery: 'scienza', duel: 'sport', teams: 'geografia', flip: 'cibo', fog: 'geografia', risk: 'cinema' };
function Modes({ a, go, back, openRoom, busy }) {
  const ks = Object.keys(MODES).filter(k => !(a.k === 'pass' && MODES[k].noPass) && !(a.k === 'screen' && MODES[k].noScreen));
  return <><Top t={KT[a.k]} back={back} /><div class="modes">{ks.map((k, i) => <button type="button" key={k} disabled={busy} class={k === 'mix' ? 'wide' : ''} style={{ '--k': CATS[MM[k]].c, '--i': i }} onClick={() => { play('tap'); a.k === 'quick' ? openRoom('quick', { mode: k }) : a.k === 'room' || a.k === 'screen' ? openRoom('create', { mode: k, opts: { screen: a.k === 'screen' } }) : go('setup', { mode: k, k: a.k }); }}><span><b>{MODES[k].n}</b><small>{MODES[k].d}</small></span><Masc id={MM[k]} mood={k === 'flip' ? 'shock' : k === 'steal' ? 'laugh' : 'idle'} cls={k === 'flip' ? 'upside' : ''} /></button>)}</div></>;
}
function Setup({ a, p, back, startLocal, busy }) {
  const M = MODES[a.mode], pass = a.k === 'pass', duel = a.mode === 'duel', cap = pass ? (duel ? 2 : 8) : duel ? 1 : 5;
  const [o, setO] = useState({ mode: a.mode, rounds: M.rounds, diff: 0, wheel: !!M.wheel, cats: [], nteams: 2 }), [nb0, setNb] = useState(pass ? 0 : duel ? 1 : 3), [lv, setLv] = useState(1);
  const [ns, setNs] = useState(() => (db.names?.length >= 2 && !duel ? db.names : [{ name: p.name, m: p.av.m }, { name: '', m: CAT_IDS.find(c => c !== p.av.m) }]).slice(0, cap));
  const min = pass ? 0 : M.min - 1, free = pass ? 10 - new Set(ns.map(n => n.m)).size : 9, most = duel ? (pass ? 0 : 1) : Math.min(pass ? 3 : 5, free, M.max - (pass ? ns.length : 1)), nb = Math.max(min, Math.min(nb0, most)), total = (pass ? ns.length : 1) + nb;
  const go1 = () => {
    const pool = shuffle(botNames.filter(b => pass ? !ns.some(n => n.m === b) : b !== p.av.m)), bots = pool.slice(0, nb);
    if (!pass) return startLocal({ mode: a.mode, opts: o, bots, lv });
    const names = ns.map((n, i) => ({ name: cleanName(n.name) || 'Giocatore ' + (i + 1), m: n.m }));
    if (new Set(names.map(n => n.name.toLowerCase())).size < names.length) return toast('Due giocatori hanno lo stesso nome');
    db.names = names; saveDb(); startLocal({ mode: a.mode, opts: o, bots, lv, names: names.map(n => ({ name: n.name, av: { m: n.m, hat: 'none', dance: 'salto', bg: 'giallo' } })) });
  };
  const upd = (i, x) => setNs(ns.map((n, j) => j === i ? { ...n, ...x } : n)), nextM = m => CAT_IDS[(CAT_IDS.indexOf(m) + 1) % 10];
  return <><Top t={M.n} back={back} /><div class="setup"><p class="lead">{M.d}</p>
    {pass && <div class="card names"><h2>Chi gioca?</h2>{ns.map((n, i) => <div key={i}><button type="button" class="swap" aria-label={`Cambia mascotte del giocatore ${i + 1}, ora ${CATS[n.m].m}`} onClick={() => { play('tap'); upd(i, { m: nextM(n.m) }); }}><Ava av={{ m: n.m }} s={50} /></button><input id={'player-' + i} aria-label={'Nome del giocatore ' + (i + 1)} maxLength={14} placeholder={'Giocatore ' + (i + 1)} value={n.name} onInput={e => upd(i, { name: e.currentTarget.value })} />{ns.length > 2 && <button type="button" class="round" aria-label={'Togli giocatore ' + (i + 1)} onClick={() => setNs(ns.filter((_, j) => j !== i))}><Icon n="x" /></button>}</div>)}{ns.length < cap && <Btn icon="plus" onClick={() => setNs([...ns, { name: '', m: CAT_IDS.find(c => !ns.some(n => n.m === c)) || 'sport' }])}>Aggiungi giocatore</Btn>}<p class="small">Ognuno risponde alla stessa domanda col proprio tempo, poi passa il telefono.</p></div>}
    {!(duel && pass) && <Seg label={pass ? 'Mascotte avversarie' : 'Avversari'} value={nb} onChange={setNb} items={Array.from({ length: most - min + 1 }, (_, i) => i + min).map(n => [n, n || (pass ? 'Nessuna' : 'Da solo')])} />}
    {nb > 0 && <Seg label="Bravura delle mascotte" value={lv} onChange={setLv} items={[[0, 'Dilettanti'], [1, 'Brave'], [2, 'Fenomeni']]} />}
    <OptionsForm o={o} set={x => setO({ ...o, ...x })} /></div><div class="cta"><Btn k="pri big" icon="play" disabled={busy || total < M.min} onClick={go1}>Si va in scena</Btn></div></>;
}
function Premi({ p, api, go }) {
  const lv = levelOf(p.xp), gift = p.day.last !== p.day.d;
  return <><Top t="Premi" right={<Purse n={p.coins} />} /><div class="cols"><section class="card"><h2>Livello {lv}</h2><Bar v={p.xp - xpFor(lv)} max={xpFor(lv + 1) - xpFor(lv)} c="#E3263A" /><p class="small">Mancano {fmt(xpFor(lv + 1) - p.xp)} punti esperienza al livello {lv + 1}.</p>
    <div class="gift"><Coin s={44} /><div><b>Regalo del giorno</b><p>{gift ? `${dailyGift(p.day.n)} gettoni ti aspettano.` : `Ritirato. Domani saranno ${dailyGift(p.day.n)}.`}</p></div><Btn k="pri" disabled={!gift} onClick={() => { play('coin'); api('daily'); }}>{gift ? 'Ritira' : 'Fatto'}</Btn></div></section>
    <section class="card"><h2>Missioni di oggi</h2><ul class="miss">{p.day.m.map(m => { const M = MISSIONS[m.id], ok = m.v >= M.goal; return <li key={m.id}><div><b>{M.n}</b><Bar v={m.v} max={M.goal} c="#3CC777" /><small>{Math.min(m.v, M.goal)} su {M.goal}</small></div><Btn k={ok && !m.done ? 'pri' : ''} disabled={!ok || m.done} onClick={() => { play('coin'); api('mission', { id: m.id }); }}>{m.done ? 'Preso' : <><Coin s={18} />{M.r}</>}</Btn></li>; })}</ul></section>
    <section class="card full"><h2>Trofei: {p.badges.length} su {Object.keys(BADGES).length}</h2><ul class="badges">{Object.entries(BADGES).map(([k, b]) => { const got = p.badges.includes(k); return <li key={k} class={got ? 'got' : ''}><i><Icon n={got ? 'trophy' : 'lock'} s={26} /></i><b>{b.n}</b><small>{b.d}</small></li>; })}</ul></section>
    {online && <Btn k="ink big" icon="trophy" onClick={() => go('board')}>Classifiche</Btn>}</div></>;
}
function Camerino({ p, api }) {
  const [pay, setPay] = useState(false), [got, setGot] = useState(null), [t, setT] = useState('m'), [prev, setPrev] = useState(null), av = { ...p.av, ...prev };
  const items = { hat: HATS, dance: DANCES, bg: FONDI }[t], sel = prev && t !== 'm' && prev[t] && !owns(p, t, prev[t]) ? prev[t] : null, it = sel && items[sel];
  useEffect(() => { if (got) { const t = setTimeout(() => setGot(null), 2500); return () => clearTimeout(t); } }, [got]);
  const choose = async id => { play('tap'); setGot(null); if (t === 'm' || owns(p, t, id)) { setPrev(null); await api('save', { av: { [t]: id } }); } else setPrev({ [t]: id }); };
  return <><Top t="Camerino" right={<Purse n={p.coins} />} /><div class="cam"><div class="mirror" style={{ backgroundColor: FONDI[av.bg].c }}><Masc id={av.m} hat={av.hat} mood="happy" dance={av.dance} label /></div>
    <div class="camr"><div class="tabs" role="group" aria-label="Cosa cambiare">{[['m', 'Mascotte'], ['hat', 'Accessori'], ['dance', 'Balletti'], ['bg', 'Sfondi']].map(([k, l]) => <button type="button" key={k} aria-pressed={t === k} onClick={() => { play('tap'); setT(k); setPrev(null); setGot(null); }}>{l}</button>)}</div>
      <div class="items">{(t === 'm' ? CAT_IDS : Object.keys(items)).map(id => { const own = t === 'm' || owns(p, t, id), on = av[t] === id, x = t === 'm' ? { n: CATS[id].m } : items[id]; return <button type="button" key={t + id} aria-pressed={on} class={own ? '' : 'lk'} onClick={() => choose(id)}><span style={t === 'bg' ? { background: x.c } : t === 'm' ? { background: CATS[id].c } : null}>{t !== 'bg' && <Masc id={t === 'm' ? id : av.m} hat={t === 'hat' ? id : t === 'm' ? 'none' : av.hat} dance={t === 'dance' ? id : ''} mood={t === 'dance' ? 'happy' : 'idle'} />}</span><b>{x.n}</b>{!own && <small>{x.lv ? <><Icon n="lock" s={13} />Livello {x.lv}</> : <><Coin s={15} />{x.p}</>}</small>}</button>; })}</div>
      {it && <div class="buy"><p><b>{it.n}</b> {it.lv ? `Si sblocca al livello ${it.lv}.` : p.coins < it.p ? `Ti mancano ${fmt(it.p - p.coins)} gettoni.` : ''}</p>{!it.lv && <Btn k="pri" disabled={p.coins < it.p || pay} onClick={async () => { setPay(true); const r = await api('buy', { kind: t, id: sel }); if (!r.err) { play('coin'); await api('save', { av: { [t]: sel } }); setPrev(null); setGot(it.n); } setPay(false); }}>Compra <Coin s={18} />{it.p}</Btn>}</div>}{!it && got && <div class="buy" role="status"><p><b>{got}</b> è tuo!</p><Icon n="check" /></div>}</div></div></>;
}
function Profilo({ p, go, api }) {
  const s = p.st, [ed, setEd] = useState(false), [n, setN] = useState(p.name), pc = s.tot ? Math.round(s.ok / s.tot * 100) : 0, recs = Object.entries(db.recs).filter(([k]) => MODES[k]), [er, setEr] = useState(null);
  return <><Top t="Profilo" right={<button type="button" class="round" aria-label="Impostazioni" onClick={() => go('set')}><Icon n="gear" /></button>} /><div class="cols">
    <section class="card id"><Ava av={p.av} s={86} mood="happy" /><div><h2>{p.name}</h2><p>Livello {levelOf(p.xp)}{online && p.code ? `, codice amico ${p.code}` : ''}</p><Btn onClick={() => { setN(p.name); setEr(null); setEd(true); }}>Cambia nome</Btn></div></section>
    {online && <section class="card"><Btn k="big" icon="users" onClick={() => go('amici')}>Amici</Btn><Btn k="big" icon="trophy" onClick={() => go('board')}>Classifiche</Btn><p class="small">Per giocare da un altro telefono accedi con il nome {p.name} e la tua password.</p></section>}
    <section class="card"><h2>Statistiche</h2><dl class="stats">{[[s.g, 'partite'], [s.w, 'vittorie'], [pc + '%', 'risposte giuste'], [s.s, 'vittorie di fila'], [s.bs, 'miglior serie di vittorie'], [s.run, 'risposte giuste di fila'], [fmt(s.best), 'miglior punteggio'], [s.quick, 'risposte sotto i 3 secondi']].map(([a, b]) => <div key={b}><dt>{b}</dt><dd>{a}</dd></div>)}</dl></section>
    <section class="card"><h2>Quanto ne sai</h2>{s.tot ? <ul class="know">{CAT_IDS.map(c => { const [a, b] = s.cat[c] || [0, 0]; return <li key={c}><Masc id={c} mood={b && a / b >= .6 ? 'happy' : 'idle'} size={38} still shadow={false} /><div><b>{CATS[c].n}</b><Bar v={a} max={b || 1} c={CATS[c].c} /></div><span>{b ? `${a}/${b}` : '0'}</span></li>; })}</ul> : <p>Gioca la prima partita: qui vedrai in che cosa sei forte.</p>}</section>
    {recs.length > 0 && <section class="card"><h2>Record su questo telefono</h2><dl class="recs">{recs.map(([k, v]) => <div key={k}><dt>{MODES[k].n}</dt><dd>{fmt(v)}</dd></div>)}</dl></section>}
    <Btn k="big" icon="users" onClick={() => go('troupe')}>La compagnia</Btn></div>
    {ed && <Modal title="Nome d'arte" onClose={() => setEd(false)}><form onSubmit={async e => { e.preventDefault(); const r = await call('save', { name: n }); if (r.err) return setEr(r); db.known = db.p.name; saveDb(); api('me'); setEd(false); }}><label for="new-name">Come ti chiami in cartellone</label><input id="new-name" maxLength={14} value={n} onInput={e => { setN(e.currentTarget.value); setEr(null); }} />{er && <p class="err" role="alert">{er.err}</p>}<Ideas list={er?.ideas} pick={x => { setN(x); setEr(null); }} />{online && <p class="small">È anche il nome con cui accedi.</p>}<button class="btn pri big" type="submit" disabled={!cleanName(n)}><span>Salva</span></button></form></Modal>}</>;
}
const Troupe = ({ back }) => { const [m, setM] = useState({}); return <><Top t="La compagnia" back={back} /><div class="troupe">{CAT_IDS.map(c => <button type="button" key={c} style={{ '--k': CATS[c].c }} onClick={() => { const o = ['happy', 'angry', 'laugh', 'sad', 'dance', 'shock', 'giro', 'idle']; const n = o[(o.indexOf(m[c] || 'idle') + 1) % 8]; play(n === 'sad' || n === 'angry' ? 'wrong' : 'tap'); setM({ ...m, [c]: n }); }}><Masc id={c} mood={m[c] || 'idle'} extra={SHOW} /><span><b>{CATS[c].m}</b><i>{CATS[c].n}</i><small>{['happy', 'laugh', 'dance', 'giro'].includes(m[c]) ? `«${CATS[c].win}»` : m[c] === 'sad' || m[c] === 'angry' ? `«${CATS[c].lose}»` : CATS[c].job}</small></span></button>)}</div><p class="hint">Toccale per vedere come reagiscono.</p></>; };
const Regole = ({ back, showFilm }) => <><Top t="Come si gioca" back={back} /><div class="cols rules">
  <section class="card"><h2>Il video</h2><p>Lumina ti presenta il gioco in 26 secondi.</p><Btn k="pri" icon="play" onClick={showFilm}>Rivedi l'intro</Btn></section>
  <section class="card"><h2>In breve</h2><p>Leggi la domanda, tocca una delle quattro risposte prima che si spengano le luci della ribalta. Una facile vale 400 punti, una media 500, una difficile 600: rispondendo subito arrivi a una volta e mezzo.</p><p>Ogni risposta giusta di fila aggiunge 50 punti, fino a 250. Il punteggio non scende mai sotto zero.</p></section>
  <section class="card"><h2>La carta Ribalta</h2><p>Ne hai una a partita. La giochi quando vedi la categoria, prima della domanda: se indovini i punti raddoppiano, se sbagli ne perdi 400.</p></section>
  <section class="card"><h2>Tipi di domanda</h2><dl>{Object.values(ROUNDS).map(r => <div key={r.n}><dt>{r.n}</dt><dd>{r.d} {r.t} secondi.</dd></div>)}</dl></section>
  <section class="card"><h2>Modalità</h2><dl>{Object.values(MODES).map(r => <div key={r.n}><dt>{r.n}</dt><dd>{r.d}</dd></div>)}</dl></section>
  <section class="card"><h2>Ruota degli imprevisti</h2><p>Gira ogni quattro domande in Gran Varietà e nella Battaglia a squadre.</p><dl>{Object.values(WHEEL).map(r => <div key={r.n}><dt>{r.n}</dt><dd>{r.d}</dd></div>)}</dl></section></div></>;
const Tog = ({ k, l, d, re }) => <label class="tog"><span><b>{l}</b><small>{d}</small></span><input id={'set-' + k} type="checkbox" role="switch" checked={!!db.set[k]} onChange={e => { db.set[k] = e.currentTarget.checked; if (k !== 'calm') audio[k] = db.set[k]; saveDb(); re(); play('tap'); }} /></label>;
function Settings({ back, re, api, p, tab, showFilm }) {
  const [del, setDel] = useState(false), fine = () => { wipe(); Object.assign(audio, { sfx: true, music: true }); setDel(false); tab('home'); };
  return <><Top t="Impostazioni" back={back} /><div class="cols"><section class="card"><Tog re={re} k="sfx" l="Effetti sonori" d="Campanelli, rullanti e vibrazione" /><Tog re={re} k="music" l="Musica" d="Giro di basso durante le domande" /><Tog re={re} k="calm" l="Meno movimento" d="Riduce le animazioni" /><Btn icon="play" onClick={showFilm}>Rivedi l'intro</Btn></section>
    <section class="card"><h2>I tuoi dati</h2><p>{online ? 'Nome, password cifrata e progressi sono salvati sul server del gioco. Non chiediamo e-mail né altri dati personali.' : 'Profilo e progressi sono salvati solo in questo browser: se cancelli i dati del browser si perdono.'}</p>{online && <Btn onClick={async () => { const n = p.name; await call('logout'); fine(); db.known = n; saveDb(); re(); }}>Esci dall'account</Btn>}<Btn onClick={() => setDel(true)}>Cancella tutto e ricomincia</Btn></section>
    {!online && <section class="card"><h2>Partite online</h2><p>Questa versione gira in una pagina che non può collegarsi a un server. Qui giochi da solo, contro le mascotte o passandovi il telefono.</p></section>}</div>
    {del && <Modal title="Cancello tutto?" onClose={() => setDel(false)}><p>Perdi livello, gettoni, trofei e statistiche. Non si può annullare.</p><div class="row"><Btn onClick={() => setDel(false)}>No, tengo tutto</Btn><Btn k="pri" onClick={async () => { if (online) { const r = await api('delete'); if (r.err) return; } fine(); }}>Sì, cancella</Btn></div></Modal>}</>;
}
// ---- Solo versione online ----
function Code({ back, openRoom, busy }) { const [c, setC] = useState(''); return <><Top t="Entra in una stanza" back={back} /><form class="card codef" onSubmit={e => { e.preventDefault(); openRoom('join', { code: c }); }}><label for="room-code">Codice della stanza</label><input id="room-code" value={c} maxLength={12} autocapitalize="characters" autocomplete="off" spellcheck={false} onInput={e => setC(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))} placeholder="ABCD" /><button class="btn pri big" type="submit" disabled={busy || c.length < 4}><span>Entra</span></button></form></>; }
function Boards({ back, p }) {
  const [s, setS] = useState('week'), [r, setR] = useState(null);
  useEffect(() => { let on = true; setR(null); call('board', { scope: s }).then(x => on && setR(x)); return () => { on = false; }; }, [s]);
  return <><Top t="Classifiche" back={back} /><div class="cols"><section class="card full"><Seg label="Mostra" value={s} onChange={setS} items={[['week', 'Settimana'], ['all', 'Sempre'], ['friends', 'Amici']]} /><p class="small">Contano solo i punti fatti contro altre persone.</p>{!r ? <p>Carico…</p> : r.err ? <p>{r.err}</p> : r.rows.length ? <ol class="board big">{r.rows.map(x => <li key={x.id} class={x.me ? 'me' : ''}><b class="pos">{x.r}</b><Ava av={x.av} s={40} /><span class="nm">{x.name}</span><b class="pt">{fmt(x.pts)}</b></li>)}</ol> : <p>Ancora nessuno in classifica. Gioca una sfida online e sarai il primo.</p>}</section></div></>;
}
function Friends({ back, p, api, share }) {
  const [r, setR] = useState(null), [c, setC] = useState(''), load = () => call('friends').then(setR); useEffect(() => { load(); }, []);
  return <><Top t="Amici" back={back} /><div class="cols"><section class="card"><h2>Il tuo codice: {p.code}</h2><Btn icon="share" onClick={() => share(`Aggiungimi su Ribalta! Il mio codice amico è ${p.code}`)}>Condividi il codice</Btn><form onSubmit={async e => { e.preventDefault(); const x = await api('fadd', { code: c }); if (!x.err) { toast(x.msg); setC(''); load(); } }}><label for="friend-code">Codice di un amico</label><input id="friend-code" maxLength={6} value={c} autocomplete="off" onInput={e => setC(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /><button class="btn pri" type="submit" disabled={c.length < 6}><span>Manda richiesta</span></button></form></section>
    <section class="card">{!r ? <p>Carico…</p> : r.err ? <><p>{r.err}</p><Btn onClick={load}>Riprova</Btn></> : <>{r.asks.length > 0 && <><h2>Richieste</h2><ul class="fr">{r.asks.map(f => <li key={f.id}><Ava av={f.av} /><b>{f.name}</b><Btn k="pri" onClick={async () => { await api('fok', { id: f.id, yes: true }); load(); }}>Accetta</Btn><button type="button" class="round" aria-label={'Rifiuta ' + f.name} onClick={async () => { await api('fok', { id: f.id, yes: false }); load(); }}><Icon n="x" /></button></li>)}</ul></>}<h2>I tuoi amici</h2>{r.friends.length ? <ul class="fr">{r.friends.map(f => <li key={f.id}><Ava av={f.av} /><b>{f.name}</b><small>Livello {f.lv}</small><button type="button" class="round" aria-label={'Togli ' + f.name} onClick={async () => { await api('fok', { id: f.id, yes: false }); load(); }}><Icon n="x" /></button></li>)}</ul> : <p>Nessuno, per ora. Scambiatevi il codice.</p>}</>}</section></div></>;
}
// Se qualcosa si rompe davvero, mai uno schermo bianco: si riparte da un pulsante
class Net extends Component {
  constructor() { super(); this.state = { e: null }; }
  componentDidCatch(e) { console.error(e); LocalRoom.cur?.close(); db.game = null; saveDb(); this.setState({ e }); }
  render() { return this.state.e ? <main class="game"><section class="mid"><Masc id="geografia" mood="shock" size={170} /><h1>È caduto il sipario</h1><p class="lead">Qualcosa si è rotto, i tuoi progressi sono salvi.</p><Btn k="pri" onClick={() => this.setState({ e: null })}>Torna alla home</Btn></section></main> : this.props.children; }
}
document.documentElement.classList.toggle('calm', !!db.set.calm); // prima di disegnare: chi vuole meno movimento non vede l'entrata
render(<Net><App /></Net>, (document.getElementById('app').textContent = '', document.getElementById('app')));
