// 撮った場面を、曲の小節に合わせてつなぎ、文字と音を付けてMP4に書き出す。先に shoot.mjs で撮っておく。
// 使い方: node scripts/trailer/edit.mjs [--look]   --look は、圧縮せずに一覧用の画像と音だけを作る
import { writeFileSync } from 'node:fs';
import { muxMp4 } from './mp4.mjs';
import { openStudio, OUT } from './studio.mjs';
const look = process.argv.includes('--look'), DEST = 'trailer/gravity-shift-trailer.mp4', RATE = Number(process.env.MBPS ?? 8) * 1e6, FPS = 30;

/* 毎秒60コマで試すと、再生で半分近く落ちた。30コマなら落ちない */
/** 1小節の長さ。場面の切れ目は、すべて小節の頭に置く */
const DAWN = 2.4, KILN = 4 * 60 / 112, NIGHT = 3 * 60 / 92;
const cuts = []; let now = 0;
/** 場面を足す。from: 撮った場面の何秒目から gain: 効果音の大きさ */
const cut = (shot, seconds, from, text = {}, gain = 1) => { const at = now; now += seconds; cuts.push({ shot, at, end: now, from, gain, frame: Math.round(at * FPS), ...text }); return at; };
const say = (t, lines, o = {}) => ({ t, lines, ...o });
// 冒頭は曲だけにする。遊び方を見る前に鳴る効果音は、初めての人には何の音か分からないため。効果音は、返る瞬間から
cut('run', DAWN, 0.05, { says: [say(-1, ['飛べない鳥が、'])], ink: 'dawn', soft: true }, 0);
cut('fall', DAWN, 0, { says: [say(0.12, ['笛を吹くと、'])], ink: 'dawn', soft: true }, 0);
const DROP = cut('fall', DAWN, DAWN, { says: [say(0.1, ['空へ、', '落ちる。'], { big: true, rise: true })], ink: 'dawn', flash: true });
cut('isles', DAWN, 0.1, { says: [say(0.05, ['床も、天井も、', '道になる。'])], ink: 'dawn' }, 0.8);
const FIRE = cut('fire', KILN, 0.12, { says: [say(0.05, ['炎をくぐり、'])], ink: 'kiln' }, 0.85);
cut('dash', KILN, 0.12, { says: [say(0.2, ['駆け抜けて、'])], ink: 'kiln' }, 0.9);
const WAVE = cut('night', NIGHT * 2, 0.25, { says: [say(0.05, ['重力の波を、'], { until: NIGHT }), say(NIGHT, ['乗りこなせ。'])], ink: 'night' }, 0.8);
const HUSH = cut('break', 2.95, 0, { says: [say(0.5, ['割れても、'], { until: 1.6 }), say(1.68, ['金で継いで、'], { until: 2.28 }), say(2.3, ['もう一度。'])], ink: 'dawn', soft: true }, 1.6);
const PLAY = cut('play', DAWN, 0, {}, 0.55);
const LAST = cut('last', DAWN, 0.3, { says: [say(0.05, ['一度も割れずに、', 'たどり着けるか。'], { under: '超高難易度「無傷」に挑戦' })], ink: 'night' }, 0.8);
const TITLE = cut('title', 4.25, 0, { title: true, flash: true }, 0);
const TOTAL = Math.round(now * FPS) / FPS;
console.log(cuts.map((c) => `${c.at.toFixed(2)} ${c.shot}`).join(' | '), '全体', TOTAL.toFixed(2));

