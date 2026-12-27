import { useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { CATS, CAT_IDS, MODES, TEAMS } from './meta.js';
import { Btn, Ava, Seg, toast } from './ui.jsx';
import { Icon, Masc } from './mascots.jsx';
import { play } from './sound.js';
import { call, db } from './rooms.js';
import { prime } from './film.jsx';
export const joinUrl = code => location.href.split('#')[0] + '#g-' + code;
function QR({ t }) { const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return <svg class="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="Codice QR per entrare"><rect x="-2" y="-2" width={n + 4} height={n + 4} fill="#fff" /><path d={d} fill="#17122B" /></svg>; }
/** Le categorie, ognuna con la sua mascotte. */
export function CatPick({ cats, set, disabled }) {
  const all = !cats.length;
  return <fieldset class="cats" disabled={disabled}><legend>Categorie</legend><div>
    <button type="button" class="allc" aria-pressed={all} onClick={() => { play('tap'); set([]); }}><span aria-hidden="true">{['scienza', 'cinema', 'gaming', 'cibo'].map(c => <Masc key={c} id={c} mood={all ? 'happy' : 'idle'} />)}</span><b>Tutte le categorie</b></button>
    {CAT_IDS.map((c, i) => { const on = cats.includes(c); return <button type="button" key={c} aria-pressed={on} style={{ '--k': CATS[c].c, '--i': i }} onClick={() => { play('tap'); set(on ? cats.filter(x => x !== c) : [...cats, c]); }}><Masc id={c} mood={on ? 'happy' : 'idle'} /><b>{CATS[c].n}</b></button>; })}</div></fieldset>;
}
export const Parade = ({ cats }) => <div class="parade" role="img" aria-label={'Categorie in gara: ' + (cats.length ? cats.map(c => CATS[c].n).join(', ') : 'tutte')}>{(cats.length ? cats : CAT_IDS).map((c, i) => <span key={c} style={{ '--k': CATS[c].c, '--i': i }}><Masc id={c} mood="happy" /></span>)}</div>;
/** Una colonna per squadra: si tocca la colonna per entrarci. Chi ha creato la stanza sposta anche gli altri. */
function Teams({ v, me, host, act, kick }) {
  const [mv, setMv] = useState(null), Z = v.tsize, free = Z ? v.max - v.players.length : 0, who = host && !v.pub && v.players.some(p => p.id === mv) ? mv : null, go = t => { play('whoosh'); act(who && who !== me?.id ? { t: 'team', id: who, team: t } : { t: 'team', team: t }); setMv(null); };
  return <div class="teams"><p class="lead center">{who ? `Dove metto ${v.players.find(p => p.id === who).name}?` : me ? 'Tocca la tua squadra' : 'Scegliete la squadra dal telefono'}</p>
    <div class={'tcols n' + v.nteams}>{TEAMS.slice(0, v.nteams).map((t, i) => { const ps = v.players.filter(p => p.team === i), mine = me?.team === i, full = Z && ps.length >= Z, can = !full && (who ? v.players.find(p => p.id === who).team !== i : me && !mine); return <div key={i} class={'tcol' + (mine ? ' mine' : '') + (can ? ' can' : '')} style={{ '--k': t.c, '--i': i }}>
      <button type="button" class="thead" disabled={!can} onClick={() => go(i)}><b>{t.n}</b><span>{can ? who ? 'Mettilo qui' : 'Entra qui' : mine ? Z ? `Tua, ${ps.length} su ${Z}` : 'La tua squadra' : full ? 'Al completo' : Z ? `${ps.length} su ${Z}` : ps.length === 1 ? '1 giocatore' : ps.length + ' giocatori'}</span></button>
      <ul>{ps.map(p => <li key={p.id + i} class={(p.away ? 'away' : '') + (who === p.id ? ' sel' : '')}><button type="button" disabled={!host || v.pub} aria-pressed={host ? who === p.id : null} aria-label={host ? 'Sposta ' + p.name : p.name} onClick={() => { play('tap'); setMv(who === p.id ? null : p.id); }}><Ava av={p.av} s={46} live mood={mine ? 'happy' : 'idle'} /><b>{p.name}</b>{p.id === v.host ? <small>Capocomico</small> : p.bot ? <small>Mascotte</small> : null}</button></li>)}
        {Z ? Array.from({ length: Math.max(0, Z - ps.length) }, (_, k) => <li key={'e' + k} class="empty">Posto libero</li>) : !ps.length && <li class="empty">Nessuno, per ora</li>}</ul></div>; })}</div>
    {host && !v.pub && <div class="row">{who && who !== me?.id && <Btn icon="x" onClick={() => { kick(who); setMv(null); }}>Togli dalla stanza</Btn>}<Btn icon="flip" onClick={() => { play('whoosh'); act({ t: 'mix' }); }}>Mescola le squadre</Btn>{free > 0 && <Btn icon="plus" onClick={() => act({ t: 'fill' })}>Completa con le mascotte</Btn>}</div>}</div>;
}
/** Componenti per squadra possibili con n squadre. */
export const sizes = n => [[0, 'Liberi'], ...[2, 3, 4, 5, 6, 8].filter(k => k * n <= MODES.teams.max).map(k => [k, k])];
export function OptionsForm({ o, set, disabled }) {
  const M = MODES[o.mode];
  return <div class="opts">
    {!['attack', 'sudden'].includes(o.mode) && <Seg disabled={disabled} label="Domande" value={o.rounds} onChange={rounds => set({ rounds })} items={[...new Set([6, 8, 10, 12, 16, M.rounds])].sort((a, b) => a - b).map(n => [n, n])} />}
    <Seg disabled={disabled} label="Difficoltà" value={o.diff} onChange={diff => set({ diff })} items={[[0, 'Crescente'], [1, 'Facile'], [2, 'Media'], [3, 'Difficile']]} />
    {!['attack', 'sudden', 'duel'].includes(o.mode) && <Seg disabled={disabled} label="Ruota degli imprevisti" value={!!o.wheel} onChange={wheel => set({ wheel })} items={[[true, 'Sì'], [false, 'No']]} />}
    {o.mode === 'teams' && <Seg disabled={disabled} label="Squadre" value={o.nteams || 2} onChange={nteams => set({ nteams })} items={[[2, 2], [3, 3], [4, 4]]} />}
    {o.mode === 'teams' && <Seg disabled={disabled} label="Giocatori per squadra" value={o.tsize || 0} onChange={tsize => set({ tsize })} items={sizes(o.nteams || 2)} />}
    <CatPick cats={o.cats} set={cats => set({ cats })} disabled={disabled} /></div>;
}
export function Lobby({ room, share }) {
  const v = room.v, host = v.host === room.id, me = v.players.find(p => p.id === room.id), url = joinUrl(v.code), [busy, setBusy] = useState(false), [fr, setFr] = useState(null);
  const act = async a => { const r = await room.act(a); if (r.err) toast(r.err); return r; };
  const tm = v.mode === 'teams', ps = v.players, M = MODES[v.mode], short = ps.length < M.min, lone = tm && !short && new Set(ps.map(p => p.team)).size < 2, miss = tm && v.tsize ? v.max - ps.length : 0, few = short || lone || miss > 0, sec = v.end ? Math.max(0, Math.ceil((v.end - room.now()) / 1000)) : 0;
  return <section class="lobby"><div class="card code">
    {v.pub ? <><h1>{ps.length < 2 ? 'Cerco avversari…' : 'Si comincia!'}</h1><p>{ps.length < 2 ? 'Appena arriva qualcuno parte il conto alla rovescia. Se non vuoi aspettare, chiama le mascotte.' : `Si parte tra ${sec} ${sec === 1 ? 'secondo' : 'secondi'}.`}</p></> : <><div><p>Codice della partita</p><h1 class="big">{v.code}</h1><p class="small">{v.screen ? 'Inquadra il QR col telefono, oppure apri il gioco e inserisci il codice.' : 'Vale solo per questa partita: mandalo a chi deve giocare o fagli inquadrare il QR.'}{!host && me ? ' Tu sei già dentro.' : ''}</p>{!v.screen && <Btn icon="share" onClick={() => share(`Gioca con me a Ribalta! Codice ${v.code}`, url)}>Invita</Btn>}</div><QR t={url} /></>}</div>
    {tm && <Teams v={v} me={me} host={host} act={act} kick={id => act({ t: 'kick', id })} />}
    <Parade cats={v.cats} />
    <div class={'players' + (tm ? ' slim' : '')}>{!tm && ps.map(p => <div key={p.id} class={p.away ? 'away' : ''}><Ava av={p.av} s={56} live mood={p.bot ? 'idle' : 'happy'} /><b>{p.name}</b>{p.id === v.host && <small>Capocomico</small>}{p.bot && <small>Mascotte</small>}{host && !v.pub && p.id !== room.id && <button type="button" class="kick" aria-label={'Togli ' + p.name} onClick={() => act({ t: 'kick', id: p.id })}><Icon n="x" s={14} /></button>}</div>)}
      {(host || v.pub) && ps.length < v.max && <button type="button" class="addb" onClick={() => { play('tap'); const free = CAT_IDS.filter(c => !ps.some(p => p.id === 'bot-' + c)); act({ t: 'bot', m: free[Math.floor(Math.random() * free.length)] }); }} disabled={!host}><Icon n="plus" /><b>Aggiungi mascotte</b></button>}</div>
    {!v.pub && me && <details onToggle={e => e.currentTarget.open && !fr && call('friends').then(r => setFr(r.friends || []))}><summary>Invita dalla lista amici</summary>{!fr ? <p>Carico…</p> : fr.length ? <div class="chips">{fr.map(f => <Btn key={f.id} onClick={async () => { const r = await call('invite', { code: v.code, id: f.id }); toast(r.err || 'Invito mandato a ' + f.name); }}>{f.name}</Btn>)}</div> : <p>Non hai ancora amici in lista. Aggiungili dal profilo.</p>}</details>}
    {!v.pub && <details open={host}><summary>{M.n}: {host ? 'cambia le regole' : 'regole scelte'}</summary>
      <label class="sel">Modalità<select id="lobby-mode" disabled={!host} value={v.mode} onChange={e => act({ t: 'opts', o: { mode: e.currentTarget.value } })}>{Object.keys(MODES).filter(k => !(v.screen && MODES[k].noScreen)).map(k => <option key={k} value={k}>{MODES[k].n}</option>)}</select></label><p>{M.d}</p>
      <OptionsForm disabled={!host} o={{ mode: v.mode, rounds: v.setR, cats: v.cats, diff: v.diff, wheel: v.wheel, nteams: v.nteams, tsize: v.tsize }} set={o => act({ t: 'opts', o })} /></details>}
    <div class="foot">{host ? <Btn k={'pri big' + (few ? ' few' : '')} icon="play" disabled={few || busy} onClick={async () => { if (v.screen) prime(true); setBusy(true); await act({ t: 'start' }); setBusy(false); }}>{miss > 0 ? miss === 1 ? 'Manca ancora un giocatore' : `Mancano ancora ${miss} giocatori` : lone ? 'Servono almeno due squadre' : few ? M.min === 1 ? 'Serve almeno un giocatore' : `Servono almeno ${M.min} giocatori` : 'Via al sipario'}</Btn> : <p class="wait">{v.pub ? '' : 'Aspettiamo che il capocomico dia il via…'}</p>}</div></section>;
}
