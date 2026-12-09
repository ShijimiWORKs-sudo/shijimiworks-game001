# 横画面限定・回転復帰の確認

`scripts/orientation-qa.mjs` を Google Chrome 158.0.8127.108 の隔離コンテキストで実行した。5シナリオ成功、page/HTTPエラー0件、対象runtimeの開始/終了SHAは一致。画像50枚を保存した。

- 新規キリ320×568→568×320、新規アサ390×844→844×390、新規キリ430×932→932×430。各シナリオは通常UIから開始し、鈴の裏返し・輪の物証指示・鑑定・返却・手動保存・再読込まで操作した。
- タイトル、OP再生途中、OPの手動一時停止、歩行途中、会話の選択済み返答、鑑定flip後、音設定、保存後で縦横を往復。縦は回転案内だけで本編非表示。選択、物証、設定、保存を保持した。
- 24チェックをresultsへ記録し、別途3回の縦向き再読み込みも検証。音声はnative mediaのpaused/時計停止を検査。本番AudioContextを受動的に観測できた21チェックの出力RMSは0。Audioや動画のmockは使用していない。OPは横動画を再開し、ユーザーが一時停止していた場合は停止を維持した。
- フミは横844×390とPC1365×768で元の会話原画を撮影。過去に実プレイで完走した保存の撮影用複製を章2へ移し、扉・歩行・会話は通常UIで操作。元保存のSHAとイベント/返却件数を維持した。これは新規全18件完走の検証ではない。

代表画像：`320-kiri-conversation-portrait.png`、`320-kiri-conversation-landscape.png`、`fumi-844-conversation.png`、`fumi-1365-conversation.png`。

```powershell
$env:GAME_URL = 'http://127.0.0.1:5173'
$env:QA_OUTPUT = 'evidence/landscape-only/orientation-recheck'
node scripts/orientation-qa.mjs
```

実機iPhone、iOS Safari、VoiceOver、実際の端末回転/ホーム画面PWA、主観的な試聴はこのChrome検証の範囲外。
