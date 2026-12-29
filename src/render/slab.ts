import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLAZE_PARS, TONE, light, loadTexture } from './glaze.ts';
import { col, type Palette } from './palette.ts';

export const SLAB_FRONT = 0.75;
const SLAB_BACK = -1.7;

/** 角を丸めた厚板。位置は中心が原点。胴の模様と釉のたれは、断片シェーダーが寸法から計算する */
export function slabGeometry(w: number, h: number, seed: number, dx = 0, dy = 0, front = SLAB_FRONT, back = SLAB_BACK): THREE.BufferGeometry {
  const r = Math.min(0.2, h * 0.3, w * 0.3), b = 0.1, K = 6;
  const ring: [number, number, number, number][] = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]] as const) {
    for (let i = 0; i <= K; i++) {
      const a = (a0 + i / K) * Math.PI / 2;
      ring.push([cx, cy, Math.cos(a), Math.sin(a)]);
    }
  }
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const n = ring.length, rows: [number, number, number][] = [];
  for (let i = 0; i <= 4; i++) { const t = i / 4 * Math.PI / 2; rows.push([-b + b * Math.sin(t), front - b + b * Math.cos(t), t]); }
  rows.push([0, back, Math.PI / 2]);
  for (const [off, z, t] of rows) for (const [cx, cy, nx, ny] of ring) {
    pos.push(cx + nx * (r + off), cy + ny * (r + off), z);
    nor.push(nx * Math.sin(t), ny * Math.sin(t), Math.cos(t));
  }
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = k * n;
    idx.push(a + i, a + n + i, a + j, a + j, a + n + i, a + n + j);
  }
  const c = pos.length / 3;
  pos.push(0, 0, front); nor.push(0, 0, 1);
  for (let i = 0; i < n; i++) idx.push(c, i, (i + 1) % n);
  const g = new THREE.BufferGeometry();
  const count = pos.length / 3;
  g.setAttribute('aLocal', new THREE.Float32BufferAttribute(pos.flatMap((v, i) => (i % 3 === 2 ? [] : [v])), 2));
  for (let i = 0; i < count; i++) { pos[i * 3] += dx; pos[i * 3 + 1] += dy; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aHalf', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [w / 2, h / 2, seed]).flat(), 3));
  g.setIndex(idx);
  return g;
}

export const mergeSlabs = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(list)!;

let patterns: THREE.Texture | null = null;

