import { STAGES } from '../core/stages.ts';
import type { Rule } from '../core/session.ts';
import { RULES, type Save, type StageRecord } from './save.ts';

/** 実績。豆皿として棚に並ぶ。達成したかは記録から毎回求めるので、別に保存しない */
export interface Medal { rule: Rule; name: string; how: string; /** 48x48 の線画 */ art: string; have: (s: Save) => number; need: number }
const N = STAGES.length;
const cleared = (l: StageRecord[]): number => l.filter((r) => r.clear).length;
const shards = (l: StageRecord[]): number => l.reduce((n, r) => n + r.shards.filter(Boolean).length, 0);
/** 無傷の1回の挑戦で、続けて越えた面の最多 */
const passed = (s: Save): number => (s.run.clear ? N : Math.max(0, s.run.reach));
export const MEDALS: readonly Medal[] = [
  { rule: 'normal', name: '初めの器', how: 'どれか1面を通す', art: 'M14 22h20c0 7-4 11-7 12h-6c-3-1-7-5-7-12zM20 12c-2 2 2 3 0 6M28 12c-2 2 2 3 0 6', have: (s) => cleared(s.stages), need: 1 },
  { rule: 'normal', name: '空へ', how: '6面すべてを通す', art: 'M24 36V13M16 21l8-8 8 8M15 31c-2 2-2 4-1 5M33 31c2 2 2 4 1 5', have: (s) => cleared(s.stages), need: N },
  { rule: 'normal', name: '金継ぎ', how: '欠片をすべて集める', art: 'M12 20h24c0 8-5 13-9 14h-6c-4-1-9-6-9-14zM25 20l-3 5 5 3-3 6', have: (s) => shards(s.stages), need: N * 3 },
  { rule: 'bare', name: 'ひとり立ち', how: 'どれか1面を通す', art: 'M24 34V20M24 27l-8-7M24 27l8-7M19 34h10', have: (s) => cleared(s.bare), need: 1 },
  { rule: 'bare', name: '風鈴いらず', how: '6面すべてを通す', art: 'M16 28c1-10 3-14 8-14s7 4 8 14zM24 28v6M14 36l20-24', have: (s) => cleared(s.bare), need: N },
  { rule: 'bare', name: '金を抱いて', how: '欠片をすべて集める', art: 'M24 11l7 10 3 12-10 4-10-3 3-13zM24 11l-1 13 11 9M23 24l-9 10', have: (s) => shards(s.bare), need: N * 3 },
  { rule: 'flawless', name: '窯を抜けて', how: '続けて4面を越える', art: 'M24 11c2 6 9 9 9 17a9 9 0 0 1-18 0c0-4 2-6 4-9 1 3 2 4 4 5 2-4 2-8 1-13z', have: passed, need: 4 },
  { rule: 'flawless', name: '無傷', how: '6面を続けて通す', art: 'M20 13h8l-1 4c6 2 8 7 7 11-1 4-4 7-7 8h-6c-3-1-6-4-7-8-1-4 1-9 7-11z', have: passed, need: N },
  { rule: 'flawless', name: '完璧な器', how: '欠片もすべて取って通す', art: 'M20 16h8l-1 3c5 2 7 6 6 10-1 4-3 6-6 7h-6c-3-1-5-3-6-7-1-4 1-8 6-10zM13 12v5M10.5 14.5h5M35 11v5M32.5 13.5h5', have: (s) => (s.run.clear ? s.run.shards : 0), need: N * 3 },
];
export const got = (m: Medal, s: Save): boolean => m.have(s) >= m.need;
export const earned = (s: Save): boolean[] => MEDALS.map((m) => got(m, s));
/** 遊び方ごとの、手に入れた枚数と全体の枚数 */
export function tally(s: Save, rule: Rule): [number, number] { const l = MEDALS.filter((m) => m.rule === rule); return [l.filter((m) => got(m, s)).length, l.length]; }
/** その遊び方で、次に狙う実績 */
export const nextMedal = (s: Save, rule: Rule): Medal | undefined => MEDALS.find((m) => m.rule === rule && !got(m, s));
/** ひとつ上の遊び方。まだ通しきっていないときだけ返す */
export function nextRule(s: Save, rule: Rule): Rule | undefined {
  return RULES.slice(RULES.indexOf(rule) + 1).find((r) => (r === 'bare' ? cleared(s.bare) < N : !s.run.clear));
}
