# ABYSSAL DESCENT — 深淵降下

### [▶ ブラウザで遊ぶ（https://pokobi.github.io/abyssal-descent/）](https://pokobi.github.io/abyssal-descent/)

協力プレイ（テスト版）: 降下口の「フレンドの鐘」でフレンドコードまたは招待リンクを交換すると、フレンドの一覧から相手の降下口や冒険中のランに合流できます。開発中のテスト用です。

ブラウザで動作する3DのFPSローグライトです。インストールは不要で、ページを開くだけで遊べます。

> ほとんどのコーディングは生成AIです。

---

## ゲームの概要

- 深淵の入口から最奥まで、エリアを一つずつ下っていきます。クリアするたびに次の行き先を選べるため、戦闘・商人・宝物庫・イベントなどからルートを組み立てます。
- 区切りごとに、強力なボスが待ち構えています。
- 開始時にクラスを選びます。クラスごとに、最初の装備・スキル・アルティメット・固有効果が異なります。
- 銃・近接武器・スキル・防具・消耗品・投擲物、および「加護」（パッシブ強化）を集め、毎回異なるビルドで挑みます。
- 炎・水・氷・雷・風・地の属性があり、異なる属性を重ねると属性反応が起きます。
- マップ・敵・報酬は毎回ランダムに生成されます。

細かい数値や内容はアップデートで変わるため、ここには記載していません。ゲーム内の図鑑・ステータス画面・チュートリアルで確認してください。

## 動作環境

- 推奨：PCのブラウザ（Chrome / Edge の最新版）、キーボード＋マウス
- スマートフォンにも簡易対応しています（タッチ操作に自動で切り替わります）
- 動作が重いときは、設定の「画質」を「中」か「低」にしてください

## 基本操作（初期設定）

| 操作 | キー |
| --- | --- |
| 移動 | W A S D |
| 視点 / 撃つ / ADS（照準） | マウス / 左クリック / 右クリック |
| ジャンプ / スプリント / しゃがみ | Space / Shift / Ctrl |
| グラップル | F |
| リロード / 調べる・拾う | R / E |
| 武器の切り替え | 1 2 3、マウスホイール |
| アルティメット / スキル | Q / X Z V |
| 消耗品 / 投擲物 | 4 5 / G |
| ステータス / 持ち物 | Tab / B |
| ポーズ | Esc |

キー配置は設定画面から変更できます。

## セーブ

- 進行状況はブラウザに自動保存され、ページを閉じても途中から再開できます。
- 保存先はそのブラウザ内のみです。別のブラウザやシークレットモードとは共有されません。サイトデータを削除すると、セーブも消去されます。

## ローカルで動かす

ビルドは不要です。リポジトリのフォルダを静的ファイルサーバーで配信し、ブラウザで開きます（`index.html` を直接開くより、サーバー経由のほうが確実です）。

```bash
python -m http.server 8000
```

起動後、`http://localhost:8000/` を開きます。

## 技術メモ

