import { STAGES, type HintKind } from '../core/stages.ts';
import { dish, ICON, logo, pot, shardIcon } from './icons.ts';
import { earned, MEDALS, type Medal } from './medals.ts';
import type { Device } from './input.ts';
import { RULES, unlocked, type Save } from './save.ts';
import type { Rule } from '../core/session.ts';

export type Screen = 'title' | 'shelf' | 'play' | 'pause' | 'clear' | 'credits' | 'medals';
export type Command = 'start' | 'shelf' | 'title' | 'resume' | 'retry' | 'next' | 'credits' | 'medals' | 'pause' | 'full' | `stage:${number}` | `rule:${Rule}`;
export interface ClearInfo { index: number; time: number; best: boolean; shards: boolean[]; misses: number }

/** 無傷の通しの結果。index は最後にいた面 */
export interface RunInfo { index: number; done: boolean; time: number; best: boolean; shards: number; reach: number }
const RULE: Record<Rule, { name: string; note: string }> = {
  normal: { name: 'ふつう', note: '割れても、最後に鳴らした風鈴から戻ります' },
  bare: { name: '風鈴なし', note: '風鈴がありません。割れたら、その面の初めから' },
  flawless: { name: '無傷', note: '6面を続けて。一度でも割れたら、1面から' },
};

export const clock = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const item = (cmd: Command, text: string, main = false): string => `<button class="item${main ? ' main' : ''}" data-cmd="${cmd}">${text}</button>`;

export class Ui {
  screen: Screen = 'title';
  onCommand: (c: Command) => void = () => {};
  onSound: (k: 'move' | 'ok' | 'back') => void = () => {};
  onSetting: () => void = () => {};
  private save: Save;
  /** 遊び方と、無傷では今の面。欠片の数の右に添える */
  private badge = '';

