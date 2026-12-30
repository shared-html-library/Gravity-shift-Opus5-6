// 台本どおりに撮る: node scripts/trailer/shoot.mjs [--look 何コマおき] [場面名 ...]   --look は、間を飛ばして小さく撮る下見
import { openStudio, shoot } from './studio.mjs';
import { SHOTS } from './shots.mjs';
const args = process.argv.slice(2), look = args[0] === '--look' ? Number(args.splice(0, 2)[1]) : 0;
const list = SHOTS.filter((s) => !args.length || args.includes(s.name)), studio = await openStudio(4310 + (look ? 1 : 0));
try {
  const rest = [...list], worker = async () => { for (let s; (s = rest.shift());) await shoot(studio, s, look ? { step: look, w: 432, h: 768 } : {}); };
  // 3Dの描画が重なりすぎないよう、同時に撮るのは3場面まで
  await Promise.all(Array.from({ length: Math.min(3, list.length) }, worker));
} finally { await studio.close(); }
