import * as THREE from 'three';
import { GLAZE_PARS, TONE, light } from './glaze.ts';

const N = 8;
const SEG = 0.078;
const SIDES = 8;
/** 粒のあいだを滑らかな曲線で補う数 */
const FINE = 4, M = (N - 1) * FINE + 1;

/** 首の提げ紐と房。紐は粒をつないだ振り子で、重力の向きと勢いを見せる */
export class Tassel {
  readonly group = new THREE.Group();
  private p = Array.from({ length: N }, () => new THREE.Vector3());
  private q = Array.from({ length: N }, () => new THREE.Vector3());
  private rope: THREE.BufferGeometry;
  private tuft = new THREE.Group();
  private threads: THREE.Mesh[] = [];
  private spread = 0;
  private clock = 0;
  private color = { value: new THREE.Color('#f2b632') };
  /** 輪郭線の太さ。画面の細かさに合わせて外から決める */
  readonly line = { value: 0.0055 };
  private ready = new THREE.Color('#f2b632');
  private spent = new THREE.Color('#33508f');

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...light, uColor: this.color },
      vertexShader: `varying vec3 vN, vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${GLAZE_PARS}${TONE} uniform vec3 uColor; varying vec3 vN, vW;
        void main(){ vec3 c = glaze(uColor, normalize(vN), normalize(cameraPosition - vW), 1.0, 0.12); gl_FragColor = vec4(soften(c),1.0);
        #include <colorspace_fragment>
        }`,
    });
    const line = new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uLine: this.line },
      vertexShader: 'uniform float uLine; void main(){ vec4 w = modelMatrix * vec4(position,1.0); w.xyz += normalize(mat3(modelMatrix)*normal)*uLine; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.055,0.085,0.20,1.0); }',
    });
    this.rope = new THREE.BufferGeometry();
    this.rope.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * SIDES * 3), 3));
    this.rope.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(M * SIDES * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < M - 1; i++) for (let j = 0; j < SIDES; j++) {
      const k = (j + 1) % SIDES, a = i * SIDES, b = a + SIDES;
      idx.push(a + j, a + k, b + j, a + k, b + k, b + j);
    }
    this.rope.setIndex(idx);
    for (const m of [mat, line]) { const o = new THREE.Mesh(this.rope, m); o.frustumCulled = false; this.group.add(o); }

    const knot = new THREE.SphereGeometry(0.052, 14, 10);
    const collar = new THREE.CylinderGeometry(0.040, 0.044, 0.04, 12).translate(0, -0.055, 0);
    for (const g of [knot, collar]) for (const m of [mat, line]) this.tuft.add(new THREE.Mesh(g, m));
    // 房の糸束。使い切ると広がってほどけたように見える
    const profile = [[0.018, 0], [0.030, -0.03], [0.040, -0.09], [0.038, -0.15], [0.016, -0.185], [0, -0.188]].reverse().map(([x, y]) => new THREE.Vector2(x, y));
    const thread = new THREE.LatheGeometry(profile, 8);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      g.position.y = -0.05;
      for (const m of [mat, line]) g.add(new THREE.Mesh(thread, m));
      this.tuft.add(g);
      this.threads.push(g as unknown as THREE.Mesh);
    }
    this.group.add(this.tuft);
  }

  reset(anchor: THREE.Vector3, gravity: number, facing: number): void {
    for (let i = 0; i < N; i++) {
      this.p[i].copy(anchor);
      this.p[i].x -= facing * SEG * i * 0.94;
      this.p[i].y -= gravity * SEG * i * 0.34;
      this.q[i].copy(this.p[i]);
    }
  }

  /** bodies: ぶつかる円(胴と頭)。[x, y, 半径] */
  update(dt: number, anchor: THREE.Vector3, gravity: number, facing: number, ready: boolean, bodies: [number, number, number][], z = 0): void {
    const sub = Math.max(1, Math.round(dt / (1 / 120)));
    const h = dt / sub;
    this.clock += dt;
    for (let s = 0; s < sub; s++) {
      for (let i = 1; i < N; i++) {
        const p = this.p[i], q = this.q[i];
        const vx = (p.x - q.x) * 0.95, vy = (p.y - q.y) * 0.95;
        q.copy(p);
        p.x += vx - facing * 7 * h * h;
        p.y += vy - gravity * 26 * h * h + Math.sin(this.clock * 9 - i * 0.7) * 7 * h * h;
      }
      this.p[0].copy(anchor);
      for (let k = 0; k < 10; k++) {
        for (let i = 1; i < N; i++) {
          const a = this.p[i - 1], b = this.p[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
          const f = (d - SEG) / d;
          if (i === 1) { b.x -= dx * f; b.y -= dy * f; }
          else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; }
        }
        // 折れ曲がりすぎないよう、1つ飛びの粒を遠ざける
        for (let i = 2; i < N; i++) {
          const a = this.p[i - 2], b = this.p[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
          if (d < SEG * 1.90) { const f = (d - SEG * 1.90) / d * 0.5; b.x -= dx * f; b.y -= dy * f; if (i > 2) { a.x += dx * f; a.y += dy * f; } }
        }
        for (let i = 2; i < N; i++) for (const [cx, cy, r] of bodies) {
          const dx = this.p[i].x - cx, dy = this.p[i].y - cy, d = Math.hypot(dx, dy);
          if (d < r) { this.p[i].x = cx + dx / (d || 1) * r; this.p[i].y = cy + dy / (d || 1) * r; }
        }
      }
      // 正面を向くときは体の後ろへ回し、横向きでは見えるように手前へ戻す
      for (let i = 1; i < N; i++) this.p[i].z = anchor.z + (z - anchor.z) * Math.min(1, i / 3);
    }
    this.spread += ((ready ? 0 : 1) - this.spread) * (1 - Math.exp(-dt * 14));
    this.color.value.copy(this.ready).lerp(this.spent, this.spread);
    this.write();
  }

  private write(): void {
    const pos = this.rope.attributes.position as THREE.BufferAttribute;
    const nor = this.rope.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < M; i++) {
      const s = i / FINE, k = Math.min(N - 2, Math.floor(s)), t = s - k;
      const P = [this.p[Math.max(0, k - 1)], this.p[k], this.p[k + 1], this.p[Math.min(N - 1, k + 2)]];
      const cr = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      const dr = (a: number, b: number, c: number, d: number): number => 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t);
      const cx = cr(P[0].x, P[1].x, P[2].x, P[3].x), cy = cr(P[0].y, P[1].y, P[2].y, P[3].y), cz = P[1].z + (P[2].z - P[1].z) * t;
      const dx = dr(P[0].x, P[1].x, P[2].x, P[3].x), dy = dr(P[0].y, P[1].y, P[2].y, P[3].y), d = Math.hypot(dx, dy) || 1;
      for (let j = 0; j < SIDES; j++) {
        const w = j / SIDES * Math.PI * 2, c = Math.cos(w), sn = Math.sin(w);
        const nx = -dy / d * c, ny = dx / d * c;
        pos.setXYZ(i * SIDES + j, cx + nx * 0.022, cy + ny * 0.022, cz + sn * 0.022);
        nor.setXYZ(i * SIDES + j, nx, ny, sn);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    const e = this.p[N - 1], d = this.p[N - 3];
    this.tuft.position.copy(e);
    this.tuft.rotation.z = Math.atan2(e.y - d.y, e.x - d.x) + Math.PI / 2;
    this.threads.forEach((m, i) => {
      const a = i / 6 * Math.PI * 2 + 0.4;
      const open = 0.16 + this.spread * 0.26;
      m.rotation.set(-Math.sin(a) * open, 0, Math.cos(a) * open);
      m.scale.setScalar(1 + this.spread * 0.12);
    });
  }
}
