// Sfida a squadre con più telefoni veri e propri (una finestra ciascuno). URL, SQ (squadre), N (telefoni), TV=1, SHOT=cartella
import { chromium, errors, enter } from './lib.mjs';
const U = process.env.URL || 'http://localhost:8787/', SQ = +process.env.SQ || 3, N = +process.env.N || 5, TV = !!process.env.TV, D = process.env.SHOT, remote = !U.includes('localhost');
const px = process.env.HTTPS_PROXY, b = await chromium.launch(remote && px ? { proxy: { server: px } } : {}), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const SZ = [[390, 844], [360, 640], [412, 915], [320, 568], [430, 932], [375, 667]], nm = ['Anna', 'Bruno', 'Carla', 'Dario', 'Elena', 'Fabio', 'Gaia', 'Hugo', 'Irene'];
const phone = async (i, url = U, [w, h] = SZ[i % 6]) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 700, deviceScaleFactor: 1.5 }), p = await c.newPage(); p.er = errors(p); p.setDefaultTimeout(20000); await p.goto(url); await p.locator('.pick button').nth(Math.abs(i) % 10).click(); p.nm = await enter(p, i < 0 ? 'Schermo' : nm[i]); return p; };
const shot = (p, n) => D && p.screenshot({ path: `${D}/${n}.png` }), must = (x, m) => { if (!x) { console.log('NO  ', m); process.exitCode = 1; } else log('ok  ', m); };
const ph = p => p.evaluate(() => document.querySelector('.game')?.className.match(/ph-(\w+)/)?.[1]);
const h = await phone(TV ? -1 : 0, U, TV ? [1280, 720] : undefined); await h.waitForTimeout(1500); await shot(h, 'home');
await h.click('.sq'); await h.waitForTimeout(450); await h.click(`button:has-text("${SQ} squadre")`); if (process.env.SZ) await h.click(`fieldset:has(legend:text-is("Quanti giocatori per squadra?")) button:text-is("${process.env.SZ}")`); if (TV) await h.click('text=Su uno schermo grande'); await h.waitForTimeout(600); await shot(h, 'squadre'); await h.click('.cta .btn.pri');
await h.waitForSelector('.code .big'); const code = await h.textContent('.code .big'); log('stanza', code);
const ps = TV ? [] : [h]; ps.push(...await Promise.all(Array.from({ length: N - ps.length }, (_, k) => phone(k + ps.length, U.split('#')[0] + '#g-' + code)))); for (const p of ps) await p.waitForSelector('.tcols');
await h.waitForFunction(n => document.querySelectorAll('.tcol li:not(.empty)').length === n, N); must(true, `${N} telefoni nella stanza`);
const cnt = p => p.$$eval('.tcol', e => e.map(x => x.querySelectorAll('li:not(.empty)').length)); must(Math.max(...await cnt(h)) - Math.min(...await cnt(h)) <= 1, 'squadre pari: ' + await cnt(h));
// l'ultimo telefono cambia squadra e tutti lo vedono (con posti contati prima si libera un posto)
if (!process.env.SZ) { const L = ps[N - 1]; await L.waitForTimeout(500); const cur = await L.$$eval('.tcol', e => e.findIndex(x => x.classList.contains('mine'))), to = (cur + 1) % SQ; await L.locator('.thead').nth(to).click(); await L.waitForSelector(`.tcol:nth-child(${to + 1}).mine`); await h.waitForFunction(([i, n]) => document.querySelectorAll('.tcol')[i].textContent.includes(n), [to, nm[N - 1]]); must(true, 'cambio squadra visto dal capocomico'); } await h.click('text=Mescola le squadre'); await h.waitForTimeout(1500); must(Math.max(...await cnt(h)) - Math.min(...await cnt(h)) <= 1, 'mescolate: ' + await cnt(h));
await h.evaluate(() => document.querySelector('.game>section').scrollTo(0, 0)); await shot(h, 'lobby'); if (ps[1] !== h) await shot(ps[1], 'lobby2'); await h.evaluate(() => document.querySelector('.cats').scrollIntoView()); await h.waitForTimeout(500); await shot(h, 'categorie');
await h.click('fieldset:has(legend:text-is("Domande")) button:text-is("6")'); await h.click('text=Via al sipario');
const all = TV ? [h, ...ps] : ps; let seen = '', q = 0, rev = 0, bad = 0, lag = []; const end = Date.now() + 200000;
while (Date.now() < end) {
  const s = await ph(h); if (s === 'podium') break;
  const k = s + await h.evaluate(() => document.querySelector('.gmid b')?.textContent); if (k === seen) { await h.waitForTimeout(120); continue; } seen = k; const t = Date.now();
  await Promise.all(all.map(p => p.waitForSelector('.ph-' + s, { timeout: 6000 }).then(() => lag.push(Date.now() - t)).catch(() => { bad++; })));
  if (s === 'intro' && q === 0) { await h.waitForTimeout(500); await shot(ps[0], 'intro0'); await h.waitForTimeout(1500); await shot(ps[0], 'intro'); }
  if (s === 'question') { q++; await h.waitForTimeout(600); const tx = await Promise.all(all.map(p => p.textContent('.card.q h1').catch(() => ''))); if (new Set(tx.map(x => x.slice(0, 5))).size > 1) { bad++; log('domande diverse', tx); } await Promise.all(ps.map(async (p, i) => { await p.waitForTimeout(i * 260); await p.locator('.ans button').nth((i + q) % 4).click({ timeout: 2500 }).catch(() => {}); if (i === N - 2 && q < 3) { await p.waitForTimeout(200); await shot(p, 'domanda' + q); if (TV) await shot(h, 'tvdomanda' + q); } })); }
  if (s === 'reveal') { rev++; await h.waitForTimeout(1300); if (rev < 3) { await shot(ps[1], 'esito' + rev); if (TV) await shot(h, 'tvesito' + rev); } const sc = await Promise.all(all.map(p => p.$$eval('.race .pt', e => e.map(x => x.textContent).join('|')).catch(() => '?'))); if (new Set(sc).size > 1) { await h.waitForTimeout(700); const s2 = await Promise.all(all.map(p => p.$$eval('.race .pt', e => e.map(x => x.textContent).join('|')).catch(() => '?'))); if (new Set(s2.filter(x => x)).size > 1) { bad++; log('punteggi diversi', s2); } } }
  if (s === 'wheel') { await h.waitForTimeout(4200); await shot(ps[0], 'ruota'); }
}
await Promise.all(all.map(p => p.waitForSelector('.ph-podium', { timeout: 9000 }).catch(() => { bad++; }))); await h.waitForTimeout(1800); await shot(ps[1], 'podio'); if (TV) await shot(h, 'tvpodio');
must(await ph(h) === 'podium', 'partita finita: ' + await h.textContent('.pod h1').catch(() => '?')); must(q === 6 && !bad, `${q} domande, disallineamenti ${bad}, ritardo massimo tra telefoni ${Math.max(...lag)} ms`);
const er = all.flatMap(p => p.er); must(!er.length, 'errori nella console: ' + er.slice(0, 3).join(' ; ')); // sul sito vero i giocatori di prova si cancellano, per non sporcare le classifiche
if (remote) for (const p of all) { await p.goto(U).catch(() => {}); await p.click('[aria-label="Impostazioni"]').catch(() => {}); await p.waitForTimeout(500); await p.click('text=Cancella tutto e ricomincia').catch(() => {}); await p.click('text=Sì, cancella').catch(() => {}); await p.waitForSelector('#stage-pw').catch(() => console.log('NO   giocatore di prova non cancellato')); }
await b.close();
