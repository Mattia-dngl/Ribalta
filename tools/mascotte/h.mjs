import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import fs from 'node:fs';
const { chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright');
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', e => console.error(String(e))); p.on('console', m => m.type() === 'error' && console.log(m.text()));
await p.goto('http://localhost:8126/h.html'); await p.waitForFunction('window.ok', null, { timeout: 15000 }); fs.mkdirSync('/tmp/m/hats', { recursive: true });
for (const k of await p.evaluate('ks')) fs.writeFileSync(`/tmp/m/hats/${k}.png`, Buffer.from(await p.evaluate(k => hat(k), k), 'base64')); await b.close();
