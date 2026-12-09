# 忘れ物は、月の駅で

**[ブラウザーで試遊する](https://shijimiworks-sudo.github.io/shijimiworks-game001/)** — 2026-12-09、横画面版v0.6.1を公開。未ログインのPC・スマートフォン幅で回転／開始／音声／保存再開を確認済み。[公開したコミットと検証結果](LANDSCAPE_ONLY_REPORT.md)。

ShijimiWORKS制作。キリまたはアサを自分で動かし、町を歩き、住民の話と忘れ物の物証を結び付ける、戦闘のない2.5D探索・謎解きRPGです。

![横画面の探索と右側の操作](evidence/layout-settings/1365x768-field.png)

[今回の統合・試遊公開記録](PLAYTEST_RELEASE_REPORT.md) · [横画面と設定の検証](LAYOUT_SETTINGS_REPORT.md) · [サウンド取り込み・検証](AUDIO_REPORT.md) · [フィールド人物の比較](FIELD_CAST_REPORT.md) · [物語の検証結果](TEST_REPORT.md) · [制作進捗](PROJECT_PROGRESS.md)

v0.6.1で横画面に統一しました。縦持ちでは回転案内だけを表示し、ゲーム・音・映像を一時停止します。横向きに戻すと、その場面から続けられます。[修正と検証](LANDSCAPE_ONLY_REPORT.md)。

v0.6.0では、展開済み完成版との差分を確認し、6章の扉絵、B/Cの結末絵、第2〜6章の15軒の室内を追加しました。現行の人物25人、会話、鑑定、聞き込み・返却順による分岐、主人公別保存、横画面と音量設定を引き継いでいます。[統合判断](production/playtest-release/INTEGRATION_NOTES.md)と[素材照合](production/playtest-release/ASSET_AUDIT.md)に採用・維持した内容を記録しています。

フィールドの25人を専用ドット絵へ更新しました。人物ごとの原画、追加した歩行と所作、同倍率の待合室、会話画面の改修前後は [フィールド人物の検証](FIELD_CAST_REPORT.md) を参照してください。会話・主人公選択・勤務札・手帳の紹介絵は従来の参照を維持しています。

## iPhoneだけで起動する

ホーム画面に追加し、ゲーム全体を端末へ保存するPWAに対応しています。初回の保存にはHTTPSの公開URLと通信が必要です。保存完了後はPCも通信も不要です。今回の公開状況・確認URLは[試遊公開記録](PLAYTEST_RELEASE_REPORT.md)、PWAの実装経緯は[実装・検証記録](IPHONE_PWA_REPORT.md)を参照してください。

1. Safariで公開URLを開き、共有 → **ホーム画面に追加**。表示される場合は **Webアプリとして開く** をオンにします。
2. 追加したアイコンから開き、**設定 → iPhone・オフライン起動 → ゲームを端末に保存**。
3. 保存完了を待ちます。映像4本・BGM26曲・効果音6点・全章の画像を保存します。必要容量と進捗を画面に表示します。通信が途切れた場合は続きから再試行できます。
4. ゲーム画面を閉じ、アイコンから開き直します。横向きで遊べます。

勤務札と音量はその端末のブラウザー領域に保存されます。PCや別URLからは自動同期されません。Safariのデータを削除した場合や、端末側が容量確保のため保存を削除した場合は、オンラインで保存し直す必要があります。iPhone実機の動作確認は別途必要です。

公開用の静的ファイルを作る例（これだけでは公開されません）：

```powershell
npm.cmd run build:pwa -- --base /shijimiworks-game001/
```

`dist/iphone/` に配布物を出力します。ドメイン直下へ置く場合は `--base /`。制作資料は含めません。`npm.cmd run dev:lan` のHTTPアドレスはPC接続中の試遊用で、iPhoneへのオフライン保存には使えません。

## 横画面と設定

町を左、目的地・行先・調査を右に配置した横画面構成です。端末を横向きにして、左下のスティックと右下の調査ボタンで遊べます。縦向きでは回転案内だけを表示し、歩行・音声・映像・返し灯の待機を止めます。会話・鑑定・設定は保持され、横に戻すと続けられます。回転しない場合は端末の回転ロックを解除してください。

右上の **設定 → 音の設定** でBGMと効果音を0～100%に個別調整できます。全体の消音にも対応し、音量は自動保存されます。音・操作・画面の各設定には **「設定メニューへ戻る」** と **「設定を閉じる」** があり、内容をスクロールしてもボタンが見える構成です。会話や現地調査にも設定入口があり、閉じると元の画面と内容に戻ります。

## 音楽と序章

採用済みの **Suno 26曲・効果音ラボ6点**を通常の本編へ組み込みました。曲は場面に合わせて約1.1秒でクロスフェードし、会話や手帳を開いても同じ曲が続きます。設定にBGM音量・効果音音量・全体消音があり、主人公の進行とは別にブラウザーへ保存します。最初のクリックまたはキー操作で再生が始まります。

序章は同梱の66秒の映像と採用曲を使います。本編はキリ／アサの横長映像を使い、一時停止・全文表示・スキップ、タブ非表示からの再開に対応します。同梱の縦版2本は素材として保持しています。動きを減らす設定では全文表示になります。導入後は歩行を遮らない到着札に第1章の絵を表示し、各章の扉絵は到着時と手帳で見られます。

全26曲を実際の場面へ割り当てています。パン屋・工房・仕立て・港・写真館・駅裏の室内にも原画と曲が入り、玄関を歩いて出入りすると曲が切り替わります。同じ部屋で会話・鑑定・手帳を開いても曲は続きます。「設定 → 音の設定 → サウンドトラック・全26曲」でも聴けます。採用曲の作品リンクは [SUNO_TAKES.md](audio-source/SUNO_TAKES.md)、今回の再検証は[試遊公開記録](PLAYTEST_RELEASE_REPORT.md)を参照してください。

## 遊べる内容

通常入口 `public/index.html` から、夕景の序章、全6章・18件の鑑定、6枚の完成葉書、返却手帳、順序で変わる3つの終幕へ進みます。キリは言葉で、アサは絵としぐさで問い掛けます。

最初の待合室にいるのはチヨだけです。歩いて近づき、事情を聞き、駅の窓口で二つの鈴を比較します。照合後は本人へ歩いて戻り、鈴を手渡すと町の扉が開きます。ハルの繕い部屋と配達員の仕分け室は、その後どちらからでも訪ね、返却できます。

| 章 | 場所 | 住民と忘れ物 |
| --- | --- | --- |
| 1 | 向かい窓駅と窓辺の町 | チヨ：鳴らない鈴／ハル：左手の手袋／配達員：冬の時刻表 |
| 2 | 雨どい通り駅 | フミ：折り畳み傘／ヨシ：川番の折尺／ノノ：パンの配達帳 |
| 3 | 縫い目横丁駅 | カナ：真鍮の指ぬき／セイ：袖の型紙／ナオ：祭りの晴れ着 |
| 4 | 潮待ち駅 | エン：双眼鏡／マキ：魚箱の荷札／リイ：港のスケッチ |
| 5 | 写真坂駅 | トワ：父のカメラ／ユイ：家族写真／ホト：タイマーの修理票 |
| 6 | 朝支度駅 | フク：ホームのほうき／ミチ：行先板／ミネ：夜の引継簿 |

町のベンチにはエダとバート、通りにはネル・コリン・メイがいます。巡回中の人は話し掛けると足を止め、会話後は元の行先へ向かいます。

「本題を初めて聞いた時」と「正しい品を本人へ初めて渡した時」を別々に記録します。挨拶、雑談、ヒント、手帳での追跡変更は順番に数えません。第4章までの行動から終盤が決まり、どの物語でも18人全員を助けられます。

<details>
<summary>三つの物語と順序の例（ネタバレ）</summary>

| 結末 | 第1章の最初の本題／返却 | 第2章 | 第3章 | 第4章 | 終盤の操作 |
| --- | --- | --- | --- | --- | --- |
| A 灯りを渡した一夜 | ハル／ハル | フミ／フミ | カナ／カナ | エン／エン | 写真4枚を時計順に並べ、現地の窓で返し灯を待って合図する |
| B 時刻表にない七番目の停車場 | 配達員／配達員 | ヨシ／ヨシ | セイ／セイ | リイ／リイ | 石段の写真と図を合わせ、六軒の許可を聞いて庭門を歩く |
| C 明日から届く忘れ物 | ハル／配達員 | ノノ／ノノ | ナオ／ナオ | マキ／マキ | 空席の写真から家族に尋ね直し、キリが自分で列車を選ぶ |

各欄はその章で最初に本題を聞く人／最初に返す人です。他の二人も助けてから次章へ進みます。第1章の判定では共通のチヨを除きます。これは到達例であり、この順に固定する必要はありません。

キリの未使用切符は全案共通で、昔の七番窓口から現駅の引き出し上段へ移された同じ一枚です。冬の再会、昔の増水、翌朝の可能性は別の出来事です。
</details>

## Windowsで起動

Node.js 24で検証しています（対応下限22）。本体と標準テストには外部パッケージのインストールは不要です。

```powershell
cd 'C:\制作データ\24_GAME\001'
npm.cmd test
npm.cmd run dev
```

ブラウザーで **http://127.0.0.1:5173/** を開きます。停止は `Ctrl+C`。5173番が使用中なら先に起動した本ゲームのサーバーを停止してください。すでに起動しているサーバーは、更新した音声・動画配信処理を使うため一度終了してから起動し直してください。

## ダブルクリックで起動する

```powershell
npm.cmd run build:offline
```

プロジェクト直下に生成される **「ゲームを開く.html」** をダブルクリックします。同じ場所に `public` フォルダーが必要です。生成物はGitへ含めず、現在の本編から再生成します。サーバー版と同じ人物・物語・音源を使いますが、file:// と http:// の勤務札・音量設定はブラウザーの別領域です。動作や保存が制限される環境ではサーバー起動を使ってください。

## 同じWi-FiのiPhone

1. PCとiPhoneを同じWi-Fiに接続します。
2. 通常のサーバーを停止し、PCで `npm.cmd run dev:lan` を実行します。
3. ターミナルに出る `http://192.168.…:5173/` のようなLAN URLをSafariで開きます。iPhoneでは `127.0.0.1` を使いません。
4. Windowsのファイアウォール確認が出たら、使用するプライベートネットワークで許可します。接続できない場合はWi-FiのIPv4、VPN、ゲストWi-Fiの端末間通信制限を確認してください。

保存はブラウザーとURLごとです。PCの `127.0.0.1` とLAN IP、iPhoneの記録は自動同期されません。

## 操作と保存

- **PC**：WASD・矢印で歩く、Enter・Spaceで近くの人に話す／調べる。床のクリックでも通れる経路を歩きます。
- **タッチ**：左のスティックで歩き、右の調査ボタンを押します。「近くの人・扉へ歩く」も利用できます。
- **鑑定**：品を選ぶ→裏返す・袖を引く・紙を開くなどの操作→観察した物証を留める→届出へ仮置き→照合を確定。照合後も、持ち主へ手渡すまで返却は完了しません。
- **ヒント**：右上の灯り。初期3・最大3。異なる依頼人2人への初回返却で1回復します。同じ目的の再表示は無料。手帳で追跡する依頼を切り替えられます。
- **セーブ**：右上の保存アイコン。自動保存に加え、手動保存の時刻・成功・失敗を表示します。失敗時は画面の再試行を使います。
- **序章**：一時停止、全文表示、スキップ。設定から動きを減らせます。
- **新しい勤務**：終幕後、前の勤務の記録と見た結末を残したまま別の順番を試せます。

保存先は `localStorage` の `moon-station:story:v3:kiri` と `moon-station:story:v3:asa`。旧 `moon-station:v1:*`・`moon-station:rpg:v2:*` は移行時に削除・上書きしません。途中の鑑定・完成葉書を引き継ぎ、順序のない返却済み集合から訪問順を推測しません。過去の判定に必要な記録がない場合は、第4章の再訪で明示的に復元します。別タブの更新を検知した場合も古い状態を上書きしません。

## 検証を実行する

```powershell
npm.cmd test
```

ブラウザー検証は別ターミナルで `npm.cmd run dev` を起動した上で実行します。テスト用Chromeの独立したプロファイルだけを使用します。

```powershell
npm.cmd install --prefix .qa --no-save playwright
node .qa/node_modules/playwright/cli.js install ffmpeg
npm.cmd run test:browser
npm.cmd run test:mobile
node scripts/village-mobile-progress-qa.mjs
node scripts/village-npc-qa.mjs
node scripts/village-save-qa.mjs
node scripts/village-ending-qa.mjs
npm.cmd run test:field-cast
npm.cmd run test:audio
npm.cmd run test:layout
npm.cmd run test:pwa
node scripts/settings-context-qa.mjs
node scripts/audio-opening-qa.mjs
node scripts/audio-media-qa.mjs
node scripts/audio-edge-qa.mjs
node scripts/offline-qa.mjs
node scripts/field-cast-qa.mjs pairs
node scripts/field-cast-qa.mjs scenes
node scripts/field-cast-qa.mjs animation
node scripts/field-cast-qa.mjs missing
```

Chromeが標準位置にない場合は `$env:CHROME_PATH = '実行ファイルの絶対パス'` を指定します。検証の件数・実測した6経路・画面・未確認端末は [TEST_REPORT.md](TEST_REPORT.md) に記載します。2,916通りの純粋な分岐検算と、ブラウザーの6完走は別の検証です。

## 試遊版を公開する制作手順

今回の実測・公開URL・公開したSHAは [PLAYTEST_RELEASE_REPORT.md](PLAYTEST_RELEASE_REPORT.md) に記録します。GitHub Pagesは公開サイトです。URLを渡した友人だけが認証して入る方式ではありません。

全章の検証後に通常のGit pushを行い、同じ完全なコミットSHAを別チェックアウトでも検証します。PagesのSourceをGitHub Actionsに設定し、手動ワークフロー **Publish verified playtest** の `verified_sha` にその40桁のSHAを入力します。pushだけでは公開しません。

ワークフローはテストと直接起動HTMLの再生成後、`build:pwa` で通常本編だけを選別し、`verify-pages-build.mjs` で配布バイナリーとSHAを照合します。制作資料・検証用保存データは配布しません。Windows/Linuxの改行差は配布テキストだけで正規化します。

```powershell
node scripts/build-offline.js
npm.cmd test
npm.cmd run build:pwa -- --base /shijimiworks-game001/
node scripts/verify-pages-build.mjs --base /shijimiworks-game001/
```

公開後は、発行URLに対して `GAME_URL` と `QA_OUTPUT` を指定し、`node scripts/production-smoke.mjs` で新規の未ログインChromeプロファイルから本編開始・音・保存再開を再確認できます。このブラウザー検証には上記の `.qa` のPlaywrightとChromeを使います。

## ファイル構成と美術

- `public/manifest.webmanifest` / `icons/`：ホーム画面のアプリ名・月のアイコン・横向き表示。
- `public/offline-client.js` / `sw.js` / `offline-cache.js`：明示保存、進捗・再試行、版別の起動データ、オフラインの音声/映像範囲配信。
- `scripts/build-pwa.mjs`：本編に必要なファイルだけを選別し、公開先URLに合わせた配布物とSHA一覧を生成。
- `public/landscape.css`：横画面の探索・タイトル・序章・会話・設定と、縦向き時の案内。
- `public/game-audio.js` / `public/audio/`：採用音源の再生、クロスフェード、独立音量、消音。
- `public/opening-player.js` / `public/media/`：66秒の映像と別音源の同期・停止・再開。
- `scripts/build-offline.mjs`：現行本編から直接起動HTMLを作成。
- `audio-source/` / `movie-source/`：出典・SHA・配布元の台帳。
- `public/village-app.js`：通常本編の序章、会話、鑑定、手帳、終幕。
- `public/story-state.js`：順序イベント、分岐、ヒント、主人公別保存と移行。
- `public/village-world.js` / `village-field.js` / `village-patrol.js`：地形、経路、歩行、遮蔽、住民巡回。
- `public/field-cast.js` / `public/assets/field-cast/`：フィールド専用の人物描画、25人の軽量PNGと実測アトラス。会話用アトラスと分離。
- `public/data/village-content.json`：6章18件・23人の会話と現地証拠。
- `public/village-items.js`：15件の個別の鑑定図。最初の3件は従来の現物操作を継承。
- `public/assets/village/`：同梱原画の本編用PNG、追加制作した歩行・各章・終盤画像、実測atlasと素材manifest。
- `public/fonts/`：同梱のMochiy Pop One。ライセンスは `OFL.txt`。
- `moon-village/`、`CODEX_STORY_ORDER.md`、`STORY.md`、`production/`：制作資料。開発サーバーは配信しません。
- `public/engine.js`、`rpg-state.js`、従来のテスト：旧鑑定と保存形式の互換性確認用。

追加画像は提供原画を参照し、組み込みの画像生成ツールで制作しました。制作記録は [素材manifest](public/assets/village/manifest.json)、[生成記録](production/village-generation/)、[6枚の葉書の制作記録](production/village/POSTCARDS.md) を参照してください。独立したプレビューHTMLは制作見本であり、ゲームの入口ではありません。

フィールド人物の原画は `field-cast/`、追加作画と全文プロンプトは `production/field-cast/` に保管しています。配信用PNGの再出力だけを行う場合は、PillowのあるPythonで `python scripts/build-field-cast.py` を実行します。これは画像生成APIを呼びません。ゲーム起動にPythonは不要です。

画像・文章・ゲームの権利は各権利者に帰属します。このリポジトリの公開は、それらの再利用許可を意味しません。
