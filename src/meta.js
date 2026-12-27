// Dati condivisi tra client e server: categorie, modalità, eventi, progressione.
export const CATS = {
  sport:     { n: 'Sport', m: 'Rimbo', c: '#FF7A2F', job: 'Pallone da basket iperattivo. Vince sempre lui, a sentir lui.', win: 'Canestro!', lose: 'Arbitro!!' },
  musica:    { n: 'Musica', m: 'Decibella', c: '#FF5C8D', job: 'Cassa acustica con un solo volume: troppo.', win: 'Bis! Bis!', lose: 'Stecca…' },
  cinema:    { n: 'Cinema e serie TV', m: 'Ciak', c: '#27B8B0', job: 'Ciak permaloso, rifà ogni scena venti volte.', win: 'Buona la prima!', lose: 'Taglia! Taglia!' },
  storia:    { n: 'Storia', m: 'Papiro', c: '#CFA57F', job: 'Pergamena con gli occhiali. Ricorda tutto, tranne dove li ha messi.', win: 'Vittoria!', lose: 'Ai miei tempi…' },
  geografia: { n: 'Geografia', m: 'Mappo', c: '#4C9BFF', job: 'Mappamondo che si perde anche in ascensore.', win: 'Dritti alla meta!', lose: 'Ricalcolo…' },
  scienza:   { n: 'Scienza e tecnologia', m: 'Ampolla', c: '#3CC777', job: 'Beuta geniale. Esplode per l\'emozione.', win: 'Eureka!', lose: 'Bum.' },
  attualita: { n: 'Attualità e notizie', m: 'Strillo', c: '#A08BFF', job: 'Giornale col basco, urla i titoli anche in biblioteca.', win: 'Edizione straordinaria!', lose: 'Smentita!' },
  cultura:   { n: 'Cultura generale', m: 'Lumina', c: '#F5A81C', job: 'La lampadina capocomica. Le idee sono tutte sue.', win: 'Che illuminazione!', lose: 'Fulminata…' },
  cibo:      { n: 'Cibo e curiosità', m: 'Zuccherina', c: '#FF6A55', job: 'Cupcake con la panna montata. Un po\' montata anche lei.', win: 'Al bacio!', lose: 'Tutto sgonfio…' },
  gaming:    { n: 'Gaming e videogiochi', m: 'Zorbi', c: '#B7DB2B', job: 'Alieno atterrato per una partita veloce. Sette anni fa.', win: 'Livello superato!', lose: 'Game over' },
};
export const CAT_IDS = Object.keys(CATS);

// Tipi di domanda: ogni partita è una scaletta di questi numeri.
export const ROUNDS = {
  classic:   { n: 'Domanda classica', d: 'Più sei veloce, più punti prendi.', t: 15 },
  double:    { n: 'Punti doppi', d: 'Tutto vale il doppio, ma chi sbaglia perde 200 punti.', t: 15 },
  fastest:   { n: 'Il primo vince', d: 'Solo il primo che indovina prende 1000 punti.', t: 12 },
  steal:     { n: 'Ruba i punti', d: 'Scegli una vittima: se indovini, le soffi un decimo dei punti, da 100 a 500.', t: 14 },
  mystery:   { n: 'Domanda misteriosa', d: 'Il valore si scopre solo alla fine: da 100 a 1500.', t: 15 },
  risk:      { n: 'Domanda a rischio', d: 'Punta i tuoi punti prima di leggere la domanda. Puntata minima 200.', t: 18 },
  flip:      { n: 'Sottosopra', d: 'Scegli una risposta sbagliata, meglio se nessun altro la sceglie. Se tocchi quella giusta perdi 300 punti.', t: 14 },
  fog:       { n: 'Nella nebbia', d: 'La domanda appare una parola alla volta. Chi osa presto prende di più.', t: 20 },
  lightning: { n: 'Sfida lampo', d: 'Non pensare, tocca. Il più rapido prende un premio in più.', t: 6 },
  bonus:     { n: 'Bonus', d: '800 punti a chiunque indovini. Nessun rischio.', t: 15 },
  sudden:    { n: 'Morte improvvisa', d: 'Un errore e sei fuori.', t: 12 },
  attack:    { n: 'Contro il tempo', d: 'Più risposte giuste che puoi. Ogni errore costa 100 punti e un secondo e mezzo.', t: 60 },
};
export const RIB_OK = ['classic', 'double', 'fastest', 'mystery', 'fog', 'lightning', 'bonus'];

