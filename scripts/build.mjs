// Puts everything into one index.html that works by double-clicking it. Run: node scripts/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const font = readFileSync(new URL('../font/dots.bin', import.meta.url)).toString('base64');
const parts = { '/*style.css*/': read('src/style.css'), '/*font*/': font, '/*scripts*/': ['core', 'words', 'board', 'sound', 'app'].map((n) => read(`src/${n}.js`)).join('\n') };
let html = read('src/index.html');
for (const [mark, text] of Object.entries(parts)) {
  if (/<\/(script|style)/i.test(text)) throw new Error(`closing tag inside ${mark}`);
  html = html.replace(mark, () => text);
}
html = html.replace('<head>', '<head>\n<!-- Mamonaku, MIT licence. The letters are DotGothic16 turned into dots, SIL Open Font License 1.1, https://scripts.sil.org/OFL\n     Copyright 2020 The DotGothic16 Project Authors (https://github.com/fontworks-fonts/DotGothic16). This file is built from src/. -->');
writeFileSync(new URL('../index.html', import.meta.url), html);
console.log(`index.html, ${Math.round(html.length / 1024)} KB`);
