// 題名のボタンを、実際のクリックとタップで押して画面が進むかを確かめる: node scripts/buttons.ts [URL]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const one = async (name: string, o: object, press: 'click' | 'tap', cmd: string, init = ''): Promise<void> => {
  const c = await b.newContext(o), p = await c.newPage(), bad: string[] = [];
  if (init) await p.addInitScript(init);
  p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
  await p.goto(url); await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 20000 }); await p.waitForTimeout(900);
  const r = (await p.locator(`#title [data-cmd="${cmd}"]`).boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2;
  const top = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}#${e.id}.${e.getAttribute('class')}` : 'なし'; }, [x, y]);
  if (press === 'tap') await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
  // 指で初めて遊ぶときは、横持ちの案内を挟む
  if (press === 'tap' && cmd === 'start') { await p.waitForTimeout(500); await p.locator('#guide.show [data-cmd=go]').tap({ timeout: 5000 }).catch(() => bad.push('案内が出ない')); }
  await p.waitForTimeout(2000);
  const on = await p.evaluate(() => [...document.querySelectorAll('.screen, #hud')].filter((e) => e.classList.contains('on') || e.classList.contains('show')).map((e) => e.id).join() + ' / body:' + document.body.className + JSON.stringify({ ...document.body.dataset }));
  const ok = on.startsWith(cmd === 'start' ? 'hud' : cmd); if (!ok || (bad.length && !name.includes('失敗'))) process.exitCode = 1;
  console.log(ok ? '合' : '否', name, press, cmd, '| 一番上の要素', top, '| 後の画面', on, '|', bad);
  await c.close();
};
const pc = { viewport: { width: 1280, height: 720 } }, ph = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
await Promise.all([one('PC', pc, 'click', 'start'), one('PC', pc, 'click', 'shelf'), one('スマホ', ph, 'tap', 'start'), one('スマホ', ph, 'tap', 'shelf'), ...[44100, 48000, 96000].flatMap((hz) => ['start', 'shelf'].map((c) => one(`出力${hz}Hz`, pc, 'click', c, `{ const A = AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...o, sampleRate: ${hz} }); } }; }`))),
  one('音の生成が失敗', pc, 'click', 'start', 'window.AudioContext = class { constructor() { throw new Error("音なし"); } }'),
  one('動きを減らす設定', { ...pc, reducedMotion: 'reduce' }, 'click', 'start')]);
await b.close();
