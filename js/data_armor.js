'use strict';
// Armour (5 slots x 5 materials x 5 rarities = 125 pieces) and valuables (sell-only loot).
(function () {
  // ---------------- armour ----------------
  // defence is its own number (damage x 100 / (100 + defence)), separate from the "被ダメ軽減" percentage.
  // heavier materials protect more but weigh more; weight slows you down (cloth weighs nothing).
  G.ARMOR_SLOTS = [
    { id: 'head', name: '頭', icon: '🪖', def: 6, w: 0.8, size: [2, 2] },
    { id: 'chest', name: '胴', icon: '🦺', def: 10, w: 1.4, size: [2, 3] },
    { id: 'legs', name: '脚', icon: '👖', def: 7, w: 1.1, size: [2, 3] },
    { id: 'hands', name: '手', icon: '🧤', def: 3, w: 0.4, size: [2, 2] },
    { id: 'feet', name: '足', icon: '🥾', def: 4, w: 0.6, size: [2, 2] },
  ];
  G.ARMOR_SLOT_BY_ID = Object.fromEntries(G.ARMOR_SLOTS.map((s) => [s.id, s]));
  G.ARMOR_MATS = [
    { id: 'cloth', name: 'クロス', def: 0.5, w: 0, col: '#b8a888' },
    { id: 'leather', name: 'レザー', def: 0.8, w: 0.35, col: '#8a5a32' },
    { id: 'scale', name: 'スケイル', def: 1.05, w: 0.7, col: '#5e8a6a' },
    { id: 'chain', name: 'チェイン', def: 1.3, w: 1.0, col: '#9aa4ae' },
    { id: 'plate', name: 'プレート', def: 1.65, w: 1.5, col: '#c8ccd2' },
  ];
  G.ARMOR_MAT_BY_ID = Object.fromEntries(G.ARMOR_MATS.map((m) => [m.id, m]));
  // the material shows at a glance: the piece sits on a disc of the material's colour with a small tag naming the body part (頭 胴 脚 手 足)
  const MAT_TAG = { cloth: '布', leather: '革', scale: '鱗', chain: '鎖', plate: '板' };
  G.armorIcon = (d) => { const m = d && G.ARMOR_MAT_BY_ID[d.mat]; return m ? `<span class="amat mat-${m.id}" style="--mc:${m.col}"><span>${d.icon}</span><i>${(G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || MAT_TAG[m.id]}</i></span>` : (d ? d.icon : ''); };
  const RMUL = { common: 1, uncommon: 1.3, rare: 1.65, epic: 2.05, legendary: 2.5, mythic: 3.0 };
  const RPRICE = { common: 120, uncommon: 220, rare: 420, epic: 800, legendary: 1500, mythic: 2800 };
  const NOUN = {
    head: { cloth: 'クロスフード', leather: 'レザーキャップ', scale: 'スケイルヘルム', chain: 'チェインコイフ', plate: 'スチールグレートヘルム' },
    chest: { cloth: 'クロスクローク', leather: 'レザーアーマー', scale: 'スケイルアーマー', chain: 'チェインメイル', plate: 'スチールキュイラス' },
    legs: { cloth: 'クロスレギンス', leather: 'レザーレギンス', scale: 'スケイルグリーヴ', chain: 'チェインレギンス', plate: 'スチールキュイス' },
    hands: { cloth: 'クロスグローブ', leather: 'レザーグローブ', scale: 'スケイルガントレット', chain: 'チェインブレイサー', plate: 'スチールガントレット' },
    feet: { cloth: 'クロスシューズ', leather: 'レザーブーツ', scale: 'スケイルシューズ', chain: 'チェインゲートル', plate: 'スチールサバトン' },
  };
  const PREFIX = { common: 'クルード ', uncommon: 'スターディ ', rare: 'ファイン ', epic: 'マスター ' };
  const LEGEND = {
    head: { cloth: 'ムーンシーアフード', leather: 'ハンターキングズキャップ', scale: 'ブラックドラゴンヘルム', chain: 'テンプルナイトコイフ', plate: 'フォートレスロードヘルム' },
    chest: { cloth: 'スターウーヴンクローク', leather: 'ナイトレイダーアーマー', scale: 'ドラゴンブラッドアーマー', chain: 'マーターズメイル', plate: 'ジャイアントキラーキュイラス' },
    legs: { cloth: 'ミストウォーカーレギンス', leather: 'シャドウランナーレギンス', scale: 'サーペントグリーヴ', chain: 'ガーディアンレギンス', plate: 'ランパートキュイス' },
    hands: { cloth: 'アルケミストグローブ', leather: 'シーフキングズグローブ', scale: 'ドラゴンクローガントレット', chain: 'エクスキューショナーブレイサー', plate: 'フォージゴッドガントレット' },
    feet: { cloth: 'ウィンドウォーカーシューズ', leather: 'スカンダブーツ', scale: 'アクアサーペントシューズ', chain: 'ピルグリムゲートル', plate: 'トラバーサーアイアンブーツ' },
  };
  // ミシック: names of their own
  const MYTHN = {
    head: { cloth: 'レベレーションヴェール', leather: 'ゴッドハンターホーンヘルム', scale: 'スタードラゴンクラウン', chain: 'ヘヴンズリージョンコイフ', plate: 'アビスキンググレートヘルム' },
    chest: { cloth: 'ヘヴンズフェザーローブ', leather: 'ゴッドハンターコート', scale: 'スタードラゴンスケイル', chain: 'ヘヴンズリージョンメイル', plate: 'アビスキングキュイラス' },
    legs: { cloth: 'スカイソアラーレギンス', leather: 'ゴッドハンターレギンス', scale: 'スタードラゴングリーヴ', chain: 'ヘヴンズリージョンレギンス', plate: 'アビスキングキュイス' },
    hands: { cloth: 'ゴッドウーヴングローブ', leather: 'ゴッドハンターブレイサー', scale: 'スタードラゴンクロー', chain: 'ヘヴンズリージョンブレイサー', plate: 'アビスキングガントレット' },
    feet: { cloth: 'スカイソアラーシューズ', leather: 'ゴッドハンターブーツ', scale: 'スタードラゴンシューズ', chain: 'ヘヴンズリージョンゲートル', plate: 'アビスキングアイアンブーツ' },
  };
  // fixed (non-random) effects on high-rarity pieces, listed in the codex.
  // head / chest / legs: toughness, legs / feet: movement, hands: weapons and handling
  const FX = {
    toughA: { desc: '状態異常の持続時間-20%', mods: { statusRes: 0.2 } },
    toughB: { desc: 'バーンとポイズンの被ダメ-30%', mods: { dotRes: 0.3 } },
    toughC: { desc: '爆発・範囲攻撃の被ダメ-20%', mods: { blastRes: 0.2 } },
    toughD: { desc: '最大HP+25', mods: { maxHp: 25 } },
    toughE: { desc: '毎秒HP+0.6回復', mods: { hpRegen: 0.6 } },
    moveA: { desc: 'スプリント開始から1秒ごとに移動速度+5%（最大+15%）', mods: { sprintRamp: 0.05 } },
    moveB: { desc: 'ジャンプ力+15%', mods: { jumpPower: 0.15 } },
    moveC: { desc: 'スライディングの加速+25%', mods: { slideBoost: 0.25 } },
    moveD: { desc: '空中での制御+40%', mods: { airControl: 0.4 } },
    handA: { desc: 'リロード速度+20%', mods: { reloadSpeed: 0.2 } },
    handB: { desc: '近接攻撃の間隔-20%', mods: { meleeCd: 0.2 } },
    handC: { desc: 'リロード速度+12%', mods: { reloadSpeed: 0.12 } },
    handD: { desc: '反動-15%', mods: { recoil: -0.15 } },
    toughF: { desc: '全属性耐性+10%', mods: { elRes_fire: 0.1, elRes_water: 0.1, elRes_ice: 0.1, elRes_volt: 0.1, elRes_wind: 0.1, elRes_earth: 0.1 } },
    // ミシック: the legendary pair at x1.5 and one more of the same family (no new mechanics)
    mToughA: { desc: '状態異常の持続時間-30%', mods: { statusRes: 0.3 } },
    mToughC: { desc: '爆発・範囲攻撃の被ダメ-30%', mods: { blastRes: 0.3 } },
    mToughF: { desc: '全属性耐性+15%', mods: { elRes_fire: 0.15, elRes_water: 0.15, elRes_ice: 0.15, elRes_volt: 0.15, elRes_wind: 0.15, elRes_earth: 0.15 } },
    mToughD: { desc: '最大HP+40', mods: { maxHp: 40 } },
    mToughB: { desc: 'バーンとポイズンの被ダメ-45%', mods: { dotRes: 0.45 } },
    mToughE: { desc: '毎秒HP+0.9回復', mods: { hpRegen: 0.9 } },
    mMoveA: { desc: 'スプリント開始から1秒ごとに移動速度+7.5%（最大+22.5%）', mods: { sprintRamp: 0.075 } },
    mMoveD: { desc: '空中での制御+60%', mods: { airControl: 0.6 } },
    mHandA: { desc: 'リロード速度+30%', mods: { reloadSpeed: 0.3 } },
    mHandB: { desc: '近接攻撃の間隔-30%', mods: { meleeCd: 0.3 } },
  };
  const FX_FOR = {
    head: { epic: 'toughA', legendary: ['toughA', 'toughC'], mythic: ['mToughA', 'mToughC', 'mToughF'] },
    chest: { epic: 'toughD', legendary: ['toughD', 'toughB'], mythic: ['mToughD', 'mToughB', 'toughE'] },
    legs: { epic: 'toughF', legendary: ['toughE', 'moveA'], mythic: ['mToughE', 'mMoveA', 'moveC'] },
    hands: { epic: 'handC', legendary: ['handA', 'handB'], mythic: ['mHandA', 'mHandB', 'handD'] },
    feet: { epic: 'moveC', legendary: ['moveA', 'moveD'], mythic: ['mMoveA', 'mMoveD', 'moveB'] },
  };
  // the leather / cloth epics of the hands and feet lean towards handling and speed
  const FX_ALT = { hands: { cloth: { epic: 'handA' }, leather: { epic: 'handD' } }, feet: { cloth: { epic: 'moveD' }, leather: { epic: 'moveA' } } };
  G.ARMOR = [];
  for (const S of G.ARMOR_SLOTS) for (const M of G.ARMOR_MATS) for (const r of G.RARITY_ORDER) {
    const name = r === 'mythic' ? MYTHN[S.id][M.id] : r === 'legendary' ? LEGEND[S.id][M.id] : PREFIX[r] + NOUN[S.id][M.id];
    let fx = (FX_ALT[S.id] && FX_ALT[S.id][M.id] && FX_ALT[S.id][M.id][r]) || FX_FOR[S.id][r] || null;
    if (fx && !Array.isArray(fx)) fx = [fx];
    const def = Math.max(1, Math.round(S.def * M.def * RMUL[r]));
    const weight = Math.round(S.w * M.w * 100) / 100;
    const fixed = (fx || []).map((k) => FX[k]);
    G.ARMOR.push({
      id: `ar_${S.id}_${M.id}_${r}`, kind: 'armor', slot: S.id, mat: M.id, rarity: r, name, icon: S.icon, def, weight, fixed,
      price: Math.round(RPRICE[r] * (0.7 + M.def * 0.5) * (S.id === 'chest' ? 1.3 : S.id === 'hands' ? 0.75 : 1) / 10) * 10,
      desc: `${S.name}防具（${M.name}）・防御力${def}${weight ? `・重さ${weight}` : '・重さなし'}${fixed.length ? '。' + fixed.map((f) => f.desc).join('、') : ''}`,
      size: S.size,
    });
  }
  G.ARMOR_BY_ID = Object.fromEntries(G.ARMOR.map((a) => [a.id, a]));
  // random enchantments: none below rare; kind and value fully random (0.1 steps). No duplicates on one piece.
  G.ENCHANTS = [
    { id: 'dmg', name: '与ダメ', min: 1, max: 10, stat: 'dmg' },
    { id: 'red', name: '被ダメ軽減', min: 1, max: 10, stat: 'armor' },
    { id: 'heal', name: '回復力', min: 1, max: 10, stat: 'healMul' },
    { id: 'crit', name: 'クリティカル率', min: 0.5, max: 5, stat: 'critChance' },
    { id: 'critd', name: 'クリティカルダメ', min: 1, max: 10, stat: 'critMul' },
    { id: 'move', name: '移動速度', min: 1, max: 10, stat: 'moveSpeed' },
    { id: 'reload', name: 'リロード速度', min: 1, max: 10, stat: 'reloadSpeed' },
    { id: 'luck', name: '幸運', min: 1, max: 10, stat: 'luck' },              // +0.01 .. +0.10 luck (a 幸運 boon is +0.35)
    { id: 'skill', name: 'スキルダメ', min: 1, max: 10, stat: 'skillDmg' },
    { id: 'melee', name: '近接ダメ', min: 1, max: 10, stat: 'meleeDmg' },
    { id: 'blast', name: '爆発ダメ', min: 1, max: 10, stat: 'explosionDmg' },
    { id: 'cdr', name: 'スキルCT短縮', min: 1, max: 8, stat: 'cdr' },
    { id: 'grapple', name: 'グラップルCT短縮', min: 1, max: 10, stat: 'grappleCd' },
    { id: 'coin', name: 'コイン獲得', min: 1, max: 10, stat: 'coinMul' },
    { id: 'vamp', name: 'ライフスティール', min: 0.5, max: 3, stat: 'lifesteal' },
    { id: 'defign', name: '防御無視', min: 1, max: 6, stat: 'defIgnore' },   // the enemy's defence ignored (combat.js C.defK)
    // elements (element.js): 属性熟練 is a plain number, 属性耐性 is drawn for one element
    { id: 'elm', name: '属性熟練', min: 4, max: 30, stat: 'elMastery', flat: true },
    { id: 'elres', name: '属性耐性', min: 2, max: 15, stat: 'elRes_', perEl: true },
  ];
  G.ENCHANT_BY_ID = Object.fromEntries(G.ENCHANTS.map((e) => [e.id, e]));
  G.ENCHANT_BY_ID.op = G.ENCHANT_BY_ID.reload; // saves from before 操作速度 became リロード速度 still carry id 'op'
  // ---------------- durability ----------------
  // every piece has a total durability by rarity; hits you take wear the pieces you are wearing; at 0 the piece breaks and is gone for good.
  // (an item with no 'dur' field is brand new: shop stock, older saves)
  G.ARMOR_DUR = { common: 100, uncommon: 150, rare: 220, epic: 320, legendary: 450, mythic: 650 };
  G.armorMaxDur = (d) => (d ? G.ARMOR_DUR[d.rarity] || 100 : 0);
  const ENCH_COUNT = { common: [[0, 100]], uncommon: [[0, 100]], rare: [[0, 90], [1, 10]], epic: [[0, 20], [1, 70], [2, 10]], legendary: [[1, 20], [2, 70], [3, 10]], mythic: [[2, 60], [3, 40]] };
  G.rollEnchants = function (rarity, rnd) {
    rnd = rnd || Math.random;
    const t = ENCH_COUNT[rarity] || ENCH_COUNT.common;
    let x = rnd() * 100, n = 0;
    for (const [k, w] of t) { if (x < w) { n = k; break; } x -= w; }
    const pool = G.ENCHANTS.slice(), out = [];
    for (let i = 0; i < n && pool.length; i++) {
      const e = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      // every 0.1 step from min to max is equally likely (ミシック: only the upper half)
      const lo = rarity === 'mythic' ? (e.min + e.max) / 2 : e.min, steps = Math.round((e.max - lo) * 10);
      const o = { id: e.id, v: Math.round((lo + Math.floor(rnd() * (steps + 1)) / 10) * 10) / 10 };
      if (e.flat) o.v = Math.round(o.v);
      if (e.perEl) o.el = ['fire', 'water', 'ice', 'volt', 'wind', 'earth'][Math.floor(rnd() * 6)];
      out.push(o);
    }
    return out;
  };
  G.enchantText = (e) => { const E = G.ENCHANT_BY_ID[e.id]; if (E.perEl) { const L = G.Elem && G.Elem.BY[e.el]; return `${L ? L.icon + L.name : ''}耐性+${e.v}%`; } return E.flat ? `${E.name}+${e.v}` : `${E.name}+${e.v}%`; };

  // ---------------- valuables (no effect: worth coins at a merchant) ----------------
  // [id, name, icon, rarity, value, w, h, desc]
  const VL = [
    ['v_coinold', 'オールドゴールドコイン', '🪙', 'common', 35, 1, 1, '刻印の擦り切れた古代の金貨。'],
    ['v_ring', 'シルバーリング', '💍', 'common', 55, 1, 1, '名も知れぬ誰かの指から外れたシルバーリング。'],
    ['v_beads', 'ロザリオ', '📿', 'common', 45, 1, 1, '黒ずんだ木の数珠。'],
    ['v_bone', 'ボーンダイス', '🎲', 'common', 40, 1, 1, '墓守たちの手慰み。'],
    ['v_shard', 'オブシディアンシャード', '🔷', 'uncommon', 90, 1, 1, '鏡のように磨かれた火山硝子。'],
    ['v_amulet', 'アンバーアミュレット', '🧿', 'uncommon', 120, 1, 1, '虫を閉じ込めた琥珀のお守り。'],
    ['v_candle', 'シルバーキャンドルスタンド', '🕯️', 'uncommon', 150, 1, 2, '礼拝堂から持ち出された燭台。'],
    ['v_dagger', 'セレモニアルダガー', '🗡️', 'uncommon', 170, 2, 1, '刃の潰された祭具の短剣。'],
    ['v_ruby', 'ブラッドルビー', '❤️‍🔥', 'rare', 320, 1, 1, '血のように赤い宝石。'],
    ['v_sapph', 'アビスサファイア', '💎', 'rare', 360, 1, 1, '光を吸い込む蒼い宝石。'],
    ['v_neck', 'ゴールドネックレス', '📿', 'rare', 300, 2, 1, '貴人の墓に納められていた首飾り。'],
    ['v_scepter', 'ラスティセプター', '🪄', 'rare', 380, 1, 3, 'かつての王の権威の名残。'],
    ['v_idol', 'エボニースタチュエット', '🗿', 'rare', 340, 1, 2, '名も無き神を象った小さな像。'],
    ['v_chalice', 'ゴールデングレイル', '🏆', 'epic', 780, 2, 2, '聖別された黄金の杯。ずしりと重い。'],
    ['v_skull', 'セインツスカル', '💀', 'epic', 700, 2, 2, '金箔で装飾された聖遺物。'],
    ['v_casket', 'ジュエリーボックス', '🧰', 'epic', 860, 2, 2, '宝石が詰まった小箱。'],
    ['v_crown', 'フォールンクラウン', '👑', 'legendary', 1600, 2, 2, 'アビスに呑まれた王の冠。'],
    ['v_icon', 'エンシェントイコン', '🖼️', 'legendary', 1800, 2, 3, '失われた聖堂の祭壇画。'],
    ['v_heart', 'アビスハートコア', '❤️‍🔥', 'mythic', 4000, 2, 2, 'アビスの底で脈打ち続ける、赤熱した結晶。'],
    ['v_relic', 'プライモーディアルレリック', '🏺', 'mythic', 5000, 2, 3, '世界が生まれた頃の神々の器と伝わる壺。'],
  ];
  G.VALUABLES = VL.map(([id, name, icon, rarity, value, w, h, desc]) => ({ id, kind: 'valuable', name, icon, rarity, value, price: value, size: [w, h], desc }));
  G.VALUABLE_BY_ID = Object.fromEntries(G.VALUABLES.map((v) => [v.id, v]));
})();
