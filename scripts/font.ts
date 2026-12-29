// 画面で使う文字だけを抜き出して、書体を軽くする: node scripts/font.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import subsetFont from 'subset-font';
const text = [...readdirSync('src/app').map((f) => `src/app/${f}`), 'src/core/stages.ts', 'index.html'].map((f) => readFileSync(f, 'utf8')).join('');
const used = [...new Set(text + '0123456789:.')].filter((c) => c >= ' ').join('');
const out = await subsetFont(readFileSync('art/fonts/ZenAntiqueSoft-Regular.ttf'), used, { targetFormat: 'woff2' });
writeFileSync('src/assets/ui.woff2', out);
console.log(`${used.length}文字 ${(out.length / 1024).toFixed(0)}KB`);
