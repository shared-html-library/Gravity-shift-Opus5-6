import './style.css';
import * as THREE from 'three';
import { Sound, guarded } from './app/audio.ts';
import { Game } from './app/game.ts';
import { InputHub } from './app/input.ts';
import { Quality } from './app/quality.ts';
import { entry, loadSave, recordRun, recordStage, RULES, writeSave } from './app/save.ts';
import { earned, got, MEDALS } from './app/medals.ts';
import type { Rule } from './core/session.ts';
import { enterFull, isFull } from './app/screenMode.ts';
import { Ui, type Command, type RunInfo } from './app/ui.ts';
import { Wipe } from './app/wipe.ts';
import { STAGES } from './core/stages.ts';
import { Veil } from './app/veil.ts';

const q = new URLSearchParams(location.search), test = q.has('test');
const save = loadSave(), sound = guarded(new Sound()), quality = new Quality();
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!, root = document.querySelector<HTMLElement>('#ui')!;
const game = new Game(canvas), input = new InputHub(), ui = new Ui(root, save), wipe = new Wipe(document.body);
const fill = document.querySelector<SVGRectElement>('#boot .fill')!;
const veil = new Veil(root);
sound.volumes = { music: save.music, sfx: save.sfx };

const fit = (): void => {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  // 指のボタンが下を占めるぶん、見せたい範囲を上へ寄せる
  game.rig.lift = input.device === 'touch' ? (w < h ? 0.11 : 0.165) : 0;
  game.rig.wide = input.device === 'touch' && w > h;
  game.resize(w, h, test ? 1 : quality.ratio);
  // 大きさを変えると描いた絵が消えるので、その場で描き直す
  veil.measure();
  if (game.session) game.draw(0, 1);
};
quality.onChange = (_, level) => { game.fx.density = [1, 1, 0.9, 0.75, 0.55, 0.4][level]; fit(); };
new ResizeObserver(fit).observe(canvas);

let clearTimer = 0;
/** 無傷の通しの途中経過 */
const run = { time: 0, shards: 0 };
const flawless = (): boolean => save.rule === 'flawless';
const runInfo = (i: number, done: boolean, best: boolean): RunInfo => ({ index: i, done, best, time: run.time, shards: run.shards, reach: save.run.reach });
/** いまの遊び方で始める。無傷は、どこからでも1面に戻る */
function begin(i: number): void { run.time = run.shards = 0; play(flawless() ? 0 : i); }
function play(i: number): void {
  clearTimeout(clearTimer);
  if (save.rule === 'normal') save.last = i;
  writeSave(save);
  game.start(i, 'play', save.rule);
  game.paused = false;
  sound.play(STAGES[i].world); sound.reset();
  ui.enterStage(i, input.device);
  ui.show('play'); veil.measure();
  input.reset(); input.enabled = true;
}
function setRule(r: Rule): void { save.rule = r; writeSave(save); }
function toMenu(screen: 'title' | 'shelf'): void {
  clearTimeout(clearTimer);
  input.enabled = false; game.paused = false;
  if (screen === 'title') game.start(save.last, 'title');
  sound.play(STAGES[save.last].world); sound.reset();
  ui.show(screen);
}
function pause(): void {
  if (ui.screen !== 'play' || game.mode !== 'play' || wipe.busy || (flawless() && game.session.state === 'dead')) return;
  game.paused = true; input.reset(); input.enabled = false;
  sound.calm(true); ui.show('pause');
}
function resume(): void { game.paused = false; sound.calm(false); ui.show('play'); input.reset(); input.enabled = true; }

/** 案内を挟んだときに、そのあと始めるもの */
let pending: Command | null = null;
const marks = (): void => { document.body.classList.toggle('full', isFull()); };
marks();
document.addEventListener('fullscreenchange', marks);
matchMedia('(display-mode: standalone)').addEventListener('change', marks);

