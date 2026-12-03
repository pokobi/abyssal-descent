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
    { id: 'cloth', name: '布', def: 0.5, w: 0, col: '#b8a888' },
    { id: 'leather', name: '革', def: 0.8, w: 0.35, col: '#8a5a32' },
    { id: 'scale', name: '鱗', def: 1.05, w: 0.7, col: '#5e8a6a' },
    { id: 'chain', name: '鎖', def: 1.3, w: 1.0, col: '#9aa4ae' },
    { id: 'plate', name: '板金', def: 1.65, w: 1.5, col: '#c8ccd2' },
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
    head2: { desc: '爆発・範囲攻撃の被ダメ-20%', mods: { blastRes: 0.2 } },
    chest1: { desc: '最大HP+25', mods: { maxHp: 25 } },
    chest2: { desc: '炎上と毒の被ダメ-30%', mods: { dotRes: 0.3 } },
    legs1: { desc: '毎秒HP+0.6回復', mods: { hpRegen: 0.6 } },
    legs2: { desc: 'スプリント開始から1秒ごとに移動速度+5%（最大+15%）', mods: { sprintRamp: 0.05 } },
    hands1: { desc: '反動-15%', mods: { recoil: -0.15 } },
    hands2: { desc: '近接攻撃の間隔-20%', mods: { meleeCd: 0.2 } },
    feet1: { desc: 'スライディングの加速+25%', mods: { slideBoost: 0.25 } },
    feet2: { desc: '空中での制御+40%', mods: { airControl: 0.4 } },
  };
  for (const k in FX) FX[k].id = k;
  // ミシック: the same two effects of its part, much stronger (all the mythic numbers are here)
  const FXM = {
    head1: { desc: '状態異常の持続時間-40%', mods: { statusRes: 0.4 } },
    head2: { desc: '爆発・範囲攻撃の被ダメ-40%', mods: { blastRes: 0.4 } },
    chest1: { desc: '最大HP+60', mods: { maxHp: 60 } },
    chest2: { desc: '炎上と毒の被ダメ-60%', mods: { dotRes: 0.6 } },
    legs1: { desc: '毎秒HP+1.5回復', mods: { hpRegen: 1.5 } },
    legs2: { desc: 'スプリント開始から1秒ごとに移動速度+8%（最大+24%）', mods: { sprintRamp: 0.08 } },
    hands1: { desc: '反動-30%', mods: { recoil: -0.3 } },
    hands2: { desc: '近接攻撃の間隔-35%', mods: { meleeCd: 0.35 } },
    feet1: { desc: 'スライディングの加速+50%', mods: { slideBoost: 0.5 } },
    feet2: { desc: '空中での制御+80%', mods: { airControl: 0.8 } },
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
      price: Math.round(RPRICE[r] * (0.7 + M.def * 0.5) * (S.id === 'chest' ? 1.3 : S.id === 'hands' ? 0.75 : 1) / 10) * 10,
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
    { id: 'red', name: '被ダメ軽減', min: 2, max: 5, stat: 'armor', cat: 'def' },
    { id: 'heal', name: '回復力', min: 4, max: 8, stat: 'healMul', cat: 'def' },
    { id: 'vamp', name: '吸血', min: 0.5, max: 3, stat: 'lifesteal', cat: 'def' },
    { id: 'elres', name: '属性耐性', min: 2, max: 15, stat: 'elRes_', perEl: true, elWord: '耐性', cat: 'def' },
    { id: 'move', name: '移動速度', min: 2, max: 5, stat: 'moveSpeed', cat: 'mov' },
    { id: 'luck', name: '幸運', min: 3.5, max: 7.5, stat: 'luck', cat: 'earn' },          // +0.035 .. +0.075 luck (a 幸運 boon is +0.35)
    { id: 'coin', name: 'コイン獲得', min: 3.5, max: 7.5, stat: 'coinMul', cat: 'earn' },
  ];
  G.ENCHANT_BY_ID = Object.fromEntries(G.ENCHANTS.map((e) => [e.id, e]));
  G.ENCHANT_BY_ID.op = G.ENCHANT_BY_ID.reload; // saves from before 操作速度 became リロード速度 still carry id 'op'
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
  const ENCH_LEAN = { head: ['crit', 'critd', 'skill'], chest: ['red', 'heal', 'vamp', 'elres'], legs: ['red', 'heal', 'vamp', 'elres', 'move'], hands: ['reload', 'cdr', 'grapple', 'dmg', 'melee'], feet: ['move', 'luck', 'coin'] };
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
  G.armorFixedText = (f) => f.desc || '';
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
  G.VALUABLE_BY_ID = Object.fromEntries(G.VALUABLES.map((v) => [v.id, v]));
})();
