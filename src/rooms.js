// Dati sul dispositivo, chiamate al server e le due "stanze" (locale e online) che l'interfaccia usa allo stesso modo.
import * as E from './engine.js';
import { newProfile, rollDay, buy, setAvatar, claimDaily, claimMission, award, CATS, MODES, MISSIONS, BADGES } from './meta.js';
import QS from 'virtual:questions';

const KEY = 'ribalta1', API = __ONLINE__ ? (import.meta.env.VITE_API || '') : '';
export const online = !!API;
// Orologio che non salta se qualcuno cambia l'ora del telefono a metà partita
const clock = () => performance.timeOrigin + performance.now();
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const cleanName = n => Array.from(String(n || '').normalize('NFKC').replace(/[\u115F\u1160\u3164\uFFA0]/g, '').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, 14).join('').trim();

// ---- Memoria del dispositivo: tutto ciò che si legge viene controllato, dati rovinati non bloccano il gioco ----
const obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {}, num = (x, d = 0) => Number.isFinite(x) && x >= 0 ? Math.floor(x) : d;
function fixProfile(p) {
  if (!p || typeof p !== 'object' || !cleanName(p.name)) return null;
  const n = newProfile(cleanName(p.name)), st = obj(p.st), day = obj(p.day);
  n.xp = num(p.xp); n.coins = num(p.coins, 100); n.code = p.code; n.user = p.user; if (p.intro) n.intro = 1;
  n.own = (Array.isArray(p.own) ? p.own : []).filter(x => typeof x === 'string'); n.badges = (Array.isArray(p.badges) ? p.badges : []).filter(b => BADGES[b]);
  for (const k in n.st) if (typeof n.st[k] === 'number') n.st[k] = num(st[k]);
  for (const c in obj(st.cat)) if (CATS[c] && Array.isArray(st.cat[c])) n.st.cat[c] = [num(st.cat[c][0]), num(st.cat[c][1])];
  for (const m in obj(st.modes)) if (MODES[m]) n.st.modes[m] = 1;
  n.day = { d: typeof day.d === 'string' ? day.d : '', last: typeof day.last === 'string' ? day.last : '', n: num(day.n), m: (Array.isArray(day.m) ? day.m : []).filter(m => m && MISSIONS[m.id]).map(m => ({ id: m.id, v: num(m.v), set: Array.isArray(m.set) ? m.set : [], done: !!m.done })) };
  if (!n.day.m.length) n.day.d = '';
  setAvatar(n, obj(p.av)); return n;
}
const read = () => {
  let x = {}; try { x = obj(JSON.parse(localStorage.getItem(KEY))); } catch { /* illeggibile: si riparte puliti */ }
  const set = obj(x.set), d = { set: { sfx: set.sfx !== false, music: set.music !== false, calm: !!set.calm }, seen: (Array.isArray(x.seen) ? x.seen : []).filter(i => typeof i === 'string' || typeof i === 'number'), recs: {}, p: fixProfile(x.p) };
  for (const k in obj(x.recs)) if (MODES[k]) d.recs[k] = num(x.recs[k]);
  d.done = (Array.isArray(x.done) ? x.done : []).filter(i => typeof i === 'string').slice(-20);
  d.sid = typeof x.sid === 'string' ? x.sid : Math.random().toString(36).slice(2); d.tok = typeof x.tok === 'string' ? x.tok : null; d.room = typeof x.room === 'string' ? x.room : null; d.join = typeof x.join === 'string' && /^[A-Z0-9]{4}$/.test(x.join) ? x.join : null; d.film = typeof x.film === 'string' ? x.film : ''; d.known = typeof x.known === 'string' ? cleanName(x.known) : '';
  if (Array.isArray(x.names) && x.names.every(n => n && CATS[n.m])) d.names = x.names.map(n => ({ name: cleanName(n.name), m: n.m }));
  const g = x.game; if (g && g.s && g.s.players && MODES[g.s.mode] && Array.isArray(g.humans) && g.humans.length && g.humans.every(h => g.s.players[h]) && Array.isArray(g.s.deck) && Array.isArray(g.s.plan) && Number.isFinite(g.t) && Date.now() - g.w < 216e5) d.game = g;
  return d;
};
export const db = read();
export const saveDb = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* memoria non disponibile: si gioca lo stesso */ } };
export const wipe = () => { for (const k of Object.keys(db)) delete db[k]; try { localStorage.removeItem(KEY); } catch { /* ignora */ } Object.assign(db, read()); };
// Due schede aperte: quella ferma riprende i progressi fatti nell'altra
export const watch = fn => addEventListener('storage', e => { if (e.key !== KEY) return; const g = db.game; Object.assign(db, read()); if (g && !db.game) db.game = null; fn(); });
export const roll = () => { if (!online && db.p && db.p.day.d !== today()) { rollDay(db.p, today(), db.sid); saveDb(); return true; } return false; };