export const MODES = {
  mix:     { n: 'Gran Varietà', d: 'Un po\' di tutto, con la Ruota degli imprevisti.', min: 1, max: 12, rounds: 12, wheel: true, tag: 'La serata completa' },
  classic: { n: 'Classica', d: 'Domande a punti. Conta sapere e fare in fretta.', min: 1, max: 12, rounds: 10 },
  fastest: { n: 'Il primo vince', d: 'Solo il più rapido incassa.', min: 2, max: 12, rounds: 10 },
  attack:  { n: 'Contro il tempo', d: '60 secondi, domande a raffica.', min: 1, max: 12, rounds: 1, noPass: true, noScreen: true },
  sudden:  { n: 'Morte improvvisa', d: 'Un errore e scendi dal palco.', min: 1, max: 12, rounds: 25 },
  double:  { n: 'Punti doppi', d: 'Ogni domanda raddoppia. E anche gli errori pesano.', min: 1, max: 12, rounds: 10 },
  steal:   { n: 'Ruba i punti', d: 'Scegli chi derubare, poi rispondi bene.', min: 2, max: 12, rounds: 10 },
  mystery: { n: 'Mistero', d: 'Nessuno sa quanto vale la domanda.', min: 1, max: 12, rounds: 10 },
  duel:    { n: 'Testa a testa', d: 'Uno contro uno. In parità si va allo spareggio.', min: 2, max: 2, rounds: 7 },
  teams:   { n: 'Battaglia a squadre', d: 'Conta la media della squadra.', min: 2, max: 16, rounds: 10, teams: true, wheel: true },
  flip:    { n: 'Sottosopra', d: 'Vince chi sbaglia meglio. Serve essere originali.', min: 2, max: 12, rounds: 8 },
  fog:     { n: 'Nella nebbia', d: 'Domande che appaiono a pezzi.', min: 1, max: 12, rounds: 8 },
  risk:    { n: 'Tutto o niente', d: 'Parti con 1000 punti e li punti a ogni domanda.', min: 1, max: 12, rounds: 8 },
};

export const WHEEL = {
  x2:        { n: 'Doppio riflettore', d: 'La prossima domanda vale il doppio per tutti.', c: '#FFCB1F' },
  rimonta:   { n: 'Rimonta', d: 'La prossima domanda vale triplo per chi è ultimo.', c: '#3CC777', multi: true },
  tassa:     { n: 'Tassa sul primo', d: 'Chi è in testa cede agli altri il 10%, fino a 600 punti.', c: '#FF7A2F', multi: true },
  ribaltone: { n: 'Ribaltone', d: 'L\'ultimo si prende un quarto del distacco dal primo, fino a 1000 punti.', c: '#E3263A', multi: true },
  scudo:     { n: 'Scudo', d: 'Nella prossima domanda nessuno può perdere punti.', c: '#4C9BFF' },
  turbo:     { n: 'Turbo', d: 'Metà tempo, punti per uno e mezzo.', c: '#FF5C8D' },
  pioggia:   { n: 'Pioggia di gettoni', d: '300 punti a tutti, tranne a chi è in testa.', c: '#27B8B0', multi: true },
  bonus:     { n: 'Domanda bonus', d: 'La prossima è un regalo: 800 punti a chi indovina.', c: '#B7DB2B' },
};
export const WHEEL_IDS = Object.keys(WHEEL);
export const TEAMS = [
  { n: 'Loggione', c: '#4C9BFF' }, { n: 'Platea', c: '#FF7A2F' }, { n: 'Galleria', c: '#3CC777' }, { n: 'Dietro le quinte', c: '#FF5C8D' },
];
export const EMOTES = ['happy', 'laugh', 'angry', 'sad', 'shock'];

