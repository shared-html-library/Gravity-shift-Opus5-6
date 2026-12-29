// 元の src/game/Player.js と Level.js の物理を、描画から切り離して移植したもの。
// 計算の式と順序は軌道を決めるので変えない。変えたら tests/parity.test.ts が落ちる。

export const STEP = 1 / 60;
export const MOVE_SPEED = 8;
export const JUMP_FORCE = 15;
export const GRAVITY = 40;
export const MAX_FALL = 20;
export const HALF = 0.5;
export const OUT_Y = 15;
const DASH_DECAY = 0.95;
const MARGIN = 0.001;
const ZONE_EXPAND = 0.2;

/** 補助が働く長さ(ステップ数) */
export const ASSIST = { coyote: 6, buffer: 6 };

export interface MoveDef { dx: number; dy: number; speed: number; phase?: number }
export interface PlatformDef { x: number; y: number; w: number; h: number; move?: MoveDef; look?: string }
export interface HazardDef { x: number; y: number; w: number; h: number; interval?: number; offset?: number; look?: string }
export interface ZoneDef { x: number; y: number; w: number; h: number; type: 'dash' | 'gravity'; forceX?: number }
export interface GoalDef { x: number; y: number; width: number; height: number }
export interface LevelDef {
  start: { x: number; y: number };
  goal: GoalDef;
  platforms: PlatformDef[];
  hazards?: HazardDef[];
  zones?: ZoneDef[];
}

export interface Box { left: number; right: number; top: number; bottom: number }
export interface Platform extends Box {
  x: number; y: number; w: number; h: number; vx: number; vy: number;
  move: (MoveDef & { startX: number; startY: number; timer: number }) | null;
}
export interface Hazard extends Box {
  x: number; y: number; w: number; h: number; active: boolean;
  laser: { interval: number; timer: number } | null;
}
export interface Zone extends Box { x: number; y: number; w: number; h: number; type: 'dash' | 'gravity'; forceX: number }

export interface Input { left: boolean; right: boolean; jump: boolean; flip: boolean }

export type SimEvent =
  | { type: 'jump' | 'flip' | 'zoneflip' | 'dash' | 'goal' | 'leave' | 'bonk' }
  | { type: 'land'; speed: number }
  | { type: 'die'; cause: 'hazard' | 'laser' | 'fall' };

const box = (x: number, y: number, w: number, h: number): Box =>
  ({ left: x - w / 2, right: x + w / 2, top: y + h / 2, bottom: y - h / 2 });

export class LevelSim {
  platforms: Platform[];
  hazards: Hazard[];
  zones: Zone[];
  goal: Box;
  time = 0;

  constructor(def: LevelDef) {
    this.platforms = def.platforms.map((p) => ({
      x: p.x, y: p.y, w: p.w, h: p.h, ...box(p.x, p.y, p.w, p.h), vx: 0, vy: 0,
      move: p.move ? { ...p.move, startX: p.x, startY: p.y, timer: p.move.phase ?? 0 } : null,
    }));
    this.hazards = (def.hazards ?? []).map((h) => {
      const base = { x: h.x, y: h.y, w: h.w, h: h.h, ...box(h.x, h.y, h.w, h.h) };
      if (!h.interval) return { ...base, laser: null, active: true };
      const timer = (h.offset || 0) % h.interval;
      return { ...base, laser: { interval: h.interval, timer }, active: timer < h.interval / 2 };
    });
    this.zones = (def.zones ?? []).map((z) =>
      ({ x: z.x, y: z.y, w: z.w, h: z.h, ...box(z.x, z.y, z.w, z.h), type: z.type, forceX: z.forceX ?? 0 }));
    const g = def.goal;
    this.goal = box(g.x, g.y, g.width, g.height);
  }

  step(dt: number): void {
    this.time += dt;
    for (const p of this.platforms) {
      if (!p.move) continue;
      p.move.timer += dt * p.move.speed;
      const phase = Math.sin(p.move.timer);
      const nx = p.move.startX + p.move.dx * phase;
      const ny = p.move.startY + p.move.dy * phase;
      p.vx = (nx - p.x) / dt;
      p.vy = (ny - p.y) / dt;
      p.x = nx;
      p.y = ny;
      p.left = p.x - p.w / 2;
      p.right = p.x + p.w / 2;
      p.top = p.y + p.h / 2;
      p.bottom = p.y - p.h / 2;
    }
    for (const h of this.hazards) {
      if (!h.laser) continue;
      h.laser.timer += dt;
      if (h.laser.timer >= h.laser.interval) {
        h.laser.timer -= h.laser.interval;
        h.active = !h.active;
      }
    }
  }
}

