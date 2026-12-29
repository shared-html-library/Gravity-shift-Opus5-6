// 造形と動きの確認用。公開版には含まれない
import * as THREE from 'three';
import { BirdModel } from '../render/bird.ts';
import { light, loadTexture } from '../render/glaze.ts';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true, preserveDrawingBuffer: true });
const W = 1280, H = 800;
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.setClearColor('#7fb3b8');
light.uGloss.value = loadTexture('textures/gloss.webp', false);
const scene = new THREE.Scene();
const views = [-90, -35, 0, 35, 90, 180];
const bird = await BirdModel.load();
bird.uniforms.uMend.value = Number(q.get('mend') ?? 0);
for (const s of ['L', 'R']) bird.bones[`happy${s}`].scale.setScalar(q.has('happy') ? 1 : 0.001);
if (q.has('happy')) for (const s of ['L', 'R']) bird.bones[`eye${s}`].scale.setScalar(0.001);
scene.add(bird.group);
await new Promise((r) => setTimeout(r, 400));
const cols = 3, rows = 2;
renderer.setScissorTest(true);
views.forEach((deg, i) => {
  const x = (i % cols) * W / cols, y = Math.floor(i / cols) * H / rows;
  const cam = new THREE.PerspectiveCamera(22, (W / cols) / (H / rows), 0.1, 50);
  const a = deg * Math.PI / 180;
  cam.position.set(Math.sin(a) * 4, 0.55, Math.cos(a) * 4);
  cam.lookAt(-0.05, 0.06, 0);
  renderer.setViewport(x, H - y - H / rows, W / cols, H / rows);
  renderer.setScissor(x, H - y - H / rows, W / cols, H / rows);
  renderer.render(scene, cam);
});
document.title = 'ready';
