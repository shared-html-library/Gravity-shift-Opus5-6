import { STAGES, type HintKind } from '../core/stages.ts';
import { dish, ICON, logo, pot, shardIcon, turnPhone } from './icons.ts';
import { got, MEDALS, nextMedal, nextRule, tally, type Medal } from './medals.ts';
import { canFull } from './screenMode.ts';
import type { Device } from './input.ts';
import { entry, RULES, unlocked, type Save } from './save.ts';
import type { Rule } from '../core/session.ts';

export type Screen = 'title' | 'shelf' | 'play' | 'pause' | 'clear' | 'credits' | 'medals' | 'guide';
export type Command = 'start' | 'shelf' | 'title' | 'resume' | 'retry' | 'next' | 'credits' | 'medals' | 'close' | 'pause' | 'full' | 'guide' | 'go' | 'goFull' | `stage:${number}` | `rule:${Rule}` | `try:${Rule}` | `same:${Rule}`;
export interface ClearInfo { index: number; time: number; best: boolean; shards: boolean[]; misses: number }

/** 無傷の通しの結果。index は最後にいた面 */
export interface RunInfo { index: number; done: boolean; time: number; best: boolean; shards: number; reach: number }
const RULE: Record<Rule, { name: string; note: string }> = {
  normal: { name: 'ふつう', note: '割れても、最後に鳴らした風鈴から戻ります' },
  bare: { name: '風鈴なし', note: '高難易度。風鈴がなく、割れたら面の初めから' },
  flawless: { name: '無傷', note: '超高難易度。6面を続けて、割れたら1面から' },
};

