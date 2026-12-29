// 右を押し続けるだけの初心者が、反転の帯でどう飛ぶかを見る: node scripts/hold.ts ステージ 開始x
import { Session } from '../src/core/session.ts';
import { STAGES } from '../src/core/stages.ts';
const [st, ...xs] = process.argv.slice(2).map(Number);
for (const x0 of xs) { const s = new Session({ ...STAGES[st - 1], hazards: [] }); s.player.spawn(x0, -2.5); const o: string[] = [];
  for (let i = 0; i < 400 && s.state === 'play'; i++) { s.step({ left: false, right: true, jump: false, flip: false }); const p = s.player; if (i % 6 === 0) o.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`); if (p.grounded && i > 40 && Math.abs(p.x - x0) > 14) break; }
  console.log(st, x0, s.state, o.join(' ')); }
