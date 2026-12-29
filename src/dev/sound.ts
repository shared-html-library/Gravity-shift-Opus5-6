import { Sound } from '../app/audio.ts';
type Report = Record<string, number | string>;
const measure = (b: AudioBuffer): Report => {
  const d = b.getChannelData(0), n = d.length;
  let peak = 0, sum = 0, first = -1, jump = 0;
  for (let i = 0; i < n; i++) { const v = Math.abs(d[i]); peak = Math.max(peak, v); sum += v * v; if (first < 0 && v > 0.004) first = i; if (i) jump = Math.max(jump, Math.abs(d[i] - d[i - 1])); }
  return { 最大: +peak.toFixed(3), 平均dB: +(10 * Math.log10(sum / n + 1e-9)).toFixed(1), 鳴り始めms: +(first / b.sampleRate * 1000).toFixed(1), 最大段差: +jump.toFixed(3) };
};
const rec = async (sec: number, f: (s: Sound) => void, music = 0.7): Promise<AudioBuffer> => { const c = new OfflineAudioContext(2, sec * 44100, 44100), s = new Sound(); s.volumes = { music, sfx: 0.8 }; s.wire(c); f(s); return c.startRendering(); };
/** 時間×周波数の強さ(対数周波数48段) */
const spectro = (b: AudioBuffer, cols: number): number[][] => { const d = b.getChannelData(0), N = 4096, out: number[][] = []; for (let c = 0; c < cols; c++) { const o = Math.floor(c / cols * (d.length - N)), row: number[] = []; for (let k = 0; k < 64; k++) { const f = 55 * 2 ** (k / 8); if (f > 14000) { row.push(-90); continue; } let re = 0, im = 0; for (let i = 0; i < N; i += 1) { const w = 0.5 - 0.5 * Math.cos(6.2832 * i / N), p = 6.2832 * f * i / 44100; re += d[o + i] * w * Math.cos(p); im += d[o + i] * w * Math.sin(p); } row.push(20 * Math.log10(Math.hypot(re, im) / N + 1e-6)); } out.push(row); } return out; };
Object.assign(window, {
  sfx: async (): Promise<Record<string, Report>> => { const o: Record<string, Report> = {}; const l: [string, (s: Sound) => void][] = [['跳ぶ', (s) => s.jump()], ['返る(上へ)', (s) => s.flip(-1)], ['返る(下へ)', (s) => s.flip(1)], ['着地', (s) => s.land(18)], ['足音', (s) => s.step()], ['ダッシュ', (s) => s.dash()], ['割れる', (s) => s.die()], ['継がれる', (s) => s.mend()], ['復帰地点', (s) => s.checkpoint()], ['欠片', (s) => s.shard(1)], ['ゴール', (s) => s.goal()], ['決定', (s) => s.ui('ok')], ['全部同時', (s) => { s.jump(); s.flip(-1); s.land(20); s.dash(); s.die(); s.goal(); }]]; for (const [n, f] of l) o[n] = measure(await rec(2, f)); return o; },
  song: async (w: number, bars: number): Promise<{ r: Report; g: number[][] }> => { let sec = 0; { const s = new Sound(); s.wire(new OfflineAudioContext(2, 100, 44100)); sec = s.writeSong(w, bars); } const b = await rec(Math.ceil(sec) + 1, (s) => { s.writeSong(w, bars); }); return { r: measure(b), g: spectro(b, 240) }; },
});
document.title = 'ready';
