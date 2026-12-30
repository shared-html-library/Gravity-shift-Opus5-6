// 圧縮済みの映像と音を、1つのMP4にまとめる。先頭に目次を置き、読み込みながら再生できるようにする。
const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; }, u16 = (...v) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeUInt16BE(x & 0xffff, i * 2)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type), body]); }, bytes = (...v) => Buffer.from(v);
const UNIT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** 同じ値の続きをまとめる */
const runs = (list) => { const out = []; for (const v of list) { if (out.length && out.at(-1)[1] === v) out.at(-1)[0]++; else out.push([1, v]); } return out; };

/** video: { width, height, fps, avcC, samples: [{ data, key }] } audio: { rate, config, delay, length, samples: [data] } */
export function muxMp4(video, audio) {
  const scale = 60000, step = scale / video.fps, seconds = video.samples.length / video.fps, movie = Math.round(seconds * 1000);
  // 半秒ずつ、映像と音を交互に並べる
  const group = video.fps / 2, plan = { v: [], a: [] }, order = []; let ai = 0;
  for (let i = 0; i < video.samples.length; i += group) {
    const v = video.samples.slice(i, i + group), until = i + group >= video.samples.length ? audio.samples.length : Math.min(audio.samples.length, Math.ceil(((i + group) / video.fps) * audio.rate / 1024)), a = audio.samples.slice(ai, until); ai = until;
    order.push(['v', v.map((s) => s.data)], ...(a.length ? [['a', a]] : []));
  }
  const build = (start) => {
    let at = start; const offsets = { v: [], a: [] }, counts = { v: [], a: [] };
    for (const [k, list] of order) { offsets[k].push(at); counts[k].push(list.length); for (const d of list) at += d.length; }
    const stbl = (stsd, stts, stss, sizes, k) => box('stbl', box('stsd', u32(0, 1), stsd), box('stts', u32(0, stts.length), u32(...stts.flat())), ...(stss ? [box('stss', u32(0, stss.length), u32(...stss))] : []),
      box('stsc', u32(0), (() => { const r = []; counts[k].forEach((n, i) => { if (!r.length || r.at(-1)[1] !== n) r.push([i + 1, n, 1]); }); return Buffer.concat([u32(r.length), u32(...r.flat())]); })()), box('stsz', u32(0, 0, sizes.length), u32(...sizes)), box('stco', u32(0, offsets[k].length), u32(...offsets[k])));
    const trak = (id, wide, high, sound, time, length, handler, name, head, table, edit) => box('trak', box('tkhd', u32(3, 0, 0, id, 0, movie, 0, 0), u16(0, 0, sound ? 0x100 : 0, 0), UNIT, u32(wide << 16, high << 16)), box('edts', box('elst', u32(0, 1, movie, edit, 0x10000))),
      box('mdia', box('mdhd', u32(0, 0, 0, time, length), u16(0x55c4, 0)), box('hdlr', u32(0, 0), Buffer.from(handler), u32(0, 0, 0), Buffer.from(name + '\0')), box('minf', head, box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), table)));
    const avc1 = box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(video.width, video.height), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), box('avcC', video.avcC), box('colr', Buffer.from('nclx'), u16(1, 1, 1), bytes(0)), box('pasp', u32(1, 1)));
    const desc = (tag, body) => Buffer.concat([bytes(tag, 0x80, 0x80, 0x80, body.length), body]);
    const esds = desc(3, Buffer.concat([u16(2), bytes(0), desc(4, Buffer.concat([bytes(0x40, 0x15, 0, 0, 0), u32(192000, 192000), desc(5, audio.config)])), desc(6, bytes(2))]));
    const mp4a = box('mp4a', Buffer.alloc(6), u16(1), u32(0, 0), u16(2, 16, 0, 0), u32(audio.rate * 65536), box('esds', u32(0), esds));
    const vt = stbl(avc1, runs(video.samples.map(() => step)), video.samples.flatMap((s, i) => (s.key ? [i + 1] : [])), video.samples.map((s) => s.data.length), 'v');
    const at2 = stbl(mp4a, runs(audio.samples.map(() => 1024)), null, audio.samples.map((s) => s.length), 'a');
    return box('moov', box('mvhd', u32(0, 0, 0, 1000, movie, 0x10000), u16(0x100, 0), u32(0, 0), UNIT, u32(0, 0, 0, 0, 0, 0, 3)),
      trak(1, video.width, video.height, false, scale, video.samples.length * step, 'vide', 'Video', box('vmhd', u32(1, 0, 0)), vt, 0),
      trak(2, 0, 0, true, audio.rate, audio.samples.length * 1024, 'soun', 'Audio', box('smhd', u32(0, 0)), at2, audio.delay));
  };
  const ftyp = box('ftyp', Buffer.from('isom'), u32(0x200), Buffer.from('isomiso2avc1mp41')), size = build(0).length, data = Buffer.concat(order.flatMap(([, l]) => l));
  return Buffer.concat([ftyp, build(ftyp.length + size + 8), u32(data.length + 8), Buffer.from('mdat'), data]);
}
