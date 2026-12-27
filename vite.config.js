import { defineConfig } from 'vite'; import preact from '@preact/preset-vite'; import fs from 'node:fs'; import { viteSingleFile } from 'vite-plugin-singlefile';
// Domande nel client: solo nell'artefatto; la versione online le chiede al server.
const questions = mode => ({ name: 'questions', resolveId: i => i === 'virtual:questions' ? '\0q' : null, load: i => { if (i !== '\0q') return null; return 'export default ' + (mode === 'artifact' ? JSON.stringify(JSON.parse(fs.readFileSync('src/questions.json'))) : '[]'); } });
// Icona e installazione sul telefono: solo nel sito, l'artefatto è un file unico
const appTags = mode => ({ name: 'app-tags', transformIndexHtml: () => mode === 'artifact' ? [] : [{ tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' } }, { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icon-180.png' } }, { tag: 'meta', attrs: { name: 'apple-mobile-web-app-capable', content: 'yes' } }] });
// `vite build` crea la versione da pubblicare (online se VITE_API è impostata); `--mode artifact` un unico file HTML senza rete.
export default defineConfig(({ mode }) => ({
  base: './', publicDir: mode === 'artifact' ? false : 'public', plugins: [questions(mode), appTags(mode), preact(), ...(mode === 'artifact' ? [viteSingleFile()] : [])],
  define: { __ONLINE__: JSON.stringify(mode !== 'artifact') },
  build: { outDir: mode === 'artifact' ? 'dist-artifact' : 'dist', assetsInlineLimit: mode === 'artifact' ? 1e8 : 4096, target: 'es2020' },
}));
