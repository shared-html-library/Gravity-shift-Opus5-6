// 絵付けの版下(SVG)をここで描き、画像に書き出す。実行: node scripts/paint.ts
import sharp from 'sharp';

const OUT = 'public/textures/';
const COBALT = '#23479f';
const DEEP = '#152a6c';
const WHITE = '#f7f9f8';

function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 筆の縁のわずかな揺れ */
const BRUSH = `<filter id="brush" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="722">
  <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="6" xChannelSelector="R" yChannelSelector="G"/></filter>`;

async function tsugu(): Promise<void> {
  // 体の版: 1 = 640px、原点は体の中心、上が正
  const cap = 'M0.46 0.62 L0.42 0.385 C0.36 0.425 0.30 0.436 0.235 0.428 C0.165 0.418 0.140 0.350 0.108 0.275 C0.072 0.190 -0.02 0.150 -0.13 0.130 C-0.27 0.106 -0.38 0.062 -0.50 0.030 L-0.85 0.02 L-0.85 0.7 Z';
  const line = 'M0.100 0.222 C0.062 0.152 -0.02 0.116 -0.13 0.098 C-0.27 0.074 -0.38 0.030 -0.50 -0.002';
  let chest = '';
  // 胸の点描: 3列
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) {
    const a = -0.55 + i * 0.26 + r * 0.13;
    const x = 0.02 + Math.cos(a) * (0.215 - r * 0.045), y = -0.035 + Math.sin(a) * (0.235 - r * 0.045);
    chest += `<ellipse cx="${x}" cy="${y}" rx="${0.0115 - r * 0.0015}" ry="${0.017 - r * 0.002}" transform="rotate(${a * 57.3 - 20} ${x} ${y})"/>`;
  }
  const feather = (w: number, h: number, kind: 'wing' | 'tail' | 'crest'): string => {
    const tip = kind === 'wing' ? 0.50 : kind === 'tail' ? 0.10 : 0.26;
    const barbs = Array.from({ length: 9 }, (_, i) => {
      const x = w * (0.30 + i * 0.066);
      return `<path d="M${x} ${h / 2} q${w * 0.05} ${-h * 0.16} ${w * 0.10} ${-h * 0.34} M${x} ${h / 2} q${w * 0.05} ${h * 0.16} ${w * 0.10} ${h * 0.34}"/>`;
    }).join('');
    return `<rect width="${w}" height="${h}" fill="${WHITE}"/>
      <path d="M${w * tip} -10 Q${w * (tip - 0.10)} ${h * 0.25} ${w * (tip + 0.03)} ${h * 0.5} Q${w * (tip - 0.10)} ${h * 0.75} ${w * tip} ${h + 10} H${w + 10} V-10Z" fill="url(#g-tip)"/>
      ${kind === 'wing' ? `<path d="M${w * 0.40} -10 Q${w * 0.32} ${h * 0.25} ${w * 0.44} ${h * 0.5} Q${w * 0.32} ${h * 0.75} ${w * 0.40} ${h + 10}" fill="none" stroke="${COBALT}" stroke-width="5"/>` : ''}
      <path d="M0 ${h / 2} H${w * 0.93}" stroke="${kind === 'wing' ? '#e8eefb' : '#c9d7f3'}" stroke-width="${h * 0.045}" stroke-linecap="round"/>
      <g stroke="#bccdf0" stroke-width="2.2" fill="none" opacity="${kind === 'crest' ? 0 : 0.55}">${barbs}</g>`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>${BRUSH}
    <linearGradient id="g-cap" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${COBALT}"/><stop offset="0.55" stop-color="${COBALT}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>
    <linearGradient id="g-tip" x1="0" x2="1"><stop offset="0" stop-color="${DEEP}"/><stop offset="0.35" stop-color="${COBALT}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>
    <radialGradient id="g-cheek"><stop offset="0" stop-color="#f09a62" stop-opacity="0.95"/><stop offset="0.55" stop-color="#f09a62" stop-opacity="0.75"/><stop offset="1" stop-color="#f09a62" stop-opacity="0"/></radialGradient>
    <linearGradient id="g-belly" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9bfe6" stop-opacity="0.75"/><stop offset="1" stop-color="#a9bfe6" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="${WHITE}"/>
  <g filter="url(#brush)"><g transform="translate(512 358.4) scale(640 -640)">
    <rect x="-0.8" y="-0.42" width="1.6" height="0.24" fill="url(#g-belly)" transform="translate(0 -0.02)"/>
    <g>
      <path d="${cap}" fill="url(#g-cap)"/>
      <path d="${line}" fill="none" stroke="${COBALT}" stroke-width="0.010" stroke-linecap="round"/>
    </g>
    <g fill="${COBALT}">${chest}</g>
    <circle cx="0.215" cy="0.205" r="0.052" fill="url(#g-cheek)"/>
    <g fill="${DEEP}"><circle cx="-0.17" cy="0.262" r="0.036"/><circle cx="-0.285" cy="0.198" r="0.036"/></g>
    <path d="M-0.60 0.25 L-0.50 0.02 L-0.80 0 V0.3Z" fill="${DEEP}"/>
  </g></g>
  <g transform="translate(10 727)"><svg width="492" height="123">${feather(492, 123, 'wing')}</svg></g>
  <g transform="translate(522 727)"><svg width="492" height="123">${feather(492, 123, 'tail')}</svg></g>
  <g transform="translate(10 870)"><svg width="236" height="62">${feather(236, 62, 'crest')}</svg></g>
  <rect x="262" y="862" width="118" height="80" fill="#e8962e"/>
  <rect x="390" y="862" width="118" height="80" fill="#4b2f2a"/>
  <g transform="translate(522 891)"><rect x="-8" y="-20" width="132" height="152" fill="#141c3c"/>
    <ellipse cx="56" cy="78" rx="44" ry="40" fill="#26407e"/><ellipse cx="56" cy="50" rx="50" ry="48" fill="#0d1230"/>
    <ellipse cx="74" cy="34" rx="17" ry="20" fill="#fff"/><circle cx="38" cy="82" r="8" fill="#cfe0ff"/></g>
  <rect x="660" y="862" width="112" height="80" fill="#141c3c"/>
  <rect x="784" y="862" width="112" height="80" fill="${WHITE}"/>
  <rect x="904" y="862" width="112" height="80" fill="#f2b632"/>
  </svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 92 }).toFile(`${OUT}tsugu.webp`);

  // 継ぎ目: 赤=線、緑=現れる順番(太めに塗って縁のにじみを避ける)
  const r = rng(21);
  let mask = '', order = '';
  for (let k = 0; k < 8; k++) {
    let x = -0.33 + 0.72 * ((k * 0.618) % 1), y = k % 2 ? 0.30 : -0.30;
    const dir = k % 2 ? -1 : 1;
    let d = `M${x} ${y}`, twig = '';
    for (let i = 0; i < 9; i++) {
      x += (r() - 0.5) * 0.12;
      y += dir * (0.03 + r() * 0.05);
      d += `L${x} ${y}`;
      if (i === 3 || i === 6) twig += `M${x} ${y}l${(r() - 0.5) * 0.24} ${(r() - 0.3) * dir * 0.1}l${(r() - 0.5) * 0.12} ${(r() - 0.3) * 0.1}`;
    }
    mask += `<path d="${d}" stroke-width="0.011"/><path d="${twig}" stroke-width="0.007"/>`;
    const g = 16 + k * 30;
    order = `<path d="${d}${twig}" stroke-width="0.05" stroke="rgb(0,${g},0)"/>` + order;
  }
  const crack = (inner: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024"/>
    <g transform="translate(512 358.4) scale(640 -640)" fill="none" stroke-linejoin="round">${inner}</g></svg>`;
  const m = await sharp(Buffer.from(crack(`<g stroke="#f00">${mask}</g>`))).removeAlpha().raw().toBuffer();
  const o = await sharp(Buffer.from(crack(order))).removeAlpha().raw().toBuffer();
  const px = Buffer.alloc(m.length);
  for (let i = 0; i < m.length; i += 3) { px[i] = m[i]; px[i + 1] = o[i + 1]; }
  await sharp(px, { raw: { width: 1024, height: 1024, channels: 3 } }).resize(512, 512).png({ palette: false, compressionLevel: 9 }).toFile(`${OUT}cracks.png`);
}

/** 釉薬の艶に映り込む光。黒=映り込みなし。球に映った窓と地平の照り返し */
async function gloss(): Promise<void> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs>
    <filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <filter id="b9" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
    <radialGradient id="rim" cx="0.5" cy="0.5" r="0.5"><stop offset="0.80" stop-color="#fff" stop-opacity="0"/><stop offset="0.97" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0.75"/></radialGradient>
    </defs><rect width="256" height="256"/>
    <path d="M40 104 Q52 50 104 36 L118 70 Q84 80 74 116 Z" fill="#fff" filter="url(#b2)"/>
    <path d="M40 104 Q52 50 104 36 L118 70 Q84 80 74 116 Z" fill="#fff" opacity="0.35" filter="url(#b9)"/>
    <path d="M196 196 Q222 168 226 128 L216 126 Q210 160 188 186 Z" fill="#fff" opacity="0.6" filter="url(#b2)"/>
    <path d="M50 210 Q128 262 206 210 Q128 236 50 210Z" fill="#fff" opacity="0.5" filter="url(#b9)"/>
    <circle cx="128" cy="128" r="128" fill="url(#rim)"/></svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 90 }).toFile(`${OUT}gloss.webp`);
}

await Promise.all([tsugu(), gloss()]);
console.log('絵付けを書き出しました');
