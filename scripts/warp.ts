// 1ステップの移動が、自分の速さと足場の動きで説明できる分を超えていないか(ワープしていないか)を、全面で数える: node scripts/warp.ts [回数] [--old]
import { LevelSim, PlayerSim, STEP } from '../src/core/physics.ts';
import { STAGES } from '../src/core/stages.ts';
const runs = Number(process.argv[2] ?? 400), old = process.argv.includes('--old'), N = { left: false, right: false, jump: false, flip: false };
let seed = 11; const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
let total = 0;
STAGES.forEach((d, si) => {
  const cases = new Map<string, { n: number; max: number; first: string }>(); let steps = 0;
  const moving = d.platforms.map((p, i) => (p.move ? i : -1)).filter((i) => i >= 0);
  for (const pi of moving) for (let r = 0; r < runs; r++) {
    const l = new LevelSim(d); for (let i = rnd(400); i > 0; i--) l.step(STEP);
    const q = l.platforms[pi], p = new PlayerSim(true), g = rnd(2) ? 1 : -1; if (old) (p as { solid?: boolean }).solid = false;
    // 足場の上下か左右の近くから始める
    const beside = rnd(3) === 0, sx = rnd(2) ? 1 : -1; p.spawn(beside ? q.x + sx * (q.w / 2 + 0.6 + rnd(10) / 10) : q.x + (rnd(200) / 100 - 1) * (q.w / 2), beside ? q.y : g > 0 ? q.top + 0.5 + rnd(30) / 10 : q.bottom - 0.5 - rnd(30) / 10, g);
    if (l.platforms.some((b) => p.x - 0.5 < b.right && p.x + 0.5 > b.left && p.y - 0.5 < b.top - 0.01 && p.y + 0.5 > b.bottom + 0.01)) continue;
    let dir = rnd(3) - 1;
    for (let i = 0; i < 150 && !p.dead && !p.goal; i++) {
      if (!rnd(25)) dir = rnd(3) - 1;
      const x = p.x, y = p.y, vy = p.vy, on = p.grounded; l.step(STEP); p.step(STEP, { ...N, left: dir < 0, right: dir > 0, jump: !rnd(20), flip: !rnd(15) }, l); steps++;
      const near = l.platforms.filter((b) => b.move).reduce((m, b) => [Math.max(m[0], Math.abs(b.vx)), Math.max(m[1], Math.abs(b.vy))], [0, 0]);
      const ox = Math.abs(p.x - x) - (8 + Math.abs(p.dashBoost) / 0.95 + near[0]) * STEP, oy = Math.abs(p.y - y) - (Math.max(20, Math.abs(vy)) + near[1]) * STEP;
      if (ox > 0.03 || oy > 0.03) { const k = ox > oy ? '横' : '縦', m = d.platforms[pi].move!, key = `足場${pi}(${m.dx},${m.dy}) ${k}`, c = cases.get(key) ?? { n: 0, max: 0, first: `${x.toFixed(2)},${y.toFixed(2)}→${p.x.toFixed(2)},${p.y.toFixed(2)} 乗${on} 重力${p.gravity}` }; c.n++; c.max = Math.max(c.max, ox, oy); cases.set(key, c); total++; }
    }
  }
  if (moving.length) console.log(`${si + 1}面 ${steps}ステップ`, cases.size ? [...cases].map(([k, c]) => `\n   ${k}: ${c.n}回 超過最大${c.max.toFixed(2)} 例 ${c.first}`).join('') : 'ワープなし');
});
console.log(total ? `否 ワープ ${total}回` : '合 ワープなし'); if (total) process.exitCode = 1;
