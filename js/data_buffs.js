'use strict';
// Buff definitions. Stat buffs use `mods`, mechanic buffs use event hooks: fn(ctx, stacks, state).
(function () {
  const BUFFS = [];
  let C = null, P = null;
  G.bindBuffs = () => { C = G.combat; P = G.player; };
  const CAT = {
    stat: { name: '能力', icon: '📈' }, pile: { name: 'パイルドライバー強化', icon: '🔨' }, curse: { name: '呪い', icon: '🕯️' }, trade: { name: '代償', icon: '⚖️' }, offense: { name: '攻撃', icon: '⚔️' }, defense: { name: '防御', icon: '🛡️' },
    mobility: { name: '機動', icon: '👟' }, economy: { name: '経済', icon: '🪙' }, element: { name: '状態異常', icon: '☣️' }, attr: { name: '属性', icon: '🌈' }, summon: { name: '召喚', icon: '👻' }, skill: { name: 'スキル強化', icon: '🔮' }, ult: { name: 'アルティメット強化', icon: '🌟' }, melee: { name: '近接', icon: '🗡️' }, relic: { name: '遺物', icon: '🏺' },
  };
  G.BUFF_CAT = CAT;
  function add(id, name, icon, rarity, cat, desc, def) {
    BUFFS.push(Object.assign({ id, name, icon, rarity, cat, desc, max: 1, kind: 'buff' }, def || {}));
  }

  // ---------- tiered stat buffs ----------
  const ST = [
    ['dmg', '火力強化', '💪', [0.08, 0.14, 0.22], (v) => `与ダメージ+${Math.round(v * 100)}%。`],
    ['maxHp', 'HP強化', '❤️', [10, 15, 25], (v) => `最大HP+${v}。`],
    ['fireRate', '速射', '🔁', [0.07, 0.12, 0.18], (v) => `連射速度+${Math.round(v * 100)}%。`],
    ['reloadSpeed', 'クイックリロード', '♻️', [0.12, 0.2, 0.3], (v) => `リロード速度+${Math.round(v * 100)}%。`],
    ['magSize', 'マガジン拡張', '📦', [0.15, 0.25, 0.4], (v) => `装弾数+${Math.round(v * 100)}%。`],
    ['moveSpeed', '俊足', '👟', [0.05, 0.09, 0.14], (v) => `移動速度+${Math.round(v * 100)}%。`],
    ['critChance', '会心', '💢', [0.05, 0.08, 0.12], (v) => `会心率+${Math.round(v * 100)}%。`],
    ['critMul', '会心ダメージ', '💥', [0.2, 0.35, 0.55], (v) => `会心ダメージ+${Math.round(v * 100)}%。`],
    ['headMul', 'ヘッドハンター', '🎯', [0.2, 0.35, 0.5], (v) => `ヘッドショット倍率+${Math.round(v * 100)}%。`],
    ['armor', '鎧', '🛡️', [0.025, 0.04, 0.06], (v) => `被ダメージ-${Math.round(v * 1000) / 10}%。`],
    ['cdr', '瞑想', '⏳', [0.06, 0.1, 0.15], (v) => `スキルのクールタイム-${Math.round(v * 100)}%。`],
    ['elMastery', '属性熟練', '🔮', [20, 35, 55], (v) => `属性熟練+${v}。属性反応が強くなる。`],
    ['coinMul', '強欲', '🪙', [0.1, 0.18, 0.28], (v) => `コイン獲得量+${Math.round(v * 100)}%。`],
    ['skillDmg', '魔力', '🔮', [0.08, 0.12, 0.18], (v) => `スキルダメージ+${Math.round(v * 100)}%。`],
    ['explosionDmg', '爆破', '💣', [0.12, 0.2, 0.32], (v) => `爆発ダメージ+${Math.round(v * 100)}%。`],
    ['shieldDmg', '盾砕き', '🔨', [0.25, 0.4, 0.6], (v) => `シールドへのダメージ+${Math.round(v * 100)}%。`],
    ['spread', '精密', '📐', [-0.1, -0.17, -0.25], (v) => `弾の拡散${Math.round(v * 100)}%。火炎放射器には無効。`],
    ['recoil', '安定', '🧘', [-0.12, -0.2, -0.3], (v) => `反動${Math.round(v * 100)}%。`],
    ['jumpPower', '跳躍', '🦘', [0.08, 0.14, 0.2], (v) => `ジャンプ力+${Math.round(v * 100)}%。`],
    ['grappleCd', 'グラップル習熟', '⚓', [0.12, 0.2, 0.3], (v) => `グラップルのクールタイム-${Math.round(v * 100)}%。`],
    ['dotDmg', '侵食', '☣️', [0.06, 0.1, 0.15], (v) => `状態異常ダメージ+${Math.round(v * 100)}%。`],
    ['pickupRange', '磁力', '🧲', [0, 5, 8], (v) => `コインの取得範囲+${v}m・コイン獲得量+${v === 8 ? 15 : 8}%。`, (v) => ({ coinMul: v === 8 ? 0.15 : 0.08 })], // (from II on: 金の磁石 is the common one)
    ['bossDmg', '英雄', '👑', [0.1, 0.18, 0.28], (v) => `強敵・ボスへのダメージ+${Math.round(v * 100)}%。`],
    ['range', '射程', '📏', [0.15, 0.25, 0.4], (v) => `有効射程+${Math.round(v * 100)}%。矢や擲弾などを撃ち出す武器は弾速+${Math.round(v * 100)}%。`],
    ['meleeDmg', '剛腕', '👊', [0.3, 0.5, 0.8], (v) => `近接ダメージ+${Math.round(v * 100)}%。`],
    ['slideBoost', '滑走', '🛷', [0.15, 0.25, 0.4], (v) => `スライディング速度+${Math.round(v * 100)}%。`],
    ['grenadeDmg', '投擲', '🧨',[0.15, 0.25, 0.4], (v) => `投擲物ダメージ+${Math.round(v * 100)}%。`],
    ['adsSpeed', '早撃ち', '👁️', [0.15, 0.25, 0.35], (v) => `ADS速度+${Math.round(v * 100)}%。`],
  ];
  const TIER = [['I', 'common'], ['II', 'uncommon'], ['III', 'rare']];
  // 鎧 and HP強化 stack 3 times each, the rest 5 (a save that already holds more keeps them: the cap only stops new ones being offered)
  const ST_MAX = { armor: 3, maxHp: 3 };
  for (const [k, name, icon, vals, df, more] of ST) {
    vals.forEach((v, i) => v && add(`s_${k}_${i + 1}`, `${name} ${TIER[i][0]}`, icon, TIER[i][1], 'stat', df(v), { mods: Object.assign({ [k]: v }, more && more(v)), max: ST_MAX[k] || 5 }));
  }
  // 属性ダメージ by element, in the same three tiers: about 1.6x 火力強化's, since it works only for that element's hits. Element boons (cat 'attr'):
  // offered only to one who can leave an element (element.js EL.hasSource); the 術士 sees them more often (classes.js)
  const EL_NAMES = [['fire', '炎', '🔥'], ['water', '水', '💧'], ['ice', '氷', '❄️'], ['volt', '雷', '⚡'], ['wind', '風', '🌪️'], ['earth', '地', '🪨']];
  for (const [el, nm, icon] of EL_NAMES) [0.13, 0.22, 0.35].forEach((v, i) => add(`s_elDmg_${el}_${i + 1}`, `${nm}属性ダメージ ${TIER[i][0]}`, icon, TIER[i][1], 'attr', `${nm}属性の与ダメージ+${Math.round(v * 100)}%。`, { mods: { ['elDmg_' + el]: v }, max: 5 }));

  // ---------- trade-offs ----------
  add('t_glass', 'ガラスの大砲', '🏺', 'rare', 'trade', '与ダメージ+40%、最大HP-30%。', { mods: { dmg: 0.4, maxHpPct: -0.3 } });
  add('t_heavy', '強打', '🔨', 'uncommon', 'trade', '与ダメージ+25%、連射速度-15%。', { mods: { dmg: 0.25, fireRate: -0.15 } });
  add('t_spray', '乱射', '🌧️', 'uncommon', 'trade', '連射速度+30%、拡散+30%。', { mods: { fireRate: 0.3, spread: 0.3 } });
  add('t_jugg', '重戦車', '🐘', 'rare', 'trade', '最大HP+40、移動速度-10%。', { mods: { maxHp: 40, moveSpeed: -0.1 } });
  add('t_sprinter', '韋駄天', '⚡', 'uncommon', 'trade', '移動速度+20%、最大HP-15。', { mods: { moveSpeed: 0.2, maxHp: -15 } });
  add('t_bigmag', '大型マガジン', '🛢️', 'uncommon', 'trade', '装弾数+80%、リロード速度-25%。', { mods: { magSize: 0.8, reloadSpeed: -0.25 } });
  add('t_quick', '早業', '🤹', 'uncommon', 'trade', 'リロード速度+50%、装弾数-20%。', { mods: { reloadSpeed: 0.5, magSize: -0.2 } });
  add('t_sniper', '狙撃の構え', '🔭', 'rare', 'trade', 'ADS中の与ダメージ+30%、腰だめ射撃の拡散+40%。', { mods: { adsDmg: 0.3, hipSpread: 0.4 } });
  add('t_miser', '守銭奴', '💰', 'uncommon', 'trade', 'コイン獲得量+40%、ショップの価格+15%。', { mods: { coinMul: 0.4, shopDiscount: -0.15 } });
  add('t_gamble', '博打打ち', '🎲', 'rare', 'trade', '会心ダメージ+150%、会心率-10%。', { mods: { critMul: 1.5, critChance: -0.1 } });
  add('t_overclock', 'オーバークロック', '🔥', 'rare', 'trade', 'スキルのクールタイム-25%、最大HP-20。', { mods: { cdr: 0.25, maxHp: -20 } });
  add('t_tank', '城壁', '🏰', 'uncommon', 'trade', '被ダメージ-7%、移動速度-8%。', { mods: { armor: 0.07, moveSpeed: -0.08 } });
  add('t_junkie', '興奮剤', '💊', 'uncommon', 'trade', '連射速度+20%・移動速度+10%、被ダメージ+10%。', { mods: { fireRate: 0.2, moveSpeed: 0.1, armor: -0.1 } });
  add('t_hollow', '空ろな器', '🫙', 'rare', 'trade', '与ダメージ+20%、回復力-40%。', { mods: { dmg: 0.2, healMul: -0.4 } });
  add('t_cursed', '呪われた金貨', '🪙', 'rare', 'trade', 'コイン獲得量+60%、敵の攻撃力+15%。', { mods: { coinMul: 0.6, enemyDmg: 0.15 } });
  add('t_light', '軽装', '🪶', 'uncommon', 'trade', '移動速度+12%・ジャンプ力+15%、装弾数-15%。', { mods: { moveSpeed: 0.12, jumpPower: 0.15, magSize: -0.15 } });
  add('t_bulwark', '要塞', '🗿', 'rare', 'trade', '最大HP+25・被ダメージ-5%、ジャンプ力-20%。', { mods: { maxHp: 25, armor: 0.05, jumpPower: -0.2 } });
  add('t_chaos', '諸刃の剣', '🌀', 'epic', 'trade', '与ダメージ+30%・会心率+10%、敵のHP+20%。', { mods: { dmg: 0.3, critChance: 0.1, enemyHp: 0.2 } });

  // ---------- helpers for mechanic buffs ----------
  const sc = (v) => (C ? C.scale(v) : v);
  // a gun's: a round that strikes, or its own round going off (a rocket, a launcher's: combat.js C.explode)
  const isWeapon = (c) => c.src === 'bullet' || !!c.blast;
  // once a shot, once a swing, whatever of it lands and when (c.tok, its mark: weapons.js W.shoot, melee.js); of what has no mark - a skill, a
  // flame, a machine of yours - once for all that lands at one moment, as the sets of armour count (armorset.js AS.onHit)
  const oncePer = (c, s, k) => { const tk = c.tok, t = G.game.time; if (tk ? tk[k] : s.t === t) return false; if (tk) tk[k] = true; else s.t = t; return true; };
  // a blow at you: not a tick (burning, poison, a leak, burning ground: info.tick), a reaction or a fall
  const isBlow = (c) => !c.tick && c.src !== 'dot' && c.src !== 'react' && c.src !== 'fall';

  // ---------- on kill ----------
  add('k_explode', '連鎖爆発', '💥', 'rare', 'offense', '撃破した敵が爆発して半径3.5mにダメージを与える。', { max: 3, hooks: { onKill(c, n) { C.explode(c.pos, 3.5, sc(28) * n, { src: 'buff', proc: true, color: 0xff8a3a, small: true }); } } });
  add('k_heal', '血の糧', '🌿', 'common', 'defense', '撃破時、HPを1回復。', { max: 4, hooks: { onKill(c, n) { C.heal(1 * n); } } });
  add('k_reload', '弾拾い', '♻️', 'uncommon', 'offense', '撃破時、マガジンの20%を補充。', { max: 3, hooks: { onKill(c, n) { C.refill(0.2 * n); } } });
  add('k_speed', '追撃', '🐆', 'uncommon', 'mobility', '撃破時、3秒間移動速度+25%。', { hooks: { onKill() { C.temp('k_speed', 3, { moveSpeed: 0.25 }, '🐆'); } } });
  add('k_cd', '血の巡り', '⏳', 'rare', 'skill', '撃破時、スキルのクールタイム-0.5秒。', { max: 3, hooks: { onKill(c, n) { C.cdReduce(0.5 * n); } } });
  add('k_shield', '魂の盾', '💠', 'uncommon', 'defense', '撃破時、オーバーシールド+5（最大50）。', { max: 3, hooks: { onKill(c, n) { C.overshield(5 * n, 50); } } });
  add('k_chain', '感電死', '⚡', 'rare', 'element', '撃破時、近くの敵2体に雷撃が走って雷を付与する。', { max: 2, hooks: { onKill(c, n) { C.chain(c.pos, 2 * n, sc(30), 10, { src: 'buff', proc: true }); } } });
  add('k_frenzy', '殺戮', '🩸', 'rare', 'offense', '撃破ごとに与ダメージ+3%（最大+30%）。5秒間撃破がないとリセット。', {
    hooks: {
      onKill(c, n, s) { s.k = Math.min(10, (s.k || 0) + 1); s.t = 5; },
      tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.k = 0; } },
      preHit(c, n, s) { c.bonus += 0.03 * (s.k || 0); },
    }, counter: (s) => s.k || 0,
  });
  add('k_coin', '略奪者', '💰', 'common', 'economy', '撃破時、追加でコイン+2。', { max: 5, hooks: { onKill(c, n) { C.coins(2 * n, c.pos, null, true); } } });
  add('k_plague', '疫病', '🦠', 'rare', 'element', '状態異常の敵を倒すと、その状態異常が周囲6mの敵に伝染する。', { hooks: { onKill(c) { C.spreadStatus(c.e, 6); } } });
  add('k_ash', '火葬', '🔥', 'uncommon', 'element', '撃破時、周囲4mの敵を炎上させる。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 4)) if (!e.ally && !(P.has('k_icegrave') && G.Elem.side(e) === 'ice')) C.ignite(e, 2, 'k_ash'); } } });
  add('k_icegrave', '氷の棺', '❄️', 'uncommon', 'element', '撃破時、周囲4mの敵に氷を付与する。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 4)) if (!e.ally && !(P.has('k_ash') && G.Elem.side(e) === 'fire')) G.Elem.give(e, 'ice', { key: 'k_icegrave' }); } } });
  add('k_grapple', 'グラップルの補充', '⚓', 'uncommon', 'mobility', '撃破時、35%でグラップルのクールタイムをリセット。', { hooks: { onKill() { if (Math.random() < 0.35) P.freeGrapple(); } } });
  add('k_overkill', 'オーバーキル', '🔪', 'rare', 'offense', '撃破時の超過ダメージが一番近い敵に転移する。', { hooks: { onKill(c) { if (c.overkill > 1) { const t = C.nearest(c.pos, 12, c.e); if (t) C.damageEnemy(t, c.overkill, { src: 'buff', proc: true, fixed: true }); } } } });
  add('k_soul', '人魂', '👻', 'epic', 'offense', '撃破時、追尾する人魂が近くの敵へ飛ぶ。', { max: 2, hooks: { onKill(c, n) { for (let i = 0; i < n; i++) C.soulBolt(c.pos, sc(45)); } } });
  add('k_multi', '連続撃破ボーナス', '🏅', 'common', 'economy', 'マルチキルのコインボーナス+300%。', { flag: true });
  add('k_headpop', '破裂', '🎇', 'epic', 'offense', 'ヘッドショットで撃破時、頭部が爆発して半径4mにダメージ。', { hooks: { onKill(c) { if (c.head) C.explode(c.pos, 4, sc(60), { src: 'buff', proc: true, color: 0xffcc66 }); } } });
  add('k_elite', '精鋭狩り', '👑', 'rare', 'defense', '精鋭・強敵の撃破時、最大HP+4（永続・合計+60まで）。', { hooks: { onKill(c, n, s) { if (c.e.elite && (s.got || 0) < 60) { s.got = (s.got || 0) + 4; const was = P.stats.maxHp; P.permMaxHp += 4; P.recalc(); C.heal(P.stats.maxHp - was); G.ui.toast(`👑 最大HP+${P.stats.maxHp - was}`, 'good'); } } }, counter: (s) => `+${Math.round((s.got || 0) * G.Classes.hpK())}` });
  add('k_asura', '修羅', '⚔️', 'epic', 'offense', 'エリア内で1体倒すごとに与ダメージ+0.6%（最大+40%）。エリアごとにリセット。', {
    hooks: { onAreaStart(c, n, s) { s.k = 0; }, onKill(c, n, s) { s.k = (s.k || 0) + 1; }, preHit(c, n, s) { c.bonus += Math.min(0.4, (s.k || 0) * 0.006); } }, counter: (s) => s.k || 0,
  });
  add('k_magfull', '弾薬強奪', '🔋', 'rare', 'offense', 'ヘッドショットで撃破時、マガジンが全回復。', { hooks: { onKill(c) { if (c.head) C.refill(1); } } });
  add('k_armor', '鋼の意志', '🦾', 'uncommon', 'defense', '撃破時、4秒間被ダメージ-10%。', { hooks: { onKill() { C.temp('k_armor', 4, { armor: 0.1 }, '🦾'); } } });
  add('k_fear', '威圧', '😱', 'rare', 'offense', '撃破時、周囲6mの敵を2秒間恐怖させる。', { hooks: { onKill(c) { for (const e of C.inRadius(c.pos, 6)) C.fear(e, 2); } } });
  add('k_combo', 'コンボボーナス', '🔢', 'uncommon', 'economy', '3秒以内の連続撃破ごとに、撃破コイン+10%（最大+100%）。', { flag: true });

  // ---------- on hit ----------
  const procElem = (id, name, icon, rar, elem, p, d) => add(id, name, icon, rar, 'element', d, { max: 3, hooks: { onHit(c, n) { if (!c.proc && Math.random() < p * n) C.status(c.e, elem, 1); } } });
  procElem('h_poison', '毒塗り', '☠️', 'common', 'poison', 0.12, '命中時12%で毒を付与。');
  // (2026-12-20: 火種・霜焼け・帯電 made way for these three when the statuses came to ride on the elements)
  add('h_high', '高所', '⛰️', 'common', 'offense', '自分より低い位置にいる敵へのダメージ+12%。', { max: 3, hooks: { preHit(c, n) { if (c.e && c.e.pos.y < P.pos.y - 0.5) c.bonus += 0.12 * n; } } });
  add('h_lone', 'はぐれ狩り', '🐺', 'common', 'offense', '8m以内にほかの敵がいない敵へのダメージ+12%。', { max: 3, hooks: { preHit(c, n) { const e = c.e; if (e && !G.enemies.inRadius(e.pos, 8).some((o) => o !== e && !o.ally)) c.bonus += 0.12 * n; } } });
  add('h_crouch', 'しゃがみ撃ち', '🧎', 'common', 'offense', 'しゃがみ中、反動-20%・与ダメージ+12%。', { max: 3, mods: { crouchRecoil: 0.2 }, hooks: { preHit(c, n) { if (P.crouching) c.bonus += 0.12 * n; } } });
  add('h_chain', 'アーク放電', '⛓️', 'rare', 'element', '命中時15%で2体に雷撃が連鎖（ダメージ50%）。', { max: 2, hooks: { onHit(c, n) { if (!c.proc && Math.random() < 0.15 * n) C.chain(c.e, 2, c.dmg * 0.5 + 5, 10, { src: 'buff', proc: true }); } } });
  // the foes the last attack hit, and the one before it, each with its hits in a row. An attack is a shot (c.tok) or, of what has no
  // mark, all that lands at one moment: a flame on three foes, or a round through two, goes on counting on each of them. One the next
  // attack does not hit starts anew
  let focusAt = null, focusNow = new WeakMap(), focusWas = new WeakMap();
  const focusMark = (c) => c.tok || G.game.time;
  const focusOf = (c) => (focusMark(c) === focusAt && !focusNow.has(c.e) ? focusWas : focusNow).get(c.e);
  add('h_focus', '弱点看破', '🔍', 'uncommon', 'offense', '同じ敵に連続命中するたび与ダメージ+2%（最大+20%）。', {
    // (the foes hit are kept here, not in the buff's state: that state is written into the save, and a foe in it - its whole body,
    // written out by three - made every save of the run fail or overfill the storage, 2026-12-18. A state from such a save may still
    // hold one: put down at the first hit)
    hooks: { preHit(c) { c.bonus += Math.min(0.2, (focusOf(c) || 0) * 0.02); }, onHit(c, n, s) {
      if (s.e !== undefined) delete s.e; if (c.proc) return;
      const k = focusOf(c), m = focusMark(c); if (m !== focusAt) { focusWas = focusNow; focusNow = new WeakMap(); focusAt = m; }
      focusNow.set(c.e, k === undefined ? 0 : k + 1);
    } },
  });
  add('h_first', '先制の一撃', '🗡️', 'uncommon', 'offense', 'HP80%以上の敵へのダメージ+40%。シールドのある敵には無効。', { hooks: { preHit(c) { if (c.e.hp >= c.e.maxHp * 0.8 && c.e.shield <= 0) c.bonus += 0.4; } } });
  add('h_low', '処刑人', '⚰️', 'rare', 'offense', 'HP30%以下の敵へのダメージ+35%。', { hooks: { preHit(c) { if (c.e.hp < c.e.maxHp * 0.3) c.bonus += 0.35; } } });
  add('h_execute', '慈悲なき刃', '💀', 'legendary', 'offense', 'HP20%以下の敵を即死させる。ボスと強敵には無効。', { hooks: { preHit(c) { if (!c.e.boss && c.e.hp < c.e.maxHp * 0.2) c.execute = true; } } });
  add('h_synergy', '相乗効果', '🌈', 'rare', 'element', '敵の状態異常1種につき与ダメージ+10%。', { hooks: { preHit(c) { c.bonus += 0.1 * C.statusCount(c.e); } } });
  add('h_inferno', '業火', '🔥', 'uncommon', 'element', '炎上ダメージ+60%。', { mods: { burnDmg: 0.6 }, max: 3 });
  add('h_shatter', '砕氷', '🧊', 'rare', 'element', '凍結中と凍結が解けた後3秒間、敵へのダメージ+50%。', { hooks: { tick() { for (const e of G.enemies.list) if (e.st && e.st.frozen > 0) e._frzT = G.game.time; }, preHit(c) { if (c.e.st && (c.e.st.frozen > 0 || Math.abs(G.game.time - (c.e._frzT ?? -99)) < 3)) c.bonus += 0.5; } } });
  add('h_corrode', '猛毒', '🧪', 'uncommon', 'element', '毒の最大スタック+5・毒ダメージ+30%。', { mods: { poisonDmg: 0.3, poisonStacks: 5 }, max: 2 });
  add('h_overcurrent', '過電流', '🔌', 'uncommon', 'element', '雷を付与した時、近くの敵1体にも雷撃が走って雷が付く。', { flag: true });
  add('h_hemorrhage', '毒抜き', '💉', 'rare', 'element', '毒の敵にヘッドショット時、毒のスタックを全て消費して残りの毒ダメージを一度に与える。', { hooks: { onHit(c) { if (c.head && !c.proc && c.e.hp > 0) C.burstPoison(c.e); } } });
  add('h_critheal', '手応え', '💖', 'uncommon', 'defense', '会心時にHPを0.5回復。1回の攻撃につき1回まで。', { max: 3, hooks: { onHit(c, n, s) { if (c.crit && !c.proc && oncePer(c, s, 'critheal')) C.heal(0.5 * n); } } });
  add('h_critcd', '冴え', '💫', 'rare', 'skill', '会心時、スキルのクールタイム-0.3秒。1回の攻撃につき1回まで。', { hooks: { onHit(c, n, s) { if (c.crit && !c.proc && oncePer(c, s, 'critcd')) C.cdReduce(0.3); } } });
  add('h_hsammo', '精密射撃', '🎯', 'uncommon', 'offense', 'ヘッドショット時30%で弾薬を1発補充。', { hooks: { onHit(c) { if (c.head && isWeapon(c) && Math.random() < 0.3) C.refillN(1); } } });
  add('h_concuss', '脳震盪', '😵', 'rare', 'offense', 'ヘッドショットで敵を0.5秒スタン。同じ敵には3秒に1回・ボスと強敵には無効。', { hooks: { onHit(c) { if (c.head && !c.proc && !C.unmoved(c.e) && (c.e._concT || 0) < G.game.time) { c.e._concT = G.game.time + 3; C.stun(c.e, 0.5); } } } });
  add('h_close', '近接戦闘', '👊', 'common', 'offense', '8m以内の敵へのダメージ+20%。', { max: 3, hooks: { preHit(c, n) { if (c.dist < 8) c.bonus += 0.2 * n; } } });
  add('h_long', '遠射', '🔭', 'common', 'offense', '25m以上離れた敵へのダメージ+25%。', { max: 3, hooks: { preHit(c, n) { if (c.dist > 25) c.bonus += 0.25 * n; } } });
  add('h_ads', '集中射撃', '👁️', 'uncommon', 'offense', 'ADS中の与ダメージ+15%。', { max: 3, mods: { adsDmg: 0.15 } });
  add('h_hip', '腰だめの達人', '🤠', 'uncommon', 'offense', '腰だめ射撃時の与ダメージ+15%・拡散-25%。', { hooks: { preHit(c) { if (isWeapon(c) && !(c.fired ? c.fired.ads : P.adsActive)) c.bonus += 0.15; } }, mods: { hipSpread: -0.25 } });
  add('h_air', '空中殺法', '🦅', 'rare', 'mobility', '空中にいる間、与ダメージ+30%。', { hooks: { preHit(c) { if (!P.grounded) c.bonus += 0.3; } } });
  add('h_slide', '滑り撃ち', '🛷', 'uncommon', 'mobility', 'スライディング中と終了後1秒間、与ダメージ+40%。', { hooks: { preHit(c) { if (P.sliding || G.game.time - P.slideEndT < 1) c.bonus += 0.4; } } });
  add('h_moving', '機動戦', '🏃', 'uncommon', 'mobility', '移動速度に比例して与ダメージ最大+25%。', { hooks: { preHit(c) { c.bonus += Math.min(0.25, P.speedH / 12 * 0.25); } } });
  add('h_still', '不動の構え', '🗿', 'uncommon', 'offense', '静止中、与ダメージ+25%・拡散-30%。', { hooks: { preHit(c) { if (P.speedH < 0.5) c.bonus += 0.25; } }, flag: true });
  add('h_last', '最後の一発', '🔚', 'rare', 'offense', 'マガジン最後の3発のダメージ+100%。', { hooks: { preHit(c) { if (isWeapon(c) && (c.fired ? c.fired.mag : P.weapon ? P.weapon.mag : 9) < 3) c.bonus += 1.0; } } });
  add('h_firstb', '撃ち始め', '🥇', 'uncommon', 'offense', 'リロード後最初の5発のダメージ+30%。', { hooks: { onReloadEnd(c) { const s = C.firstRounds(c.weapon); s.k = 5; s.on = true; }, onShoot(c) { const s = C.firstRounds(c.weapon); if (s.k > 0) s.k--; s.on = s.k > 0; }, preHit(c) { if (isWeapon(c) && (c.fired ? c.fired.first : C.firstRounds(c.weapon).on)) c.bonus += 0.3; } } });
  add('h_fullhp', '万全', '💯', 'uncommon', 'offense', 'HP70%以上の時、与ダメージ+20%。', { hpGuide: () => [{ kind: 'mark', at: 0.7, side: 'above' }], hooks: { preHit(c) { if (P.hp >= P.stats.maxHp * 0.7) c.bonus += 0.2; } } });
  add('h_desperate', '背水の陣', '🔥', 'rare', 'offense', 'HPが低いほど与ダメージ上昇（最大+50%）。', { hooks: { preHit(c) { c.bonus += 0.5 * (1 - P.hp / P.stats.maxHp); } } });
  add('h_shieldstun', '盾割り', '🔨', 'uncommon', 'offense', 'シールドを破壊した敵を2秒スタン。', { hooks: { onShieldBreak(c) { C.stun(c.e, 2); } } });
  add('h_shieldboom', '破砕衝撃', '💠', 'rare', 'offense', 'シールド破壊時、爆発して周囲のシールドに大ダメージ。', { hooks: { onShieldBreak(c) { C.explode(c.e.pos.clone().setY(c.e.pos.y + 1), 4.5, sc(50), { src: 'buff', proc: true, shieldMul: 5, color: 0xa8d8ff }); } } });
  add('h_boss', '巨人殺し', '🗡️', 'rare', 'offense', '強敵・ボスへのダメージ+20%。強敵・ボスからの被ダメージ-6%。', { mods: { bossDmg: 0.2 }, hooks: { preDamaged(c) { if (c.attacker && c.attacker.boss) c.red += 0.06; } } });
  add('h_elite', '精鋭狙い', '⭐', 'uncommon', 'offense', '精鋭・強敵・ボスへのダメージ+25%。', { mods: { eliteDmg: 0.25 }, max: 2 });
  add('h_flyer', '撃墜王', '🪃', 'uncommon', 'offense', '飛行する敵へのダメージ+35%。', { hooks: { preHit(c) { if (c.e.flyer) c.bonus += 0.35; } } });
  add('h_big', '巨獣狩り', '🐘', 'uncommon', 'offense', '大型の敵へのダメージ+25%。', { hooks: { preHit(c) { if (c.e.big) c.bonus += 0.25; } } });
  add('h_ricochet', '跳弾', '↪️', 'rare', 'offense', '15%で弾が近くの敵へ跳弾する。火炎放射器には無効。', { mods: { ricochet: 0.15 }, max: 3 });
  add('h_pierce', '貫通', '➶', 'rare', 'offense', '弾の貫通数+1。火炎放射器には無効。', { mods: { pierce: 1 }, max: 3 });
  add('h_double', '双撃', '👯', 'epic', 'offense', '10%で弾が2発発射される。火炎放射器には無効。', { mods: { doubleShot: 0.1 }, max: 3 });
  add('h_echo', '亡霊の弾', '🔁', 'epic', 'offense', '4発命中ごとに幽霊弾が同じ敵を追撃（ダメージ50%）。', { hooks: { onHit(c, n, s) { if (c.proc || c.nth || !isWeapon(c)) return; s.k = (s.k || 0) + 1; if (s.k >= 4) { s.k = 0; C.soulBolt(P.eyePos(), c.dmg * 0.5 + 4, c.e); } } } });
  add('h_boom', '爆裂弾', '💥', 'rare', 'offense', '銃の命中時、8%で爆発を起こす（半径2.5m）。', { max: 3, hooks: { onHit(c, n) { if (!c.proc && !c.nth && isWeapon(c) && Math.random() < 0.08 * n) C.explode(c.pos, 2.5, c.dmg * 0.8 + sc(10), { src: 'buff', proc: true, small: true }); } } });
  add('h_critchain', '飛び火花', '⚡', 'rare', 'element', '会心時に近くの敵3体へ雷撃が連鎖。', { hooks: { onHit(c) { if (c.crit && !c.proc) C.chain(c.e, 3, c.dmg * 0.4 + 5, 10, { src: 'buff', proc: true }); } } });
  add('h_heavy', '重い弾丸', '⚫', 'uncommon', 'offense', '与ダメージ+8%。敵を強くノックバックする。', { mods: { dmg: 0.08, knock: 1 }, max: 2 });

  // ---------- mobility ----------
  add('m_dj', '二段ジャンプ', '🪽', 'rare', 'mobility', '空中でもう1回ジャンプできる。重ねると三段ジャンプ。', { mods: { maxJumps: 1 }, max: 2 });

  add('m_bunny', '受け身', '🐇', 'uncommon', 'mobility', '着地時の減速なし・着地から2秒間、移動速度+15%。', { flag: true, hooks: { onLand() { C.temp('m_bunny', 2, { moveSpeed: 0.15 }, '🐇'); } } });
  add('m_slidereload', 'スライドリロード', '♻️', 'uncommon', 'mobility', 'スライディング開始時、リロード中なら即座に完了する。', { hooks: { onSlide() { C.finishReload(); } } });
  add('m_slideshield', '低姿勢', '🛡️', 'uncommon', 'defense', 'スライディング中の被ダメージ-60%。', { hooks: { preDamaged(c) { if (P.sliding) c.red += 0.6; } } });
  add('m_landshock', '着地衝撃', '💥', 'uncommon', 'mobility', '2m以上の高さから着地すると、周囲4.5mに衝撃波を放ってダメージとノックバック。', { hooks: { onLand(c) { if (c.speed > 9.3) C.explode(P.pos.clone().setY(P.pos.y + 0.3), 4.5, sc(25) + c.speed * 2, { src: 'buff', proc: true, color: 0xd0b080, small: true, knock: 8 }); } } });
  add('m_feather', '羽毛', '🪶', 'common', 'mobility', '奈落への落下ダメージ-50%。', { flag: true });
  add('m_grapdmg', 'グラップルの一撃', '⚓', 'rare', 'mobility', 'グラップル中と解除後6秒間、与ダメージ+30%。', { hooks: { preHit(c) { if (P.grapple.state === 'attached' || G.game.time - P.grapple.endT < 6) c.bonus += 0.3; } } });
  add('m_grapenemy', '鷹の爪', '🪝', 'epic', 'mobility', 'ボスと強敵以外の敵にグラップル可能。命中した敵を引き寄せてダメージ＋スタン。', { flag: true });
  add('m_graprange', '長い鎖', '⛓️', 'common', 'mobility', 'グラップル射程+15m。', { mods: { grappleRange: 15 }, max: 2 });
  // ---- grapple (its cooldown is 15 s by default, so these matter) ----
  add('g_oil', 'グラップルの油', '🛢️', 'uncommon', 'mobility', 'グラップルのクールタイム-25%。', { mods: { grappleCd: 0.25 }, max: 3 });
  add('g_recoil', '反動利用', '🏹', 'uncommon', 'mobility', 'グラップル使用時、8秒間与ダメージ+20%。', { max: 2, hooks: { onGrapple(c, n) { C.temp('g_recoil', 8, { dmg: 0.2 * n }, '🏹'); } } });
  add('g_gale', '軽量フック', '🌬️', 'uncommon', 'mobility', 'グラップル使用時、8秒間移動速度+30%。', { hooks: { onGrapple() { C.temp('g_gale', 8, { moveSpeed: 0.3 }, '🌬️'); } } });
  add('g_wave', 'グラップル衝撃', '💥', 'rare', 'mobility', 'グラップル使用時と解除時、周囲5mに衝撃波を放ってダメージとノックバック。', { max: 2, hooks: { onGrapple(c, n) { gWave(n); }, onGrappleEnd(c, n) { gWave(n); } } });
  function gWave(n) { C.explode(P.pos.clone().setY(P.pos.y + 0.8), 5, sc(120 * n), { src: 'buff', proc: true, knock: 8, color: 0xbfd8ff }); }
  add('g_guard', '鎖の守り', '🛡️', 'rare', 'mobility', 'グラップル使用時、オーバーシールド+40（最大80）。', { hooks: { onGrapple() { C.overshield(40, 80); } } });
  add('g_aerial', '空中戦の流儀', '🕊️', 'epic', 'mobility', 'グラップル移動中と解除後3秒以内に敵を倒すと、グラップルのクールタイムをリセット。', { hooks: { onKill() { const g = P.grapple; if (g && (g.state === 'attached' || g.state === 'firing' || g.state === 'retract' || (G.game.time - (g.endT || -10)) < 3)) { P.freeGrapple(); G.ui.toastSmall('⚓ グラップル再使用可能'); } } } });
  add('g_twin', 'ダブルフック', '⚓', 'legendary', 'mobility', 'グラップルのクールタイム-60%・射程+10m・巻き取り速度+25%。', { mods: { grappleCd: 0.6, grappleRange: 10, grappleSpeed: 0.25 } });
  add('m_grapspeed', 'ウインチ', '⚙️', 'uncommon', 'mobility', 'グラップルの巻き取り速度+35%。', { mods: { grappleSpeed: 0.35 }, max: 2 });
  add('m_grapshield', '吊り盾', '💠', 'uncommon', 'defense', 'グラップル開始時、オーバーシールド+25（最大60）。', { hooks: { onGrapple() { C.overshield(25, 60); } } });
  add('m_momentum', '勢い', '🚀', 'rare', 'mobility', '秒速6m以上で移動中、与ダメージ+15%・被ダメージ-10%。', { hooks: { preHit(c) { if (P.speedH > 6) c.bonus += 0.15; }, preDamaged(c) { if (P.speedH > 6) c.red += 0.1; } } });
  add('m_sprintreload', 'ダッシュリロード', '🏃', 'uncommon', 'mobility', 'スプリント中もリロード可能。リロード速度+25%。', { mods: { reloadSpeed: 0.25 }, flag: true });
  add('m_skillhaste', '駆け足', '⚡', 'uncommon', 'mobility', 'スキル使用時、3秒間移動速度+30%。', { hooks: { onSkill() { C.temp('m_skillhaste', 3, { moveSpeed: 0.3 }, '⚡'); } } });
  add('m_pileup', '重い杭', '🔨', 'rare', 'pile', 'パイルドライバーの範囲+40%・ダメージ+40%。', { flag: true, max: 2 });
  const dodge = () => C.temp('m_dashdodge', 1, { armor: 0.3 }, '💨');
  add('m_dashdodge', '回避本能', '💨', 'uncommon', 'defense', 'ダッシュ・スライディング後1秒間、被ダメージ-30%。', { hooks: { onDash() { dodge(); }, tick() { if (!P.sliding) return; const t = P.temps.get('m_dashdodge'); if (t) t.t = t.max; else dodge(); } } }); // (its second runs from the slide's end: held full while it lasts)
  add('m_trail', '炎の足跡', '👣', 'rare', 'element', 'スプリント中、足跡に炎を残す。', { hooks: { tick(dt, n, s) { if (P.sprinting && P.grounded) { s.t = (s.t || 0) - dt; if (s.t <= 0) { s.t = 0.25; C.zone(P.pos.clone(), 1.6, 2.5, 'fire', sc(14), { proc: true }); } } } } });

  // ---------- defense ----------
  add('d_secondwind', '不屈', '💗', 'legendary', 'defense', '致死ダメージを1回だけ耐えてHP50%で復活する。守護者を倒すと再使用可能。', { flag: true });
  add('d_thorns', '茨', '🌵', 'uncommon', 'defense', '近接攻撃してきた敵へ本来受けるダメージの150%を返す。', { max: 3, hooks: { onDamaged(c, n) { if (c.src === 'melee' && c.attacker && c.attacker.alive) C.damageEnemy(c.attacker, c.raw * 1.5 * n + sc(5), { src: 'buff', proc: true }); } } });
  add('d_adren', '火事場の馬鹿力', '🫀', 'uncommon', 'defense', 'HP50%以下の時、移動速度+25%・連射速度+20%。', { hpGuide: () => [{ kind: 'mark', at: 0.5, side: 'below' }], hooks: { tick(dt, n, s) { const low = P.hp < P.stats.maxHp * 0.5; if (low !== !!s.on || (low && !P.temps.has('d_adren'))) { s.on = low; if (low) C.temp('d_adren', 9999, { moveSpeed: 0.25, fireRate: 0.2 }, '🫀'); else C.untemp('d_adren'); } } } });
  add('d_rest', '休息', '🛌', 'common', 'defense', 'エリア開始時にHPを10%回復。', { max: 1, hooks: { onAreaStart() { C.heal(P.stats.maxHp * 0.1); } } });
  add('d_wine', '勝利の美酒', '🍷', 'common', 'defense', 'エリアクリア時にHPを9回復。', { max: 3, hooks: { onAreaClear(c, n) { C.heal(9 * n); } } });
  add('d_overheal', '過剰治癒', '💠', 'rare', 'defense', '最大HPを超えた回復量をオーバーシールドに変換（最大60）。', { flag: true });
  add('d_shieldregen', '魔力障壁', '🔵', 'rare', 'defense', '4秒間被弾しないとオーバーシールドが25まで自動再生する。', { hooks: { tick(dt) { if (G.game.time - P.lastHurtT > 4 && P.os < 25) P.os = Math.min(25, P.os + dt * 10); } } });
  add('d_angel', '守護天使', '👼', 'rare', 'defense', '被弾後2秒間、被ダメージ-30%。', { hooks: { preDamaged(c) { if (G.game.time - P.lastHurtT < 2) c.red += 0.3; } } });
  add('d_supply', '補給', '💉', 'uncommon', 'defense', '空のマガジンをリロードするとHPを2回復。', { max: 3, hooks: { onReload(c, n) { if (c.empty) C.heal(2 * n); } } });
  add('d_coldblood', '冷血', '🧊', 'uncommon', 'defense', '氷が付いた敵からの被ダメージ-18%。', { hooks: { preDamaged(c) { if (c.attacker && G.Elem && G.Elem.laid(c.attacker) === 'ice') c.red += 0.18; } } });
  add('d_ranged', '弾除け', '🪨', 'uncommon', 'defense', '遠距離攻撃の被ダメージ-15%。', { max: 2, hooks: { preDamaged(c, n) { if (c.src === 'ranged') c.red += 0.15 * n; } } });
  add('d_melee', '堅牢', '🧱', 'uncommon', 'defense', '近接攻撃の被ダメージ-12%。', { max: 2, hooks: { preDamaged(c, n) { if (c.src === 'melee') c.red += 0.12 * n; } } });
  add('d_blast', '爆風耐性', '💣', 'common', 'defense', '爆発・範囲攻撃の被ダメージ-30%。', { hooks: { preDamaged(c) { if (c.src === 'explosion' || c.src === 'aoe') c.red += 0.3; } } });
  add('d_laststand', '最後の抵抗', '⚔️', 'rare', 'defense', 'HP50%以下で被ダメージ-25%。', { hpGuide: () => [{ kind: 'mark', at: 0.5, side: 'below' }], hooks: { preDamaged(c) { if (P.hp < P.stats.maxHp * 0.5) c.red += 0.25; } } });
  add('d_phoenix', '不死鳥', '🐦', 'mythic', 'defense', 'ラン中1回だけ、戦闘不能時にHP全回復で復活し周囲に大爆発を起こす。', { flag: true });
  add('d_iron', '鉄の皮膚', '🪖', 'legendary', 'defense', '1回の被ダメージが最大HPの25%を超えなくなる。', { flag: true });
  add('d_cleanse', '免疫', '✨', 'uncommon', 'defense', '状態異常の持続時間-60%。', { flag: true });

  // ---------- economy & meta ----------
  add('e_interest', '利子', '🏦', 'rare', 'economy', 'エリア開始時、所持コインの8%（最大120）を得る。', { max: 2, hooks: { onAreaStart(c, n) { const v = Math.min(120 * n, Math.floor(G.game.run.coins * 0.08 * n)); if (v > 0) C.coins(v, null, '利子'); } } });
  add('e_discount', '値切り上手', '🏷️', 'uncommon', 'economy', 'ショップの価格-12%。', { mods: { shopDiscount: 0.12 }, max: 3 });
  add('e_upkeep', '手入れ', '🪛', 'uncommon', 'economy', '武器の耐久の減り-20%。', { mods: { armWear: 0.2 }, max: 2 });
  add('e_choice', '広い視野', '🃏', 'legendary', 'economy', '加護選択の選択肢+1。', { mods: { buffChoices: 1 }, max: 2 });
  add('e_reroll', '引き直し', '🎲', 'uncommon', 'economy', '加護の無料リロール+1回。', { flag: true, max: 1 });
  add('e_luck', '幸運', '🍀', 'uncommon', 'economy', '高レアリティの加護・商品が出やすくなる。', { mods: { luck: 0.35 }, max: 3 });
  add('e_treasure', '宝探し', '🗺️', 'uncommon', 'economy', '各エリアに宝箱が1つ追加される。', { mods: { extraChests: 1 }, max: 3 });
  add('e_chestbonus', '鍵師', '📦', 'common', 'economy', '宝箱から得られるコイン+50%。宝箱の中身が高レアリティになりやすい。', { mods: { chestBonus: 0.5 }, max: 3 });
  add('e_speedrun', '速攻', '⏱️', 'uncommon', 'economy', '速攻クリアボーナス+100%。', { flag: true });
  add('e_flawless', '無傷の誇り', '🏅', 'uncommon', 'economy', '無傷クリアボーナス+100%。無傷クリアごとに最大HP+3。', { hooks: { onAreaClear(c) { if (c.flawless) { P.permMaxHp += 3; P.recalc(); } } } });
  add('e_free', '常連客', '🎁', 'epic', 'economy', 'エリアごとに1回、ショップの商品が1つ無料になる。加護は対象外。', { flag: true });
  add('e_goldblood', '黄金の血', '💛', 'rare', 'economy', 'コインを拾うたびにHPを0.3回復。', { hooks: { onCoin() { C.heal(0.3); } } });
  add('e_ready', '準備万端', '🔋', 'common', 'skill', 'エリア開始時に全スキルのクールタイムをリセット。', { hooks: { onAreaStart() { C.cdResetAll(); } } });
  add('e_bandolier', '弾薬帯', '🎗️', 'uncommon', 'economy', 'エリア開始時に手榴弾+1。', { max: 3, hooks: { onAreaStart(c, n) { P.addItem('g_frag', n); } } });
  add('e_destroy', '破壊衝動', '🪓', 'common', 'economy', '破壊可能オブジェクトからのコイン+100%。', { flag: true });
  add('e_chestbless', '宝箱の祝福', '🎁', 'rare', 'economy', '宝箱を開けると60秒間ランダムな強化を得る。', { hooks: { onChest() { const opts = [['dmg', 0.3, '💪'], ['fireRate', 0.3, '🔁'], ['moveSpeed', 0.3, '👟'], ['armor', 0.18, '🛡️'], ['critChance', 0.2, '💢']]; const o = opts[Math.floor(Math.random() * opts.length)]; C.temp('e_chestbless', 60, { [o[0]]: o[1] }, o[2]); } } });
  add('e_stealth', '隠密', '🤫', 'uncommon', 'offense', 'エリア開始時10秒間、透明になる。透明の間、与ダメージ+100%。', { hooks: { onAreaStart() { C.temp('e_stealth', 10, { invis: 1 }, '🤫'); }, preHit(c) { if (P.stats.invis > 0) c.bonus += 1.0; } } });
  add('e_hawk', '鷹の目', '🦅', 'rare', 'skill', '25m以上でのヘッドショット時、スキルのクールタイム-1秒。', { hooks: { onHit(c) { if (c.head && c.dist > 25 && !c.proc) C.cdReduce(1); } } });
  add('e_bounty', '賞金首', '💰', 'uncommon', 'economy', '精鋭撃破時のコイン+100%。', { flag: true });
  add('e_salvage', '鉄屑回収', '🔩', 'common', 'economy', '武器の下取り額と売値が買値の20%分増える。', { flag: true });

  // ---------- grenades / skills ----------
  add('g_cluster', 'クラスター爆弾', '🎆', 'rare', 'offense', '投擲物の爆発時に子爆弾3個を撒く。', { flag: true });
  add('g_refund', '再利用', '♻️', 'rare', 'offense', '投擲物の使用時30%で消費しない。', { flag: true });
  add('g_radius', '爆風拡大', '🌋', 'uncommon', 'offense', '爆発半径+25%。', { mods: { explosionRadius: 0.25 }, max: 3 });
  add('s_echo', '残響詠唱', '🔁', 'mythic', 'skill', 'スキル使用時25%でクールタイムが発生しない。', { flag: true });
  add('s_after', '余韻', '✨', 'uncommon', 'skill', 'スキル使用後4秒間、与ダメージ+20%。', { hooks: { onSkill() { C.temp('s_after', 4, { dmg: 0.2 }, '✨'); } } });
  add('s_heal', '深呼吸', '💚', 'uncommon', 'skill', 'スキル使用時、HPを2.5回復。', { max: 3, hooks: { onSkill(c, n) { C.heal(2.5 * n); } } });
  add('s_ammo', 'オートリロード', '🔄', 'rare', 'offense', '3秒間撃たないと、マガジンが毎秒15%ずつ自動回復。', { hooks: { tick(dt) { const f = (shotT) => { if (G.game.time - shotT > 3 && P.weapon && !P.weapon.reloading) C.refill(0.15 * dt, true); }; if (G.Dual && G.Dual.on()) G.Dual.each(f); else f(P.lastShotT); } } });
  add('s_reloaddmg', '仕切り直し', '😤', 'uncommon', 'offense', 'リロード完了後3秒間、与ダメージ+25%。', { hooks: { onReloadEnd() { C.temp('s_reloaddmg', 3, { dmg: 0.25 }, '😤'); } } });
  add('s_reloadnova', '空砲', '💫', 'rare', 'offense', '空のマガジンをリロードすると周囲6mに衝撃波。', { hooks: { onReload(c) { if (c.empty) C.explode(P.pos.clone().setY(P.pos.y + 1), 6, sc(30), { src: 'buff', proc: true, knock: 10, color: 0xc0d8ff, small: true }); } } });
  add('s_tactical', 'タクティカルリロード', '⚡', 'common', 'offense', 'マガジンが空の時、リロード時間-40%。', { flag: true });
  add('s_bullethell', '弾の嵐', '🌧️', 'epic', 'offense', '連射速度+25%・装弾数+25%。', { mods: { fireRate: 0.25, magSize: 0.25 } });

  // ---------- elemental mastery ----------
  add('x_master', '万病', '👑', 'legendary', 'element', '状態異常ダメージ+50%・持続時間+50%。', { mods: { dotDmg: 0.5, dotTime: 0.5 } });
  add('x_spread', '延焼', '🔥', 'rare', 'element', '炎上が燃え移る距離+3m・燃え移る数+2。', { flag: true });
  add('x_shatter', '氷の破片', '❄️', 'rare', 'element', '凍結中か氷が付いた敵を倒すと氷片が飛び散って周囲に範囲ダメージ。氷を付与する。', { hooks: { onKill(c) { if ((c.e.st && c.e.st.frozen > 0) || (G.Elem && G.Elem.auraOf(c.e) === 'ice')) { C.explode(c.pos, 4, sc(40), { src: 'buff', proc: true, color: 0xbfe8ff, small: true }); for (const e of C.inRadius(c.pos, 4)) if (e.alive && !e.ally) G.Elem.give(e, 'ice', { key: 'x_shatter' }); } } } });
  add('x_toxburst', '毒爆', '☠️', 'rare', 'element', '毒が最大まで重なった敵は破裂して周囲に毒を撒く。', { flag: true });
  add('x_overload', '過負荷', '⚡', 'rare', 'element', '雷が付いた敵のシールドへのダメージ+200%。シールドを割ると近くの敵2体へ雷撃が連鎖する。', { hooks: { preHit(c) { if (G.Elem && G.Elem.laid(c.e) === 'volt') c.shieldBonus = (c.shieldBonus || 0) + 2; }, onShieldBreak(c) { if (c.e && G.Elem && G.Elem.laid(c.e) === 'volt') C.chain(c.e, 2, sc(40), 8, { src: 'buff', proc: true }); } } });
  add('x_frostaura', '冷気の衣', '🥶', 'rare', 'element', '周囲5mの敵に氷を付与し続ける。この氷は鈍化30%。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 0.8; for (const e of C.inRadius(P.pos, 5)) if (!e.ally) G.Elem.give(e, 'ice', { key: 'x_frostaura', iceSlow: 0.3 }); } } });
  // ---------- elements (element.js): leaving them, and the reactions. A reaction boon is its own factor, apart from 属性熟練 ----------
  add('rx_linger', '残り香', '⌛', 'common', 'attr', '敵に付与した属性の時間+3秒。', { mods: { elAuraT: 3 }, max: 2 });
  add('rx_sigil', '染料', '🖐️', 'uncommon', 'attr', '銃の属性付与の間隔-40%。', { mods: { elIcd: 0.4 } });
  add('rx_permafrost', '永久凍土', '🥶', 'uncommon', 'attr', '凍結時間+1秒。ボスへの鈍化も+1秒。', { mods: { rxFreezeT: 1 } });
  add('rx_chainblast', '誘爆', '🎆', 'uncommon', 'attr', '爆轟の範囲+50%。', { mods: { rxBlastR: 0.5 } });
  add('rx_leakR', '導電', '🔌', 'uncommon', 'attr', '漏電が移る距離+3m・漏電のダメージ+30%。', { mods: { rxLeak: 0.3 } });
  add('rx_crystalPull', '結晶の守り', '💎', 'uncommon', 'attr', '晶壁のオーバーシールド+50%。結晶が自分に引き寄せられる。', { mods: { rxCrystal: 0.5 } });
  add('rx_ward', '属性の守り', '🧿', 'uncommon', 'attr', '自分に付く属性の時間-50%・自分に起きた反応の被ダメージ-30%。', { mods: { elSelfT: 0.5, elSelfRes: 0.3 } });
  add('rx_boilpt', '沸点', '♨️', 'rare', 'attr', '沸騰のダメージボーナス+30%。', { mods: { rx_boil: 0.3 } });
  add('rx_meltpt', '融点', '🌡️', 'rare', 'attr', '熱融のダメージボーナス+30%。', { mods: { rx_thaw: 0.3 } });
  add('rx_brittle', '脆き鎧', '💔', 'rare', 'attr', '脆化した敵の被ダメージ増加+10%。', { mods: { rxBrittle: 0.1 } });
  add('rx_eye', '嵐の目', '🌪️', 'rare', 'attr', '旋風の範囲+4m。旋風で広げた属性の時間+3秒。', { mods: { rxSwirlR: 4, rxSwirlT: 3 } });
  add('rx_fireHeart', '炎の心臓', '❤️‍🔥', 'rare', 'attr', '炎が付いた敵へのダメージ+30%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'fire') c.bonus += 0.3; } } });
  add('rx_iceHeart', '氷の心臓', '❄️', 'rare', 'attr', '氷が付いた敵へのダメージ+30%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'ice') c.bonus += 0.3; } } });
  add('rx_voltHeart', '雷の心臓', '🌩️', 'rare', 'attr', '雷が付いた敵へのダメージ+30%。', { hooks: { preHit(c) { if (G.Elem.auraOf(c.e) === 'volt') c.bonus += 0.3; } } });
  add('rx_echo', '共鳴', '🔔', 'epic', 'attr', '反応が起きると、一番近い敵1体にも同じ反応を起こす。', { flag: true });
  add('rx_master', '触媒', '📜', 'legendary', 'attr', '全ての効果型反応（爆轟・漏電など）のダメージ+40%。沸騰・熱融のダメージボーナス+20%。', { mods: { reactDmg: 0.4, reactMul: 0.2 } });
  add('x_slowtime', '刹那', '⌛', 'epic', 'offense', 'ADS中、時間の流れが25%遅くなる。', { flag: true });
  add('x_curse', '呪詛', '🕯️', 'rare', 'offense', '敵の最大HP-10%。', { mods: { enemyHp: -0.1 }, max: 2 });
  add('x_weaken', '脱力', '🧿', 'uncommon', 'defense', '敵の攻撃力-5%。', { mods: { enemyDmg: -0.05 }, max: 3 });
  add('x_heavyair', '重い空気', '🐌', 'uncommon', 'defense', '敵の移動速度-8%。', { mods: { enemySpeed: -0.08 }, max: 3 });

  // ---------- summons / auras ----------
  // the foes one of these goes for: up to n of them within r of you, the nearest first or (any) drawn at random (C.prey: a rival's decoy draws it)
  const some = (r, n, any, at) => {
    const p = at || P.pos, a = G.enemies.inRadius(p, r).filter((e) => e.alive && !e.ally && !e.burrowed && !e.untargetable && !e.unseen), d = new Map(a.map((e) => [e, any ? Math.random() : e.centerPos().distanceTo(p)]));
    a.sort((x, y) => d.get(x) - d.get(y));
    const out = []; for (let i = 0; i < Math.max(1, Math.min(n, a.length)); i++) { const e = C.prey(p, r, a[i] || null); if (e && !out.includes(e)) out.push(e); }
    return out;
  };
  add('z_blades', '浮かぶ剣', '🌀', 'epic', 'summon', '周囲を2本の霊刃が回転して触れた敵を切り裂く。', { max: 3, flag: true });
  add('z_wolf', '狼の霊', '🐺', 'legendary', 'summon', '霊狼が2秒ごとに近くの敵へ噛みついて大ダメージを与える。噛まれた敵は8秒間被ダメージ+15%。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 2 / n; const e = C.prey(P.pos, 18); if (e) C.spiritBite(e, sc(55)); } } });
  add('z_owl', '使い魔のフクロウ', '🦉', 'epic', 'summon', '3秒ごとに近くの敵へ追尾魔弾を2発放つ。', { max: 2, hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 3 / n; const es = some(30, 2), r = P.yaw || 0; if (es.length) for (const k of [-0.35, 0.35]) C.soulBolt(P.eyePos().add(new THREE.Vector3(Math.cos(r) * k, 0.6, -Math.sin(r) * k)), sc(35), k > 0 && es[1] || es[0]); } } });
  add('z_storm', '雷雲', '🌩️', 'legendary', 'summon', '4秒ごとにランダムな敵3体へ落雷して雷を付与する。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 4 / n; for (const e of some(35, 3, true)) C.lightningStrike(e, sc(80)); } } });
  add('z_orbs', '水晶玉', '🔮', 'epic', 'summon', '3つの宝珠が周囲を回って敵の投射物を相殺する。', { flag: true });
  add('z_mine', '自動地雷', '⚙️', 'rare', 'summon', '8秒ごとに足元へ地雷を設置する。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t > 0) return; s.t = 8 / n; C.dropMine(P.pos.clone(), sc(90)); } } });

  // ---------- extra flavourful ones ----------
  add('o_glasscrit', '会心の一撃', '🔪', 'epic', 'offense', '会心ダメージ+60%・会心率+5%。', { mods: { critMul: 0.6, critChance: 0.05 } });
  add('o_ricochetwall', '壁跳ね', '🧱', 'rare', 'offense', '壁に当たった弾が30%で近くの敵へ跳ね返る。火炎放射器には無効。', { flag: true });
  add('o_vengeance', '報復', '😤', 'uncommon', 'offense', '被弾後4秒間、与ダメージ+30%。', { hooks: { onDamaged() { C.temp('o_vengeance', 4, { dmg: 0.3 }, '😤'); } } });
  add('o_opening', '号砲', '📯', 'uncommon', 'offense', 'エリア開始から10秒間、与ダメージ+50%・連射速度+25%。', { hooks: { onAreaStart() { C.temp('o_opening', 10, { dmg: 0.5, fireRate: 0.25 }, '📯'); } } });
  add('o_closer', '幕引き', '🎬', 'rare', 'offense', '残り敵が3体以下になると与ダメージ+40%。', { hooks: { preHit(c) { if (G.enemies.aliveCount() <= 3) c.bonus += 0.4; } } });
  add('o_meleeshock', '雷拳', '🤜', 'uncommon', 'offense', '近接攻撃の命中時、近くの敵3体へ雷撃が連鎖する（ダメージ50%）。', { hooks: { onHit(c) { if (c.src === 'melee') C.chain(c.e, 3, c.dmg * 0.5, 8, { src: 'buff', proc: true }); } } });
  add('o_meleecd', '格闘術', '🥋', 'uncommon', 'melee', '近接攻撃の間隔-15%・近接ダメージ+15%。', { mods: { meleeDmg: 0.15, meleeCd: 0.15 } });
  add('o_grenadecd', '投擲の名手', '🎯', 'uncommon', 'offense', '投擲物の飛距離+35%・投擲物ダメージ+20%。', { mods: { grenadeDmg: 0.2, throwPow: 0.35 } });
  add('o_magnetism', '金の磁石', '🧲', 'common', 'economy', 'コインの取得範囲+4m・コイン獲得量+5%。', { mods: { pickupRange: 4, coinMul: 0.05 } });
  add('o_shieldpierce', '盾貫き', '🗡️', 'rare', 'offense', 'シールドを持つ敵にもダメージの60%が本体へ貫通する。', { flag: true });
  add('o_cripple', '足止め', '🦵', 'uncommon', 'offense', '脚への命中で敵を4秒間30%鈍化。', { hooks: { onHit(c) { if (c.part === 'body' && c.lowHit && !c.proc) C.status(c.e, 'slow', 1); } } });
  add('o_executioner', '断頭台', '🪓', 'legendary', 'offense', 'ヘッドショット倍率+60%。ヘッドショットで撃破時、スキルのクールタイム-2秒。', { mods: { headMul: 0.6 }, hooks: { onKill(c) { if (c.head) C.cdReduce(2); } } });
  add('o_ammohoard', '弾薬庫', '🗃️', 'uncommon', 'offense', '装弾数+30%。20%で弾を消費しない。', { mods: { magSize: 0.3, ammoSave: 0.2 } });
  add('o_frenzyshot', '連射狂', '🔥', 'rare', 'offense', '撃ち続けると連射速度が徐々に上昇（最大+40%）。', { hooks: { tick(dt, n, s) { if (G.game.time - P.lastShotT < 0.3) s.v = Math.min(0.4, (s.v || 0) + dt * 0.15); else s.v = Math.max(0, (s.v || 0) - dt * 0.5); P.dynFireRate = s.v; } } });
  add('o_sharp', '鋭敏', '👃', 'common', 'offense', '敵のHPバーが遠くからでも見える。精鋭・強敵・ボスへのダメージ+10%。', { mods: { eliteDmg: 0.1 }, flag: true });
  add('o_thunderjump', '雷踏み', '⛈️', 'rare', 'mobility', '空中でジャンプするたびに、周囲5mの敵に雷撃。', { need: 'm_dj', hooks: { onJump(c) { if (c.air) for (const e of C.inRadius(P.pos, 5)) C.damageEnemy(e, sc(30), { src: 'buff', proc: true, el: 'volt' }); } } });
  add('o_grapplebomb', '爆裂フック', '💣', 'rare', 'mobility', 'グラップルの着弾点で半径5mの爆発が起きる。', { hooks: { onGrapple(c) { C.explode(c.point, 5, sc(120), { src: 'buff', proc: true }); } } });

  // ---------- sturdier defence (plain, always-on survivability) ----------
  add('d_vital', '頑健', '🏋️', 'common', 'defense', '最大HP+12。', { mods: { maxHp: 12 }, max: 5 });
  add('d_bonecage', '骨の籠手', '🦴', 'common', 'defense', '最大HP+10・被ダメージ-3%。', { mods: { maxHp: 10, armor: 0.03 }, max: 3 });
  add('d_healboost', '治癒の才', '🩹', 'common', 'defense', '回復力+10%・薬瓶を飲む時間-15%。', { mods: { healMul: 0.1, flaskTime: -0.15 }, max: 3 });
  // quicker hands with what is carried (the stat useFast is read by G.ItemAnim.useMul; stacks add up, a throw is not touched)
  add('d_deft', '手際', '🧤', 'common', 'defense', '薬瓶と消耗品の使用時間-15%。', { mods: { useFast: 0.15 }, max: 3 });
  add('d_fieldcraft', '衛生兵', '🎒', 'rare', 'defense', '薬瓶と消耗品の使用時間-40%。', { mods: { useFast: 0.4 } });
  add('d_plate', '板金鎧', '🛡️', 'uncommon', 'defense', '被ダメージ-5%。', { mods: { armor: 0.05 }, max: 3 });
  add('d_bloodpact', '溢れる生命', '🫀', 'uncommon', 'defense', '最大HP+15%。', { mods: { maxHpPct: 0.15 }, max: 2 });
  add('d_light', '身軽', '🍃', 'uncommon', 'defense', 'スプリント中とスライディング中、被ダメージ-10%。', { hooks: { preDamaged(c) { if (P.sprinting || P.sliding) c.red += 0.1; } } });
  add('d_ward', '守りの護符', '🧿', 'uncommon', 'defense', 'エリア開始時と各波の開始時にオーバーシールド+35（最大35）。', { hooks: { onAreaStart() { C.overshield(35, 35); }, onWave() { C.overshield(35, 35); } } });
  add('d_resolve', '打たれ強さ', '🪨', 'uncommon', 'defense', '被弾するたびに5秒間、被ダメージ-4%（最大5層）。', { hooks: { onDamaged(c, n, s) { s.v = Math.min(5, (s.v || 0) + 1); s.t = 5; }, preDamaged(c, n, s) { c.red += (s.v || 0) * 0.04; }, tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.v = 0; } } }, counter: (s) => (s.v || 0) + '層' });
  add('d_eliteguard', '決闘者の鎧', '🎖️', 'uncommon', 'defense', '精鋭・強敵からの被ダメージ-15%。', { hooks: { preDamaged(c) { if (c.attacker && (c.attacker.elite || c.attacker.champion)) c.red += 0.15; } } });
  add('d_stoneskin', '石肌', '🗿', 'rare', 'defense', '最大HPの20%を超える一撃の被ダメージ-25%。', { hooks: { preDamaged(c) { if (c.amount > P.stats.maxHp * 0.2) c.red += 0.25; } } });
  add('d_bulwark', '防御姿勢', '🏯', 'rare', 'defense', '静止中かしゃがみ中、被ダメージ-18%。', { hooks: { preDamaged(c) { if ((P.speedH || 0) < 1 || P.crouching) c.red += 0.18; } } });
  add('d_lifeline', '命綱', '🪢', 'rare', 'defense', 'HPが30%を下回ると即座に最大HPの11%を回復（40秒に1回）。', { hpGuide: (s) => [{ kind: 'mark', at: 0.3, side: 'below', ready: G.game.time - (s.last ?? -99) > 40 }], hooks: { onDamaged(c, n, s) { if (P.hp > 0 && P.hp < P.stats.maxHp * 0.3 && G.game.time - (s.last ?? -99) > 40) { s.last = G.game.time; C.heal(P.stats.maxHp * 0.11); G.ui.toast('🪢 命綱が繋いだ！', 'good'); } } } });
  add('d_emergency', '緊急障壁', '🚨', 'rare', 'defense', '最大HPの25%以上の被弾を受けると、オーバーシールド+40（最大40・15秒に1回）。', { hooks: { onDamaged(c, n, s) { if (c.amount >= P.stats.maxHp * 0.25 && G.game.time - (s.last ?? -99) > 15) { s.last = G.game.time; C.overshield(40, 40); } } } });
  add('d_bossguard', '守護者の外套', '🧥', 'rare', 'defense', '強敵・ボスからの被ダメージ-15%。', { hooks: { preDamaged(c) { if (c.attacker && c.attacker.boss) c.red += 0.15; } } });
  add('d_aegis', 'イージス', '🔰', 'epic', 'defense', '20秒ごとに次に受ける攻撃を1回完全に防ぐ。', { hooks: { tick(dt, n, s) { if (!s.ready) { s.t = (s.t ?? 0) + dt; if (s.t >= 20) { s.ready = true; s.t = 0; G.sfx.ui('select'); } } }, preDamaged(c, n, s) { if (s.ready && isBlow(c)) c.stop = () => { s.ready = false; G.ui.toastSmall('🔰 イージスが防いだ'); G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1.4, 0x80c8ff, 0.3); G.sfx.shieldBreak && G.sfx.shieldBreak(P.chestPos()); }; } }, counter: (s) => (s.ready ? '準備完了' : Math.ceil(20 - (s.t || 0)) + '秒') });
  add('d_titan', '巨人の心臓', '💓', 'epic', 'defense', '最大HP+50・被ダメージ-4%。', { mods: { maxHp: 50, armor: 0.04 } });
  add('d_grit', '踏みとどまり', '💢', 'rare', 'defense', 'HP60%以上の時に致死ダメージを受けても、HP1で耐える（45秒に1回）。', { flag: true,
    hpGuide: (s, n, P) => (P.has('d_undying') ? null : [{ kind: 'mark', at: 0.6, side: 'above', ready: G.game.time - (P.lastGuardT ?? -99) > 45 }]) }); // (不死身 takes its place when both are held: combat.js)
  add('d_undying', '不死身', '♾️', 'legendary', 'defense', '最大HP+40。HP50%以上の時に致死ダメージを受けても、HP1で耐える（30秒に1回）。', { mods: { maxHp: 40 }, flag: true,
    hpGuide: (s, n, P) => [{ kind: 'mark', at: 0.5, side: 'above', ready: G.game.time - (P.lastGuardT ?? -99) > 30 }] });

  // ---------- melee (slot 3) ----------
  const isM = (c) => c.src === 'melee' && !c.proc;
  // what the next swing has: taken by the first blow of one (take: whether there is any, spent by it), and every other blow of that same swing
  // has it too (c.tok, the swing's mark: melee.js); the swing after it none
  const ofSwing = (c, k, take) => { const tk = c.tok; if (tk && tk[k]) return true; if (!take()) return false; if (tk) tk[k] = true; return true; };
  add('k_whet', '研ぎ師', '🪨', 'common', 'melee', '近接ダメージ+25%。', { mods: { meleeDmg: 0.25 }, max: 4 });
  add('k_haste', '太刀筋', '🌬️', 'uncommon', 'melee', '近接攻撃の間隔-18%。', { mods: { meleeCd: 0.18 }, max: 2 });
  add('k_reach', '長き腕', '🦾', 'uncommon', 'melee', '近接攻撃のリーチ+0.7m。', { mods: { meleeRange: 0.7 }, max: 2 });
  add('k_light', '軽い足取り', '🪶', 'common', 'melee', '近接武器を持っている間、移動速度+8%。', { mods: { meleeMove: 0.08 }, max: 2 });
  add('k_backstab', '背刺し', '🗡️', 'rare', 'melee', '背後からの近接攻撃は与ダメージ+100%かつ必ず会心。', { hooks: { preHit(c) { if (isM(c) && c.backstab) { c.bonus += 1.0; c.forceCrit = true; } } } });
  add('k_killrush', '殺陣', '🏃', 'uncommon', 'melee', '近接で倒すと3秒間、移動速度+25%・近接ダメージ+20%。', { hooks: { onKill(c) { if (c.src === 'melee') C.temp('k_killrush', 3, { moveSpeed: 0.25, meleeDmg: 0.2 }, '🏃'); } } });
  add('k_armorpierce', '鎧通し', '🔩', 'uncommon', 'melee', '近接攻撃のシールドへのダメージ+120%。', { hooks: { preHit(c) { if (isM(c)) c.shieldBonus += 1.2; } } });
  add('k_parry', '見切り', '🤺', 'epic', 'melee', '重撃をためている間と当てた後1秒間、被ダメージ-40%。ためている間に被弾すると、その重撃のダメージ+80%。', { hooks: { onHit(c, n, s) { if (isM(c) && c.heavy) s.until = G.game.time + 1; }, preDamaged(c, n, s) { if (G.weapons.ms.ph !== 'hwind' && G.game.time < (s.until || 0)) c.red += 0.4; if (P.meleeMode && G.weapons.ms.ph === 'hwind') { c.red += 0.4; G.weapons.ms.parried = true; } }, preHit(c) { if (isM(c) && c.heavy && G.weapons.ms.ph === 'hrec' && G.weapons.ms.parried) c.bonus += 0.8; } } });
  add('k_cleave', '大薙ぎ', '🌀', 'rare', 'melee', '重撃が全方位を薙ぎ払う（範囲+0.8m）。', { flag: true });
  add('k_wave', '剣圧', '〰️', 'epic', 'melee', '近接の通常攻撃が7m先まで届く斬撃波を放つ（与ダメージ45%・貫通）。', { flag: true });
  add('k_execute', '介錯', '⚰️', 'rare', 'melee', 'HP30%以下の敵への近接ダメージ+70%。', { hooks: { preHit(c) { if (isM(c) && c.e.hp < c.e.maxHp * 0.3) c.bonus += 0.7; } } });
  add('k_momentum', '突進の勢い', '💨', 'uncommon', 'melee', '移動速度に応じて近接ダメージが最大+45%。スライディング中は常に最大。', { hooks: { preHit(c) { if (isM(c)) c.bonus += P.sliding ? 0.45 : Math.min(0.45, (P.speedH || 0) / 12 * 0.45); } } });
  add('k_air', '空中斬り', '🦅', 'rare', 'melee', '空中での近接ダメージ+50%。空中で当てると少し浮き上がる。', { hooks: { preHit(c) { if (isM(c) && !P.grounded) c.bonus += 0.5; }, onHit(c) { if (isM(c) && !P.grounded && P.vel.y < 4) P.vel.y = 4; } } });
  add('k_fury', '闘志', '🔥', 'rare', 'melee', '近接を当てるたびに近接ダメージ+5%（最大10層）。3秒当てないと消える。', { hooks: { onHit(c, n, s) { if (isM(c)) { s.v = Math.min(10, (s.v || 0) + 1); s.t = 3; } }, preHit(c, n, s) { if (isM(c)) c.bonus += (s.v || 0) * 0.05; }, tick(dt, n, s) { if (s.t > 0) { s.t -= dt; if (s.t <= 0) s.v = 0; } } }, counter: (s) => (s.v || 0) + '層' });
  add('k_guard', '構え', '🛡️', 'uncommon', 'melee', '近接武器を持っている間、被ダメージ-10%。', { hooks: { preDamaged(c) { if (P.meleeMode) c.red += 0.1; } } });
  add('k_quickdraw', '抜刀術', '⚡', 'uncommon', 'melee', '近接武器に持ち替えて2秒以内の最初の一撃が与ダメージ+100%。近接武器への持ち替え時間-40%。', { flag: true, hooks: { preHit(c) { if (isM(c) && ofSwing(c, 'draw', () => { const W = G.weapons, ok = !W.quickUsed && G.game.time - (W.meleeDrawT || -9) < 2; if (ok) W.quickUsed = true; return ok; })) c.bonus += 1.0; } } });
  add('k_laceration', '毒刃', '🩹', 'common', 'melee', '近接攻撃が50%で毒を付与する。', { hooks: { onHit(c) { if (isM(c) && Math.random() < 0.5) C.status(c.e, 'poison', 1); } } });
  add('k_quake', '地鳴り', '🌋', 'epic', 'melee', '重撃が必ず周囲3.5mに衝撃波（与ダメージ45%・スタン）を起こす。', { flag: true });
  add('k_vigor', '闘気', '💪', 'uncommon', 'melee', '近接で倒すとHPを2回復。', { hooks: { onKill(c, n) { if (c.src === 'melee') C.heal(2 * n); } }, max: 2 });
  add('k_throw', '投げ短剣', '🔪', 'rare', 'melee', '近接の通常攻撃3回ごとに狙った先へ短剣を投げる。短剣は貫通して手持ちの近接武器の属性を持つ。', { flag: true });
  add('k_master', '剣聖', '⚔️', 'mythic', 'melee', '近接ダメージ+60%・近接攻撃の間隔-20%・重撃の隙-40%。', { mods: { meleeDmg: 0.6, meleeCd: 0.2, meleeRecover: 0.4 } });

  // ---------- relics: expensive passive artefacts sold in shops (max 3) ----------
  const relic = (id, name, icon, price, desc, def) => add(id, name, icon, (def && def.rarity) || 'legendary', 'relic', desc, Object.assign({ relic: true, price }, def));
  relic('r_hourglass', '砂時計', '⌛', 6000, 'グラップル中と解除後3秒間、周囲の時間が40%遅くなる。', { rarity: 'mythic', hooks: { tick() { const g = P.grapple; if (g && (g.state === 'attached' || g.state === 'reelEnemy' || G.game.time - (g.endT || -10) < 3)) { G.game.slowTime(0.4, 0.12); } } } });
  relic('r_thunder', '雷の欠片', '🌩️', 5000, 'パイルドライバー着地時、周囲18mの敵6体に落雷（パイルドライバーのダメージの60%）。', { hooks: { onPile(c) { const es = G.enemies.inRadius(c.pos, 18).filter((e) => !e.ally).slice(0, 6); for (const e of es) { const p = e.centerPos(); G.fx.lightning(p.clone().add(new THREE.Vector3(0, 14, 0)), p, 0xd0e0ff); C.damageEnemy(e, c.dmg * 0.6, { src: 'skill', proc: true, el: 'volt', pos: p }); } if (es.length) G.sfx.zap(c.pos); } } });
  relic('r_crown', '亡者の王冠', '👑', 4500, '撃破時、HPを1%回復・スキルのクールタイム-1.5秒。', { hooks: { onKill() { C.heal(P.stats.maxHp * 0.01, true); C.cdReduce(1.5); } } });
  relic('r_mirror', '鏡の盾', '🪞', 4000, '被ダメージ-6%。本来受けるダメージの200%をボスと強敵以外の攻撃者へ返す。', { mods: { armor: 0.06 }, hooks: { onDamaged(c) { if (c.attacker && c.attacker.alive && !c.attacker.boss) C.damageEnemy(c.attacker, c.raw * 2, { src: 'buff', proc: true }); } } });
  relic('r_chalice', '血の杯', '🍷', 4500, 'HP50%以下の間、与ダメージ+40%。', { hpGuide: () => [{ kind: 'mark', at: 0.5, side: 'below' }], hooks: { preHit(c) { if (P.hp < P.stats.maxHp * 0.5) c.bonus += 0.4; } } });
  relic('r_compass', '狂った羅針盤', '🧭', 3500, '与ダメージ+15%。異変の起きているエリアではさらに+20%。異変エリアのクリア時にコイン+（300＋エリア×25）。', { hooks: { preHit(c) { c.bonus += 0.15; if (G.Depth.cur && G.Depth.cur.list.length) c.bonus += 0.2; }, onAreaClear() { if (G.Depth.cur && G.Depth.cur.list.length) C.coins(300 + G.game.area * 25, null, '羅針盤'); } } });
  relic('r_gravity', '鉛の玉', '🕳️', 5500, 'パイルドライバーの着弾後3秒間、半径14mの敵を着弾点へ引き寄せ続ける。ダメージ+50%。', { mods: { pileVacuum: 2, pileDmg: 0.5 } });
  relic('r_engine', '永久機関', '⚙️', 6500, 'スキルのクールタイム-30%・グラップルのクールタイム-50%。', { rarity: 'mythic', mods: { cdr: 0.3, grappleCd: 0.5 } });

  // ---------- hoarding: boons that reward keeping coins ----------
  const coins = () => G.game.run.coins;
  add('e_greed', '金の王冠', '💰', 'rare', 'economy', '所持コイン400枚ごとに与ダメージ+2%（最大+60%）。', { hooks: { preHit(c) { c.bonus += Math.min(0.6, coins() / 400 * 0.02); } } });
  add('e_coinshield', '金貨の盾', '🪙', 'rare', 'economy', '被弾時、ダメージの30%をコインで肩代わりする（1ダメージにつき4枚）。', { hooks: { preDamaged(c) { if (c.fixed) return; const pay = Math.ceil(c.amount * 0.3 * 4); if (coins() >= pay && c.amount > 0) { c.pay = pay; c.red += 0.3; } } } });
  add('e_vaultkeeper', '金庫番', '🗝️', 'uncommon', 'economy', 'エリアクリア時、所持コイン5,000枚ごとに上等な宝箱が1つ現れる（最大3つ）。', { hooks: { onAreaClear() { const k = Math.min(3, Math.floor(coins() / 5000)); for (let i = 0; i < k; i++) setTimeout(() => G.game.spawnChestNear(1), 400 + i * 300); } } });
  add('e_midas', '成金', '💸', 'uncommon', 'economy', '会心時にコイン10枚を消費して追加でダメージの60%を与える。', { hooks: { onHit(c) { if (c.crit && !c.proc && c.e.hp > 0 && coins() >= 10) { G.game.run.coins -= 10; C.damageEnemy(c.e, c.dmg * 0.6, { src: 'buff', proc: true, noMarker: true }); } } } });
  add('e_miser', '命の値段', '🧳', 'epic', 'economy', '戦闘不能時に所持コインが5,000枚以上あれば、半分を支払ってHP全回復で復活する（エリアごとに1回）。', { flag: true });
  // (kept as something for a time, which a run taken up again has lost: put on again before your health is, as it is held to its top)
  const goldWeigh = (s) => { const b = Math.min(200, Math.floor(coins() / 150)); if (b !== s.b || !P.temps.has('e_goldweight')) { s.b = b; C.temp('e_goldweight', 99999, { maxHp: b, moveSpeed: -Math.min(0.15, b / 1330) }, '🏋️'); } };
  add('e_goldweight', '金塊', '🏋️', 'rare', 'economy', '所持コイン150枚ごとに最大HP+1（最大+200）。所持コインが多いほど移動速度が下がる（最大-15%）。', { hooks: { tick(dt, n, s) { s.t = (s.t || 0) - dt; if (s.t <= 0) { s.t = 0.5; goldWeigh(s); } }, onRestore(c, n, s) { goldWeigh(s); } } });

  // ---------- pile driver upgrades (innate ability that grows with you) ----------
  const PT = [['I', 'common'], ['II', 'uncommon'], ['III', 'rare']];
  [0.3, 0.5, 0.8].forEach((v, i) => add('p_dmg' + (i + 1), '大杭 ' + PT[i][0], '🔨', PT[i][1], 'pile', `パイルドライバーのダメージ+${Math.round(v * 100)}%。`, { mods: { pileDmg: v }, max: 4 }));
  [0.2, 0.3, 0.45].forEach((v, i) => add('p_rad' + (i + 1), '衝撃波拡大 ' + PT[i][0], '🌊', PT[i][1], 'pile', `パイルドライバーの範囲+${Math.round(v * 100)}%。`, { mods: { pileRadius: v }, max: 4 }));
  [0.15, 0.25].forEach((v, i) => add('p_cd' + (i + 1), '連打 ' + PT[i][0], '⏳', PT[i + 1][1], 'pile', `パイルドライバーのクールタイム-${Math.round(v * 100)}%。`, { mods: { pileCd: v }, max: 3 }));
  add('p_fast', '早打ち', '⚡', 'uncommon', 'pile', 'パイルドライバーの撃破1体につきクールタイム-1秒（最大-4秒）。', { mods: { pileQuick: 1 }, hooks: { onKill(c) { if (!(c.info && c.info.pile) || P.pileQuickN >= 4) return; P.pileQuickN = (P.pileQuickN || 0) + 1; P.pileCd = Math.max(0, (P.pileCd || 0) - 1); } } });
  add('p_fire', '焼けた杭', '🔥', 'rare', 'pile', '着弾点に5秒間燃える炎の亀裂を残す。', { mods: { pileFire: 1 } });
  add('p_shock', '帯電した杭', '⚡', 'rare', 'pile', '着弾時、範囲外の敵4体へ雷撃が連鎖する。', { mods: { pileShock: 1 } });
  add('p_frost', '凍った杭', '❄️', 'rare', 'pile', '着弾範囲に氷を付与する。', { mods: { pileFrost: 1 } });
  add('p_stun', '大地割り', '💫', 'uncommon', 'pile', '着弾範囲の敵を1.5秒スタンさせる。', { mods: { pileStun: 1 } });
  add('p_vacuum', '吸い込み', '🌀', 'epic', 'pile', '着弾後2秒間、半径10mの敵を着弾点へ引き寄せ続ける。', { mods: { pileVacuum: 1 } });
  add('p_bounce', '跳ね返り', '🦘', 'epic', 'pile', '着弾後に大きく跳ね上がり、クールタイムなしでもう一度パイルドライバーを放てる。', { mods: { pileBounce: 1 } });
  add('p_shield', '着地の盾', '🛡️', 'uncommon', 'pile', '着弾時にオーバーシールド+30（最大90）。', { mods: { pileShield: 1 }, max: 2 });
  add('p_heal', '血の杭', '💚', 'uncommon', 'pile', '着弾で命中した敵1体につきHPを1回復。', { mods: { pileHeal: 1 }, max: 2 });
  add('p_height', '高飛び込み', '🏔️', 'rare', 'pile', '落下の高さによるダメージボーナス+100%。低い位置からでもボーナス+80%を保証。', { mods: { pileHeight: 1 } });
  add('p_shatter', '盾割りの杭', '💠', 'rare', 'pile', 'パイルドライバーのシールドへのダメージ+200%（通常+100%）。シールドを割った敵を2秒スタン。', { mods: { pileShieldMul: 1 }, hooks: { onShieldBreak(c) { if (c.info && c.info.pile) C.stun(c.e, 2); } } });
  add('p_meteor', '隕石衝突', '☄️', 'legendary', 'pile', '着弾時に追加で大爆発（範囲+50%）。パイルドライバーのダメージ+50%。', { mods: { pileMeteor: 1, pileDmg: 0.5 } });

  // ---------- curses (negative effects from events; never offered as boons) ----------
  const curse = (id, name, icon, desc, def) => add(id, name, icon, 'cursed', 'curse', desc, Object.assign({ curse: true }, def));
  curse('c_frail', '脆き骨', '🦴', '最大HP-15%。', { mods: { maxHpPct: -0.15 }, max: 3 });
  curse('c_sluggish', '鈍重', '🐌', '移動速度-10%。', { mods: { moveSpeed: -0.1 }, max: 3 });
  curse('c_rust', '錆びたマガジン', '🧱', '装弾数-20%。', { mods: { magSize: -0.2 }, max: 3 });
  curse('c_unlucky', '不運', '🐈‍⬛', '高レアリティが出にくくなる。', { mods: { luck: -0.5 }, max: 3 });
  curse('c_hunted', '狩られる者', '🩸', '敵の攻撃力+15%。', { mods: { enemyDmg: 0.15 }, max: 3 });
  curse('c_shaky', '震える手', '🤲', '弾の拡散+30%。', { mods: { spread: 0.3 }, max: 3 });
  curse('c_thirst', '渇き', '🏜️', '回復力-35%。', { mods: { healMul: -0.35 }, max: 2 });
  curse('c_waste', '浪費', '🕳️', 'コイン獲得量-25%。', { mods: { coinMul: -0.25 }, max: 3 });
  curse('c_horde', '招かれざる客', '👥', '戦闘エリアの敵の数+25%。', { mods: { extraEnemies: 0.25 }, max: 3 });
  curse('c_clumsy', '不器用', '🫳', 'リロード速度-25%。', { mods: { reloadSpeed: -0.25 }, max: 3 });
  curse('c_brittle', '脆い鎧', '🥚', '被ダメージ+10%。', { mods: { armor: -0.1 }, max: 3 });
  curse('c_debt', '出血', '💉', 'HPが40%以上の間、毎秒HPを1失う。', { hpGuide: () => [{ kind: 'mark', at: 0.4, side: 'above', tone: 'curse' }], hooks: { tick(dt) { if (P.hp > P.stats.maxHp * 0.4) P.hp -= dt; } } });
  curse('c_dull', '鈍い魔力', '🌫️', 'スキルのクールタイム+20%。', { mods: { cdr: -0.2 }, max: 3 });
  curse('c_tax', '重税', '💸', 'ショップの価格+20%。', { mods: { shopDiscount: -0.2 }, max: 3 });
  curse('c_heavy', '重い鎖', '⛓️', 'グラップルのクールタイム+40%。', { mods: { grappleCd: -0.4 }, max: 2 });

  // ---------- 技 augments: skills and ultimates get as many ways to grow as the pile driver ----------
  // (the pile driver is a skill too: skill damage, skill CD and the on-hit augments below apply to it)
  [0.1, 0.16, 0.24].forEach((v, i) => add('sa_dmg' + (i + 1), 'スキル強化 ' + PT[i][0], '🔮', PT[i][1], 'skill', `スキルダメージ+${Math.round(v * 100)}%。`, { mods: { skillDmg: v }, max: 4 }));
  [0.06, 0.1].forEach((v, i) => add('sa_cd' + (i + 1), '高速詠唱 ' + PT[i][0], '⏳', PT[i + 1][1], 'skill', `スキルのクールタイム-${Math.round(v * 100)}%。`, { mods: { skillCd: v }, max: 2 }));
  add('sa_area', 'スキル拡張', '⭕', 'uncommon', 'skill', '全スキルの範囲・射程+12%。', { mods: { skillRad: 0.12 }, max: 2 });
  add('sa_dur', '持続詠唱', '⌛', 'uncommon', 'skill', '全スキルの効果時間+15%。', { mods: { skillDur: 0.15 }, max: 2 });
  add('sa_charge', '予備充電', '🔋', 'rare', 'skill', 'チャージ式スキルのチャージ数+1。', { mods: { skillCharges: 1 }, max: 2 });
  // 二の矢 / 溜め込み (2026-12-20, in place of 炎の術・氷の術): a cast that meets the terms marks that skill, and its hits for the next 10 s
  // land harder (s.bid / s.bt; s.now counts the run's seconds). Not the ultimates, not the pile driver
  const skTerm = (id, name, icon, d, ok) => add(id, name, icon, 'rare', 'skill', d, { max: 2, hooks: {
    tick(dt, n, s) { s.now = (s.now || 0) + dt; },
    onSkill(c, n, s) {
      if (c.ult || !c.skill || !c.skill.id || c.skill.id === 'pile') return;
      const id = c.skill.id, now = s.now || 0;
      if (ok(s, id, now)) { s.bid = id; s.bt = now + 10; } else if (s.bid === id) s.bid = null;
      s.last = id; s.lastT = now;
    },
    preHit(c, n, s) { if (c.sk && !c.ult && c.sk === s.bid && (s.now || 0) < s.bt) c.bonus += 0.4 * n; } } });
  skTerm('sa_second', '二の矢', '🏹', 'スキルを使って3秒以内に別のスキルを使うと、そのダメージ+40%。', (s, id, now) => s.last && s.last !== id && now - s.lastT <= 3);
  skTerm('sa_store', '溜め込み', '⏳', 'スキルを8秒使わずにいると、次のスキルのダメージ+40%。', (s, id, now) => s.lastT == null || now - s.lastT >= 8);
  add('sa_shock', '雷の術', '⚡', 'rare', 'skill', 'スキル・アルティメットの命中時、15%で近くの2体へ雷撃が連鎖する。', { mods: { techShock: 0.6 }, max: 2 });
  add('sa_stun', '衝撃の術', '💫', 'uncommon', 'skill', 'スキル・アルティメットの命中時、15%で0.6秒スタン。ボスには無効。', { mods: { techStun: 1 } });
  add('sa_shield', '術の盾', '🛡️', 'uncommon', 'skill', 'スキル使用時、6秒間持続するオーバーシールド+12（最大120）。', { mods: { techShield: 0.6 }, max: 2 });
  // ---- the skills and ultimates held to gather (skillcast.js: SC.steps, SC.full, SC.move, SC.worth, SC.early, A.consume ask for these by
  // name). Each is offered only while you have one it does something for (need): f(id, its entry of SC.T, is it an ultimate)
  const casts = (f) => () => !!(G.SkillCast && P.skills.some((s) => s && f(s.id, G.SkillCast.T[s.id] || {}, !!s.def.ult))), heldFor = (f) => casts((id, T, ult) => T.k === 'charge' && (!f || f(id, T, ult)));
  add('sc_quick', '手早い仕込み', '🧰', 'uncommon', 'skill', '長押しでためるスキル・アルティメットのため時間-20%。', { max: 2, flag: true, need: heldFor() });
  add('sc_brace', '身構え', '✊', 'uncommon', 'skill', 'スキル・アルティメットを長押しでためている間と発動場所を狙っている間、被ダメージ-50%。', { need: heldFor(), hooks: { preDamaged(c) { if (G.SkillCast.active()) c.red += 0.5; } } });
  add('sc_long', '長い息', '📣', 'rare', 'skill', '最大までためたスキル・アルティメットが自動で発動するまでの時間+2秒。最大までためている間、被ダメージ-30%。', { flag: true, hooks: { preDamaged(c) { if (G.SkillCast.atTop()) c.red += 0.3; } }, need: heldFor((id, T) => !T.track) });
  add('sc_snap', '抜き打ち', '🎌', 'rare', 'skill', '長押しでためるスキルをためずに使うと、そのスキルのクールタイム-25%。', { flag: true, need: heldFor((id, T, ult) => !ult) });
  add('sc_early', '早上がり', '🚪', 'rare', 'ult', '効果中のアルティメットをもう一度押して終わらせると、残り時間1秒につきクールタイム-5秒。', { flag: true, need: casts((id, T) => T.k === 'finish') });
  add('sc_light', 'すり足', '🥾', 'epic', 'skill', 'スキル・アルティメットを長押しでためている間の移動速度が60%から90%になる。スライディングもできる。', { flag: true, need: heldFor((id, T) => !T.still) });
  add('sc_draw', '引き絞り', '🎣', 'epic', 'skill', 'スキルを最大までためて放つと、そのスキルのダメージ+25%。', { flag: true, need: heldFor((id, T, ult) => !ult && !T.kills) });
  add('sc_fourth', 'もう一息', '✴️', 'legendary', 'skill', '長押しでためるスキルに4段目が加わる。最大からさらに1秒ためると、ダメージ+120%・範囲+40%。', { flag: true, need: heldFor((id) => G.SkillCast.canFour(id)) });
  [0.12, 0.2, 0.3].forEach((v, i) => add('ua_dmg' + (i + 1), '大技 ' + PT[i][0], '🌟', PT[i][1], 'ult', `アルティメットのダメージ+${Math.round(v * 100)}%。`, { mods: { ultDmg: v }, max: 3 }));
  [0.06, 0.1].forEach((v, i) => add('ua_cd' + (i + 1), '早起き ' + PT[i][0], '⏳', PT[i + 1][1], 'ult', `アルティメットのクールタイム-${Math.round(v * 100)}%。`, { mods: { ultCd: v }, max: 2 }));
  add('ua_dur', '延長戦', '⌛', 'rare', 'ult', 'アルティメットの効果時間+15%。', { mods: { ultDur: 0.15 }, max: 2 });
  add('ua_charge', '魂の充電', '💠', 'rare', 'ult', '撃破時、アルティメットのクールタイム-1秒。', { max: 3, hooks: { onKill(c, n) { C.ultReduce(1 * n); } } });
  add('ua_heal', '回復の光', '💚', 'uncommon', 'ult', 'アルティメット使用時、最大HPの12%を回復。', { mods: { ultHeal: 0.12 }, max: 2 });
  add('ua_shield', '光の輪', '🛡️', 'uncommon', 'ult', 'アルティメット使用時、10秒間持続するオーバーシールド+40。', { mods: { ultShield: 0.5 }, max: 2 });
  add('ua_over', '覚醒', '⚡', 'rare', 'ult', 'アルティメット使用後20秒間、与ダメージ+30%・連射速度+20%。', { mods: { ultOver: 1 } });
  add('ua_echo', 'アンコール', '🔁', 'epic', 'ult', 'アルティメット使用時、20%でクールタイム-50%。', { mods: { ultEcho: 1 } });
  add('ua_tech', '総力戦', '🔗', 'legendary', 'ult', 'アルティメット使用時、全スキルのクールタイムをリセット。', { mods: { ultTech: 1 } });
  add('ua_quick', '先手必勝', '🏁', 'uncommon', 'ult', 'エリア開始時、アルティメットのクールタイム-30秒。', { max: 2, hooks: { onAreaStart(c, n) { C.ultReduce(30 * n); } } });
  // ---------- 2026-11: ミシック and the melee additions ----------
  const now = () => G.game.time;
  // ミシック (8)
  add('o_myth', '神殺し', '🗡️', 'mythic', 'offense', '精鋭・強敵・ボスへのダメージ+50%。強敵・ボスの部位破壊ごとにさらに+5%（最大+30%・エリアごとにリセット）。', { hooks: {
    tick(dt, n, s) { const b = G.bosses.active; if (s.area !== G.game.area) { s.area = G.game.area; s.k = 0; s.alive = -1; } if (!b || !b.parts) return; let a = 0; for (const q of G.bosses.all()) a += q.parts.filter((p) => p.alive).length; if (s.alive >= 0 && a < s.alive) s.k = Math.min(6, (s.k || 0) + (s.alive - a)); s.alive = a; },
    preHit(c, n, s) { if (c.e && (c.e.boss || c.e.elite)) c.bonus += 0.5 + 0.05 * (s.k || 0); } } });
  add('h_myth', '追尾弾', '🧭', 'mythic', 'offense', '外れた弾が0.4秒後に20m以内の一番近い敵へ向きを変えて飛ぶ（ダメージ70%）。火炎放射器には無効。', { flag: true });
  add('d_myth', '鏡の鎧', '🪞', 'mythic', 'defense', '状態異常（炎上・毒・感電・鈍化）を受けない。防いだ状態異常を周囲8mの敵へ移す（2秒に1回）。', { hooks: {
    tick(dt, n, s) { s.cd = Math.max(0, (s.cd || 0) - dt); } } });
  // (taken off before any of it is felt - player.js updateStatuses asks first thing in a frame - and thrown on, once every 2 s)
  G.shedStatus = () => {
    if (!P.st) return;
    const s = P.buffState.d_myth || (P.buffState.d_myth = {}), on = ['burn', 'poison', 'shock', 'slow'].filter((x) => P.st[x] > 0), k = on[0]; if (!k) return;
    for (const x of on) P.st[x] = 0;
    Object.assign(P.st, { burnLv: 0, burnMul: 1, burnBy: '', placeT: undefined, poisonStacks: 0, poisonBy: '', poisonMul: 1, shockLv: 0, slowLv: 0 });
    if (s.cd > 0) return; s.cd = 2;
    for (const e of G.enemies.inRadius(P.pos, 8)) if (e.alive && !e.ally) {
      if (k === 'burn') C.ignite(e, 3, 'd_myth'); else if (k === 'poison') C.status(e, 'poison', 3);
      else G.Elem.give(e, k === 'shock' ? 'volt' : 'ice', { key: 'd_myth' });
    }
    G.fx.ring(P.pos.clone().setY(P.pos.y + 0.2), 8, 0xc0e8ff, 0.5); G.ui.toastSmall('🪞 鏡の鎧：状態異常を跳ね返した');
  };
  add('m_myth', '疾風の理', '🍃', 'mythic', 'mobility', 'スキルとグラップルのクールタイムの減る速さがスプリント中は+50%・スライディング中とグラップル中は+100%。', { hooks: {
    tick(dt) { const g = P.grapple && P.grapple.state && P.grapple.state !== 'none'; const k = P.sliding || g ? 1 : P.sprinting ? 0.5 : 0; if (!k) return;
      for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult) && sk.cd > 0 && !(G.abilities.lasting(sk) > 0)) sk.cd = Math.max(0, sk.cd - dt * k);
      if (P.grappleCd > 0) P.grappleCd = Math.max(0, P.grappleCd - dt * k); } } });
  add('x_myth', '元素の王', '🌐', 'mythic', 'attr', '全ての属性反応のダメージ+60%。反応発生時、その反応の属性を持つスキルのクールタイム-1秒。', { mods: { reactDmg: 0.6, reactAmp: 0.6 } });
  // (its body is kept here, not in the buff's state, which is written into the save: data_buffs h_focus)
  const drake = { m: null, wl: null, wr: null, head: null, es: [], at: null, atT: 0, em: 0 };
  // The little dragon: a scaled body from snout to tail, a ridge of plates, horns, four legs drawn up, and wings of skin on three fingers
  // each (drake.wl, drake.wr: hinged at the shoulder). Its snout to -z. One mesh for the body, one for a wing's bones and one for its skin
  const drakeMats = () => {
    if (drake.mats) return drake.mats;
    const hide = G.Tex.canvasTex(128, (g, s) => {
      g.fillStyle = '#5a1810'; g.fillRect(0, 0, s, s);
      const n = 8, w = s / n; for (let y = -1; y <= n * 2; y++) for (let x = -1; x <= n; x++) {
        const cx = (x + (y % 2 ? 0.5 : 0) + 0.5) * w, cy = y * w * 0.5, k = 0.85 + 0.3 * Math.abs(Math.sin(x * 12.9 + y * 7.3)), gr = g.createRadialGradient(cx, cy, w * 0.05, cx, cy + w * 0.1, w * 0.62);
        gr.addColorStop(0, `rgb(${226 * k | 0},${84 * k | 0},${44 * k | 0})`); gr.addColorStop(0.7, `rgb(${168 * k | 0},${42 * k | 0},${26 * k | 0})`); gr.addColorStop(1, '#3c0e0a'); g.fillStyle = gr;
        g.beginPath(); g.moveTo(cx - w * 0.5, cy - w * 0.25); g.quadraticCurveTo(cx - w * 0.45, cy + w * 0.4, cx, cy + w * 0.62); g.quadraticCurveTo(cx + w * 0.45, cy + w * 0.4, cx + w * 0.5, cy - w * 0.25); g.closePath(); g.fill();
      }
    });
    hide.wrapS = hide.wrapT = THREE.RepeatWrapping;
    const skin = G.Tex.canvasTex(128, (g, s) => {
      const gr = g.createLinearGradient(0, 0, s, s * 0.6); gr.addColorStop(0, '#7a2416'); gr.addColorStop(0.6, '#c8542e'); gr.addColorStop(1, '#e88a48'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(70,16,10,.5)'; for (let i = 0; i < 26; i++) { g.lineWidth = 0.6 + (i % 3) * 0.5; let x = (i * 37) % s, y = (i * 53) % s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += 8 + (i * 7 + k * 5) % 9; y += ((i * 11 + k * 13) % 15) - 6; g.lineTo(x, y); } g.stroke(); }
    });
    const mk = (map, e, o) => new THREE.MeshStandardMaterial(Object.assign({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: e, roughness: 0.55 }, o));
    return (drake.mats = { hide: mk(hide, 0.1), skin: mk(skin, 0.2, { side: THREE.DoubleSide, roughness: 0.7 }), eye: new THREE.MeshBasicMaterial({ color: 0xffd860 }) });
  };
  function drakeBody() {
    const V = (x, y, z) => new THREE.Vector3(x, y, z), M = drakeMats(), m = new THREE.Group(); m.name = 'small_dragon';
    const one = (L) => { const p = [], n = [], u = []; for (const g0 of L) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g; };
    // a round thing along z: [radius, how far ahead] from its back end to its front
    const turned = (pts, seg, ru, rv) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.rotateX(-Math.PI / 2); const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * ru, a.getY(i) * rv); return g; };
    const bone = (a, b, r0, r1) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 6); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return g; };
    const L = [turned([[0, -0.52], [0.012, -0.46], [0.02, -0.34], [0.036, -0.22], [0.066, -0.11], [0.086, 0], [0.08, 0.09], [0.054, 0.17], [0.036, 0.23], [0.02, 0.25]], 14, 2, 5)];
    L.push(bone(V(0, 0.0, -0.19), V(0, 0.075, -0.3), 0.044, 0.034));
    { const h = turned([[0, -0.07], [0.036, -0.055], [0.046, -0.01], [0.04, 0.04], [0.027, 0.09], [0.022, 0.125], [0, 0.14]], 12, 1.5, 1.6); h.scale(1, 0.78, 1); h.translate(0, 0.092, -0.32); L.push(h); }
    { const h = turned([[0, -0.04], [0.026, -0.02], [0.024, 0.05], [0.014, 0.1], [0, 0.11]], 10, 1.2, 1.2); h.scale(1, 0.5, 1); h.rotateX(-0.3); h.translate(0, 0.058, -0.32); L.push(h); }
    for (const x of [-1, 1]) {
      L.push(bone(V(0.024 * x, 0.115, -0.29), V(0.042 * x, 0.165, -0.235), 0.011, 0.007), bone(V(0.042 * x, 0.165, -0.235), V(0.046 * x, 0.18, -0.17), 0.007, 0.001));
      L.push(bone(V(0.05 * x, -0.03, -0.1), V(0.075 * x, -0.09, -0.06), 0.02, 0.013), bone(V(0.075 * x, -0.09, -0.06), V(0.07 * x, -0.115, -0.13), 0.012, 0.005));
      L.push(bone(V(0.05 * x, -0.03, 0.07), V(0.08 * x, -0.085, 0.13), 0.027, 0.015), bone(V(0.08 * x, -0.085, 0.13), V(0.074 * x, -0.12, 0.08), 0.013, 0.006));
    }
    for (let i = 0; i < 11; i++) { const z = -0.17 + i * 0.055, r = z < -0.1 ? 0.06 : z < 0.04 ? 0.082 : Math.max(0.014, 0.082 - (z - 0.04) * 0.21), h = 0.036 * (1 - i / 15); L.push(bone(V(0, r - 0.008, z), V(0, r + h, z + 0.024), 0.012, 0.001)); }
    L.push(bone(V(0, 0, 0.5), V(0, 0.004, 0.56), 0.022, 0.001));
    m.add(new THREE.Mesh(one(L), M.hide));
    const ey = [-1, 1].map((x) => { const g = new THREE.SphereGeometry(0.0085, 8, 6); g.translate(0.034 * x, 0.112, -0.342); return g; }); m.add(new THREE.Mesh(one(ey), M.eye));
    const wing = (x) => {
      const w = new THREE.Group(), A = V(0, 0, 0), B = V(0.2 * x, 0.075, -0.11), C1 = V(0.48 * x, 0.02, -0.01), D = V(0.4 * x, -0.005, 0.17), E = V(0.24 * x, -0.01, 0.24), F = V(0, -0.02, 0.17), mid = (a, b, k) => a.clone().lerp(b, 0.5).lerp(B, k);
      const edge = [C1, mid(C1, D, 0.2), D, mid(D, E, 0.2), E, mid(E, F, 0.22), F, A], p = [], u = []; for (let i = 0; i + 1 < edge.length; i++) for (const q of x > 0 ? [B, edge[i + 1], edge[i]] : [B, edge[i], edge[i + 1]]) { p.push(q.x, q.y, q.z); u.push(Math.abs(q.x) * 2, 0.35 + q.z * 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.computeVertexNormals();
      w.add(new THREE.Mesh(g, M.skin), new THREE.Mesh(one([bone(A, B, 0.016, 0.011), bone(B, C1, 0.009, 0.002), bone(B, D, 0.008, 0.002), bone(B, E, 0.007, 0.002), bone(B, B.clone().add(V(0.01 * x, 0.03, -0.035)), 0.007, 0.001)]), M.hide));
      w.position.set(0.05 * x, 0.045, -0.06); m.add(w); return w;
    };
    drake.wl = wing(-1); drake.wr = wing(1);
    m.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
    return m;
  }
  add('z_myth', '子竜', '🐉', 'mythic', 'summon', '小さな竜が付き従う。14m以内の敵3体へ同時に炎を吐き続けて炎上を付与する。', { hooks: {
    tick(dt, n, s) {
      const w = G.world; if (!w || !w.group || P.dead) return;
      if (s.m !== undefined) { delete s.m; delete s.wl; delete s.wr; }
      const f = P.forward().setY(0).normalize(), T = now(), bob = Math.sin(T * 2.4) * 0.07;
      // where it flies: ahead at the right and over the head, so that it is seen; nearer where a wall stands there
      const eye = P.eyePos(), want = P.pos.clone().add(new THREE.Vector3(-f.z * 1.9, 2.35 + bob, f.x * 1.9)).addScaledVector(f, 2.3);
      { const d = want.clone().sub(eye), l = d.length(); d.divideScalar(l); const h = w.raycast(eye, d, l + 0.4); if (h) want.copy(eye).addScaledVector(d, Math.max(0.3, h.t - 0.4)); }
      if (!drake.m || s.area !== G.game.area || drake.m.parent !== w.group) {
        s.area = G.game.area; drake.m = drakeBody(); drake.m.position.copy(want); w.group.add(drake.m); drake.es = []; drake.at = null; s.t = 0;
      }
      const m = drake.m; m.position.lerp(want, Math.min(1, dt * 6));
      const flap = Math.sin(T * 11); drake.wl.rotation.z = -0.12 - flap * 0.62; drake.wr.rotation.z = 0.12 + flap * 0.62; m.position.y -= flap * 0.006;
      // its head to the foe it breathes at, else the way you look
      drake.es = drake.es.filter((e) => e.alive); if (drake.es.length) { drake.at = drake.es[0].centerPos(); drake.atT = T; } else if (T - drake.atT > 0.6) drake.at = null;
      { const q0 = m.quaternion.clone(); m.lookAt(drake.at || m.position.clone().add(f)); m.rotateY(Math.PI); m.quaternion.slerp(q0, Math.exp(-dt * 10)); }
      // the breath: a stream from the open mouth to each of them, small there and wide where it meets them (thin where it would pass before your eyes)
      drake.em += dt * 84; const puffs = Math.min(6, Math.floor(drake.em)); drake.em -= Math.floor(drake.em);
      if (puffs && drake.es.length) {
        const o = new THREE.Vector3(0, 0.07, -0.46).applyQuaternion(m.quaternion).add(m.position);
        for (const e of drake.es) {
          const d = e.centerPos().sub(o), len = d.length(), by = Math.min(1, Math.max(0, eye.clone().sub(o).dot(d) / Math.max(0.01, len * len))), near = o.clone().addScaledVector(d, by).distanceTo(eye) < 1.2, k = near ? 0.35 : 1, life = 0.16 + len * 0.026;
          for (let i = 0; i < puffs; i++) { const r = () => (Math.random() - 0.5) * 0.09 * len; G.fx.flame.spawn(o.x, o.y, o.z, (d.x + r()) / life, (d.y + r()) / life, (d.z + r()) / life, life * (0.8 + Math.random() * 0.25), 0.12, (0.46 + Math.random() * 0.24) * k, 1.5, 0.7, 0.25, 0.85, 0, 0); }
        }
      }
      s.t -= dt; if (s.t > 0) return; s.t = 0.5;
      const es = (drake.es = some(14, 3, false, P.pos.clone().add(new THREE.Vector3(-f.z * 0.9, 2.1, f.x * 0.9)).addScaledVector(f, -0.4)));
      for (const e of es) C.damageEnemy(e, sc(16) * n, { src: 'buff', proc: true, noMarker: true, burn: true, el: 'fire' });
    } } });
  add('p_myth', '垂直落下', '☄️', 'mythic', 'pile', 'パイルドライバーの範囲+100%。着弾後に余震が3回起きる（各60%ダメージ）。着弾から1秒間無敵。', { mods: { pileRadius: 1, pileQuake: 1 } });
  add('k_myth', '千刃', '🌸', 'mythic', 'melee', '近接攻撃の命中時、その敵に刃の印（最大5）。5つたまると印が弾けてその一撃の近接ダメージの300%を与える。', { hooks: {
    onHit(c) { if (c.src !== 'melee' || !c.e || !c.e.alive) return; const e = c.e; e._blades = (e._blades || 0) + 1; G.fx.sparks(c.pos || e.centerPos(), null, 3, 0xffb0d0, 2);
      if (e._blades >= 5) { e._blades = 0; const p = e.centerPos(); G.fx.ring(p, 1.4, 0xffb0d0, 0.4); G.fx.sparks(p, null, 24, 0xffd0e8, 7); G.sfx.impact && G.sfx.impact(p, 'metal'); C.damageEnemy(e, (c.dmg || 0) * 3, { src: 'melee', proc: true, pos: p }); } } } });
  // ミシック relics (2)
  relic('r_myth1', '時計仕掛けの心臓', '⚙️', 7000, '10秒ごとに直前10秒間の被ダメージの12%を回復し、被ダメージの300%を周囲8mの敵に与える。', { rarity: 'mythic',
    // HP bar (hpguide.js): what the next turn gives back, and the time to it (nothing while nothing has been taken)
    hpGuide(s) { const acc = s.acc || 0; return [{ kind: 'band', amt: acc * 0.12 }, { kind: 'time', left: 10 - (s.t || 0), max: 10 }]; },
    hooks: {
    onDamaged(c, n, s) { s.acc = (s.acc || 0) + (c.amount || 0); },
    tick(dt, n, s) { s.t = (s.t || 0) + dt; if (s.t < 10) return; s.t = 0; if (s.acc > 0 && !P.dead) { const v = s.acc * 3; C.heal(s.acc * 0.12); G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1.2, 0xffe0a0, 0.4); G.fx.ring(P.pos.clone().setY(P.pos.y + 0.2), 8, 0xffd080, 0.5); for (const e of G.enemies.inRadius(P.pos, 8)) if (e.alive && !e.ally) C.damageEnemy(e, v, { src: 'buff', proc: true }); } s.acc = 0; } } });
  relic('r_myth2', '白夜', '🌌', 8000, 'エリアクリア時、エピック以下のランダムな加護を1つ入手。', { rarity: 'mythic', hooks: {
    onAreaClear() { const pool = G.BUFFS.filter((b) => G.RARITY[b.rarity] && G.RARITY[b.rarity].tier <= 3 && b.cat !== 'curse' && b.cat !== 'relic' && !b.skill && (P.buffs.get(b.id) || 0) < b.max && b.rarity !== 'cursed' && G.buffNeedOk(b));
      if (!pool.length) return; const b = pool[Math.floor(Math.random() * pool.length)]; P.addBuff(b.id); G.ui.toast(`🌌 白夜：${b.icon} ${b.name} を入手`, 'good'); } } });
  // 近接 (8)
  add('k_parryhit', '受け流し', '🗡️', 'rare', 'melee', '近接防御で攻撃を受けると、3秒間近接攻撃が必ず会心になる。', { hooks: {
    onGuard(c, n, s) { s.until = now() + 3; }, preHit(c, n, s) { if (isM(c) && now() < (s.until || 0)) c.forceCrit = true; } } });
  add('k_shieldbash', '盾打ち', '🛡️', 'rare', 'melee', '近接防御の解除後1.5秒以内の近接の通常攻撃で敵を1秒スタン。', { hooks: {
    onHit(c) { if (c.src === 'melee' && !c.heavy && c.e && c.e.alive && now() - (G.weapons.guardEndT ?? -9) < 1.5) C.stun(c.e, 1); } } });
  add('k_chainheavy', '溜め返し', '🔁', 'rare', 'melee', '重撃を当てると、4秒以内の次の重撃のため時間-50%・ダメージ+30%。', { hooks: { preHit(c) { if (isM(c) && c.heavy && G.weapons.ms.quick) c.bonus += 0.3; }, onMeleeHit(c) { if (c.heavy) G.weapons.fastHeavyUntil = now() + 4; } } });
  add('k_steel', '斬鉄', '⚔️', 'rare', 'melee', '近接攻撃が正面装甲による軽減を無視する。近接攻撃の防御無視+15%。精鋭の「装甲」のシールドへのダメージ+100%。', { hooks: { preHit(c) { if (isM(c) && c.e && c.e.eliteMod && c.e.eliteMod.id === 'armored') c.shieldBonus += 1; } } });
  add('k_weaponway', '武器の真髄', '📜', 'epic', 'melee', '刀剣：会心率+20%\n打撃・盾＆メイス：重撃で1.2秒スタン\n長柄：リーチ+1m\n大鎌：近接ダメージ+20%\nナイフ：近接攻撃の間隔-15%\n斧：重撃の範囲+50%\n格闘：近接ダメージ+30%', { hooks: {
    preHit(c) { if (!isM(c)) return; const k = P.melee && P.melee.def.mcat; if (k === 'blade') c.critAdd = (c.critAdd || 0) + 0.2; if (k === 'fist') c.bonus += 0.3; if (k === 'scythe') c.bonus += 0.2; },
    onHit(c) { if (c.src !== 'melee' || c.proc || !c.e) return; const k = P.melee && P.melee.def.mcat; if ((k === 'blunt' || k === 'mace') && c.heavy && c.e.alive) C.stun(c.e, 1.2); } } });
  add('k_zanshin', '残心', '🧘', 'epic', 'melee', '近接で敵を倒すと、近接防御量を全回復・4秒間被ダメージ-25%。', { hooks: {
    onKill(c, n, s) { if (c.src !== 'melee') return; if (G.weapons.guardRefill) G.weapons.guardRefill(); s.until = now() + 4; },
    preDamaged(c, n, s) { if (now() < (s.until || 0)) c.red += 0.25; } } });
  add('k_kongo', '金剛', '🗿', 'legendary', 'melee', '近接防御中の被ダメージ-40%。近接防御で受けたダメージの50%をためて次の近接攻撃に上乗せする。', { hooks: {
    preDamaged(c) { if (G.weapons.guarding && G.weapons.guarding()) c.red += 0.4; },
    onGuard(c, n, s) { s.store = Math.min(2000, (s.store || 0) + (c.amount || 0) * 0.5); },
    onHit(c, n, s) { if (c.src !== 'melee' || c.proc || !c.e || !(s.store > 0)) return; const v = s.store; s.store = 0; if (c.e.alive) { C.damageEnemy(c.e, v, { src: 'melee', proc: true, pos: c.e.centerPos() }); G.fx.sparks(c.e.centerPos(), null, 12, 0xffe090, 5); } } } });
  add('k_demon', '剣鬼', '👹', 'legendary', 'melee', '近接の通常攻撃の4回目がためなしの重撃になる。近接ダメージ+30%。', { mods: { meleeDmg: 0.3 } });
  // ---------- the enemy's defence (防御ダウン / 防御無視: combat.js C.defK; a hit is x 2 / (2 - down - ignore), at most x2) ----------
  add('k_breaker', '鎧割り', '🔨', 'uncommon', 'melee', '近接の重撃が当たると、その敵に防御ダウン20%（6秒）。', { hooks: { onHit(c) { if (c.src === 'melee' && c.heavy && c.e && c.e.alive) C.defDown(c.e, 'k_breaker', 0.2, 6); } } });
  add('o_penetrate', '装甲貫通', '🎯', 'epic', 'offense', '銃の攻撃の防御無視+30%。', { mods: { defIgnoreGun: 0.3 } });
  add('o_vital', '急所の知識', '💢', 'rare', 'offense', '会心時、防御無視+30%。', { flag: true });
  add('k_rearstrike', '背面打ち', '🗡️', 'rare', 'melee', '背後からの近接攻撃の防御無視+40%。', { flag: true });
  add('o_expose', '剥き出し', '💔', 'epic', 'offense', '敵のシールドを割ると、その敵と周囲6mの敵に防御ダウン30%（8秒）。', { hooks: { onShieldBreak(c) { if (!c.e) return; C.defDown(c.e, 'o_expose', 0.3, 8); for (const e of G.enemies.inRadius(c.e.pos, 6)) if (e !== c.e && e.alive && !e.ally) C.defDown(e, 'o_expose', 0.3, 8); } } });
  // (綻び: the hits of the last 2 s on that foe; from the sixth on, every hit puts it on again)
  add('o_fray', '綻び', '🧵', 'uncommon', 'offense', '同じ敵に2秒以内に6回当てると、その敵に防御ダウン15%（5秒）。', { hooks: { onHit(c) {
    const e = c.e; if (!e || !e.alive) return; const t = now(), a = (e._fray || []).filter((x) => t - x < 2); a.push(t); e._fray = a.slice(-12);
    if (a.length >= 6) C.defDown(e, 'o_fray', 0.15, 5); } } });
  add('el_heatarmor', '熱で緩む鎧', '🔥', 'uncommon', 'element', '燃えている間、敵に防御ダウン15%。', { flag: true });
  add('p_pilemark', '杭打ちの痕', '🔨', 'uncommon', 'pile', 'パイルドライバーの衝撃を受けた敵に防御ダウン25%（6秒）。', { hooks: { onHit(c) { if (c.pile && c.e && c.e.alive) C.defDown(c.e, 'p_pilemark', 0.25, 6); } } });
  add('o_collapse', '総崩れ', '🏚️', 'legendary', 'offense', '付与する防御ダウンの効果+50%。防御ダウン中の敵を倒すと、周囲6mの敵に防御ダウン20%（6秒）が広がる。', { hooks: { onKill(c) {
    const e = c.e; if (!e || !(C.defDownOf(e) > 0)) return;
    let n = 0; for (const o of C.inRadius(e.pos, 6)) if (o !== e && o.alive && !o.ally) { C.defDown(o, 'o_collapse', 0.2, 6, { raw: true }); n++; }
    if (n) { const p = e.pos.clone(); p.y += 0.15; G.fx.ring(p, 6, 0xb8a888, 0.45); G.fx.dust(p, G.U.V(0, 1, 0), 0x6a6052, 6); } } } });
  // the 神官's own (js/priest.js), offered to nobody else
  { const pr = () => !!P && P.cls === 'priest', ic = (k, f) => (G.Icons && G.Icons.ch ? G.Icons.ch('pr:' + k, f) : f);
    add('pr_candle', 'キャンドル', ic('candle', '🕯️'), 'uncommon', 'skill', '祈りでたまる信仰が毎秒3から4.5になる。', { flag: true, need: pr });
    add('pr_beads', 'ロザリオ', ic('beads', '📿'), 'rare', 'skill', '敵を倒した時にたまる信仰が5から8になる。', { flag: true, need: pr });
    add('pr_oil', '聖油', ic('oil', '🧴'), 'epic', 'melee', '信仰10につき盾＆メイスのダメージ+3%（最大+30%）。', { need: pr, hooks: { preHit(c) { const d = P.melee && P.melee.def; if (c.src === 'melee' && d && d.mcat === 'mace') c.bonus += G.Priest.oil(); } } }); }
  // the 技師's own (js/engineer.js reads them)
  { const en = () => !!P && P.cls === 'engineer', add5 = (id, name, icon, r, d) => add(id, name, icon, r, 'skill', d, { flag: true, need: en });
    add5('en_salvage', '廃品回収', '♻️', 'uncommon', '敵を倒した時のスクラップが10から14になる。');
    add5('en_thrift', '節約', '🪙', 'uncommon', '機械の消費-25%。');
    add5('en_belt', '工具ベルト', '🧰', 'uncommon', 'スクラップの最大+50。');
    add5('en_rack', '大型荷台', '📦', 'rare', 'スクラップの最大+100。取った時、スクラップ+100。');
    add5('en_strip', '分解上手', '🔩', 'rare', '回収で戻るスクラップが50%から80%になる。');
    add5('en_stock', '朝の仕入れ', '🌅', 'epic', 'エリアに入った時、スクラップ+60。'); }
  // the 空挺兵's own (js/para.js reads them)
  { const pa = () => !!P && P.cls === 'para', add5 = (id, name, icon, r, d, o) => add(id, name, icon, r, 'skill', d, Object.assign({ need: pa }, o || { flag: true }));
    add5('jp_light', '軽量化', '🪶', 'rare', 'ジェットパックの燃料の消費-20%。');
    add5('jp_pump', '急速補給', '🔋', 'rare', '地上での燃料の回復速度+50%。');
    add5('jp_tank', '予備燃料', '📦', 'legendary', '燃料の最大+50。');
    add5('jp_shot', '空中射撃', '🎯', 'rare', '空中にいる間、銃の与ダメージ+20%。', { hooks: { preHit(c) { if (!c.proc && (c.src === 'bullet' || (c.src === 'explosion' && c.weapon)) && G.Para.airborne()) c.bonus += 0.2; } } });
    add5('jp_emerg', '緊急噴射', '🚨', 'epic', 'HPが30%を切ると燃料が全回復し、3秒間被ダメージ-40%（60秒に1回）。'); }
  // the 二輪兵's own (js/bike.js reads them)
  { const rd = () => !!P && P.cls === 'rider', add5 = (id, name, icon, r, d) => add(id, name, icon, r, 'skill', d, { flag: true, need: rd }), ic = (k, f) => (G.Icons && G.Icons.ch ? G.Icons.ch('rd:' + k, f) : f);
    add5('rd_tank', '大型炉', ic('tank', '🛢️'), 'uncommon', '炉心の最大+30。');
    add5('rd_swing', 'ヘビーホイール', ic('swing', '🛞'), 'uncommon', '殴打のダメージ+25%。');
    add5('rd_ram', 'フロントガード', ic('ram', '🧱'), 'uncommon', '全開走行の体当たりのダメージ+50%。');
    add5('rd_wide', 'ロングフォーク', ic('wide', '🔱'), 'rare', '殴打の範囲+30%。');
    add5('rd_first', 'ロケットスタート', ic('first', '🚀'), 'rare', '突進で最初に当たった敵へのダメージ+60%。');
    add5('rd_slide', 'ニーパッド', ic('slide', '🦵'), 'rare', '横滑り中、被ダメージ-50%。');
    add5('rd_eco', '過給機', ic('eco', '🌀'), 'epic', '全開走行で炉心の消費が増えない。');
    add5('rd_blast', '乗り捨て', ic('blast', '💥'), 'epic', 'バイクを降りた場所で爆発が起きる。半径4mへ突進と同じダメージ（3秒に1回）。');
    add5('rd_kill', '排熱回収', ic('kill', '♨️'), 'epic', '乗車中の撃破で増える炉心が6から10になる。');
    add5('rd_double', 'ツインエンジン', ic('double', '⚙️'), 'legendary', '突進を2回続けて出せる。2回目は炉心を使わない。'); }
  // 砕きの祈り: offered only at a shrine (祈りの祠, areas.js sets G.Areas.shrineOffer while its choice is up); it lasts through the next
  // area entered (the shrine itself has no foes), then leaves on its own
  add('sh_crush', '砕きの祈り', '🙏', 'rare', 'offense', '次に入るエリアの間、防御無視+20%。', { mods: { defIgnore: 0.2 }, shrine: true, hooks: { onAreaStart(c, n, s) {
    s.k = (s.k || 0) + 1; if (s.k < 2) return;
    P.buffs.delete('sh_crush'); delete P.buffState.sh_crush; P.recalc(); if (G.ui) { G.ui._itemsDirty = true; G.ui.toastSmall('🙏 砕きの祈りの効果終了'); } } } });
  Object.defineProperty(BUFFS[BUFFS.length - 1], 'max', { get: () => (G.Areas && G.Areas.shrineOffer && G.game && G.game.stage === 'shrine' ? 1 : 0), configurable: true }); // (in the shrine's own area only: a choice cut short never leaves it open)
  G.isTech = (b) => b.cat === 'pile' || b.cat === 'skill' || b.cat === 'ult';
  // a boon that does nothing without another one (need: that boon's id, or a list of which any will do, e.g. 雷踏み needs 二段ジャンプ) is
  // offered only once you hold it; need may be a function too (a skill it is for)
  G.buffNeedOk = (b) => !b.need || !!(G.player && (typeof b.need === 'function' ? b.need() : [].concat(b.need).some((id) => G.player.has(id))));
  G.BUFFS = BUFFS;
  G.BUFF_BY_ID = Object.fromEntries(BUFFS.map((b) => [b.id, b]));

  // ---------- what a boon does to the foes and the areas, not to its holder alone ----------
  // The foes, their blows and the area being made ask here, never the holder's own stats and boons: with one player in the game it is
  // that player's, with more it is everyone's together (whoever wraps it adds the others').
  //   T.stat(k, e)  one of T.STATS as it bears on the foe e (without e: on the next to come, and on the area)
  //   T.dmg(info)   how much harder a foe's blow lands on you, as a share (combat.js damagePlayer). info.tl: what lay on the foe that sent it off
  //   T.reaches(b)  the boon touches the foes or the areas;  T.hard(b): for the worse
  //   T.words(b, n) what it costs everyone, out of its own description (n of them: said so where a number is put on)
  const T = (G.Toll = { STATS: ['enemyDmg', 'enemyHp', 'enemySpeed', 'extraEnemies', 'extraChests'] });
  T.stat = (k) => G.player.stats[k] || 0;
  T.dmg = () => G.player.stats.enemyDmg || 0;
  T.reaches = (b) => !!(b.mods && T.STATS.some((k) => b.mods[k]));
  T.hard = (b) => !!(b.mods && T.STATS.some((k) => k !== 'extraChests' && b.mods[k] > 0));
  T.words = (b, n) => {
    const s = b.desc.split('\n')[0].replace(/。$/, ''), t = s.split('、').filter((q) => q.includes('敵')).join('・') || s;
    return n > 1 && /[+-]\d/.test(t) ? `${t} ×${n}` : t;
  };
})();
