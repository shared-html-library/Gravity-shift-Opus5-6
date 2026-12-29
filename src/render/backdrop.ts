import * as THREE from 'three';
import type { World } from '../core/stages.ts';
import { light, loadTexture } from './glaze.ts';
import { PALETTES, col } from './palette.ts';
import sizes from './backdrops.json';

const SIZES = sizes as Record<string, { w: number; h: number }>;
const NAMES = ['jar', 'moon', 'bottle', 'stack', 'broken', 'gourd', 'group'];

/** 霧の濃淡に使う、継ぎ目のない雑音 */
function noiseTexture(): THREE.Texture {
  const n = 128, d = new Uint8Array(n * n * 4);
  const grid = (f: number, seed: number): ((x: number, y: number) => number) => {
    const g = Array.from({ length: f * f }, (_, i) => { const s = Math.sin(i * 91.7 + seed * 37.3) * 43758.5; return s - Math.floor(s); });
    return (x, y) => {
      const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const sx = a * a * (3 - 2 * a), sy = b * b * (3 - 2 * b), at = (p: number, q: number): number => g[(q % f) * f + (p % f)];
      return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
    };
  };
  const o = [grid(4, 1), grid(8, 2), grid(16, 3), grid(32, 4)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = o[0](x, y) * 0.5 + o[1](x, y) * 0.27 + o[2](x, y) * 0.15 + o[3](x, y) * 0.08;
    d.fill(v * 255, (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** 1ステージに1つ2つ置く、画面いっぱいの大きな器 */
export interface Landmark { x: number; name: string; h: number; up?: boolean; dy?: number }

let noise: THREE.Texture | null = null;
const cache = new Map<string, THREE.Texture>();

export class Backdrop {
  readonly group = new THREE.Group();
  private flip = { value: 0 };
  private center = { value: new THREE.Vector2() };
  private sky: THREE.Mesh;

  constructor(world: World, x0: number, x1: number, seed: number, sun: [number, number, number], landmarks: Landmark[]) {
    noise ??= noiseTexture();
    const p = PALETTES[world];
    const shared = { ...light, uNoise: { value: noise }, uFlip: this.flip, uCam: this.center };
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { ...shared, uA: { value: col(p.skyTop) }, uB: { value: col(p.skyMid) }, uC: { value: col(p.skyLow) }, uSun: { value: col(p.sun) }, uAspect: { value: 1 }, uDisc: { value: new THREE.Vector3(...sun) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uA, uB, uC, uSun; uniform sampler2D uNoise; uniform float uTime, uFlip, uAspect; uniform vec2 uCam; uniform vec3 uDisc; varying vec2 vUv;
        void main() {
          float y = vUv.y + uCam.y * 0.006;
          vec2 q = vec2(vUv.x * uAspect, vUv.y);
          /* 釉が溶けて流れたような空 */
          float f = texture2D(uNoise, vec2(q.x * 0.55 + uCam.x * 0.0012 + uTime * 0.002, y * 0.16)).r;
          float f2 = texture2D(uNoise, vec2(q.x * 1.7 + uCam.x * 0.002, y * 0.35 + f * 0.3)).r;
          float t = y + (f - 0.5) * 0.42 + (f2 - 0.5) * 0.10;
          vec3 c = mix(uC, uB, smoothstep(0.02, 0.46, t));
          c = mix(c, uA, smoothstep(0.42, 1.02, t));
          /* 大きな日輪(夜は月)。釉のたまりのような縁 */
          vec2 s = (vUv - vec2(uDisc.x - uCam.x * 0.0012, uDisc.y - uCam.y * 0.008)) * vec2(uAspect, 1.0);
          float d = length(s) / (min(1.0, 0.35 + uAspect * 0.5) * uDisc.z);
          c = mix(c, uSun, (1.0 - smoothstep(0.150, 0.154, d)) * (0.62 + 0.25 * f2));
          c = mix(c, uSun, smoothstep(0.012, 0.0, abs(d - 0.185)) * 0.20);
          c += uSun * exp(-d * 4.2) * 0.13;
          #if WORLD == 3
          vec2 g = q * 34.0 + uCam * 0.02; vec2 id = floor(g); float r = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
          float st = smoothstep(0.16, 0.0, length(fract(g) - 0.3 - 0.4 * vec2(r, fract(r * 7.3)))) * step(0.90, r);
          c += st * vec3(0.7, 0.85, 1.0) * (0.45 + 0.4 * sin(uTime * 1.5 + r * 60.0));
          #endif
          /* 重力が返ると、空の色みも少し返る */
          c = mix(c, c.bgr * vec3(1.04, 0.98, 1.0), uFlip * 0.16);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      defines: { WORLD: world },
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.group.add(this.sky);

    let s = seed * 9301 + 49297;
    const rnd = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    // 奥から手前へ。奥ほど大きく、霧に溶ける
    const layers = [
      { z: -92, size: [17, 30], gap: 21, fog: 0.70, y: 22 },
      { z: -46, size: [10, 17], gap: 21, fog: 0.44, y: 14.5 },
      { z: -19, size: [5, 8], gap: 25, fog: 0.24, y: 10 },
    ];
    layers.forEach((L, li) => {
      const spread = 1 - L.z / 40;
      const items = new Map<string, number[][]>();
      const mid = (x0 + x1) / 2, half = (x1 - x0) / 2 + 26 * spread;
      const pick = [...NAMES].sort(() => rnd() - 0.5).slice(0, 5), hang = pick.filter((n) => n !== 'broken' && n !== 'stack');
      let last = '';
      for (const side of [-1, 1]) for (let x = -half + rnd() * L.gap; x < half; x += L.gap * (0.65 + rnd() * 0.8)) {
        const from = side > 0 ? hang : pick;
        let name = from[Math.floor(rnd() * from.length)];
        if (name === last) name = from[(from.indexOf(name) + 1) % from.length];
        last = name;
        const key = `${world}_${name}${side > 0 ? '_up' : ''}`;
        const size = SIZES[key];
        if (!size) continue;
        // 見せ場の前後は、ほかの器を退かせて間を空ける
        if (landmarks.some((m) => Math.abs((mid + x) - m.x) < (li === 2 ? 11 : 24) * (li === 0 ? 1.6 : 1))) continue;
        const h = L.size[0] + rnd() * (L.size[1] - L.size[0]);
        const scale = name === 'broken' || name === 'moon' ? 0.72 : 1;
        const H = h * scale, W = H * size.w / size.h;
        const sink = H * (0.06 + rnd() * 0.16);
        const list = items.get(key) ?? [];
        list.push([mid + x, side * (L.y + sink - H / 2), W, H, L.fog + (rnd() - 0.5) * 0.08]);
        items.set(key, list);
      }
      if (li === 1) for (const m of landmarks) {
        const key = `${world}_${m.name}${m.up ? '_up' : ''}`, size = SIZES[key], W = m.h * size.w / size.h;
        items.set(key, [...(items.get(key) ?? []), [m.x, (m.up ? 1 : -1) * (L.y + m.h * 0.10 - m.h / 2) + (m.dy ?? 0), W, m.h, 0.26]]);
      }
      for (const [key, list] of items) {
        if (!cache.has(key)) cache.set(key, loadTexture(`textures/bg/${key}.webp`));
        const g = new THREE.InstancedBufferGeometry();
        const q = new THREE.PlaneGeometry(1, 1);
        g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
        g.setAttribute('aRect', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((a) => a.slice(0, 4))), 4));
        g.setAttribute('aFog', new THREE.InstancedBufferAttribute(new Float32Array(list.map((a) => a[4])), 1));
        const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { ...shared, uMap: { value: cache.get(key)! }, uFogC: { value: col(p.fog) }, uZ: { value: L.z }, uDeep: { value: L.y } },
          vertexShader: `attribute vec4 aRect; attribute float aFog; varying vec2 vUv; varying float vF, vY; uniform float uZ;
            void main(){ vUv = uv; vF = aFog; vec2 w = aRect.xy + position.xy * aRect.zw; vY = w.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, uZ, 1.0); }`,
          fragmentShader: `uniform sampler2D uMap; uniform vec3 uFogC; uniform float uDeep; varying vec2 vUv; varying float vF, vY;
            void main(){ vec4 t = texture2D(uMap, vUv); if (t.a < 0.01) discard;
              float f = clamp(vF + smoothstep(uDeep * 0.55, uDeep * 1.02, abs(vY)) * (1.0 - vF) * 0.92, 0.0, 1.0);
              gl_FragColor = vec4(mix(t.rgb, uFogC, f), t.a);
              #include <colorspace_fragment>
            }`,
        }));
        m.frustumCulled = false;
        m.renderOrder = -90 + li * 10;
        this.group.add(m);
      }
      // 層のあいだに溜まる霧
      const mist = new THREE.Mesh(new THREE.PlaneGeometry(half * 2.4, L.y * 9), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { ...shared, uFogC: { value: col(p.fog) }, uPool: { value: col(p.skyTop) }, uH: { value: L.y }, uK: { value: 1 / (L.y * 3) }, uS: { value: li } },
        vertexShader: 'varying vec2 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D uNoise; uniform vec3 uFogC, uPool; uniform float uH, uK, uTime, uS; varying vec2 vP;
          void main(){
            float n = texture2D(uNoise, vP * uK * vec2(0.30, 0.75) + vec2(uTime * 0.004 + uS * 0.3, uS * 0.21)).r;
            float e = abs(vP.y) / uH + (n - 0.5) * 0.85;
            float a = smoothstep(0.62, 1.18, e) * 0.92;
            vec3 c = uFogC * (0.97 + 0.10 * n);
            /* 縦長の画面で見える上下の余白。釉がたまって濃くなり、流れの筋が残る */
            float deep = smoothstep(1.15, 2.7, abs(vP.y) / uH);
            float m = texture2D(uNoise, vP * uK * vec2(0.42, 0.95) + vec2(uTime * 0.003, 0.4)).r + abs(vP.y) / uH * 0.55;
            float q = m * 6.0, w = fwidth(q) * 1.2, ln = 1.0 - smoothstep(0.045, 0.045 + w, abs(fract(q) - 0.5));
            float band = floor(q + 0.5) * 0.055;
            c = mix(c, uPool, clamp(deep * (0.30 + band), 0.0, 0.85));
            c = mix(c, c * 1.0 + 0.055, ln * deep);
            gl_FragColor = vec4(c, a);
            #include <colorspace_fragment>
          }`,
      }));
      mist.position.set(mid, 0, L.z + 1);
      mist.frustumCulled = false;
      mist.renderOrder = -85 + li * 10;
      this.group.add(mist);
    });
  }

  update(dt: number, cam: THREE.PerspectiveCamera, inverted: boolean): void {
    this.flip.value += ((inverted ? 1 : 0) - this.flip.value) * (1 - Math.exp(-dt * 7));
    this.center.value.set(cam.position.x, cam.position.y);
    (this.sky.material as THREE.ShaderMaterial).uniforms.uAspect.value = cam.aspect;
  }

  dispose(): void {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
