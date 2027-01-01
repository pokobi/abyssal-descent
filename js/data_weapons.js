'use strict';
// Weapon archetypes, named weapon variants and attachments.
(function () {
  // How fast you move with a thing in hand (player.js: the base speeds x this). The plain knife is 1.00, the top: nothing in hand by itself
  // goes past it (only parts, blessings and classes do). Every weapon sits in a weight tier and takes the tier's number.
  // guns: swift (SMG), hand (one-handed), long (light long guns), heavyLong, big (sniper, rail, rocket, LMG), huge (the minigun);
  // melee: light (knives, rapier, fists), normal (blades, spears), heavy (axes, scythes, round shields), vheavy (hammers, the tower shield)
  const MOVE = (G.MOVE_TIER = { swift: 0.95, hand: 0.9, long: 0.85, heavyLong: 0.8, big: 0.75, huge: 0.65, light: 1.0, normal: 0.97, heavy: 0.94, vheavy: 0.9 });
  const ARCH = {
    pistol: { cat: 'ハンドガン', icon: '🔫', dmg: 22, rpm: 400, mag: 14, reload: 1.25, auto: false, spread: 1.9, adsSpread: 0.3, recoil: 1.3, zoom: 1.25, range: 45, headMul: 2.0, adsTime: 0.13, moveMul: MOVE.hand, sound: 'pistol', reloadSeq: 'mag', price: 0 },
    revolver: { cat: 'リボルバー', icon: '🔫', dmg: 50.2, rpm: 150, mag: 6, reload: 2.1, auto: false, spread: 2.6, adsSpread: 0.22, recoil: 3.4, zoom: 1.35, range: 60, headMul: 2.3, adsTime: 0.16, moveMul: MOVE.hand, sound: 'revolver', reloadSeq: 'cyl', price: 100 },
    smg: { cat: 'サブマシンガン', icon: '🔫', dmg: 11.4, rpm: 870, mag: 32, reload: 1.7, auto: true, spread: 2.9, adsSpread: 1.0, recoil: 0.65, zoom: 1.3, range: 30, headMul: 1.75, adsTime: 0.14, moveMul: MOVE.swift, sound: 'smg', reloadSeq: 'mag', price: 200 },
    rifle: { cat: 'アサルトライフル', icon: '🎯', dmg: 17.3, rpm: 630, mag: 30, reload: 2.0, auto: true, spread: 3.0, adsSpread: 0.28, recoil: 1.0, zoom: 1.5, range: 70, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, sound: 'rifle', reloadSeq: 'mag', price: 400 },
    burst: { cat: 'バーストライフル', icon: '🎯', dmg: 19, rpm: 900, burst: 3, burstDelay: 0.3, mag: 30, reload: 2.0, auto: false, spread: 3.2, adsSpread: 0.22, recoil: 0.9, zoom: 1.6, range: 75, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, sound: 'rifle', reloadSeq: 'mag', price: 400 },
    dmr: { cat: 'マークスマンライフル', icon: '🎯', dmg: 41.3, rpm: 300, mag: 15, reload: 2.2, auto: false, spread: 6, adsSpread: 0.1, recoil: 2.4, zoom: 1.6, range: 110, headMul: 2.2, adsTime: 0.24, moveMul: MOVE.heavyLong, sound: 'dmr', reloadSeq: 'mag', price: 500 },
    sniper: { cat: 'スナイパーライフル', icon: '🔭', dmg: 133.7, rpm: 46, mag: 5, reload: 2.8, auto: false, spread: 11, adsSpread: 0.0, recoil: 6, zoom: 1.6, range: 220, headMul: 2.5, adsTime: 0.3, moveMul: MOVE.big, pierce: 1, sound: 'sniper', reloadSeq: 'bolt', price: 700 },
    shotgun: { cat: 'ショットガン', icon: '💥', dmg: 12.6, pellets: 9, rpm: 72, mag: 6, reload: 2.5, auto: false, spread: 6.5, adsSpread: 5.0, recoil: 5, zoom: 1.15, range: 22, headMul: 1.5, adsTime: 0.18, moveMul: MOVE.long, sound: 'shotgun', reloadSeq: 'shells', price: 300 },
    autoshotgun: { cat: 'オートショットガン', icon: '💥', dmg: 5.8, pellets: 8, rpm: 220, mag: 10, reload: 2.6, auto: true, spread: 7, adsSpread: 5.5, recoil: 3, zoom: 1.15, range: 18, headMul: 1.4, adsTime: 0.2, moveMul: MOVE.heavyLong, sound: 'shotgun', reloadSeq: 'mag', autoShot: true, price: 600 },
    lmg: { cat: 'ライトマシンガン', icon: '🔫', dmg: 15.8, rpm: 680, mag: 100, reload: 4.0, auto: true, spread: 4.2, adsSpread: 0.6, recoil: 1.2, zoom: 1.45, range: 75, headMul: 1.8, adsTime: 0.32, moveMul: MOVE.big, sound: 'lmg', reloadSeq: 'box', price: 700 },
    minigun: { cat: 'ガトリング', icon: '🌀', dmg: 7.6, rpm: 1500, mag: 250, reload: 5.0, auto: true, spinup: 0.7, spread: 3.6, adsSpread: 2.4, recoil: 0.35, zoom: 1.1, range: 50, headMul: 1.5, adsTime: 0.4, moveMul: MOVE.huge, sound: 'minigun', reloadSeq: 'box', price: 1200 },
    crossbow: { cat: 'クロスボウ', icon: '🏹', dmg: 108.7, rpm: 80, mag: 5, reload: 2.2, auto: false, spread: 4.5, adsSpread: 0.0, recoil: 1.8, zoom: 1.6, range: 150, headMul: 2.5, adsTime: 0.2, moveMul: MOVE.long, proj: { kind: 'bolt', speed: 95, grav: 5 }, pierce: 2, sound: 'crossbow', reloadSeq: 'bolt', price: 600 },
    // (one: a single round, whatever adds to a magazine, and no attachments. rpm: how often it fires while no round is
    // spent, フルバースト; loaded again it fires at once: weapons.js)
    rocket: { cat: 'ロケットランチャー', icon: '🚀', one: true, dmg: 301.5, rpm: 24, mag: 1, reload: 2.8, auto: false, spread: 1, adsSpread: 0.2, recoil: 5, zoom: 1.6, range: 200, headMul: 1.0, adsTime: 0.35, moveMul: MOVE.big, proj: { kind: 'rocket', speed: 46, grav: 0, explode: 6 }, sound: 'rocket', reloadSeq: 'tube', price: 1400 },
    gl: { cat: 'グレネードランチャー', icon: '💣', dmg: 95.8, rpm: 110, mag: 6, reload: 2.8, auto: false, spread: 1, adsSpread: 0.3, recoil: 3, zoom: 1.3, range: 80, headMul: 1.0, adsTime: 0.25, moveMul: MOVE.heavyLong, proj: { kind: 'grenade', speed: 32, grav: 18, explode: 4, fuse: 1.6, bounce: true }, sound: 'gl', reloadSeq: 'cyl', price: 1100 },
    // (dmg: what the round does to the foe it strikes, its blast with it; proj.rim: the share of that a foe beside it takes, anywhere in the blast: combat.js C.explode)
    carbine: { cat: 'ロケットカービン', icon: '🚀', dmg: 65, rpm: 150, mag: 8, reload: 2.0, auto: true, spread: 2.2, adsSpread: 0.25, recoil: 2.2, zoom: 1.4, range: 90, headMul: 1.0, adsTime: 0.2, moveMul: MOVE.long, proj: { kind: 'minirocket', speed: 62, grav: 0, explode: 2, rim: 40 / 65 }, sound: 'carbine', reloadSeq: 'mag', price: 700 },
    flame: { cat: '火炎放射器', icon: '🔥', dmg: 9, rpm: 960, mag: 150, reload: 3.0, auto: true, spread: 8, adsSpread: 6, recoil: 0.1, zoom: 1.05, range: 10, headMul: 1.0, adsTime: 0.2, moveMul: MOVE.heavyLong, flame: true, sound: 'flame', reloadSeq: 'tank', price: 900 },
    rail: { cat: 'レールガン', icon: '⚡', dmg: 186.5, rpm: 60, mag: 4, reload: 2.8, auto: false, charge: 0.7, spread: 4.5, adsSpread: 0, recoil: 7, zoom: 1.6, range: 250, headMul: 2.0, adsTime: 0.3, moveMul: MOVE.big, pierce: 99, shieldMul: 2.0, sound: 'rail', reloadSeq: 'cell', price: 1600 },
    nail: { cat: 'ネイルガン', icon: '📌', dmg: 14.3, rpm: 760, mag: 50, reload: 2.0, auto: true, spread: 2.9, adsSpread: 0.8, recoil: 0.5, zoom: 1.3, range: 60, headMul: 1.9, adsTime: 0.16, moveMul: MOVE.hand, proj: { kind: 'nail', speed: 140, grav: 3 }, sound: 'nail', reloadSeq: 'mag', price: 400 },
    harpoon: { cat: 'ハープーンガン', icon: '🪝', dmg: 92.3, rpm: 90, mag: 1, reload: 1.1, auto: false, spread: 3, adsSpread: 0.1, recoil: 3, zoom: 1.6, range: 70, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, proj: { kind: 'harpoon', speed: 85, grav: 4 }, pull: true, sound: 'harpoon', reloadSeq: 'bolt', price: 700 },
    tesla: { cat: '雷管銃', icon: '⚡', dmg: 10.1, rpm: 500, mag: 40, reload: 2.4, auto: true, spread: 1.0, adsSpread: 0.4, recoil: 0.5, zoom: 1.3, range: 28, headMul: 1.3, adsTime: 0.2, moveMul: MOVE.long, chain: 3, shieldMul: 1.6, sound: 'tesla', reloadSeq: 'cell', price: 1000 },
  };
  const RPRICE = { common: 900, uncommon: 1350, rare: 2000, epic: 2900, legendary: 4100, mythic: 7000 };

  // [id, arch, name, rarity, mods, trait, finish, desc]
  const V = [
    ['starter', 'pistol', 'P9 サービスピストル', 'common', { dmg: 0.96, rpm: 0.9 }, null, 'black', '探索者に支給される標準拳銃。信頼性だけが取り柄。'],
    ['p_viper', 'pistol', 'ヴァイパー .45', 'common', { dmg: 1.2, rpm: 0.85, mag: 0.85 }, null, 'steel', '大口径の半自動拳銃。一発の重みがある。'],
    ['p_hornet', 'pistol', 'ホーネット M9A', 'uncommon', { auto: true, rpm: 1.5, dmg: 0.61, mag: 1.4 }, null, 'black', 'フルオート化された機関拳銃。'],
    ['p_ember', 'pistol', 'デリンジャー', 'rare', { dmg: 1.08, mag: 0.6 }, 'incendiary', 'brass', '命中した敵を燃やす装飾拳銃。'],
    ['p_mercy', 'pistol', '処刑人の拳銃', 'epic', { dmg: 0.88, headMul: 1.3 }, 'execute', 'bone', '骨の握りの処刑用拳銃。'],
    ['p_twin', 'pistol', '双頭の鷲', 'legendary', { rpm: 1.6, dmg: 0.61, mag: 1.6 }, 'double', 'gold', '二連の銃身を持つ黄金の拳銃。'],
    ['r_judge', 'revolver', 'ジャッジ .44', 'uncommon', { dmg: 0.88 }, null, 'steel', '重い一撃を叩き込む回転式拳銃。'],
    ['r_thunder', 'revolver', '雷鳴のマグナム', 'rare', { dmg: 1.04 }, 'shock', 'black', '電撃実包を撃つ大型拳銃。'],
    ['r_reaper', 'revolver', 'ピースメーカー', 'epic', { dmg: 0.98, headMul: 1.25 }, 'killReload', 'bone', '骨の装飾の回転式拳銃。'],
    ['r_sun', 'revolver', '落日', 'legendary', { dmg: 0.88, rpm: 1.2 }, 'explosiveRounds', 'gold', '炸裂弾を撃つ黄金の拳銃。'],
    ['s_wasp', 'smg', 'ワスプ SMG', 'common', { dmg: 0.9 }, null, 'black', '軽量で取り回しの良い短機関銃。'],
    ['s_vector', 'smg', 'ヴェクター K', 'uncommon', { dmg: 0.91, rpm: 1.25, recoil: 0.8 }, null, 'tan', '反動抑制機構付きの高速連射SMG。'],
    ['s_frost', 'smg', 'ブリザード', 'rare', { dmg: 0.93, mag: 1.2 }, 'cryo', 'steel', '冷気弾を撃つ短機関銃。'],
    ['s_viper', 'smg', 'ブラッドヴァイパー', 'epic', { dmg: 0.97, rpm: 1.1 }, 'lifesteal', 'rust', '血の色に錆びた短機関銃。'],
    ['s_swarm', 'smg', '蜂の巣', 'legendary', { rpm: 1.35, mag: 1.6, dmg: 0.7 }, 'ricochet', 'gold', '弾をばら撒く黄金の短機関銃。'],
    ['a_ranger', 'rifle', 'レンジャー AR', 'common', { dmg: 0.83 }, null, 'black', '汎用性の高い突撃銃。'],
    ['a_warden', 'rifle', 'ウォーデン AR-7', 'uncommon', { dmg: 0.98, spread: 0.85 }, null, 'tan', '精度を高めた改良型ライフル。'],
    ['a_crusader', 'rifle', 'クルセイダー', 'rare', { dmg: 1.09, mag: 1.15 }, 'pierce', 'steel', '貫通弾を撃つ突撃銃。'],
    ['a_inferno', 'rifle', 'インフェルノ', 'rare', { dmg: 0.9, rpm: 1.05 }, 'incendiary', 'rust', '焼夷実包仕様のライフル。'],
    ['a_venom', 'rifle', 'ヴェノムストライク', 'epic', { dmg: 0.95, rpm: 1.1 }, 'toxic', 'tan', '猛毒弾を連射する。'],
    ['a_oath', 'rifle', 'ロイヤルガード', 'legendary', { dmg: 0.8, rpm: 1.15, mag: 1.35, recoil: 0.7 }, 'headhunter', 'gold', '反動を抑えた黄金の突撃銃。'],
    ['b_triad', 'burst', 'トライアド B3', 'uncommon', { dmg: 0.99 }, null, 'black', '3点バーストの精密ライフル。'],
    ['b_hydra', 'burst', 'ヒュドラ', 'epic', { dmg: 1.09 }, 'chainHit', 'steel', '雷を帯びた3点バースト銃。'],
    ['b_tempest', 'burst', 'テンペスト', 'legendary', { burst: 5, dmg: 0.79, mag: 1.33 }, 'shock', 'gold', '5点バースト。嵐の如き連射。'],
    ['d_marksman', 'dmr', 'マークスマン DMR', 'uncommon', { dmg: 0.91 }, null, 'tan', '中〜遠距離用の半自動狙撃銃。'],
    ['d_hawk', 'dmr', 'ホークアイ', 'rare', { dmg: 1.06, headMul: 1.15 }, null, 'black', '鷹の目のような精度。'],
    ['d_glacier', 'dmr', '氷河', 'epic', { dmg: 1.01 }, 'cryo', 'steel', '冷気弾で敵の足を鈍らせる。'],
    ['d_saint', 'dmr', '聖者の裁定', 'legendary', { dmg: 0.85, rpm: 1.2 }, 'pierce', 'gold', '貫通弾を撃つ黄金の選抜射手銃。'],
    ['d_borer', 'dmr', '対物ライフル', 'legendary', { dmg: 0.82, rpm: 1.1, headMul: 1.1 }, 'borer', 'steel', '岩をも穿つ重い弾を撃つ鈍い鉄色の選抜射手銃。'],
    ['n_scout', 'sniper', 'スカウト SR', 'common', { dmg: 1.01, rpm: 1.15 }, null, 'tan', '軽量なボルトアクション式の狙撃銃。威力は控えめだが扱いやすい。'],
    ['n_longbow', 'sniper', 'ロングボウ SR', 'rare', { dmg: 0.87 }, null, 'tan', 'ボルトアクション式の大口径狙撃銃。'],
    ['n_widow', 'sniper', 'ウィドウメイカー', 'epic', { dmg: 0.91, headMul: 1.2 }, 'execute', 'black', '弱った獲物を確実に仕留める。'],
    ['n_dragon', 'sniper', '竜殺し', 'legendary', { dmg: 0.85, rpm: 1.3, mag: 1.4 }, 'explosiveRounds', 'gold', '竜の鱗をも砕く炎属性の炸裂弾。'],
    ['g_breacher', 'shotgun', 'ブリーチャー 12G', 'common', { dmg: 1.375 }, null, 'black', '近距離制圧用ポンプショットガン。'],
    ['g_brute', 'shotgun', 'ブルート', 'uncommon', { dmg: 1.026, pellets: 1.1 }, null, 'rust', '散弾を増量した重量級。'],
    ['g_dragon', 'shotgun', 'ドラゴンブレス', 'rare', { dmg: 1.02 }, 'incendiary', 'steel', '焼夷散弾で敵を炎に包む。'],
    ['g_reaver', 'shotgun', 'リーヴァー', 'epic', { dmg: 0.96, rpm: 1.3 }, 'knockback', 'bone', '骨の銃床の重い散弾銃。'],
    ['g_doom', 'shotgun', '金獅子', 'legendary', { dmg: 0.744, pellets: 1.3, rpm: 1.25 }, 'lifesteal', 'gold', '黄金の重い散弾銃。'],
    ['x_striker', 'autoshotgun', 'ストライカー AS', 'rare', { dmg: 1.188 }, null, 'black', 'フルオートで散弾をばら撒く。'],
    ['x_maelstrom', 'autoshotgun', 'メイルストロム', 'legendary', { dmg: 1.012, mag: 1.6 }, 'shock', 'gold', '電撃散弾の嵐。'],
    ['l_bulwark', 'lmg', 'ブルワーク LMG', 'rare', { dmg: 1.07 }, null, 'tan', '100発の大容量で弾幕を張る。'],
    ['l_siege', 'lmg', '攻城砲', 'epic', { dmg: 1.12 }, 'pierce', 'steel', '貫通する重機関銃。'],
    ['l_wrath', 'lmg', 'マキシム', 'legendary', { dmg: 0.87, rpm: 1.15 }, 'rampUp', 'gold', '黄金の重機関銃。'],
    ['m_cyclone', 'minigun', 'サイクロン', 'epic', { dmg: 1.06 }, null, 'steel', '毎分1500発の回転機関砲。'],
    ['m_hell', 'minigun', '地獄の挽肉機', 'legendary', { dmg: 1.03 }, 'incendiary', 'rust', '焼夷実包をばら撒く悪夢の兵器。'],
    ['c_hunter', 'crossbow', '狩猟クロスボウ', 'uncommon', { dmg: 0.86 }, null, 'wood', '静かで強力な連射式クロスボウ。'],
    ['c_venom', 'crossbow', '毒蛇のクロスボウ', 'rare', { dmg: 0.97 }, 'toxic', 'wood', '毒矢を放つ。'],
    ['c_storm', 'crossbow', '雷撃クロスボウ', 'epic', { dmg: 0.92, mag: 1.4 }, 'chainHit', 'steel', '雷を帯びた連射式クロスボウ。'],
    ['c_sylv', 'crossbow', '黄金の長弓', 'legendary', { dmg: 0.86, rpm: 1.3 }, 'homing', 'gold', '黄金の長弓型クロスボウ。'],
    ['k_bastion', 'rocket', 'バスティオン RL', 'rare', { dmg: 1.03 }, null, 'tan', '対大型用のロケットランチャー。装弾数は1発で固定。アタッチメントは装着不可。'],
    ['k_cluster', 'rocket', 'クラスター RL', 'epic', { dmg: 0.89 }, 'cluster', 'steel', 'クラスター弾頭のロケットランチャー。装弾数は1発で固定。アタッチメントは装着不可。'],
    ['k_meteor', 'rocket', '流星', 'legendary', { dmg: 0.94 }, 'homing', 'gold', '黄金のロケットランチャー。装弾数は1発で固定。アタッチメントは装着不可。'],
    // (a grenade launcher fires the throwable picked with T, one of them a round: weapons.js W.shoot; the first time it is in your hands it brings some: W.glGift)
    ['q_thumper', 'gl', 'サンパー GL', 'uncommon', { dmg: 0.9 }, null, 'tan', '選択中の投擲物を弾として撃ち出す。弾は跳ねて敵に当たると炸裂する。初回入手時に手榴弾12個付き。'],
    ['q_frost', 'gl', '冷凍ランチャー', 'rare', { dmg: 0.92 }, 'cryo', 'steel', '選択中の投擲物を弾として撃ち出す。爆発に冷気を乗せる。初回入手時に冷凍弾18個付き。'],
    ['q_pandemonium', 'gl', 'パンデモニウム', 'legendary', { mag: 1.5, rpm: 1.3, dmg: 0.72 }, 'cluster', 'gold', '選択中の投擲物を弾として撃ち出す。爆発のたびに子爆弾を撒く。初回入手時に手榴弾24個付き。'],
    ['para_carbine', 'carbine', 'トルーパー RC', 'common', { dmg: 1 }, null, 'tan', '空挺部隊のロケットカービン。小型のロケットを連射する。'],
    ['para_condor', 'carbine', 'コンドル RC', 'uncommon', { dmg: 0.94, mag: 1.25 }, null, 'black', '10発入りの箱型マガジンを差したロケットカービン。'],
    ['para_napalm', 'carbine', 'ナパームカービン', 'rare', { dmg: 0.94 }, 'incendiary', 'rust', '焼夷ロケットを連射するカービン。'],
    ['para_raven', 'carbine', 'レイヴン', 'epic', { dmg: 0.96 }, 'killReload', 'steel', '夜間降下部隊のロケットカービン。'],
    ['f_scorch', 'flame', 'スコーチャー', 'rare', { dmg: 1.06 }, null, 'rust', '前方を焼き払う火炎放射器。ヘッドショットなし。'],
    ['f_phoenix', 'flame', '不死鳥の吐息', 'legendary', { dmg: 0.96, range: 1.3 }, 'wildfire', 'gold', '黄金の火炎放射器。ヘッドショットなし。'],
    ['v_lance', 'rail', 'ランス RG', 'epic', { dmg: 1.06 }, null, 'steel', '全てを貫く電磁投射砲。'],
    ['v_judgement', 'rail', '雷罰', 'legendary', { dmg: 1.03, charge: 0.7 }, 'chainHit', 'gold', '貫いた敵それぞれから雷撃が連鎖する。'],
    ['t_rivet', 'nail', 'リベッター', 'common', { dmg: 0.83 }, null, 'rust', '工業用ネイルガンを改造した銃。当たった釘は刺さったまま残る。'],
    ['t_impaler', 'nail', 'インペイラー', 'rare', { dmg: 1.05 }, 'pierce', 'black', '釘が敵を串刺しにする。'],
    ['h_whaler', 'harpoon', 'ホエーラー', 'uncommon', { dmg: 0.83 }, null, 'wood', '敵を引き寄せる銛撃ち銃。'],
    ['h_leviathan', 'harpoon', 'リヴァイアサン', 'epic', { dmg: 1.03, mag: 3 }, 'shock', 'steel', '3連装の電撃銛。'],
    ['e_arc', 'tesla', 'アークスロワー', 'rare', { dmg: 1.05 }, null, 'brass', '近くの敵へ電撃が連鎖する。'],
    ['e_zeus', 'tesla', 'テスラコイル', 'legendary', { dmg: 0.96, chain: 2 }, 'chainHit', 'gold', '連鎖数+2。雷神の武器。'],
    ['a_vanguard', 'rifle', 'ヴァンガード', 'uncommon', { rpm: 1.15, dmg: 0.84, mag: 1.2 }, null, 'black', '高速連射型の突撃銃。'],
    ['s_ghost', 'smg', 'ゴースト SD', 'rare', { dmg: 1.02 }, 'silent', 'black', '一体型サプレッサー。銃声とマズルフラッシュが小さい。'],
    ['d_sentinel', 'dmr', 'センチネル', 'rare', { dmg: 0.92, mag: 1.4, rpm: 1.15 }, null, 'tan', '大容量マガジンの選抜射手銃。'],
    ['n_phantom', 'sniper', 'ファントム', 'epic', { rpm: 1.6, dmg: 0.65, mag: 1.6, semi: true }, 'pierce', 'black', 'セミオート狙撃銃。'],
    ['g_widow', 'shotgun', 'ダブルバレル', 'uncommon', { dmg: 0.98, rpm: 2.2, mag: 0.34, sxs: true }, null, 'wood', '2連発の水平二連銃。'],
    ['p_cinder', 'pistol', 'シンダー', 'uncommon', { dmg: 0.84 }, null, 'rust', '煤けた小型の拳銃。軽くて扱いやすい。'],
    // 神器 (mythic, deep shops / auctions only)
    ['y_midas', 'revolver', '神器「黄金律」', 'mythic', { dmg: 0.91, rpm: 1.2 }, 'goldrush', 'gold', '撃つたびにコインを3枚弾丸に込める。コインがある限り威力+120%。'],
    ['y_echo', 'rifle', '神器「残響のアリア」', 'mythic', { dmg: 0.85, rpm: 1.1, mag: 1.3 }, 'echo', 'gold', '4発ごとに周囲の敵3体へ亡霊の弾が追撃する。'],
    ['y_maw', 'shotgun', '神器「虚喰らい」', 'mythic', { dmg: 0.715, pellets: 1.2 }, 'voidmaw', 'black', '命中した敵を手元へ引き寄せて被ダメージ+60%の刻印を刻む。ボスには無効。'],
    ['y_hive', 'smg', '神器「女王蜂の羽音」', 'mythic', { dmg: 0.83, rpm: 1.1, mag: 1.5 }, 'hive', 'gold', '撃ち込んだ弾が敵に「蜂」を残す。蜂は3秒ごとに近くの別の敵へ飛び移って刺す（同時に最大12匹）。'],
    ['y_ruin', 'rocket', '神器「終末の砲声」', 'mythic', { dmg: 1.11 }, 'ruin', 'black', '着弾点に3秒間ブラックホールを残す。敵を引き寄せて最後に再び爆発する。装弾数は1発で固定。アタッチメントは装着不可。'],
    ['y_hasso', 'carbine', '神器「八艘飛び」', 'mythic', { dmg: 0.9 }, 'hop', 'gold', '敵に当たったロケットが近くの別の敵へ飛び移る。最大3回。'],
    ['y_eternal', 'lmg', '神器「無尽蔵」', 'mythic', { dmg: 1, rpm: 1.1 }, 'eternal', 'gold', 'マガジンもリロードもない。10秒撃ち続けると過熱して3秒撃てなくなる。指を離せば4秒で冷める。'],
    ['y_moon', 'pistol', '神器「六文銭」', 'mythic', { dmg: 0.89, rpm: 1.1, mag: 1.5 }, 'moon', 'steel', '6発目ごとに必ず会心・2体貫通・氷を付ける弾になる。会心で倒すと6発目までのカウントが2進む。'],
    ['y_crown', 'dmr', '神器「王の印章」', 'mythic', { dmg: 0.96, rpm: 1.15 }, 'crown', 'gold', 'ヘッドショットした敵に被ダメージが増える「王印」を刻む。王印の敵が倒れると、周囲10mの敵全員に王印が移る。'],
    ['y_tide', 'shotgun', '神器「蒼海の咆哮」', 'mythic', { dmg: 0.8125, pellets: 1.2 }, 'tide', 'steel', '水属性の散弾。水が付いた敵を狙うと、散弾が全弾中心に収束する。'],
    ['y_storm', 'sniper', '神器「稲妻」', 'mythic', { dmg: 0.94, rpm: 1.25, mag: 1.4 }, 'stormcall', 'steel', 'ヘッドショットで天から雷が落ちて周囲5体へ連鎖する。'],
  ];
  const WEAPONS = [];
  // a trait of an element: el = the element it makes the gun (below, TRAIT_INNATE); burn: its hits set foes alight (焼夷); slow: how much the
  // ice it lays slows (冷気). 猛毒: st = the status its hits give, p = the chance (weapons.js reads both).
  // Its text is made from these, when it is shown (element.js, which names the elements, loads after this file)
  // A trait's numbers (tp) are its default (TP below) unless a gun has its own (TP_OF): weapons.js / combat.js read them from def.tp,
  // and a trait's text (txt) is written from the same numbers, so what it says is what it does (G.traitInfo(def) for a given gun).
  const pc = (v) => Math.round(v * 100) + '%';
  const stTrait = (icon, name, st, p, el, tail) => ({ icon, name, st, p, el, txt: (t) => (el && G.Elem ? G.Elem.BY[el].name + '属性。' : '') + `命中時${pc(t.p)}で${G.ELEM[st].name}を付与` + tail(t) });
  const elName = (el) => (G.Elem ? G.Elem.BY[el].name : '') + '属性。';
  const TRAITS = {
    incendiary: { icon: '🔥', name: '焼夷', el: 'fire', burn: true, txt: () => elName('fire') + '当てた敵を炎上させる' },
    cryo: { icon: '❄️', name: '冷気', el: 'ice', slow: 0.3, txt: () => elName('ice') + 'この銃の氷は鈍化30%' },
    toxic: stTrait('☠️', '猛毒', 'poison', 0.4, null, () => '（蓄積）'),
    shock: { icon: '⚡', name: '電撃', el: 'volt', txt: (t) => elName('volt') + `シールドへのダメージ+${pc(t.sh - 1)}` },
    lifesteal: { icon: '🩸', name: '吸血', txt: (t) => `与ダメージの${+(t.ls * 100).toFixed(1)}%を回復` },
    wildfire: { icon: '🔥', name: '野火', txt: (t) => `この武器で付けた炎上は燃え移る距離+${t.r}m・燃え移る数+${t.n}` },
    ricochet: { icon: '↪️', name: '跳弾', txt: (t) => `命中時${pc(t.p)}で近くの敵へ跳ねる（${t.n}回まで）` },
    pierce: { icon: '➶', name: '貫通', txt: (t, d) => `敵を${(d && d.pierce ? d.pierce : 1 + t.n) + 1}体まで貫通する` },
    execute: { icon: '⚰️', name: '処刑', txt: (t) => `精鋭・ボス以外のHP${pc(t.hp)}未満の敵を即死させる` },
    double: { icon: '👯', name: '二重射撃', txt: (t) => `${pc(t.p)}で弾が2発発射される` },
    killReload: { icon: '♻️', name: '即リロード', txt: () => '撃破時、即座に全弾リロード' },
    explosiveRounds: { icon: '💥', name: '炸裂弾', txt: (t) => `敵に命中すると爆発する（半径${t.r}m・弾のダメージの${pc(t.k)}）` },
    headhunter: { icon: '🎯', name: '首狩り', txt: () => 'ヘッドショット3回ごとに弾薬を2発補充' },
    chainHit: { icon: '⛓️', name: '連鎖雷', txt: (t) => `命中時${t.p >= 1 ? 'に必ず' : pc(t.p) + 'で'}雷撃が近くの敵${t.n}体へ連鎖（弾のダメージの${pc(t.k)}）` },
    knockback: { icon: '💨', name: '衝撃', txt: () => '敵を大きくノックバックする' },
    rampUp: { icon: '📈', name: '加熱', txt: (t) => `連射し続けると連射速度上昇（最大+${pc(t.max)}）` },
    homing: { icon: '🧲', name: '追尾', txt: () => '照準に近い敵を1体追尾する' },
    cluster: { icon: '🎆', name: '分裂', txt: (t) => `爆発時に子爆弾を${t.n}個撒く（1個につき爆発のダメージの${pc(t.k)}）` },
    silent: { icon: '🤫', name: '消音', desc: '銃声とマズルフラッシュが小さい。銃声で敵が寄ってくる範囲が狭い' },
    goldrush: { icon: '🪙', name: '黄金律', desc: '1発ごとにコイン3枚を消費して威力+120%' },
    echo: { icon: '👻', name: '残響', desc: '4発ごとに周囲3体へ追撃' },
    voidmaw: { icon: '🕳️', name: '虚喰らい', desc: '命中で引き寄せ・被ダメージ+60%の刻印。ボスには無効' },
    stormcall: { icon: '🌩️', name: '天雷', desc: 'ヘッドショットで落雷が5体へ連鎖' },
    hive: { icon: '🐝', name: '蜂群', desc: '命中した敵に蜂を残す。3秒ごとに別の敵へ飛び移って刺す（最大12匹）' },
    ruin: { icon: '🌀', name: '終末', desc: '着弾点に3秒間ブラックホールを残して最後に再爆発' },
    hop: { icon: '🦘', name: '八艘', txt: (t) => `敵に当たったロケットが${t.r}m以内の別の敵へ飛び移る（最大${t.n}回・ダメージ${pc(t.k)}）` },
    eternal: { icon: '♾️', name: '無尽', desc: 'マガジンもリロードもない。10秒撃ち続けると過熱して3秒撃てない' },
    moon: { icon: '🌙', name: '月影', desc: '6発目ごとに確定会心・2体貫通・氷。会心で倒すとカウント+2' },
    crown: { icon: '👑', name: '王権', desc: 'ヘッドショットで王印。王印の敵が倒れると周囲10mの敵へ移る' },
    tide: { icon: '🌊', name: '蒼海', desc: '水属性。水が付いた敵には散弾が全弾収束' },
    borer: { icon: '⛏️', name: '穿岩', desc: '防御無視+25%。ヘッドショットのたびに防御ダウン10%（重複で最大30%・5秒）' },
  };
  // the numbers of a trait: p chance, sh shield multiplier, ls lifesteal share, n count (pierce: foes passed through beyond the type's
  // own; ricochet: bounces; chainHit: foes the lightning jumps to; cluster: bomblets), hp execute threshold, r radius (m), k damage share,
  // max / up 加熱's top and rise a second
  const TP = {
    toxic: { p: 0.4 }, shock: { sh: 1.5 }, lifesteal: { ls: 0.005 }, wildfire: { r: 3, n: 2 }, ricochet: { p: 0.4, n: 2 },
    pierce: { n: 1 }, execute: { hp: 0.12 }, double: { p: 0.25 }, explosiveRounds: { r: 1.6, k: 0.6 }, chainHit: { p: 0.5, n: 2, k: 0.5 },
    rampUp: { max: 0.6, up: 0.25 }, cluster: { n: 4, k: 0.4 }, hop: { r: 12, n: 3, k: 0.6 },
  };
  // a legendary's trait is the same as a rarer gun's, taken further along its own numbers (nothing new is added to it)
  const TP_OF = {
    p_twin: { p: 0.5 }, r_sun: { r: 2.6, k: 1 }, n_dragon: { r: 3.2, k: 1.2 }, s_swarm: { p: 0.75, n: 4 },
    b_tempest: { sh: 1.8 }, x_maelstrom: { sh: 1.8 }, d_saint: { n: 4 }, g_doom: { ls: 0.01 }, l_wrath: { max: 1, up: 0.4 }, v_judgement: { p: 1, k: 0.6 }, e_zeus: { p: 1 }, q_pandemonium: { n: 8, k: 0.45 },
  };
  for (const k in TRAITS) { const T = TRAITS[k]; if (T.txt) Object.defineProperty(T, 'desc', { get: () => T.txt(TP[k] || {}), enumerable: true }); }
  // { icon, name, desc } of the trait of this gun (or definition), its desc told with the gun's own numbers; null without a trait
  G.traitInfo = function (d) {
    d = d && (d.def || d); const T = d && d.trait && TRAITS[d.trait]; if (!T) return null;
    return { icon: T.icon, name: T.name, desc: T.txt ? T.txt(d.tp || TP[d.trait] || {}, d) : T.desc };
  };
  for (const [id, arch, name, rarity, mods, trait, finish, desc] of V) {
    const A = ARCH[arch];
    const w = Object.assign({}, A, { id, arch, name, rarity, trait, finish, desc, kind: 'weapon' });
    for (const k in mods) {
      if (k === 'auto' || k === 'burst' || k === 'chain' || k === 'sxs' || k === 'semi') w[k] = k === 'chain' ? (A.chain || 0) + mods[k] : mods[k];
      else if (k === 'pellets') w.pellets = Math.round((A.pellets || 1) * mods[k]);
      else if (k === 'mag') w.mag = Math.max(1, Math.round(A.mag * mods[k]));
      else if (k === 'charge') w.charge = A.charge * mods[k];
      else if (typeof A[k] === 'number') w[k] = A[k] * mods[k];
    }
    if (TP[trait]) w.tp = Object.assign({}, TP[trait], TP_OF[id]);
    if (trait === 'pierce') w.pierce = Math.max(w.pierce || 0, 1) + w.tp.n;
    w.dmg *= G.Nums.arms(rarity); // (the rarity's step: the type's dmg above is its common strength, the mods' dmg the gun's own flavour, 1 on average in a rarity)
    w.icon = A.icon;
    w.price = id === 'starter' ? 0 : Math.round((RPRICE[rarity] + A.price) / 50) * 50;
    WEAPONS.push(w);
  }
  // weapons born with an element (element.js): no 属性コア fits them
  // (the common guns are set to one standard: about 150 sustained DPS; a shotgun 170 with every pellet, a sniper rifle 120 on the body;
  // a rarity above multiplies that by its step, nums.js G.Nums.ARMS)
  // (a gun whose rounds burn, chill or shock is a gun of that element too: 焼夷 fire, 冷気 ice, 電撃 volt)
  const INNATE = { n_dragon: 'fire', y_storm: 'volt', y_tide: 'water' };
  const TRAIT_INNATE = Object.fromEntries(Object.keys(TRAITS).filter((k) => TRAITS[k].el).map((k) => [k, TRAITS[k].el]));
  for (const w of WEAPONS) { const el = INNATE[w.id] || TRAIT_INNATE[w.trait] || (w.arch === 'flame' ? 'fire' : w.arch === 'tesla' ? 'volt' : null); if (el) w.el = el; }
  const MYTH = { y_midas: 7000, y_echo: 8000, y_maw: 9000, y_storm: 12000, y_hive: 8000, y_ruin: 10000, y_hasso: 9500, y_eternal: 9000, y_moon: 7500, y_crown: 10000, y_tide: 9000 };
  for (const w of WEAPONS) if (MYTH[w.id]) w.price = MYTH[w.id];
  for (const w of WEAPONS) if (w.rarity === 'mythic') w.mythic = true; // (ミシック: the shop's 神器 shelf, alchemy and the whetstone read this flag)
  G.WEAPON_ARCH = ARCH;
  G.WEAPONS = WEAPONS;
  G.WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
  G.WEAPON_TRAITS = TRAITS;
  // what a grenade launcher brings the first time it is in your hands (weapons.js W.glGift): [throwable, how many]; once a gun, however it came
  G.GL_GIFT = { q_thumper: ['g_frag', 12], q_frost: ['g_cryo', 18], q_pandemonium: ['g_frag', 24] };

  // ---------- attachments ----------
  // slot: optic, muzzle, barrel, mag, under, stock, ammo, trigger
  // mods are multiplicative (x) unless key ends with '+' (additive)
  // The last word of a row, where there is one: the guns it is made for, as the screens name them (G.attOnly) - for those that fit a few kinds only
  const SLOT = { optic: { name: '光学', icon: '🔭' }, muzzle: { name: 'マズル', icon: '🔇' }, barrel: { name: 'バレル', icon: '📏' }, mag: { name: 'マガジン', icon: '📦' }, under: { name: 'アンダー', icon: '✊' }, stock: { name: 'ストック', icon: '🪵' }, ammo: { name: '弾薬', icon: '🔸' }, trigger: { name: 'トリガー', icon: '☝️' }, core: { name: '属性コア', icon: '🔮' } };
  const NOT_PROJ = (w) => !w.proj && !w.flame;
  const GUNLIKE = (w) => !w.flame;
  // a gun whose rounds strike a foe themselves: not one that works by its blast alone (a rocket, a launcher's round), which has no headshot, goes
  // through nobody and leaves nothing in the foe it hits
  const DIRECT = (w) => GUNLIKE(w) && !(w.proj && w.proj.explode);
  const NOEL = (w) => !w.el;
  const SHOTGUN = (w) => (w.pellets || 1) > 1;
  // high-magnification optics: not on handguns or shotguns
  const LONGGUN = (w) => NOT_PROJ(w) && !SHOTGUN(w) && w.arch !== 'pistol' && w.arch !== 'revolver';
  // sights: handguns, SMGs and shotguns take dot sights only; the 8x scope is for sniper rifles alone
  const DOTONLY = (w) => w.arch === 'smg' || w.arch === 'pistol' || w.arch === 'revolver' || SHOTGUN(w);
  const SCOPE = (w) => !w.flame && !DOTONLY(w);
  const SCOPE_LONG = (w) => LONGGUN(w) && !DOTONLY(w);
  const SNIPER = (w) => w.arch === 'sniper';
  const SEMI = (w) => !w.auto && !w.burst && !w.charge && !w.flame;
  // a scope that pays on the head: on nothing that works by its blast alone
  const SCOPE_HEAD = (w) => SCOPE(w) && DIRECT(w);
  // the guns that scatter as they fire: a tighter barrel does nothing for the rest
  const SPRAY = (w) => ['smg', 'lmg', 'shotgun', 'autoshotgun', 'minigun', 'nail'].includes(w.arch);
  const AUTO = (w) => GUNLIKE(w) && !!w.auto;
  const KIND = (...l) => (w) => l.includes(w.arch);
  const AT = [
    // (the magnification while aiming is the sight's own: magnify on a scope; a dot sight does not magnify, the gun's iron sights' zoom stays)
    ['o_reddot', 'optic', 'レッドドット', '🔴', 'common', 200, { 'adsMove+': 0.15 }, 'reddot', '等倍の照準器。ADS中の移動速度+15%。', GUNLIKE],
    ['o_holo', 'optic', 'ホロサイト', '⭕', 'uncommon', 260, { adsTime: 0.8, 'adsMove+': 0.15 }, 'holo', '等倍の照準器。ADS速度+20%・ADS中の移動速度+15%。', GUNLIKE],
    ['o_x2', 'optic', '2倍スコープ', '🔎', 'common', 220, { magnify: 2 }, 'x2', '2倍。ハンドガン・SMG・ショットガンには装着不可。', SCOPE],
    ['o_2x', 'optic', '2.5倍スコープ', '🔍', 'uncommon', 300, { magnify: 2.5, headMul: 1.1, adsTime: 1.1 }, 'x25', '2.5倍。ヘッドショット倍率+10%・ADS速度-10%。ハンドガン・SMG・ショットガン・グレネードランチャー・ロケットカービンには装着不可。', SCOPE_HEAD],
    ['o_4x', 'optic', '4倍スコープ', '🔭', 'rare', 380, { magnify: 4, headMul: 1.2, adsTime: 1.2 }, 'x4', '4倍。ヘッドショット倍率+20%・ADS速度-20%。ハンドガン・SMG・ショットガン・矢や擲弾などを撃ち出す武器には装着不可。', SCOPE_LONG],
    ['o_8x', 'optic', '8倍スナイパースコープ', '🔭', 'epic', 480, { magnify: 8, headMul: 1.35, adsTime: 1.35 }, 'x8', '8倍。距離計付き。ヘッドショット倍率+35%・ADS速度-35%。', SNIPER, 'スナイパーライフル'],
    ['o_hunter', 'optic', '猟師の照準器', '👁️', 'epic', 520, { 'adsCrit+': 0.3 }, 'hunter', '等倍の照準器。ADS中、会心率+30%。', GUNLIKE],
    ['m_supp', 'muzzle', 'サプレッサー', '🔇', 'common', 220, { recV: 0.9, recH: 0.9, bloomRec: 0.9 }, 'supp', '銃声を抑えて敵が寄ってくる範囲が狭くなる。縦の反動-10%・横の振れ-10%。', NOT_PROJ],
    ['m_comp', 'muzzle', 'コンペンセイター', '🔩', 'common', 200, { recH: 0.6, recV: 0.9, bloomRec: 0.75 }, 'comp', '横の振れ-40%・縦の反動-10%。', GUNLIKE],
    ['m_brake', 'muzzle', 'マズルブレーキ', '⚙️', 'uncommon', 260, { recV: 0.65, recKick: 0.7, bloomRec: 0.8, adsTime: 1.1 }, 'brake', '縦の反動-35%・銃の跳ね上がり-30%・ADS速度-10%。', GUNLIKE],
    ['m_choke', 'muzzle', 'フルチョーク', '🎯', 'rare', 380, { spread: 0.62, adsSpread: 0.62, range: 1.25 }, 'choke', '散弾の拡散-38%・射程+25%。スラッグ弾と組み合わせると拡散の効果は出ない。', SHOTGUN, 'ショットガン'],
    ['m_supp2', 'muzzle', '大型サプレッサー', '🤫', 'rare', 380, { recV: 0.65, recH: 0.65, bloomRec: 0.75, 'mute+': 1 }, 'supp2', '敵に銃声がまったく聞こえない。縦の反動-35%・横の振れ-35%。', NOT_PROJ],
    ['m_flash', 'muzzle', 'フラッシュハイダー', '✴️', 'common', 160, { spread: 0.8, bloomRec: 0.9 }, 'flash', 'マズルフラッシュを抑える。腰だめ射撃の拡散-20%。', GUNLIKE],
    ['b_long', 'barrel', 'ロングバレル', '📏', 'common', 220, { range: 1.25, dmg: 1.08, adsTime: 1.1 }, null, '射程+25%・ダメージ+8%・ADS速度-10%。矢や擲弾などを撃ち出す武器は弾速+25%。', GUNLIKE],
    ['b_short', 'barrel', 'ショートバレル', '📐', 'common', 180, { adsTime: 0.8, moveMul: 1.05, spread: 1.1 }, null, 'ADS速度+20%・移動速度+5%・腰だめ射撃の拡散+10%。', GUNLIKE],
    ['b_heavy', 'barrel', 'ヘビーバレル', '🧱', 'uncommon', 300, { dmg: 1.15, rpm: 0.95 }, null, 'ダメージ+15%・連射速度-5%。', GUNLIKE],
    ['b_fluted', 'barrel', 'フルートバレル', '🌀', 'uncommon', 300, { rpm: 1.12, adsTime: 0.9 }, null, '連射速度+12%・ADS速度+10%。', GUNLIKE],
    ['b_match', 'barrel', 'マッチグレードバレル', '🎯', 'rare', 360, { spread: 0.7, adsSpread: 0.7 }, null, '拡散-30%。', SPRAY, 'SMG・LMG・ショットガン・ガトリング・ネイルガン'],
    ['b_rifled', 'barrel', 'ライフリング強化', '🧿', 'rare', 380, { headMul: 1.3 }, null, 'ヘッドショット倍率+30%。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    ['b_master', 'barrel', '鍛造バレル', '⚜️', 'epic', 520, { dmg: 1.15, rpm: 1.08, spread: 0.85 }, null, 'ダメージ+15%・連射速度+8%・腰だめ射撃の拡散-15%。', GUNLIKE],
    ['g_ext', 'mag', '拡張マガジン', '📦', 'common', 220, { mag: 1.4 }, 'ext', '装弾数+40%。', GUNLIKE],
    ['g_drum', 'mag', 'ドラムマガジン', '🥁', 'uncommon', 320, { mag: 2.0, reload: 1.3, moveMul: 0.96 }, 'drum', '装弾数+100%・リロード時間+30%・移動速度-4%。', GUNLIKE],
    ['g_quick', 'mag', 'クイックマガジン', '⚡', 'common', 220, { reload: 0.7 }, 'quick', 'リロード時間-30%。', GUNLIKE],
    ['g_dual', 'mag', 'デュアルマガジン', '📚', 'uncommon', 280, { 'flip+': 0.7 }, 'dual', '2回に1回、リロード時間-70%。', GUNLIKE],
    ['g_bottom', 'mag', '底なしマガジン', '♾️', 'legendary', 650, { mag: 1.5, 'killMag+': 0.25 }, 'infdrum', '装弾数+50%。この武器で敵を倒すと、装弾数の25%の弾が補充される。', GUNLIKE],
    ['u_vgrip', 'under', 'バーティカルグリップ', '✊', 'common', 200, { recV: 0.7, bloomRec: 0.8 }, 'vgrip', '縦の反動-30%。', GUNLIKE],
    ['u_agrip', 'under', 'アングルグリップ', '🤚', 'common', 200, { adsTime: 0.75 }, 'agrip', 'ADS速度+25%。', GUNLIKE],
    ['u_laser', 'under', 'タクティカルレーザー', '🔦', 'uncommon', 260, { spread: 0.65 }, 'laser', '腰だめ射撃の拡散-35%。', GUNLIKE],
    ['u_bipod', 'under', 'バイポッド', '🦵', 'uncommon', 240, { 'crouchRecoil+': 0.5, 'stillRecoil+': 0.5 }, 'bipod', '立ち止まっている間としゃがみ中、反動-50%。', GUNLIKE],
    ['u_stab', 'under', 'ジャイロスタビライザー', '🧭', 'rare', 380, { recV: 0.7, recH: 0.6, bloomRec: 0.7, 'steady+': 1 }, 'gyro', '縦の反動-30%・横の振れ-40%。移動中と空中でも反動が増えない。', GUNLIKE],
    ['k_light', 'stock', 'ライトストック', '🪶', 'common', 180, { moveMul: 1.06, adsTime: 0.9 }, 'light', '移動速度+6%・ADS速度+10%。', GUNLIKE],
    ['k_heavy', 'stock', 'ヘビーストック', '🪵', 'common', 200, { recStack: 0.55, recRet: 1.5, bloomRec: 0.75, moveMul: 0.97 }, 'heavy', '連射で反動が積み重なる量-45%・撃ち止めた後に照準が戻る速さ+50%・移動速度-3%。', GUNLIKE],
    ['k_tac', 'stock', 'タクティカルストック', '🛡️', 'uncommon', 260, { 'adsMove+': 0.25, 'moveSpread+': -0.35 }, 'tac', 'ADS中の移動速度+25%・移動中の拡散-35%。', GUNLIKE],
    ['k_skel', 'stock', 'スケルトンストック', '🦴', 'rare', 340, { moveMul: 1.08, adsTime: 0.8, 'sprintFire+': 1 }, 'skel', '移動速度+8%・ADS速度+20%。撃った直後でもすぐスプリントに戻れる。', GUNLIKE],
    ['a_hollow', 'ammo', 'ホローポイント弾', '🔸', 'common', 240, { dmg: 1.12, shieldMul: 0.6 }, null, 'ダメージ+12%（シールドへのダメージ-40%）。', NOT_PROJ],
    ['a_ap', 'ammo', '徹甲弾', '🔷', 'uncommon', 300, { shieldMul: 1.9, 'defIgnore+': 0.1 }, null, 'シールドへのダメージ+90%・防御無視+10%。', GUNLIKE],
    ['a_reduced', 'ammo', '減装弾', '🪶', 'uncommon', 320, { recV: 0.7, recH: 0.7, bloomRec: 0.75, rpm: 1.08, dmg: 0.95 }, null, '縦の反動-30%・横の振れ-30%・連射速度+8%・ダメージ-5%。', GUNLIKE],
    ['a_match', 'ammo', 'マッチ弾', '🎯', 'uncommon', 320, { headMul: 1.2 }, null, 'ヘッドショット倍率+20%。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    ['a_toxic', 'ammo', '毒弾', '☠️', 'uncommon', 320, { 'elem': 'poison', 'elemChance+': 0.6 }, null, '60%で毒付与。', GUNLIKE],
    ['a_sabot', 'ammo', 'サボット弾', '📏', 'rare', 360, { 'defIgnore+': 0.25, range: 1.25 }, null, '防御無視+25%・射程+25%。矢や擲弾などを撃ち出す武器は弾速+25%。', GUNLIKE],
    ['a_explo', 'ammo', '炸裂弾頭', '💥', 'epic', 520, { 'explo+': 0.35 }, null, '敵に命中すると小爆発が起きる（半径1.6m・弾のダメージの35%）。', NOT_PROJ],
    ['a_rico', 'ammo', '跳弾弾', '↪️', 'rare', 380, { 'ricochet+': 0.35 }, null, '35%で近くの敵へ跳弾。', NOT_PROJ],
    ['a_silver', 'ammo', '銀の弾丸', '🥈', 'rare', 400, { 'eliteDmg+': 0.25 }, null, '精鋭・ボスへのダメージ+25%。', GUNLIKE],
    ['a_slug', 'ammo', 'スラッグ弾', '⚫', 'rare', 380, { 'slug+': 1 }, null, '散弾を一発の重い弾に変える。射程・精度が大幅に向上。', SHOTGUN, 'ショットガン'],
    ['a_pierce', 'ammo', '貫通弾', '➶', 'rare', 420, { 'pierce+': 1 }, null, '敵を1体追加で貫通。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    ['a_bleed', 'ammo', '破砕弾', '🔨', 'rare', 380, { 'shred+': 1 }, null, '同じ敵に当て続けると、撃つたびに与ダメージ+3%（最大+30%）。連射の遅い武器ほど1発で多く進む。1.5秒当てないとリセット。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    // the enemy's defence (combat.js C.defK / C.defOnHit)
    ['a_hardcore', 'ammo', 'タングステン弾', '🔩', 'legendary', 650, { 'defIgnore+': 0.6 }, null, '防御無視+60%。', GUNLIKE],
    ['a_drill', 'ammo', '削岩弾', '⛏️', 'epic', 520, { 'gnaw+': 1, 'pierce+': 1 }, null, '当て続けるほど敵の防御力が下がる（1射で5%・最大50%・最後の命中から4秒）。連射の遅い武器ほど1発で多く下がる。敵を1体追加で貫通。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    ['o_reflex', 'optic', 'リフレックスサイト', '🟠', 'common', 190, { adsTime: 0.8 }, 'reflex', '等倍の照準器。ADS速度+20%。', GUNLIKE],
    ['o_marksman', 'optic', 'マークスマンスコープ', '🔍', 'rare', 400, { magnify: 3, headMul: 1.15, adsTime: 1.1 }, 'x3', '3倍。ヘッドショット倍率+15%・ADS速度-10%。ハンドガン・SMG・ショットガン・矢や擲弾などを撃ち出す武器には装着不可。', SCOPE_LONG],
    ['m_amp', 'muzzle', '増幅マズル', '🔊', 'uncommon', 250, { dmg: 1.1, recoil: 1.2 }, 'amp', 'ダメージ+10%・反動+20%。', GUNLIKE],
    ['b_ceramic', 'barrel', 'セラミックバレル', '🏺', 'uncommon', 290, { spread: 0.7, range: 1.2 }, null, '腰だめ射撃の拡散-30%・射程+20%。矢や擲弾などを撃ち出す武器は弾速+20%。', GUNLIKE],
    ['g_belt', 'mag', '給弾ベルト', '🎗️', 'rare', 360, { mag: 1.4, 'stowMag+': 0.3 }, 'belt', '装弾数+40%。この武器をしまっている間、毎秒装弾数の30%の弾が補充される。', GUNLIKE],
    ['u_handstop', 'under', 'ハンドストップ', '🖐️', 'common', 190, { recFirst: 0.6, recV: 0.92, bloomRec: 0.85 }, 'handstop', '撃ち始めの数発の跳ね上がり-40%・縦の反動-8%。', GUNLIKE],
    ['k_cheek', 'stock', 'チークレスト', '🧣', 'uncommon', 250, { recV: 0.75, recRet: 1.4, bloomRec: 0.9 }, 'cheek', '縦の反動-25%・撃ち止めた後に照準が戻る速さ+40%。', GUNLIKE],
    ['a_tracer', 'ammo', '曳光弾', '✨', 'common', 230, { 'tracer+': 0.08 }, null, '当てた敵が受けるダメージ+8%（3秒）。', GUNLIKE],
    ['a_hunter', 'ammo', '狩猟弾', '🏹', 'rare', 380, { 'firstHit+': 0.6 }, null, 'まだ攻撃していない敵への最初の1射、ダメージ+60%。', SEMI, '1発ずつ撃つ武器'],
    ['t_match', 'trigger', '競技用トリガー', '🏁', 'uncommon', 280, { 'headRush+': 0.25 }, null, 'ヘッドショットを当てると2秒間、連射速度+25%。グレネードランチャー・ロケットカービンには装着不可。', DIRECT],
    ['t_hair', 'trigger', 'ヘアトリガー', '☝️', 'common', 200, { rpm: 1.12 }, null, '連射速度+12%。', GUNLIKE],
    ['t_auto', 'trigger', 'フルオート化キット', '🔁', 'rare', 450, { 'auto+': 1, rpm: 1.15 }, null, 'セミオート武器をフルオート化・連射速度+15%。', SEMI, '1発ずつ撃つ武器'],
    ['t_bolt', 'trigger', 'ラピッドボルト', '🔩', 'rare', 380, { rpm: 1.3 }, null, '連射速度+30%。', (w) => w.rpm < 160, '連射の遅い武器'],
    ['t_crit', 'trigger', '殺し屋のトリガー', '💢', 'epic', 500, { critChance: 0.2, 'critMul+': 0.3 }, null, '会心率+20%・会心ダメージ+30%。', GUNLIKE],
    // (these four, and b_blast further down, fit a handful of guns only - two each, the launcher's barrel seven: rare finds that change the gun)
    ['t_charge', 'trigger', 'チャージコイル', '🔋', 'legendary', 650, { charge: 0.3 }, null, 'チャージ時間-70%。', (w) => !!w.charge, 'レールガン'],
    ['t_spin', 'trigger', 'プレスピンモーター', '🌀', 'legendary', 650, { spinup: 0.1, rpm: 1.2 }, null, '回転開始時間-90%・連射速度+20%。', (w) => !!w.spinup, 'ガトリング'],
    ['g_fuel', 'mag', '大型燃料タンク', '🛢️', 'legendary', 650, { mag: 2.5, dmg: 1.15 }, 'tank', '燃料容量+150%・ダメージ+15%。', (w) => !!w.flame, '火炎放射器'],
    ['m_nozzle', 'muzzle', '拡散ノズル', '🌬️', 'legendary', 650, { range: 1.6, dmg: 1.25 }, 'nozzle', '火炎射程+60%・ダメージ+25%。', (w) => !!w.flame, '火炎放射器'],
    // 属性コア (element.js): the gun's hits carry the element, and its own attacks take elDmg+ more 属性ダメージ (combat.js info.elBonus). Not on a gun born with one
    ['c_fire', 'core', '炎の属性コア', '🔥', 'epic', 520, { el: 'fire', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が炎属性になる。炎属性ダメージ+15%。', NOEL],
    ['c_water', 'core', '水の属性コア', '💧', 'epic', 520, { el: 'water', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が水属性になる。水属性ダメージ+15%。', NOEL],
    ['c_ice', 'core', '氷の属性コア', '❄️', 'epic', 520, { el: 'ice', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が氷属性になる。氷属性ダメージ+15%。', NOEL],
    ['c_volt', 'core', '雷の属性コア', '⚡', 'epic', 520, { el: 'volt', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が雷属性になる。雷属性ダメージ+15%。', NOEL],
    ['c_wind', 'core', '風の属性コア', '🌪️', 'epic', 520, { el: 'wind', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が風属性になる。風属性ダメージ+15%。風は敵に付いた属性を周囲へ広げる。', NOEL],
    ['c_earth', 'core', '地の属性コア', '🪨', 'epic', 520, { el: 'earth', 'elDmg+': 0.15 }, null, '銃・近接武器の攻撃が地属性になる。地属性ダメージ+15%。地は敵に付いた属性で結晶を作る。', NOEL],
    ['b_blast', 'barrel', '高圧発射筒', '🎇', 'legendary', 650, { 'explodeR+': 2, dmg: 1.25 }, null, '爆発半径+2m・ダメージ+25%。', (w) => !!(w.proj && w.proj.explode), 'グレネードランチャー・ロケットカービン'],
    // レジェンダリー: each slot gets one (2026-11)
    // one sight of two powers (weapons.js W.varioFlip; magnify: the nearer, vario+: the farther)
    ['o_vario', 'optic', '可変スコープ', '🔭', 'epic', 520, { magnify: 2, 'vario+': 6, headMul: 1.25, adsTime: 1.15 }, 'vario', '2倍と6倍を切り替えられる。ヘッドショット倍率+25%・ADS速度-15%。ハンドガン・SMG・ショットガン・矢や擲弾などを撃ち出す武器には装着不可。', SCOPE_LONG],
    ['m_duck', 'muzzle', 'ダックビルチョーク', '💨', 'uncommon', 300, { 'duck+': 1 }, 'duck', '散弾の広がりが横2倍・縦半分になる。スラッグ弾を装着している間は効果なし。', SHOTGUN, 'ショットガン'],
    ['b_water', 'barrel', '水冷ジャケット', '💧', 'rare', 380, { 'warm+': 0.3 }, null, '撃ち続けると3秒かけて連射速度が上がる（最大+30%）。', KIND('lmg', 'minigun'), 'LMG・ガトリング'],
    ['g_hot', 'mag', '強装マガジン', '💥', 'epic', 520, { 'lastK+': 1 }, 'hot', '残り4分の1の弾のダメージが2倍。装弾数3以下の武器には装着不可。', (w) => GUNLIKE(w) && (w.mag || 0) >= 4],
    ['g_loader', 'mag', 'スピードローダー', '⏩', 'rare', 380, { 'emptyLoad+': 0.45 }, 'loader', '撃ち切ってからのリロード時間-45%。', KIND('revolver'), 'リボルバー'],
    ['k_buffer', 'stock', '油圧バッファー', '🔩', 'epic', 520, { recV: 0.85, 'recSettle+': 0.1 }, 'buffer', '縦の反動-15%。撃ち続けるほど反動が弱くなる（1発につき-10%・最大-65%）。', AUTO, '連射する武器'],
    ['a_prox', 'ammo', '近接信管', '📡', 'rare', 380, { 'prox+': 2 }, null, '擲弾が敵の2m以内を通ると爆発する。', KIND('gl'), 'グレネードランチャー'],
    ['o_seer', 'optic', '千里眼', '👁️', 'legendary', 680, { 'adsCrit+': 0.3, 'xray+': 1 }, 'seer', 'ADS中、壁越しに敵の姿が光って見える。ADS中、会心率+30%。', GUNLIKE],
    ['m_hush', 'muzzle', '暗殺者の消音器', '🤐', 'legendary', 650, { recV: 0.85, recH: 0.85, bloomRec: 0.85, 'hush+': 0.5, 'mute+': 1 }, 'supp2', '敵に銃声がまったく聞こえない。敵を倒すと2秒間透明になる（6秒に1回）。透明の間と敵に見られていない間、ダメージ+50%。縦の反動-15%・横の振れ-15%。', NOT_PROJ],
    ['b_star', 'barrel', '隕鉄のバレル', '🌠', 'legendary', 680, { dmg: 1.25, 'noFall+': 1 }, null, 'ダメージ+25%。距離によるダメージの減衰がなくなる。', NOT_PROJ],
    ['u_twin', 'under', '副砲', '🎯', 'legendary', 650, { 'underGL+': 1 }, 'gyro', '10発撃つごとに照準の先へ小型の擲弾を自動で撃ち出す。', GUNLIKE],
    ['k_gale', 'stock', '羽根の銃床', '💨', 'legendary', 620, { 'galeFire+': 1 }, 'skel', '移動速度がナイフを持っている時と同じになる。ADS中も移動速度が落ちない。移動中・空中でも弾の拡散が増えない。', GUNLIKE],
    ['a_chain', 'ammo', '連鎖弾', '🔗', 'legendary', 650, { 'chainKill+': 0.2 }, null, '敵を倒すと、その敵の最大HPの20%のダメージが12m以内の敵3体へ走る。それで倒れた敵からも連鎖する。', NOT_PROJ],
    ['t_magic', 'trigger', '魔弾のトリガー', '🔮', 'legendary', 650, { critChance: 0.25, 'critChain+': 3 }, null, '会心率+25%。会心時、次の射撃も必ず会心になる（最大3回連続）。', GUNLIKE],
    // ミシック
    ['c_chaos', 'core', '混沌の属性コア', '🌈', 'mythic', 1400, { 'chaos+': 1, 'elDmg+': 0.4 }, null, '命中のたびに武器（銃・近接）の属性が敵に付いている属性と反応する属性へ切り替わる。全属性ダメージ+40%。', NOEL],
    ['g_eternal', 'mag', '永久マガジン', '🔄', 'mythic', 1400, { 'noReload+': 1 }, 'infdrum', 'リロードがなくなる。構えている間、毎秒装弾数の35%ずつ自動で補充される。', GUNLIKE],
    ['a_soul', 'ammo', '魂喰らいの弾', '👻', 'mythic', 1400, { 'soulAmmo+': 1 }, null, 'この武器で倒すたびに、エリア内で与ダメージ+1.5%（最大+60%）。次のエリアには半分を持ち越す。', GUNLIKE],
    ['o_god', 'optic', '神の眼', '🌟', 'mythic', 1400, { adsTime: 0.77, 'godEye+': 1 }, 'god', 'ADS中、敵の弱点（頭）が光って見える。ADS中の弱点への命中は必ず会心。ADS速度+23%。', GUNLIKE],
    ['t_time', 'trigger', '時計仕掛けのトリガー', '⏳', 'mythic', 1400, { 'echoShot+': 1 }, null, '撃った弾が0.5秒後に同じ軌道でもう一度飛ぶ（ダメージ60%）。', GUNLIKE],
  ];
  const ATTACHMENTS = AT.map(([id, slot, name, icon, rarity, price, mods, visual, desc, compat, only]) => ({ id, slot, name, icon, rarity, price, mods, visual, desc, compat, only: only || null, kind: 'attachment' }));
  G.ATT_SLOTS = SLOT;
  G.ATTACHMENTS = ATTACHMENTS;
  G.ATT_BY_ID = Object.fromEntries(ATTACHMENTS.map((a) => [a.id, a]));
  // One given with a class's starting kit (classes.js CL.kit, meta.js M.kit): the same part in everything (its picture too: it is made upon
  // it), but worth nothing. It has an id of its own (the part's with '~k'), so it stays what it is in the bag, on another weapon, on the
  // ground, in a save and with a friend. In no list: not in shops, chests or the codex. G.attBase: the id of the part it is
  for (const a of ATTACHMENTS) G.ATT_BY_ID[a.id + '~k'] = Object.assign(Object.create(a), { id: a.id + '~k', of: a.id, price: 0, given: true });
  G.kitAtt = (id) => (G.ATT_BY_ID[id + '~k'] ? id + '~k' : id);
  G.attBase = (id) => (G.ATT_BY_ID[id] && G.ATT_BY_ID[id].of) || id;
  // does this attachment fit this weapon? (the kind of gun; a melee weapon takes a 属性コア only, and the weapon itself: one that carries an element of its own,
  // born with it or, in an older run, given one of its own, takes no 属性コア). Takes a weapon or a weapon definition.
  G.ownEl = (w) => !!w && !!(w.el || (w.def && w.def.el));
  // a gun with no magazine, kept in check by its heat (無尽: weapons.js W.HEAT); takes a weapon or a definition
  G.heatGun = (w) => { const d = w && (w.def || w); return !!d && d.trait === 'eternal'; };
  // the sockets a weapon has: none on a rocket launcher and on bare hands, the 属性コア's on a melee weapon, all nine on any other gun
  G.attSlots = (w) => { const d = w && (w.def || w); return !d || d.one || d.id === (G.BARE_MELEE || 'fists') ? [] : d.kind === 'melee' ? ['core'] : Object.keys(SLOT); };
  G.attOk = function (a, w) {
    if (!a || !w) return false;
    const d = w.def || w;
    if (d.one) return false; // (a rocket launcher takes none)
    if (d.kind === 'melee' && (a.slot !== 'core' || d.id === (G.BARE_MELEE || 'fists'))) return false; // (a melee weapon has the 属性コア socket only; bare hands have none)
    if (!a.compat(d)) return false;
    if (a.slot === 'core' && (w.el || d.el)) return false;
    if (a.slot === 'mag' && G.heatGun(d)) return false; // (無尽 has no magazine and no reload: nothing goes in the magazine's socket)
    return true;
  };

  // ---------- melee weapons (slot 3) ----------
  // dmg: light swing, swing: seconds per light swing, range: reach (m), arc: min dot to hit (lower = wider),
  // heavy: [dmg multiplier, wind-up s, recovery s], moveMul: movement while wielded, model: viewmodel shape
  // guard: [share of damage cut, how much damage it can cut before it runs dry (its own number, whatever your HP), half-angle of the front it covers (deg)]; none = cannot guard
  // (2026-12-18: a shield holds far more than anything else - the least of them 130, the most of the rest 85; the shields up by a fifth to a quarter, the hammers and the axe down)
  const MPRICE = { common: 700, uncommon: 1000, rare: 1500, epic: 2200, legendary: 3200, mythic: 6500 };
  const MCAT = { fist: '格闘', knife: 'ナイフ', blade: '刀剣', axe: '斧', blunt: '打撃', mace: '盾＆メイス', spear: '長柄', scythe: '大鎌' };
  const ML = [
    // the starting melee weapon. Same overall strength as the old bare fists (light DPS ~67, heavy ~73/s, same move speed: the top tier, 1.00):
    // a little more reach and faster swings, but a narrower arc, lighter knockback and smaller hits
    ['m_basic', 'サバイバルナイフ', '🔪', 'common', 'knife', { guard: [0.4, 35, 50], dmg: 20, swing: 0.3, range: 2.5, arc: 0.66, heavy: [2.75, 0.34, 0.41], moveMul: MOVE.light, knock: 3 }, null, 'sknife', '最初から持っている頑丈なナイフ。素早い連撃。重撃で深く突き刺す。'],
    // bare hands when no melee weapon is held (weaker than the starting knife)
    ['fists', '素手', '👊', 'common', 'fist', { guard: [0.3, 25, 40], dmg: 12, swing: 0.38, range: 2.0, arc: 0.6, heavy: [2.2, 0.38, 0.45], moveMul: MOVE.light, knock: 3 }, null, 'fists', '近接武器を持たない素手。リーチが短く威力も控えめ。重撃でストレートを放てる。'],
    ['m_knife', 'コンバットナイフ', '🔪', 'common', 'knife', { guard: [0.3, 30, 45], dmg: 36, swing: 0.3, range: 2.5, arc: 0.62, heavy: [2.8, 0.32, 0.4], moveMul: MOVE.light, knock: 3, critChance: 0.1 }, null, 'knife', '軍用の頑丈なナイフ。素早い連撃と高い機動力。'],
    ['m_kukri', 'ククリ', '🗡️', 'uncommon', 'knife', { guard: [0.4, 35, 50], dmg: 41, swing: 0.36, range: 2.6, arc: 0.55, heavy: [2.8, 0.36, 0.45], moveMul: MOVE.light, knock: 4, critChance: 0.15, critSlash: 0.5 }, null, 'kukri', '湾曲した刃で急所を裂く。会心時はもう一度斬りつける（ダメージ50%）。'],
    ['m_machete', 'マチェーテ', '🗡️', 'common', 'blade', { guard: [0.5, 50, 60], dmg: 50, swing: 0.44, range: 2.8, arc: 0.35, heavy: [2.6, 0.42, 0.5], moveMul: MOVE.normal, knock: 5 }, 'sweep', 'machete', '幅広の山刀。横薙ぎで複数の敵を巻き込む。'],
    ['m_katana', '打刀「時雨」', '⚔️', 'rare', 'blade', { guard: [0.65, 50, 55], dmg: 51, swing: 0.4, range: 3.0, arc: 0.5, heavy: [3.0, 0.3, 0.55], moveMul: MOVE.normal, knock: 4, critChance: 0.12 }, 'lunge', 'katana', '重撃は踏み込みの居合。一瞬で間合いを詰めて斬り抜ける。'],
    ['m_rapier', 'レイピア', '🤺', 'rare', 'blade', { guard: [0.45, 40, 40], dmg: 32, swing: 0.27, range: 3.2, arc: 0.75, heavy: [3.2, 0.3, 0.4], moveMul: MOVE.light, knock: 2, critChance: 0.3, headMul: 2.2 }, null, 'rapier', '細身の刺突剣。急所への突きに優れる。'],
    ['m_axe', '戦斧', '🪓', 'uncommon', 'axe', { guard: [0.55, 60, 60], dmg: 69, swing: 0.62, range: 2.8, arc: 0.45, heavy: [3.0, 0.55, 0.65], moveMul: MOVE.heavy, knock: 9, shieldMul: 1.8 }, null, 'axe', '重い斧刃でシールドを叩き割る。'],
    ['m_hammer', 'ウォーハンマー', '🔨', 'rare', 'blunt', { guard: [0.6, 75, 65], dmg: 71, swing: 0.72, range: 2.7, arc: 0.4, heavy: [2.6, 0.62, 0.7], moveMul: MOVE.vheavy, knock: 14, shieldMul: 1.4 }, 'quake', 'hammer', '重撃で地面を叩いて周囲に衝撃波とスタンを起こす。'],
    ['m_spear', '長槍', '🔱', 'uncommon', 'spear', { guard: [0.5, 60, 50], dmg: 52, swing: 0.5, range: 4.3, arc: 0.82, heavy: [2.7, 0.45, 0.5], moveMul: MOVE.normal, knock: 7 }, 'pierceLine', 'spear', '長いリーチの刺突。直線上の敵をまとめて貫く。'],
    ['m_frost', '氷牙の短剣', '❄️', 'rare', 'knife', { guard: [0.3, 30, 45], dmg: 31, swing: 0.3, range: 2.5, arc: 0.6, heavy: [2.8, 0.32, 0.4], moveMul: MOVE.light, knock: 3, el: 'ice', iceSlow: 0.3 }, null, 'frostknife', '冷気の刃。斬るたびに敵を凍てつかせる。'],
    ['m_ember', '妖刀「緋桜」', '🔥', 'epic', 'blade', { guard: [0.5, 50, 55], dmg: 48, swing: 0.42, range: 3.0, arc: 0.45, heavy: [2.8, 0.42, 0.5], moveMul: MOVE.normal, knock: 5, el: 'fire', burn: true }, 'flameWave', 'emberblade', '燃え盛る刀身。重撃は前方へ炎の斬撃波を放つ。'],
    ['m_venom', '毒蛇の双短剣', '🐍', 'epic', 'knife', { dmg: 20, swing: 0.2, range: 2.4, arc: 0.6, heavy: [3.4, 0.28, 0.35], moveMul: MOVE.light, knock: 2, elem: 'poison', elemChance: 0.8 }, null, 'twin', '左右交互の超高速連撃。猛毒を重ねる。'],
    ['m_scythe', '死神の大鎌', '💀', 'epic', 'scythe', { guard: [0.4, 55, 75], dmg: 56, swing: 0.6, range: 3.4, arc: -0.1, heavy: [2.6, 0.5, 0.6], moveMul: MOVE.heavy, knock: 6, lifesteal: 0.01 }, 'reap', 'scythe', '周囲ほぼ全方位を刈り取る。与ダメージの1%を回復する。重撃はボス以外のHP25%以下の敵を即死させる。'],
    ['m_thunder', '大槌「鳴神」', '⚡', 'legendary', 'blunt', { guard: [0.55, 70, 60], dmg: 63, swing: 0.68, range: 2.9, arc: 0.4, heavy: [2.8, 0.55, 0.6], moveMul: MOVE.vheavy, knock: 12, el: 'volt', shieldMul: 2.0 }, 'thunder', 'thunder', '雷を纏う大槌。命中時40%で雷撃が連鎖。重撃は落雷を呼ぶ。'],
    ['m_devour', '神器「喰魂の大鎌」', '🌑', 'mythic', 'scythe', { guard: [0.35, 45, 75], dmg: 51, swing: 0.55, range: 3.6, arc: -0.15, heavy: [2.8, 0.45, 0.55], moveMul: MOVE.heavy, knock: 6 }, 'devour', 'scythe', '変異した敵を喰らうほど強くなる（エリア内で最大10層・1層につき+8%・HP1.5%回復）。'],
    ['m_midas', '神器「雷鳴の拳」', '⚡', 'mythic', 'fist', { guard: [0.7, 50, 50], dmg: 32, swing: 0.3, range: 2.5, arc: 0.6, heavy: [3.0, 0.35, 0.4], moveMul: MOVE.light, knock: 8, critChance: 0.15 }, 'stormfist', 'fists', '殴ると刻印1層・重撃は2層。5層で落雷。'],
    // shields: the left hand holds a shield, the right a short weapon. Built to hold the line; their attacks are modest
    ['m_woodshield', '木の円盾', '🛡️', 'common', 'blade', { guard: [0.64, 130, 64], dmg: 32, swing: 0.42, range: 2.5, arc: 0.5, heavy: [2.2, 0.4, 0.5], moveMul: MOVE.heavy, knock: 5 }, null, 'buckler', '木の板を張り合わせた小ぶりの盾。攻撃をしっかり受け止める。'],
    ['m_buckler', '騎士の円盾', '🛡️', 'uncommon', 'blade', { guard: [0.8, 170, 80], dmg: 36, swing: 0.42, range: 2.6, arc: 0.5, heavy: [2.4, 0.4, 0.5], moveMul: MOVE.heavy, knock: 6 }, 'bash', 'buckler', '小ぶりな円盾と片手剣。広い角度を受け止める。重撃は盾で殴りつけてスタンさせる。'],
    ['m_tower', '城壁の大盾', '🧱', 'rare', 'blunt', { guard: [0.92, 240, 70], dmg: 48, swing: 0.7, range: 2.6, arc: 0.4, heavy: [2.6, 0.6, 0.65], moveMul: MOVE.vheavy, knock: 12, shieldMul: 1.3 }, 'bash', 'tower', '身の丈ほどの鉄の大盾と短いハンマー。ほとんどの攻撃を受け止めるが、振りは重い。重撃は盾の体当たり。'],
    // a mace in the right hand, a round shield in the left: held up it can still strike (js/mace.js)
    ['m_mace', '教会のメイス', '🔨', 'common', 'mace', { guard: [0.62, 120, 64], dmg: 38, swing: 0.5, range: 2.5, arc: 0.45, heavy: [2.4, 0.5, 0.55], moveMul: MOVE.heavy, knock: 8 }, null, 'mace', '村の教会に掛かっていた鉄のメイスと木の盾。'],
    ['m_flange', 'フランジメイス', '🔨', 'uncommon', 'mace', { guard: [0.7, 140, 66], dmg: 38, swing: 0.5, range: 2.5, arc: 0.45, heavy: [2.4, 0.5, 0.55], moveMul: MOVE.heavy, knock: 9, shieldMul: 1.5 }, null, 'flange', '六枚の鉄の羽根が鎧を割る。'],
    ['m_mstar', 'モーニングスター', '🔨', 'rare', 'mace', { guard: [0.72, 150, 66], dmg: 38, swing: 0.5, range: 2.5, arc: 0.45, heavy: [2.4, 0.5, 0.55], moveMul: MOVE.heavy, knock: 8, critChance: 0.15 }, null, 'mstar', '棘の付いた鉄球が深く食い込む。'],
    ['m_silvermace', '銀のメイス', '🔨', 'epic', 'mace', { guard: [0.76, 160, 68], dmg: 39, swing: 0.48, range: 2.6, arc: 0.45, heavy: [2.4, 0.48, 0.55], moveMul: MOVE.heavy, knock: 9 }, 'silver', 'silvermace', '不死を退ける銀で鋳たメイス。'],
    ['m_crozier', '司教の権杖', '🔨', 'legendary', 'mace', { guard: [0.8, 180, 70], dmg: 41, swing: 0.48, range: 2.7, arc: 0.45, heavy: [2.5, 0.48, 0.55], moveMul: MOVE.heavy, knock: 10 }, 'toll', 'crozier', '司教が手にした金の権杖と白銀の盾。'],
    // the big wrenches: tools of iron, three blows in turn, and a machine struck with one is mended (js/wrench.js)
    ['m_wrench', 'パイプレンチ', '🔧', 'common', 'blunt', { guard: [0.5, 50, 58], dmg: 58, swing: 0.56, range: 2.6, arc: 0.42, heavy: [2.6, 0.5, 0.6], moveMul: MOVE.heavy, knock: 9 }, null, 'wrench', '太い管を回すための鋳鉄のレンチ。頭が重く、振り下ろすとよく響く。'],
    ['m_monkey', 'モンキーレンチ', '🔧', 'uncommon', 'blunt', { guard: [0.52, 55, 58], dmg: 58, swing: 0.54, range: 2.6, arc: 0.42, heavy: [2.6, 0.5, 0.6], moveMul: MOVE.heavy, knock: 9, shieldMul: 1.6 }, null, 'monkey', '重機の整備に使う大型のモンキーレンチ。'],
    ['m_chainwrench', 'チェーンレンチ', '🔧', 'rare', 'blunt', { guard: [0.54, 60, 60], dmg: 59, swing: 0.56, range: 2.8, arc: 0.4, heavy: [2.7, 0.5, 0.6], moveMul: MOVE.heavy, knock: 10, critChance: 0.14 }, null, 'chainwrench', '鎖を巻いて締め上げる配管工の道具。鋼の歯が深く食い込む。'],
    ['m_hydwrench', '油圧レンチ', '🔧', 'epic', 'blunt', { guard: [0.55, 65, 60], dmg: 61, swing: 0.56, range: 2.7, arc: 0.4, heavy: [2.7, 0.52, 0.6], moveMul: MOVE.heavy, knock: 11 }, 'press', 'hydwrench', '橋桁のボルトを締める油圧式のレンチ。'],
    ['m_spanner', '造船所の大スパナ', '🔧', 'legendary', 'blunt', { guard: [0.58, 75, 62], dmg: 64, swing: 0.58, range: 2.9, arc: 0.4, heavy: [2.8, 0.52, 0.6], moveMul: MOVE.heavy, knock: 13, shieldMul: 1.4 }, 'dismantle', 'spanner', '船の推進軸を締めた鍛鋼の大スパナ。'],
    ['m_kusanagi', '神器「天叢雲」', '🌀', 'mythic', 'blade', { guard: [0.6, 60, 60], dmg: 48, swing: 0.38, range: 3.2, arc: 0.5, heavy: [3.2, 0.5, 0.5], moveMul: MOVE.normal, knock: 5, critChance: 0.15 }, 'iai', 'katana', '雲を裂いたと伝わる神剣。重撃は居合：前方20mの敵を一瞬で斬り抜ける。0.6秒後にまとめて大ダメージを与える。'],
    ['m_abyss', '神器「深淵の槍」', '🔱', 'mythic', 'spear', { guard: [0.5, 60, 50], dmg: 43, swing: 0.5, range: 4.4, arc: 0.82, heavy: [2.6, 0.45, 0.5], moveMul: MOVE.normal, knock: 7 }, 'abyssSpear', 'spear', '深淵の底で鍛えられた投げ槍。重撃で投げると刺さった地点に重力場ができる。もう一度重撃で手元へ呼び戻して通り道の敵を貫く。'],
    ['m_holy', '聖剣「黎明」', '✨', 'legendary', 'blade', { guard: [0.55, 65, 60], dmg: 53, swing: 0.4, range: 3.2, arc: 0.45, heavy: [2.6, 0.38, 0.45], moveMul: MOVE.normal, knock: 6, critChance: 0.1 }, 'beam', 'holy', '光の聖剣。重撃で貫通する光の斬撃を飛ばす。'],
    ['m_ram', '破城鎚', '🔨', 'legendary', 'blunt', { guard: [0.6, 85, 65], dmg: 65, swing: 0.76, range: 2.8, arc: 0.4, heavy: [2.8, 0.64, 0.7], moveMul: MOVE.vheavy, knock: 16, shieldMul: 1.6 }, 'breach', 'hammer', '城門を打ち破るための鉄の大槌。重撃が当たると、その敵に防御ダウン60%（8秒）。'],
  ];
  const MTRAIT = {
    sweep: '横薙ぎ：一度に8体まで当たる', lunge: '居合：重撃で前方へ踏み込む。踏み込みの間は無敵', quake: '地震：重撃で周囲5mに衝撃波（重撃の55%のダメージ・1.2秒スタン）', pierceLine: '貫通：直線上の敵をまとめて貫く',
    flameWave: '炎波：重撃で前方16mまで炎の斬撃波を放つ（重撃の70%のダメージ）', bash: '盾撃：重撃のスタンが1.4秒に延びる', devour: '喰魂：変異した敵を倒すたびにダメージ+8%・HP1.5%回復（エリア内で最大10層）', stormfist: '刻印：殴ると刻印（6秒）。5層で落雷。刻印の敵に拳の1000%・周囲5mに500%の雷ダメージ。ボス以外は0.6秒スタン', reap: '刈取：ほぼ全方位攻撃・与ダメージの1%を回復。重撃はボス以外のHP25%以下の敵を即死', thunder: '落雷：命中時40%で雷撃が近くの敵2体へ連鎖（重撃は必ず）。重撃で前方の敵4体に落雷', beam: '光刃：重撃で前方28mまで貫く光の斬撃を飛ばす（重撃の120%のダメージ）',
    iai: '居合：重撃で前方20mを斬り抜けて0.6秒後にまとめて大ダメージ', breach: '破城：重撃が当たった敵に防御ダウン60%（8秒）', silver: '銀：不死の敵へのダメージ+50%', toll: '鐘：重撃で周囲5mに衝撃波（ダメージは重撃の50%）', press: '油圧：重撃が当たった地点の周囲3mに衝撃波（ダメージは重撃の50%）', dismantle: '分解：当てるたびに防御ダウン6%（6秒・最大5回）', abyssSpear: '深淵の槍：重撃で投げて重力場・もう一度重撃で呼び戻して貫く',
  };
  // What else the numbers of a weapon do, beside its trait: a line each ({ i: its picture, t }), read from the same numbers the fight uses. Every
  // screen that tells of a weapon tells these (tests/armtext_check.js: no number that works goes unsaid)
  G.armPoints = function (d) {
    d = d && (d.def || d); if (!d) return []; const L = [], W = G.weapons || {}, up = (v) => Math.round((v - 1) * 100), add = (i, t) => L.push({ i, t });
    if (d.kind === 'melee') {
      if (d.mcat === 'mace') {
        const M = G.Mace || {};
        add('🛡️', `近接防御中も攻撃できる（ダメージ${Math.round((W.MACE_GUARD || 0) * 100)}%）`);
        add('🔨', `連撃の3段目は周囲${M.SLAM}mの敵にも当たる`);
        add('💥', '近接防御で防ぐほど次の重撃のダメージ上昇（最大+100%）');
      }
      if (G.Wrench && G.Wrench.is(d)) add('🔧', '技師の機械を殴ると修理');
      if (d.shieldMul > 1) add('🛡️', `シールドへのダメージ+${up(d.shieldMul)}%`);
      if (d.critChance) add('🎯', `会心率+${Math.round(d.critChance * 100)}%`);
      if (d.headMul > 1.55) add('💀', `ヘッドショット倍率${d.headMul}倍`);
      return L;
    }
    if (d.pierce && d.trait !== 'pierce') add('➶', d.pierce >= 90 ? '当たった敵を全て貫通する' : `敵を${d.pierce + 1}体まで貫通する`);
    if (d.chain) add('⛓️', `命中時に雷撃が近くの敵${d.chain}体へ連鎖（弾のダメージの60%）`);
    if (d.charge) add('🔋', `${+d.charge.toFixed(2)}秒ためて発射する`);
    if (d.spinup) add('🌀', `撃ち始めるまで${d.spinup}秒`);
    if (d.shieldMul > 1) add('🛡️', `シールドへのダメージ+${up(d.shieldMul)}%`);
    if (d.pull) add('🪝', '当てた敵を引き寄せて0.8秒スタン。ボスには無効');
    if (d.arch === 'nail') add('📌', '刺さった釘1本につき敵の被ダメージ+3%（最大5本・8秒）');
    if (d.arch === 'rocket') add('💥', `爆発半径${d.proj.explode}m`);
    if (d.arch === 'carbine') add('💥', `爆発半径${d.proj.explode}m・周囲の敵にはダメージの${Math.round(d.proj.rim * 100)}%`);
    return L;
  };
  // all of it as lines of text, the trait first
  G.armSays = function (d) {
    d = d && (d.def || d); if (!d) return []; const T = d.kind === 'melee' ? null : G.traitInfo(d);
    return (T ? [`${T.icon} ${T.name}：${T.desc}`] : d.traitDesc ? ['✦ ' + d.traitDesc] : []).concat(G.armPoints(d).map((p) => `${p.i} ${p.t}`));
  };
  // (a row's dmg is the weapon at common strength; its rarity's step is multiplied in here, nums.js G.Nums.ARMS)
  // the effect line: the trait's text, then what a row's own numbers do on a hit (追い斬り, a status) - read from those numbers
  // (an element of its own: el - what it lays, burn - it sets foes alight, iceSlow - the slow of its ice; a status by chance: elem / elemChance)
  const mFx = (trait, s) => [trait && MTRAIT[trait], s.critSlash && `追い斬り：会心時にもう一度斬りつける（ダメージ${Math.round(s.critSlash * 100)}%）`,
    s.burn && '当てた敵を炎上させる', s.iceSlow && `この刃の氷は鈍化${Math.round(s.iceSlow * 100)}%`,
    s.elem && `命中時${Math.round(s.elemChance * 100)}%で${G.ELEM[s.elem].name}を付与`].filter(Boolean).join('。') || null;
  G.MELEE = ML.map(([id, name, icon, rarity, mcat, s0, trait, model, desc]) => { const s = Object.assign({}, s0, { dmg: Math.round(s0.dmg * G.Nums.arms(rarity)) }); return Object.assign({ id, name, icon, rarity, mcat, cat: MCAT[mcat], trait, traitDesc: mFx(trait, s), model, desc, kind: 'melee', price: id === 'fists' || id === 'm_basic' ? 0 : MPRICE[rarity] + Math.round(s.dmg / s.swing / 10) * 10, critChance: 0, headMul: 1.5, shieldMul: 1, lifesteal: 0, elem: null, elemChance: 0 }, s); });
  const MYTHM = { m_devour: 9500, m_midas: 6500, m_kusanagi: 9000, m_abyss: 9500 };
  for (const m of G.MELEE) if (MYTHM[m.id]) m.price = MYTHM[m.id];
  for (const m of G.MELEE) if (m.rarity === 'mythic') m.mythic = true;
  // 横薙ぎ (a wide blade), 貫通 (a long shaft) and 盾撃 (a shield) are what the weapon's form does, not a trait of its rarity: they are
  // left out of the traits a rarity is held to (kindTrait), and are still shown the same way on the weapon
  G.MELEE_KIND_TRAITS = ['sweep', 'pierceLine', 'bash'];
  for (const m of G.MELEE) if (G.MELEE_KIND_TRAITS.includes(m.trait)) m.kindTrait = true;
  G.MELEE_BY_ID = Object.fromEntries(G.MELEE.map((m) => [m.id, m]));
  // melee weapons born with an element (element.js): 焔刃 fire, 氷牙 ice, 鳴神 volt
  for (const [id, el] of [['m_ember', 'fire'], ['m_frost', 'ice'], ['m_thunder', 'volt']]) if (G.MELEE_BY_ID[id]) G.MELEE_BY_ID[id].el = el;
  G.DEFAULT_MELEE = 'm_basic';
  G.BARE_MELEE = 'fists';
  G.MELEE_BY_ID.fists.legacy = true;
  G.isDefaultMelee = (id) => id === G.DEFAULT_MELEE || id === 'fists';

  // A weapon raised a rarity by the whetstone (chisel.js): the same weapon - its name, form, firing, trait and the rest - at the higher
  // rarity. Its damage is its own lifted by the ratio of the two rarities' steps (nums.js), so a raised gun keeps whatever made it what
  // it was (no new roll); its price is that of its kind at the new rarity. One object per weapon and rarity, kept; .base is the weapon as
  // written above, .from its own rarity. The rarity given is the weapon's own or nothing: the weapon as written.
  const RAISED = new Map();
  G.armAt = function (d, rar) {
    const b = d && (d.base || d);
    if (!b || !rar || rar === b.rarity || !G.RARITY[rar]) return b;
    const key = `${b.kind}:${b.id}:${rar}`;
    let o = RAISED.get(key);
    if (o) return o;
    const k = G.Nums.arms(rar) / G.Nums.arms(b.rarity);
    o = Object.assign({}, b, { rarity: rar, from: b.rarity, base: b });
    delete o.mythic;
    if (b.kind === 'melee') {
      o.dmg = Math.round(b.dmg * k);
      o.price = MPRICE[rar] + Math.round(o.dmg / o.swing / 10) * 10;
      o.raised = o.price - (MPRICE[b.rarity] + Math.round(b.dmg / b.swing / 10) * 10);
    } else {
      o.dmg = b.dmg * k;
      o.price = Math.round((RPRICE[rar] + ((ARCH[b.arch] && ARCH[b.arch].price) || 0)) / 50) * 50;
      o.raised = o.price - Math.round((RPRICE[b.rarity] + ((ARCH[b.arch] && ARCH[b.arch].price) || 0)) / 50) * 50;
    }
    // (o.raised: what the raising added to its price - a weapon of the starting kit, worth nothing as it was given, is worth that much
    // once it is raised: pawn.js)
    RAISED.set(key, o);
    return o;
  };
  // what a weapon would cost, one that is worth nothing as it was given (the first pistol, the first knife) at its kind's price: what
  // mending and raising it are reckoned from (durability.js)
  G.armPriceOf = (d) => (!d ? 0 : d.price ? d.price : d.kind === 'melee' ? MPRICE[d.rarity] + Math.round(d.dmg / d.swing / 10) * 10 : Math.round((RPRICE[d.rarity] + ((ARCH[d.arch] && ARCH[d.arch].price) || 0)) / 50) * 50);
  // the rarity a weapon (or its definition) was raised to, to be kept with it; nothing for one as found
  G.armRar = (x) => { const d = x && (x.def || x); return d && d.from ? d.rarity : undefined; };
})();
