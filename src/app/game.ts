import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STEP, type Input } from '../core/physics.ts';
import { Session, type SessionEvent, type Rule } from '../core/session.ts';
import { STAGES } from '../core/stages.ts';
import { Backdrop } from '../render/backdrop.ts';
import { BirdModel } from '../render/bird.ts';
import { BirdAnimator, type Pose } from '../render/birdAnimator.ts';
import { CameraRig } from '../render/camera.ts';
import { Fx } from '../render/fx.ts';
import { light, loadTexture, texturesReady } from '../render/glaze.ts';
import { MEANING, PALETTES } from '../render/palette.ts';
import { sway } from '../render/props.ts';
import { PEDESTAL, PEDESTAL_Z, StageView } from '../render/stageView.ts';

export type Scene = 'title' | 'play' | 'clear';

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly rig = new CameraRig();
  readonly fx = new Fx();
  session!: Session;
  stage = 0;
  mode: Scene = 'title';
  paused = false;
  /** 出来事を音やUIへ伝える */
  onEvent: (e: SessionEvent, s: Session) => void = () => {};
  onFrame: (dt: number) => void = () => {};
  private scene = new THREE.Scene();
  private view: StageView | null = null;
  private back: Backdrop | null = null;
  private bird!: BirdModel;
  private anim!: BirdAnimator;
  private shards: { m: THREE.Mesh; home: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; p: THREE.Vector3; r: THREE.Euler }[] = [];
  private shardRoot = new THREE.Group();
  private shardT = -1;
  private mendT = -1;
  private prev = { x: 0, y: 0 };
  private acc = 0;
  private clock = 0;
  private clearT = 0;
  private dustT = 0;
  private want = 0;
  private flash = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = true;
    light.uGloss.value = loadTexture('textures/gloss.webp', false);
    this.scene.add(this.fx.mesh, this.shardRoot);
    this.shardRoot.visible = false;
  }

  async load(): Promise<void> {
    const [bird, broken] = await Promise.all([BirdModel.load(), new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/shards.glb`)]);
    this.bird = bird;
    this.anim = new BirdAnimator(bird);
    this.scene.add(this.anim.root, this.anim.tassel.group);
    const mat = bird.solidMaterial();
    broken.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.shards.push({ m: new THREE.Mesh(m.geometry, mat), home: m.position.clone(), v: new THREE.Vector3(), w: new THREE.Vector3(), p: new THREE.Vector3(), r: new THREE.Euler() });
    });
    for (const s of this.shards) { s.m.frustumCulled = false; this.shardRoot.add(s.m); }
  }

  start(index: number, mode: Scene = 'play', rule: Rule = 'normal'): void {
    const changed = index !== this.stage || !this.view;
    this.stage = index;
    this.mode = mode;
    const def = STAGES[index];
    if (changed) {
      this.view?.dispose(); this.back?.dispose();
      if (this.view) this.scene.remove(this.view.group);
      if (this.back) this.scene.remove(this.back.group);
      const p = PALETTES[def.world];
      light.uKeyCol.value.set(p.key); light.uSky.value.set(p.amb); light.uGround.value.set(p.ground); light.uFog.value.set(p.fog);
      const xs = def.platforms.flatMap((q) => [q.x - q.w / 2, q.x + q.w / 2]);
      this.back = new Backdrop(def.world, Math.min(...xs), Math.max(...xs), index + 3, def.sun, def.landmarks);
      this.scene.add(this.back.group);
    } else { this.view!.dispose(); this.scene.remove(this.view!.group); }
    this.session = new Session(def, true, rule);
    this.view = new StageView(this.session.def);
    this.scene.add(this.view.group);
    this.bird.uniforms.uMend.value = 0;
    this.fx.clear();
    this.shardRoot.visible = false; this.shardT = this.mendT = -1;
    this.anim.setMode('play');
    this.anim.root.visible = this.anim.tassel.group.visible = true;
    const p = this.session.player;
    this.prev = { x: p.x, y: p.y };
    this.anim.reset(p.x, p.y, 1);
    this.acc = this.clearT = 0;
    this.want = 0;
    if (mode === 'title') { this.anim.setMode('sing'); this.rig.cut(this.titleShot()); } else this.rig.snap(p.x, p.y, 1);
  }

  /** 画像がそろい、最初の1枚を描ける状態になるまで待つ */
  async ready(): Promise<void> {
    await texturesReady();
    await this.renderer.compileAsync(this.scene, this.rig.camera).catch(() => {});
    this.draw(0, 1);
  }

  private titleShot(): { x: number; y: number; height: number } {
    const p = this.session.player, wide = this.rig.camera.aspect > 1;
    return wide ? { x: p.x - 2.1, y: p.y + 1.15, height: 5.6 } : { x: p.x + 0.05, y: p.y + 1.6, height: 7.4 };
  }

  resize(w: number, h: number, ratio: number): void {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.rig.resize(w, h);
    // 小さく映るときは輪郭線を1画素分まで太らせて途切れを防ぎ、その分だけ色を薄くする
    if (!this.anim) return;
    const px = this.rig.viewHeight / (h * ratio), u = this.anim.bird.uniforms;
    u.uLine.value = THREE.MathUtils.clamp(px * 1.1, 0.0095, 0.024);
    u.uSoft.value = THREE.MathUtils.clamp((px * 1.1 - 0.0095) / 0.014, 0, 1) * 0.8;
    this.anim.tassel.line.value = Math.max(0.0055, u.uLine.value * 0.8);
  }

  /** 1ステップ進める。描画とは切り離してあるので、テストからも呼べる */
  step(input: Input): void {
    const p = this.session.player;
    this.prev.x = p.x; this.prev.y = p.y;
    if (this.mode === 'play') this.want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const events = this.session.step(this.mode === 'play' ? input : { left: false, right: false, jump: false, flip: false });
    for (const e of events) this.react(e);
  }

  frame(dt: number, take: () => Input): void {
    if (!this.paused) {
      this.acc += Math.min(dt, 0.1);
      while (this.acc >= STEP) { this.step(take()); this.acc -= STEP; }
    }
    this.draw(this.paused ? 0 : dt, this.acc / STEP);
  }

  private react(e: SessionEvent): void {
    const p = this.session.player, g = p.gravity, fx = this.fx, pal = PALETTES[this.session.def.world];
    const dust = pal.rimShade;
    if (!('index' in e) && e.type !== 'respawn') this.anim.on(e);
    switch (e.type) {
      case 'jump': fx.puff(p.x, p.y - 0.5 * g, 6, 0, g, dust, 0.8); break;
      case 'flip': case 'zoneflip': {
        fx.emit(5, { x: p.x, y: p.y + 0.15 * g, z: 1.25, s0: 1.35, s1: 2.3, aspect: 1.1, life: 0.44, color: pal.pool });
        sway.uTurn.value.set(p.x, p.y, g, 0);
        fx.puff(p.x, p.y + 0.5 * g, 5, 0, -g, dust, 0.9);
        for (let i = 0; i < 3; i++) fx.emit(4, { x: p.x + 0.5 * this.anim.facing, y: p.y - 0.2 * g, z: -0.8, vx: -this.anim.facing * (0.4 + i * 0.7), vy: -g * (2.2 - i * 0.7), drag: 1.8, s0: 0.10, s1: 0.20, life: 0.6 + i * 0.08, rot: (i - 1) * 0.25, color: i === 1 ? MEANING.gold : '#ffffff' });
        // 笛の音で、辺りの花と鐘がいっせいに揺れる
        sway.uGust.value = 1;
        this.rig.kick(-g * 6.5);
        this.rig.bump(0.022);
        if (e.type === 'zoneflip') this.session.def.zones?.forEach((z, i) => { if (z.type === 'gravity' && Math.abs(z.x - p.x) < z.w) this.view!.hitZone(i); });
        break;
      }
      case 'land': {
        const k = Math.min(1, e.speed / 20);
        fx.puff(p.x, p.y - 0.5 * g, Math.round(4 + 7 * k), 0, g, dust, 0.6 + 0.8 * k);
        this.rig.kick(-g * 3.2 * k);
        break;
      }
      case 'dash':
        fx.puff(p.x - this.anim.facing * 0.4, p.y - 0.4 * g, 9, -this.anim.facing, g, '#9fe3da', 1.7);
        for (let i = 0; i < 7; i++) fx.emit(3, { x: p.x - this.anim.facing * (0.6 + Math.random() * 1.6), y: p.y + (i / 6 - 0.5) * 1.1, z: -0.2, vx: this.anim.facing * 9, drag: 2, s0: 0.05, s1: 0.02, aspect: 24, life: 0.26 + Math.random() * 0.12, rot: this.anim.facing > 0 ? 0 : Math.PI, color: i % 2 ? '#ffffff' : '#bfeee8' });
        this.rig.bump(-0.05);
        this.session.def.zones?.forEach((z, i) => { if (z.type === 'dash' && Math.abs(z.x - p.x) < z.w) this.view!.hitZone(i); });
        break;
      case 'die': this.shatter(); break;
      case 'respawn': this.revive(); break;
      case 'checkpoint': {
        this.view!.lightBell(e.index);
        const [x, y] = this.view!.bellPosition(e.index);
        fx.ring(x, y, MEANING.gold, 1.9, 0.6, -0.4);
        break;
      }
      case 'shard': {
        const s = this.session.def.shards[e.index];
        this.view!.setShard(e.index, true);
        fx.ring(s.x, s.y, MEANING.gold, 1.6, 0.45, 0.2);
        fx.chips(s.x, s.y, 9, [MEANING.gold, '#fff6df'], 4.5, 9 * g);
        break;
      }
      case 'goal':
        this.mode = 'clear'; this.clearT = 0;
        this.view!.openGate();
        fx.ring(this.view!.gatePosition.x, this.view!.gatePosition.y, MEANING.gold, 5, 0.9, -0.5);
        fx.chips(p.x, p.y, 22, [MEANING.gold, '#ffffff', pal.petal2], 7, 7 * g);
        break;
    }
    this.onEvent(e, this.session);
  }

  private shatter(): void {
    const p = this.session.player, g = p.gravity;
    this.anim.root.visible = this.anim.tassel.group.visible = false;
    this.shardRoot.visible = true;
    this.shardT = 0; this.mendT = -1;
    const face = this.anim.facing;
    for (const s of this.shards) {
      s.p.set(p.x + s.home.x * face, p.y + s.home.y * g, s.home.z);
      const out = new THREE.Vector3(s.home.x * face, s.home.y * g, s.home.z).normalize();
      s.v.set(out.x * (3 + Math.random() * 4) - p.vx * 0.12, out.y * (3 + Math.random() * 4) + g * 3.4, out.z * 3 + 0.8);
      s.w.set((Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 22);
      s.r.set(0, face * g === 1 ? 0 : Math.PI, g === 1 ? 0 : Math.PI, 'ZYX');
    }
    this.fx.chips(p.x, p.y, 14, ['#f7f9f8', '#23479f', '#ffffff'], 7, 20 * g);
    this.fx.ring(p.x, p.y, '#ffffff', 2.0, 0.28);
    this.rig.hit(0.22);
  }

  private revive(): void {
    const s = this.session.spawnPoint();
    this.prev = { x: s.x, y: s.y };
    this.anim.reset(s.x, s.y, s.g);
    this.session.shards.forEach((v, i) => this.view!.setShard(i, v));
    // 遠くの初めまで戻るときは、画面を流さずに切り替える
    if (this.session.rule === 'bare') this.rig.snap(s.x, s.y, s.g);
    this.mendT = 0;
    this.shardT = -1;
    this.bird.uniforms.uMend.value = Math.min(8, this.session.misses);
    // 散った欠片が集まり、金で継がれて元の姿に戻る。操作はもうできる
    for (const q of this.shards) { q.v.set((Math.random() - 0.5) * 5, (Math.random() - 0.2) * 4 * s.g, (Math.random() - 0.5) * 2); }
    this.fx.ring(s.x, s.y, MEANING.gold, 1.5, 0.45);
  }

  private moveShards(dt: number, x: number, y: number): void {
    const g = this.session.player.gravity;
    if (this.shardT >= 0) {
      this.shardT += dt;
      for (const s of this.shards) {
        s.v.y -= 26 * g * dt;
        s.p.addScaledVector(s.v, dt);
        s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
        s.m.position.copy(s.p); s.m.rotation.copy(s.r);
        s.m.scale.setScalar(1 - THREE.MathUtils.smoothstep(this.shardT, 0.34, 0.5));
      }
    } else if (this.mendT >= 0) {
      this.mendT += dt / 0.30;
      const k = Math.min(1, this.mendT), e = 1 - Math.pow(1 - k, 3), face = this.anim.facing;
      for (const s of this.shards) {
        s.m.position.set(x + s.home.x * face + s.v.x * (1 - e) * 0.5, y + s.home.y * g + s.v.y * (1 - e) * 0.5, s.home.z + s.v.z * (1 - e));
        s.m.rotation.set(s.w.x * (1 - e) * 0.2, (face * g === 1 ? 0 : Math.PI) + s.w.y * (1 - e) * 0.2, (g === 1 ? 0 : Math.PI) + s.w.z * (1 - e) * 0.2, 'ZYX');
        s.m.scale.setScalar(0.4 + 0.6 * e);
      }
      this.anim.root.visible = this.anim.tassel.group.visible = k > 0.62;
      this.shardRoot.visible = k <= 0.62;
      if (k > 0.62 && this.flash === 0) this.flash = 1;
      if (k >= 1) this.mendT = -1;
    }
  }

  draw(dt: number, alpha: number): void {
    const s = this.session, p = s.player, view = this.view!;
    this.clock += dt;
    light.uTime.value = this.clock;
    const x = this.prev.x + (p.x - this.prev.x) * alpha, y = this.prev.y + (p.y - this.prev.y) * alpha;
    const pose: Pose = { x, y, vx: p.vx, vy: p.vy, gravity: p.gravity, grounded: p.grounded, canFlip: p.canFlip, dash: p.dashBoost, want: this.want };
    if (this.mode === 'clear') {
      // 判定に触れたあとは、見た目だけ門の真ん中まで歩かせてから喜ばせる
      this.clearT += dt;
      const goal = s.def.goal, g = p.gravity, k = Math.min(1, this.clearT / 0.42), e = k * (2 - k);
      pose.x = x + (goal.x - x) * e;
      pose.y = y + ((g === 1 ? goal.y - goal.height / 2 : goal.y + goal.height / 2) + (0.5 + PEDESTAL) * g - y) * k * k;
      pose.vx = k < 1 ? 8 * Math.sign(goal.x - x) * (1 - k * 0.6) : 0; pose.vy = 0; pose.grounded = true; pose.want = k < 1 ? Math.sign(goal.x - x) : 0; pose.dash = 0;
      pose.z = PEDESTAL_Z * k;
      if (k >= 1) this.anim.setMode('cheer');
    }
    if (s.state !== 'dead') this.anim.update(dt, pose);
    this.moveShards(dt, x, y);
    this.flash = this.flash > 0.02 ? this.flash * Math.exp(-dt * 9) : 0;
    this.bird.uniforms.uFlash.value = this.flash * 0.85;

    if (this.mode === 'play' && s.state === 'play' && dt > 0) {
      this.dustT -= dt;
      if (this.dustT < 0) {
        const speed = Math.abs(p.vx);
        if (Math.abs(p.dashBoost) > 4) { this.fx.emit(3, { x: x - Math.sign(p.vx) * 0.7, y: y + (Math.random() - 0.5) * 0.9, z: -0.2, vx: p.vx * 0.4, s0: 0.045, s1: 0.03, aspect: 22, life: 0.24, rot: p.vx > 0 ? 0 : Math.PI, color: '#dffaf6' }); this.dustT = 0.022; }
        else if (p.grounded && speed > 6) { this.fx.puff(x - 0.25 * Math.sign(p.vx), y - 0.48 * p.gravity, 1, -Math.sign(p.vx), p.gravity, PALETTES[s.def.world].rim, 0.55); this.dustT = 0.10; }
        else if (!p.grounded && Math.abs(p.vy) > 14) { this.fx.emit(3, { x: x + (Math.random() - 0.5) * 0.8, y: y - Math.sign(p.vy) * 0.6, z: -0.2, s0: 0.022, s1: 0.015, aspect: 26, life: 0.22, rot: p.vy > 0 ? Math.PI / 2 : -Math.PI / 2, color: '#ffffff' }); this.dustT = 0.05; }
      }
    }
    if (this.mode === 'title') this.rig.frame(dt, this.titleShot());
    else if (this.mode === 'clear') {
      // 結果の陶板が出る場所(横は右、縦は下)を空けて、主人公と門を収める
      const a = this.rig.camera.aspect, wide = a > 1, h = wide ? 8.2 : 15.5;
      this.rig.frame(dt, { x: s.def.goal.x + (wide ? h * a * 0.17 : 0), y: s.def.goal.y + (wide ? 0.5 * p.gravity : -3.6 + (p.gravity === 1 ? 0 : -1.5)), height: h }, 2.6);
    }
    else if (s.state === 'play') {
      this.rig.floor = this.rig.wide ? s.level.platforms.reduce((m, q) => { const t = q.y + q.h / 2; return q.x + q.w / 2 > x && q.x - q.w / 2 < x + 20 && t < y && t > -7 ? Math.min(m, t) : m; }, Infinity) : Infinity;
      this.rig.follow(dt, { x, y, vx: p.vx, g: p.gravity, facing: this.anim.facing });
    }
    else this.rig.follow(dt, { x, y: THREE.MathUtils.clamp(y, -7, 7), vx: 0, g: p.gravity, facing: this.anim.facing });

    view.update(dt, this.clock, s.level, alpha, STEP, { x, y, vx: p.vx, gravity: p.gravity, visible: s.state === 'play' }, this.rig.camera.position);
    this.back!.update(dt, this.rig.camera, p.gravity === -1);
    this.fx.bird.set(x, y);
    this.fx.update(dt);
    this.onFrame(dt);
    this.renderer.render(this.scene, this.rig.camera);
  }
}
