import * as THREE from 'three';

const FOV = 22;
export interface Shot { x: number; y: number; height: number }

/** 横スクロールのカメラ。上下は落ち着かせ、進む先を見せる。反転しても回さない */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 260);
  private x = 0; private y = 0; private look = 1.6; private h = 13.5; private vx = 0;
  private kickY = 0; private kickV = 0; private shake = 0; private zoom = 0;
  private aspect = 1;
  /** 画面の下を操作ボタンが占めるときに、見せたい範囲を上へずらす割合 */
  lift = 0;
  /** 横持ちの指操作。先の足場がボタンの裏に来ないよう、少し引いて上下の揺れも抑える */
  wide = false;
  /** この先でいちばん低い足場の面。横持ちでは、ここがボタンより上に見えるまで下げる */
  floor = Infinity;
  /** 揺れと寄り引きを控える設定 */
  calm = false;

  resize(w: number, h: number): void {
    this.aspect = w / h;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }
  get viewHeight(): number { return Math.min(34, Math.max(this.wide ? 14.4 : 12.8, 14.8 / this.aspect)); }

  /** 進む先を見せる量。縦画面では主人公をより端へ寄せる */
  private get ahead(): number { const w = this.viewHeight * this.aspect; return Math.min(3.8, w * (this.aspect < 1 ? 0.31 : 0.22)); }

  snap(x: number, y: number, g: number, facing = 1): void { this.look = this.ahead * facing; this.x = x + this.look; this.y = this.yFor(y, g); this.vx = 0; this.h = this.viewHeight; }
  private yFor(y: number, g: number): number { return y * (this.wide ? 0.36 : 0.45) - g * 0.30; }
  kick(v: number): void { if (!this.calm) this.kickV += v; }
  bump(z: number): void { if (!this.calm) this.zoom = Math.max(this.zoom, z); }
  hit(s: number): void { if (!this.calm) this.shake = Math.max(this.shake, s); }

  /** 遊んでいる間の追従 */
  follow(dt: number, p: { x: number; y: number; vx: number; g: number; facing: number }): void {
    const fast = Math.min(this.aspect < 1 ? 1.9 : 2.2, Math.max(0, Math.abs(p.vx) - 8) * 0.13);
    const want = this.ahead * p.facing + fast * Math.sign(p.vx);
    this.look += (want - this.look) * (1 - Math.exp(-dt * (fast > 0.3 ? 5 : 2.2)));
    this.x += (p.x + this.look - this.x) * (1 - Math.exp(-dt * 11));
    // 足場を厚みごとボタンの上に収める。ただし主人公が上の表示に近づくほどは下げない
    const top = this.wide && p.g === 1 ? Math.max(this.floor + (0.10 + this.lift) * this.viewHeight, p.y - (0.27 - this.lift) * this.viewHeight) : Infinity;
    const base = this.yFor(p.y, p.g);
    this.y += (Math.min(base, top) - this.y) * (1 - Math.exp(-dt * (top < base && top < this.y ? 7 : 3.6)));
    this.h += (this.viewHeight - this.h) * (1 - Math.exp(-dt * 4));
    this.apply(dt, this.lift);
  }

  /** 題名やクリアの寄りの構図 */
  frame(dt: number, s: Shot, speed = 3): void {
    const k = 1 - Math.exp(-dt * speed);
    this.x += (s.x - this.x) * k; this.y += (s.y - this.y) * k; this.h += (s.height - this.h) * k;
    this.apply(dt, 0);
  }
  cut(s: Shot): void { this.x = s.x; this.y = s.y; this.h = s.height; this.apply(0, 0); }

  private apply(dt: number, lift: number): void {
    this.kickV += (-150 * this.kickY - 15 * this.kickV) * dt;
    this.kickY += this.kickV * dt;
    this.shake *= Math.exp(-dt * 9);
    this.zoom *= Math.exp(-dt * 6);
    const t = performance.now() * 0.045;
    const h = this.h * (1 - this.zoom);
    const z = h / 2 / Math.tan(FOV * Math.PI / 360);
    const x = this.x + Math.sin(t * 1.7) * this.shake, y = this.y + this.kickY + Math.cos(t * 2.3) * this.shake - lift * h;
    // わずかに見下ろし(反転中は見上げ)て、足場の面を見せる
    this.camera.position.set(x, y + 0.6, z);
    this.camera.lookAt(x, y, 0);
    void this.vx;
  }
}
