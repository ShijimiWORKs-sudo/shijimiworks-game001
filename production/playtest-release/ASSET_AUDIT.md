# 試遊準備版の素材統合監査

統合元は `試遊準備/moon-release`、統合先は現行 `001`。`release-kit/CODEX_PLAYTEST_RELEASE.md` 全文と25人見本 `art-reference/moon-cast-guide.png` を確認した。既存のPWA、横画面、セーブ、物語ロジックはこの素材作業では変更していない。

確認値の機械可読記録は [asset-audit.json](asset-audit.json)、追加14点の原本照合は [adopted-assets.json](adopted-assets.json)、83画像のデコード・自然寸法は [source-image-dimensions.json](source-image-dimensions.json) に保存した。統合元の過去の試験記録と、今回のSHA/寸法照合を区別する。今回新たな人による試聴・動画再生は行っていない。

## 採用結果

|区分|照合結果・今回の扱い|
|---|---|
|主人公選択2人|同じキリ／アサを確認。現行の高解像度 `assets/rpg/cast.png` の左右選択絵を維持。|
|会話23人|全IDに元WebPと現行PNG切り出しが対応。現行の会話配置・顔切り出しを維持。別エンコード・別切り出しなので画像バイト同一とは扱わない。|
|フィールド25人|元共通アトラスの25IDと現行25個別シートを照合。現行の4方向歩行・会話動作・着座とピクセル倍率を維持し、旧シートへ戻さない。|
|章扉6枚|1008×500 WebPを原バイトで追加。操作を遮らない到着札と手帳に表示し、全6枚を再閲覧できる。|
|葉書6枚|現行 `postcards.png` の6区画を維持。元WebPは別構図であるため一括置換しない。|
|結末A|現行 `ending-a-farewell.png` の「列車窓越しにチヨが手を上げる」絵を維持。元Aの窓辺絵へ戻さない。|
|結末B/C|元の専用WebP2枚を追加し、それぞれの終幕に表示。既存Bの案内図・Cの引き出し演出とは用途を分けている。|
|追加室内6種類|原WebP6枚を追加。15室内mapを実装し、NPCと鑑定机を室内へ移設。屋外の現地観察は維持。|
|音楽26曲＋効果音6音|現public、統合元実ファイル、統合元のrelease-audio-auditのSHAが全32点一致。再コピー／再取得／生成なし。|
|OP4本|2主人公×縦横すべて現publicと元実ファイル、movie-source台帳のSHAが一致。主人公と画面向きに応じて選択し、PWA配布へ4本を収録。|
|POPフォント・OFL|ファイル名は異なるがフォント本体は同SHA。ライセンスも一致。現ファイルを維持。|

元の第2葉書はノノに相当するパン屋が口ひげのある男性として描かれており、25人見本のノノと外見が一致しない。新規生成なしという依頼に従い、元葉書を無条件に現採用へ差し替えず、既存の6枚を保持した。

## 25人の対応表

元の「選択」は `public/art/ui/<id>.webp`、「会話」は `public/art/portraits/<id>.webp`。現フィールドは全員 `public/assets/field-cast/<id>.png`。会話欄の括弧内は現行PNG上の `[x,y,w,h]`。個別SHAと元fieldフレームキーはJSONに記録した。

|ID|名前|元用途|現選択／会話素材と切り出し|現fieldフレーム数|
|---|---|---|---|---|
|kiri|キリ|選択|rpg/cast.png [0,0,768,1024]|17|
|asa|アサ|選択|rpg/cast.png [768,0,768,1024]|17|
|chiyo|チヨ|会話|cast/chapter-01.png [121,83,280,300]|18|
|haru|ハル|会話|cast/chapter-01.png [612,0,280,300]|1|
|courier|配達員|会話|cast/chapter-01.png [1101,0,280,300]|1|
|fumi|フミ|会話|cast/chapter-02.png [151,21,280,300]|1|
|yoshi|ヨシ|会話|cast/chapter-02.png [637,0,280,300]|1|
|nono|ノノ|会話|cast/chapter-02.png [1085,69,280,300]|1|
|kana|カナ|会話|cast/chapter-03.png [150,0,280,300]|1|
|sei|セイ|会話|cast/chapter-03.png [626,0,280,300]|1|
|nao|ナオ|会話|cast/chapter-03.png [1144,0,280,300]|1|
|en|エン|会話|cast/chapter-04.png [151,1,280,300]|1|
|maki|マキ|会話|cast/chapter-04.png [643,0,280,300]|1|
|rii|リイ|会話|cast/chapter-04.png [1128,31,280,300]|1|
|towa|トワ|会話|cast/chapter-05.png [179,0,280,300]|1|
|yui|ユイ|会話|cast/chapter-05.png [626,155,280,300]|1|
|hoto|ホト|会話|cast/chapter-05.png [1039,15,280,300]|1|
|fuku|フク|会話|cast/chapter-06.png [159,67,280,300]|1|
|michi|ミチ|会話|cast/chapter-06.png [631,0,280,300]|1|
|mine|ミネ|会話|cast/chapter-06.png [1141,45,280,300]|1|
|eda|エダ|会話|cast/ambient.png [89,208,157,183]|5|
|burt|バート|会話|cast/ambient.png [291,156,270,300]|5|
|nell|ネル|会話|cast/ambient.png [691,0,270,300]|21|
|colin|コリン|会話|cast/ambient.png [1126,0,270,300]|21|
|may|メイ|会話|cast/ambient.png [1447,58,270,300]|21|

