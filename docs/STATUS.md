# 現在地と次の作業

最終更新: 2026-12-29

## 現在地

工程1(土台)。物理の移植と軌道一致テストが済んだ。次は主人公の造形。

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

1. 主人公ツグをBlenderで造形し、全動作を作る(工程2)。

## 覚えておくこと

- Gitの名前とメールは、このリポジトリだけに設定した(GitHubの公開用noreplyアドレス)。会社のメールアドレスは履歴に入れない。
- `改良版プロンプト.md` が依頼の原文。`ベースプロンプト.txt` とともに私的なメモなので、`.git/info/exclude` でコミットから外している。
- `X:\ClaudeCode Project\Opus5.6Game` は別のプロジェクト。触らない。
