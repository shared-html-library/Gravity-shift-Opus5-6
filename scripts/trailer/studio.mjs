// トレーラーの撮影所。ゲームの時計をこちらで1コマずつ進め、コマ落ちのない映像と、同じ時刻に合った効果音を取り出す。
// ゲームのソースは書き換えず、開発サーバーが渡す時にだけ、カメラの差し込み口を付ける。
import { createWriteStream, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

/** 撮った画像と音の置き場。大きいのでGitには入れない */
export const OUT = 'shots/trailer';
export const GPU = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'];

export async function openStudio(port) {
  mkdirSync(OUT, { recursive: true });
  const swap = (code, from, to) => { if (code.split(from).length !== 2) throw new Error(`差し込み先が見つからない: ${from}`); return code.replace(from, () => to); };
  const server = await createServer({
    server: { port, strictPort: true, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error', optimizeDeps: { entries: ['index.html'] },
    plugins: [{
      name: 'trailer', enforce: 'pre',
      // main.ts のほうは、画面の細かさどおりに描かせるため
      transform(code, id) { if (/src\/main\.ts$/.test(id)) return swap(code, 'test ? 1 : quality.ratio', 'test ? devicePixelRatio : quality.ratio'); if (/src\/app\/game\.ts$/.test(id)) return swap(code, 'view.update(dt, this.clock,', '(window as any).__cam?.(this, dt, x, y);\n    view.update(dt, this.clock,'); },
      configureServer(s) {
        s.middlewares.use('/__save', (req, res) => { const name = decodeURIComponent(req.url.slice(1)); if (!/^[\w.-]+$/.test(name)) { res.statusCode = 400; res.end(); return; } req.pipe(createWriteStream(`${OUT}/${name}`)).on('finish', () => res.end('ok')); });
      },
    }],
  });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', args: GPU });
  return { browser, url: `http://127.0.0.1:${port}/`, close: async () => { await browser.close(); await server.close(); } };
}

/** ページの中で動く、撮影の係。操作は1ステップ(60分の1秒)ごとに渡す */
function crew() {
  let now = 1000; performance.now = () => now;
  const S = window.__studio = { t: -1, mem: {}, plan: [], step: 0, out: 0 };
  /** 画面の中心と高さを決めて、カメラを置く。反動と揺れはゲームの物をそのまま足す */
  S.place = (G, cx, cy, h, dx = 0, dy = 0.6) => {
    const c = G.rig.camera, r = G.rig, a = now * 0.045, x = cx + Math.sin(a * 1.7) * r.shake, y = cy + r.kickY * (h / 14) + Math.cos(a * 2.3) * r.shake, z = h / 2 / Math.tan(11 * Math.PI / 180);
    c.position.set(x + dx, y + dy, z); c.lookAt(x, y, 0); c.updateMatrixWorld();
  };
  S.wire = (seconds) => {
    const c = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000); let at = 0; S.film = c; S.hear = (t) => { at = t; };
    Object.defineProperties(c, { currentTime: { get: () => at }, state: { get: () => 'running' }, resume: { value: async () => {} }, suspend: { value: async () => {} } });
    const s = window.__sound; s.volumes = { music: 0, sfx: 0.8 }; s.wire(c);
  };
  S.take = () => { const p = S.plan[S.step] ?? S.plan.at(-1) ?? [0, 0]; S.step++; return { left: p[0] < 0, right: p[0] > 0, jump: p[1] === 1, flip: p[1] === 2 }; };
  /** 1コマ進める。slow は遅回しの度合い */
  S.tick = (slow = 1) => { now += 1000 / 60; const G = window.__game; G.frame(slow / 60, S.take); for (const a of document.getAnimations()) { if (a.playState === 'running') a.pause(); a.currentTime = (Number(a.currentTime) || 0) + 1000 / 60; } };
}

/** 操作の書き方。R:20 右へ20ステップ、N:5 何もしない、J / F 跳ぶ・返る(押したままの移動は続ける) */
export function script(text) {
  const plan = []; let dir = 0;
  for (const c of text.split(/\s+/).filter(Boolean)) { const [k, n = 1] = c.split(':'); if (k === 'J' || k === 'F') plan.push([dir, k === 'J' ? 1 : 2]); else { dir = k === 'R' ? 1 : k === 'L' ? -1 : 0; for (let i = 0; i < +n; i++) plan.push([dir, 0]); } }
  return plan;
}
/** 通しの記録の、fromSec 秒目までを先に進めてから撮り始める */
export const route = ({ hold, acts }) => acts.flatMap((a) => Array.from({ length: hold }, (_, i) => [[1, -1, 0][a % 3], i ? 0 : Math.floor(a / 3)]));

export async function shoot(studio, s, { step = 1, w = 1080, h = 1920 } = {}) {
  const t0 = Date.now(), W = s.w ?? w, H = s.h ?? h, page = await studio.browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: s.dpr ?? 1, ...(s.touch ? { hasTouch: true, isMobile: true } : {}) });
  page.setDefaultTimeout(30000); page.on('pageerror', (e) => console.log(s.name, 'エラー', e.message));
  await page.goto(`${studio.url}?test&best${s.stage ? `&stage=${s.stage}` : ''}`);
  await page.waitForFunction(() => document.body.dataset.ready === '1'); await page.waitForTimeout(600);
  if (!s.ui) await page.addStyleTag({ content: '#ui,#boot{visibility:hidden!important}' });
  await page.evaluate(crew);
  await page.evaluate(([plan, at, cam, seconds]) => {
    const S = window.__studio, G = window.__game; S.plan = plan; S.wire(seconds);
    if (at) { const [x, y, g = 1] = at; G.session.player.spawn(x, y, g); G.prev = { x, y }; G.rig.snap(x, y, g); G.anim.reset(x, y, g); }
    if (cam) { const f = new Function('t', 'x', 'y', 'g', 'place', 'm', 'G', cam); window.__cam = (G, dt, x, y) => f(S.t, x, y, G.session.player.gravity, (...a) => S.place(G, ...a), S.mem, G); }
  }, [s.plan ?? [], s.at ?? null, s.cam ?? '', s.length + 2.5]);
  // 本番の前に進めておく分。音は残さない
  await page.evaluate((n) => { const G = window.__game, S = window.__studio, keep = G.onEvent; for (let i = 0; i < n; i++) { S.t = (i - n) / 60; S.hear(9999); G.onEvent = (e, x) => { if (!['jump', 'flip', 'zoneflip', 'land', 'dash'].includes(e.type)) { const v = window.__sound.sfx; v; keep(e, x); } }; S.tick(1); } G.onEvent = keep; }, Math.round((s.pre ?? 0) * 60));
  const frames = Math.round(s.length * 60), notes = [];
  const run = ([from, to, step, name, slow, shootIt]) => (async () => {
    const S = window.__studio, G = window.__game, pace = new Function('t', `return ${slow}`), jobs = [], out = [], canvas = document.querySelector('#scene');
    const keep = G.onEvent; G.onEvent = (e, x) => { out.push(`${S.t.toFixed(2)}${e.type}`); keep(e, x); };
    for (let i = from; i < to; i++) {
      S.t = i / 60; S.hear(S.t); S.tick(pace(S.t));
      if (shootIt && i % step === 0) { jobs.push(new Promise((d) => canvas.toBlob((b) => d(fetch(`/__save/${name}-${String(i).padStart(4, '0')}.jpg`, { method: 'POST', body: b })), 'image/jpeg', 0.94))); if (jobs.length > 5) await Promise.all(jobs.splice(0)); }
    }
    G.onEvent = keep; await Promise.all(jobs); return out;
  })();
  if (s.ui) for (let i = 0; i < frames; i++) { notes.push(...await page.evaluate(run, [i, i + 1, 1, s.name, String(s.slow ?? 1), false])); if (i % step === 0) await page.screenshot({ path: `${OUT}/${s.name}-${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 94, animations: 'allow' }); }
  else for (let i = 0; i < frames; i += 60) notes.push(...await page.evaluate(run, [i, Math.min(frames, i + 60), step, s.name, String(s.slow ?? 1), true]));
  if (step === 1) await page.evaluate(async (name) => { const a = await window.__studio.film.startRendering(), d = new Float32Array(a.length * 2), l = a.getChannelData(0), r = a.getChannelData(1); for (let i = 0; i < a.length; i++) { d[i * 2] = l[i]; d[i * 2 + 1] = r[i]; } await fetch(`/__save/${name}.f32`, { method: 'POST', body: new Blob([d]) }); }, s.name);
  const end = await page.evaluate(() => { const p = window.__game.session.player; return `${p.x.toFixed(1)},${p.y.toFixed(1)} ${window.__game.session.state}`; });
  await page.close(); console.log(`${s.name}: ${frames}コマ ${((Date.now() - t0) / 1000).toFixed(1)}秒 終わり(${end}) ${notes.filter((n) => !/leave|bonk/.test(n)).join(' ')}`);
}
