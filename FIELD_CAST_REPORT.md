# フィールド人物の改修記録

対象指示は `field-cast/CODEX_FIELD_CAST.md`。通常入口 `public/index.html` から起動する本編に適用しています。独立プレビューの変更だけで完了とはしていません。

## 適用した人数と作画

**25人全員**に同梱原画を割り当てました。本編の登場IDは主人公2人・依頼人18人・生活NPC5人で、これ以外の追加フィールド人物はありません。会話用の画像・切り出し・表示サイズ・左右の配置・名前・吹き出し・POP体・質問選択肢は従来の参照です。

静止基準は25人・26ポーズ（チヨの立ち姿と座り姿を別に保持）。追加作画は8人・116フレームです。配信用アトラスは合計142フレームで、静止原画の枚数とアニメーションの枚数を混同していません。

| 人物ID | 名前 | 同梱の基準原画 | 追加した実フレーム |
| --- | --- | --- | --- |
| kiri | キリ | anchor | 四方向×停止・左足接地・中間・右足接地＝16 |
| asa | アサ | anchor | 同上16 |
| chiyo | チヨ | anchor / chapter-01の着座 | 四方向の応答・挙手・鈴振り2姿勢＝16 |
| haru | ハル | chapter-01 | 静止基準を適用 |
| courier | 配達員 | chapter-01 | 静止基準を適用 |
| fumi | フミ | chapter-02 | 静止基準を適用 |
| yoshi | ヨシ | chapter-02 | 静止基準を適用 |
| nono | ノノ | chapter-02 | 静止基準を適用 |
| kana | カナ | chapter-03 | 静止基準を適用 |
| sei | セイ | chapter-03 | 静止基準を適用 |
| nao | ナオ | chapter-03 | 静止基準を適用 |
| en | エン | chapter-04 | 静止基準を適用 |
| maki | マキ | chapter-04 | 静止基準を適用 |
| rii | リイ | chapter-04 | 静止基準を適用 |
| towa | トワ | chapter-05 | 静止基準を適用 |
| yui | ユイ | chapter-05 | 静止基準を適用 |
| hoto | ホト | chapter-05 | 静止基準を適用 |
| fuku | フク | chapter-06 | 静止基準を適用 |
| michi | ミチ | chapter-06 | 静止基準を適用 |
| mine | ミネ | chapter-06 | 静止基準を適用 |
| eda | エダ | ambientの着座 | 籠を直して応じる4姿勢 |
| burt | バート | ambientの着座 | 木彫りの小鳥を見直す4姿勢 |
| nell | ネル | ambient | 四方向16＋缶をかばう応答4 |
| colin | コリン | ambient | 四方向16＋新聞を差し出す応答4 |
| may | メイ | ambient | 四方向16＋鉢を抱え直す応答4 |

追加原画は組み込みimagegenで制作しました。左右の向きは別に作画し、袋や持ち手が反転で入れ替わった生成結果は修正しました。採用8シート、参照原画、全文プロンプト、採用前の修正過程、SHA256は [制作manifest](production/field-cast/manifest.json) と [追加動作の実測矩形](production/field-cast/actions.json) に保存しています。

## 共通の描画基準

- 基準の切り出しには `field-cast/field-sprites.json` の実測矩形を使用し、人数による等分はしていません。8枚の同梱原画のSHA256も照合しています。
- 各人の指定された論理サイズへ一度書き出します。成人42論理px、チヨ立位38・着座32、ユイ35、メイ37などの差を維持。全員に共通の変換係数5を使い、カメラと端末倍率を含めて整数の描画倍率へ丸めます。
- 原画からの縮小・実行時の拡大を最近傍に統一。顔の小さな目や眉を平均化せず、選択的な輪郭と32色のパレットを保持します。背景・会話画像にはこの処理を適用しません。
- 足基点は48×56論理pxセルの `(24,52)` に登録。描画の座標とCanvas自体の小数位置を端末ピクセルへ合わせ、保存座標は丸めません。
- チヨは待合室で必ず専用の座り姿。長椅子の座面へ腰を合わせる描画補正を使います。エダとバートも背景にあるベンチを使い、椅子画像を重ねていません。座った人物に接地影を二重追加しません。
- チヨの鈴は `resolved` に `bell` が入った後だけ表示。事情を聞いただけ、鈴を鑑定しただけ、仮置きしただけでは持ちません。
- 巡回速度は既存のまま、ネル・コリン・メイの足踏み周期を荷物と歩幅に合わせています。会話中は位置を保って応じ、会話後は従来の巡回を再開します。

配信用PNG25点は合計 **236,784 bytes**。そのマップにいる人物と選択中の主人公だけを読み込みます。高解像度の納品原画、生成シート、プロンプトは `public/` の外に保管しています。欠品時は対象PNGのパスを示し、汎用人物へ置き換えません。

## 同じ待合室・同じ倍率の比較

正面比較では、隔離した撮影用保存を使い、両主人公を同じ `(690,640)`・下向きに置いています。保存の移動は撮影準備のためで、通常プレイでの到達や完走として数えていません。同一幅で物理座標・カメラ・倍率の一致を確認しています。

| 画面幅 | キリとチヨ | アサとチヨ |
| --- | --- | --- |
| PC 1365 | [本編](evidence/field-cast/pairs/kiri-1365-front-pair.png) / [原寸近景](evidence/field-cast/pairs/kiri-1365-closeup-native.png) | [本編](evidence/field-cast/pairs/asa-1365-front-pair.png) / [原寸近景](evidence/field-cast/pairs/asa-1365-closeup-native.png) |
| 320 | [本編](evidence/field-cast/pairs/kiri-320-front-pair.png) | [本編](evidence/field-cast/pairs/asa-320-front-pair.png) |
| 390 | [本編](evidence/field-cast/pairs/kiri-390-front-pair.png) | [本編](evidence/field-cast/pairs/asa-390-front-pair.png) |
| 430 | [本編](evidence/field-cast/pairs/kiri-430-front-pair.png) | [本編](evidence/field-cast/pairs/asa-430-front-pair.png) |

