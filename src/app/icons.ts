// アイコンと器の絵。すべて自作の線画
const svg = (body: string, box = '0 0 48 48', cls = ''): string => `<svg viewBox="${box}" class="${cls}" aria-hidden="true">${body}</svg>`;
const line = (d: string, w = 5): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const ICON = {
  left: svg(line('M29 11 15 24l14 13')), right: svg(line('M19 11l14 13-14 13')),
  jump: svg(line('M11 38c2-14 8-22 15-25M17 12l10-1 2 10') + line('M8 43h32', 4)),
  flip: svg(line('M15 38V11M8 18l7-8 7 8M33 10v27M26 30l7 8 7-8')),
  pause: svg(line('M17 12v24M31 12v24', 6)),
  full: svg(line('M10 18v-8h8M30 10h8v8M38 30v8h-8M18 38h-8v-8')),
  move: svg(line('M14 13 5 24l9 11M34 13l9 11-9 11', 4.5) + line('M17 24h14', 4.5)),
  check: svg(line('M10 25l10 10 18-22')),
};
export const shardIcon = (on: boolean): string => svg(on
  ? '<path d="M24 4l10 14 5 20-14 6-15-5 4-19z" fill="#f2b632" stroke="#8a5a08" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 4l-1 19 16 15M23 23l-13 16" fill="none" stroke="#fff3cf" stroke-width="2.5" stroke-linejoin="round"/>'
  : '<path d="M24 4l10 14 5 20-14 6-15-5 4-19z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="4 4"/>', '0 0 48 48', 'shard');

