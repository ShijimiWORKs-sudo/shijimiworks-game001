# 『忘れ物は、月の駅で』Suno音源の引き継ぎ

この完成版には採用済みの26曲が入っています。通常の試遊はZIPを展開し「ゲームを開く.html」をダブルクリックしてください。以下は、同じ26曲と効果音を別のWindows開発版へ取り込む場合のCodex指示です。

```text
『忘れ物は、月の駅で』のSunoサウンド完成版を手元の開発版へ統合してください。
1. 展開済み完成版のREADME.md、SOUND_UPDATE.md、audio-source/bgm-provenance.jsonを読み、既存プロジェクトの変更とセーブ互換性を保てる範囲を確認する。
2. 26個のpublic/audio/bgm/*.mp3のSHA-256を台帳と照合する。収録済みの採用録音を使い、新規生成・新規ダウンロード・支出を行わない。効果音ラボの6ファイルはゲームの該当操作に割り当てる。
3. 完成版のmusic-scenes.js、audio-player.js、app.js・world.js・index.html・style.cssの音声関連箇所、server.jsのMP3配信、テストを照合して、既存ゲームの通常の入口に反映する。
4. 起動前に npm.cmd test と node scripts/build-offline.js を実行する。2主人公、OP一時停止・再開、六つの町、室内、橋、3結末、消音・音量保存を試験する。HTML直接起動とHTTP起動を確認し、結果と実機未確認項目を区別して報告する。
```

以下の接続案内と作曲指示は制作記録です。新曲を別途制作する依頼がある場合に使用できます。

## 接続の初回設定

Suno公式の接続先は https://api.suno.com/mcp です。ChatGPTではSuno公式プラグインを接続して認証します。VS CodeのCodexで進める場合は、Codex CLIが使える環境で次のPowerShellコマンドを実行し、開いた公式画面で認証します。既に登録済みの環境では `codex mcp list` で確認してから、不足する操作だけ実行してください。

```powershell
codex mcp add suno --url https://api.suno.com/mcp
codex mcp login suno
codex mcp list
```

CLIを使用しない環境では、CodexのMCPサーバー設定で同じURLを登録できます。SunoのWeb画面で作るときは「Create」→「Custom」で「Instrumental」をオンにし、曲名をTitle、下の各英文をStylesへ入力します。認証情報は公式の接続画面で入力します。

## 曲別の入力文

各曲の取り込みファイル名は**半角のIDと .mp3**です。曲名の下に記した場面と英文を一組として使ってください。

### 向かい窓の石畳

向かい窓駅・駅前通り　／　`district-1.mp3`

A gently walking English village waltz outside warm honey-stone houses. A wooden flute carries a rising folklike tune over a light thumbed lute and soft double bass. Make the tune answer itself from across the street; the final bar points back to the lane. Original instrumental chamber-folk game score, 90 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 雨どいの向こう

雨どい通り駅・橋詰とパン屋　／　`district-2.mp3`

Rain has just lifted from the baker’s lane. Pair damped vibraphone droplets with picked acoustic strings in D Dorian; give the bass line a gentle uneven two-plus-two gait. The second phrase lets more sunlight into the harmony. Keep the texture transparent for conversations. Original instrumental chamber-folk game score, 79 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 針町の三拍子

縫い目横丁駅・仕立て屋の通り　／　`district-3.mp3`

Thread hopping through linen in a quiet English tailoring lane. Pizzicato violin leads a lightly syncopated waltz; a bass clarinet replies in short, dry staccato notes. Tiny rhythmic gaps show where the needle lifts. Bright, nimble, gentle; preserve a breathing space after each phrase. Original instrumental chamber-folk game score, 105 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 潮が読めるまで

潮待ち駅・河口の波止場　／　`district-4.mp3`

An estuary quay at blue hour. A small concertina phrases an easy modal boat song over long cello swells and alternating plucked fifths, at a relaxed four-beat lilt. One melody crosses the water and is answered a fourth lower. Still, intimate, no sea-shanty chorus. Original instrumental chamber-folk game score, 79 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 十二秒の写真坂

写真坂駅・写真館の庭口　／　`district-5.mp3`

