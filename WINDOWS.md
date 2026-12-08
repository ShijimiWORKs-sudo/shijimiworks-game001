# 『忘れ物は、月の駅で』Windows制作準備

このキットは、VS CodeのCodexにゲームの初版を作ってもらうための制作資料です。以下はWindows PC側で行う手順です。このキットにインストーラーは含まれておらず、お使いのPCへのインストールは行っていません。

## 1. 入っているソフトを確認する

Windowsのスタートメニューから「ターミナル」または「PowerShell」を開き、1行ずつ実行します。

```powershell
node -v
npm.cmd -v
code --version
code --list-extensions | Select-String '^openai\.chatgpt$'
```

| 項目 | 確認方法・必要な場合のダウンロード |
| --- | --- |
| Node.jsとnpm | `node -v` が `v22.x`、`v24.x`、`v26.x` のいずれかのLTS系列で、`npm.cmd -v` にも数字が出れば、その環境を使えます。新規導入なら公式ページでWindows・LTS（推奨は26系または24系）のインストーラー（.msi）を選び、標準設定でセットアップしてください。2026年12月8日時点。[Node.js公式ダウンロード](https://nodejs.org/ja/download) |
| Visual Studio Code | 起動できれば準備完了です。`code` を認識しなくても、スタートメニューの「Visual Studio Code」から開けます。未導入なら通常のIntel・AMD搭載PCでは「Windows x64 User Installer」、Arm搭載PCでは「Arm64」を選んでください。[VS Code公式ダウンロード](https://code.visualstudio.com/download) |
| Codex拡張 | 4行目に `openai.chatgpt` が出れば導入済みです。VS Codeの「拡張機能」（`Ctrl+Shift+X`）でも `@id:openai.chatgpt` を検索できます。提供元が **OpenAI** の「Codex」をインストールまたは有効化してください。[公式拡張の配布ページ](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt) |
| ブラウザー | いつも使っているMicrosoft EdgeまたはGoogle Chromeで動作を確認できます。 |

Node.jsのインストール直後にコマンドが見つからない場合は、VS Codeとターミナルをいったん閉じ、開き直して確認します。ゲーム初版はHTML・CSS・JavaScriptのESモジュールで作り、開発サーバーとテストはNode.js標準機能を使います。今回の構成では `npm install` は不要です。

## 2. 作品専用フォルダーを開き、Codexに依頼する

1. ダウンロードしたZIPを右クリックして「すべて展開」を選びます。例として `C:\制作データ\moon-station` を使います。展開時に同じ名前のフォルダーが二重になった場合は、`CODEX_START.md` が直接入っている方を選びます。
2. VS Codeの「ファイル」→「フォルダーを開く」で、そのフォルダーを選びます。他のアプリのプロジェクトは別のウィンドウにしておくと、保存先を見分けやすくなります。
3. 左側のCodexアイコンをクリックし、求められたらChatGPTアカウントでサインインします。見当たらないときは `Ctrl+Shift+P` → `Codex: Open Codex Sidebar` を実行します。[OpenAIのVS Code向けガイド](https://developers.openai.com/codex/ide/)
4. `CODEX_START.md` を開き、その中の指示をCodexの入力欄に貼ります。企画は `BRIEF.md`、物語と分岐は `STORY.md`、第1駅の3依頼のデータは `station01.json` です。フォルダー全体を開くことでCodexがこれらを参照できます。

## 3. 実装後にWindowsで遊ぶ

Codexが実装を終えたら、VS Codeの「ターミナル」→「新しいターミナル」で次の順に実行してください。

```powershell
npm.cmd test
npm.cmd run dev
```

テスト結果を確認し、ブラウザーで **http://127.0.0.1:5173/** を開きます。「つづきから」の確認には、毎回同じブラウザーとURLを使ってください。終了時はターミナルで `Ctrl+C` を押します。ポート5173が使用中なら、先に起動したこのゲームのサーバーを停止してから再実行します。別のアプリが使っている場合は、使用中のメッセージをCodexに伝えてください。

## 4. 同じWi-FiのiPhoneで試す場合

1. 自宅など信頼できる同じWi-FiにWindows PCとiPhoneを接続します。PCで起動中のゲームのサーバーを `Ctrl+C` で止めます。
2. 同じターミナルで `npm.cmd run dev:lan` を実行します。Windowsがファイアウォールの許可を求めた場合は、自宅の**プライベートネットワーク**に限って許可します。
3. ターミナルに表示されたLAN用URLをiPhoneのSafariで開きます。例は `http://192.168.1.23:5173/` です。実際のPCのアドレスに合わせてください。iPhoneで `127.0.0.1` を指定するとiPhone自身を指します。LAN用URLが分からなければ、PCの別のターミナルで `ipconfig` を実行し、接続中のWi-Fiの「IPv4 アドレス」を使います。
4. iPhoneのセーブデータはiPhoneのブラウザーに保存されます。試遊後はWindowsのターミナルで `Ctrl+C` を押して終了します。