const INK = '#1f3f8f';
/** 器6つ。輪郭、胴の帯、割れ目3本 */
const POTS: { d: string; band: string; crack: string[] }[] = [
  { d: 'M22 52h76c0 34-14 52-26 58v8H48v-8C36 104 22 86 22 52z', band: 'M20 62h80M27 84h66', crack: ['M44 50l8 18-9 14 7 16', 'M82 50l-6 14 9 12-10 22', 'M60 50l-2 22 8 12-3 32'] },
  { d: 'M48 14h24c-2 20 0 30 12 42 14 14 14 40-4 58v6H40v-6C22 96 22 70 36 56c12-12 14-22 12-42z', band: 'M44 34h32M27 74h66M30 98h60', crack: ['M52 14l6 24-10 18 8 18', 'M90 72l-18 10 6 18-12 20', 'M30 92l16-6 8 16'] },
  { d: 'M36 22h48l-4 14c20 8 26 26 22 46-3 16-12 28-22 32v6H40v-6c-10-4-19-16-22-32-4-20 2-38 22-46z', band: 'M40 36h40M19 62h82M22 88h76', crack: ['M48 22l4 22-12 14 10 22', 'M84 42l-12 18 12 16-6 24', 'M22 86l22 4 10 22'] },
  { d: 'M44 12h32v24c18 6 28 22 28 42 0 22-14 36-28 40v4H44v-4c-14-4-28-18-28-40 0-20 10-36 28-42z', band: 'M42 26h36M18 66h84M20 92h80', crack: ['M56 12l-4 28 12 12-8 24', 'M98 60l-22 8 4 20-10 12', 'M20 90l22-4 6 24'] },
  { d: 'M50 12h20l-2 22c14 4 18 12 16 22-2 8-6 10-6 14 14 6 22 16 20 30-1 10-6 16-14 20H36c-8-4-13-10-14-20-2-14 6-24 20-30 0-4-4-6-6-14-2-10 2-18 16-22z', band: 'M48 26h24M38 50h44M22 96h76', crack: ['M58 12l4 24-14 14 12 20', 'M96 90l-20 2-6 28', 'M44 68l4 22-18 14'] },
  { d: 'M14 46h92c-2 40-22 58-32 64v10H46v-10C36 104 16 86 14 46z', band: 'M14 58h92M24 86h72', crack: ['M36 46l8 20-10 14 14 20', 'M88 46l-10 22 12 10-18 22', 'M62 46l-6 26 10 14-4 34'] },
];
const FILL = ['#fbfaf1', '#fbfaf1', '#e9d3a0', '#e9d3a0', '#1a2350', '#1a2350'], BAND = [INK, INK, '#5b6f2c', '#5b6f2c', '#9fb9ff', '#9fb9ff'];
/** state: 閉=まだ焼いていない / 開=遊べる / 済=焼き上がり */
export function pot(i: number, state: 'locked' | 'open' | 'clear', shards: boolean[]): string {
  const p = POTS[i];
  if (state === 'locked') return svg(`<path d="${p.d}" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 7" stroke-linejoin="round" opacity=".55"/>`, '0 0 120 128', 'pot');
  const fill = state === 'clear' ? FILL[i] : '#d9c3ab', band = state === 'clear' ? BAND[i] : '#a88462';
  return svg(`<defs><clipPath id="pot${i}"><path d="${p.d}"/></clipPath></defs><path d="${p.d}" fill="${fill}"/><g clip-path="url(#pot${i})">
    <path d="${p.band}" stroke="${band}" stroke-width="7" fill="none"/><path d="M96 0c10 40 4 100-26 130h60V0z" fill="#12244f" opacity=".13"/><path d="M36 60c-2 18 2 30 8 40" stroke="#fff" stroke-width="6" stroke-linecap="round" fill="none" opacity=".75"/>
    ${p.crack.map((c, k) => `<path d="${c}" fill="none" stroke="${shards[k] ? '#e8a620' : state === 'clear' ? (i > 3 ? '#5e6fae' : '#8b98b5') : '#b69678'}" stroke-width="${shards[k] ? 4.5 : 1.8}" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
    </g><path d="${p.d}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>`, '0 0 120 128', 'pot');
}

// 題字。Λ と V は同じ形を返したもの
const LETTER: Record<string, [string, number]> = {
  G: ['M66 25C58 12 45 8 33 12 15 18 8 34 8 52c0 23 12 39 30 39 17 0 28-11 28-32H43', 74], R: ['M11 92V10h25c17 0 27 8 27 22S53 54 36 54H12M36 54l29 38', 74],
  A: ['M7 92 37 8l30 84', 74], V: ['M7 8l30 84L67 8', 74], I: ['M10 8v84', 20], T: ['M5 10h60M35 10v82', 70], Y: ['M6 8l29 41L64 8M35 49v43', 70],
  S: ['M59 23C53 12 43 8 34 8 19 8 10 17 10 29c0 29 51 14 51 42 0 13-11 21-26 21-13 0-23-6-29-18', 70], H: ['M10 8v84M62 8v84M10 50h52', 72], F: ['M59 10H12v82M12 50h40', 64],
};
export function logo(): string {
  const word = (w: string, x0: number, y: number): string => {
    let x = x0, out = '';
    for (const c of w) { const [d, wd] = LETTER[c]; out += `<g transform="translate(${x} ${y})"><path d="${d}" class="l l-${c}"/></g>`; x += wd + 21; }
    return out;
  };
  const a = word('GRAVITY', 22, 20), b = word('SHIFT', 116, 140);
  return `<svg viewBox="0 0 640 262" class="logo" role="img" aria-label="Gravity Shift"><g class="edge">${a}${b}</g><g class="ink">${a}${b}</g>
    <mask id="tile" maskUnits="userSpaceOnUse" x="-20" y="-20" width="700" height="320"><g class="cut">${a}${b}</g></mask><path class="seam" mask="url(#tile)" d="M-10 96l70-18 46-40 62 34 48-10 40-34 58 60 44-52 60 46 50-24 40 40 52-60 60 10M96 262l44-52 60 18 46-44 52 22 58-40 40 34 60-28 44 30"/></svg>`;
}