A warm, slightly suspended family photograph in a hillside studio. Use a soft upright piano with a muted vibraphone echo; a lifted fourth glints once, as if sunlight found the lens. Make the phrase pause on an empty chair before the family settles back into place. Original instrumental chamber-folk game score, 73 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 朝支度の路地

朝支度駅・明け方小路　／　`district-6.mp3`

A country lane preparing for the first departure. A soft fiddle unfurls a rising morning phrase over a gently rippling harp and walking cello roots. The melody grows braver, then rests before anyone speaks. Candle-warm rather than triumphant. Original instrumental chamber-folk game score, 85 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 忘れ物は、月の駅で

タイトル・主人公選択　／　`title.mp3`

A title-page chamber waltz. Start with a solitary felt-piano question: scale degrees one, three, five, two. The harp answers from the left, a single cello holds the floor. A second strain opens an upper window, then quietly returns to the beginning. Original instrumental chamber-folk game score, 71 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 町はずれに、灯がともる

66秒の序章動画　／　`opening.mp3`

A measured, sixty-six-second prologue for upward-scrolling introductory text. Let harp harmonics appear like small windows, bring in one felt piano at the first bridge, bloom gently at mid-film, and leave the last chord open over a low string pedal. Sparse, patient scoring keeps all seven paragraphs legible. Original instrumental chamber-folk game score, 65 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Shape the first 66 seconds as a complete arc; the game transitions to the station at 1:06.

### 窓ぎわの鈴

待合室　／　`station.mp3`

A clarinet chamber miniature for a wooden station waiting room. Two isolated quiet piano notes suggest an old clock. Give the clarinet a conversational two-bar phrase, a full breath of space, and a different answer. Use the low register, soft hands and very little reverb. Original instrumental chamber-folk game score, 67 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 戸口の内側

ハルの家・窓辺の繕い机　／　`home.mp3`

A close-miked nylon-string guitar plays as if beside a resident’s kitchen table. Let a soft piano place two-note replies between phrases; the restrained bass often leaves a whole beat empty. An intimate, unobtrusive cue for a question followed by a truthful answer. Original instrumental chamber-folk game score, 70 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 川面に消える足音

川辺・低い石橋　／　`river.mp3`

Past an old low stone bridge, a breathy alto flute moves downstream in Dorian mode. Broken harp chords flow in alternating groups of three and two while low bowed strings hold still. Move from the near bank to a softer, higher answer, then back. Original instrumental chamber-folk game score, 82 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 高い石橋から

高い石橋と見晴らし　／　`bridge.mp3`

A broad view from the high stone arch. Sing one expansive low-cello phrase above spaced harp harmonics, followed by its quieter uphill answer. Slow three-beat pulse, full breaths and an open horizon; mellow bow, small ensemble. Original instrumental chamber-folk game score, 64 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 地図から消えた停車場

川の先の旧停車場　／　`old-stop.mp3`

At a disused seventh halt, a solitary glassy vibraphone sounds, answered by the low register of an upright piano. Let the melodic fragment hang over an old cello pedal. Curiosity and faded memory, soft acoustic shadow, never horror. Original instrumental chamber-folk game score, 70 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 始発の窓

駅のホーム・次の駅へ向かう場面　／　`train.mp3`

A first-train platform cue with the quiet rhythmic suggestion of wheels. Bounce a pair of staccato viola notes against a low clarinet melody, then open the phrase as the track curves. Keep the human pulse, spare bass and unhurried forward motion. Original instrumental chamber-folk game score, 103 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 余白の行先

終章・最後の証拠を選ぶ場面　／　`finale.mp3`

The final testimony is about to connect earlier clues. A felt piano asks the station’s three-note question in D minor, while a muted string dyad shifts underneath the held notes. Increase harmonic tension gradually and keep the last dominant unresolved for the player’s choice. Original instrumental chamber-folk game score, 69 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 窓から窓へ

結末A「灯りを渡した一夜」　／　`ending-A.mp3`

