// 連続コマの確認用。実際の物理に台本の入力を与え、数ステップごとの姿を並べる
import * as THREE from 'three';
import { LevelSim, PlayerSim, STEP, type LevelDef } from '../core/physics.ts';
import { BirdModel } from '../render/bird.ts';
import { BirdAnimator, poseOf } from '../render/birdAnimator.ts';
import { light, loadTexture } from '../render/glaze.ts';

const q = new URLSearchParams(location.search);
const script = q.get('s') ?? 'run';
const every = Number(q.get('every') ?? 3);
const silhouette = q.has('black');
const cols = 8, rows = 4, W = 1280, H = 720;
// [開始ステップ, 終了ステップ, 入力]
const S: Record<string, { skip: number; keys: [number, number, string][]; mode?: string }> = {
  idle: { skip: 60, keys: [] },
  run: { skip: 26, keys: [[24, 200, 'R']] },
  turn: { skip: 40, keys: [[10, 44, 'R'], [44, 200, 'L']] },
  jump: { skip: 18, keys: [[0, 300, 'R'], [22, 23, 'J']] },
  flip: { skip: 18, keys: [[0, 300, 'R'], [22, 23, 'F']] },
  hop: { skip: 26, keys: [[30, 31, 'J']] },
  flipback: { skip: 88, keys: [[22, 23, 'F'], [92, 93, 'F']] },
  cheer: { skip: 40, keys: [], mode: 'cheer' },
};
const def: LevelDef = {
  start: { x: 0, y: -2.9 }, goal: { x: 999, y: 0, width: 1, height: 1 },
  platforms: [{ x: 0, y: -4, w: 400, h: 1 }, { x: 0, y: 3.2, w: 400, h: 1 }],
  zones: [{ x: 6, y: -2, w: 3, h: 2, type: 'dash', forceX: 25 }].slice(script === 'dash' ? 0 : 1) as never,
};
S.dash = { skip: 30, keys: [[0, 300, 'R'], [34, 35, 'J']] };
const plan = S[script];
const cache = new Map<THREE.Material, THREE.Material>();
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor(silhouette ? '#ffffff' : '#7fb3b8');
light.uGloss.value = loadTexture('textures/gloss.webp', false);
const scene = new THREE.Scene();
const bird = await BirdModel.load();
await new Promise((r) => setTimeout(r, 300));
const anim = new BirdAnimator(bird);
scene.add(anim.root, anim.tassel.group);
const mk = (y: number): THREE.Mesh => { const m = new THREE.Mesh(new THREE.BoxGeometry(400, 1, 2), new THREE.MeshBasicMaterial({ color: silhouette ? '#dddddd' : '#5e8f97' })); m.position.y = y; scene.add(m); return m; };
mk(-4); mk(3.2);
if (silhouette) scene.overrideMaterial = null;
const level = new LevelSim(def), p = new PlayerSim();
p.spawn(0, -2.9);
anim.reset(0, -2.9, 1);
renderer.setScissorTest(true);
const cw = W / cols, ch = H / rows;
let cell = 0;
for (let i = 0; cell < cols * rows; i++) {
  const on = (k: string): boolean => plan.keys.some(([a, b, c]) => c === k && i >= a && i < b);
  const input = { left: on('L'), right: on('R'), jump: on('J'), flip: on('F') };
  level.step(STEP);
  p.step(STEP, input, level);
  if (plan.mode && i === 40) anim.setMode(plan.mode as never);
  p.events.forEach((e) => anim.on(e));
  anim.update(STEP, poseOf(p, (input.right ? 1 : 0) - (input.left ? 1 : 0)));
  light.uTime.value += STEP;
  if (i < plan.skip || (i - plan.skip) % every) continue;
  const cam = new THREE.PerspectiveCamera(20, cw / ch, 0.1, 80);
  const vh = Number(q.get('h') ?? 1.9);
  cam.position.set(p.x, p.y + 0.12, vh / 2 / Math.tan(10 * Math.PI / 180));
  cam.lookAt(p.x, p.y + 0.03, 0);
  const x = (cell % cols) * cw, y = H - (Math.floor(cell / cols) + 1) * ch;
  renderer.setViewport(x, y, cw, ch);
  renderer.setScissor(x, y, cw, ch);
  if (silhouette) scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.ShaderMaterial).isShaderMaterial) m.material = black(m); });
  renderer.render(scene, cam);
  cell++;
}
function black(m: THREE.Mesh): THREE.Material {
  const src = m.material as THREE.ShaderMaterial;
  if (src.userData.black) return src;
  let c = cache.get(src);
  if (!c) { const n = src.clone(); n.uniforms = src.uniforms; n.fragmentShader = 'void main(){gl_FragColor=vec4(0.,0.,0.,1.);}'; n.userData.black = true; c = n; cache.set(src, c); }
  return c;
}
document.title = 'ready';
