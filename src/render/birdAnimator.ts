import * as THREE from 'three';
import type { PlayerSim, SimEvent } from '../core/physics.ts';
import type { BirdModel } from './bird.ts';
import { Tassel } from './tassel.ts';

/** 行き過ぎて戻る、ばね付きの値。姿勢はすべてこれを通すので、状態が変わっても飛ばない */
class Spring {
  v = 0; x: number; f: number; z: number;
  constructor(x: number, f: number, z: number) { this.x = x; this.f = f; this.z = z; }
  to(target: number, dt: number): number {
    const w = this.f * Math.PI * 2;
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.z * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x: number): void { this.x = x; this.v = 0; }
}

const POSE = {
  pitch: [0, 5.5, 0.75], neck: [0, 6, 0.7], headPitch: [0, 7, 0.7], headYaw: [0, 9, 0.9], headRoll: [0, 7, 0.8],
  open: [0, 6.5, 0.7], lift: [0, 9, 0.75], fan: [0, 6, 0.7], tailPitch: [0, 4.5, 0.45], tailFan: [0, 5, 0.55],
  crest: [0, 4.2, 0.38], jaw: [0, 11, 0.9], eye: [1, 14, 1], stretch: [0, 6.2, 0.42], bob: [0, 16, 1],
  lx: [0, 20, 1], ly: [0, 20, 1], rx: [0, 20, 1], ry: [0, 20, 1], footPitch: [0, 10, 0.9], lp: [0, 18, 1], rp: [0, 18, 1], spread: [0, 9, 0.75], reach: [0, 8, 0.7], happy: [0, 14, 1],
} as const;
type Key = keyof typeof POSE;

export type Mode = 'play' | 'cheer' | 'sing' | 'hidden';

const GROUND = -0.5;
const YAW = 0.50;
const HIP = new THREE.Vector2(-0.02, -0.235);
const A1 = Math.atan2(-0.11, -0.045), L1 = Math.hypot(0.045, 0.11);
const A2 = Math.atan2(-0.125, 0.055), L2 = Math.hypot(0.055, 0.125);

export interface Pose {
  x: number; y: number; vx: number; vy: number; gravity: 1 | -1; grounded: boolean; canFlip: boolean; dash: number;
  /** 左右の入力。-1, 0, 1 */
  want: number;
  /** 奥行き。門の台座に上がるときだけ使う */
  z?: number;
}

export function poseOf(p: PlayerSim, want: number): Pose {
  return { x: p.x, y: p.y, vx: p.vx, vy: p.vy, gravity: p.gravity, grounded: p.grounded, canFlip: p.canFlip, dash: p.dashBoost, want };
}

export class BirdAnimator {
  readonly root = new THREE.Group();
  readonly tassel = new Tassel();
  mode: Mode = 'play';
  facing: 1 | -1 = 1;
  private s = {} as Record<Key, Spring>;
  readonly bird: BirdModel;
  private roll = new Spring(0, 2.7, 0.50);
  private rollTo = 0;
  private yaw = new Spring(-YAW, 8, 0.9);
  private stride = 0;
  private t = 0;
  private modeT = 0;
  private air = 0;
  private still = 0;
  private look = { yaw: 0, pitch: 0, roll: 0, next: 1 };
  private blink = { next: 2, t: 1 };
  private act = { kind: '', t: 0, next: 5 };
  private flipT = 9;
  private hold = 0;
  private landT = 9;
  private jumpT = 9;
  private gravity: 1 | -1 = 1;
  private r = 1;
  private anchor = new THREE.Vector3();

  constructor(bird: BirdModel) {
    this.bird = bird;
    for (const k of Object.keys(POSE) as Key[]) this.s[k] = new Spring(...(POSE[k] as unknown as [number, number, number]));
    this.root.add(bird.group);
  }

  private rand(): number { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; }

  setMode(m: Mode): void { if (m !== this.mode) { this.mode = m; this.modeT = 0; } }

