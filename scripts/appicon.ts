// ホーム画面に置くアイコンを icon.svg から作る: node scripts/appicon.ts
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
const mark = readFileSync('public/icon.svg', 'utf8').replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
// 端が丸く切り取られても欠けないよう、皿を中央の8割に収める
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#8fc9c6"/><g transform="translate(8 8)">${mark}</g></svg>`;
for (const [size, name] of [[180, 'apple-touch-icon'], [192, 'icon-192'], [512, 'icon-512']] as const) await sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`public/${name}.png`);
