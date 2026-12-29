import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLAZE_PARS, TONE, light } from './glaze.ts';

type V3 = [number, number, number];

/** 小物に共通の材質。頂点の色をそのまま釉薬の色に使い、aSway が大きいほど風で揺れる */
export const sway = { uGust: { value: 0 }, uBirdPos: { value: new THREE.Vector3(0, 0, 0) },
  /** 重力が返った場所から広がる波。x, y, 新しい重力の向き, 経過秒 */
  uTurn: { value: new THREE.Vector4(0, 0, 1, 9) } };

export function propMaterial(shine = 1, extra = '', far = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...light, ...sway, uGlow: { value: 0 }, uFar: { value: far } },
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec4 aSway; uniform float uTime, uGust; uniform vec3 uBirdPos; uniform vec4 uTurn;
      varying vec3 vC, vN, vW;
      void main() {
        vec3 p = position; vC = color;
        /* aSway: 揺れの強さ, 位相, 根元のx, 根元のy */
        float k = aSway.x;
        if (k > 0.0) {
          float near = exp(-pow((uBirdPos.x - aSway.z) * 1.1, 2.0)) * step(abs(uBirdPos.y - aSway.w), 2.2);
          float push = near * clamp(uBirdPos.z * 0.055, -0.45, 0.45);
          p.x += k * (sin(uTime * 1.7 + aSway.y) * 0.05 + sin(uTime * 13.0 + aSway.y * 2.0) * uGust * 0.16 + push);
          p.y += k * uGust * 0.05 * sin(uTime * 17.0 + aSway.y);
          /* 波が届いた順に、新しい重力へぐいと引かれて、揺り戻す */
          vec2 from = aSway.zw - uTurn.xy; float lag = uTurn.w - length(from) / 26.0;
          float pull = step(0.0, lag) * exp(-lag * 3.6) * sin(min(lag * 13.0, 40.0) + 0.35) * exp(-length(from) * 0.045);
          p.y -= k * uTurn.z * pull * 0.55; p.x += k * sign(from.x + 0.01) * pull * 0.42;
        }
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLAZE_PARS}${TONE} varying vec3 vC, vN, vW; uniform float uGlow, uFar;
      void main() {
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        float ao = mix(0.62, 1.0, smoothstep(-1.7, 0.1, vW.z));
        vec3 c = glaze(vC, n, normalize(cameraPosition - vW), ao, ${shine.toFixed(2)});
        ${extra}
        c += vC * uGlow;
        c = mix(c, uFog, uFar * smoothstep(0.0, -0.9, vW.z));
        gl_FragColor = vec4(soften(c), 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide,
  });
}

const lin = (c: string): V3 => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };

/** 色と揺れの属性を付けて、混ぜ合わせられる形にそろえる */
export function dress(g: THREE.BufferGeometry, color: string | ((x: number, y: number, z: number) => string), swayOf?: (y: number) => number, phase = 0): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.attributes.position, n = p.count;
  const c = new Float32Array(n * 3), s = new Float32Array(n * 4);
  const solid = typeof color === 'string' ? lin(color) : null;
  for (let i = 0; i < n; i++) {
    // 色の境目がぎざぎざにならないよう、三角形ごとに1色で塗る
    const t = i - i % 3, mid = (f: (j: number) => number): number => (f(t) + f(t + 1) + f(t + 2)) / 3;
    const k = solid ?? lin((color as (x: number, y: number, z: number) => string)(mid((j) => p.getX(j)), mid((j) => p.getY(j)), mid((j) => p.getZ(j))));
    c.set(k, i * 3);
    if (swayOf) { s[i * 4] = swayOf(p.getY(i)); s[i * 4 + 1] = phase; }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', p.clone());
  out.setAttribute('normal', src.attributes.normal.clone());
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.setAttribute('aSway', new THREE.BufferAttribute(s, 4));
  return out;
}

/** 置き場所へ動かす。揺れの根元の位置も記録する */
export function place(g: THREE.BufferGeometry, x: number, y: number, z: number, rot = 0, scale = 1, up: 1 | -1 = 1, turn = 0): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, rot + (up === 1 ? 0 : Math.PI), 'ZYX')), new THREE.Vector3(scale, scale, scale));
  const o = g.clone().applyMatrix4(m);
  const s = o.attributes.aSway as THREE.BufferAttribute;
  for (let i = 0; i < s.count; i++) { s.setZ(i, x); s.setW(i, y); }
  return o;
}

export const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry | null => (list.length ? mergeGeometries(list) : null);

/** 帯ごとに色を変えられる回転体。[半径, 高さ, 色?] 色を書くと、そこから上の色が変わる */
export function turned(profile: [number, number, string?][], seg = 28): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const steps = 5;
  let color = '#ffffff';
  for (let i = 0; i < profile.length - 1; i++) {
    color = profile[i][2] ?? color;
    const pts = Array.from({ length: steps + 1 }, (_, k) => curve.getPoint((i + k / steps) / (profile.length - 1)));
    pts.forEach((p) => { p.x = Math.max(0.0005, p.x); });
    list.push(dress(new THREE.LatheGeometry(pts, seg), color));
  }
  return mergeGeometries(list)!;
}

/** 割れた陶片。表と裏は釉、割れ口は素地の色 */
export function plate(w: number, h: number, seed: number, glaze: string, tip: string, clay: string, thick = 0.11): THREE.BufferGeometry {
  const r = (k: number): number => { const s = Math.sin(seed * 91.3 + k * 47.7) * 43758.5; return s - Math.floor(s); };
  const lean = (r(1) - 0.5) * 0.5 * w;
  const shape = new THREE.Shape([
    new THREE.Vector2(-w * 0.5, -0.12), new THREE.Vector2(w * 0.5, -0.12),
    new THREE.Vector2(w * (0.40 + 0.1 * r(2)), h * (0.22 + 0.2 * r(3))), new THREE.Vector2(lean + w * 0.10, h * (0.72 + 0.1 * r(4))),
    new THREE.Vector2(lean, h), new THREE.Vector2(lean - w * 0.16, h * (0.55 + 0.15 * r(5))), new THREE.Vector2(-w * (0.42 + 0.08 * r(6)), h * (0.18 + 0.2 * r(7))),
  ]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2);
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  let i = 0;
  const a = lin(glaze), b = lin(tip), k = lin(clay);
  const out = dress(g, glaze);
  const c = out.attributes.color as THREE.BufferAttribute, p = out.attributes.position;
  for (i = 0; i < c.count; i++) {
    const face = Math.abs(nrm.getZ(i)) > 0.7;
    const t = THREE.MathUtils.clamp(p.getY(i) / h, 0, 1);
    const q = face ? a.map((v, j) => v + (b[j] - v) * t * t) : k;
    c.setXYZ(i, q[0], q[1], q[2]);
  }
  return out;
}