  /** その場へ置き直す(開始と復帰) */
  reset(x: number, y: number, gravity: 1 | -1, facing: 1 | -1 = 1): void {
    for (const k of Object.keys(POSE) as Key[]) this.s[k].set(POSE[k][0]);
    this.gravity = gravity;
    this.facing = facing;
    this.rollTo = gravity === 1 ? 0 : Math.PI;
    this.roll.set(this.rollTo);
    this.yaw.set(this.yawTarget());
    this.flipT = this.landT = this.jumpT = 9;
    this.air = this.hold = 0;
    this.root.position.set(x, y, 0);
    this.bird.group.rotation.set(0, this.yaw.x, this.roll.x, 'ZYX');
    this.root.updateMatrixWorld(true);
    this.anchor.set(x - 0.05 * facing, y + 0.16 * gravity, 0);
    this.tassel.reset(this.anchor, gravity, facing);
  }

  /** 体を横回転させて天地を返すと左右も返るので、体から見た向きは重力との積になる */
  private yawTarget(): number { const y = this.mode === 'cheer' ? 1.12 : YAW; return this.facing * this.gravity === 1 ? -y : -(Math.PI - y); }

  on(e: SimEvent): void {
    const s = this.s;
    if (e.type === 'jump') { s.stretch.v += 5.2; this.jumpT = 0; s.crest.v -= 9; s.lift.x = Math.max(s.lift.x, 0.7); s.tailPitch.v -= 6; }
    if (e.type === 'flip' || e.type === 'zoneflip') {
      this.flipT = 0;
      this.rollTo -= Math.PI * this.facing;
      // 操作は待たせず、絵だけ最初の2コマで縮めて「ため」を見せる
      s.stretch.x = -0.20; s.stretch.v = -1.5; this.hold = 0.034; s.jaw.x = 1; s.crest.v += 16; s.tailFan.v += 12;
    }
    if (e.type === 'land') {
      const k = Math.min(1, e.speed / 20);
      s.stretch.v -= 4.5 + 9.5 * k; this.landT = 0; s.crest.v += 12 * k; s.tailPitch.v += 8 * k; s.lift.v += 9 * k;
    }
    if (e.type === 'dash') { s.stretch.x = -0.24; s.stretch.v = 0; s.pitch.x = -0.40; s.crest.x = 0.8; s.open.x = 0.7; s.lift.x = -0.05; s.reach.x = 0.4; }
    if (e.type === 'bonk') s.stretch.v -= 4;
  }

