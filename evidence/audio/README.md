# サウンド検証の証跡

実施日2026-12-09。詳細と限界は [AUDIO_REPORT.md](../../AUDIO_REPORT.md)。現在の本編をWindows Chromeの隔離したテストプロファイルで起動しています。普段使いの勤務札を初期化していません。

- `ui-results.json`：通常UIで両主人公の第1章新規完走2件、明示的に再配置した実完走保存15場面、実完走保存の6結末、狭幅の設定3件。計26シナリオ。画面の `scene-*` は新しい章完走の証拠ではありません。
- `media-results.json`：全MP3のネイティブデコードとゲーム用SHA、通常の試聴UIを通したBGMの実出力波形、production controllerのSE、4映像の再生。人による聴感試験ではありません。
- `media-title-10s.webm`：本編タイトル曲のGainNode通過後を複製収録した10秒。合成テスト信号ではありません。
- `natural-opening/results.json`：キリの66秒映像を早送りせず完了。246サンプル、実時間66.608秒。
- `mobile-regression/results.json`：既存7シナリオの音声導入後の再確認。v1/v2保存の原本を保持。
- `offline-results.json`：直接HTMLの両主人公の導入、プロセス終了後の保存、独立勤務札の4件。正常なメディア取消要求は `cancelledMediaRequests`、実障害は `errors` に分離。file音声のPCM複製はCORSで禁止されています。
- `native-visibility/results.json`：実タブ切替・最小化を試した記録。実際のhiddenが変化せず、この環境では未検証。
- `edge-results.json`：非表示状態/イベントを**注入**した停止再開と、設定書込失敗/タイトル音源欠品の3件。実OSの非表示実績とは別です。
- `lan-smoke.json`：同じWindows自身からLAN URLへ接続。iPhoneからの接続結果ではありません。
- `final-unit-tests.txt`：標準185件成功。今回より前の未コミット肖像テスト1件もローカル実測に含む。

`development/` と `media-development-failure1.json` は修正前の資料です。前者の序章画像は音源取り込み中の最初の表示、後者は実PCMで見つけたnative音量0残留問題の測定です。最終成功の記録と混同しないでください。
