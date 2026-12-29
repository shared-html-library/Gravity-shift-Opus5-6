# 現在地と次の作業

最終更新: 2026-12-29

## 現在地

6ステージ、音、UI、スマホ操作まで動く。キーと指の両方で全ステージをクリアできることを確認済み。第三者評価と改善を繰り返している段階(結果は `docs/03-rubric.md`)。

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

1. 第三者評価で出た弱点を、重要な順に直す。
2. 元のゲームとの比較画像を作り、push と公開の承認を求める。

## 覚えておくこと

- Gitの名前とメールは、このリポジトリだけに設定した(GitHubの公開用noreplyアドレス)。会社のメールアドレスは履歴に入れない。
- `改良版プロンプト.md` が依頼の原文。`ベースプロンプト.txt` とともに私的なメモなので、`.git/info/exclude` でコミットから外している。
- `X:\ClaudeCode Project\Opus5.6Game` は別のプロジェクト。触らない。
- この開発環境は画面がリモート接続で32Hzに制限されている。性能は `UNCAP=1 node scripts/perf.ts 390x844 3 4` のように上限を外して測る。
