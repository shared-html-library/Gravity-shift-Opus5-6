// スマホ固有の動きを確かめる: node scripts/touch.ts [URL]
// 指を滑らせて左右を切り替える、滑らせながら跳ぶ、遊びの途中で向きを変える、裏に回すと止まる、ボタンの大きさ
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p = await c.newPage(), bad: string[] = [];
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => bad.push(e.message));
const check = (n: string, ok: boolean, v: unknown = ''): void => { console.log(ok ? '合' : '否', n, JSON.stringify(v)); if (!ok) process.exitCode = 1; };
try {
  await p.goto(`${url}?debug&best`); await p.waitForFunction(() => document.body.dataset.ready === '1');
  await p.locator('[data-cmd=start]').tap(); await p.waitForTimeout(1400);
  const cdp = await c.newCDPSession(p);
  const at = async (s: string): Promise<{ x: number; y: number; w: number; h: number }> => { const r = (await p.locator(s).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
  const st = (): Promise<{ x: number; y: number; vx: number; g: boolean; paused: boolean }> => p.evaluate(() => { const g = (window as any).__game, q = g.session.player; return { x: q.x, y: q.y, vx: q.vx, g: q.grounded, paused: g.paused }; });
  const send = (type: string, pts: { x: number; y: number; id: number }[]): Promise<unknown> => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: pts.map(({ x, y, id }) => ({ x, y, id })) });
  const [L, R, J, F, P] = await Promise.all(['#bL', '#bR', '#bJ', '#bF', '#hud button'].map(at));
  check('ボタンは48px以上', [L, R, J, F, P].every((q) => q.w >= 47.5 && q.h >= 47.5), [L, R, J, F, P].map((q) => Math.round(q.w)));
  await send('touchStart', [{ ...R, id: 1 }]); await p.waitForTimeout(250); const a = await st();
  await send('touchMove', [{ x: (L.x + R.x) / 2, y: L.y, id: 1 }]); await send('touchMove', [{ ...L, id: 1 }]); await p.waitForTimeout(250); const d = await st();
  check('滑らせて左右が切り替わる', a.vx > 0 && d.vx < 0, [a.vx, d.vx]);
  await send('touchStart', [{ ...L, id: 1 }, { ...J, id: 2 }]); await p.waitForTimeout(130); const e = await st();
  check('滑らせた指のまま、別の指で跳べる', e.vx < 0 && !e.g, e);
  await send('touchEnd', [{ ...J, id: 2 }]); await send('touchEnd', [{ ...L, id: 1 }]); await p.waitForTimeout(600); const f = await st();
  check('離すと止まる', Math.abs(f.vx) < 0.01, f.vx);
  await send('touchStart', [{ ...R, id: 1 }]); await p.waitForTimeout(150);
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500);
  const g = await p.evaluate(() => { const q = document.querySelector('canvas')!; const k = (window as any).__game; return { canvas: q.width / q.height, css: innerWidth / innerHeight, cam: k.rig.camera.aspect, page: document.documentElement.scrollWidth <= innerWidth }; });
  check('向きを変えると画面が合う', Math.abs(g.cam - g.css) < 0.02 && Math.abs(g.canvas - g.css) < 0.02 && g.page, g);
  await send('touchEnd', [{ ...R, id: 1 }]); await p.waitForTimeout(300); const h = await st();
  check('向きを変えた後、押しっぱなしにならない', Math.abs(h.vx) < 0.01, h.vx);
  const R2 = await at('#bR'); await send('touchStart', [{ ...R2, id: 3 }]); await p.waitForTimeout(200); check('新しい位置のボタンが効く', (await st()).vx > 0); await send('touchEnd', [{ ...R2, id: 3 }]);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(200);
  const s = await p.evaluate(() => ({ paused: (window as any).__game.paused, audio: (window as any).__sound.ctx?.state }));
  check('裏に回すと止まり、音も止まる', s.paused && s.audio !== 'running', s);
  check('例外なし', bad.length === 0, bad);
} finally { await b.close(); }
