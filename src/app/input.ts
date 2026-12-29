import type { Input } from '../core/physics.ts';

export type Action = 'left' | 'right' | 'jump' | 'flip' | 'pause';
const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', KeyZ: 'jump',
  ShiftLeft: 'flip', ShiftRight: 'flip', KeyW: 'flip', ArrowUp: 'flip', KeyX: 'flip', Escape: 'pause', KeyP: 'pause',
};
/** 補助ソフトなどを通ると、キーの位置(code)が空で届くことがある。そのときは文字のほうで見分ける */
const BY_KEY: Record<string, string> = { ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ' ': 'Space', Shift: 'ShiftLeft', Escape: 'Escape', a: 'KeyA', d: 'KeyD', w: 'KeyW', x: 'KeyX', z: 'KeyZ', p: 'KeyP' };
const codeOf = (e: KeyboardEvent): string => e.code || BY_KEY[e.key?.length === 1 ? e.key.toLowerCase() : e.key] || '';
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
  /** 一度は中央に戻ったスティック。戻らないものは、壊れているか別の種類の機器なので使わない */
  private centered = new Set<number>();
  /** いま繰り返しが届いているキー。繰り返しが急に途絶えたら、離した知らせを取りこぼしたとみなす */
  private rep: { code: string; at: number; gap: number; n: number } | null = null;
  /** 最後に押したキー。まだ繰り返しが届いていない */
  private wait: { code: string; at: number } | null = null;
  /** この環境で、押してから繰り返しが始まるまでの時間と、繰り返しの間隔。一度も見ていなければ 0 */
  private delay = 0;
  private gap = 0;
  private lost = new Set<string>();
  /** 直前の操作の記録。端末の中だけに置き、送らない。遊ぶのに使わないキーは、名前を残さない */
  private log: string[] = [];
  private polled = 0;
  private fingers = new Map<number, string>();
  private areas: { el: HTMLElement; action: Action }[] = [];

  constructor() {
    addEventListener('keydown', (e) => {
      const code = codeOf(e), a = KEYS[code];
      this.note(e.repeat ? '繰返' : '押す', a ? code : '他のキー', a && !e.code ? '位置なし' : '');
      this.track(code, e.repeat);
      if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      this.use('keyboard');
      if (a === 'pause') { if (!e.repeat) this.onPause(); return; }
      if (!this.enabled) return;
      e.preventDefault();
      // 離した知らせが抜けたまま、もう一度押された場合も、新しく押したものとして扱う
      if (!e.repeat) { this.release(code); this.press(code, a); }
      else if (this.lost.delete(code)) this.press(code, a);
    }, true);
    // ほかの処理に止められる前に受け取る
    addEventListener('keyup', (e) => {
      const code = codeOf(e);
      this.note('離す', KEYS[code] ? code : '他のキー', KEYS[code] && !e.code ? '位置なし' : '');
      this.rep = this.wait = null; this.lost.delete(code); this.release(code);
      // 左右どちらのシフトか分からないときは、両方を離す
      if (!e.code && code === 'ShiftLeft') this.release('ShiftRight');
    }, true);
    addEventListener('blur', () => { this.note('画面', '対象から外れた'); this.reset(); });
    document.addEventListener('visibilitychange', () => this.reset());
  }

  private track(code: string, repeat: boolean): void {
    const now = performance.now(), r = this.rep;
    if (!repeat) { this.rep = null; this.wait = { code, at: now }; this.lost.delete(code); return; }
    if (this.wait?.code === code) this.delay = Math.max(this.delay * 0.9, now - this.wait.at);
    this.wait = null;
    if (r?.code === code) { r.gap = Math.max(r.gap * 0.8, now - r.at); r.at = now; r.n++; if (r.n > 2) this.gap = r.gap; }
    else this.rep = { code, at: now, gap: this.gap, n: 1 };
  }
  /** 離した知らせが届かなかったキーを見つけて離す。間違いでも、次の繰り返しで押し直される */
  private sweep(): void {
    const now = performance.now(), late = now - this.polled > 120;
    this.polled = now;
    const keys = [...this.held.keys()].filter((k) => k in KEYS);
    if (!keys.length || late) return;
    if (!document.hasFocus()) { for (const k of keys) this.release(k); return; }
    const drop = (code: string): void => { this.note('自動', code, '離したとみなす'); this.doubt(code); this.rep = this.wait = null; };
    const r = this.rep, w = this.wait;
    // 続いていた繰り返しが途絶えた
    if (r && (r.n > 2 || this.gap) && this.held.has(r.code) && now - r.at > Math.max(300, r.gap * 4)) drop(r.code);
    // 最後に押したキーなのに、始まるはずの繰り返しが始まらない。短く押して、離した知らせが抜けた場合
    else if (w && this.delay && this.held.has(w.code) && now - w.at > Math.max(this.delay * 1.6, this.delay + 250)) drop(w.code);
  }

  /** いったん離し、移動だけは次の繰り返しで押し直す。跳ぶと反転を押し直すと、押していないのに動くことになる */
  private doubt(code: string): void {
    const a = KEYS[code];
    this.release(code);
    if (a === 'left' || a === 'right') this.lost.add(code);
  }
  /** 割れたとき、キーの押しっぱなしを白紙に戻す。割れた後に押したキーは、復活してすぐ効く */
  recheck(why: string): void {
    this.note('場面', why);
    for (const k of [...this.held.keys()]) if (k in KEYS) this.doubt(k);
  }

  /** 調べるときの目印を、操作の記録に残す */
  mark(what: string): void { this.note('場面', what); }
  private note(kind: string, code: string, more = ''): void {
    const t = (performance.now() / 1000).toFixed(3), last = this.log.at(-1);
    // 繰り返しは、最後の1つだけ残す
    if (kind === '繰返' && last?.includes(` 繰返 ${code}`)) this.log.pop();
    this.log.push(`${t} ${kind} ${code}${more && ` (${more})`}`);
    if (this.log.length > 80) this.log.shift();
  }
  /** 移動が残る不具合を調べるための記録 */
  report(): string {
    return [`今 ${(performance.now() / 1000).toFixed(3)} / 押されている扱い: ${[...this.held].map(([k, v]) => `${k}=${v}`).join(' ') || 'なし'}`, `繰り返し: 始まりまで${Math.round(this.delay)}ms 間隔${Math.round(this.gap)}ms / 操作: ${this.device}`, ...this.log].join('\n');
  }

  private use(d: Device): void { if (d !== this.device) { this.device = d; this.onDevice(); } }
  private press(id: string, a: Action): void {
    if (this.held.get(id) === a) return;
    if (![...this.held.values()].includes(a)) this.fresh.add(a);
    this.held.set(id, a);
    this.paint();
  }
  private release(id: string): void { if (this.held.delete(id)) this.paint(); }
  reset(): void { this.rep = this.wait = null; this.lost.clear(); this.held.clear(); this.fresh.clear(); this.paint(); }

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
    const from = this.fingers;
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
      if (!group || !this.enabled) return;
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
    // 画面から指が全部離れたのに残っているものがあれば、離したことにする
    const none = (e: TouchEvent): void => { if (!e.touches.length) for (const id of [...from.keys()]) { from.delete(id); this.release(`p${id}`); } };
    addEventListener('touchend', none);
    addEventListener('touchcancel', none);
  }

  private paint(): void {
    const on = new Set(this.held.values());
    for (const { el, action } of this.areas) el.classList.toggle('on', on.has(action));
  }

  /** 毎フレーム1回。ゲームパッドは自分で見に行く必要がある */
  poll(): void {
    this.sweep();
    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    if (!pad) {
      // 倒したまま接続が切れても、動き続けないようにする
      for (const a of this.padPrev) this.release(`g${a}`);
      this.padPrev.clear(); this.padY = 0; this.centered.clear();
      return;
    }
    const axis = (i: number): number => { const v = pad.axes[i] ?? 0; if (Math.abs(v) < 0.3) this.centered.add(i); return this.centered.has(i) ? v : 0; };
    const sx = axis(0), sy = axis(1);
    const now = new Set<Action>();
    const b = (i: number): boolean => !!pad.buttons[i]?.pressed;
    if (b(14) || sx < -0.4) now.add('left');
    if (b(15) || sx > 0.4) now.add('right');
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
    const dy = b(12) || sy < -0.5 ? -1 : b(13) || sy > 0.5 ? 1 : 0;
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
