# Ribalta

Il quiz che ribalta la classifica: dieci mascotte, tredici modalità, sfide a 2, 3 o 4 squadre con ognuno sul proprio telefono.

**Gioca: https://mattia-dngl.github.io/Ribalta/**

## Com'è fatto

- `src/`: interfaccia (Preact) e motore di gioco (`engine.js`, `meta.js`), usato anche dal server.
- Per giocare ci si registra con un nome unico e una password; ogni partita ha il suo codice.
- `server/api.js`: tutte le partite si giocano sul server, che tiene tempo, risposte e punteggi. Il telefono manda solo le azioni.
- `server/schema.sql`: tabelle in uno schema privato, non leggibile con la chiave pubblica.
- `supabase/functions/api/`: la funzione che espone il server.
- `test/`: prove del motore, del server e nel browser.

Le domande non sono nel repository, perché chiunque potrebbe leggere le risposte: stanno solo nella tabella `app.questions`. Per aggiungerne una basta una riga con categoria, difficoltà (1, 2 o 3), testo e quattro opzioni, la prima delle quali è quella giusta. Il server la usa entro dieci minuti.

## Comandi

```
npm install
npm run build      # sito, con i valori di .env (vedi .env.example)
npm run dev        # server di prova locale, con DATABASE_URL
npm test           # richiede src/questions.json e un database di prova
```

Il sito pubblicato è il contenuto del ramo `gh-pages`.

## Mascotte

Le animazioni in `public/m` sono fogli di fotogrammi ricavati dai modelli 3D con gli script in `tools/mascotte` (`r.mjs` rende i fotogrammi, `h.mjs` gli accessori, `build.py` monta i fogli e calcola dove poggiano gli accessori). Il componente `Masc` in `src/mascots.jsx` li disegna su canvas.