  constructor(root: HTMLElement, save: Save) {
    this.save = save;
    root.innerHTML = `
    <section class="screen" id="hud"><div class="count" id="count"></div><button class="round" id="pauseBtn" data-cmd="pause" aria-label="止める">${ICON.pause}</button></section>
    <div id="hints"></div><div id="stageName"></div>
    <div id="touch"><div class="pad" id="bL">${ICON.left}</div><div class="pad" id="bR">${ICON.right}</div><div class="pad" id="bJ">${ICON.jump}</div><div class="pad" id="bF">${ICON.flip}</div></div>
    <section class="screen" id="title">${logo()}<p class="lead">飛べない土笛の鳥が、空へ落ちる</p><div id="seal"></div><div class="menu">${item('start', 'はじめる', true)}${item('shelf', '器の棚')}</div></section>
    <section class="screen" id="shelf"><div class="bar"><button class="round" data-cmd="title" aria-label="戻る">${ICON.left}</button><h2>器の棚</h2><div class="rules" role="group" aria-label="遊び方"></div><p class="ruleNote"></p><button class="medalBtn" data-cmd="medals"></button></div><div class="shelves"></div></section>
    <section class="screen center" id="medals"><div class="plate"><h2>実績の豆皿</h2><ul></ul><div class="menu">${item('shelf', '器の棚へ', true)}</div></div></section>
    <section class="screen center" id="pause"><div class="plate"><h2>ひと休み</h2><div class="cols"><div class="menu">${item('resume', 'つづける', true)}${item('retry', '初めから')}${item('shelf', '器の棚へ')}<p class="note">ここでやめるか、画面を閉じると、次は1面からです</p></div><hr class="rule"><div>
      <div class="row"><label for="vm">曲</label><input id="vm" type="range" min="0" max="1" step="0.1"></div><div class="row"><label for="vs">効果音</label><input id="vs" type="range" min="0" max="1" step="0.1"></div>
      <div class="row"><span id="calmL">揺れを控える</span><button class="switch" id="calm" aria-labelledby="calmL"></button></div>${document.fullscreenEnabled ? `<div class="row"><span>画面いっぱいに表示</span><button class="round" data-cmd="full" aria-label="全画面">${ICON.full}</button></div>` : ''}</div></div></div></section>
    <section class="screen" id="clear"><div class="plate"><h2></h2><dl class="facts"></dl><div class="menu"></div></div></section>
    <section class="screen center" id="credits"><div class="plate"><h2>ありがとう</h2><p>6つの器が、すべて焼き上がりました。</p><p>絵、動き、音、曲、ステージは、すべてこのゲームのためにAI（Claude）が作りました。</p><p>書体: Zen Antique Soft（SIL OFL 1.1）<br>描画: three.js（MIT）</p><div class="menu">${item('shelf', '器の棚へ', true)}</div></div></section>
    <div id="toast" role="status"></div>`;
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
      if (!b) return;
      const c = b.dataset.cmd as Command;
      this.onSound(c === 'title' || c === 'resume' ? 'back' : 'ok');
      if (c.startsWith('rule:')) { this.onCommand(c); $(`[data-cmd="${c}"]`).focus(); return; }
      b.blur();
      this.onCommand(c);
    });
    addEventListener('keydown', (e) => this.key(e));
    for (const [id, k] of [['#vm', 'music'], ['#vs', 'sfx']] as const) {
      const el = $<HTMLInputElement>(id);
      el.value = String(save[k]); el.style.setProperty('--v', el.value);
      el.addEventListener('input', () => { save[k] = Number(el.value); el.style.setProperty('--v', el.value); this.onSetting(); if (k === 'sfx') this.onSound('ok'); });
    }
    const calm = $('#calm');
    calm.setAttribute('aria-pressed', String(save.calm));
    calm.addEventListener('click', () => { save.calm = !save.calm; calm.setAttribute('aria-pressed', String(save.calm)); this.onSound('ok'); this.onSetting(); });
  }

  setDevice(d: Device): void {
    document.body.classList.toggle('touch', d === 'touch');
    $('#hints').querySelectorAll<HTMLElement>('.hint').forEach((h) => { h.innerHTML = this.hintBody(h.dataset.kind as HintKind, d); });
  }

  show(s: Screen): void {
    this.screen = s;
    for (const id of ['title', 'shelf', 'pause', 'clear', 'credits', 'medals']) $(`#${id}`).classList.toggle('show', id === s || (id === 'shelf' && s === 'medals'));
    $('#hud').classList.toggle('show', s === 'play');
    $('#touch').classList.toggle('show', s === 'play');
    $('#hints').style.display = s === 'play' ? '' : 'none';
    const rule = this.save.rule;
    if (s === 'title') $('#title [data-cmd=start]').innerHTML = rule === 'flawless' ? '無傷に挑む' : `${this.save.stages[0].clear || this.save.last ? 'つづきから' : 'はじめる'}${rule === 'bare' ? '<small>風鈴なし</small>' : ''}`;
    if (s === 'title') { const r = this.save.run; $('#seal').innerHTML = r.clear ? `<b>無傷</b>${clock(r.best)}` : ''; }
    if (s === 'pause') { $('#pause [data-cmd=retry]').textContent = rule === 'flawless' ? '1面から' : '初めから'; $('#pause .note').hidden = rule !== 'flawless'; }
    if (s === 'shelf') this.fillShelf();
    if (s === 'medals') { const got = earned(this.save); $('#medals ul').innerHTML = MEDALS.map((m, i) => `<li class="${got[i] ? 'got' : ''}">${dish(m.art, got[i])}<div><b>${m.name}</b><span>${m.how}</span></div></li>`).join(''); }
    $('#toast').classList.toggle('low', s === 'shelf' || s === 'medals');
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.toast();
  }

  fillShelf(): void {
    const { rule, run, bare, stages } = this.save;
    const done: Record<Rule, boolean> = { normal: stages.every((r) => r.clear), bare: bare.every((r) => r.clear), flawless: run.clear };
    $('.rules').innerHTML = RULES.map((k) => `<button data-cmd="rule:${k}" aria-pressed="${k === rule}">${RULE[k].name}${done[k] ? `<i>${ICON.check}</i>` : ''}</button>`).join('');
    $('.ruleNote').textContent = RULE[rule].note;
    const got = earned(this.save), n = got.filter(Boolean).length;
    $('.medalBtn').innerHTML = `${dish(MEDALS[4].art, n > 0)}<span>実績</span>${n}/${MEDALS.length}`;
    $('.medalBtn').setAttribute('aria-label', `実績の豆皿 ${MEDALS.length}枚のうち${n}枚`);
    if (rule === 'flawless') {
      // 始められるのは1面だけ。届いたところまでの器が見える
      $('.shelves').innerHTML = STAGES.map((d, i) => {
        const seen = i <= Math.max(0, run.reach), state = run.clear ? 'clear' : seen ? 'open' : 'locked';
        const text = i ? (seen ? d.name : '？') : run.clear ? `1面から<small>${clock(run.best)}</small>` : '1面から';
        return `<button class="vessel${i ? '' : ' next'}" data-cmd="stage:${i}" ${i ? 'disabled' : ''} aria-label="${i ? (seen ? d.name : 'まだ届いていない器') : '1面から挑む'}">${pot(i, state, [false, false, false], run.clear)}<span class="label">${text}</span></button>`;
      }).join('');
      return;
    }
    const list = rule === 'bare' ? bare : stages;
    // 次に遊ぶ器の名札を、主ボタンと同じ藍で塗る
    const next = STAGES.findIndex((_, i) => unlocked(this.save, i) && !list[i].clear);
    $('.shelves').innerHTML = STAGES.map((d, i) => {
      const r = list[i], open = unlocked(this.save, i);
      return `<button class="vessel${i === next ? ' next' : ''}" data-cmd="stage:${i}" ${open ? '' : 'disabled'} aria-label="${open ? d.name : 'まだ開いていない器'}">${pot(i, !open ? 'locked' : r.clear ? 'clear' : 'open', r.shards)}<span class="label">${open ? d.name : '？'}${r.best ? `<small>${clock(r.best)}</small>` : ''}</span></button>`;
    }).join('');
  }

  enterStage(i: number, device: Device): void {
    const n = $('#stageName');
    n.textContent = STAGES[i].name;
    n.classList.remove('on'); void n.offsetWidth; n.classList.add('on');
    const rule = this.save.rule;
    this.badge = rule === 'normal' ? '' : `<span class="badge">${RULE[rule].name}${rule === 'flawless' ? ` ${i + 1}/${STAGES.length}` : ''}</span>`;
    this.count([false, false, false]);
    $('#hints').innerHTML = (rule === 'normal' ? STAGES[i].hints : []).map((h) => `<div class="hint" data-kind="${h.kind}">${this.hintBody(h.kind, device)}</div>`).join('');
  }
  private hintBody(kind: HintKind, d: Device): string {
    // 駆ける帯は「乗って、跳ぶ」の順に見せる
    if (kind === 'dash') return `<span class="teal">${ICON.dash}</span>${this.hintBody('jump', d)}`;
    if (d === 'touch') return kind === 'move' ? `<span class="disc">${ICON.left}</span><span class="disc">${ICON.right}</span>` : `<span class="disc">${ICON[kind]}</span>`;
    if (d === 'pad') return kind === 'move' ? ICON.move : `<span class="disc">${kind === 'jump' ? 'A' : 'B'}</span>${ICON[kind]}`;
    const k = kind === 'move' ? `<span class="key">${ICON.left}</span><span class="key">${ICON.right}</span>` : kind === 'jump' ? '<span class="key">Space</span>' : `<span class="key">↑</span>`;
    return k + (kind === 'move' ? '' : ICON[kind]);
  }
  /** 絵の手引きを、ステージの中の決まった場所に貼り付ける */
  hints(i: number, x: number, y: number, project: (x: number, y: number) => [number, number]): void {
    const els = $('#hints').children;
    STAGES[i].hints.forEach((h, k) => {
      const el = els[k] as HTMLElement;
      if (!el) return;
      const on = x > h.x - 9 && x < h.until;
      el.classList.toggle('on', on);
      const [sx, sy] = project(h.x, h.y), [bx, by] = project(x, y);
      // 主人公に重なるあいだは透かして、動きを隠さない
      el.classList.toggle('near', Math.abs(sx - bx) < 88 && Math.abs(sy - by) < 56);
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
    });
  }
  count(s: boolean[], pop = -1): void {
    $('#count').innerHTML = s.map((v) => shardIcon(v)).join('') + this.badge;
    const el = $('#count').children[pop];
    if (el) { el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 180); }
  }
  hideControls(): void { $('#touch').classList.remove('show'); $('#hud').classList.remove('show'); }
  flipReady(ok: boolean): void { $('#bF').classList.toggle('used', !ok); }

  clear(c: ClearInfo): void {
    $('#clear h2').textContent = c.index === STAGES.length - 1 ? '空へ、落ちた' : '焼き上がり';
    $('#clear .facts').innerHTML = `<dt>器</dt><dd>${STAGES[c.index].name}</dd><dt>時間</dt><dd>${c.best ? '<span class="best">最速</span> ' : ''}${clock(c.time)}</dd><dt>金の欠片</dt><dd class="count">${c.shards.map(shardIcon).join('')}</dd><dt>継いだ数</dt><dd>${c.misses}</dd>`;
    $('#clear .menu').innerHTML = (c.index === STAGES.length - 1 ? item('credits', 'おわりに', true) : item('next', '次の器へ', true)) + item('retry', 'もう一度') + item('shelf', '器の棚へ');
    this.show('clear');
  }

  /** 無傷の通しが終わったとき。割れた場合も、すぐ挑み直せる */
  runEnd(c: RunInfo): void {
    const n = STAGES.length;
    $('#clear h2').textContent = c.done ? '無傷で、空へ' : '割れた';
    $('#clear .facts').innerHTML = c.done
      ? `<dt>6面の時間</dt><dd>${c.best ? '<span class="best">最速</span> ' : ''}${clock(c.time)}</dd><dt>金の欠片</dt><dd>${c.shards}/${n * 3}</dd><dt>割れた数</dt><dd>0</dd>`
      : `<dt>届いた器</dt><dd>${c.index + 1}/${n}</dd><dt>いちばん遠く</dt><dd>${c.reach + 1}/${n}</dd><dt>時間</dt><dd>${clock(c.time)}</dd>`;
    $('#clear .menu').innerHTML = (c.done ? item('credits', 'おわりに', true) : '') + item('retry', '1面から', !c.done) + item('shelf', '器の棚へ');
    this.show('clear');
  }

  /** 手に入れた豆皿を、1枚ずつ差し出す。遊んでいる間は足場を隠さないよう、次に手が空く画面まで待つ */
  private queue: Medal[] = [];
  private toastTimer = 0;
  onAward: () => void = () => {};
  award(list: Medal[]): void { this.queue.push(...list); this.toast(); }
  private toast(): void {
    const el = $('#toast');
    if (this.screen === 'play' || this.screen === 'pause') { clearTimeout(this.toastTimer); this.toastTimer = 0; el.classList.remove('on'); return; }
    if (this.toastTimer || !this.queue.length) return;
    const m = this.queue.shift()!;
    el.innerHTML = `${dish(m.art, true)}<div><small>実績の豆皿</small>${m.name}</div>`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    this.onAward();
    this.toastTimer = window.setTimeout(() => { this.toastTimer = 0; el.classList.remove('on'); this.toast(); }, 2700);
  }

  private targets(): HTMLElement[] { return this.screen === 'play' ? [] : [...document.querySelectorAll<HTMLElement>(`#${this.screen} button:not([disabled]), #${this.screen} input`)]; }
  /** 矢印の向きにある、いちばん近いものへ移る */
  move(dx: number, dy: number): void {
    const list = this.targets(), now = document.activeElement as HTMLElement;
    if (!list.length) return;
    if (!list.includes(now)) { (list.find((e) => e.classList.contains('main')) ?? list.find((e) => e.classList.contains('vessel')) ?? list[0]).focus(); this.onSound('move'); return; }
    const c = (e: HTMLElement): [number, number] => { const r = e.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
    const [x, y] = c(now);
    let best: HTMLElement | null = null, score = 1e9;
    for (const e of list) { if (e === now) continue; const [a, b] = c(e), f = (a - x) * dx + (b - y) * dy, s = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (f > 6 && f + s * 2 < score) { score = f + s * 2; best = e; } }
    if (best) { best.focus(); this.onSound('move'); }
  }
  press(): void { const a = document.activeElement as HTMLElement; if (this.targets().includes(a)) a.click(); else this.confirm(); }
  private confirm(): void { this.targets().find((e) => e.classList.contains('main'))?.click(); }
  goBack(): void { const c: Partial<Record<Screen, Command>> = { shelf: 'title', pause: 'resume', credits: 'shelf', clear: 'shelf', medals: 'shelf' }; const k = c[this.screen]; if (k) { this.onSound('back'); this.onCommand(k); } }

  private key(e: KeyboardEvent): void {
    if (this.screen === 'play') return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const range = (document.activeElement as HTMLElement)?.tagName === 'INPUT';
    if (d) { if (range && d[0]) return; e.preventDefault(); this.move(d[0], d[1]); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !this.targets().includes(document.activeElement as HTMLElement)) { e.preventDefault(); this.confirm(); }
  }
}
