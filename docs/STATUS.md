# 現在地と次の作業

最終更新: 2026-12-30

## 現在地

2026-12-30に公開した。

- 公開URL: https://shared-html-library.github.io/Gravity-shift-Opus5-6/
- リポジトリ: https://github.com/shared-html-library/Gravity-shift-Opus5-6 (`main` への push で自動公開)

8回目の第三者評価で、採点した8項目がすべて3点(残りの項目は前の回の点か測定で確認)。公開後のURLで、1280x720のキーと390x844の指は6ステージすべて、844x390の指は1、4、6面をクリアした。スマホ固有の動き9項目と、WebKitでの起動も確かめた。実機のスマホと、耳での音の確認はしていない。

公開直後に、利用者の環境で「はじめる」「器の棚」が効かない不具合が見つかり、同日に直した。残響の音を44100Hz固定で作っていて、出力が48000Hzなどの機器では例外になり、画面の切り替えまで進まなかった。このPCは44100Hz、確認の多くはEnterキーか検証用の入口からだったので、見逃した。機器の周波数で作るように直し、音が失敗しても無音で続くようにした。`tests/sound.test.ts` と `scripts/buttons.ts` で再発を見張る。

## 承認の記録(2026-12-29、すべて承認された)

| 対象 | 範囲 |
|---|---|
| ローカルのGitへのコミット | 承認済み |
| 導入 | Blender 5.2.6(`tools/blender`)、元リポジトリ(`reference/original`)、package.json のnpm一式、検証用WebKit(`tools/browsers`) |
| 起動と停止 | 開発用サーバー(127.0.0.1のみ)、Chrome(一時プロファイル)、Blender、WebKit。自分が起動したものだけ止める |
| 作り直しと削除 | この制作で自分が作ったファイルと一時プロファイルだけ |
| 後からの追加 | 無料かつ MIT / Apache-2.0 / BSD / ISC / OFL / CC0、npmか開発元の公式配布元、作業フォルダ内のみ、1件200MB以下なら確認不要 |
| push、公開 | 2026-12-30に承認。`shared-html-library/Gravity-shift-Opus5-6` の `main` |

公開先は組織アカウント https://github.com/shared-html-library 。リポジトリ名の第一候補は `Gravity-shift-Opus5-6`(公開URLは `https://shared-html-library.github.io/Gravity-shift-Opus5-6/` の見込み)。作成とPages設定は利用者が行う。

## 次の作業

1. 利用者が実機のスマホで見つけた点を直す。確かめてほしい点は、動きの滑らかさ、発熱、ボタンの押しやすさ、ノッチまわり、iPhoneで音が鳴るか、6面序盤の難しさ。
2. 直すなら `docs/03-rubric.md` の「残る差」から。
3. 公開後のURLでの確認: `node scripts/route.ts 1 1280x720 --shards --url=<公開URL>`、`node scripts/touch.ts <公開URL>`。

## 覚えておくこと

- Gitの名前とメールは、このリポジトリだけに設定した(GitHubの公開用noreplyアドレス)。会社のメールアドレスは履歴に入れない。
- `改良版プロンプト.md` が依頼の原文。`ベースプロンプト.txt` とともに私的なメモなので、`.git/info/exclude` でコミットから外している。
- `X:\ClaudeCode Project\Opus5.6Game` は別のプロジェクト。触らない。
- この開発環境は画面がリモート接続で32Hzに制限されている。性能は `UNCAP=1 node scripts/perf.ts 390x844 3 4` のように上限を外して測る。
