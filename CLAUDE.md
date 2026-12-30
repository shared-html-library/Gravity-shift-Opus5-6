# Gravity Shift リメイク

2026年5月に作ったブラウザゲーム(https://github.com/AquaGl0w/Antigravity_Gravity-shift )を、商用ゲームと並べて見劣りしない品質に作り直し、GitHub Pagesで公開する。AIエージェントが絵・動き・自律的な改善でどこまで進んだかを確かめるのが目的。依頼の原文は `改良版プロンプト.md`(ローカルのみ)。

## 再開するとき

1. `docs/STATUS.md`(現在地、承認の範囲、次の作業)と `git log` を読む。
2. 必要に応じて `docs/02-design.md`(決定事項)、`docs/03-rubric.md`(評価項目と最新の評価)、`docs/01-research.md`(調査と出典、元の物理の癖)を読む。

## 守ること

- 操作の手触りは元の `Player.js` と同じ。軌道の一致テストを必ず通す。例外は動く足場に押されたときだけ(元は反対側へ飛ぶ。`docs/STATUS.md`)。
- 有料のものは使わない。他作品の表現を複製しない。外部のものは `CREDITS.md` に記録する。
- 静的ファイルだけで、`/リポジトリ名/` の下でも動かす。元のリポジトリは変更しない。
- 承認の範囲(`docs/STATUS.md`)を超える導入、削除、外部送信は、先に確認する。公開先は https://shared-html-library.github.io/Gravity-shift-Opus5-6/ 。
- 新しい分野に入る前にプロのやり方を調べ、結論を `docs/01-research.md` に足す。
- 絵と動きは、実際に動かした画面と連続コマを見て判断する。
- 自分が起動したプロセスは、作業の終わりに止める。
- 区切りごとに記録を更新してコミットする。文書とコメントは日本語。

## 起動とテスト

- 導入: `npm install`。Blenderは `tools/blender/blender.exe`(5.2.6 LTS、照合値は docs/01-research.md)。
- 起動: `npm run dev` → http://127.0.0.1:5173/
- 型検査とビルド: `npm run build`(出力は `dist/`)
- テスト: `npm test`(元の実装との軌道一致、補助の範囲)
- 造形: `tools/blender/blender.exe -b -P art/tsugu.py`、背景は `art/backdrop.py` → `node scripts/pack.ts`、文様は `scripts/patterns.ts`、絵付けは `scripts/paint.ts`、文字を増やしたら `node scripts/font.ts`。
- 配置を変えたら: `node scripts/solve.ts all`(と `--shards`)でクリアできる入力を探し直し、`node scripts/route.ts 1 1280x720 [--touch] [--shards]` で実際のキーや指として通す。
- 難しい遊び方と実績: `node scripts/modes.ts 1280x720 [--touch] [--url=]`(題名から押して、風鈴なしと無傷を最後まで)。`route.ts` は `--rule=bare` で風鈴なしになる。
- 題名の選択と導線: `node scripts/flow.ts 1280x720 [--touch] [--url=]`(はみ出しと重なりも調べる。375x667 と 667x375 も流す)。
- 横持ちと全画面の案内: `node scripts/guide.ts 390x844 [--url=]`(800x300 も流す。横向きでブラウザの帯が残った高さ)。アイコンは `scripts/appicon.ts`。
- 見た目の確認: `scripts/play.ts`(操作して撮る)、`scripts/burst.ts`(連続コマ)、`scripts/uishots.ts`(UI一式)、`scripts/sheet.ts`(並べる)。音は `scripts/sound.ts`。撮るときは `?best` で画質を固定する。
- 遊びやすさ: `node scripts/human.ts 1 0.2`(押し間違いを入れた通りやすさ)、`scripts/touch.ts`(スマホ固有の動き)、`scripts/buttons.ts`(題名のボタンを、出力周波数を変えて実際に押す。このPCは44100Hzで、一般の機器は48000Hzが多い)、`scripts/stripes.ts`(GPUの違いで足場に横線が出ないか)。
- 移動が残らないか: `node scripts/stuck.ts [URL]`(離した知らせが抜ける、形が違う場合)。遊びの途中で `F8` を押すと、直前の操作の記録をコピーできる。
- 動く足場で飛ばないか: `node scripts/warp.ts`(`--old` で元の挙動)。
- 公開と同じ条件: `npm run build` → `node scripts/subpath.ts 4180` で `/Gravity-shift-Opus5-6/` の下に配信し、`route.ts` に `--url=` を渡す。
- 比較画像: `compare.ts`(元)→ `uishots.ts 1280x720`、`play.ts` → `comparesheet.ts`。
- トレーラー動画: `node scripts/trailer/shoot.mjs`(撮影)→ `edit.mjs`(編集)→ `check.mjs`(再生して検査)。出力は `trailer/`(Git対象外)。詳しくは `docs/STATUS.md`。
- このPCの `python` は中身のない入口。編集や計算は node で行う。
