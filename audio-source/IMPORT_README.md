# 採用済みサウンドの取り込み記録

採用版ZIP `moon-station-suno-complete.zip` から、BGM 26曲と効果音6音、および出典・検証台帳だけを取り込みました。ゲームのコード、絵、地形、動画、保存データはこの取り込み処理の対象外です。新曲の生成や音源のダウンロードは行っていません。

- ZIP SHA-256: `e9602d3892163d5901e20bdf01dea9b01f7fb232f77fb02ab83cee2de4247344`
- 配信MP3合計: 32ファイル、38,969,380 bytes
- BGM台帳: `bgm-provenance.json`。正式曲名と場面は `tracks.json`。
- 効果音の出典: `SOUND_EFFECTS.md`、検証台帳は `from-release/verification/soundeffect-lab.json`。
- 取り込み時の実測: `import-report.json`。SHA-256、全MP3フレーム構造、録音長、公式URLと採用曲IDの台帳間一致を確認しています。
- 新たなChromeデコード・実出力波形の検証結果は `../evidence/audio/media-results.json`。ここにある配布元の検証記録とは区別してください。

配布元の元ダウンロード録音そのものは同梱されていません。`originalSha256` は制作台帳の値として保持しています。今回実ファイルと照合したのは、音量調整・ループ処理後のゲーム用MP3の `sha256` / `gameSha256` です。公式URLは採用台帳との対応を検証し、外部ページの再取得はしていません。

MP3フレームの総時間にはエンコーダーの遅延・パディングが含まれます。PCM基準の台帳値より最大約0.078秒長くなります。序章はPCM基準66.0秒、フレーム総時間66.064秒です。

## 再検証・再取り込み

```powershell
node scripts/import-soundtrack.mjs .qa/suno-complete-source/moon-release --archive "$env:USERPROFILE\Downloads\moon-station-suno-complete.zip" --dry-run
node scripts/import-soundtrack.mjs .qa/suno-complete-source/moon-release --archive "$env:USERPROFILE\Downloads\moon-station-suno-complete.zip" --apply
node --test tests/import-soundtrack.test.js
```

既存ファイルと同じ録音・メタデータは変更しません。異なる既存ファイルが一つでもあれば書き込み前に中断します。`--dry-run` は書き込みません。`--apply` には上記ZIPのSHA一致も必要です。

室内曲の正式ファイル名は `home-bakery.mp3`、`home-workshop.mp3`、`home-tailor.mp3`、`home-harbor.mp3`、`home-photo.mp3`、`home-railway.mp3` です。結末ファイル名の `ending-A/B/C` は大文字を保ちます。

`from-release` 以下は配布物に含まれていた制作・検証文書の控えです。新規作曲UIや試聴用スコア生成プログラムはコピーしていません。

## 実メディア検証

起動済みゲームに対して `node scripts/audio-media-qa.mjs` を実行します。既定URLは `http://127.0.0.1:5173` です。別ポートは `$env:GAME_URL='http://127.0.0.1:5181'` のように指定できます。開発用 `.qa/node_modules/playwright` とローカルChromeを使用します。

この検証は32音源をChrome標準デコーダーで全長デコードし、BGM26曲は通常の設定画面の試聴操作、SE6音は本番の音声コントローラーを通して再生します。音量調整後の実PCMを測定するため、再生時刻が進むだけの無音も検出します。SEが物語内のどの操作から発火するかは別のUI試験で確認します。動画4本はSHAと寸法・長さを照合し、Chromeで4倍速の最後まで再生します。

実測値は `evidence/audio/media-results.json`、出力レベルの包絡線は `media-output-envelopes.svg`、通常のタイトル曲出力10秒の録音は `media-title-10s.webm` です。波形計測と人による試聴は異なり、この検証はスピーカーやiPhone実機での聴感を判定しません。初回開発中の無音検出記録は `media-development-failure1.json` に原因とともに残しています。