人物の章配役は、1:チヨ/ハル/配達員、2:フミ/ヨシ/ノノ、3:カナ/セイ/ナオ、4:エン/マキ/リイ、5:トワ/ユイ/ホト、6:フク/ミチ/ミネ。街の5人はエダ/バート（着座）、ネル/コリン/メイ（巡回）。見本の25人と現行IDの欠落はなかった。

## 未コミット肖像画補正の確認

`public/assets/village/atlas.js` の手元差分は、ambient.pngを使うエダ・バート・ネル・コリン・メイの `portrait.imageWidth=1754`、`imageHeight=897` を補う10行。PNGのIHDR実寸と一致し、既定1536×1024で別倍率になっていた表示を正す変更である。既存の切り出し矩形・人物ID・ファイルは変えていない。この差分と未追跡 `tests/village-portraits.test.js` は削除せず保持した。

`node --test tests/village-portraits.test.js` は1件成功。全23人の実画像寸法と切り出し範囲、街5人のambient.png参照を検査する。

## 追加素材14点

|元ファイル|現行への追加先|自然寸法|bytes|
|---|---|---|---|
|public/art/chapters/chapter-01.webp|public/assets/village/chapter-art/chapter-01.webp|1008×500|231582|
|public/art/chapters/chapter-02.webp|public/assets/village/chapter-art/chapter-02.webp|1008×500|260146|
|public/art/chapters/chapter-03.webp|public/assets/village/chapter-art/chapter-03.webp|1008×500|240956|
|public/art/chapters/chapter-04.webp|public/assets/village/chapter-art/chapter-04.webp|1008×500|225836|
|public/art/chapters/chapter-05.webp|public/assets/village/chapter-art/chapter-05.webp|1008×500|274448|
|public/art/chapters/chapter-06.webp|public/assets/village/chapter-art/chapter-06.webp|1008×500|232094|
|public/art/ui/ending-B.webp|public/assets/village/ending-b-final.webp|724×724|242714|
|public/art/ui/ending-C.webp|public/assets/village/ending-c-final.webp|724×724|174138|
|public/art/maps/workshop.webp|public/assets/village/places/workshop.webp|766×339|88104|
|public/art/maps/bakery.webp|public/assets/village/places/bakery.webp|766×339|89544|
|public/art/maps/tailor.webp|public/assets/village/places/tailor.webp|766×340|89616|
|public/art/maps/harbor.webp|public/assets/village/places/harbor.webp|766×340|84632|
|public/art/maps/photo.webp|public/assets/village/places/photo.webp|766×339|83978|
|public/art/maps/railway.webp|public/assets/village/places/railway.webp|766×339|85088|

追加画像はすべて元SHAとコピー後SHAが一致する。既存画像への上書きや再圧縮はしていない。

## 章扉の表示対応

