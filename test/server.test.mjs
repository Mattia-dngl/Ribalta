import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import postgres from 'postgres'; import { makeApi } from '../server/api.js';
const sql = postgres(process.env.DATABASE_URL, { max: 20 }), api = makeApi(sql); after(() => sql.end());
let ipn = 0, clock = null; const T = () => clock ?? Date.now(); const ip = () => 'ip' + process.pid + '-' + ipn++;
const call = (u, f, a = {}, now = T()) => api({ f, tok: u?.tok, ...a }, u?.ip || 'x', now);
const user = async (name = 'Vale') => { const u = { ip: ip() }, r = await api({ f: 'guest', name, av: { m: 'sport' } }, u.ip); assert.ok(r.tok, JSON.stringify(r)); u.tok = r.tok; u.me = r.me; return u; };
const Q = async id => (await sql`select o from app.questions where id = ${id}`)[0].o[0];

test('accesso, account e sessioni', async () => {
  const u = await user(), n = 'u' + Date.now(); assert.equal(u.me.name, 'Vale'); assert.equal((await call({ tok: 'x' }, 'me')).code401, true); assert.ok((await call(u, 'register', { user: n, pw: 'corta' })).err);
  assert.equal((await call(u, 'register', { user: n, pw: 'lunghissima1' })).me.user, n); const v = await user(); assert.match((await call(v, 'register', { user: n.toUpperCase(), pw: 'lunghissima1' })).err, /preso/);
  assert.ok((await api({ f: 'login', user: n, pw: 'sbagliata' }, 'z' + n)).err); const l = await api({ f: 'login', user: n, pw: 'lunghissima1' }, 'z' + n); assert.equal(l.me.code, u.me.code);
  for (let i = 0; i < 12; i++) await api({ f: 'login', user: n, pw: 'no' }, 'z' + n); assert.match((await api({ f: 'login', user: n, pw: 'lunghissima1' }, 'z' + n)).err, /Troppi/);
  await call(u, 'logout'); assert.ok((await call(u, 'me')).code401);
});
test('richieste assurde non rompono nulla', async () => {
  const u = await user(); for (const b of [null, 1, [], {}, { f: 'constructor' }, { f: '__proto__' }, { f: 'state', tok: u.tok }, { f: 'state', tok: u.tok, code: { a: 1 } }, { f: 'join', tok: u.tok, code: "';--" }, { f: 'act', tok: u.tok, code: 'ZZZZ', a: null }, { f: 'create', tok: u.tok, mode: 'boh' }, { f: 'create', tok: u.tok, mode: '__proto__' }, { f: 'buy', tok: u.tok, kind: '__proto__', id: 'x' }, { f: 'fok', tok: u.tok, id: 5 }, { f: 'invite', tok: u.tok, id: 'x' }, { f: 'save', tok: u.tok, av: 'x' }, { f: 'save', tok: u.tok, name: '<script>' }, { f: 'guest', name: '   ' }]) { const r = await api(b, 'y'); assert.ok(r && typeof r === 'object'); if (b?.f !== 'save') assert.ok(r.err, JSON.stringify(b)); assert.doesNotMatch(r.err || '', /andato storto/, JSON.stringify(b)); }
});
test('partita a 8: risposte simultanee, stessi dati per tutti, premi una volta sola', async () => {
  const us = await Promise.all(Array.from({ length: 8 }, (_, i) => user('Gio' + i))), h = us[0]; clock = Date.now();
  const { code } = await call(h, 'create', { mode: 'classic' }); const j = await Promise.all(us.slice(1).map(u => call(u, 'join', { code }))); assert.ok(j.every(r => r.v), JSON.stringify(j.map(r => r.err))); await call(h, 'act', { code, a: { t: 'opts', o: { rounds: 4 } } });
  assert.ok((await call(us[1], 'act', { code, a: { t: 'start' } })).err); const st = await Promise.all([1, 2, 3].map(() => call(h, 'act', { code, a: { t: 'start' } }))); assert.ok(st.every(r => !r.err && r.v.no === 1), 'avviata una volta sola');
  for (let i = 0; i < 4; i++) {
    let r = await call(h, 'state', { code }); clock = r.v.end + 1; r = await call(h, 'state', { code }); assert.equal(r.v.phase, 'question'); assert.ok(!('a' in r.v.q)); const right = await Q(r.v.q.id), c = r.v.q.o.indexOf(right); clock += 2000;
    const an = await Promise.all(us.flatMap((u, k) => [call(u, 'act', { code, a: { t: 'answer', i, c: k % 2 ? c : (c + 1) % 4, ms: 0 } }), call(u, 'act', { code, a: { t: 'answer', i, c: k % 2 ? c : (c + 1) % 4 } })])); assert.ok(an.every(x => !x.err)); assert.ok(an.every(x => x.v.players.every(q => q.tot <= i + 1)), 'una risposta a testa');
    const vs = await Promise.all(us.map(u => call(u, 'state', { code }))); assert.ok(vs.every(x => x.v.phase === 'reveal' && JSON.stringify(x.v.players) === JSON.stringify(vs[0].v.players)));
    assert.equal(new Set(vs[0].v.players.map(p => p.score)).size, 2); clock = vs[0].v.end + 1;
  }
  const e = await Promise.all(us.map(u => call(u, 'state', { code }))); assert.ok(e.every(x => x.v.phase === 'podium' && x.m.aw.xp > 0)); await call(h, 'state', { code }); clock = null;
  const m = await call(us[1], 'me'); assert.equal(m.me.st.g, 1); assert.equal(m.me.st.ok, 4); const b = await call(us[1], 'board', { scope: 'week' }); assert.ok(b.rows.find(x => x.me).pts === e[0].v.players.find(p => p.name === 'Gio1').score);
});
test('chi esce, chi sparisce, chi rientra; il capocomico passa', async () => {
  const [a, b, c] = await Promise.all([user('A1'), user('B1'), user('C1')]); clock = Date.now(); const { code } = await call(a, 'create', { mode: 'classic' }); await call(b, 'join', { code }); await call(c, 'join', { code }); await call(a, 'act', { code, a: { t: 'start' } });
  let r = await call(b, 'state', { code }); clock = r.v.end + 1; await call(a, 'leave', { code }); r = await call(b, 'state', { code }); assert.notEqual(r.v.host, a.id); assert.equal(r.v.host, r.pid === r.v.host ? r.pid : r.v.players.find(p => p.name === 'C1').id);
  assert.equal(r.v.phase, 'question'); clock += 31000; r = await call(b, 'state', { code }); r = await call(b, 'state', { code }); assert.ok(r.v.players.find(p => p.name === 'C1').away || r.v.phase !== 'question'); // C sparito: non blocca
  const back = await call(a, 'join', { code }); assert.ok(back.v && !back.v.players.find(p => p.name === 'A1').left); await Promise.all([a, b, c].map(u => call(u, 'leave', { code }))); assert.ok((await call(a, 'state', { code })).gone); clock = null;
});
test('sfida pubblica: due sconosciuti finiscono insieme e parte da sola', async () => {
  await sql`delete from app.rooms`; const us = await Promise.all(Array.from({ length: 6 }, () => user())); clock = Date.now(); const rs = []; for (const u of us.slice(0, 2)) rs.push(await call(u, 'quick', { mode: 'duel' })); assert.equal(rs[0].code, rs[1].code); const t = await call(us[2], 'quick', { mode: 'duel' }); assert.notEqual(t.code, rs[0].code);
  const s = await call(us[0], 'state', { code: rs[0].code }); assert.ok(s.v.end); clock = s.v.end + 1; assert.equal((await call(us[1], 'state', { code: rs[0].code })).v.phase, 'intro'); clock = null;
});
test('schermo grande: conduce senza giocare e non passa la mano', async () => {
  const [tv, a, b] = await Promise.all([user('TV'), user('A2'), user('B2')]); const { code, m } = await call(tv, 'create', { mode: 'classic', opts: { screen: true } }); assert.equal(m, null); await call(a, 'join', { code }); await call(b, 'join', { code }); let r = await call(tv, 'act', { code, a: { t: 'start' } }); assert.ok(!r.err, r.err); assert.equal(r.v.players.length, 2); assert.equal(r.v.phase, 'intro'); assert.ok((await call(tv, 'act', { code, a: { t: 'answer', c: 0, i: 0 } })).err);
});
test('amici, inviti, cancellazione', async () => {
  const [a, b] = await Promise.all([user('Ada'), user('Bea')]); await call(a, 'fadd', { code: b.me.code }); const f = await call(b, 'friends'); assert.equal(f.asks.length, 1); await call(b, 'fok', { id: f.asks[0].id, yes: true }); const g = await call(a, 'friends'); assert.equal(g.friends[0].name, 'Bea');
  const { code } = await call(a, 'create', { mode: 'mix' }); assert.deepEqual(await call(a, 'invite', { code, id: g.friends[0].id }), {}); assert.equal((await call(b, 'invites')).invites[0].code, code); await call(b, 'delete'); assert.equal((await call(a, 'friends')).friends.length, 0); assert.ok((await call(b, 'me')).code401);
});
test('missioni e gettoni: due richieste insieme pagano una volta', async () => { const a = await user(); await Promise.all([1, 2, 3, 4].map(() => call(a, 'daily'))); assert.equal((await call(a, 'me')).me.coins, 120); const r = await Promise.all([1, 2, 3].map(() => call(a, 'buy', { kind: 'hat', id: 'party' }))); assert.equal(r.filter(x => !x.err).length, 1); assert.equal((await call(a, 'me')).me.coins, 40); });

