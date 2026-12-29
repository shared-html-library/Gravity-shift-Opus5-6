import * as THREE from 'three';
import type { LevelSim } from '../core/physics.ts';
import type { StageDef } from '../core/stages.ts';
import { light } from './glaze.ts';
import { MEANING, PALETTES, col, type Palette } from './palette.ts';
import { dress, merge, place, plate, propMaterial, sway, turned } from './props.ts';
import { mergeSlabs, slabGeometry, slabMaterial } from './slab.ts';

const GLOW_VERT = 'varying vec2 vUv; varying vec2 vP; uniform vec2 uSize; void main(){ vUv = uv; vP = (uv - 0.5) * uSize; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.0); }';

interface Bell { group: THREE.Group; bell: THREE.Object3D; strip: THREE.Object3D; mat: THREE.ShaderMaterial; lit: boolean; a: number; v: number; x: number; y: number; g: number }

/** 門の台座の上面の高さと、主人公が立つ奥行き(輪の手前) */
export const PEDESTAL = 0.41, PEDESTAL_Z = -0.32;

export class StageView {
  readonly group = new THREE.Group();
  readonly slabMat: THREE.ShaderMaterial;
  private movers: { mesh: THREE.Mesh; i: number }[] = [];
  private flames: { i: number; mat: THREE.ShaderMaterial; on: number }[] = [];
  private balls: THREE.Object3D[] = [];
  private zones: THREE.ShaderMaterial[] = [];
  private bells: Bell[] = [];
  private shardMeshes: THREE.Object3D[] = [];
  private gate = new THREE.Group();
  private gateMat: THREE.ShaderMaterial;
  private gateBell!: THREE.Object3D;
  private gateGlow!: THREE.ShaderMaterial;
  private gateSwing = 0;
  private opened = 0;
  private petals: THREE.InstancedMesh;
  private petalState: { x: number; y: number; z: number; r: number; w: number; s: number }[] = [];
  private p: Palette;
  private def: StageDef;

