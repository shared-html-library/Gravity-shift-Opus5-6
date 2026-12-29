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
test('短く押して離した知らせが抜けても、繰り返しの始まりを知っていれば止まる', () => {
  for (const [delay, gap] of [[250, 33], [500, 33], [1000, 500]]) {
    const h = hub(); let next = 0; const press = (ms: number): void => { fire('keydown', { code: 'ArrowRight' }); next = now + delay; wait(h, ms, () => { if (now >= next) { fire('keydown', { code: 'ArrowRight', repeat: true }); next = now + gap; } }); };
    press(delay + gap * 5); fire('keyup', { code: 'ArrowRight' });
    fire('keydown', { code: 'ArrowRight' }); wait(h, 80); assert.equal(h.take().right, true); wait(h, delay * 1.6 + 300); assert.equal(h.take().right, false, `${delay}ms`);
    // 抜けた後も、普通に押せば動く
    press(100); assert.equal(h.take().right, true); fire('keyup', { code: 'ArrowRight' }); assert.equal(h.take().right, false);
  }
});
test('離した知らせにキーの位置がなくても止まる', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight', key: 'ArrowRight' }); fire('keydown', { code: 'KeyA', key: 'a' }); fire('keyup', { code: '', key: 'ArrowRight' }); assert.equal(h.take().right, false); assert.equal(h.take().left, true);
  fire('keyup', { code: '', key: 'A' }); assert.equal(h.take().left, false);
});
test('でたらめに2000回操作しても、実際の指と食い違わない', () => {
  // OSの繰り返しをまねる: 最後に押したキーだけが繰り返し、どれかを離すと止まる(止まらない環境も試す)
  let seed = 7; const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const codes = ['ArrowRight', 'ArrowLeft', 'Space', 'ShiftLeft', 'KeyD', 'KeyE'];
  for (const stops of [true, false]) for (const [delay, gap] of [[250, 33], [500, 33], [1000, 400]]) {
    const h = hub(), down = new Set<string>(); let rep: string | null = null, next = 0, wrong = 0;
    for (let n = 0; n < 2000; n++) {
      const c = codes[rnd(codes.length)];
      if (down.has(c)) { down.delete(c); fire('keyup', { code: c }); if (stops || rep === c) rep = null; } else { down.add(c); fire('keydown', { code: c }); rep = c; next = now + delay; }
      wait(h, rnd(8) ? rnd(300) : 2500, () => { if (rep && now >= next) { fire('keydown', { code: rep, repeat: true }); next = now + gap; } const i = h.take(); if (i.right !== (down.has('ArrowRight') || down.has('KeyD')) || i.left !== down.has('ArrowLeft')) wrong++; });
    }
    assert.equal(wrong, 0, `${stops} ${delay}/${gap}`);
  }
});
test('操作の記録: 遊ぶのに使わないキーは名前を残さない', () => {
  const h = hub(); fire('keydown', { code: 'KeyQ', key: 'q' }); fire('keydown', { code: 'ArrowRight' }); assert.ok(!h.report().includes('KeyQ')); assert.match(h.report(), /ArrowRight=right/);
});
test('復活のとき、離した知らせが抜けた移動は残らず、押し続けている移動は戻る', () => {
  // 右を押し、跳んだ後に割れる。離した知らせは抜ける
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); wait(h, 200); fire('keydown', { code: 'Space' }); fire('keyup', { code: 'Space' }); wait(h, 300);
  h.recheck('割れた'); wait(h, 550); assert.equal(h.take().right, false);
  fire('keydown', { code: 'ArrowRight' }); assert.equal(h.take().right, true); fire('keyup', { code: 'ArrowRight' });
  // OSが「押されたまま」と思っていて、押し直しが繰り返しとして届く場合も動く
  fire('keydown', { code: 'ArrowRight' }); h.recheck('割れた'); fire('keydown', { code: 'ArrowRight', repeat: true }); assert.equal(h.take().right, true); fire('keyup', { code: 'ArrowRight' });
  // 本当に押し続けている
  let next = now + 500; const each = (): void => { if (now >= next) { fire('keydown', { code: 'ArrowRight', repeat: true }); next = now + 33; } };
  fire('keydown', { code: 'ArrowRight' }); wait(h, 700, each); h.recheck('割れた'); wait(h, 500, each); assert.equal(h.take().right, true);
  fire('keyup', { code: 'ArrowRight' }); wait(h, 50); assert.equal(h.take().right, false);
});
test('割れた後に押した移動は復活してすぐ効き、跳ぶと反転の押しっぱなしでは勝手に動かない', () => {
  const h = hub(); fire('keydown', { code: 'ArrowRight' }); wait(h, 100); h.recheck('割れた'); fire('keyup', { code: 'ArrowRight' }); fire('keydown', { code: 'ArrowLeft' }); wait(h, 300); assert.equal(h.take().left, true); fire('keyup', { code: 'ArrowLeft' });
  for (const code of ['Space', 'ArrowUp']) {
    fire('keydown', { code }); h.take(); h.recheck('割れた'); wait(h, 450); fire('keydown', { code, repeat: true });
    const i = h.take(); assert.equal(i.jump || i.flip, false, code); fire('keyup', { code });
    fire('keydown', { code }); const j = h.take(); assert.equal(j.jump || j.flip, true, code); fire('keyup', { code });
  }
});
