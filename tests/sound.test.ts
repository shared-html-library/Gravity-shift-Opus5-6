// 音の準備が、機器の出力周波数によらず通るか。音が使えなくてもゲームを止めないか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sound, guarded } from '../src/app/audio.ts';

class Buf { sampleRate: number; private d: Float32Array; constructor(o: { length: number; sampleRate: number }) { this.sampleRate = o.sampleRate; this.d = new Float32Array(o.length); } getChannelData(): Float32Array { return this.d; } }
Object.assign(globalThis, { AudioBuffer: Buf });

/** ブラウザと同じく、周波数の違う音を畳み込みに渡すと例外にする模擬 */
function fake(rate: number): any {
  const param = (): object => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (): any => new Proxy({ connect: (n: unknown) => n, start() {}, stop() {}, setPeriodicWave() {} } as any, { get(t, k) { return k in t ? t[k] : (t[k] = param()); }, set(t, k, v) { t[k] = v; return true; } });
  return new Proxy({ sampleRate: rate, currentTime: 0, state: 'running', destination: node(),
    createBuffer: (_: number, length: number, sampleRate: number) => new Buf({ length, sampleRate }),
    createConvolver: () => ({ connect: (n: unknown) => n, set buffer(b: Buf) { if (b.sampleRate !== rate) throw new Error(`周波数が違う ${b.sampleRate} ≠ ${rate}`); } }) } as any,
  { get(t, k) { return k in t ? t[k] : node; } });
}

for (const rate of [16000, 44100, 48000, 96000]) test(`出力${rate}Hzで音を準備し、鳴らせる`, () => {
  const s = new Sound(); s.wire(fake(rate)); s.ui('ok'); s.jump(); s.flip(-1); s.die(); s.goal();
});

test('音の準備に失敗しても、例外を外へ出さず無音で続く', () => {
  Object.assign(globalThis, { window: { AudioContext: 1 }, AudioContext: class { constructor() { throw new Error('機器なし'); } } });
  const warn = console.warn; let n = 0; console.warn = () => { n++; };
  try { const s = guarded(new Sound()); s.unlock(); s.unlock(); s.ui('ok'); s.play(1); s.reset(); s.flip(-1); s.goal(); assert.equal(n, 1); } finally { console.warn = warn; }
});
