'use strict';
// Consumable items (grenades / heals / utilities) and active skills.
(function () {
  // ---------- items ----------
  // [id, cat, name, icon, rarity, price, desc, data]
  const IT = [
    // grenades (G to throw, T to cycle)
    ['g_frag', 'grenade', '手榴弾', '💣', 'common', 90, '爆発する（半径5m・120ダメージ）。', { dmg: 120, r: 5, fuse: 1.6 }],
    ['g_fire', 'grenade', '焼夷弾', '🔥', 'uncommon', 130, '爆発して着弾点を6秒間炎上させる（半径4.5m・60ダメージ・炎は毎秒26ダメージ）。', { dmg: 60, r: 4.5, fuse: 1.2, zone: 'fire', dur: 6 }],
    ['g_cryo', 'grenade', '冷凍弾', '❄️', 'uncommon', 130, '敵を凍結させる（半径5m・50ダメージ）。', { dmg: 50, r: 5, fuse: 1.4 }],
    ['g_shock', 'grenade', '電撃弾', '⚡', 'uncommon', 130, '爆発後、範囲内の敵へ雷撃が連鎖する（半径5m・80ダメージ）。', { dmg: 80, r: 5, fuse: 1.4, shieldMul: 2.5 }],
    ['g_toxic', 'grenade', '毒ガス弾', '☠️', 'uncommon', 120, '8秒間残る毒ガスを発生させる（半径5m・20ダメージ・毒ガスは毎秒16ダメージ）。', { dmg: 20, r: 5, fuse: 1.2, zone: 'poison', dur: 8 }],
    ['g_sticky', 'grenade', '吸着爆弾', '🧲', 'uncommon', 150, '敵や壁に貼り付いて爆発する（半径3.8m・230ダメージ）。', { dmg: 230, r: 3.8, fuse: 1.4, sticky: true }],
    ['g_water', 'grenade', '水風船', '💧', 'common', 90, '割れて敵を水浸しにして水属性を付与する（半径3.75m・40ダメージ）。', { dmg: 40, r: 3.75, fuse: 1.2, color: 0x3f9dff }],
    ['g_flash', 'grenade', '閃光弾', '✨', 'common', 80, '敵を2.5秒間スタンさせる（半径10m・ダメージなし）。', { dmg: 5, r: 10, fuse: 1.0, stun: 2.5 }],
    ['g_hole', 'grenade', '重力弾', '🕳️', 'epic', 320, '半径8mの敵を3秒間引き寄せてから爆発する（260ダメージ）。', { dmg: 260, r: 8, fuse: 1.0, blackhole: 3 }],
    ['g_nail', 'grenade', '榴散弾', '⛰️', 'uncommon', 140, '炸裂して石礫を撒き散らす地属性の爆弾（半径3.75m・110ダメージ）。', { dmg: 110, r: 3.75, fuse: 1.4 }],
    ['g_shatter', 'grenade', 'シールドブレイカー', '💠', 'epic', 280, '半径7mに60ダメージ。シールドへのダメージ+1900%。', { dmg: 60, r: 7, fuse: 1.2, shieldMul: 20, emp: true }],
    ['g_dyna', 'grenade', 'ダイナマイト', '🧨', 'rare', 230, '長い導火線の後、大爆発する（半径7.5m・420ダメージ）。', { dmg: 420, r: 7.5, fuse: 2.6 }],
    // (smoke: no blast - a cloud that spreads out to r in about a second and lasts dur s; foes in it lose you, and so do those that look
    // for you while you are in it: combat.js updateZones; its look vfx.js VX.smokeCloud. Its r is its own: not widened as a blast's is below)
    ['g_smoke', 'grenade', '発煙弾', '🌫️', 'rare', 180, '6秒間残る煙幕を張る（半径5m・ダメージなし）。煙の中では敵がこちらを見失う。', { dmg: 0, r: 5, fuse: 1.0, zone: 'smoke', dur: 6 }],
    // (impact: it breaks on what it meets first. bane: the seconds its mark lasts - combat.js C.BANE. Left out of the grenades' blast
    // and shield rules below: it is no blast and does no damage)
    ['g_bane', 'grenade', '強酸瓶', '🥀', 'legendary', 340, '割れて強酸を撒き散らす（半径6m・ダメージなし）。浴びた敵は20秒間被ダメージ+40%。ボスにも有効。', { dmg: 0, r: 6, fuse: 3, impact: true, bane: 20 }],
    // the body's own (the healing ones are gone: the flask, js/flask.js, is the one way to mend in a run)
    ['h_troll', 'heal', 'トロールの心臓', '🫀', 'legendary', 600, '最大HP+15（永続）。', { maxHp: 15 }],
    ['h_fairy', 'heal', '妖精の小瓶', '🧚', 'mythic', 7500, '所持していれば戦闘不能時に自動で使用してHP全回復で復活する。', { revive: true }],
    ['h_water', 'util', '聖水', '⚗️', 'rare', 180, '状態異常を解除する。さらに90秒間、状態異常の持続時間-70%・炎上と毒の被ダメージ-50%。', { cleanse: true, resist: 90 }],
    // the slow draughts (js/flask.js G.Brew): in the bag, drunk with the flask's key. frac of max HP over dur s; extra only while it heals
    ['h_brew', 'heal', '薬酒', '🍷', 'rare', 180, '最大HPの30%を30秒かけて回復する。', { brew: true, frac: 0.3, dur: 30 }],
    ['h_snake', 'heal', '蛇酒', '🐍', 'epic', 280, '最大HPの30%を30秒かけて回復する。回復中は移動速度+10%。', { brew: true, frac: 0.3, dur: 30, extra: { moveSpeed: 0.1 } }],
    ['h_dragon', 'heal', '竜血酒', '🐉', 'legendary', 340, '最大HPの50%を40秒かけて回復する。回復中は被ダメージ-15%。', { brew: true, frac: 0.5, dur: 40, extra: { armor: 0.15 } }],
    // utilities
    ['u_plate', 'util', 'アーマープレート', '🛡️', 'epic', 280, 'オーバーシールド+50。', { os: 50 }],
    ['u_invis', 'util', '透明薬', '👻', 'rare', 190, '8秒間透明になって敵に狙われなくなる。同じ場所から撃ち続けると見つかる。', { invis: 8 }],
    // (rekindle: every skill's and the ultimate's cooldown to 0 - abilities.js; not drunk while none of them is cooling down)
    ['u_spirit', 'util', '火酒', '🍶', 'legendary', 360, '喉を焼く古い酒。全てのスキルとアルティメットのクールタイムを0にする。', { rekindle: true }],
    // the gun oil: a bag tool as the repair kit is, dropped on a weapon (durability.js DU.useKit, js/invui.js)
    ['u_gunoil', 'util', 'ガンオイル', '🧴', 'rare', 180, 'インベントリで武器にドラッグ＆ドロップすると耐久+20%。', { arm: 0.2 }],
    // repair kit: not a pocket item - it is dragged onto an armour piece or a weapon on the inventory screen (see js/invui.js)
    // the chisel: a bag tool as the repair kit is, dropped on a weapon - one rarity up (chisel.js)
    // the armourer's box: the repair kit's better - the whole durability, and one re-roll of that piece for nothing (invui.js boxOn)
    ['u_chisel', 'util', '金剛砥石', '⚒️', 'mythic', 3200, 'インベントリで武器にドラッグ＆ドロップするとレアリティが1段階上がる（レジェンダリーまで）。', { chisel: true }],
    ['u_repair', 'util', 'リペアキット', '🛠️', 'epic', 380, 'インベントリで防具か武器にドラッグ＆ドロップする。防具は耐久+150、武器は耐久+30%。', { repair: 150, arm: 0.3 }],
    ['u_toolbox', 'util', '甲冑師の工具箱', '🧰', 'legendary', 900, 'インベントリで防具にドラッグ＆ドロップすると耐久が全回復し、好きな能力を1つ指定して1回リロールできる。防具工房や店のリロールでも使える。', { repair: 'all', reroll: true }],
  ];
  G.ITEMS = IT.map(([id, cat, name, icon, rarity, price, desc, data]) => ({ id, cat, name, icon, rarity, price, desc, data, kind: 'item' }));
  G.ITEM_BY_ID = Object.fromEntries(G.ITEMS.map((i) => [i.id, i]));
  // consumables that were retired (the kit was cut down to what gets used; 2026-11: the grenades 21 -> 12, アーマープレート took in 魔力電池;
  // 2026-12: 鍛冶神の槌, weapons are not forged any more): a held one is turned into coins when a saved run loads (inventory.js IV.load)
  G.RETIRED_ITEMS = {'u_hammer': 1200, 'u_iron': 130, 'g_frag2': 150, 'g_emp': 170, 'g_cluster': 210, 'g_holy': 120, 'g_molotov': 90, 'g_mine': 170, 'g_thermite': 200, 'g_decoy': 160, 'h_blood': 110, 'u_battery': 190, 'u_oil_fire': 60, 'u_oil_water': 60, 'u_oil_ice': 60, 'u_oil_volt': 60, 'h_herb': 45, 'u_adren': 120, 'u_rage': 130, 'u_focus': 170, 'u_infinite': 170, 'u_sand': 230, 'u_turret': 210, 'u_doll': 120, 'u_wind': 110, 'u_lucky': 180, 'u_map': 150, 'u_feather': 60, 'u_ward': 210, 'u_ammo': 40, 'u_berserk': 260, 'u_lantern': 280, 'u_whet': 70,
    // 2026-12: the healing consumables, put by for the flask (js/flask.js)
    'h_bandage': 60, 'h_medkit': 120, 'h_elixir': 380, 'h_regen': 110, 'h_apple': 320, 'h_ambrosia': 900};
  G.ITEM_CAT = { grenade: { name: '投擲物', icon: '💣' }, heal: { name: '回復', icon: '❤️' }, util: { name: '補助', icon: '🧰' } };
  // key 5 is the one consumable pocket: any item except grenades goes into it (G = grenades only). Hold the key for a selection wheel.
  // (key 4 is the flask's: js/flask.js)
  // the fairy bottle (a free revive) is far too strong to be common: whenever a drop / shop roll lands on it, it only stays with this chance
  G.FAIRY_KEEP = 0.01;
  // (a shop's mythic roll has nothing else to turn to: there it stays with this chance - about 3% of a shelf's rolls at the deepest - and else the
  // roll is made again among the lower rarities, never for the whetstone: game.js pickItem)
  G.FAIRY_SHOP = 0.3;
  // the mythic consumables are two: of the mythic rolls among them the whetstone has this share, the fairy bottle the rest. (Until 2026-12 the
  // whetstone was legendary. A mythic roll is as common as a legendary one or commoner past depth 45, so an even split - or what is thinned
  // of the bottle falling to it - would have made it easier to find than it had been.)
  G.CHISEL_SHARE = 0.15;
  G.mythPool = (list, x) => { const a = list.filter((o) => o.data && o.data.chisel), b = list.filter((o) => !a.includes(o)); return a.length && (!b.length || x < G.CHISEL_SHARE) ? a : b; };
  G.thinFairy = (pick) => { let it = pick(); for (let i = 0; i < 6 && it && it.id === 'h_fairy' && Math.random() > G.FAIRY_KEEP; i++) it = pick(); return it; };
  G.ITEM_SLOTS = [
    { id: 'c1', key: '5', name: '消耗品', icon: '🧪' },
  ];
  const GUARD = ['u_plate', 'u_invis', 'h_water'];
  const TOOL = [];
  // grenades: a much bigger blast and far more damage to enemy shields (the descriptions follow the numbers)
  G.GRENADE_RADIUS_MUL = 1.6; G.GRENADE_SHIELD_MUL = 3;
  G.GRENADE_SELF = 0.05; // what your own grenade (and a teammate's) does to you inside its blast: 5% of its damage (combat.js, coop/fxsync.js)
  for (const it of G.ITEMS) {
    if (it.cat !== 'grenade' || !it.data || it.data.bane || it.data.zone === 'smoke') continue;
    const d = it.data;
    if (d.r) { d.r = Math.round(d.r * G.GRENADE_RADIUS_MUL * 10) / 10; it.desc = it.desc.replace(/半径(\d+(?:\.\d+)?)m/g, () => `半径${d.r}m`); }
    d.shieldMul = (d.shieldMul || 1) * G.GRENADE_SHIELD_MUL;
    it.desc = it.desc.replace(/シールドへのダメージ\+\d+%/, () => `シールドへのダメージ+${Math.round((d.shieldMul - 1) * 100)}%`);
    if (!/シールド/.test(it.desc) && d.dmg > 0 && !d.zone && !d.stun && !d.decoy) it.desc += ` シールドへのダメージ+${Math.round((d.shieldMul - 1) * 100)}%。`;
  }
  for (const it of G.ITEMS) { it.sub = it.cat === 'grenade' ? 'g' : it.cat === 'heal' ? 'heal' : GUARD.includes(it.id) ? 'guard' : TOOL.includes(it.id) ? 'tool' : 'boost'; it.slot = it.cat === 'grenade' ? 'g' : 'c'; }
  // the slow draughts: not of key 5's pocket but of key 4's (inventory.js IV.SPEC), drunk with the flask's key (js/flask.js G.Brew)
  for (const it of G.ITEMS) if (it.data && it.data.brew) it.slot = 'heal';
  // items that work just by being carried (e.g. the fairy bottle) take no key slot at all
  for (const it of G.ITEMS) if (it.data && it.data.revive) { it.passive = true; it.slot = 'passive'; }
  // the bag tools take no key slot either: they stay in the bag (1x2 cells, the gun oil's can one) and are used by dropping them on what
  // they work on (the repair kit and the armourer's box on an armour piece, the kit, the oil and the chisel on a weapon: js/invui.js)
  for (const it of G.ITEMS) if (it.data && (it.data.repair || it.data.chisel || it.data.arm)) { it.kit = true; it.slot = 'kit'; it.sub = 'tool'; if (it.id !== 'u_gunoil') it.size = [1, 2]; }
  G.passiveItems = (P) => Object.keys(P.inv).filter((id) => P.inv[id] > 0 && G.ITEM_BY_ID[id] && G.ITEM_BY_ID[id].passive);
  G.ITEM_CAP = 9;

  // ---------- skills ----------
  // [id, name, icon, rarity, price, cooldown, desc, params]
  const SK = [
    ['dash', 'ダッシュ', '💨', 'uncommon', 1700, 6, '移動方向へ瞬時に突進する。2回までチャージ可能。', { charges: 2, power: 26 }],
    ['dash2', '疾風迅雷', '🌪️', 'epic', 3900, 4.9, '3回までチャージ可能。突進中に触れた敵にダメージを与えて雷を付与する。', { charges: 3, power: 30, dmg: 60 }],
    ['blink', 'ブリンク', '✨', 'rare', 2800, 11, '視線の先へ最大12m瞬間移動する。', { range: 12 }],
    ['chrono', 'スローモーション', '⏳', 'legendary', 4600, 26, '6秒間、敵と投射物の時間を60%遅くする。', { dur: 6, slow: 0.4 }],
    ['shockwave', '衝撃波', '🌬️', 'rare', 3000, 10, '前方の敵にダメージとノックバック。シールドへのダメージ+500%。', { r: 11, dmg: 90, shieldMul: 6 }],
    ['emp', 'EMPバースト', '📡', 'rare', 3200, 16, '周囲12mのシールドを粉砕（シールドへのダメージ+1400%）。シールド持ちを2.5秒スタンさせる。', { r: 12, dmg: 40, shieldMul: 15 }],
    ['chain', '連鎖雷', '⚡', 'rare', 3400, 9, '照準先の敵に落雷。最大5体に連鎖する。2体目からはダメージ-20%。', { dmg: 140, n: 5 }],
    ['chain2', '雷雨', '🌩️', 'legendary', 5300, 7, '照準先の敵に落雷。最大10体に連鎖して全員に雷を付与する。2体目からはダメージ-20%。', { dmg: 220, n: 10 }],
    ['firestorm', '火災旋風', '🔥', 'rare', 3400, 14, '照準地点に7秒間燃え盛る炎の渦を発生させる。', { r: 6, dur: 7, dps: 45 }],
    ['frostnova', '寒波', '❄️', 'rare', 3000, 12, '周囲9mの敵を即座に凍結させてダメージを与える。足元に3秒間の冷気の場が残る。', { r: 9, dmg: 70 }],
    ['gravity', '重力場', '🕳️', 'epic', 4300, 18, '照準地点に敵を吸い込む重力場を4秒間生成して最後に圧壊させる。', { r: 10, dur: 4, dmg: 220 }],
    ['healaura', '癒しの泉', '💚', 'rare', 3200, 22, '8秒間、範囲内で毎秒HP3.6回復。自分は被ダメージ-16%。', { r: 5, dur: 8, hps: 3.6 }],
    ['drain', '生命吸収', '🩸', 'rare', 3600, 12, '周囲10mの敵全員からHPを吸い取って与ダメージの7.5%を回復。1回の回復は最大HPの5%まで。', { r: 10, dmg: 70 }],
    ['turret', 'タレット', '🏹', 'epic', 3900, 25, '20秒間、敵を自動で撃つ弩砲を設置する。', { dur: 20, dmg: 30 }],
    ['mines', '地雷散布', '⚙️', 'uncommon', 2100, 15, '前方に5つの地雷をばら撒く。', { n: 5, dmg: 140 }],
    ['meteor', '隕石落とし', '☄️', 'legendary', 4900, 22, '1.2秒後、照準地点に巨大な隕石が落下する。', { r: 9, dmg: 520 }],
    // ミシック (2026-11)
    ['sk_rift', '次元斬', '🌌', 'mythic', 9000, 24, '視線の先の空間を12m裂く。裂け目は6秒残り、触れた通常の敵と敵の投射物を消し去る。精鋭・強敵・ボスには毎秒300ダメージ。', { len: 12, dur: 6, dmg: 300 }],
    ['sk_shadow', '影分身', '👥', 'mythic', 9000, 30, '10秒間、自分の動きをまねる分身を2体出す。分身の攻撃は本体の50%。', { dur: 10, n: 2 }],
    ['sk_scale', '生贄', '🙏', 'mythic', 9000, 35, '8秒間、被ダメージを周囲12mの敵（最大3体）に肩代わりさせる。それぞれに被ダメージの300%のダメージ。', { dur: 8, r: 12 }],
    ['spear', '投槍', '🔱', 'uncommon', 2000, 6, '全てを貫く槍を投げる。シールドへのダメージ+200%。', { dmg: 200, shieldMul: 3 }],
    ['spikes', '針の山', '⛰️', 'rare', 3200, 10, '前方一直線に石の棘を突き出して敵を打ち上げる。', { len: 18, dmg: 130 }],
    ['berserk', '狂戦士', '😡', 'epic', 4100, 30, '8秒間、与ダメージ+50%・連射速度+30%。', { dur: 8 }],
    ['barrier', '石壁', '🛡️', 'uncommon', 2250, 20, '照準地点に投射物を防ぐ石壁を10秒間立てる。', { dur: 10 }],
    // (the 技師's own: js/engineer.js; own as the priest's, below)
    ['sk_build', '組み立て', '🔧', 'uncommon', 2000, 0, 'スクラップを使って銃座・電気柵・補給機・ジャンプ台・防壁・引き寄せ機のどれかを設置。長押しで選択。', {}],
    ['sk_sacrament', '神聖魔法', '📿', 'uncommon', 2000, 0, '信仰を使って治癒・祝福・アーマーブレイク・ホーリークロスのどれかを発動。長押しで選択。', { r: 15 }],
    // (サンバースト: js/priest.js. Its numbers are 160 a second and 400 at the end once SKILL_POW_MUL is on them)
    ['sk_sunburst', 'サンバースト', '☀️', 'epic', 4200, 25, '4秒かけて壁に沿って前へ25m進む光球が周囲5mの敵に毎秒188.2ダメージ。最後は爆発して470.6ダメージ。', { dps: 188.2, dmg: 470.6, r: 5, len: 25, dur: 4 }],
    ['decoy', 'デコイ', '🎭', 'uncommon', 2000, 20, '範囲内の敵を10秒間引きつける囮を生み出す。消滅時に爆発。', { dur: 10, dmg: 120, r: 15 }],
    ['sk_rapid', '連続射撃', '🎳', 'uncommon', 2000, 10, '速射カービンに持ち替え、6秒間で5発まで撃てる。腰だめ専用で拡散なし。ヘッドショットは2倍。再使用でキャンセル。', { dur: 6, dmg: 88.25, n: 5 }],
    ['cloak', '透明化', '👻', 'rare', 3400, 20, '6秒間透明になる。透明中の最初の一撃は必ず会心・会心ダメージ+50%。その一撃が当たると透明が解ける。', { dur: 6 }],
    ['overdrive', '弾幕', '🔫', 'epic', 4300, 25, '6秒間、撃つたび左右に追加の弾が1発ずつ出る（ダメージ各40%）。火炎放射器には無効。', { dur: 6 }],
    ['blades', '回転刃', '⚔️', 'epic', 3900, 16, '8秒間、周囲を6本の刃が回転して敵を切り刻む。', { dur: 8, dps: 70 }],
    ['leap', '雷落とし', '🦘', 'rare', 3200, 10, '前方へ大跳躍。着地時に雷撃の衝撃波を放つ。', { dmg: 120, r: 7 }],
    ['mark', '死刑宣告', '🎯', 'epic', 4000, 10, '照準先の敵に8秒間の刻印。刻印した敵の被ダメージ+40%。刻印中に倒すとクールタイムをリセット。', { dur: 8 }],
    ['toxic', '毒霧', '☁️', 'uncommon', 2100, 14, '照準地点に10秒間の猛毒の霧を発生させる。', { r: 7, dur: 10 }],
    ['ricostorm', '乱反射', '↪️', 'rare', 3000, 20, '10秒間、全ての弾が近くの敵へ跳弾する。爆発する弾・火炎放射器には無効。', { dur: 10 }],
    ['grasp', '亡者の手', '🖐️', 'rare', 3200, 16, '照準地点の敵を3.5秒間拘束して継続ダメージ。', { r: 8, dur: 3.5, dps: 40 }],
    ['holynova', '聖なる光', '🌅', 'epic', 4100, 18, '周囲11mの敵に光の爆発でダメージ。自分のHPを12回復。アンデッドへのダメージ+200%。', { r: 11, dmg: 150, heal: 12 }],
    ['summon', 'スケルトン召喚', '💀', 'legendary', 5300, 35, '3体のスケルトンを20秒間召喚して共に戦わせる。', { n: 3, dur: 20, dmg: 35 }],
    ['harvest', '魂の収穫', '⚰️', 'legendary', 4900, 25, '周囲16mのHP30%以下の通常の敵を即死させる。1体ごとにHP1.5回復。', { r: 16 }],
    ['magnet', '磁力弾', '🧲', 'uncommon', 2000, 12, '照準先に磁力弾を撃ち込む。周囲の敵を引き寄せてから爆発。巻き込んだ敵1体につきダメージ+10%（最大+100%）。', { r: 8, dmg: 320 }],   // (r: the pull's reach; the blast is 0.7 of it. What each foe in the blast adds: abilities.js A.MAG. Made the grenadier's first skill 2026-11-29: down from rare, r 7, 190, 12 s)
    ['haste', '加速装置', '🏃', 'uncommon', 1850, 18, '7秒間、移動速度+60%・ジャンプ力+30%。', { dur: 7 }],
    ['rewind', '巻き戻し', '⏪', 'legendary', 4600, 30, '3秒前の位置・HP・オーバーシールド・残弾に巻き戻る。巻き戻り中は無敵。', { t: 3 }],
    ['lunge', '血吸い', '🗡️', 'rare', 3400, 7, '照準先の敵へ一瞬で踏み込み斬撃。与ダメージの5%を回復。1回の回復は最大HPの5%まで。', { range: 16, dmg: 180 }],
    ['warcry', '雄叫び', '📯', 'rare', 3000, 25, '周囲14mの敵を3秒間恐怖させる。自分は8秒間、与ダメージ+25%。恐怖はボスには無効。', { r: 14 }],
    ['arrowrain', '矢の雨', '☔', 'epic', 4200, 20, '照準地点に5秒間矢の雨を降らせる。', { r: 7, dur: 5, dps: 60 }],
    ['quake', '地震', '🌋', 'epic', 4400, 18, '周囲20mの地上の敵にダメージと2秒のスタン。スタンはボスには無効。', { r: 20, dmg: 110 }],
    ['icespear', '氷槍', '🧊', 'uncommon', 2250, 8, '貫通する氷の槍を放って命中した敵を凍結させる。', { dmg: 150 }],
    ['waterbolt', '水弾', '💧', 'uncommon', 2250, 7, '水の弾を撃つ。当たると半径3mで弾け、ダメージを与えて水を付与する。', { dmg: 120, r: 3 }],
    ['whirlpool', '渦潮', '⛲', 'rare', 3200, 14, '照準地点に5秒間の渦を作る。範囲内の敵に水を付与して毎秒25ダメージ。中心へ弱く引き寄せる。', { r: 4.5, dur: 5, dmg: 25 }],
    ['fireball', '火球', '🌞', 'uncommon', 2400, 7, '爆発する火球を放って敵を炎上させる。', { dmg: 170, r: 4.5 }],
    ['thornarmor', '茨の鎧', '🌵', 'uncommon', 2100, 20, '8秒間、被ダメージ-28%・近接攻撃してきた敵へダメージを反射。', { dur: 8 }],
    ['groundpound', '地割れ', '👊', 'rare', 3100, 9, '地面を叩いて前方扇状に亀裂を走らせ、当たった敵を0.8秒スタン。スタンはボスには無効。パイルドライバーのクールタイム-2秒。', { dmg: 120, r: 12 }],
    ['anchorstorm', '鉄鎖', '⛓️', 'epic', 4200, 16, '周囲22mの敵最大6体へ鎖を撃ち込む。自分の元へ引き寄せて1.6秒スタン。ボスと強敵には無効。', { n: 6, r: 22 }],
    ['flight', '飛翔', '🪽', 'rare', 2800, 12, '真上へ大きく飛び上がる。3秒間、ジャンプ長押しで滑空できる。', { dur: 3 }],
    // the enemy's defence (防御ダウン: combat.js C.defDown)
    ['sk_pile', '鉄杭', '🔩', 'rare', 3000, 12, '視線の先へ杭を撃ち込む。当たった敵と周囲4mの敵に120ダメージ・防御ダウン35%（8秒）。', { dmg: 120, r: 4, down: 0.35, t: 8 }],
    ['sk_acid', '腐食の雨', '🌧️', 'epic', 3800, 20, '照準地点（半径6m）に8秒間酸の雨を降らせる。範囲内の敵に防御ダウン25%・毎秒15ダメージ。', { r: 6, dur: 8, dps: 15, down: 0.25 }],
    // the 剣士's and the 重装兵's own (abilities.js A.rushCut / A.shieldRush). w: the reach either side of the way run (the hit test's)
    ['sk_rushcut', '居合斬り', '🔪', 'uncommon', 2100, 13, '視線の先へ11m駆け抜け、通り道の敵を近接武器で斬る。この技で倒すとクールタイムをリセット。', { w: 1.2 }],
    ['sk_shieldrush', '盾突進', '🐏', 'uncommon', 2050, 12, '盾を構えて前へ8m突進。ぶつかった敵をノックバック・1.5秒スタン。突進中は正面からの被ダメージ-48%。ボスと強敵にはダメージだけ与えて止まる。', { dmg: 110, w: 1.2, t: 1.5 }],
    // set at several spots one after another (skillnew_a.js). len: the longest wire; n, how many cuts one lasts, how many spots
    ['sk_wire', 'ワイヤートラップ', '🪤', 'rare', 3200, 14, '2本の杭の間に最大10mのワイヤーを張る。触れた敵に129ダメージと2秒の足止め（精鋭は1秒）。足止めはボスと強敵には無効。12秒経つか6回切ると消える。', { len: 10, dur: 12, dmg: 129, n: 6 }],
    ['sk_mortar', '迫撃砲', '🧯', 'epic', 4200, 16, '最大3か所へ順に砲撃する。1秒後から0.4秒ごとに着弾。1発ごとに半径4mへ176ダメージ。', { n: 3, r: 4, dmg: 176 }],
    // (skillnew_b.js)
    ['sk_net', '投網', '🥅', 'uncommon', 2100, 12, '照準地点へ半径3mの網を投げて敵を2秒足止め。飛行中の敵は落下。ボスと強敵は足止めの代わりに動きが30%遅くなる。', { r: 3, dur: 2, dmg: 41 }],
    ['sk_rail', 'レールガン', '🪡', 'legendary', 5100, 14, '射程80mの鉄弾を放ち、一直線の敵を全て貫く。', { dmg: 224 }],
    // (空挺兵's: js/para.js. n: how many it looses, per: at most at one foe)
    ['sk_missile', '誘導ミサイル', '🚀', 'uncommon', 2000, 15, '長押しで円の中の敵を最大6体までロックオンし、離すと誘導ミサイルを6発撃つ。1体に2発まで。1発135.3ダメージ。', { n: 6, per: 2, range: 40, dmg: 135.3 }],
    // (二輪兵's: js/bike.js, which has its numbers)
    ['sk_ride', '騎乗', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:ride', '🏁') : '🏁'), 'uncommon', 2000, 0, '炎のバイクに乗る。もう一度押すと降りる。射撃で殴打。狙いながら射撃で18mの突進。しゃがみで横滑り、横滑り中の射撃で足払い。空中のしゃがみで落下攻撃。リロードキーで正面を防ぐ。乗車中は被ダメージ-25%。', {}],
  ];
  G.SKILLS = SK.map(([id, name, icon, rarity, price, cd, desc, p]) => ({ id, name, icon, rarity, price, cd, desc, p, kind: 'skill' }));
  // (own: a class's alone - no stand, shop or stone has it)
  G.SKILLS.find((s) => s.id === 'sk_sacrament').own = 'priest';
  G.SKILLS.find((s) => s.id === 'sk_build').own = 'engineer';
  G.SKILLS.find((s) => s.id === 'sk_ride').own = 'rider';
  // (what such a skill takes, as the cards say it)
  G.ownCost = (d) => (d && d.own === 'engineer' ? G.Engineer.COST : d && d.own === 'rider' ? G.Bike.COSTS : G.Priest.COST);
  G.SKILL_BY_ID = Object.fromEntries(G.SKILLS.map((s) => [s.id, s]));
})();