|章|駅名|追加src|元の説明|
|---|---|---|---|
|1|向かい窓駅|/assets/village/chapter-art/chapter-01.webp|向かい合う窓の間に小さな鈴が置かれた、夕暮れの待合室|
|2|雨どい通り駅|/assets/village/chapter-art/chapter-02.webp|雨が上がり、石橋の向こうのパン屋に灯りがともる通り|
|3|縫い目横丁駅|/assets/village/chapter-art/chapter-03.webp|仕立屋の窓から見える横丁。店先には糸巻きと祭りの飾り|
|4|潮待ち駅|/assets/village/chapter-art/chapter-04.webp|二つの灯りが水に映る、木舟をつないだ静かな港|
|5|写真坂駅|/assets/village/chapter-art/chapter-05.webp|石垣に囲まれた庭で、古い写真機が空いた椅子に向いている|
|6|朝支度駅|/assets/village/chapter-art/chapter-06.webp|鎧戸の開いた家並みの先で、夜が明ける始発のホーム|

第1章はOP後に操作を遮らない到着札、第2～6章は到着案内、全章は手帳で再閲覧という使い分け。metadataの実装は `public/chapter-art.js` を正本とする。4画面幅で全6枚の表示・自然寸法・説明文を検証した。

## 室内6種類と既存2種類の対応候補

|室内絵|sourceの人物割当|見えている家具・性質|
|---|---|---|
|workshop.webp|フミ、ヨシ、ホト|左扉、黄雨具/魚/縄の壁、右の作業台。ホトの時計修理にもsourceは共用している。|
|bakery.webp|ノノ|左扉、石窯、右のパン台。|
|tailor.webp|カナ、ナオ|左扉、服/生地/裁縫机が右側。|
|harbor.webp|エン、マキ|左扉、奥の港窓、荷箱、右の帳簿机。|
|photo.webp|リイ、トワ|左扉、背景布/椅子/写真機、右の現像台。|
|railway.webp|フク、ミチ|左扉、ベッド、時計、右の行先札/文机。|
|既存haru-home.png|セイ|既存の繕い部屋を共用。|
|既存courier-home.png|ユイ、ミネ|既存の仕分け室を共用。|

元6室内絵は766×339または766×340、約2.26:1。追加室内は世界の高さを680に設定し、背景の自然比率をほぼ維持する。実ブラウザーで各戸への歩行と会話を確認し、320/390/430幅および横844×390ではカメラが室内上下境界を越えないことも検証した。床・机・人物足元の確認記録は [MOBILE_CAST_QA.md](MOBILE_CAST_QA.md) にまとめた。

## 音声・動画36点のSHA照合

下表は統合元実ファイル、現在のpublic、統合元検証台帳がすべて一致したSHA。Suno26曲は採用URLとoriginalSha256の台帳値も現採用と一致した。originalSha256は元ダウンロード台帳値の比較であり、未同梱の元録音を新たに検証したという意味ではない。

