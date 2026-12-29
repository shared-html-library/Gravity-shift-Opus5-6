import type { HazardDef, LevelDef, MoveDef, PlatformDef, ZoneDef } from './physics.ts';

export type World = 1 | 2 | 3;
export type HintKind = 'move' | 'jump' | 'flip' | 'dash';
export interface CheckpointDef { x: number; /** 立つ面の高さ */ y: number; g: 1 | -1 }
export interface StageDef extends LevelDef {
  world: World;
  name: string;
  /** 日輪の位置(画面の割合)と大きさ */
  sun: [number, number, number];
  /** 画面いっぱいの大きな器。進んだ実感の目印になる */
  landmarks: { x: number; name: string; h: number; up?: boolean; dy?: number }[];
  /** -1 なら、ゴールの門は天井から下がる */
  goalG?: -1;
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
/** 横に長い反転の帯。落ちてくる主人公を受け止めて返す */
const W = (x0: number, x1: number, y0: number, y1: number): ZoneDef => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, type: 'gravity' });
/** 宙に浮く破片の玉 */
const B = (x: number, y: number, r = 0.7): HazardDef => ({ x, y, w: r * 2, h: r * 2, look: 'ball' });
/** 窯の炎。interval ごとに点く・消えるが入れ替わる */
const L = (x: number, y0: number, y1: number, interval: number, offset = 0): HazardDef => ({ x, y: (y0 + y1) / 2, w: 0.9, h: y1 - y0, interval, offset, look: 'flame' });
const D = (x: number, surface: number, forceX: number, g: 1 | -1 = 1): ZoneDef => ({ x, y: surface + g, w: 3, h: 2, type: 'dash', forceX });
const G = (x: number, y0: number, y1: number, w = 3): ZoneDef => ({ x, y: (y0 + y1) / 2, w, h: y1 - y0, type: 'gravity' });

