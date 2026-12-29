// 音を録り出して、音割れ・音量・鳴り始め・周波数の偏りを測る: node scripts/sound.ts
import sharp from 'sharp';
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome' });
const one = async (f: (p: import('playwright-core').Page) => Promise<void>): Promise<void> => { const p = await b.newPage(); p.on('pageerror', (e) => console.log('例外', e.message)); await p.goto('http://127.0.0.1:5173/sound.html'); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 8000 }); await f(p); };
await Promise.all([one(async (p) => console.table(await p.evaluate(() => (window as any).sfx()))), ...[1, 2, 3].map((w) => one(async (p) => {
  const { r, g } = await p.evaluate(([w, n]) => (window as any).song(w, n), [w, w === 1 ? 32 : 16]);
  console.log(`曲${w}`, JSON.stringify(r));
  const px = Buffer.alloc(240 * 64 * 3); g.forEach((row: number[], x: number) => row.forEach((v, k) => { const t = Math.max(0, Math.min(1, (v + 80) / 55)); px.set([t * 255, t * t * 220, 60 * (1 - t)], ((63 - k) * 240 + x) * 3); }));
  await sharp(px, { raw: { width: 240, height: 64, channels: 3 } }).resize(1200, 320, { kernel: 'nearest' }).png().toFile(`shots/song${w}.png`);
}))]);
await b.close();
