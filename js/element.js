'use strict';
// Elements, and the statuses that ride on them (2026-12-20): burning goes only on a foe that carries fire, and keeps the fire on while it
// burns; ice laid on a foe slows it. A reaction spends both elements and those statuses. A status never lays an element itself.
// A hit that carries an element leaves it on the foe (fire / water / ice / volt, 8 s). A different element landing on it sets off a reaction and both are spent.
// Wind and earth never stay: they only act on what is already there. A foe born with an element keeps it for good (it reacts, it is never replaced).
// The player can carry an element too (from the attacks of elemental foes) and suffers the reactions in a milder form.
// Reaction strength: 属性熟練 (elMastery) on its own curve, times the reaction boons (reactDmg / rx_*) as a separate factor.
(function () {
  const EL = (G.Elem = {});
  let P = null, C = null;
  EL.init = function () { P = G.player; C = G.combat; EL.crystals.length = 0; if (G.save && G.save.mark) for (const c of EL.CODEX) if (c.always) G.save.mark('items', c.id); };

  EL.LIST = [
    { id: 'fire', name: '炎', icon: '🔥', col: '#ff6a3a', hex: 0xff6a3a, aura: true },
    { id: 'water', name: '水', icon: '💧', col: '#3f9dff', hex: 0x3f9dff, aura: true },
    { id: 'ice', name: '氷', icon: '❄️', col: '#a8ecff', hex: 0xa8ecff, aura: true },
    { id: 'volt', name: '雷', icon: '⚡', col: '#b88cff', hex: 0xb88cff, aura: true },
    { id: 'wind', name: '風', icon: '🌪️', col: '#4fd8c0', hex: 0x4fd8c0, aura: false },
    { id: 'earth', name: '地', icon: '🪨', col: '#e0a640', hex: 0xe0a640, aura: false },
  ];
  EL.IDS = EL.LIST.map((x) => x.id);
  EL.LIST.forEach((x) => { x.desc = { fire: '炎上は炎が付いた敵にだけ付く。燃えている間は炎が消えない。水が付いた敵に当てると沸騰（+50%）・氷が付いた敵に当てると熱融（+100%）。', water: 'ほかの属性の下地。炎で沸騰・氷で凍結・雷で漏電。炎上中の敵に当てると炎上が消える。', ice: '付いている間は鈍化（20%・強敵とボスは10%）。水で凍結・炎が付いた敵に当てると熱融（+50%）・雷で脆化。', volt: '炎で爆轟・水で漏電・氷で脆化。', wind: '敵に残らない。付いている属性を周囲6mの敵へ広げてその属性の耐性を下げる（旋風）。', earth: '敵に残らない。付いている属性で結晶を作る（晶壁）。凍結中の敵を砕く（粉砕）。' }[x.id]; });
  EL.BY = Object.fromEntries(EL.LIST.map((x) => [x.id, x]));
  EL.idx = (id) => EL.IDS.indexOf(id) + 1; // 0 = none (wire format)
  EL.of = (i) => EL.IDS[i - 1] || null;

  EL.RX = {
    boil: { name: '沸騰', col: '#ff9a5a', desc: '炎と水。炎が付いた敵に水で+100%・水が付いた敵に炎で+50%。' },
    thaw: { name: '熱融', col: '#ffb0c8', desc: '炎と氷。炎が付いた敵に氷で+50%・氷が付いた敵に炎で+100%。' },
    freeze: { name: '凍結', col: '#9fe0ff', desc: '水と氷。通常の敵は3秒・精鋭と強敵は1.5秒凍る。ボスは凍らず3秒間60%鈍化。' },
    shatter: { name: '粉砕', col: '#e8f8ff', desc: '凍結中の敵に地属性・近接の重撃・パイルドライバー。凍結を割って大ダメージ。' },
    blast: { name: '爆轟', col: '#ff6aa8', desc: '炎と雷。半径4mの爆発とノックバック。' },
    leak: { name: '漏電', col: '#7aa8ff', desc: '水と雷。4秒間0.5秒ごとにダメージ。近くの水が付いた敵にも移る。' },
    brittle: { name: '脆化', col: '#d0b8ff', desc: '氷と雷。8秒間その敵の被ダメージ+25%（強敵とボスは+15%）。' },
    swirl: { name: '旋風', col: '#4fd8c0', desc: '風と炎・水・氷・雷。周囲6mの敵に同じ属性をばら撒き、8秒間その属性の耐性-30%（強敵とボスは-15%）。' },
    crystal: { name: '晶壁', col: '#e0a640', desc: '地と炎・水・氷・雷。結晶が落ちる。拾うとオーバーシールドとその属性の耐性を得る。' },
  };

  // the codex page (js/codex.js): the elements are always shown, a reaction once you have set it off
  EL.CODEX = [
    { id: 'el_about', name: '属性について', icon: '🌈', rarity: 'common', cat: '属性', always: true, desc: '【属性】炎・水・氷・雷は当たった敵に8秒間残る（自分にも6秒）。風と地は残らず、付いている属性に作用する。\n【反応】属性が残っている敵に違う属性が当たると反応が起き、両方の属性と炎上・鈍化が消える。炎上が消える反応は炎上の段1つにつき反応ダメージ+5%。\n【炎上・鈍化】炎上させる武器や技は炎を付与してから燃やす。氷が付いた敵は鈍化する。\n【反応の間隔】属性のない敵にはいつでも付く。反応を起こせるのは銃が同じ敵へ2.5秒に1回・近接が1秒に1回。スキル・アルティメット・投擲物は毎回。加護が付ける属性は同じ敵へ2.5秒に1回。\n【属性を帯びた敵】常に属性を帯びた敵は上書きされず、ほかの属性で必ず反応する（同じ敵では1秒に1回）。\n【能力値】属性熟練：反応が強くなる。属性耐性：その属性の被ダメージが減る。' },
    ...['fire', 'water', 'ice', 'volt', 'wind', 'earth'].map((id) => ({ id: 'el_' + id, always: true, cat: '属性' })),
    ...Object.entries({ boil: '♨️', thaw: '🌡️', freeze: '🧊', shatter: '💎', blast: '💥', leak: '🔌', brittle: '💔', swirl: '🌀', crystal: '💠' }).map(([id, icon]) => ({ id: 'rx_' + id, icon, rarity: 'rare', cat: '反応' })),
  ];
  // does the player have any way to leave an element? (the element boons are offered only then)
  // an element on a gun / melee weapon, an elemental skill or ultimate, an elemental grenade in the bag, or a boon or skill augment
  // that lays fire / ice / volt (what sets foes alight lays fire first)
  EL.hasSource = function (P) {
    if (!P) return false;
    for (const w of P.weapons || []) if (EL.wEl(w)) return true;
    if (P.melee && EL.wEl(P.melee)) return true;
    for (const s of P.skills || []) if (s && EL.skEl(s.id)) return true;
    for (const id of Object.keys(P.grenades || {})) if (P.grenades[id] > 0 && EL.GREN[id]) return true;
    for (const id of ['k_ash', 'k_icegrave', 'k_chain', 'h_chain', 'h_critchain', 'm_trail', 'x_frostaura', 'o_thunderjump', 'o_meleeshock', 'p_fire', 'p_frost', 'p_shock', 'z_storm', 'z_myth']) if (P.has(id)) return true;
    const st = P.stats || {};
    if (st.techShock > 0) return true;
    for (const id of P.buffs ? P.buffs.keys() : []) if (/_(oh_burn|oh_frost|oh_shock|x_fire|x_frost|x_burn)$/.test(id)) return true;
    return false;
  };
  EL.isElementBoon = (b) => !!b && (b.cat === 'attr' || /^s_elMastery_/.test(b.id));
  EL.AURA_T = 8;
  for (const c of EL.CODEX) { const k = c.id.slice(3); if (c.id.startsWith('el_') && EL.BY[k]) Object.assign(c, { name: EL.BY[k].name + '属性', icon: EL.BY[k].icon, rarity: 'common', desc: EL.BY[k].desc }); if (c.id.startsWith('rx_')) Object.assign(c, { name: EL.RX[k].name, desc: EL.RX[k].desc }); }
  EL.SELF_T = 6;
  // how often one source can leave its element on the same foe (s): guns per weapon, melee, boon procs. Skills, ultimates, grenades, the pile driver: every time.
  EL.ICD = { bullet: 2.5, melee: 1.0, buff: 2.5 };

  // what each skill / ultimate / grenade carries
  EL.SK = {
    fireball: 'fire', sk_ride: 'fire', ult_meteorride: 'fire', firestorm: 'fire', sk_sunburst: 'fire', ult_inferno: 'fire', ult_phoenix: 'fire',
    waterbolt: 'water', whirlpool: 'water', ult_tsunami: 'water',
    icespear: 'ice', frostnova: 'ice', ult_cryo: 'ice',
    chain: 'volt', chain2: 'volt', leap: 'volt', dash2: 'volt', ult_judgement: 'volt',
    shockwave: 'wind',
    spikes: 'earth', quake: 'earth', groundpound: 'earth', meteor: 'earth', ult_meteor: 'earth',
  };
  // (a skill an augment turns to an element counts as one of it in everything: EL.TURNS)
  EL.TURNS = { sk_missile: [['x_volt', 'volt']] };
  const skm = (id) => (G.abilities && G.abilities.skm && G.player && G.player.buffs ? G.abilities.skm(id) : null);
  EL.skEl = (id) => { if (!id) return null; const t = EL.TURNS[id], m = t && skm(id), r = m && t.find((x) => m[x[0]]); return r ? r[1] : EL.SK[id] || null; };
  // the element a skill in hand shows (its picture, its mark): its own, or the one its augments lay on what it hits or leaves behind
  const LAYS = [['oh_burn', 'fire'], ['x_burn', 'fire'], ['x_fire', 'fire'], ['oh_frost', 'ice'], ['x_frost', 'ice'], ['oh_shock', 'volt']];
  EL.ofSlot = (sk) => { const id = sk && sk.def && sk.def.id; if (!id) return null; const e = EL.skEl(id), m = e ? null : skm(id), r = m && LAYS.find((x) => m[x[0]]); return e || (r ? r[1] : null); };
  // the element a gun / melee weapon carries: what it was born with, then one of its own (from an older run), then its 属性コア
  EL.isChaos = (w) => !!(w && w.atts && w.atts.core === 'c_chaos');
  EL.chaosFor = function (e) {
    const a = EL.auraOf(e);
    if (a === 'fire') return 'water'; // 沸騰 (×2.0)
    if (a === 'ice') return 'fire'; // 熱融 (×2.0)
    if (a === 'water') return 'volt'; // 漏電
    if (a === 'volt') return 'fire'; // 爆轟
    EL._chaosI = ((EL._chaosI || 0) + 1) % 4; return ['fire', 'water', 'ice', 'volt'][EL._chaosI]; // nothing on it yet: lay one down
  };
  // the 属性ダメージ a weapon's 属性コア adds to that weapon's own attacks (info.elBonus, read by C.damageEnemy); none on one with an element of its own
  EL.coreDmg = function (w) {
    if (!w || !w.def || G.ownEl(w)) return 0;
    const a = w.atts && w.atts.core && G.ATT_BY_ID[w.atts.core];
    return (a && a.mods && a.mods['elDmg+']) || 0;
  };
  EL.wEl = function (w) {
    if (!w || !w.def) return null;
    if (w.def.el) return w.def.el;
    if (w.el) return w.el; // (given one of its own in an older run)
    const a = w.atts && w.atts.core && G.ATT_BY_ID[w.atts.core];
    return (a && a.mods && a.mods.el) || null;
  };
  // grenades
  EL.GREN = { g_fire: 'fire', g_cryo: 'ice', g_shock: 'volt', g_nail: 'earth', g_water: 'water' };

  // ---------------------------------------------------------------- the element mark on icons
  // which element does this thing leave? (a gun / melee weapon / its definition, an attachment, a skill, a grenade). null = none.
  const TRAIT_EL = { incendiary: 'fire', cryo: 'ice', shock: 'volt' };
  EL.tagOf = function (o) {
    if (!o) return null;
    if (o.def && o.def !== o) { // a weapon in hand / in a bag: its own element, its 属性コア, then what the kind is born with
      const e = EL.wEl(o); if (e) return e;
      return EL.tagOf(o.def);
    }
    switch (o.kind) {
      case 'weapon': return o.el || TRAIT_EL[o.trait] || null;
      case 'melee': return o.el || null;
      case 'attachment': return (o.mods && o.mods.el) || null;
      case 'skill': return EL.skEl(o.id);
      case 'item': return EL.GREN[o.id] || null;
    }
    return null;
  };
  EL.itemTag = function (it) {
    if (!it) return null;
    const d = G.Inv && G.Inv.def(it); if (!d) return null;
    const g = it.gun || {};
    if (d.el) return d.el;
    if (g.el) return g.el;
    for (const id of Object.values(g.atts || {})) { const a = G.ATT_BY_ID[id]; if (a && a.slot === 'core' && a.mods.el) return a.mods.el; }
    for (const id of Object.values(g.atts || {})) { const t = EL.tagOf(G.ATT_BY_ID[id]); if (t) return t; }
    return EL.tagOf(d);
  };
  // a small round mark in the corner of an icon (the box it sits in must be position: relative / absolute)
  EL.badge = function (o, cls) {
    const L = EL.BY[typeof o === 'string' ? o : EL.tagOf(o)]; if (!L) return '';
    return `<i class="elb${cls ? ' ' + cls : ''}" style="--ec:${L.col}" title="${L.name}属性">${L.icon}</i>`;
  };
  // the same as words, for a tooltip / card head: "🔥 炎属性"
  EL.chip = function (o) {
    const L = EL.BY[typeof o === 'string' ? o : EL.tagOf(o)]; if (!L) return '';
    return `<span class="elchip" style="--ec:${L.col}">${L.icon} ${L.name}属性</span>`;
  };

  // ---------------------------------------------------------------- numbers
  EL.mastery = () => Math.max(0, ((P && P.stats.elMastery) || 0) + (G.ArmorSet ? G.ArmorSet.mastery() : 0)); // (four of 鱗: armorset.js)
  EL.effK = (M) => 2.5 * M / (M + 400);
  EL.mulK = (M) => 0.75 * M / (M + 400);
  const sx = (k) => (P && P.stats[k]) || 0;
  // effect reactions: base x (1 + mastery curve) x (1 + reaction boons): two separate factors
  // 反応強化 (術士): a third factor of its own
  const cls = () => 1 + (G.Classes ? G.Classes.rxMul() : 0);
  EL.effMul = (id) => (1 + EL.effK(EL.mastery())) * (1 + sx('reactDmg') + sx('rx_' + id)) * cls();
  // amplifying reactions: the base factor plus mastery plus boons, added up (EL.ampPlus); 元素の王 (reactAmp) then multiplies the whole, once:
  // the blow that set the reaction off lands that much harder
  EL.ampPlus = (id) => EL.mulK(EL.mastery()) + sx('reactMul') + sx('rx_' + id) + (G.Classes ? G.Classes.ampAdd() : 0);
  EL.ampMul = (id, base) => (base + EL.ampPlus(id)) * (1 + sx('reactAmp'));
  // what 属性熟練 gives as it stands now, for its row on the status screen (player.js G.statTip): each kind of reaction by the mastery alone,
  // and with the reaction boons and the class where those add to it. Reactions with the same numbers share a line
  EL.masteryTip = function () {
    const M = EL.mastery(), eff = EL.effK(M), mul = EL.mulK(M), pc = (v) => `+${Math.round(v * 1000) / 10}%`, rows = [];
    const put = (name, what, own, all) => { const r = rows.find((q) => q.what === what && pc(q.own) === pc(own) && pc(q.all) === pc(all)); if (r) r.n.push(name); else rows.push({ n: [name], what, own, all }); };
    for (const id of ['blast', 'leak', 'swirl', 'shatter']) put(EL.RX[id].name, 'のダメージ', eff, EL.effMul(id) * (id === 'leak' ? 1 + sx('rxLeak') : 1) - 1);
    for (const id of ['boil', 'thaw']) put(EL.RX[id].name, 'のダメージボーナス', mul, EL.ampPlus(id));
    put(EL.RX.freeze.name, 'の時間', eff * 0.5, (1 + eff * 0.5) * cls() - 1);
    put(EL.RX.brittle.name, 'の効果', eff * 0.5, (1 + eff * 0.5) * cls() - 1);
    return `<div class="tt-rx"><em>属性熟練 ${Math.round(M * 10) / 10} の上昇量</em>${rows.map((r) => `<div><span>${r.n.join('・')}${r.what}</span><b>${pc(r.own)}</b></div>${pc(r.all) === pc(r.own) ? '' : `<small>加護・クラス込み ${pc(r.all)}</small>`}`).join('')}</div>`;
  };
  EL.scale = (v) => (C ? C.scale(v) : v);
  // a foe's resistance to an element (0.7 = 70% less, negative = weak to it)
  // 旋風 lowers the resistance to the element it spread, on the foe it went off on and on every foe it reached: by SWIRL_DN (a guardian
  // SWIRL_DN_BOSS) for SWIRL_T s, not stacking (s.swirlDn: the time left, s.swirlEl: the element's EL.idx)
  EL.SWIRL_DN = 0.3; EL.SWIRL_DN_BOSS = 0.15; EL.SWIRL_T = 8;
  EL.swirlDown = function (e, el) { const s = e && e.st; if (!s || !e.alive || !el) return; s.swirlDn = EL.SWIRL_T; s.swirlEl = EL.idx(el); };
  EL.resOf = (e, el) => {
    let r = (e && e.elRes && e.elRes[el]) || 0;
    const s = e && e.st; if (s && s.swirlDn > 0 && s.swirlEl && EL.IDS[s.swirlEl - 1] === el) r -= e.boss ? EL.SWIRL_DN_BOSS : EL.SWIRL_DN;
    return r ? Math.max(-1, Math.min(0.9, r)) : 0;
  };
  // a reaction that puts a burning out (沸騰・熱融・爆轟) is 5% stronger for each level the burning had (e._rxBurn, taken as it stops)
  EL.burnRx = (e) => 1 + 0.05 * ((e && e._rxBurn) || 0);
  EL.selfRes = (el) => Math.max(0, Math.min(0.7, sx('elRes_' + el)));

  // ---------------------------------------------------------------- state on a foe
  // e.au = { el, t (game time it ends) } / e.auFix = element it was born with
  EL.auraOf = function (e) {
    if (!e) return null;
    if (e.auFix) return e.auFix;
    if (e.au && e.au.t > G.game.time) return e.au.el;
    if (e.au) e.au = null;
    return null;
  };
  EL.auraLeft = (e) => (e && e.au && !e.auFix ? Math.max(0, e.au.t - G.game.time) : 0);
  // slow (ice only): how much this ice slows the foe (EL.slowOf), the most of what laid it while it stays on
  EL.setAura = function (e, el, dur, slow) {
    if (!e || e.auFix) return;
    const now = G.game.time;
    if (!el) { e.au = null; EL.netAura(e); return; }
    const was = e.au && e.au.el === el && e.au.t > now ? e.au.slow || 0 : 0;
    e.au = { el, t: now + (dur || EL.AURA_T) };
    if (el === 'ice' && Math.max(was, slow || 0) > 0) e.au.slow = Math.max(was, slow || 0);
    EL.netAura(e);
  };
  // an element laid on a foe, not by its birth (ice slows, volt and ice count for 冷血 / 過負荷 ...): the element or null
  EL.laid = (e) => (e && !e.auFix && e.au && e.au.t > G.game.time ? e.au.el : null);
  // Ice laid on a foe slows it: 20% (a guardian 10%), 30% for the ice of a gun of 冷気 and of 氷牙の短剣 (info.iceSlow). Shown and named as the
  // slow a foe puts on you (🐌 鈍化). It goes with the ice
  EL.ICE_SLOW = 0.2; EL.ICE_SLOW_BOSS = 0.1;
  EL.slowOf = function (e) {
    if (EL.laid(e) !== 'ice') return 0;
    return e.boss ? EL.ICE_SLOW_BOSS : Math.max(EL.ICE_SLOW, e.au.slow || 0);
  };
  // an element newly laid on a bare foe by you: 過電流 sends a small bolt of volt on to the nearest other foe within 8 m (as a boon's own blow: once in
  // 2.5 s on each foe, never carried on again from there)
  EL.onLaid = function (e, el) {
    if (el !== 'volt' || EL._oc || !P || !P.has || !P.has('h_overcurrent')) return;
    const t = C.nearest(e.pos, 8, e); if (!t) return;
    if (G.fx.lightning) G.fx.lightning(e.centerPos(), t.centerPos());
    EL._oc = true; try { C.damageEnemy(t, C.scale(15), { src: 'buff', proc: true, el: 'volt', icdKey: 'h_overcurrent', noMarker: true }); } finally { EL._oc = false; }
  };
  // the ice skills that freeze by themselves (寒波, 氷槍, 絶対零度, 冷凍弾) throw water with their ice: water goes on with the blow, and the
  // two react (freezing is water and ice, never ice alone). Before the blow or after it: the pair is the same. frz: a cast that was gathered
  // holds longer - given here too, for the water may be what sets it off (寒波: the ice on the floor is on the foe before the wave is)
  EL.wet = function (e, frz) { if (e && e.alive && !e.ally) EL.give(e, 'water', frz > 1 ? { frz } : null); };
  EL.netAura = function (e) { if (EL.onNetAura) EL.onNetAura(e); }; // (co-op hooks in from js/coop)

  // the reaction an element b sets off on an element a already there (null = none)
  function pair(a, b) {
    if (!a || !b || a === b) return null;
    if (b === 'wind') return EL.BY[a].aura ? { id: 'swirl', with: a } : null;
    if (b === 'earth') return EL.BY[a].aura ? { id: 'crystal', with: a } : null;
    const k = [a, b].sort().join('+');
    switch (k) {
      case 'fire+water': return { id: 'boil', amp: a === 'fire' ? 2.0 : 1.5 };
      case 'fire+ice': return { id: 'thaw', amp: a === 'fire' ? 1.5 : 2.0 };
      case 'ice+water': return { id: 'freeze' };
      case 'fire+volt': return { id: 'blast' };
      case 'volt+water': return { id: 'leak' };
      case 'ice+volt': return { id: 'brittle' };
    }
    return null;
  }
  EL.pair = pair;

  // Fire and ice laid by one stroke of yours (火葬 with 氷の棺, 焼けた杭 with 凍った杭): on the same foe the one would only undo the other, so with
  // both each foe takes one of them, the next foe the other, and keeps to it. With one alone nobody asks
  const SIDE = new WeakMap(); let sideN = 0;
  EL.side = (e) => { let s = SIDE.get(e); if (!s) SIDE.set(e, s = sideN++ % 2 ? 'ice' : 'fire'); return s; };

  const ownHit = (info, src) => !info.enemy && !info.ally && src !== 'dot' && src !== 'ally';
  // the element a player's hit carries (null = none)
  EL.hitEl = function (info, src) {
    if (info.burn && ownHit(info, src)) return 'fire'; // (a blow of what sets foes alight is a fire blow first: combat.js C.damageEnemy)
    if (info.el !== undefined) return info.el || null;
    if (!ownHit(info, src)) return null;
    if (src === 'skill' || src === 'explosion') { const s = EL.skEl(info.sk || C.curSk); if (s) return s; }
    if (info.pile) return P.has('p_fire') ? 'fire' : P.has('p_shock') ? 'volt' : P.has('p_frost') ? 'ice' : null;
    return null;
  };

  // Called by C.damageEnemy first: settles the element of a player's own hit (混沌の属性コア picks it here, by what the foe carries)
  // and returns it, for 属性ダメージ (elDmg_*). A reaction's own damage, a status's ticks and a hit without an element: null.
  EL.preHit = function (e, info, src) {
    if (!e || !ownHit(info, src) || src === 'react') return null;
    if (info.pile && info.el === undefined && P && P.has('p_fire') && P.has('p_frost')) info.el = EL.side(e);
    // (a blast of its round too, where the round has no element of its own; not what its blows call down in an element of their own: 雷鳴の拳's bolt)
    if ((src === 'bullet' || src === 'melee') && !(info.proc && info.el)) { const w = info.weapon || (src === 'melee' ? P && P.melee : null); if (EL.isChaos(w)) info.el = EL.chaosFor(e); }
    else if (src === 'explosion' && info.el == null && !EL.GREN[info.gid] && EL.isChaos(info.weapon)) info.el = EL.chaosFor(e);
    return EL.hitEl(info, src);
  };
  // Called by C.damageEnemy before the hit lands (after EL.preHit). Returns { el, mul, rx } (or null for a hit without an element).
  EL.onEnemyHit = function (e, info, src) {
    if (!e || !e.alive) return null;
    const out = { el: null, mul: 1, rx: null, rxWith: null };
    e._rxBurn = 0;
    // shatter: a frozen foe struck by earth, a heavy melee blow or the pile driver (with or without an element)
    if (e.st && e.st.frozen > 0 && e._elFrozen && ownHit(info, src) && src !== 'react' && (info.heavy || info.pile || EL.hitEl(info, src) === 'earth')) {
      out.rx = 'shatter';
    }
    const el = EL.hitEl(info, src);
    if (!el) return out.rx ? out : null;
    if (G.combat.mutHas(e, 'nullify')) return out.rx ? out : null;
    const now = G.game.time;
    const cur0 = out.rx === 'shatter' ? null : EL.auraOf(e);
    // the wait between two of one source's elements on the same foe: a hit (gun, melee) waits only to set off a reaction - on a foe with
    // no element, or the same one, it lands at once. A boon's own blow (src 'buff', info.icdAll) waits for both
    const icd = info.icd !== undefined ? info.icd : EL.ICD[src] || 0;
    if (icd > 0 && (src === 'buff' || info.icdAll || (cur0 && cur0 !== el && pair(cur0, el)))) {
      const key = info.icdKey || (info.weapon ? 'w:' + info.weapon.def.id : src);
      const m = e._elIcd || (e._elIcd = {});
      const k = icd * (src === 'bullet' || src === 'buff' ? Math.max(0.2, 1 - sx('elIcd')) : 1);
      if ((m[key] || -9) > now) return out.rx ? out : null;
      m[key] = now + k;
    }
    out.el = el;
    out.mul = 1 - EL.resOf(e, el);
    // water puts out a fire
    if (el === 'water' && e.st && e.st.burn > 0) { e._rxBurn = e.st.burnLv || 1; e.st.burn = 0; e.st.burnLv = 0; }
    if (out.rx === 'shatter') return out;
    const cur = cur0;
    const skId = (src === 'skill' || src === 'explosion') && (info.sk || C.curSk);
    const dur = EL.AURA_T + sx('elAuraT') + (info.auraT || 0) + (skId && G.abilities.skm(skId).x_elT ? 4 : 0);
    if (!cur) { if (EL.BY[el].aura) { EL.setAura(e, el, dur, info.iceSlow); EL.onLaid(e, el); } return out; }
    if (cur === el) { if (!e.auFix) EL.setAura(e, el, dur, info.iceSlow); return out; }
    const r = pair(cur, el);
    if (!r) return out;
    if (e.auFix) { if ((e._rxCd || 0) > now) return out; e._rxCd = now + 1; } else { EL.setAura(e, null); EL.stopStatus(e, cur); }
    EL.stopStatus(e, el);
    out.rx = r.id; out.rxWith = r.with || null;
    if (r.amp) out.mul *= EL.ampMul(r.id, r.amp) * EL.burnRx(e);
    return out;
  };

  // A foe gets an element without a blow of its own (frost zones, a dying elemental core). Returns the reaction it set off, if any.
  // opts.key: a boon's laying of it (火葬, 雷雲, 冷気の衣 ...): one source lays it on the same foe once in EL.GIVE_ICD s, reaction or not.
  // opts.iceSlow: the slow of the ice it lays (EL.slowOf)
  EL.GIVE_ICD = 2.5;
  EL.give = function (e, el, opts) {
    if (!e || !e.alive || !el || G.combat.mutHas(e, 'nullify')) return null;
    opts = opts || {}; e._rxBurn = 0;
    if (opts.key) {
      const m = e._elIcd || (e._elIcd = {}), k = 'g:' + opts.key, now = G.game.time;
      if ((m[k] || -9) > now) return null;
      m[k] = now + EL.GIVE_ICD;
    }
    const cur = EL.auraOf(e);
    const dur = EL.AURA_T + sx('elAuraT') + (opts.auraT || 0);
    if (!cur) { if (EL.BY[el].aura) { EL.setAura(e, el, dur, opts.iceSlow); EL.onLaid(e, el); } return null; }
    if (cur === el) { if (!e.auFix) EL.setAura(e, el, dur, opts.iceSlow); return null; }
    const r = pair(cur, el);
    if (!r) return null;
    const now = G.game.time;
    if (e.auFix) { if ((e._rxCd || 0) > now) return null; e._rxCd = now + 1; } else { EL.setAura(e, null); EL.stopStatus(e, cur); }
    EL.stopStatus(e, el);
    EL.after(e, r.id, r.with, opts);
    return r.id;
  };

  // ---------------------------------------------------------------- the surroundings (fields.js: shallows, lava, ice sheets; weather.js: rain, snow, embers)
  // They lay their element on whoever is in them and keep it up, but never set off a reaction on their own: a foe or a player that
  // already carries another element keeps it (water is the one exception: it washes a fire off you).
  // `wait`: a target that has just lost its element (spent in a reaction) is left bare that long before it is laid on again.
  EL.envEnemy = function (e, el, wait) {
    if (!e || !e.alive || e.auFix || !el || !EL.BY[el] || !EL.BY[el].aura || G.combat.mutHas(e, 'nullify')) return false;
    const cur = EL.auraOf(e), now = G.game.time;
    if (cur && cur !== el) { e._envBare = 0; return false; }
    if (!cur && wait) { if (!e._envBare) { e._envBare = now; return false; } if (now - e._envBare < wait) return false; }
    e._envBare = 0;
    if (!cur || EL.auraLeft(e) < EL.AURA_T - 1) EL.setAura(e, el, EL.AURA_T); // (kept topped up: re-sent to co-op screens once a second at most)
    return true;
  };
  // react (the ground's water and ice, fields.js): water and ice on you together freeze you there as they would a foe (EL.freezePlayer);
  // in the grace after a thaw the new one only takes the other's place. No other pair reacts from the ground or the sky
  EL.envPlayer = function (el, wait, react) {
    if (!P || P.dead || !el || !EL.BY[el] || !EL.BY[el].aura) return false;
    if (G.Arrival && G.Arrival.safe()) return false; // (in the lift chamber nothing is left on you: arrival.js)
    const cur = EL.playerAura(), now = G.game.time, dur = EL.SELF_T * Math.max(0.1, 1 - sx('elSelfT'));
    if (react && cur && cur !== el && (pair(cur, el) || {}).id === 'freeze') {
      if (EL.freezePlayer()) return true;
      if (P.elFrozen > 0) return false;
      P._envBare = 0; P.au = { el, t: now + dur }; return true;
    }
    if (cur && cur !== el && !(el === 'water' && cur === 'fire')) { P._envBare = 0; return false; }
    if (!cur && wait) { if (!P._envBare) { P._envBare = now; return false; } if (now - P._envBare < wait) return false; }
    P._envBare = 0;
    P.au = { el, t: now + dur };
    return true;
  };
  // (a status never lays an element nor sets off a reaction: burning goes on a foe that carries fire already, combat.js C.status)
  EL._inRx = 0;
  // a reaction spends the elements in it, and the statuses that go with them stop (fire: burning; ice: its slow goes with the ice itself)
  EL.stopStatus = function (e, el) {
    const s = e && e.st; if (!s) return;
    if (EL.onNetStop) EL.onNetStop(e, el); // (co-op: a guest's reaction stops the status where it ticks, on the host)
    if (el === 'fire') { if (s.burn > 0) e._rxBurn = Math.max(e._rxBurn || 0, s.burnLv || 1); s.burn = 0; s.burnLv = 0; }
  };
  // ---------------------------------------------------------------- what a reaction does (after the blow)
  EL._depth = 0;
  const rxHit = (o, amt, id, extra) => C.damageEnemy(o, amt, Object.assign({ src: 'react', rx: id, proc: true, noBuffs: true, noMarker: true, el: null }, extra || {}));
  EL.label = function (e, id) {
    if (!G.fx || !G.fx.dmgNum) return;
    // (the same reaction on the same foe is named once a second at most: a foe standing in water inside a fire would otherwise flicker with it)
    const lt = e._rxLab || (e._rxLab = {}), now = G.game.time; if ((lt[id] || -9) > now) return; lt[id] = now + 1;
    const p = e.centerPos(); p.y += (e.height || 1.6) * 0.45 + 0.35;
    G.fx.dmgNum(p, EL.RX[id].name, 'rxl rx-' + id);
  };
  // a freeze itself: held for t s, and none holds again until 4 s after it (slowed instead). In a shared game how long none holds is one count for all
  // the players: the host keeps it (coop/client.js, coop/host.js holdRow)
  EL.freezeIn = function (e, t) {
    const s = e.st, now = G.game.time;
    if (now < (e.freezeImmuneUntil || 0)) { s.elSlow = Math.max(s.elSlow || 0, 2); return false; }
    s.frozen = Math.max(s.frozen || 0, t); e._elFrozen = true;
    e.freezeImmuneUntil = now + t + 4;
    return true;
  };
  // which elements each reaction is made of (元素の王: the skills of those elements cool down 1 s)
  const RX_ELS = { boil: ['fire', 'water'], thaw: ['fire', 'ice'], freeze: ['water', 'ice'], blast: ['fire', 'volt'], leak: ['volt', 'water'], brittle: ['ice', 'volt'], shatter: ['earth', 'ice'] };
  EL.after = function (e, id, withEl, opts) {
    if (!e || !id) return;
    if (G.Classes && G.Classes.onReaction) G.Classes.onReaction(e, id, opts); // 臨界 / 魔法障壁 (術士)
    if (P && P.has && P.has('x_myth') && !(opts && opts.echo)) { const els = (RX_ELS[id] || []).concat(withEl ? [withEl] : [], id === 'swirl' ? ['wind'] : id === 'crystal' ? ['earth'] : []); for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult) && sk.cd > 0 && els.includes(EL.skEl(sk.id))) sk.cd = Math.max(0, sk.cd - 1); }
    opts = opts || {};
    if (EL._depth > 3) return;
    EL._depth++; EL._inRx++;
    try {
      EL.label(e, id);
      if (G.save && G.save.mark) G.save.mark('items', 'rx_' + id);
      if (G.game.run) { const r = G.game.run.rx || (G.game.run.rx = {}); r[id] = (r[id] || 0) + 1; }
      const pos = e.centerPos();
      switch (id) {
        case 'boil': case 'thaw':
          // (boil: water flashing to steam on something hot; thaw: ice melting off in steam and running water)
          G.fx.steam(pos, id === 'boil' ? 12 : 8, id === 'boil' ? 1.2 : 0.9);
          if (id === 'thaw') { G.fx.iceBurst(pos, 6, 2, 0.8); for (let i = 0; i < 10; i++) G.fx.drops.spawn(pos.x + G.U.rand(-0.3, 0.3), pos.y + G.U.rand(-0.2, 0.4), pos.z + G.U.rand(-0.3, 0.3), G.U.rand(-0.6, 0.6), G.U.rand(0, 1.2), G.U.rand(-0.6, 0.6), 0.6, 0.012, 0.55, 0.6, 0.64, 9.8, 0.3, 0.03); }
          else G.fx.sparks(pos, null, 5, 0xffc080, 4);
          break;
        case 'freeze': {
          const s = e.st;
          const k = (1 + EL.effK(EL.mastery()) * 0.5) * cls() * ((opts && opts.frz) || 1);   // (frz: a cast that was gathered holds longer)
          if (G.combat.ccBoss(e)) { s.elSlow = Math.max(s.elSlow || 0, (3 + sx('rxFreezeT')) * k); }
          else EL.freezeIn(e, ((e.elite ? 1.5 : 3) + sx('rxFreezeT')) * k);
          G.sfx.ice(e.pos); G.fx.iceBurst(pos, 14, 3.5);
          break;
        }
        case 'shatter': {
          e.st.frozen = 0; e._elFrozen = false; if (EL.onNetStop) EL.onNetStop(e, 'frozen');
          G.fx.iceBurst(pos, 30, 7, 1.5); G.fx.dust(pos, null, 0x9aa0a4, 4); G.sfx.ice(e.pos);
          rxHit(e, EL.scale(120) * EL.effMul('shatter'), 'shatter');
          break;
        }
        case 'blast': {
          const r = 4 * (1 + sx('rxBlastR'));
          G.fx.explosion(pos, r, 0xff8a40, { decal: false }); G.fx.arcsOn(pos, r * 0.3, 1.2, 4); G.sfx.explosion(pos, 0.7);
          const dmg = EL.scale(90) * EL.effMul('blast') * EL.burnRx(e);
          for (const o of G.enemies.inRadius(e.pos, r)) {
            const d = o.pos.clone().sub(e.pos).setY(0); if (d.lengthSq() < 0.01) d.set(1, 0, 0);
            rxHit(o, dmg, 'blast', { shieldMul: 2, knock: 8, dir: d.normalize() });
          }
          break;
        }
        case 'leak': {
          const s = e.st;
          s.leak = 4; s.leakK = EL.scale(14) * EL.effMul('leak') * (1 + sx('rxLeak')); s.leakT = 0;
          G.fx.arcsOn(pos, (e.radius || 0.6) * 0.9, (e.height || 1.6) * 0.7, 5); for (let i = 0; i < 8; i++) G.fx.drops.spawn(pos.x, pos.y, pos.z, G.U.rand(-2, 2), G.U.rand(0.5, 2.5), G.U.rand(-2, 2), 0.5, 0.01, 0.55, 0.6, 0.64, 9.8, 0.3, 0.025);
          break;
        }
        case 'brittle': {
          const s = e.st;
          s.brittle = 8; s.brittleK = (e.boss ? 0.15 : 0.25) * (1 + EL.effK(EL.mastery()) * 0.5) * cls() + sx('rxBrittle');
          G.fx.arcsOn(pos, (e.radius || 0.6) * 0.8, (e.height || 1.6) * 0.6, 3); G.fx.iceBurst(pos, 8, 2.5, 0.8);
          break;
        }
        case 'swirl': {
          const r = 6 + sx('rxSwirlR');
          if (G.fx.ring) G.fx.ring(e.pos.clone().setY(e.pos.y + 0.15), r, EL.BY.wind.hex, 0.45);
          const dmg = EL.scale(25) * EL.effMul('swirl');
          EL.swirlDown(e, withEl);
          for (const o of G.enemies.inRadius(e.pos, r)) {
            if (o === e) continue;
            rxHit(o, dmg, 'swirl', { el: withEl, auraT: sx('rxSwirlT') });
            EL.swirlDown(o, withEl);
          }
          break;
        }
        case 'crystal': EL.dropCrystal(e.pos.clone(), withEl); break;
      }
      e._rxBurn = 0;
      EL.netAura(e); if (EL.onNetStatus) EL.onNetStatus(e);
      // 属性チャージ: the skill that set it off gets 1 s back (once a second)
      { const sk = opts.sk || ((opts.src === 'skill' || opts.src === 'explosion') && C.curSk); const now = G.game.time; if (sk && !opts.echo && G.abilities.skm(sk).x_elCd && (EL._cdT || 0) <= now) { EL._cdT = now + 1; const s = P.skills.find((x) => x && x.id === sk); if (s) s.cd = Math.max(0, (s.cd || 0) - 1); } }
      // 共鳴: the nearest other foe suffers the same reaction (never from an echo; the damage-only reactions just echo their burst)
      if (!opts.echo && P.has('rx_echo') && id !== 'crystal') {
        let best = null, bd = 12;
        for (const o of G.enemies.inRadius(e.pos, 12)) { if (o === e || !o.alive) continue; const d = o.pos.distanceTo(e.pos); if (d < bd) { bd = d; best = o; } }
        if (best) {
          if (G.fx.beam) G.fx.beam(pos, best.centerPos(), EL.RX[id] ? parseInt(EL.RX[id].col.slice(1), 16) : 0xffffff, 0.2);
          if (id === 'boil' || id === 'thaw') rxHit(best, EL.scale(40) * EL.effMul(id), id);
          else EL.after(best, id, withEl, { echo: true });
        }
      }
    } finally { EL._depth--; EL._inRx--; }
  };

  // ---------------------------------------------------------------- ticking (called from C.updateStatus)
  EL.tick = function (e, dt) {
    const s = e.st;
    if (s.elSlow > 0) s.elSlow -= dt;
    if (s.brittle > 0) s.brittle -= dt;
    if (s.frozen <= 0 && e._elFrozen) e._elFrozen = false;
    if (s.leak > 0) {
      s.leak -= dt; s.leakT = (s.leakT || 0) - dt;
      if (s.leakT <= 0) {
        s.leakT = 0.5;
        rxHit(e, s.leakK || EL.scale(14), 'leak', { silent: false });
        G.fx.arcsOn(e.centerPos(), (e.radius || 0.6) * 0.8, (e.height || 1.6) * 0.6, 2);
        // it runs on into foes that are wet
        const r = 6 + (P.has('rx_leakR') ? 3 : 0);
        for (const o of G.enemies.inRadius(e.pos, r)) {
          if (o === e || !o.alive || o.st.leak > 0 || EL.auraOf(o) !== 'water') continue;
          if (!o.auFix) EL.setAura(o, null);
          o.st.leak = 4; o.st.leakK = s.leakK; o.st.leakT = 0.25;
          if (G.fx.lightning) G.fx.lightning(e.centerPos(), o.centerPos());
          EL.label(o, 'leak');
        }
      }
    }
  };

  // ---------------------------------------------------------------- guardians
  // [element it wields, element it is weak to]: own element 25% resisted, the weak one -25%. None of them is born with an element.
  EL.BOSS = {
    houndlord: ['fire', 'water'], cerberus: ['fire', 'water'], cinderpriest: ['fire', 'water'], ashdrake: ['fire', 'ice'], foxfire: ['fire', 'water'], sovereign: ['fire', 'water'],
    boneking: ['ice', 'fire'], lich: ['ice', 'fire'], hollowknight: ['ice', 'fire'],
    warlock: ['volt', 'earth'], arbiter: ['volt', 'earth'], stormimp: ['volt', 'earth'], karakuri: ['volt', 'water'], archon: ['volt', 'earth'],
    colossus: ['earth', 'volt'], ossuary: ['earth', 'fire'], behemoth: ['earth', 'volt'], warden: ['earth', 'volt'], minotaur: ['earth', 'ice'], executioner: ['earth', 'fire'],
    wyrm: ['water', 'volt'], weaver: ['water', 'fire'],
    drake: ['wind', 'ice'], hunter: ['wind', 'earth'], oboro: ['wind', 'volt'],
    broodmother: [null, 'fire'],
  };
  EL.KING = [['fire', 'water'], ['ice', 'fire'], ['volt', 'earth']]; // 深淵の王: by phase
  const resFor = (el, weak) => { const r = {}; if (el) r[el] = 0.25; if (weak) r[weak] = -0.25; return r; };
  EL.bossInit = function (b, id) {
    const parts = b.parts || [b];
    let spec = EL.BOSS[id] || null;
    if (id === 'twins') { parts.forEach((p, i) => { const el = i % 2 ? 'ice' : 'fire'; p.elAtk = el; p.elRes = resFor(el, i % 2 ? 'fire' : 'ice'); }); b.elAtk = 'fire'; return; }
    if (id === 'abyssking') spec = EL.KING[0];
    if (!spec) return;
    b.elAtk = spec[0];
    for (const p of parts) { p.elAtk = spec[0]; p.elRes = resFor(spec[0], spec[1]); }
  };
  EL.bossTick = function () {
    const b = G.bosses && G.bosses.active; if (!b || b.dead || b.def.id !== 'abyssking') return;
    const s = EL.KING[Math.max(0, Math.min(2, (b.phase || 1) - 1))];
    if (b.elAtk === s[0]) return;
    b.elAtk = s[0];
    for (const p of b.parts || []) { p.elAtk = s[0]; p.elRes = resFor(s[0], s[1]); }
    G.ui.toastSmall(`${EL.BY[s[0]].icon} 深淵の王が${EL.BY[s[0]].name}属性を纏った`);
  };

  // ---------------------------------------------------------------- crystals (晶壁)
  EL.crystals = [];
  EL.dropCrystal = function (pos, el) {
    if (!G.scene) return;
    const col = EL.BY[el] ? EL.BY[el].hex : 0xe0a640;
    const m = EL.crystalModel(col);
    const floor = G.world && G.world.floorBelow ? G.world.floorBelow(pos.x, pos.y + 1, pos.z) : pos.y;
    m.position.set(pos.x, floor + 0.7, pos.z);
    G.scene.add(m);
    EL.crystals.push({ m, el, t: 10, base: floor + 0.7 });
  };
  // (晶壁: a growth of crystal on a broken lump of rock - seven six-sided columns of unequal girth and length, each ending in a point,
  // leaning out from one root. Each face its own shade, darker toward the root and where it is thick: a mineral with body, not a pane.
  // The colour is in the vertices, so one shape is made per element and kept)
  const crysGeos = {};
  const _hc = (i, k) => { const n = Math.sin(i * 12.9898 + k * 78.233 + 4.1) * 43758.5453; return n - Math.floor(n); };
  EL.crystalModel = function (col) {
    const key = col >>> 0;
    if (!crysGeos[key]) {
      const MIN = { fire: 0x5c3c2a, water: 0x3e586a, ice: 0x9aa6ae, volt: 0x5a6484, wind: 0x5a7468, earth: 0x86703e };
      const elId = (EL.LIST.find((x) => x.hex === col) || {}).id, tint = new THREE.Color(MIN[elId] || 0x7a746c);
      const rock = new THREE.Color(0x3a3530), parts = [];
      const lump = new THREE.IcosahedronGeometry(0.24, 1), lp = lump.attributes.position;
      for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), z = lp.getZ(i), f = 0.78 + 0.4 * _hc(i, 3); lp.setXYZ(i, x * f * 1.15, Math.max(-0.05, y * f * 0.42), z * f); }
      parts.push([lump.toNonIndexed(), rock, 0.5]);
      const cols = [[0, 0, 0.13, 0.62], [0.9, 0.55, 0.09, 0.42], [2.1, 0.62, 0.1, 0.46], [3.0, 0.48, 0.07, 0.33], [4.0, 0.7, 0.08, 0.3], [5.1, 0.42, 0.11, 0.5], [5.9, 0.85, 0.06, 0.24]];
      for (const [an, tilt, rw, h] of cols) {
        const pr = new THREE.CylinderGeometry(rw * 0.9, rw, h, 6, 1); pr.translate(0, h / 2, 0);
        const tp = new THREE.ConeGeometry(rw * 0.9, rw * 2.2, 6, 1); tp.translate(0, h + rw * 1.1, 0);
        for (const g of [pr, tp]) { g.rotateY(_hc(an, 9) * 1.0); g.rotateZ(tilt); g.rotateY(an); g.translate(Math.cos(an) * rw * 0.6, 0.04, Math.sin(an) * rw * 0.6); parts.push([g.toNonIndexed(), tint, 1]); }
      }
      let n = 0; for (const [g] of parts) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), cl = new Float32Array(n * 3); let k = 0, f = 0;
      for (const [g, c, kind] of parts) {
        const ps = g.attributes.position.array; pos.set(ps, k * 3);
        for (let v = 0; v < g.attributes.position.count; v += 3, f++) {
          const sh = kind === 1 ? 0.5 + 0.75 * _hc(f, 1) : 0.6 + 0.5 * _hc(f, 2);
          for (let q = 0; q < 3; q++) { const y = ps[(v + q) * 3 + 1], root = kind === 1 ? 0.45 + 0.55 * Math.min(1, Math.max(0, y / 0.5)) : 1, j = (k + v + q) * 3; cl[j] = c.r * sh * root; cl[j + 1] = c.g * sh * root; cl[j + 2] = c.b * sh * root; }
        }
        k += g.attributes.position.count; g.dispose();
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3)); geo.computeVertexNormals(); geo.translate(0, -0.32, 0);
      crysGeos[key] = geo;
    }
    const base = (G.vfx && G.vfx.crystalMat) ? G.vfx.crystalMat.clone() : new THREE.MeshStandardMaterial({ roughness: 0.45, flatShading: true, vertexColors: true });
    const c = G.fx.tone ? G.fx.tone(col) : new THREE.Color(col);
    base.color.setRGB(1, 1, 1); base.emissive.copy(c).multiplyScalar(0.025); base.roughness = 0.42; base.metalness = 0; base.vertexColors = true; base.transparent = false; base.opacity = 1; base.needsUpdate = true;
    const m = new THREE.Mesh(crysGeos[key], base); m.scale.setScalar(1.15);
    return m;
  };
  EL.pickCrystal = function (c) {
    const sh = 40 * (1 + sx('rxCrystal'));
    C.overshield(sh, Math.max(80, sh * 2)); // (never less than what is on you already)
    C.temp('el_crystal_' + c.el, 10, { ['elRes_' + c.el]: 0.4 }, EL.BY[c.el].icon, `晶壁（${EL.BY[c.el].name}耐性）`);
    G.sfx.ui && G.sfx.ui('ok');
    G.ui.toastSmall(`💠 晶壁 — オーバーシールド+${Math.round(sh)}・${EL.BY[c.el].name}耐性+40%`);
  };
  EL.update = function (dt) {
    if (!P) return;
    for (let i = EL.crystals.length - 1; i >= 0; i--) {
      const c = EL.crystals[i];
      c.t -= dt;
      c.m.rotation.y += dt * 2.5;
      const pull = P.has('rx_crystalPull');
      const d = c.m.position.distanceTo(P.chestPos());
      if (pull && d < 9) c.m.position.lerp(P.chestPos(), Math.min(1, dt * 4));
      else c.m.position.y = c.base + Math.sin(c.t * 3) * 0.12;
      if (c.t < 2) c.m.scale.setScalar(1.15 * Math.max(0.05, c.t / 2));
      if (!P.dead && d < 1.7) { EL.pickCrystal(c); c.t = 0; }
      if (c.t <= 0) { G.scene.remove(c.m); c.m.material.dispose(); EL.crystals.splice(i, 1); } // (the shape is shared: only its own material goes)
    }
    EL.tickPlayer(dt);
    EL.bossTick();
  };
  EL.clear = function () { for (const c of EL.crystals) { if (G.scene) G.scene.remove(c.m); } EL.crystals.length = 0; if (P) { P.au = null; if (P.elFrozen > 0) EL.thawPlayer(true); P.elFrozen = 0; P.frzEl = 0; P.frzGrace = 0; P.elLeak = 0; P.elBrittle = 0; } };

  // ---------------------------------------------------------------- the player's side
  EL.playerAura = () => (P && P.au && P.au.t > G.game.time ? P.au.el : null);
  // Called by C.damagePlayer for a blow that carries an element. Returns the factor on the blow. land: a list that takes what the blow
  // leaves on you, to be done once it is known to land (one stopped outright leaves nothing); land.brittle: it lays 脆化, and counts it itself
  EL.onPlayerHit = function (el, land) {
    if (!P || !el || !EL.BY[el]) return 1;
    const then = (f) => { if (land) land.push(f); else f(); };
    let mul = 1 - EL.selfRes(el);
    const cur = EL.playerAura();
    const dur = EL.SELF_T * Math.max(0.1, 1 - sx('elSelfT'));
    const lay = () => { P.au = { el, t: G.game.time + dur }; };
    if (!cur) { if (EL.BY[el].aura) then(lay); return mul; }
    if (cur === el) { then(lay); return mul; }
    const r = pair(cur, el);
    if (!r) return mul;
    // (frozen already, or the grace after a thaw: no freeze; the blow's element takes the other's place)
    if (r.id === 'freeze' && !EL.canFreeze()) { if (!(P.elFrozen > 0)) then(lay); return mul; }
    const soft = Math.max(0.1, 1 - sx('elSelfRes'));
    const res = Math.max(EL.selfRes(cur), EL.selfRes(el));
    const sc = 1 + 0.1 * Math.max(0, (G.game.area || 1) - 1);
    const rx = EL.RX[r.id];
    if (r.id === 'boil' || r.id === 'thaw') mul *= 1 + ((r.amp >= 2 ? 1.5 : 1.3) - 1) * soft;
    if (r.id === 'brittle' && land) land.brittle = true;
    then(() => {
      P.au = null;
      if (r.id !== 'freeze') G.ui.toastSmall(`${EL.BY[cur].icon}${EL.BY[el].icon} ${rx.name}`); // (frozen: the screen says it, pstatus.js)
      switch (r.id) {
        case 'freeze': EL.freezePlayer(); break;
        case 'blast': { const by = G.Blame.last ? G.Blame.last.who : ''; setTimeout(() => { if (P && !P.dead) C.damagePlayer(20 * sc * (1 - res) * soft, { src: 'react', fixed: true, blW: by, cause: rx.name }); }, 0); P.addShake(0.4); break; }
        case 'leak': P.elLeakBy = G.Blame.last ? G.Blame.last.who : ''; P.elLeak = 3; P.elLeakK = 4 * sc * (1 - res) * soft; P.elLeakT = 0.5; break;
        case 'brittle': P.elBrittle = 5; break;
      }
    });
    return mul;
  };
  // ---------------------------------------------------------------- frozen solid
  // Water and ice on you together freeze you, as they freeze a foe: from a blow that brings the other one, or from the ground (wet,
  // stepping out onto ice; on ice, going into water), anywhere. For T s you can only look about: player.js holds every other input for
  // the frame (G.input.hold) and puts down whatever was under way (P.stopActions). Each fresh press of jump cracks the ice: TAP s off,
  // but it never ends before MIN of its whole length. Thawed, GRACE s in which nothing freezes you again (elements still land). No
  // shatter on you: the blows land as they would. What it looks like: pstatus.js (and post.js); on the other screens: coop/body.js.
  EL.PFZ = { T: 2.8, TAP: 0.22, MIN: 0.5, GRACE: 2 };
  const sfx = (k, a, alt) => { const f = G.sfx && G.sfx[k]; if (f) f(a); else if (alt) alt(); }; // (a sound of the ice when audio.js has it, else the plain ice)
  EL.canFreeze = () => !!P && !P.dead && !(P.elFrozen > 0) && !(P.invulnT > 0) && G.game.time >= (P.frzGrace || 0) && !(P._immT > G.game.time); // (_immT: 洗礼, priest.js)
  EL.freezePlayer = function () {
    if (!EL.canFreeze() || (G.Arrival && G.Arrival.safe())) return false;
    const F = EL.PFZ;
    P.au = null; P.elFrozen = F.T; P.frzT0 = F.T; P.frzEl = 0; P.frzTaps = 0;
    if (P.stopActions) P.stopActions('freeze');
    sfx('frostCrack', 1, () => G.sfx.ice(P.pos)); sfx('frostMuffle', true);
    if (G.fx.iceBurst) G.fx.iceBurst(P.chestPos(), 16, 2.4, 1.1);
    if (EL.onPlayerFreeze) EL.onPlayerFreeze(true);
    return true;
  };
  // a fresh press of jump while frozen
  EL.tapFrozen = function () {
    if (!P || !(P.elFrozen > 0)) return;
    const F = EL.PFZ;
    P.elFrozen = Math.max(P.elFrozen - F.TAP, P.frzT0 * F.MIN - P.frzEl, 0);
    P.frzTaps = (P.frzTaps || 0) + 1;
    sfx('frostCrack', 0.45 + Math.min(0.4, P.frzTaps * 0.04), () => G.sfx.ice(P.pos));
    if (EL.onFrostTap) EL.onFrostTap();
    if (P.elFrozen <= 0) EL.thawPlayer();
  };
  EL.thawPlayer = function (quiet) {
    if (!P) return;
    const was = P.elFrozen > 0 || P.frzEl > 0;
    P.elFrozen = 0; P.frzEl = 0;
    if (!was) return;
    P.frzGrace = G.game.time + EL.PFZ.GRACE;
    sfx('frostMuffle', false);
    if (!quiet && !P.dead) { sfx('frostBreak', undefined, () => G.sfx.ice(P.pos)); if (G.fx.iceBurst) G.fx.iceBurst(P.chestPos(), 30, 4.5, 1.5); }
    if (EL.onPlayerFreeze) EL.onPlayerFreeze(false);
  };
  EL.tickPlayer = function (dt) {
    if (!P) return;
    if (P.elFrozen > 0) { if (P.dead) EL.thawPlayer(true); else { P.elFrozen -= dt; P.frzEl = (P.frzEl || 0) + dt; if (P.elFrozen <= 0) EL.thawPlayer(); } }
    if (P.elBrittle > 0) P.elBrittle -= dt;
    if (P.elLeak > 0) {
      P.elLeak -= dt; P.elLeakT -= dt;
      if (P.elLeakT <= 0) { P.elLeakT = 0.5; C.damagePlayer(P.elLeakK || 4, { src: 'react', fixed: true, blW: P.elLeakBy, cause: EL.RX.leak.name }); }
    }
    if (P.au && P.au.t <= G.game.time) P.au = null;
  };
})();