  update(dt: number, p: Pose): void {
    if (dt <= 0) return;
    const { s } = this;
    this.t += dt; this.modeT += dt; this.flipT += dt; this.landT += dt; this.jumpT += dt;
    this.gravity = p.gravity;
    // 駆ける勢いが残る間は、飛んでいく向きを見る
    if (Math.abs(p.dash) > 9) this.facing = Math.sign(p.dash) as 1 | -1;
    else if (p.want !== 0) this.facing = p.want as 1 | -1;
    const up = p.vy * p.gravity;
    const speed = Math.abs(p.vx);
    const run = p.grounded ? Math.min(1, speed / 8) : 0;
    const dash = Math.min(1, Math.abs(p.dash) / 14);
    this.air = p.grounded ? 0 : this.air + dt;
    // 接地が1コマ途切れるだけでは、空中の姿勢に移らない
    const air = this.air > 0.035 ? 1 : 0;
    this.still = p.grounded && speed < 0.1 && this.mode === 'play' ? this.still + dt : 0;

    // ---- 目標の姿勢 ----
    const o: Record<Key, number> = {
      pitch: 0, neck: 0, headPitch: 0, headYaw: 0, headRoll: 0, open: 0, lift: 0, fan: 0, tailPitch: 0, tailFan: 0.12,
      crest: 0, jaw: 0, eye: 1, stretch: 0, bob: 0, lx: 0, ly: 0, rx: 0, ry: 0, footPitch: 0, lp: 0, rp: 0, spread: 0, reach: 0, happy: 0,
    };
    const foot = (ph: number): [number, number] => {
      // 接地側はまっすぐ後ろへ、戻す側は弧を描いて前へ
      const c = Math.cos(ph), k = Math.max(0, (Math.sin(ph) + 0.35) / 1.35);
      return [0.03 + 0.27 * c, 0.17 * k];
    };
    if (!air) {
      if (run > 0.05) {
        this.stride += speed * dt * (Math.PI * 2 / 2.15);
        const ph = this.stride;
        const [lx, ly] = foot(ph), [rx, ry] = foot(ph + Math.PI);
        o.lx = lx * run; o.ly = ly * run; o.rx = rx * run; o.ry = ry * run;
        // 片足が着くたびに沈み、蹴って浮く。両足が離れる瞬間がいちばん高い
        const wave = (lag: number): number => Math.cos(ph * 2 - lag);
        o.bob = (0.040 + 0.068 * wave(0)) * run;
        o.stretch = 0.105 * wave(-0.5) * run;
        o.pitch = (-0.36 - 0.09 * wave(0.4)) * run;
        // 頭、とさか、尾、翼は、体より少しずつ遅れて付いてくる
        o.neck = 0.15 + 0.10 * wave(1.3); o.headPitch = 0.17 + 0.13 * wave(1.7);
        o.crest = 0.36 + 0.26 * wave(2.2);
        o.open = 0.62 + 0.10 * wave(1); o.lift = 0.22 + 0.50 * wave(1.5); o.fan = 0.45;
        o.tailPitch = 0.10 + 0.20 * wave(2.0); o.tailFan = 0.22;
        // 着くときは爪先が上がり、蹴った後は垂れる
        const toe = (q: number): number => 0.42 * Math.cos(q) - 0.55 * Math.max(0, Math.sin(q - 0.9));
        o.lp = toe(ph) * run; o.rp = toe(ph + Math.PI) * run;
      } else {
        const br = Math.sin(this.t * 2.3);
        o.stretch = 0.012 * br; o.open = 0.40 + 0.03 * br; o.lift = 0.10 + 0.03 * br; o.fan = 0.42; o.neck = 0.02 * br; o.crest = 0.03 * br;
        this.idle(dt, o);
      }
    } else {
      const rise = THREE.MathUtils.smoothstep(up, -4, 7), fall = 1 - rise;
      const flap = Math.sin(this.t * 32);
      o.pitch = 0.66 * rise - 0.20 * fall;
      o.neck = 0.06 * rise - 0.10 * fall; o.headPitch = -0.22 * rise - 0.02 * fall;
      o.stretch = 0.17 * rise + 0.03 * fall;
      // 上りは翼を畳んで矢のように。落ちるときは両翼を広げて空気を受ける
      o.open = 0.30 * rise + 1.0 * fall; o.spread = 0.10 * fall; o.reach = 0.55 * fall;
      o.lift = (this.jumpT < 0.10 ? 1.25 : -0.42) * rise + (0.92 + 0.62 * flap) * fall;
      o.fan = 0.35 * rise + 0.75 * fall;
      o.lx = -0.20 * rise + 0.14 * fall; o.ly = 0.045 * rise + 0.05 * fall;
      o.rx = -0.27 * rise - 0.09 * fall; o.ry = 0.085 * rise + 0.07 * fall;
      o.footPitch = -0.75 * rise + 0.30 * fall;
      o.tailPitch = -0.30 * rise + 0.34 * fall; o.tailFan = 0.15 * rise + 0.60 * fall;
      o.crest = 0.36 * rise - 0.55 * fall; o.eye = 1 + 0.10 * fall;
    }
    if (dash > 0.12) {
      const k = dash;
      // 前へ倒れ、横に長く伸びる。翼は後ろへ流す
      o.pitch += (-0.40 - o.pitch) * k; o.headPitch += (0.26 - o.headPitch) * k; o.neck += (0.10 - o.neck) * k;
      o.open += (0.62 - o.open) * k; o.lift += (0.02 - o.lift) * k; o.fan += (0.12 - o.fan) * k; o.reach += (0.42 - o.reach) * k; o.spread *= 1 - k;
      o.crest += (0.70 - o.crest) * k; o.tailPitch += (0.05 - o.tailPitch) * k; o.tailFan *= 1 - k; o.eye -= 0.25 * k; o.stretch += (-0.17 - o.stretch) * k;
      if (air) { o.lx += (-0.18 - o.lx) * k; o.rx += (-0.20 - o.rx) * k; o.ly += (0.13 - o.ly) * k; o.ry += (0.10 - o.ry) * k; }
    }
    if (this.flipT >= 0.24 && this.flipT < 0.52 && !p.grounded) {
      // 返りきったら、体より遅れて翼と尾をぱっと開き、行き過ぎた分を戻す
      const k = 1 - THREE.MathUtils.smoothstep(this.flipT, 0.36, 0.52);
      const m = (key: Key, v: number): void => { o[key] += (v - o[key]) * k; };
      m('reach', 0.62); m('lift', 1.15); m('open', 1); m('fan', 1); m('tailFan', 1.1); m('stretch', 0.13); m('pitch', -0.10); m('crest', -0.8);
    }
    if (this.flipT < 0.30) {
      // 笛を吹いて体を丸め、翼を開いて返る
      const k = 1 - THREE.MathUtils.smoothstep(this.flipT, 0.16, 0.30);
      const m = (key: Key, v: number): void => { o[key] += (v - o[key]) * k; };
      // 翼は回り始めてから遅れて開く
      const w = THREE.MathUtils.smoothstep(this.flipT, 0.05, 0.17);
      m('pitch', 0.05); m('neck', 0.24); m('headPitch', 0.24); m('open', 0.22 + 0.78 * w); m('lift', 0.10 + 0.65 * w); m('fan', 0.25 + 0.65 * w); m('spread', 0); m('tailFan', 0.95);
      m('lx', 0.05); m('ly', 0.13); m('rx', 0.0); m('ry', 0.13); m('jaw', 0.9); m('footPitch', -0.4); m('stretch', -0.05);
    }
    if (p.grounded && this.landT < 0.17) {
      // 沈み込み、翼を横へ張って釣り合いを取る
      o.lift = 0.42; o.open = 1; o.spread = 0.2; o.reach = 0.45 * (1 - run * 0.6); o.fan = 0.7; o.tailFan += 0.5; o.headPitch -= 0.16; o.stretch -= 0.12;
    }
    if (this.mode === 'cheer' || this.mode === 'sing') this.perform(o);
    this.blinking(dt, o);

    // ---- ばねを通して骨へ ----
    const v = {} as Record<Key, number>;
    for (const k of Object.keys(POSE) as Key[]) v[k] = s[k].to(o[k], dt);
    if (this.hold > 0) { this.hold -= dt; if (this.hold <= 0) { this.roll.v = -this.facing * 7; s.stretch.v += 4.5; } } else { this.roll.to(this.rollTo, dt); this.yaw.to(this.yawTarget(), dt); }
    this.apply(p, v, dt);
  }