export function slabMaterial(p: Palette, world: number): THREE.ShaderMaterial {
  patterns ??= loadTexture('textures/patterns.webp', false, true);
  return new THREE.ShaderMaterial({
    uniforms: {
      ...light, uPattern: { value: patterns }, uPick: { value: new THREE.Vector3(...p.pattern) },
      uRim: { value: col(p.rim) }, uRimShade: { value: col(p.rimShade) }, uPool: { value: col(p.pool) }, uBody: { value: col(p.body) }, uLine2: { value: col(p.line) },
      uBird: { value: new THREE.Vector4(0, 0, 1, 1) },
    },
    defines: { WORLD: world },
    vertexShader: /* glsl */ `
      attribute vec2 aLocal; attribute vec3 aHalf;
      varying vec2 vL; varying vec3 vN, vW; flat varying vec3 vH;
      void main() {
        vL = aLocal; vH = aHalf;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLAZE_PARS}${TONE}
      uniform sampler2D uPattern; uniform vec3 uPick, uRim, uRimShade, uPool, uBody, uLine2; uniform vec4 uBird;
      /* 種は補間させない。GPUによっては誤差が乗り、乱数の形が横の列ごとに変わって横線になる */
      varying vec2 vL; varying vec3 vN, vW; flat varying vec3 vH;
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
      vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      /* 縁から流れ落ちた釉の長さ。大小のしずくを並べる */
      float drip(float x, float s) {
        float d = 0.15 + 0.025 * sin(x * 2.3 + s * 9.0) + 0.02 * sin(x * 5.1 + s * 3.0);
        for (int k = 0; k < 2; k++) {
          float cell = k == 0 ? 0.62 : 0.37;
          float id = floor(x / cell);
          for (int i = -1; i <= 1; i++) {
            float c = id + float(i), r = h1(c * 1.7 + s * 13.0 + float(k) * 5.0);
            float cx = (c + 0.5 + (r - 0.5) * 0.5) * cell;
            float wd = cell * (0.20 + 0.16 * h1(c + s));
            float len = (k == 0 ? 0.42 : 0.18) * r * r;
            float q = (x - cx) / wd;
            d = max(d, 0.15 + len * sqrt(max(0.0, 1.0 - q * q)) - (1.0 - step(abs(q), 1.0)));
          }
        }
        return d;
      }
      void main() {
        float shineGold = 0.0;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float s = vH.z, cap = min(0.62 * vH.y, 0.62);
        float e = 0.012;
        float a0 = min(drip(vL.x, s), cap), a1 = min(drip(vL.x + e, s), cap);
        float b0 = min(drip(vL.x, s + 4.7) * 0.45, cap), b1 = min(drip(vL.x + e, s + 4.7) * 0.45, cap);
        float st = a0 - (vH.y - vL.y), sb = b0 - (vH.y + vL.y);
        bool top = st > sb;
        float sd = top ? st : sb;
        vec2 g = top ? vec2((a1 - a0) / e, 1.0) : vec2((b1 - b0) / e, -1.0);
        sd /= length(vec2(clamp(g.x, -3.0, 3.0), 1.0));
        float px = fwidth(vL.y) * 0.9 + 0.004;
        float rim = smoothstep(-px, px, sd);
        /* 釉の厚み: 縁で丸く盛り上がる */
        float round_ = 1.0 - smoothstep(0.0, 0.075, sd);
        float front = smoothstep(0.35, 0.9, vN.z);
        /* 左右の側面も、正面と同じ胴と釉で続ける */
        float side = smoothstep(0.6, 0.9, abs(vN.x)) * (1.0 - front);
        float body_ = max(front, side);
        n = normalize(n - vec3(normalize(g + 1e-4), 0.0) * round_ * rim * 0.85 * front);
        /* 胴は平らな板ではなく、器の腹のように上下と両端へ丸く回り込む */
        float ny = vL.y / vH.y, ex = vH.x - abs(vL.x);
        n = normalize(n + vec3(sign(vL.x) * (1.0 - smoothstep(0.0, 0.55, ex)) * 0.75, ny * abs(ny) * 0.55, 0.0) * front * (1.0 - rim * 0.6));
        /* 胴 */
        /* 文様は端で切らず、二重線の枠の中へ長さに合わせて割り付ける */
        float inner = max(vH.x - 0.34, 0.2), rep = max(1.0, floor(inner * 2.0 / 1.25 + 0.5));
        vec2 uv = vec2(mix((vL.x + inner) / (inner * 2.0) * rep * 0.5, vW.z / 2.5, side), vL.y / 2.5) + vec2(floor(s * 8.0) * 0.5, s * 0.71);
        float inFrame = mix(smoothstep(0.32, 0.35, ex), 1.0, side);
        float ruled = (1.0 - smoothstep(0.012, 0.012 + px, abs(ex - 0.20))) + (1.0 - smoothstep(0.022, 0.022 + px, abs(ex - 0.28)));
        float pat = max(smoothstep(0.24, 0.80, dot(texture2D(uPattern, uv).rgb, uPick)) * inFrame, min(1.0, ruled) * (1.0 - side));
        float wash = 0.72 + 0.28 * sin(vL.x * 1.1 + s * 5.0) * sin(vL.y * 1.7 + s);
        vec3 body = mix(uBody, uLine2, pat * wash * body_);
        #if WORLD == 3
        /* 曜変: 星のような斑のまわりが虹色に光る */
        vec2 c = (vL + s * 3.1) * 1.15, ic = floor(c); float m = 9.0, rr = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = vec2(float(x), float(y)), r = h2(ic + o); float d = length(o + r - fract(c)) / (0.55 + 0.75 * r.x);
          if (r.y < 0.52) continue; if (d < m) { m = d; rr = r.y; }
        }
        float ring = smoothstep(0.17, 0.21, m) * (1.0 - smoothstep(0.24, 0.62, m));
        vec3 irid = 0.5 + 0.5 * cos(6.283 * (m * 1.25 + rr * 0.35 + dot(n, v) * 0.55 + vec3(0.05, 0.33, 0.62)));
        body = mix(uBody, uLine2, pat * 0.22 * body_) + (irid * vec3(0.24, 0.50, 0.95) + 0.03) * ring * 0.55;
        body = mix(body, vec3(0.45, 0.60, 0.95), 1.0 - smoothstep(0.09, 0.15, m));
        #endif
        /* 上は空を受けて明るく、下は釉が濃くたまって沈む。釉だれの下には影が落ちる */
        body *= mix(1.0, mix(0.60, 1.30, smoothstep(-0.95, 0.75, ny)), body_);
        float under = min(vH.y - vL.y, (vH.y + vL.y) * 1.8);
        body *= mix(0.50, 1.0, smoothstep(0.14, 0.52, under)) * mix(0.72, 1.0, smoothstep(0.0, 0.035, -sd));
        /* 窓のような映り込みが、腹の上寄りを細く流れる */
        float gleam = exp(-pow((ny - 0.30 + 0.05 * sin(vL.x * 0.9 + s * 6.0)) / 0.085, 2.0)) * (0.55 + 0.45 * sin(vL.x * 0.55 + s * 11.0)) * smoothstep(0.1, 0.5, ex);
        body += (uRim * 0.17 + uLine2 * 0.10) * max(gleam, 0.0) * front;
        /* 釉は流れた先にたまって色が濃くなる。雪に見えないよう、縁から先へ色を変える */
        float depth = top ? vH.y - vL.y : vH.y + vL.y;
        vec3 glz = mix(uRim, uRimShade, smoothstep(0.03, 0.22, depth));
        glz = mix(glz, uPool, smoothstep(0.16, 0.50, depth) * 0.85);
        glz = mix(uPool * 0.80, glz, smoothstep(0.0, 0.055, sd));
        glz = mix(uRim, glz, body_);
        vec3 base = mix(body, glz, rim);
        /* 金継ぎ。長い足場に、割れて継いだ跡を1本だけ通す */
        float sx = (h1(s * 7.3) - 0.5) * vH.x * 1.1, hasSeam = step(2.2, vH.x);
        float zig = 0.0, S = floor(s * 97.0); { float q = vL.y * 1.7 + 8.0 + fract(s * 20.0), i = floor(q), f = fract(q); zig = mix(h1(i + S), h1(i + 1.0 + S), f) - 0.5; }
        float sm = abs(vL.x - sx - zig * 0.75 - vL.y * 0.25);
        /* 途中で細くなり、1か所で枝分かれする。盛り上がった金なので、片側が明るい */
        float wd = 0.026 + 0.016 * sin(vL.y * 5.0 + s * 9.0), by = (h1(s * 3.1) - 0.5) * vH.y;
        float br = abs((vL.x - sx - zig * 0.75 - vL.y * 0.25) - (vL.y - by) * 0.9 * (h1(s * 5.7) > 0.5 ? 1.0 : -1.0)) * 0.75;
        float branch = (1.0 - smoothstep(0.018, 0.018 + px, br)) * step(by, vL.y) * (1.0 - smoothstep(0.35, 0.42, vL.y - by));
        float gold = max(1.0 - smoothstep(wd, wd + px, sm), branch) * hasSeam * front;
        float lit = smoothstep(-wd, wd, vL.x - sx - zig * 0.75 - vL.y * 0.25);
        base = mix(base, mix(vec3(1.0, 0.78, 0.30), vec3(0.74, 0.40, 0.05), lit), gold); shineGold = gold;
        float ao = mix(0.55, 1.0, smoothstep(${SLAB_BACK.toFixed(2)}, 0.2, vW.z));
        /* 主人公の落とす影。どこに着くかの目印にもなる */
        vec2 q = vec2(vW.x - uBird.x, (vW.z - 0.05) * 0.75);
        float below = (uBird.y - vW.y) * uBird.z;
        float sh = exp(-dot(q, q) * 7.0) * step(0.2, below) * (1.0 - smoothstep(0.5, 8.0, below) * 0.65) * uBird.w * step(0.5, vN.y * uBird.z);
        base *= 1.0 - 0.62 * sh;
        vec3 col = glaze(base, n, v, ao, mix(0.55, 1.0, max(rim, shineGold)));
        gl_FragColor = vec4(soften(col), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
