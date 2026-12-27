import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from '../src/engine.js'; import { MODES, newProfile, award, WHEEL, buy, setAvatar, claimDaily, BADGES, rollDay } from '../src/meta.js';
const Q = JSON.parse(fs.readFileSync(new URL('../src/questions.json', import.meta.url)));
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const room = (mode, n, bots = 0, o = {}) => { const s = E.newRoom('ABCD', mode, o, 0); for (let i = 0; i < n; i++) assert.equal(E.join(s, { id: 'p' + i, name: 'P' + i, av: { m: 'sport' } }, 0), null); for (let i = 0; i < bots; i++) assert.ok(E.act(s, 'p0', { t: 'bot' }, 0).ok); return s; };
const go = (s, R = rng(1)) => assert.equal(E.start(s, E.pickDeck(Q, s, new Set(), R), 1000, R), null);
const to = (s, ph, now) => { let n = 0; while (s.phase !== ph && n++ < 50) { now = Math.max(now, s.end || now); E.tick(s, now); } assert.equal(s.phase, ph); return now; };

test('ogni modalità arriva al podio, con punteggi interi e mai negativi', () => {
  for (const mode in MODES) for (let seed = 1; seed <= 25; seed++) {
    const R = rng(seed), n = mode === 'duel' ? 2 : Math.max(MODES[mode].min, 1 + seed % 4), s = room(mode, n, mode === 'duel' ? 0 : seed % 3); go(s, R);
    let now = 1000, steps = 0;
    while (s.phase !== 'podium') {
      assert.ok(steps++ < 5000, mode + ' bloccata'); now += 250;
      for (let i = 0; i < n; i++) {
        const id = 'p' + i; s.players[id].seen = now;
        if (s.phase === 'intro' && R() < .1) { E.act(s, id, { t: 'rib' }, now, R); E.act(s, id, { t: 'bet', v: 1 }, now, R); }
        if (s.phase === 'question' && R() < .15) E.act(s, id, { t: 'answer', c: Math.floor(R() * 4), i: s.i }, now, R);
        if (s.phase === 'attack' && R() < .1) E.act(s, id, { t: 'atk', c: Math.floor(R() * 4), i: s.atk[id].i }, now, R);
      }
      E.tick(s, now, R);
      const pub = JSON.stringify(E.view(s, now));
      if (s.phase === 'question' || s.phase === 'intro') { assert.ok(!('a' in (JSON.parse(pub).q || {}))); assert.ok(!pub.includes('botp') && !pub.includes('"mv"')); }
      for (const p of E.list(s)) assert.ok(Number.isInteger(p.score) && p.score >= 0, mode + ' punteggio ' + p.score);
    }
    const x = E.summary(s, 'p0'); assert.ok(x); const pr = newProfile('x'); award(pr, x, '2026-12-26'); assert.ok(pr.xp > 0);
  }
});
test('classica: punti per difficoltà, velocità e serie', () => {
  const s = room('classic', 2); go(s); let now = to(s, 'question', 1000); const q = s.q;
  E.act(s, 'p0', { t: 'answer', c: q.a, i: 0 }, now); assert.equal(s.phase, 'question');
  E.act(s, 'p1', { t: 'answer', c: (q.a + 1) % 4, i: 0 }, now + 7500);
  assert.equal(s.phase, 'reveal'); assert.equal(s.players.p0.score, (300 + q.d * 100) * 1.5); assert.equal(s.players.p1.score, 0);
});
test('una sola risposta, niente risposte in ritardo o di altri turni', () => {
  const s = room('classic', 2); go(s); const now = to(s, 'question', 1000);
  assert.ok(E.act(s, 'p0', { t: 'answer', c: 0, i: 3 }, now).err);
  assert.ok(E.act(s, 'p0', { t: 'answer', c: 0, i: 0 }, now + 100).ok); assert.ok(E.act(s, 'p0', { t: 'answer', c: 1, i: 0 }, now + 200).err);
  assert.ok(E.act(s, 'p1', { t: 'answer', c: 0, i: 0 }, now + 15500).err); assert.ok(E.act(s, 'x', { t: 'answer', c: 0, i: 0 }, now).err);
  assert.ok(E.act(s, 'p1', { t: 'answer', c: 7, i: 0 }, now + 300).err);
});
test('il primo vince: solo il più veloce', () => {
  const s = room('fastest', 3); go(s); const now = to(s, 'question', 1000), a = s.q.a;
  E.act(s, 'p1', { t: 'answer', c: a, i: 0 }, now + 900); E.act(s, 'p0', { t: 'answer', c: a, i: 0 }, now + 901); E.act(s, 'p2', { t: 'answer', c: a, i: 0 }, now + 950);
  assert.deepEqual([s.players.p0.score, s.players.p1.score, s.players.p2.score], [0, 1000, 0]);
});
test('morte improvvisa: elimina chi sbaglia, salva se sbagliano tutti', () => {
  const s = room('sudden', 3); go(s); let now = to(s, 'question', 1000), w = (s.q.a + 1) % 4;
  for (const p of ['p0', 'p1', 'p2']) E.act(s, p, { t: 'answer', c: w, i: 0 }, now + 10);
  assert.ok(E.list(s).every(p => p.alive)); now = to(s, 'question', now);
  E.act(s, 'p0', { t: 'answer', c: s.q.a, i: 1 }, now); E.act(s, 'p1', { t: 'answer', c: (s.q.a + 1) % 4, i: 1 }, now); E.act(s, 'p2', { t: 'answer', c: (s.q.a + 1) % 4, i: 1 }, now);
  to(s, 'podium', now); assert.equal(E.ranking(s)[0].id, 'p0');
});
test('ruba: il ladro prende quanto perde la vittima', () => {
  const s = room('steal', 2); go(s); s.players.p1.score = 2000; E.act(s, 'p0', { t: 'target', id: 'p1' }, 1100); const now = to(s, 'question', 1000);
  E.act(s, 'p0', { t: 'answer', c: s.q.a, i: 0 }, now); E.act(s, 'p1', { t: 'answer', c: (s.q.a + 1) % 4, i: 0 }, now);
  assert.equal(s.players.p1.score, 1800); assert.equal(s.players.p0.score, 300 + s.q.d * 100 + 200);
});
test('rischio: vinci o perdi la puntata', () => {
  const s = room('risk', 2); go(s); s.players.p0.score = s.players.p1.score = 1000; E.act(s, 'p0', { t: 'bet', v: 1 }, 1100); E.act(s, 'p1', { t: 'bet', v: .5 }, 1100);
  const now = to(s, 'question', 1000); E.act(s, 'p0', { t: 'answer', c: s.q.a, i: 0 }, now); E.act(s, 'p1', { t: 'answer', c: (s.q.a + 1) % 4, i: 0 }, now);
  assert.equal(s.players.p0.score, 2000); assert.equal(s.players.p1.score, 500);
});
test('sottosopra: vince chi sceglie la sbagliata più originale', () => {
  const s = room('flip', 3); go(s); const now = to(s, 'question', 1000), a = s.q.a;
  s.players.p2.score = 500; E.act(s, 'p0', { t: 'answer', c: (a + 1) % 4, i: 0 }, now); E.act(s, 'p1', { t: 'answer', c: (a + 2) % 4, i: 0 }, now); E.act(s, 'p2', { t: 'answer', c: a, i: 0 }, now);
  assert.deepEqual([s.players.p0.score, s.players.p1.score, s.players.p2.score], [900, 900, 200]);
});
test('carta Ribalta: una volta sola, raddoppia o costa 400', () => {
  const s = room('classic', 2); go(s); s.players.p1.score = 1000; E.act(s, 'p0', { t: 'rib' }, 1100); E.act(s, 'p1', { t: 'rib' }, 1100); assert.ok(E.act(s, 'p0', { t: 'rib' }, 1200).ok); assert.equal(s.players.p0.rib, false);
  const now = to(s, 'question', 1000); E.act(s, 'p0', { t: 'answer', c: s.q.a, i: 0 }, now); E.act(s, 'p1', { t: 'answer', c: (s.q.a + 1) % 4, i: 0 }, now);
  assert.equal(s.players.p0.score, (300 + s.q.d * 100) * 3); assert.equal(s.players.p1.score, 600);
});
test('nebbia: il testo completo non arriva subito', () => { const s = room('fog', 1); go(s); const now = to(s, 'question', 1000); assert.ok(E.view(s, now).q.q.length < s.q.q.length); assert.equal(E.view(s, now + 13000).q.q, s.q.q); });
test('parità nel testa a testa: spareggio', () => { const s = room('duel', 2); go(s); let now = 1000; for (let i = 0; i < 7; i++) { now = to(s, 'question', now); now = to(s, 'reveal', now + 21000); s.players.p0.seen = s.players.p1.seen = now; } to(s, 'question', now); assert.equal(s.type, 'fastest'); assert.equal(s.i, 7); });
test('host: solo lui avvia e cambia opzioni; passa se esce', () => { const s = room('classic', 2); assert.ok(E.act(s, 'p1', { t: 'opts', o: { rounds: 5 } }, 0).err); E.leave(s, 'p0', 10); assert.equal(s.host, 'p1'); });
test('negozio e regali', () => { const p = newProfile('a'); assert.equal(buy(p, 'hat', 'crown'), 'Gettoni insufficienti'); assert.equal(buy(p, 'hat', 'party'), null); setAvatar(p, { hat: 'party' }); assert.equal(p.av.hat, 'party'); setAvatar(p, { hat: 'crown' }); assert.equal(p.av.hat, 'party'); assert.equal(claimDaily(p, '2026-12-26'), 20); assert.equal(claimDaily(p, '2026-12-26'), 0); assert.equal(claimDaily(p, '2026-12-27'), 30); });
test('mazzo: niente doppioni, rispetta le categorie', () => { const s = E.newRoom('A', 'classic', { cats: ['sport'] }); const d = E.pickDeck(Q, s); assert.equal(new Set(d.map(q => q.id)).size, d.length); assert.ok(d.every(q => q.cat === 'sport' && Q.find(x => x.id === q.id).o[0] === q.o[q.a])); });

