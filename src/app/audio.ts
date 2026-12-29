// 音は全部その場で作る。陶器=減衰する共振の重ね合わせ、笛=倍音の少ない波と息の雑音。
const SR = 44100;
type Ctx = BaseAudioContext & { resume?: () => Promise<void>; suspend?: (at: number) => Promise<void> };

const rnd = (() => { let s = 1234567; return (): number => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; })();

function render(dur: number, fn: (t: number) => number, gain = 1): AudioBuffer {
  const n = Math.floor(dur * SR), b = new AudioBuffer({ length: n, sampleRate: SR, numberOfChannels: 1 }), d = b.getChannelData(0);
  const fade = Math.min(400, n / 4);
  let peak = 1e-6;
  for (let i = 0; i < n; i++) { d[i] = fn(i / SR) * Math.min(1, i / 40) * Math.min(1, (n - i) / fade); peak = Math.max(peak, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] *= gain / peak;
  return b;
}
/** 共振の束。[周波数比, 強さ, 減衰の秒] */
const modal = (f: number, parts: [number, number, number][], tap = 0): ((t: number) => number) => (t) => {
  let v = tap ? rnd() * tap * Math.exp(-t * 420) : 0;
  for (const [r, a, d] of parts) if (f * r < SR / 2.2) v += a * Math.sin(6.28318 * f * r * t) * Math.exp(-t / d);
  return v;
};
const BASE = 440;
const hz = (note: string): number => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note)!;
  const k = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((k - 69) / 12);
};

interface Song { bpm: number; beats: number; chords: string[][]; melody: string[]; drum: number; pluck: number[] }
// 旋律は「音名:拍」。r は休み
const SONGS: Record<number, Song> = {
  1: {
    bpm: 100, beats: 4, drum: 0.55, pluck: [0, 2, 1, 3, 2, 1, 3, 2],
    chords: [['D3', 'F#4', 'A4', 'D5'], ['C#3', 'E4', 'A4', 'C#5'], ['B2', 'F#4', 'B4', 'D5'], ['G2', 'D4', 'G4', 'B4'], ['D3', 'F#4', 'A4', 'D5'], ['A2', 'E4', 'A4', 'C#5'], ['G2', 'D4', 'G4', 'B4'], ['D3', 'F#4', 'A4', 'D5'],
      ['G2', 'D4', 'G4', 'B4'], ['A2', 'E4', 'A4', 'C#5'], ['F#2', 'C#4', 'F#4', 'A4'], ['B2', 'F#4', 'B4', 'D5'], ['G2', 'D4', 'G4', 'B4'], ['A2', 'E4', 'A4', 'C#5'], ['D3', 'F#4', 'A4', 'D5'], ['D3', 'F#4', 'A4', 'D5']],
    melody: ['F#5:2 A5:1 B5:1', 'A5:3 E5:1', 'D5:1.5 E5:.5 F#5:1 A5:1', 'B5:3 r:1', 'A5:1 F#5:1 D5:1 E5:1', 'E5:3 r:1', 'G5:1 F#5:1 E5:1 B4:1', 'D5:3 r:1',
      'B5:1.5 A5:.5 G5:1 B5:1', 'A5:2 E5:2', 'F#5:1 A5:1 C#6:1 A5:1', 'B5:3 r:1', 'G5:1 B5:1 D6:2', 'C#6:1 B5:1 A5:2', 'F#5:1 E5:1 D5:2', 'r:4'],
  },
  2: {
    bpm: 112, beats: 4, drum: 1, pluck: [0, 1, 2, 0, 3, 2, 1, 2],
    chords: [['E2', 'E4', 'G4', 'B4'], ['E2', 'E4', 'A4', 'B4'], ['C3', 'E4', 'G4', 'C5'], ['D3', 'D4', 'F#4', 'A4'], ['E2', 'E4', 'G4', 'B4'], ['G2', 'D4', 'G4', 'B4'], ['A2', 'E4', 'A4', 'C5'], ['B2', 'F#4', 'A4', 'B4']],
    melody: ['E5:1 G5:1 A5:2', 'B5:1.5 A5:.5 G5:2', 'E5:1 G5:1 C6:2', 'B5:1 A5:1 F#5:2', 'G5:1 A5:1 B5:2', 'D6:1.5 B5:.5 G5:2', 'A5:1 C6:1 B5:1 A5:1', 'B5:3 r:1'],
  },
  3: {
    bpm: 92, beats: 3, drum: 0.4, pluck: [0, 1, 2, 3, 2, 1],
    chords: [['F2', 'E4', 'A4', 'C5'], ['G2', 'D4', 'G4', 'B4'], ['E2', 'D4', 'G4', 'B4'], ['A2', 'E4', 'A4', 'C5'], ['F2', 'E4', 'A4', 'C5'], ['G2', 'D4', 'G4', 'B4'], ['C3', 'E4', 'G4', 'C5'], ['C3', 'D4', 'G4', 'B4']],
    melody: ['E5:3', 'D5:1 G5:2', 'B5:2 A5:1', 'C6:2 r:1', 'A5:1 C6:1 E6:1', 'D6:2 B5:1', 'G5:1 E5:1 C5:1', 'D5:2 r:1'],
  },
};

