// 同じ入力を元の実装(tests/original)と新しい実装に与え、軌道が一致することを確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LevelSim, PlayerSim, STEP, type Input, type LevelDef } from '../src/core/physics.ts';
// @ts-ignore 元の実装には型がない
import OriginalPlayer from './original/game/Player.js';
// @ts-ignore
import OriginalLevel from './original/game/Level.js';
// @ts-ignore
import { StageData } from './original/stages/StageData.js';
import { ORIGINAL_STAGES } from './original-stages.ts';

const IDLE: Input = { left: false, right: false, jump: false, flip: false };

/** 再現できる乱数(mulberry32) */
function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInputs(seed: number, steps: number): Input[] {
  const r = rng(seed);
  const out: Input[] = [];
  let dir = 1;
  for (let i = 0; i < steps; i++) {
    if (r() < 0.02) dir = r() < 0.72 ? 1 : r() < 0.6 ? -1 : 0;
    out.push({ left: dir < 0 || r() < 0.01, right: dir > 0, jump: r() < 0.05, flip: r() < 0.03 });
  }
  return out;
}

const seen = new Map<string, number>();
let pushes = 0;

/**
 * 1ステップごとに全状態を厳密に比べる。最後まで進んだステップ数を返す。
 * solid は公開版の設定で、動く足場に押されたときだけ元と違う(元は反対側へ飛ぶ)。そこまでの一致を確かめて止める
 */
function compare(def: LevelDef, inputs: Input[], label: string, assist = false, solid = false): number {
  StageData[1] = def;
  const scene = new THREE.Scene();
  const oLevel = new OriginalLevel(scene);
  oLevel.loadStage(1);
  const o = new OriginalPlayer(scene);
  o.spawn(def.start.x, def.start.y);
  const level = new LevelSim(def);
  const p = new PlayerSim(assist, solid);
  p.spawn(def.start.x, def.start.y);
  let i = 0;
  for (; i < inputs.length; i++) {
    const input = inputs[i];
    const adapter = {
      isPressed: (a: string) => (a === 'left' ? input.left : a === 'right' ? input.right : false),
      isJustPressed: (a: string) => (a === 'jump' ? input.jump : a === 'flip' ? input.flip : false),
    };
    oLevel.update(STEP);
    o.update(STEP, adapter, oLevel, null, null, null);
    level.step(STEP);
    p.step(STEP, input, level);
    if (p.pushed) { pushes++; break; }
    for (const e of p.events) seen.set(e.type, (seen.get(e.type) ?? 0) + 1);
    const actual = [p.x, p.y, p.vx, p.vy, p.gravity, p.grounded, p.canFlip, p.dashBoost, p.dead, p.goal];
    const expected = [o.mesh.position.x, o.mesh.position.y, o.velocity.x, o.velocity.y,
      o.gravityScale, o.isGrounded, o.canFlip, o.dashBoost, o.isDead, o.isGoal];
    // deepEqual は 0 と -0 を区別するので、数値は差で比べる
    for (let k = 0; k < actual.length; k++) {
      if (actual[k] !== expected[k]) {
        assert.fail(`${label} ステップ${i} 項目${k}: 新=${actual} 元=${expected}`);
      }
    }
    if (p.dead || p.goal) break;
  }
  return i;
}

/** 足場・危険物・ゾーンを無作為に並べた、かみ合わせの多いステージ */
function randomLevel(seed: number): LevelDef {
  const r = rng(seed);
  const between = (a: number, b: number) => a + (b - a) * r();
  const def: LevelDef = {
    start: { x: 0, y: 2 }, goal: { x: between(9, 70), y: 0, width: 2, height: 6 },
    platforms: [{ x: 2, y: 0, w: 10, h: 1 }], hazards: [], zones: [],
  };
  for (let x = 6; x < 80; x += between(2, 6)) {
    for (const side of [-1, 1]) {
      if (r() < 0.2) continue;
      const move = r() < 0.25
        ? { dx: r() < 0.5 ? between(-5, 5) : 0, dy: r() < 0.6 ? between(-5, 5) : 0, speed: between(0.5, 3) } : undefined;
      def.platforms.push({ x, y: side * between(2, 7), w: between(2, 9), h: between(0.5, 2), move });
    }
    if (r() < 0.12) def.hazards!.push({ x, y: between(-6, 6), w: between(0.5, 2), h: between(0.5, 3) });
    if (r() < 0.15) def.hazards!.push({ x, y: 0, w: 1, h: 8, interval: between(0.5, 1.5), offset: between(0, 2) });
    if (r() < 0.25) def.zones!.push({ x, y: between(-5, 5), w: between(1, 5), h: between(2, 14), type: 'gravity' });
    if (r() < 0.25) def.zones!.push({ x, y: between(-5, 5), w: 3, h: 2, type: 'dash', forceX: between(-35, 35) });
  }
  return def;
}

test('元の3ステージ: 無作為な入力で軌道が完全に一致する', () => {
  let steps = 0;
  ORIGINAL_STAGES.forEach((def, s) => {
    for (let seed = 1; seed <= 400; seed++) steps += compare(def, randomInputs(seed * 7 + s, 1500), `元ステージ${s + 1} 種${seed}`);
  });
  assert.ok(steps > 20000, `比較したステップが少なすぎる: ${steps}`);
});

