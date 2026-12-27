import fs from 'node:fs';
const out = [];
for (const f of fs.readdirSync('questions').sort()) {
  const cat = f.replace('.txt', '');
  fs.readFileSync('questions/' + f, 'utf8').trim().split('\n').forEach((l, i) => { const [d, q, ...o] = l.split('|'); out.push({ id: cat + '-' + (i + 1), cat, d: +d, q, o }); });
}
fs.writeFileSync('src/questions.json', '[\n' + out.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(out.length, 'domande');
