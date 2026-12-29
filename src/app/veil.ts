import type { Session } from '../core/session.ts';

type Project = (x: number, y: number) => [number, number];
interface Box { l: number; t: number; r: number; b: number }

/** 画面の表示やボタンの裏に、足場の面・危険物・主人公が来たら、その表示だけを薄くする */
export class Veil {
  private els: HTMLElement[];
  private boxes: Box[] = [];
  /** 検証用: 薄くした延べコマ数と、主人公に重なったコマ数 */
  readonly tally = { コマ: 0, 薄く: {} as Record<string, number>, 主人公: 0 };
  constructor(root: HTMLElement) { this.els = ['#count', '#pauseBtn', '#bL', '#bR', '#bF', '#bJ'].map((s) => root.querySelector<HTMLElement>(s)!); }

  /** 画面の大きさや操作方法が変わったら、置き場所を測り直す */
  measure(): void {
    this.boxes = this.els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  }

  update(s: Session, at: Project): void {
    const p = s.player, near = (x: number, w: number): boolean => Math.abs(x - p.x) < 26 + w / 2;
    const danger: Box[] = [], ground: Box[] = [], ends: Box[] = [];
    const add = (x: number, y: number, w: number, h: number): Box => { const [l, t] = at(x - w / 2, y + h / 2), [r, b] = at(x + w / 2, y - h / 2); return { l, t, r, b }; };
    // 足場は、主人公から見て着地できる側の面と、その下の縁の厚みまでを見る
    for (const q of s.level.platforms) if (near(q.x, q.w)) {
      const d0 = q.y > p.y ? -1 : 1, th = Math.min(q.h, 1.1), y = q.y + d0 * (q.h - th) / 2;
      ground.push(add(q.x, y, q.w, th));
      // 上の表示は、天井がただ通り過ぎるだけなら気にせず、着地の目印になる端だけを見る
      if (q.y > p.y) for (const d of [-1, 1]) ends.push(add(q.x + d * (q.w / 2 - 0.2), y, 0.4, th));
    }
    for (const h of s.level.hazards) if (near(h.x, h.w)) danger.push(add(h.x, h.y, h.w, h.h));
    const me = add(p.x, p.y, 1, 1);
    this.tally.コマ++;
    this.els.forEach((e, i) => {
      const b = this.boxes[i];
      if (!b || b.r <= b.l) return;
      const hit = (q: Box): boolean => q.l < b.r - 3 && q.r > b.l + 3 && q.t < b.b - 3 && q.b > b.t + 3;
      const mine = hit(me), on = mine || danger.some(hit) || (i < 2 ? ends : ground).some(hit);
      if (on) this.tally.薄く[e.id] = (this.tally.薄く[e.id] ?? 0) + 1;
      if (mine) this.tally.主人公++;
      e.classList.toggle('veil', on);
    });
  }
}
