# クレジットとライセンス

絵、造形、動き、音、曲、ステージ、題字は、すべてこのゲームのために作った。外部の画像、音、3Dモデルは使っていない。

## 公開物に含まれるもの

| 名前 | 用途 | ライセンス(原文を確認) | 入手元 |
|---|---|---|---|
| three.js 0.188.0 | WebGLの描画 | MIT(`node_modules/three/LICENSE`) | https://github.com/mrdoob/three.js |
| Zen Antique Soft | 画面の文字。使う文字だけを抜き出して同梱。元のファイルは `art/fonts/` | SIL OFL 1.1(`art/fonts/OFL.txt`。予約フォント名の指定なし) | https://github.com/googlefonts/zen-antique |

ライセンスの全文は、公開物の `licenses.txt` にも入れている。

`tests/original/` の `Player.js` と `Level.js` は、元のゲーム https://github.com/AquaGl0w/Antigravity_Gravity-shift からの無改変の複製(README にMITの記載)。軌道の一致テストの基準で、公開するゲームには含まれない。

## 制作だけに使い、公開物に含まれないもの

| 名前 | 用途 | ライセンス |
|---|---|---|
| Blender 5.2.6 LTS | 造形と背景の描画(作った物に制約は及ばない) | GPL |
| Vite 8.4.6 | ビルド | MIT |
| TypeScript 7.1.2 | 型検査 | Apache-2.0 |
| @types/three 0.188.0 | 型情報 | MIT |
| playwright-core 1.66.1、検証用WebKit | 自動操作と撮影 | Apache-2.0(WebKitはLGPL/BSD) |
| sharp 0.35.6 | 画像の変換 | Apache-2.0 |
| @gltf-transform 4.5.1、meshoptimizer 1.3.0 | 3Dデータの軽量化 | MIT |
| subset-font 2.10.0 | 書体から使う文字を抜き出す | BSD-3-Clause |
