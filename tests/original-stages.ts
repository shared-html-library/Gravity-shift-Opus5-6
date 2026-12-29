// 元の3ステージの配置(色と名前を除いた数値)。軌道一致テストだけで使う。
import type { LevelDef } from '../src/core/physics.ts';

export const ORIGINAL_STAGES: LevelDef[] = [
  {
    start: {x: -10, y: -2}, goal: {x: 100, y: 0, width: 2, height: 4},
    platforms: [
      {x: -5, y: -4, w: 15, h: 1},
      {x: 10, y: -2, w: 4, h: 1},
      {x: 18, y: 0, w: 4, h: 1},
      {x: 26, y: -2, w: 4, h: 1},
      {x: 34, y: -2, w: 6, h: 1},
      {x: 55, y: -2, w: 6, h: 1},
      {x: 70, y: 5, w: 12, h: 1},
      {x: 86, y: -2, w: 6, h: 1},
      {x: 98, y: -2, w: 10, h: 1},
    ],
    hazards: [
      {x: 72, y: -3.5, w: 2, h: 1},
    ],
    zones: [
      {x: 36, y: -1, w: 3, h: 2, type: 'dash', forceX: 25},
      {x: 60, y: 0, w: 4, h: 14, type: 'gravity'},
    ],
  },
  {
    start: {x: -10, y: -2}, goal: {x: 150, y: 6, width: 2, height: 4},
    platforms: [
      {x: -5, y: -4, w: 12, h: 1},
      {x: 12, y: -4, w: 4, h: 1, move: {dx: 0, dy: 6, speed: 2}},
      {x: 22, y: 4, w: 6, h: 1},
      {x: 30, y: 4, w: 4, h: 1},
      {x: 52, y: 2, w: 6, h: 1},
      {x: 65, y: -4, w: 20, h: 1},
      {x: 65, y: 4, w: 20, h: 1},
      {x: 85, y: -2, w: 4, h: 1, move: {dx: 15, dy: 0, speed: 1.2}},
      {x: 110, y: -4, w: 8, h: 1},
      {x: 120, y: 6, w: 6, h: 1},
      {x: 130, y: -2, w: 6, h: 1},
      {x: 140, y: 0, w: 4, h: 1, move: {dx: 0, dy: 5, speed: 2}},
      {x: 148, y: 4, w: 12, h: 1},
    ],
    hazards: [
      {x: 58, y: 0, w: 1, h: 8, interval: 1.5, offset: 0},
      {x: 65, y: 0, w: 1, h: 8, interval: 1.5, offset: 0.75},
      {x: 72, y: 0, w: 1, h: 8, interval: 1.5, offset: 1.5},
      {x: 115, y: 0, w: 2, h: 2},
      {x: 125, y: 0, w: 2, h: 2},
    ],
    zones: [
      {x: 31, y: 5, w: 3, h: 2, type: 'dash', forceX: 30},
      {x: 62, y: 0, w: 3, h: 8, type: 'gravity'},
      {x: 114, y: 0, w: 4, h: 14, type: 'gravity'},
      {x: 126, y: 0, w: 4, h: 14, type: 'gravity'},
    ],
  },
  {
    start: {x: -10, y: -2}, goal: {x: 200, y: 0, width: 2, height: 4},
    platforms: [
      {x: -5, y: -4, w: 12, h: 1},
      {x: 5, y: -4, w: 4, h: 1},
      {x: 30, y: 6, w: 15, h: 1},
      {x: 60, y: -6, w: 15, h: 1},
      {x: 85, y: -2, w: 2, h: 1},
      {x: 95, y: 2, w: 2, h: 1},
      {x: 105, y: 6, w: 2, h: 1},
      {x: 120, y: 0, w: 6, h: 1},
      {x: 135, y: 8, w: 6, h: 1},
      {x: 150, y: -8, w: 6, h: 1},
      {x: 165, y: 0, w: 8, h: 1},
      {x: 196, y: -2, w: 12, h: 1},
    ],
    hazards: [
      {x: 18, y: 6, w: 4, h: 1},
      {x: 45, y: -6, w: 4, h: 1},
      {x: 178, y: 0, w: 1, h: 10, interval: 1.2, offset: 0},
      {x: 185, y: 0, w: 1, h: 10, interval: 1.2, offset: 0.4},
      {x: 192, y: 0, w: 1, h: 10, interval: 1.2, offset: 0.8},
    ],
    zones: [
      {x: 6, y: -3, w: 3, h: 2, type: 'dash', forceX: 30},
      {x: 18, y: 0, w: 6, h: 14, type: 'gravity'},
      {x: 34, y: 5, w: 3, h: 2, type: 'dash', forceX: 30},
      {x: 48, y: 0, w: 6, h: 14, type: 'gravity'},
      {x: 167, y: 1, w: 4, h: 2, type: 'dash', forceX: 35},
    ],
  },
];
