import { Game } from './app/game.ts';
import { InputHub } from './app/input.ts';

const q = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const game = new Game(canvas);
const input = new InputHub();
const fit = (): void => game.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
addEventListener('resize', fit);
await game.load();
fit();
game.start(Number(q.get('stage') ?? 1) - 1, q.has('title') ? 'title' : 'play');
input.enabled = true;
if (q.has('test')) {
  // 検証用: 時間を外から進める
  Object.assign(window, { __game: game, __advance: (n: number) => { for (let i = 0; i < n; i++) { game.step(input.take()); game.draw(1 / 60, 1); } } });
  game.draw(1 / 60, 1);
} else {
  let last = performance.now();
  const loop = (t: number): void => { game.frame((t - last) / 1000, () => input.take()); last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
document.title = 'ready';
