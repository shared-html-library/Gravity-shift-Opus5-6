# 現在地と次の作業

最終更新: 2026-12-30

## 現在地

制作は終わり、push と公開の承認待ち。8回目の第三者評価で、採点した8項目がすべて3点(残りの項目は前の回の点か測定で確認)。6ステージ、音、UI、スマホ操作がそろい、評価と測定の結果は `docs/03-rubric.md` にある。実機のスマホと、耳での音の確認はしていない。

## 承認の記録(2026-12-29、すべて承認された)

| 対象 | 範囲 |
|---|---|
| ローカルのGitへのコミット | 承認済み |
| 導入 | Blender 5.2.6(`tools/blender`)、元リポジトリ(`reference/original`)、package.json のnpm一式、検証用WebKit(`tools/browsers`) |
| 起動と停止 | 開発用サーバー(127.0.0.1のみ)、Chrome(一時プロファイル)、Blender、WebKit。自分が起動したものだけ止める |
| 作り直しと削除 | この制作で自分が作ったファイルと一時プロファイルだけ |
| 後からの追加 | 無料かつ MIT / Apache-2.0 / BSD / ISC / OFL / CC0、npmか開発元の公式配布元、作業フォルダ内のみ、1件200MB以下なら確認不要 |
| push、公開 | **未承認**。終盤に依頼する |

公開先は組織アカウント https://github.com/shared-html-library 。リポジトリ名の第一候補は `Gravity-shift-Opus5-6`(公開URLは `https://shared-html-library.github.io/Gravity-shift-Opus5-6/` の見込み)。作成とPages設定は利用者が行う。

## 次の作業

1. 利用者から push と公開の承認、リポジトリのURLをもらう。
2. `git remote add origin <URL>` → `git push -u origin main`。Actions がテスト、ビルド、公開まで行う(`.github/workflows/pages.yml`)。ワークフローのファイルを含むので、認証に workflow の権限が要る。
3. 公開後のURLで `node scripts/route.ts 1 1280x720 --url=<公開URL>`、`scripts/touch.ts <公開URL>` を通し、画面を撮って確かめる。
4. 利用者が実機のスマホで見つけた点を直す。

利用者が行う設定: `shared-html-library` に `Gravity-shift-Opus5-6` を Public、README・.gitignore・ライセンスなしで作成 → Settings → Pages → Source を「GitHub Actions」。

## 覚えておくこと

- Gitの名前とメールは、このリポジトリだけに設定した(GitHubの公開用noreplyアドレス)。会社のメールアドレスは履歴に入れない。
- `改良版プロンプト.md` が依頼の原文。`ベースプロンプト.txt` とともに私的なメモなので、`.git/info/exclude` でコミットから外している。
- `X:\ClaudeCode Project\Opus5.6Game` は別のプロジェクト。触らない。
- この開発環境は画面がリモート接続で32Hzに制限されている。性能は `UNCAP=1 node scripts/perf.ts 390x844 3 4` のように上限を外して測る。