// ---- Progressione ----
export const levelOf = xp => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpFor = lv => (lv - 1) ** 2 * 100;
export const HATS = {
  none:   { n: 'Niente', p: 0 }, tuba: { n: 'Tuba', p: 120 }, party: { n: 'Cappellino festa', p: 80 }, crown: { n: 'Corona', p: 600 },
  cuffie: { n: 'Cuffie', p: 200 }, papillon: { n: 'Papillon', p: 100 }, occhiali: { n: 'Occhiali da star', p: 250 }, alloro: { n: 'Alloro', p: 0, lv: 8 },
};
export const DANCES = {
  salto:  { n: 'Saltello', p: 0 }, giro: { n: 'Piroetta', p: 150 }, dondolo: { n: 'Dondolo', p: 150 },
  capriola: { n: 'Capriola', p: 350 }, ribalta: { n: 'La Ribalta', p: 0, lv: 5 }, disco: { n: 'Febbre disco', p: 500 },
};
export const FONDI = {
  giallo: { n: 'Limelight', c: '#FFCB1F', p: 0 }, rosso: { n: 'Sipario', c: '#E3263A', p: 0 }, blu: { n: 'Notte', c: '#4C9BFF', p: 0 },
  verde: { n: 'Quinta', c: '#3CC777', p: 60 }, rosa: { n: 'Cipria', c: '#FF9CB9', p: 60 }, inchiostro: { n: 'Inchiostro', c: '#2C2440', p: 180 },
};
export const SHOP = { hat: HATS, dance: DANCES, bg: FONDI };

export const MISSIONS = {
  play3:   { n: 'Gioca 3 partite', goal: 3, r: 60, f: x => 1 },
  win1:    { n: 'Vinci una partita', goal: 1, r: 60, f: x => +x.won },
  right15: { n: 'Dai 15 risposte giuste', goal: 15, r: 50, f: x => x.ok },
  right30: { n: 'Dai 30 risposte giuste', goal: 30, r: 90, f: x => x.ok },
  streak5: { n: 'Fai una serie di 5 giuste', goal: 5, r: 70, max: true, f: x => x.best },
  fast5:   { n: 'Rispondi giusto in meno di 3 secondi, 5 volte', goal: 5, r: 70, f: x => x.quick },
  modes2:  { n: 'Gioca in 2 modalità diverse', goal: 2, r: 60, set: true, f: x => x.mode },
  cats5:   { n: 'Indovina in 5 categorie diverse', goal: 5, r: 60, set: true, f: x => x.okCats },
  rib1:    { n: 'Indovina usando la carta Ribalta', goal: 1, r: 60, f: x => x.rib },
};
export const BADGES = {
  debutto:   { n: 'Debutto', d: 'Finisci la prima partita', f: p => p.st.g >= 1 },
  prima:     { n: 'Applausi', d: 'Vinci la prima partita', f: p => p.st.w >= 1 },
  tris:      { n: 'Tris', d: '3 vittorie di fila', f: p => p.st.bs >= 3 },
  mattatore: { n: 'Mattatore', d: 'Vinci 25 partite', f: p => p.st.w >= 25 },
  cento:     { n: 'Centone', d: '100 risposte giuste', f: p => p.st.ok >= 100 },
  mille:     { n: 'Enciclopedia', d: '1000 risposte giuste', f: p => p.st.ok >= 1000 },
  dieci:     { n: 'Filotto', d: '10 giuste di fila in partita', f: p => p.st.run >= 10 },
  lampo:     { n: 'Lampo', d: '50 risposte giuste sotto i 3 secondi', f: p => p.st.quick >= 50 },
  tuttofare: { n: 'Tuttofare', d: 'Una giusta in tutte le 10 categorie', f: p => CAT_IDS.every(c => p.st.cat[c]?.[0] > 0) },
  esperto:   { n: 'Primo attore', d: '50 giuste in una categoria', f: p => CAT_IDS.some(c => p.st.cat[c]?.[0] >= 50) },
  ribaltata: { n: 'Ribaltone', d: 'Vinci dopo essere stato ultimo a metà partita', f: p => p.st.comeback >= 1 },
  assoluto:  { n: 'Senza macchia', d: 'Finisci una partita senza errori (almeno 7 domande)', f: p => p.st.perfect >= 1 },
  sopravv:   { n: 'Ultimo in piedi', d: 'Resisti 12 domande in Morte improvvisa', f: p => p.st.sudden >= 12 },
  scaletta:  { n: 'Cartellone completo', d: 'Prova tutte le modalità', f: p => Object.keys(MODES).every(m => p.st.modes[m]) },
  star:      { n: 'Nome in ditta', d: 'Arriva al livello 10', f: p => levelOf(p.xp) >= 10 },
};

// Senza prototipo: chiavi come "__proto__" inviate da fuori non trovano nulla
for (const o of [CATS, ROUNDS, MODES, WHEEL, MISSIONS, HATS, DANCES, FONDI, SHOP, BADGES]) Object.setPrototypeOf(o, null);