  private idle(dt: number, o: Record<Key, number>): void {
    const L = this.look;
    L.next -= dt;
    if (L.next < 0) {
      // 鳥の首は、すっと動いてぴたりと止まる
      L.yaw = (this.rand() - 0.45) * 1.1; L.pitch = (this.rand() - 0.4) * 0.32; L.roll = this.rand() < 0.3 ? (this.rand() - 0.5) * 0.7 : 0;
      L.next = 0.5 + this.rand() * 1.5;
    }
    o.headYaw = Math.max(-0.22, L.yaw); o.headPitch += L.pitch; o.headRoll = L.roll;
    const a = this.act;
    if (this.still < 1.2) { a.kind = ''; a.next = 2.4; return; }
    if (!a.kind) {
      a.next -= dt;
      if (a.next < 0) { a.kind = ['preen', 'shake', 'hum'][Math.floor(this.rand() * 3)]; a.t = 0; }
      return;
    }
    a.t += dt;
    if (a.kind === 'preen') {
      const n = Math.sin(a.t * 26) * 0.09;
      o.headYaw = 1.9; o.headPitch = -0.50 + n; o.neck = -0.20 + n * 0.5; o.open = 0.55; o.lift = 0.30; o.fan = 0.5; o.eye = 0.35;
      if (a.t > 1.5) this.endAct();
    } else if (a.kind === 'shake') {
      const n = Math.sin(a.t * 46) * (1 - a.t / 0.7);
      o.headRoll = n * 0.45; o.open = 0.45; o.lift = 0.25 + n * 0.3; o.tailFan = 0.8; o.stretch = 0.05; o.crest = n * 0.5; o.eye = 0.3;
      if (a.t > 0.7) this.endAct();
    } else {
      const n = Math.sin(a.t * 6.5);
      o.jaw = 0.35 + 0.35 * n; o.headPitch = 0.22; o.headRoll = 0.16 * Math.sin(a.t * 3.2); o.happy = 1; o.bob = 0.012 * n;
      if (a.t > 1.9) this.endAct();
    }
  }

