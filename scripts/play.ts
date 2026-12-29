// 実際のキー入力で遊ばせて、好きな時点を撮る。
// 例: node scripts/play.ts "stage=1" 1280x720 shots/a "R:60 J:1 R:40 @one F:1 R:30 @two"
//   R/L=押したまま進む、J/F=押して1ステップ、N=何も押さない、@名前=撮影、K:x,y=その場所へ移す(検証用)
import { chromium } from 'playwright-core';

const [query, size, prefix, script] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width, height } });
let dead = false;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1200)); });
page.on('pageerror', (e) => { console.log('[例外]', e.message); dead = true; });
await page.goto(`http://127.0.0.1:5173/?test&${query}`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 8000 }).catch(() => { dead = true; console.log('起動しない'); });
const adv = (n: number): Promise<void> => page.evaluate((k) => (window as any).__advance(k), n);
await page.waitForTimeout(500);
const KEY: Record<string, string> = { R: 'ArrowRight', L: 'ArrowLeft' };
for (const c of dead ? [] : script.split(/\s+/)) {
  if (c.startsWith('@')) { await page.screenshot({ path: `${prefix}-${c.slice(1)}.png` }); continue; }
  const [k, v] = c.split(':');
  if (k === 'K') { const [x, y] = v.split(',').map(Number); await page.evaluate(([x, y]) => { const g = (window as any).__game; g.session.player.spawn(x, y); g.prev = { x, y }; g.rig.snap(x, y, 1); g.anim.reset(x, y, 1); }, [x, y]); continue; }
  const n = Number(v ?? 1);
  if (k === 'J' || k === 'F') {
    // 直前の移動キーは押したままにする
    await page.keyboard.down(k === 'J' ? 'Space' : 'ArrowUp'); await adv(1); await page.keyboard.up(k === 'J' ? 'Space' : 'ArrowUp'); if (n > 1) await adv(n - 1);
    continue;
  }
  for (const [name, key] of Object.entries(KEY)) if (name === k) await page.keyboard.down(key); else await page.keyboard.up(key);
  await adv(n);
}
console.log(await page.evaluate(() => { const g = (window as any).__game; const s = g?.session; return s && JSON.stringify({ x: +s.player.x.toFixed(2), y: +s.player.y.toFixed(2), state: s.state, misses: s.misses, cp: s.checkpoint, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }); }));
await browser.close();
