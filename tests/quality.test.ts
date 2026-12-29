import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quality } from '../src/app/quality.ts';

/** cost(段) で決まる1コマの時間を与え、落ち着いた段を返す */
const settle = (cost: (l: number) => number, dpr = 3, frames = 6000): number => { const q = new Quality(() => dpr); for (let i = 0; i < frames; i++) q.tick(cost(q.level)); return q.level; };

test('60fpsが出ていれば画質を下げない', () => assert.equal(settle(() => 1 / 60), 0));
test('画面更新が30fpsに制限された端末では、画質を下げたままにしない', () => assert.equal(settle(() => 1 / 30), 0));
test('描画が重い端末では、60fpsに届く段まで下げる', () => {
  const cost = (l: number): number => Math.max(1 / 60, 0.034 * (Quality.LEVELS[l] / 2) ** 2);
  const l = settle(cost);
  assert.ok(l > 0 && cost(l) <= 0.0185, `段${l}`);
});
test('等倍の画面では、変化のない段を飛ばして実際に軽くする', () => {
  const cost = (l: number): number => Math.max(1 / 60, 0.024 * Math.min(1, Quality.LEVELS[l]) ** 2);
  assert.ok(Quality.LEVELS[settle(cost, 1)] < 1);
});
