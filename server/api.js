// API del gioco: ogni partita è giocata qui, con l'orologio del server. Il client manda solo azioni.
import * as E from '../src/engine.js';
import { MODES, CATS, CAT_IDS, newProfile, rollDay, buy, setAvatar, claimDaily, claimMission, award, levelOf } from '../src/meta.js';

const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => AB[x % AB.length]).join('');
const R = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const day = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
// Filtro dei nomi: radici vietate ovunque, parole vietate solo da sole (Cazzola, Negri, Ignazio e Montenegro passano)
const BAD_IN = /cazzo(?!la)|cazzi(?!n|er)|cazzon|cogli?on|stronz|vaffan|puttan|merd[ae]|troion|porcodi|porcam|diocan|dioporc|diocaro|minchi[ao]|bastard[aoi]|pompin|fuck|nigg(a|er)|hitler/i, BAD_WORD = /^(troi[ae]|negr[oae]|froci[oa]?|frocetto|ricchion[ei]|nazi|cunt|shit|bitch|culo|zoccol[ae]|cazz|figa|fica|pene|porno|rape)$/i;
const bad = n => { const x = n.normalize('NFD').replace(/\p{M}/gu, '').replace(/[012345$@7]/g, c => ({ 2: 'z', 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', $: 's', '@': 'a', 7: 't' })[c]); return BAD_IN.test(x.replace(/[ _.'-]/g, '').replace(/(.)\1{2,}/g, '$1$1')) || x.split(/[ _.'-]+/).some(w => BAD_WORD.test(w)); };
// Nomi che ne imitano un altro: lettere latine mescolate ad altri alfabeti, o solo lettere cirilliche e greche identiche alle nostre
const mimic = x => { const l = x.replace(/[^\p{L}]/gu, ''); return (/\p{Script=Latin}/u.test(l) && /[^\p{Script=Latin}\p{Script=Common}]/u.test(l)) || /^[асеорхуіјѕԁһӏԛԝвкмнтгпαοντρυικχεβημζ]+$/iu.test(l); };
const str = (x, n = 100) => typeof x === 'string' ? x.replace(/\0/g, '').slice(0, n) : '';
export const cleanName = n => { const x = Array.from(str(n).normalize('NFKC').replace(/[\u115F\u1160\u3164\uFFA0]/g, '').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, 14).join('').trim(); return bad(x) || mimic(x) ? '' : x; };
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
class Fail extends Error { constructor(m, x) { super(m); this.x = x; } }
const isId = x => typeof x === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);

export function makeApi(sql) {
  // Le domande si caricano fuori dalle transazioni: chiederle da dentro esauriva le connessioni e bloccava il server
  let pool = null, poolAt = 0, loading = null;
  const load = () => loading ||= (async () => { try { pool = await sql`select id, cat, d, q, o from app.questions where active and lang = 'it' and (expires is null or expires > current_date)`; poolAt = Date.now(); } finally { loading = null; } })();
  // Un terzo delle domande è riservato a "Passa il telefono", che riceve anche le soluzioni: così non servono a barare nelle stanze
  const solo = q => Array.from(String(q.id)).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 3 === 0;
  const questions = async () => { if (!pool) await load(); else if (Date.now() - poolAt > 6e5) load().catch(() => {}); return pool; };
  const limit = async (k, max, sec) => { const w = Math.floor(Date.now() / 1000 / sec) * sec, [r] = await sql`insert into app.hits (k, w) values (${k}, ${w}) on conflict (k, w) do update set n = app.hits.n + 1 returning n`; if (r.n > max) throw new Fail('Troppi tentativi: aspetta qualche minuto'); };
  const pub = p => ({ ...p.profile, name: p.name, code: p.code, user: p.username });
  const session = async pid => { const tok = hex(crypto.getRandomValues(new Uint8Array(32))); await sql`insert into app.sessions (hash, pid) values (${await sha(tok)}, ${pid})`; return tok; };
  const who = async tok => {
    if (typeof tok !== 'string' || tok.length !== 64) throw new Fail('Accesso scaduto: rientra in teatro', { code401: true });
    const [p] = await sql`select p.*, s.seen < now() - interval '12 hours' as stale from app.sessions s join app.players p on p.id = s.pid where s.hash = ${await sha(tok)}`;
    if (!p || !p.username) throw new Fail('Accesso scaduto: rientra in teatro', { code401: true });
    if (p.stale) { await sql`update app.sessions set seen = now() where hash = ${await sha(tok)}`; await sql`update app.players set seen = now() where id = ${p.id}`; }
    return p;
  };
  // Modifica del profilo con blocco della riga: due richieste insieme non si pestano i piedi
  const edit = (pid, fn) => sql.begin(async t => { const [p] = await t`select * from app.players where id = ${pid} for update`; if (!p) throw new Fail('Profilo non trovato', { code401: true }); rollDay(p.profile, day(), pid); const err = await fn(p); if (err) throw new Fail(err); await t`update app.players set profile = ${t.json(p.profile)}, name = ${p.name}, seen = now() where id = ${pid}`; return { me: pub(p) }; });
  const face = p => ({ id: p.id, name: p.name, av: p.profile.av });

  const code4 = c => { c = str(c).trim().toUpperCase(); if (!/^[A-Z0-9]{4}$/.test(c)) throw new Fail('Codice non valido'); return c; };
  function sweep(s, now) { // sala d'attesa: via chi è sparito, conto alla rovescia nelle partite pubbliche
    if (s.phase !== 'lobby') return false; let ch = false;
    for (const p of E.list(s)) if (!p.bot && now - p.seen > (s.pub ? 15000 : 600000)) { delete s.players[p.id]; ch = true; }
    if (ch) E.fixHost(s, now);
    if (s.pub) { const n = E.list(s).length, go = n >= Math.max(2, MODES[s.mode].min); if (go && !s.end) { s.end = now + (n >= MODES[s.mode].max ? 4000 : 15000); ch = true; } if (!go && s.end) { s.end = 0; ch = true; } if (go && n >= MODES[s.mode].max && s.end > now + 4000) { s.end = now + 4000; ch = true; } }
    return ch;
  }
  async function begin(t, s, now) {
    if (s.pub && E.lone(s)) E.mixTeams(s, R);
    const [h] = await t`select seenq from app.players where id = ${s.host}`; const deck = E.pickDeck(pool.filter(q => !solo(q)), s, (h?.seenq || []).slice().reverse(), R), err = E.start(s, deck, now, R);
    if (err) return err;
    const ids = deck.slice(0, s.plan.length).map(q => q.id), hu = E.list(s).filter(p => !p.bot).map(p => p.id).sort();
    if (hu.length) await t`select 1 from app.players where id in ${t(hu)} order by id for update`;
    if (hu.length) await t`update app.players set seenq = (select coalesce(jsonb_agg(x), '[]') from (select x from jsonb_array_elements(${t.json(ids)}::jsonb || seenq) with ordinality e(x, i) order by i limit 300) y) where id in ${t(hu)}`;
    return null;
  }
  // Il video introduttivo va sullo schermo grande solo se qualcuno dei presenti non l'ha mai visto
  const crew = s => [...new Set([...E.list(s).filter(p => !p.bot && !p.left).map(p => p.id), s.tv].filter(Boolean))].sort();
  const unseen = async (t, s) => (await t`select 1 from app.players where id in ${t(crew(s))} and profile->>'intro' is null limit 1`).length > 0;
  async function curtain(t, s, now) {
    const ids = crew(s); E.unroll(s); if (ids.length) { await t`select 1 from app.players where id in ${t(ids)} order by id for update`; await t`update app.players set profile = jsonb_set(profile, '{intro}', '1') where id in ${t(ids)}`; }
    return begin(t, s, now);
  }
  async function settle(t, s) {
    if (s.phase !== 'podium' || s.awNo === s.no) return; s.awNo = s.no; s.aw = {};
    for (const p of E.list(s).filter(p => !p.bot && (!p.left || p.tot)).sort((a, b) => a.id < b.id ? -1 : 1)) { // chi ha abbandonato ha perso: la sua serie di vittorie finisce
      const x = E.summary(s, p.id), [r] = await t`select * from app.players where id = ${p.id} for update`; if (!r || !x) continue;
      s.aw[p.id] = award(r.profile, x, day()); await t`update app.players set profile = ${t.json(r.profile)} where id = ${p.id}`;
      if (x.online && x.score) await t`insert into app.scores (pid, week, pts) values (${p.id}, date_trunc('week', now() at time zone 'Europe/Rome')::date, ${Math.min(Math.max(0, x.score - (s.mode === 'risk' ? 1000 : 0)), 6000)}) on conflict (pid, week) do update set pts = app.scores.pts + excluded.pts`;
    }
  }
  const out = (s, pid, now) => { const m = E.mine(s, pid); if (m && s.phase === 'podium') m.aw = s.aw?.[pid]; return { v: E.view(s, now, !!s.screen && s.tv !== pid), m, pid, code: s.code, ch: s.ch }; };
  // Esegue fn sulla stanza in modo esclusivo e serializzato
  async function room(code, pid, now, fn, member = true, tx = null) {
    code = code4(code); await questions();
    const run = async t => {
      const [r] = await t`select state from app.rooms where code = ${code} for update`;
      if (!r) throw new Fail(member ? 'Questa stanza non esiste più' : 'Nessuna stanza con questo codice', { gone: true });
      const s = r.state; if (s.phase === 'closed') throw new Fail(member ? 'La partita è finita: la stanza è stata chiusa' : 'Questa partita è finita: fatti dare il codice nuovo', { gone: true }); now = Math.max(now, s.at); let ch = sweep(s, now);
      if (E.screenBack(s, pid, now)) ch = true;
      if (s.tv === pid) s.tvAt = now;
      if (member && (!s.players[pid] || s.players[pid].left) && !(s.screen && s.tv === pid)) { if (ch) await save(t, s, true); return { err: 'Non sei più in questa stanza', gone: true }; }
      const me = s.players[pid], idle = me && now - me.seen > 4000; let tvIdle = false; if (me) me.seen = now; else if (s.tv === pid) tvIdle = true;
      const h0 = s.host; E.fixHost(s, now); if (s.host !== h0) ch = true;
      if (s.video && !s.screen) { E.unroll(s); ch = true; } // lo schermo se n'è andato: si torna in sala d'attesa
      if (s.phase === 'lobby') { if (s.video && now >= s.video.end) { await curtain(t, s, now); ch = true; } if (s.pub && s.end && now >= s.end) { s.end = 0; await begin(t, s, now); ch = true; } } else for (let i = 0; i < 4 && E.tick(s, now, R); i++) ch = true;
      const res = await fn(s, t, now);
      if (res?.ch) ch = true; await settle(t, s);
      const got = E.delivered(s, pid, now);
      if (ch || idle || tvIdle || got) await save(t, s, ch);
      return { ...out(s, pid, now), ...(res?.out || {}) };
    };
    return tx ? run(tx) : sql.begin(run);
  }
  async function save(t, s, ch) {
    if (!E.list(s).some(p => !p.bot && !p.left) && !(s.screen && s.phase === 'lobby')) { await t`delete from app.rooms where code = ${s.code}`; return; }
    if (ch) s.v++;
    await t`update app.rooms set state = ${t.json(s)}, phase = ${s.phase}, mode = ${s.mode}, n = ${E.list(s).length}, updated = now() where code = ${s.code}`;
    if (ch) await t`select app.poke(${'room:' + s.ch}, ${t.json({ n: s.v })})`;
  }
  const okMode = m => typeof m === 'string' && MODES[m];
  async function create(p, mode, opts, now, prep, tx = null) {
    await questions(); if (Math.random() < .02) sql`select app.clean()`.catch(() => {});
    if (!okMode(mode)) throw new Fail('Modalità sconosciuta'); if (opts?.screen && MODES[mode].noScreen) throw new Fail('Con lo schermo grande questa modalità non si può giocare');
    for (let k = 0; k < 6; k++) {
      const s = E.newRoom(rnd(4), mode, opts, now); s.ch = rnd(20); if (s.screen) { s.tv = s.host = p.id; s.tvAt = now; } else E.join(s, face(p), now);
      const ins = async t => { const e = prep && await prep(s, t); if (e) throw new Fail(e); const x = await t`insert into app.rooms (code, state, pub, mode, phase, n) values (${s.code}, ${t.json(s)}, ${!!s.pub}, ${mode}, ${s.phase}, ${E.list(s).length}) on conflict do nothing returning code`; return x.length; };
      if (await (tx ? ins(tx) : sql.begin(ins))) return out(s, p.id, now);
    }
    throw new Fail('Teatro pieno: riprova tra poco');
  }
  const okOpts = o => { o = o && typeof o === 'object' ? o : {}; return { rounds: o.rounds, cats: Array.isArray(o.cats) ? o.cats : [], diff: o.diff, wheel: o.wheel, nteams: o.nteams, tsize: o.tsize }; };

  const key = n => str(n, 40).normalize('NFKC').toLowerCase().replace(/[ _.'-]/g, '');
  const pass = w => { w = str(w); if (w.length < 6) throw new Fail('La password deve avere almeno 6 caratteri'); if (new TextEncoder().encode(w).length > 72) throw new Fail('Password troppo lunga: usane una più corta'); return w; };
  /** Nomi liberi simili a quello già preso: Elisa 01, Elisa 27, Elisa 2008. */
  const ideas = async n => {
    const base = n.replace(/[ _.'-]*\d+$/, '').slice(0, 9).trim() || n.slice(0, 9).trim(), two = () => String(1 + Math.floor(R() * 98)).padStart(2, '0'), c = [`${base} 01`, `${base} ${two()}`, `${base} ${two()}`, `${base} ${1970 + Math.floor(R() * 45)}`, `${base} ${2000 + Math.floor(R() * 27)}`];
    const no = new Set((await sql`select username from app.players where username in ${sql(c.map(key))}`).map(r => r.username)); return [...new Set(c)].filter(x => !no.has(key(x))).slice(0, 3);
  };

  const F = {
    // Il nome d'arte è anche il nome per accedere: unico, senza badare a maiuscole, spazi e punteggiatura
    async signup(b, _, ip) {
      await limit('r' + ip, 60, 3600); const name = cleanName(b.name), u = key(name), w = pass(b.pw); if (!u) throw new Fail('Scegli un altro nome');
      const pr = newProfile(name); setAvatar(pr, b.av || {}); const once = str(b.once, 40); if (once.length > 15) pr.once = once;
      const [old] = await sql`select id, created > now() - interval '2 minutes' and profile->>'once' = ${once} and pw = extensions.crypt(${w}, pw) as same from app.players where username = ${u}`;
      if (old) { await limit('l' + ip + u, 10, 600); await limit('u' + u, 40, 600); }
      if (old?.same) return { tok: await session(old.id), ...await edit(old.id, () => {}) }; // conferma persa in rete: è già registrato
      if (!old) for (let k = 0; k < 5; k++) {
        const [p] = await sql`insert into app.players (code, name, profile, username, pw) values (${rnd(6)}, ${name}, ${sql.json(pr)}, ${u}, extensions.crypt(${w}, extensions.gen_salt('bf', 10))) on conflict do nothing returning id`;
        if (p) return { tok: await session(p.id), ...await edit(p.id, () => {}) };
        if ((await sql`select 1 from app.players where username = ${u}`).length) break;
      }
      throw new Fail('Nome già preso', { ideas: await ideas(name) });
    },
    async login(b, _, ip) {
      const u = key(cleanName(b.name)) || '-'; await limit('l' + ip + u, 10, 600); await limit('l' + ip, 60, 600); await limit('u' + u, 40, 600);
      const w = str(b.pw), [p] = new TextEncoder().encode(w).length > 72 ? [] : await sql`select id from app.players where username = ${u} and pw = extensions.crypt(${w}, pw)`; if (!p) throw new Fail('Nome o password sbagliati');
      return { tok: await session(p.id), ...await edit(p.id, () => {}) };
    },
    async logout(b) { await sql`delete from app.sessions where hash = ${await sha(String(b.tok))}`; return {}; },
    me: (_, p) => edit(p.id, () => {}),
    seen: (_, p) => edit(p.id, x => { x.profile.intro = 1; }), // ha visto o saltato il video introduttivo
    async save(b, p) {
      const n = b.name !== undefined ? cleanName(b.name) : null; if (n !== null && !key(n)) throw new Fail('Scegli un altro nome');
      if (n) try { await sql`update app.players set username = ${key(n)} where id = ${p.id}`; } catch (e) { if (e.code === '23505') throw new Fail('Nome già preso', { ideas: await ideas(n) }); throw e; }
      return edit(p.id, x => { if (n) { x.name = n; x.profile.name = n; } if (b.av && typeof b.av === 'object') setAvatar(x.profile, b.av); });
    },
    buy: (b, p) => edit(p.id, x => buy(x.profile, str(b.kind), str(b.id))),
    mission: (b, p) => edit(p.id, x => { claimMission(x.profile, str(b.id)); }),
    daily: (_, p) => edit(p.id, x => { claimDaily(x.profile, day()); }),
    async delete(_, p) { await sql`delete from app.players where id = ${p.id}`; return {}; },

    solo: (b, p, _, now) => create(p, b.mode, okOpts(b.opts), now, (s, t) => { for (const m of (Array.isArray(b.bots) ? b.bots : []).slice(0, 9)) if (typeof m === 'string' && CATS[m]) E.act(s, p.id, { t: 'bot', m, lv: [0, 1, 2].includes(b.lv) ? b.lv : 1 }, now, R); return begin(t, s, now); }),
    create: (b, p, _, now) => create(p, b.mode, { ...okOpts(b.opts), wheel: okMode(b.mode)?.wheel, screen: b.opts?.screen === true }, now),
    join: (b, p, _, now) => room(b.code, p.id, now, s => { if (s.tv === p.id) return; if (s.tvL === p.id) { s.tv0 = p.id; s.tvL = null; if (E.screenBack(s, p.id, now)) return { ch: true }; } const e = E.join(s, face(p), now); if (e) throw new Fail(e); return { ch: true }; }, false),
    async quick(b, p, _, now) {
      if (!okMode(b.mode)) throw new Fail('Modalità sconosciuta'); await questions();
      // Una ricerca alla volta per modalità: chi arriva insieme finisce nella stessa sala
      return sql.begin(async t => {
        await t`select pg_advisory_xact_lock(hashtext(${'quick:' + b.mode}))`;
        const [mine] = await t`select code from app.rooms where pub and phase = 'lobby' and mode = ${b.mode} and state->'players' ? ${p.id} limit 1`;
        if (mine) return room(mine.code, p.id, now, () => {}, true, t);
        for (const r of await t`select code from app.rooms where pub and phase = 'lobby' and mode = ${b.mode} and n < ${MODES[b.mode].max} and updated > now() - interval '20 seconds' order by created limit 5`) {
          const x = await room(r.code, p.id, now, s => { if (s.phase !== 'lobby' || E.join(s, face(p), now)) return {}; sweep(s, now); return { ch: true }; }, false, t).catch(e => { if (e instanceof Fail) return null; throw e; });
          if (x?.m) return x;
        }
        return create(p, b.mode, { pub: true, wheel: MODES[b.mode].wheel }, now, null, t);
      });
    },
    state: (b, p, _, now) => room(b.code, p.id, now, () => {}),
    act: (b, p, _, now) => room(b.code, p.id, now, async (s, t, now) => {
      const a = b.a && typeof b.a === 'object' ? b.a : {}; for (const k in a) if (k !== 'o' && a[k] && typeof a[k] === 'object') return { out: { err: 'Richiesta non valida' } };
      if (a.t === 'start') { if (s.host !== p.id) return { out: { err: 'Può farlo solo chi ha creato la stanza' } }; if (s.phase !== 'lobby') return s.phase === 'podium' ? { out: { err: 'Partita finita' } } : {}; /* conferma persa: è già partita */ if (s.video) return {}; if (s.screen && await unseen(t, s)) { const no = E.ready(s, now); if (no) return { ch: true, out: { err: no } }; E.roll(s, now); return { ch: true }; } s.end = 0; const e = await begin(t, s, now); return e ? { out: { err: e } } : { ch: true }; }
      if (a.t === 'via') { if (!s.video) return {}; if (s.host !== p.id) return { out: { err: 'Può farlo solo lo schermo' } }; const e = await curtain(t, s, now); return e ? { ch: true, out: { err: e } } : { ch: true }; }
      if (a.t === 'close') { if (s.host !== p.id || s.pub) return { out: { err: 'Può farlo solo chi ha creato la stanza' } }; if (!['lobby', 'podium'].includes(s.phase)) return { out: { err: 'Prima termina la partita' } }; await settle(t, s); s.phase = 'closed'; return { ch: true }; }
      delete a.ms; const r = E.act(s, p.id, a, now, R); if (r.err !== undefined) return { out: { err: r.err } }; sweep(s, now); return { ch: a.t !== 'ping', out: r.r ? { r: r.r } : {} };
    }),
    leave: (b, p, _, now) => room(b.code, p.id, now, s => { if (s.tv === p.id) { s.tvL = p.id; s.tv = null; s.host = null; s.screen = false; E.fixHost(s, now); } else E.leave(s, p.id, now); return { ch: true }; }).then(() => ({})),

    // Mazzo per "Passa il telefono": si gioca sul dispositivo, senza esperienza né classifica
    async deck(b, p) { await limit('d' + p.id, 40, 3600); if (!okMode(b.mode)) throw new Fail('Modalità sconosciuta'); await questions(); const s = E.newRoom('', b.mode, okOpts(b.opts), 0); return { deck: E.pickDeck(pool.filter(solo), s, (p.seenq || []).slice().reverse(), R) }; },

    async board(b, p) {
      const all = b.scope === 'all', fr = b.scope === 'friends';
      const rows = await sql`with t as (select pid, sum(pts)::bigint pts from app.scores where ${all ? sql`true` : sql`week = date_trunc('week', now() at time zone 'Europe/Rome')::date`} ${fr ? sql`and (pid = ${p.id} or pid in (select case when a = ${p.id} then b else a end from app.friends where ok and (a = ${p.id} or b = ${p.id})))` : sql``} group by pid), r as (select pid, pts, rank() over (order by pts desc)::int r from t join app.players u on u.id = t.pid and u.username is not null) select r.r, r.pts::float8 pts, p.id, p.name, p.profile->'av' av from r join app.players p on p.id = r.pid where r.r <= 50 or r.pid = ${p.id} order by r.r, p.name limit 60`;
      return { rows: rows.map(x => ({ ...x, me: x.id === p.id })) };
    },
    async friends(_, p) {
      const rows = await sql`select f.a, f.ok, p.id, p.name, p.profile->'av' av, (p.profile->>'xp')::int xp from app.friends f join app.players p on p.id = case when f.a = ${p.id} then f.b else f.a end where f.a = ${p.id} or f.b = ${p.id} order by p.name`;
      const f = x => ({ id: x.id, name: x.name, av: x.av, lv: levelOf(x.xp) }); return { friends: rows.filter(x => x.ok).map(f), asks: rows.filter(x => !x.ok && x.a !== p.id).map(f) };
    },
    async fadd(b, p) {
      await limit('f' + p.id, 30, 3600); const [q] = await sql`select id, name from app.players where code = ${str(b.code).trim().toUpperCase()}`; if (!q) throw new Fail('Nessuno ha questo codice'); if (q.id === p.id) throw new Fail('Questo è il tuo codice');
      return sql.begin(async t => {
        await t`select pg_advisory_xact_lock(hashtext(${[p.id, q.id].sort().join()}))`;
        const [o] = await t`update app.friends set ok = true where a = ${q.id} and b = ${p.id} returning ok`; if (o) return { msg: `Tu e ${q.name} ora siete amici` };
        const [n] = await t`insert into app.friends (a, b) values (${p.id}, ${q.id}) on conflict do nothing returning ok`; return { msg: n ? `Richiesta mandata a ${q.name}` : 'Richiesta già mandata' };
      });
    },
    async fok(b, p) { if (!isId(b.id)) throw new Fail('Richiesta non valida'); if (b.yes) { const [k] = await sql`update app.friends set ok = true where a = ${b.id} and b = ${p.id} returning ok`; if (k) await sql`delete from app.friends where a = ${p.id} and b = ${b.id}`; } else await sql`delete from app.friends where (a = ${b.id} and b = ${p.id}) or (a = ${p.id} and b = ${b.id})`; return {}; },
    async invite(b, p) {
      if (!isId(b.id)) throw new Fail('Amico non valido'); await limit('i' + p.id, 60, 3600); const code = code4(b.code);
      const [f] = await sql`select 1 from app.friends where ok and ((a = ${p.id} and b = ${b.id}) or (a = ${b.id} and b = ${p.id}))`; if (!f) throw new Fail('Non siete amici');
      const [r] = await sql`insert into app.invites (pid, code, name) select ${b.id}, code, ${p.name} from app.rooms where code = ${code} and (state->'players' ? ${p.id} or state->>'tv' = ${p.id}) on conflict (pid, code) do update set at = now(), name = excluded.name returning code`; if (!r) throw new Fail('Questa stanza non esiste più'); return {};
    },
    async invites(_, p) { return { invites: await sql`select i.code, i.name from app.invites i join app.rooms r using (code) where i.pid = ${p.id} and r.phase = 'lobby' and i.at > now() - interval '10 minutes' order by i.at desc limit 3` }; },
  };
  const OPEN = new Set(['signup', 'login']), bucket = new Map();
  return async function handle(b, ip, now = Date.now()) {
    try {
      if (!b || typeof b !== 'object' || typeof b.f !== 'string' || !Object.hasOwn(F, b.f)) return { err: 'Richiesta non valida' };
      const k = typeof b.tok === 'string' ? b.tok : ip, sl = Math.floor(now / 10000), c = bucket.get(k); if (bucket.size > 20000) bucket.clear();
      if (c?.sl === sl) { if (++c.n > 200) return { err: 'Vai troppo veloce' }; } else bucket.set(k, { sl, n: 1 });
      const p = OPEN.has(b.f) ? null : await who(b.tok); return await F[b.f](b, p, hex((await sha('rb' + ip)).slice(0, 8)), now) || {};
    } catch (e) { if (e instanceof Fail) return { err: e.message, ...e.x }; console.error(b?.f, e); return { err: 'Qualcosa è andato storto. Riprova.' }; }
  };
}
