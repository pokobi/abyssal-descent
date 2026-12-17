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
  // def: the defence weight of the material (a full plate set: 32/42/53/66/81/97 from コモン to ミシック). pr: its price weight
  // (the defence weights before they were cut to 0.65 of themselves on 2026-12-04; prices kept where they were)
  G.ARMOR_MATS = [
    { id: 'cloth', name: '布', def: 0.325, pr: 0.5, w: 0, col: '#b8a888' },
    { id: 'leather', name: '革', def: 0.52, pr: 0.8, w: 0.35, col: '#8a5a32' },
    { id: 'scale', name: '鱗', def: 0.6825, pr: 1.05, w: 0.7, col: '#5e8a6a' },
    { id: 'chain', name: '鎖', def: 0.845, pr: 1.3, w: 1.0, col: '#9aa4ae' },
    { id: 'plate', name: '板金', def: 1.0725, pr: 1.65, w: 1.5, col: '#c8ccd2' },
  ];
  G.ARMOR_MAT_BY_ID = Object.fromEntries(G.ARMOR_MATS.map((m) => [m.id, m]));
  // the material shows at a glance: the piece sits on a disc of the material's colour with a small tag naming the body part (頭 胴 脚 手 足)
  const MAT_TAG = { cloth: '布', leather: '革', scale: '鱗', chain: '鎖', plate: '板' };
  G.armorIcon = (d) => { const m = d && G.ARMOR_MAT_BY_ID[d.mat]; return m ? `<span class="amat mat-${m.id}" style="--mc:${m.col}"><span>${d.icon}</span><i>${(G.ARMOR_SLOT_BY_ID[d.slot] || {}).name || MAT_TAG[m.id]}</i></span>` : (d ? d.icon : ''); };
  const RMUL = { common: 1, uncommon: 1.3, rare: 1.65, epic: 2.05, legendary: 2.5, mythic: 3.0 };
  const RPRICE = { common: 120, uncommon: 220, rare: 420, epic: 800, legendary: 1500, mythic: 2800 };
  const NOUN = {
    head: { cloth: '布の頭巾', leather: '革の帽子', scale: '鱗の兜', chain: '鎖の頭巾', plate: '鋼の大兜' },
    chest: { cloth: '布の外套', leather: '革の鎧', scale: '鱗の鎧', chain: '鎖帷子', plate: '鋼の胸甲' },
    legs: { cloth: '布の脚衣', leather: '革の脚衣', scale: '鱗の脚甲', chain: '鎖の脚衣', plate: '鋼の腿甲' },
    hands: { cloth: '布の手袋', leather: '革の手袋', scale: '鱗の籠手', chain: '鎖の手甲', plate: '鋼の籠手' },
    feet: { cloth: '布の靴', leather: '革の長靴', scale: '鱗の靴', chain: '鎖の脚絆', plate: '鋼の具足' },
  };
  const PREFIX = { common: '粗末な', uncommon: '丈夫な', rare: '精巧な', epic: '名工の' };
  const LEGEND = {
    head: { cloth: '月詠みの頭巾', leather: '狩人王の革帽', scale: '黒竜の鱗兜', chain: '聖堂騎士の鎖頭巾', plate: '不落城主の大兜' },
    chest: { cloth: '星織りの外套', leather: '夜駆けの革鎧', scale: '竜血の鱗鎧', chain: '殉教者の鎖帷子', plate: '巨人殺しの胸甲' },
    legs: { cloth: '霧渡りの脚衣', leather: '影走りの脚衣', scale: '大蛇の脚甲', chain: '守護者の鎖の脚衣', plate: '城壁の腿甲' },
    hands: { cloth: '錬金術師の手袋', leather: '盗賊王の革手袋', scale: '竜爪の籠手', chain: '処刑人の手甲', plate: '鍛冶神の籠手' },
    feet: { cloth: '風歩きの布靴', leather: '韋駄天の長靴', scale: '水蛇の靴', chain: '巡礼者の脚絆', plate: '踏破者の鉄靴' },
  };
  // ミシック: names of their own
  const MYTHN = {
    head: { cloth: '天啓の聖冠布', leather: '神狩りの角兜', scale: '星竜の宝冠', chain: '天軍の聖頭巾', plate: '深淵王の大兜' },
    chest: { cloth: '天の羽衣', leather: '神狩りの狩衣', scale: '星竜の逆鱗鎧', chain: '天軍の聖鎖帷子', plate: '深淵王の胸甲' },
    legs: { cloth: '天翔の袴', leather: '神狩りの脚衣', scale: '星竜の脚甲', chain: '天軍の鎖の脚衣', plate: '深淵王の腿甲' },
    hands: { cloth: '神織りの手袋', leather: '神狩りの手甲', scale: '星竜の爪籠手', chain: '天軍の聖手甲', plate: '深淵王の籠手' },
    feet: { cloth: '天翔の沓', leather: '神狩りの長靴', scale: '星竜の鱗靴', chain: '天軍の脚絆', plate: '深淵王の鉄靴' },
  };
  // fixed (non-random) effects of the epic and higher pieces, by body part alone (the material never changes them), listed in the codex.
  // Each is something no enchantment gives. Epic: the first of its part; legendary: both; ミシック: both at the stronger numbers of FXM
  // instead (never on top of the legendary ones), marked mythic so the cards show them in the mythic colour.
  const FX = {
    head1: { desc: '状態異常の持続時間-20%', mods: { statusRes: 0.2 } },
    head2: { desc: '爆発・範囲攻撃の被ダメ-12%', mods: { blastRes: 0.12 } },
    chest1: { desc: '最大HP+15', mods: { maxHp: 15 } },
    chest2: { desc: '炎上と毒の被ダメ-18%', mods: { dotRes: 0.18 } },
    legs1: { desc: '薬瓶を飲む時間-20%', mods: { flaskTime: -0.2 } },
    legs2: { desc: 'スプリント開始から1秒ごとに移動速度+5%（最大+15%）', mods: { sprintRamp: 0.05 } },
    hands1: { desc: '反動-15%', mods: { recoil: -0.15 } },
    hands2: { desc: '近接攻撃の間隔-20%', mods: { meleeCd: 0.2 } },
    feet1: { desc: 'スライディングの加速+25%', mods: { slideBoost: 0.25 } },
    feet2: { desc: '空中制御+40%', mods: { airControl: 0.4 } },
  };
  for (const k in FX) FX[k].id = k;
  // ミシック: the same two effects of its part, much stronger (all the mythic numbers are here)
  const FXM = {
    head1: { desc: '状態異常の持続時間-40%', mods: { statusRes: 0.4 } },
    head2: { desc: '爆発・範囲攻撃の被ダメ-25%', mods: { blastRes: 0.25 } },
    chest1: { desc: '最大HP+35', mods: { maxHp: 35 } },
    chest2: { desc: '炎上と毒の被ダメ-35%', mods: { dotRes: 0.35 } },
    legs1: { desc: '薬瓶を飲む時間-40%', mods: { flaskTime: -0.4 } },
    legs2: { desc: 'スプリント開始から1秒ごとに移動速度+8%（最大+24%）', mods: { sprintRamp: 0.08 } },
    hands1: { desc: '反動-30%', mods: { recoil: -0.3 } },
    hands2: { desc: '近接攻撃の間隔-35%', mods: { meleeCd: 0.35 } },
    feet1: { desc: 'スライディングの加速+50%', mods: { slideBoost: 0.5 } },
    feet2: { desc: '空中制御+80%', mods: { airControl: 0.8 } },
  };
  for (const k in FXM) Object.assign(FXM[k], { id: k, mythic: true });
  G.ARMOR_FX = FX; G.ARMOR_FX_MYTHIC = FXM;
  const FX_N = { epic: 1, legendary: 2, mythic: 2 };
  G.ARMOR = [];
  for (const S of G.ARMOR_SLOTS) for (const M of G.ARMOR_MATS) for (const r of G.RARITY_ORDER) {
    const name = r === 'mythic' ? MYTHN[S.id][M.id] : r === 'legendary' ? LEGEND[S.id][M.id] : PREFIX[r] + NOUN[S.id][M.id];
    const fx = [S.id + '1', S.id + '2'].slice(0, FX_N[r] || 0);
    const def = Math.max(1, Math.round(S.def * M.def * RMUL[r]));
    const weight = Math.round(S.w * M.w * 100) / 100;
    const fixed = fx.map((k) => (r === 'mythic' ? FXM : FX)[k]);
    G.ARMOR.push({
      id: `ar_${S.id}_${M.id}_${r}`, kind: 'armor', slot: S.id, mat: M.id, rarity: r, name, icon: S.icon, def, weight, fixed,
      price: Math.round(RPRICE[r] * (0.7 + M.pr * 0.5) * (S.id === 'chest' ? 1.3 : S.id === 'hands' ? 0.75 : 1) / 10) * 10,
      desc: `${S.name}防具（${M.name}）・防御力${def}${weight ? `・重さ${weight}` : '・重さなし'}${fixed.length ? '。' + fixed.map((f) => f.desc).join('、') : ''}`,
      size: S.size,
    });
  }
  G.ARMOR_BY_ID = Object.fromEntries(G.ARMOR.map((a) => [a.id, a]));
  // random enchantments: a piece has a set number of them by rarity (G.ENCH_SLOTS); kind and value random (0.1 steps), no kind twice on one piece.
  // cat: the group the status screen adds them up in (G.ENCHANT_CATS)
  G.ENCHANT_CATS = [{ id: 'atk', name: '攻め' }, { id: 'use', name: '扱い' }, { id: 'def', name: '守り' }, { id: 'mov', name: '動き' }, { id: 'earn', name: '稼ぎ' }];
  // min..max: the whole range of a kind. A piece draws from a band of it set by its rarity (G.ENCH_BAND), so the rarer the piece, the higher
  // the values. The kinds that work whatever you play keep a narrow range; the ones that work only for one way of playing a wide, high one.
  G.ENCHANTS = [
    { id: 'dmg', name: '与ダメ', min: 2, max: 5, stat: 'dmg', cat: 'atk' },
    { id: 'crit', name: '会心率', min: 1.5, max: 12, stat: 'critChance', cat: 'atk' },
    { id: 'critd', name: '会心ダメ', min: 3, max: 24, stat: 'critMul', cat: 'atk' },
    { id: 'defign', name: '防御無視', min: 1, max: 6, stat: 'defIgnore', cat: 'atk' },   // the enemy's defence ignored (combat.js C.defK)
    { id: 'skill', name: 'スキルダメ', min: 3, max: 16, stat: 'skillDmg', cat: 'atk' },
    { id: 'melee', name: '近接ダメ', min: 3, max: 16, stat: 'meleeDmg', cat: 'atk' },
    { id: 'blast', name: '爆発ダメ', min: 3, max: 16, stat: 'explosionDmg', cat: 'atk' },
    // elements (element.js): 属性熟練 is a plain number; 属性ダメ and 属性耐性 are drawn for one element (elWord: how it reads after the element's name)
    { id: 'eldmg', name: '属性ダメ', min: 4, max: 20, stat: 'elDmg_', perEl: true, elWord: '属性ダメ', cat: 'atk' },
    { id: 'elm', name: '属性熟練', min: 6, max: 45, stat: 'elMastery', flat: true, cat: 'atk' },
    { id: 'reload', name: 'リロード速度', min: 4, max: 8, stat: 'reloadSpeed', cat: 'use' },
    { id: 'cdr', name: 'スキルCT短縮', min: 1, max: 8, stat: 'cdr', cat: 'use' },
    { id: 'grapple', name: 'グラップルCT短縮', min: 1, max: 10, stat: 'grappleCd', cat: 'use' },
    { id: 'red', name: '被ダメ軽減', min: 1, max: 3, stat: 'armor', cat: 'def' },
    { id: 'heal', name: '回復力', min: 4, max: 8, stat: 'healMul', cat: 'def' },
    { id: 'elres', name: '属性耐性', min: 1, max: 9, stat: 'elRes_', perEl: true, elWord: '耐性', cat: 'def' },
    { id: 'move', name: '移動速度', min: 2, max: 5, stat: 'moveSpeed', cat: 'mov' },
    { id: 'luck', name: '幸運', min: 3.5, max: 7.5, stat: 'luck', cat: 'earn' },          // +0.035 .. +0.075 luck (a 幸運 boon is +0.35)
    { id: 'coin', name: 'コイン獲得', min: 3.5, max: 7.5, stat: 'coinMul', cat: 'earn' },
  ];
  G.ENCHANT_BY_ID = Object.fromEntries(G.ENCHANTS.map((e) => [e.id, e]));
  G.ENCHANT_BY_ID.op = G.ENCHANT_BY_ID.reload; // saves from before 操作速度 became リロード速度 still carry id 'op'
  G.ENCHANT_BY_ID.vamp = G.ENCHANT_BY_ID.heal; // and pieces from before 吸血 was taken out (2026-12-04) carry 'vamp': read as 回復力
  // ---------------- durability ----------------
  // every piece has a total durability by rarity; hits you take wear the pieces you are wearing. At 0 the piece is broken (it.broken):
  // it stays where it is, but its defence, enchantments and fixed effects do nothing until it is repaired (inventory.js).
  // (an item with no 'dur' field is brand new: shop stock, older saves)
  G.ARMOR_DUR = { common: 100, uncommon: 150, rare: 220, epic: 320, legendary: 450, mythic: 650 };
  G.armorMaxDur = (d) => (d ? G.ARMOR_DUR[d.rarity] || 100 : 0);
  // ---------------- enchantment slots ----------------
  // the number of enchantments is set by the rarity. A piece from an older save with fewer is filled up when it is made (inventory.js IV.make);
  // one that has more keeps them (G.armorSlots is the larger of the two).
  G.ENCH_SLOTS = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 4 };
  G.armorSlots = (it) => { const d = it && G.ARMOR_BY_ID[it.id]; return Math.max(d ? G.ENCH_SLOTS[d.rarity] || 0 : 0, (it && it.ench ? it.ench.length : 0)); };
  // each part draws some kinds three times as often (head: the crits and skills; chest: the guarding; legs: guarding and moving;
  // hands: handling and the plain damage; feet: moving and earning). The material leans no way.
  const ENCH_LEAN = { head: ['crit', 'critd', 'skill'], chest: ['red', 'heal', 'elres'], legs: ['red', 'heal', 'elres', 'move'], hands: ['reload', 'cdr', 'grapple', 'dmg', 'melee'], feet: ['move', 'luck', 'coin'] };
  G.ENCH_LEAN_W = 3;
  G.enchLeans = (slot, id) => !!(ENCH_LEAN[slot] && ENCH_LEAN[slot].includes(id));
  // the part of a kind's range a rarity draws from (fractions of min..max): the rarer, the higher. A コモン has no enchantments; one from an
  // older save is treated as an アンコモン.
  G.ENCH_BAND = { common: [0, 0.5], uncommon: [0, 0.5], rare: [0.15, 0.65], epic: [0.3, 0.8], legendary: [0.45, 0.95], mythic: [0.6, 1] };
  // [lo, hi] a kind is drawn at for a rarity: rounded to the 0.1 (a whole number for a flat kind), halves up
  G.enchantBand = function (E, rarity) {
    const b = G.ENCH_BAND[rarity] || G.ENCH_BAND.uncommon, u = E.flat ? 1 : 10;
    const at = (f) => Math.round((E.min + (E.max - E.min) * f) * u + 1e-6) / u;
    return [at(b[0]), at(b[1])];
  };
  // one enchantment of a kind not in `not` (ids), drawn with the part's lean; null when every kind is taken
  G.rollEnchant = function (rarity, rnd, slot, not) {
    rnd = rnd || Math.random;
    const pool = G.ENCHANTS.filter((e) => !(not && not.includes(e.id)));
    if (!pool.length) return null;
    const wt = (e) => (G.enchLeans(slot, e.id) ? G.ENCH_LEAN_W : 1);
    let x = rnd() * pool.reduce((s, e) => s + wt(e), 0), e = pool[pool.length - 1];
    for (const q of pool) { x -= wt(q); if (x < 0) { e = q; break; } }
    // every step (0.1, a flat kind's 1) of the rarity's band is equally likely
    const [lo, hi] = G.enchantBand(e, rarity), u = e.flat ? 1 : 10, steps = Math.round((hi - lo) * u);
    const o = { id: e.id, v: Math.round((lo + Math.floor(rnd() * (steps + 1)) / u) * u) / u };
    if (e.perEl) o.el = ['fire', 'water', 'ice', 'volt', 'wind', 'earth'][Math.floor(rnd() * 6)];
    return o;
  };
  // the full set for a new piece (slot: the body part, for its lean)
  G.rollEnchants = function (rarity, rnd, slot) {
    const out = [], n = G.ENCH_SLOTS[rarity] || 0;
    for (let i = 0; i < n; i++) { const o = G.rollEnchant(rarity, rnd, slot, out.map((e) => e.id)); if (o) out.push(o); }
    return out;
  };
  // re-rolling one enchantment at the forge (forge.js): the price by rarity, x1.5 for every time this piece was re-rolled before (it.rr)
  G.REROLL_BASE = { common: 60, uncommon: 60, rare: 100, epic: 160, legendary: 240, mythic: 360 };
  // the fixed effects to show for a piece (a ミシック's are marked mythic: shown in the mythic colour)
  G.armorFixed = (d) => (d && d.fixed) || [];
  G.armorFixedText = (f) => G.U.hpText(f.desc || '');
  // how far a value sits between its kind's lowest and highest (0..1; outside the range when an older piece carries it)
  G.enchantQ = (e) => { const E = G.ENCHANT_BY_ID[e.id]; return E && E.max > E.min ? (e.v - E.min) / (E.max - E.min) : 0.5; };
  G.enchantText = (e) => { const E = G.ENCHANT_BY_ID[e.id]; if (!E) return '?'; if (E.perEl) { const L = G.Elem && G.Elem.BY[e.el]; return `${L ? L.icon + L.name : ''}${E.elWord}+${e.v}%`; } return E.flat ? `${E.name}+${e.v}` : `${E.name}+${e.v}%`; };

  // ---------------- valuables (no effect: worth coins at a merchant) ----------------
  // [id, name, icon, rarity, value, w, h, desc]
  // The values go by what a cell is worth (value / cells): a rarity's valuables are worth about what armour a rarity above sells for
  // a cell, and within a rarity the bigger thing is worth a little more a cell (pokobi 2026-12-04: four small gems no longer beat one
  // large treasure of a higher rarity).
  const VL = [
    ['v_coinold', '古びた金貨', '🪙', 'common', 35, 1, 1, '刻印の擦り切れた古代の金貨。'],
    ['v_ring', '銀の指輪', '💍', 'common', 55, 1, 1, '名も知れぬ誰かの指から外れた銀の指輪。'],
    ['v_beads', '祈りの数珠', '📿', 'common', 45, 1, 1, '黒ずんだ木の数珠。'],
    ['v_bone', '骨細工の賽子', '🎲', 'common', 40, 1, 1, '墓守たちの手慰み。'],
    ['v_shard', '黒曜石の欠片', '🔷', 'uncommon', 90, 1, 1, '鏡のように磨かれた火山硝子。'],
    ['v_amulet', '琥珀の護符', '🧿', 'uncommon', 120, 1, 1, '虫を閉じ込めた琥珀のお守り。'],
    ['v_candle', '銀の燭台', '🕯️', 'uncommon', 190, 1, 2, '礼拝堂から持ち出された燭台。'],
    ['v_dagger', '儀礼の短剣', '🗡️', 'uncommon', 200, 2, 1, '刃の潰された祭具の短剣。'],
    ['v_ruby', '血紅玉', '❤️‍🔥', 'rare', 170, 1, 1, '血のように赤い宝石。'],
    ['v_sapph', '深淵の蒼玉', '💎', 'rare', 190, 1, 1, '光を吸い込む蒼い宝石。'],
    ['v_neck', '金の首飾り', '📿', 'rare', 340, 2, 1, '貴人の墓に納められていた首飾り。'],
    ['v_scepter', '錆びた王笏', '🪄', 'rare', 570, 1, 3, 'かつての王の権威の名残。'],
    ['v_idol', '黒檀の小像', '🗿', 'rare', 370, 1, 2, '名も無き神を象った小さな像。'],
    ['v_chalice', '黄金の聖杯', '🏆', 'epic', 1160, 2, 2, '聖別された黄金の杯。ずしりと重い。'],
    ['v_skull', '聖者の頭骨', '💀', 'epic', 1100, 2, 2, '金箔で装飾された聖遺物。'],
    ['v_casket', '宝石箱', '🧰', 'epic', 1240, 2, 2, '宝石が詰まった小箱。'],
    ['v_crown', '堕ちた王冠', '👑', 'legendary', 2200, 2, 2, '深淵に呑まれた王の冠。'],
    ['v_icon', '古の聖像画', '🖼️', 'legendary', 3480, 2, 3, '失われた聖堂の祭壇画。'],
    ['v_heart', '深淵の心核', '❤️‍🔥', 'mythic', 4000, 2, 2, '深淵の底で脈打ち続ける、赤熱した結晶。'],
    ['v_relic', '原初の聖遺物', '🏺', 'mythic', 6300, 2, 3, '世界が生まれた頃の神々の器と伝わる壺。'],
  ];
  G.VALUABLES = VL.map(([id, name, icon, rarity, value, w, h, desc]) => ({ id, kind: 'valuable', name, icon, rarity, value, price: value, size: [w, h], desc }));

  // ---------------- odd-shaped relics (hades_design.md 5.2) ----------------
  // Not a box of cells but a shape (rows of 'X'): awkward to fit, so worth more a cell than a plain valuable of their rarity and size.
  // value = cells x the plain rate of the rarity a cell (G.RELIC_RATE) x the shape's mark-up (G.RELIC_MUL), rounded to 10.
  // Each has its drawing (art) in its own cells' space, 100 units a cell: the bag draws it over the cells, the icon is it shrunk to fit.
  G.RELIC_RATE = { uncommon: 100, rare: 180, epic: 300, legendary: 570 };
  G.RELIC_MUL = { lt: 1.3, cross: 1.6, step: 2.0 };
  const pR = (x, y, w, h, r) => { r = Math.min(r || 0, w / 2, h / 2); if (!r) return `M${x} ${y}h${w}v${h}h${-w}Z`; return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; };
  const pO = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const pG = (...p) => { let s = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length; i += 2) s += `L${p[i]} ${p[i + 1]}`; return s + 'Z'; };
  const pE = (cx, cy, rx, ry, a) => { const o = []; for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2, x = Math.cos(t) * rx, y = Math.sin(t) * ry; o.push((cx + x * Math.cos(a) - y * Math.sin(a)).toFixed(1), (cy + x * Math.sin(a) + y * Math.cos(a)).toFixed(1)); } return pG(...o); };
  const ring = (cx, cy, r1, r2) => pO(cx, cy, r1) + pO(cx, cy, r2);
  const ly = (d, c, ev, o) => ({ d, c, ev: ev ? 1 : 0, o });
  const IRON = '#6e6a63', IRON2 = '#58544e', RUST = '#7c4f32', BRONZE = '#93763f', BRONZE2 = '#6f5730', BONE = '#d3c7aa', BONE2 = '#a99a7a', WOOD = '#5a4130', WAX = '#d2c39e';
  // links of a chain along a path of points (each link a ring, turned along the way, every other one seen edge on)
  const links = (pts, step, c1, c2) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / step)), a = Math.atan2(by - ay, bx - ax);
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, j = out.length; out.push(j % 2 ? ly(pE(x, y, 21, 7, a), c2) : ly(pE(x, y, 24, 15, a) + pE(x, y, 14, 6, a), c1, 1)); }
    }
    return out;
  };
  const RL = [
    // [id, name, rarity, kind (lt / cross / step), shape, art, desc]
    ['r_keys', '錆びた鍵束', 'uncommon', 'lt', ['XX', 'X.'], [
      ly(ring(55, 55, 40, 29), IRON, 1), ly(ring(98, 54, 17, 8), BRONZE, 1), ly(pR(112, 47, 70, 14, 4), BRONZE), ly(pR(160, 58, 14, 24, 2), BRONZE), ly(pR(178, 58, 10, 16, 2), BRONZE2),
      ly(ring(55, 100, 17, 8), IRON2, 1), ly(pR(48, 114, 14, 72, 4), IRON2), ly(pR(60, 158, 24, 14, 2), IRON2), ly(pR(60, 176, 16, 10, 2), IRON), ly(pO(72, 30, 7), RUST, 0, 0.7)],
    '番人の詰所で錆びついていた鍵の束。どの扉の鍵かは誰も知らない。'],
    ['r_axe', '首斬りの斧', 'uncommon', 'lt', ['XX', 'X.', 'X.'], [
      ly(pR(40, 34, 22, 258, 6), WOOD), ly(pR(37, 232, 28, 9, 3), '#3a2a1e'), ly(pR(37, 252, 28, 9, 3), '#3a2a1e'), ly(pR(37, 272, 28, 9, 3), '#3a2a1e'),
      ly(pR(28, 20, 46, 54, 7), IRON2), ly(pG(70, 30, 150, 10, 190, 20, 196, 60, 188, 94, 150, 88, 70, 64), '#86827a'), ly(pG(184, 22, 196, 60, 188, 94, 178, 90, 186, 60, 176, 26), '#b4b0a6'),
      ly(pO(118, 52, 9), RUST, 0, 0.75), ly(pO(140, 66, 6), RUST, 0, 0.7)],
    '刃の欠けた処刑の斧。柄には何度も巻き直した革の跡がある。'],
    ['r_candle', '曲がった燭台', 'rare', 'lt', ['X.', 'X.', 'XX'], [
      ly(pR(44, 66, 14, 176, 5), BRONZE), ly('M44 236Q44 282 92 282L176 282L176 266L94 266Q58 266 58 236Z', BRONZE), ly(pO(51, 124, 11), BRONZE2), ly(pO(51, 192, 11), BRONZE2),
      ly(pG(22, 70, 80, 70, 70, 50, 32, 50), BRONZE), ly(pR(18, 66, 66, 9, 3), BRONZE2), ly(pR(38, 16, 26, 36, 5), WAX), ly(pR(49, 6, 4, 13, 1), '#2a2018'),
      ly(pG(146, 266, 198, 266, 190, 246, 154, 246), BRONZE), ly(pR(160, 214, 24, 34, 5), WAX), ly(pR(170, 204, 4, 12, 1), '#2a2018'), ly('M64 52q8 10 0 22', '#e4d8b6', 0, 0.6)],
    '礼拝堂の燭台。落盤の下で根元から折れ曲がっている。'],
    ['r_hammer', '祭具の鎚', 'epic', 'lt', ['XXX', '.X.', '.X.'], [
      ly(pR(136, 88, 28, 186, 6), '#4a3526'), ly(pR(131, 196, 38, 10, 3), BRONZE2), ly(pR(131, 216, 38, 10, 3), BRONZE2), ly(pR(131, 236, 38, 10, 3), BRONZE2), ly(pO(150, 282, 15), BRONZE),
      ly(pR(14, 22, 272, 70, 10), IRON), ly(pR(6, 30, 22, 54, 5), IRON2), ly(pR(272, 30, 22, 54, 5), IRON2), ly(pR(70, 17, 18, 80, 3), BRONZE), ly(pR(212, 17, 18, 80, 3), BRONZE),
      ly(ring(150, 57, 22, 13), BRONZE, 1), ly(pG(150, 44, 154, 57, 150, 70, 146, 57), BRONZE2)],
    '儀式で祭壇を打ち鳴らした鎚。打つ面は今もかすかに温かい。'],
    ['r_sigil', '鉄の聖印', 'rare', 'cross', ['.X.', 'XXX', '.X.'], [
      ly(pG(118, 10, 182, 10, 172, 40, 172, 128, 260, 128, 290, 118, 290, 182, 260, 172, 172, 172, 172, 260, 182, 290, 118, 290, 128, 260, 128, 172, 40, 172, 10, 182, 10, 118, 40, 128, 128, 128, 128, 40), IRON),
      ly(ring(150, 150, 64, 47), '#807b72', 1), ly(pO(150, 150, 24), BRONZE), ly(pO(150, 150, 11), BRONZE2),
      ly(pO(150, 36, 8), BRONZE), ly(pO(150, 264, 8), BRONZE), ly(pO(36, 150, 8), BRONZE), ly(pO(264, 150, 8), BRONZE), ly(pO(196, 120, 9), RUST, 0, 0.6)],
    '聖堂の門に打ち付けられていた鉄の聖印。四つの釘穴が残る。'],
    ['r_shackle', '罪人の枷', 'uncommon', 'cross', ['XXX', 'X.X'], [
      ly(pR(18, 28, 264, 44, 12), IRON), ly(pR(26, 62, 44, 104, 9), IRON2), ly(pR(230, 62, 44, 104, 9), IRON2),
      ly(ring(48, 158, 36, 20), '#7a746a', 1), ly(ring(252, 158, 36, 20), '#7a746a', 1),
      ly(pO(48, 50, 7), '#a0927a'), ly(pO(150, 50, 7), '#a0927a'), ly(pO(252, 50, 7), '#a0927a'), ly(pR(96, 34, 30, 30, 8), RUST, 0, 0.55), ly(pO(238, 120, 9), RUST, 0, 0.6)],
    '牢の壁から引き抜かれた枷。両の輪は内側がすり減っている。'],
    ['r_jaw', '巨獣の顎骨', 'rare', 'cross', ['XX', 'X.', 'XX'], [
      ly('M34 22Q12 150 34 278L192 286L192 222L86 214Q70 150 86 86L192 78L192 14Z', BONE), ly('M50 50Q36 150 50 250L64 248Q52 150 64 52Z', BONE2, 0, 0.7),
      ...[0, 1, 2, 3, 4].map((i) => ly(pG(96 + i * 19, 84, 112 + i * 19, 84, 104 + i * 19, 106), '#ece3cb')),
      ...[0, 1, 2, 3, 4].map((i) => ly(pG(96 + i * 19, 216, 112 + i * 19, 216, 104 + i * 19, 194), '#ece3cb')), ly(pO(120, 40, 8), BONE2), ly(pO(120, 258, 8), BONE2)],
    '深い層で見つかった、名の分からない獣の下顎。歯はまだ鋭い。'],
    ['r_grave', '墓標の十字', 'epic', 'cross', ['.X.', 'XXX', '.X.', '.X.'], [
      ly(pR(118, 10, 64, 344, 6), '#615d56'), ly(pR(10, 118, 280, 62, 6), '#615d56'), ly(pG(104, 350, 196, 350, 206, 392, 94, 392), '#4a4640'),
      ly(pR(126, 18, 10, 320, 3), '#77726a', 0, 0.8), ly(pR(18, 126, 264, 10, 3), '#77726a', 0, 0.8),
      ly(ring(150, 149, 50, 34), '#6e5434', 1), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i / 8 * Math.PI * 2; return ly(pE(150 + Math.cos(a) * 42, 149 + Math.sin(a) * 42, 13, 6, a + 1.2), '#5f6a3c'); }),
      ly(pO(150, 300, 9), RUST, 0, 0.7), ly(pO(40, 149, 7), IRON2), ly(pO(260, 149, 7), IRON2)],
    '名の削れた墓標。朽ちた花輪が針金で留めてある。'],
    ['r_spine', '背骨の連なり', 'uncommon', 'step', ['X.', 'XX', '.X'], [
      ly('M44 14L56 14L56 144L150 144L156 144L156 288L144 288L144 156L50 156L44 150Z', '#8a7a60'),
      ...[[50, 30, 1.57], [50, 78, 1.57], [50, 124, 1.57], [96, 150, 0], [142, 150, 0], [150, 196, 1.57], [150, 242, 1.57], [150, 280, 1.57]].map(([x, y, a]) => ly(pE(x, y, 18, 24, a) + pE(x, y, 5, 5, 0), BONE, 1)),
      ...[[50, 54], [50, 101], [119, 150], [150, 219], [150, 262]].map(([x, y]) => ly(pE(x, y, 6, 15, x === 119 ? 0 : 1.57), BONE2))],
    '糸でつないだ背骨。祈祷師が首に掛けていたと言われる。'],
    ['r_chain', '古い鎖', 'rare', 'step', ['X..', 'XX.', '.XX'], links([[50, 12], [50, 150], [150, 150], [150, 250], [290, 250]], 34, IRON, IRON2),
      '橋を吊っていた太い鎖。輪の一つ一つに番号が刻まれている。'],
    ['r_crown', '輪の冠', 'legendary', 'step', ['XXX', 'X.X', 'XXX'], [
      ...[0, 1, 2, 3].map((i) => { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = a + Math.PI / 2; return ly(pG(150 + c * 120 + Math.cos(q) * 22, 150 + s * 120 + Math.sin(q) * 22, 150 + c * 196, 150 + s * 196, 150 + c * 120 - Math.cos(q) * 22, 150 + s * 120 - Math.sin(q) * 22), IRON2); }),
      ly(ring(150, 150, 138, 78), '#5c5852', 1), ly(ring(150, 150, 132, 120), BRONZE2, 1), ly(ring(150, 150, 90, 80), BRONZE2, 1),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i / 8 * Math.PI * 2 + Math.PI / 8; return ly(pO(150 + Math.cos(a) * 106, 150 + Math.sin(a) * 106, 11), '#6a1f1a'); }),
      ...[0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2; return ly(pG(150 + Math.cos(a) * 136 - Math.sin(a) * 12, 150 + Math.sin(a) * 136 + Math.cos(a) * 12, 150 + Math.cos(a) * 149, 150 + Math.sin(a) * 149, 150 + Math.cos(a) * 136 + Math.sin(a) * 12, 150 + Math.sin(a) * 136 - Math.cos(a) * 12), IRON2); })],
    '沈んだ王たちが代々戴いた鉄の冠。宝石は血の色に曇っている。'],
    ['r_altar', '祭壇の鉄枠', 'epic', 'step', ['XXX', 'X.X', 'X.X', 'XXX'], [
      ly(pR(8, 8, 284, 384, 12) + pR(94, 94, 112, 212, 4), '#58544c', 1), ly(pR(22, 22, 256, 356, 8) + pR(80, 80, 140, 240, 6), '#6c675e', 1),
      ...[[50, 50], [250, 50], [50, 350], [250, 350]].map(([x, y]) => ly(pO(x, y, 20), BONE)), ...[[50, 50], [250, 50], [50, 350], [250, 350]].map(([x, y]) => ly(pO(x, y, 8), BONE2)),
      ...[150, 200].map((y) => ly(pO(50, y, 6), '#a0927a')), ...[150, 200].map((y) => ly(pO(250, y, 6), '#a0927a')), ...[150].map((x) => ly(pO(x, 50, 6), '#a0927a')), ly(pO(150, 350, 6), '#a0927a'),
      ly(pR(120, 30, 60, 22, 6), BRONZE), ly(pO(220, 330, 10), RUST, 0, 0.6)],
    '聖遺物を納めていた鉄の枠。中身は抜き取られ、枠だけが残った。'],
  ];
  const cellsOfShape = (rows) => { const o = []; rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'X') o.push([x, y]); }); return o; };
  for (const [id, name, rarity, kind, shape, art, desc] of RL) {
    const n = cellsOfShape(shape).length, value = Math.round(n * G.RELIC_RATE[rarity] * G.RELIC_MUL[kind] / 10) * 10;
    G.VALUABLES.push({ id, kind: 'valuable', name, icon: '🏺', rarity, value, price: value, size: [shape[0].length, shape.length], shape, odd: kind, art, desc });
  }
  G.VALUABLE_BY_ID = Object.fromEntries(G.VALUABLES.map((v) => [v.id, v]));
})();
