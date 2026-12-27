import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import postgres from 'postgres'; import { makeApi } from '../server/api.js';
const sql = postgres(process.env.DATABASE_URL, { max: 20 }), api = makeApi(sql); after(() => sql.end());
let ipn = 0, clock = null; const T = () => clock ?? Date.now(); const ip = () => 'ip' + process.pid + '-' + ipn++;
const call = (u, f, a = {}, now = T()) => api({ f, tok: u?.tok, ...a }, u?.ip || 'x', now);
const PW = 'lunghissima1', key = n => n.normalize('NFKC').toLowerCase().replace(/[ _.'-]/g, '');
let un = 0; const signup = async (name, pw = PW) => { if (name) await sql`delete from app.players where username = ${key(name)}`; return api({ f: 'signup', name: name || 'V' + (Date.now() % 1e8).toString(36) + un++, pw, av: { m: 'sport' } }, ip()); };
const user = async (name, nuovo) => { const r = await signup(name), u = { ip: ip() }; assert.ok(r.tok, JSON.stringify(r)); u.tok = r.tok; u.me = r.me; if (!nuovo) await call(u, 'seen'); return u; };
const Q = async id => (await sql`select o from app.questions where id = ${id}`)[0].o[0];

test('registrazione: nome unico, suggerimenti, accesso, cambio nome e sessioni', async () => {
  const n = 'Elisa' + (Date.now() % 1e6), u = await user(n); assert.equal(u.me.name, n); assert.equal((await call({ tok: 'x' }, 'me')).code401, true);
  for (const x of [n, n.toUpperCase(), n.replace('sa', 'sa '), ' ' + n + ' ', n + '.']) { const r = await api({ f: 'signup', name: x, pw: 'unaltra password' }, ip()); assert.equal(r.err, 'Nome già preso', x); assert.ok(!r.tok); assert.ok(r.ideas.length >= 2); for (const i of r.ideas) assert.ok(i.length <= 14); }
  const alt = (await api({ f: 'signup', name: n, pw: 'unaltra password' }, ip())).ideas[1]; assert.equal((await api({ f: 'signup', name: alt, pw: PW }, ip())).me.name, alt);
  for (const w of ['', 'corta', null, 5, { a: 1 }]) assert.match((await api({ f: 'signup', name: 'Z' + n.slice(3), pw: w }, ip())).err, /almeno 6/);
  assert.equal((await api({ f: 'signup', name: n, pw: PW }, ip())).err, 'Nome già preso', 'nemmeno con la stessa password'); const w = await user(), z = 'z' + n;
  assert.equal((await call(w, 'save', { name: n })).err, 'Nome già preso'); assert.equal((await call(w, 'me')).me.name, w.me.name); const nn = 'N' + n.slice(4); assert.equal((await call(w, 'save', { name: nn })).me.name, nn); assert.equal((await api({ f: 'login', name: nn, pw: PW }, z)).me.code, w.me.code); assert.ok((await api({ f: 'login', name: w.me.name, pw: PW }, z)).err);
  assert.ok((await api({ f: 'login', name: n, pw: 'sbagliata' }, z)).err); assert.equal((await api({ f: 'login', name: n.toLowerCase(), pw: PW }, z)).me.code, u.me.code);
  for (let i = 0; i < 22; i++) await api({ f: 'login', name: n, pw: 'no' }, z); assert.match((await api({ f: 'login', name: n, pw: PW }, z)).err, /Troppi/);
  await call(u, 'logout'); assert.ok((await call(u, 'me')).code401); assert.ok((await api({ f: 'guest', name: 'Ospite' }, ip())).err, 'senza registrazione non si entra');
});
test('nomi imitati, scomposti, con simboli; niente punti da partite chiuse subito', async () => {
  const k = String(Date.now() % 1e6), n = 'Zoè' + k, a = await user(n); assert.equal((await api({ f: 'signup', name: n.normalize('NFD'), pw: 'password9' }, ip())).err, 'Nome già preso'); for (const x of [n + ' ❤️', n + '!', n.normalize('NFD')]) assert.equal((await api({ f: 'login', name: x, pw: PW }, ip())).me?.code, a.me.code, x);
  assert.ok((await api({ f: 'signup', name: 'Еlisa' + k, pw: PW }, ip())).err, 'E cirillica'); assert.ok((await api({ f: 'signup', name: '\u3164', pw: PW }, ip())).err); assert.match((await api({ f: 'signup', name: 'Q' + k, pw: 'è'.repeat(40) }, ip())).err, /troppo lunga/);
  await sql`update app.players set created = now() - interval '1 hour' where username = ${key(n)}`; assert.equal((await api({ f: 'signup', name: n, pw: PW }, ip())).err, 'Nome già preso', 'non si entra nel profilo altrui per caso');
  const b = await user(), { code } = await call(a, 'create', { mode: 'risk' }); await call(b, 'join', { code }); for (let i = 0; i < 5; i++) for (const t of ['start', 'end', 'again']) assert.ok(!(await call(a, 'act', { code, a: { t } })).err); const [w] = await sql`select count(*)::int n from app.scores where pid = ${a.me.id || null} or pid in (select id from app.players where username = ${key(n)})`; assert.equal(w.n, 0); assert.equal((await call(a, 'me')).me.st.g, 0);
});
test('stessa password e stesso nome da un altro telefono: non si entra nel profilo altrui', async () => {
  const n = 'Gemma' + Date.now() % 1e6, f = once => api({ f: 'signup', name: n, pw: '123456', once }, ip()), a = await f('a'.repeat(30)); assert.ok(a.tok); assert.equal((await f('b'.repeat(30))).err, 'Nome già preso'); assert.equal((await f()).err, 'Nome già preso'); assert.equal((await f('a'.repeat(30))).me?.code, a.me.code, 'conferma persa in rete');
  assert.ok((await api({ f: 'login', name: n, pw: '1'.repeat(80) }, ip())).err); for (const x of ['Сосо', 'Annա', 'ΑΝΝΑ']) assert.ok((await api({ f: 'signup', name: x, pw: PW }, ip())).err, x); const k = Date.now() % 1e4; assert.ok((await api({ f: 'signup', name: 'Дмитрий' + k, pw: PW }, ip())).tok);
});
test('due registrazioni identiche nello stesso istante: un solo profilo', async () => { const n = 'Gara' + (Date.now() % 1e6), r = await Promise.all(Array.from({ length: 8 }, (_, i) => api({ f: 'signup', name: n, pw: 'password' + i }, ip()))); assert.equal(r.filter(x => x.tok).length, 1); assert.equal(r.filter(x => x.err === 'Nome già preso').length, 7); });
test('squadre da 2, termina, rigioca, chiudi: codici diversi per partite diverse', async () => {
  const us = await Promise.all([1, 2, 3, 4, 5].map(() => user())), [a, b, c, d, e] = us, r = await call(a, 'create', { mode: 'teams', opts: { nteams: 2, tsize: 2 } }), code = r.v.code; assert.equal(r.v.max, 4); assert.match((await call(a, 'act', { code, a: { t: 'start' } })).err, /Servono|Manc/);
  const r2 = await call(e, 'create', { mode: 'teams', opts: { nteams: 3, tsize: 2 } }); assert.notEqual(r2.v.code, code);
  for (const x of [b, c]) await call(x, 'join', { code }); assert.match((await call(a, 'act', { code, a: { t: 'start' } })).err, /Manca ancora/); await call(d, 'join', { code }); assert.match((await call(e, 'join', { code })).err, /completo/);
  const v = (await call(a, 'state', { code })).v; assert.deepEqual([0, 1].map(t => v.players.filter(p => p.team === t).length), [2, 2]); assert.match((await call(b, 'act', { code, a: { t: 'team', team: 1 - v.players.find(p => p.name === b.me.name).team } })).err, /completo/); assert.ok((await call(b, 'act', { code, a: { t: 'end' } })).err);
  assert.equal((await call(a, 'act', { code, a: { t: 'start' } })).err, undefined); assert.ok((await call(a, 'act', { code, a: { t: 'close' } })).err); assert.ok((await call(c, 'act', { code, a: { t: 'end' } })).err, 'solo chi ha creato'); const f = await call(a, 'act', { code, a: { t: 'end' } }); assert.equal(f.v.phase, 'podium'); assert.equal(f.v.teams.length, 2);
  await call(b, 'leave', { code }); assert.deepEqual((await call(c, 'state', { code })).v.rank, f.v.rank, 'classifica congelata');
  assert.equal((await call(a, 'act', { code, a: { t: 'again' } })).v.phase, 'lobby'); await call(b, 'join', { code }); assert.equal((await call(a, 'act', { code, a: { t: 'start' } })).v.no, 2); await call(a, 'act', { code, a: { t: 'end' } });
  assert.ok((await call(c, 'act', { code, a: { t: 'close' } })).err); assert.ok(!(await call(a, 'act', { code, a: { t: 'close' } })).err); const g = await call(c, 'state', { code }); assert.ok(g.gone); assert.match(g.err, /chiusa/); assert.match((await call(e, 'join', { code })).err, /codice nuovo/); assert.equal((await call(e, 'state', { code: r2.v.code })).v.phase, 'lobby', 'l\'altra partita continua');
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
test('schermo grande: il testo della domanda arriva solo allo schermo; se sparisce torna sui telefoni', async () => {
  const [tv, a, b] = await Promise.all([user(), user(), user()]); assert.match((await call(tv, 'create', { mode: 'attack', opts: { screen: true } })).err, /schermo grande/);
  for (const mode of ['classic', 'fog', 'flip']) {
    const { code } = await call(tv, 'create', { mode, opts: { screen: true, wheel: false } }); await call(a, 'join', { code }); await call(b, 'join', { code }); assert.ok((await call(tv, 'act', { code, a: { t: 'opts', o: { mode: 'attack' } } })).err); await call(tv, 'act', { code, a: { t: 'start' } });
    const go = ph => sql`update app.rooms set state = jsonb_set(jsonb_set(state, '{end}', to_jsonb((extract(epoch from now()) * 1000 - 1000)::bigint)), '{at}', to_jsonb((extract(epoch from now()) * 1000 - 9000)::bigint)) where code = ${code} and state->>'phase' = ${ph}`;
    for (const ph of ['intro', 'question']) { await go(ph); const [t, p, j] = [await call(tv, 'state', { code }), await call(a, 'state', { code }), await call(b, 'join', { code })]; assert.equal(t.v.phase, ph === 'intro' ? 'question' : 'reveal', mode); assert.ok(t.v.q.q.length > 1); for (const x of [p, j]) { assert.equal(x.v.q.q, ''); assert.ok(!('more' in x.v.q)); assert.equal(x.v.q.o.length, 4); assert.deepEqual(x.v.q.o, t.v.q.o); } }
    await call(tv, 'leave', { code }); const z = await call(a, 'state', { code }); assert.equal(z.v.screen, false); assert.ok(z.v.q.q.length > 5);
  }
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
test('nomi: niente parolacce, sì ai cognomi innocenti', async () => { for (const n of ['Ignazio', 'Montenegro', 'Troiano', 'Negroni', 'José', '日本']) assert.equal((await user(n)).me.name, n); for (const n of ['stronzo', 'C4zzo'.replace('4', 'a'), 'hitler']) assert.ok((await signup(n)).err, n); });
test('amicizie incrociate nello stesso istante: una sola amicizia', async () => { const [a, b] = await Promise.all([user('Uno'), user('Due')]); await Promise.all([call(a, 'fadd', { code: b.me.code }), call(b, 'fadd', { code: a.me.code })]); const f = await call(a, 'friends'); assert.equal(f.friends.length, 1); assert.equal(f.asks.length, 0); });
test('mazzo per passa il telefono: solo con accesso e modalità valida', async () => { const u = await user(), r = await call(u, 'deck', { mode: 'classic', opts: { rounds: 8 } }); assert.equal(r.deck.length, 12); assert.ok((await call(u, 'deck', { mode: 'x' })).err); assert.ok((await api({ f: 'deck', mode: 'classic' }, 'x')).code401); });
test('niente soluzioni dal mazzo locale: domande diverse da quelle delle stanze', async () => {
  const u = await user(), ids = new Set(); for (let i = 0; i < 12; i++) for (const q of (await call(u, 'deck', { mode: 'attack', opts: {} })).deck) ids.add(q.id);
  for (let i = 0; i < 12; i++) { const r = await call(u, 'solo', { mode: 'classic', opts: { rounds: 20 } }), [x] = await sql`select state from app.rooms where code = ${r.code}`; assert.ok(x.state.deck.every(q => !ids.has(q.id))); assert.equal(x.state.plan.length, 20); }
  for (const cat of ['sport', 'attualita']) for (const f of ['solo', 'deck']) { const r = await call(u, f, { mode: 'classic', opts: { rounds: 10, cats: [cat] } }); assert.ok(r.v ? r.v.rounds === 10 : r.deck.length >= 10, f + cat); }
});
test('nomi: varianti offensive respinte, cognomi veri accettati', async () => { for (const n of ['c4zzo', 'càzzo', 'coglione', 'troiona', 'porcodio', 'testadicazzo', 'c a z z o', 'str0nzo', 'negro', 'vaffanculo']) assert.ok((await signup(n)).err, n); for (const n of ['Cazzola', 'Negri Sala', 'Bitchi', 'Shitake', 'Cazzaniga', 'Montenegro', 'Ignazio', 'Penelope', 'Culotta', 'Cocò']) assert.ok((await signup(n)).tok, n); });
test('dati malformati ovunque: mai un errore interno', async () => { const u = await user(), { code } = await call(u, 'create', { mode: 'classic' }), w = [{ toString: 1 }, [], null, true, -1, 1e99, '\0', { a: 1 }]; for (const x of w) for (const b of [{ f: 'create', mode: x }, { f: 'create', mode: 'classic', opts: { rounds: x, nteams: x, diff: x, cats: [x], wheel: x } }, { f: 'solo', mode: 'mix', bots: [x], lv: x }, { f: 'deck', mode: 'mix', opts: x }, ...['opts', 'bot', 'team', 'kick', 'answer', 'atk', 'bet', 'target', 'emote'].map(t => ({ f: 'act', code, a: { t, o: { rounds: x, mode: x }, m: x, lv: x, id: x, c: x, i: x, v: x, e: x, team: x } })), { f: 'board', scope: x }, { f: 'register', user: x, pw: x }, { f: 'save', av: { m: x, hat: x } }]) assert.doesNotMatch((await call(u, b.f, b)).err || '', /andato storto/, JSON.stringify(b)); });
test('schermo grande che torna: riprende a condurre, non diventa giocatore', async () => {
  const [tv, a] = await Promise.all([user(), user()]); const { code } = await call(tv, 'create', { mode: 'classic', opts: { screen: true } }); await call(a, 'join', { code }); await call(tv, 'act', { code, a: { t: 'start' } });
  await sql`update app.rooms set state = jsonb_set(state, '{tvAt}', '1') where code = ${code}`; let r = await call(a, 'state', { code }); assert.equal(r.v.screen, false); assert.equal(r.v.host, r.pid);
  r = await call(tv, 'state', { code }); assert.ok(!r.err, r.err); assert.equal(r.v.screen, true); assert.equal(r.m, null); assert.equal(r.v.host, r.pid); assert.equal(r.v.players.length, 1);
  await call(tv, 'leave', { code }); r = await call(a, 'state', { code }); assert.equal(r.v.screen, false); r = await call(tv, 'join', { code }); assert.equal(r.v.screen, true); assert.equal(r.v.players.length, 1);
});

test('video introduttivo: una volta sola, sullo schermo grande, per tutti', async () => {
  const novel = await user(null, true); assert.ok(!novel.me.intro); assert.equal((await call(novel, 'seen')).me.intro, 1); assert.equal((await call(novel, 'me')).me.intro, 1);
  const [tv, a, b] = await Promise.all([user(), user(null, true), user()]), t0 = Date.now(), { code } = await call(tv, 'create', { mode: 'classic', opts: { screen: true, wheel: false } }, t0); await call(a, 'join', { code }, t0); await call(b, 'join', { code }, t0);
  assert.ok((await call(a, 'act', { code, a: { t: 'start' } }, t0)).err); let r = await call(tv, 'act', { code, a: { t: 'start' } }, t0); assert.ok(!r.err, r.err); assert.equal(r.v.phase, 'lobby'); assert.equal(r.v.video.at, t0); assert.ok(r.v.video.end - t0 > 26500);
  r = await call(tv, 'act', { code, a: { t: 'start' } }, t0 + 900); assert.equal(r.v.phase, 'lobby', 'la conferma ripetuta non salta il video'); assert.ok((await call(a, 'act', { code, a: { t: 'via' } }, t0 + 1000)).err, 'dal telefono non si salta'); assert.ok((await call(b, 'state', { code }, t0 + 1000)).v.video);
  const [x, y] = await Promise.all([call(tv, 'act', { code, a: { t: 'via' } }, t0 + 5000), call(tv, 'act', { code, a: { t: 'via' } }, t0 + 5000)]); assert.equal(x.v.phase, 'intro'); assert.equal(y.v.phase, 'intro'); assert.equal(y.v.no, 1); assert.ok(!x.v.video); assert.equal((await call(a, 'me')).me.intro, 1);
  await call(tv, 'act', { code, a: { t: 'end' } }, t0 + 6000); await call(tv, 'act', { code, a: { t: 'again' } }, t0 + 7000); r = await call(tv, 'act', { code, a: { t: 'start' } }, t0 + 8000); assert.equal(r.v.phase, 'intro', 'la seconda volta si parte subito');
});
test('video introduttivo: finisce da solo, telefono spento, schermo che esce, squadre incomplete', async () => {
  const mk = async (mode = 'classic', opts = {}) => { const [tv, a, b] = await Promise.all([user(), user(null, true), user()]), t0 = Date.now(), { code } = await call(tv, 'create', { mode, opts: { screen: true, wheel: false, ...opts } }, t0); await call(a, 'join', { code }, t0); await call(b, 'join', { code }, t0); return { tv, a, b, t0, code }; };
  let g = await mk(), r = await call(g.tv, 'act', { code: g.code, a: { t: 'start' } }, g.t0 + 20000), end = r.v.video.end; await call(g.tv, 'state', { code: g.code }, end - 9000); r = await call(g.tv, 'state', { code: g.code }, end + 50); assert.equal(r.v.phase, 'intro'); assert.equal(r.v.players.length, 2, 'chi ha il telefono spento durante il video resta in gioco');
  g = await mk(); await call(g.tv, 'act', { code: g.code, a: { t: 'start' } }, g.t0); await call(g.tv, 'leave', { code: g.code }, g.t0 + 3000); r = await call(g.a, 'state', { code: g.code }, g.t0 + 3100); assert.equal(r.v.phase, 'lobby'); assert.ok(!r.v.video); assert.equal(r.v.screen, false); r = await call(g.a, 'state', { code: g.code }, g.t0 + 40000); assert.equal(r.v.phase, 'lobby', 'non parte da sola');
  g = await mk('teams', { nteams: 2 }); await call(g.tv, 'act', { code: g.code, a: { t: 'start' } }, g.t0); assert.ok((await call(g.tv, 'state', { code: g.code }, g.t0 + 100)).v.video); await call(g.a, 'leave', { code: g.code }, g.t0 + 2000); r = await call(g.tv, 'act', { code: g.code, a: { t: 'via' } }, g.t0 + 4000); assert.ok(r.err); assert.equal(r.v.phase, 'lobby'); assert.ok(!r.v.video);
  const [tv, s] = await Promise.all([user(null, true), user(null, true)]), c = await call(tv, 'create', { mode: 'teams', opts: { screen: true, nteams: 2 } }); await call(s, 'join', { code: c.code }); r = await call(tv, 'act', { code: c.code, a: { t: 'start' } }); assert.ok(r.err, 'niente video se non si può cominciare'); assert.ok(!r.v.video);
  const [h, k] = await Promise.all([user(null, true), user(null, true)]), d = await call(h, 'create', { mode: 'classic' }); await call(k, 'join', { code: d.code }); r = await call(h, 'act', { code: d.code, a: { t: 'start' } }); assert.equal(r.v.phase, 'intro', 'senza schermo grande si parte subito');
});
