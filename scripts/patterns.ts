// 繰り返し文様。背景の器(Blender)と足場の前面(実行時)で共有する。白=線、黒=地。実行: node scripts/patterns.ts
import sharp from 'sharp';

const S = 512;
const svg = (inner: string, w = S, h = S): Buffer => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`);

/** はみ出した分を反対側にも描き、継ぎ目をなくす */
const wrap = (f: (dx: number, dy: number) => string, w = S, h = S): string =>
  [-w, 0, w].flatMap((dx) => [-h, 0, h].map((dy) => f(dx, dy))).join('');

function waves(): string {
  // 青海波
  const R = 64;
  let s = '';
  for (let row = 0; row <= 2 * S / R + 2; row++) for (let i = -1; i <= S / (2 * R) + 1; i++) {
    const cx = i * 2 * R + (row % 2 ? R : 0), cy = row * R / 2;
    s += `<circle cx="${cx}" cy="${cy}" r="${R - 3}" fill="#000" stroke="none"/>`;
    for (const [r, w] of [[R - 5, 6], [R - 21, 5], [R - 37, 4.5], [R - 51, 4]]) s += `<circle cx="${cx}" cy="${cy}" r="${r}" stroke-width="${w}"/>`;
  }
  return `<g transform="translate(0 ${-R / 2})">${s}</g>`;
}

function vines(): string {
  // 唐草: 渦を巻く蔓と葉
  const spiral = (cx: number, cy: number, dir: number, r0: number, a0: number): string => {
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, a = a0 + dir * t * Math.PI * 3.1, r = r0 * Math.pow(1 - t, 0.85) + 6;
      d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
    }
    let leaves = '';
    for (const t of [0.05, 0.2, 0.36, 0.53]) {
      const a = a0 + dir * t * Math.PI * 3.1, r = r0 * Math.pow(1 - t, 0.85) + 6 + 20;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      leaves += `<ellipse cx="${x}" cy="${y}" rx="17" ry="8.5" fill="#fff" stroke="none" transform="rotate(${a * 57.3 + dir * 52} ${x} ${y})"/>`;
    }
    return `<path d="${d}" stroke-width="8"/>${leaves}`;
  };
  return wrap((x, y) => `<g transform="translate(${x} ${y})">
    <path d="M-20 256 C60 170 110 170 160 256 S 330 342 400 256 S 500 190 532 256" stroke-width="9"/>
    ${spiral(128, 122, 1, 84, 1.6)}${spiral(262, 392, -1, 84, -1.6)}${spiral(400, 122, -1, 84, 1.4)}
    <circle cx="20" cy="410" r="24" stroke-width="7"/><circle cx="20" cy="410" r="8" fill="#fff" stroke="none"/>
    ${[0, 1, 2, 3, 4, 5].map((i) => `<ellipse cx="${20 + Math.cos(i * 1.047) * 42}" cy="${410 + Math.sin(i * 1.047) * 42}" rx="16" ry="10" fill="#fff" stroke="none" transform="rotate(${i * 60} ${20 + Math.cos(i * 1.047) * 42} ${410 + Math.sin(i * 1.047) * 42})"/>`).join('')}</g>`);
}

function net(): string {
  // 網目
  let s = '';
  for (let r = -1; r <= 8; r++) {
    let d = `M-64 ${r * 64}`;
    for (let i = 0; i < 10; i++) d += `q32 ${i % 2 === (r & 1) ? 46 : -46} 64 0`;
    s += `<path d="${d}" stroke-width="7"/>`;
  }
  return s;
}

function geometry(): string {
  // 織部の窓絵: 太さの違う線、格子、梅の点
  return wrap((x, y) => `<g transform="translate(${x} ${y})" stroke-width="9">
    <path d="M36 0V170M66 0V170M96 0V170" /><rect x="150" y="26" width="150" height="120"/><path d="M200 26V146M250 26V146M150 66H300M150 106H300" stroke-width="6"/>
    <circle cx="410" cy="86" r="17" fill="#fff" stroke="none"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${410 + Math.cos(i * 1.257 - 1.57) * 41}" cy="${86 + Math.sin(i * 1.257 - 1.57) * 41}" r="18" fill="#fff" stroke="none"/>`).join('')}
    <path d="M0 200H512M0 226H512" stroke-width="7"/>
    <path d="M20 300L70 260L120 300L170 260L220 300M20 344L70 304L120 344L170 304L220 344"/>
    <path d="M280 262V360M280 311H390M390 262V360" stroke-width="10"/><circle cx="460" cy="310" r="34"/><circle cx="460" cy="310" r="12" fill="#fff" stroke="none"/>
    <path d="M0 400H512M0 426H512" stroke-width="7"/><path d="M30 512L90 450M90 512L150 450M150 512L210 450" /><path d="M280 452V512M310 452V512M340 452V512M370 452V512"/><circle cx="450" cy="480" r="13" fill="#fff" stroke="none"/></g>`);
}

await Promise.all([
  ['waves', waves()], ['vines', vines()], ['net', net()], ['geometry', geometry()],
].map(([name, s]) => sharp(svg(s)).greyscale().png().toFile(`art/patterns/${name}.png`)));

// 足場の前面用: 赤=世界1(唐草)、緑=世界2(幾何学)、青=青海波。1枚にまとめて軽くする
const ch = await Promise.all(['vines', 'geometry', 'waves'].map((n) => sharp(`art/patterns/${n}.png`).greyscale().raw().toBuffer()));
const px = Buffer.alloc(S * S * 3);
for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = ch[c][i];
await sharp(px, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 88 }).toFile('public/textures/patterns.webp');
console.log('文様を書き出しました');
