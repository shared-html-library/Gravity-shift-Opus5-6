import type { Input } from '../core/physics.ts';

export type Action = 'left' | 'right' | 'jump' | 'flip' | 'pause';
const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', KeyZ: 'jump',
  ShiftLeft: 'flip', ShiftRight: 'flip', KeyW: 'flip', ArrowUp: 'flip', KeyX: 'flip', Escape: 'pause', KeyP: 'pause',
};
export type Device = 'keyboard' | 'touch' | 'pad';

/** キーボード、タッチ、ゲームパッドを1つの入力にまとめる */
export class InputHub {
  device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
  enabled = false;
  onPause: () => void = () => {};
  onDevice: () => void = () => {};
  onMenu: (dx: number, dy: number, ok: boolean) => void = () => {};
  private held = new Map<string, Action>();
  private fresh = new Set<Action>();
  private padPrev = new Set<Action>();
  private padY = 0;
  private areas: { el: HTMLElement; action: Action }[] = [];

  constructor() {
    addEventListener('keydown', (e) => {
      const a = KEYS[e.code];
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      this.use('keyboard');
      if (a === 'pause') { if (!e.repeat) this.onPause(); return; }
      if (!this.enabled) return;
      e.preventDefault();
      if (!e.repeat) this.press(e.code, a);
    });
    addEventListener('keyup', (e) => this.release(e.code));
    addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => this.reset());
  }

  private use(d: Device): void { if (d !== this.device) { this.device = d; this.onDevice(); } }
  private press(id: string, a: Action): void {
    if (this.held.get(id) === a) return;
    if (![...this.held.values()].includes(a)) this.fresh.add(a);
    this.held.set(id, a);
    this.paint();
  }
  private release(id: string): void { if (this.held.delete(id)) this.paint(); }
  reset(): void { this.held.clear(); this.fresh.clear(); this.paint(); }

  /** 画面のボタン。指を滑らせて隣へ移っても反応し、指ごとに追うので同時押しできる */
  bindTouch(root: HTMLElement, buttons: Record<string, Action>): void {
    this.areas = Object.entries(buttons).map(([sel, action]) => ({ el: root.querySelector<HTMLElement>(sel)!, action }));
    const at = (e: PointerEvent): Action | null => {
      let best: Action | null = null, near = 34;
      for (const { el, action } of this.areas) {
        const r = el.getBoundingClientRect();
        const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
        const d = Math.hypot(dx, dy) + Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2) * 0.001;
        if (d < near) { near = d; best = action; }
      }
      return best;
    };
    const side = (a: Action): string => (a === 'left' || a === 'right' ? 'move' : 'act');
    const from = new Map<number, string>();
    root.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.use('touch');
      const a = at(e);
      if (!a) return;
      e.preventDefault();
      from.set(e.pointerId, side(a));
      this.press(`p${e.pointerId}`, a);
    });
    addEventListener('pointermove', (e) => {
      const group = from.get(e.pointerId);
      if (!group) return;
      const a = at(e), id = `p${e.pointerId}`;
      if (group === 'move') {
        // 移動は、指が少し外れても離すまで続ける
        const [l, r] = this.areas.filter((q) => side(q.action) === 'move').map((q) => q.el.getBoundingClientRect());
        this.held.delete(id);
        this.press(id, e.clientX < (l.right + r.left) / 2 ? 'left' : 'right');
      } else if (a && side(a) === group && this.held.get(id) !== a) { this.release(id); this.press(id, a); }
    });
    const end = (e: PointerEvent): void => { if (from.delete(e.pointerId)) this.release(`p${e.pointerId}`); };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  private paint(): void {
    const on = new Set(this.held.values());
    for (const { el, action } of this.areas) el.classList.toggle('on', on.has(action));
  }

  /** 毎フレーム1回。ゲームパッドは自分で見に行く必要がある */
  poll(): void {
    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    if (!pad) return;
    const now = new Set<Action>();
    const b = (i: number): boolean => !!pad.buttons[i]?.pressed;
    if (b(14) || pad.axes[0] < -0.4) now.add('left');
    if (b(15) || pad.axes[0] > 0.4) now.add('right');
    if (b(0)) now.add('jump');
    if (b(1) || b(2) || b(3) || b(5) || b(7)) now.add('flip');
    if (b(9)) now.add('pause');
    if (now.size) this.use('pad');
    const menu = !this.enabled;
    for (const a of now) if (!this.padPrev.has(a)) {
      if (a === 'pause') this.onPause();
      else if (!menu) this.press(`g${a}`, a);
      else if (a !== 'flip') this.onMenu(a === 'left' ? -1 : a === 'right' ? 1 : 0, 0, a === 'jump');
    }
    const dy = b(12) || pad.axes[1] < -0.5 ? -1 : b(13) || pad.axes[1] > 0.5 ? 1 : 0;
    if (menu && dy && dy !== this.padY) this.onMenu(0, dy, false);
    this.padY = dy;
    for (const a of this.padPrev) if (!now.has(a)) this.release(`g${a}`);
    this.padPrev = now;
  }

  /** 1ステップぶんの入力。押した瞬間の合図は1回だけ渡す */
  take(): Input {
    const on = new Set(this.held.values());
    const i = { left: on.has('left'), right: on.has('right'), jump: this.fresh.has('jump'), flip: this.fresh.has('flip') };
    this.fresh.clear();
    return i;
  }
}
