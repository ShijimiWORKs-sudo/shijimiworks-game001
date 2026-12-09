# サウンド取り込みと検証 — 2026-12-09

[指定されたPage](https://chatgpt.com/space/page_7e801427fc548191b0004cce878d0901)を全文確認し、採用済みの **Suno BGM 26曲・効果音ラボ6点**を現在の本編へ取り込みました。音源を作曲し直したり、別録音へ置き換えたりしていません。通常入口は引き続き `public/index.html` → `village-app.js` です。

## 入力と保全

Downloads の `moon-station-suno-complete (4).zip` は 86,873,781 bytes、SHA-256 は `e9602d3892163d5901e20bdf01dea9b01f7fb232f77fb02ab83cee2de4247344`。`.qa/suno-complete-source/moon-release` に別途展開しました。プロジェクト直下にあった `moon-release/` は音声のない旧配布版で、そのまま残しています。

`import-soundtrack.mjs` で適用前の dry-run、採用ファイルだけのコピー、コピー後の照合、再度の dry-run を実施。音源32点と台帳など計43ファイルを追加し、再実行時は新規0・同一43でした。異なる既存ファイルがあれば上書きせず停止します。Gitでの改行変換が原台帳のバイト照合を変えないよう、取り込み資料と音源/映像に `.gitattributes` を設定しました。ゲーム用MP3全32点のSHA、26曲の固有Suno作品URL、秒数、ファイル名を台帳と照合しました。音源は計38,969,380 bytesです。

- [取り込み台帳](audio-source/import-report.json)
- [ゲーム用MP3と元録音のSHA・秒数](audio-source/bgm-provenance.json)
- [26曲の作品ページ・曲名・別テイク](audio-source/SUNO_TAKES.md)
- [効果音の出典](audio-source/SOUND_EFFECTS.md)

元のSuno録音そのものはZIPに同梱されていません。`originalSha256` は配布元台帳の値として保持し、今回バイト列を検証したのは同梱のゲーム用MP3です。今回Sunoへログインして原録音を再取得したり、作曲数52テイクを新たに検証したりしていません。

開始時の `npm.cmd test` は195件成功しました。内訳は現行側156件と、未追跡の旧 `moon-release/tests` が自動検出した39件です。混在を避けるため、現在の標準コマンドは `node --test tests/*.test.js` に限定しています。会話アトラスの既存変更と `tests/village-portraits.test.js` を含め、開始前からあった変更・未追跡ファイルは保全しています。

## 本編で変わったこと

- 最初のクリック・キー操作で音を有効化。場面変更は約1.1秒の2曲クロスフェード。会話、鑑定、手帳では現在の場所の曲を継続。
- BGM音量・効果音音量・全体消音を設定へ追加。保存キーは `moon-station:audio:v1`。物語の主人公別保存キー、移行形式、ヒント、葉書、A/B/C分岐は変更なし。
- 扉、手帳/葉書、鑑定の押印/成功した手動保存、チヨへの初回の実返却、ヒント、列車に6効果音を割り当て。
- 同梱の66秒・24fps・H.264映像4本を使用。キリ/アサと縦/横に対応。映像の時計へ別音源を合わせ、一時停止・全文表示・読み込み待ち・非表示で音も停止。全文/スキップと動きを減らす設定を維持。
- 現行本編のモジュール、JSON、CSS、フォントを束ね、隣の `public/` を使う「ゲームを開く.html」を生成。別配布版のゲームへ差し替えない。
- HTTPサーバーはMP3/MP4のMIME、HEAD、部分取得（206）、不正範囲（416）に対応。制作資料の非公開範囲は維持。

### 曲の割り当て

| 場所 | 採用ファイル |
| --- | --- |
| タイトル・勤務札、序章、待合室 | `title`、`opening`、`station` |
| 第1～6章の街路 | `district-1` ～ `district-6` |
| ハル宅、配達員宅 | `home`、`home-courier` |
| 川辺、川上の高橋、返し灯の小路 | `river`、`bridge` |
| 旧停車場へ続く古道、ホーム、終章の窓口 | `old-stop`、`train`、`finale` |
| 完成した結末A/B/C | `ending-A`、`ending-B`、`ending-C` |
| 遺失物窓口・駅舎 | `hall` |
| 将来の室内/現在は試聴一覧 | `home-bakery`、`home-workshop`、`home-tailor`、`home-harbor`、`home-photo`、`home-railway` |

現在のWindows本編には上記6種類の独立した室内マップがありません。**20曲が実際の場面に連動し、残り6曲を含む全26曲は設定の試聴一覧で利用できます。** 屋外の会話や鑑定を室内と見なして曲を変える処理は加えていません。

## 今回の実測

| 検証 | 結果・証跡 |
| --- | --- |
| 標準テスト | **185件成功、失敗0**。[ログ](evidence/audio/final-unit-tests.txt)。音声18件、取り込み5件、直接起動ビルダー4件、追加HTTP2件を含む。開始前からある未コミットの肖像テスト1件もこのローカル実測に含む |
| 音源の全長デコード・実出力 | 32 MP3の全長デコード/SHA/長さ一致。通常の試聴UIの26 BGMと本番コントローラーの6 SEすべてで実PCM出力を確認。エラー0。[測定結果](evidence/audio/media-results.json) |
| 映像4本 | 各66秒・1584フレーム・SHA・寸法・終端一致。4倍速再生による描画dropは結果に保持。等速の無欠落描画を意味しない |
| 両主人公の新規開始～第1章 | 2プレイとも3件返却、完成葉書、全6効果音の操作、ヒント回復、保存再開に成功。[UI結果](evidence/audio/ui-results.json) |
| 場面と結末の選曲 | 明示的に場所を変更した過去の実完走勤務札で15場面、過去の実完走勤務札そのものでキリ/アサ各A/B/Cの6結末を確認。今回新たに6周完走したという意味ではない |
| 狭幅の音量設定 | 320/390/430pxで独立音量、消音、再読込後の復元、横溢れなし。上記UI結果の計26シナリオに含む |
| 既存モバイル・移行回帰 | 7シナリオ成功。3幅のタッチ、会話スクロール、旧v1/v2の途中/完走、原本保持、主人公別保存。[結果](evidence/audio/mobile-regression/results.json) |
| キリの序章自然終了 | 早送りなし・再生速度1で実時間66.608秒後、待合室/BGM `station` に遷移。[結果](evidence/audio/natural-opening/results.json) |
| 直接HTML起動 | Chromeのfile://で4経路成功。両主人公の映像/音楽の時間進行・同期停止/再開、新プロセスからの保存復元、独立した勤務札・音量設定。[結果](evidence/audio/offline-results.json) |
| 非表示・障害の結合試験 | 非表示イベント注入時の映像/音の停止と再開、音量設定の書込失敗、タイトルMP3欠品時のファイル名表示と本編継続の3件成功。[結果](evidence/audio/edge-results.json) |
| LAN配信 | 同じWindowsからloopback/LAN IPv4で本編200、MP3部分取得206、MP4 HEAD 200。[結果](evidence/audio/lan-smoke.json)。別端末の接続実績ではない |

音源の実デコード・出力波形の最終結果は [media-results.json](evidence/audio/media-results.json) に記録済みです。[32音源の実測包絡線](evidence/audio/media-output-envelopes.svg)も保存しました。動画4本のSHA・寸法・全編の再生確認と、早送りなしの序章試験は別の検証です。

実音測定では、再生許可前に音量を設定した場合に、HTMLAudio側の音量0がWeb Audio接続後も残る不具合を発見しました。接続後に元の音量を1へ戻し、GainNode側で独立音量を扱うよう修正し、回帰テストを追加しました。初回失敗の測定も開発中の記録として残しています。

## 画面・音の記録

- [キリの序章](evidence/audio/kiri-opening-paused.png)、[アサの縦長序章](evidence/audio/asa-opening-paused.png)
- [320pxの音量設定](evidence/audio/settings-320.png)
- [キリの完成葉書](evidence/audio/kiri-chapter1-postcard.png)、[アサの完成葉書](evidence/audio/asa-chapter1-postcard.png)
- [直接HTMLの待合室](evidence/audio/offline-kiri-waiting-room.png)
- [実出力から収録したタイトル10秒](evidence/audio/media-title-10s.webm)

## 再実行・起動

```powershell
cd 'C:\制作データ\24_GAME\001'
npm.cmd test
npm.cmd run dev
```

http://127.0.0.1:5173/ を開きます。以前から起動しているサーバーはCtrl+Cで止めて再起動してください。直接起動は `npm.cmd run build:offline` のあと、直下の「ゲームを開く.html」をダブルクリックします。HTMLと `public/` を一緒に保持してください。生成HTMLはローカルの未コミット美術変更も取り込むため、Gitでは生成物を除外しビルダーを管理しています。

同じWi-FiのiPhoneは、通常サーバー停止後に `npm.cmd run dev:lan` を使い、表示されたLAN URLをSafariで開きます。保存と音量はブラウザー/URLごとのため、PC・iPhone・file://で自動同期しません。

ブラウザーQAは `.qa` にPlaywrightが必要です。サーバーを別ターミナルで起動し、以下を実行します。今回の独立テストサーバーは5181番を使いました。

```powershell
npm.cmd run test:audio
node scripts/audio-edge-qa.mjs
node scripts/audio-opening-qa.mjs
node scripts/audio-media-qa.mjs
node scripts/offline-qa.mjs
```

## 未確認・検証の限界

- 実iPhoneのSafari、VoiceOver、画面回転、端末スリープ/音声割込みからの復帰。
- 実際のスピーカー/イヤホンで聴く音量バランスとループ接続の聴感。PCM信号の測定と人による試聴は同じではない。
- このChrome自動操作環境は実タブ切替・実ウィンドウ最小化でも `document.hidden=false` を維持しました。[実状態の試験](evidence/audio/native-visibility/results.json)では非表示停止を確認できず、イベント注入の結合試験と分けています。
- file://はWeb Audioによる無音化を避け、ブラウザーの通常のメディア音量を使用します。実際のcurrentTime進行、音量、muted=false、error=nullは確認済みですが、`captureStream`はCORSのSecurityErrorとなり、直接起動時のPCM振幅は測定できませんでした。
- 音楽のために追加の家の地形を制作したり、旧配布版の保存形式を現在の本編へ持ち込んだりしていません。
