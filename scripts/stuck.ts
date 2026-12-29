// 離した知らせが抜けたり、形が違ったりしても、移動が入り続けないか: node scripts/stuck.ts [URL]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const check = (n: string, ok: boolean, v: unknown): void => { console.log(ok ? '合' : '否', n, JSON.stringify(v)); if (!ok) process.exitCode = 1; };
type K = { code: string; key: string; vk: number };
const R: K = { code: 'ArrowRight', key: 'ArrowRight', vk: 39 }, L: K = { code: 'ArrowLeft', key: 'ArrowLeft', vk: 37 }, SP: K = { code: 'Space', key: ' ', vk: 32 };
async function one(name: string, want: 'stop' | 'move', body: (k: { down(q: K, repeat?: boolean): Promise<unknown>; up(q: K): Promise<unknown>; hold(q: K, ms: number): Promise<void>; wait(ms: number): Promise<void> }) => Promise<void>): Promise<void> {
  const c = await b.newContext({ viewport: { width: 960, height: 540 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(), bad: string[] = [];
  p.on('pageerror', (e) => bad.push(e.message));
  await p.goto(`${url}?debug&best&stage=1`); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(700);
  const d = await c.newCDPSession(p);
  const send = (type: string, q: K, autoRepeat = false): Promise<unknown> => d.send('Input.dispatchKeyEvent', { type: type as 'keyDown', code: q.code, key: q.key, windowsVirtualKeyCode: q.vk, autoRepeat });
  const wait = (ms: number): Promise<void> => p.waitForTimeout(ms);
  const k = { down: (q: K, r = false) => send('keyDown', q, r), up: (q: K) => send('keyUp', q), wait,
    hold: async (q: K, ms: number) => { await send('keyDown', q); const t = Date.now(); await wait(Math.min(ms, 500)); while (Date.now() - t < ms) { await send('keyDown', q, true); await wait(33); } } };
  // どの場面でも、先に普通の長押しを1回して、この環境の繰り返しの速さを見せる
  await k.hold(R, 800); await k.up(R); await k.hold(L, 800); await k.up(L); await wait(150);
  await body(k);
  const vx = await p.evaluate(() => (window as any).__game.session.player.vx);
  check(name, (want === 'stop' ? Math.abs(vx) < 0.01 : Math.abs(vx) > 1) && !bad.length, { vx, bad }); await c.close();
}
const noCode = (q: K): K => ({ ...q, code: '' });
await Promise.all([
  one('短く押して、離した知らせが抜ける', 'stop', async (k) => { await k.down(R); await k.wait(1300); }),
  one('繰り返しが1、2回届いた後に抜ける', 'stop', async (k) => { await k.hold(R, 540); await k.wait(700); }),
  one('長く押した後に抜ける', 'stop', async (k) => { await k.hold(R, 1000); await k.wait(700); }),
  one('離した知らせに、キーの位置がない', 'stop', async (k) => { await k.hold(R, 300); await k.up(noCode(R)); await k.wait(100); }),
  one('跳んだ後に離した知らせに、キーの位置がない', 'stop', async (k) => { await k.hold(R, 300); await k.down(SP); await k.up(SP); await k.up(noCode(R)); await k.wait(100); }),
]);
await Promise.all([
  one('普通に押し続けている', 'move', async (k) => { await k.hold(R, 1500); }),
  one('押したまま跳び、その後も押し続けている', 'move', async (k) => { await k.hold(R, 300); await k.down(SP); await k.up(SP); await k.wait(1500); }),
  one('跳ぶキーを押したまま動き出し、跳ぶキーだけ離す', 'move', async (k) => { await k.down(SP); await k.down(R); await k.up(SP); await k.wait(1500); }),
  one('普通に離す', 'stop', async (k) => { await k.hold(R, 300); await k.up(R); await k.wait(100); }),
]);
// F8 で記録を写し取れる
{ const c = await b.newContext({ permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); await p.goto(`${url}?debug&best&stage=1`); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(700); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(100); await p.keyboard.press('F8'); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/f8.png' }); const t = await p.evaluate(() => navigator.clipboard.readText()); check('F8で操作の記録を写し取れる', /ArrowRight=right/.test(t) && /押す ArrowRight/.test(t), t); }
await b.close();
