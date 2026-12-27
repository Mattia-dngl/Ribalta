// Motore di gioco puro: nessun accesso a rete, DOM o orologio. Gira uguale nel browser e sul server.
import { ROUNDS, MODES, WHEEL, WHEEL_IDS, RIB_OK, CATS, CAT_IDS, EMOTES, TEAMS } from './meta.js';

export const T = { intro: 4500, choose: 9000, wheel: 6500, reveal: 6000, grace: 400, away: 30000 };
const r10 = n => Math.round(n / 10) * 10;
const pick = (a, R) => a[Math.floor(R() * a.length)];
export const shuffle = (a, R = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function newRoom(code, mode, opts = {}, now = 0) {
  const s = { code, v: 1, no: 0, phase: 'lobby', at: now, end: 0, host: null, players: {}, emo: {} };
  return setOpts(s, { mode, ...opts });
}
export function setOpts(s, o) {
  if (typeof o.mode === 'string' && MODES[o.mode]) { s.mode = o.mode; s.rounds = MODES[o.mode].rounds; s.wheel = !!MODES[o.mode].wheel; }
  if (Number.isFinite(o.rounds) && o.rounds && !['attack', 'sudden'].includes(s.mode)) s.rounds = Math.max(4, Math.min(20, o.rounds | 0));
  if (o.wheel !== undefined) s.wheel = !!o.wheel;
  if (Array.isArray(o.cats)) s.cats = CAT_IDS.filter(c => o.cats.includes(c));
  if (o.diff !== undefined) s.diff = [0, 1, 2, 3].includes(o.diff) ? o.diff : 0;
  if (Number.isFinite(o.nteams)) s.nteams = Math.max(2, Math.min(4, o.nteams | 0));
  if (Number.isFinite(o.tsize)) s.tsize = o.tsize >= 2 ? Math.min(8, o.tsize | 0) : 0;
  for (const k of ['screen', 'pub', 'hold']) if (o[k] !== undefined) s[k] = !!o[k];
  s.cats ||= []; s.diff ||= 0; s.nteams ||= 2; s.tsize ||= 0; s.tsize = Math.min(s.tsize, Math.floor(MODES.teams.max / s.nteams));
  return s;
}
export const list = s => Object.values(s.players);
const humans = s => list(s).filter(p => !p.bot && !p.left);
const live = s => list(s).filter(p => !p.left);
const inPlay = s => live(s).filter(p => p.alive);

// ---- Squadre: posti, equilibrio, media ----
const sized = s => s.mode === 'teams' && s.tsize > 0;
export const maxOf = s => sized(s) ? s.tsize * s.nteams : MODES[s.mode].max;
const count = s => { const n = Array(s.nteams).fill(0); for (const q of live(s)) if (q.team < s.nteams) n[q.team]++; return n; };
/** Squadra meno numerosa con un posto libero; a partita iniziata solo tra quelle in gara. */
function place(s) { const n = count(s), ok = n.map((x, t) => (!sized(s) || x < s.tsize) && (s.phase === 'lobby' || !s.tin || s.tin.includes(t)) ? x : 1e9), m = Math.min(...ok); return m < 1e9 ? ok.indexOf(m) : 0; }
function balance(s) { for (const q of live(s)) { const n = count(s); if (!(q.team < s.nteams) || (sized(s) && n[q.team] > s.tsize)) { q.team = 99; q.team = place(s); } } }
export function mixTeams(s, R = Math.random) { live(s).map(q => [R(), q]).sort((x, y) => x[0] - y[0]).forEach(([, q], i) => { q.team = i % s.nteams; }); }
export const lone = s => s.mode === 'teams' && count(s).filter(Boolean).length < 2;
const avg = (s, t) => { const m = live(s).filter(p => p.team === t); return m.length ? m.reduce((a, p) => a + p.score, 0) / m.length + (s.adj?.[t] || 0) : null; };
/** Chi entra o esce a metà partita non deve cambiare il punteggio della squadra: la differenza resta in s.adj. */
function steady(s, fn) {
  if (s.mode !== 'teams' || ['lobby', 'podium'].includes(s.phase)) return fn();
  const a = TEAMS.map((_, t) => avg(s, t)); fn(); s.adj ||= [0, 0, 0, 0]; a.forEach((x, t) => { const y = avg(s, t); if (x !== null && y === null) (s.out ||= {})[t] = x; /* squadra rimasta vuota: chi rientra ritrova quei punti */ const w = x ?? s.out?.[t]; if (y !== null && w !== undefined) s.adj[t] += w - y; });
}

export function join(s, p, now) {
  const old = s.players[p.id];
  if (old && !(old.left && live(s).length >= maxOf(s))) { steady(s, () => { if (old.left && sized(s) && count(s)[old.team] >= s.tsize) old.team = place(s); old.left = false; }); old.seen = now; Object.assign(old, { name: p.name, av: p.av }); fixHost(s, now); return null; }
  if (live(s).length >= maxOf(s)) return sized(s) ? 'Le squadre sono al completo' : 'La stanza è piena';
  if (old) delete s.players[p.id];
  if (s.phase !== 'lobby' && ['sudden', 'duel', 'attack'].includes(s.mode)) return 'Partita già iniziata: riprova alla prossima';
  const team = place(s); steady(s, () => { s.players[p.id] = { id: p.id, name: p.name, av: p.av, bot: !!p.bot, skill: p.skill, seen: now, team, ...fresh() }; if (s.mode === 'risk' && s.phase !== 'lobby') s.players[p.id].score = 1000; });
  fixHost(s, now);
  return null;
}
const fresh = () => ({ score: 0, streak: 0, best: 0, ok: 0, tot: 0, quick: 0, rib: true, ribWin: 0, alive: true, cats: {}, wasLast: false });
/** Lo schermo grande che si era perso torna a condurre, invece di entrare come giocatore. */
export function screenBack(s, id, now) {
  if (!id || s.tv || s.tv0 !== id || s.players[id] || MODES[s.mode].noScreen) return false;
  Object.assign(s, { tv: id, host: id, screen: true, tvAt: now, tv0: null }); return true;
}
export function fixHost(s, now) {
  if (s.screen && s.tv) { // lo schermo condiviso conduce ma non gioca; se sparisce si continua sui telefoni
    if (now - (s.tvAt ?? now) < 25000) return;
    s.tv0 = s.tv; s.tv = null; s.screen = false; s.host = null;
  }
  const h = s.players[s.host];
  if (!h || h.left || (now - h.seen > (s.phase === 'lobby' ? 90000 : T.away))) { const n = humans(s).filter(p => now - p.seen <= T.away)[0] || humans(s)[0]; if (n) s.host = n.id; }
}
export function leave(s, id, now) {
  const p = s.players[id]; if (!p) return;
  if (s.phase === 'lobby') delete s.players[id]; else steady(s, () => { p.left = true; });
  fixHost(s, now);
}

// ---- Video introduttivo sullo schermo grande: la stanza resta in attesa finché finisce, si salta o scade il tempo ----
export const FILM = 26500;
export function roll(s, now) { s.video = { at: now, end: now + FILM + 6500 }; s.end = s.video.end; }
/** Fine del video. Chi era presente all'inizio resta in gioco anche se nel frattempo il telefono si è spento. */
export function unroll(s) { for (const p of live(s)) p.seen = Math.max(p.seen, s.video.at); s.video = null; s.end = 0; }

// ---- Scaletta e domande ----
function playlist(s, R) {
  const n = s.rounds, m = s.mode, solo = live(s).length < 2;
  if (m === 'mix' || m === 'teams') {
    let sp = ['double', 'mystery', 'fog', 'lightning', 'bonus', ...(solo ? [] : ['steal', 'flip', 'fastest'])];
    let out = ['classic', 'classic'], bag = [];
    while (out.length < n - 1) { if (!bag.length) bag = shuffle([...sp, 'classic', 'classic'], R); out.push(bag.pop()); }
    return [...out.slice(0, n - 1), 'risk'];
  }
  if (m === 'duel') return Array.from({ length: n }, (_, i) => i === n - 1 ? 'double' : ['classic', 'fastest', 'lightning', 'classic', 'mystery', 'fog'][i % 6]);
  return Array(n).fill(m);
}
export const deckSize = s => s.mode === 'attack' ? 60 : s.rounds + 4;
// pool: [{id,cat,d,q,o:[giusta, x, y, z]}]
export function pickDeck(pool, s, seen = [], R = Math.random) {
  const old = new Map([...seen].map((id, i, a) => [id, 4 + 2 * i / a.length])); // le viste da più tempo tornano per prime
  const cats = s.cats.length ? s.cats : CAT_IDS, n = deckSize(s), used = new Set(), out = [];
  let order = [];
  for (let i = 0; i < n; i++) {
    if (!order.length) order = shuffle(cats, R);
    const f = i / n, want = s.diff || (f < .3 ? 1 : f < .7 ? 2 : 3) + (R() < .25 ? (R() < .5 ? 1 : -1) : 0);
    let best = null, bs = 1e9;
    for (const c of [order[order.length - 1], ...cats]) {
      for (const q of pool) {
        if (q.cat !== c || used.has(q.id)) continue;
        const sc = Math.abs(q.d - want) * (s.diff ? 20 : 3) + (old.get(q.id) || 0) + R();
        if (sc < bs) { bs = sc; best = q; }
      }
      if (best) break;
    }
    order.pop();
    if (!best) break;
    used.add(best.id);
    const o = shuffle(best.o, R);
    out.push({ id: best.id, cat: best.cat, d: best.d, q: best.q, o, a: o.indexOf(best.o[0]) });
  }
  return out;
}

/** Si può cominciare? Restituisce il motivo se manca qualcosa. */
export function ready(s, now) {
  // Chi è sparito dalla sala d'attesa non parte: non deve pesare sulla squadra
  const gone = live(s).filter(p => !p.bot && now - p.seen > 45000 && p.id !== s.host); for (const p of gone) delete s.players[p.id];
  if (s.mode === 'duel' && live(s).length !== 2) return 'Servono due giocatori';
  if (live(s).length < MODES[s.mode].min) return 'Servono almeno ' + MODES[s.mode].min + ' giocatori';
  if (s.mode === 'teams' && new Set(live(s).map(p => p.team)).size < 2) return 'Servono almeno due squadre con giocatori';
  if (sized(s)) { const n = maxOf(s) - live(s).length; if (n > 0) return gone.length ? 'Qualcuno è assente: toglilo dalla stanza o aspettalo' : n === 1 ? 'Manca ancora un giocatore' : `Mancano ancora ${n} giocatori`; if (count(s).some(x => x !== s.tsize)) return 'Le squadre non sono pari'; }
  return null;
}
export function start(s, deck, now, R = Math.random) {
  const no = ready(s, now); if (no) return no;
  if (!deck.length) return 'Nessuna domanda disponibile';
  for (const id in s.players) if (s.players[id].left) delete s.players[id]; else Object.assign(s.players[id], fresh());
  Object.assign(s, { no: s.no + 1, deck, plan: playlist(s, R).slice(0, deck.length), i: -1, mods: {}, n0: live(s).length, h0: humans(s).length, last: null, wh: null, done: false, half: null, spun: [], fin: null, cut: false, out: {}, adj: [0, 0, 0, 0], tin: s.mode === 'teams' ? [...new Set(live(s).map(p => p.team))] : null });
  if (s.mode === 'risk') for (const p of live(s)) p.score = 1000;
  if (s.mode === 'attack') {
    s.phase = 'intro'; s.i = 0; s.at = now; s.end = now + T.intro; s.type = 'attack'; s.atk = {};
    return null;
  }
  next(s, now, R);
  return null;
}

export function ranking(s) {
  if (s.phase === 'podium' && s.fin) return s.fin.rank;
  const a = live(s).slice().sort((x, y) => (y.alive - x.alive) || (y.score - x.score) || (y.ok - x.ok));
  let r = 0; return a.map((p, i) => { if (!i || p.score !== a[i - 1].score || p.alive !== a[i - 1].alive) r = i + 1; return { id: p.id, r }; });
}
export function teamScores(s) {
  if (s.phase === 'podium' && s.fin) return s.fin.teams;
  return TEAMS.slice(0, s.nteams).map((_, t) => { const m = live(s).filter(p => p.team === t); return { t, n: m.length, score: m.length ? Math.max(0, r10(avg(s, t))) : 0 }; }).filter(t => t.n).sort((a, b) => b.score - a.score);
}
const top = s => Math.max(...live(s).map(p => p.score));
const low = s => Math.min(...live(s).map(p => p.score));

function next(s, now, R) {
  const n = live(s).length;
  if (s.mode === 'duel' && n < 2) return finish(s, now); // l'avversario ha abbandonato
  if (s.mode === 'sudden' && s.i >= 0) {
    const al = inPlay(s);
    if (!al.length || (n > 1 && al.length <= 1) || !al.some(p => !p.bot)) return finish(s, now);
  }
  if (s.i + 1 >= s.plan.length) {
    const tie = s.mode === 'duel' && live(s).filter(p => p.score === top(s)).length > 1;
    if (tie && s.plan.length < Math.min(s.deck.length, s.rounds + 3)) s.plan.push('fastest'); else return finish(s, now);
  }
  s.i++;
  if (s.i === Math.floor(s.plan.length / 2) && n > 1) for (const p of live(s)) if (p.score === low(s) && low(s) < top(s)) p.wasLast = true;
  s.mods = {};
  if (s.wheel && s.i > 0 && s.i % 4 === 0) return spin(s, now, R);
  intro(s, now);
}
function spin(s, now, R) {
  const multi = live(s).length > 1 && top(s) > low(s);
  const c = WHEEL_IDS.filter(w => (multi || !WHEEL[w].multi) && !s.spun.includes(w));
  const ev = pick(c.length ? c : ['x2'], R); s.spun.push(ev);
  const d = {}, add = (p, n) => { const v = Math.max(-p.score, r10(n)); p.score += v; d[p.id] = (d[p.id] || 0) + v; };
  const L = live(s), hi = top(s), lo = low(s), first = L.filter(p => p.score === hi), rest = L.filter(p => p.score < hi), last = L.filter(p => p.score === lo);
  if (ev === 'x2') s.mods.mult = 2;
  if (ev === 'rimonta') s.mods.last3 = last.map(p => p.id);
  if (ev === 'scudo') s.mods.shield = true;
  if (ev === 'turbo') { s.mods.turbo = true; s.mods.mult = 1.5; }
  if (ev === 'bonus') s.plan[s.i] = 'bonus';
  if (ev === 'pioggia') rest.forEach(p => add(p, 300));
  if (ev === 'tassa') { const v = first.map(p => Math.min(600, p.score * .1)); first.forEach((p, i) => add(p, -v[i])); const pot = v.reduce((a, b) => a + b, 0); rest.forEach(p => add(p, pot / rest.length)); }
  if (ev === 'ribaltone') { const q = Math.min(1000, (hi - lo) / 4); add(first[0], -q); last.forEach(p => add(p, q / last.length)); }
  Object.assign(s, { phase: 'wheel', wh: { ev, d }, at: now, end: now + T.wheel });
}
function intro(s, now) {
  const type = s.plan[s.i];
  Object.assign(s, { phase: 'intro', type, q: s.deck[s.i], ans: {}, bets: {}, tgt: {}, ribs: {}, last: null, at: now, end: now + (type === 'risk' || type === 'steal' ? T.choose : T.intro) });
}
const choosing = (s, id) => s.phase === 'intro' || (s.hold && s.phase === 'question' && !s.ans[id]);
export const qTime = s => ROUNDS[s.type].t * 1000 * (s.mods.turbo ? .5 : 1);
export const defTarget = (s, id) => {
  const me = s.players[id], o = live(s).filter(p => p.id !== id && (s.mode !== 'teams' || p.team !== me.team)).sort((a, b) => b.score - a.score);
  return o[0]?.id || null;
};
function ask(s, now, R) {
  if (s.type === 'attack') {
    Object.assign(s, { phase: 'attack', at: now, end: now + 60000 });
    for (const p of live(s)) { s.atk[p.id] = { i: 0, combo: 0, nx: now + 2500 + R() * 2500 }; }
    return;
  }
  Object.assign(s, { phase: 'question', at: now, end: s.hold ? 0 : now + qTime(s), botp: {}, got: {} });
  for (const p of inPlay(s)) if (p.bot) {
    const know = R() < Math.min(.96, chance(p, s.q) + (s.type === 'sudden' ? .2 : 0)), t = qTime(s) * (.2 + R() * .55);
    const wrong = [0, 1, 2, 3].filter(i => i !== s.q.a);
    s.botp[p.id] = { c: s.type === 'flip' ? (know ? pick(wrong, R) : Math.floor(R() * 4)) : know ? s.q.a : pick(wrong, R), t };
    if (s.type === 'risk') s.bets[p.id] = pick([.1, .25, .5], R);
    if (s.type === 'steal') { const o = live(s).filter(x => x.id !== p.id && x.score > 0 && (s.mode !== 'teams' || x.team !== p.team)); if (o.length) s.tgt[p.id] = pick(o, R).id; }
    if (s.type === 'mystery') s.mv ??= 0;
  }
  if (s.type === 'mystery') s.mv = pick([100, 300, 500, 800, 1000, 1500], R);
}
const chance = (p, q) => Math.max(.15, Math.min(.95, (p.skill ?? .6) + (p.av?.m === q.cat ? .25 : 0) - (q.d - 1) * .12));

function close(s, now) {
  for (const id in s.botp) if (!s.ans[id] && s.players[id] && !s.players[id].left) s.ans[id] = s.botp[id];
  const res = {}, q = s.q, D = qTime(s), type = s.type, P = inPlay(s);
  const order = Object.entries(s.ans).filter(([id, a]) => a.c === q.a && s.players[id]?.alive && !s.players[id].left).sort((a, b) => a[1].t - b[1].t).map(x => x[0]);
  const wrongN = {}; for (const id in s.ans) if (s.players[id] && !s.players[id].left) { const c = s.ans[id].c; if (c !== null) wrongN[c] = (wrongN[c] || 0) + 1; }
  const start0 = Object.fromEntries(live(s).map(p => [p.id, p.score]));
  const robbed = {}, gain = {}; const plus = (id, n) => gain[id] = (gain[id] || 0) + n;
  const lose = (id, n) => { if (!s.mods.shield) plus(id, -n); };
  for (const p of P) {
    const a = s.ans[p.id], said = a && a.c !== null, hit = said && a.c === q.a, ok = type === 'flip' ? said && !hit : hit;
    const tags = [], sp = said ? 1 - Math.min(1, a.t / D) : 0, base = 300 + q.d * 100;
    let n = 0;
    if (type === 'flip') { if (ok) n = r10(900 / wrongN[a.c]); else if (hit) lose(p.id, 300); if (ok && wrongN[a.c] === 1) tags.push('Unico!'); }
    else if (type === 'risk') { const f = s.bets[p.id] ?? .25, st = Math.max(200, r10(p.score * f)); if (hit) n = st; else lose(p.id, Math.min(p.score, st)); }
    else if (hit) {
      if (type === 'fastest') { n = order[0] === p.id ? 1000 : 0; if (n) tags.push('Primo!'); }
      else if (type === 'mystery') n = s.mv;
      else if (type === 'fog') n = 300 + 900 * sp;
      else if (type === 'lightning') { n = 600; if (order[0] === p.id && P.length > 1) { n += 200; tags.push('Fulmine'); } }
      else if (type === 'bonus') n = 800;
      else if (type === 'sudden') n = 200 + 50 * s.i;
      else if (type === 'steal') {
        n = base;
        const v = s.players[s.tgt[p.id] || defTarget(s, p.id)];
        if (v && !v.left) { const k = s.mods.shield ? 0 : r10(Math.min(500, Math.max(start0[v.id] * .1, Math.min(start0[v.id], 100)))); if (k) { n += k; plus(v.id, -k); tags.push('Rubati ' + k + ' a ' + v.name); (robbed[v.id] ||= []).push(p.name); } }
      }
      else n = base * (1 + sp / 2);
      if (['classic', 'double'].includes(type)) { const b = Math.min(p.streak, 5) * 50; if (b) { n += b; tags.push('Serie ' + (p.streak + 1)); } }
      if (type === 'double') n *= 2;
    } else if (type === 'double' && said) lose(p.id, 200);
    if (n > 0) {
      n *= s.mods.mult || 1;
      if (s.mods.last3?.includes(p.id)) { n *= 3; tags.push('Rimonta x3'); }
      if (s.ribs[p.id]) { n *= 2; p.ribWin++; tags.push('Ribalta x2'); }
    } else if (s.ribs[p.id] && !hit) { lose(p.id, 400); tags.push('Ribalta: meno 400'); }
    plus(p.id, r10(n));
    p.tot++; const k = p.cats[q.cat] ||= [0, 0]; k[1]++;
    if (ok) { p.ok++; k[0]++; p.streak++; p.best = Math.max(p.best, p.streak); if (a.t < 3000 && type !== 'flip') p.quick++; } else p.streak = 0;
    res[p.id] = { c: said ? a.c : null, ok, tags, t: said ? Math.round(a.t) : null };
  }
  for (const id in robbed) if (res[id]) res[id].tags.push('Derubato da ' + robbed[id].join(', '));
  if (type === 'sudden') { const bad = P.filter(p => !res[p.id].ok); if (bad.length < P.length || P.length === 1) bad.forEach(p => { p.alive = false; res[p.id].tags.push('Fuori!'); }); else bad.forEach(p => res[p.id].tags.push('Tutti sbagliano: tutti salvi')); }
  for (const p of live(s)) { const was = p.score; p.score = Math.max(0, p.score + (gain[p.id] || 0)); (res[p.id] ||= { c: null, ok: false, tags: [], out: true }).pts = p.score - was; }
  Object.assign(s, { phase: 'reveal', at: now, end: s.hold ? 0 : now + T.reveal, last: { res, first: order[0] || null, mv: type === 'mystery' ? s.mv : undefined } });
}
// La classifica finale si congela: chi esce o arriva dopo non la cambia più
function finish(s, now) { s.fin = { rank: ranking(s), teams: s.mode === 'teams' ? teamScores(s) : null }; Object.assign(s, { phase: 'podium', at: now, end: 0, done: true }); }

function atkAnswer(s, p, c, now) {
  const a = s.atk[p.id], q = s.deck[a.i], ok = c === q.a;
  p.tot++; const k = p.cats[q.cat] ||= [0, 0]; k[1]++;
  let pts;
  if (ok) { pts = q.d * 100 + Math.min(a.combo, 10) * 20; a.combo++; p.ok++; k[0]++; p.best = Math.max(p.best, a.combo); if (now - (a.qt || s.at) < 3000) p.quick++; } else { pts = -Math.min(100, p.score); a.combo = 0; }
  p.score += pts; a.i++; a.lock = now + (ok ? 400 : 1500); a.qt = a.lock; a.lr = { ok, a: q.a, pts, c };
  return a.lr;
}

/** Fa avanzare la partita. Ritorna true se qualcosa è cambiato. */
export function tick(s, now, R = Math.random) {
  let ch = false;
  if (s.phase === 'question') {
    for (const id in s.botp) if (!s.ans[id] && now - s.at >= s.botp[id].t) { s.ans[id] = s.botp[id]; ch = true; }
    const need = inPlay(s).filter(p => !p.bot && now - p.seen < T.away);
    if (need.length && need.every(p => s.ans[p.id])) { close(s, now); return true; }
    if (s.end && now >= s.end + T.grace) { close(s, now); return true; }
    return ch;
  }
  if (s.phase === 'attack') {
    for (const p of live(s)) if (p.bot) { const a = s.atk[p.id]; while (a.nx <= now && a.nx < s.end && a.i < s.deck.length) { const q = s.deck[a.i]; atkAnswer(s, p, R() < chance(p, q) - .05 ? q.a : (q.a + 1) % 4, a.nx); a.nx += 3200 + R() * 3500; ch = true; } }
    if (now >= s.end + T.grace) { finish(s, now); return true; }
    return ch;
  }
  if (s.end && now >= s.end) {
    if (s.phase === 'wheel') intro(s, now);
    else if (s.phase === 'intro') ask(s, now, R);
    else if (s.phase === 'reveal') next(s, now, R);
    return true;
  }
  return false;
}

/** La domanda arriva a ognuno in momenti diversi: la velocità si conta da quando è stata consegnata (al massimo 2 secondi di sconto). */
export function delivered(s, id, now) {
  if (s.phase !== 'question' || s.hold || !s.players[id] || !s.got || id in s.got) return false;
  s.got[id] = Math.max(0, Math.min(2000, now - s.at)); return true;
}

/** Azione di un giocatore. Ritorna {err} oppure {ok:true,...}. */
export function act(s, id, a, now, R = Math.random) {
  const p = s.players[id];
  const host = id === s.host;
  if (p) p.seen = now; else if (!(host && s.screen)) return { err: 'Non sei in questa stanza' };
  const ok = { ok: true };
  if (!p && (a.t === 'team' && a.id === undefined || ['rib', 'bet', 'target', 'emote', 'atk', 'answer'].includes(a.t))) return { err: 'Lo schermo non gioca' };
  switch (a.t) {
    case 'ping': return ok;
    case 'answer': {
      if (a.c === undefined) return { err: 'Risposta non valida' };
      if (p && a.i === s.i && ['question', 'reveal'].includes(s.phase) && s.ans[id]?.c === a.c) return ok; // conferma persa in rete: stessa risposta, tutto bene
      if (s.phase !== 'question' || a.i !== s.i) return { err: 'Tempo scaduto' };
      if (!p || !p.alive || s.ans[id]) return { err: 'Risposta già data' };
      if (a.c !== null && ![0, 1, 2, 3].includes(a.c)) return { err: 'Risposta non valida' };
      const t = s.hold && a.ms !== undefined ? a.ms : now - s.at;
      if (t > qTime(s) + T.grace) return { err: 'Tempo scaduto' };
      s.ans[id] = { c: a.c, t: Math.max(0, t - (s.got?.[id] || 0)) };
      tick(s, now, R);
      return ok;
    }
    case 'atk': {
      if (s.phase !== 'attack' || now > s.end) return { err: 'Tempo scaduto' };
      const k = s.atk[id]; if (!k || ![0, 1, 2, 3].includes(a.c)) return { err: 'Risposta non valida' };
      if (a.i === k.i - 1) return { ok: true, r: k.lr };
      if (a.i !== k.i || k.i >= s.deck.length || now < (k.lock || 0)) return { err: '' };
      return { ok: true, r: atkAnswer(s, p, a.c, now) };
    }
    case 'rib':
      if (s.ribs?.[id] && s.phase === 'intro') return ok;
      if (!choosing(s, id) || !p?.rib || !p.alive || !RIB_OK.includes(s.type)) return { err: 'Carta non disponibile' };
      p.rib = false; s.ribs[id] = 1; return ok;
    case 'bet':
      if (!choosing(s, id) || s.type !== 'risk' || ![.1, .25, .5, ...(s.mode === 'risk' ? [1] : [])].includes(a.v)) return { err: 'Puntata non valida' };
      s.bets[id] = a.v; return ok;
    case 'target': {
      const v = typeof a.id === 'string' && Object.hasOwn(s.players, a.id) ? s.players[a.id] : null;
      if (!choosing(s, id) || s.type !== 'steal' || !v || v.left || a.id === id || (s.mode === 'teams' && v.team === p.team)) return { err: 'Scelta non valida' };
      s.tgt[id] = a.id; return ok;
    }
    case 'emote':
      if (!EMOTES.includes(a.e) || now - (s.emo[id]?.at || 0) < 1200) return { err: '' };
      s.emo[id] = { e: a.e, at: now }; return ok;
    case 'team': { // ognuno sceglie la propria squadra; chi ha creato la stanza può spostare tutti
      const q = a.id === undefined ? p : host && Object.hasOwn(s.players, a.id) && !s.players[a.id].left ? s.players[a.id] : null;
      if (s.phase !== 'lobby' || !q || !Number.isInteger(a.team) || a.team < 0 || a.team >= s.nteams || (s.pub && q !== p)) return { err: 'Non ora' };
      if (q.team !== a.team && sized(s) && count(s)[a.team] >= s.tsize) return { err: 'Squadra al completo' };
      q.team = a.team; return ok;
    }
    case 'skip': // avanti veloce: solo se c'è un unico umano
      if ((humans(s).length > 1 && !s.hold) || !['reveal', 'intro', 'wheel'].includes(s.phase)) return { err: '' };
      if (now - s.at < 400) return ok;
      s.end = now;
      tick(s, now, R); return ok;
  }
  if (!host) return { err: 'Può farlo solo chi ha creato la stanza' };
  if (s.pub && ['opts', 'kick', 'mix', 'end'].includes(a.t)) return { err: 'Nelle sfide pubbliche non si può' };
  switch (a.t) {
    case 'opts': {
      if (s.phase !== 'lobby') return { err: 'Partita in corso' };
      const o = { ...a.o }; delete o.pub; delete o.screen; delete o.hold;
      if (s.screen && MODES[o.mode]?.noScreen) return { err: 'Con lo schermo grande questa modalità non si può giocare' };
      const c = setOpts({ ...s }, o); if (live(s).length > maxOf(c)) return { err: sized(c) ? 'Siete in troppi per squadre così piccole' : 'Troppi giocatori per questa modalità' };
      setOpts(s, o); balance(s); return ok;
    }
    case 'mix': { // squadre a caso, con lo stesso numero di giocatori (uno in più al massimo)
      if (s.phase !== 'lobby') return { err: 'Partita in corso' };
      mixTeams(s, R); return ok;
    }
    case 'fill': { // completa le squadre con le mascotte; se finiscono, gli altri posti restano per giocatori veri
      if (s.phase !== 'lobby' || !sized(s)) return { err: 'Non ora' };
      let k = 0; while (live(s).length < maxOf(s) && !act(s, id, { t: 'bot' }, now, R).err) k++;
      return k || live(s).length === maxOf(s) ? ok : { err: 'Le mascotte sono finite: servono altri giocatori' };
    }
    case 'end': // partita finita prima del tempo: si va al podio con i punti di adesso
      if (s.phase === 'podium') return ok; // conferma persa
      if (s.phase === 'lobby') return { err: 'Non ora' };
      s.short = s.mode === 'attack' ? s.phase !== 'attack' || now - s.at < (s.end - s.at) / 2 : s.i * 2 < s.plan.length; // chiusa prima di metà: niente premi
      s.cut = true; finish(s, now); return ok;
    case 'bot': {
      if (s.phase !== 'lobby') return { err: 'Partita in corso' };
      if (typeof a.m === 'string' && s.players['bot-' + a.m]) return ok; // conferma persa: è già in scena
      const free = CAT_IDS.filter(c => !s.players['bot-' + c]); if (!free.length) return { err: 'Sono già tutti in scena' };
      const c = CATS[a.m] && free.includes(a.m) ? a.m : pick(free, R);
      const e = join(s, { id: 'bot-' + c, name: CATS[c].m, av: { m: c, hat: 'none', dance: 'salto', bg: 'rosso' }, bot: true, skill: [.45, .6, .75][a.lv ?? 1] ?? .6 }, now);
      return e ? { err: e } : ok;
    }
    case 'kick':
      if (s.phase !== 'lobby' || a.id === id || !s.players[a.id]) return { err: 'Non ora' };
      delete s.players[a.id]; return ok;
    case 'again':
      if (s.phase === 'lobby') return ok; // conferma persa
      if (s.phase !== 'podium') return { err: 'Non ora' };
      for (const k in s.players) if (s.players[k].left) delete s.players[k];
      Object.assign(s, { phase: 'lobby', at: now, end: 0, deck: null, q: null, last: null }); return ok;
  }
  return { err: 'Azione sconosciuta' };
}

const fogText = (s, now) => {
  const w = s.q.q.split(' '), k = Math.ceil(w.length * Math.min(1, .12 + (now - s.at) / (qTime(s) * .6)));
  return { q: w.slice(0, k).join(' '), more: k < w.length };
};
/** Vista pubblica: non contiene mai la risposta giusta prima della rivelazione. Con lo schermo grande i telefoni (pad) non ricevono il testo della domanda. */
export function view(s, now, pad = false) {
  const v = { code: s.code, v: s.v, no: s.no, now, phase: s.phase, at: s.at, end: s.end, host: s.host, mode: s.mode, rounds: s.plan ? s.plan.length : s.rounds, setR: s.rounds, wheel: s.wheel, cats: s.cats, diff: s.diff, nteams: s.nteams, tsize: s.tsize || 0, max: maxOf(s), screen: s.screen, pub: s.pub, hold: s.hold, i: s.i, type: s.type, mods: s.mods, emo: s.emo };
  v.players = list(s).map(p => ({ id: p.id, name: p.name, av: p.av, bot: p.bot, team: p.team, score: p.score, streak: p.streak, ok: p.ok, tot: p.tot, best: p.best, alive: p.alive, rib: p.rib, left: p.left, away: !p.bot && now - p.seen > T.away }));
  if (s.phase === 'lobby') { if (s.video) v.video = s.video; return v; }
  if (s.done && s.cut && s.short) v.short = true;
  v.rank = ranking(s); if (s.mode === 'teams') v.teams = teamScores(s);
  if (s.phase === 'wheel') v.wh = s.wh;
  if (s.type !== 'attack' && s.q && ['intro', 'question', 'reveal'].includes(s.phase)) {
    v.q = { cat: s.q.cat, d: s.q.d }; v.ribs = Object.keys(s.ribs); if (s.phase === 'reveal') v.tgt = s.tgt;
    if (s.phase !== 'intro') {
      Object.assign(v.q, { q: s.q.q, o: s.q.o, id: s.q.id }); v.dur = qTime(s); v.in = Object.keys(s.ans);
      if (s.phase === 'question' && s.type === 'fog') Object.assign(v.q, fogText(s, now));
      if (pad) { v.q.q = ''; delete v.q.more; }
      if (s.phase === 'reveal') { v.q.a = s.q.a; v.last = s.last; }
    }
  }
  return v;
}
/** Parte privata per un giocatore. */
export function mine(s, id) {
  const p = s.players[id]; if (!p) return null;
  const m = { id, rib: p.rib };
  if (s.phase === 'question') { m.c = s.ans[id]?.c; if (s.mode === 'teams') m.mates = Object.fromEntries(live(s).filter(q => q.id !== id && q.team === p.team && s.ans[q.id]).map(q => [q.id, s.ans[q.id].c])); }
  if (choosing(s, id) && s.type === 'risk') m.bet = s.bets[id] ?? null;
  if (choosing(s, id) && s.type === 'steal') m.tgt = s.tgt[id] || defTarget(s, id);
  if (s.phase === 'attack') { const a = s.atk[id]; if (a) { const q = s.deck[a.i]; m.atk = { i: a.i, combo: a.combo, lr: a.lr, lock: a.lock, ...(q ? { cat: q.cat, d: q.d, q: q.q, o: q.o } : { end: true }) }; } }
  return m;
}
/** Riepilogo per assegnare esperienza e premi. */
export function summary(s, id) {
  const p = s.players[id]; if (!p || !s.done || (s.cut && (!p.tot || s.short))) return null;
  const rivals = s.n0 > 1, tm = s.mode === 'teams' && teamScores(s), rk = ranking(s), first = tm ? tm.filter(t => t.score === tm[0].score).map(t => t.t) : rk.filter(r => r.r === 1).map(r => r.id);
  const up = first.includes(tm ? p.team : id) && (tm ? tm[0].score : p.score) > 0, full = !p.left && !(s.cut && s.mode === 'attack'), won = full && rivals && up && first.length === 1, draw = full && rivals && up && first.length > 1
  return { mode: s.mode, score: p.score, ok: p.ok, tot: p.tot, best: p.best, quick: p.quick, rib: p.ribWin, won, draw, rivals, wasLast: p.wasLast, cats: p.cats, online: s.h0 > 1 && !s.hold };
}