test('server appena acceso, poche connessioni, tante partite insieme: non si blocca', async () => {
  const us = await Promise.all(Array.from({ length: 12 }, () => user())), s2 = postgres(process.env.DATABASE_URL, { max: 3 }), cold = makeApi(s2);
  const r = await Promise.race([Promise.all(us.map(u => cold({ f: 'solo', tok: u.tok, mode: 'classic' }, u.ip, Date.now()))), new Promise(x => setTimeout(() => x(null), 8000))]); await s2.end({ timeout: 1 }); assert.ok(r, 'bloccato'); assert.ok(r.every(x => x.v?.phase === 'intro'));
});
test('ricerche contemporanee: tutti nella stessa sala, ripetere non duplica', async () => {
  await sql`delete from app.rooms`; const us = await Promise.all(Array.from({ length: 10 }, () => user())), r = await Promise.all(us.map(u => call(u, 'quick', { mode: 'classic' }))); assert.equal(new Set(r.map(x => x.code)).size, 1); assert.equal((await call(us[0], 'quick', { mode: 'classic' })).code, r[0].code); assert.equal((await call(us[0], 'state', { code: r[0].code })).v.players.length, 10);
});
test('chi esce resta fuori finché non rientra; avvio ripetuto senza errori', async () => {
  const [a, b, c] = await Promise.all([user(), user(), user()]), { code } = await call(a, 'create', { mode: 'classic' }); await call(b, 'join', { code }); await call(c, 'join', { code }); await call(a, 'act', { code, a: { t: 'start' } }); assert.ok(!(await call(a, 'act', { code, a: { t: 'start' } })).err);
  await call(b, 'leave', { code }); assert.ok((await call(b, 'state', { code })).gone); assert.ok((await call(a, 'state', { code })).v.players.find(p => p.left)); assert.ok((await call(b, 'join', { code })).v);
});
test('nomi: niente parolacce, sì ai cognomi innocenti', async () => { for (const n of ['Ignazio', 'Montenegro', 'Troiano', 'Negroni', 'José', '日本']) assert.equal((await user(n)).me.name, n); for (const n of ['stronzo', 'C4zzo'.replace('4', 'a'), 'hitler']) assert.ok((await api({ f: 'guest', name: n }, ip())).err, n); });
test('amicizie incrociate nello stesso istante: una sola amicizia', async () => { const [a, b] = await Promise.all([user('Uno'), user('Due')]); await Promise.all([call(a, 'fadd', { code: b.me.code }), call(b, 'fadd', { code: a.me.code })]); const f = await call(a, 'friends'); assert.equal(f.friends.length, 1); assert.equal(f.asks.length, 0); });
test('mazzo per passa il telefono: solo con accesso e modalità valida', async () => { const u = await user(), r = await call(u, 'deck', { mode: 'classic', opts: { rounds: 8 } }); assert.equal(r.deck.length, 12); assert.ok((await call(u, 'deck', { mode: 'x' })).err); assert.ok((await api({ f: 'deck', mode: 'classic' }, 'x')).code401); });
test('niente soluzioni dal mazzo locale: domande diverse da quelle delle stanze', async () => {
  const u = await user(), ids = new Set(); for (let i = 0; i < 12; i++) for (const q of (await call(u, 'deck', { mode: 'attack', opts: {} })).deck) ids.add(q.id);
  for (let i = 0; i < 12; i++) { const r = await call(u, 'solo', { mode: 'classic', opts: { rounds: 20 } }), [x] = await sql`select state from app.rooms where code = ${r.code}`; assert.ok(x.state.deck.every(q => !ids.has(q.id))); assert.equal(x.state.plan.length, 20); }
  for (const cat of ['sport', 'attualita']) for (const f of ['solo', 'deck']) { const r = await call(u, f, { mode: 'classic', opts: { rounds: 10, cats: [cat] } }); assert.ok(r.v ? r.v.rounds === 10 : r.deck.length >= 10, f + cat); }
});
test('nomi: varianti offensive respinte, cognomi veri accettati', async () => { for (const n of ['c4zzo', 'càzzo', 'coglione', 'troiona', 'porcodio', 'testadicazzo', 'c a z z o', 'str0nzo', 'negro', 'vaffanculo']) assert.ok((await api({ f: 'guest', name: n }, ip())).err, n); for (const n of ['Cazzola', 'Negri Sala', 'Bitchi', 'Shitake', 'Cazzaniga', 'Montenegro', 'Ignazio', 'Penelope', 'Culotta', 'Cocò']) assert.ok((await api({ f: 'guest', name: n }, ip())).tok, n); });
test('dati malformati ovunque: mai un errore interno', async () => { const u = await user(), { code } = await call(u, 'create', { mode: 'classic' }), w = [{ toString: 1 }, [], null, true, -1, 1e99, '\0', { a: 1 }]; for (const x of w) for (const b of [{ f: 'create', mode: x }, { f: 'create', mode: 'classic', opts: { rounds: x, nteams: x, diff: x, cats: [x], wheel: x } }, { f: 'solo', mode: 'mix', bots: [x], lv: x }, { f: 'deck', mode: 'mix', opts: x }, ...['opts', 'bot', 'team', 'kick', 'answer', 'atk', 'bet', 'target', 'emote'].map(t => ({ f: 'act', code, a: { t, o: { rounds: x, mode: x }, m: x, lv: x, id: x, c: x, i: x, v: x, e: x, team: x } })), { f: 'board', scope: x }, { f: 'register', user: x, pw: x }, { f: 'save', av: { m: x, hat: x } }]) assert.doesNotMatch((await call(u, b.f, b)).err || '', /andato storto/, JSON.stringify(b)); });
test('registrazione ripetuta dopo una conferma persa: nessun errore', async () => { const u = await user(), n = 'r' + Date.now(); await call(u, 'register', { user: n, pw: 'lunghissima1' }); assert.equal((await call(u, 'register', { user: n, pw: 'lunghissima1' })).me.user, n); assert.ok((await call(u, 'register', { user: n, pw: 'diversissima' })).err); });
