import * as THREE from 'three';

/** 光と空気の色。全部の材質で共有するので、世界を切り替えるとまとめて変わる */
export const light = {
  uKeyDir: { value: new THREE.Vector3(-0.45, 0.75, 0.6).normalize() },
  uKeyCol: { value: new THREE.Color('#fff3df') },
  uSky: { value: new THREE.Color('#bfe0e6') },
  uGround: { value: new THREE.Color('#8fa7a4') },
  uFog: { value: new THREE.Color('#a9cfcd') },
  uGloss: { value: null as THREE.Texture | null },
  uTime: { value: 0 },
};

export const GLAZE_PARS = /* glsl */ `
uniform vec3 uKeyDir, uKeyCol, uSky, uGround, uFog;
uniform sampler2D uGloss;
uniform float uTime;
/* 釉薬: 回り込む柔らかい光 + 映り込む窓 + 縁の照り */
vec3 glaze(vec3 base, vec3 n, vec3 v, float ao, float shine) {
  float nl = dot(n, uKeyDir);
  float key = smoothstep(-0.35, 0.95, nl);
  vec3 amb = mix(uGround, uSky, n.y * 0.5 + 0.5);
  /* 磁器は薄く光を通すので、明暗の境目を少し持ち上げる */
  float thin = exp(-pow((nl + 0.05) * 3.2, 2.0)) * 0.10;
  vec3 c = base * (amb * mix(0.55, 1.0, ao) * 0.62 + uKeyCol * (key * 0.62 + thin) * mix(0.7, 1.0, ao));
  float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0);
  vec3 vx = normalize(cross(vec3(0.0, 1.0, 0.0), v));
  vec3 vy = cross(v, vx);
  vec2 m = vec2(dot(n, vx), dot(n, vy)) * 0.49 + 0.5;
  float g = texture2D(uGloss, m).r;
  c += (uKeyCol * 0.55 + uSky * 0.45) * g * (0.42 + f * 0.5) * shine * mix(0.35, 1.0, ao);
  return c;
}
`;

/** 明るい所をなだらかに抑える(白とびを防ぐ) */
export const TONE = /* glsl */ `
vec3 soften(vec3 c) { vec3 t = max(c - 0.78, 0.0); return min(c, 0.78) + 0.22 * (1.0 - exp(-t / 0.22)); }
`;

const waiting = new Set<Promise<void>>();
/** 頼んだ画像がすべて届くまで待つ */
export const texturesReady = async (): Promise<void> => { while (waiting.size) await Promise.all(waiting); };

export function loadTexture(url: string, srgb = true, repeat = false): THREE.Texture {
  let ok = (): void => {};
  const p = new Promise<void>((r) => { ok = r; });
  waiting.add(p);
  const end = (): void => { waiting.delete(p); ok(); };
  const t = new THREE.TextureLoader().load(import.meta.env.BASE_URL + url, end, undefined, end);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