// ---- Profilo: sul dispositivo (artefatto) o sul server (versione online) ----
const local = {
  me: () => {}, seen: () => { db.p.intro = 1; }, save: a => { if (a.name) db.p.name = cleanName(a.name) || db.p.name; if (a.av) setAvatar(db.p, a.av); },
  buy: a => buy(db.p, a.kind, a.id), mission: a => { claimMission(db.p, a.id); }, daily: () => { claimDaily(db.p, today()); },
};
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function call(f, a = {}) {
  if (!online) {
    if (f === 'guest') { db.p = newProfile(cleanName(a.name) || 'Artista'); setAvatar(db.p, a.av || {}); roll(); saveDb(); return { me: db.p }; }
    if (!db.p) return { err: 'Nessun profilo' };
    roll(); const err = local[f]?.(a); saveDb(); return err ? { err } : { me: db.p };
  }
  // Le azioni di gioco si possono ripetere senza danni: il server riconosce i doppioni
  const [ms, tries] = f === 'state' ? [3500, 1] : f === 'act' ? [4500, a.a?.t === 'answer' || a.a?.t === 'atk' ? 4 : 2] : [9000, 2];
  for (let k = 1; ; k++) {
    const t0 = clock(), c = new AbortController(), to = setTimeout(() => c.abort(), ms);
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', ...(import.meta.env.VITE_KEY ? { apikey: import.meta.env.VITE_KEY } : {}) }, body: JSON.stringify({ f, tok: db.tok, ...a }), signal: c.signal });
      const j = await r.json(); j.rtt = clock() - t0; j.got = clock();
      if (j.tok) db.tok = j.tok; if (j.me) db.p = j.me; if (j.code401) { db.tok = null; db.p = null; db.room = null; }
      if (j.tok || j.me || j.code401) saveDb();
      return j;
    } catch {
      if (k >= tries) return { err: 'Connessione assente. Riprova.', net: true };
      await wait(200 * k);
    } finally { clearTimeout(to); }
  }
}