export class PlayerSim {
  x = 0; y = 0; vx = 0; vy = 0;
  /** 1: 下へ落ちる / -1: 上へ落ちる */
  gravity: 1 | -1 = 1;
  grounded = false;
  canFlip = true;
  dead = false;
  goal = false;
  dashBoost = 0;
  /** 先行入力と猶予を使うか。軌道一致テストでは両方の設定を確かめる */
  assist: boolean;
  /** 動く足場に押されたとき、突き抜けずに押し出されるか。false なら元の実装どおり */
  solid: boolean;
  /** このステップで、動く足場に押し出された */
  pushed = false;
  /** 壁との間に挟んできた足場。離れるまですり抜ける */
  private through: Platform | null = null;
  events: SimEvent[] = [];
  platform: Platform | null = null;
  private activeZone: number | null = null;
  private inDash = false;
  private coyote = 0;
  private jumpBuffer = 0;
  private flipBuffer = 0;

  constructor(assist = true, solid = assist) { this.assist = assist; this.solid = solid; }

  spawn(x: number, y: number, gravity: 1 | -1 = 1): void {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.gravity = gravity;
    this.grounded = false; this.canFlip = true;
    this.dead = false; this.goal = false;
    this.dashBoost = 0; this.activeZone = null; this.inDash = false;
    this.platform = this.through = null; this.pushed = false;
    this.coyote = this.jumpBuffer = this.flipBuffer = 0;
    this.events.length = 0;
  }

  /** input.jump / input.flip は「このステップで新しく押された」ときだけ true */
  step(dt: number, input: Input, level: LevelSim): void {
    this.events.length = 0;
    if (this.dead || this.goal) return;
    const wasGrounded = this.grounded;
    this.pushed = false;

    // 0. 前のステップで乗っていた足場の移動量を先に足す
    if (this.grounded && this.platform) {
      const x = this.x, y = this.y, on = this.platform;
      this.x += this.platform.vx * dt;
      this.y += this.platform.vy * dt;
      // 運ばれた先に壁や天井があれば、めり込まずに手前で止まる
      if (this.solid && on.move && level.platforms.some((q) => q !== on && this.hits(this.x, this.y, q))) { this.x = x; this.y = y; this.pushed = true; }
    }

    if (this.through && !this.hits(this.x, this.y, this.through)) this.through = null;
    if (this.solid) for (const p of level.platforms) if (p.move && p !== this.through) this.pushOut(p, dt, level);

    // 1. 入力
    if (this.dashBoost !== 0) {
      this.dashBoost *= DASH_DECAY;
      if (Math.abs(this.dashBoost) < 0.5) this.dashBoost = 0;
    }
    let dir = 0;
    if (input.left) dir -= 1;
    if (input.right) dir += 1;
    this.vx = dir * MOVE_SPEED + this.dashBoost;

    let jump = input.jump && this.grounded;
    let flip = input.flip && this.canFlip;
    if (this.assist) {
      // 元の実装なら何も起きない入力だけを拾う
      if (input.jump && !jump) {
        if (this.coyote > 0) jump = true;
        else this.jumpBuffer = ASSIST.buffer + 1;
      }
      if (input.flip && !flip) this.flipBuffer = ASSIST.buffer + 1;
      if (this.grounded && this.jumpBuffer > 0) jump = true;
      if (this.grounded && this.canFlip && this.flipBuffer > 0) flip = true;
      if (this.jumpBuffer > 0) this.jumpBuffer--;
      if (this.flipBuffer > 0) this.flipBuffer--;
      if (this.coyote > 0) this.coyote--;
    }

    let left = false;
    if (jump) {
      this.vy = JUMP_FORCE * this.gravity;
      this.grounded = false;
      left = true;
      this.jumpBuffer = this.coyote = 0;
      this.events.push({ type: 'jump' });
    }
    if (flip) {
      this.gravity = -this.gravity as 1 | -1;
      this.grounded = false;
      this.canFlip = false;
      this.vy = 2 * this.gravity;
      left = true;
      this.flipBuffer = this.coyote = 0;
      this.events.push({ type: 'flip' });
    }

    // 2. 重力と落下速度の上限
    this.vy -= GRAVITY * this.gravity * dt;
    if (this.gravity === 1 && this.vy < -MAX_FALL) this.vy = -MAX_FALL;
    if (this.gravity === -1 && this.vy > MAX_FALL) this.vy = MAX_FALL;

    // 3. X、Y の順に別々に動かして解決する
    this.grounded = false;
    const rawX = this.x + this.vx * dt;
    const rawY = this.y + this.vy * dt;
    let nx = rawX;
    let ny = this.y;
    for (const p of level.platforms) {
      if (p === this.through) continue;
      if (this.hits(nx, ny, p)) {
        if (this.vx > 0) { nx = p.left - HALF; this.vx = 0; }
        else if (this.vx < 0) { nx = p.right + HALF; this.vx = 0; }
      }
    }
    ny = this.y + this.vy * dt;
    this.platform = null;
    for (const p of level.platforms) {
      if (p === this.through) continue;
      if (this.hits(nx, ny, p)) {
        const speed = Math.abs(this.vy);
        if (this.vy < 0) {
          ny = p.top + HALF;
          this.vy = 0;
          this.touch(1, p, wasGrounded, speed);
        } else if (this.vy > 0) {
          ny = p.bottom - HALF;
          this.vy = 0;
          this.touch(-1, p, wasGrounded, speed);
        }
      }
    }
    this.x = nx;
    this.y = ny;
    if (wasGrounded && !this.grounded && !left) {
      this.coyote = ASSIST.coyote;
      this.events.push({ type: 'leave' });
    }

    // 4. 危険物。触れたらゾーンとゴールは見ない
    for (const h of level.hazards) {
      if (h.active && this.hits(nx, ny, h)) {
        this.dead = true;
        this.events.push({ type: 'die', cause: h.laser ? 'laser' : 'hazard' });
        return;
      }
    }

    // 5. ゾーン
    let inZone = false;
    let inDash = false;
    for (let i = 0; i < level.zones.length; i++) {
      const z = level.zones[i];
      if (z.type === 'gravity') {
        if (this.near(nx, ny, z) || this.near(rawX, rawY, z)) {
          inZone = true;
          if (this.activeZone !== i) {
            this.activeZone = i;
            this.gravity = -this.gravity as 1 | -1;
            this.grounded = false;
            this.canFlip = true;
            this.coyote = 0;
            this.vy = 4 * this.gravity;
            this.events.push({ type: 'zoneflip' });
          }
        }
      } else if (this.hits(nx, ny, z)) {
        this.dashBoost = z.forceX;
        inDash = true;
        if (!this.inDash) this.events.push({ type: 'dash' });
      }
    }
    this.inDash = inDash;
    if (!inZone) this.activeZone = null;

    // 6. ゴールと場外
    if (this.hits(nx, ny, level.goal)) {
      this.goal = true;
      this.events.push({ type: 'goal' });
    }
    if (ny < -OUT_Y || ny > OUT_Y) {
      this.dead = true;
      this.events.push({ type: 'die', cause: 'fall' });
    }
  }

