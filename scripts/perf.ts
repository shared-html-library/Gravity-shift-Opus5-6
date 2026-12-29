// 実時間で遊ばせて、フレーム時間を測る: node scripts/perf.ts 390x844 倍率 CPUの遅さ [ステージ]
import { chromium } from 'playwright-core';
const [size, scale, slow, stage] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', ...(process.env.UNCAP ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(scale) });
await page.goto(`http://127.0.0.1:${process.env.PORT ?? 5173}/?debug&stage=${stage ?? 1}`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) });
await page.waitForTimeout(3500);
await page.keyboard.down('ArrowRight');
const r = await page.evaluate(() => new Promise((ok) => {
  const g = (window as any).__game, t: number[] = [], cpu: number[] = []; let last = performance.now(), n = 0;
  const frame = g.frame.bind(g); g.frame = (...a: unknown[]) => { const s = performance.now(); frame(...a); cpu.push(performance.now() - s); };
  const f = (now: number): void => { t.push(now - last); last = now; if (++n < 420) requestAnimationFrame(f); else {
    t.shift(); t.sort((a, b) => a - b); cpu.sort((a, b) => a - b);
    ok({ 平均fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), 遅い1pct: +t[Math.floor(t.length * 0.99)].toFixed(1), JSの中央値ms: +cpu[cpu.length >> 1].toFixed(2), 品質段: (window as any).__quality.level, 比率: g.renderer.getPixelRatio(), 描画命令: g.renderer.info.render.calls });
  } };
  requestAnimationFrame(f);
}));
console.log(size, `×${scale} CPU${slow}倍遅`, JSON.stringify(r));
await browser.close();
