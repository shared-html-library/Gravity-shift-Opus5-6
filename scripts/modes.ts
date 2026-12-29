// 風鈴なしと無傷を、題名から実際に押して遊ぶ: node scripts/modes.ts 1280x720 [--touch] [--url=…]
// 面の途中の操作は、探索で見つけた入力を直接流す(キーや指での通しは route.ts --rule=bare)
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const size = process.argv[2], touch = process.argv.includes('--touch'), url = process.argv.find((a) => a.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:5173/';
const [width, height] = size.split('x').map(Number);
const routes = [1, 2, 3, 4, 5, 6].map((i) => JSON.parse(readFileSync(`tests/routes/${i}-shards.json`, 'utf8')));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'] });
const c = await b.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), p = await c.newPage(), bad: string[] = [];
p.setDefaultTimeout(8000); p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); });
const check = (n: string, ok: boolean, v: unknown = ''): void => { console.log(ok ? '合' : '否', size, n, ok ? '' : JSON.stringify(v)); if (!ok) process.exitCode = 1; };
const press = (s: string): Promise<void> => (touch ? p.locator(s).tap() : p.locator(s).click());
const shot = (n: string): Promise<unknown> => p.screenshot({ path: `shots/mode-${size}-${n}.png` });
const st = (): Promise<any> => p.evaluate(() => { const g = (window as any).__game, s = g.session; return { stage: g.stage, rule: s.rule, state: s.state, x: s.player.x, shards: s.shards.filter(Boolean).length, bells: g.view.bells.length, text: document.querySelector('.screen.show')?.textContent, screen: document.querySelector('.screen.show')?.id, badge: document.querySelector('.badge')?.textContent, save: JSON.parse(localStorage.getItem('gravity-shift-tsugu/1') ?? '{}') }; });
const screen = (id: string): Promise<unknown> => p.waitForSelector(`#${id}.show`, { state: 'attached' });
const fly = (i: number): Promise<void> => p.evaluate(({ hold, acts }) => { const g = (window as any).__game; for (const a of acts) for (let k = 0; k < hold; k++) if (g.session.state === 'play') g.step({ right: a % 3 === 0, left: a % 3 === 1, jump: k === 0 && Math.floor(a / 3) === 1, flip: k === 0 && Math.floor(a / 3) === 2 }); (window as any).__advance(30); }, routes[i]);
const adv = (n: number): Promise<void> => p.evaluate((k) => (window as any).__advance(k), n);
try {
  await p.goto(`${url}?test&best`); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(500);
  await press('#title [data-cmd=shelf]'); await screen('shelf'); await p.waitForTimeout(900); await shot('shelf-normal');
  await press('[data-cmd="rule:bare"]'); await p.waitForTimeout(200); await shot('shelf-bare');
  await press('.vessel >> nth=0'); await screen('hud'); await p.waitForTimeout(900); await adv(20); let s = await st();
  check('風鈴なし: 始まり、風鈴が置かれていない', s.rule === 'bare' && s.bells === 0 && s.badge === '風鈴なし', s); await shot('bare');
  await p.evaluate(() => { const g = (window as any).__game; g.session.shards[1] = true; g.session.player.spawn(100, 0); }); await adv(5); await p.evaluate(() => { (window as any).__game.session.player.y = -50; }); await adv(60); s = await st();
  check('風鈴なし: 割れると面の初めに戻り、欠片も戻る', s.state === 'play' && s.x < 0 && s.shards === 0, s);
  await fly(0); await screen('clear'); s = await st(); check('風鈴なし: クリアが、ふつうの記録にも入る', s.save.bare[0].clear && s.save.stages[0].clear, s.save); await p.waitForTimeout(400); await shot('bare-clear'); check('豆皿: 手に入れた瞬間に知らせる', (await p.locator('#toast.on').textContent())?.includes('ひとり立ち') === true);
  await press('#clear [data-cmd=shelf]'); await screen('shelf'); await p.waitForTimeout(900);
  await press('[data-cmd=medals]'); await screen('medals'); await p.waitForTimeout(400); await shot('medals'); check('豆皿: 棚で見られる', (await p.locator('#medals li.got').count()) === 1 && (await p.locator('#medals li').count()) === 6); await press('#medals [data-cmd=shelf]'); await p.waitForFunction(() => !document.querySelector('#medals.show')); await p.waitForTimeout(250);
  await press('[data-cmd="rule:flawless"]'); await p.waitForTimeout(200); await shot('shelf-flawless');
  await press('.vessel >> nth=0'); await screen('hud'); await p.waitForTimeout(900); await fly(0);
  await p.waitForFunction(() => (window as any).__game.stage === 1); await p.waitForTimeout(700); await adv(20); s = await st(); check('無傷: 遊んでいる間は知らせを出さない', (await p.locator('#toast.on').count()) === 0); check('無傷: 1面のあと、そのまま2面へ進む', s.badge === '無傷 2/6' && s.screen === 'hud', s); await shot('flawless');
  await p.evaluate(() => { (window as any).__game.session.player.y = -50; }); await adv(40); await screen('clear'); await p.waitForTimeout(400); s = await st(); check('無傷: 割れると挑戦が終わる', s.state === 'dead' && /割れた/.test(s.text), s); await shot('flawless-broken');
  await press('#clear [data-cmd=retry]'); await p.waitForFunction(() => (window as any).__game.stage === 0); await screen('hud'); await p.waitForTimeout(700); s = await st(); check('無傷: 1面からすぐ挑み直せる', s.badge === '無傷 1/6' && s.state === 'play', s);
  if (!touch) { await p.keyboard.press('Escape'); await screen('pause'); await p.waitForTimeout(350); await shot('flawless-pause'); await press('#pause [data-cmd=resume]'); } else { await press('#pauseBtn'); await screen('pause'); await p.waitForTimeout(350); await shot('flawless-pause'); await press('#pause [data-cmd=resume]'); }
  for (let i = 0; i < 6; i++) { await p.waitForFunction((k) => (window as any).__game.stage === k && (window as any).__game.session.state === 'play', i); await p.waitForTimeout(600); await fly(i); }
  await screen('clear'); await p.waitForTimeout(400); s = await st(); check('無傷: 6面を通すと達成になる', s.save.run.clear && s.save.run.shards === 18 && /無傷で、空へ/.test(s.text) && s.save.bare.every((r: any) => r.clear), s); await shot('flawless-clear');
  await press('#clear [data-cmd=shelf]'); await screen('shelf'); await p.waitForTimeout(900); await shot('shelf-done');
  await press('[data-cmd=medals]'); await screen('medals'); await p.waitForTimeout(400); await shot('medals-done'); check('豆皿: 6枚そろう', (await p.locator('#medals li.got').count()) === 6); await press('#medals [data-cmd=shelf]'); await p.waitForTimeout(400);
  await press('#shelf [data-cmd=title]'); await screen('title'); await p.waitForTimeout(900); await adv(5); await shot('title-done');
  await press('#title [data-cmd=start]'); await screen('hud'); await p.waitForTimeout(700); s = await st(); check('題名から: 選んだ遊び方で、1面から始まる', s.badge === '無傷 1/6' && s.stage === 0, s);
  if (!touch) { await p.keyboard.press('Escape'); await screen('pause'); await p.waitForTimeout(300); await press('#pause [data-cmd=shelf]'); await screen('shelf'); await p.waitForTimeout(900); for (const k of ['ArrowDown', 'ArrowUp', 'ArrowRight', 'Enter']) { await p.keyboard.press(k); await p.waitForTimeout(80); } s = await st(); check('棚: 矢印キーだけで遊び方を変えられる', s.save.rule === 'bare' && s.screen === 'shelf', s); }
  check('例外なし', !bad.length, bad);
} catch (e) { check('途中で止まった', false, String((e as Error).message).slice(0, 300)); await shot('fail'); } finally { await b.close(); }
