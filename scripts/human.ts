// 人の操作のずれを入れても通れるかを、復帰地点の区間ごとに見積もる: node scripts/human.ts ステージ [ずれの秒数]
// 右を押し続け、決めた位置で跳ぶ・返る。位置は±0.1秒ぶんずらす。炎の前では止まり、消えてから0.2〜0.35秒後に進む。
// 出るのは「見つけた中で最も通りやすい操作」の成功率。実際の人の成功率ではない
import { Session } from '../src/core/session.ts';
import { STAGES } from '../src/core/stages.ts';
type Ev = [number, 'J' | 'F'];
const st = Number(process.argv[2]) - 1, jit = Number(process.argv[3] ?? 0.1), def = STAGES[st];
const R = Math.random, ends = [...def.checkpoints.map((c) => c.x), def.goal.x], starts = [def.start.x, ...def.checkpoints.map((c) => c.x)];
function run(cp: number, plan: Ev[], n: number): [number, string] {
  let ok = 0; const died = new Map<string, number>();
  for (let t = 0; t < n; t++) {
    const s = new Session(def, true);
    for (let i = Math.floor(R() * 400); i > 0; i--) s.level.step(1 / 60);
    s.checkpoint = cp;
    const sp = s.spawnPoint() as { x: number; y: number; g?: 1 | -1 };
    s.player.spawn(sp.x, sp.y, sp.g ?? 1);
    const ev = plan.map(([x, k]) => [x + (R() * 2 - 1) * jit * 8, k] as Ev);
    let e = 0, wait = -1; const passed = new Set<object>(), was = new Map<object, boolean>();
    for (let k = 0; k < 1500; k++) {
      const p = s.player; let go = true;
      if (p.grounded) for (const h of s.level.hazards) {
        const d = h.x - p.x;
        if (!h.laser || passed.has(h) || d < 1.0 || d > 1.0 + 1.0 || Math.abs(p.y - h.y) > h.h / 2 + 0.6) continue;
        go = false;
        if (wait < 0 && was.get(h) === true && !h.active) wait = 12 + Math.floor(R() * 9);
        else if (wait > 0) wait--;
        else if (wait === 0) { passed.add(h); wait = -1; go = true; }
        was.set(h, h.active);
        break;
      }
      let jump = false, flip = false;
      if (e < ev.length && p.x >= ev[e][0]) { if (ev[e][1] === 'J') jump = true; else flip = true; e++; }
      s.step({ left: false, right: go, jump, flip });
      if ((s.state as string) === 'dead') { const w = `${Math.round(p.x)},${Math.round(p.y)}`; died.set(w, (died.get(w) ?? 0) + 1); break; }
      if (s.checkpoint > cp || (s.state as string) === 'clear') { ok++; break; }
    }
  }
  return [ok / n, [...died].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, c]) => `${w}×${c}`).join(' ')];
}
const deadline = Date.now() + 42000, out: string[] = [];
for (let cp = -1; cp < ends.length - 1; cp++) {
  const a = starts[cp + 1], b = ends[cp + 1], until = Date.now() + (deadline - Date.now()) / (ends.length - 1 - cp);
  const rnd = (): Ev => [a + R() * (b - a), R() < 0.4 ? 'J' : 'F'];
  let pool: { p: number; plan: Ev[] }[] = [{ p: run(cp, [], 24)[0], plan: [] }];
  while (Date.now() < until && !(pool[0].p > 0.985 && run(cp, pool[0].plan, 200)[0] > 0.98)) {
    const src = R() < 0.45 || pool[0].p === 0 ? null : pool[Math.floor(R() * R() * pool.length)].plan;
    let plan: Ev[];
    if (!src) plan = Array.from({ length: Math.floor(R() * 7) }, rnd);
    else { plan = src.map(([x, k]) => [x + (R() < 0.5 ? (R() - 0.5) * 3 : 0), k] as Ev); if (R() < 0.25) plan.splice(Math.floor(R() * plan.length), 1); if (R() < 0.35) plan.push(rnd()); }
    plan.sort((q, r) => q[0] - r[0]);
    const quick = run(cp, plan, 10)[0];
    if (quick < pool[pool.length - 1].p - 0.25) continue;
    pool.push({ p: run(cp, plan, 60)[0], plan }); pool.sort((q, r) => r.p - q.p); pool = pool.slice(0, 12);
  }
  const best = pool.slice(0, 5).map((q) => ({ q, r: run(cp, q.plan, 400) })).sort((x, y) => y.r[0] - x.r[0])[0];
  out.push(`  ${a}→${b}: ${(best.r[0] * 100).toFixed(0)}%  ${best.q.plan.map(([x, k]) => k + x.toFixed(1)).join(' ') || '右を押すだけ'}  ${best.r[1]}`);
}
console.log(`${st + 1} ${def.name}\n${out.join('\n')}`);
