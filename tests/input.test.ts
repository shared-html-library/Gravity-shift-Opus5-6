// 離した知らせが届かなくても、移動が入り続けないか
import { test } from 'node:test';
import assert from 'node:assert/strict';

const on: Record<string, ((e: any) => void)[]> = {};
let now = 0, focus = true, pads: any[] = [];
const listen = (t: string, f: (e: any) => void): void => { (on[t] ??= []).push(f); };
Object.assign(globalThis, { matchMedia: () => ({ matches: false }), addEventListener: listen, document: { addEventListener: listen, hasFocus: () => focus } });
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
Object.defineProperty(performance, 'now', { value: () => now });
const { InputHub } = await import('../src/app/input.ts');

const fire = (t: string, e: object): void => { for (const f of on[t] ?? []) f({ preventDefault() {}, ...e }); };
const hub = (): InstanceType<typeof InputHub> => { for (const k of Object.keys(on)) delete on[k]; pads = []; focus = true; const h = new InputHub(); h.enabled = true; return h; };
const wait = (h: { poll(): void }, ms: number, each?: () => void): void => { for (let t = 0; t < ms; t += 16) { now += 16; each?.(); h.poll(); } };
/** 押したままの間、OSが送る繰り返し */
const hold = (h: { poll(): void }, code: string, ms: number, gap = 33): void => { let next = now + 400; wait(h, ms, () => { if (now >= next) { fire('keydown', { code, repeat: true }); next = now + gap; } }); };

test('押し続けている間は動き、離すと止まる', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); hold(h, 'ArrowRight', 3000); assert.equal(h.take().right, true);
  fire('keyup', { code: 'ArrowRight' }); assert.equal(h.take().right, false);
});
test('繰り返しの遅い設定(毎秒2回)でも、押している間は途切れない', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); let cut = 0, next = now + 1000;
  wait(h, 6000, () => { if (now >= next) { fire('keydown', { code: 'ArrowRight', repeat: true }); next = now + 500; } if (!h.take().right) cut++; }); assert.equal(cut, 0);
});
test('繰り返しのない設定や、別のキーを挟んだ後でも、勝手に離さない', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); wait(h, 5000); assert.equal(h.take().right, true);
  hold(h, 'ArrowRight', 1000); fire('keydown', { code: 'Space' }); fire('keyup', { code: 'Space' }); wait(h, 5000); assert.equal(h.take().right, true);
});
test('離した知らせが届かなければ、0.4秒ほどで止まる', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); hold(h, 'ArrowRight', 1000); wait(h, 420); assert.equal(h.take().right, false);
});
test('誤って離しても、繰り返しが届けば動きに戻る', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); hold(h, 'ArrowRight', 1000); wait(h, 600); fire('keydown', { code: 'ArrowRight', repeat: true }); assert.equal(h.take().right, true);
});
test('画面から操作の対象が外れたら止まる', () => {
  const h = hub(); fire('keydown', { code: 'KeyD' }); focus = false; wait(h, 32); assert.equal(h.take().right, false);
});
test('離した知らせが抜けた後のジャンプも効く', () => {
  const h = hub(); fire('keydown', { code: 'Space' }); assert.equal(h.take().jump, true); fire('keydown', { code: 'Space' }); assert.equal(h.take().jump, true);
});
test('コントローラーを倒したまま切断したら止まる。中央に戻らない軸は使わない', () => {
  const pad = (x: number): any => ({ connected: true, axes: [x, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) });
  const h = hub(); pads = [pad(1)]; wait(h, 100); assert.equal(h.take().right, false);
  pads = [pad(0)]; wait(h, 32); pads = [pad(1)]; wait(h, 32); assert.equal(h.take().right, true);
  pads = [null]; wait(h, 32); assert.equal(h.take().right, false);
});