export interface Volumes { music: number; sfx: number }

export class Sound {
  volumes: Volumes = { music: 0.7, sfx: 0.8 };
  ctx: Ctx | null = null;
  private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private tone!: BiquadFilterNode; private wet!: GainNode;
  private buf!: Record<'clink' | 'bowl' | 'pluck' | 'tap' | 'udu' | 'noise' | 'shard', AudioBuffer>;
  private flute!: PeriodicWave;
  private song: Song | null = null;
  private world = 0;
  private bar = 0; private nextBar = 0; private pass = 0;
  private flipped = false;
  private timer = 0;
  private stepAlt = 0;
  private broken = false;

  /** 最初の操作で呼ぶ。スマホでは、これより前に音を出せない */
  unlock(): void {
    if (this.broken || !('AudioContext' in window)) return; // 音の機能がない環境でも、無音で遊べる
    if (!this.ctx) this.build();
    if (this.ctx!.state !== 'running') void this.ctx!.resume?.();
  }

  private build(): void {
    this.wire(new AudioContext({ latencyHint: 'interactive' }));
    this.timer = window.setInterval(() => this.schedule(), 25);
    if (this.world) this.play(this.world);
  }

  /** 音の経路を組む。検証では、録り出し用の OfflineAudioContext を渡す */
  wire(c: Ctx): void {
    this.ctx = c;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.16;
    this.master = c.createGain(); this.master.gain.value = 0.85;
    this.master.connect(limit).connect(c.destination);
    this.sfx = c.createGain(); this.music = c.createGain();
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 9000;
    this.sfx.connect(this.master); this.music.connect(this.tone).connect(this.master);
    // 大きな器の中にいるような残響。畳み込みは、機器の周波数(48000Hzなど)と同じ速さの音しか受け付けない
    const rate = c.sampleRate, k = SR / rate;
    const verb = c.createConvolver(), n = Math.floor(1.7 * rate), ir = c.createBuffer(2, n, rate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / rate; lp += (rnd() - lp) * (1 - (0.92 - 0.55 * Math.exp(-t * 1.6)) ** k); d[i] = lp * Math.exp(-t * 3.6); } }
    verb.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.55;
    this.wet.connect(verb).connect(this.master);
    const send = c.createGain(); send.gain.value = 0.30; this.music.connect(send).connect(verb);
    this.buf = {
      clink: render(0.7, modal(BASE, [[1, 1, 0.16], [2.76, 0.7, 0.10], [5.4, 0.45, 0.06], [8.93, 0.2, 0.03]], 0.5)),
      bowl: render(2.6, modal(BASE, [[1, 1, 1.0], [1.004, 0.5, 0.9], [2.71, 0.55, 0.55], [5.15, 0.28, 0.30], [8.1, 0.12, 0.14]], 0.15)),
      pluck: render(1.5, modal(BASE, [[1, 1, 0.48], [2.0, 0.22, 0.26], [3.93, 0.30, 0.12], [9.2, 0.10, 0.035]], 0.18)),
      tap: render(0.14, modal(BASE, [[1, 1, 0.022], [2.4, 0.6, 0.014], [4.7, 0.4, 0.008]], 0.7)),
      udu: render(0.6, (t) => Math.sin(6.28318 * (78 * t + 9.5 * (1 - Math.exp(-t * 26)) * 0.42)) * Math.exp(-t * 7.5) + rnd() * 0.25 * Math.exp(-t * 190)),
      noise: render(1.2, () => rnd()),
      shard: render(0.5, modal(BASE, [[1, 1, 0.05], [1.83, 0.9, 0.07], [3.17, 0.8, 0.04], [4.61, 0.6, 0.03], [6.9, 0.4, 0.02]], 0.9)),
    };
    this.flute = c.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.10, 0.075, 0.015, 0.012]));
    this.setVolumes(this.volumes);
  }

  setVolumes(v: Volumes): void {
    this.volumes = v;
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(v.music ** 1.6 * 0.62, this.ctx.currentTime, 0.04);
    this.sfx.gain.setTargetAtTime(v.sfx ** 1.6, this.ctx.currentTime, 0.04);
  }
  suspend(): void { void this.ctx?.suspend?.(0); }
  resume(): void { void this.ctx?.resume?.(); }

  private hit(name: keyof Sound['buf'], f: number, gain: number, o: { at?: number; out?: AudioNode; wet?: number; pan?: number } = {}): void {
    const c = this.ctx; if (!c) return;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.buf[name]; s.playbackRate.value = f / BASE; g.gain.value = gain;
    let tail: AudioNode = s.connect(g);
    if (o.pan) { const p = c.createStereoPanner(); p.pan.value = o.pan; tail = g.connect(p); }
    tail.connect(o.out ?? this.sfx);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet * (o.out ? 1 : this.volumes.sfx); tail.connect(w).connect(this.wet); }
    s.start(o.at ?? c.currentTime);
  }

  /** 土笛。f0 から f1 へなめらかに移る */
  private blow(f0: number, f1: number, dur: number, gain: number, o: { at?: number; out?: AudioNode; glide?: number; wet?: number; vib?: number } = {}): void {
    const c = this.ctx; if (!c) return;
    const t = o.at ?? c.currentTime, out = o.out ?? this.sfx;
    const osc = c.createOscillator(), g = c.createGain(), n = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    osc.setPeriodicWave(this.flute);
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + (o.glide ?? dur * 0.5));
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.1; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f1 * o.vib, t + Math.min(0.5, dur)); l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + dur + 0.1); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.014); g.gain.setTargetAtTime(gain * 0.78, t + 0.03, 0.05); g.gain.setTargetAtTime(0, t + dur * 0.72, dur * 0.12);
    n.buffer = this.buf.noise; n.loop = true; bp.type = 'bandpass'; bp.Q.value = 2.2; bp.frequency.value = f1 * 2.0;
    ng.gain.setValueAtTime(gain * 0.55, t); ng.gain.setTargetAtTime(gain * 0.09, t + 0.02, 0.03); ng.gain.setTargetAtTime(0, t + dur * 0.72, dur * 0.12);
    osc.connect(g).connect(out); n.connect(bp).connect(ng).connect(out);
    if (o.wet) { const w = c.createGain(); w.gain.value = o.wet * (o.out ? 1 : this.volumes.sfx); g.connect(w).connect(this.wet); }
    osc.start(t); n.start(t, Math.random()); osc.stop(t + dur + 0.1); n.stop(t + dur + 0.1);
  }
  private whoosh(f0: number, f1: number, dur: number, gain: number): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime, n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.buf.noise; n.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.25); g.gain.linearRampToValueAtTime(0, t + dur);
    n.connect(bp).connect(g).connect(this.sfx); n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }

  // ---- 効果音 ----
  private scale(i: number): number { return hz(({ 1: ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6'], 2: ['E5', 'G5', 'A5', 'B5', 'D6', 'E6'], 3: ['C5', 'E5', 'G5', 'A5', 'C6', 'E6'] } as Record<number, string[]>)[this.world || 1][i]); }
  step(): void { this.stepAlt ^= 1; this.hit('tap', (this.stepAlt ? 1180 : 1040) * (0.97 + Math.random() * 0.06), 0.15); }
  jump(): void { this.blow(this.scale(0) * 0.75, this.scale(3) * 0.75, 0.13, 0.30, { glide: 0.08 }); this.hit('tap', 700, 0.2); }
  flip(g: number): void {
    this.flipped = g === -1;
    if (this.ctx) this.tone.frequency.setTargetAtTime(this.flipped ? 2600 : 9000, this.ctx.currentTime, 0.12);
    const [a, b] = g === -1 ? [this.scale(1), this.scale(4)] : [this.scale(4), this.scale(1)];
    this.blow(a, b, 0.34, 0.30, { glide: 0.11, wet: 0.5, vib: 0.012 });
    this.hit('bowl', b / 2, 0.20, { wet: 0.5 });
    this.whoosh(g === -1 ? 400 : 2400, g === -1 ? 2600 : 420, 0.28, 0.20);
  }
  land(speed: number): void { const k = Math.min(1, speed / 20); this.hit('clink', 520 + 180 * (1 - k), 0.16 + 0.26 * k); this.hit('udu', 440, 0.10 + 0.25 * k); }
  dash(): void { this.whoosh(500, 3600, 0.38, 0.42); this.blow(this.scale(2), this.scale(5), 0.22, 0.16, { glide: 0.16 }); }
  die(): void { for (let i = 0; i < 9; i++) this.hit('shard', 620 + Math.random() * 1500, 0.32 * (1 - i * 0.07), { at: this.ctx ? this.ctx.currentTime + i * i * 0.0045 : 0, wet: 0.25, pan: Math.random() - 0.5 }); this.blow(560, 300, 0.24, 0.14); }
  mend(): void { [0, 2, 3, 5].forEach((n, i) => this.hit('pluck', this.scale(n) * 2, 0.10 + i * 0.02, { at: this.ctx ? this.ctx.currentTime + i * 0.045 : 0, wet: 0.35 })); }
  checkpoint(): void { [3, 5, 4].forEach((n, i) => this.hit('bowl', this.scale(n) * 2, 0.15 - i * 0.03, { at: this.ctx ? this.ctx.currentTime + i * 0.09 : 0, wet: 0.6 })); }
  shard(n: number): void { this.hit('bowl', this.scale(3), 0.22, { wet: 0.5 }); this.hit('bowl', this.scale(Math.min(5, 3 + n)) * 1.5, 0.20, { at: this.ctx ? this.ctx.currentTime + 0.08 : 0, wet: 0.6 }); }
  goal(): void {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + 0.05;
    [[0, 0, 0.18], [2, 0.18, 0.18], [3, 0.36, 0.18], [5, 0.54, 0.75]].forEach(([n, at, d]) => { this.blow(this.scale(n), this.scale(n), d, 0.24, { at: t + at, wet: 0.5, vib: d > 0.5 ? 0.012 : 0 }); this.hit('bowl', this.scale(n) / 2, 0.16, { at: t + at, wet: 0.4 }); });
  }
  ui(kind: 'move' | 'ok' | 'back'): void { this.hit(kind === 'move' ? 'tap' : 'clink', kind === 'ok' ? 990 : kind === 'back' ? 560 : 1250, kind === 'move' ? 0.2 : 0.34, { wet: 0.12 }); }

  // ---- 曲 ----
  play(world: number): void {
    if (this.world === world && this.song) return;
    this.world = world;
    if (!this.ctx) return;
    this.song = SONGS[world];
    this.bar = 0; this.pass = 0;
    this.nextBar = this.ctx.currentTime + 0.25;
  }
  calm(on: boolean): void { if (this.ctx) this.tone.frequency.setTargetAtTime(on ? 500 : this.flipped ? 2600 : 9000, this.ctx.currentTime, 0.1); }
  reset(): void { this.flipped = false; this.calm(false); }

  private schedule(): void {
    const c = this.ctx, s = this.song;
    if (!c || !s || c.state !== 'running') return;
    if (this.nextBar < c.currentTime - 0.5) this.nextBar = c.currentTime + 0.05;
    while (this.nextBar < c.currentTime + 0.12) {
      this.writeBar(s, this.nextBar);
      this.nextBar += s.beats * 60 / s.bpm;
      if (++this.bar >= s.chords.length) { this.bar = 0; this.pass++; }
    }
  }
  private writeBar(s: Song, t: number): void {
    const beat = 60 / s.bpm, ch = s.chords[this.bar], out = this.music, up = this.flipped ? 2 : 1;
    this.hit('bowl', hz(ch[0]), 0.19, { at: t, out });
    if (this.bar % 2) this.hit('bowl', hz(ch[0]) * 1.5, 0.08, { at: t + beat * (s.beats - 1), out });
    // 同じ形を繰り返すが、強弱と抜けを毎回少し変える
    s.pluck.forEach((k, i) => {
      if (i && Math.random() < 0.10) return;
      const f = hz(ch[k || (i ? 1 : 3)]) * up;
      this.hit('pluck', f, (i % 2 ? 0.20 : 0.27) * (0.85 + Math.random() * 0.3), { at: t + i * beat / 2 + Math.random() * 0.006, out, pan: (k - 1.5) * 0.25 });
    });
    if (s.drum && (this.pass > 0 || this.bar >= 4)) {
      const d = s.drum, u = (b: number, g: number, f = 440): void => this.hit('udu', f, g * d * 0.7, { at: t + b * beat, out });
      const h = (b: number, g: number): void => this.hit('tap', 2300, g * d, { at: t + b * beat, out, pan: 0.3 });
      if (s.beats === 4) { u(0, 0.5); u(1.5, 0.28, 560); u(2, 0.42); u(3.5, 0.22, 640); [0.5, 1, 2.5, 3].forEach((b) => h(b, 0.12)); if (d === 1) { u(2.75, 0.24, 700); h(1.75, 0.08); h(3.75, 0.08); } } else { u(0, 0.5); u(2, 0.25, 600); h(1, 0.12); h(1.5, 0.08); }
    }
    // 旋律は2回に1回だけ。続けて聞いても疲れないようにする
    if (this.pass % 2 === 1) {
      let b = 0;
      for (const n of s.melody[this.bar].split(' ')) {
        const [name, d] = n.split(':'), len = Number(d);
        if (name !== 'r') { const f = hz(name); this.blow(f, f, len * beat * 1.08, 0.13, { at: t + b * beat, out, vib: len > 1 ? 0.010 : 0, wet: 0.25 }); }
        b += len;
      }
    }
  }
  /** 検証用: 曲の最初から n 小節ぶんを、まとめて予約する */
  writeSong(world: number, n: number): number {
    const s = SONGS[world], len = s.beats * 60 / s.bpm;
    for (let i = 0; i < n; i++) { this.bar = i % s.chords.length; this.pass = Math.floor(i / s.chords.length); this.writeBar(s, 0.05 + i * len); }
    return n * len;
  }
  dispose(): void { clearInterval(this.timer); }
  /** 音が使えないと分かったら、以後は無音にする */
  silence(): void { this.dispose(); this.broken = true; this.ctx = null; }
}

/** 音の失敗でゲームを止めないための包み。どの呼び出しで失敗しても、無音にして続ける */
export function guarded(s: Sound): Sound {
  return new Proxy(s, {
    get(t, k) {
      const v = Reflect.get(t, k, t) as unknown;
      if (typeof v !== 'function') return v;
      return (...a: unknown[]): unknown => { try { return v.apply(t, a); } catch (e) { console.warn('音を使えないので、無音で続けます', e); t.silence(); return undefined; } };
    },
  });
}