test('contro il tempo: blocco dopo l\'errore, conferma ripetibile, nessuna domanda ripetuta', () => {
  const s = room('attack', 2); go(s); const now = to(s, 'attack', 1000), a = s.atk.p0; assert.equal(new Set(s.deck.map(q => q.id)).size, 60);
  const w = (s.deck[0].a + 1) % 4, r = E.act(s, 'p0', { t: 'atk', c: w, i: 0 }, now + 500); assert.equal(r.r.ok, false); assert.equal(a.i, 1);
  assert.deepEqual(E.act(s, 'p0', { t: 'atk', c: w, i: 0 }, now + 600).r, r.r); assert.equal(a.i, 1, 'il doppione non conta'); assert.equal(E.act(s, 'p0', { t: 'atk', c: 0, i: 1 }, now + 900).err, '');
  assert.ok(E.act(s, 'p0', { t: 'atk', c: s.deck[1].a, i: 1 }, now + 2100).r.ok); assert.ok(!JSON.stringify(E.view(s, now + 2100)).includes('"a":'));
});
test('Ribalta: chi indovina ma non è il primo non paga', () => { const s = room('fastest', 2); go(s); s.players.p1.score = 1000; E.act(s, 'p1', { t: 'rib' }, 1100); const now = to(s, 'question', 1000); E.act(s, 'p0', { t: 'answer', c: s.q.a, i: 0 }, now); E.act(s, 'p1', { t: 'answer', c: s.q.a, i: 0 }, now + 9); assert.equal(s.players.p1.score, 1000); });
test('puntata "Tutto" solo in Tutto o niente, che parte da 1000', () => { const s = room('risk', 2); go(s); assert.equal(s.players.p0.score, 1000); assert.ok(E.act(s, 'p0', { t: 'bet', v: 1 }, 1100).ok); s.mode = 'mix'; assert.ok(E.act(s, 'p0', { t: 'bet', v: 1 }, 1100).err); });
test('stanza piena: chi era uscito non la fa traboccare', () => { const s = room('duel', 2); go(s); E.leave(s, 'p1', 1100); s.phase = 'podium'; assert.equal(E.join(s, { id: 'z', name: 'Z', av: {} }, 1200), 'Partita già iniziata: riprova alla prossima'); s.phase = 'lobby'; assert.equal(E.join(s, { id: 'z', name: 'Z', av: {} }, 1200), null); assert.equal(E.join(s, { id: 'p1', name: 'P1', av: {} }, 1300), 'La stanza è piena'); });
test('schermo sparito: la partita continua sui telefoni', () => { const s = room('classic', 2, 0, { screen: true }); s.tv = s.host = 'tv'; s.tvAt = 0; E.fixHost(s, 24000); assert.equal(s.host, 'tv'); s.players.p0.seen = 26000; E.fixHost(s, 26000); assert.equal(s.screen, false); assert.equal(s.host, 'p0'); });
test('testa a testa: se uno abbandona la partita finisce, in parità nessuno vince', () => {
  let s = room('duel', 2); go(s); let now = to(s, 'question', 1000); now = to(s, 'reveal', now + 21000); E.leave(s, 'p1', now); to(s, 'podium', now); assert.equal(E.summary(s, 'p0').rivals, true);
  s = room('classic', 2); go(s); s.done = true; s.players.p0.score = s.players.p1.score = 500; assert.deepEqual([E.summary(s, 'p0').won, E.summary(s, 'p0').draw], [false, true]);
});
test('missioni finite e non ritirate: pagate al cambio di giorno', () => { const p = newProfile('a'); rollDay(p, '2026-12-26'); const m = p.day.m[0]; m.v = 99; const c = p.coins; rollDay(p, '2026-12-27'); assert.ok(p.coins > c); });
test('difficoltà scelta: il mazzo la rispetta', () => { for (const d of [1, 2, 3]) { const s = E.newRoom('A', 'classic', { diff: d }); assert.ok(E.pickDeck(Q, s).every(q => q.d === d)); } });
test('velocità contata da quando la domanda arriva: rete lenta non penalizza, sconto massimo 2 secondi', () => {
  const s = room('fastest', 3); go(s); const now = to(s, 'question', 1000), a = s.q.a; E.delivered(s, 'p0', now + 50); E.delivered(s, 'p1', now + 900); E.delivered(s, 'p2', now + 9000); assert.equal(E.delivered(s, 'p1', now + 1500), false);
  E.act(s, 'p0', { t: 'answer', c: a, i: 0 }, now + 1050); E.act(s, 'p1', { t: 'answer', c: a, i: 0 }, now + 1800); E.act(s, 'p2', { t: 'answer', c: a, i: 0 }, now + 9100); assert.equal(s.players.p1.score, 1000); assert.equal(s.ans.p2.t, 7100);
});
test('conferme perse: mascotte e rigioca non si ripetono, risposta senza scelta rifiutata', () => { const s = room('classic', 1); for (let i = 0; i < 3; i++) assert.ok(E.act(s, 'p0', { t: 'bot', m: 'sport' }, 0).ok); assert.equal(E.list(s).length, 2); assert.ok(E.act(s, 'p0', { t: 'again' }, 0).ok); go(s); const now = to(s, 'question', 1000); assert.ok(E.act(s, 'p0', { t: 'answer', i: 0 }, now).err); });

