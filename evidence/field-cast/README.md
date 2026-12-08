# フィールド人物の比較記録

検証スクリプトは [field-cast-qa.mjs](../../scripts/field-cast-qa.mjs)。通常入口 `http://127.0.0.1:5173/` を隔離した Chromium context で開き、普段のブラウザー保存には触れません。

## 最終結果

| 検証 | 結果 | 証跡 |
| --- | --- | --- |
| 同じ初回会話 | 8条件成功。不透明なパネル全画素の差分0、HTML・原画URL・切抜き・配置も一致 | [after/results.json](after/results.json) |
| 両主人公の正面とチヨ | 8条件成功。各幅で同じ物理座標・向き・カメラ、同じ整数倍率 | [pairs/results.json](pairs/results.json) |
| 待合室・町・家々・第2〜6章 | 8場面群成功。25人の描画参照、23人への実歩行と会話 | [scenes/results.json](scenes/results.json) / [全員の記録](scenes/visits.json) |
| エダ/バートの所作 | 待機中4姿勢・会話中3姿勢を各人で確認、座標不変 | [全員の記録](scenes/visits.json) |
| 歩行と鈴 | 9シナリオ成功。5人×4方向×4枚、両主人公の実キー歩行、両主人公の鈴の実鑑定と本人への手渡し | [animation/results.json](animation/results.json) |
| 人物画像の欠品 | 1シナリオ成功。Kiri PNG通信を中断し、ファイル名付きエラー・代役なし | [missing/results.json](missing/results.json) |
| 重ならない25人一覧 | 1検証成功。本編と同じ描画関数・素材で一人ずつ表示 | [一覧PNG](catalog/cast-25-front-production-renderer.png) / [結果](catalog/results.json) |
| 改修前後の並置 | 2枚。採取済み画像を原寸で並べ、拡縮なし | [キリ](comparison/kiri-waiting-before-after-native.png) / [アサ](comparison/asa-waiting-before-after-native.png) |

町の所作修正後は町の7人を再訪し、変更のない各章の成功記録へ統合しました。`scenes/results.json` の `subset: "village"` はこの最後の再実行範囲です。新たな6経路完走やiPhone実機試験としては数えていません。

- `baseline/`：改修前に新規開始から歩いてチヨへ話しかけた8条件。キリ・アサそれぞれ PC 1365×1000 と 320×568 / 390×844 / 430×932。最初の会話ノードは `approach`。
- `fixtures/`：基準採取時の初期待合室・会話直前のブラウザー保存。`*-photography.json` は本編18件完走の採取記録を撮影する章と位置へ移したものです。後者は新しい完走の証拠ではありません。
- `preview/`：作画・座面・倍率の調整途中の比較。最終受入結果ではありません。`.gitignore` 対象としてローカルに保持し、リポジトリーへの最終証跡には含めません。
- `after/`：最終素材に対する基準比較。`*-waiting-near-chiyo-visible.png` は固定ヘッダーを避けて撮影したフィールド画像です。比較直前の旧撮影条件も保持しています。
- `pairs/`：両主人公を待合室の `x=690, y=640, direction=down` に置いた撮影用fixture。正面・原寸近景・最近傍4倍の近景を保存しています。
- `scenes/`：本編の描画結果と `canvas.dataset.sprites` を採取した各人物・家・各章の記録。人物一覧は実際に描かれた画面から切り抜いており、別の人物描画器は使いません。部分実行中は人数が25未満の一覧もあります。
- `animation/`：本編と同じ描画関数・素材による4方向の実フレーム、および実キー歩行と鈴の実鑑定・本人への返却前後。
- `catalog/`：主人公が住民を覆わない、同じ本編描画器による個別一覧。実際の場面の切り抜き一覧は `scenes/` に残しています。
- `comparison/`：改修前後のPC待合室を、採取したPNGの画素数のまま左右に並べた比較。
- `development/`：撮影スクリプトを調整した途中の記録。最終の失敗結果ではありません。

## 会話パネルの画素比較

`.talk-panel` は角丸9 CSS pxの不透明な紙です。Playwrightの矩形スクリーンショットには、CSS座標を外側へ丸めた余白と角丸の外にある背景も写ります。この背景の人物だけは今回の変更対象です。

元の矩形PNGはそのまま保存し、全画素の差分数も報告します。別途、CSS矩形・角丸半径から事前に決まる形状マスクで、端から1 device pixel以内の混合画素と外側背景を除いた `*-talk-panel-isolated.png` を作ります。この不透明な会話部分は差分0を要求します。観測した画像差分を使ってマスクを広げる処理はありません。

HTML全文、人物原画URL、SVG切り抜き、選択肢、画像の配置とサイズも比較します。待合室は両主人公で同じ物理座標とカメラを使います。改修前後のcanvas表面のdevice-pixel丸めによる最大0.5 device pixelのサイズ差は数値として保存し、主人公同士では完全に同じカメラを要求します。

## 実行

既存の開発サーバーとREADMEに記載したPlaywright準備が必要です。

```powershell
node scripts/field-cast-qa.mjs after
node scripts/field-cast-qa.mjs pairs
node scripts/field-cast-qa.mjs scenes
node scripts/field-cast-qa.mjs animation
node scripts/field-cast-qa.mjs missing
node scripts/field-cast-qa.mjs catalog
node scripts/field-cast-qa.mjs comparison
```

`baseline` は改修前記録の採取専用です。最終版から再実行して既存の基準を上書きしないでください。

幅とタッチのエミュレーションをiPhone実機・Safari・VoiceOverの確認済みとはしていません。