export const clock = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const item = (cmd: Command, text: string, main = false): string => `<button class="item${main ? ' main' : ''}" data-cmd="${cmd}">${text}</button>`;
const pair = (...b: string[]): string => `<div class="pair">${b.join('')}</div>`;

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
    <section class="screen" id="title"><button class="guideBtn" data-cmd="guide">${ICON.turn}横持ち・全画面</button>${logo()}<p class="lead">飛べない土笛の鳥が、空へ落ちる</p><div id="seal"></div><div class="card"><div class="rules" role="group" aria-label="難しさ"></div><p class="ruleNote"></p><div class="goal"></div></div><div class="menu">${item('start', 'はじめる', true)}${item('shelf', '器の棚')}</div></section>
    <section class="screen" id="shelf"><div class="bar"><button class="round" data-cmd="title" aria-label="戻る">${ICON.left}</button><h2>器の棚</h2><div class="rules" role="group" aria-label="難しさ"></div><p class="ruleNote"></p><button class="medalBtn" data-cmd="medals"></button></div><div class="shelves"></div></section>
    <section class="screen center" id="medals"><div class="plate"><h2>実績の豆皿</h2><div class="groups"></div><div class="menu">${item('close', '戻る', true)}</div></div></section>
    <section class="screen center" id="guide"><div class="plate"></div></section>
    <section class="screen center" id="pause"><div class="plate"><h2>ひと休み</h2><div class="cols"><div class="menu">${item('resume', 'つづける', true)}${item('retry', '初めから')}${pair(item('shelf', '器の棚へ'), item('title', 'タイトルへ'))}<p class="note">ここでやめるか、画面を閉じると、次は1面からです</p></div><hr class="rule"><div>
      <div class="row"><label for="vm">曲</label><input id="vm" type="range" min="0" max="1" step="0.1"></div><div class="row"><label for="vs">効果音</label><input id="vs" type="range" min="0" max="1" step="0.1"></div>
      <div class="row"><span id="calmL">揺れを控える</span><button class="switch" id="calm" aria-labelledby="calmL"></button></div>${canFull() ? `<div class="row"><span>画面いっぱいに表示</span><button class="round" data-cmd="full" aria-label="全画面">${ICON.full}</button></div>` : `<div class="row howFull"><span>全画面で遊ぶには</span><button class="round" data-cmd="guide" aria-label="全画面で遊ぶ方法">${ICON.full}</button></div>`}</div></div></div></section>
    <section class="screen" id="clear"><div class="plate"><h2></h2><dl class="facts"></dl><div class="menu"></div></div></section>
    <section class="screen center" id="credits"><div class="plate"><h2>ありがとう</h2><p>6つの器が、すべて焼き上がりました。</p><p>絵、動き、音、曲、ステージは、すべてこのゲームのためにAI（Claude）が作りました。</p><p>書体: Zen Antique Soft（SIL OFL 1.1）<br>描画: three.js（MIT）</p><div class="menu"></div></div></section>
    <div id="toast" role="status"></div>`;
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
      if (!b) return;
      const c = b.dataset.cmd as Command;
      this.onSound(c === 'title' || c === 'resume' || c === 'close' ? 'back' : 'ok');
      if (c.startsWith('rule:')) { this.onCommand(c); $(`#${this.screen} .rules [data-cmd="${c}"]`).focus(); return; }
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

  /** 実績の画面を閉じたときに戻る先 */
  under: Screen = 'title';
  show(s: Screen): void {
    if ((s === 'medals' || s === 'guide') && this.screen !== s) this.under = this.screen;
    this.screen = s;
    for (const id of ['title', 'shelf', 'pause', 'clear', 'credits', 'medals', 'guide']) $(`#${id}`).classList.toggle('show', id === s || (id === this.under && (s === 'medals' || s === 'guide')));
    $('#hud').classList.toggle('show', s === 'play');
    $('#touch').classList.toggle('show', s === 'play');
    $('#hints').style.display = s === 'play' ? '' : 'none';
    const rule = this.save.rule;
    if (s === 'pause') { $('#pause [data-cmd=retry]').textContent = rule === 'flawless' ? '1面から' : '初めから'; $('#pause .note').hidden = rule !== 'flawless'; }
    if (s === 'title' || s === 'shelf') this.refresh();
    if (s === 'credits') $('#credits .menu').innerHTML = this.leads('normal') + item('shelf', '器の棚へ', !nextRule(this.save, 'normal'));
    if (s === 'medals') $('.groups').innerHTML = RULES.map((r) => `<section><h3>${RULE[r].name}<em>${tally(this.save, r).join('/')}</em></h3><ul>${MEDALS.filter((m) => m.rule === r).map((m) => { const ok = got(m, this.save); return `<li class="${ok ? 'got' : ''}">${dish(m.art, ok)}<div><b>${m.name}</b><span>${m.how}</span></div><em>${ok ? ICON.check : `${Math.min(m.have(this.save), m.need)}/${m.need}`}</em></li>`; }).join('')}</ul></section>`).join('');
    $('#toast').classList.toggle('low', s === 'shelf' || (s === 'medals' && this.under === 'shelf'));
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.toast();
  }

  /** 横持ちと全画面の案内。start は、遊び始める直前に出したとき。full は、押すだけで全画面にできるか */
  guide(start: boolean, full = canFull()): void {
    const buttons = full ? item('goFull', start ? '全画面で遊ぶ' : '全画面にする', true) + (start ? item('go', 'このまま遊ぶ') : item('close', '戻る')) : start ? item('go', 'このまま遊ぶ', true) : item('close', '戻る', true);
    $('#guide .plate').innerHTML = `<h2>横持ちがおすすめ</h2><div class="cols"><div class="why">${turnPhone}<p>先の足場まで見え、両手の親指で押せます。縦のままでも遊べます。</p></div><div>${full
      ? '<p>全画面にすると、ブラウザの帯が消えて広く遊べます。戻すときは、ひと休みの画面から。</p>'
      : `<p>ブラウザの帯を消すには</p><ol><li><span>共有ボタン${ICON.share}を押す<small>見当たらなければ「…」の中</small></span></li><li><span>「ホーム画面に追加」を選ぶ</span></li><li><span>できたアイコンから開く<small>記録は引き継がれないことがあります</small></span></li></ol>`}<p class="note">横にならないときは、端末の「画面の向きのロック」を外してください</p><div class="menu">${buttons}</div></div></div>`;
    this.show('guide');
  }

  /** 選んだ難しさに合わせて、題名と棚を書き直す */
  refresh(): void {
    const s = this.save, { rule, run } = s;
    const tabs = RULES.map((k) => { const [n, of] = tally(s, k); return `<button data-cmd="rule:${k}" aria-pressed="${k === rule}"${n === of ? ' class="full"' : ''}>${RULE[k].name}<small>実績 ${n}/${of}</small></button>`; }).join('');
    document.querySelectorAll('.rules').forEach((e) => { e.innerHTML = tabs; });
    document.querySelectorAll('.ruleNote').forEach((e) => { e.textContent = RULE[rule].note; });
    const n = MEDALS.filter((m) => got(m, s)).length;
    $('.medalBtn').innerHTML = `${dish(MEDALS[7].art, n > 0)}<span>実績</span>${n}/${MEDALS.length}`;
    $('.medalBtn').setAttribute('aria-label', `実績の豆皿 ${MEDALS.length}枚のうち${n}枚`);
    const i = entry(s), begun = rule === 'normal' ? s.stages[0].clear || s.last > 0 : i > 0;
    $('#title [data-cmd=start]').innerHTML = rule === 'flawless' ? '無傷に挑む' : `${rule === 'bare' ? '風鈴なしで挑む' : begun ? 'つづきから' : 'はじめる'}${begun ? `<small>${i + 1}面</small>` : ''}`;
    $('#seal').innerHTML = run.clear ? `<b>無傷</b>${clock(run.best)}` : '';
    $('.goal').innerHTML = this.goal();
    this.fillShelf();
  }

  /** 次に狙う実績。その難しさでそろっていれば、ひとつ上へ誘う */
  private goal(): string {
    const s = this.save, m = nextMedal(s, s.rule), up = nextRule(s, s.rule);
    const row = (cmd: Command, icon: string, small: string, big: string, end: string): string => `<button data-cmd="${cmd}">${icon}<span><small>${small}</small>${big}</span><em>${end}</em>${ICON.right}</button>`;
    // 6面を越えて、まだ風鈴なしに触れていなければ、欠片集めより先に誘う
    const fresh = s.rule === 'normal' && s.stages.every((r) => r.clear) && !tally(s, 'bare')[0];
    if (m && !fresh) return row('medals', dish(m.art, false), `次の実績「${m.name}」`, m.how, `${Math.min(m.have(s), m.need)}/${m.need}`);
    if (up) return row(`rule:${up}`, dish(MEDALS.find((x) => x.rule === up)!.art, false), m ? '6面すべてを通しました' : '実績が、そろいました', `次は「${RULE[up].name}」へ`, '');
    return row('medals', dish(MEDALS[8].art, true), '実績が、そろいました', '実績を見る', '');
  }
  /** ひとつ上の難しさへ進む主ボタン。もう越えていれば何も出さない */
  private leads(rule: Rule): string { const up = nextRule(this.save, rule); return up ? item(`try:${up}`, `「${RULE[up].name}」に挑む`, true) : ''; }
  /** 結果の画面に添える、次の実績までの数 */
  private ahead(rule: Rule): string { const m = nextMedal(this.save, rule); return m ? `<dt>${m.name}まで</dt><dd>${Math.min(m.have(this.save), m.need)}/${m.need}</dd>` : ''; }

  private fillShelf(): void {
    const { rule, run, bare, stages } = this.save;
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
    $('#clear .facts').innerHTML = `<dt>器</dt><dd>${STAGES[c.index].name}</dd><dt>時間</dt><dd>${c.best ? '<span class="best">最速</span> ' : ''}${clock(c.time)}</dd><dt>金の欠片</dt><dd class="count">${c.shards.map(shardIcon).join('')}</dd><dt>継いだ数</dt><dd>${c.misses ? '' : '<span class="best">割れずに</span> '}${c.misses}</dd>`;
    const { rule, stages, bare } = this.save, last = c.index === STAGES.length - 1, all = (rule === 'bare' ? bare : stages).every((r) => r.clear);
    // 全部越えたら上の難しさへ。途中でも、割れずに通せた面は「風鈴なし」に誘う
    const up = last && all ? this.leads(rule) : '';
    const again = !last && rule === 'normal' && !c.misses && !bare[c.index].clear ? item('same:bare', '風鈴なしでもう一度') : '';
    const go = last ? (rule === 'normal' ? item('credits', 'おわりに', !up) : all ? '' : item('start', '残りの器へ', true)) : item('next', '次の器へ', true);
    if (!(up && go) && !again) $('#clear .facts').innerHTML += this.ahead(rule);
    $('#clear .menu').innerHTML = up + go + again + pair(item('retry', 'もう一度'), item('shelf', '器の棚へ', !up && !go));
    this.show('clear');
  }

  /** 無傷の通しが終わったとき。割れた場合も、すぐ挑み直せる */
  runEnd(c: RunInfo): void {
    const n = STAGES.length;
    $('#clear h2').textContent = c.done ? '無傷で、空へ' : '割れた';
    $('#clear .facts').innerHTML = c.done
      ? `<dt>6面の時間</dt><dd>${c.best ? '<span class="best">最速</span> ' : ''}${clock(c.time)}</dd><dt>金の欠片</dt><dd>${c.shards}/${n * 3}</dd><dt>割れた数</dt><dd>0</dd>`
      : `<dt>届いた器</dt><dd>${c.index + 1}/${n}</dd><dt>いちばん遠く</dt><dd>${c.reach + 1}/${n}</dd><dt>時間</dt><dd>${clock(c.time)}</dd>${this.ahead('flawless')}`;
    // 割れた面だけを、風鈴なしで練習できるようにする
    $('#clear .menu').innerHTML = (c.done ? item('credits', 'おわりに', true) : item('retry', '1面から', true) + item('same:bare', 'この面だけ練習')) + pair(c.done ? item('retry', '1面から') : item('title', 'タイトルへ'), item('shelf', '器の棚へ'));
    this.show('clear');
  }

  /** 短い知らせ */
  notice(text: string): void {
    const n = $('#stageName'); n.innerHTML = `<small>${text}</small>`;
    n.classList.remove('on'); void n.offsetWidth; n.classList.add('on');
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
  goBack(): void { const c: Partial<Record<Screen, Command>> = { shelf: 'title', pause: 'resume', credits: 'shelf', clear: 'shelf', medals: 'close', guide: 'close' }; const k = c[this.screen]; if (k) { this.onSound('back'); this.onCommand(k); } }

  private key(e: KeyboardEvent): void {
    if (this.screen === 'play') return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const range = (document.activeElement as HTMLElement)?.tagName === 'INPUT';
    if (d) { if (range && d[0]) return; e.preventDefault(); this.move(d[0], d[1]); return; }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !this.targets().includes(document.activeElement as HTMLElement)) { e.preventDefault(); this.confirm(); }
  }
}
