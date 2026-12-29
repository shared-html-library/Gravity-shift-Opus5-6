// 主人公を高解像度で寄って撮る: node scripts/closeup.ts 出力.png  (左から題名、待機、走り、喜び3コマ)
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 3 });
p.setDefaultTimeout(9000); p.on('pageerror', (e) => console.log('例外', e.message));
const out: Buffer[] = [];
const snap = async (): Promise<void> => {
  const q = await p.evaluate(() => { const g = (window as any).__game, v = g.anim.root.position.clone().project(g.rig.camera); return { x: (v.x + 1) * 640, y: (1 - v.y) * 360, u: 720 / g.rig.h }; });
  const r = q.u * 1.0, x = Math.max(0, Math.min(1280 - 2 * r, q.x - r)), y = Math.max(0, Math.min(720 - 2 * r, q.y - r));
  out.push(await sharp(await p.screenshot({ clip: { x, y, width: 2 * r, height: 2 * r } })).resize(560, 560).png().toBuffer());
};
try {
  await p.goto('http://127.0.0.1:5173/?debug&best'); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(1500); await snap();
  await p.goto('http://127.0.0.1:5173/?debug&best&stage=1'); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(1500); await snap();
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(500); await snap(); await p.keyboard.up('ArrowRight');
  await p.evaluate(() => { const g = (window as any).__game, q = g.session.player; q.x = 151; q.y = -1.9; g.prev.x = q.x; g.prev.y = q.y; });
  await p.keyboard.down('ArrowRight'); await p.waitForTimeout(1500); for (let i = 0; i < 3; i++) { await snap(); await p.waitForTimeout(130); }
} finally { await b.close(); }
await sharp({ create: { width: 1680, height: 1120, channels: 3, background: '#222' } }).composite(out.map((input, i) => ({ input, left: i % 3 * 560, top: Math.floor(i / 3) * 560 }))).png().toFile(process.argv[2]);
