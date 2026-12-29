// 足場の絵に横線が出ないかを、GPUを使わない別の描画方式で確かめる: node scripts/stripes.ts [URL] [印]
// 上下の列とは大きく違うのに、その上下どうしは同じ、という列の画素を数える。
// 細い文様も数に入るので、横線の出ないGPUでの数を基準にする
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const url = process.argv[2] ?? 'http://127.0.0.1:5173/', tag = process.argv[3] ?? 'now';
const base = new Map<number, number>();
for (const [kind, args] of [['GPU', ['--use-angle=d3d11', '--enable-gpu']], ['WARP', ['--use-angle=d3d11-warp']], ['SwiftShader', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']]] as const) {
  const b = await chromium.launch({ channel: 'chrome', args: [...args, '--ignore-gpu-blocklist'] });
  try {
    await Promise.all([1, 3, 5].map(async (stage) => {
      const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(50000);
      await p.goto(`${url}?test&best&stage=${stage}`); await p.waitForFunction(() => document.body.dataset.ready === '1'); await p.waitForTimeout(500);
      await p.evaluate(() => { const g = (window as any).__game; g.rig.cut({ x: 1, y: -3, height: 4.5 }); g.rig.follow = () => {}; (window as any).__advance(1); });
      const file = `shots/stripes-${tag}-${kind}-${stage}.png`; await p.screenshot({ path: file });
      const { data: d, info: { width: w, channels: c } } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
      let n = 0;
      for (let y = 191; y < 310; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * c; let a = 0, s = 0; for (let k = 0; k < 3; k++) { a += Math.min(Math.abs(d[i + k] - d[i + k - w * c]), Math.abs(d[i + k] - d[i + k + w * c])); s += Math.abs(d[i + k - w * c] - d[i + k + w * c]); } if (a > 60 && s < 24) n++; }
      if (kind === 'GPU') base.set(stage, n);
      const ok = n <= base.get(stage)! * 1.2 + 25; if (!ok) process.exitCode = 1;
      console.log(ok ? '合' : '否', kind, `ステージ${stage}`, '横線の画素', n); await p.close();
    }));
  } finally { await b.close(); }
}
