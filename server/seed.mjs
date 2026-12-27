import fs from 'node:fs'; import postgres from 'postgres'; const sql = postgres(process.env.DATABASE_URL), q = JSON.parse(fs.readFileSync('src/questions.json'));
await sql`insert into app.questions ${sql(q.map(x => ({ id: x.id, cat: x.cat, d: x.d, q: x.q, o: sql.json(x.o) })))} on conflict (id) do update set q = excluded.q, o = excluded.o, d = excluded.d`; console.log(q.length); await sql.end();