export const newProfile = name => ({
  name, xp: 0, coins: 100, av: { m: 'cultura', hat: 'none', dance: 'salto', bg: 'giallo' }, own: [], badges: [],
  st: { g: 0, w: 0, s: 0, bs: 0, ok: 0, tot: 0, run: 0, quick: 0, comeback: 0, perfect: 0, sudden: 0, best: 0, cat: {}, modes: {} },
  day: { d: '', m: [], n: 0, last: '' },
});
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ h >>> 16) >>> 0; };
export function rollDay(p, today, seed = '') {
  if (p.day.d === today) return p;
  for (const m of p.day.m) claimMission(p, m.id); // missioni finite ma non ritirate: si pagano da sole
  const ids = Object.keys(MISSIONS).sort((a, b) => hash(a + today + seed) - hash(b + today + seed)).slice(0, 3);
  const yest = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  p.day = { d: today, last: p.day.last, n: p.day.last === yest || p.day.last === today ? p.day.n : 0, m: ids.map(id => ({ id, v: 0, set: [], done: false })) };
  return p;
}
export const dailyGift = n => 20 + 10 * Math.min(n, 6);
export function claimDaily(p, today) {
  rollDay(p, today);
  if (p.day.last === today) return 0;
  const g = dailyGift(p.day.n); p.day.n++; p.day.last = today; p.coins += g; return g;
}
export function claimMission(p, id) {
  const m = p.day.m.find(x => x.id === id), M = MISSIONS[id];
  if (!m || m.done || m.v < M.goal) return 0;
  m.done = true; p.coins += M.r; p.xp += M.r; return M.r;
}
export const owns = (p, kind, id) => { const it = SHOP[kind]?.[id]; return !!it && (it.lv ? levelOf(p.xp) >= it.lv : it.p === 0 || p.own.includes(kind + ':' + id)); };
export function buy(p, kind, id) {
  const it = SHOP[kind]?.[id];
  if (!it || owns(p, kind, id)) return 'Già tuo';
  if (it.lv) return 'Si sblocca al livello ' + it.lv;
  if (p.coins < it.p) return 'Gettoni insufficienti';
  p.coins -= it.p; p.own.push(kind + ':' + id); return null;
}
export function setAvatar(p, av) {
  const n = { ...p.av };
  if (typeof av.m === 'string' && CATS[av.m]) n.m = av.m;
  for (const k of ['hat', 'dance', 'bg']) if (typeof av[k] === 'string' && owns(p, k, av[k])) n[k] = av[k];
  p.av = n;
}
// x = riepilogo di partita prodotto dal motore (summary)
export function award(p, x, today) {
  rollDay(p, today);
  const lv0 = levelOf(p.xp), s = p.st, half = x.online ? 1 : 0.6;
  const xp = Math.round((20 + x.ok * 8 + (x.won ? 40 : 0)) * half), coins = Math.round((5 + x.ok * 2 + (x.won ? 20 : 0)) * half);
  p.xp += xp; p.coins += coins;
  s.g++; s.ok += x.ok; s.tot += x.tot; s.quick += x.quick; s.run = Math.max(s.run, x.best); s.best = Math.max(s.best, x.score);
  if (x.won) { s.w++; s.s++; s.bs = Math.max(s.bs, s.s); if (x.wasLast) s.comeback++; } else if (x.rivals && !x.draw) s.s = 0;
  if (x.tot >= 7 && x.ok === x.tot) s.perfect++;
  if (x.mode === 'sudden') s.sudden = Math.max(s.sudden, x.ok);
  s.modes[x.mode] = 1;
  for (const [c, [a, b]] of Object.entries(x.cats)) { const k = s.cat[c] ||= [0, 0]; k[0] += a; k[1] += b; }
  const y = { ...x, okCats: Object.keys(x.cats).filter(c => x.cats[c][0]) }, done = [];
  for (const m of p.day.m) {
    const M = MISSIONS[m.id], was = m.v, v = M.f(y);
    if (M.set) { m.set = [...new Set([...m.set, ...[].concat(v)])]; m.v = m.set.length; } else m.v = M.max ? Math.max(m.v, v) : m.v + v;
    if (was < M.goal && m.v >= M.goal) done.push(m.id);
  }
  const badges = Object.keys(BADGES).filter(b => !p.badges.includes(b) && BADGES[b].f(p));
  p.badges.push(...badges);
  return { xp, coins, badges, missions: done, up: levelOf(p.xp) > lv0 ? levelOf(p.xp) : 0 };
}
