# 追加原画の制作記録

2026-12-08。imagegenスキルの標準組込み `image_gen` を使用。API/CLIは使用していません。

## 雨どい通り駅

保存先: `production/art/rain-street.png`。原案: `STORY.md` 第2駅、`rpg-redesign/EXPLORATION.md`。第1駅原画とは別の川岸・高い石橋・通行止めの低い木橋・パン屋・川番小屋を描いた新規背景です。生成後の絵に合わせて通行領域を実測し、背景そのものに書かれた目盛りは物証判定に使わず、正確な値はデータから重ねます。

最終生成プロンプト:

> Use case: stylized-concept. Asset type: finished 2.5D exploration RPG background, landscape 1536x1024. Generate an original Japanese old-town riverside train-station neighborhood at rainy predawn, no people or sprites or UI. Warm amber bakery window upper-left, small river keeper's wooden hut upper-right, deep indigo blue rain and sky. Rich hand-painted pixel-influenced 2.5D game scenery with precise readable paving and warm worn wood/brass, soft cinematic night lamps but sharp floors. Camera high oblique looking north, single fixed roomlike game map. A narrow vertical river runs down the CENTER from far top to bottom, x about 720-870 on 1536-wide image. Broad walkable cobblestone banks both sides. A HIGH stone bridge connects left bank and right bank at y about 500-620, spanning center river; wide flat clear walking surface with rails. A LOW wooden bridge crosses same river at y about 800-900, water near boards, wooden crossed barrier at left entrance unmistakably closed. An accessible water-level measuring post stands on right bank below keeper hut. Rain gutters on bakery; a bread delivery crate under bakery eaves. There must be continuous open walkable paving from lower-left arrival to bakery, north to highbridge, across to rightbank, and down to riverkeeper measuring post. Environment is distinctive riverside outdoors not station hall recolor. No Japanese text, letters, captions, numbers or labels baked into art; game adds exact labels. No characters. Keep important floor features big and readable, show entire environment without decorative border. Palette indigo #182636, paper #F1E5C8 and amber #D6A15A. The user needs genuinely usable raster game background.

実画像の高い橋は想定より奥（主な通路Y約340～405）に描かれています。実装時はプロンプトの座標ではなく画像に合わせます。低い橋の横断は禁止し、高い橋を歩いて渡る経路を検証します。

## 雨どい通り駅の住人

保存先: `production/art/rain-residents.png`。1536×1024 RGBA、透明背景。左からフミ、ヨシ、ノノ。取り違えを避けるため、依頼品の傘・折尺・配達帳は返却前のこの絵に持たせていません。クリップボードとパン籠は私物です。

最終生成プロンプト:

> Use case: stylized-concept. Asset type: single production-ready transparent PNG NPC sprite sheet for original Japanese 2.5D cozy mystery RPG. Landscape 1536x1024, exactly THREE full body figures in one row, separate nonoverlapping equal-width 512px panels, feet aligned baseline near y940, generous empty transparent margins. Crisp handcrafted pixel-influenced painted sprite style, warm amber highlights, dark indigo outlines, readable cloth pixels, around 3.5 heads tall, same aesthetic as atmospheric wooden railway station games. No environment, no floor, no text, no labels, no frame, genuinely transparent background. Left character FUMI bridge inspector: a middle-aged sturdy Japanese woman with dark hair tied under a muted blue rain hood, indigo raincoat, ochre scarf, brown rubber workboots; EMPTY hands, one open palm gesturing toward a bridge, upright practical stance. Center character YOSHI river level keeper: older slender Japanese man with grey hair and simple round spectacles, deep teal work vest over cream rolled-sleeve shirt, dark trousers and boots, holding a small clipboard as private equipment, other EMPTY hand indicating a measurement height. Right character NONO baker and bread deliverer: young adult Japanese woman with chestnut short braid under cream cloth kerchief, brick-red shirt, cream flour-dusted apron, sturdy shoes, a small bread basket as private equipment, other EMPTY hand outstretched in welcome. These are new original people, not duplicates of other station characters. Do not give Fumi an umbrella, Yoshi a folding ruler, or Nono a delivery ledger: those are missing quest items. Each has distinctive silhouette and height. Clean alpha, all feet and heads fully contained, no black background or white matte.

実画像ではフミの指先が512px境界を越えるので等分切り出しはしません。各人物の不透明範囲を実測してアトラスを作り、実画面の足元と身長を確認してから組み込みます。
