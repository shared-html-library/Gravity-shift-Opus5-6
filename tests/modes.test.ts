// 風鈴なしと無傷の決まりごと、記録、クリアできること
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESPAWN_STEPS, Session, type Rule } from '../src/core/session.ts';
import { STAGES } from '../src/core/stages.ts';
import { earned, nextMedal, nextRule, tally } from '../src/app/medals.ts';
import { emptySave, entry, readSave, recordRun, recordStage, unlocked } from '../src/app/save.ts';

const NONE = { left: false, right: false, jump: false, flip: false };
/** 探索で見つけた入力を最後まで流す */
function replay(i: number, rule: Rule): Session {
  const { hold, acts } = JSON.parse(readFileSync(`tests/routes/${i + 1}-shards.json`, 'utf8')) as { hold: number; acts: number[] };
  const s = new Session(STAGES[i], true, rule);
  for (const a of acts) for (let k = 0; k < hold && s.state === 'play'; k++) s.step({ right: a % 3 === 0, left: a % 3 === 1, jump: k === 0 && Math.floor(a / 3) === 1, flip: k === 0 && Math.floor(a / 3) === 2 });
  return s;
}
const kill = (s: Session): void => { s.player.y = -50; s.step(NONE); };

for (const rule of ['bare', 'flawless'] as const) test(`${rule}: 6面とも、欠片3つを取って一度も割れずにクリアできる`, () => {
  STAGES.forEach((_, i) => { const s = replay(i, rule); assert.equal(s.state, 'clear', `${i + 1}面`); assert.equal(s.misses, 0); assert.ok(s.shards.every(Boolean)); assert.equal(s.checkpoint, -1); });
});
test('ふつう: 風鈴から戻り、取った欠片と時間は残る', () => {
  const s = new Session(STAGES[0]); const c = STAGES[0].checkpoints[1];
  s.player.spawn(c.x, c.y + 0.5); s.step(NONE); s.shards[0] = true; kill(s); assert.equal(s.state, 'dead');
  for (let i = 0; i < RESPAWN_STEPS; i++) s.step(NONE);
  assert.equal(s.player.x, c.x); assert.equal(s.shards[0], true); assert.ok(s.steps > 5);
});
test('風鈴なし: 風鈴のある場所を通っても、面の初めからになり、欠片、時間、仕掛けも戻る', () => {
  const s = new Session(STAGES[2], true, 'bare'), fresh = new Session(STAGES[2], true, 'bare'); const c = STAGES[2].checkpoints[1];
  for (let i = 0; i < 200; i++) s.step(NONE);
  s.player.spawn(c.x, c.y + 0.5); s.step(NONE); s.shards[0] = true; kill(s);
  for (let i = 0; i < RESPAWN_STEPS; i++) s.step(NONE);
  assert.equal(s.state, 'play'); assert.equal(s.player.x, STAGES[2].start.x); assert.deepEqual(s.shards, [false, false, false]); assert.equal(s.steps, 0); assert.equal(s.misses, 1);
  assert.deepEqual(s.level.hazards, fresh.level.hazards); assert.deepEqual(s.level.platforms, fresh.level.platforms);
});
test('無傷: 割れたら戻らない', () => {
  const s = new Session(STAGES[0], true, 'flawless'); kill(s); for (let i = 0; i < 300; i++) s.step(NONE); assert.equal(s.state, 'dead');
});
test('ステージの元の定義は書き換えない', () => { new Session(STAGES[0], true, 'bare'); assert.ok(STAGES[0].checkpoints.length > 0); });
test('記録: 難しい遊び方の達成は、易しいほうにも入る。逆は入らない', () => {
  const s = emptySave(); recordStage(s, 'normal', 0, 50, [true, false, false]); assert.equal(s.bare[0].clear, false); assert.ok(unlocked(s, 1));
  assert.equal(recordStage(s, 'bare', 0, 40, [false, true, false]), false); assert.equal(s.bare[0].best, 40); assert.equal(s.stages[0].best, 50); assert.deepEqual(s.stages[0].shards, [true, true, false]); assert.deepEqual(s.bare[0].shards, [false, true, false]);
  assert.equal(recordStage(s, 'bare', 0, 30, [false, false, false]), true);
});
test('記録: 時間は遊び方ごとに分ける', () => {
  const s = emptySave(); recordStage(s, 'bare', 0, 40, [false, false, false]); assert.equal(s.stages[0].clear, true); assert.equal(s.stages[0].best, 0);
  // 「ふつう」で初めて計った時間は、風鈴なしより遅くても残る
  assert.equal(recordStage(s, 'normal', 0, 70, [false, false, false]), false); assert.equal(s.stages[0].best, 70); assert.equal(recordStage(s, 'normal', 0, 60, [false, false, false]), true); assert.equal(recordStage(s, 'normal', 0, 65, [false, false, false]), false); assert.equal(s.stages[0].best, 60); assert.equal(s.bare[0].best, 40);
  assert.equal(recordStage(s, 'flawless', 0, 20, [true, true, true]), false); assert.equal(s.stages[0].best, 60); assert.equal(s.bare[0].best, 40); assert.ok(s.bare[0].shards.every(Boolean));
});
test('保存: 前の版で上書きされた「ふつう」の時間だけを、一度だけ消す', () => {
  const r = (best: number) => ({ clear: true, best, shards: [true, true, true] }), old = { stages: [r(40), r(33), r(25)], bare: [r(40), r(35), { clear: false, best: 0, shards: [] }], last: 1 };
  const s = readSave(JSON.stringify(old)); assert.deepEqual(s.stages.slice(0, 3).map((q) => q.best), [0, 33, 25]); assert.deepEqual(s.bare.slice(0, 2).map((q) => q.best), [40, 35]); assert.ok(s.stages[0].clear); assert.ok(s.stages[0].shards.every(Boolean));
  // 分けた後に、たまたま同じ時間になっても消さない
  recordStage(s, 'normal', 0, 40, [false, false, false]); assert.equal(readSave(JSON.stringify(s)).stages[0].best, 40);
});
test('記録: 無傷は、通しきったときだけ達成になる', () => {
  const s = emptySave(); recordRun(s, 3, false, 0, 0); recordRun(s, 1, false, 0, 0); assert.deepEqual(s.run, { clear: false, best: 0, shards: 0, reach: 3 });
  recordRun(s, 5, true, 200, 12); assert.equal(recordRun(s, 5, true, 180, 9), true); assert.deepEqual(s.run, { clear: true, best: 180, shards: 12, reach: 5 });
});
test('保存: 前の版の記録を読み込め、壊れた値は捨てる', () => {
  const old = readSave(JSON.stringify({ last: 2, music: 0.3, stages: [{ clear: true, best: 48, shards: [true, false, true] }] }));
  assert.equal(old.stages[0].best, 48); assert.equal(old.rule, 'normal'); assert.equal(old.bare[0].clear, false); assert.equal(old.run.reach, -1); assert.equal(old.last, 2);
  assert.equal(readSave('{"rule":"x","run":{"reach":99},"bare":3}').rule, 'normal'); assert.deepEqual(readSave('こわれた'), emptySave());
  const s = emptySave(); s.rule = 'flawless'; recordRun(s, 5, true, 200, 12); assert.deepEqual(readSave(JSON.stringify(s)), s);
});
test('保存: 細工された値を画面に出さない', () => {
  const evil = '"><img src=x onerror=alert(1)>', r = { clear: true, best: 1e999, shards: [evil] };
  const s = readSave(`{"rule":${JSON.stringify(evil)},"last":${JSON.stringify(evil)},"music":${JSON.stringify(evil)},"timed":true,"stages":[{"clear":true,"best":1e999},${JSON.stringify({ ...r, best: evil })},{"clear":true,"best":-5},{"clear":true,"best":1e30}],"run":{"clear":true,"best":1e999,"shards":1e30,"reach":1e30}}`);
  assert.deepEqual(s.stages.slice(0, 4).map((q) => q.best), [0, 0, 0, 35999]); assert.deepEqual(s.run, { clear: true, best: 0, shards: 18, reach: 5 }); assert.ok(!JSON.stringify(s).includes('<'));
});
test('豆皿: 条件を満たしたときだけ手に入る', () => {
  const s = emptySave(), have = (): string => earned(s).map(Number).join('').replace(/(...)(?=.)/g, '$1 '); assert.equal(have(), '000 000 000');
  recordStage(s, 'normal', 0, 50, [true, true, true]); assert.equal(have(), '100 000 000');
  STAGES.forEach((_, i) => recordStage(s, 'normal', i, 50, [true, true, true])); assert.equal(have(), '111 000 000');
  recordStage(s, 'bare', 2, 50, [false, false, false]); assert.equal(have(), '111 100 000');
  STAGES.forEach((_, i) => recordStage(s, 'bare', i, 50, [true, true, false])); assert.equal(have(), '111 110 000');
  STAGES.forEach((_, i) => recordStage(s, 'bare', i, 50, [false, false, true])); assert.equal(have(), '111 111 000');
  recordRun(s, 3, false, 0, 0); assert.equal(have(), '111 111 000'); recordRun(s, 5, false, 0, 0); assert.equal(have(), '111 111 100');
  recordRun(s, 5, true, 200, 17); assert.equal(have(), '111 111 110'); recordRun(s, 5, true, 300, 18); assert.equal(have(), '111 111 111');
  assert.deepEqual(earned(readSave(JSON.stringify(s))), earned(s));
});
test('導線: 次の実績と、ひとつ上の難しさを正しく示す', () => {
  const s = emptySave(); assert.equal(nextMedal(s, 'normal')?.name, '初めの器'); assert.equal(nextRule(s, 'normal'), 'bare'); assert.deepEqual(tally(s, 'bare'), [0, 3]);
  STAGES.forEach((_, i) => recordStage(s, 'bare', i, 50, [true, true, true])); assert.equal(nextMedal(s, 'normal'), undefined); assert.equal(nextRule(s, 'normal'), 'flawless'); assert.deepEqual(tally(s, 'bare'), [3, 3]);
  recordRun(s, 5, true, 200, 18); assert.equal(nextRule(s, 'normal'), undefined); assert.equal(nextMedal(s, 'flawless'), undefined);
});
test('導線: 題名から始める面', () => {
  const s = emptySave(); assert.equal(entry(s), 0); STAGES.forEach((_, i) => recordStage(s, 'normal', i, 50, [true, true, true])); s.last = 5; assert.equal(entry(s), 5);
  s.rule = 'bare'; assert.equal(entry(s), 0); recordStage(s, 'bare', 0, 50, [true, true, false]); assert.equal(entry(s), 1);
  STAGES.forEach((_, i) => { if (i) recordStage(s, 'bare', i, 50, [true, true, i !== 3]); }); recordStage(s, 'bare', 0, 50, [true, true, true]); assert.equal(entry(s), 3);
  recordStage(s, 'bare', 3, 50, [true, true, true]); assert.equal(entry(s), 0); s.rule = 'flawless'; assert.equal(entry(s), 0);
});