顔と接地の確認用に、各近景の最近傍4倍画像も `pairs/` に保存しています。

初期待合室の同じ位置を、改修前後で原寸のまま左右に並べた比較画像：[キリ](evidence/field-cast/comparison/kiri-waiting-before-after-native.png) / [アサ](evidence/field-cast/comparison/asa-waiting-before-after-native.png)。

チヨの同じ初回 `approach` 会話ノードを、改修前後で比較しています。

- キリ：[改修前](evidence/field-cast/baseline/kiri-1365-conversation.png) → [改修後](evidence/field-cast/after/kiri-1365-conversation.png)
- アサ：[改修前](evidence/field-cast/baseline/asa-1365-conversation.png) → [改修後](evidence/field-cast/after/asa-1365-conversation.png)

両主人公×4幅の8条件で、会話のHTML・原画URL・トリミング・配置と、不透明な会話パネル内部のRGBA画素が一致しました。角丸の透明部分と、スクリーンショットがCSS小数境界の外側まで含む部分では、新しい背景人物の差が出ます。そのため画面全体や未加工PNGの完全一致とは報告していません。元画像と背景部分を除いた比較画像、差分数を [after/results.json](evidence/field-cast/after/results.json) に残しています。

## その他の本編画面と試験

- [町のベンチ2人と巡回3人](evidence/field-cast/scenes/kiri-village-overview.png)
- [同じ本編描画関数・素材による25人の個別一覧](evidence/field-cast/catalog/cast-25-front-production-renderer.png)
- [後半各章を含む実訪問記録](evidence/field-cast/scenes/results.json)
- [5人の四方向フレームと実キー歩行、両主人公の鈴返却](evidence/field-cast/animation/results.json)
- [欠品時のファイル名表示](evidence/field-cast/missing/results.json)

実訪問の撮影では、前回の実完走記録から隔離した保存を作り、章ごとの撮影開始地点を設定しています。その後の住民への歩行、家の出入り、会話は通常UIを使っています。人物一覧も本編の描画関数・アトラスを通した実画面から作成し、別の展示用描画器へ置き換えていません。

| 試験 | 実測結果 | 記録 |
| --- | --- | --- |
| 改修前の標準テスト | 139件成功 | [baseline-tests.txt](evidence/field-cast/baseline-tests.txt) |
| 改修後の標準テスト | **155件成功・失敗0**（今回追加16件を含む） | [final-tests.txt](evidence/field-cast/final-tests.txt) |
| チヨの同じ会話ノード | 両主人公×4幅、8条件成功 | [after/results.json](evidence/field-cast/after/results.json) |
| 同じ位置・倍率の正面ペア | 両主人公×4幅、8条件成功 | [pairs/results.json](evidence/field-cast/pairs/results.json) |
| 町・両家・第2〜6章の人物 | 8場面の訪問検証成功、登場25人と照合 | [scenes/results.json](evidence/field-cast/scenes/results.json) |
| 四方向・実歩行・鈴の実返却 | 9シナリオ成功。80フレーム表示、両主人公の4方向キー歩行、各人の鈴返却 | [animation/results.json](evidence/field-cast/animation/results.json) |
| 素材ロード失敗 | 1シナリオ成功。実PNG要求を遮断し、ファイル名付きエラーを確認 | [missing/results.json](evidence/field-cast/missing/results.json) |
| 重なりのない人物一覧 | 25人を本編の描画関数で個別表示、1シナリオ成功 | [catalog/results.json](evidence/field-cast/catalog/results.json) |
| 既存の狭幅・タッチ・旧保存 | 7シナリオを新しい本編で再実行して成功 | [mobile-regression/results.json](evidence/field-cast/mobile-regression/results.json) |

Windows上のChrome 158.0.8127.108で、PCは1365×1000、狭幅は320×568・390×844・430×932を使用しました。タッチの押下・解除・cancel、キー解除とblur、短い会話領域でのスクロール、手動保存/再開、主人公別記録、v1/v2の途中と完走記録からの再開も確認しています。旧保存の原本は維持し、普段使いのブラウザープロファイルは操作していません。

既存の地形・巡回・保存/分岐処理・会話アトラスは変更前のSHA256と一致しています。全25人・142フレームの画像検査、20方向組すべての異なる4姿勢、alphaとパレットの点検結果も [実装レビュー](evidence/field-cast/implementation-review.json) に記録しました。

## 変更箇所と再現

- `public/field-cast.js`：フィールド専用の選択・描画。会話用アトラスとは分離。
- `public/village-field.js`：画像読込みと描画を新モジュールへ接続。
- `public/assets/field-cast/`：25人の配信用PNGとアトラス。
- `scripts/build-field-cast.py`：既存原画と追加作画の切り出し・正規化・書き出し。
- `scripts/field-cast-qa.mjs` / `tests/field-cast.test.js`：今回の比較撮影と回帰検証。

起動は従来どおり `npm.cmd run dev`。ブラウザーQAの準備とコマンドは [README](README.md) に記載しています。今回の画像改修では当たり判定、話せる距離、依頼・ヒント・保存形式・A/B/C分岐を変更していません。

実機のiPhone、iOS Safari、VoiceOverは未確認です。320／390／430pxはWindows上のChromeによる幅・タッチ環境のエミュレーションです。今回新たに6経路を全編完走したという報告ではなく、物語改修時の6完走は [従来の検証記録](TEST_REPORT.md) に別記しています。
