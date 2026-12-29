// 物理をそのまま使った探索で、クリアできる入力の列を作る。
// node scripts/solve.ts [ステージ番号|all] [--shards] → tests/routes/<番号>[-shards].json
import { mkdirSync, writeFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { STEP, type Input } from '../src/core/physics.ts';
import { Session } from '../src/core/session.ts';
import { STAGES } from '../src/core/stages.ts';

const arg = process.argv[2] ?? 'all', withShards = process.argv.includes('--shards');
if (arg === 'all') {
  await Promise.all(STAGES.map((_, i) => new Promise((ok) => fork(import.meta.filename, [String(i + 1), ...process.argv.slice(3)]).on('exit', ok))));
  process.exit(0);
}
const index = Number(arg) - 1, def = STAGES[index];
/** 1回の判断が続く長さ(ステップ)。人の反応に近い粗さにする */
const HOLD = 6;
type Snap = Record<string, unknown>;
const P_KEYS = ['x', 'y', 'vx', 'vy', 'gravity', 'grounded', 'canFlip', 'dead', 'goal', 'dashBoost', 'activeZone', 'inDash', 'coyote', 'jumpBuffer', 'flipBuffer', 'through'];
const s = new Session(def, false);
s.player.solid = true; // 公開版と同じ、動く足場に押し出される設定
const p = s.player as unknown as Snap;
const save = (): Snap => ({
  p: P_KEYS.map((k) => p[k]), plat: s.level.platforms.indexOf(s.player.platform!), steps: s.steps, cp: s.checkpoint, sh: [...s.shards], st: s.state,
  m: s.level.platforms.map((q) => (q.move ? [q.x, q.y, q.vx, q.vy, q.move.timer] : null)), h: s.level.hazards.map((q) => (q.laser ? [q.laser.timer, q.active] : null)),
});
const load = (a: any): void => {
  P_KEYS.forEach((k, i) => { p[k] = a.p[i]; });
  s.player.platform = a.plat < 0 ? null : s.level.platforms[a.plat];
  s.steps = a.steps; s.checkpoint = a.cp; a.sh.forEach((v: boolean, i: number) => { s.shards[i] = v; }); s.state = a.st;
  s.level.platforms.forEach((q, i) => { const v = a.m[i]; if (!v) return; [q.x, q.y, q.vx, q.vy] = v; q.move!.timer = v[4]; q.left = q.x - q.w / 2; q.right = q.x + q.w / 2; q.top = q.y + q.h / 2; q.bottom = q.y - q.h / 2; });
  s.level.hazards.forEach((q, i) => { const v = a.h[i]; if (v) { q.laser!.timer = v[0]; q.active = v[1]; } });
};
let best = -99, bestShards = '';
interface Node { snap: Snap; prev: Node | null; act: number; cost: number }
// 行動: 右/左/止まる × 何もしない/跳ぶ/返る
const ACTS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const inputOf = (a: number, first: boolean): Input => ({ right: a % 3 === 0, left: a % 3 === 1, jump: first && Math.floor(a / 3) === 1, flip: first && Math.floor(a / 3) === 2 });
const timed = def.platforms.some((q) => q.move) || (def.hazards ?? []).some((h) => h.interval);

/** 残りの道のりの見積もり。取っていない欠片を順に通ってゴールへ */
const remain = (x: number, y: number): number => {
  let d = 0, cx = x, cy = y;
  for (const [i, t] of [...def.shards.entries(), [-1, def.goal] as const]) {
    if (i >= 0 && (!withShards || s.shards[i])) continue;
    d += Math.abs(t.x - cx) + Math.abs(t.y - cy) * 0.15; cx = t.x; cy = t.y;
  }
  return d;
};
const done = (): boolean => s.state === 'clear' && (!withShards || s.shards.every(Boolean));
/** 残りの短い順に調べる */
function search(from: Node, limit: number): Node | null {
  const buckets = new Map<number, Node[]>();
  let low = 1e9, count = 0;
  const seen = new Set<string>();
  const push = (n: Node, x: number, y: number): void => {
    const h = Math.max(0, Math.round((n.cost * HOLD * STEP * 8 * 0.55 + remain(x, y)) * 2));
    let b = buckets.get(h); if (!b) buckets.set(h, b = []); b.push(n); low = Math.min(low, h);
  };
  push(from, def.start.x, def.start.y);
  while (count < limit) {
    while (low < 1e5 && !buckets.get(low)?.length) low++;
    if (low >= 1e5) return null;
    const n = buckets.get(low)!.pop()!;
    for (const a of ACTS) {
      load(n.snap);
      if (Math.floor(a / 3) === 1 && !s.player.grounded) continue;
      if (Math.floor(a / 3) === 2 && !s.player.canFlip) continue;
      let ok = true;
      for (let k = 0; k < HOLD; k++) { s.step(inputOf(a, k === 0)); if (s.state !== 'play') { ok = done(); break; } }
      count++;
      if (!ok) continue;
      const q = s.player;
      const node: Node = { snap: save(), prev: n, act: a, cost: n.cost + 1 };
      if (done()) return node;
      if (q.x > best) { best = q.x; bestShards = s.shards.map(Number).join(''); }
      const key = `${Math.round(q.x * 2)},${Math.round(q.y * 2)},${Math.round(q.vy / 3)},${q.gravity},${+q.canFlip},${+q.grounded},${Math.round(q.dashBoost / 4)},${timed ? s.steps % 480 / 24 | 0 : 0},${withShards ? s.shards.map(Number).join('') : ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      push(node, q.x, q.y);
    }
  }
  return null;
}
let node: Node | null = { snap: save(), prev: null, act: 0, cost: 0 };
const t0 = Date.now();
const found = search(node, 1_500_000);
if (!found) { console.log(`${index + 1} ${def.name}: 届かない。最も進んだ x=${best.toFixed(1)} 欠片${bestShards} (${((Date.now() - t0) / 1000).toFixed(1)}秒)`); process.exit(1); }
node = found;
const acts: number[] = [];
for (let n: Node | null = node; n?.prev; n = n.prev) acts.unshift(n.act);
mkdirSync('tests/routes', { recursive: true });
writeFileSync(`tests/routes/${index + 1}${withShards ? '-shards' : ''}.json`, JSON.stringify({ hold: HOLD, acts }));
load(node!.snap);
console.log(`${index + 1} ${def.name}: ${s.seconds.toFixed(1)}秒でクリア、欠片${s.shards.filter(Boolean).length}、最後の復帰地点${s.checkpoint + 1}/${def.checkpoints.length} (探索${((Date.now() - t0) / 1000).toFixed(1)}秒)`);
