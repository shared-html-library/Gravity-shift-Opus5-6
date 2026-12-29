// 探索で作った入力を、本物のキー(または指)の操作としてブラウザに送り、最初から最後まで遊ぶ。
// node scripts/route.ts 1 1280x720 [--touch] [--shards] [--shots=20,60,100] [--url=…]
// --shots は「その x を越えた時」に撮る
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [stage, size] = process.argv.slice(2);
const flag = (n: string): string | undefined => process.argv.find((a) => a.startsWith(`--${n}`))?.split('=')[1] ?? (process.argv.includes(`--${n}`) ? '' : undefined);
const touch = flag('touch') !== undefined, shots = (flag('shots') ?? '').split(',').filter(Boolean).map(Number);
const { hold, acts } = JSON.parse(readFileSync(`tests/routes/${stage}${flag('shards') !== undefined ? '-shards' : ''}.json`, 'utf8')) as { hold: number; acts: number[] };
const [width, height] = size.split('x').map(Number);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
const errors: string[] = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 600)); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${flag('url') ?? 'http://127.0.0.1:5173/'}?test&best&stage=${stage}${flag('rule') ? `&rule=${flag('rule')}` : ''}`);
await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 10000 }).catch(() => errors.push('起動しない'));
await page.waitForTimeout(400);
if (errors.length) { console.log(stage, errors); await browser.close(); process.exit(1); }
const cdp = await page.context().newCDPSession(page);
const spot: Record<string, { x: number; y: number }> = {};
if (touch) for (const id of ['bL', 'bR', 'bJ', 'bF']) { const b = (await page.locator(`#${id}`).boundingBox())!; spot[id] = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }
// 同時押しを確かめるため、移動の指と動作の指を別々の接触点として送る
let points: { x: number; y: number; id: number }[] = [];
const down = async (key: string, id: string, n: number): Promise<void> => { if (!touch) return page.keyboard.down(key); points.push({ ...spot[id], id: n }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points }); };
const up = async (key: string, n: number): Promise<void> => { if (!touch) return page.keyboard.up(key); const gone = points.filter((p) => p.id === n); points = points.filter((p) => p.id !== n); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: gone }); };
const adv = (n: number): Promise<[number, string]> => page.evaluate((k) => { (window as any).__advance(k); const s = (window as any).__game.session; return [s.player.x, s.state] as [number, string]; }, n);
let held = 2, x = 0, state = 'play', two = 0;
for (const a of acts) {
  const dir = a % 3, act = Math.floor(a / 3);
  if (dir !== held) { if (held < 2) await up(held ? 'ArrowLeft' : 'ArrowRight', 1); if (dir < 2) await down(dir ? 'ArrowLeft' : 'ArrowRight', dir ? 'bL' : 'bR', 1); held = dir; }
  if (act) { await down(act === 1 ? 'Space' : 'ArrowUp', act === 1 ? 'bJ' : 'bF', 2); if (held < 2) two++; }
  [x, state] = await adv(1);
  if (act) await up(act === 1 ? 'Space' : 'ArrowUp', 2);
  if (state === 'play') [x, state] = await adv(hold - 1);
  if (shots.length && x > shots[0]) { await page.screenshot({ path: `shots/s${stage}-${shots[0]}${touch ? 't' : ''}.png` }); shots.shift(); }
  if (state !== 'play') break;
}
const r = await page.evaluate(() => { const s = (window as any).__game.session; return { 秒: +s.seconds.toFixed(1), 欠片: s.shards.filter(Boolean).length, ミス: s.misses }; });
if (flag('cover') !== undefined) console.log(stage, size, JSON.stringify(await page.evaluate(() => (window as any).__veil.tally)));
console.log(`${stage} ${size}${touch ? ' 指' : ' キー'}: ${state === 'clear' ? 'クリア' : `失敗 x=${x.toFixed(1)} ${state}`}`, JSON.stringify(r), `移動と同時に押した回数${two}`, errors.length ? errors : '');
await browser.close();
process.exit(state === 'clear' ? 0 : 1);
