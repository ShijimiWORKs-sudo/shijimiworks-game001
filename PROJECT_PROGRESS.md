# PROJECT_PROGRESS — 2026-12-08

## 今回のフィールド人物改修

`field-cast/CODEX_FIELD_CAST.md` を適用。25人の静止基準26ポーズと、8人の追加116フレームを `public/assets/field-cast/` へ出力し、通常本編の `village-field.js` から使用しています。歩行5人は四方向それぞれ停止・左足接地・中間・右足接地。チヨの着座応答・挙手・返却後の鈴、エダとバートの座った所作、巡回3人の荷物を持つ応答も描き分けました。

会話用原画・アトラス・CSSと、既存の移動/当たり判定・距離・保存・ヒント・物語分岐は継承しています。最新の人数表・画像・実測結果は [FIELD_CAST_REPORT.md](FIELD_CAST_REPORT.md)。下記の139件と6経路完走は物語改修時の実績であり、今回の新しい完走数として数えていません。

今回の標準テストは155件成功。会話比較8条件、正面の同倍率比較8条件、人物訪問8場面、歩行/鈴返却9シナリオ、狭幅/旧保存7シナリオと欠品時の表示を確認しました。フィールド専用PNGは25点で合計236,784 bytesです。

次の実機確認では、待合室のチヨと両主人公、町のベンチ、巡回者に話した時の足と荷物を、iPhone Safariで見比べます。VoiceOver、画面回転、スリープからの復帰は実端末が必要です。新しい人物を足す場合は `field-cast/field-sprites.json` のID/実測矩形と生成記録を揃え、`scripts/build-field-cast.py` で配信用PNGを再出力します。

## 現在の本編

`CODEX_STORY_ORDER.md` を最新仕様として適用。通常入口は `public/index.html` → `village-app.js`。

- 夕景の主人公別序章、日本語POP体、チヨだけの待合室、本人への鈴返却による町の解放。
- ハル宅・配達員宅の独立した室内。チヨ後は本題・受注・返却の順が自由。
- 6章18件の鑑定・本人への返却、6枚の葉書、手帳。
- 23人の会話、街路の座り2人・巡回3人、個別原画と歩行フレーム。
- 第1〜4章の本題/返却順、最初の証言と現地物証、既知情報による追加質問。
- 第4章末の本筋固定、A/B/Cの異なる第5〜6章調査と最終操作。
- 同じ切符の履歴を保ち、全案で18人を助ける。Cの行先に応じて届く朝も変化。
- 主人公/勤務別の順序保存、過去勤務と見た結末の保持、ヒント3回/2人で回復、手動保存。
- 旧保存の原本・途中物証・完成葉書を維持。欠測の順序を捏造せず、明示的な再訪で復元。

## 最新の検証

[TEST_REPORT.md](TEST_REPORT.md) に実測結果と証跡リンクを集約。改修前88件、現在139件の標準テスト。2,916組合せの分岐検算と、キリ/アサ各3結末の本編6完走は別に記録。

Chromeの通常入口で確認。狭幅・タッチ・移行、保存障害/競合、屋外全員の会話、Cの別行先、新勤務も独立したスクリプトで検証しています。巡回相互停止は `village-patrol.js` の迂回処理で修正し、600秒の再現テストを追加しました。

## 次に着手する具体的な確認

依頼された全6章・三結末の実装は揃っています。次は実物のiPhoneで、同じWi-Fiから序章→チヨの会話→鈴の物証→町の扉→家の出入りを試し、Safariのタッチ、VoiceOverの読み順、スリープ復帰、長時間の描画/保存を確認します。エミュレーション結果だけで実機確認済みとはしていません。

内容を追加する場合は、各章の依頼を他の依頼の完了で閉じないこと、返却は鑑定机でなく本人への手渡しで確定すること、`heard`/`return`イベントを一度だけ記録することを維持してください。終盤はA/B/Cを選ばせるメニューへ置き換えないでください。

## 制作資料と変更場所

- 指示：`CODEX_STORY_ORDER.md`、`CODEX_HINT_SAVE.md`、`moon-village/CODEX_VILLAGE.md`。
- 台本・事件：`public/data/village-content.json`。元資料は `moon-village/` と `STORY.md`。
- 状態・移行：`public/story-state.js`。旧 `engine.js` / `rpg-state.js` とテストは互換性のため残す。
- 表示・鑑定：`public/village-app.js`、`village-appraisal.js`、`village-items.js`、`village.css`。
- 地形・人物：`public/village-world.js`、`village-field.js`、`village-patrol.js`。
- 使用画像：`public/assets/village/`。原画・追加制作・実測atlas・SHA256は `manifest.json`。
- 生成記録：`production/village-generation/`、`production/village/POSTCARDS.md`。
- 試遊：`scripts/story-qa.mjs`、`scripts/village-*-qa.mjs`、`evidence/story/`、`evidence/village-*/`。

制作資料は `public/` の外に保持。開発サーバーは通常本編に必要な素材だけを配信します。日常用ブラウザーの勤務札を初期化する移行手順は使いません。