const studio = await openStudio(Number(process.env.PORT ?? 4315));
try {
  // 題字は、ゲームの題名の物をそのまま使う。AとVが返る動きは止め、正しい綴りで撮る
  const front = await studio.browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 3 });
  await front.goto(`${studio.url}?test`); await front.waitForFunction(() => document.body.dataset.ready === '1');
  await front.addStyleTag({ content: 'html,body,#ui,#title{background:none!important}#scene,#boot,#title>*:not(.logo){visibility:hidden!important}.logo{position:fixed!important;left:40px!important;top:200px!important;width:460px!important;margin:0!important}.logo *{animation:none!important}' });
  writeFileSync(`${OUT}/logo.png`, await front.screenshot({ omitBackground: true, clip: { x: 20, y: 176, width: 500, height: 236 } })); await front.close();

  const page = await studio.browser.newPage(); page.setDefaultTimeout(0); page.on('pageerror', (e) => console.log('エラー', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
  await page.route('**/__file/**', (r) => r.fulfill({ path: `${OUT}/${r.request().url().split('/').at(-1)}` }));
  await page.route('**/__blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8">' }));
  const parts = []; await page.exposeFunction('__chunk', (kind, meta, text) => { parts.push([kind, meta, Buffer.from(text, 'base64')]); });
  await page.goto(`${studio.url}__blank`);

  // --- 音 ---
  const sound = await page.evaluate(async ({ cuts, TOTAL, T }) => {
    const R = 48000, mix = new OfflineAudioContext(2, Math.ceil(TOTAL * R), R), { Sound } = await import('/src/app/audio.ts');
    /** ゲームの曲を、小節単位で並べる。pass 1 は旋律と太鼓が入る。up は、反転中と同じく伴奏を1オクターブ上げる */
    const play = (at, world, bars, { pass = 1, up = [], gain = 1, stop } = {}) => {
      const s = new Sound(); s.volumes = { music: 1, sfx: 0.8 }; s.wire(mix); s.play(world); const g = s.song, len = g.beats * 60 / g.bpm;
      bars.forEach((b, i) => { s.bar = b; s.pass = pass; s.flipped = up.includes(i); s.writeBar(g, at + i * len + 0.004); });
      s.master.gain.setValueAtTime(0.85 * gain, 0); if (stop) { s.master.gain.setValueAtTime(0.85 * gain, stop[0]); s.master.gain.linearRampToValueAtTime(0, stop[1]); }
    };
    play(0, 1, [0, 1], { pass: 0, gain: 1.35, stop: [T.DROP - 0.05, T.DROP + 0.5] });
    play(T.DROP, 1, [0, 1], { up: [0], stop: [T.FIRE - 0.02, T.FIRE + 0.35] });
    play(T.FIRE, 2, [0, 1], { stop: [T.WAVE - 0.02, T.WAVE + 0.35] });
    play(T.WAVE, 3, [4, 5], { gain: 1.1, stop: [T.HUSH + 0.36, T.HUSH + 0.46] });
    play(T.PLAY, 1, [12, 13, 14, 15], { stop: [TOTAL - 0.9, TOTAL - 0.04] });
    const master = mix.createGain(); master.connect(mix.destination);
    for (const c of cuts) {
      if (!c.gain) continue;
      const d = new Float32Array(await (await fetch(`/__file/${c.shot === 'play' ? 'play1' : c.shot}.f32`)).arrayBuffer()), n = d.length / 2, a = mix.createBuffer(2, n, R), l = a.getChannelData(0), r = a.getChannelData(1); for (let i = 0; i < n; i++) { l[i] = d[i * 2]; r[i] = d[i * 2 + 1]; }
      const s = mix.createBufferSource(), g = mix.createGain(), at = c.at, len = c.end - c.at, tail = c.shot === 'last' ? 1.2 : 0.12; s.buffer = a; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(c.gain, at + 0.004); g.gain.setValueAtTime(c.gain, at + len); g.gain.linearRampToValueAtTime(0, at + len + tail); s.connect(g).connect(master); s.start(at, c.from); s.stop(at + len + tail + 0.01);
    }
    const raw = await mix.startRendering(), L = raw.getChannelData(0), Q = raw.getChannelData(1), n = raw.length;
    // 全体の大きさをそろえ、山だけをなだらかに抑える
    let sum = 0, loud = 0; for (let i = 0; i < n; i++) { const e = (L[i] ** 2 + Q[i] ** 2) / 2; if (e > 1e-5) { sum += e; loud++; } }
    const lift = 10 ** (-16 / 20) / Math.sqrt(sum / loud), soft = (v) => { const x = v * lift, a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); }; let peak = 0;
    for (let i = 0; i < n; i++) { L[i] = soft(L[i]); Q[i] = soft(Q[i]); peak = Math.max(peak, Math.abs(L[i]), Math.abs(Q[i])); }
    window.__audio = raw; const pcm = new Int16Array(n * 2); for (let i = 0; i < n; i++) { pcm[i * 2] = L[i] * 32767; pcm[i * 2 + 1] = Q[i] * 32767; } await fetch('/__save/mix.pcm', { method: 'POST', body: new Blob([pcm]) });
    return { rows: cuts.map((c) => { let e = 0; const a = Math.floor(c.at * R), b = Math.min(n, Math.floor(c.end * R)); for (let i = a; i < b; i++) e += (L[i] ** 2 + Q[i] ** 2) / 2; return `${c.shot} ${(10 * Math.log10(e / (b - a) + 1e-9)).toFixed(1)}`; }), peak: +peak.toFixed(3), lift: +lift.toFixed(2) };
  }, { cuts, TOTAL, T: { DROP, FIRE, WAVE, HUSH, PLAY, LAST, TITLE } });
  console.log('音量(dB)', sound.rows.join(' / '), '最大', sound.peak, '持ち上げ', sound.lift);

  // --- 絵 ---
  const info = await page.evaluate(async ({ cuts, TOTAL, FPS, look, RATE }) => {
    const W = 1080, H = 1920, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const x = canvas.getContext('2d', { alpha: false });
    const face = new FontFace('Zen', 'url(/art/fonts/ZenAntiqueSoft-Regular.ttf)'); document.fonts.add(await face.load());
    const image = async (f) => createImageBitmap(await (await fetch(`/__file/${f}`)).blob()), logo = await image('logo.png');
    const clamp = (v) => Math.min(1, Math.max(0, v)), out3 = (k) => 1 - (1 - clamp(k)) ** 3;
    /** 落ちて、少し弾んで止まる */
    const drop = (k) => { k = clamp(k); return k < 0.6 ? 1 - (k / 0.6) ** 2 : k < 0.84 ? 0.10 * (1 - ((k - 0.72) / 0.12) ** 2) : k < 1 ? 0.03 * (1 - ((k - 0.92) / 0.08) ** 2) : 0; };
    // 磁器の白に、世界ごとの濃い縁
    const EDGE = { dawn: '#152b66', kiln: '#2b1206', night: '#0b1138' }, CHINA = '#fdfcf5', GOLD = '#ffd877';
    const words = (text, y, size, t, edge, { dir = 1, gap = 0.035, wide = 1000, fill = CHINA, alpha = 1, fall = 210 } = {}) => {
      x.font = `${size}px Zen`; let ws = [...text].map((c) => x.measureText(c).width * (c === '、' || c === '。' ? 0.62 : 1)), total = ws.reduce((a, b) => a + b, 0);
      if (total > wide) { const k = wide / total; size *= k; ws = ws.map((v) => v * k); total = wide; x.font = `${size}px Zen`; }
      let left = (W - total) / 2; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.textAlign = 'left';
      const at = [...text].map((c, i) => { const k = (t - i * gap) / 0.34, p = left; left += ws[i]; return [c, p, k, y - dir * drop(k) * fall]; }).filter((a) => a[2] > 0);
      // 縁を先に全部描き、隣の文字に縁がかぶらないようにする
      for (const pass of [0, 1]) for (const [c, px, k, py] of at) { x.globalAlpha = clamp(k * 4) * alpha; if (!pass) { x.shadowColor = edge; x.shadowBlur = size * 0.16; x.strokeStyle = edge; x.lineWidth = size * 0.2; x.strokeText(c, px, py); x.shadowColor = 'transparent'; } else { x.fillStyle = fill; x.fillText(c, px, py); } }
      x.globalAlpha = 1;
    };
    const plain = (text, y, size, alpha, edge, fill = CHINA) => { if (alpha <= 0) return; x.save(); x.globalAlpha = clamp(alpha); x.font = `${size}px Zen`; x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = edge; x.shadowColor = edge; x.shadowBlur = size * 0.2; x.lineWidth = size * 0.24; x.strokeText(text, W / 2, y); x.shadowColor = 'transparent'; x.fillStyle = fill; x.fillText(text, W / 2, y); x.restore(); };
    const cover = (pic, punch = 1) => { const w = W * punch, h = H * punch; x.drawImage(pic, (W - w) / 2, (H - h) / 2, w, h); };
    const draw = async (f) => {
      const c = cuts.findLast((q) => q.frame <= f), t = (f - c.frame) / FPS, i = Math.round(c.from * 60) + (f - c.frame) * 60 / FPS, name = (s) => `${s}-${String(i).padStart(4, '0')}.jpg`;
      if (c.shot === 'play') {
        // 実際に遊ぶ画面を3つ重ねる。見出しは上
        x.fillStyle = '#e9efe4'; x.fillRect(0, 0, W, H);
        const w = 980, h = Math.round(w * 390 / 844), top = 456;
        for (const k of [0, 1, 2]) { const pic = await image(name(`play${k + 1}`)), s = out3((t - k * 0.09) / 0.32), px = (W - w) / 2 + (1 - s) * (k % 2 ? -1 : 1) * W, py = top + k * (h + 28); x.save(); x.beginPath(); x.roundRect(px - 9, py - 9, w + 18, h + 18, 42); x.fillStyle = '#1f3f8f'; x.fill(); x.beginPath(); x.roundRect(px, py, w, h, 34); x.clip(); x.drawImage(pic, px, py, w, h); x.restore(); pic.close(); }
        words('3つの世界、', 200, 128, t - 0.02, '#152b66', { fall: 64 }); words('6つのステージ。', 366, 128, t - 0.2, '#152b66', { fall: 64 });
        return;
      }
      const pic = await image(name(c.shot));
      // 場面の頭で、わずかに寄ってから戻し、切り替わりを曲に乗せる
      cover(pic, 1 + 0.03 * (1 - out3(t / 0.28)) * (c.soft || c.title ? 0 : 1)); pic.close();
      const edge = EDGE[c.ink];
      for (const s of c.says ?? []) {
        const k = t - s.t, gone = s.until ? 1 - clamp((t - s.until + 0.06) / 0.1) : 1; if (k <= 0 || gone <= 0) continue;
        const size = s.big ? 216 : 146, line = s.big ? 232 : 172, base = (s.under ? 1610 : 1690) - (s.lines.length - 1) * line;
        s.lines.forEach((l, n) => words(l, base + n * line, size, k - n * 0.2, edge, { dir: s.rise ? -1 : 1, alpha: gone, fall: s.lines.length > 1 ? 64 : 210 }));
        if (s.under) plain(s.under, base + s.lines.length * line - 46, 62, (k - 0.55) * 5, edge, GOLD);
      }
      if (c.title) {
        const a = out3((t - 0.12) / 0.45), lw = 1000 * (1.1 - 0.1 * a), lh = lw * logo.height / logo.width; x.globalAlpha = a; x.drawImage(logo, (W - lw) / 2, 330 - lh / 2, lw, lh); x.globalAlpha = 1;
        plain('スマホでも、PCでも', 1412, 74, (t - 0.75) * 5, '#152b66'); words('ブラウザですぐ遊べる', 1552, 116, t - 0.9, '#152b66', { gap: 0.025, wide: 930 });
        plain('インストール不要・無料', 1672, 66, (t - 1.35) * 5, '#152b66', GOLD); plain('Claude Opus 5.6 で制作', 1800, 46, (t - 1.7) * 4, '#152b66');
      }
      if (c.flash) { const k = 1 - clamp(t / 0.16); if (k > 0) { x.fillStyle = `rgba(255,252,240,${k * k * 0.45})`; x.fillRect(0, 0, W, H); } }
    };
    const frames = Math.round(TOTAL * FPS);
    if (look) { for (let f = 0; f < frames; f += FPS / 4) { await draw(Math.round(f)); await fetch(`/__save/cut-${String(Math.round(f * 60 / FPS)).padStart(4, '0')}.jpg`, { method: 'POST', body: await new Promise((d) => canvas.toBlob(d, 'image/jpeg', 0.88)) }); } return { frames }; }
    const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }; const sent = []; let last = -1, bad = 0, bug = null;
    const venc = new VideoEncoder({ error: (e) => { bug = e; }, output: (chunk, meta) => { if (meta?.decoderConfig?.description) sent.push(window.__chunk('avcC', meta.decoderConfig.colorSpace ?? {}, b64(new Uint8Array(meta.decoderConfig.description)))); if (chunk.timestamp <= last) bad++; last = chunk.timestamp; const u = new Uint8Array(chunk.byteLength); chunk.copyTo(u); sent.push(window.__chunk('v', chunk.type === 'key', b64(u))); } });
    venc.configure({ codec: 'avc1.64002A', width: W, height: H, framerate: FPS, bitrate: RATE, bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration: 'prefer-hardware' });
    const keys = new Set(cuts.map((c) => c.frame));
    for (let f = 0; f < frames; f++) { if (bug) throw bug; await draw(f); const v = new VideoFrame(canvas, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); venc.encode(v, { keyFrame: keys.has(f) || f % (FPS * 2) === 0 }); v.close(); while (venc.encodeQueueSize > 6) await new Promise((d) => setTimeout(d, 2)); }
    await venc.flush();
    const a = window.__audio, aenc = new AudioEncoder({ error: (e) => { bug = e; }, output: (chunk, meta) => { if (meta?.decoderConfig?.description) sent.push(window.__chunk('asc', 0, b64(new Uint8Array(meta.decoderConfig.description)))); const u = new Uint8Array(chunk.byteLength); chunk.copyTo(u); sent.push(window.__chunk('a', chunk.timestamp, b64(u))); } });
    aenc.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const L = a.getChannelData(0), Q = a.getChannelData(1); for (let i = 0; i < a.length; i += 4800) { const n = Math.min(4800, a.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(Q.subarray(i, i + n), n); aenc.encode(new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d })); }
    await aenc.flush(); await Promise.all(sent); if (bug) throw bug; return { frames, bad, length: a.length };
  }, { cuts, TOTAL, FPS, look, RATE });
  if (!look) {
    const pick = (k) => parts.filter((p) => p[0] === k), v = pick('v').map((p) => ({ key: p[1], data: p[2] })), a = pick('a').map((p) => p[2]);
    const file = muxMp4({ width: 1080, height: 1920, fps: FPS, avcC: pick('avcC')[0][2], samples: v }, { rate: 48000, config: pick('asc')[0][2], delay: Number(process.env.AAC_DELAY ?? 0), length: info.length, samples: a });
    writeFileSync(DEST, file); console.log('映像', v.length, '枚 逆順', info.bad, '音', a.length, '容量', `${(file.length / 1e6).toFixed(1)}MB`, JSON.stringify(pick('avcC')[0][1]));
  }
} finally { await studio.close(); }
