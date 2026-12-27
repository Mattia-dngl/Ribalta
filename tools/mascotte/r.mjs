import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const [, , out, only, ...ids] = process.argv;
export const CLIPS = { idle: [72, 2], happy: [36, 1.5], laugh: [24, 1], sad: [72, 2], angry: [36, 1.5], shock: [48, 1.5], talk: [48, 1.5], dance: [48, 1.5], enter: [39, 1.5], point: [60, 1.5], giro: [18, 1] };
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
p.on('pageerror', e => { console.error(String(e)); process.exitCode = 1; });
await p.goto('http://localhost:8126/r.html'); await p.waitForFunction('window.ok');
for (const id of ids) { const info = await p.evaluate(k => pick(k), id), tr = {}; const t0 = Date.now(); let n0 = 0;
  for (const [clip, [n, step]] of Object.entries(CLIPS)) { if (only !== 'all' && !only.split(',').includes(clip)) continue;
    const dir = `${out}/${id}/${clip}`, tot = Math.floor(n / step + 1e-6); fs.mkdirSync(dir, { recursive: true }); tr[clip] = [];
    for (let f = 0; f < tot; f += 8) { const q = await p.evaluate(a => shots(...a), [clip, step, f, Math.min(tot, f + 8)]); q.out.forEach((d, i) => fs.writeFileSync(`${dir}/${String(f + i).padStart(3, '0')}.png`, Buffer.from(d, 'base64'))); tr[clip].push(...q.mt); n0 += q.out.length; } }
  fs.writeFileSync(`${out}/${id}/info.json`, JSON.stringify({ ...info, vp: await p.evaluate(() => vp()), tr })); console.log('OK', id, n0, 'fotogrammi', Date.now() - t0, 'ms'); }
await b.close();