class Base {
  constructor() { this.fns = new Set(); this.v = null; this.m = null; }
  on(f) { this.fns.add(f); return () => this.fns.delete(f); }
  emit() { this.fns.forEach(f => f()); }
}
export class LocalRoom extends Base {
  constructor({ mode, opts, humans, bots = [], lv = 1, saved }) {
    super(); this.local = true; this.paused = 0; LocalRoom.cur = this;
    if (saved) { Object.assign(this, { s: saved.s, humans: saved.humans, turn: saved.turn }); this.off = clock() - saved.t; this.paused = saved.t; } else {
      this.off = 0; this.humans = humans.map(h => h.id);
      this.s = E.newRoom('', mode, { ...opts, hold: humans.length > 1 }, this.now());
      humans.forEach(h => E.join(this.s, h, this.now()));
      bots.forEach(m => E.act(this.s, this.humans[0], { t: 'bot', m, lv }, this.now()));
    }
    this.hold = this.s.hold; this.id = this.humans[0]; this.iv = setInterval(() => this.loop(), 80);
    this.vis = () => { if (document.hidden) this.pause(true); }; this.hide = () => this.persist();
    document.addEventListener('visibilitychange', this.vis); addEventListener('pagehide', this.hide); if (saved) try { this.sync(); } catch (e) { this.close(); throw e; }
  }
  now() { return this.paused || clock() - this.off; }
  pause(on) {
    if (on && !this.paused && this.s.phase !== 'podium' && this.s.phase !== 'lobby') { this.paused = clock() - this.off; this.persist(); } else if (!on && this.paused) { this.off = clock() - this.paused; this.paused = 0; }
    this.emit();
  }
  async begin() {
    let deck;
    if (online) { const r = await call('deck', { mode: this.s.mode, opts: { rounds: this.s.rounds, cats: this.s.cats, diff: this.s.diff, wheel: this.s.wheel, nteams: this.s.nteams } }); if (r.err) return r.err; deck = r.deck; } else deck = E.pickDeck(QS, this.s, db.seen);
    const err = E.start(this.s, deck, this.now()); if (err) return err;
    this.s.gid = Math.random().toString(36).slice(2); this.turn = null; this.aw = null; this.rec = false; const ids = deck.slice(0, this.s.mode === 'attack' ? 20 : this.s.plan.length).map(q => q.id);
    db.seen = [...db.seen.filter(x => !ids.includes(x)), ...ids].slice(-300); this.sync(); this.persist(); return null;
  }
  persist() { if (this.dead) return; db.game = this.s.phase === 'podium' || this.s.phase === 'lobby' ? null : { s: this.s, humans: this.humans, turn: this.turn, t: this.now(), w: Date.now() }; this.saved = clock(); saveDb(); }
  // Una partita salvata e rovinata non deve bloccare lo schermo né tornare dopo la ricarica
  loop() { if (this.paused || this.dead) return; try { this.step(); } catch (e) { console.warn(e); this.fail(); } }
  fail() { this.close(); this.gone = 'Questa partita si è rovinata e non si può riprendere'; this.emit(); }
  step() {
    const s = this.s, now = this.now(); this.humans.forEach(h => { if (s.players[h]) s.players[h].seen = now; });
    const ph = s.phase + s.i; let ch = E.tick(s, now);
    if (this.hold && s.phase === 'question') {
      if (!this.turn || this.turn.i !== s.i) { this.turn = { i: s.i, id: this.nextUp(), st: 'hand' }; ch = true; }
      if (this.turn.st === 'ask' && now > this.turn.at + E.qTime(s)) { this.answer(null, E.qTime(s)); ch = true; }
      if (this.turn.st === 'ask' && s.type === 'fog') ch = true;
    } else if (s.phase === 'question' && s.type === 'fog') ch = true;
    if (ph !== s.phase + s.i) { this.finish(); this.persist(); } else if ((s.phase === 'question' || s.phase === 'attack') && clock() - (this.saved || 0) > 1000) this.persist();
    if (ch) this.sync();
  }
  finish() {
    if (this.s.phase !== 'podium' || this.aw) return;
    if (this.hold || !db.p || db.done.includes(this.s.gid)) this.aw = { none: true }; // già premiata in un'altra scheda, o profilo cancellato
    else { db.done.push(this.s.gid); const x = E.summary(this.s, this.id); this.aw = x ? award(db.p, x, today()) : { none: true }; this.rec = !!x && x.score > (db.recs[this.s.mode] || 0); if (this.rec) db.recs[this.s.mode] = x.score; }
    saveDb();
  }
  nextUp() { return this.humans.find(h => this.s.players[h]?.alive && !this.s.players[h].left && !this.s.ans[h]); }
  ready() { if (this.paused || this.turn?.st !== 'hand') return; this.turn.st = 'ask'; this.turn.at = this.now(); this.persist(); this.sync(); }
  answer(c, ms) {
    const s = this.s, id = this.hold ? this.turn.id : this.id;
    const r = E.act(s, id, { t: 'answer', c, i: s.i, ...(this.hold ? { ms } : {}) }, this.now());
    if (this.hold && s.phase === 'question') { const n = this.nextUp(); if (n) this.turn = { i: s.i, id: n, st: 'hand' }; }
    this.persist(); return r;
  }
  async act(a) {
    const s = this.s, now = this.now(), ph = s.phase + s.i; let r;
    if (this.paused || this.dead) return { err: '' };
    if (a.t === 'again') { // la richiesta delle domande può fallire: si può ritentare
      if (this.starting) return { err: '' }; this.starting = true; if (s.phase === 'podium') E.act(s, this.id, a, now);
      const e = await this.begin(); this.starting = false; return e ? { err: e } : { ok: true };
    }
    if (a.t === 'answer') { if (this.hold && (this.turn?.st !== 'ask' || now - this.turn.at < 150)) return { err: '' }; r = this.answer(a.c, this.hold ? now - this.turn.at : 0); } else r = E.act(s, this.hold && this.turn && s.phase === 'question' ? this.turn.id : this.id, a, now);
    if (ph !== s.phase + s.i) { this.finish(); this.persist(); }
    this.sync(); return r;
  }
  sync() {
    const s = this.s, now = this.now(), h = this.hold && s.phase === 'question' && this.turn; this.me = h ? this.turn.id : this.id;
    this.v = E.view(s, h && this.turn.at ? s.at + now - this.turn.at : now); this.m = E.mine(s, this.me); if (this.aw) this.m.aw = this.aw;
    this.qAt = h ? this.turn.at : s.at; this.qEnd = s.phase === 'question' ? this.qAt + E.qTime(s) : s.end; this.emit();
  }
  close() { this.dead = true; clearInterval(this.iv); document.removeEventListener('visibilitychange', this.vis); removeEventListener('pagehide', this.hide); db.game = null; saveDb(); }
}