  private endAct(): void { this.act.kind = ''; this.act.next = 2.5 + this.rand() * 4; }

  private perform(o: Record<Key, number>): void {
    const t = this.modeT;
    o.happy = 1; o.eye = 1;
    const n = Math.sin(t * 9.4);
    o.open = 0.9; o.lift = 0.95 + 0.45 * n; o.fan = 0.9; o.tailFan = 0.8; o.crest = -0.25 + 0.2 * n;
    o.neck = 0.18; o.headPitch = 0.26 + 0.06 * n; o.jaw = 0.55 + 0.45 * n; o.headRoll = 0.20 * Math.sin(t * 4.7);
    if (this.mode === 'cheer') {
      // こちらを向き、翼を大きく広げて跳ねる
      o.spread = 1; o.reach = 0.2; o.headYaw = 0.80; o.open = 1; o.lift = n; o.headPitch = 0.12 + 0.06 * n; o.headRoll = 0.16 * Math.sin(t * 4.7);
      const h = Math.abs(Math.sin(t * 4.7));
      o.bob = 0.30 * h; o.ly = 0.30 * h; o.ry = 0.30 * h; o.lx = 0.01; o.rx = -0.02;
      o.stretch = 0.16 * h - 0.09; o.footPitch = -0.5 * h;
    }
  }

  private blinking(dt: number, o: Record<Key, number>): void {
    const b = this.blink;
    b.next -= dt; b.t += dt;
    if (b.next < 0) { b.next = 1.6 + this.rand() * 3; b.t = 0; }
    if (b.t < 0.09) o.eye = 0.06;
  }

