// 動く足場に乗ったり押されたりしても、突き抜けたり端まで飛んだりしないこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LevelSim, PlayerSim, STEP, type LevelDef } from '../src/core/physics.ts';
const N = { left: false, right: false, jump: false, flip: false };
const level = (dx: number, dy: number, more: LevelDef['platforms'] = []): LevelDef => ({ start: { x: 0, y: 0 }, goal: { x: 99, y: 0, width: 1, height: 1 }, platforms: [{ x: 0, y: 0, w: 6, h: 1, move: { dx, dy, speed: 1.5 } }, ...more] });

test('上下の足場で反転すると、乗っていた面から離れていく(止まって、走りながらの両方)', () => {
  for (const g of [1, -1] as const) for (const dir of [0, 1, -1]) for (let t = 0; t < 250; t += 5) {
    const l = new LevelSim(level(0, 2)); for (let i = 0; i < t; i++) l.step(STEP);
    const q = l.platforms[0], p = new PlayerSim(); p.spawn(0, g > 0 ? q.top + 0.5 : q.bottom - 0.5, g);
    for (let i = 0; i < 30 && !p.grounded; i++) { l.step(STEP); p.step(STEP, N, l); }
    assert.ok(p.grounded);
    for (let i = 0; i < 20; i++) {
      const x = p.x; l.step(STEP); p.step(STEP, { ...N, flip: i === 0, left: dir < 0, right: dir > 0 }, l);
      assert.ok(g > 0 ? p.y - 0.5 >= q.top - 0.002 : p.y + 0.5 <= q.bottom + 0.002, `重力${g} 向き${dir} 時機${t} ${i}ステップ目`);
      assert.ok(Math.abs(p.x - x) < 0.14, '横へ飛ばない');
    }
    assert.ok(Math.abs(p.y - (g > 0 ? q.top : q.bottom)) > 1.5, '離れていく');
  }
});
test('横から来た足場には、上下へ飛ばされず横へ押される', () => {
  const l = new LevelSim(level(3, 0, [{ x: 0, y: -1.6, w: 40, h: 1 }])), p = new PlayerSim(); p.spawn(5, -0.6); let moved = false;
  for (let i = 0; i < 120; i++) { l.step(STEP); p.step(STEP, N, l); assert.ok(p.y < -0.5 && p.y > -0.7, String(p.y)); if (p.x > 5.5) moved = true; }
  assert.ok(moved);
});
test('足場と壁に挟まれても飛ばず、足場が離れたら元どおり動ける', () => {
  const l = new LevelSim(level(3, 0, [{ x: 0, y: -1.6, w: 40, h: 1 }, { x: 7.2, y: 0, w: 1, h: 4 }])), p = new PlayerSim(); p.spawn(5.5, -0.6);
  for (let i = 0; i < 400; i++) { const x = p.x, y = p.y; l.step(STEP); p.step(STEP, N, l); assert.ok(Math.hypot(p.x - x, p.y - y) < 0.1, `${i}: ${x},${y}→${p.x},${p.y}`); }
  while (l.platforms[0].x > -1) l.step(STEP);
  const x = p.x; for (let i = 0; i < 10; i++) { l.step(STEP); p.step(STEP, { ...N, left: true }, l); } assert.ok(p.x < x - 1);
});
