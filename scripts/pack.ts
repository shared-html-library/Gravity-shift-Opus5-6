// Blenderの描画を、余白を切り詰めてWebPにまとめ、大きさの一覧を書き出す。実行: node scripts/pack.ts
import { readdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const list: Record<string, { w: number; h: number }> = {};
await Promise.all(readdirSync('art/out').filter((f) => /^[123]_.*\.png$/.test(f)).map(async (f) => {
  const name = f.slice(0, -4);
  const trimmed = await sharp(`art/out/${f}`).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 2 }).toBuffer({ resolveWithObject: true });
  const { width, height } = trimmed.info;
  list[name] = { w: width, h: height };
  await sharp(trimmed.data).resize(640, 640, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, alphaQuality: 88 }).toFile(`public/textures/bg/${name}.webp`);
}));
const sorted = Object.fromEntries(Object.entries(list).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync('src/render/backdrops.json', JSON.stringify(sorted, null, 1) + '\n');
console.log(Object.keys(list).length, '枚');
