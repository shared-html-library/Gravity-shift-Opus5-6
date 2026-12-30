// 書き出したMP4を、実際にブラウザで再生して確かめる: node scripts/trailer/check.mjs [一覧の出力先]
// 長さ、大きさ、コマの欠け、音のずれ、明滅の回数、幅240pxに縮めたときの読みやすさ。
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { GPU, OUT } from './studio.mjs';
const out = process.argv[2] ?? `${OUT}/check.png`, file = readFileSync('trailer/gravity-shift-trailer.mp4'), pcm = readFileSync(`${OUT}/mix.pcm`);
const server = createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<video id="v" playsinline style="width:270px"></video>'); return; }
  const d = q.url === '/v.mp4' ? file : pcm, m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''); r.setHeader('content-type', q.url === '/v.mp4' ? 'video/mp4' : 'application/octet-stream'); r.setHeader('accept-ranges', 'bytes');
  if (m) { const a = +m[1], b = m[2] ? +m[2] : d.length - 1; r.writeHead(206, { 'content-range': `bytes ${a}-${b}/${d.length}`, 'content-length': b - a + 1 }); r.end(d.subarray(a, b + 1)); } else r.end(d);
}).listen(4316, '127.0.0.1');
const b = await chromium.launch({ channel: 'chrome', args: [...GPU, '--autoplay-policy=no-user-gesture-required'] });
const measure = async () => {
  const p = await b.newPage(); await p.goto('http://127.0.0.1:4316/');
  const r = await p.evaluate(async () => {
    const v = document.getElementById('v'); v.src = '/v.mp4'; await new Promise((d, e) => { v.oncanplaythrough = d; v.onerror = () => e(new Error(v.error.message)); });
    const o = { 長さ: +v.duration.toFixed(3), 大きさ: `${v.videoWidth}x${v.videoHeight}` };
    const c = new OfflineAudioContext(2, 48000, 48000), x = await c.decodeAudioData(await (await fetch('/v.mp4')).arrayBuffer()), X = x.getChannelData(0), Y = new Int16Array(await (await fetch('/a.pcm')).arrayBuffer());
    let best = -1, at = 0; for (let s = -4096; s <= 4096; s++) { let e = 0; for (let i = 480000; i < 510000; i += 3) e += X[i + s] * Y[i * 2]; if (e > best) { best = e; at = s; } }
    let peak = 0; for (const s of X) peak = Math.max(peak, Math.abs(s)); o.音 = `ずれ${(at / 48).toFixed(1)}ミリ秒 長さ${(x.length / 48000).toFixed(3)} 最大${peak.toFixed(3)}`;
    const env = []; for (let t = 0; t < 29.5; t += 0.6) { let e = 0; const a = Math.floor(t * 48000); for (let i = a; i < a + 28800 && i < X.length; i++) e += X[i] ** 2; env.push(Math.round(10 * Math.log10(e / 28800 + 1e-9))); } o.音の強さ = env.join(' ');
    // 明滅: 画面を9つに分け、明るさが1割以上、上下に入れ替わる回数を数える
    const seen = [], light = [], tiny = new OffscreenCanvas(18, 33), g = tiny.getContext('2d', { willReadFrequently: true });
    const count = (n, m) => { seen.push(m.mediaTime); g.drawImage(v, 0, 0, 18, 33); const d = g.getImageData(0, 0, 18, 33).data, cell = Array(9).fill(0); for (let i = 0; i < d.length; i += 4) { const k = i / 4, q = Math.floor(k % 18 / 6) + 3 * Math.floor(k / 18 / 11); cell[q] += (0.2126 * (d[i] / 255) ** 2.2 + 0.7152 * (d[i + 1] / 255) ** 2.2 + 0.0722 * (d[i + 2] / 255) ** 2.2) / 66; } light.push([m.mediaTime, [...cell, cell.reduce((a, b) => a + b) / 9]]); v.requestVideoFrameCallback(count); };
    v.requestVideoFrameCallback(count); await v.play(); await new Promise((d) => { v.onended = d; });
    const flips = (k) => { const turns = []; let low = light[0][1][k], high = low, dir = 0; for (const [t, L] of light) { const l = L[k]; low = Math.min(low, l); high = Math.max(high, l); if (dir <= 0 && l - low >= 0.1) { dir = 1; high = l; turns.push(t); } else if (dir >= 0 && high - l >= 0.1) { dir = -1; low = l; turns.push(t); } if (dir > 0) low = l; else if (dir < 0) high = l; } return Math.max(0, ...turns.map((t) => turns.filter((u) => u >= t && u < t + 1).length)); };
    o.一秒の明暗の入れ替わり = `全体${flips(9)} 区画の最多${Math.max(...Array.from({ length: 9 }, (_, k) => flips(k)))}(6で点滅3回)`;
    const q = v.getVideoPlaybackQuality(), gap = seen.slice(1).map((t, i) => t - seen[i]); o.再生 = `受け取ったコマ${seen.length} 落ちたコマ${q.droppedVideoFrames}/${q.totalVideoFrames} 最大の間${(Math.max(...gap) * 1000).toFixed(0)}ミリ秒`; return o;
  }); await p.close(); return r;
};
const look = async () => {
  const p = await b.newPage({ viewport: { width: 600, height: 1000 } }); await p.goto('http://127.0.0.1:4316/'); const shots = [];
  await p.evaluate(async () => { const v = document.getElementById('v'); v.style.width = '240px'; v.src = '/v.mp4'; await new Promise((d) => { v.oncanplaythrough = d; }); });
  for (const t of [0, 1.2, 3.6, 4.85, 5.1, 6.7, 7.32, 8.6, 10.6, 12.6, 15.2, 16.9, 18.7, 19.8, 20.6, 20.95, 22, 24.3, 25.5, 29.7]) { await p.evaluate(async (t) => { const v = document.getElementById('v'); await new Promise((d) => { v.onseeked = d; v.currentTime = t; }); await new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))); }, t); shots.push([t, (await p.locator('#v').screenshot()).toString('base64')]); }
  await p.setViewportSize({ width: 7 * 244, height: 600 }); await p.setContent(`<body style="margin:0;background:#555;display:grid;grid-template-columns:repeat(7,240px);gap:4px;color:#fff;font:12px sans-serif">${shots.map(([t, d]) => `<div><img style="width:100%" src="data:image/png;base64,${d}">${t}秒</div>`).join('')}`); await p.waitForTimeout(300); await p.screenshot({ path: out, fullPage: true }); await p.close();
};
try { await look(); console.log(JSON.stringify(await measure(), null, 1)); } finally { await b.close(); server.close(); }
