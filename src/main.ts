import './style.css';
import * as THREE from 'three';
import { Sound, guarded } from './app/audio.ts';
import { Game } from './app/game.ts';
import { InputHub } from './app/input.ts';
import { Quality } from './app/quality.ts';
import { loadSave, writeSave } from './app/save.ts';
import { Ui, type Command } from './app/ui.ts';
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
function play(i: number): void {
  clearTimeout(clearTimer);
  save.last = i; writeSave(save);
  game.start(i, 'play');
  game.paused = false;
  sound.play(STAGES[i].world); sound.reset();
  ui.enterStage(i, input.device);
  ui.show('play'); veil.measure();
  input.reset(); input.enabled = true;
}
function toMenu(screen: 'title' | 'shelf'): void {
  clearTimeout(clearTimer);
  input.enabled = false; game.paused = false;
  if (screen === 'title') game.start(save.last, 'title');
  sound.play(STAGES[save.last].world); sound.reset();
  ui.show(screen);
}
function pause(): void {
  if (ui.screen !== 'play' || game.mode !== 'play' || wipe.busy) return;
  game.paused = true; input.reset(); input.enabled = false;
  sound.calm(true); ui.show('pause');
}
function resume(): void { game.paused = false; sound.calm(false); ui.show('play'); input.reset(); input.enabled = true; }

ui.onCommand = (c: Command) => {
  if (wipe.busy) return;
  if (c === 'pause') pause();
  else if (c === 'resume') resume();
  else if (c === 'full') { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => {}); }
  else if (c === 'credits') ui.show('credits');
  else if (c === 'start') void wipe.through(() => play(save.last));
  else if (c === 'retry') void wipe.through(() => play(game.stage));
  else if (c === 'next') void wipe.through(() => play(Math.min(STAGES.length - 1, game.stage + 1)));
  else if (c === 'shelf' || c === 'title') void wipe.through(() => toMenu(c));
  else void wipe.through(() => play(Number(c.slice(6))));
};
ui.onSound = (k) => { sound.unlock(); sound.ui(k); };
ui.onSetting = () => { sound.setVolumes({ music: save.music, sfx: save.sfx }); game.rig.calm = save.calm; writeSave(save); };
game.rig.calm = save.calm;
input.onPause = () => { if (ui.screen === 'play') pause(); else ui.goBack(); };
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
    case 'dash': sound.dash(); break;
    case 'die': sound.die(); if (input.device === 'touch') navigator.vibrate?.(25); break;
    case 'respawn': sound.mend(); sound.reset(); break;
    case 'checkpoint': sound.checkpoint(); break;
    case 'shard': sound.shard(s.shards.filter(Boolean).length - 1); ui.count(s.shards, e.index); break;
    case 'goal': {
      sound.goal(); input.enabled = false; input.reset(); ui.hideControls();
      const i = game.stage, r = save.stages[i], best = r.clear && s.seconds < r.best;
      r.best = r.clear ? Math.min(r.best, s.seconds) : s.seconds;
      r.clear = true; r.shards = r.shards.map((v, k) => v || s.shards[k]);
      save.last = Math.min(STAGES.length - 1, i + 1);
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
const first = q.get('stage');
if (first) { save.last = Number(first) - 1; play(save.last); } else { game.start(save.last, 'title'); ui.show('title'); }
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
    if (ui.screen !== 'shelf') { if (!q.has('best')) quality.tick(dt); game.frame(dt, () => input.take()); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  if (q.has('debug')) Object.assign(window, { __game: game, __quality: quality, __sound: sound });
}
document.body.dataset.ready = '1';
