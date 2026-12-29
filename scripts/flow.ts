// 題名からの難しさの選択と、上の難しさへ進む導線を、保存の状態を変えて押す: node scripts/flow.ts 1280x720 [--touch] [--url=…]
import { chromium } from 'playwright-core';
const size = process.argv[2], touch = process.argv.includes('--touch'), url = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:5173/';
const [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const bad: string[] = [];
const check = (n: string, ok: boolean, v: unknown = ''): void => { console.log(ok ? '合' : '否', size, n, ok ? '' : JSON.stringify(v)); if (!ok) process.exitCode = 1; };
const rec = (n: number, sh = 3): unknown[] => [0, 1, 2, 3, 4, 5].map((i) => ({ clear: i < n, best: i < n ? 40 + i : 0, shards: [0, 1, 2].map((k) => i < n && k < sh) }));
async function open(save: object | null, body: (p: any) => Promise<void>): Promise<void> {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), p: any = await c.newPage();
  p.setDefaultTimeout(6000); p.on('pageerror', (e: Error) => bad.push(e.message)); p.on('console', (m: any) => { if (m.type() === 'error') bad.push(m.text()); });
  if (save) await p.addInitScript((s: string) => { if (!localStorage.getItem('gravity-shift-tsugu/1')) localStorage.setItem('gravity-shift-tsugu/1', s); }, JSON.stringify(save));
  p.press = (s: string) => (touch ? p.locator(s).tap() : p.locator(s).click());
  p.shot = (n: string) => p.screenshot({ path: `shots/flow-${size}-${n}.png` });
  p.on1 = async (id: string) => { await p.waitForSelector(`#${id}.show`, { state: 'attached' }); await p.waitForTimeout(800); };
  p.adv = (n: number) => p.evaluate((k: number) => (window as any).__advance(k), n);
  p.st = () => p.evaluate(() => { const g = (window as any).__game; return { stage: g.stage + 1, rule: g.session.rule, state: g.session.state, start: document.querySelector('#title [data-cmd=start]')?.textContent, tabs: [...document.querySelectorAll('#title .rules small')].map((e) => e.textContent).join(' '), goal: document.querySelector('.goal')?.textContent, menu: document.querySelector('#clear .menu')?.textContent, save: JSON.parse(localStorage.getItem('gravity-shift-tsugu/1') ?? '{}') }; });
  // はみ出しと重なり: 見えているボタンが画面の中にあり、互いに重ならない
  p.fit = (id: string) => p.evaluate((id: string) => { const r = [...document.querySelectorAll(`#${id} button, #${id} h2, #${id} .logo, #${id} .ruleNote`)].filter((e) => (e as HTMLElement).offsetParent || e.tagName === 'svg').map((e) => [e.className.toString().slice(0, 12) || e.textContent, e.getBoundingClientRect(), e] as const); const out: string[] = []; for (const [n, q, e] of r) { if (q.left < 0 || q.top < 0 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1) out.push(`外:${n}`); if ((e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1) out.push(`あふれ:${n}`); for (const [m, w, f] of r) if (e !== f && !e.contains(f) && !f.contains(e) && q.left < w.right - 2 && w.left < q.right - 2 && q.top < w.bottom - 2 && w.top < q.bottom - 2) out.push(`重なり:${n}/${m}`); } const pl = document.querySelector(`#${id} .plate`); if (pl && pl.scrollHeight > pl.clientHeight + 1) out.push('陶板が縦にあふれる'); return out; }, id);
  try { await p.goto(`${url}?test&best`); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(500); await p.adv(20); await body(p); } catch (e) { check('途中で止まった', false, String((e as Error).message).slice(0, 300)); await p.shot('fail'); }
  await c.close();
}
const fits = async (p: any, id: string, n: string): Promise<void> => { const f = await p.fit(id); check(`収まる: ${n}`, !f.length, f); };
const win = (p: any): Promise<void> => p.evaluate(() => { const s = (window as any).__game.session; s.player.spawn(s.def.goal.x, s.def.goal.y); });
await Promise.all([
  open(null, async (p) => {
    let s = await p.st(); check('初めて: 0/3が3つ', s.tabs === '実績 0/3 実績 0/3 実績 0/3' && s.start === 'はじめる', s); await p.shot('new'); await fits(p, 'title', '題名');
    await p.press('#title [data-cmd="rule:bare"]'); await p.waitForTimeout(150); await p.shot('new-bare'); await fits(p, 'title', '題名 風鈴なし');
    await p.press('.goal button'); await p.on1('medals'); await p.shot('medals'); await fits(p, 'medals', '実績'); await p.press('#medals [data-cmd=close]'); await p.on1('title');
    await p.press('#title [data-cmd=start]'); await p.on1('hud'); s = await p.st(); check('題名から風鈴なしで始まる', s.rule === 'bare' && s.stage === 1, s);
    await p.press('#pauseBtn'); await p.on1('pause'); await p.shot('pause'); await fits(p, 'pause', 'ひと休み'); await p.press('#pause [data-cmd=title]'); await p.on1('title'); s = await p.st(); check('ひと休みからタイトルへ戻る', s.save.rule === 'bare', s);
    await p.press('#title [data-cmd="rule:normal"]'); await p.press('#title [data-cmd=start]'); await p.on1('hud'); await win(p); await p.adv(5); await p.on1('clear'); s = await p.st(); await p.shot('clear-clean'); await fits(p, 'clear', 'クリア');
    check('割れずに通すと、風鈴なしに誘う', /風鈴なしでもう一度/.test(s.menu), s.menu); await p.press('#clear [data-cmd="same:bare"]'); await p.on1('hud'); s = await p.st(); check('同じ面が風鈴なしで始まる', s.rule === 'bare' && s.stage === 1, s);
    await win(p); await p.adv(5); await p.on1('clear'); await p.shot('clear-bare'); await fits(p, 'clear', '風鈴なしのクリア');
  }),
  open({ stages: rec(5, 2), bare: rec(2, 1), last: 5 }, async (p) => {
    await p.shot('mid'); await fits(p, 'title', '題名 途中'); await p.press('#title [data-cmd=start]'); await p.on1('hud'); await win(p); await p.adv(5); await p.on1('clear'); let s = await p.st(); await p.shot('clear-last'); await fits(p, 'clear', '全面クリア');
    check('全面クリアで、風鈴なしに誘う', /「風鈴なし」に挑む/.test(s.menu), s.menu); await p.press('#clear [data-cmd=credits]'); await p.on1('credits'); await p.shot('credits'); await fits(p, 'credits', 'おわりに');
    await p.press('#credits [data-cmd="try:bare"]'); await p.on1('hud'); s = await p.st(); check('風鈴なしの、まだ越えていない面から始まる', s.rule === 'bare' && s.stage === 3 && s.save.last === 5, s);
  }),
  open({ stages: rec(6), bare: rec(5, 3), last: 5, rule: 'bare', run: { clear: false, best: 0, shards: 0, reach: 2 } }, async (p) => {
    let s = await p.st(); check('続きの面を添える', s.start === '風鈴なしで挑む6面', s.start); await p.press('#title [data-cmd="rule:normal"]'); await p.waitForTimeout(100); s = await p.st(); await p.shot('normal-full'); await fits(p, 'title', '題名 ふつう完了'); check('そろったら、次の難しさへ誘う', /次は「風鈴なし」へ/.test(s.goal), s.goal);
    await p.press('.goal button'); await p.waitForTimeout(100); s = await p.st(); check('誘いを押すと切り替わる', s.save.rule === 'bare', s.save.rule);
    await p.press('#title [data-cmd=start]'); await p.on1('hud'); await win(p); await p.adv(5); await p.on1('clear'); s = await p.st(); await p.shot('clear-bare-all'); await fits(p, 'clear', '風鈴なし全面'); check('風鈴なしを越えると、無傷に誘う', /「無傷」に挑む/.test(s.menu), s.menu);
    await p.press('#clear [data-cmd="try:flawless"]'); await p.on1('hud'); await win(p); await p.adv(5); await p.waitForFunction(() => (window as any).__game.stage === 1); await p.waitForTimeout(800);
    await p.evaluate(() => { (window as any).__game.session.player.y = -50; }); await p.adv(5); await p.on1('clear'); await p.shot('broken'); await fits(p, 'clear', '割れた');
    await p.press('#clear [data-cmd="same:bare"]'); await p.on1('hud'); s = await p.st(); check('割れた面を、風鈴なしで練習できる', s.rule === 'bare' && s.stage === 2, s);
  }),
  open({ stages: rec(6, 2), last: 5 }, async (p) => {
    let s = await p.st(); await p.shot('invite'); await fits(p, 'title', '題名 誘い'); check('欠片が残っていても、風鈴なしに誘う', /次は「風鈴なし」へ/.test(s.goal), s.goal);
    if (touch) return;
    const seen = new Set<string>(); for (const k of ['ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight']) { await p.keyboard.press(k); seen.add(await p.evaluate(() => (document.activeElement as HTMLElement).dataset.cmd ?? '')); }
    check('題名: 矢印キーで全部の難しさに届く', ['rule:normal', 'rule:bare', 'rule:flawless', 'start'].every((c) => seen.has(c)), [...seen]);
    await p.keyboard.press('Enter'); await p.waitForTimeout(100); s = await p.st(); check('題名: Enterで難しさが変わる', s.save.rule === 'flawless', s.save.rule);
  }),
  open({ stages: rec(6), bare: rec(6), last: 5, rule: 'flawless', run: { clear: true, best: 184.2, shards: 18, reach: 5 } }, async (p) => {
    const s = await p.st(); check('全部そろった題名', s.tabs === '実績 3/3 実績 3/3 実績 3/3', s); await p.shot('full'); await fits(p, 'title', '題名 すべて');
    await p.press('#title [data-cmd=shelf]'); await p.on1('shelf'); await p.shot('shelf'); await fits(p, 'shelf', '棚'); await p.press('.medalBtn'); await p.on1('medals'); await p.shot('medals-full'); await p.press('#medals [data-cmd=close]'); await p.on1('shelf'); check('実績を閉じると棚に戻る', await p.locator('#shelf.show').count() === 1);
  }),
]);
check('例外なし', !bad.length, bad.slice(0, 3));
await b.close();
