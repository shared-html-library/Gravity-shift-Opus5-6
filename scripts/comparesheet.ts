// 元のゲームと同じ場面を左右に並べる: node scripts/comparesheet.ts → docs/images/compare.webp
// 先に compare.ts(元のゲーム)、uishots.ts 1280x720、play.ts(run と flip)で撮っておく
import sharp from 'sharp';
const ROWS: [string, string, string][] = [
  ['題名', 'old-title', 'ui-1280x720-title'], ['ステージ選択', 'old-select', 'ui-1280x720-shelf'],
  ['走る', 'old-run', 'new-run'], ['重力を反転する', 'old-flip', 'new-flip'], ['一時停止', 'old-pause', 'ui-1280x720-pause'],
];
const W = 720, H = 405, P = 12, T = 34;
const label = (t: string, x: number, y: number): string => `<text x="${x}" y="${y}" font-family="Yu Gothic UI" font-size="20" fill="#20304f">${t}</text>`;
const height = T + ROWS.length * (H + T + P);
const layers = [{ input: Buffer.from(`<svg width="${W * 2 + P * 3}" height="${height}">${label('元(2026年5月)', P, 24)}${label('今回', W + P * 2, 24)}${ROWS.map(([t], i) => label(t, P, T + i * (H + T + P) + 24)).join('')}</svg>`), left: 0, top: 0 }];
for (const [i, [, a, b]] of ROWS.entries()) for (const [k, n] of [a, b].entries())
  layers.push({ input: await sharp(`shots/${n}.png`).resize(W, H).toBuffer(), left: P + k * (W + P), top: T + i * (H + T + P) + T });
await sharp({ create: { width: W * 2 + P * 3, height, channels: 3, background: '#f4f2e8' } }).composite(layers).webp({ quality: 84 }).toFile('docs/images/compare.webp');
