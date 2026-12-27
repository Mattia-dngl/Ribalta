import { chromium, serve, errors } from './lib.mjs';
const s = await serve('dist-artifact'), b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }), p = await c.newPage(), er = errors(p); await p.clock.install();
const o = '/tmp/shots/'; const snap = n => p.screenshot({ path: o + n + '.png' });
await p.goto(s.url); await p.waitForTimeout(2000); await snap('01-welcome');
await p.fill('#stage-name', 'Vale'); await p.click('text=Entra in teatro'); await p.waitForTimeout(700); await snap('02-home');
await p.click('text=Scegli la modalità'); await p.waitForTimeout(400); await snap('03-modes'); await p.click('.modes button >> nth=1'); await p.waitForTimeout(400); await snap('04-setup');
await p.click('nav >> text=Premi'); await p.waitForTimeout(400); await snap('05-premi'); await p.click('nav >> text=Camerino'); await p.waitForTimeout(400); await snap('06-camerino'); await p.click('nav >> text=Profilo'); await p.waitForTimeout(400); await snap('07-profilo'); await p.click('text=La compagnia'); await p.waitForTimeout(400); await snap('08-troupe');
await p.click('nav >> text=Gioca'); await p.click('text=Gioca subito'); await p.waitForTimeout(900); await snap('09-intro');
const done = {};
for (let i = 0; i < 400; i++) {
  const ph = await p.evaluate(() => document.querySelector('.game')?.className.match(/ph-(\w+)/)?.[1]);
  if (ph === 'question') { if (!done.q) { await p.waitForTimeout(700); await snap('10-question'); done.q = 1; } const bt = p.locator('.ans button:not([disabled])'); await p.clock.runFor(500); if (await bt.count()) await bt.nth(i % 4).click({ timeout: 800 }).catch(() => {}); await p.waitForTimeout(150); }
  else if (ph === 'reveal') { if ((done.r = (done.r || 0) + 1) < 3) { await p.waitForTimeout(900); await snap('11-reveal' + done.r); } await p.clock.runFor(500); await p.click('text=/Avanti|Alla classifica/', { timeout: 800 }).catch(() => {}); }
  else if (ph === 'wheel') { if (!done.w) { await p.waitForTimeout(4200); await snap('12-wheel'); done.w = 1; } await p.clock.runFor(7000); }
  else if (ph === 'intro') { const t = await p.textContent('.intro h1').catch(() => ''); if (/Ruba|rischio/.test(t || '') && !done[t]) { await p.waitForTimeout(500); await snap('13-' + t.replace(/\W/g, '')); done[t] = 1; } await p.clock.runFor(9000); }
  else if (ph === 'podium') { await p.waitForTimeout(1200); await snap('14-podium'); break; }
}
console.log('errori', er); await b.close(); s.close();