Ending A: neighbors sent light from window to window. A lyrical fiddle passes its four-note signal to the harp; the cello answers a phrase later. Warm major harmonies, unhurried relief. A small settled cadence, then an opening for the memory to circle back. Original instrumental chamber-folk game score, 75 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 七つ目のホーム

結末B「時刻表にない七番目の停車場」　／　`ending-B.mp3`

Ending B: an unlisted stop has found its way onto the map. The old concertina takes a searching Dorian melody, with distant vibraphone notes marking seven steps. Let the reeds warm as the lost platform comes into view, and return quietly to the first footstep. Original instrumental chamber-folk game score, 72 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 明日の差出人

結末C「明日から届く忘れ物」　／　`ending-C.mp3`

Ending C: an undelivered letter from tomorrow. A delicate harp begins on a note the felt piano will answer a beat later. Use a warm descending bass, an unhurried upward turn in the second strain, and a tender final major sixth. Intimate hope without fanfare. Original instrumental chamber-folk game score, 69 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 黄銅の改札口

駅舎・改札　／　`hall.mp3`

A honey-colored ticket hall: low clarinet gives a courteous upward call across the wooden counter. The harp writes a measured answer; short bass strokes mark passing footsteps. Leave space like a vaulted station roof, then lead back to the counter. Original instrumental chamber-folk game score, 81 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 消印を押す手

配達員の家・小部屋・夜勤の家　／　`home-courier.mp3`

A parcel sorter’s kitchen. Soft piano plays an orderly little cataloguing tune while pizzicato viola sorts its accents into groups of three. A warm rising response suggests the person waiting at the other end of a letter. Close and understated. Original instrumental chamber-folk game score, 89 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 石窯の朝ごはん

石窯のパン屋　／　`home-bakery.mp3`

Warm bread at dawn: a mellow concertina carries a round, lightly bouncing waltz above nylon guitar and soft bass. Add a second comforting strain that circles the kneading table. No kitchen foley, no broad cinematic rise. Original instrumental chamber-folk game score, 83 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 手のひらの目盛り

工房・時計修理の家　／　`home-workshop.mp3`

An artisan measures a tiny repair. Pair very dry pizzicato strings with damped mallet notes, an irregularly accented four-beat pulse and sparing cello. The melody briefly holds still, as if checking a measurement, then resumes. Original instrumental chamber-folk game score, 97 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 仮縫いのきらめき

仕立ての仕事場・支度台　／　`home-tailor.mp3`

Inside the tailoring room: fine harp strings stitch a short repeated note to a flowing upward answer, with tiny flute replies from across the table. A gently lilting meter and a soft grounded bass; private room acoustics. Original instrumental chamber-folk game score, 85 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 船窓の見える棚

船見台・荷受け人の作業場　／　`home-harbor.mp3`

A house above the quay. A low cello sings a slow modal phrase, while the concertina breathes through the door in small dyads. Keep it more sheltered than the open waterside; a two-note answer follows each ebb. Original instrumental chamber-folk game score, 72 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### シャッターの手前で

写真館・灯守小路の画室　／　`home-photo.mp3`

In the garden photography studio, a muted vibraphone holds one clear bell-like note above spaced upright-piano dyads. An almost weightless Lydian answer opens a little room between the sitter and the camera. Warm breath and quiet focus. Original instrumental chamber-folk game score, 71 BPM, 3/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

### 最初の制服

駅裏の家・旧改札の宿舎　／　`home-railway.mp3`

A railway worker folds yesterday’s uniform for the morning. A softly fingerpicked lute tells a modest walking melody while a muted fiddle places short, reassuring replies. Four square beats, a low bow, and a feeling of beginning again. Original instrumental chamber-folk game score, 76 BPM, 4/4. Balanced dynamics, warm acoustic room, no vocals or speech, no sound effects. Aim for 90–120 seconds of slow development, begin directly with the pulse, keep the last bar compatible with the first for looping.

## 公式案内

- [Suno公式のAIアシスタント接続手順](https://help.suno.com/en/articles/14551425)
- [Sunoのダウンロード枠と商用利用の案内](https://help.suno.com/en/articles/13614785)
- [CodexのMCP設定](https://developers.openai.com/codex/mcp)