ui.onCommand = (c: Command) => {
  if (wipe.busy) return;
  // 指で初めて遊ぶときだけ、始める前に一度、横持ちと全画面を案内する
  if ((c === 'start' || c.startsWith('stage:')) && input.device === 'touch' && !save.guided && !isFull() && !test && !q.has('debug')) {
    save.guided = true; writeSave(save); pending = c; ui.guide(true); return;
  }
  if (c === 'guide') { pending = null; ui.guide(false); return; }
  if (c === 'go' || c === 'goFull') {
    const then = pending ?? 'close';
    const next = (): void => { pending = null; ui.onCommand(then); };
    // 断られたら、ホーム画面から開く方法に切り替えて見せる
    if (c === 'go') next(); else void enterFull().then((ok) => { if (ok) next(); else ui.guide(!!pending, false); });
    return;
  }
  if (c === 'pause') pause();
  else if (c === 'resume') resume();
  else if (c === 'full') { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}); }
  else if (c === 'credits') ui.show('credits');
  else if (c === 'medals') ui.show('medals');
  else if (c === 'close') ui.show(ui.under);
  else if (c.startsWith('rule:')) { setRule(c.slice(5) as Rule); ui.refresh(); }
  // 結果の画面から、ひとつ上の遊び方へ。try は初めから、same は今の面で
  else if (c.startsWith('try:')) void wipe.through(() => { setRule(c.slice(4) as Rule); begin(entry(save)); });
  else if (c.startsWith('same:')) void wipe.through(() => { setRule(c.slice(5) as Rule); begin(game.stage); });
  else if (c === 'start') void wipe.through(() => begin(entry(save)));
  else if (c === 'retry') void wipe.through(() => begin(flawless() ? 0 : game.stage));
  else if (c === 'next') void wipe.through(() => play(Math.min(STAGES.length - 1, game.stage + 1)));
  else if (c === 'shelf' || c === 'title') void wipe.through(() => toMenu(c));
  else void wipe.through(() => begin(Number(c.slice(6))));
};
ui.onSound = (k) => { sound.unlock(); sound.ui(k); };
ui.onAward = () => sound.checkpoint();
/** 記録を書く前と後を比べ、新しく手に入れた豆皿を知らせる */
function withAwards(write: () => void): void {
  const before = earned(save); write();
  const fresh = MEDALS.filter((m, i) => !before[i] && got(m, save));
  // 難しいものから見せる
  if (fresh.length) ui.award(fresh.reverse());
}
ui.onSetting = () => { sound.setVolumes({ music: save.music, sfx: save.sfx }); game.rig.calm = save.calm; writeSave(save); };
game.rig.calm = save.calm;
input.onPause = () => { if (ui.screen === 'play') pause(); else ui.goBack(); };
// 移動が残ったときに押してもらうと、直前の操作の記録を写し取れる
addEventListener('keydown', (e) => {
  if (e.code !== 'F8' || e.repeat) return;
  e.preventDefault();
  const text = input.report();
  void navigator.clipboard.writeText(text).then(() => ui.notice('操作の記録をコピーしました'), () => { console.log(text); ui.notice('コピーできませんでした'); });
});
input.onDevice = () => { ui.setDevice(input.device); fit(); };
input.onMenu = (dx, dy, ok) => { if (ok) ui.press(); else ui.move(dx, dy); };
input.bindTouch(document.querySelector('#touch')!, { '#bL': 'left', '#bR': 'right', '#bJ': 'jump', '#bF': 'flip' });
ui.setDevice(input.device);
for (const t of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(t, () => sound.unlock(), { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sound.suspend(); } else sound.resume(); });
addEventListener('blur', () => { if (!test) pause(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
// 二度押しの拡大や、つまんでの拡大を止める
for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault());

game.onEvent = (e, s) => {
  const p = s.player;
  switch (e.type) {
    case 'jump': sound.jump(); break;
    case 'flip': case 'zoneflip': sound.flip(p.gravity); break;
    case 'land': sound.land(e.speed); break;
    case 'dash': input.mark('加速'); sound.dash(); break;
    case 'die':
      input.recheck('割れた');
      sound.die(); if (input.device === 'touch') navigator.vibrate?.(25);
      if (s.rule === 'flawless') {
        input.enabled = false; input.reset(); ui.hideControls();
        const i = game.stage; run.time += s.seconds;
        withAwards(() => recordRun(save, i, false, 0, 0)); writeSave(save);
        clearTimer = window.setTimeout(() => ui.runEnd(runInfo(i, false, false)), 750);
      }
      break;
    case 'respawn': input.mark('復活'); sound.mend(); sound.reset(); if (s.rule === 'bare') ui.count(s.shards); break;
    case 'checkpoint': sound.checkpoint(); break;
    case 'shard': sound.shard(s.shards.filter(Boolean).length - 1); ui.count(s.shards, e.index); break;
    case 'goal': {
      sound.goal(); input.enabled = false; input.reset(); ui.hideControls();
      const i = game.stage, end = i === STAGES.length - 1;
      let best = false, top = false;
      if (s.rule === 'flawless') { run.time += s.seconds; run.shards += s.shards.filter(Boolean).length; }
      withAwards(() => {
        best = recordStage(save, s.rule, i, s.seconds, s.shards);
        if (s.rule === 'flawless') top = recordRun(save, Math.min(STAGES.length - 1, i + 1), end, run.time, run.shards);
      });
      if (s.rule === 'flawless') {
        writeSave(save);
        // 次の面へは、止まらずに進む
        clearTimer = window.setTimeout(() => { if (end) ui.runEnd(runInfo(i, true, top)); else void wipe.through(() => play(i + 1)); }, 1500);
        break;
      }
      if (s.rule === 'normal') save.last = Math.min(STAGES.length - 1, i + 1);
      writeSave(save);
      clearTimer = window.setTimeout(() => ui.clear({ index: i, time: s.seconds, best, shards: s.shards, misses: s.misses }), 1500);
    }
  }
};
let walked = 0;
const v = new THREE.Vector3();
game.onFrame = (dt) => {
  const p = game.session.player;
  if (ui.screen === 'play') {
    ui.flipReady(p.canFlip);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    const at = (x: number, y: number): [number, number] => { v.set(x, y, 0).project(game.rig.camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    ui.hints(game.stage, p.x, p.y, at);
    veil.update(game.session, at);
    if (p.grounded && !p.dead) { walked += Math.abs(p.vx) * dt; if (walked > 1.15) { walked = 0; sound.step(); } }
  }
};

let loaded = 0;
const grow = (): void => { loaded++; fill.setAttribute('y', String(128 - loaded * 32)); };
await Promise.all([game.load().then(grow), document.fonts.load('20px Tsugu').then(grow)]);
fit();
const wantRule = q.get('rule') as Rule | null;
if (wantRule && RULES.includes(wantRule)) save.rule = wantRule;
const first = Number(q.get('stage')) - 1;
if (STAGES[first]) { save.last = first; play(first); } else { game.start(save.last, 'title'); ui.show('title'); }
sound.play(STAGES[save.last].world);
await game.ready();
fill.setAttribute('y', '0');
document.querySelector('#boot')!.classList.add('done');

if (test) {
  // 検証用: 時間を外から進める
  Object.assign(window, { __game: game, __ui: ui, __veil: veil, __sound: sound, __advance: (n: number) => { for (let i = 0; i < n; i++) { input.poll(); game.step(input.take()); game.draw(1 / 60, 1); } } });
  game.draw(1 / 60, 1);
} else {
  let last = performance.now();
  const loop = (t: number): void => {
    const dt = Math.max(0, (t - last) / 1000); last = t;
    input.poll();
    // 棚は不透明なので、裏の描画を休ませる
    if (ui.screen !== 'shelf' && ui.screen !== 'medals') { if (!q.has('best')) quality.tick(dt); game.frame(dt, () => input.take()); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  if (q.has('debug')) Object.assign(window, { __game: game, __quality: quality, __sound: sound });
}
document.body.dataset.ready = '1';
