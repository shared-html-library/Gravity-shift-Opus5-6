import { LevelSim, PlayerSim, STEP, type Input, type SimEvent } from './physics.ts';
import type { StageDef } from './stages.ts';

export type SessionEvent = SimEvent | { type: 'checkpoint' | 'shard'; index: number } | { type: 'respawn' };

/** 遊び方。normal: 風鈴から戻る / bare: 風鈴がなく、その面の初めから / flawless: 6面を通し、割れたら終わり */
export type Rule = 'normal' | 'bare' | 'flawless';

/** ミスしてから操作が戻るまで(ステップ数)。0.45秒 */
export const RESPAWN_STEPS = 27;
/** これより外へ出たら、場外の判定を待たずに落下とみなす(足場はこの内側にしか置かない) */
export const KILL_Y = 11;
const PICK = 0.95;

/** 1回の挑戦。描画を知らないので、テストや操作ロボットからもそのまま使う */
export class Session {
  readonly def: StageDef;
  readonly rule: Rule;
  level: LevelSim;
  readonly player: PlayerSim;
  state: 'play' | 'dead' | 'clear' = 'play';
  steps = 0;
  misses = 0;
  checkpoint = -1;
  readonly shards: boolean[];
  /** 復帰地点より後で取った欠片は、ミスしても失わない */
  private wait = 0;
  readonly events: SessionEvent[] = [];

  constructor(src: StageDef, assist = true, rule: Rule = 'normal') {
    const def = rule === 'normal' ? src : { ...src, checkpoints: [] };
    this.rule = rule;
    this.def = def;
    this.level = new LevelSim(def);
    this.player = new PlayerSim(assist);
    this.shards = def.shards.map(() => false);
    this.player.spawn(def.start.x, def.start.y);
  }

  get seconds(): number { return this.steps * STEP; }

  spawnPoint(): { x: number; y: number; g: 1 | -1 } {
    const c = this.def.checkpoints[this.checkpoint];
    return c ? { x: c.x, y: c.y + 0.5 * c.g, g: c.g } : { x: this.def.start.x, y: this.def.start.y, g: 1 };
  }

  step(input: Input): readonly SessionEvent[] {
    this.events.length = 0;
    this.level.step(STEP);
    if (this.state === 'clear') return this.events;
    this.steps++;
    const p = this.player;
    if (this.state === 'dead') {
      if (this.rule === 'flawless') return this.events;
      if (--this.wait <= 0) {
        // 風鈴なしは1回の挑戦をまるごとやり直す。仕掛けの動きも初めに戻すので、毎回同じ条件になる
        if (this.rule === 'bare') { this.level = new LevelSim(this.def); this.shards.fill(false); this.steps = 0; }
        const s = this.spawnPoint();
        p.spawn(s.x, s.y, s.g);
        this.state = 'play';
        this.events.push({ type: 'respawn' });
      }
      return this.events;
    }
    p.step(STEP, input, this.level);
    this.events.push(...p.events);
    if (!p.dead && !p.goal && Math.abs(p.y) > KILL_Y) { p.dead = true; this.events.push({ type: 'die', cause: 'fall' }); }
    if (p.dead) {
      this.state = 'dead';
      this.misses++;
      this.wait = RESPAWN_STEPS;
      return this.events;
    }
    this.def.checkpoints.forEach((c, i) => {
      if (i > this.checkpoint && p.x > c.x - 0.6 && p.x < c.x + 4 && Math.abs(p.y - c.y) < 4.5) { this.checkpoint = i; this.events.push({ type: 'checkpoint', index: i }); }
    });
    this.def.shards.forEach((s, i) => {
      if (!this.shards[i] && Math.hypot(p.x - s.x, p.y - s.y) < PICK) { this.shards[i] = true; this.events.push({ type: 'shard', index: i }); }
    });
    if (p.goal) this.state = 'clear';
    return this.events;
  }
}
