import type { HazardDef, LevelDef, MoveDef, PlatformDef, ZoneDef } from './physics.ts';

export type World = 1 | 2 | 3;
export type HintKind = 'move' | 'jump' | 'flip' | 'dash';
export interface CheckpointDef { x: number; /** 立つ面の高さ */ y: number; g: 1 | -1 }
export interface StageDef extends LevelDef {
  world: World;
  name: string;
  checkpoints: CheckpointDef[];
  shards: { x: number; y: number }[];
  hints: { x: number; y: number; kind: HintKind; until: number }[];
}

/** 床: 左右の端と、上の面の高さ、厚み */
const F = (x0: number, x1: number, top: number, h = 1.4): PlatformDef => ({ x: (x0 + x1) / 2, y: top - h / 2, w: x1 - x0, h });
/** 天井: 左右の端と、下の面の高さ、厚み */
const C = (x0: number, x1: number, bottom: number, h = 1.4): PlatformDef => ({ x: (x0 + x1) / 2, y: bottom + h / 2, w: x1 - x0, h });
const M = (p: PlatformDef, move: MoveDef): PlatformDef => ({ ...p, move });
/** 床から生える破片 / 天井から生える破片 */
const S = (x0: number, x1: number, top: number, h = 0.7): HazardDef => ({ x: (x0 + x1) / 2, y: top + h / 2, w: x1 - x0, h, look: 'up' });
const SC = (x0: number, x1: number, bottom: number, h = 0.7): HazardDef => ({ x: (x0 + x1) / 2, y: bottom - h / 2, w: x1 - x0, h, look: 'down' });
/** 宙に浮く破片の玉 */
const B = (x: number, y: number, r = 0.7): HazardDef => ({ x, y, w: r * 2, h: r * 2, look: 'ball' });
/** 窯の炎。interval ごとに点く・消えるが入れ替わる */
const L = (x: number, y0: number, y1: number, interval: number, offset = 0): HazardDef => ({ x, y: (y0 + y1) / 2, w: 0.9, h: y1 - y0, interval, offset, look: 'flame' });
const D = (x: number, surface: number, forceX: number, g: 1 | -1 = 1): ZoneDef => ({ x, y: surface + g, w: 3, h: 2, type: 'dash', forceX });
const G = (x: number, y0: number, y1: number, w = 3): ZoneDef => ({ x, y: (y0 + y1) / 2, w, h: y1 - y0, type: 'gravity' });
void M; void SC; void B; void L; void G;

export const STAGES: StageDef[] = [
  {
    world: 1, name: 'はじめの一吹き',
    start: { x: -8, y: -2.4 }, goal: { x: 153, y: -0.9, width: 2, height: 3 },
    platforms: [
      F(-16, 8, -3, 1.6),
      // 跳ぶ: 段差、落ちても戻れるくぼみ
      F(8, 14, -1.8, 2.8), F(14, 18.5, -4.2, 1.2), F(18.5, 31, -1.8, 2.8),
      // 返る: 跳んでも越えられない壁。天井の端には止める壁があり、落ちない
      F(31, 33.5, 2.2, 6.8), C(24.5, 40.5, 5), C(40.5, 43, 2.4, 4), F(33.5, 47, -1.8, 2.8),
      // 初めての大きな穴を天井で渡る
      C(44.5, 62, 3.4), C(62, 64.4, 0.9, 3.9), F(59.5, 93.5, -2.6, 1.8),
      C(75, 87, 3.4), C(87, 89.4, 1, 3.8),
      // 空で返りながら島を渡る
      C(95.5, 101, 3.4), F(103, 108.5, -2.6), C(110.5, 116, 3.4), F(118, 131, -2.6, 1.8),
      // 駆ける
      F(142, 160, -2.4, 1.8),
    ],
    hazards: [S(71.2, 73.4, -2.6), S(77.6, 84.4, -2.6)],
    zones: [D(127.5, -2.6, 25)],
    checkpoints: [{ x: 22, y: -1.8, g: 1 }, { x: 44.8, y: -1.8, g: 1 }, { x: 67, y: -2.6, g: 1 }, { x: 91, y: -2.6, g: 1 }, { x: 121, y: -2.6, g: 1 }],
    shards: [{ x: 16.2, y: 0.9 }, { x: 75.5, y: -1.9 }, { x: 106, y: 0.6 }],
    hints: [
      { x: -4.5, y: -0.6, kind: 'move', until: 1 }, { x: 5.2, y: -0.6, kind: 'jump', until: 9 },
      { x: 28, y: 0.8, kind: 'flip', until: 34 }, { x: 37.6, y: 2.4, kind: 'flip', until: 40.6 }, { x: 45.6, y: 0.7, kind: 'flip', until: 50 },
    ],
  },
];