  /**
   * 足場のほうから食い込んできたときは、食い込んだ面へ押し出す。
   * 元の実装は主人公の速度の向きだけで押し出す側を決めるので、反転した直後などに足場の反対側や端まで飛んでいた
   */
  private pushOut(p: Platform, dt: number, level: LevelSim): void {
    if (!this.hits(this.x, this.y, p)) return;
    const dx = p.vx * dt, dy = p.vy * dt;
    const above = this.y - HALF >= p.top - dy - MARGIN, below = this.y + HALF <= p.bottom - dy + MARGIN;
    const after = this.x - HALF >= p.right - dx - MARGIN, before = this.x + HALF <= p.left - dx + MARGIN;
    let x = this.x, y = this.y;
    if (above) y = p.top + HALF;
    else if (below) y = p.bottom - HALF;
    else if (after) x = p.right + HALF;
    else if (before) x = p.left - HALF;
    else return;
    this.pushed = true;
    if (level.platforms.some((q) => q !== p && this.hits(x, y, q))) { this.through = p; return; }
    this.x = x; this.y = y;
  }

  private touch(side: 1 | -1, p: Platform, wasGrounded: boolean, speed: number): void {
    if (this.gravity !== side) { if (speed > 3) this.events.push({ type: 'bonk' }); return; }
    if (!wasGrounded && !this.grounded) this.events.push({ type: 'land', speed });
    this.grounded = true;
    this.canFlip = true;
    this.platform = p;
  }

  private hits(px: number, py: number, b: Box): boolean {
    return px - HALF < b.right - MARGIN && px + HALF > b.left + MARGIN
      && py - HALF < b.top - MARGIN && py + HALF > b.bottom + MARGIN;
  }

  /** 反転ゾーンだけは四方に少し広げて判定する(元の仕様) */
  private near(px: number, py: number, b: Box): boolean {
    return px - HALF - ZONE_EXPAND < b.right && px + HALF + ZONE_EXPAND > b.left
      && py - HALF - ZONE_EXPAND < b.top && py + HALF + ZONE_EXPAND > b.bottom;
  }
}
