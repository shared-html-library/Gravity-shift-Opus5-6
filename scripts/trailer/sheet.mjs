// 撮ったコマを並べて1枚にする: node scripts/trailer/sheet.mjs 出力 列数 幅 場面名[:何コマおき[:始め[:終わり]]] ...
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
const [out, cols, width, ...names] = process.argv.slice(2), D = 'shots/trailer', all = readdirSync(D), W = +width, C = +cols;
const items = names.flatMap((n) => { const [name, every = 12, a = 0, b = 1e9] = n.split(':'); return all.filter((f) => new RegExp(`^${name}-\\d{4}\\.jpg$`).test(f)).filter((f) => { const i = +f.slice(-8, -4); return i % +every === 0 && i >= +a && i <= +b; }); });
const tiles = await Promise.all(items.map((f) => sharp(`${D}/${f}`).resize({ width: W }).composite([{ input: Buffer.from(`<svg width="${W}" height="16"><rect width="${Math.min(W, 92)}" height="16" fill="#000a"/><text x="3" y="12" font-size="12" font-family="sans-serif" fill="#fff">${f.slice(0, -9)} ${(+f.slice(-8, -4) / 60).toFixed(2)}</text></svg>`), left: 0, top: 0 }]).toBuffer({ resolveWithObject: true })));
let y = 0; const L = []; for (let i = 0; i < tiles.length; i += C) { const row = tiles.slice(i, i + C); row.forEach((t, k) => L.push({ input: t.data, left: k * (W + 4), top: y })); y += Math.max(...row.map((t) => t.info.height)) + 4; }
await sharp({ create: { width: C * (W + 4), height: y, channels: 3, background: '#555' } }).composite(L).jpeg({ quality: 84 }).toFile(out); console.log(items.length, '枚');
