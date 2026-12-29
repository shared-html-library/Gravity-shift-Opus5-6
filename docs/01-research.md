# 調査の結論と出典

最終更新: 2026-12-29。【確認】は出典か実物で確かめたこと、【判断】はそこからの推測や選択。

## 1. 元のゲーム(基準コミット `c5032b4`)

【確認】ソースと公開ページ(https://aquagl0w.github.io/Antigravity_Gravity-shift/)で確認。

- Three.js 0.170(CDN)、ビルドなし。3ステージ、右端のゴールまでの長さは約110 / 160 / 210単位。
- 固定60Hz。1ステップの順序は「level.update → player.update → 入力のjustPressedを消す」。
- 途中復帰なし。ミスするとゲームオーバー画面を経てステージの最初から。
- 反転時にカメラが180度回る(新版では採用しない。画面上の左右と操作が逆になるため)。

### 物理の定数と、移植で崩しやすい癖

| 項目 | 値 |
|---|---|
| 当たり判定 | 1×1(半幅0.5)。足場・危険物・ダッシュ・ゴールは余白0.001、反転ゾーンは四方に0.2拡大し余白なし |
| 移動 / ジャンプ / 重力 / 落下上限 | 8 / 15 / 40 / 20(単位は毎秒) |
| 反転の初速 | 手動 2、自動ゾーン 4(どちらも新しい重力方向の逆符号 `v = n * gravityScale`。**直後の重力計算で減速し向きが変わる**) |
| ダッシュ | 触れている間 `dashBoost = forceX`。毎ステップ0.95倍、絶対値0.5未満で0 |
| 場外 | y < -15 または y > 15 |

- 左右の速度は入力で即決まる(加速なし)。ジャンプの高さはボタンの長さで変わらない。
- 動く足場の移動量は、入力処理より前に、前ステップで接地していた場合だけ加算する。
- X軸、Y軸の順に別々に解決する。X解決で `velocity.x = 0` になると、同じステップの残りの足場はX補正しない。
- 手動反転は接地中でもできる。`canFlip` は接地か自動ゾーンで回復する。
- 自動ゾーンは「トグル」で、`forceScale` は使われていない。複数ゾーンの再発動防止は最後に触れた番号で行う。衝突解決の前と後の位置の両方で判定する。
- 危険物に触れたステップでは、ゾーンとゴールの判定をせずに終わる。
- レーザーは `interval` ごとに点灯・消灯が入れ替わる(1周期は2倍)。初期状態は `offset % interval < interval/2`。
- 動く足場は `sin(timer * speed)` の往復。

【判断】計算上の目安: ジャンプの高さ約2.8、滞空0.75秒、水平約6。ダッシュは離れた後に約 `forceX × 0.32` だけ余分に進む。

## 2. 参考にする商用ゲーム(学ぶのは考え方だけ)

| 作品 | 学ぶこと | 出典 |
|---|---|---|
| Celeste | 失敗を減らす補助。足場を離れた後のジャンプ猶予、着地前の先行入力。どれもプレイヤーに少し有利になる向きに調整 | [作者の記事](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html)(時間の数値は記載なし。[GameRant](https://gamerant.com/celeste-coyote-time-mechanic-platforming-impact-hidden-mechanics/)は猶予を5フレームとする) |
| VVVVVV | 重力反転1つを新しい状況で掘り下げる。1区画1アイデア。ミスの罰を除き、一瞬で区画の頭に戻す | [分析1](https://www.gamedeveloper.com/game-platforms/analysis-how-i-vvvvvv-i-unlocks-the-creativity-chocolate-box) / [分析2](https://www.gamedeveloper.com/pc/analysis-the-flip-side---i-vvvvvv-i-s-fiendish-heart) |
| Ori and the Will of the Wisps | 3Dキャラクターを多層の背景に置く構成。明暗と誘導線で進路を見せる。地域ごとに色を変える。表情を優先した手付けの動き | [美術の取材](https://www.thegamer.com/ori-and-the-will-of-the-wisps-art-interview/) / [Unityの事例](https://images.response.unity3d.com/Web/Unity/%7Bc0e25058-e259-4146-a977-1fc57d3b6278%7D_OriWillofTheWispsCaseStudy_Multiplatform.pdf)(検索結果の要約で確認、本文は未読) |
| GRIS | 色を主役にし、進行に合わせて画面が変わる。音楽が行動に応じて変わる | [MCV](https://www.mcvuk.com/development/50-shades-of-gris-how-nomada-studio-created-a-game-that-evolves-visually-not-only-mechanically) |
| Alto's Odyssey | スマホ向けの引き算。形を単純にして本質を残す。少ない素材とルールで大きく見せる | [IGF取材](https://www.gamedeveloper.com/business/road-to-the-igf-team-alto-s-i-alto-s-odyssey-i-) |

手応え全般は「Juice it or lose it」「The art of screenshake」の系譜([解説](https://www.gameanalytics.com/blog/squeezing-more-juice-out-of-your-game-design))。演出は核となる操作を強調するために使い、量で押さない。

限界: 記事からは、キャラと背景の見分け方やスマホ操作の具体的な数値は得られなかった。その部分の基準は【判断】で決めている(`03-rubric.md`)。

## 3. 進め方

| 手法 | 得たこと | 採用 |
|---|---|---|
| 従来の開発 | 本制作の前に、完成品質の短い区間([バーティカルスライス](https://www.gamedeveloper.com/production/building-simulations-part-4---the-connected-systems-playable))で作り方を検証する。配置は仮の箱で先に固める | 採用。関門にする |
| AIを使う開発 | エージェント自身がゲームを動かし、画像を開いて見て直す。状態を文字で返す窓口と、時間を固定で進める関数を用意する([OpenAIのスキル](https://skills.lc/openai/skills/openai-skills-skills-curated-develop-web-game-skill-md)、[解説](https://ai-game.dev/blog/automated-game-testing)) | 採用 |
| 同上の弱点 | スクリーンショットでは操作感とスマホ実機の性能は分からない。画像の見すぎは費用がかさむ | 軌道テストと連続コマで補い、実機は未確認と報告する。画像は一覧にまとめて見る |
| コードでの3D制作 | Blenderを画面なしで動かし、Pythonで造形・焼き込み・書き出しをし、描画結果を見て直す流れが広まっている([例](https://gist.github.com/Esdeaz/4813b877dff22dda12b812409efaa446)、[three.jsへの受け渡し](https://dev.to/heygalatea/blender-to-threejs-workflow-an-ai-agents-headless-review-1fo2)) | 採用。手続き的な質感はglTFに残らないため、テクスチャに焼き込む |
| 画像・音の生成AI | 無料で、権利が明確で、同じキャラクターを保てるものを確保しにくい | 不採用。造形も音も自作コードで作る |

## 4. 技術の裏づけ

- Blender 5.2.6 LTS(2026-12-15)。`blender-5.2.6-windows-x64.zip` は405,737,032バイト。同じ場所に `.sha256` あり(https://download.blender.org/release/Blender5.2/ )。作ったものは制作者のもので、GPLは成果物に及ばない([マニュアル](https://docs.blender.org/manual/en/4.2/getting_started/about/license.html)、検索結果の要約で確認)。
- このPCのRX 5700 XTで、CyclesのGPU描画(HIP)が使えることをBlender 5.2.6で確認した。zipのSHA256は `005457c5228eb777adadc3587a8d8eef864cac730b92001f6cffd1918c1f033e`。
- three.js: 描画命令は100以下が目安とされ、WebGPUは端末差が大きい([比較](https://levelui.com/resources/webgpu-vs-webgl)、二次情報)。→ WebGL2の `WebGLRenderer` を使う。
- npmの版とライセンス(2026-12-29にレジストリで確認): three 0.188.0 MIT / vite 8.4.6 MIT / typescript 7.1.2 Apache-2.0 / playwright-core 1.66.1 Apache-2.0 / sharp 0.35.6 Apache-2.0 / @gltf-transform 4.5.1 MIT / meshoptimizer 1.3.0 MIT / subset-font 2.10.0 BSD-3-Clause / @types/three 0.188.0 MIT。
- GitHub Pages: 公開サイト1GB以下、転送量は月100GBが目安([制限](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits))。

## 5. 権利

- 陶磁器や金継ぎを題材にした小規模作品は既にある: [Kintsugi](https://maya999.itch.io/kintsugi)(陶磁器の世界で体の部品を集める)、[Sugi: On A Roll](https://baradoros.itch.io/sugi-on-a-roll)(陶器のキャラが転がる)、[Kintsugi Duel](https://binding-bench.itch.io/kintsugi-duel)(格闘)。説明文では、鳥の主人公も重力反転もない。画像は未比較。題材の共通は避けられないが、**体の部品集め、転がる移動、人型の陶器人形は使わない**。
- 避ける表現: 器に顔を付けたキャラクター(Cuphead、美女と野獣のポット)、筆の尾で描く動物(大神)。
- 特許: 重力反転で見つかったのは [US20210146245A1](https://patents.google.com/patent/US20210146245A1/en)。請求項1は端末の動き・傾きのセンサーが要件で、本作はセンサーを使わない。1991年のMetal Stormに、ボタンで床と天井を入れ替える先例がある([Wikipedia](https://en.wikipedia.org/wiki/Metal_Storm_(video_game)))。網羅的な調査ではない。
- 作品名: 「Gravity Shift」という題名のゲームは、[Steam](https://store.steampowered.com/app/4446930/Gravity_Shift/)、[Epic Games Store](https://store.epicgames.com/p/gravity-shift-dd3d9e)、itch.io([例](https://panopticon-games.itch.io/gravity-shift))などに複数ある(2026-12-30に検索)。同じ名の商標登録は、Web検索では見つからなかった。各国の商標データベースは調べていない。有料化や商標出願をするなら、改名か専門家の確認が要る。

## 6. 制作中に足した調査(2026-12-29)

- **キャラクター**: 黒塗りで見分ける、支配的な形を1つ決める、主人公に画面で最大の明暗差を与える([Unity](https://unity.com/blog/design-recognizable-video-game-characters))。
- **背景**: 乗れる縁を最も明るくし、背景は明度差と彩度を落とす([bugnet](https://bugnet.io/blog/readable-game-art-why-clarity-beats-detail)、[Game Developer](https://gamedeveloper.com/design/how-to-reduce-visual-confusion-in-your-game))。
- **カメラ**: 進む先を見せ、上下は落ち着かせる([Scroll Back](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers))。
- **指の操作**: よく使うボタンは親指の近く、押した見た目の反応、安全領域([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/game-controls.md))。押せる大きさは最低44pt([同](https://developer.apple.com/documentation/metal/adapting-your-game-interface-for-smaller-screens.md))。本作は78〜92px。
- **UIの文字**: 小さな文字は背景との差4.5:1以上([Unity](https://unity.com/blog/video-game-accessibility-basics))。読むのに高い読解力を要らなくする([XAG 101](https://learn.microsoft.com/gaming/accessibility/guidelines))。
- **配置**: 安全な場所で仕組みに出会わせてから使わせる([Suzy Cube](https://gamedeveloper.com/design/lessons-from-suzy-cube-level-design-breakdown))。失敗を取り返せる刻みで難しくする([DEV](https://dev.to/gamh5games/designing-difficulty-curves-that-work-in-browser-platformer-games-id8))。
- **音**: 先読みで予約する([web.dev](https://web.dev/articles/audio-scheduling))。鐘や陶器は、減衰する正弦波の束で作れる([Sound on Sound](https://www.soundonsound.com/techniques/synthesizing-bells))。

## 7. 高難易度の遊び方(2026-12-30、検索結果の要約で確認)

- Celesteの金のイチゴは、章を一度もミスせずに終えたときだけ取れ、ミスすると取り直しになる([Wiki](https://celestegame.fandom.com/wiki/Golden_Strawberries_Guide))。
- Shovel Knightは復帰地点を壊すと宝石が出て、その面の復帰地点をすべて壊すと実績になる。安全網を、自分で手放すかどうかの選択にしている([開発元の記事](https://www.yachtclubgames.com/blog/check-point-design))。
- Super Meat Boyは、章をミスなしで終える実績がある。復帰はほぼ瞬時で、失敗の負担を軽くしている([実績の一覧](https://www.gamerevolution.com/guides/48502-super-meat-boy-achievements)、[開発者の説明](https://www.gamedeveloper.com/game-platforms/-i-super-meat-boy-i-s-mcmillen-explains-why-so-hard-))。
- → 難しい遊び方は自分で選ぶもの、として分ける。配置と物理は変えない。やり直しは速く保つ。達成は実績として残す。

## 8. スマホの全画面と横持ち(2026-12-30、検索結果の要約で確認。実機では未確認)

- iPhoneのブラウザで全画面にできるのは動画だけ、という報告が2026年3月にもある([WebKit](https://bugs.webkit.org/show_bug.cgi?id=310661))。対応表ではiOS版Safariは27まで「一部対応」で、iPhoneとiPadを分けていない([caniuse](https://caniuse.com/mdn-api_element_requestfullscreen))。iOS 26で全画面のゲームに対応したとする記事もあり、食い違う([記事](https://gamingonphone.com/news/apple-brings-full-screen-browser-gaming-to-safari-with-ios-26))。→ 機種名で決めず、その場で使えるかを見る。断られたら別の方法を出す。
- 向きの固定は、全画面であることを条件にするブラウザがある([W3C](https://www.w3.org/TR/screen-orientation/))。→ 全画面にしてから固定し、できなくても続ける。
- ホーム画面のアイコンから開くと、ブラウザの帯が消える。iOS 26からは標準でWebアプリとして開く([heise](https://heise.de/-10749652))。追加は「その他の操作」→「共有」→「ホーム画面に追加」([SoftBank](https://www.softbank.jp/support/faq/view/12288))。
- アイコンから開くと、保存先がSafariと別になる([WebKit、2018年の報告](https://bugs.webkit.org/show_bug.cgi?id=181849))。→ 案内に書き添える。
