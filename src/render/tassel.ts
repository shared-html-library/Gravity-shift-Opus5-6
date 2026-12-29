import * as THREE from 'three';
import { GLAZE_PARS, TONE, light } from './glaze.ts';

const N = 8;
const SEG = 0.082;
const SIDES = 6;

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
      side: THREE.BackSide,
      vertexShader: 'void main(){ vec4 w = modelMatrix * vec4(position,1.0); w.xyz += normalize(mat3(modelMatrix)*normal)*0.0055; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'void main(){ gl_FragColor = vec4(0.055,0.085,0.20,1.0); }',
    });
    this.rope = new THREE.BufferGeometry();
    this.rope.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * SIDES * 3), 3));
    this.rope.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * SIDES * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < SIDES; j++) {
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
  update(dt: number, anchor: THREE.Vector3, gravity: number, facing: number, ready: boolean, bodies: [number, number, number][]): void {
    const sub = Math.max(1, Math.round(dt / (1 / 120)));
    const h = dt / sub;
    this.clock += dt;
    for (let s = 0; s < sub; s++) {
      for (let i = 1; i < N; i++) {
        const p = this.p[i], q = this.q[i];
        const vx = (p.x - q.x) * 0.965, vy = (p.y - q.y) * 0.965;
        q.copy(p);
        p.x += vx - facing * 7 * h * h;
        p.y += vy - gravity * 26 * h * h + Math.sin(this.clock * 11 - i * 1.1) * 9 * h * h;
      }
      this.p[0].copy(anchor);
      for (let k = 0; k < 6; k++) {
        for (let i = 1; i < N; i++) {
          const a = this.p[i - 1], b = this.p[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
          const f = (d - SEG) / d;
          if (i === 1) { b.x -= dx * f; b.y -= dy * f; }
          else { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; }
        }
        for (let i = 2; i < N; i++) for (const [cx, cy, r] of bodies) {
          const dx = this.p[i].x - cx, dy = this.p[i].y - cy, d = Math.hypot(dx, dy);
          if (d < r) { this.p[i].x = cx + dx / (d || 1) * r; this.p[i].y = cy + dy / (d || 1) * r; }
        }
      }
      for (let i = 1; i < N; i++) this.p[i].z = anchor.z;
    }
    this.spread += ((ready ? 0 : 1) - this.spread) * (1 - Math.exp(-dt * 14));
    this.color.value.copy(this.ready).lerp(this.spent, this.spread);
    this.write();
  }

  private write(): void {
    const pos = this.rope.attributes.position as THREE.BufferAttribute;
    const nor = this.rope.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      const a = this.p[Math.max(0, i - 1)], b = this.p[Math.min(N - 1, i + 1)];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      for (let j = 0; j < SIDES; j++) {
        const t = j / SIDES * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const nx = -dy / d * c, ny = dx / d * c;
        pos.setXYZ(i * SIDES + j, this.p[i].x + nx * 0.022, this.p[i].y + ny * 0.022, this.p[i].z + s * 0.022);
        nor.setXYZ(i * SIDES + j, nx, ny, s);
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
