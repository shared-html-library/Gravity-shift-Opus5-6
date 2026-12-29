import { STAGES } from '../core/stages.ts';
import type { Rule } from '../core/session.ts';
/** best は、その遊び方で通した最速。0 は、まだ計っていない(難しい遊び方だけで越えた面など) */
export interface StageRecord { clear: boolean; best: number; shards: boolean[] }
/** 無傷の記録。best は6面の合計時間、shards は取った欠片の数、reach は届いた面(0から) */
export interface RunRecord { clear: boolean; best: number; shards: number; reach: number }
export interface Save { stages: StageRecord[]; bare: StageRecord[]; run: RunRecord; rule: Rule; last: number; music: number; sfx: number; calm: boolean; /** 横持ちの案内を見せたか */ guided: boolean; /** 時間を遊び方ごとに分けた後の記録か */ timed: boolean }
export const RULES: readonly Rule[] = ['normal', 'bare', 'flawless'];
const KEY = 'gravity-shift-tsugu/1';

const blank = (): StageRecord[] => STAGES.map(() => ({ clear: false, best: 0, shards: [false, false, false] }));
export const emptySave = (): Save => ({ stages: blank(), bare: blank(), run: { clear: false, best: 0, shards: 0, reach: -1 }, rule: 'normal', last: 0, music: 0.7, sfx: 0.8, calm: false, guided: false, timed: true });

/** 同じドメインのほかのページからも書き換えられるので、数は範囲を確かめる */
const num = (v: unknown, max: number): number => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
/** 保存されていた値を、形を確かめながら取り込む */
export function readSave(text: string | null, s = emptySave()): Save {
  try {
    const d = JSON.parse(text ?? '{}');
    for (const k of ['stages', 'bare'] as const) if (Array.isArray(d[k])) d[k].slice(0, STAGES.length).forEach((r: Partial<StageRecord>, i: number) => {
      s[k][i] = { clear: r?.clear === true, best: num(r?.best, 35999), shards: [0, 1, 2].map((n) => r?.shards?.[n] === true) };
    });
    // 前の版は、風鈴なしの速い時間で「ふつう」を上書きしていた。同じ時間は「ふつう」のものではないので消し、計り直す
    if (d.timed !== true) s.stages.forEach((r, i) => { if (s.bare[i].clear && r.best === s.bare[i].best) r.best = 0; });
    if (d.run && typeof d.run === 'object') s.run = { clear: d.run.clear === true, best: num(d.run.best, 35999), shards: Math.floor(num(d.run.shards, STAGES.length * 3)), reach: Number.isInteger(d.run.reach) ? Math.min(STAGES.length - 1, Math.max(-1, d.run.reach)) : -1 };
    if (RULES.includes(d.rule)) s.rule = d.rule;
    for (const k of ['music', 'sfx'] as const) if (typeof d[k] === 'number') s[k] = Math.min(1, Math.max(0, d[k]));
    if (typeof d.calm === 'boolean') s.calm = d.calm;
    s.guided = d.guided === true;
    if (Number.isInteger(d.last)) s.last = Math.min(STAGES.length - 1, Math.max(0, d.last));
  } catch { /* 壊れた記録は初めからにする */ }
  return s;
}
export function loadSave(): Save {
  const s = emptySave();
  s.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let text: string | null = null;
  try { text = localStorage.getItem(KEY); } catch { /* 保存できない環境でも遊べる */ }
  return readSave(text, s);
}
export function writeSave(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない環境でも遊べる */ } }
export const unlocked = (s: Save, i: number): boolean => i === 0 || s.stages[i - 1].clear || s.stages[i].clear;

/** 題名から始める面。風鈴なしは、まだ越えていない最初の面(すべて越えたら、欠片の残る面) */
export function entry(s: Save): number {
  if (s.rule === 'flawless') return 0;
  if (s.rule === 'normal') return s.last;
  const rest = (f: (r: StageRecord) => boolean): number => s.bare.findIndex((r, i) => unlocked(s, i) && f(r));
  return Math.max(0, [rest((r) => !r.clear), rest((r) => !r.shards.every(Boolean))].find((i) => i >= 0) ?? 0);
}
/** 1面の達成を書き込む。難しい遊び方での達成は、易しいほうにも入れる。時間は計り方が違うので、その遊び方だけに入れる。返り値は最速か */
export function recordStage(s: Save, rule: Rule, i: number, time: number, shards: boolean[]): boolean {
  const own = rule === 'normal' ? s.stages[i] : rule === 'bare' ? s.bare[i] : null;
  const best = !!own && own.best > 0 && time < own.best;
  if (own && (best || !own.best)) own.best = time;
  for (const list of rule === 'normal' ? [s.stages] : [s.stages, s.bare]) {
    const r = list[i];
    r.clear = true;
    r.shards = r.shards.map((v, k) => v || shards[k]);
  }
  return best;
}
/** 無傷の通しを終えた(または割れた)ときの記録。返り値は最速か */
export function recordRun(s: Save, reach: number, done: boolean, time: number, shards: number): boolean {
  const r = s.run;
  r.reach = Math.max(r.reach, reach);
  if (!done) return false;
  const best = r.clear && time < r.best;
  r.best = r.clear ? Math.min(r.best, time) : time;
  r.shards = Math.max(r.shards, shards);
  r.clear = true;
  return best;
}
