// Server di prova: API + file statici. PORT, DATABASE_URL, LAG (ms), DROP (0..1 richieste perse)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import postgres from 'postgres'; import { makeApi } from './api.js';
const sql = postgres(process.env.DATABASE_URL, { max: 20, onnotice: () => {} }), api = makeApi(sql), LAG = +process.env.LAG || 0, DROP = +process.env.DROP || 0;
http.createServer((q, a) => {
  if (q.method === 'POST') { let b = ''; q.on('data', c => { b += c; if (b.length > 2e4) q.destroy(); }).on('end', async () => { const now = Date.now(); if (Math.random() < DROP) return q.destroy(); if (LAG) await new Promise(r => setTimeout(r, Math.random() * LAG)); let j; try { j = JSON.parse(b); } catch { j = null; } const r = await api(j, q.headers['x-ip'] || q.socket.remoteAddress, now); a.writeHead(200, { 'content-type': 'application/json' }); a.end(JSON.stringify(r)); }); return; }
  let f = path.join('dist', decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream' }); a.end(d); });
}).listen(+process.env.PORT || 8787, () => console.log('pronto'));
