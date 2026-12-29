// ゲーム内の連続コマを、主人公の周りだけ切り出して並べる
// node scripts/burst.ts ステージ 開始x,y "操作" コマ間隔 枚数 出力   操作は play.ts と同じ書き方(撮影は操作の後から)
import sharp from 'sharp';
import { chromium } from 'playwright-core';
const [stage, at, script, every, count, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(`http://127.0.0.1:5173/?test&best&stage=${stage}`);
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 10000 });
const [x, y] = at.split(',').map(Number);
await p.evaluate(([x, y]) => { const g = (window as any).__game; g.session.player.spawn(x, y); g.prev = { x, y }; g.rig.snap(x, y, 1); g.anim.reset(x, y, 1); document.querySelector<HTMLElement>('#ui')!.style.visibility = 'hidden'; }, [x, y]);
const adv = (n: number): Promise<void> => p.evaluate((k) => (window as any).__advance(k), n);
const act = async (list: string): Promise<void> => { for (const c of list.split(/\s+/).filter(Boolean)) { const [k, v] = c.split(':'), n = Number(v ?? 1);
  if (k === 'J' || k === 'F') { const key = k === 'J' ? 'Space' : 'ArrowUp'; await p.keyboard.down(key); await adv(n); await p.keyboard.up(key); continue; }
  if (k === 'R') await p.keyboard.down('ArrowRight'); else await p.keyboard.up('ArrowRight'); await adv(n); } };
await act(script);
const W = 300, H = 300, imgs: Buffer[] = [];
for (let i = 0; i < Number(count); i++) {
  const c = await p.evaluate(() => { const g = (window as any).__game, v = g.rig.camera.position.clone().set(g.session.player.x, g.session.player.y, 0).project(g.rig.camera); return [(v.x + 1) * 640, (1 - v.y) * 360]; });
  const left = Math.round(Math.min(1280 - W, Math.max(0, c[0] - W / 2))), top = Math.round(Math.min(720 - H, Math.max(0, c[1] - H / 2)));
  imgs.push(await sharp(await p.screenshot()).extract({ left, top, width: W, height: H }).png().toBuffer());
  await adv(Number(every));
}
const n = 7;
await sharp({ create: { width: W * n, height: H * Math.ceil(imgs.length / n), channels: 3, background: '#222' } }).composite(imgs.map((input, i) => ({ input, left: (i % n) * W, top: Math.floor(i / n) * H }))).png().toFile(out);
await b.close();
