'use strict';
// Armour (5 slots x 5 materials x 5 rarities = 125 pieces) and valuables (sell-only loot).
(function () {
  // ---------------- armour ----------------
  // defence is its own number (damage x 100 / (100 + defence)), separate from the "被ダメージ軽減" percentage.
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
    chest: { cloth: '布の外套', leather: '革の鎧', scale: '鱗の鎧', chain: '鎖帷子', plate: '鋼の胸当て' },
    legs: { cloth: '布のズボン', leather: '革のズボン', scale: '鱗の脚当て', chain: '鎖のズボン', plate: '鋼の腿当て' },
    hands: { cloth: '布の手袋', leather: '革の手袋', scale: '鱗の籠手', chain: '鎖の手甲', plate: '鋼の籠手' },
    feet: { cloth: '布の靴', leather: '革の長靴', scale: '鱗の靴', chain: '鎖のすね当て', plate: '鉄靴' },
  };
  const PREFIX = { common: '古びた', uncommon: '', rare: '上質な', epic: '特注の' };
  const LEGEND = {
    head: { cloth: '黒絹の頭巾', leather: '盗賊の革帽子', scale: '黒竜の鱗兜', chain: '聖堂騎士の鎖頭巾', plate: '城主の大兜' },
    chest: { cloth: '黒絹の外套', leather: '盗賊の革鎧', scale: '黒竜の鱗鎧', chain: '聖堂騎士の鎖帷子', plate: '城主の胸当て' },
    legs: { cloth: '黒絹のズボン', leather: '盗賊の革ズボン', scale: '黒竜の脚当て', chain: '聖堂騎士の鎖ズボン', plate: '城主の腿当て' },
    hands: { cloth: '錬金術師の手袋', leather: '盗賊の革手袋', scale: '黒竜の籠手', chain: '聖堂騎士の手甲', plate: '城主の籠手' },
    feet: { cloth: '黒絹の靴', leather: '盗賊の長靴', scale: '黒竜の靴', chain: '聖堂騎士のすね当て', plate: '城主の鉄靴' },
  };
  // ミシック: names of their own
  const MYTHN = {
    head: { cloth: '天女の髪飾り', leather: '鬼の角兜', scale: '白竜の兜', chain: '大天使の鎖頭巾', plate: '深淵王の大兜' },
    chest: { cloth: '天の羽衣', leather: '鬼の革鎧', scale: '白竜の鱗鎧', chain: '大天使の鎖帷子', plate: '深淵王の胸当て' },
    legs: { cloth: '天女の袴', leather: '鬼のズボン', scale: '白竜の脚当て', chain: '大天使の鎖ズボン', plate: '深淵王の腿当て' },
    hands: { cloth: '天女の手袋', leather: '鬼の手甲', scale: '白竜の籠手', chain: '大天使の手甲', plate: '深淵王の籠手' },
    feet: { cloth: '天女の靴', leather: '鬼の長靴', scale: '白竜の靴', chain: '大天使のすね当て', plate: '深淵王の鉄靴' },
  };
  G.ARMOR = [];
  for (const S of G.ARMOR_SLOTS) for (const M of G.ARMOR_MATS) for (const r of G.RARITY_ORDER) {
    const name = r === 'mythic' ? MYTHN[S.id][M.id] : r === 'legendary' ? LEGEND[S.id][M.id] : PREFIX[r] + NOUN[S.id][M.id];
    const def = Math.max(1, Math.round(S.def * M.def * RMUL[r]));
    const weight = Math.round(S.w * M.w * 100) / 100;
    G.ARMOR.push({
      id: `ar_${S.id}_${M.id}_${r}`, kind: 'armor', slot: S.id, mat: M.id, rarity: r, name, icon: S.icon, def, weight,
      price: Math.round(RPRICE[r] * (0.7 + M.pr * 0.5) * (S.id === 'chest' ? 1.3 : S.id === 'hands' ? 0.75 : 1) / 10) * 10,
      desc: `${S.name}防具（${M.name}）・防御力${def}${weight ? `・重さ${weight}` : '・重さなし'}`,
      size: S.size,
    });
  }
  G.ARMOR_BY_ID = Object.fromEntries(G.ARMOR.map((a) => [a.id, a]));
  // ---------------- main stat ----------------
  // one per piece (it.main = { id, el? }): its kind drawn from the part's pool, its value set by the piece's rarity alone (v: コモン..ミシック,
  // never stored on the piece). w: how often a kind comes; the three every part can have come half as often as a part's own.
  // stat / flat / perEl: as the enchantments (an id shared with an enchantment is the same kind: never both on one piece)
  const ALL = ['head', 'chest', 'legs', 'hands', 'feet'];
  G.ARMOR_MAINS = [
    { id: 'crit', name: '会心率', stat: 'critChance', v: [4, 6, 9, 12, 15, 20], slots: ['head'], w: 2 },
    { id: 'critd', name: '会心ダメージ', stat: 'critMul', v: [9, 12, 18, 24, 30, 40], slots: ['head'], w: 2 },
    { id: 'skill', name: 'スキルダメージ', stat: 'skillDmg', v: [8, 10, 15, 20, 25, 32], slots: ['head'], w: 2 },
    { id: 'red', name: '被ダメージ軽減', stat: 'armor', v: [1.5, 2, 3, 4.5, 6, 7.5], slots: ['chest', 'legs'], w: 2 },
    { id: 'heal', name: '回復力', stat: 'healMul', v: [6, 9, 12, 15, 18, 22], slots: ['chest'], w: 2 },
    { id: 'move', name: '移動速度', stat: 'moveSpeed', v: [3, 4, 6, 7, 9, 12], slots: ['legs', 'feet'], w: 2 },
    { id: 'melee', name: '近接ダメージ', stat: 'meleeDmg', v: [8, 10, 15, 20, 25, 32], slots: ['hands'], w: 2 },
    { id: 'blast', name: '爆発ダメージ', stat: 'explosionDmg', v: [8, 10, 15, 20, 25, 32], slots: ['hands'], w: 2 },
    { id: 'eldmg', name: '属性ダメージ', stat: 'elDmg_', perEl: true, elWord: '属性ダメージ', v: [9, 12, 18, 24, 30, 40], slots: ['hands'], w: 2 },
    { id: 'reload', name: 'リロード速度', stat: 'reloadSpeed', v: [6, 9, 12, 15, 18, 22], slots: ['hands'], w: 2 },
    { id: 'cdr', name: 'スキルクールタイム短縮', stat: 'cdr', v: [3, 4, 6, 9, 12, 15], slots: ['hands'], w: 2 },
    { id: 'grapple', name: 'グラップルクールタイム短縮', stat: 'grappleCd', v: [6, 9, 12, 15, 18, 22], slots: ['feet'], w: 2 },
    { id: 'luck', name: '幸運', stat: 'luck', v: [6, 7, 9, 12, 15, 18], slots: ['feet'], w: 2 },
    { id: 'coin', name: 'コイン獲得', stat: 'coinMul', v: [6, 7, 9, 12, 15, 18], slots: ['feet'], w: 2 },
    { id: 'hp', name: '最大HP', stat: 'maxHpPct', v: [3, 4, 6, 7, 9, 11], slots: ALL, w: 1 },
    { id: 'dmg', name: '与ダメージ', stat: 'dmg', v: [3, 4, 6, 8, 10, 12], slots: ALL, w: 1 },
    { id: 'elm', name: '属性熟練', stat: 'elMastery', flat: true, v: [15, 22, 33, 45, 57, 75], slots: ALL, w: 1 },
  ];
  G.ARMOR_MAIN_BY_ID = Object.fromEntries(G.ARMOR_MAINS.map((m) => [m.id, m]));
  const ELS = ['fire', 'water', 'ice', 'volt', 'wind', 'earth'];
  G.mainPool = (slot) => G.ARMOR_MAINS.filter((m) => m.slots.includes(slot));
  // a main for a piece of this part, of any kind but `not` (an id: the one it has, at the forge; or a list of ids, kept to while the part
  // has a kind left)
  G.rollMain = function (slot, rnd, not) {
    rnd = rnd || Math.random;
    const all = G.mainPool(slot), no = Array.isArray(not) ? not : [not], left = all.filter((m) => !no.includes(m.id));
    const pool = left.length || !Array.isArray(not) ? left : all;
    let x = rnd() * pool.reduce((s, m) => s + m.w, 0), m = pool[pool.length - 1];
    for (const q of pool) { x -= q.w; if (x < 0) { m = q; break; } }
    const o = { id: m.id };
    if (m.perEl) o.el = ELS[Math.floor(rnd() * ELS.length)];
    return o;
  };
  // the value of a piece's main (a number as an enchantment's v: percent, or plain for a flat kind)
  G.mainV = (it) => { const d = it && G.ARMOR_BY_ID[it.id], M = it && it.main && G.ARMOR_MAIN_BY_ID[it.main.id]; return d && M ? M.v[Math.max(0, G.RARITY_ORDER.indexOf(d.rarity))] : 0; };
  // the stat key and amount it adds (as applyArmor adds them)
  G.mainMod = (it) => { const M = it && it.main && G.ARMOR_MAIN_BY_ID[it.main.id]; if (!M) return null; const v = G.mainV(it); return [M.perEl ? M.stat + (it.main.el || 'fire') : M.stat, M.flat ? v : v / 100]; };
  G.mainText = (it) => { const M = it && it.main && G.ARMOR_MAIN_BY_ID[it.main.id]; if (!M) return ''; const v = G.mainV(it); if (M.perEl) { const L = G.Elem && G.Elem.BY[it.main.el]; return `${L ? L.icon + L.name : ''}${M.elWord}+${v}%`; } return M.flat ? `${M.name}+${v}` : `${M.name}+${v}%`; };
  // an enchantment is the main's kind (属性ダメージ only of the same element)
  G.enchClash = (main, e) => { const E = e && G.ENCHANT_BY_ID[e.id]; return !!(main && E && E.id === main.id && (!E.perEl || e.el === main.el)); };
  // random enchantments: a piece has a set number of them by rarity (G.ENCH_SLOTS); kind and value random (0.1 steps), no kind twice on one piece.
  // cat: the group the status screen adds them up in (G.ENCHANT_CATS)
  G.ENCHANT_CATS = [{ id: 'atk', name: '攻め' }, { id: 'use', name: '扱い' }, { id: 'def', name: '守り' }, { id: 'mov', name: '動き' }, { id: 'earn', name: '稼ぎ' }];
  // min..max: the whole range of a kind. A piece draws from a band of it set by its rarity (G.ENCH_BAND), so the rarer the piece, the higher
  // the values. The kinds that work whatever you play keep a narrow range; the ones that work only for one way of playing a wide, high one.
  G.ENCHANTS = [
    { id: 'dmg', name: '与ダメージ', min: 1.4, max: 3.5, stat: 'dmg', cat: 'atk' },
    { id: 'crit', name: '会心率', min: 1.05, max: 8.4, stat: 'critChance', cat: 'atk' },
    { id: 'critd', name: '会心ダメージ', min: 2.1, max: 16.8, stat: 'critMul', cat: 'atk' },
    { id: 'defign', name: '防御無視', min: 0.7, max: 4.2, stat: 'defIgnore', cat: 'atk' },   // the enemy's defence ignored (combat.js C.defK)
    { id: 'skill', name: 'スキルダメージ', min: 2.1, max: 11.2, stat: 'skillDmg', cat: 'atk' },
    { id: 'melee', name: '近接ダメージ', min: 2.1, max: 11.2, stat: 'meleeDmg', cat: 'atk' },
    { id: 'blast', name: '爆発ダメージ', min: 2.1, max: 11.2, stat: 'explosionDmg', cat: 'atk' },
    // elements (element.js): 属性熟練, a plain number. (属性ダメージ is no enchantment any more, 2026-12-18: the hands' main alone gives it. One on
    // an older piece is drawn again as another kind, as 属性耐性 was: G.armorFix)
    { id: 'elm', name: '属性熟練', min: 4.2, max: 31.5, stat: 'elMastery', flat: true, cat: 'atk' },
    { id: 'reload', name: 'リロード速度', min: 2.8, max: 5.6, stat: 'reloadSpeed', cat: 'use' },
    { id: 'cdr', name: 'スキルクールタイム短縮', min: 0.7, max: 5.6, stat: 'cdr', cat: 'use' },
    { id: 'grapple', name: 'グラップルクールタイム短縮', min: 0.7, max: 7, stat: 'grappleCd', cat: 'use' },
    { id: 'red', name: '被ダメージ軽減', min: 0.7, max: 2.1, stat: 'armor', cat: 'def' },
    { id: 'heal', name: '回復力', min: 2.8, max: 5.6, stat: 'healMul', cat: 'def' },
    { id: 'move', name: '移動速度', min: 1.4, max: 3.5, stat: 'moveSpeed', cat: 'mov' },
    { id: 'luck', name: '幸運', min: 2.45, max: 5.25, stat: 'luck', cat: 'earn' },          // +0.0245 .. +0.0525 luck (a 幸運 boon is +0.35)
    { id: 'coin', name: 'コイン獲得', min: 2.45, max: 5.25, stat: 'coinMul', cat: 'earn' },
  ];
  G.ENCHANT_BY_ID = Object.fromEntries(G.ENCHANTS.map((e) => [e.id, e]));
  G.ENCHANT_BY_ID.op = G.ENCHANT_BY_ID.reload; // saves from before 操作速度 became リロード速度 still carry id 'op'
  G.ENCHANT_BY_ID.vamp = G.ENCHANT_BY_ID.heal; // and pieces from before 吸血 was taken out (2026-12-04) carry 'vamp': read as 回復力
  // ---------------- durability ----------------
  // every piece has a total durability by rarity; hits you take wear the pieces you are wearing. At 0 the piece is broken (it.broken):
  // it stays where it is, but its defence, main and enchantments do nothing until it is repaired (inventory.js).
  // (an item with no 'dur' field is brand new: shop stock, older saves)
  G.ARMOR_DUR = { common: 100, uncommon: 150, rare: 220, epic: 320, legendary: 450, mythic: 650 };
  G.armorMaxDur = (d) => (d ? G.ARMOR_DUR[d.rarity] || 100 : 0);
  // ---------------- enchantment slots ----------------
  // the number of enchantments is set by the rarity. A piece from an older save with fewer is filled up when it is made (inventory.js IV.make);
  // one that has more keeps them (G.armorSlots is the larger of the two).
  G.ENCH_SLOTS = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 4 };
  G.armorSlots = (it) => { const d = it && G.ARMOR_BY_ID[it.id]; return Math.max(d ? G.ENCH_SLOTS[d.rarity] || 0 : 0, (it && it.ench ? it.ench.length : 0)); };

  // the part of a kind's range a rarity draws from (fractions of min..max): the rarer, the higher. A コモン has no enchantments; one from an
  // older save is treated as an アンコモン.
  G.ENCH_BAND = { common: [0, 0.5], uncommon: [0, 0.5], rare: [0.15, 0.65], epic: [0.3, 0.8], legendary: [0.45, 0.95], mythic: [0.6, 1] };
  // [lo, hi] a kind is drawn at for a rarity: rounded to the 0.1 (a whole number for a flat kind), halves up
  G.enchantBand = function (E, rarity) {
    const b = G.ENCH_BAND[rarity] || G.ENCH_BAND.uncommon, u = E.flat ? 1 : 10;
    const at = (f) => Math.round((E.min + (E.max - E.min) * f) * u + 1e-6) / u;
    return [at(b[0]), at(b[1])];
  };
  // one enchantment of a kind not in `not` (ids) and not the piece's main (main: it.main), every kind as likely; null when every kind is taken
  G.rollEnchant = function (rarity, rnd, main, not) {
    rnd = rnd || Math.random;
    const pool = G.ENCHANTS.filter((e) => !(not && not.includes(e.id)) && !(main && main.id === e.id && !e.perEl));
    if (!pool.length) return null;
    const e = pool[Math.floor(rnd() * pool.length)];
    // every step (0.1, a flat kind's 1) of the rarity's band is equally likely
    const [lo, hi] = G.enchantBand(e, rarity), u = e.flat ? 1 : 10, steps = Math.round((hi - lo) * u);
    const o = { id: e.id, v: Math.round((lo + Math.floor(rnd() * (steps + 1)) / u) * u) / u };
    if (e.perEl) { const els = main && main.id === e.id ? ELS.filter((x) => x !== main.el) : ELS; o.el = els[Math.floor(rnd() * els.length)]; }
    return o;
  };
  // the full set for a new piece (main: its main, never drawn again)
  G.rollEnchants = function (rarity, rnd, main) {
    const out = [], n = G.ENCH_SLOTS[rarity] || 0;
    for (let i = 0; i < n; i++) { const o = G.rollEnchant(rarity, rnd, main, out.map((e) => e.id)); if (o) out.push(o); }
    return out;
  };
  // a piece put right (made, or read from an older save): a main of its part (one with none, or of a kind its part has not, gets one);
  // an enchantment of a kind there is no more (属性耐性, 属性ダメージ), of the main's kind or a second of a kind drawn again as another kind
  G.armorFix = function (it, rnd) {
    const d = it && G.ARMOR_BY_ID[it.id]; if (!d) return it;
    const M = it.main && G.ARMOR_MAIN_BY_ID[it.main.id], ench = Array.isArray(it.ench) ? it.ench : [];
    // (a new main for an older piece: a kind none of its enchantments is, where the part has one)
    if (!M || !M.slots.includes(d.slot)) it.main = G.rollMain(d.slot, rnd, ench.map((e) => (G.ENCHANT_BY_ID[e.id] || {}).id));
    else if (M.perEl && !ELS.includes(it.main.el)) it.main = { id: M.id, el: ELS[0] };
    if (Array.isArray(it.ench)) {
      // the sound ones kept where they are, then the others drawn again in their places
      const keep = [], ids = [];
      for (const e of ench) { const E = e && G.ENCHANT_BY_ID[e.id], ok = !!E && !G.enchClash(it.main, e) && !ids.includes(E.id); keep.push(ok); if (ok) ids.push(E.id); }
      const out = [];
      ench.forEach((e, i) => { if (keep[i]) { out.push(e); return; } const o = G.rollEnchant(d.rarity, rnd, it.main, ids); if (o) { out.push(o); ids.push(o.id); } });
      it.ench = out;
    }
    return it;
  };
  // re-rolling one enchantment at the forge (forge.js): the price by rarity, x1.5 for every time this piece was re-rolled before (it.rr,
  // shared with the main's re-roll, which costs G.MAIN_REROLL_MUL times as much)
  G.REROLL_BASE = { common: 60, uncommon: 60, rare: 100, epic: 160, legendary: 240, mythic: 360 };
  G.MAIN_REROLL_MUL = 3;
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
    ['v_bone', '骨のサイコロ', '🎲', 'common', 40, 1, 1, '墓守たちの手慰み。'],
    ['v_shard', '黒曜石の欠片', '🔷', 'uncommon', 90, 1, 1, '鏡のように磨かれた火山硝子。'],
    ['v_amulet', '琥珀の護符', '🧿', 'uncommon', 120, 1, 1, '虫を閉じ込めた琥珀のお守り。'],
    ['v_candle', '銀の燭台', '🕯️', 'uncommon', 190, 1, 2, '礼拝堂から持ち出された燭台。'],
    ['v_dagger', '儀礼の短剣', '🗡️', 'uncommon', 200, 2, 1, '刃の潰された祭具の短剣。'],
    ['v_ruby', 'ルビー', '❤️‍🔥', 'rare', 170, 1, 1, '血のように赤い宝石。'],
    ['v_sapph', 'サファイア', '💎', 'rare', 190, 1, 1, '光を吸い込む蒼い宝石。'],
    ['v_neck', '金の首飾り', '📿', 'rare', 340, 2, 1, '貴人の墓に納められていた首飾り。'],
    ['v_scepter', '錆びた王笏', '🪄', 'rare', 570, 1, 3, 'かつての王の権威の名残。'],
    ['v_idol', '黒檀の小像', '🗿', 'rare', 370, 1, 2, '名も無き神を象った小さな像。'],
    ['v_chalice', '黄金の聖杯', '🏆', 'epic', 1160, 2, 2, '聖別された黄金の杯。ずしりと重い。'],
    ['v_skull', '聖者の頭骨', '💀', 'epic', 1100, 2, 2, '金箔で装飾された頭骨。聖堂に祀られていた。'],
    ['v_casket', '宝石箱', '🧰', 'epic', 1240, 2, 2, '宝石が詰まった小箱。'],
    ['v_crown', '血染めの王冠', '👑', 'legendary', 2200, 2, 2, '深淵に呑まれた王の冠。'],
    ['v_icon', '古い聖像画', '🖼️', 'legendary', 3480, 2, 3, '失われた聖堂の祭壇画。'],
    ['v_heart', '黒曜石の心臓', '❤️‍🔥', 'mythic', 4000, 2, 2, '深淵の底で脈打ち続ける赤熱した結晶。'],
    ['v_relic', '聖骸布', '🧣', 'mythic', 6300, 2, 3, '聖者の亡骸を包んだと伝わる布。'],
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
    '深い層で見つかった名の分からない獣の下顎。歯はまだ鋭い。'],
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
    '聖者の遺骨を納めていた鉄の枠。中身は抜き取られ、枠だけが残った。'],
  ];
  const cellsOfShape = (rows) => { const o = []; rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === 'X') o.push([x, y]); }); return o; };
  for (const [id, name, rarity, kind, shape, art, desc] of RL) {
    const n = cellsOfShape(shape).length, value = Math.round(n * G.RELIC_RATE[rarity] * G.RELIC_MUL[kind] / 10) * 10;
    G.VALUABLES.push({ id, kind: 'valuable', name, icon: '🏺', rarity, value, price: value, size: [shape[0].length, shape.length], shape, odd: kind, art, desc });
  }
  G.VALUABLE_BY_ID = Object.fromEntries(G.VALUABLES.map((v) => [v.id, v]));
})();
