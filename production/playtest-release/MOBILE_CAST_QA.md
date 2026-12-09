# 試遊準備版の画面・人物QA

Windows版 Google Chrome 158.0.8127.108、隔離したPlaywrightコンテキストで現行ゲームを検証した。配信元は `http://127.0.0.1:55247`。記録先は `evidence/playtest-release/mobile-cast/`、過去の証拠や原保存データは上書きしていない。

結果JSONの78シナリオが成功し、記録されたpage error・HTTP 4xx/5xxは0件。78は以下の撮影・再検査を含む実行単位であり、78回の物語完走という意味ではない。画像はローカルに856枚、543,664,007 bytesを保持。公開用には代表画像を選別し、fixture・勤務札・browser保存データを含めない。

|記録フォルダー|実行数|確認内容|
|---|---:|---|
|`fresh/`|7|320×568、390×844、430×932で両主人公の新規開始、チヨへ接近、スティック押下/解除/取消、キー解除、模擬blur、会話スクロール、手動保存/再開と主人公独立。旧v1/v2の部分/完了保存4種類も検証。|
|`progress/`|3|実際に保存された旧v1アサ完了データから移行。各携帯幅で扉往復、章2の家へ歩行、2つの物証を操作して鑑定、返却、ヒント3→2→3、再読み込み。|
|`opening-notebook/`|12|PC1365×768と3携帯幅で両主人公のOP再生・一時停止・全文・動画再開・スキップ。横2本/縦2本の正しい選択、初回チヨ1人、非モーダル到着札、ヒント、保存再開。加えて4幅で手帳6タブ/章絵1008×500/説明文を確認。|
|`field/scenes/`|8|PC1365×1000で全23人を訪問・会話。町の5人とハル/配達員の別室、新しい15室内を含む。実フィールド25人の素材・共通整数倍率・座る人の所作を確認。|
|`phone-320/` `phone-390/` `phone-430/` `landscape-844/`|32|各幅で全23会話、計92訪問。844×390も同じ訪問を実行。追加室内の高さ680、カメラ上下境界、横溢れなしを検査。|
|`field/catalog/`|1|本編の素材読み込み/描画関数で全25人を個別表示。人物が重なる現場写真を補う一覧。|
|`arrival-final/`|2|到着札の最新文字色を320幅で再確認。本文ボタンの文字/背景コントラスト9.72:1。章扉6枚も再確認。|
|`final-320/` `final-390/` `final-430/` `final-844/`|12|下記修正後、エダ・フミ・トワを各幅で再訪。workshop/photo室内、顔画像、会話の下部操作、列幅190px以上、各ボタン44×44px以上を確認。|
|`final-pc/`|1|PC初回撮影で唯一肖像が空枠だったネルを、デコード待ちで再訪・再撮影。|

今回見つけた縦会話の下部操作は、`.talk-actions` が肖像側の細い列へ入っていた。`landscape.css` の縦向き指定に全列幅と自然なボタン幅を追加した。本文・肖像の配置と内容は維持している。初回撮影には、SVG画像のデコード前に撮られた空枠も含まれる。検証スクリプトを `Image.decode()` と2描画フレーム待ちへ修正し、携帯12会話とPCネル1会話を再撮影した。最新の見た目を参照する場合は `final-*` を使用する。PC全23人の選別では `field/scenes/nell-talk.png` の代わりに `final-pc/scenes/nell-talk.png` を使用する。初回画像は開発記録として残している。

目視確認した代表画像は `final-320/scenes/eda-talk.png`、`final-390/scenes/fumi-talk.png`、`final-430/scenes/towa-talk.png`、`final-844/scenes/towa-talk.png`、`arrival-final/fresh-kiri-320-arrival-hint.png`。個別25人の一覧は `field/catalog/cast-25-front-production-renderer.png`。小さな画面での家具と床、足元、左右の操作、肖像と本文に重大な崩れは確認されなかった。

## 再現

ゲームを起動後、PowerShellで配信先と別の出力先を指定する。スクリプトは通常のプレイ用ブラウザープロファイルを使用しない。

```powershell
$env:GAME_URL = 'http://127.0.0.1:5173'
$env:QA_OUTPUT = 'evidence/playtest-release/mobile-cast/recheck-opening'
node scripts/playtest-release-visual-qa.mjs

$env:QA_OUTPUT = 'evidence/playtest-release/mobile-cast/recheck-390'
$env:QA_SCENE_VIEWPORT = '390x844'
$env:QA_ACTOR_IDS = 'eda,fumi,towa'
node scripts/field-cast-qa.mjs scenes
```

全23人の訪問は `Remove-Item Env:QA_ACTOR_IDS -ErrorAction SilentlyContinue` 後に実行する。`QA_SCENE_VIEWPORT` は `320x568` / `390x844` / `430x932` / `844x390` / `1365x1000`。新規移動/保存は `scripts/village-mobile-qa.mjs`、旧保存からの実鑑定は `scripts/village-mobile-progress-qa.mjs` を使用する。いずれも `GAME_URL` と `QA_OUTPUT` に対応する。

## 検証の範囲

新規開始の操作は通常UIで実行した。全員の撮影と6章扉確認には、以前に実プレイで完走した保存データを撮影用に章/場面へ移したfixtureを明示して使用した。各人への歩行、扉、会話は通常UIで実行し、イベント順・解決件数・ヒントを増やしていない。これは今回の18件新規通しプレイとは別の検証である。旧保存の原バイトも保持した。

実機iPhone、iOS Safari、VoiceOver、iOSアプリ切替/マルチタッチは未確認。Chromeの携帯画面・CDP touchはその代用を保証しない。音源の実出力/人による試聴、OP全編、PWA完全保存、全6経路完走はこの画面QAの件数に含めていない。