test('squadre: 3 squadre bilanciate, cambio, spostamento solo dal capocomico, mescola pari', () => {
  const s = room('teams', 7, 0, { nteams: 3 }), n = () => [0, 1, 2].map(t => E.list(s).filter(p => p.team === t).length).sort().join();
  assert.equal(n(), '2,2,3'); assert.ok(E.act(s, 'p3', { t: 'team', team: 2 }, 0).ok); assert.equal(s.players.p3.team, 2);
  assert.ok(E.act(s, 'p1', { t: 'team', id: 'p3', team: 0 }, 0).err); assert.equal(s.players.p3.team, 2);
  assert.ok(E.act(s, 'p0', { t: 'team', id: 'p3', team: 0 }, 0).ok); assert.equal(s.players.p3.team, 0);
  for (const id of ['zz', '__proto__', 'constructor', null, 7]) assert.ok(E.act(s, 'p0', { t: 'team', id, team: 0 }, 0).err); assert.ok(E.act(s, 'p0', { t: 'team', team: 3 }, 0).err);
  assert.ok(E.act(s, 'p1', { t: 'mix' }, 0).err); for (const q of E.list(s)) q.team = 0; assert.ok(E.act(s, 'p0', { t: 'mix' }, 0).ok); assert.equal(n(), '2,2,3');
  assert.ok(E.act(s, 'p0', { t: 'opts', o: { nteams: 2 } }, 0).ok); assert.ok(E.list(s).every(p => p.team < 2)); assert.equal([0, 1].map(t => E.list(s).filter(p => p.team === t).length).sort().join(), '3,4');
});
test('squadre: vedo le risposte dei miei compagni, mai quelle degli avversari', () => {
  const s = room('teams', 4); go(s); let now = to(s, 'question', 1000); const [a, b] = [0, 1].map(t => E.list(s).filter(p => p.team === t).map(p => p.id));
  E.act(s, a[0], { t: 'answer', c: 2, i: 0 }, now); E.act(s, b[0], { t: 'answer', c: 1, i: 0 }, now);
  assert.deepEqual(E.mine(s, a[1]).mates, { [a[0]]: 2 }); assert.deepEqual(E.mine(s, b[1]).mates, { [b[0]]: 1 }); assert.ok(!JSON.stringify(E.view(s, now)).includes('"c":')); 
});
test('squadre: chi esce o entra a metà partita non cambia la media, chi entra non apre squadre nuove', () => {
  const s = room('teams', 4, 0, { nteams: 3 }); for (const [i, t] of [0, 0, 1, 1].entries()) s.players['p' + i].team = t; go(s); [2440, 0, 1500, 1420].forEach((x, i) => { s.players['p' + i].score = x; });
  const v = () => E.teamScores(s).map(t => t.t + ':' + t.score).join(); assert.equal(v(), '1:1460,0:1220'); E.leave(s, 'p1', 1100); assert.equal(v(), '1:1460,0:1220'); s.players.p0.score += 400; assert.equal(v(), '0:1620,1:1460');
  assert.equal(E.join(s, { id: 'z', name: 'Z', av: {} }, 1200), null); assert.equal(s.players.z.team, 0); assert.equal(v(), '0:1620,1:1460'); assert.equal(E.join(s, { id: 'p1', name: 'P1', av: {} }, 1300), null); assert.equal(v(), '0:1620,1:1460');
});
test('podio congelato: uscite e arrivi non cambiano vincitori, chi arriva aspetta la prossima', () => {
  const s = room('teams', 4); go(s); E.list(s).forEach((p, i) => { p.score = 100 * i; }); assert.ok(E.act(s, 'p0', { t: 'end' }, 1500).ok); const a = JSON.stringify([E.view(s, 1500).rank, E.view(s, 1500).teams]); E.leave(s, 'p3', 1600); assert.equal(E.join(s, { id: 'z', name: 'Z', av: {} }, 1700), null);
  assert.equal(JSON.stringify([E.view(s, 1800).rank, E.view(s, 1800).teams]), a); for (const p of ['p0', 'p1', 'p2']) assert.equal(E.summary(s, p), null, 'finita subito: niente premi'); assert.ok(E.act(s, 'p0', { t: 'again' }, 1900).ok); assert.equal(E.list(s).length, 4); go(s); assert.equal(s.fin, null);
});
test('giocatori per squadra: limiti, completa con le mascotte, cambio di misura', () => {
  const s = room('teams', 3, 0, { nteams: 2, tsize: 3 }); assert.equal(E.maxOf(s), 6); assert.match(E.start(s, E.pickDeck(Q, s, new Set(), rng(1)), 0), /3 giocatori/); assert.ok(E.act(s, 'p0', { t: 'fill' }, 0).ok); assert.equal(E.list(s).length, 6); assert.deepEqual([0, 1].map(t => E.list(s).filter(p => p.team === t).length), [3, 3]);
  assert.equal(E.act(s, 'p0', { t: 'team', team: 1 - s.players.p0.team }, 0).err, 'Squadra al completo'); assert.ok(E.act(s, 'p0', { t: 'opts', o: { tsize: 2 } }, 0).err); assert.equal(s.tsize, 3); assert.ok(E.act(s, 'p0', { t: 'opts', o: { nteams: 3, tsize: 2 } }, 0).ok); assert.deepEqual([0, 1, 2].map(t => E.list(s).filter(p => p.team === t).length), [2, 2, 2]); go(s);
  for (const x of [NaN, -1, 1, 99, 'a', null, {}]) { const r = E.newRoom('A', 'teams', { nteams: 4, tsize: x }); assert.ok(r.tsize >= 0 && r.tsize * r.nteams <= 16, String(x)); }
});
test('sfide pubbliche: il primo arrivato non comanda, squadre riequilibrate', () => { const s = room('teams', 2); s.pub = true; for (const a of [{ t: 'kick', id: 'p1' }, { t: 'opts', o: { mode: 'classic' } }, { t: 'mix' }, { t: 'end' }, { t: 'team', id: 'p1', team: 0 }]) assert.ok(E.act(s, 'p0', a, 0).err, a.t); s.players.p1.team = s.players.p0.team; assert.ok(E.lone(s)); E.mixTeams(s); assert.ok(!E.lone(s)); });
test('uscire e rientrare tutti non gonfia i punti di squadra; mascotte finite: restano quelle aggiunte', () => {
  let s = room('teams', 4); go(s); for (const [i, t] of [0, 0, 1, 1].entries()) s.players['p' + i].team = t; s.players.p0.score = 600; const v = t => E.teamScores(s).find(x => x.t === t)?.score; assert.equal(v(0), 300);
  for (let k = 0; k < 4; k++) { E.leave(s, 'p0', 1100); E.leave(s, 'p1', 1100); assert.equal(v(0), undefined); for (const p of ['p0', 'p1']) E.join(s, { id: p, name: p, av: {} }, 1100); assert.equal(v(0), 300); }
  s = room('teams', 1, 0, { nteams: 2, tsize: 8 }); assert.ok(E.act(s, 'p0', { t: 'fill' }, 0).ok); assert.equal(E.list(s).length, 11); assert.ok(E.act(s, 'p0', { t: 'fill' }, 0).err); assert.equal(E.list(s).length, 11);
});
test('Contro il tempo chiusa subito: niente premi; oltre metà sì', () => {
  for (const [k, no] of [[.1, true], [.7, false]]) { const s = room('attack', 2); go(s); for (let i = 0; i < 9 && s.phase !== 'attack'; i++) E.tick(s, s.end + 500); assert.equal(s.phase, 'attack'); const now = s.at + (s.end - s.at) * k; s.players.p0.tot = s.players.p0.ok = 1; s.players.p0.score = 200; assert.ok(E.act(s, 'p0', { t: 'end' }, now).ok); assert.equal(E.summary(s, 'p0') === null, no); assert.equal(!!E.view(s, 'p0', now).short, no); }
});
test('il più veloce esce: il primo tra chi resta prende i punti', () => {
  const s = room('fastest', 3); go(s); for (let i = 0; i < 9 && s.phase !== 'question'; i++) E.tick(s, s.end + 500); s.type = 'fastest'; let t = s.at; for (const p of ['p2', 'p0', 'p1']) E.act(s, p, { t: 'answer', i: s.i, c: s.q.a }, t += 700); if (s.phase === 'question') { E.leave(s, 'p2', t); E.tick(s, s.end + 500); assert.ok(s.players.p0.score >= 1000); assert.equal(s.players.p1.score, 0); }
});