  constructor(def: StageDef) {
    this.def = def;
    this.p = PALETTES[def.world];
    const p = this.p;
    this.slabMat = slabMaterial(p, def.world);
    const still: THREE.BufferGeometry[] = [];
    def.platforms.forEach((q, i) => {
      const seed = (Math.sin(q.x * 12.9 + q.y * 78.2) * 43758.5) % 1;
      if (q.move) {
        const mesh = new THREE.Mesh(slabGeometry(q.w, q.h, Math.abs(seed), 0, 0), this.slabMat);
        this.movers.push({ mesh, i });
        this.group.add(mesh);
      } else still.push(slabGeometry(q.w, q.h, Math.abs(seed), q.x, q.y));
    });
    this.group.add(new THREE.Mesh(mergeSlabs(still), this.slabMat));
    this.decorate();
    this.hazards();
    this.gateMat = propMaterial(1);
    this.zonesAndGoal();
    this.checkpoints();
    this.pickups();

    // 舞う花びら。落ちる向きが、いまの重力の向き
    const leaf = new THREE.CircleGeometry(0.07, 7).scale(1, 0.62, 1);
    this.petals = new THREE.InstancedMesh(leaf, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, color: '#ffffff' }), 56);
    for (let i = 0; i < 56; i++) {
      this.petalState.push({ x: (Math.random() - 0.5) * 34, y: (Math.random() - 0.5) * 20, z: -7 + Math.random() * 9.5, r: Math.random() * 6, w: Math.random() * 6, s: 0.6 + Math.random() * 0.9 });
      this.petals.setColorAt(i, col(i % 3 ? p.petal : p.petal2));
    }
    this.petals.frustumCulled = false;
    this.group.add(this.petals);
  }

  private decorate(): void {
    const p = this.p, w = this.def.world;
    const white = p.rim, blue = w === 2 ? '#2f6a4c' : w === 3 ? '#26356f' : '#2b52a8', pale = w === 2 ? '#d9a55e' : w === 3 ? '#6f8fe0' : '#8fc7ba';
    const green = w === 2 ? '#6b7a35' : w === 3 ? '#4a6fb0' : '#5fae98';
    const pots = [
      turned([[0.0, 0, blue], [0.20, 0], [0.24, 0.05, white], [0.42, 0.26], [0.40, 0.50, blue], [0.37, 0.56, white], [0.24, 0.70], [0.22, 0.76, blue], [0.29, 0.86], [0.24, 0.85]]),
      turned([[0.0, 0, pale], [0.17, 0], [0.28, 0.16], [0.30, 0.34], [0.17, 0.56], [0.09, 0.78], [0.08, 1.08, white], [0.13, 1.24], [0.09, 1.23]]),
      turned([[0.0, 0, white], [0.14, 0], [0.15, 0.06, blue], [0.30, 0.18], [0.38, 0.38, white], [0.40, 0.44], [0.36, 0.43]]),
      turned([[0.0, 0, blue], [0.30, 0], [0.52, 0.30], [0.60, 0.75], [0.50, 1.15, white], [0.32, 1.38], [0.30, 1.46, blue], [0.38, 1.58], [0.32, 1.57]], 36),
    ];
    // 磁器の花。茎は揺れる
    const flower = (h: number, bend: number, kind: number): THREE.BufferGeometry => {
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(bend * 0.1, h * 0.6, 0), new THREE.Vector3(bend, h, 0.02));
      const k = (y: number): number => Math.max(0, y / h) ** 1.6 * h;
      const parts = [dress(new THREE.TubeGeometry(c, 8, 0.018, 5), green, k)];
      for (const [t, s] of [[0.25, 1], [0.42, -1]] as const) {
        const q = c.getPoint(t);
        parts.push(dress(new THREE.SphereGeometry(0.13 * Math.min(1, h + 0.25), 6, 4).scale(1, 0.26, 0.45).rotateZ(s * 0.65).translate(q.x + s * 0.11, q.y + 0.05, 0), green, k));
      }
      if (kind === 0) {
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          parts.push(dress(new THREE.SphereGeometry(0.085, 6, 4).scale(1, 0.62, 0.34).translate(0.095, 0, 0).rotateZ(a).rotateX(-0.25).translate(bend, h, 0.05), i % 2 ? white : p.petal2, k));
        }
        parts.push(dress(new THREE.SphereGeometry(0.052, 8, 6).translate(bend, h, 0.085), MEANING.gold, k));
      } else if (kind === 1) {
        // 釣鐘の花
        for (const [t, s] of [[1, 1], [0.8, -1], [0.62, 1]] as const) {
          const q = c.getPoint(t);
          const bell = new THREE.LatheGeometry([[0.001, 0.10], [0.055, 0.085], [0.07, 0.02], [0.095, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 9);
          parts.push(dress(bell.rotateZ(s * 0.35).translate(q.x + s * 0.09, q.y - 0.03, 0.02), t === 1 ? p.petal2 : white, k));
        }
      } else {
        for (let i = 0; i < 4; i++) parts.push(dress(new THREE.SphereGeometry(0.05, 5, 4).scale(0.6, 2.2, 0.6).rotateZ((i - 1.5) * 0.3).translate(bend + (i - 1.5) * 0.05, h, 0), i % 2 ? white : p.petal2, k));
      }
      const g = merge(parts)!;
      const s = g.attributes.aSway as THREE.BufferAttribute, ph = Math.random() * 6;
      for (let i = 0; i < s.count; i++) s.setY(i, ph);
      return g;
    };
    let s = 77 + this.def.platforms.length * 13;
    const r = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const list: THREE.BufferGeometry[] = [];
    const busy = (x: number, y: number): boolean =>
      (this.def.hazards ?? []).some((h) => Math.abs(h.x - x) < h.w / 2 + 0.7 && Math.abs(h.y - y) < h.h / 2 + 1.2)
      || (this.def.zones ?? []).some((z) => z.type === 'dash' && Math.abs(z.x - x) < z.w / 2 + 0.5)
      || Math.abs(this.def.goal.x - x) < 2.6 || this.def.checkpoints.some((c) => Math.abs(c.x - x) < 0.9);
    for (const q of this.def.platforms) {
      if (q.move) continue;
      for (const up of [1, -1] as const) {
        const y = q.y + up * q.h / 2;
        // 上下どちらの面も歩くので、両方に同じ庭がある
        for (let x = q.x - q.w / 2 + 0.6 + r() * 0.8; x < q.x + q.w / 2 - 0.5; x += 0.55 + r() * (up === 1 ? 1.7 : 2.0)) {
          if (busy(x, y)) continue;
          // 別の足場に埋まる場所には置かない
          if (this.def.platforms.some((o) => o !== q && Math.abs(o.x - x) < o.w / 2 + 0.4 && Math.abs(o.y - (y + up * 0.5)) < o.h / 2 + 0.45)) continue;
          const back = -0.85 - r() * 0.65;
          const k = r();
          if (k < 0.12) list.push(place(pots[Math.floor(r() * 3)], x, y - up * 0.02, back, 0, 0.8 + r() * 0.5, up, r() * 6));
          else if (k < 0.145) list.push(place(pots[3], x, y - up * 0.02, -1.1, 0, 0.9 + r() * 0.3, up, r() * 6));
          else {
            const n = 1 + Math.floor(r() * 3), kind = Math.floor(r() * 3);
            for (let i = 0; i < n; i++) list.push(place(flower(0.35 + r() * 0.62, (r() - 0.5) * 0.4, kind), x + (r() - 0.5) * 0.5, y, back + r() * 0.3, 0, 0.95 + r() * 0.35, up));
            if (r() < 0.35) list.push(place(flower(0.15 + r() * 0.12, (r() - 0.5) * 0.15, 2), x + 0.3, y, 0.55, 0, 0.8, up));
          }
        }
      }
    }
    const g = merge(list);
    if (g) this.group.add(new THREE.Mesh(g, propMaterial(0.8, '', 0.60)));
  }

  private hazards(): void {
    const red = '#a3160f', clay = '#ffe9d6', tip = '#ff7a48';
    const still: THREE.BufferGeometry[] = [];
    const mat = propMaterial(1, `c *= mix(0.80, 1.16, smoothstep(-0.2, 0.6, sin(vW.x * 7.0 + vW.y * 3.0) * 0.5 + n.y * 0.4)); c += vC * 0.14;
      /* 辰砂の釉。流れた面に、細く鋭い光が走る */
      vec3 q = normalize(n + 0.42 * vec3(sin(vW.x * 8.0 + vW.y * 2.0), sin(vW.y * 6.0 - vW.x * 3.0), 0.0)); float sp = pow(max(0.0, dot(q, normalize(vec3(-0.42, 0.50, 0.76)))), 60.0); c += vec3(1.0, 0.86, 0.78) * smoothstep(0.35, 0.75, sp) * 0.55;`);
    (this.def.hazards ?? []).forEach((h, i) => {
      if (h.look === 'flame') { this.flame(h, i); return; }
      if (h.look === 'ball') {
        const parts: THREE.BufferGeometry[] = [dress(new THREE.SphereGeometry(h.w * 0.30, 20, 14), MEANING.dangerDark)];
        const R = h.w / 2;
        for (let k = 0; k < 11; k++) parts.push(place(plate(R * 0.55, R * 0.92, k + i, red, tip, clay, 0.19), Math.cos(k / 11 * 6.283) * R * 0.28, Math.sin(k / 11 * 6.283) * R * 0.28, (k % 2 - 0.5) * 0.16, k / 11 * 6.283 - Math.PI / 2));
        for (let k = 0; k < 5; k++) parts.push(place(plate(R * 0.5, R * 0.7, k + 40, red, tip, clay, 0.19).rotateX(1.0), Math.cos(k / 5 * 6.283) * R * 0.2, Math.sin(k / 5 * 6.283) * R * 0.2, R * 0.22, k / 5 * 6.283 - Math.PI / 2));
        const m = new THREE.Mesh(merge(parts)!, mat);
        m.position.set(h.x, h.y, 0);
        this.balls.push(m);
        this.group.add(m);
        return;
      }
      const up = h.look === 'down' ? -1 : 1, base = h.y - up * h.h / 2;
      const n = Math.max(2, Math.round(h.w / 0.34));
      for (let row = 0; row < 3; row++) for (let k = 0; k < n; k++) {
        const x = h.x - h.w / 2 + (k + 0.5 + (row === 1 ? 0.3 : -0.1)) * h.w / n, sd = i * 31 + k * 7 + row * 3;
        const rr = Math.abs(Math.sin(sd * 12.7) * 437.5) % 1;
        still.push(place(plate(0.40 + rr * 0.12, h.h * (row === 2 ? 0.75 : 1.02) + rr * 0.20, sd, red, tip, clay), Math.min(h.x + h.w / 2 - 0.12, x), base, -0.55 + row * 0.5, (rr - 0.5) * 0.42, 1, up, (rr - 0.5) * 1.1));
      }
    });
    const g = merge(still);
    if (g) this.group.add(new THREE.Mesh(g, mat));
  }

  private flame(h: { x: number; y: number; w: number; h: number }, i: number): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...light, uSize: { value: new THREE.Vector2(2.2, h.h) }, uOn: { value: 0 }, uWarn: { value: 0 }, uSeed: { value: i * 3.7 } },
      vertexShader: GLOW_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime, uOn, uWarn, uSeed; uniform vec2 uSize; varying vec2 vP;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23)))*43758.5); }
        float ns(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float y = vP.y, t = uTime * 9.0 + uSeed;
          float wob = ((ns(vec2(y * 1.1 - t * 0.55, uSeed)) - 0.5) * 0.16 + (ns(vec2(y * 2.3 - t * 0.8, uSeed + 5.0)) - 0.5) * 0.06) * smoothstep(0.0, 0.9, uSize.y * 0.5 - abs(y));
          float x = abs(vP.x + wob * uOn);
          /* 口金の幅から吹き出し、途中でふくらむ */
          float wd = 0.50 * uOn * (0.78 + 0.34 * ns(vec2(y * 1.7 - t * 0.9, 9.0))) * mix(0.50, 1.0, smoothstep(0.0, 0.75, uSize.y * 0.5 - abs(y)));
          float outer = 1.0 - smoothstep(wd - 0.05, wd, x), 
            sx = vP.x + wob, side = step(0.0, sx) * 17.0,
            /* 内側の炎は、左右で別々に、しずくの形で駆け上がる */
            w2 = wd * (0.44 + 0.46 * ns(vec2(y * 1.9 - t * 1.25, side + uSeed))), w3 = wd * max(0.0, 0.72 * ns(vec2(y * 1.4 - t * 1.6, side + 31.0 + uSeed)) - 0.06),
            mid = 1.0 - smoothstep(w2 - 0.05, w2, x), core = 1.0 - smoothstep(w3 - 0.05, w3, x);
          /* 外側の縁は、舌のように細かく割れる */
          outer *= 1.0 - smoothstep(0.55, 0.80, ns(vec2(x * 7.0 + side, y * 2.2 - t * 1.4))) * smoothstep(wd * 0.62, wd, x);
          vec3 c = mix(vec3(0.74, 0.055, 0.02), vec3(1.0, 0.27, 0.04), mid); c = mix(c, vec3(1.0, 0.86, 0.52), core);
          /* 芯のまわりを、細い筋が駆け上がる */
          float lick = ns(vec2(vP.x * 9.0 + wob * 6.0, y * 1.5 - t * 1.3)); c = mix(c, c * vec3(0.86, 0.52, 0.42), smoothstep(0.52, 0.85, lick) * (1.0 - core) * 0.75);
          float a = outer;
          /* 休んでいる間も、上下の口に種火が残る。点く直前には舌を伸ばして知らせる */
          float fromEnd = uSize.y * 0.5 - abs(y), len = mix(0.42, 1.25, uWarn) * (0.80 + 0.35 * ns(vec2(uTime * 7.0, uSeed + step(0.0, y) * 7.0)));
          float pw = 0.25 * sqrt(max(0.0, 1.0 - fromEnd / len)) * step(fromEnd, len), px = abs(vP.x + 0.10 * (ns(vec2(fromEnd * 5.0 - t, uSeed)) - 0.5));
          float pil = (1.0 - smoothstep(pw - 0.03, pw, px)) * step(0.01, pw) * (1.0 - uOn);
          c = mix(c, mix(vec3(0.95, 0.24, 0.04), vec3(1.0, 0.80, 0.42), 1.0 - smoothstep(pw * 0.4, pw * 0.5, px)), pil * (1.0 - a)); a = max(a, pil);
          /* 点く前の予告: 細い筋と、走る火の粉 */
          float line = (1.0 - smoothstep(0.05, 0.08, abs(vP.x))) * (0.35 + 0.65 * step(0.5, fract(y * 1.6 - uTime * 5.0)));
          float warn = line * uWarn * (1.0 - uOn);
          c = mix(c, vec3(1.0, 0.42, 0.12), warn * (1.0 - a)); a = max(a, warn);
          /* 消えている間も、通り道が分かる薄い点線 */
          float idle = (1.0 - smoothstep(0.035, 0.055, abs(vP.x))) * step(0.52, fract(y * 1.2)) * (1.0 - uOn) * (1.0 - uWarn);
          c = mix(c, vec3(0.86, 0.22, 0.10), idle * (1.0 - a)); a = max(a, idle);
          /* 危ない幅の全体を、淡い熱気の柱で見せる */
          float hot = (1.0 - smoothstep(0.30, 0.36, abs(vP.x + 0.03 * sin(y * 5.0 - uTime * 4.0)))) * (0.22 + 0.22 * uWarn * (0.6 + 0.4 * sin(uTime * 26.0))) * (1.0 - uOn);
          float rail = (1.0 - smoothstep(0.018, 0.045, abs(abs(vP.x + 0.03 * sin(y * 5.0 - uTime * 4.0)) - 0.33))) * (0.38 + 0.62 * uWarn * step(0.0, sin(uTime * 26.0))) * (1.0 - uOn); hot = max(hot, rail);
          /* 点いている間は、まわりの空気と床を橙に照らす */
          float nearEnd = exp(-(uSize.y * 0.5 - abs(y)) * 1.6), halo = exp(-max(0.0, x - wd) * mix(6.0, 2.6, nearEnd)) * (0.34 + 0.22 * nearEnd) * uOn * smoothstep(1.1, 0.75, abs(vP.x)); hot = max(hot, halo);
          c = mix(vec3(0.98, 0.42, 0.20), c, a / max(1e-3, a + hot * (1.0 - a))); a = a + hot * (1.0 - a);
          if (a < 0.01) discard; gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, h.h), mat);
    m.position.set(h.x, h.y, 0.1);
    m.renderOrder = 8;
    this.group.add(m);
    this.flames.push({ i, mat, on: 0 });
    const nozzle = turned([[0.0, 0, '#3a1d16'], [0.52, 0], [0.56, 0.10, MEANING.danger], [0.46, 0.30], [0.34, 0.42, '#ffe9d6'], [0.40, 0.50], [0.28, 0.48, '#2a120d'], [0.20, 0.30]]);
    const g = merge([place(nozzle, h.x, h.y - h.h / 2 - 0.12, 0, 0, 0.92, 1), place(nozzle, h.x, h.y + h.h / 2 + 0.12, 0, 0, 0.92, -1)])!;
    this.group.add(new THREE.Mesh(g, propMaterial(0.9)));
  }

  private zonesAndGoal(): void {
    for (const z of this.def.zones ?? []) {
      const dash = z.type === 'dash';
      const dir = Math.sign(z.forceX ?? 1) || 1;
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { ...light, uSize: { value: new THREE.Vector2(dash ? z.w + 0.6 : z.w, z.h) }, uC: { value: col(dash ? MEANING.dash : MEANING.flip) }, uDir: { value: dash ? dir : 1 }, uHit: { value: 0 } },
        vertexShader: GLOW_VERT,
        fragmentShader: dash ? /* glsl */ `
          uniform float uTime, uDir, uHit; uniform vec3 uC; uniform vec2 uSize; varying vec2 vP;
          void main(){ /* 進む向きへ流れる矢羽 */
            vec2 p = vec2(vP.x * uDir, vP.y); float k = (p.x + uSize.x * 0.5) / uSize.x;
            float u = p.x + abs(p.y) * 0.75 - uTime * 3.6, c = fract(u / 1.05) * 1.05 - 0.525;
            float w = fwidth(u) * 1.2, th = 0.17 + 0.07 * uHit;
            float a = (1.0 - smoothstep(th - w, th, abs(c))) * (1.0 - smoothstep(0.60, 0.68, abs(p.y)));
            float fade = smoothstep(0.0, 0.22, k) * (1.0 - smoothstep(0.80, 1.0, k));
            vec3 col = mix(uC, vec3(0.86, 1.0, 0.97), smoothstep(0.02, 0.10, c) * 0.55);
            a *= fade * 0.95; if (a < 0.01) discard; gl_FragColor = vec4(col, a);
            #include <colorspace_fragment>
          }` : /* glsl */ `
          uniform float uTime, uDir, uHit; uniform vec3 uC; uniform vec2 uSize; varying vec2 vP;
          void main(){ /* 次に落ちる向きへ波が流れる。矢羽と同じ「押す力」の印 */
            float n = max(1.0, floor(uSize.x / 1.45 + 0.5)), cw = uSize.x / n;
            float cx = vP.x / cw + n * 0.5, fx = (fract(cx) - 0.5) * cw, odd = mod(floor(cx), 2.0);
            /* 筆で引いた三日月形の払い。端へ向かって細く消える */
            float t = clamp(abs(fx) / (cw * 0.47), 0.0, 1.0), u = vP.y * uDir + t * t * 0.42 - uTime * 2.6 + odd * 0.45 + 0.05 * sin(fx * 5.0 + floor(cx) * 2.0);
            float c = fract(u / 0.9) * 0.9 - 0.45, w = fwidth(u) * 1.2;
            float th = (0.155 + 0.10 * uHit) * sqrt(max(0.0, 1.0 - t * t)) * (0.94 + 0.06 * sin(fx * 9.0 + floor(cx)));
            float a = (1.0 - smoothstep(th - w, th, abs(c))) * step(t, 0.99) * step(0.012, th);
            vec3 col = mix(uC, vec3(0.90, 0.83, 1.0), smoothstep(0.0, 0.10, c) * 0.55);
            float v = vP.y / uSize.y + 0.5, fade = smoothstep(0.0, 0.22, v) * smoothstep(1.0, 0.78, v);
            float side = smoothstep(uSize.x * 0.5, uSize.x * 0.5 - min(0.9, uSize.x * 0.28), abs(vP.x) + 0.12 * sin(vP.y * 2.1 + uTime * 1.3));
            float veil = 0.17 + 0.14 * uHit;
            col = mix(uC, col, a); a = max(a * 0.92 * mix(0.55, 1.0, side), veil * side) * fade;
            if (a < 0.01) discard; gl_FragColor = vec4(col, a);
            #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(dash ? z.w + 0.6 : z.w, z.h), mat);
      m.position.set(z.x, z.y, dash ? -0.45 : -0.6);
      m.renderOrder = 6;
      this.group.add(m);
      this.zones.push(mat);
      if (dash) {
        // 床に埋めたトルコ青の陶板
        const floorSide = this.def.platforms.some((q) => Math.abs(q.x - z.x) < q.w / 2 && Math.abs(q.y + q.h / 2 - (z.y - z.h / 2)) < 0.1) ? -1 : 1;
        const pad = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(slabGeometry(z.w, 0.16, 0.3, 0, 0, 0.6, -1.2));
        const g = pad.geometry; g.deleteAttribute('aLocal'); g.deleteAttribute('aHalf');
        pad.geometry = dress(g, MEANING.dash);
        pad.material = propMaterial(1);
        pad.position.set(z.x, z.y + floorSide * z.h / 2, 0);
        this.group.add(pad);
      }
    }

    // ゴール: 磁器の円い門。金の継ぎ目があり、中に鐘が下がる
    const g = this.def.goal, R = 2.15, p = this.p;
    const ring = new THREE.TorusGeometry(R, 0.30, 20, 96);
    const blue = this.def.world === 2 ? '#2f7a56' : '#2b52a8';
    const parts = [
      dress(ring, (x, y) => { const a = Math.atan2(y, x) * 180 / Math.PI + 180; return Math.floor(a / 7.5) % 6 === 0 ? blue : p.rim; }),
      dress(new THREE.TorusGeometry(R - 0.30, 0.055, 10, 96), MEANING.gold), dress(new THREE.TorusGeometry(R + 0.30, 0.045, 10, 96), MEANING.gold),
    ];
    for (const a of [0.55, 2.0, 2.75, 4.2, 5.6]) {
      const c = new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0);
      parts.push(dress(new THREE.TorusGeometry(0.315, 0.035, 8, 20).rotateX(Math.PI / 2).rotateZ(a + 0.25 * Math.sin(a * 5)).translate(c.x, c.y, 0), MEANING.gold));
    }
    parts.push(place(turned([[0, 0, blue], [0.95, 0], [1.02, 0.10, p.rim], [0.80, 0.30], [0.72, 0.42, MEANING.gold], [0.66, 0.48]]), 0, -R - 0.42, 0));
    const mesh = new THREE.Mesh(merge(parts)!, this.gateMat);
    this.gate.add(mesh);
    this.gateGlow = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...light, uSize: { value: new THREE.Vector2(R * 2, R * 2) }, uOpen: { value: 0 }, uC: { value: col(p.sun) }, uC2: { value: col(p.skyTop) } },
      vertexShader: GLOW_VERT,
      fragmentShader: `uniform float uTime, uOpen; uniform vec3 uC, uC2; varying vec2 vP;
        void main(){ float r = length(vP) / 1.9, a = atan(vP.y, vP.x);
          float sw = sin(a * 3.0 - r * 6.0 - uTime * 1.6) * 0.5 + 0.5, s2 = sin(a * 5.0 + r * 9.0 + uTime * 1.1) * 0.5 + 0.5;
          vec3 c = mix(uC2, uC, clamp(0.35 + 0.45 * sw * s2 + uOpen, 0.0, 1.0));
          float al = (1.0 - smoothstep(0.98, 1.0, r)) * (0.62 + 0.2 * sw + uOpen);
          if (al < 0.01) discard; gl_FragColor = vec4(c, min(al, 1.0));
          #include <colorspace_fragment>
        }`,
    });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), this.gateGlow);
    disc.position.z = -0.05;
    disc.renderOrder = 5;
    this.gate.add(disc);
    const hang = new THREE.Group();
    hang.position.y = R - 0.3;
    hang.add(new THREE.Mesh(this.bellGeometry(1.5), this.gateMat));
    this.gate.add(hang);
    this.gateBell = hang;
    const hangs = this.def.goalG === -1;
    this.gate.position.set(g.x, hangs ? g.y + g.height / 2 - R - 0.35 : g.y - g.height / 2 + R + 0.35, -0.75);
    if (hangs) this.gate.rotation.z = Math.PI;
    this.group.add(this.gate);
  }

  private bellGeometry(k: number): THREE.BufferGeometry {
    const blue = this.def.world === 2 ? '#2f7a56' : '#2b52a8', w = this.p.rim;
    const body = turned([[0.23, -0.44, w], [0.245, -0.42, blue], [0.225, -0.36, w], [0.20, -0.24], [0.17, -0.14, blue], [0.10, -0.06], [0.02, -0.04]], 24);
    return merge([
      place(dress(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5), '#3a2a2a'), 0, 0, 0), place(body, 0, 0, 0),
      place(dress(new THREE.CylinderGeometry(0.010, 0.010, 0.30, 5), '#3a2a2a'), 0, -0.45, 0),
    ])!.scale(k, k, k);
  }

  private checkpoints(): void {
    for (const c of this.def.checkpoints) {
      const group = new THREE.Group();
      const iron = this.def.world === 3 ? '#8f9fd0' : '#4a3330';
      const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.9, 0], [0, 1.75, 0], [0.12, 2.08, 0], [0.38, 2.12, 0], [0.52, 1.95, 0]].map((v) => new THREE.Vector3(...(v as [number, number, number]))));
      const post = merge([place(dress(new THREE.TubeGeometry(curve, 40, 0.045, 8), iron), 0, 0, 0), place(turned([[0, 0, '#2b52a8'], [0.28, 0], [0.30, 0.08, this.p.rim], [0.16, 0.20], [0.06, 0.26]]), 0, 0, 0)])!;
      group.add(new THREE.Mesh(post, propMaterial(0.8)));
      const mat = propMaterial(1);
      const bell = new THREE.Group();
      bell.position.set(0.52, 1.93, 0);
      bell.add(new THREE.Mesh(this.bellGeometry(1), mat));
      const strip = new THREE.Mesh(dress(new THREE.PlaneGeometry(0.17, 0.46, 1, 1).translate(0, -0.23, 0), '#f3f6f4'), mat);
      strip.position.y = -0.60;
      bell.add(strip);
      group.add(bell);
      group.position.set(c.x, c.y, -0.7);
      group.rotation.z = c.g === 1 ? 0 : Math.PI;
      bell.scale.setScalar(1.5);
      this.group.add(group);
      this.bells.push({ group, bell, strip, mat, lit: false, a: 0, v: 0, x: c.x, y: c.y, g: c.g });
    }
  }

  private pickups(): void {
    const g = merge([
      place(plate(0.66, 0.90, 3, MEANING.gold, '#ffcf55', '#b97a10', 0.16), 0, -0.38, 0),
      place(plate(0.26, 0.40, 8, '#fff3c8', '#ffe9a6', MEANING.gold, 0.17), 0.02, -0.22, 0),
    ])!;
    const mat = propMaterial(1.3, 'c += vC * 0.22;');
    for (const s of this.def.shards) {
      const o = new THREE.Group();
      o.add(new THREE.Mesh(g, mat));
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.72, 48), new THREE.MeshBasicMaterial({ color: MEANING.gold, transparent: true, opacity: 0.85, depthWrite: false }));
      halo.renderOrder = 7;
      o.add(halo);
      o.position.set(s.x, s.y, 0);
      this.group.add(o);
      this.shardMeshes.push(o);
    }
  }

  lightBell(i: number, ring = true): void {
    const b = this.bells[i];
    if (!b) return;
    b.lit = true;
    if (ring) b.v = 9;
  }
  setShard(i: number, taken: boolean): void { if (this.shardMeshes[i]) this.shardMeshes[i].visible = !taken; }
  openGate(): void { this.opened = 1; this.gateSwing = 1; }
  hitZone(i: number): void { if (this.zones[i]) this.zones[i].uniforms.uHit.value = 1; }
  get gatePosition(): THREE.Vector3 { return this.gate.position; }
  bellPosition(i: number): [number, number] { const b = this.bells[i]; return [b.x + 0.5 * b.g, b.y + 1.6 * b.g]; }

  update(dt: number, t: number, level: LevelSim, alpha: number, step: number, bird: { x: number; y: number; vx: number; gravity: number; visible: boolean }, cam: THREE.Vector3): void {
    const u = this.slabMat.uniforms.uBird.value as THREE.Vector4;
    u.set(bird.x, bird.y, bird.gravity, bird.visible ? 1 : 0);
    sway.uBirdPos.value.set(bird.x, bird.y, bird.vx);
    sway.uGust.value *= Math.exp(-dt * 2.6);
    sway.uTurn.value.w += dt;
    // 物理は60Hz固定なので、描画の時刻まで戻して滑らかにする
    const back = (1 - alpha) * step;
    for (const m of this.movers) { const p = level.platforms[m.i]; m.mesh.position.set(p.x - p.vx * back, p.y - p.vy * back, 0); }
    for (const f of this.flames) {
      const h = level.hazards[f.i], left = h.laser ? h.laser.interval - h.laser.timer : 9;
      f.on += ((h.active ? 1 : 0) - f.on) * (1 - Math.exp(-dt * (h.active ? 38 : 22)));
      f.mat.uniforms.uOn.value = f.on;
      f.mat.uniforms.uWarn.value = !h.active && left < 0.45 ? 1 : 0;
    }
    this.balls.forEach((b, i) => { b.rotation.z = t * (i % 2 ? 0.9 : -0.9); });
    (this.def.zones ?? []).forEach((z, i) => {
      const m = this.zones[i];
      if (z.type === 'gravity') m.uniforms.uDir.value = Math.abs(z.y) > 4 ? -Math.sign(z.y) : bird.gravity;
      m.uniforms.uHit.value *= Math.exp(-dt * 4);
    });
    for (const b of this.bells) {
      b.v += (-46 * b.a - 1.5 * b.v) * dt; b.a += b.v * dt;
      b.bell.rotation.z = b.a * 0.5 + Math.sin(t * 1.3 + b.x) * 0.05;
      b.strip.rotation.set(Math.sin(t * 2.2 + b.x) * 0.5, Math.sin(t * 1.4 + b.x) * 0.8, b.a * 0.4);
      const g = b.mat.uniforms.uGlow;
      g.value += ((b.lit ? 0.42 : 0) - g.value) * (1 - Math.exp(-dt * 6));
    }
    this.shardMeshes.forEach((o, i) => {
      if (!o.visible) return;
      o.position.y = this.def.shards[i].y + Math.sin(t * 2.4 + i) * 0.10;
      o.children[0].rotation.y = Math.sin(t * 1.9 + i) * 0.85;
      o.children[1].scale.setScalar(1 + 0.06 * Math.sin(t * 4 + i));
    });
    this.gateGlow.uniforms.uOpen.value += (this.opened * 0.75 - this.gateGlow.uniforms.uOpen.value) * (1 - Math.exp(-dt * 5));
    this.gateSwing *= Math.exp(-dt * 0.9);
    this.gateBell.rotation.z = Math.sin(t * 7.5) * 0.55 * this.gateSwing + Math.sin(t * 1.2) * 0.04;

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    this.petalState.forEach((s, i) => {
      s.y -= bird.gravity * (0.75 + 0.5 * s.s) * dt * (1 + 3.5 * sway.uGust.value);
      s.x += (Math.sin(t * 0.9 + s.w) * 0.35 - 0.35) * dt;
      s.r += dt * (0.8 + s.s);
      const wx = ((s.x - cam.x) % 34 + 51) % 34 - 17, wy = ((s.y - cam.y) % 20 + 30) % 20 - 10;
      e.set(s.r, s.r * 0.7 + s.w, s.r * 0.4);
      this.petals.setMatrixAt(i, m.compose(v.set(cam.x + wx, cam.y + wy, s.z), q.setFromEuler(e), sc.setScalar(s.s)));
    });
    this.petals.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
