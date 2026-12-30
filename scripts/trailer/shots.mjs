// トレーラーの撮影台本。どの面の、どこを、どのカメラで、どの速さで撮るか。
// at: 立たせる場所(足場の面+0.5) pre: 撮る前に進めておく秒 length: 撮る秒 slow: 撮り始めてからの秒 t に対する速さ
import { readFileSync } from 'node:fs';
import { route, script } from './studio.mjs';
const full = (n, from) => route(JSON.parse(readFileSync(`tests/routes/${n}-shards.json`, 'utf8'))).slice(Math.round((from ?? 0) * 60));
/** 主人公を追うカメラ。ahead: 進む先をどれだけ見せるか cy: 画面の中心の高さ h: 画面に入る高さ */
const follow = (ahead, cy, h, k = 0.16) => `m.x=(m.x??x)+(x-(m.x??x))*${k > 1 ? 1 : k};m.y=(m.y??y)+(y-(m.y??y))*0.08;place(G===0?0:x*0.7+m.x*0.3+${ahead},${cy},${h});`;
export const SHOTS = [
  // 飛べない鳥。走る姿を近くから
  { name: 'run', stage: 1, at: [-20, -2.5], plan: script('R:400'), pre: 0.4, length: 2.6, slow: 0.66, cam: follow('0.55-t*0.12', '-1.7+t*0.05', '5.2+t*0.25') },
  // 穴へ走り落ち、返って天井へ落ちる。返る瞬間(76ステップ目)を、小節の頭(2.4秒)に合わせる
  { name: 'fall', stage: 1, at: [36.7, -1.3], plan: script('R:108 F R:400'), pre: 0.667, length: 5.0, slow: 't<0.7?1:t<2.4?0.262:t<2.75?0.35:0.5', cam: `m.x=(m.x??x)+(x-(m.x??x))*0.2;m.y=(m.y??y)+(y-(m.y??y))*0.1;const c=Math.min(0.3,m.y-0.7);m.c=t<2.45?c:Math.max(m.c,c);place(x*0.7+m.x*0.3+0.9,m.c,t<2.4?10.2-Math.max(0,t)*0.9:Math.min(10.4,8.04+(t-2.4)*2.4));` },
  // 島から島へ、床と天井を渡る
  { name: 'isles', stage: 1, plan: full(1), pre: 12.75, length: 2.6, cam: follow('1.25', '0.35', '10.6') },
  { name: 'fire', stage: 4, plan: full(4), pre: 10.4, length: 2.4, cam: follow('1.2', '0.4', '10.4') },
  { name: 'dash', stage: 4, plan: full(4), pre: 13.3, length: 2.4, cam: follow('0.9', '0.6', '10.8', 0.1) },
  { name: 'night', stage: 5, at: [35, -2.5], plan: script('R:1 J R:113 F R:78 F R:400'), pre: 0.1, length: 4.2, cam: follow('1.1', '0.1', '13.6', 0.12) },
  { name: 'break', stage: 1, at: [64.9, -2.1], plan: script('R:44 N:44 R:24 J R:300'), pre: 0.3, length: 3.2, slow: 't<0.43?1:t<1.62?0.38:t<2?0.75:1', cam: follow('0.4', '-1.0', '6.8') },
  { name: 'last', stage: 6, plan: full(6), pre: 21.55, length: 2.8, cam: follow('0.9', '1.0', '11') },
  // 実際に遊ぶ画面。スマホを横に持った大きさ
  { name: 'play1', stage: 2, ui: true, touch: true, w: 844, h: 390, dpr: 1.28, plan: full(2), pre: 7.0, length: 2.6 },
  { name: 'play2', stage: 3, ui: true, touch: true, w: 844, h: 390, dpr: 1.28, plan: full(3), pre: 8.4, length: 2.6 },
  { name: 'play3', stage: 6, ui: true, touch: true, w: 844, h: 390, dpr: 1.28, plan: full(6), pre: 10.2, length: 2.6 },
  { name: 'title', length: 5.0, cam: 'place(G.session.player.x+0.1,G.session.player.y+0.55-Math.min(1,t/5)*0.1,7.6-Math.min(1,t/5)*0.45)' },
];
