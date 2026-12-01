'use strict';
// Consumable items (grenades / heals / utilities) and active skills.
(function () {
  // ---------- items ----------
  // [id, cat, name, icon, rarity, price, desc, data]
  const IT = [
    // grenades (G to throw, T to cycle)
    ['g_frag', 'grenade', 'フラググレネード', '💣', 'common', 90, '爆発する（半径5m・120ダメージ）。', { dmg: 120, r: 5, fuse: 1.6 }],
    ['g_fire', 'grenade', 'ファイアグレネード', '🔥', 'uncommon', 130, '爆発し、着弾地点を6秒間燃やす（半径4.5m・60ダメージ、炎は毎秒26ダメージ）。', { dmg: 60, r: 4.5, fuse: 1.2, zone: 'fire', dur: 6 }],
    ['g_cryo', 'grenade', 'クライオグレネード', '❄️', 'uncommon', 130, '敵をフリーズさせる（半径5m・50ダメージ）。', { dmg: 50, r: 5, fuse: 1.4, elem: 'frost', stacks: 6 }],
    ['g_shock', 'grenade', 'ショックグレネード', '⚡', 'uncommon', 130, '爆発後、範囲内の敵へ雷撃が連鎖する（半径5m・80ダメージ）。', { dmg: 80, r: 5, fuse: 1.4, elem: 'shock', stacks: 3, shieldMul: 2.5 }],
    ['g_toxic', 'grenade', 'ポイズングレネード', '☠️', 'uncommon', 120, '8秒間残る毒ガスを発生させる（半径5m・20ダメージ、毒ガスは毎秒16ダメージ）。', { dmg: 20, r: 5, fuse: 1.2, zone: 'poison', dur: 8 }],
    ['g_sticky', 'grenade', 'スティッキーボム', '🧲', 'uncommon', 150, '敵や壁に貼り付いて爆発する（半径3.8m・230ダメージ）。', { dmg: 230, r: 3.8, fuse: 1.4, sticky: true }],
    ['g_water', 'grenade', 'アクアバルーン', '💧', 'common', 90, '割れて敵を水浸しにし、水属性を付ける（半径3.75m・40ダメージ）。', { dmg: 40, r: 3.75, fuse: 1.2, color: 0x3f9dff }],
    ['g_flash', 'grenade', 'フラッシュバン', '✨', 'common', 80, '敵を2.5秒間スタンさせる（半径10m・ダメージなし）。', { dmg: 5, r: 10, fuse: 1.0, stun: 2.5 }],
    ['g_hole', 'grenade', 'グラビトンボム', '🕳️', 'epic', 320, '半径8mの敵を3秒間吸い寄せ、最後に爆発する（260ダメージ）。', { dmg: 260, r: 8, fuse: 1.0, blackhole: 3 }],
    ['g_nail', 'grenade', 'グラベルボム', '⛰️', 'uncommon', 140, '炸裂して石礫を撒き散らす地属性の爆弾（半径3.75m・110ダメージ）。', { dmg: 110, r: 3.75, fuse: 1.4 }],
    ['g_shatter', 'grenade', 'シールドブレイクボム', '💠', 'epic', 280, 'シールドに×20のダメージ（半径7m・60ダメージ）。', { dmg: 60, r: 7, fuse: 1.2, shieldMul: 20, emp: true }],
    ['g_dyna', 'grenade', 'ダイナマイトバンドル', '🧨', 'rare', 230, '長い導火線の後、大爆発する（半径7.5m・420ダメージ）。', { dmg: 420, r: 7.5, fuse: 2.6 }],
    // heals (4-7 utility belt)
    ['h_bandage', 'heal', 'バンデージ', '🩹', 'common', 60, '2秒かけてHPを30回復。効果中に使うと時間が延びる。', { heal: 30, over: 2 }],
    ['h_medkit', 'heal', 'メディキット', '🧰', 'uncommon', 120, 'HPを70即時回復。', { heal: 70 }],
    ['h_elixir', 'heal', 'ライフエリクサー', '🧪', 'epic', 380, 'HPを全回復する。', { heal: 9999 }],
    ['h_regen', 'heal', 'リジェネポーション', '💉', 'uncommon', 110, '10秒間、毎秒HP9回復。効果中に飲むと時間が延びる。', { heal: 90, over: 10 }],
    ['h_troll', 'heal', 'トロールハート', '🫀', 'legendary', 320, '最大HP+15（永続）、HP40回復。', { heal: 40, maxHp: 15 }],
    ['h_apple', 'heal', 'ゴールデンアップル', '🍎', 'epic', 320, 'HP50回復＋オーバーシールド40。', { heal: 50, os: 40 }],
    ['h_fairy', 'heal', 'フェアリーボトル', '🧚', 'mythic', 7500, '死亡時にHP全快で復活する（持っていれば自動で使う）。', { revive: true }],
    ['h_ambrosia', 'heal', 'アンブロシア', '🍶', 'legendary', 900, 'HPを全回復する。さらに10秒間、受けたダメージの半分をすぐに回復する。', { heal: 9999, ambrosia: 10 }],
    ['h_water', 'heal', 'クレンジングウォーター', '⚗️', 'rare', 180, '状態異常を解除してHP10回復。さらに90秒間、状態異常の持続時間-70%・バーンとポイズンの被ダメ-50%。', { heal: 10, cleanse: true, resist: 90 }],
    // utilities
    ['u_plate', 'util', 'アーマープレート', '🛡️', 'epic', 280, 'オーバーシールド+50。', { os: 50 }],
    ['u_hammer', 'util', 'ゴッドフォージハンマー', '🔨', 'legendary', 1200, '鍛冶の神が振るったと伝わる槌。インベントリで武器へドラッグ＆ドロップして使う。対象の武器（銃か近接武器）の強化値+2（武器の上限まで）。', { forge: 2 }],
    ['u_iron', 'util', 'アイアンスキンポーション', '🪨', 'uncommon', 130, '10秒間、被ダメ-50%。', { temp: { armor: 0.5 }, dur: 10 }],
    ['u_invis', 'util', 'インビジブルポーション', '👻', 'rare', 190, '8秒間透明になり、敵に狙われなくなる（同じ場所から撃ち続けると見つかる）。', { invis: 8 }],
    // repair kit: not a pocket item - it is dragged onto an armour piece on the inventory screen (see js/invui.js)
    ['u_repair', 'util', 'マスターリペアキット', '🛠️', 'epic', 380, '名工が遺した携帯用の補修具。インベントリで防具へドラッグ＆ドロップして使う。対象の防具の耐久を+150修復する（最大値まで）。', { repair: 150 }],
  ];
  G.ITEMS = IT.map(([id, cat, name, icon, rarity, price, desc, data]) => ({ id, cat, name, icon, rarity, price, desc, data, kind: 'item' }));
  G.ITEM_BY_ID = Object.fromEntries(G.ITEMS.map((i) => [i.id, i]));
  // consumables that were retired (the kit was cut down to what gets used; 2026-11: the grenades 21 -> 12, アーマープレート took in 魔力電池): a held one is turned into coins when a saved run loads (inventory.js IV.load)
  G.RETIRED_ITEMS = {'g_frag2': 150, 'g_emp': 170, 'g_cluster': 210, 'g_holy': 120, 'g_molotov': 90, 'g_mine': 170, 'g_smoke': 70, 'g_thermite': 200, 'g_decoy': 160, 'h_blood': 110, 'u_battery': 190, 'u_oil_fire': 60, 'u_oil_water': 60, 'u_oil_ice': 60, 'u_oil_volt': 60, 'h_herb': 45, 'u_adren': 120, 'u_rage': 130, 'u_focus': 170, 'u_infinite': 170, 'u_sand': 230, 'u_turret': 210, 'u_doll': 120, 'u_wind': 110, 'u_lucky': 180, 'u_map': 150, 'u_feather': 60, 'u_ward': 210, 'u_ammo': 40, 'u_berserk': 260, 'u_lantern': 280, 'u_whet': 70};
  G.ITEM_CAT = { grenade: { name: 'グレネード', icon: '💣' }, heal: { name: '回復', icon: '❤️' }, util: { name: 'ユーティリティ', icon: '🧰' } };
  // fixed keys by category: 4 = heal, 5 = guard, 6 = boost, 7 = tools (G = grenades). Hold the key for a selection wheel.
  // keys 4 and 5 are two identical consumable pockets: any item except grenades goes into either (G = grenades only)
  // the fairy bottle (a free revive) is far too strong to be common: whenever a drop / shop roll lands on it, it only stays with this chance
  G.FAIRY_KEEP = 0.01;
  G.thinFairy = (pick) => { let it = pick(); for (let i = 0; i < 6 && it && it.id === 'h_fairy' && Math.random() > G.FAIRY_KEEP; i++) it = pick(); return it; };
  G.ITEM_SLOTS = [
    { id: 'c1', key: '4', name: '消耗品', icon: '🧪' },
    { id: 'c2', key: '5', name: '消耗品', icon: '🧪' },
  ];
  const GUARD = ['u_plate', 'u_iron', 'u_invis'];
  const TOOL = [];
  // grenades: a much bigger blast and far more damage to enemy shields (the descriptions follow the numbers)
  G.GRENADE_RADIUS_MUL = 1.6; G.GRENADE_SHIELD_MUL = 3;
  G.GRENADE_SELF = 0.05; // what your own grenade (and a teammate's) does to you inside its blast: 5% of its damage (combat.js, coop/fxsync.js)
  for (const it of G.ITEMS) {
    if (it.cat !== 'grenade' || !it.data) continue;
    const d = it.data;
    if (d.r) { d.r = Math.round(d.r * G.GRENADE_RADIUS_MUL * 10) / 10; it.desc = it.desc.replace(/半径(\d+(?:\.\d+)?)m/g, () => `半径${d.r}m`); }
    d.shieldMul = (d.shieldMul || 1) * G.GRENADE_SHIELD_MUL;
    it.desc = it.desc.replace(/×(\d+)/g, (m, n) => `×${n * G.GRENADE_SHIELD_MUL}`);
    if (!/シールド/.test(it.desc) && d.dmg > 0 && !d.zone && !d.stun && !d.decoy) it.desc += ` シールドへのダメージ×${d.shieldMul}。`;
  }
  for (const it of G.ITEMS) { it.sub = it.cat === 'grenade' ? 'g' : it.cat === 'heal' ? 'heal' : GUARD.includes(it.id) ? 'guard' : TOOL.includes(it.id) ? 'tool' : 'boost'; it.slot = it.cat === 'grenade' ? 'g' : 'c'; }
  // items that work just by being carried (e.g. the fairy bottle) take no key slot at all
  for (const it of G.ITEMS) if (it.data && it.data.revive) { it.passive = true; it.slot = 'passive'; }
  // the bag tools take no key slot either: they stay in the bag (1x2 cells) and are used by dropping them on what they work on
  // (the repair kit on an armour piece, the forge hammer on a weapon: js/invui.js)
  for (const it of G.ITEMS) if (it.data && (it.data.repair || it.data.forge)) { it.kit = true; it.slot = 'kit'; it.sub = 'tool'; it.size = [1, 2]; }
  G.passiveItems = (P) => Object.keys(P.inv).filter((id) => P.inv[id] > 0 && G.ITEM_BY_ID[id] && G.ITEM_BY_ID[id].passive);
  G.ITEM_CAP = 9;

  // ---------- skills ----------
  // [id, name, icon, rarity, price, cooldown, desc, params]
  const SK = [
    ['dash', 'ダッシュ', '💨', 'uncommon', 2200, 6, '移動方向へ瞬時に突進する。2回までチャージ可能。', { charges: 2, power: 26 }],
    ['dash2', 'サンダーゲイル', '🌪️', 'epic', 3900, 4.9, '3回チャージ。突進中に触れた敵へダメージ＋ショック。', { charges: 3, power: 30, dmg: 60 }],
    ['blink', 'ブリンク', '✨', 'rare', 2800, 11, '視線の先へ最大12m瞬間移動する。', { range: 12 }],
    ['chrono', 'タイムスロウ', '⏳', 'legendary', 4600, 26, '6秒間、敵と投射物の時間を60%遅くする。', { dur: 6, slow: 0.4 }],
    ['shockwave', 'ショックウェーブ', '🌬️', 'rare', 3000, 10, '前方の敵にダメージとノックバック。シールドに×6ダメージ。', { r: 11, dmg: 90, shieldMul: 6 }],
    ['emp', 'EMPバースト', '📡', 'rare', 3200, 16, '周囲12mのシールドを粉砕（×15）し、シールド持ちを3秒スタンさせる。', { r: 12, dmg: 40, shieldMul: 15 }],
    ['chain', 'チェインライトニング', '⚡', 'rare', 3400, 9, '照準先の敵に落雷し、最大5体に連鎖する。', { dmg: 140, n: 5 }],
    ['chain2', 'サンダージャッジメント', '🌩️', 'legendary', 5300, 7, '最大10体に連鎖し、全員にショックを付与。', { dmg: 220, n: 10 }],
    ['firestorm', 'ファイアストーム', '🔥', 'rare', 3400, 14, '照準地点に7秒間燃え盛る炎の渦を発生させる。', { r: 6, dur: 7, dps: 45 }],
    ['frostnova', 'フロストノヴァ', '❄️', 'rare', 3000, 12, '周囲9mの敵を即座にフリーズさせ、ダメージを与える。', { r: 9, dmg: 70 }],
    ['gravity', 'グラビティウェル', '🕳️', 'epic', 4300, 18, '照準地点に敵を吸い込む重力場を4秒間生成し、最後に圧壊させる。', { r: 10, dur: 4, dmg: 220 }],
    ['healaura', 'ヒーリングスプリング', '💚', 'rare', 3200, 22, '8秒間、範囲内で毎秒HP12回復＋被ダメ-20%。', { r: 5, dur: 8, hps: 12 }],
    ['drain', 'ライフドレイン', '🩸', 'rare', 3600, 12, '周囲10mの敵全員からHPを吸い取り、与えたダメージの50%を回復。', { r: 10, dmg: 70 }],
    ['turret', 'オートバリスタ', '🏹', 'epic', 3900, 25, '20秒間、敵を自動で撃つ弩砲を設置する。', { dur: 20, dmg: 30 }],
    ['mines', 'スキャッターマイン', '⚙️', 'uncommon', 2800, 15, '前方に5つの地雷をばら撒く。', { n: 5, dmg: 140 }],
    ['meteor', 'メテオフォール', '☄️', 'legendary', 4900, 22, '1.2秒後、照準地点に巨大な隕石が落下する。', { r: 9, dmg: 520 }],
    // ミシック (2026-11)
    ['sk_rift', 'ディメンションスラッシュ', '🌌', 'mythic', 9000, 24, '照準方向の空間を12m裂く。裂け目は6秒残り、触れた通常の敵を消し去り、敵の弾を消す（エリート・ボスには大ダメージ）。', { len: 12, dur: 6, dmg: 300 }],
    ['sk_shadow', 'シャドウクローン', '👥', 'mythic', 9000, 30, '10秒間、自分の動きをまねる分身を2体出す。分身は自分と一緒に撃ち、斬る（攻撃は本体の50%）。', { dur: 10, n: 2 }],
    ['sk_scale', 'スケールズインヴォーク', '🙏', 'mythic', 9000, 35, '8秒間、受けるダメージをすべて周囲12mの敵に肩代わりさせる。', { dur: 8, r: 12 }],
    ['spear', 'ジャベリン', '🔱', 'uncommon', 2600, 6, '全てを貫く槍を投げる。シールドに×3。', { dmg: 200, shieldMul: 3 }],
    ['spikes', 'アーススパイク', '⛰️', 'rare', 3200, 10, '前方一直線に石の棘を突き出し、敵を打ち上げる。', { len: 18, dmg: 130 }],
    ['berserk', 'バーサーク', '😡', 'epic', 4100, 30, '8秒間、与ダメ+50%・連射速度+30%・ライフスティール+5%。', { dur: 8 }],
    ['barrier', 'ストーンウォール', '🛡️', 'uncommon', 3000, 20, '前方に投射物を防ぐ石壁を10秒間生成する。', { dur: 10 }],
    ['decoy', 'ファントムデコイ', '🎭', 'uncommon', 2600, 20, '10秒間敵を引き付ける幻影を生み出す。消滅時に爆発。', { dur: 10, dmg: 120 }],
    ['cloak', 'クローク', '👻', 'rare', 3400, 20, '6秒間透明になる。透明中の最初の一撃は確定クリティカル（×2.5）。', { dur: 6 }],
    ['overdrive', 'バラージ', '🔫', 'epic', 4300, 25, '7秒間、弾薬無限・連射速度+60%。', { dur: 7 }],
    ['blades', 'ブレードワールウィンド', '⚔️', 'epic', 3900, 16, '8秒間、周囲を6本の刃が回転し敵を切り刻む。', { dur: 8, dps: 70 }],
    ['leap', 'サンダーリープ', '🦘', 'rare', 3200, 10, '前方へ大跳躍し、着地時に雷撃の衝撃波を放つ。', { dmg: 120, r: 7 }],
    ['mark', 'エクスキューションマーク', '🎯', 'epic', 4000, 10, '照準先の敵に刻印。受けるダメージ+40%。刻印中に倒すとクールタイムをリセット。', { dur: 8 }],
    ['toxic', 'ポイズンミスト', '☁️', 'uncommon', 2800, 14, '照準地点に10秒間の猛毒の霧を発生させる。', { r: 7, dur: 10 }],
    ['ricostorm', 'リコシェストーム', '↪️', 'rare', 3000, 20, '10秒間、全ての弾が近くの敵へ跳弾する。', { dur: 10 }],
    ['grasp', 'ダークハンド', '🖐️', 'rare', 3200, 16, '照準地点の敵を3.5秒間拘束し、継続ダメージ。', { r: 8, dur: 3.5, dps: 40 }],
    ['holynova', 'ホーリーライト', '🌅', 'epic', 4100, 18, '周囲11mに光の爆発。敵にダメージ、自分はHP40回復。アンデッドに3倍。', { r: 11, dmg: 150, heal: 40 }],
    ['summon', 'サモンスケルトン', '💀', 'legendary', 5300, 35, '3体のスケルトンソルジャーを20秒間召喚し、共に戦わせる。', { n: 3, dur: 20, dmg: 35 }],
    ['harvest', 'ソウルハーベスト', '⚰️', 'legendary', 4900, 25, '周囲16mのHP30%以下の通常敵を即死させ、1体毎にHP5回復。', { r: 16 }],
    ['magnet', 'マグネットボム', '🧲', 'uncommon', 2600, 14, '照準先にマグネットボムを撃ち込み、周囲の敵を引き寄せてから爆発。', { r: 6, dmg: 160 }],   // (r: the pull's reach; the blast is 0.7 of it. Made the grenadier's first skill 2026-11-29: down from rare, r 7, 190, 12 s)
    ['haste', 'アクセラレーター', '🏃', 'uncommon', 2400, 18, '7秒間、移動速度+60%、ジャンプ力+30%。', { dur: 7 }],
    ['rewind', 'タイムリワインド', '⏪', 'legendary', 4600, 30, '3秒前の位置とHPに巻き戻る。', { t: 3 }],
    ['lunge', 'ヴァンパイアブレード', '🗡️', 'rare', 3400, 7, '照準先の敵へ一瞬で踏み込み斬撃。与ダメの30%をライフスティールで回復。', { range: 16, dmg: 180 }],
    ['warcry', 'ウォークライ', '📯', 'rare', 3000, 25, '周囲の敵に3秒間フィアーを付け、自身は8秒間与ダメ+25%。', { r: 14 }],
    ['arrowrain', 'アローレイン', '☔', 'epic', 4200, 20, '照準地点に5秒間矢の雨を降らせる。', { r: 7, dur: 5, dps: 60 }],
    ['quake', 'アースクエイク', '🌋', 'epic', 4400, 18, '地上にいる周囲20mの全ての敵にダメージ＋2秒スタン。', { r: 20, dmg: 110 }],
    ['icespear', 'アイススピア', '🧊', 'uncommon', 3000, 8, '貫通する氷の槍を放ち、命中した敵をフリーズさせる。', { dmg: 150 }],
    ['waterbolt', 'アクアボルト', '💧', 'uncommon', 3000, 7, '水の弾を撃つ。当たると半径3mで弾け、ダメージと水属性を与える。', { dmg: 120, r: 3 }],
    ['whirlpool', 'ワールプール', '⛲', 'rare', 3200, 14, '照準地点に5秒間の渦を作る。範囲の敵に水属性を付け続け、ダメージを与え、中心へ弱く引き寄せる。', { r: 4.5, dur: 5, dmg: 25 }],
    ['fireball', 'ファイアボール', '🌞', 'uncommon', 3200, 7, '爆発する火球を放ち、敵にバーンを付ける。', { dmg: 170, r: 4.5 }],
    ['thornarmor', 'ソーンアーマー', '🌵', 'uncommon', 2800, 20, '8秒間、被ダメ-35%、近接攻撃してきた敵へ反射。', { dur: 8 }],
    ['groundpound', 'グラウンドパウンド', '👊', 'rare', 3100, 9, '地面を叩き、前方扇状に衝撃の亀裂を走らせる。パイルドライバーのクールタイムを2秒短縮。', { dmg: 120, r: 12 }],
    ['anchorstorm', 'アンカーストーム', '⛓️', 'epic', 4200, 16, '周囲の敵最大6体へ鎖を撃ち込み、自分の元へ引き寄せてスタンさせる。', { n: 6, r: 22 }],
    ['flight', 'フライト', '🪽', 'rare', 2800, 12, '真上へ大きく飛び上がり、3秒間滑空できる。', { dur: 3 }],
    // the enemy's defence (防御ダウン: combat.js C.defDown)
    ['sk_pile', 'アーマーブレイクスパイク', '🔩', 'rare', 3000, 12, '視線の先へ杭を撃ち込む。当たった敵と、周り4mの敵に120ダメージと防御ダウン35%（8秒）。', { dmg: 120, r: 4, down: 0.35, t: 8 }],
    ['sk_acid', 'アシッドレイン', '🌧️', 'epic', 3800, 20, '照準地点（半径6m）に8秒間、酸の雨を降らせる。中の敵に防御ダウン25%と毎秒15ダメージ。', { r: 6, dur: 8, dps: 15, down: 0.25 }],
    // the ソードマン's and the ヘビー's own (abilities.js A.rushCut / A.shieldRush). w: the reach either side of the way run (the hit test's)
    ['sk_rushcut', 'ラッシュカット', '🔪', 'uncommon', 2800, 13, '視線の先へ11m駆け抜け、通り道の敵を近接武器で斬る。この技で倒すとクールタイムが戻る。', { w: 1.2 }],
    ['sk_shieldrush', 'シールドラッシュ', '🐏', 'uncommon', 2700, 12, '盾を構えて前へ8m突進し、ぶつかった敵をノックバックし、1.5秒スタンさせる。突進中は正面からの被ダメ-60%。', { dmg: 110, w: 1.2, t: 1.5 }],
  ];
  G.SKILLS = SK.map(([id, name, icon, rarity, price, cd, desc, p]) => ({ id, name, icon, rarity, price, cd, desc, p, kind: 'skill' }));
  G.SKILL_BY_ID = Object.fromEntries(G.SKILLS.map((s) => [s.id, s]));
})();