|ファイル|一致SHA-256|
|---|---|
|public/audio/bgm/bridge.mp3|60798b9189f77d9c7f9e0e69adf7d9cc4baabd6314236789676a49eeacfb0426|
|public/audio/bgm/district-1.mp3|865dad624667f76b96e91dc4e1ef62f51dc71eec1c16b38f5599c3eb9c629d2a|
|public/audio/bgm/district-2.mp3|46c11c48a3c410736d5ae1613c54a09b96347336c0eb48466cb30e52c4346fb2|
|public/audio/bgm/district-3.mp3|0cd8a97e535ff003335f3687ff7d38416827dc064358b7b3bf406f9f31cca332|
|public/audio/bgm/district-4.mp3|98b95c390bed1aa2ea250449080ab5eceda06245d5866da45d3f3ac3d7dc176c|
|public/audio/bgm/district-5.mp3|8dca208b32d230200f5ad2fdd80fd506af9dbd52c9aad07e0f0b01518a129d0d|
|public/audio/bgm/district-6.mp3|ab5dc2296654a370220e8329319a7c87f9f71da95c5b4eac01416a61a34f6445|
|public/audio/bgm/ending-A.mp3|c147f2084aa7886a5d7dc053c07480da03780099c572682b3daa00c4fdb30c5f|
|public/audio/bgm/ending-B.mp3|27bb3c23f5c8c5c3f638c07f4115ff3a125a49763af3f51366402a9b2507fda3|
|public/audio/bgm/ending-C.mp3|731200afe7ae4c846384375c0cff57c9226d81276b33f30c0691b3c8dc887ec6|
|public/audio/bgm/finale.mp3|51e0eabd5431a5c28e4e14006c0ce688cecbae57082af8d3b17f293a34442b8a|
|public/audio/bgm/hall.mp3|fe4ce1bfe326d508f21c9062c3739e60d7ee39fd0531db8184afe18a067cfd53|
|public/audio/bgm/home-bakery.mp3|d666f9c9026abeb06e4b5412dbe3917d97087a4a881bf682577cc73d681e6abb|
|public/audio/bgm/home-courier.mp3|49860a6b897926a55c55c4b278c683f6ce527e539898be3ffa899db7a028a5ed|
|public/audio/bgm/home-harbor.mp3|f92c7173eacdd82b85d1746063f19ab55bec2dfcf69b2d6788ad103cf874c11c|
|public/audio/bgm/home-photo.mp3|f3e36a0907f82f13fc40f960821e31ae9f36e0691a15e4e70f6cef989c0a0c3e|
|public/audio/bgm/home-railway.mp3|f8bb37a704104b151583f4628099fd4057361bfefd38eb4c7123576759c53d21|
|public/audio/bgm/home-tailor.mp3|ba8ddc2c445fdf9286e168d4e0379cb76ee05e364a890980fdccd143c5c335e8|
|public/audio/bgm/home-workshop.mp3|20749837e08ba2689a4c31f0d132fdb6b29dff5273cd16d0e01c3d36396271d1|
|public/audio/bgm/home.mp3|93ae811b1c20282eff3d5b9263ec0a81d8af23979804377e3ed637edcdc7f993|
|public/audio/bgm/old-stop.mp3|33ac0a3f837779952f10b323ce6f5ef73ce551806756163ff4d701fe18612363|
|public/audio/bgm/opening.mp3|a1fefe527feccdc1c29a65dde28ed465885ac8f5d4500a9ce907cb043a93788b|
|public/audio/bgm/river.mp3|7118a726707e87e9c71e0e803dadad5a09c0f67a816597ac4a7612204675aa08|
|public/audio/bgm/station.mp3|c744ea5117a27b56f26a5ffbfa439550752e4242183e6f99704d3ba2fc11dec7|
|public/audio/bgm/title.mp3|bfca5ac6d0a32ea15a180377f3cd6169b0e43b52242d3351d27046e4622bbf72|
|public/audio/bgm/train.mp3|6a96c9171f6892a1aa0c7c4cc224ba7f96ecd651fe08dcabc2b300825d5b9c3f|
|public/audio/se/bell.mp3|bbc7947f934276d2b76a9e13a947b8e39957ad7b0b3daa81ec519e8b26d5878b|
|public/audio/se/door.mp3|bbf77f44caf329fd03687050f8a432fbf98e79b2195b788c832b845b854c3043|
|public/audio/se/hint.mp3|65263935572acad667eda535efae72d1c1d3157185be5aab12b67439f046741a|
|public/audio/se/paper.mp3|9c919a7ffbeda4cad6cbd2c445506335a2a90d18e39e96b1a9df5d40c1430650|
|public/audio/se/stamp.mp3|bf5507016f304cbc680fec2c6ffb5b345c6f12efaeb2edcc71f9ef6f9a375e10|
|public/audio/se/train.mp3|c5074c49a2c60da7cd1790a8cc711cb87455095875f67c07cca737050969f9c6|
|public/media/opening-asa-portrait.mp4|0d6b804bcd14790959363de9478a776c58a82c099212acf1f37f035e73e8e905|
|public/media/opening-asa.mp4|3adc95ecf500ddb281db6a297e8b1aca519b9c38bef3a3781492485ca3f5056f|
|public/media/opening-kiri-portrait.mp4|fcd08b5e0b5aa5aaf032b410530ff9018e5aba2288c0e278f7e33bae77e18f1b|
|public/media/opening-kiri.mp4|9e3b36a164b76802868ffea8bb14963859ea7ac1db6a6a211e3735a534eb5436|

## フォントとライセンス

|元→現|bytes|一致SHA-256|
|---|---|---|
|public/fonts/mochiy.ttf → public/fonts/MochiyPopOne-Regular.ttf|5163948|9e009430e1316c271a5f34759c6b65fc343c4e806f193042528887e7235a92c6|
|public/fonts/OFL.txt → public/fonts/OFL.txt|4387|76be26178f13ef82866cf6a5c54272191bb583c203ad7035021c7681c9043558|

## 検証の範囲

今回行ったのは83画像のデコード/寸法取得、25人のID・画像・crop照合、36音声/動画とフォント2点のSHA照合、14追加画像のコピー後SHA照合、肖像画寸法テスト1件。全6章・室内移動・新しい到着札/手帳表示・公開先再生の動作確認は統合後の別試験に委ねる。