test('無作為なステージ: 軌道が完全に一致する', () => {
  let steps = 0;
  for (let seed = 1; seed <= 1500; seed++) steps += compare(randomLevel(seed), randomInputs(seed + 9999, 900), `無作為${seed}`);
  assert.ok(steps > 100000, `比較したステップが少なすぎる: ${steps}`);
  // 何も起きない入力で「一致」しても意味がないので、全種類の出来事が起きたことを確かめる
  for (const type of ['jump', 'flip', 'zoneflip', 'dash', 'land', 'die', 'goal', 'bonk']) {
    assert.ok((seen.get(type) ?? 0) >= 20, `${type} がほとんど起きていない: ${seen.get(type)}`);
  }
});

test('公開版の設定: 動く足場に押されるまでは、軌道が完全に一致する', () => {
  let steps = 0; pushes = 0;
  ORIGINAL_STAGES.forEach((def, s) => { for (let seed = 1; seed <= 200; seed++) steps += compare(def, randomInputs(seed * 7 + s, 1500), `元ステージ${s + 1} 種${seed}`, false, true); });
  for (let seed = 1; seed <= 700; seed++) steps += compare(randomLevel(seed), randomInputs(seed + 9999, 900), `無作為${seed}`, false, true);
  assert.ok(steps > 50000, `比較したステップが少なすぎる: ${steps}`);
  assert.ok(pushes >= 5, `押された例が少なすぎる: ${pushes}`);
});

test('補助あり: 元の実装で効く入力だけなら、軌道は完全に一致する', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const def = randomLevel(seed);
    const raw = randomInputs(seed + 5555, 900);
    // 補助なしで一度動かし、効かなかったジャンプと反転を入力から取り除く
    const level = new LevelSim(def);
    const p = new PlayerSim(false);
    p.spawn(def.start.x, def.start.y);
    const inputs = raw.map((input) => {
      level.step(STEP);
      const clean = { ...input, jump: input.jump && p.grounded, flip: input.flip && p.canFlip };
      p.step(STEP, clean, level);
      return clean;
    });
    compare(def, inputs, `補助あり${seed}`, true);
  }
});

const FLAT: LevelDef = {
  start: { x: 0, y: 1 }, goal: { x: 99, y: 0, width: 1, height: 1 },
  platforms: [{ x: 0, y: 0, w: 10, h: 1 }, { x: 0, y: 8, w: 40, h: 1 }],
};

test('先行入力: 着地の6ステップ前までのジャンプは着地後に出る', () => {
  for (const [ahead, expected] of [[6, true], [9, false]] as const) {
    const probe = new PlayerSim();
    const lv = new LevelSim(FLAT);
    probe.spawn(0, 3);
    let landing = 0;
    while (!probe.grounded) { lv.step(STEP); probe.step(STEP, IDLE, lv); landing++; }
    const p = new PlayerSim();
    p.spawn(0, 3);
    let jumped = false;
    for (let i = 0; i < landing + 3; i++) {
      p.step(STEP, { ...IDLE, jump: i === landing - ahead }, lv);
      if (p.events.some((e) => e.type === 'jump')) jumped = true;
    }
    assert.equal(jumped, expected, `${ahead}ステップ前`);
  }
});

test('猶予: 足場を離れて6ステップ以内はジャンプできる。反転で離れたときは働かない', () => {
  const run = (wait: number, flipOff = false): boolean => {
    const lv = new LevelSim(FLAT);
    const p = new PlayerSim();
    p.spawn(flipOff ? 0 : 4.5, 1);
    for (let i = 0; i < 5; i++) p.step(STEP, IDLE, lv);
    assert.ok(p.grounded);
    if (flipOff) p.step(STEP, { ...IDLE, flip: true }, lv);
    else while (p.grounded) p.step(STEP, { ...IDLE, right: true }, lv);
    for (let i = 1; i < wait; i++) p.step(STEP, IDLE, lv);
    p.step(STEP, { ...IDLE, jump: true }, lv);
    return p.events.some((e) => e.type === 'jump');
  };
  assert.equal(run(6), true);
  assert.equal(run(8), false);
  assert.equal(run(3, true), false);
});

test('手動の反転は空中で1回だけ。着地すると戻る', () => {
  const lv = new LevelSim(FLAT);
  const p = new PlayerSim(false);
  p.spawn(0, 1);
  for (let i = 0; i < 5; i++) p.step(STEP, IDLE, lv);
  let flips = 0;
  for (let i = 0; i < 20; i++) {
    p.step(STEP, { ...IDLE, flip: i % 3 === 0 }, lv);
    flips += p.events.filter((e) => e.type === 'flip').length;
  }
  assert.equal(flips, 1);
  while (!p.grounded) p.step(STEP, IDLE, lv);
  assert.equal(p.gravity, -1);
  p.step(STEP, { ...IDLE, flip: true }, lv);
  assert.equal(p.gravity, 1);
});
