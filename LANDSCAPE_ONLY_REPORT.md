# 横画面への統一 — v0.6.1 / 2026-12-09

**[確認済みの公開ゲーム](https://shijimiworks-sudo.github.io/shijimiworks-game001/)**

公開ゲームのSHA：`ec24ba49d51f69b244bfebf2c73610f91489362e`。[成功した手動公開](https://github.com/ShijimiWORKs-sudo/shijimiworks-game001/actions/runs/48240207885)。公開後の文書・証跡の追加はゲーム本体を変更していない。

縦向きで本編を縦長に並べる処理が残っていたため修正した。通常入口・会話・鑑定・設定・序章を横画面で遊ぶ仕様に統一した。縦向きでは町の絵と回転案内だけを表示し、本編を非表示かつ操作不可にする。端末を横向きへ戻すと、元の会話・鑑定・設定から再開する。

端末自体を勝手に回転させる実装ではない。スマートフォンの回転ロックが有効な場合は解除が必要。デスクトップの縦長ウィンドウでも横へ広げる案内を表示する。実機iPhone/Safari/VoiceOverは未確認。

## 変更

- 縦向きで人物・会話・ヘッダーを縦積みにするCSSを廃止。案内以外は非表示・inertにし、縦向きの本編コマンドも受け付けない。
- 回転時にフィールドの入力と描画を停止。移動中の押しっぱなし入力や住民の巡回も止める。足元と保存記録は保持する。
- 音に回転専用の停止理由を追加。OPの再生位置と、プレイヤーが明示的に一時停止した状態を保つ。本編のOPは両主人公とも横動画を使用する。同梱の縦素材は保持。
- 会話の質問、鑑定の途中操作、音量、スクロール、フォーカスを保持。質問ボタンの識別子も保存し、回転で別の質問へフォーカスが移らないようにした。
- 返し灯の待機は実際に画面を見ている時間だけを数える。回転・設定・非表示中は残り時間を保ち、戻った後に再開する。
- 直接起動HTMLとPWA配布物を通常本編から再生成。人物・物語分岐・保存キー・旧保存移行は継承する。

## 横画面の実画像

![フミとの会話・横844×390](evidence/landscape-only/orientation/fumi-844-conversation.png)

[PC1365×768の同じ会話](evidence/landscape-only/orientation/fumi-1365-conversation.png)／[横568×320の鑑定](evidence/landscape-only/orientation/320-kiri-appraisal-landscape.png)／[縦持ち時の回転案内](evidence/landscape-only/orientation/320-kiri-conversation-portrait.png)。フミの撮影は過去の完走記録を撮影位置へ移した独立profileを使用し、玄関から歩いて訪問した。通常の勤務札は変更していない。

## 今回の実測

Windows / Chrome 158.0.8127.108 / Node.js 24.21.0。通常のブラウザープロファイルを使わず、独立した新規contextで確認。

| 検証 | 結果 | 記録 |
| --- | --- | --- |
| 標準テスト | 237件すべて成功。残時間と取消を検査する10件を追加 | [ログ](evidence/landscape-only/unit-tests.txt) |
| 回転と途中状態 | 320×568→568×320、390×844→844×390、430×932→932×430で新規開始から鈴返却・保存再開。フミの2画面を含め5シナリオ成功 | [結果](evidence/landscape-only/orientation/results.json) |
| 従来の横画面操作 | 568×320の設定・鑑定・返却・保存、既存結末の設定、PCのマウス/キーの3シナリオ成功 | [結果](evidence/landscape-only/layout-568/results.json) |
| 質問と待機の復帰 | 同じ雑談へのフォーカス復帰、縦向き2300ms・設定2200msの返し灯停止と残時間再開、3シナリオ成功 | [結果](evidence/landscape-only/orientation-state-final/results.json) |
| 公開形式の確認 | PC両主人公、縦案内から横へ回転する両主人公、計4経路成功。全138素材のHTTP/SHA、音声/映像Range206も確認 | [結果](evidence/landscape-only/static-smoke/results.json) |
| PWA回帰 | root/subpathの完全保存・切断・更新・取消・再試行、4シナリオ成功。オフラインの縦案内→横での起動も確認 | [結果](evidence/landscape-only/pwa/results.json) |
| HTML直開き | 現行21モジュールから再生成し、音・動画・主人公別保存を含む4シナリオ成功 | [結果](evidence/landscape-only/file/offline-results.json) |

回転テストでは非表示中の実AudioContext出力を21回測定し、PCM RMS=0を確認した。元のOP動画の時計、足元、巡回も停止し、選択済み返答・鈴を裏返した状態・27%/63%の音量設定を保った。全成功記録の予期しないJS/HTTPエラーは0。ブラウザーの画面幅とタッチのエミュレーションであり、iPhone実機合格とは扱わない。

全6章・両主人公3結末の新規完走は [前回の統合検証](PLAYTEST_RELEASE_REPORT.md) に記録している。今回の修正で6周を新たに完走したという意味ではない。

## 再現

```powershell
npm.cmd test
npm.cmd run dev
```

別ターミナルで `GAME_URL` と `QA_OUTPUT` を指定し、`node scripts/orientation-qa.mjs`、`node scripts/orientation-state-qa.mjs` を実行する。通常の横画面検証は `npm.cmd run test:layout`、オフライン検証は `npm.cmd run test:pwa`。ブラウザー検証には `.qa` のPlaywrightとChromeを使用する。

配布版：`moon-52cb502bd9b5f56d5ee5f4cd`。ゲームコミット `ec24ba49d51f69b244bfebf2c73610f91489362e` をpush後、別の新しいworktreeへ同SHAをチェックアウトして237件を再テストした。追跡ファイルの変更なし、配布版・全140ファイル・165,238,119 bytesが一致。[別チェックアウトのテスト](evidence/landscape-only/verified-unit-tests.txt)／[配布監査](evidence/landscape-only/verified-package-audit.json)。

## 公開先での確認

GitHub Actionsのverify/deployが成功し、入力SHA・headSha・deploymentのSHAが一致した。GitHub側のNode.js 24でも237件成功。公開URLはPagesの実設定から再取得した。[Actions](evidence/landscape-only/actions-run.json)／[Pages設定](evidence/landscape-only/pages-settings.json)／[deployment](evidence/landscape-only/deployment-status.json)。

ログイン・Cookie・既存セーブのないChromeで、PC1365×768のキリ/アサ、縦390×844の案内から横844×390へ回転するキリ/アサの計4経路が成功した。OPと待合室の途中でも再度縦→横を操作し、音・映像・移動の停止と状態復帰を確認。最初の会話、ヒント、章絵、手動セーブと再読込も成功、予期しないJS/HTTPエラー0。

全138素材の公開HTTPサイズ・SHA、manifest全内容、service workerを検証済み配布物と照合し一致。通常プレイで縦OPへの要求は0件。[公開先の結果](evidence/landscape-only/production/results.json)／[全素材照合](evidence/landscape-only/production/assets.json)／[公開先の横会話](evidence/landscape-only/production/asa-390x844-to-844x390-conversation.png)。

通常のブラウザーではページを再読み込みする。端末へ保存済みのPWAは、横向きで「設定 → iPhone・オフライン起動 → 保存と更新を確認」から新しい版を保存し、完了後にゲームの画面を閉じて開き直す。勤務札の初期化やサイトデータ削除は不要。
