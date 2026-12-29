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
  dash: svg(line('M8 13l10 11L8 35M21 13l10 11-10 11M34 13l10 11-10 11', 4.5)),
  check: svg(line('M10 25l10 10 18-22')),
};
export const shardIcon = (on: boolean): string => svg(on
  ? '<path d="M24 4l10 14 5 20-14 6-15-5 4-19z" fill="#f2b632" stroke="#8a5a08" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 4l-1 19 16 15M23 23l-13 16" fill="none" stroke="#fff3cf" stroke-width="2.5" stroke-linejoin="round"/>'
  : '<path d="M24 4l10 14 5 20-14 6-15-5 4-19z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="4 4"/>', '0 0 48 48', 'shard');

/** 棚の器。背景と同じ、造形した器の画像を使う。割れ目は取った欠片のぶんだけ金で継がれる */
const POTS = ['1_jar', '1_bottle', '2_jar', '2_gourd', '3_bottle', '3_jar'];
const CRACKS = ['M38 -4l5 26-9 16 11 20-6 18 7 30', 'M104 34l-24 9-7 20 12 14-9 34', 'M-4 78l24-9 13 11 20-13 16 15 14-7'];
/** 実績の豆皿。手に入れたものは金の縁、まだのものは素地の点線 */
export const dish = (art: string, got: boolean): string => svg(got
  ? `<circle cx="24" cy="24" r="23" fill="#1f3f8f"/><circle cx="24" cy="24" r="21" fill="#fbfaf1"/><circle cx="24" cy="24" r="18.5" fill="none" stroke="#e0a526" stroke-width="2.4"/><path d="${art}" fill="none" stroke="#1f3f8f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
  : `<circle cx="24" cy="24" r="21.5" fill="none" stroke="#8b98b5" stroke-width="2" stroke-dasharray="4 4"/><path d="${art}" fill="none" stroke="#a9b4ca" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`, '0 0 48 48', 'dish');

/** state: locked=まだ影だけ / open=素焼き / clear=焼き上がり */
export function pot(i: number, state: 'locked' | 'open' | 'clear', shards: boolean[], whole = false): string {
  const url = `${import.meta.env.BASE_URL}textures/bg/${POTS[i]}.webp`;
  const lines = state === 'locked' || whole ? '' : `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="-webkit-mask-image:url(${url});mask-image:url(${url})">${CRACKS.map((c, k) => (shards[k] ? `<path d="${c}" class="gold0"/><path d="${c}" class="gold1"/>` : `<path d="${c}" class="crack"/>`)).join('')}</svg>`;
  return `<span class="pot ${state}"><span class="body"><img src="${url}" alt="" draggable="false">${lines}</span></span>`;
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
