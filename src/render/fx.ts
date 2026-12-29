import * as THREE from 'three';

const MAX = 220;
export type FxKind = 0 | 1 | 2 | 3 | 4 | 5;
/** 0=土煙 1=陶片 2=広がる輪 3=流れる線 4=音符 5=釉の王冠 */
interface P { on: boolean; kind: FxKind; x: number; y: number; z: number; vx: number; vy: number; g: number; drag: number; rot: number; spin: number; s0: number; s1: number; t: number; life: number; c: THREE.Color; aspect: number }

/** 1枚の描画命令で、全部の粒を描く */
export class Fx {
  readonly mesh: THREE.Mesh;
  private ps: P[] = Array.from({ length: MAX }, () => ({ on: false, kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, spin: 0, s0: 0, s1: 0, t: 0, life: 1, c: new THREE.Color(), aspect: 1 }));
  private next = 0;
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private c: THREE.InstancedBufferAttribute;
  /** 主人公の位置 */
  readonly bird = new THREE.Vector2();
  /** 品質を下げたときに粒を間引く */
  density = 1;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const mk = (n: number): THREE.InstancedBufferAttribute => { const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); at.setUsage(THREE.DynamicDrawUsage); return at; };
    this.a = mk(4); this.b = mk(4); this.c = mk(4);
    g.setAttribute('aPos', this.a); g.setAttribute('aShape', this.b); g.setAttribute('aCol', this.c);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uBird: { value: this.bird } },
      vertexShader: `attribute vec4 aPos, aShape, aCol; varying vec2 vP, vWd; varying vec4 vC; varying float vK, vT;
        void main(){ vP = position.xy; vC = aCol; vK = aShape.w; vT = aCol.a; float c = cos(aShape.z), s = sin(aShape.z);
          vec2 q = position.xy * aShape.xy; q = vec2(q.x*c - q.y*s, q.x*s + q.y*c); vWd = aPos.xy + q;
          gl_Position = projectionMatrix * viewMatrix * vec4(aPos.xy + q, aPos.z, 1.0); }`,
      fragmentShader: `uniform vec2 uBird; varying vec2 vWd; varying vec2 vP; varying vec4 vC; varying float vK, vT;
        void main(){
          float a = 0.0, r = length(vP), w = fwidth(r) * 1.2 + 0.001; vec3 c = vC.rgb;
          if (vK < 0.5) { /* 縁のはっきりした煙。消えぎわに欠けていく */
            float bite = length(vP - vec2(0.55, 0.45) * (1.6 - vT * 1.5));
            a = (1.0 - smoothstep(1.0 - w * 2.0, 1.0, r)) * smoothstep(vT * 0.95 - w * 2.0, vT * 0.95, bite) * 0.92;
            c *= 0.90 + 0.14 * smoothstep(-0.6, 0.6, vP.y);
          } else if (vK < 1.5) {
            vec2 p = vP; float d = max(max(-p.y - 0.62, p.x * 0.86 + p.y * 0.5 - 0.5), -p.x * 0.7 + p.y * 0.62 - 0.55);
            a = 1.0 - smoothstep(-w, w, d); c = mix(c, vec3(1.0), smoothstep(-0.20, -0.08, d) * 0.55); a *= 1.0 - smoothstep(0.75, 1.0, vT);
          } else if (vK < 2.5) { /* 笛の音の波紋 */
            float th = 0.10 * (1.0 - vT) + 0.012;
            float g = 0.0; g = 1.0 - smoothstep(th * 0.5, th * 0.5 + w * 1.5, abs(r - 0.92));
            a = g * (1.0 - vT * vT);
          } else if (vK < 3.5) {
            a = (1.0 - smoothstep(0.35, 1.0, abs(vP.y))) * (1.0 - vT) * smoothstep(-1.0, 0.7, vP.x) * (1.0 - smoothstep(0.9, 1.0, vP.x)) * 0.85;
          } else if (vK > 4.5) { /* 釉薬の水面をはじいたような、しぶきの王冠 */
            float an = atan(vP.y, vP.x); an += 0.26 * sin(an * 2.0 + 0.8) + 0.10 * sin(an * 5.0); float lb = pow(0.5 + 0.5 * cos(an * 9.0), 3.0), var = 0.62 + 0.38 * sin(an * 4.0 + 1.0);
            float ri = mix(0.46, 0.72, sqrt(vT)), th = 0.11 * (1.0 - vT), ro = ri + th * 0.55 + (0.20 * lb * var + 0.015) * (1.0 - vT * 0.7);
            float body = smoothstep(ri - th * 0.55 - w, ri - th * 0.55 + w, r) * (1.0 - smoothstep(ro - w, ro + w, r)) * step(0.004, th);
            float cell = 6.28318 / 9.0, da = (fract(an / cell + 0.5) - 0.5) * cell;
            float rd = mix(0.66, 0.95, sqrt(vT)) * mix(0.92, 1.0, var), dr = length(vec2(r - rd, da * r)) - 0.050 * var * (1.0 - vT * 0.6);
            float drop = 1.0 - smoothstep(-w, w, dr);
            a = max(body, drop) * (1.0 - smoothstep(0.72, 1.0, vT));
            c = mix(c * 0.80, vec3(1.0), smoothstep(-0.6, 0.6, vP.y / max(r, 0.01)) * 0.55 + 0.25 * smoothstep(ri, ro, r));
          } else {
            float head = length((vP - vec2(-0.25, -0.55)) * mat2(0.94, -0.34, 0.34, 0.94) * vec2(1.0, 1.35)) - 0.34;
            float stem = max(abs(vP.x - 0.07) - 0.055, abs(vP.y - 0.10) - 0.68);
            float tail = max(max(vP.x - 0.52, 0.05 - vP.x), abs(vP.y - 0.68 + (vP.x - 0.05) * 0.95) - 0.12);
            float d = min(head, min(stem, tail)); a = (1.0 - smoothstep(-w, w, d)) * (1.0 - smoothstep(0.65, 1.0, vT));
          }
          /* 輪としぶきは、主人公のまわりだけ途切れて姿を隠さない */
          if (vK > 4.5 || (vK > 1.5 && vK < 2.5)) a *= smoothstep(0.52, 0.82, length(vWd - uBird));
          if (a < 0.01) discard; gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  emit(kind: FxKind, o: Partial<Omit<P, 'c' | 'on' | 'kind'>> & { color: string }): void {
    if (this.density < 1 && kind !== 2 && kind !== 5 && Math.random() > this.density) return;
    const p = this.ps[this.next];
    this.next = (this.next + 1) % MAX;
    const { color, ...rest } = o;
    Object.assign(p, { on: true, kind, x: 0, y: 0, z: 0.4, vx: 0, vy: 0, g: 0, drag: 0, rot: 0, spin: 0, s0: 0.2, s1: 0, t: 0, life: 0.5, aspect: 1 }, rest);
    p.c.set(color);
  }

  puff(x: number, y: number, n: number, dir: number, up: number, color: string, power = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random(), side = dir || (i % 2 ? 1 : -1);
      this.emit(0, { x: x + (Math.random() - 0.5) * 0.35, y: y + up * 0.05, z: Math.random() * 0.7 - 0.1, vx: side * (0.6 + a * 2.6) * power, vy: up * (0.4 + Math.random() * 1.2) * power, drag: 4.5, s0: 0.10 + Math.random() * 0.13 * power, s1: 0.02, life: 0.28 + Math.random() * 0.25, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 3, color });
    }
  }

  chips(x: number, y: number, n: number, colors: string[], power: number, g: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (0.35 + Math.random() * 0.65);
      this.emit(1, { x, y, z: Math.random(), vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, drag: 0.7, s0: 0.05 + Math.random() * 0.09, s1: 0.04, life: 0.5 + Math.random() * 0.5, rot: a, spin: (Math.random() - 0.5) * 22, color: colors[i % colors.length] });
    }
  }

  ring(x: number, y: number, color: string, size: number, life: number, z = -0.3): void { this.emit(2, { x, y, z, s0: size * 0.22, s1: size, life, color }); }

  clear(): void { for (const p of this.ps) p.on = false; }

  update(dt: number): void {
    let n = 0;
    for (const p of this.ps) {
      if (!p.on) continue;
      p.t += dt / p.life;
      if (p.t >= 1) { p.on = false; continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
      const e = p.kind === 2 || p.kind === 5 ? 1 - Math.pow(1 - p.t, 3) : p.t;
      const s = p.s0 + (p.s1 - p.s0) * e;
      this.a.setXYZW(n, p.x, p.y, p.z, 0);
      this.b.setXYZW(n, s * p.aspect, s, p.rot, p.kind);
      this.c.setXYZW(n, p.c.r, p.c.g, p.c.b, p.t);
      n++;
    }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.mesh.visible = n > 0;
  }
}
