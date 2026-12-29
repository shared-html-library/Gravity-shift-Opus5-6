// 複数の画像を1枚に並べる: node scripts/sheet.ts 出力 列数 1枚の幅 画像...
import sharp from 'sharp';
const [out, cols, w, ...files] = process.argv.slice(2);
const W = Number(w), n = Number(cols);
const imgs = await Promise.all(files.map((f) => sharp(f).resize(W).png().toBuffer({ resolveWithObject: true })));
const H = Math.max(...imgs.map((i) => i.info.height));
await sharp({ create: { width: W * n, height: H * Math.ceil(files.length / n), channels: 3, background: '#222' } })
  .composite(imgs.map((i, k) => ({ input: i.data, left: (k % n) * W, top: Math.floor(k / n) * H }))).png().toFile(out);
