# 試遊準備版の統合・公開検証 — 2026-12-09

対象は `ShijimiWORKs-sudo/shijimiworks-game001` の通常入口 `public/index.html`、v0.6.0。統合元は別展開の `試遊準備/moon-release`。公開URL・検証コミット・Actionsの結果は、公開後の実測を本書に追記する。

## 統合した内容

- 6章の扉絵を到着札と手帳へ、B/Cの専用結末絵を各終幕へ追加。既存のA結末絵と6枚の葉書は、手元の人物設定・演出に合う現行版を保持した。
- 第2〜6章の15人と鑑定机をそれぞれの家へ移し、玄関の往復・原画6種類・室内曲6曲を接続。屋外の現地物証と旧保存の座標は維持した。全30マップを配布する。
- キリ／アサ×縦横のOP4本を本編とオフライン保存で使い分ける。一時停止・全文表示・スキップを保持。
- 最新の25人のフィールド絵・歩行・所作、23人の会話肖像、横画面、音量・設定、独立した勤務札、聞き込みと返却順のA/B/C判定を維持。
- 手元にあった街5人の肖像画寸法補正とテストを統合。旧NPC実行状態が移設後の屋外に見えない障害物を残さないよう修正。
- 公開は手動ワークフローのみ。入力した完全SHAと実際のチェックアウトが異なる場合は停止する。配布物は通常本編の選別ファイルだけで、制作資料・保存記録・検証画像をサイトに含めない。

[統合判断と室内対応](production/playtest-release/INTEGRATION_NOTES.md)／[25人・14追加画像・36メディア・フォントの照合](production/playtest-release/ASSET_AUDIT.md)。音声・映像の追加生成、再取得、課金は行っていない。

## ローカルでの実測

Windows、Node.js 24.21.0、Chrome 158.0.8127.108。ブラウザーは普段のプロファイルを使わず、隔離したテスト用contextで起動。撮影用に過去の完走記録を配置した検査は、新規開始からの完走と区別している。

| 検証 | 結果 | 記録 |
| --- | --- | --- |
| 標準テスト | 227 / 227成功。今回作業開始時は213件 | [実行ログ](evidence/playtest-release/local-unit-tests.txt) |
| 通常本編の新規6経路 | キリ・アサ各A/B/Cすべて18返却・6葉書・15室内往復・終幕まで成功。進行・物証・座標・得点の注入なし | [生結果](evidence/playtest-release/story/playthrough-results.json)／[各章の聞き込み順・返却順](evidence/playtest-release/story/route-order-summary.md) |
| PC・携帯幅・人物 | 78シナリオ成功。25人の実描画、23人へのPC＋4幅の115訪問、修正後13再訪、旧保存とヒント回復を含む | [内訳と再現手順](production/playtest-release/MOBILE_CAST_QA.md) |
| 音のUI | 26シナリオ成功。両主人公の第1章新規完走、6効果音の実操作、場面変更、同じ場面の会話、音量・消音の保存 | [結果](evidence/playtest-release/audio/ui-results.json) |
| 全音源と映像 | 32音源のデコードと実出力、4本の66秒OP全編を確認。主観的な聴取評価ではない | [実測](evidence/playtest-release/media/media-results.json) |
| HTML直開き | 現行から再生成したHTMLの4シナリオ成功。開始・映像・音・保存再開 | [結果](evidence/playtest-release/file/offline-results.json) |
| PWA | root/subpath、PC/横844×390/縦390×844の完全保存・通信切断・新プロセス再起動、失敗/取消/再試行/更新の4シナリオ成功 | [結果](evidence/playtest-release/pwa/results.json) |
| Pagesと同じサブパス | 最終版で未ログインの新規4経路成功。全137キャッシュ対象のHTTP/SHA、MP3・縦横MP4のRange206、スコープ、保存再開を確認 | [結果](evidence/playtest-release/static-smoke/results.json)／[配布監査](evidence/playtest-release/static-smoke/package-audit.json) |

公開用の版は `moon-5927aa985dda5335a24317bf`、139ファイル・165,233,250 bytes。4 OP・26 BGM・6 SE・6章絵・3結末絵・25人のフィールド素材を含む。これをWindowsとLinuxで同じ配布バイトへ再現する。

画面確認で見つかった縦向き会話の下部ボタンの折返しと、到着札ボタンの文字色を修正した。SVG顔画像の撮影はデコード完了後に待つようQAを修正し、320／390／430／横844pxで再撮影した。実行中の取得・JavaScriptエラーは最終成功記録で0件。試験中に意図的に発生させたPWA通信切断などは結果内で別記している。

## 画面の記録

- [キリとチヨ](evidence/playtest-release/story/kiri-A-chiyo-waiting-room.png)／[アサとチヨ](evidence/playtest-release/story/asa-A-chiyo-waiting-room.png)／[町の5人](evidence/playtest-release/story/kiri-A-street-five.png)
- [パン屋の室内](evidence/playtest-release/story/kiri-A-home-nono.png)／[写真館の室内](evidence/playtest-release/story/kiri-A-home-towa.png)／[25人の実描画一覧](evidence/playtest-release/mobile-cast/field/catalog/cast-25-front-production-renderer.png)
- [320pxの会話](evidence/playtest-release/mobile-cast/final-320/scenes/eda-talk.png)／[390pxの会話](evidence/playtest-release/mobile-cast/final-390/scenes/fumi-talk.png)／[430pxの会話](evidence/playtest-release/mobile-cast/final-430/scenes/towa-talk.png)／[横画面の会話](evidence/playtest-release/mobile-cast/final-844/scenes/towa-talk.png)
- [第1章の到着札](evidence/playtest-release/mobile-cast/arrival-final/fresh-kiri-320-arrival-hint.png)／[第6章の手帳絵](evidence/playtest-release/mobile-cast/arrival-final/notebook-six-320-chapter-6.png)

全撮影は手元の `evidence/playtest-release/` に保存し、Gitには代表画面と結果を選別して記録する。テスト勤務札・browser保存・撮影用fixtureはローカルに保持し、今回のpush対象から除外した。以下の過去の報告とは別の新規実測である。

## 保存・公開について

キリとアサの勤務札、音量、ヒントと手帳は同じ端末・同じブラウザーの保存領域へ記録する。旧v1/v2の原本は移行時に削除しない。ローカル試遊URL、公開URL、HTML直開きは別の保存領域で、自動転送されない。

公開はGitHub Pagesの一般公開サイトであり、友人だけに限定する認証はない。友人への送信は依頼者が行う。ゲーム以外の資料をPages配布物から除外しても、もともと公開されているGitHubリポジトリ自体の公開範囲は変わらない。

## 実機で残る確認

実物のiPhone、Safari/WebKit、ホーム画面への追加、機内モードでの実機起動、iOSによる保存削除、スリープ・音声経路・VoiceOverは未確認。Chromeの幅・タッチエミュレーションや通信遮断試験を、iPhone実機合格とは扱わない。友人による初見の迷い方や感想も今回の自動操作とは別に確認する。
