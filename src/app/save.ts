import { STAGES } from '../core/stages.ts';
export interface StageRecord { clear: boolean; best: number; shards: boolean[] }
export interface Save { stages: StageRecord[]; last: number; music: number; sfx: number; calm: boolean }
const KEY = 'gravity-shift-tsugu/1';

export function loadSave(): Save {
  const s: Save = { stages: STAGES.map(() => ({ clear: false, best: 0, shards: [false, false, false] })), last: 0, music: 0.7, sfx: 0.8, calm: matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (Array.isArray(d.stages)) d.stages.slice(0, STAGES.length).forEach((r: Partial<StageRecord>, i: number) => {
      s.stages[i] = { clear: r?.clear === true, best: Number(r?.best) || 0, shards: [0, 1, 2].map((k) => r?.shards?.[k] === true) };
    });
    for (const k of ['music', 'sfx'] as const) if (typeof d[k] === 'number') s[k] = Math.min(1, Math.max(0, d[k]));
    if (typeof d.calm === 'boolean') s.calm = d.calm;
    if (Number.isInteger(d.last)) s.last = Math.min(STAGES.length - 1, Math.max(0, d.last));
  } catch { /* 壊れた記録は初めからにする */ }
  return s;
}
export function writeSave(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない環境でも遊べる */ } }
export const unlocked = (s: Save, i: number): boolean => i === 0 || s.stages[i - 1].clear || s.stages[i].clear;