let rt = null;
async function socket() {
  if (!import.meta.env.VITE_RT) return null;
  if (!rt) { const { RealtimeClient } = await import('@supabase/realtime-js'); rt = new RealtimeClient(import.meta.env.VITE_RT, { params: { apikey: import.meta.env.VITE_KEY } }); rt.connect(); }
  return rt;
}
export class OnlineRoom extends Base {
  constructor(r) {
    super(); this.code = r.code; this.off = 0; this.best = 1e9; this.live = false; this.last = clock(); this.want = 0; this.take(r); this.id = this.me = r.pid; db.room = r.code; saveDb();
    this.vis = () => { if (!document.hidden) { this.best = 1e9; this.refresh(); } }; document.addEventListener('visibilitychange', this.vis);
    // Il canale avvisa solo che c'è una versione nuova: i dati arrivano sempre dal server, ognuno i suoi
    socket().then(c => { if (!c || this.dead || !r.ch) return; this.ch = c.channel('room:' + r.ch); this.ch.on('broadcast', { event: 'v' }, m => { if (m.payload?.n > this.v.v) this.want = m.payload.n; }).subscribe(st => { this.live = st === 'SUBSCRIBED'; if (this.live) this.refresh(); /* recupera gli avvisi persi prima dell'iscrizione */ }); }).catch(() => {});
    this.lag = 30 + Math.random() * 150; this.iv = setInterval(() => this.loop(), 60);
  }
  now() { return clock() + this.off; }
  take(r) {
    if (!r.v || (this.v && (r.v.v < this.v.v || (r.v.v === this.v.v && r.v.now < this.v.now)))) return;
    const off = r.v.now + r.rtt / 2 - r.got;
    if (r.rtt < this.best + 50 || Math.abs(off - this.off) > r.rtt / 2 + 300) { this.best = Math.min(this.best, r.rtt); this.off = off; }
    this.v = r.v; this.lost = false; this.m = r.m; this.qAt = this.v.at; this.qEnd = this.v.end; this.emit();
  }
  loop() {
    const n = this.now(), v = this.v, q = clock() - this.last;
    const due = v.end && n > v.end + (['question', 'attack'].includes(v.phase) ? 410 : 0) + this.lag;
    const every = v.phase === 'question' && v.type === 'fog' ? 900 : v.phase === 'attack' ? 3000 : this.live ? 9000 : 1200;
    if ((due && q > 500) || (this.want > v.v && q > 300) || q > every) this.refresh();
  }
  async refresh() {
    if (this.busy || this.dead) return; this.busy = true; this.last = clock(); const r = await call('state', { code: this.code }); this.busy = false; if (this.dead) return;
    if (r.gone || r.code401) { this.gone = r.err; db.room = null; saveDb(); this.emit(); } else if (r.net) { this.lost = true; this.emit(); } else this.take(r);
  }
  async act(a) { const r = await call('act', { code: this.code, a }); if (!this.dead) { if (r.net) { this.lost = true; this.emit(); } this.take(r); } return r; }
  close() { this.dead = true; db.room = null; saveDb(); clearInterval(this.iv); document.removeEventListener('visibilitychange', this.vis); try { this.ch?.unsubscribe(); } catch { /* già chiuso */ } }
}
export const botNames = Object.keys(CATS);
