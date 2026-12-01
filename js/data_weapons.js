'use strict';
// Weapon archetypes, named weapon variants and attachments.
(function () {
  // How fast you move with a thing in hand (player.js: the base speeds x this). The plain knife is 1.00, the top: nothing in hand by itself
  // goes past it (only parts, blessings and classes do). Every weapon sits in a weight tier and takes the tier's number.
  // guns: swift (SMG), hand (one-handed), long (light long guns), heavyLong, big (sniper, rail, rocket, LMG), huge (the minigun);
  // melee: light (knives, rapier, fists), normal (blades, spears), heavy (axes, scythes, round shields), vheavy (hammers, the tower shield)
  const MOVE = (G.MOVE_TIER = { swift: 0.95, hand: 0.9, long: 0.85, heavyLong: 0.8, big: 0.75, huge: 0.65, light: 1.0, normal: 0.97, heavy: 0.94, vheavy: 0.9 });
  const ARCH = {
    pistol: { cat: 'ハンドガン', icon: '🔫', dmg: 24, rpm: 400, mag: 14, reload: 1.25, auto: false, spread: 1.5, adsSpread: 0.3, recoil: 1.3, zoom: 1.25, range: 45, headMul: 2.0, adsTime: 0.13, moveMul: MOVE.hand, sound: 'pistol', reloadSeq: 'mag', price: 0 },
    revolver: { cat: 'リボルバー', icon: '🔫', dmg: 64, rpm: 150, mag: 6, reload: 2.1, auto: false, spread: 1.8, adsSpread: 0.22, recoil: 3.4, zoom: 1.35, range: 60, headMul: 2.3, adsTime: 0.16, moveMul: MOVE.hand, sound: 'revolver', reloadSeq: 'cyl', price: 100 },
    smg: { cat: 'サブマシンガン', icon: '🔫', dmg: 15, rpm: 870, mag: 32, reload: 1.7, auto: true, spread: 2.6, adsSpread: 1.0, recoil: 0.65, zoom: 1.3, range: 30, headMul: 1.75, adsTime: 0.14, moveMul: MOVE.swift, sound: 'smg', reloadSeq: 'mag', price: 200 },
    rifle: { cat: 'アサルトライフル', icon: '🎯', dmg: 22, rpm: 630, mag: 30, reload: 2.0, auto: true, spread: 2.2, adsSpread: 0.28, recoil: 1.0, zoom: 1.5, range: 70, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, sound: 'rifle', reloadSeq: 'mag', price: 400 },
    burst: { cat: 'バーストライフル', icon: '🎯', dmg: 27, rpm: 900, burst: 3, burstDelay: 0.3, mag: 30, reload: 2.0, auto: false, spread: 2.0, adsSpread: 0.22, recoil: 0.9, zoom: 1.6, range: 75, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, sound: 'rifle', reloadSeq: 'mag', price: 400 },
    dmr: { cat: 'マークスマンライフル', icon: '🎯', dmg: 54, rpm: 300, mag: 15, reload: 2.2, auto: false, spread: 2.6, adsSpread: 0.1, recoil: 2.4, zoom: 1.6, range: 110, headMul: 2.2, adsTime: 0.24, moveMul: MOVE.heavyLong, sound: 'dmr', reloadSeq: 'mag', price: 500 },
    sniper: { cat: 'スナイパーライフル', icon: '🔭', dmg: 165, rpm: 46, mag: 5, reload: 2.8, auto: false, spread: 6, adsSpread: 0.0, recoil: 6, zoom: 1.6, range: 220, headMul: 2.5, adsTime: 0.3, moveMul: MOVE.big, pierce: 1, sound: 'sniper', reloadSeq: 'bolt', price: 700 },
    shotgun: { cat: 'ショットガン', icon: '💥', dmg: 12, pellets: 9, rpm: 72, mag: 6, reload: 2.5, auto: false, spread: 6.5, adsSpread: 5.0, recoil: 5, zoom: 1.15, range: 22, headMul: 1.5, adsTime: 0.18, moveMul: MOVE.long, sound: 'shotgun', reloadSeq: 'shells', price: 300 },
    autoshotgun: { cat: 'オートショットガン', icon: '💥', dmg: 9, pellets: 8, rpm: 220, mag: 10, reload: 2.6, auto: true, spread: 7, adsSpread: 5.5, recoil: 3, zoom: 1.15, range: 18, headMul: 1.4, adsTime: 0.2, moveMul: MOVE.heavyLong, sound: 'shotgun', reloadSeq: 'mag', autoShot: true, price: 600 },
    lmg: { cat: 'ライトマシンガン', icon: '🔫', dmg: 24, rpm: 680, mag: 100, reload: 4.0, auto: true, spread: 3, adsSpread: 0.6, recoil: 1.2, zoom: 1.45, range: 75, headMul: 1.8, adsTime: 0.32, moveMul: MOVE.big, sound: 'lmg', reloadSeq: 'box', price: 700 },
    minigun: { cat: 'ガトリング', icon: '🌀', dmg: 13, rpm: 1500, mag: 250, reload: 5.0, auto: true, spinup: 0.7, spread: 3.6, adsSpread: 2.4, recoil: 0.35, zoom: 1.1, range: 50, headMul: 1.5, adsTime: 0.4, moveMul: MOVE.huge, sound: 'minigun', reloadSeq: 'box', price: 1200 },
    crossbow: { cat: 'クロスボウ', icon: '🏹', dmg: 135, rpm: 80, mag: 5, reload: 2.2, auto: false, spread: 1.2, adsSpread: 0.0, recoil: 1.8, zoom: 1.6, range: 150, headMul: 2.5, adsTime: 0.2, moveMul: MOVE.long, proj: { kind: 'bolt', speed: 95, grav: 5 }, pierce: 2, sound: 'crossbow', reloadSeq: 'bolt', price: 600 },
    rocket: { cat: 'ロケットランチャー', icon: '🚀', dmg: 190, rpm: 55, mag: 3, reload: 3.0, auto: false, spread: 1, adsSpread: 0.2, recoil: 5, zoom: 1.6, range: 200, headMul: 1.0, adsTime: 0.35, moveMul: MOVE.big, proj: { kind: 'rocket', speed: 46, grav: 0, explode: 4.5 }, sound: 'rocket', reloadSeq: 'tube', price: 1400 },
    gl: { cat: 'グレネードランチャー', icon: '💣', dmg: 125, rpm: 110, mag: 6, reload: 2.8, auto: false, spread: 1, adsSpread: 0.3, recoil: 3, zoom: 1.3, range: 80, headMul: 1.0, adsTime: 0.25, moveMul: MOVE.heavyLong, proj: { kind: 'grenade', speed: 32, grav: 18, explode: 4, fuse: 1.6, bounce: true }, sound: 'gl', reloadSeq: 'cyl', price: 1100 },
    flame: { cat: 'フレイムスロワー', icon: '🔥', dmg: 9, rpm: 960, mag: 150, reload: 3.0, auto: true, spread: 8, adsSpread: 6, recoil: 0.1, zoom: 1.05, range: 10, headMul: 1.0, adsTime: 0.2, moveMul: MOVE.heavyLong, flame: true, element: 'fire', sound: 'flame', reloadSeq: 'tank', price: 900 },
    rail: { cat: 'レールガン', icon: '⚡', dmg: 320, rpm: 60, mag: 4, reload: 2.8, auto: false, charge: 0.7, spread: 0.5, adsSpread: 0, recoil: 7, zoom: 1.6, range: 250, headMul: 2.0, adsTime: 0.3, moveMul: MOVE.big, pierce: 99, shieldMul: 2.0, sound: 'rail', reloadSeq: 'cell', price: 1600 },
    nail: { cat: 'ネイルガン', icon: '📌', dmg: 17, rpm: 760, mag: 50, reload: 2.0, auto: true, spread: 2.4, adsSpread: 0.8, recoil: 0.5, zoom: 1.3, range: 60, headMul: 1.9, adsTime: 0.16, moveMul: MOVE.hand, proj: { kind: 'nail', speed: 140, grav: 3 }, sound: 'nail', reloadSeq: 'mag', price: 400 },
    harpoon: { cat: 'ハープーンガン', icon: '🪝', dmg: 110, rpm: 90, mag: 1, reload: 1.1, auto: false, spread: 1, adsSpread: 0.1, recoil: 3, zoom: 1.6, range: 70, headMul: 2.0, adsTime: 0.2, moveMul: MOVE.long, proj: { kind: 'harpoon', speed: 85, grav: 4 }, pull: true, sound: 'harpoon', reloadSeq: 'bolt', price: 700 },
    tesla: { cat: 'ライトニングガン', icon: '⚡', dmg: 15, rpm: 500, mag: 40, reload: 2.4, auto: true, spread: 1.0, adsSpread: 0.4, recoil: 0.5, zoom: 1.3, range: 28, headMul: 1.3, adsTime: 0.2, moveMul: MOVE.long, chain: 3, element: 'shock', elemChance: 0.35, shieldMul: 1.6, sound: 'tesla', reloadSeq: 'cell', price: 1000 },
  };
  const RPRICE = { common: 900, uncommon: 1350, rare: 2000, epic: 2900, legendary: 4100, mythic: 7000 };

  // [id, arch, name, rarity, mods, trait, finish, desc]
  const V = [
    ['starter', 'pistol', 'P9 サービスピストル', 'common', { dmg: 0.88, rpm: 0.9 }, null, 'black', '探索者に支給される標準拳銃。信頼性だけが取り柄。'],
    ['p_viper', 'pistol', 'ヴァイパー .45', 'common', { dmg: 1.1, rpm: 0.85, mag: 0.85 }, null, 'steel', '大口径の半自動拳銃。一発の重みがある。'],
    ['p_hornet', 'pistol', 'ホーネット M9A', 'uncommon', { auto: true, rpm: 1.5, dmg: 0.8, mag: 1.4 }, null, 'black', 'フルオート化された機関拳銃。'],
    ['p_ember', 'pistol', 'エンバーデリンジャー', 'rare', { dmg: 1.4, mag: 0.6 }, 'incendiary', 'brass', '命中した敵を燃やす装飾拳銃。'],
    ['p_mercy', 'pistol', 'マーシーストライク', 'epic', { dmg: 1.3, headMul: 1.3 }, 'execute', 'bone', '骨の握りの処刑用拳銃。'],
    ['p_twin', 'pistol', 'ツインウィスパー', 'legendary', { rpm: 1.6, dmg: 1.2, mag: 1.6 }, 'double', 'gold', '二連の銃身を持つ黄金の拳銃。'],
    ['r_judge', 'revolver', 'ジャッジ .44', 'uncommon', {}, null, 'steel', '重い一撃を叩き込む回転式拳銃。'],
    ['r_thunder', 'revolver', 'サンダーマグナム', 'rare', { dmg: 1.15 }, 'shock', 'black', '電撃弾を撃つ大型拳銃。'],
    ['r_reaper', 'revolver', 'リーパーズシックスシューター', 'epic', { dmg: 1.25, headMul: 1.25 }, 'killReload', 'bone', '骨の装飾の回転式拳銃。'],
    ['r_sun', 'revolver', 'サンセット', 'legendary', { dmg: 1.5, rpm: 1.2 }, 'explosiveRounds', 'gold', '炸裂弾を撃つ黄金の拳銃。'],
    ['s_wasp', 'smg', 'ワスプ SMG', 'common', { dmg: 0.69 }, null, 'black', '軽量で取り回しの良い短機関銃。'],
    ['s_vector', 'smg', 'ヴェクター K', 'uncommon', { rpm: 1.25, recoil: 0.8 }, null, 'tan', '反動抑制機構付きの高速連射SMG。'],
    ['s_frost', 'smg', 'フロストバイト', 'rare', { mag: 1.2 }, 'cryo', 'steel', '冷気弾を撃つ短機関銃。'],
    ['s_viper', 'smg', 'ブラッドヴァイパー', 'epic', { dmg: 1.2, rpm: 1.1 }, 'lifesteal', 'rust', '血の色に錆びた短機関銃。'],
    ['s_swarm', 'smg', 'スウォーム', 'legendary', { rpm: 1.35, mag: 1.6, dmg: 1.15 }, 'ricochet', 'gold', '弾をばら撒く黄金の短機関銃。'],
    ['a_ranger', 'rifle', 'レンジャー AR', 'common', { dmg: 0.65 }, null, 'black', '汎用性の高い突撃銃。'],
    ['a_warden', 'rifle', 'ウォーデン AR-7', 'uncommon', { dmg: 1.1, spread: 0.85 }, null, 'tan', '精度を高めた改良型ライフル。'],
    ['a_crusader', 'rifle', 'クルセイダー', 'rare', { dmg: 1.2, mag: 1.15 }, 'pierce', 'steel', '貫通弾を撃つ突撃銃。'],
    ['a_inferno', 'rifle', 'インフェルノ', 'rare', { rpm: 1.05 }, 'incendiary', 'rust', '焼夷弾仕様のライフル。'],
    ['a_venom', 'rifle', 'ヴェノムストライク', 'epic', { dmg: 1.2, rpm: 1.1 }, 'toxic', 'tan', '猛毒弾を連射する。'],
    ['a_oath', 'rifle', 'オースブレード', 'legendary', { dmg: 1.35, rpm: 1.15, mag: 1.35, recoil: 0.7 }, 'headhunter', 'gold', '反動を抑えた黄金の突撃銃。'],
    ['b_triad', 'burst', 'トライアド B3', 'uncommon', {}, null, 'black', '3点バーストの精密ライフル。'],
    ['b_hydra', 'burst', 'ヒュドラ', 'epic', { dmg: 1.25 }, 'chainHit', 'steel', '雷を帯びた3点バースト銃。'],
    ['b_tempest', 'burst', 'テンペスト', 'legendary', { burst: 5, dmg: 1.2, mag: 1.33 }, 'shock', 'gold', '5点バースト。嵐の如き連射。'],
    ['d_marksman', 'dmr', 'マークスマン DMR', 'uncommon', {}, null, 'tan', '中〜遠距離用の半自動狙撃銃。'],
    ['d_hawk', 'dmr', 'ホークアイ', 'rare', { dmg: 1.15, headMul: 1.15 }, null, 'black', '鷹の目のような精度。'],
    ['d_glacier', 'dmr', 'グレイシャー', 'epic', { dmg: 1.25 }, 'cryo', 'steel', '冷気弾で敵をフリーズさせる。'],
    ['d_saint', 'dmr', 'セインツヴァーディクト', 'legendary', { dmg: 1.4, rpm: 1.2 }, 'pierce', 'gold', '貫通弾を撃つ黄金の選抜射手銃。'],
    ['d_borer', 'dmr', 'ロックボアライフル', 'legendary', { dmg: 1.35, rpm: 1.1, headMul: 1.1 }, 'borer', 'steel', '岩をも穿つ重い弾を撃つ、鈍い鉄色の選抜射手銃。'],
    ['n_scout', 'sniper', 'スカウト SR', 'common', { dmg: 0.82, rpm: 1.15 }, null, 'tan', '軽量なボルトアクション式の狙撃銃。威力は控えめだが扱いやすい。'],
    ['n_longbow', 'sniper', 'ロングボウ SR', 'rare', {}, null, 'tan', 'ボルトアクション式の大口径狙撃銃。'],
    ['n_widow', 'sniper', 'ウィドウメイカー', 'epic', { dmg: 1.2, headMul: 1.2 }, 'execute', 'black', '弱った獲物を確実に仕留める。'],
    ['n_dragon', 'sniper', 'ドラゴンスレイヤー', 'legendary', { dmg: 1.5, rpm: 1.3, mag: 1.4 }, 'explosiveRounds', 'gold', '竜の鱗をも砕く炸裂弾。'],
    ['g_breacher', 'shotgun', 'ブリーチャー 12G', 'common', { dmg: 1.31 }, null, 'black', '近距離制圧用ポンプショットガン。'],
    ['g_brute', 'shotgun', 'ブルート', 'uncommon', { dmg: 1.15, pellets: 1.1 }, null, 'rust', '散弾を増量した重量級。'],
    ['g_dragon', 'shotgun', 'ドラゴンブレス', 'rare', {}, 'incendiary', 'steel', '焼夷散弾で敵を炎に包む。'],
    ['g_reaver', 'shotgun', 'リーヴァー', 'epic', { dmg: 1.2, rpm: 1.3 }, 'knockback', 'bone', '骨の銃床の重い散弾銃。'],
    ['g_doom', 'shotgun', 'ファイナルロア', 'legendary', { dmg: 1.4, pellets: 1.3, rpm: 1.25 }, 'lifesteal', 'gold', '黄金の重い散弾銃。'],
    ['x_striker', 'autoshotgun', 'ストライカー AS', 'rare', {}, null, 'black', 'フルオートで散弾をばら撒く。'],
    ['x_maelstrom', 'autoshotgun', 'メイルストロム', 'legendary', { dmg: 1.3, mag: 1.6 }, 'shock', 'gold', '電撃散弾の嵐。'],
    ['l_bulwark', 'lmg', 'ブルワーク LMG', 'rare', {}, null, 'tan', '100発の大容量で弾幕を張る。'],
    ['l_siege', 'lmg', 'シージラム', 'epic', { dmg: 1.2 }, 'pierce', 'steel', '貫通する重機関銃。'],
    ['l_wrath', 'lmg', 'ラースリピーター', 'legendary', { dmg: 1.25, rpm: 1.15 }, 'rampUp', 'gold', '黄金の重機関銃。'],
    ['m_cyclone', 'minigun', 'サイクロン', 'epic', {}, null, 'steel', '毎分1500発の回転機関砲。'],
    ['m_hell', 'minigun', 'ヘルグラインダー', 'legendary', { dmg: 1.3 }, 'incendiary', 'rust', '焼夷弾をばら撒く悪夢の兵器。'],
    ['c_hunter', 'crossbow', 'ハンターズリピーター', 'uncommon', {}, null, 'wood', '静かで強力な連射式クロスボウ。'],
    ['c_venom', 'crossbow', 'ヴァイパークロスボウ', 'rare', { dmg: 1.1 }, 'toxic', 'wood', '毒矢を放つ。'],
    ['c_storm', 'crossbow', 'サンダーボルトボウ', 'epic', { dmg: 1.2, mag: 1.4 }, 'chainHit', 'steel', '雷を帯びた連射式クロスボウ。'],
    ['c_sylv', 'crossbow', 'フォレストキングボウ', 'legendary', { dmg: 1.5, rpm: 1.3 }, 'homing', 'gold', '黄金の長弓型クロスボウ。'],
    ['k_bastion', 'rocket', 'バスティオン RL', 'rare', {}, null, 'tan', '対大型用のロケットランチャー。'],
    ['k_cluster', 'rocket', 'クラスター RL', 'epic', { mag: 1.34 }, 'cluster', 'steel', 'クラスター弾頭のロケットランチャー。'],
    ['k_meteor', 'rocket', 'シューティングスター', 'legendary', { dmg: 1.4, rpm: 1.4, mag: 1.67 }, 'homing', 'gold', '黄金のロケットランチャー。'],
    // (a grenade launcher fires the throwable picked with T, one of them a round: weapons.js W.shoot; the first time it is in your hands it brings some: W.glGift)
    ['q_thumper', 'gl', 'サンパー GL', 'uncommon', {}, null, 'tan', '選んでいるグレネードを弾として撃ち出す。弾は跳ね、敵に当たると炸裂する。初めて手にした時、フラググレネード12個が付いてくる。'],
    ['q_frost', 'gl', 'フロストストームランチャー', 'rare', {}, 'cryo', 'steel', '選んでいるグレネードを弾として撃ち出し、その爆発に冷気を乗せる。初めて手にした時、クライオグレネード18個が付いてくる。'],
    ['q_pandemonium', 'gl', 'パンデモニウム', 'legendary', { mag: 1.5, rpm: 1.3, dmg: 1.2 }, 'cluster', 'gold', '選んでいるグレネードを弾として撃ち出し、爆発のたびに子爆弾を撒く。初めて手にした時、フラググレネード24個が付いてくる。'],
    ['f_scorch', 'flame', 'スコーチャー', 'rare', {}, null, 'rust', '前方を焼き払うフレイムスロワー。'],
    ['f_phoenix', 'flame', 'フェニックスブレス', 'legendary', { dmg: 1.4, range: 1.3 }, 'lifesteal', 'gold', '黄金のフレイムスロワー。'],
    ['v_lance', 'rail', 'ランス RG', 'epic', {}, null, 'steel', '全てを貫く電磁投射砲。'],
    ['v_judgement', 'rail', 'サンダーパニッシュ', 'legendary', { dmg: 1.3, charge: 0.7 }, 'chainHit', 'gold', '貫いた全ての敵から雷撃が連鎖。'],
    ['t_rivet', 'nail', 'リベッター', 'common', { dmg: 0.7 }, null, 'rust', '工業用ネイルガンを改造した物。当たった釘は刺さったまま残り、敵の被ダメを上げる（1本+3%・最大5本）。'],
    ['t_impaler', 'nail', 'インペイラー', 'rare', { dmg: 1.25 }, 'pierce', 'black', '釘が敵を串刺しにする。'],
    ['h_whaler', 'harpoon', 'ホエーラー', 'uncommon', {}, null, 'wood', '敵を引き寄せる銛撃ち銃。'],
    ['h_leviathan', 'harpoon', 'リヴァイアサン', 'epic', { dmg: 1.4, mag: 3 }, 'shock', 'steel', '3連装の電撃銛。'],
    ['e_arc', 'tesla', 'アークスロワー', 'rare', {}, null, 'brass', '近くの敵へ電撃が連鎖する。'],
    ['e_zeus', 'tesla', 'ゼウスラース', 'legendary', { dmg: 1.4, chain: 2 }, 'chainHit', 'gold', '連鎖数+2。雷神の武器。'],
    ['a_vanguard', 'rifle', 'ヴァンガード', 'uncommon', { rpm: 1.15, dmg: 0.95, mag: 1.2 }, null, 'black', '高速連射型の突撃銃。'],
    ['s_ghost', 'smg', 'ゴースト SD', 'rare', { dmg: 1.1 }, 'silent', 'black', '一体型サプレッサー。射撃音とマズルフラッシュが小さい。'],
    ['d_sentinel', 'dmr', 'センチネル', 'rare', { mag: 1.4, rpm: 1.15 }, null, 'tan', '大容量マガジンの選抜射手銃。'],
    ['n_phantom', 'sniper', 'ファントム', 'epic', { rpm: 1.6, dmg: 0.85, mag: 1.6 }, 'pierce', 'black', 'セミオート狙撃銃。'],
    ['g_widow', 'shotgun', 'ダブルバレル', 'uncommon', { dmg: 1.35, rpm: 2.2, mag: 0.34 }, null, 'wood', '2連発の水平二連銃。'],
    ['p_cinder', 'pistol', 'シンダー', 'uncommon', { dmg: 1.1 }, 'incendiary', 'rust', '小型焼夷拳銃。'],
    // アーティファクト (mythic, deep shops / auctions only)
    ['y_midas', 'revolver', 'ゴールデンルール', 'mythic', { dmg: 1.4, rpm: 1.2 }, 'goldrush', 'gold', '撃つたびにコインを3枚弾丸に込める。コインがある限り威力2.2倍。'],
    ['y_echo', 'rifle', 'エコーアリア', 'mythic', { dmg: 1.3, rpm: 1.1, mag: 1.3 }, 'echo', 'gold', '4発ごとに、周囲の敵3体へ亡霊の弾が追撃する。'],
    ['y_maw', 'shotgun', 'ヴォイドイーター', 'mythic', { dmg: 1.35, pellets: 1.2 }, 'voidmaw', 'black', '命中した敵を手元へ引き寄せ、受けるダメージ+60%の刻印を刻む。'],
    ['y_hive', 'smg', 'クイーンズバズ', 'mythic', { dmg: 1.25, rpm: 1.1, mag: 1.5 }, 'hive', 'gold', '撃ち込んだ弾が敵に「蜂」を残す。蜂は3秒ごとに近くの別の敵へ飛び移って刺す（同時に最大12匹）。'],
    ['y_ruin', 'rocket', 'ドゥームズデイロア', 'mythic', { dmg: 1.5 }, 'ruin', 'black', '着弾点に3秒間ブラックホールを残し、敵を吸い寄せて最後に再び爆発する。'],
    ['y_eternal', 'lmg', 'エンドレスバレッジ', 'mythic', { dmg: 1.3, rpm: 1.1 }, 'eternal', 'gold', '撃ち続けて4秒たつと、リロードするまで弾が減らなくなる。'],
    ['y_moon', 'pistol', 'ムーンシャドウピストル', 'mythic', { dmg: 1.6, rpm: 1.1, mag: 1.5 }, 'moon', 'steel', '6発目ごとに必ずクリティカル・2体貫通・チルを付与する弾になる。クリティカルで倒すと、6発目までのカウントが2進む。'],
    ['y_crown', 'dmr', 'クラウンヴァーディクト', 'mythic', { dmg: 1.45, rpm: 1.15 }, 'crown', 'gold', 'ヘッドショットした敵に「王印」（受けるダメージ増加）。王印の敵が倒れると、周囲10mの敵全員に王印が移る。'],
    ['y_tide', 'shotgun', 'オーシャンロア', 'mythic', { dmg: 1.35, pellets: 1.2 }, 'tide', 'steel', '水属性の散弾。水が付いた敵を狙うと、散弾が全弾中心に収束する。'],
    ['y_storm', 'sniper', 'ヘヴンサンダーボウ', 'mythic', { dmg: 1.5, rpm: 1.25, mag: 1.4 }, 'stormcall', 'steel', 'ヘッドショットで天から雷が落ち、周囲5体へ連鎖する。'],
  ];
  const WEAPONS = [];
  const TRAITS = {
    incendiary: { icon: '🔥', name: 'インセンディアリー', desc: '命中時にバーンを付与' },
    cryo: { icon: '❄️', name: 'チル', desc: '命中時にチルを付与（スロウ→フリーズ）' },
    toxic: { icon: '☠️', name: 'トキシック', desc: '命中時にポイズンを付与（蓄積）' },
    shock: { icon: '⚡', name: 'ショック', desc: 'ショックを付与。シールドに追加ダメージ' },
    lifesteal: { icon: '🩸', name: 'ライフスティール', desc: 'ライフスティール+4%' },
    ricochet: { icon: '↪️', name: 'リコシェ', desc: '40%で近くの敵へ跳弾' },
    pierce: { icon: '➶', name: 'ピアース', desc: '敵を2体まで貫通する' },
    execute: { icon: '⚰️', name: 'エクセキュート', desc: 'HP20%以下の敵を即死させる（ボス除く）' },
    double: { icon: '👯', name: 'ツインショット', desc: '25%で弾が2発発射される' },
    killReload: { icon: '♻️', name: 'インスタントリロード', desc: '撃破すると即座にフルリロード' },
    explosiveRounds: { icon: '💥', name: 'エクスプローシブ', desc: '着弾時に小爆発' },
    headhunter: { icon: '🎯', name: 'ヘッドハンター', desc: 'ヘッドショットで弾薬2発回復' },
    chainHit: { icon: '⛓️', name: 'チェインライトニング', desc: '命中時に50%で雷撃が近くの敵へ連鎖' },
    knockback: { icon: '💨', name: 'インパクト', desc: '敵を大きくノックバックする' },
    rampUp: { icon: '📈', name: 'ヒートアップ', desc: '連射し続けると連射速度上昇（最大+60%）' },
    homing: { icon: '🧲', name: 'ホーミング', desc: '弾が敵を追尾する' },
    cluster: { icon: '🎆', name: 'クラスター', desc: '爆発時に子爆弾を撒く' },
    silent: { icon: '🤫', name: 'サイレント', desc: '射撃音とマズルフラッシュが小さく、銃声で敵が寄ってくる範囲が狭い' },
    goldrush: { icon: '🪙', name: 'ゴールデンルール', desc: '1発ごとにコイン3枚を消費して威力2.2倍' },
    echo: { icon: '👻', name: 'エコー', desc: '4発ごとに周囲3体へ追撃' },
    voidmaw: { icon: '🕳️', name: 'ヴォイドイーター', desc: '命中で引き寄せ＋受けるダメージ+60%の刻印' },
    stormcall: { icon: '🌩️', name: 'ヘヴンサンダー', desc: 'ヘッドショットで落雷が5体へ連鎖' },
    hive: { icon: '🐝', name: 'ハイヴ', desc: '命中した敵に蜂を残し、3秒ごとに別の敵へ飛び移って刺す（最大12匹）' },
    ruin: { icon: '🌀', name: 'ドゥームズデイ', desc: '着弾点に3秒間ブラックホールを残し、最後に再爆発' },
    eternal: { icon: '♾️', name: 'エンドレス', desc: '撃ち続けて4秒たつと、リロードまで弾が減らない' },
    moon: { icon: '🌙', name: 'ムーンシャドウ', desc: '6発目ごとに確定クリティカル・2体貫通・チル。クリティカルで倒すとカウント+2' },
    crown: { icon: '👑', name: 'クラウン', desc: 'ヘッドショットで王印。王印の敵が倒れると周囲10mの敵へ移る' },
    tide: { icon: '🌊', name: 'オーシャン', desc: '水属性。水が付いた敵には散弾が全弾収束' },
    borer: { icon: '⛏️', name: 'ロックボア', desc: '防御無視+25%。ヘッドショットのたびに防御ダウン10%（重なって最大30%、5秒）' },
  };
  for (const [id, arch, name, rarity, mods, trait, finish, desc] of V) {
    const A = ARCH[arch];
    const w = Object.assign({}, A, { id, arch, name, rarity, trait, finish, desc, kind: 'weapon' });
    for (const k in mods) {
      if (k === 'auto' || k === 'burst' || k === 'chain') w[k] = k === 'chain' ? (A.chain || 0) + mods[k] : mods[k];
      else if (k === 'pellets') w.pellets = Math.round((A.pellets || 1) * mods[k]);
      else if (k === 'mag') w.mag = Math.max(1, Math.round(A.mag * mods[k]));
      else if (k === 'charge') w.charge = A.charge * mods[k];
      else if (typeof A[k] === 'number') w[k] = A[k] * mods[k];
    }
    if (trait === 'pierce') w.pierce = Math.max(w.pierce || 0, 1) + 1;
    w.icon = A.icon;
    w.price = id === 'starter' ? 0 : Math.round((RPRICE[rarity] + A.price) / 50) * 50;
    WEAPONS.push(w);
  }
  // weapons born with an element (element.js): no 属性コア fits them
  // (the common guns are set to one standard: about 150 sustained DPS; a shotgun 170 with every pellet, a sniper rifle 120 on the body)
  // (a gun whose rounds burn, chill or shock is a gun of that element too: インセンディアリー fire, チル ice, ショック volt)
  const INNATE = { p_cinder: 'fire', n_dragon: 'fire', y_storm: 'volt', y_tide: 'water' };
  const TRAIT_INNATE = { incendiary: 'fire', cryo: 'ice', shock: 'volt' };
  for (const w of WEAPONS) { const el = INNATE[w.id] || TRAIT_INNATE[w.trait] || (w.arch === 'flame' ? 'fire' : w.arch === 'tesla' ? 'volt' : null); if (el) w.el = el; }
  const MYTH = { y_midas: 7000, y_echo: 8000, y_maw: 9000, y_storm: 12000, y_hive: 8000, y_ruin: 10000, y_eternal: 9000, y_moon: 7500, y_crown: 10000, y_tide: 9000 };
  for (const w of WEAPONS) if (MYTH[w.id]) w.price = MYTH[w.id];
  for (const w of WEAPONS) if (w.rarity === 'mythic') w.mythic = true; // (ミシック: the shop's アーティファクト shelf, alchemy and the parts read this flag)
  G.WEAPON_ARCH = ARCH;
  G.WEAPONS = WEAPONS;
  G.WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
  G.WEAPON_TRAITS = TRAITS;
  // what a grenade launcher brings the first time it is in your hands (weapons.js W.glGift): [throwable, how many]; once a gun, however it came
  G.GL_GIFT = { q_thumper: ['g_frag', 12], q_frost: ['g_cryo', 18], q_pandemonium: ['g_frag', 24] };

  // ---------- attachments ----------
  // slot: optic, muzzle, barrel, mag, under, stock, ammo, trigger
  // mods are multiplicative (x) unless key ends with '+' (additive)
  const SLOT = { optic: { name: 'オプティック', icon: '🔭' }, muzzle: { name: 'マズル', icon: '🔇' }, barrel: { name: 'バレル', icon: '📏' }, mag: { name: 'マガジン', icon: '📦' }, under: { name: 'アンダー', icon: '✊' }, stock: { name: 'ストック', icon: '🪵' }, ammo: { name: 'アモ', icon: '🔸' }, trigger: { name: 'トリガー', icon: '☝️' }, core: { name: '属性コア', icon: '🔮' } };
  const NOT_PROJ = (w) => !w.proj && !w.flame;
  const GUNLIKE = (w) => !w.flame;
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
  const AT = [
    // (the magnification while aiming is the sight's own: magnify on a scope; a dot sight does not magnify, the gun's iron sights' zoom stays)
    ['o_reddot', 'optic', 'レッドドット', '🔴', 'common', 200, { adsTime: 0.9 }, 'reddot', '等倍の照準器。ADS速度+10%。', GUNLIKE],
    ['o_holo', 'optic', 'ホロサイト', '⭕', 'uncommon', 260, { adsSpread: 0.85 }, 'holo', '等倍のホログラフィック照準器。ADS時の拡散-15%。', GUNLIKE],
    ['o_x2', 'optic', '2倍スコープ', '🔎', 'common', 220, { magnify: 2, adsTime: 1.08, adsSpread: 0.85 }, 'x2', '2倍。ADS時の拡散-15%、ADS速度-8%。（ハンドガン・SMG・ショットガン不可）', SCOPE],
    ['o_2x', 'optic', '2.5倍スコープ', '🔍', 'uncommon', 300, { magnify: 2.5, adsTime: 1.15, adsSpread: 0.75 }, 'x25', '2.5倍。ADS時の拡散-25%、ADS速度-15%。（ハンドガン・SMG・ショットガン不可）', SCOPE],
    ['o_4x', 'optic', '4倍スコープ', '🔭', 'rare', 380, { magnify: 4, adsTime: 1.3, adsSpread: 0.5, headMul: 1.08 }, 'x4', '4倍。ADS時の拡散-50%、ヘッドショット倍率+8%、ADS速度-30%。（ハンドガン・SMG・ショットガン、矢や擲弾などを撃ち出す武器は不可）', SCOPE_LONG],
    ['o_8x', 'optic', '8倍スナイパースコープ', '🔭', 'epic', 480, { magnify: 8, adsTime: 1.45, adsSpread: 0.3, headMul: 1.15 }, 'x8', '8倍。距離計付き。ADS時の拡散-70%、ヘッドショット倍率+15%、ADS速度-45%。（スナイパーライフル専用）', SNIPER],
    ['o_hunter', 'optic', 'ハンターズアイ', '👁️', 'epic', 520, { critChance: 0.08 }, 'hunter', 'クリティカル率+8%。等倍の照準器。', GUNLIKE],
    ['m_supp', 'muzzle', 'サプレッサー', '🔇', 'common', 220, { recV: 0.9, recH: 0.9, bloomRec: 0.9, range: 0.95 }, 'supp', '発射音を抑え、銃声で敵が寄ってくる範囲が狭くなる。縦の反動-10%、横の振れ-10%、射程-5%。', NOT_PROJ],
    ['m_comp', 'muzzle', 'コンペンセイター', '🔩', 'common', 200, { recH: 0.6, recV: 0.9, bloomRec: 0.75 }, 'comp', '横の振れ-40%、縦の反動-10%。', GUNLIKE],
    ['m_brake', 'muzzle', 'マズルブレーキ', '⚙️', 'uncommon', 260, { recV: 0.75, recKick: 0.7, bloomRec: 0.8, spread: 0.9 }, 'brake', '縦の反動-25%、銃の跳ね上がり-30%、拡散-10%。', GUNLIKE],
    ['m_choke', 'muzzle', 'フルチョーク', '🎯', 'uncommon', 240, { spread: 0.62, adsSpread: 0.62, range: 1.25 }, 'choke', '散弾の拡散-38%、射程+25%。', SHOTGUN],
    ['m_supp2', 'muzzle', 'プレシジョンサプレッサー', '🤫', 'rare', 380, { recV: 0.82, recH: 0.82, bloomRec: 0.82, dmg: 1.06 }, 'supp2', '発射音を消し、銃声で敵が寄ってくる範囲が狭くなる。ダメージ+6%、縦の反動-18%、横の振れ-18%。', NOT_PROJ],
    ['m_flash', 'muzzle', 'フラッシュハイダー', '✴️', 'common', 160, { recH: 0.85, bloomRec: 0.9, spread: 0.92 }, 'flash', 'マズルフラッシュを抑える。横の振れ-15%、拡散-8%。', GUNLIKE],
    ['b_long', 'barrel', 'ロングバレル', '📏', 'common', 220, { range: 1.4, dmg: 1.08, adsTime: 1.1 }, null, '射程+40%、ダメージ+8%、ADS速度-10%。', GUNLIKE],
    ['b_short', 'barrel', 'ショートバレル', '📐', 'common', 180, { adsTime: 0.8, moveMul: 1.05, spread: 1.1 }, null, 'ADS速度+20%、移動速度+5%、拡散+10%。', GUNLIKE],
    ['b_heavy', 'barrel', 'ヘビーバレル', '🧱', 'uncommon', 300, { dmg: 1.15, rpm: 0.92 }, null, 'ダメージ+15%、連射速度-8%。', GUNLIKE],
    ['b_fluted', 'barrel', 'フルートバレル', '🌀', 'uncommon', 300, { rpm: 1.1 }, null, '連射速度+10%。', GUNLIKE],
    ['b_match', 'barrel', 'マッチグレードバレル', '🎯', 'rare', 360, { spread: 0.7, adsSpread: 0.7 }, null, '拡散-30%。', GUNLIKE],
    ['b_rifled', 'barrel', 'エンハンスライフリング', '🧿', 'rare', 380, { headMul: 1.18 }, null, 'ヘッドショット倍率+18%。', GUNLIKE],
    ['b_master', 'barrel', 'マスタークラフトバレル', '⚜️', 'epic', 520, { dmg: 1.15, rpm: 1.08, spread: 0.85 }, null, 'ダメージ+15%、連射速度+8%、拡散-15%。', GUNLIKE],
    ['g_ext', 'mag', 'エクステンドマガジン', '📦', 'common', 220, { mag: 1.4 }, 'ext', '装弾数+40%。', GUNLIKE],
    ['g_drum', 'mag', 'ドラムマガジン', '🥁', 'uncommon', 320, { mag: 2.0, reload: 1.3, moveMul: 0.96 }, 'drum', '装弾数+100%、リロード時間+30%、移動速度-4%。', GUNLIKE],
    ['g_quick', 'mag', 'クイックマガジン', '⚡', 'common', 220, { reload: 0.7 }, 'quick', 'リロード時間-30%。', GUNLIKE],
    ['g_dual', 'mag', 'デュアルマガジン', '📚', 'uncommon', 280, { reload: 0.8, mag: 1.15 }, 'dual', 'リロード時間-20%、装弾数+15%。', GUNLIKE],
    ['g_bottom', 'mag', 'ボトムレスマガジン', '♾️', 'legendary', 650, { mag: 1.5, 'ammoSave+': 0.2 }, 'infdrum', '装弾数+50%、20%の確率で弾を消費しない。', GUNLIKE],
    ['u_vgrip', 'under', 'バーティカルグリップ', '✊', 'common', 200, { recV: 0.7, bloomRec: 0.8 }, 'vgrip', '縦の反動（撃つたびに上へ登る量）-30%。', GUNLIKE],
    ['u_agrip', 'under', 'アングルグリップ', '🤚', 'common', 200, { adsTime: 0.75 }, 'agrip', 'ADS速度+25%。', GUNLIKE],
    ['u_laser', 'under', 'タクティカルレーザー', '🔦', 'uncommon', 260, { spread: 0.65 }, 'laser', '腰だめ射撃の拡散-35%。', GUNLIKE],
    ['u_bipod', 'under', 'バイポッド', '🦵', 'uncommon', 240, { 'crouchRecoil+': 0.5 }, 'bipod', 'しゃがみ時の反動-50%。', GUNLIKE],
    ['u_stab', 'under', 'ジャイロスタビライザー', '🧭', 'rare', 380, { recV: 0.8, recH: 0.65, recStack: 0.85, bloomRec: 0.7, spread: 0.85 }, 'gyro', '縦の反動-20%、横の振れ-35%、連射での積み重なり-15%、拡散-15%。', GUNLIKE],
    ['k_light', 'stock', 'ライトストック', '🪶', 'common', 180, { moveMul: 1.06, adsTime: 0.9 }, 'light', '移動速度+6%、ADS速度+10%。', GUNLIKE],
    ['k_heavy', 'stock', 'ヘビーストック', '🪵', 'common', 200, { recStack: 0.55, recRet: 1.5, bloomRec: 0.75, moveMul: 0.97 }, 'heavy', '連射で反動が積み重なる量-45%、撃ち止めた後に照準が戻る量と速さ+50%、移動速度-3%。', GUNLIKE],
    ['k_tac', 'stock', 'タクティカルストック', '🛡️', 'uncommon', 260, { 'moveSpread+': -0.35 }, 'tac', '移動中の拡散-35%。', GUNLIKE],
    ['k_skel', 'stock', 'スケルトンストック', '🦴', 'rare', 340, { moveMul: 1.08, adsTime: 0.8, 'sprintFire+': 1 }, 'skel', '移動速度+8%、ADS速度+20%。撃った直後でもすぐスプリントに戻れる。', GUNLIKE],
    ['a_hollow', 'ammo', 'ホローポイントラウンド', '🔸', 'common', 240, { dmg: 1.12, shieldMul: 0.6 }, null, 'ダメージ+12%（シールドへは-40%）。', NOT_PROJ],
    ['a_ap', 'ammo', 'APラウンド', '🔷', 'uncommon', 300, { shieldMul: 1.9 }, null, 'シールドへのダメージ+90%。', GUNLIKE],
    ['a_fire', 'ammo', 'インセンディアリーラウンド', '🔥', 'uncommon', 320, { 'elem': 'fire', 'elemChance+': 0.3 }, null, '30%でバーン付与。', GUNLIKE],
    ['a_cryo', 'ammo', 'クライオラウンド', '❄️', 'uncommon', 320, { 'elem': 'frost', 'elemChance+': 0.3 }, null, '30%でチル付与。', GUNLIKE],
    ['a_toxic', 'ammo', 'ポイズンラウンド', '☠️', 'uncommon', 320, { 'elem': 'poison', 'elemChance+': 0.35 }, null, '35%でポイズン付与。', GUNLIKE],
    ['a_shock', 'ammo', 'ショックラウンド', '⚡', 'rare', 360, { 'elem': 'shock', 'elemChance+': 0.25, shieldMul: 1.3 }, null, '25%でショック付与、シールドへのダメージ+30%。', GUNLIKE],
    ['a_explo', 'ammo', 'エクスプローシブラウンド', '💥', 'epic', 520, { 'explo+': 1 }, null, '着弾時に小爆発（半径1.6m）。', NOT_PROJ],
    ['a_rico', 'ammo', 'リコシェラウンド', '↪️', 'rare', 380, { 'ricochet+': 0.35 }, null, '35%で近くの敵へ跳弾。', NOT_PROJ],
    ['a_silver', 'ammo', 'シルバーバレット', '🥈', 'rare', 400, { 'eliteDmg+': 0.25 }, null, 'エリート・ボスへのダメージ+25%。', GUNLIKE],
    ['a_slug', 'ammo', 'スラッグラウンド', '⚫', 'uncommon', 260, { 'slug+': 1 }, null, '散弾を一発の重い弾に変える（射程・精度大幅向上）。', SHOTGUN],
    ['a_pierce', 'ammo', 'ピアシングラウンド', '➶', 'rare', 420, { 'pierce+': 1 }, null, '敵を1体追加で貫通。', GUNLIKE],
    ['a_bleed', 'ammo', 'シュレッドラウンド', '🔨', 'uncommon', 280, { 'shred+': 1 }, null, '同じ敵に当て続けると、1発ごとに与ダメ+3%（最大+30%）。1.5秒当てないと元に戻る。', GUNLIKE],
    ['a_vamp', 'ammo', 'ヴァンパイアラウンド', '🦇', 'epic', 560, { 'lifesteal+': 0.03 }, null, 'ライフスティール+3%。', GUNLIKE],
    // the enemy's defence (combat.js C.defK / C.defOnHit)
    ['a_hardcore', 'ammo', 'ハードコアラウンド', '🔩', 'legendary', 650, { 'defIgnore+': 0.6 }, null, '防御無視+60%。', GUNLIKE],
    ['a_drill', 'ammo', 'ドリルラウンド', '⛏️', 'epic', 520, { 'gnaw+': 1 }, null, '当たるたび、その敵に防御ダウン3%（重なって最大30%、最後に当ててから4秒）。', GUNLIKE],
    ['o_reflex', 'optic', 'リフレックスサイト', '🟠', 'common', 190, { adsTime: 0.8, adsSpread: 0.9 }, 'reflex', '等倍の照準器。ADS速度+20%、ADS時の拡散-10%。', GUNLIKE],
    ['o_marksman', 'optic', 'マークスマンスコープ', '🔍', 'rare', 400, { magnify: 3, headMul: 1.12, adsSpread: 0.8, range: 1.15 }, 'x3', '3倍。射程+15%、ヘッドショット倍率+12%。（ハンドガン・SMG・ショットガン、矢や擲弾などを撃ち出す武器は不可）', SCOPE_LONG],
    ['m_amp', 'muzzle', 'アンプマズル', '🔊', 'uncommon', 250, { dmg: 1.1, recoil: 1.1 }, 'amp', 'ダメージ+10%、反動+10%。', GUNLIKE],
    ['b_ceramic', 'barrel', 'セラミックバレル', '🏺', 'uncommon', 290, { range: 1.2, spread: 0.85 }, null, '射程+20%、拡散-15%。', GUNLIKE],
    ['g_belt', 'mag', 'フィードベルト', '🎗️', 'rare', 360, { mag: 1.3, reload: 0.85 }, 'belt', '装弾数+30%、リロード時間-15%。', GUNLIKE],
    ['u_handstop', 'under', 'ハンドストップ', '🖐️', 'common', 190, { recFirst: 0.6, recV: 0.92, bloomRec: 0.85, spread: 0.92 }, 'handstop', '撃ち始め（最初の数発）の跳ね上がり-40%、縦の反動-8%、拡散-8%。', GUNLIKE],
    ['k_cheek', 'stock', 'チークレスト', '🧣', 'uncommon', 250, { adsSpread: 0.8, recRet: 1.25, recH: 0.88, bloomRec: 0.9 }, 'cheek', 'ADS時の拡散-20%、撃ち止めた後に照準が戻る量と速さ+25%、横の振れ-12%。', GUNLIKE],
    ['a_tracer', 'ammo', 'トレーサーラウンド', '✨', 'common', 230, { dmg: 1.06, 'eliteDmg+': 0.1 }, null, 'ダメージ+6%、エリート・ボスへのダメージ+10%。', GUNLIKE],
    ['a_hunter', 'ammo', 'ハンティングラウンド', '🏹', 'rare', 380, { 'eliteDmg+': 0.2, headMul: 1.1 }, null, 'エリート・ボスへのダメージ+20%、ヘッドショット倍率+10%。', GUNLIKE],
    ['t_match', 'trigger', 'マッチトリガー', '🏁', 'uncommon', 280, { spread: 0.9, rpm: 1.06 }, null, '拡散-10%、連射速度+6%。', GUNLIKE],
    ['t_hair', 'trigger', 'ヘアトリガー', '☝️', 'common', 200, { rpm: 1.12 }, null, '連射速度+12%。', GUNLIKE],
    ['t_auto', 'trigger', 'フルオートキット', '🔁', 'rare', 450, { 'auto+': 1, rpm: 1.1 }, null, 'セミオート武器をフルオート化。', SEMI],
    ['t_bolt', 'trigger', 'ラピッドボルト', '🔩', 'rare', 380, { rpm: 1.3 }, null, '連射速度+30%。（連射の遅い武器専用）', (w) => w.rpm < 160],
    ['t_crit', 'trigger', 'デッドリートリガー', '💢', 'epic', 500, { critChance: 0.1 }, null, 'クリティカル率+10%。', GUNLIKE],
    ['t_charge', 'trigger', 'チャージコイル', '🔋', 'rare', 360, { charge: 0.6 }, null, 'チャージ時間-40%。', (w) => !!w.charge],
    ['t_spin', 'trigger', 'プレスピンモーター', '🌀', 'rare', 360, { spinup: 0.4 }, null, '回転開始時間-60%。', (w) => !!w.spinup],
    ['g_fuel', 'mag', 'ラージフューエルタンク', '🛢️', 'uncommon', 280, { mag: 1.6 }, 'tank', '燃料容量+60%。', (w) => !!w.flame],
    ['m_nozzle', 'muzzle', 'スプレッドノズル', '🌬️', 'uncommon', 260, { range: 1.35, dmg: 1.1 }, 'nozzle', '火炎射程+35%、ダメージ+10%。', (w) => !!w.flame],
    // 属性コア (element.js): the gun's hits carry the element. Not on a gun born with one
    ['c_fire', 'core', 'フレイムコア', '🔥', 'epic', 520, { el: 'fire' }, null, '武器（銃・近接）の攻撃が炎属性になる。', NOEL],
    ['c_water', 'core', 'アクアコア', '💧', 'epic', 520, { el: 'water' }, null, '武器（銃・近接）の攻撃が水属性になる。', NOEL],
    ['c_ice', 'core', 'アイスコア', '❄️', 'epic', 520, { el: 'ice' }, null, '武器（銃・近接）の攻撃が氷属性になる。', NOEL],
    ['c_volt', 'core', 'サンダーコア', '⚡', 'epic', 520, { el: 'volt' }, null, '武器（銃・近接）の攻撃が雷属性になる。', NOEL],
    ['c_wind', 'core', 'ウィンドコア', '🌪️', 'epic', 520, { el: 'wind' }, null, '武器（銃・近接）の攻撃が風属性になる（敵に付いた属性を周囲へ広げる）。', NOEL],
    ['c_earth', 'core', 'アースコア', '🪨', 'epic', 520, { el: 'earth' }, null, '武器（銃・近接）の攻撃が地属性になる（敵に付いた属性でクリスタルを作る）。', NOEL],
    ['b_blast', 'barrel', 'ハイプレッシャーチューブ', '🎇', 'rare', 380, { 'explodeR+': 1.2, dmg: 1.1 }, null, '爆発半径+1.2m、ダメージ+10%。', (w) => !!(w.proj && w.proj.explode)],
    // レジェンダリー: each slot gets one (2026-11)
    ['o_seer', 'optic', 'ファーサイト', '👁️', 'legendary', 680, { critChance: 0.08, 'xray+': 1 }, 'seer', 'ADS中、壁越しに敵の姿が光って見える。クリティカル率+8%。', GUNLIKE],
    ['m_hush', 'muzzle', 'サイレントアート', '🤐', 'legendary', 650, { recV: 0.85, recH: 0.85, bloomRec: 0.85, 'hush+': 0.4 }, 'supp2', '発砲の音と光が消え、敵に気づかれにくい。自分に気づいていない敵への与ダメ+40%。縦の反動と横の振れ-15%。', NOT_PROJ],
    ['b_star', 'barrel', 'スターアイアンバレル', '🌠', 'legendary', 680, { dmg: 1.2, range: 1.3, 'noFall+': 1 }, null, 'ダメージ+20%、射程+30%。距離によるダメージの減衰がなくなる。', NOT_PROJ],
    ['u_twin', 'under', 'ツインストライクマウント', '🎯', 'legendary', 650, { 'underGL+': 1 }, 'gyro', '10発撃つごとに、照準の先へ小型の擲弾を自動で撃ち出す。', GUNLIKE],
    ['k_gale', 'stock', 'ゲイルストック', '💨', 'legendary', 620, { 'galeFire+': 1 }, 'skel', '移動速度がナイフを持っている時と同じになる。ADS中も移動速度が落ちない。移動中・空中でも弾の拡散が増えない。', GUNLIKE],
    ['a_chain', 'ammo', 'チェインラウンド', '🔗', 'legendary', 650, { 'chainKill+': 1 }, null, '敵を倒すと、その敵から近くの敵（12m以内）へ弾が1発跳ぶ。', NOT_PROJ],
    ['t_magic', 'trigger', 'マジックバレットトリガー', '🔮', 'legendary', 650, { 'critChain+': 3 }, null, 'クリティカルが出ると、次の射撃も必ずクリティカルになる（続くのは最大3回）。', GUNLIKE],
    // ミシック
    ['c_chaos', 'core', 'カオスコア', '🌈', 'mythic', 1400, { 'chaos+': 1 }, null, '武器（銃・近接）の属性が、当たるたびに、敵に付いている属性と反応する属性へ切り替わる。', NOEL],
    ['g_eternal', 'mag', 'エターナルマガジン', '🔄', 'mythic', 1400, { 'noReload+': 1 }, 'infdrum', 'リロードがなくなる。弾は毎秒、装弾数の15%ずつ自動で補充される。', GUNLIKE],
    ['a_soul', 'ammo', 'ソウルイーターラウンド', '👻', 'mythic', 1400, { 'soulAmmo+': 1 }, null, 'この武器で倒すたびに、そのエリアの間ずっと与ダメ+1%（最大+40%）。次のエリアには半分を持ち越す。', GUNLIKE],
    ['o_god', 'optic', 'ゴッズアイ', '🌟', 'mythic', 1400, { adsTime: 0.77, 'godEye+': 1 }, 'god', 'ADS中、敵の弱点（頭）が光って見える。ADS中の弱点への命中は必ずクリティカル。ADS速度+30%。', GUNLIKE],
    ['t_time', 'trigger', 'タイムピアサートリガー', '⏳', 'mythic', 1400, { 'echoShot+': 1 }, null, '撃った弾が0.5秒後に同じ軌道でもう一度飛ぶ（ダメージ60%）。', GUNLIKE],
  ];
  const ATTACHMENTS = AT.map(([id, slot, name, icon, rarity, price, mods, visual, desc, compat]) => ({ id, slot, name, icon, rarity, price, mods, visual, desc, compat, kind: 'attachment' }));
  G.ATT_SLOTS = SLOT;
  G.ATTACHMENTS = ATTACHMENTS;
  G.ATT_BY_ID = Object.fromEntries(ATTACHMENTS.map((a) => [a.id, a]));
  // does this attachment fit this weapon? (the kind of gun; a melee weapon takes a 属性コア only, and the weapon itself: one that carries an element of its own,
  // born with it or made from parts with one, takes no 属性コア). Takes a weapon or a weapon definition.
  G.ownEl = (w) => !!w && !!(w.el || (w.def && w.def.el));
  G.attOk = function (a, w) {
    if (!a || !w) return false;
    const d = w.def || w;
    if (d.kind === 'melee' && (a.slot !== 'core' || d.id === (G.BARE_MELEE || 'fists'))) return false; // (a melee weapon has the 属性コア socket only; bare hands have none)
    if (!a.compat(d)) return false;
    if (a.slot === 'core' && (w.el || d.el)) return false;
    return true;
  };

  // ---------- melee weapons (slot 3) ----------
  // dmg: light swing, swing: seconds per light swing, range: reach (m), arc: min dot to hit (lower = wider),
  // heavy: [dmg multiplier, wind-up s, recovery s], moveMul: movement while wielded, model: viewmodel shape
  // guard: [share of damage cut, how much damage it can cut before it runs dry (its own number, whatever your HP), half-angle of the front it covers (deg)]; none = cannot guard
  const MPRICE = { common: 700, uncommon: 1000, rare: 1500, epic: 2200, legendary: 3200, mythic: 6500 };
  const MCAT = { fist: 'フィスト', knife: 'ナイフ', blade: 'ブレード', axe: 'アックス', blunt: 'ブラント', spear: 'ポールアーム', scythe: 'サイス' };
  const ML = [
    // the starting melee weapon. Same overall strength as the old bare fists (light DPS ~67, heavy ~73/s, same move speed: the top tier, 1.00):
    // a little more reach and faster swings, but a narrower arc, lighter knockback and smaller hits
    ['m_basic', 'サバイバルナイフ', '🔪', 'common', 'knife', { guard: [0.4, 35, 50], dmg: 20, swing: 0.3, range: 2.5, arc: 0.66, heavy: [2.75, 0.34, 0.41], moveMul: MOVE.light, knock: 3 }, null, 'sknife', '最初から持っている頑丈なナイフ。素早い連撃。右クリックで深く突き刺す。'],
    // bare hands when no melee weapon is held (weaker than the starting knife)
    ['fists', '素手', '👊', 'common', 'fist', { guard: [0.3, 25, 40], dmg: 12, swing: 0.38, range: 2.0, arc: 0.6, heavy: [2.2, 0.38, 0.45], moveMul: MOVE.light, knock: 3 }, null, 'fists', '近接武器を持たない素手の状態。リーチが短く威力も控えめだが、右クリックでストレートを放てる。'],
    ['m_knife', 'コンバットナイフ', '🔪', 'common', 'knife', { guard: [0.3, 30, 45], dmg: 36, swing: 0.3, range: 2.5, arc: 0.62, heavy: [2.8, 0.32, 0.4], moveMul: MOVE.light, knock: 3, critChance: 0.1 }, null, 'knife', '軍用の頑丈なナイフ。素早い連撃と高い機動力。'],
    ['m_kukri', 'ククリ', '🗡️', 'uncommon', 'knife', { guard: [0.4, 35, 50], dmg: 46, swing: 0.36, range: 2.6, arc: 0.55, heavy: [2.8, 0.36, 0.45], moveMul: MOVE.light, knock: 4, critChance: 0.15, critSlash: 0.5 }, null, 'kukri', '湾曲した刃で急所を裂く。クリティカル率が高く、クリティカル時はもう一度斬りつける（ダメージ50%）。'],
    ['m_machete', 'マチェーテ', '🗡️', 'common', 'blade', { guard: [0.5, 50, 60], dmg: 50, swing: 0.44, range: 2.8, arc: 0.35, heavy: [2.6, 0.42, 0.5], moveMul: MOVE.normal, knock: 5 }, 'sweep', 'machete', '幅広の山刀。横薙ぎで複数の敵を巻き込む。'],
    ['m_katana', '打刀「時雨」', '⚔️', 'rare', 'blade', { guard: [0.65, 50, 55], dmg: 66, swing: 0.4, range: 3.0, arc: 0.5, heavy: [3.0, 0.3, 0.55], moveMul: MOVE.normal, knock: 4, critChance: 0.12 }, 'lunge', 'katana', 'ヘビーアタックは踏み込みの居合。一瞬で間合いを詰めて斬り抜ける。'],
    ['m_rapier', 'レイピア', '🤺', 'rare', 'blade', { guard: [0.45, 40, 40], dmg: 42, swing: 0.27, range: 3.2, arc: 0.75, heavy: [3.2, 0.3, 0.4], moveMul: MOVE.light, knock: 2, critChance: 0.3, headMul: 2.2 }, null, 'rapier', '細身の刺突剣。クリティカル率+30%、頭部への突きは2.2倍。'],
    ['m_axe', 'バトルアックス', '🪓', 'uncommon', 'axe', { guard: [0.55, 75, 60], dmg: 78, swing: 0.62, range: 2.8, arc: 0.45, heavy: [3.0, 0.55, 0.65], moveMul: MOVE.heavy, knock: 9, shieldMul: 1.8 }, null, 'axe', '重い斧刃でシールドを叩き割る（シールドへ+80%）。'],
    ['m_hammer', 'バトルハンマー', '🔨', 'rare', 'blunt', { guard: [0.6, 100, 65], dmg: 92, swing: 0.72, range: 2.7, arc: 0.4, heavy: [2.6, 0.62, 0.7], moveMul: MOVE.vheavy, knock: 14, shieldMul: 1.4 }, 'quake', 'hammer', 'ヘビーアタックで地面を叩き、周囲に衝撃波とスタンを起こす。'],
    ['m_spear', 'ロングスピア', '🔱', 'uncommon', 'spear', { guard: [0.5, 60, 50], dmg: 58, swing: 0.5, range: 4.3, arc: 0.82, heavy: [2.7, 0.45, 0.5], moveMul: MOVE.normal, knock: 7 }, 'pierceLine', 'spear', '長いリーチの刺突。直線上の敵をまとめて貫く。'],
    ['m_frost', 'アイスファングダガー', '❄️', 'rare', 'knife', { guard: [0.3, 30, 45], dmg: 40, swing: 0.3, range: 2.5, arc: 0.6, heavy: [2.8, 0.32, 0.4], moveMul: MOVE.light, knock: 3, elem: 'frost', elemChance: 0.6 }, null, 'frostknife', '冷気の刃。斬るたびに敵を凍てつかせる。'],
    ['m_ember', '焔刃「緋桜」', '🔥', 'epic', 'blade', { guard: [0.5, 50, 55], dmg: 72, swing: 0.42, range: 3.0, arc: 0.45, heavy: [2.8, 0.42, 0.5], moveMul: MOVE.normal, knock: 5, elem: 'burn', elemChance: 0.7 }, 'flameWave', 'emberblade', '燃え盛る刀身。ヘビーアタックは前方へ炎の斬撃波を放つ。'],
    ['m_venom', 'ヴァイパーツインダガー', '🐍', 'epic', 'knife', { dmg: 30, swing: 0.2, range: 2.4, arc: 0.6, heavy: [3.4, 0.28, 0.35], moveMul: MOVE.light, knock: 2, elem: 'poison', elemChance: 0.8 }, null, 'twin', '左右交互の超高速連撃。ポイズンを重ねる。'],
    ['m_scythe', 'リーパーズサイス', '💀', 'epic', 'scythe', { guard: [0.4, 55, 75], dmg: 84, swing: 0.6, range: 3.4, arc: -0.1, heavy: [2.6, 0.5, 0.6], moveMul: MOVE.heavy, knock: 6, lifesteal: 0.06 }, 'reap', 'scythe', '周囲ほぼ全方位を刈り取る。ライフスティール+6%。ヘビーアタックはHP25%以下の敵を即死させる（ボス除く）。'],
    ['m_thunder', '雷槌「鳴神」', '⚡', 'legendary', 'blunt', { guard: [0.55, 80, 60], dmg: 105, swing: 0.68, range: 2.9, arc: 0.4, heavy: [2.8, 0.55, 0.6], moveMul: MOVE.vheavy, knock: 12, elem: 'shock', elemChance: 0.6, shieldMul: 2.0 }, 'thunder', 'thunder', '雷を纏う戦鎚。命中時に40%で雷撃が連鎖し、ヘビーアタックは落雷を呼ぶ。'],
    ['m_devour', 'ソウルイーターサイス', '🌑', 'mythic', 'scythe', { guard: [0.35, 45, 75], dmg: 95, swing: 0.55, range: 3.6, arc: -0.15, heavy: [2.8, 0.45, 0.55], moveMul: MOVE.heavy, knock: 6, lifesteal: 0.04 }, 'devour', 'scythe', 'ミューテーション持ちの敵を喰らうほど強くなる（エリア内で最大10層・1層につき+8%、HP5%回復）。'],
    ['m_midas', 'ゴールデンフィスト', '🥇', 'mythic', 'fist', { guard: [0.7, 50, 50], dmg: 60, swing: 0.3, range: 2.5, arc: 0.6, heavy: [3.0, 0.35, 0.4], moveMul: MOVE.light, knock: 8, critChance: 0.15 }, 'midas', 'fists', '殴るたびにコインがこぼれる。ヘビーアタックはコイン50枚を込めて威力3倍。'],
    // shields: the left hand holds a shield, the right a short weapon. Built to hold the line; their attacks are modest
    ['m_woodshield', 'ウッドバックラー', '🛡️', 'common', 'blade', { guard: [0.64, 104, 64], dmg: 32, swing: 0.42, range: 2.5, arc: 0.5, heavy: [2.2, 0.4, 0.5], moveMul: MOVE.heavy, knock: 5 }, null, 'buckler', '木の板を張り合わせた小ぶりの盾。攻撃をしっかり受け止める。'],
    ['m_buckler', 'ナイツバックラー', '🛡️', 'uncommon', 'blade', { guard: [0.8, 130, 80], dmg: 40, swing: 0.42, range: 2.6, arc: 0.5, heavy: [2.4, 0.4, 0.5], moveMul: MOVE.heavy, knock: 6 }, 'bash', 'buckler', '小ぶりな円盾と片手剣。広い角度を受け止め、ヘビーアタックは盾で殴りつけてスタンさせる。'],
    ['m_tower', 'ランパートタワーシールド', '🧱', 'rare', 'blunt', { guard: [0.92, 200, 70], dmg: 62, swing: 0.7, range: 2.6, arc: 0.4, heavy: [2.6, 0.6, 0.65], moveMul: MOVE.vheavy, knock: 12, shieldMul: 1.3 }, 'bash', 'tower', '身の丈ほどの鉄の大盾と短い戦鎚。ほとんどの攻撃を受け止めるが、振りは重い。ヘビーアタックは盾の体当たり。'],
    ['m_kusanagi', 'アメノムラクモ', '🌀', 'mythic', 'blade', { guard: [0.6, 60, 60], dmg: 88, swing: 0.38, range: 3.2, arc: 0.5, heavy: [3.2, 0.5, 0.5], moveMul: MOVE.normal, knock: 5, critChance: 0.15 }, 'iai', 'katana', '雲を裂いたと伝わる神剣。ヘビーアタックは居合：前方20mの敵を一瞬で斬り抜け、0.6秒後にまとめて大ダメージを与える。'],
    ['m_abyss', 'アビススピア', '🔱', 'mythic', 'spear', { guard: [0.5, 60, 50], dmg: 80, swing: 0.5, range: 4.4, arc: 0.82, heavy: [2.6, 0.45, 0.5], moveMul: MOVE.normal, knock: 7 }, 'abyssSpear', 'spear', 'アビスの底で鍛えられた投げ槍。ヘビーアタックで投げると刺さった場所に重力場ができる。もう一度ヘビーアタックで手元へ呼び戻し、通り道の敵を貫く。'],
    ['m_holy', 'ホーリーソード「ドーン」', '✨', 'legendary', 'blade', { guard: [0.55, 65, 60], dmg: 88, swing: 0.4, range: 3.2, arc: 0.45, heavy: [2.6, 0.38, 0.45], moveMul: MOVE.normal, knock: 6, critChance: 0.1 }, 'beam', 'holy', '光の聖剣。ヘビーアタックで貫通する光の斬撃を飛ばす。'],
    ['m_ram', 'バタリングラム', '🔨', 'legendary', 'blunt', { guard: [0.6, 110, 65], dmg: 108, swing: 0.76, range: 2.8, arc: 0.4, heavy: [2.8, 0.64, 0.7], moveMul: MOVE.vheavy, knock: 16, shieldMul: 1.6 }, 'breach', 'hammer', '城門を打ち破るための鉄の大槌。ヘビーアタックが当たると、その敵に防御ダウン40%（6秒）。'],
  ];
  const MTRAIT = {
    sweep: 'スイープ：攻撃範囲が広い', lunge: '居合：ヘビーアタックで前方へ踏み込む', quake: 'クエイク：ヘビーアタックで周囲に衝撃波＋スタン', pierceLine: 'ピアース：直線上の敵をまとめて貫く',
    flameWave: 'フレイムウェーブ：ヘビーアタックで炎の斬撃波を放つ', bash: 'シールドスラム：ヘビーアタックで盾を叩きつけ、長くスタンさせる', devour: 'ソウルイーター：ミューテーション持ちを倒すほど強化', midas: 'ゴールド：殴るとコイン、ヘビーアタックでコインを消費して威力3倍', reap: 'ハーヴェスト：ほぼ全方位攻撃・ライフスティール', thunder: 'サンダーストライク：チェインライトニング、ヘビーアタックで落雷', beam: 'ライトブレード：ヘビーアタックで貫通する光の斬撃',
    iai: '居合：ヘビーアタックで前方20mを斬り抜け、0.6秒後にまとめて大ダメージ', breach: 'ブリーチ：ヘビーアタックが当たった敵に防御ダウン40%（6秒）', abyssSpear: 'アビススピア：ヘビーアタックで投げて重力場、もう一度ヘビーアタックで呼び戻して貫く',
  };
  G.MELEE = ML.map(([id, name, icon, rarity, mcat, s, trait, model, desc]) => Object.assign({ id, name, icon, rarity, mcat, cat: MCAT[mcat], trait, traitDesc: trait ? MTRAIT[trait] : null, model, desc, kind: 'melee', price: id === 'fists' || id === 'm_basic' ? 0 : MPRICE[rarity] + Math.round(s.dmg / s.swing / 10) * 10, critChance: 0, headMul: 1.5, shieldMul: 1, lifesteal: 0, elem: null, elemChance: 0 }, s));
  const MYTHM = { m_devour: 9500, m_midas: 6500, m_kusanagi: 9000, m_abyss: 9500 };
  for (const m of G.MELEE) if (MYTHM[m.id]) m.price = MYTHM[m.id];
  for (const m of G.MELEE) if (m.rarity === 'mythic') m.mythic = true;
  G.MELEE_BY_ID = Object.fromEntries(G.MELEE.map((m) => [m.id, m]));
  // melee weapons born with an element (element.js): 焔刃 fire, アイスファングダガー ice, 鳴神 volt
  for (const [id, el] of [['m_ember', 'fire'], ['m_frost', 'ice'], ['m_thunder', 'volt']]) if (G.MELEE_BY_ID[id]) G.MELEE_BY_ID[id].el = el;
  G.DEFAULT_MELEE = 'm_basic';
  G.BARE_MELEE = 'fists';
  G.MELEE_BY_ID.fists.legacy = true;
  G.isDefaultMelee = (id) => id === G.DEFAULT_MELEE || id === 'fists';
})();