- フレームワーク・ビルド工程を使わない JavaScript と、[Three.js](https://threejs.org/)（CDN から読み込み）
- テクスチャはプログラムで生成しています。効果音はプログラムでの合成と CC0 の録音素材、BGM は CC0 と CC BY の楽曲を使っています（出どころは `snd/SOURCES.md`、`snd/bgm/SOURCES_BGM.md`）
- 一人称の手の形は、WebXR Input Profiles の generic-hand（MIT License）を土台に作り直しています
- `js/` にゲーム本体、`css/` に画面のスタイル、`tests/` に開発用の確認スクリプトがあります

---

## Credits

Icons: [game-icons.net](https://game-icons.net/) — licensed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
The silhouettes were recoloured (gradient fill and outline) for this game. Icons used, by author:

- **Lorc** — aerodynamic-harpoon, anchor, angel-outfit, anvil-impact, arrow-flights, arrowhead, autogun, bandage-roll, barbed-arrow, barbed-spear, barbute, battle-axe, beetle-shell, big-wave, biohazard, black-hole-bolas, bolter-gun, bowie-knife, brain, breastplate, bright-explosion, broadsword, broken-heart, bubbling-flask, candle-light, cash, cat, clover, coffin, comet-spark, compass, crested-helmet, crossed-bones, crossed-chains, crossed-swords, crystal-ball, cut-diamond, cycle, dna1, drama-masks, drop, dust-cloud, eagle-emblem, egg-clutch, evil-moon, eyeball, fairy-wand, falling-leaf, feather, feathered-wing, fire-bomb, fire-bottle, firework-rocket, fist, fizzing-flask, flash-grenade, flat-hammer, flat-star, flying-flag, footprint, fountain, gears, ghost, glass-heart, grenade, halberd, hazard-sign, heart-bottle, heart-organ, hood, hourglass, hunting-horn, ice-bomb, ice-cube, imp, imp-laugh, juggler, key, lantern-flame, leather-boot, leather-vest, light-bulb, lightning-storm, linked-rings, locked-chest, magic-lamp, magnet, magnifying-glass, medal, meditation, minigun, mirror-mirror, mountains, mountaintop, mushroom, night-sky, open-book, owl, padlock, pill, plain-dagger, pointing, potion-ball, power-lightning, prayer, radar-dish, rainbow-star, raining, return-arrow, ringing-bell, robe, rocket, round-bottom-flask, run, satellite, scale-mail, scales, screaming, scroll-unfurled, scythe, shining-heart, shiny-apple, skull-crossed-bones, snail, snake, snowflake-2, spanner, spider-web, spiky-explosion, sprout, star-swirl, steeltoe-boots, stone-block, stopwatch, sunbeams, syringe, target-arrows, third-eye, thorny-vine, tombstone, tooth, tornado, treasure-map, trident, trophy, trousers, two-shadows, umbrella, unlit-bomb, virus, visored-helm, volcano, vortex, wheat, whirlwind, wind-slap, wine-glass, wolf-head
- **Delapouite** — amphora, angry-eyes, anticlockwise-rotation, backpack, banjo, bank, barrel, bat, bed, biceps, black-belt, book-cover, book-pile, boomerang, brass-knuckles, brick-wall, card-joker, castle, champagne-cork, chart, check-mark, checkered-flag, cherry, clapperboard, clockwise-rotation, closed-barbute, computer-fan, cricket, desert, door, drum, dynamite, elephant-head, elevator, enrage, expand, fairy, falling-star, fencer, first-aid-kit, flamethrower, flanged-mace, flashlight, fleur-de-lys, flower-star, fog, frozen-body, game-console, gauntlet, gloves, greek-temple, health-potion, heart-beats, herbs-bundle, histogram, hook, house, ice-skate, jester-hat, jewel-crown, jump-across, jumping-dog, katana, kneeling, knocked-out-stars, leg, leg-armor, log, metal-boot, missile-launcher, moai, mona-lisa, mp5, musical-notes, nose-side, ogre, oni, padlock-open, pagoda, pay-money, person, pin, plain-circle, plug, podium-second, podium-winner, prayer-beads, present, price-tag, progression, rabbit, raccoon-head, reload-gun-barrel, revolver, rhinoceros-horn, ribbon-medal, ring, robot-grab, rolling-dices, running-shoe, save-arrow, sawed-off-shotgun, screw, sewing-string, shinto-shrine, shopping-cart, sickle, silenced, smartphone, sparkles, speaker, stop-sign, stun-grenade, suitcase, sunrise, swallow, telescope, toolbox, trash-can, vampire-dracula, vibrating-smartphone, walk, warhammer, weight-lifting-up, wizard-face, zat-gun
- **Skoll** — ak47, brodie-helmet, bullseye, colt-m1911, famas, kevlar-vest, long-legged-spider, machine-gun, open-palm, siren, talk, winchester-rifle
- **Sbed** — ammo-box, cancel, death-skull, laser-gun, medical-pack, rifle, shield, shotgun, water-drop
- **Caro Asercion** — mason-jar, ricochet, slot-machine
- **Carl Olsen** — crossbow, flame
- **DarkZaitzev** — hooded-figure, ninja-head
- **John Redman** — rock, scissors
- **Willdabeast** — chain-mail, round-shield
- **Badges** — crosshair
- **Cathelineau** — earth-worm
- **Faithtoken** — dragon-head
- **Guard13007** — soda-can
- **Irongamer** — armored-pants
- **John Colburn** — pistol-gun
- **Lucas** — cloak
- **Priorblue** — battery-75
- **Seregacthtuf** — sake-bottle
- **Various artists** — infinity
- **Zeromancer** — heart-plus

The attachment icons (optics, muzzles, barrels, magazines, grips, stocks, rounds, triggers) and some gun icons
(sniper / marksman rifles, shotgun, LMG, rocket & grenade launchers, railgun, tesla gun, nail gun, harpoon gun) are original
drawings made for this game; their small corner badges reuse the game-icons.net silhouettes listed above.

Music by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0 License (http://creativecommons.org/licenses/by/4.0/):

- "Ossuary 4 - Animate" Kevin MacLeod (incompetech.com)
- "Ossuary 5 - Rest" Kevin MacLeod (incompetech.com)
- "Black Vortex" Kevin MacLeod (incompetech.com)
- "Industrial Cinematic" Kevin MacLeod (incompetech.com)
- "Lightless Dawn" Kevin MacLeod (incompetech.com)

Other music (CC0): yd, Tsorthan Grove, SubspaceAudio, vitalezzz, HaelDB, congusbongus, Paul Wortmann, cinameng and Ruskerdax, via [OpenGameArt.org](https://opengameart.org/). The tracks were trimmed and levelled for this game; sources are listed in `snd/bgm/SOURCES_BGM.md`.

Hand model: the first-person hands are built from the generic hand of [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) (`packages/assets/profiles/generic-hand`), MIT License, Copyright (c) 2019 Amazon. The mesh was reshaped into a glove for this game; the full notice is at the head of `js/handdata.js`.
