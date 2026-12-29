/** 画面の切り替え。釉が上から流れ落ちて画面を覆い、そのまま下へ流れきる */
export class Wipe {
  private el: SVGSVGElement;
  private paths: SVGPathElement[];
  private lag: number[] = [];
  busy = false;
  constructor(root: HTMLElement) {
    root.insertAdjacentHTML('beforeend', '<svg id="wipe" viewBox="0 0 100 100" preserveAspectRatio="none"><path fill="#6fbfab"/><path fill="#cfe5d8"/><path fill="#fbfaf1"/></svg>');
    this.el = root.querySelector('#wipe')!;
    this.paths = [...this.el.querySelectorAll('path')];
  }
  private edge(t: number, layer: number): number[] {
    return this.lag.map((l, i) => { const q = Math.min(1, Math.max(0, (t - l * 0.34 - layer * 0.07) / 0.52)); return (q * q * (3 - 2 * q)) * 124 - 12 + Math.sin(i * 2.1 + layer) * 3; });
  }
  private line(y: number[], back = false): string {
    const n = y.length - 1, at = (i: number): [number, number] => [i / n * 100, y[i]];
    const idx = back ? [...y.keys()].reverse() : [...y.keys()];
    let d = '';
    for (let k = 0; k < idx.length - 1; k++) { const [x0, y0] = at(idx[k]), [x1, y1] = at(idx[k + 1]), m = (x0 + x1) / 2; d += `C${m} ${y0} ${m} ${y1} ${x1} ${y1}`; }
    return d;
  }
  private draw(a: number, b: number): void {
    this.paths.forEach((p, k) => {
      const lo = this.edge(a, k), hi = this.edge(b, 2 - k);
      p.setAttribute('d', `M0 ${lo[0]}${this.line(lo)}L100 ${hi[hi.length - 1]}${this.line(hi, true)}Z`);
    });
  }
  private run(ms: number, f: (t: number) => void): Promise<void> {
    return new Promise((ok) => { const t0 = performance.now(); const go = (): void => { const t = Math.min(1, (performance.now() - t0) / ms); f(t); if (t < 1) requestAnimationFrame(go); else ok(); }; go(); });
  }
  /** 覆いきったところで swap を呼び、画面を入れ替える */
  async through(swap: () => void | Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.lag = Array.from({ length: 13 }, (_, i) => (Math.sin(i * 4.7 + Math.random() * 2) + 1) / 2);
    this.el.style.display = 'block';
    await this.run(430, (t) => this.draw(t, -1));
    // 入れ替えに失敗しても、覆ったまま固まらせない
    let failed: unknown;
    try { await swap(); } catch (e) { failed = e; }
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    this.busy = false;
    await this.run(470, (t) => this.draw(1, t));
    if (!this.busy) this.el.style.display = 'none';
    if (failed) throw failed;
  }
}
