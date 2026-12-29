import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLAZE_PARS, TONE, light, loadTexture } from './glaze.ts';

const VERT = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying vec2 vUv; varying vec3 vN, vW; varying float vAo, vSide;
#ifdef OUTLINE
uniform float uLine;
#endif
#ifdef BAKED
attribute vec3 color;
#endif
void main() {
  vUv = uv;
  vSide = abs(normal.z);
  vec3 objectNormal = normal;
  vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vN = normalize(mat3(modelMatrix) * objectNormal);
  #ifdef OUTLINE
  w.xyz += vN * uLine;
  #endif
  #ifdef BAKED
  vAo = color.r;
  #else
  vAo = 1.0;
  #endif
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
#include <common>
${GLAZE_PARS}
${TONE}
uniform sampler2D uPaint, uCracks;
uniform float uMend, uFlash;
varying vec2 vUv; varying vec3 vN, vW; varying float vAo, vSide;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  vec3 base = texture2D(uPaint, vUv).rgb;
  vec3 k = texture2D(uCracks, vUv).rgb;
  /* 金継ぎ: ミスした回数だけ線が増える */
  float gold = smoothstep(0.35, 0.65, k.r) * step(k.g * 255.0, uMend * 30.0 + 1.0) * step(0.5, uMend) * smoothstep(0.30, 0.45, vSide) * step(0.3, 1.0 - vUv.y + 0.0001);
  base = mix(base, vec3(0.93, 0.60, 0.14), gold);
  vec3 c = glaze(base, n, v, smoothstep(0.1, 0.95, vAo), 1.0 + gold * 0.8) + gold * vec3(0.16, 0.10, 0.0);
  /* 主人公だけは、どの世界でも白磁の明るさを保ち、縁に細い光を回す */
  float edge = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  c = mix(c, base * 0.98, 0.30) + vec3(0.95, 0.98, 1.0) * edge * 0.26 * smoothstep(-0.4, 0.7, n.y);
  c = mix(c, vec3(1.0, 0.93, 0.76), uFlash);
  gl_FragColor = vec4(soften(c), 1.0);
  #include <colorspace_fragment>
}`;

export class BirdModel {
  readonly group = new THREE.Group();
  readonly bones: Record<string, THREE.Bone> = {};
  readonly rest: Record<string, THREE.Vector3> = {};
  readonly uniforms = {
    ...light,
    uPaint: { value: null as THREE.Texture | null },
    uCracks: { value: null as THREE.Texture | null },
    uMend: { value: 0 }, uFlash: { value: 0 }, uLine: { value: 0.0095 }, uSoft: { value: 0 },
  };

  /** 破片用。同じ絵付けで、骨は使わない */
  solidMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, defines: { BAKED: '' }, side: THREE.DoubleSide });
  }

  static async load(): Promise<BirdModel> {
    const m = new BirdModel();
    const paint = loadTexture('textures/tsugu.webp');
    paint.flipY = false;
    const cracks = loadTexture('textures/cracks.png', false);
    cracks.flipY = false;
    m.uniforms.uPaint.value = paint;
    m.uniforms.uCracks.value = cracks;
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/tsugu.glb`);
    let skin: THREE.SkinnedMesh | null = null;
    gltf.scene.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh;
      if ((o as THREE.Bone).isBone) { m.bones[o.name] = o as THREE.Bone; m.rest[o.name] = o.position.clone(); }
    });
    if (!skin) throw new Error('ツグの骨付きモデルが見つからない');
    const mesh = skin as THREE.SkinnedMesh;
    const opts = { vertexShader: VERT, uniforms: m.uniforms };
    mesh.material = new THREE.ShaderMaterial({ ...opts, fragmentShader: FRAG, defines: { BAKED: '' } });
    mesh.frustumCulled = false;
    const line = new THREE.SkinnedMesh(mesh.geometry, new THREE.ShaderMaterial({
      ...opts, defines: { OUTLINE: '' }, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6,
      fragmentShader: 'uniform float uSoft; void main(){ gl_FragColor = vec4(mix(vec3(0.055, 0.085, 0.20), vec3(0.23, 0.30, 0.50), uSoft), 1.0); }',
    }));
    line.bind(mesh.skeleton, mesh.bindMatrix);
    line.frustumCulled = false;
    mesh.parent!.add(line);
    m.group.add(gltf.scene);
    return m;
  }
}