export const STAGES: StageDef[] = [
  {
    world: 1, name: 'はじめの一吹き', sun: [0.72, 0.68, 1], landmarks: [{ x: 57, name: 'moon', h: 30 }, { x: 135, name: 'broken', h: 24 }],
    start: { x: -8, y: -2.4 }, goal: { x: 153, y: -0.9, width: 2, height: 3 },
    platforms: [
      F(-25, 8, -3, 1.6), F(-25.6, -23.4, 5, 8),
      // 跳ぶ: 段差、落ちても戻れるくぼみ
      F(8, 14, -1.8, 2.8), F(14, 18.5, -4.2, 1.2), F(18.5, 31, -1.8, 2.8),
      // 返る: 跳んでも越えられない壁。天井の端には止める壁があり、落ちない
      F(31, 33.5, 2.2, 6.8), C(-25, 40.5, 5), C(9.5, 11, 2.6, 3.8), C(40.5, 44.5, 2.4, 4), F(33.5, 47, -1.8, 2.8),
      // 初めての大きな穴を天井で渡る
      C(44.5, 62, 3.4), C(62, 64.4, 0.9, 3.9), F(59.5, 93.5, -2.6, 1.8),
      C(70, 87, 3.4), C(87, 89.4, 1, 3.8),
      // 空で返りながら島を渡る
      C(95.5, 101, 3.4), F(103, 108.5, -2.6), C(110.5, 116, 3.4), F(118, 131, -2.6, 1.8), F(131, 142, -4.4, 1.2),
      // 駆ける
      C(131, 150, 3.6), F(142, 160, -2.4, 1.8),
    ],
    hazards: [S(71.2, 73.4, -2.6), S(77.6, 84.4, -2.6)],
    zones: [D(127.5, -2.6, 25)],
    checkpoints: [{ x: 22, y: -1.8, g: 1 }, { x: 44.8, y: -1.8, g: 1 }, { x: 67, y: -2.6, g: 1 }, { x: 91, y: -2.6, g: 1 }, { x: 121, y: -2.6, g: 1 }],
    shards: [{ x: 16.2, y: 0.9 }, { x: 75.5, y: -1.9 }, { x: 106, y: 0.6 }],
    hints: [
      { x: -4.5, y: -0.6, kind: 'move', until: 1 }, { x: 5.2, y: -0.6, kind: 'jump', until: 9 },
      { x: 28, y: 0.8, kind: 'flip', until: 34 }, { x: 37.6, y: 2.4, kind: 'flip', until: 40.6 }, { x: 45.6, y: 0.7, kind: 'flip', until: 50 }, { x: 124.4, y: -0.1, kind: 'dash', until: 134 },
    ],
  },
  {
    world: 1, name: 'さかさの庭', sun: [0.34, 0.60, 0.7], landmarks: [{ x: 48, name: 'jar', h: 32, up: true }, { x: 112, name: 'gourd', h: 34 }],
    start: { x: -7, y: -2.4 }, goal: { x: 146, y: -1.5, width: 2, height: 3 },
    platforms: [
      F(-16, 10, -3, 1.6), C(8, 22, 3.2), F(18.5, 44, -3, 1.6),
      // 紫の帯が、勝手に返してくれる
      C(28.5, 52, 3.2), F(54, 72, -3, 1.6),
      C(67, 84, 3.2), F(80, 97, -3, 1.6),
      C(102, 116, 3.4), F(117, 123.5, -3), C(125, 131, 3.2), F(133, 154, -3, 1.6),
    ],
    hazards: [SC(19.4, 21.4, 3.2), S(27, 28.4, -3), B(64, -2.6, 0.42), B(79, 2.8, 0.42), S(139, 140.8, -3)],
    zones: [G(36, -3, 3.2), G(54.5, -0.5, 8), D(93, -3, 25)],
    checkpoints: [{ x: 23, y: -3, g: 1 }, { x: 58.5, y: -3, g: 1 }, { x: 86, y: -3, g: 1 }, { x: 119, y: -3, g: 1 }],
    shards: [{ x: 41.6, y: -1.8 }, { x: 78.4, y: -0.4 }, { x: 122.6, y: 0.2 }],
    hints: [],
  },
  {
    world: 2, name: '窯の口', sun: [0.80, 0.30, 1.7], landmarks: [{ x: 36, name: 'jar', h: 34 }, { x: 98, name: 'group', h: 26 }],
    start: { x: -7, y: -2.4 }, goal: { x: 154, y: -1.5, width: 2, height: 3 },
    platforms: [
      F(-16, 30, -3, 1.6), C(6, 43, 3.4),
      // 動く板。初めは落ちても下に受け皿がある
      M(F(33.7, 38.3, -3, 1), { dx: 3, dy: 0, speed: 1.2 }), F(30, 42, -5.3, 1.2), F(42, 58, -3, 1.6),
      C(50, 75, 3.4), F(61.5, 65.5, -1, 0.9), F(68, 72, -1, 0.9), F(74, 92, -3, 1.6),
      M(F(101, 107, -2.6, 1), { dx: 0, dy: 1.1, speed: 1.4 }), F(110.5, 128, -3, 1.6),
      C(117, 148, 3.4), F(131, 162, -3, 1.6),
    ],
    hazards: [
      L(12, -3, 3.4, 1.5), L(20, -3, 3.4, 1.3, 0.6),
      L(64, -1, 3.4, 1.3), L(70, -1, 3.4, 1.3, 0.9),
      S(121, 126.5, -3), SC(131.5, 134, 3.4), L(139, -3, 3.4, 1.1), L(144.5, -3, 3.4, 1.1, 0.5),
    ],
    zones: [D(88, -3, 25)],
    checkpoints: [{ x: 25, y: -3, g: 1 }, { x: 45, y: -3, g: 1 }, { x: 77.5, y: -3, g: 1 }, { x: 113.5, y: -3, g: 1 }],
    shards: [{ x: 36, y: -4.3 }, { x: 67, y: 1.2 }, { x: 123.2, y: 0.4 }],
    hints: [],
  },
  {
    world: 2, name: '火のまわり道', sun: [0.30, 0.74, 0.62], landmarks: [{ x: 52, name: 'bottle', h: 36 }, { x: 110, name: 'broken', h: 28 }],
    start: { x: -7, y: -2.4 }, goal: { x: 163, y: -1.1, width: 2, height: 3 },
    platforms: [
      F(-16, 8, -3, 1.6), M(F(9.6, 14, -2.6, 1), { dx: 0, dy: 1.8, speed: 1.3 }),
      F(16, 18.5, 2.2, 7), C(13, 31, 5.2), F(22.5, 25.5, 0.6, 0.9), F(28.5, 46, -2.6, 1.6),
      M(C(50, 54.5, 3), { dx: 3.5, dy: 0, speed: 1.1 }), F(46, 61.5, -4.8, 1.2), F(61.5, 100, -2.6, 1.6),
      C(69, 110, 3.4), C(118, 134, 3.4), F(125, 136, -2.6, 1.6),
      M(F(139, 142.4, -2.6, 0.9), { dx: 0, dy: 1.6, speed: 1.8 }), C(143, 150, 3.2),
      F(151.5, 171, -2.6, 1.6),
    ],
    hazards: [
      L(24, 0.6, 5.2, 1.3), L(79.5, -2.6, 3.4, 1.2), L(90, -2.6, 3.4, 1.2, 0.6), S(93.4, 95.6, -2.6),
      L(132.5, -2.6, 3.4, 1.2), B(157, -1.9),
    ],
    zones: [G(74, -2.6, 3.4), G(85, -2.6, 3.4), D(101.8, 3.4, 25, -1)],
    checkpoints: [{ x: 32, y: -2.6, g: 1 }, { x: 65, y: -2.6, g: 1 }, { x: 97.6, y: -2.6, g: 1 }, { x: 126.6, y: -2.6, g: 1 }],
    shards: [{ x: 17.2, y: 3.4 }, { x: 56, y: 0.6 }, { x: 114, y: 1.2 }],
    hints: [],
  },
  {
    world: 3, name: '星の斑', sun: [0.76, 0.74, 0.75], landmarks: [{ x: 18, name: 'broken', h: 30 }, { x: 118, name: 'moon', h: 34 }],
    start: { x: -7, y: -2.4 }, goal: { x: 156, y: -1.5, width: 2, height: 3 },
    platforms: [
      F(-16, 8, -3, 1.6),
      // 上下の帯に投げ返されながら、波のように進む
      F(20.5, 40, -3, 1.6), F(62, 80, -3, 1.6),
      C(69, 99, 3.4), M(F(83.7, 88.3, -3, 0.9), { dx: 2.6, dy: 0, speed: 1.4 }), F(94, 110, -3, 1.6),
      C(129, 145, 3.4), F(143, 164, -3, 1.6),
    ],
    hazards: [S(150, 151.6, -3), B(50.3, -0.6, 0.8), B(59.4, 1.6, 0.7), L(75, -3, 3.4, 1.1), SC(82, 91, 3.4), B(120, -2.2, 0.8), SC(136.8, 138, 3.4)],
    zones: [W(9, 20.3, -7, -4.6), W(2, 28, 4.6, 7), W(41, 61, -7, -4.6), W(41, 61, 4.6, 7), D(105.5, -3, 25), W(111, 129, -7, -4.6), W(111, 129, 4.6, 7)],
    checkpoints: [{ x: 28, y: -3, g: 1 }, { x: 65, y: -3, g: 1 }, { x: 97, y: -3, g: 1 }, { x: 131, y: 3.4, g: -1 }, { x: 145.5, y: -3, g: 1 }],
    shards: [{ x: 19.4, y: 2.8 }, { x: 56.4, y: 0.6 }, { x: 87, y: 0.6 }],
    hints: [],
  },
  {
    world: 3, name: '空へ落ちる', sun: [0.66, 0.62, 1.9], landmarks: [{ x: 73, name: 'gourd', h: 36 }, { x: 166, name: 'group', h: 26 }], goalG: -1,
    start: { x: -7, y: -2.4 }, goal: { x: 176, y: 2.7, width: 2, height: 3 },
    platforms: [
      F(-16, 6, -3, 1.6), C(7, 14.5, 3.2), F(15, 21.5, -3), C(21.5, 29, 3.2), F(28.5, 60, -3, 1.6), C(36, 60, 3.4),
      F(84, 104, -3, 1.6),
      M(C(106.4, 111, 3), { dx: 0, dy: 1.3, speed: 1.7 }), M(F(112.8, 117.2, -2.6, 0.9), { dx: 0, dy: 1.3, speed: 1.7, phase: 1.5 }),
      C(119, 137, 3.4), F(130.5, 133.5, -1, 0.9), F(137, 153, -3, 1.6),
      C(162, 184, 4.2, 1.6),
    ],
    hazards: [
      L(42, -3, 3.4, 1), L(47, -3, 3.4, 1, 0.5), L(52, -3, 3.4, 1), S(48.9, 50.1, -3),
      B(69.6, 0.4, 0.6), B(74.2, -1.4, 0.6), B(80.5, -1.6, 0.6), SC(125.8, 127, 3.4), L(132, -1, 3.4, 1),
    ],
    zones: [W(61, 85, -7, -4.6), W(61, 85, 4.6, 7), D(148, -3, 28)],
    checkpoints: [{ x: 32, y: -3, g: 1 }, { x: 57, y: -3, g: 1 }, { x: 90, y: -3, g: 1 }, { x: 121, y: 3.4, g: -1 }, { x: 140.5, y: -3, g: 1 }],
    shards: [{ x: 18, y: 0.2 }, { x: 73, y: -1.4 }, { x: 111.8, y: 0.4 }],
    hints: [],
  },
];
