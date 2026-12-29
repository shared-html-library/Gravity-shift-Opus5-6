// 横持ちと全画面の案内: node scripts/guide.ts 390x844 [--url=…]
// 全画面が使える機種、使えない機種(iPhoneの代わり)、断られた場合、ホーム画面から開いた場合を、設定を差し替えて試す
import { chromium } from 'playwright-core';
import { fit } from './fit.ts';
const size = process.argv[2], url = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:5173/';
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const bad: string[] = [];
const check = (n: string, ok: boolean, v: unknown = ''): void => { console.log(ok ? '合' : '否', size, n, ok ? '' : JSON.stringify(v)); if (!ok) process.exitCode = 1; };
const NOFULL = `Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });`;
async function one(name: string, init: string, body: (p: any) => Promise<void>, touch = true): Promise<void> {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), p: any = await c.newPage(); p.setDefaultTimeout(6000);
  p.on('pageerror', (e: Error) => bad.push(e.message)); p.on('console', (m: any) => { if (m.type() === 'error') bad.push(m.text()); });
  if (init) await p.addInitScript(init);
  p.press = (s: string) => (touch ? p.locator(s).tap() : p.locator(s).click());
  p.on1 = async (id: string) => { await p.waitForSelector(`#${id}.show`, { state: 'attached' }); await p.waitForTimeout(700); };
  p.shot = (n: string) => p.screenshot({ path: `shots/guide-${size}-${n}.png` });
  p.fits = async (id: string) => { const f = await fit(p, id); check(`${name}: 収まる ${id}`, !f.length, f); };
  try { await p.goto(url); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(700); await body(p); } catch (e) { check(`${name}: 途中で止まった`, false, String((e as Error).message).slice(0, 300)); await p.shot('fail'); }
  await c.close();
}
await Promise.all([
  one('全画面あり', `window.__lock = []; ScreenOrientation.prototype.lock = (o) => { window.__lock.push(o); return Promise.resolve(); };`, async (p) => {
    await p.fits('title'); await p.shot('title'); await p.press('#title [data-cmd=start]'); await p.on1('guide'); await p.waitForTimeout(1200); await p.shot('full'); await p.fits('guide');
    await p.press('#guide [data-cmd=goFull]'); await p.on1('hud'); const s = await p.evaluate(() => ({ full: !!document.fullscreenElement, lock: (window as any).__lock, body: document.body.className }));
    check('全画面あり: 全画面になり、横向きに固定し、そのまま始まる', s.full && s.lock[0] === 'landscape' && s.body.includes('full'), s);
    await p.press('#pauseBtn'); await p.on1('pause'); await p.press('#pause [data-cmd=title]'); await p.on1('title'); check('全画面あり: 全画面のあいだは、案内のボタンを隠す', !(await p.locator('.guideBtn').isVisible()));
    await p.press('#title [data-cmd=start]'); await p.on1('hud'); check('全画面あり: 二度目は案内を挟まない', true);
  }),
  one('全画面なし', NOFULL, async (p) => {
    await p.press('#title [data-cmd=start]'); await p.on1('guide'); await p.waitForTimeout(1200); await p.shot('home'); await p.fits('guide'); check('全画面なし: ホーム画面から開く方法を出す', /ホーム画面に追加/.test(await p.locator('#guide').textContent()) && !(await p.locator('[data-cmd=goFull]').count()));
    await p.press('#guide [data-cmd=go]'); await p.on1('hud'); await p.shot('hud'); await p.press('#pauseBtn'); await p.on1('pause'); await p.shot('pause'); await p.fits('pause'); await p.press('#pause [data-cmd=guide]'); await p.on1('guide'); await p.press('#guide [data-cmd=close]'); await p.on1('pause'); check('全画面なし: ひと休みから見て、ひと休みに戻る', true);
    await p.reload(); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(700); await p.press('.guideBtn'); await p.on1('guide'); await p.press('#guide [data-cmd=close]'); await p.on1('title'); await p.press('#title [data-cmd=start]'); await p.on1('hud'); check('全画面なし: 開き直しても、題名からいつでも見られ、勝手には出ない', true);
  }),
  one('断られた', `Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('no'));`, async (p) => {
    await p.press('.guideBtn'); await p.on1('guide'); await p.press('#guide [data-cmd=goFull]'); await p.waitForTimeout(500); check('断られた: ホーム画面から開く方法に切り替わる', /ホーム画面に追加/.test(await p.locator('#guide').textContent())); await p.press('#guide [data-cmd=close]'); await p.on1('title');
  }),
  one('ホーム画面から', `Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });` + NOFULL, async (p) => { check('ホーム画面から: 案内のボタンを出さない', !(await p.locator('.guideBtn').isVisible())); await p.press('#title [data-cmd=start]'); await p.on1('hud'); check('ホーム画面から: 案内を挟まずに始まる', true); }),
  one('PC', '', async (p) => { check('PC: 案内のボタンを出さない', !(await p.locator('.guideBtn').isVisible())); await p.press('#title [data-cmd=start]'); await p.on1('hud'); check('PC: 案内を挟まずに始まる', true); }, false),
]);
check('例外なし', !bad.length, bad.slice(0, 3));
await b.close();
