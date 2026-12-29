/**
 * 描画の重さを、実際のフレーム時間を見て自動で上げ下げする。
 * 端末の画面更新そのものが遅い場合(省電力の30fpsなど)は、軽くしても速くならない。
 * そのときは画質を戻し、その速さをこの端末の上限として覚える。
 */
export class Quality {
  static readonly LEVELS = [2, 1.5, 1.25, 1, 0.8, 0.62];
  level = 0;
  private times: number[] = [];
  private bad = 0; private good = 0; private skip = 1;
  /** これより良くはならないと分かった、1コマの秒数 */
  private floor = 1 / 60;
  private trial: { from: number; mean: number } | null = null;
  private ceiling = 0;
  private dpr: () => number;
  onChange: (ratio: number, level: number) => void = () => {};
  constructor(dpr: () => number = () => devicePixelRatio || 1) { this.dpr = dpr; }
  get ratio(): number { return Math.min(this.dpr(), Quality.LEVELS[this.level]); }
  private set(l: number): void { this.level = l; this.bad = this.good = 0; this.skip = 1; this.times = []; this.onChange(this.ratio, l); }

  /** dt は前のフレームからの秒 */
  tick(dt: number): void {
    if (dt > 0.25) { this.times = []; return; }
    this.times.push(dt);
    if (this.times.length < 45) return;
    const mean = this.times.reduce((a, b) => a + b) / this.times.length;
    this.times = [];
    if (this.skip > 0) { this.skip--; return; }
    if (this.trial) {
      const t = this.trial;
      this.trial = null;
      if (mean > t.mean * 0.93) { this.floor = Math.min(mean, t.mean); this.set(t.from); return; }
    }
    if (mean > this.floor * 1.11) {
      this.good = 0;
      if (++this.bad >= 2 && this.level < Quality.LEVELS.length - 1) {
        // 画面の実寸より細かい段は、下げても変わらないので飛ばす
        let l = this.level + 1;
        while (l < Quality.LEVELS.length - 1 && Quality.LEVELS[l] >= this.ratio) l++;
        this.trial = { from: this.level, mean };
        this.ceiling = l;
        this.set(l);
      }
    } else {
      this.bad = 0;
      if (++this.good >= 40 && this.level > this.ceiling) this.set(this.level - 1);
    }
  }
}
