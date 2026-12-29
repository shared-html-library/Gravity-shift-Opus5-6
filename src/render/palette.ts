import * as THREE from 'three';
import type { World } from '../core/stages.ts';

export interface Palette {
  /** 空: 上、中、下 */
  skyTop: string; skyMid: string; skyLow: string; sun: string;
  /** 霧(遠くの器が溶ける色) */
  fog: string;
  key: string; amb: string; ground: string;
  /** 足場: 乗れる縁の釉、胴の地、胴の線 */
  rim: string; rimShade: string; body: string; line: string;
  /** 釉がたまった所の色 */
  pool: string;
  petal: string; petal2: string;
  pattern: [number, number, number];
}

export const PALETTES: Record<World, Palette> = {
  1: {
    skyTop: '#4f9ea8', skyMid: '#8fc9c6', skyLow: '#cfe7d9', sun: '#fff6dc', fog: '#a5d3cd',
    key: '#fff2dd', amb: '#cfe6ea', ground: '#7f9fb0',
    rim: '#fbfaf1', rimShade: '#d3e6d8', pool: '#6fbfab', body: '#1f3f8f', line: '#a9c4ee',
    petal: '#ffffff', petal2: '#bcd3f5', pattern: [1, 0, 0],
  },
  2: {
    skyTop: '#16352f', skyMid: '#2f6654', skyLow: '#b98f4a', sun: '#ffd58a', fog: '#4f7a5e',
    key: '#ffe3b4', amb: '#9fbfa4', ground: '#6a5236',
    rim: '#fbf0d2', rimShade: '#dcc78d', pool: '#4f8f5c', body: '#4a2a1c', line: '#c99a5c',
    petal: '#ffe2a8', petal2: '#e08a45', pattern: [0, 1, 0],
  },
  3: {
    skyTop: '#0a1030', skyMid: '#1d2c6b', skyLow: '#4a5fae', sun: '#cfe0ff', fog: '#2a3a7c',
    key: '#dfe8ff', amb: '#8fa4e6', ground: '#3a3f86',
    rim: '#e6f1ff', rimShade: '#a9c0f2', pool: '#5a78e0', body: '#0b0e22', line: '#5b7fd8',
    petal: '#cfe2ff', petal2: '#8f8ff0', pattern: [0, 0, 1],
  },
};

export const col = (c: string): THREE.Color => new THREE.Color(c);

/** 全世界で同じ意味を持つ色 */
export const MEANING = { danger: '#d92f1f', dangerDark: '#7a1210', dash: '#19b8b4', flip: '#8d5bd6', gold: '#f2b632' };