  private apply(p: Pose, v: Record<Key, number>, dt: number): void {
    const b = this.bird.bones, rest = this.bird.rest;
    const g = this.bird.group;
    // 伸び縮みは体積を保ち、接地中は足元を軸にする
    const k = THREE.MathUtils.clamp(1 + v.stretch, 0.62, 1.38), w = 1 / Math.sqrt(k);
    const pivot = p.grounded ? GROUND * (1 - k) * p.gravity : 0;
    this.root.position.set(p.x, p.y + pivot, p.z ?? 0);
    g.rotation.set(0, this.yaw.x, this.roll.x, 'ZYX');
    g.scale.set(w, k, w);

    b.root.position.set(rest.root.x, rest.root.y + v.bob, rest.root.z);
    b.body.rotation.z = v.pitch;
    b.neck.rotation.z = v.neck - v.pitch * 0.45;
    b.head.rotation.set(v.headRoll, v.headYaw, v.headPitch - v.pitch * 0.45, 'YZX');
    b.jaw.rotation.z = -Math.max(0, v.jaw) * 0.46;
    const open = Math.max(0.02, v.eye) * (1 - THREE.MathUtils.clamp(v.happy, 0, 1));
    const happy = THREE.MathUtils.clamp(v.happy, 0.001, 1);
    for (const [tag, sgn] of [['L', 1], ['R', -1]] as const) {
      if (happy > 0.55) b[`eye${tag}`].scale.setScalar(0.001);
      else b[`eye${tag}`].scale.set(open > 0.5 ? 1 : 0.7 + open * 0.6, Math.max(0.02, open), 1);
      b[`happy${tag}`].scale.setScalar(happy > 0.55 ? happy : 0.001);
      // 横から見て翼の形が読めるよう、画面の面に沿って振り上げ、体から離すぶんだけ外へ倒す
      const wo = Math.max(0, v.open);
      const sp = THREE.MathUtils.clamp(v.spread, 0, 1.2), mix = THREE.MathUtils.lerp;
      b[`wing${tag}`].rotation.set(
        sgn * mix(wo * 0.42, -(0.45 + 0.45 * v.lift), sp), sgn * mix(wo * 0.50, 1.45, sp),
        mix(-v.lift * (sgn > 0 ? 1.35 : 1.0) * Math.min(1, wo * 1.8), 0, sp), 'XYZ');
      b[`wing${tag}`].scale.setScalar(1 + THREE.MathUtils.clamp(v.reach, 0, 0.7));
      for (let i = 0; i < 3; i++) b[`wing${tag}${i}`].rotation.z = Math.max(0, v.fan) * (0.10 + i * 0.40) - 0.10 * Math.max(0, v.fan);
    }
    b.tail.rotation.z = v.tailPitch;
    for (let i = 0; i < 3; i++) {
      b[`tail${i}`].rotation.z = (i - 1) * (v.tailFan - 0.12) * 0.42 + v.tailPitch * 0.35;
      b[`crest${i}`].rotation.z = v.crest * (0.75 + i * 0.22);
    }
    this.leg('L', v.lx, v.ly - v.bob, v.footPitch + v.lp);
    this.leg('R', v.rx, v.ry - v.bob, v.footPitch + v.rp);

    this.root.updateMatrixWorld(true);
    // 紐は首輪の後ろの結び目から出す。骨に付いて動く
    const f = this.facing;
    const ang = this.roll.x;
    const c = Math.cos(ang), sn = Math.sin(ang);
    b.neck.localToWorld(this.anchor.set(-0.217, 0.126, 0));
    const at = (x: number, y: number, r: number): [number, number, number] =>
      [this.root.position.x + x * c - y * sn, this.root.position.y + x * sn + y * c, r];
    const m = f * p.gravity;
    this.tassel.update(dt, this.anchor, p.gravity, f, p.canFlip, [at(-0.06 * m, -0.04 * k, 0.315), at(-0.34 * m, 0.06, 0.13)], THREE.MathUtils.lerp(0, this.anchor.z - 0.05, THREE.MathUtils.smoothstep(Math.abs(Math.sin(this.yaw.x)), 0.62, 0.86)));
  }

  private leg(tag: 'L' | 'R', fx: number, fy: number, pitch: number): void {
    const b = this.bird.bones;
    const tx = -0.01 + fx - HIP.x, ty = -0.470 + fy - HIP.y;
    // 大股のときは脚を少し伸ばす。漫画の誇張で、足が地面から離れて滑るのを防ぐ
    const raw = Math.hypot(tx, ty), sc = THREE.MathUtils.clamp(raw / ((L1 + L2) * 0.98), 1, 1.5), l1 = L1 * sc, l2 = L2 * sc;
    const d = THREE.MathUtils.clamp(raw, 0.07, (l1 + l2) * 0.995);
    const base = Math.atan2(ty, tx);
    const a = Math.acos(THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const t1 = base - a;
    const kx = Math.cos(t1) * l1, ky = Math.sin(t1) * l1;
    const ex = Math.cos(base) * d, ey = Math.sin(base) * d;
    const t2 = Math.atan2(ey - ky, ex - kx);
    const r1 = t1 - A1, r2 = t2 - A2 - r1;
    b[`thigh${tag}`].scale.setScalar(sc);
    b[`foot${tag}`].scale.setScalar(1 / sc);
    b[`thigh${tag}`].rotation.z = r1;
    b[`shin${tag}`].rotation.z = r2;
    b[`foot${tag}`].rotation.z = pitch - r1 - r2;
  }
}
