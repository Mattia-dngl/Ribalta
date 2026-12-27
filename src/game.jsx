import { useEffect, useRef, useState } from 'preact/hooks';
import { CATS, ROUNDS, MODES, WHEEL, WHEEL_IDS, RIB_OK, TEAMS, BADGES, MISSIONS, EMOTES, CAT_IDS } from './meta.js';
import { Masc, warm, Icon, Shape, Coin } from './mascots.jsx';
import { topModal, Btn, Ava, Lights, Modal, Confetti, Count, lastSeen, forget, remember, fmt, toast, Bar } from './ui.jsx';
import { play, buzz, music } from './sound.js';
import { Lobby } from './lobby.jsx';
import { ScreenFilm, Watch } from './film.jsx';

export function Game({ room, exit, share }) {
  const [, f] = useState(0), [ask, setAsk] = useState(false);
  useEffect(() => room.on(() => f(x => x + 1)), [room]);
  const v = room.v, m = room.m, tv = v.screen && !m, me = v.players.find(p => p.id === room.me);
  const key = v.phase + v.i + v.no, paused = !!room.paused;
  // Un doppio tocco non deve rispondere alla schermata che arriva subito dopo
  const gk = key + (v.hold ? room.turn?.id + room.turn?.st : ''), fresh = useRef({}); if (fresh.current.k !== gk) fresh.current = { k: gk, t: performance.now() };
  const guard = e => { if (v.phase !== 'lobby' && performance.now() - fresh.current.t < 420 && e.target.closest('section')) { e.stopPropagation(); e.preventDefault(); } };
  useEffect(() => {
    const p = v.phase, r = v.last?.res?.[room.me];
    if (p === 'intro') play('whoosh'); if (p === 'wheel') play('wheel'); if (p === 'podium') play('fan');
    if (p === 'reveal') { if (tv || v.hold) play('drum'); else { play(r?.ok ? 'right' : 'wrong'); buzz(r?.ok ? 40 : [60, 50, 60]); } }
  }, [key]);
  useEffect(() => { const p = v.phase; music(!paused && (p === 'question' || p === 'attack' || (p === 'intro' && v.i > 0)), p === 'attack' || v.type === 'lightning'); }, [key, paused]);
  useEffect(() => () => { music(false); forget(); }, []); useEffect(() => { if (v.phase === 'lobby') forget(); }, [v.phase]);
  useEffect(() => { const k = e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || topModal() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; const i = '1234'.indexOf(e.key); if (i >= 0 && e.key) document.querySelectorAll('.ans button')[i]?.click(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const cat = v.phase === 'attack' ? m?.atk?.cat : v.q?.cat;
  const bg = v.phase === 'lobby' ? '#FFCB1F' : v.phase === 'wheel' ? '#4C9BFF' : v.phase === 'podium' ? '#E3263A' : CATS[cat]?.c || '#FFCB1F';
  const quit = () => v.phase === 'podium' || v.phase === 'lobby' ? exit() : (room.local && room.pause(true), setAsk(true));
  Game.back = quit;
  const sc = me && (v.phase === 'wheel' && room.now() - v.at < 3450 ? me.score - (v.wh.d[me.id] || 0) : me.score), alone = v.players.filter(p => !p.bot && !p.left).length === 1;
  let body;
  if (room.gone && v.phase !== 'podium') body = <Blank t={room.gone} exit={exit} />;
  else if (v.phase === 'lobby' && v.video && v.screen) body = tv ? <ScreenFilm key="film" room={room} /> : <Watch me={me} />;
  else if (v.phase === 'lobby') body = <Lobby room={room} share={share} />;
  else if (v.phase === 'intro') body = <Intro key={key} room={room} me={me} tv={tv} />;
  else if (v.phase === 'question') body = v.hold && room.turn?.st === 'hand' ? <Hand key={key + room.turn.id} room={room} me={me} /> : <Question key={key + room.me} room={room} me={me} tv={tv} />;
  else if (v.phase === 'reveal') body = <Reveal key={key} room={room} me={me} tv={tv} alone={alone} />;
  else if (v.phase === 'wheel') body = <Wheel key={key} room={room} stopped={() => f(x => x + 1)} />;
  else if (v.phase === 'attack') body = <Attack key={key} room={room} me={me} tv={tv} />;
  else body = <Podium key={key} room={room} me={me} tv={tv} exit={exit} share={share} />;
  return <main onClickCapture={guard} class={'game ph-' + v.phase + (tv ? ' tv' : '') + (paused ? ' paused' : '')} style={{ '--c': bg }}>
    <header class="gtop">
      <button type="button" class="round" aria-label={v.phase === 'podium' || v.phase === 'lobby' ? 'Esci' : 'Pausa o esci'} onClick={quit}><Icon n={v.phase === 'lobby' || v.phase === 'podium' ? 'back' : room.local ? 'pause' : 'x'} /></button>
      <div class="gmid">{v.phase === 'lobby' || v.phase === 'podium' ? <b>{MODES[v.mode].n}</b> : v.type === 'attack' ? <b>Contro il tempo</b> : <><b>{v.mode === 'sudden' ? `Domanda ${v.i + 1}` : `${v.i + 1} di ${v.rounds}`}</b>{v.phase !== 'intro' && v.phase !== 'wheel' && <span>{ROUNDS[v.type].n}</span>}</>}</div>
      {me && v.phase !== 'lobby' && v.phase !== 'podium' && (!v.hold || v.phase === 'question') ? <span class="score" aria-label={'Punti ' + sc}><Count k={'s' + me.id} v={sc} /></span> : <span class="round ghost" />}
    </header>
    {room.lost && <p class="lost" role="status"><Icon n="wifi" s={16} />Connessione persa, sto riprovando…</p>}
    {body}
    {!room.local && !room.gone && m && v.phase !== 'lobby' && ['reveal', 'podium', 'wheel'].includes(v.phase) && <Emotes room={room} me={me} />}
    {!room.local && <Flying v={v} />}
    {ask && <Modal title={room.local ? 'In pausa' : 'Lasci il palco?'} onClose={() => { setAsk(false); room.pause?.(false); }}>
      <p>{room.local ? 'La partita ti aspetta. Se esci adesso la perdi.' : `${alone ? 'La partita finisce qui.' : `Gli altri continueranno senza di te. Puoi rientrare con il codice ${v.code}.`}`}</p>
      <div class="row"><Btn k="pri" icon="play" onClick={() => { setAsk(false); room.pause?.(false); }}>Continua</Btn>{!room.local && v.host === room.id && !v.pub && <Btn k="ink" onClick={async () => { const r = await room.act({ t: 'end' }); if (r.err) return toast(r.err); setAsk(false); }}>{alone ? 'Termina la partita' : 'Termina la partita per tutti'}</Btn>}<Btn onClick={exit}>{!room.local && !alone ? 'Esci solo tu' : 'Esci'}</Btn></div></Modal>}
    {room.paused && !ask ? <Modal title="In pausa" onClose={() => room.pause(false)}><p>Hai cambiato schermata: ho fermato il tempo.</p><div class="row"><Btn k="pri" icon="play" onClick={() => room.pause(false)}>Riprendi</Btn></div></Modal> : null}
  </main>;
}
const LOOK = ['talk'], JOY = ['happy', 'dance', 'giro'], bad = q => q.d === 1 ? 'angry' : 'sad'; // il pubblico in attesa, e tre modi di festeggiare
const Blank = ({ t, exit }) => <section class="mid"><Masc id="geografia" mood="sad" size={170} /><h1>{t}</h1><Btn k="pri" onClick={exit}>Torna alla home</Btn></section>;
const Emotes = ({ room, me }) => <div class="emo" role="group" aria-label="Reazioni">{EMOTES.map(e => <button type="button" key={e} aria-label={{ happy: 'Contento', laugh: 'Risata', angry: 'Arrabbiato', sad: 'Triste', shock: 'Sorpreso' }[e]} onClick={() => { play('tap'); room.act({ t: 'emote', e }); }}><Masc id={me?.av.m} mood={e} shadow={false} /></button>)}</div>;
function Flying({ v }) {
  const seen = useRef({}), [fl, set] = useState([]);
  useEffect(() => { for (const id in v.emo) { const x = v.emo[id]; if (seen.current[id] !== x.at) { const first = !(id in seen.current) && v.now - x.at > 3000; seen.current[id] = x.at; if (!first) { const k = id + x.at, p = v.players.find(q => q.id === id); if (p) { set(a => [...a.slice(-7), { k, p, e: x.e, l: 8 + (x.at % 70) }]); setTimeout(() => set(a => a.filter(q => q.k !== k)), 2400); } } } } }, [v]);
  return <div class="fly" aria-hidden="true">{fl.map(x => <div key={x.k} style={{ left: x.l + '%' }}><Masc id={x.p.av.m} hat={x.p.av.hat} mood={x.e} size={70} shadow={false} /><b>{x.p.name}</b></div>)}</div>;
}
const heads = (n, tot) => `${n} di ${tot} ${n === 1 ? 'ha' : 'hanno'} risposto`;
const Mods = ({ v, me }) => <>{v.mode === 'duel' && v.i >= v.setR && <span class="chip red">Spareggio</span>}{v.mode === 'teams' && me && <span class="chip" style={{ background: TEAMS[me.team].c, boxShadow: '0 0 0 3px #fff' }}>Giochi con: {TEAMS[me.team].n}</span>}{v.mods?.mult === 2 && <span class="chip">Vale doppio</span>}{v.mods?.turbo && <span class="chip">Turbo: metà tempo</span>}{v.mods?.shield && <span class="chip">Scudo: nessuno perde punti</span>}{v.mods?.last3 && <span class="chip">{v.mods.last3.includes(me?.id) ? 'Per te vale triplo' : 'Triplo per chi è ultimo'}</span>}</>;

function Choices({ room, me }) {
  const v = room.v, m = room.m, [bet, setBet] = useState(m?.bet ?? null), [tgt, setTgt] = useState(null), [rib, setRib] = useState(false);
  if (!m || !me?.alive) return null;
  if (v.type === 'risk') { const b = bet ?? .25, amt = x => Math.max(200, Math.round(me.score * x / 10) * 10), opt = [[.1, 'Prudente'], [.25, 'Deciso'], [.5, 'Temerario'], ...(v.mode === 'risk' ? [[1, 'Tutto']] : [])].filter(([x], i, a) => a.findIndex(y => amt(y[0]) === amt(x)) === i); return <div class="choose"><p>Quanto punti? Hai {fmt(me.score)} punti.</p><div class="bets">{opt.map(([x, l]) => <button type="button" key={x} aria-pressed={amt(b) === amt(x)} onClick={() => { play('coin'); setBet(x); room.act({ t: 'bet', v: x }); }}><b>{fmt(amt(x))}</b><span>{l}</span></button>)}</div></div>; }
  if (v.type === 'steal') { const o = v.players.filter(p => p.id !== me.id && !p.left && (v.mode !== 'teams' || p.team !== me.team)).sort((a, b) => b.score - a.score), t = tgt || m.tgt; return <div class="choose"><p>A chi soffi i punti?</p><div class="tgts">{o.map(p => <button type="button" key={p.id} aria-pressed={t === p.id} onClick={() => { play('tap'); setTgt(p.id); room.act({ t: 'target', id: p.id }); }}><Ava av={p.av} s={46} /><b>{p.name}</b><span>{fmt(p.score)}</span></button>)}</div></div>; }
  if (!RIB_OK.includes(v.type)) return null;
  if (rib || v.ribs?.includes(me.id)) return <p class="ribon"><Icon n="flip" />Ribalta giocata: doppio se indovini, meno 400 se sbagli.</p>;
  if (!me.rib) return null;
  return <div class="choose"><button type="button" class="ribc" onClick={async () => { play('rib'); buzz(30); setRib(true); const r = await room.act({ t: 'rib' }); if (r.err) { setRib(false); toast(r.err); } }}><Icon n="flip" s={30} /><span><b>Gioca la carta Ribalta</b>Punti doppi se indovini, meno 400 se sbagli. Una volta a partita.</span></button></div>;
}
function Intro({ room, me, tv }) {
  const v = room.v, fin = v.q?.cat || me?.av.m || 'cultura', R = ROUNDS[v.type];
  // Le mascotte sfilano veloci e si fermano sulla categoria della domanda
  const calm = document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion:reduce)').matches, N = 9, off = CAT_IDS.indexOf(fin);
  const [k, setK] = useState(() => calm || !v.q || room.now() - v.at > 1200 ? N : 0), [fresh] = useState(k < N), on = k >= N, cat = on ? fin : CAT_IDS[(off + 10 - N % 10 + k) % 10], c = v.q && CATS[cat];
  useEffect(() => warm(fin, ['enter', 'point', 'idle']), []);
  useEffect(() => { if (on || room.paused) return; const t = setTimeout(() => { setK(k + 1); if (k + 1 === N) play('lock'); }, 60 + k * 14); return () => clearTimeout(t); }, [k, !!room.paused]);
  return <section class={'mid intro' + (on ? ' on' : '')}><div class="spot rays" style={{ '--k': c?.c }}><Masc key={cat + on} id={cat} mood={on ? 'point' : 'shock'} enter={on && fresh} still={!on} cls={on ? '' : 'roll1'} /></div>
    <h1>{R.n}</h1><p class="lead">{R.d}</p>
    <div class="chips">{c && <span class="chip ink cat"><Masc id={cat} size={24} still shadow={false} />{c.n}</span>}{v.q && <span class="chip">{['', 'Facile', 'Media', 'Difficile'][v.q.d]}</span>}<Mods v={v} me={me} /></div>
    {!v.hold && !tv && <Choices room={room} me={me} />}
    {me && !me.alive && <p class="chip">Sei fuori: guarda come va a finire</p>}</section>;
}
function Hand({ room, me }) {
  const v = room.v, n = room.humans.length;
  return <section class="mid hand"><div class="spot"><Masc id={me.av.m} hat={me.av.hat} mood="point" enter /></div><h1>{me.name}, tocca a te</h1><p class="lead">{n > 1 ? 'Prendi il telefono e non far sbirciare gli altri.' : ''}</p>
    <div class="chips"><span class="chip ink cat"><Masc id={v.q.cat} size={24} still shadow={false} />{CATS[v.q.cat].n}</span><span class="chip">{ROUNDS[v.type].n}</span><Mods v={v} me={me} /></div>
    <Choices room={room} me={me} /><Btn k="pri big" icon="play" onClick={() => room.ready()}>Sono pronto</Btn></section>;
}
const Opts = ({ q, pick, onPick, right, wrongPick, flip, remote, by }) => <div class={'ans' + (remote ? ' remote' : '')}>{q.o.map((o, i) => <button type="button" key={i} disabled={!onPick} class={`a${i} ${pick === i ? 'mine' : ''} ${right === i ? (flip ? 'ko' : 'ok') : right !== undefined ? (wrongPick === i ? (flip ? 'ok' : 'ko') : 'dim') : pick !== undefined && pick !== null && pick !== i ? 'dim' : ''}`} style={{ '--i': i }} onClick={() => onPick?.(i)}>{by?.[i]?.length > 0 && <span class="mates" aria-label={by[i].map(p => p.name).join(', ')}>{by[i].slice(0, 5).map(p => <Ava key={p.id} av={p.av} s={28} />)}</span>}<i><Shape i={i} s={remote ? 44 : 22} /></i><span>{o}{flip && right === i && <small>Era quella da evitare</small>}{right !== undefined && !flip && right === i && <em class="sr">, risposta giusta</em>}{right !== undefined && wrongPick === i && <em class="sr">, la tua scelta</em>}</span>{right === i && <Icon n={flip ? 'x' : 'check'} />}{right !== undefined && wrongPick === i && right !== i && <Icon n={flip ? 'check' : 'x'} />}</button>)}</div>;
/** Punteggi in breve sul telefono mentre la domanda è sullo schermo grande: le squadre, oppure i primi tre e te. */
function Mini({ v, me }) {
  const by = Object.fromEntries(v.players.map(p => [p.id, p])), rk = v.rank.filter(x => by[x.id]), i = rk.findIndex(x => x.id === me?.id);
  const it = v.teams ? v.teams.map(t => ({ k: t.t, r: v.teams.filter(x => x.score > t.score).length + 1, n: TEAMS[t.t].n, s: t.score, c: TEAMS[t.t].c, me: t.t === me?.team })) : (i > 2 ? [...rk.slice(0, 3), rk[i]] : rk.slice(0, 3)).map(x => ({ k: x.id, r: x.r, n: by[x.id].name, s: by[x.id].score, me: x.id === me?.id }));
  return <ol class="mini" aria-label="Punteggi">{it.map(x => <li key={x.k} class={x.me ? 'me' : ''} style={x.c ? { '--k': x.c } : null}><span>{it.length < 4 && x.r + '° '}{x.n}</span><b>{fmt(x.s)}</b></li>)}</ol>;
}
function Question({ room, me, tv }) {
  const v = room.v, q = v.q, [sel, setSel] = useState(room.m?.c), [out, setOut] = useState(null);
  const c = room.m?.c ?? sel, canAns = !tv && me && me.alive, done = c !== undefined || out;
  useEffect(() => warm(q.cat, ['idle', JOY[v.i % 3], bad(q)]), []);
  const ans = async i => { if (done) return; setSel(i); play('lock'); buzz(20); const r = await room.act({ t: 'answer', c: i, i: v.i }); if (r?.err !== undefined) { setSel(undefined); if (r.err && !r.net) setOut(r.err); else toast(r.err); } };
  const inn = v.players.filter(p => !p.left && p.alive).sort((a, b) => v.mode === 'teams' ? a.team - b.team : 0), remote = v.screen && !tv, mt = room.m?.mates, by = mt && [0, 1, 2, 3].map(i => v.players.filter(p => mt[p.id] === i));
  return <section class={'ques' + (remote ? ' pad' : '')}>
    {remote ? <div class="look"><Masc id={q.cat} mood={done ? 'shock' : 'idle'} extra={LOOK} /><div><b>{v.type === 'flip' ? 'Scegli una risposta sbagliata' : 'La domanda è sullo schermo grande'}</b><span>{CATS[q.cat].n}</span></div></div> :
    <div class={'card q' + (v.type === 'flip' ? ' flipq' : '')}>{v.type === 'flip' && <strong class="warn"><Icon n="flip" s={18} />Scegli una risposta sbagliata</strong>}<h1 class={q.q.length > 85 ? 'long' : ''} aria-live={v.type === 'fog' ? 'off' : 'polite'}>{q.q}{q.more && <i class="fog">…</i>}</h1>
      <span class="qcat">{CATS[q.cat].n}</span><div class="peek"><Masc id={q.cat} mood={done ? 'shock' : 'idle'} extra={LOOK} shadow={false} /></div></div>}
    <Opts q={q} pick={c ?? undefined} onPick={canAns && !done ? ans : null} remote={remote} by={by} />
    {remote && <Mini v={v} me={me} />}
    <p class="wait" aria-live="polite">{!canAns ? tv ? heads(v.in.length, inn.length) : 'Sei fuori: tifa per qualcuno' : out ? out : done && !v.hold && inn.length > 1 ? `Risposta chiusa. ${heads(v.in.length, inn.length)}` : v.type === 'fog' && !done ? 'Prima rispondi, più vale' : ' '}</p>
    {inn.length > 1 && !v.hold && <div class="who">{inn.map(p => <span key={p.id} class={v.in.includes(p.id) ? 'in' : ''} title={p.name} style={v.mode === 'teams' ? { '--t': TEAMS[p.team].c } : null}><Ava av={p.av} s={tv ? 54 : 34} />{v.in.includes(p.id) && <Icon n="check" s={14} />}</span>)}</div>}
    <Lights room={room} /></section>;
}
function Board({ v, meId, res, max = 5 }) {
  const by = Object.fromEntries(v.players.map(p => [p.id, p])), top = Math.max(1, ...v.players.map(p => p.score));
  let r = v.rank.filter(x => by[x.id]); if (r.length > max) { const i = r.findIndex(x => x.id === meId); r = i < max ? r.slice(0, max) : [...r.slice(0, max - 1), r[i]]; }
  return <ol class="board">{r.map(x => { const p = by[x.id], g = res?.[p.id]; return <li key={p.id} class={p.id === meId ? 'me' : ''}><b class="pos">{x.r}</b><Ava av={p.av} s={36} off={!p.alive || p.away} live mood={g ? g.ok ? 'happy' : 'sad' : 'idle'} /><span class="nm">{v.mode === 'teams' && <i class="dot" style={{ background: TEAMS[p.team].c }} />}{p.name}</span><Fill k={'b' + p.id} v={p.score / top} />{g && g.pts !== 0 && <em class={g.pts > 0 ? 'up' : 'dn'}>{g.pts > 0 ? '+' : '−'}{fmt(Math.abs(g.pts))}</em>}<b class="pt"><Count k={'p' + p.id} v={p.score} /></b></li>; })}</ol>;
}
/** Barra che riparte dalla lunghezza vista l'ultima volta. */
function Fill({ k, v, children, cls = 'fill' }) { const [w, set] = useState(() => lastSeen('n' + k, 0)); useEffect(() => { const t = setTimeout(() => set(v), 60); Fill.put(k, v); return () => clearTimeout(t); }, [v]); return <i class={cls} style={{ width: w * 100 + '%' }}>{children}</i>; }
Fill.put = (k, v) => remember('n' + k, v);
/** Corsa delle squadre: ogni squadra è tirata dalla mascotte del suo giocatore migliore. */
function Race({ v, res }) {
  const top = Math.max(1, ...v.teams.map(t => t.score)), pos = [...v.teams].sort((a, b) => a.t - b.t);
  return <ol class="race">{pos.map(t => { const ps = v.players.filter(p => p.team === t.t && !p.left).sort((a, b) => b.score - a.score), ok = ps.filter(p => res?.[p.id]?.ok).length, r = v.teams.filter(x => x.score > t.score).length + 1; return <li key={t.t} style={{ '--k': TEAMS[t.t].c }}><div><b>{r}° {TEAMS[t.t].n}</b><span>{res ? `${ok} su ${ps.length} giuste` : ''}</span><b class="pt"><Count k={'t' + t.t} v={t.score} /></b></div><p><Fill k={'t' + t.t} v={t.score / top} cls="run">{ps[0] && <Masc id={ps[0].av.m} hat={ps[0].av.hat} mood={!res ? 'happy' : ok ? 'happy' : 'sad'} />}</Fill></p></li>; })}</ol>;
}
function Reveal({ room, me, tv, alone }) {
  const v = room.v, q = v.q, L = v.last, r = L.res[room.me], c = CATS[q.cat], many = v.players.filter(p => !p.left).length > 1, group = tv || v.hold;
  const anyOk = Object.values(L.res).some(x => x.ok), good = group ? anyOk : r?.ok, moodBad = bad(q);
  return <section class={'rev ' + (good ? 'good' : 'bad') + (v.teams ? ' tm' : '')}>
    <div class="react"><Masc id={q.cat} mood={good ? JOY[v.i % 3] : moodBad} /><div class="say"><h1>{good ? c.win : c.lose}</h1>{!group && r && !r.out && <span>{r.pts > 0 ? '+' : r.pts < 0 ? '−' : ''}{fmt(Math.abs(r.pts))} punti</span>}{!group && r?.tags.map(t => <small key={t}>{t}</small>)}{v.type === 'mystery' && <small>Valeva {fmt(L.mv)} punti</small>}{!group && r && !r.out && r.c === null && <small>Nessuna risposta</small>}</div></div>
    {!(v.screen && !tv) && <div class="card q sm"><h2>{q.q}</h2></div>}
    <Opts q={q} right={q.a} wrongPick={r && !group ? r.c : undefined} flip={v.type === 'flip'} />
    {v.teams && <Race v={v} res={L.res} />}
    {many && !(tv && v.teams) && <Board v={v} meId={v.hold ? null : room.me} res={L.res} max={tv ? 8 : v.hold ? 6 : 5} />}
    <div class="foot">{(room.local || (alone && !tv)) && <Btn k="pri" onClick={() => room.act({ t: 'skip' })}>{v.i + 1 < v.rounds ? 'Avanti' : v.mode === 'duel' && v.rank.length === 2 && v.rank[1].r === 1 && v.i + 1 < v.setR + 3 ? 'Allo spareggio' : 'Alla classifica'}</Btn>}</div></section>;
}
function Wheel({ room, stopped }) {
  const v = room.v, W = WHEEL[v.wh.ev], k = WHEEL_IDS.indexOf(v.wh.ev), [st, set] = useState(0), n = WHEEL_IDS.length;
  useEffect(() => { if (room.paused) return; const el = room.now() - v.at; if (el > 3400) { set(2); return; } const a = setTimeout(() => set(1), 40), b = setTimeout(() => { set(2); play('drum'); stopped(); }, 3500 - el); return () => { clearTimeout(a); clearTimeout(b); }; }, [!!room.paused]);
  const seg = 360 / n, by = Object.fromEntries(v.players.map(p => [p.id, p])), dl = Object.entries(v.wh.d);
  const pt = a => [100 + 92 * Math.sin(a * Math.PI / 180), 100 - 92 * Math.cos(a * Math.PI / 180)];
  const ic = { x2: 'x2', rimonta: 'x3', tassa: '−10%', ribaltone: '¼', scudo: '0', turbo: 'x1,5', pioggia: '+300', bonus: '800' };
  return <section class="mid wheel"><h1>{st < 2 ? 'Ruota degli imprevisti' : W.n}</h1>
    <div class="disc"><svg viewBox="0 0 200 200" style={{ transform: `rotate(${st ? 1440 - k * seg : 0}deg)` }} aria-hidden="true"><circle cx="100" cy="100" r="98" fill="#17122B" />{WHEEL_IDS.map((w, i) => { const a = pt(i * seg - seg / 2), b = pt(i * seg + seg / 2); return <g key={w}><path d={`M100 100L${a}A92 92 0 0 1 ${b}z`} fill={WHEEL[w].c} stroke="#17122B" stroke-width="2.500" /><text transform={`rotate(${i * seg} 100 100)`} x="100" y="37" text-anchor="middle" font-size="16" fill={w === 'ribaltone' ? '#fff' : '#17122B'}>{ic[w]}</text></g>; })}<circle cx="100" cy="100" r="17" fill="#FFF6E0" stroke="#17122B" stroke-width="4" /></svg><i class="pin" /></div>
    <p class="lead" aria-live="polite">{st < 2 ? 'Vediamo chi ride stavolta…' : W.d}</p>
    {st === 2 && dl.length > 0 && <div class="chips">{dl.filter(([id, n]) => by[id] && n).map(([id, n]) => <span key={id} class="chip">{by[id].name} {n > 0 ? '+' : '−'}{fmt(Math.abs(n))}</span>)}</div>}</section>;
}
function Attack({ room, me, tv }) {
  const v = room.v, a = room.m?.atk, [busy, setBusy] = useState(-1), [fx, setFx] = useState(null), [, up] = useState(0), left = a ? (a.lock || 0) - room.now() : 0;
  useEffect(() => { if (left > 0) { const t = setTimeout(() => up(x => x + 1), left + 20); return () => clearTimeout(t); } }, [a?.i, a?.lock, room.paused]);
  const go = async c => {
    if (busy === a.i) return; setBusy(a.i); const r = await room.act({ t: 'atk', c, i: a.i });
    if (r.r) { play(r.r.ok ? 'right' : 'wrong'); buzz(r.r.ok ? 20 : 60); setFx({ ...r.r, k: a.i, o: a.o[r.r.a] }); } else { setBusy(-1); toast(r.err); }
  };
  if (tv || !a || a.end) return <section class="ques"><h1 class="center">{a?.end ? 'Domande finite, sei un fenomeno!' : 'Tutti contro il tempo!'}</h1><Board v={v} meId={room.me} max={10} /><Lights room={room} n={15} /></section>;
  const n = v.rank.length, pos = v.rank.find(x => x.id === room.me)?.r, off = busy === a.i || left > 0;
  return <section class="ques">
    <div class="fx" aria-live="polite">{fx && <span key={fx.k} class={fx.ok ? 'ok' : 'ko'}>{fx.ok ? `Giusto! +${fx.pts}` : `Era: ${fx.o}`}</span>}{a.combo > 1 && <span class="chip ink">Serie {a.combo}</span>}</div>
    <div class="card q" key={a.i}><h1 class={a.q.length > 85 ? 'long' : ''}>{a.q}</h1><div class="peek"><Masc id={a.cat} mood={fx ? fx.ok ? 'happy' : 'sad' : 'idle'} shadow={false} /></div></div>
    <div class={left > 0 && fx && !fx.ok ? 'locked' : ''}><Opts key={'o' + a.i} q={a} onPick={off ? null : go} /></div>
    <p class="wait">{n > 1 ? `Sei ${pos}° su ${n}` : ' '}</p>
    <Lights room={room} n={15} /></section>;
}
function Podium({ room, me, tv, exit, share }) {
  const v = room.v, aw = room.m?.aw, by = Object.fromEntries(v.players.map(p => [p.id, p])), rk = v.rank.filter(x => by[x.id]), solo = rk.length < 2, w = by[rk[0]?.id] || me, A = me || w || { score: 0, ok: 0, tot: 0, av: { m: 'cultura' } }, /* lo schermo grande non ha un giocatore suo */ host = v.host === room.id && !room.gone;
  const myR = rk.find(x => x.id === room.me)?.r, T0 = v.teams?.[0], tied = rk.filter(x => x.r === 1).length > 1;
  const tt = T0 && v.teams[1]?.score === T0.score, title = v.teams ? tt ? 'Parità tra squadre!' : !v.hold && myR && T0.t === me?.team ? `Avete vinto! ${TEAMS[T0.t].n}` : `Vince: ${TEAMS[T0.t].n}` : solo ? (tv && w ? w.name + ': ' : '') + `${fmt(A.score)} punti` : tied ? 'Parità in vetta!' : v.hold || tv ? `Vince ${w.name}!` : !myR ? `Ha vinto ${w.name}!` : myR === 1 ? 'Hai vinto!' : `Sei ${myR}° su ${rk.length}`;
  const txt = `Ribalta, ${MODES[v.mode].n}: ` + (solo ? `${fmt(A.score)} punti, ${A.ok} giuste su ${A.tot}.` : rk.slice(0, 5).map(x => `${x.r}° ${by[x.id].name} ${fmt(by[x.id].score)}`).join(', ') + '.') + ' Riesci a ribaltarmi?';
  const three = [rk[1], rk[0], rk[2]].filter(Boolean);
  const party = v.short ? false : !room.local && !tv && !myR ? false : solo ? A.ok * 2 >= A.tot && A.ok > 0 : tv || v.hold || (v.teams ? !tt && T0.t === me?.team : myR === 1);
  return <section class="pod">{party && <Confetti />}<h1>{title}</h1>
    {v.teams ? <div class="steps ts">{[v.teams[1], v.teams[0], v.teams[2], tv && v.teams[3]].filter(Boolean).map(t => { const r = v.teams.filter(x => x.score > t.score).length + 1, ps = v.players.filter(p => p.team === t.t && !p.left).sort((a, b) => b.score - a.score); return <div key={t.t} class={'s' + r} style={{ '--k': TEAMS[t.t].c }}><div class="crew">{ps.slice(0, 3).map(p => <Masc key={p.id} id={p.av.m} hat={p.av.hat} mood={r === 1 ? 'laugh' : r === 2 ? 'happy' : 'idle'} dance={r === 1 ? p.av.dance : ''} />)}</div><b>{TEAMS[t.t].n}</b><span><i>{r}</i>{fmt(t.score)}</span></div>; })}</div> : solo ? <div class="spot"><Masc id={A.av.m} hat={A.av.hat} mood={A.ok * 2 >= A.tot ? 'happy' : 'sad'} dance={A.ok * 2 >= A.tot ? A.av.dance : ''} /></div> :
      <div class="steps">{three.map(x => { const p = by[x.id]; return <div key={p.id} class={'s' + x.r}><Masc id={p.av.m} hat={p.av.hat} mood={x.r === 1 ? 'laugh' : x.r === 2 ? 'happy' : 'idle'} dance={x.r === 1 ? p.av.dance : ''} /><b>{p.name}</b><span><i>{x.r}</i>{fmt(p.score)}</span></div>; })}</div>}
    <div class="card res">
      {v.teams?.length > 3 && !tv && <Race v={v} />}
      {me && !v.hold && myR && <p class="stat"><span><b>{me.ok}/{me.tot}</b>giuste</span><span><b>{me.best}</b>serie migliore</span>{room.rec ? <span><b>Record!</b>personale</span> : <span><b>{fmt(me.score)}</b>punti</span>}</p>}
      {v.short && <p>Partita chiusa prima di metà: niente premi né punti in classifica.</p>}
      {aw && !aw.none && <div class="aw"><span class="chip ink">+{aw.xp} esperienza</span><span class="chip"><Coin s={18} />+{aw.coins}</span>{aw.up > 0 && <span class="chip red">Livello {aw.up}!</span>}{aw.badges.map(b => <span key={b} class="chip"><Icon n="trophy" s={16} />{BADGES[b].n}</span>)}{aw.missions.map(x => <span key={x} class="chip"><Icon n="check" s={16} />{MISSIONS[x].n}</span>)}</div>}
      {(rk.length > 3 || tv || (v.teams && !v.hold)) && <Board v={v} meId={room.me} max={16} />}
      {v.hold && rk.length <= 3 && <Board v={v} max={6} />}
    </div>
    <div class="row last">{host || room.local ? <Btn k="lime" icon="play" onClick={() => room.act({ t: 'again' }).then(r => toast(r.err))}>{room.local || v.pub ? 'Rigioca' : 'Nuova partita, stesso gruppo'}</Btn> : <p class="wait">{room.gone ? 'Partita finita: la stanza è chiusa. Per giocare ancora serve un codice nuovo.' : v.pub ? '' : 'Partita finita. Chi l\'ha creata può avviarne un\'altra con voi.'}</p>}{host && !room.local && !v.pub && <Btn icon="x" onClick={async () => { const r = await room.act({ t: 'close' }); if (r.err && !r.gone) toast(r.err); else exit(); }}>Chiudi la stanza</Btn>}<Btn icon="share" onClick={() => share(txt)}>Condividi</Btn><Btn onClick={exit}>Home</Btn></div></section>;
}
