import { STAGES } from '../core/stages.ts';
import type { Save } from './save.ts';

/** 実績。豆皿として棚に並ぶ。達成したかは記録から毎回求めるので、別に保存しない */
export interface Medal { name: string; how: string; /** 48x48 の線画 */ art: string; got: (s: Save) => boolean }
export const MEDALS: readonly Medal[] = [
  { name: 'ひとり立ち', how: '風鈴なしで、どれか1面を通す', art: 'M24 34V20M24 27l-8-7M24 27l8-7M19 34h10', got: (s) => s.bare.some((r) => r.clear) },
  { name: '風鈴いらず', how: '風鈴なしで、6面すべてを通す', art: 'M16 28c1-10 3-14 8-14s7 4 8 14zM24 28v6M14 36l20-24', got: (s) => s.bare.every((r) => r.clear) },
  { name: '金を抱いて', how: '風鈴なしで、欠片をすべて集める', art: 'M24 11l7 10 3 12-10 4-10-3 3-13zM24 11l-1 13 11 9M23 24l-9 10', got: (s) => s.bare.every((r) => r.shards.every(Boolean)) },
  { name: '窯を抜けて', how: '無傷で、4面を越える', art: 'M24 11c2 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-9 1 3 2 4 4 5 2-4 2-8 1-13z', got: (s) => s.run.reach >= 4 },
  { name: '無傷', how: '無傷で、6面を通す', art: 'M20 13h8l-1 4c6 2 8 7 7 11-1 4-4 7-7 8h-6c-3-1-6-4-7-8-1-4 1-9 7-11z', got: (s) => s.run.clear },
  { name: '完璧な器', how: '無傷で通し、欠片もすべて集める', art: 'M20 16h8l-1 3c5 2 7 6 6 10-1 4-3 6-6 7h-6c-3-1-5-3-6-7-1-4 1-8 6-10zM13 12v5M10.5 14.5h5M35 11v5M32.5 13.5h5', got: (s) => s.run.clear && s.run.shards >= STAGES.length * 3 },
];
export const earned = (s: Save): boolean[] => MEDALS.map((m) => m.got(s));
