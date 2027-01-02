'use strict';
// Per-skill augments: every skill and ultimate has its own upgrades (power / cooldown / area / duration
// plus unique effects), the same way the pile driver does. They are only offered while you own that skill,
// and are offered more often than other boons. Their effects are read with A.skm(skillId).
(function () {
  const A = G.abilities;
  const U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  let P, C;
  const env = () => { P = G.player; C = G.combat; };

  // ---- the skill that is currently dealing damage (set while casting; stamped onto zones / projectiles / allies) ----
  A.withSk = function (id, fn) { return function () { env(); const o = C.curSk; C.curSk = id; try { return fn.apply(this, arguments); } finally { C.curSk = o; } }; };
  // ---- steps on game time (they pause with the game): a hit that has to land when its picture (G.vfx) says it does ----
  // What is still to come belongs to the area it was cast in and is dropped as that is left (ultimates.js A.leaveAuras); stay: it is on
  // you, not on the ground, and comes in the next area too
  A.tasks = [];
  A.task = function (fn, sec, id, stay) { env(); A.tasks.push({ t: sec || 0, fn: A.withSk(id === undefined ? C.curSk || null : id, fn), stay: !!stay }); };
  // a step run every frame until it returns false (a hit that follows a moving picture: the wave's front)
  A.flows = [];
  A.flow = function (fn, id) { env(); A.flows.push(A.withSk(id === undefined ? C.curSk || null : id, fn)); };
  A.tickTasks = function (dt) {
    for (let i = 0; i < A.flows.length; i++) { let go = false; try { go = A.flows[i](dt); } catch (e) { console.error(e); } if (!go) A.flows.splice(i--, 1); }
    for (let i = 0; i < A.tasks.length; i++) { const t = A.tasks[i]; t.t -= dt; if (t.t <= 0) { A.tasks.splice(i--, 1); try { t.fn(); } catch (e) { console.error(e); } } }
  };
  // a front that swells from c out to r in dur (the same curve as G.vfx.nova): every foe inside r is hit at the moment the front reaches his body.
  // fn(e, d) runs for each; filter(e) may leave some out. Returns how many will be hit.
  A.radial = function (c, r, dur, fn, filter) {
    env();
    if (G.vfx.debug) G.vfx.dbgCircle(c, r, 0xff00ff);
    let n = 0;
    for (const e of G.enemies.inRadius(c, r)) {
      if (filter && !filter(e)) continue;
      const d = Math.max(0, Math.hypot(e.pos.x - c.x, e.pos.z - c.z) - (e.radius || 0.5));
      n++;
      A.task(() => { if (e.alive) fn(e, d); }, G.vfx.novaTime(d, r, dur));
    }
    return n;
  };

  // ---- aggregated per-skill modifiers (cached until the next recalc) ----
  const ZERO = { get: (o, k) => (typeof k === 'string' ? o[k] || 0 : undefined) };
  A.skm = function (id) {
    env();
    const cache = P._skm || (P._skm = {});
    if (cache[id]) return cache[id];
    const o = {};
    for (const [bid, n] of P.buffs) { const b = G.BUFF_BY_ID[bid]; if (b && b.skill === id) for (const k in b.sm) o[k] = (o[k] || 0) + b.sm[k] * n; }
    return (cache[id] = new Proxy(o, ZERO));
  };

  // ---- shared effects (on hit / on cast), described automatically ----
  const OH = {
    oh_burn: '命中した敵を炎上させる。', oh_frost: '命中した敵に氷を付与する。', oh_poison: '命中した敵に毒を付与する。',
    oh_shock: '命中時35%で近くの敵2体へ雷撃が連鎖する（与ダメージの30%）。', oh_stun: '命中した敵を0.8秒スタン。同じ敵には2秒に1回・ボスには無効。',
    oh_mark: '命中した敵に被ダメージ+60%の刻印（3秒）。',
    oh_blast: '命中時60%で小爆発（与ダメージの60%）が起きる。', oh_exec: 'HP12%以下になった敵を即死させる。ボスと強敵には無効。',
    oc_heal: '使用時、HP3.5＋最大HPの1.2%を回復。', oc_shield: '使用時、6秒間持続するオーバーシールド+25。', oc_dmg: '使用後6秒間、与ダメージ+25%。',
    oc_haste: '使用後5秒間、移動速度+30%。', oc_ammo: '使用時、構えている武器のマガジンが全回復する。', oc_echo: '使用時20%でクールタイムが発生しない。',
    oc_nova: '使用時、自分の周囲5mに衝撃波（80ダメージ）を放つ。',
  };
  C = G.combat;
  G.combat.skOnHit = function (e, dealt, id, info) {
    env();
    const m = A.skm(id);
    const base = { src: 'skill', proc: true, noSkOn: true, noMarker: true };
    // (炎上させる: fire laid first, then it burns; 氷を付ける: the ice slows it - combat.js C.ignite, element.js)
    if (m.oh_burn) C.ignite(e, 2 * m.oh_burn);
    if (m.oh_frost && G.Elem) G.Elem.give(e, 'ice');
    if (m.oh_poison) C.status(e, 'poison', 2 * m.oh_poison);
    if (m.oh_mark && e.alive) { if (!(e.st.mark > 0)) { e.st.markMul = 1.6; e.st.markKillReset = false; } C.status(e, 'mark', 3); } // (a mark of its own: not 死刑宣告's kill reset)
    if (m.oh_stun && e.alive && !C.ccBoss(e) && G.game.time - (e._skStunT || -9) > 2) { e._skStunT = G.game.time; C.stun(e, 0.8 * m.oh_stun); }
    if (m.oh_shock && e.alive && Math.random() < 0.35 * m.oh_shock) C.chain(e, 2, dealt * 0.3, 8, base);
    if (m.oh_blast && G.game.time - (e._skBlastT || -9) > 0.6 && Math.random() < 0.6 * m.oh_blast) { e._skBlastT = G.game.time; C.explode(e.centerPos(), 3, dealt * 0.6, Object.assign({ small: true, color: 0xffa050 }, base)); }
    if (m.oh_exec && e.alive && !e.boss && e.hp < e.maxHp * 0.12 * m.oh_exec) { G.fx.dmgNum(e.centerPos(), '処刑', 'crit'); C.damageEnemy(e, e.hp + e.shield + 1, Object.assign({ fixed: true, forceExecute: true }, base)); }
    // the enemy's defence (combat.js C.defDown): 足元崩し (衝撃波) / 砕ける大地 (針の山), 削り刃 (回転刃: a little each hit)
    if (m.x_crumble && e.alive) C.defDown(e, 'aug_' + id, 0.2 * m.x_crumble, 6);
    if (m.x_rasp && e.alive) C.defStack(e, 'aug_rasp_' + id, 0.04, 0.2, 4);
  };
  // returns true when the cooldown should be skipped
  G.combat.skOnCast = function (id) {
    env();
    const m = A.skm(id), st = P.stats;
    // (what is given to you: with 巻き戻し, from the end of its way back - rewind.js RW.later)
    const self = () => {
      if (m.oc_heal) C.heal((3.5 + st.maxHp * 0.012) * m.oc_heal);
      if (m.oc_shield) C.timedShield(25 * m.oc_shield, 6, 150);
      if (m.oc_dmg) C.temp('skd_' + id, 6, { dmg: 0.25 * m.oc_dmg }, '⚔️');
      if (m.oc_haste) C.temp('skh_' + id, 5, { moveSpeed: 0.3 * m.oc_haste }, '👟');
    };
    if (!(id === 'rewind' && G.Rewind && G.Rewind.later(self))) self();
    if (m.oc_ammo) for (const w of G.Dual.hands(P)) if (w && w.mag !== undefined) { w.mag = G.weapons.stats(w).mag; G.sfx.mech('magIn'); }
    if (m.oc_nova) { C.explode(P.pos.clone().add(V(0, 1, 0)), 5, C.scale(80) * m.oc_nova, { src: 'skill', sk: id, color: 0xffe0a0, knock: 10 }); }
    if (m.oc_echo && Math.random() < 0.2 * m.oc_echo) { G.ui.toastSmall('🔁 連撃の雷：クールタイムなし'); return true; }
    return false;
  };

  // ---- definitions ----
  // generic per-skill upgrades are generated from the skill's parameters; uniques are listed below
  const NODMG = new Set(['dash', 'blink', 'chrono', 'healaura', 'berserk', 'barrier', 'cloak', 'overdrive', 'ricostorm', 'haste', 'rewind', 'warcry', 'thornarmor', 'flight', 'mark', 'harvest',
    'ult_bastion', 'ult_timestop', 'ult_berserk', 'ult_armory', 'ult_shadow', 'ult_overcharge', 'ult_titan', 'ult_execution', 'ult_mark', 'sk_shadow', 'sk_scale', 'ult_miracle']);
  // (these deal damage only by one of their own boons: 威力強化 comes once you hold one of them)
  const DMG_BY = { ult_bell: ['x_toll'], ult_godfall: ['x_nova', 'x_halo', 'x_ascend'] };
  // [key, name, icon, rarity, sm, desc?]  (desc defaults to the shared description of the sm keys)
  const UQ = {
    dash: [['x_fire', '炎の跡', '🔥', 'rare', { x_fire: 1 }, '突進した跡に3秒間燃える炎を残す。'], ['x_hit', '突進撃', '💥', 'rare', { x_hit: 1 }, '突進中に触れた敵に51ダメージとノックバック。'], ['charges', '予備の脚', '🦵', 'epic', { charges: 1 }, 'チャージ数+1。'], ['oc_ammo', '瞬間リロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_shield', '受け身', '🛡️', 'uncommon', { oc_shield: 1 }]],
    dash2: [['charges', '迅雷の脚', '🦵', 'epic', { charges: 1 }, 'チャージ数+1。'], ['x_fire', '雷の跡', '🔥', 'rare', { x_fire: 1 }, '突進した跡に3秒間燃える炎を残す。'], ['oh_stun', '痺れる突進', '💫', 'rare', { oh_stun: 1 }], ['oc_dmg', '雷速の昂り', '⚔️', 'uncommon', { oc_dmg: 1 }], ['x_after', '残雷', '🌩️', 'epic', { x_after: 1 }, '突進の出発点に雷の爆発（68ダメージ）を残す。']],
    blink: [['charges', '連続転移', '✨', 'epic', { charges: 1 }, 'チャージ数+1。'], ['x_arrive', '転移衝撃', '💥', 'rare', { x_arrive: 1 }, '転移先で衝撃波（半径4m・85ダメージ）を起こす。'], ['x_frost', '置き土産', '❄️', 'rare', { x_frost: 1 }, '転移元に4秒間の冷気の場を残す。'], ['oc_shield', '残像の盾', '🛡️', 'uncommon', { oc_shield: 1 }], ['oc_dmg', '奇襲', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    chrono: [['x_deep', '深い停滞', '🕸️', 'rare', { x_deep: 1 }, '減速量+20%。'], ['x_self', '時の加護', '🏃', 'rare', { x_self: 1 }, '効果中、自分の移動速度+20%・連射速度+20%。'], ['x_vuln', '時の刃', '🗡️', 'epic', { x_vuln: 1 }, '効果中、与ダメージ+25%。'], ['oc_heal', '時の癒し', '💚', 'uncommon', { oc_heal: 1 }]],
    shockwave: [['oh_stun', '衝撃の痺れ', '💫', 'rare', { oh_stun: 1 }], ['x_double', '二重衝撃', '🌊', 'legendary', { x_double: 1 }, '0.4秒後にもう一度衝撃波を放つ。'], ['oh_mark', '鎧砕き', '🎯', 'epic', { oh_mark: 1 }], ['x_full', '全周衝撃', '⭕', 'rare', { x_full: 1 }, '衝撃波を全方位に放つ。'], ['oc_shield', '反動の盾', '🛡️', 'uncommon', { oc_shield: 1 }], ['x_crumble', '足元崩し', '🪨', 'epic', { x_crumble: 1 }, '当たった敵に防御ダウン20%（6秒）。'], ['x_vacuum', '真空', '🧲', 'epic', { x_vacuum: 1 }, '最大までためて放つと、0.5秒後に当たった敵を手前へ引き戻して50%のダメージ。']],
    emp: [['x_stunall', '高電圧', '💫', 'epic', { x_stunall: 1 }, 'シールドのない敵も1.2秒スタン。ボスには無効。'], ['x_absorb', '蓄電', '🔋', 'rare', { x_absorb: 1 }, '命中した敵1体につき、8秒間持続するオーバーシールド+6（最大60）。'], ['oh_shock', '放電', '⚡', 'rare', { oh_shock: 1 }], ['oh_mark', '回路焼損', '🎯', 'epic', { oh_mark: 1 }], ['x_fuse', '焼き切り', '🔌', 'epic', { x_fuse: 1 }, '最大までためて放つと、壊したシールドの30%がHPへのダメージになる。']],
    chain: [['x_jumps', '分岐雷', '⚡', 'rare', { x_jumps: 1 }, '連鎖数+3。'], ['oh_stun', '電撃麻痺', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '雷の刻印', '🎯', 'epic', { oh_mark: 1 }], ['oh_blast', '雷爆', '💥', 'rare', { oh_blast: 1 }], ['oc_echo', '連撃の雷', '🔁', 'epic', { oc_echo: 1 }], ['x_back', '折り返し', '🪃', 'epic', { x_back: 1 }, '最大までためて放つと、雷が来た道を戻ってもう一度50%のダメージを与える。']],
    chain2: [['x_jumps', '万雷', '⚡', 'rare', { x_jumps: 1 }, '連鎖数+3。'], ['oh_stun', '神罰の痺れ', '💫', 'rare', { oh_stun: 1 }], ['oh_blast', '雷爆', '💥', 'rare', { oh_blast: 1 }], ['oc_dmg', '雷神の昂り', '⚔️', 'uncommon', { oc_dmg: 1 }], ['x_rod', '避雷針', '📌', 'legendary', { x_rod: 1 }, '最大までためて放つと、最初に当てた敵に6秒間雷が落ち続ける。毎秒20%のダメージ。']],
    firestorm: [['x_pull', '炎の竜巻', '🌪️', 'epic', { x_pull: 1 }, '効果時間の最初の60%の間、炎の渦が敵を中心へ引き寄せる。ボスと強敵には無効。'], ['x_twin', '双炎', '🔥', 'epic', { x_twin: 1 }, '自分の足元にも小さな炎の渦を生む（ダメージ60%・半径60%）。'], ['oh_blast', '延焼爆発', '💥', 'rare', { oh_blast: 1 }]],
    frostnova: [['x_shatter', '砕氷', '💠', 'legendary', { x_shatter: 1 }, '1.2秒後、氷が付いた敵と凍った敵が砕けて同じダメージをもう一度受ける。'], ['x_armor', '氷鎧', '🛡️', 'uncommon', { x_armor: 1 }, '使用後5秒間、被ダメージ-20%。'], ['oh_mark', '凍傷', '🎯', 'epic', { oh_mark: 1 }], ['x_zone', '永久凍土', '❄️', 'rare', { x_zone: 1 }, '残る冷気の場の半径+43%。持続時間が3秒から8秒になる。'], ['x_hoar', '霜柱', '🧊', 'epic', { x_hoar: 1 }, '最大までためて放つと、凍った敵を倒した時に周囲3mの敵も凍る。']],
    gravity: [['x_crush', '押し潰し', '🕳️', 'epic', { x_crush: 1 }, '最後の圧壊のダメージ+60%・範囲+40%。'], ['x_tear', '引き裂く重力', '🌀', 'rare', { x_tear: 1 }, '吸い込んでいる間も毎秒34ダメージ。'], ['oh_stun', '余震', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '歪む装甲', '🎯', 'epic', { oh_mark: 1 }]],
    healaura: [['x_potent', '癒しの奔流', '💚', 'rare', { x_potent: 1 }, '回復量+60%。'], ['x_armor', '守護の泉', '🛡️', 'rare', { x_armor: 1 }, '被ダメージ軽減+12%。'], ['x_follow', '巡る泉', '🚶', 'legendary', { x_follow: 1 }, '泉が自分についてくる。'], ['x_purge', '浄化', '✨', 'uncommon', { x_purge: 1 }, '使用時、自分の状態異常を全て解除。'], ['oc_shield', '泉の守り', '🛡️', 'uncommon', { oc_shield: 1 }]],
    drain: [['x_heal', '貪食', '🩸', 'rare', { x_heal: 1 }, '回復率+5%。回復上限が最大HPの5%から8%に上がる。'], ['x_over', '余剰の血', '🛡️', 'epic', { x_over: 1 }, '最大HPを超えた回復量を8秒間持続するオーバーシールドに変換（最大80）。'], ['oh_poison', '毒牙', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', '生命の刻印', '🎯', 'epic', { oh_mark: 1 }], ['x_pool', '血の池', '🍷', 'epic', { x_pool: 1 }, '最大までためて放つと、足元に5秒間の血の池が残る。範囲内の敵に毎秒20%のダメージを与えてHPを吸い取る。']],
    turret: [['x_twin', 'ツインタレット', '🏹', 'legendary', { x_twin: 1 }, '弩砲を2基設置する。'], ['x_rapid', '速射機構', '⚙️', 'rare', { x_rapid: 1 }, '弩砲の連射速度+50%。'], ['oh_blast', '炸裂矢', '💥', 'rare', { oh_blast: 1 }], ['oh_frost', '氷の矢', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_poison', '毒矢', '☠️', 'uncommon', { oh_poison: 1 }]],
    mines: [['x_more', '大量散布', '⚙️', 'rare', { x_more: 1 }, '地雷の数+3。'], ['x_cluster', '子爆弾', '💣', 'legendary', { x_cluster: 1 }, '地雷の爆発で5つの子爆弾が飛び散る（ダメージ40%）。'], ['oh_burn', '焼夷地雷', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_stun', '衝撃地雷', '💫', 'rare', { oh_stun: 1 }]],
    meteor: [['x_shower', '隕石雨', '🌠', 'legendary', { x_shower: 1 }, '周囲にさらに3つの小隕石が落ちる（ダメージ50%）。'], ['x_crater', '灼熱の火口', '🔥', 'rare', { x_crater: 1 }, '落下地点に5秒間燃える火口を残す。'], ['oh_stun', '衝突の衝撃', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '星の刻印', '🎯', 'epic', { oh_mark: 1 }]],
    spear: [['x_triple', '三叉', '🔱', 'legendary', { x_triple: 1 }, '扇状に3本投げる。'], ['oh_stun', '重い穂先', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '刻む穂先', '🎯', 'epic', { oh_mark: 1 }], ['oh_blast', '炸裂槍', '💥', 'rare', { oh_blast: 1 }], ['x_dpierce', '貫く穂先', '🔱', 'rare', { x_dpierce: 1 }, '投槍の防御無視+40%。'], ['x_skewer', '串刺し', '📌', 'rare', { x_skewer: 1 }, '最大までためて投げると、最初に当たった敵を壁まで運んで2秒スタン。ボスと強敵には無効。']],
    spikes: [['x_triple', '茨の扇', '⛰️', 'legendary', { x_triple: 1 }, '扇状に3列の棘を突き出す。'], ['oh_stun', '打ち上げ', '💫', 'rare', { oh_stun: 1 }], ['oh_poison', '毒棘', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', '裂傷', '🎯', 'epic', { oh_mark: 1 }], ['x_crumble', '砕ける大地', '⛰️', 'epic', { x_crumble: 1 }, '当たった敵に防御ダウン20%（6秒）。']],
    berserk: [['x_fury', '激怒', '😡', 'rare', { x_fury: 1 }, '効果中、与ダメージ+30%。'], ['x_guard', '鋼の怒り', '🛡️', 'rare', { x_guard: 1 }, '効果中、被ダメージ-16%。'], ['oc_heal', '血潮', '💚', 'uncommon', { oc_heal: 1 }], ['x_speed', '猛進', '🏃', 'uncommon', { x_speed: 1 }, '効果中、移動速度+25%。']],
    barrier: [['x_wide', '城壁', '🧱', 'uncommon', { x_wide: 1 }, '壁の幅+60%・高さ+30%。'], ['x_spikes', '棘の壁', '🌵', 'rare', { x_spikes: 1 }, '壁の周囲3mの敵を拘束して毎秒34ダメージ。'], ['x_heal', '癒しの壁', '💚', 'rare', { x_heal: 1 }, '壁の周囲3mにいる間、毎秒HP1.8回復。'], ['oc_shield', '盾の構え', '🛡️', 'uncommon', { oc_shield: 1 }]],
    decoy: [['x_lure', '挑発', '📢', 'rare', { area: 0.4 }, '引きつける範囲+40%。'], ['x_twin', '双子の幻', '🎭', 'epic', { x_twin: 1 }, '囮を2体生み出す。敵は近い方を狙う。'], ['x_nova', '大爆発', '💥', 'rare', { x_nova: 1 }, '消滅時の爆発の範囲+60%・ダメージ+50%。'], ['x_cloak', '身代わり', '👻', 'epic', { x_cloak: 1 }, '使用時、2.5秒間透明になる。'], ['oh_stun', '幻惑', '💫', 'rare', { oh_stun: 1 }]],
    // (神聖魔法: js/priest.js)
    sk_sacrament: [['x_bell', '大聖堂', G.Icons && G.Icons.ch ? G.Icons.ch('pr:belfry', '🔔') : '🔔', 'rare', { x_bell: 1 }, '治癒・祝福の範囲が15mから21mになる。'], ['x_devote', '献身', G.Icons && G.Icons.ch ? G.Icons.ch('pr:devote', '🙏') : '🙏', 'epic', { x_devote: 1 }, '魔法の消費-20%。'], ['x_baptism', '洗礼', G.Icons && G.Icons.ch ? G.Icons.ch('pr:baptism', '💧') : '💧', 'epic', { x_baptism: 1 }, '治癒の後5秒間、状態異常が付かない。'],
      ['x_sermon', '長い祝福', G.Icons && G.Icons.ch ? G.Icons.ch('pr:sermon', '📖') : '📖', 'rare', { x_sermon: 1 }, '祝福の効果時間が10秒から14秒になる。'], ['x_charge', 'クリティカルブレイク', G.Icons && G.Icons.ch ? G.Icons.ch('pr:charge', '📜') : '📜', 'rare', { x_charge: 1 }, 'アーマーブレイク中の敵への会心率+15%。'],
      ['x_mercy', '救済', G.Icons && G.Icons.ch ? G.Icons.ch('pr:mercy', '💛') : '💛', 'epic', { x_mercy: 1 }, 'ホーリークロスの光の中にいる自分と味方は毎秒、最大HPの2%回復。'],
      ['x_repent', '懺悔', G.Icons && G.Icons.ch ? G.Icons.ch('pr:repent', '🗡️') : '🗡️', 'epic', { x_repent: 1 }, 'ホーリークロスの光の中の敵の与ダメージ減少が25%から40%になる。'],
      ['x_triple', 'トリプルクロス', G.Icons && G.Icons.ch ? G.Icons.ch('pr:triple', '✝️') : '✝️', 'legendary', { x_triple: 1 }, 'ホーリークロスの左右に半径3mの十字架が1本ずつ落ちる。ダメージは50%。']],
    // (サンバースト: js/priest.js)
    sk_sunburst: [['x_pull', '引力', G.Icons && G.Icons.ch ? G.Icons.ch('pr:pull', '🌀') : '🌀', 'legendary', { x_pull: 1 }, '半径8mの敵を強く引き寄せ続ける。ボスと強敵には無効。'],
      ['x_wide', '巨大な太陽', G.Icons && G.Icons.ch ? G.Icons.ch('pr:wide', '☀️') : '☀️', 'rare', { x_wide: 1 }, '燃える範囲+2m。'],
      ['x_long', '沈まない太陽', G.Icons && G.Icons.ch ? G.Icons.ch('pr:long', '☀️') : '☀️', 'rare', { x_long: 1 }, '効果時間+2秒。'],
      ['x_ember', '残り火', G.Icons && G.Icons.ch ? G.Icons.ch('pr:ember', '🔥') : '🔥', 'epic', { x_ember: 1 }, '通った床が4秒間燃え、毎秒60の炎属性ダメージ。'],
      ['x_dusk', 'ラストバースト', G.Icons && G.Icons.ch ? G.Icons.ch('pr:dusk', '🌅') : '🌅', 'epic', { x_dusk: 1 }, '最後の爆発のダメージ+75%。']],
    // (組み立て: js/engineer.js)
    sk_build: [['x_drum', '予備弾倉', '♻️', 'uncommon', { x_drum: 1 }, '銃座の装弾数+100%。'], ['x_volt', '高圧電流', '⚡', 'uncommon', { x_volt: 1 }, '電気柵のダメージ+50%。'], ['x_run', '助走台', '🦘', 'uncommon', { x_run: 1 }, 'ジャンプ台で跳んだ後5秒間、与ダメージ+15%。'],
      ['x_long', '延長ケーブル', '📏', 'rare', { x_long: 1 }, '電気柵の長さが8mから14mになる。'], ['x_over', '過剰供給', '⭕', 'rare', { x_over: 1 }, '補給機の範囲が6mから10mになる。'], ['x_rate', '連射機構', '⏩', 'rare', { x_rate: 1 }, '銃座の連射速度とリロード速度+30%。'],
      ['x_pierce', '貫通弾', '🔱', 'rare', { x_pierce: 1 }, '銃座の弾が敵を1体貫通する。爆発する弾と火炎放射器には無効。'], ['x_mag', '強力磁石', '🧲', 'rare', { x_mag: 1 }, '引き寄せ機の間隔が5秒から3秒になる。'], ['x_mend', '自動修理', '🔧', 'rare', { x_mend: 1 }, '機械のHPが毎秒2%回復。'],
      ['x_blow', '自爆装置', '🧨', 'rare', { x_blow: 1 }, '壊れた機械が爆発する（半径4m・電気柵3秒分のダメージ）。'], ['x_plate', '厚い鉄板', '🛡️', 'rare', { x_plate: 1 }, '機械のHP+50%。'], ['x_focus', '同時射撃', '🎯', 'epic', { x_focus: 1 }, '自分が撃った敵を銃座も狙う。その敵への銃座のダメージ+20%。'],
      ['x_head', '頭部照準', '💀', 'epic', { x_head: 1 }, '銃座が敵の頭を狙う。爆発する弾と火炎放射器には無効。'], ['x_mirror', '反射板', '🪞', 'epic', { x_mirror: 1 }, '防壁が止めた弾を撃った敵へ跳ね返す。ダメージ+200%。'], ['x_ready', '改造済み', '🔨', 'epic', { x_ready: 1 }, '機械を改造1段目の状態で設置する。'], ['x_chain', '誘爆装置', '💥', 'epic', { x_chain: 1 }, '銃座が倒した敵が爆発する（半径3m・最大HPの15%のダメージ）。'],
      ['x_slot', '追加枠', '➕', 'legendary', { x_slot: 1 }, '銃座以外の機械を置ける数+2。']],
    // (誘導ミサイル: js/para.js)
    sk_missile: [['x_far', '長距離照準', '🔭', 'uncommon', { x_far: 1 }, '狙える距離が40mから60mになる。狙う時間-50%。'], ['x_burn', '焼夷弾頭', '🔥', 'epic', { x_burn: 1 }, '着弾した場所が3秒間燃える。'], ['x_volt', '電撃弾頭', '⚡', 'rare', { x_volt: 1 }, 'ミサイルが雷属性になる。'],
      ['x_ap', '徹甲弾頭', '🔩', 'rare', { x_ap: 1 }, 'シールドへのダメージ+60%。'], ['x_many', '多弾頭', '🎆', 'rare', { x_many: 1 }, '狙える数とミサイルが6から9になる。'], ['x_air', '空中発射', '🪽', 'rare', { x_air: 1 }, '空中で撃つとダメージ+40%。'],
      ['x_fuel', '燃料回収', '🔋', 'rare', { x_fuel: 1 }, 'ミサイルが1発当たるごとに燃料+10。'], ['x_late', '時間差弾頭', '⏳', 'epic', { x_late: 1 }, '当たって2秒後、生き残った敵へ同じダメージのミサイルがもう1発落ちる。'], ['x_cluster', 'クラスター弾頭', '💥', 'epic', { x_cluster: 1 }, '着弾した場所の周囲3mにいるほかの敵へ50%のダメージ。'],
      ['x_reset', '撃破再装填', '🔁', 'epic', { x_reset: 1 }, 'ミサイルで敵を1体倒すごとにクールタイム-1秒。1回の発射で最大5秒。'], ['x_high', '上昇弾道', '🌠', 'rare', { x_high: 1 }, 'ミサイルが高く上がり、障害物を越えて真上から落ちる。'], ['x_all', '全弾集中', '🎯', 'legendary', { x_all: 1 }, '余ったミサイルも同じ敵へ飛ぶ。1体に6発まで。']],
    sk_rapid: [['x_more', '追加弾', '🔫', 'rare', { x_more: 1 }, '撃てる弾+2発。'], ['x_through', '二枚抜き', '🔱', 'rare', { x_through: 1 }, '敵を2体まで貫通する。'], ['x_last', '決め弾', '💥', 'epic', { x_last: 1 }, '最後の1発のダメージ+100%。'], ['x_quick', '引き金さばき', '⏩', 'rare', { x_quick: 1 }, '発射間隔が0.2秒から0.14秒になる。'], ['x_back', '撃破リロード', '♻️', 'epic', { x_back: 1 }, 'この弾で敵を倒すと、撃てる弾+1発。'], ['x_all', '撃ち切り', G.Icons && G.Icons.ch ? G.Icons.ch('rapid:all', '🎇') : '🎇', 'epic', { x_all: 1 }, '照準ボタンで残りの弾を一気に撃つ。']],
    cloak: [['x_assassin', '暗殺術', '🗡️', 'epic', { x_assassin: 1 }, '透明中の最初の一撃の会心ダメージ+100%。'], ['x_speed', '影走り', '🏃', 'uncommon', { x_speed: 1 }, '透明中、移動速度+30%。'], ['x_heal', '影の癒し', '💚', 'rare', { x_heal: 1 }, '透明中、毎秒最大HPの1.2%回復。'], ['x_smoke', '煙幕', '💨', 'rare', { x_smoke: 1 }, '使用時、足元に6秒間の煙幕を張る（半径5m）。']],
    overdrive: [['x_rate', '厚い弾幕', '🔥', 'rare', { x_rate: 1 }, '追加の弾が左右2発ずつになる。'], ['x_dmg', '強装弾', '🎯', 'rare', { x_dmg: 1 }, '追加の弾のダメージが40%から60%になる。'], ['x_reload', '全弾リロード', '♻️', 'rare', { x_reload: 1 }, '使用時、全ての武器のマガジンが全回復する。'], ['oc_haste', '突撃', '👟', 'uncommon', { oc_haste: 1 }]],
    blades: [['x_more', '刃の追加', '🌀', 'rare', { x_more: 1 }, '刃の数+3。'], ['x_wide', '大旋風', '⭕', 'uncommon', { x_wide: 1 }, '刃の回転半径+1.5m。'], ['oh_burn', '炎の刃', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', '氷の刃', '❄️', 'uncommon', { oh_frost: 1 }], ['x_rasp', '削り刃', '⚙️', 'epic', { x_rasp: 1 }, '命中時、防御ダウン4%（重複で最大20%・4秒）。']],
    leap: [['x_far', '大跳躍', '🦘', 'uncommon', { x_far: 1 }, '跳躍距離+40%。'], ['oh_stun', '痺れる着地', '💫', 'rare', { oh_stun: 1 }], ['oc_shield', '着地の構え', '🛡️', 'uncommon', { oc_shield: 1 }], ['oh_burn', '炎の着地', '🔥', 'uncommon', { oh_burn: 1 }], ['charges', '連続跳躍', '🦵', 'epic', { charges: 1 }, 'チャージ数+1。']],
    mark: [['x_spread', '伝染する刻印', '🦠', 'legendary', { x_spread: 1 }, '刻印された敵を倒すと、近くの敵3体に刻印が移る。'], ['x_multi', '多重刻印', '🎯', 'epic', { x_multi: 1 }, '狙った敵の近くの敵2体にも刻印する。'], ['x_heal', '処刑の糧', '💚', 'uncommon', { x_heal: 1 }, '刻印された敵を倒すとHPを4.5回復。'], ['oc_dmg', '狩人の昂り', '⚔️', 'uncommon', { oc_dmg: 1 }]],
    sk_rift: [['x_long', '長い裂け目', '📏', 'rare', { x_long: 1 }, '裂け目の長さ+50%。'], ['x_twin', '十字斬り', '✂️', 'legendary', { x_twin: 1 }, '裂け目を十字に2本作る。'], ['x_linger', '残る裂け目', '⏳', 'uncommon', { x_linger: 1 }, '裂け目の持続時間+3秒。']],
    sk_shadow: [['x_three', '三つ身', '👥', 'legendary', { x_three: 1 }, '分身が3体になる。'], ['x_strong', '濃い影', '🌑', 'rare', { x_strong: 1 }, '分身の攻撃が本体の75%になる。'], ['x_long', '長い影', '⏳', 'uncommon', { x_long: 1 }, '分身の持続時間+5秒。']],
    sk_scale: [['x_heal', '天秤の慈悲', '💚', 'rare', { x_heal: 1 }, '肩代わりさせたダメージの6%を回復する。'], ['x_long', '長い祈り', '⏳', 'uncommon', { x_long: 1 }, '効果時間+3秒。'], ['x_wide', '広い天秤', '⭕', 'rare', { x_wide: 1 }, '肩代わりさせる範囲+6m。']],
    ult_bell: [['x_four', '四度目の鐘', '🔔', 'legendary', { x_four: 1 }, '鐘を4回鳴らせる。'], ['x_heal', '清めの鐘', '💚', 'rare', { x_heal: 1 }, '鐘が鳴るたびに最大HPの1.5%を回復。']],
    ult_godfall: [['x_long', '長い降臨', '⏳', 'rare', { x_long: 1 }, '効果時間+5秒。'], ['x_nova', '降臨の光', '✨', 'epic', { x_nova: 1 }, '発動時、周囲15mの敵に600ダメージ。']],
    toxic: [['x_virulent', '猛毒', '☠️', 'epic', { x_virulent: 1 }, '霧の毒の蓄積+100%。'], ['oh_mark', '腐食', '🎯', 'epic', { oh_mark: 1 }], ['oh_frost', '麻痺毒', '❄️', 'uncommon', { oh_frost: 1 }], ['x_drift', '風下', '🌬️', 'rare', { x_drift: 1 }, '霧が放った向きへ毎秒1.5m流れる。']],
    ricostorm: [['x_dmg', '跳弾強化', '🎯', 'rare', { x_dmg: 1 }, '効果中、与ダメージ+20%。'], ['x_rate', '連鎖速射', '🔁', 'rare', { x_rate: 1 }, '効果中、連射速度+25%。'], ['oc_ammo', 'リロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_haste', '跳ね回る足', '👟', 'uncommon', { oc_haste: 1 }]],
    grasp: [['x_crush', '握り潰し', '✊', 'epic', { x_crush: 1 }, '拘束が終わる時に握り潰す（128ダメージの爆発）。'], ['oh_poison', '腐る手', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', '呪縛', '🎯', 'epic', { oh_mark: 1 }], ['x_drag', '引きずり込み', '🪝', 'epic', { x_drag: 1 }, '拘束した敵を中心へ集める。']],
    holynova: [['x_heal', '大きな癒し', '💚', 'rare', { x_heal: 1 }, '回復量+100%。'], ['oc_shield', '光の盾', '🛡️', 'uncommon', { oc_shield: 1 }], ['oh_stun', '目眩まし', '💫', 'rare', { oh_stun: 1 }], ['x_sanct', '聖地', '☀️', 'epic', { x_sanct: 1 }, '足元に5秒間の聖なる場を残して敵を焼き続ける。'], ['x_dawn', '朝日', '✨', 'rare', { x_dawn: 1 }, '最大までためて放つと、範囲内の自分と仲間の状態異常を解除して8秒間のオーバーシールド+30。']],
    summon: [['x_more', '軍勢', '💀', 'legendary', { x_more: 1 }, 'スケルトン+3体。'], ['x_explode', '骨爆弾', '💥', 'rare', { x_explode: 1 }, 'スケルトンが消える時に爆発する（85ダメージ）。'], ['oh_burn', '業火の骸', '🔥', 'uncommon', { oh_burn: 1 }]],
    harvest: [['x_thresh', '刈り取り', '⚰️', 'epic', { x_thresh: 1 }, '即死させるHPの基準+15%。'], ['x_heal', '魂の滋養', '💚', 'uncommon', { x_heal: 1 }, '1体ごとの回復量+2。'], ['x_reset', '豊作', '🌾', 'epic', { x_reset: 1 }, '3体以上刈り取るとクールタイム-50%。'], ['oc_dmg', '魂の高揚', '⚔️', 'uncommon', { oc_dmg: 1 }], ['x_named', '名指し', '☝️', 'legendary', { x_named: 1 }, '最大までためて放つと、HP15%以下の精鋭と強敵も即死させる。']],
    magnet: [['x_pull', '強磁場', '🧲', 'uncommon', { x_pull: 1 }, '引き寄せ時間+1秒。'], ['oh_shock', '電磁', '⚡', 'rare', { oh_shock: 1 }], ['oh_burn', '焼夷磁力弾', '🔥', 'uncommon', { oh_burn: 1 }], ['x_twin', '二段爆発', '💥', 'epic', { x_twin: 1 }, '0.6秒後にもう一度爆発する（ダメージ60%）。'], ['x_scrap', '鉄くず', '⚙️', 'epic', { x_scrap: 1 }, '最大までためて撃つと、引き寄せる間は範囲内の敵の投射物も吸い込んで消す。']],
    haste: [['x_dodge', '身のこなし', '🛡️', 'rare', { x_dodge: 1 }, '効果中、被ダメージ-12%。'], ['x_reload', '速射の構え', '♻️', 'uncommon', { x_reload: 1 }, '効果中、リロード速度+50%・連射速度+15%。'], ['x_jump', 'ハイジャンプ', '🦘', 'uncommon', { x_jump: 1 }, '効果中、ジャンプ力+30%。'], ['oc_heal', '息継ぎ', '💚', 'uncommon', { oc_heal: 1 }]],
    rewind: [['x_heal', '巻き戻しの癒し', '💚', 'rare', { x_heal: 1 }, '巻き戻り時に最大HPの6%を回復。'], ['x_nova', '時の爆縮', '💥', 'rare', { x_nova: 1 }, '元いた場所で爆発（半径5m・102ダメージ）。'], ['x_time', '長い巻き戻し', '⏪', 'uncommon', { x_time: 1 }, '巻き戻る時間+2秒。'], ['oc_shield', '時の殻', '🛡️', 'uncommon', { oc_shield: 1 }]],
    lunge: [['x_vamp', '鮮血', '🩸', 'rare', { x_vamp: 1 }, '回復率+2.5%。回復上限が最大HPの5%から8%に上がる。'], ['x_cleave', '薙ぎ払い', '🗡️', 'rare', { x_cleave: 1 }, '周囲4mの敵にも60%のダメージ。'], ['oh_stun', '踏み込み', '💫', 'rare', { oh_stun: 1 }], ['x_reset', '連撃', '🔁', 'legendary', { x_reset: 1 }, '斬撃で倒すとクールタイムをリセット。']],
    warcry: [['x_rally', '鼓舞', '📯', 'rare', { x_rally: 1 }, '効果中、与ダメージ+20%。'], ['x_long', '畏怖', '😱', 'uncommon', { x_long: 1 }, '恐怖時間+2秒。'], ['oc_heal', '雄叫びの癒し', '💚', 'uncommon', { oc_heal: 1 }], ['oc_shield', '戦士の気迫', '🛡️', 'uncommon', { oc_shield: 1 }]],
    arrowrain: [['oh_poison', '毒矢', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_burn', '火矢', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', '氷矢', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_stun', '縫い止め', '💫', 'rare', { oh_stun: 1 }]],
    quake: [['x_after', '余震', '🌋', 'legendary', { x_after: 1 }, '1秒後にもう一度揺れる。'], ['x_long', '激震', '💫', 'rare', { x_long: 1 }, 'スタン時間+1.5秒。'], ['oh_mark', '断層', '🎯', 'epic', { oh_mark: 1 }], ['oh_burn', '溶岩噴出', '🔥', 'rare', { oh_burn: 1 }], ['x_sink', '地盤沈下', '🐌', 'rare', { x_sink: 1 }, '最大までためて放つと、当たった敵の移動速度-40%（5秒）。ボスには無効。']],
    icespear: [['x_triple', '氷の三叉', '🧊', 'legendary', { x_triple: 1 }, '扇状に3本放つ。'], ['x_deep', '永久凍結', '❄️', 'uncommon', { x_deep: 1 }, '凍結時間+1秒。'], ['oh_blast', '氷の炸裂', '💥', 'rare', { oh_blast: 1 }], ['oh_mark', '凍傷', '🎯', 'epic', { oh_mark: 1 }], ['x_icicle', '氷柱', '💠', 'rare', { x_icicle: 1 }, '最大までためて放つと、刺さった場所に氷柱が残る。2秒後に砕けて半径3mの敵に60%のダメージを与えて氷を付与する。']],
    waterbolt: [['x_triple', '三連水弾', '💧', 'legendary', { x_triple: 1 }, '扇状に3つ放つ。'], ['oh_stun', '水圧', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '濡れ衣', '🎯', 'epic', { oh_mark: 1 }], ['x_puddle', '水たまり', '🌊', 'rare', { x_puddle: 1 }, '最大までためて撃つと、当たった場所に6秒間の水たまりが残る。中の敵に水を付与し続ける。']],
    whirlpool: [['x_wide', '大渦', '🌀', 'rare', { x_wide: 1 }, '渦の範囲+30%。'], ['oh_frost', '冷たい渦', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_mark', '渦の目', '🎯', 'epic', { oh_mark: 1 }], ['x_spout', '水柱', '💧', 'epic', { x_spout: 1 }, '渦が消える時に中の敵を打ち上げて85ダメージ。']],
    fireball: [['x_triple', '三連火球', '🌞', 'legendary', { x_triple: 1 }, '扇状に3つ放つ。'], ['x_napalm', '焼夷', '🔥', 'rare', { x_napalm: 1 }, '爆発地点に4秒間燃える炎を残す。'], ['oh_stun', '爆風', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '焼き印', '🎯', 'epic', { oh_mark: 1 }], ['x_tail', '火の尾', '☄️', 'rare', { x_tail: 1 }, '最大までためて放つと、火球が飛んだ道に3秒間燃える炎が残る。']],
    thornarmor: [['x_harden', '硬い殻', '🛡️', 'rare', { x_harden: 1 }, '被ダメージ軽減+12%。'], ['x_reflect', '鋭いトゲ', '🌵', 'epic', { x_reflect: 1 }, '反射ダメージ+100%。'], ['x_heal', '樹液', '💚', 'uncommon', { x_heal: 1 }, '効果中、毎秒HP0.9回復。'], ['oc_shield', '樹皮', '🛡️', 'uncommon', { oc_shield: 1 }]],
    groundpound: [['x_pile', '大地の共鳴', '🔨', 'rare', { x_pile: 1 }, 'パイルドライバーのクールタイム短縮+3秒。'], ['x_full', '全周', '⭕', 'rare', { x_full: 1 }, '亀裂を全方位に走らせる。'], ['x_stun', '地割れ', '💫', 'uncommon', { x_stun: 1 }, 'スタン時間+1.2秒。'], ['oh_burn', '溶岩割り', '🔥', 'uncommon', { oh_burn: 1 }], ['x_heave', 'せり上がり', '⛰️', 'rare', { x_heave: 1 }, '最大までためて放つと、当たった敵を打ち上げて落ちた時に50%のダメージ。飛行中の敵・ボス・強敵には無効。']],
    anchorstorm: [['x_more', '鎖の嵐', '⛓️', 'rare', { x_more: 1 }, '鎖の本数+4。'], ['x_slam', '引き寄せ爆', '💥', 'epic', { x_slam: 1 }, '引き寄せた後、自分の周囲で爆発（半径4m・85ダメージ）。'], ['oh_mark', '鎖の刻印', '🎯', 'epic', { oh_mark: 1 }], ['x_tie', '数珠つなぎ', '📿', 'epic', { x_tie: 1 }, '最大までためて放つと、引き寄せた敵を5秒間つなぐ。1体へのダメージの25%がほかの全員にも入る。']],
    sk_pile: [['x_deep', '深く穿つ', '🔩', 'epic', { x_deep: 1 }, '防御ダウン+25%。'], ['x_linger', '残る杭', '⏳', 'epic', { x_linger: 1 }, '防御ダウンの時間+4秒。']],
    sk_wire: [['charges', '予備のワイヤー', '🧵', 'epic', { charges: 1 }, 'チャージ数+1。'], ['oh_poison', '毒塗りのワイヤー', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_mark', '食い込むワイヤー', '🎯', 'epic', { oh_mark: 1 }]],
    sk_mortar: [['charges', '予備の砲弾', '➕', 'epic', { charges: 1 }, 'チャージ数+1。'], ['oh_burn', '焼夷弾', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_stun', '衝撃弾', '💫', 'rare', { oh_stun: 1 }]],
    sk_acid: [['x_wide', '広がる雨', '⭕', 'uncommon', { x_wide: 1 }, '半径+2m。'], ['x_thick', '濃い酸', '🧪', 'epic', { x_thick: 1 }, '防御ダウン+25%。']],
    sk_rushcut: [['x_far', '疾風', '💨', 'uncommon', { x_far: 1 }, '駆け抜ける距離+3m。'], ['x_wake', 'かまいたち', '🌪️', 'epic', { x_wake: 1 }, '0.6秒後、通った跡をもう一度斬る（ダメージ40%）。'], ['x_zan', '残心', '🧘', 'uncommon', { x_zan: 1 }, '駆け抜けた後3秒間、被ダメージ-24%。']],
    sk_shieldrush: [['x_far', '猛進', '🐗', 'uncommon', { x_far: 1 }, '突進する距離+3m。'], ['x_slam', '壁打ち', '🧱', 'epic', { x_slam: 1 }, 'ノックバックした敵が壁にぶつかると、もう一度ダメージを与えてスタン+1秒。'], ['x_guard', '鉄壁の構え', '🛡️', 'rare', { x_guard: 1 }, '正面からの被ダメージ軽減+12%。突進の後2秒間も続く。'], ['oc_shield', '鉄の覚悟', '🔰', 'uncommon', { oc_shield: 1 }], ['x_ram', '破城槌', '🔨', 'epic', { x_ram: 1 }, '最大までためると、突進中は全方向の被ダメージ-48%。ぶつかった敵のシールドも全て壊す。']],
    flight: [['x_dive', '急降下爆撃', '☄️', 'epic', { x_dive: 1 }, '着地時に衝撃波（半径6m・119ダメージ）。'], ['x_sky', '天空の射手', '🎯', 'rare', { x_sky: 1 }, '効果中、与ダメージ+25%。'], ['oc_shield', '風の守り', '🛡️', 'uncommon', { oc_shield: 1 }], ['oc_haste', '追い風', '👟', 'uncommon', { oc_haste: 1 }]],
    sk_net: [['oh_poison', '毒網', '☠️', 'uncommon', { oh_poison: 1 }], ['oh_shock', '電気網', '⚡', 'rare', { oh_shock: 1 }], ['x_crumble', '刺し網', '🪝', 'epic', { x_crumble: 1 }, '当たった敵に防御ダウン20%（6秒）。']],
    sk_rail: [['oh_burn', '赤熱弾', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_stun', '重金属弾', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '徹甲弾', '🎯', 'epic', { oh_mark: 1 }]],
    // ---- ultimates ----
    ult_bastion: [['x_fort', '金剛', '🏰', 'rare', { x_fort: 1 }, '被ダメージ軽減+10%。'], ['x_thorns', '反撃の城塞', '🌵', 'legendary', { x_thorns: 1 }, '効果中に攻撃してきた敵へ本来受けるダメージの200%を返す。'], ['x_regen', '癒しの城塞', '💚', 'rare', { x_regen: 1 }, '毎秒回復+0.6%（最大HP比）。'], ['x_nova', '城塞崩し', '💥', 'rare', { x_nova: 1 }, '発動時、周囲8mの敵をノックバックする（150ダメージ）。']],
    ult_meteor: [['x_more', '流星雨', '🌠', 'legendary', { x_more: 1 }, '隕石+5個。'], ['x_crater', '溶岩原', '🔥', 'rare', { x_crater: 1 }, '落下地点に5秒間燃える炎を残す。'], ['oh_stun', '衝突の衝撃', '💫', 'rare', { oh_stun: 1 }]],
    ult_timestop: [['x_free', '静止した世界', '🗡️', 'epic', { x_free: 1 }, '効果中、与ダメージ+35%。'], ['x_heal', '静寂の癒し', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの1.2%回復。'], ['oc_ammo', '時のリロード', '♻️', 'uncommon', { oc_ammo: 1 }]],
    ult_berserk: [['x_iron', '不動', '🛡️', 'rare', { x_iron: 1 }, '効果中、被ダメージ-24%。'], ['x_rage', '鬼気', '😡', 'epic', { x_rage: 1 }, '効果中、与ダメージ+40%。']],
    ult_blackhole: [['x_tear', '虚無の牙', '🌀', 'rare', { x_tear: 1 }, '吸い込んでいる間も毎秒80ダメージ。'], ['x_crush', '特異点', '🕳️', 'epic', { x_crush: 1 }, '大爆縮のダメージ+60%。'], ['oh_mark', '歪む装甲', '🎯', 'epic', { oh_mark: 1 }]],
    ult_judgement: [['x_twice', '再審', '⚡', 'legendary', { x_twice: 1 }, '1秒後にもう一度落雷する。'], ['x_stun', '天の怒り', '💫', 'rare', { x_stun: 1 }, 'スタン時間+1.5秒。'], ['oh_mark', '裁きの刻印', '🎯', 'epic', { oh_mark: 1 }], ['x_cloud', '雷雲', '⛈️', 'epic', { x_cloud: 1 }, '最大までためて放つと、5秒間雷雲が残る。毎秒3体に25%の雷を落とす。']],
    ult_phoenix: [['x_rebirth', '不死鳥', '🐦', 'legendary', { x_rebirth: 1 }, '復活時のHP+50%（全回復）・復活時の爆発ダメージ+100%。'], ['x_heal', '再生の炎', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの0.6%回復。'], ['oc_shield', '炎の衣', '🛡️', 'uncommon', { oc_shield: 1 }]],
    ult_armory: [['x_dmg', '強化弾頭', '💥', 'rare', { x_dmg: 1 }, '効果中、与ダメージ+25%。'], ['x_rate', 'ターボ', '🔁', 'rare', { x_rate: 1 }, '効果中、連射速度+25%。'], ['oc_haste', '突撃', '👟', 'uncommon', { oc_haste: 1 }]],
    ult_legion: [['x_more', '大軍勢', '💀', 'legendary', { x_more: 1 }, 'スケルトン+5体。'], ['x_explode', '骨爆弾', '💥', 'rare', { x_explode: 1 }, 'スケルトンが消える時に爆発する（150ダメージ）。']],
    ult_tsunami: [['x_second', '高波', '🌊', 'legendary', { x_second: 1 }, '0.8秒後に二の波が来る。'], ['oh_frost', '凍てつく潮', '❄️', 'uncommon', { oh_frost: 1 }], ['oh_stun', '溺れる', '💫', 'rare', { oh_stun: 1 }], ['x_ebb', '引き波', '⏪', 'epic', { x_ebb: 1 }, '波が通った後、当たった敵を手前へ引き戻す。ボスと強敵には無効。']],
    ult_cryo: [['x_shatter', '砕ける氷河', '💠', 'legendary', { x_shatter: 1 }, '1.5秒後、巻き込んだ敵が砕けて同じダメージをもう一度受ける。'], ['x_armor', '氷の鎧', '🛡️', 'rare', { x_armor: 1 }, '発動後8秒間、被ダメージ-24%。'], ['oh_mark', '凍傷', '🎯', 'epic', { oh_mark: 1 }], ['x_iceage', '氷河期', '🏔️', 'rare', { x_iceage: 1 }, '最大までためて放つと、範囲内の敵は凍結が解けた後も移動速度-30%（6秒）。ボスにも有効。']],
    ult_inferno: [['x_heal', '浄火', '💚', 'rare', { x_heal: 1 }, '効果中、毎秒最大HPの0.6%回復。'], ['x_end', '大爆炎', '💥', 'epic', { x_end: 1 }, '終了時に大爆発（半径12m・400ダメージ）。'], ['oh_mark', '焼き印', '🎯', 'epic', { oh_mark: 1 }]],
    ult_shadow: [['x_lethal', '致命', '🗡️', 'epic', { x_lethal: 1 }, '効果中、会心ダメージ+50%。'], ['x_speed', '影走り', '🏃', 'uncommon', { x_speed: 1 }, '効果中、移動速度+30%。']],
    ult_orbital: [['x_track', '追尾演算', '🛰️', 'rare', { x_track: 1 }, '光線が照準へ素早く追従する。'], ['oh_burn', '焦土', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_mark', '照準刻印', '🎯', 'epic', { oh_mark: 1 }], ['x_twin', '二本目の光線', '🔦', 'legendary', { x_twin: 1 }, '細い光線がもう1本出て近くの敵を追う。ダメージは50%。']],
    ult_sanctuary: [['x_heal', '大結界', '💚', 'rare', { x_heal: 1 }, '毎秒回復+0.8%（最大HP比）。'], ['x_follow', '聖者の歩み', '🚶', 'legendary', { x_follow: 1 }, '結界が自分についてくる。'], ['oc_shield', '聖なる盾', '🛡️', 'uncommon', { oc_shield: 1 }]],
    ult_bloodstorm: [['x_ls', '血の奔流', '🩸', 'rare', { x_ls: 1 }, '回復率+3%。回復上限が最大HPの5%から8%に上がる。'], ['x_over', '血の鎧', '🛡️', 'epic', { x_over: 1 }, '最大HPを超えた回復量を8秒間持続するオーバーシールドに変換（最大120）。'], ['oh_poison', '毒の血', '☠️', 'uncommon', { oh_poison: 1 }]],
    ult_overcharge: [['x_power', '魔力全開', '🔮', 'epic', { x_power: 1 }, '効果中、スキルダメージ+30%。'], ['oc_ammo', 'フルリロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_heal', '充電回復', '💚', 'uncommon', { oc_heal: 1 }]],
    ult_titan: [['x_stomp', '地響き', '🌋', 'epic', { x_stomp: 1 }, '効果中、1.5秒ごとに周囲8mへ衝撃（80ダメージ・0.4秒スタン）。スタンはボスと強敵には無効。'], ['x_heal', '巨人の生命', '💚', 'rare', { x_heal: 1 }, '発動時、最大HPの9%を回復。'], ['x_iron', '岩肌', '🛡️', 'rare', { x_iron: 1 }, '被ダメージ軽減+12%。']],
    ult_bladestorm: [['x_wide', '大旋風', '⭕', 'uncommon', { x_wide: 1 }, '刃の回転半径+1.5m。'], ['oh_burn', '炎の刃', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_frost', '氷の刃', '❄️', 'uncommon', { oh_frost: 1 }]],
    ult_execution: [['x_thresh', '裁きの線', '⚖️', 'epic', { x_thresh: 1 }, '即死させるHPの基準+10%。'], ['x_dmg', '重罰', '💥', 'rare', { x_dmg: 1 }, '最大HP割合ダメージ+10%（ボス・強敵+2.4%）。'], ['x_refund', '断罪の連鎖', '🔁', 'epic', { x_refund: 1 }, '倒した敵1体につき、アルティメットのクールタイム-3秒。']],
    ult_train: [['oh_burn', '焼夷榴弾', '🔥', 'uncommon', { oh_burn: 1 }], ['oh_stun', '地響き', '💫', 'rare', { oh_stun: 1 }], ['oh_mark', '鎧通し', '🎯', 'epic', { oh_mark: 1 }]],
    ult_satchel: [['x_twin', '予備のかばん', '🎒', 'epic', { x_twin: 1 }, '2つ目の爆薬を隣に投げる。ダメージは60%。'], ['x_pull', '誘引', '🌀', 'rare', { x_pull: 1 }, '爆発の1秒前から範囲内の敵を引き寄せる。ボスと強敵には無効。'], ['x_fire', '残り火', '🔥', 'rare', { x_fire: 1 }, '爆発した場所の半径6mが5秒間燃える。'], ['x_early', '手動起爆', '⏱️', 'uncommon', { x_early: 1 }, '設置後にもう一度押すとその場で起爆する。']],
    ult_bandolier: [['x_more', '満載の弾帯', '💣', 'epic', { x_more: 1 }, '投げる数+4個。'], ['x_short', '短い導火線', '⏱️', 'rare', { x_short: 1 }, '導火線-0.4秒。爆発の間隔-50%。']],
  };
  // more uniques (2026-12): one line a skill, the same form with the most it stacks to as a 7th item (1 when left out)
  const UQ2 = {
    ult_barrage: [['x_quick', '即応射撃', '⏱️', 'uncommon', { x_quick: 1 }, '着弾までの時間が2秒から1秒になる。'], ['x_frag', '大型榴弾', '💥', 'uncommon', { x_frag: 1 }, '砲弾1発の爆発の半径+50%。'], ['x_pin', '制圧', '🐌', 'uncommon', { x_pin: 1 }, '砲弾の鈍化が移動速度-60%・2秒になる。'], ['x_fire', '焼夷砲弾', '🔥', 'rare', { x_fire: 1 }, '砲弾の落下地点に3秒間燃える炎を残す。'], ['oh_mark', '弾着観測', '🎯', 'epic', { oh_mark: 1 }], ['x_creep', '移動弾幕', '➡️', 'epic', { x_creep: 1 }, '砲撃の範囲が近くの敵を追って毎秒3mで動く。'], ['x_final', '止めの一発', '☄️', 'legendary', { x_final: 1 }, '砲撃の最後に範囲全体へ砲弾3発分の大きな1発が落ちる。'], ['x_radio', '無線手', '📻', 'epic', { x_radio: 1 }, '砲撃で倒した敵1体につき、クールタイム-2秒。']],
    ult_breach: [['x_run', '轢き潰し', '🦏', 'rare', { x_run: 1 }, '突進でぶつかった敵を1.5秒スタン。ボスには無効。'], ['oc_ammo', '駆け込みリロード', '♻️', 'uncommon', { oc_ammo: 1 }], ['x_after', '余勢', '👟', 'uncommon', { x_after: 1 }, '叩きつけの後3秒間、移動速度+25%。'], ['x_trail', '火の跡', '🔥', 'rare', { x_trail: 1 }, '走った跡に3秒間燃える炎を残す。'], ['x_mom', '勢いのまま', '💪', 'rare', { x_mom: 1 }, '突進でぶつかった敵1体につき、叩きつけのダメージ+15%。'], ['x_launch', '突き上げ', '⤴️', 'epic', { x_launch: 1 }, '叩きつけが敵を打ち上げ、被ダメージ+60%の刻印（3秒）を付与。ボスと強敵には無効。'], ['x_twice', '二段叩き', '👊', 'legendary', { x_twice: 1 }, '叩きつけた後もう一度叩きつけ、同じダメージの衝撃波を範囲+50%で出す。'], ['x_more', '止まらない', '⏩', 'epic', { x_more: 1 }, '突進中に敵を倒すと、突進の時間+1秒。']],
    ult_mark: [['x_more', '追加の標的', '➕', 'rare', { x_more: 1 }, '指定できる数+4体。', 2], ['x_slow', '足封じ', '🐌', 'uncommon', { x_slow: 1 }, '指定した敵は1.5秒間、移動速度-50%。ボスには無効。'], ['x_ammo', '弾の回収', '♻️', 'uncommon', { x_ammo: 1 }, '指定した敵を倒すと、構えている武器のマガジンを10%補充。'], ['x_weak', '弱点露出', '🩸', 'rare', { x_weak: 1 }, '指定した敵への会心ダメージ+40%。'], ['x_hunt', '狩りの時間', '⏳', 'epic', { x_hunt: 1 }, '指定した敵を倒すたび、効果時間+1秒。'], ['x_pierce', '徹甲指定', '🔩', 'rare', { x_pierce: 1 }, '指定した敵への攻撃が正面装甲を無視する。'], ['x_first', '一射一殺', '🎯', 'legendary', { x_first: 1 }, '指定した敵への最初の1発のダメージ+150%（敵ごとに1回）。'], ['x_chain', '連鎖指定', '🔗', 'legendary', { x_chain: 1 }, '指定した敵を倒すと、20m以内の未指定の敵1体に残り時間ごと指定が移る。']],
    ult_bandolier: [['x_aim', '狙い撒き', '🎯', 'uncommon', { x_aim: 1 }, '扇が狭くなって遠くまで届く。'], ['x_refill', '補充', '📦', 'uncommon', { x_refill: 1 }, '使用時、投擲物を1個補充。'], ['x_glue', '粘着', '🧲', 'rare', { x_glue: 1 }, 'グレネードが敵や床に貼り付く。'], ['x_chain', '誘爆', '💥', 'rare', { x_chain: 1 }, '爆発で倒した敵がもう一度小さく爆発する（半径3m・グレネードの半分のダメージ）。'], ['x_twice', '二投目', '🔁', 'legendary', { x_twice: 1 }, '1.5秒後に同じ数をもう一度投げる。']],
    ult_shadow: [['x_hush', '忍び足', '🤫', 'uncommon', { x_hush: 1 }, '効果中、銃声で敵が寄ってこない。'], ['x_first', '影打ち', '🌑', 'rare', { x_first: 1 }, '効果中、敵ごとに最初の一撃のダメージ+100%。'], ['x_after', '残像', '👤', 'epic', { x_after: 1 }, '発動地点に囮が残って効果が切れるまで敵の注意を引く。'], ['x_pin', '影縫い', '🪡', 'rare', { x_pin: 1 }, '効果中、背後から当てた敵を1秒スタン。同じ敵には2秒に1回・ボスと強敵には無効。'], ['x_walk', '影渡り', '🌘', 'epic', { x_walk: 1 }, '効果中に敵を倒すと、効果時間+1秒。']],
    ult_bell: [['x_linger', '余韻', '〰️', 'uncommon', { x_linger: 1 }, 'スタンが2秒から3秒になる。'], ['x_quick', '早鐘', '⏩', 'uncommon', { x_quick: 1 }, '鐘を鳴らせる間隔-50%。'], ['x_far', '響き渡る', '📢', 'rare', { x_far: 1 }, '壁の向こうの敵にも届く。'], ['x_crack', '割れ鐘', '💔', 'epic', { x_crack: 1 }, '鐘が当たった敵に防御ダウン20%（8秒）。'], ['x_toll', '最後の鐘', '⚰️', 'rare', { x_toll: 1 }, '鐘で倒した敵が周囲5mに爆発を起こす（120ダメージ）。']],
    ult_berserk: [['x_reload', '止まらぬ手', '🔄', 'uncommon', { x_reload: 1 }, '効果中、リロード速度+50%。'], ['x_trample', '踏み荒らし', '🦶', 'rare', { x_trample: 1 }, '効果中、ぶつかった敵をノックバックする。ボスと強敵には無効。'], ['x_roar', '鬼の咆哮', '📣', 'rare', { x_roar: 1 }, '発動時、周囲8mの敵をノックバックして1.5秒スタン。ボスと強敵には無効。'], ['x_zeal', '血気', '🩸', 'epic', { x_zeal: 1 }, '効果中に敵を倒すと、効果時間+0.5秒。'], ['x_rakshasa', '羅刹', '👺', 'epic', { x_rakshasa: 1 }, '効果中、失ったHPの割合の半分だけ与ダメージ上昇（HPが半分なら+25%）。']],
    ult_godfall: [['x_swift', '神速', '💨', 'uncommon', { x_swift: 1 }, '効果中、ジャンプ力+30%・移動速度がさらに+20%。'], ['x_awe', '神威', '✴️', 'rare', { x_awe: 1 }, '効果中、5m以内に近づいた敵は移動速度-40%。'], ['x_halo', '後光', '🌞', 'rare', { x_halo: 1 }, '効果中にスキルを使うたび、周囲5mに光の衝撃波（80ダメージ）。'], ['x_ascend', '昇天の一撃', '🌅', 'epic', { x_ascend: 1 }, '効果終了時、周囲15mの敵に600ダメージ。']],
    ult_bombrun: [['x_burn', '焼夷ロケット', '🔥', 'rare', { x_burn: 1 }, '着弾した場所が3秒間燃える。'], ['x_fill', '満タン離陸', '🔋', 'uncommon', { x_fill: 1 }, '使った時と終わった時に燃料が最大まで回復。'], ['x_more', '追加弾薬', '📦', 'epic', { x_more: 1 }, '撃てるロケットが12発から18発になる。'],
      ['x_wide', '大型弾頭', '💥', 'rare', { x_wide: 1 }, 'ロケットの爆発半径+40%。'], ['x_plate', '空中装甲', '🧱', 'rare', { x_plate: 1 }, '爆撃中、被ダメージ-40%。'], ['x_supply', '補給無線', '📻', 'epic', { x_supply: 1 }, 'ロケットで敵を1体倒すごとにクールタイム-3秒。'],
      ['x_long', '延長飛行', '⏳', 'epic', { x_long: 1 }, 'ロケットで敵を1体倒すごとに0.5秒延長し、ロケット+1発。延長は最大4秒。'], ['x_ap', '徹甲ロケット', '🔩', 'rare', { x_ap: 1 }, '精鋭・強敵・ボスへのダメージ+30%。'], ['x_carpet', '左右同時発射', '🎇', 'legendary', { x_carpet: 1 }, '1発ごとに左右へダメージ45%の小型ロケットも撃つ。'],
      ['x_nuke', '大型爆弾', '💣', 'legendary', { x_nuke: 1 }, '最後のロケットを撃った直後、照準の先へ爆弾を落とす（半径10m・ロケット5発分のダメージ）。']],
    // (作業用ロボット: js/engrobot.js)
    ult_robot: [['x_plate', '追加装甲', '🛡️', 'uncommon', { x_plate: 1 }, 'ロボットのHP+50%。'], ['x_arm', '大型の腕', '🦾', 'uncommon', { x_arm: 1 }, '叩きつけの範囲+40%。'], ['x_burn', '焼夷機関砲', '🔥', 'rare', { x_burn: 1 }, '機関砲の弾が敵を炎上させる。'],
      ['x_flame', '火炎放射器', '♨️', 'epic', { x_flame: 1 }, '叩きつけるたびに前方6mを焼く。ダメージは叩きつけの40%。'], ['x_eject', '緊急脱出', '🚪', 'rare', { x_eject: 1 }, 'ロボットが壊れるとHPが30%回復。'], ['x_salv', '資源回収', '⚙️', 'rare', { x_salv: 1 }, '搭乗中、敵を倒した時のスクラップ+100%。'],
      ['x_pod', 'ミサイルポッド', '🚀', 'epic', { x_pod: 1 }, '2秒ごとに近くの敵へミサイルを4発撃つ。1発ごとに半径2mへ機関砲4発分のダメージ。'], ['x_twin', '二門目', '🔫', 'epic', { x_twin: 1 }, '機関砲が2門になる。ダメージ+50%。'], ['x_field', '現地改造', '🔧', 'epic', { x_field: 1 }, '乗り込んだ時、周囲15mの機械を1段改造する。'],
      ['x_boom', '突撃自爆', '💥', 'epic', { x_boom: 1 }, '終わりにロボットが爆発する。半径8mへ叩きつけ4回分のダメージ。'], ['x_auto', '自動操縦', '🛰️', 'legendary', { x_auto: 1 }, '降りた後も8秒間、ロボットが1人で戦う。壊れた時は無効。']],
    ult_overcharge: [['x_volt', '迅雷', '⚡', 'uncommon', { x_volt: 1 }, '効果中、移動速度+20%。'], ['x_burst', '一斉放電', '🌩️', 'rare', { x_burst: 1 }, '発動時、周囲8mに雷撃（100ダメージ）が走って近くの敵2体へ連鎖する。'], ['x_surplus', '余剰電力', '🔌', 'rare', { x_surplus: 1 }, '効果中にスキルを使うたび、近くの敵1体に雷が落ちる（60ダメージ）。'], ['x_amp', '出力全開', '💢', 'epic', { x_amp: 1 }, '効果中、スキルの範囲+30%。'], ['x_rapid', '急速充電', '🔋', 'epic', { x_rapid: 1 }, '効果中にスキルで敵を倒すと、このアルティメットのクールタイム-2秒。']],
    ult_armory: [['x_cool', '冷えた銃身', '🧊', 'uncommon', { x_cool: 1 }, '効果中、反動と拡散-50%。'], ['x_ap', '鋼芯弾', '🔩', 'rare', { x_ap: 1 }, '効果中、弾が敵を1体貫通する。火炎放射器には無効。'], ['x_swap', '持ち替え無用', '🔄', 'rare', { x_swap: 1 }, '使用時、ほかの銃のマガジンも全回復。効果中は持ち替えの時間-50%。'], ['x_boom', '爆ぜる弾', '💥', 'epic', { x_boom: 1 }, '効果中、5発ごとに小さく爆発する弾が出る（半径2.5m・与ダメージの50%）。火炎放射器には無効。'], ['x_storm', '尽きぬ弾雨', '🌪️', 'epic', { x_storm: 1 }, '効果中に敵を倒すたび、効果時間+0.5秒。']],
    ult_timestop: [['x_walk', '自由な歩み', '👣', 'uncommon', { x_walk: 1 }, '効果中、移動速度+30%。'], ['x_after', '余波', '🐌', 'uncommon', { x_after: 1 }, '時が動いた後、敵は2秒間移動速度-50%。ボスと強敵には無効。'], ['x_shatter', '砕ける時', '💎', 'rare', { x_shatter: 1 }, '止まっている敵への近接攻撃が必ず会心になる。'], ['x_catch', '止まった弾', '✋', 'rare', { x_catch: 1 }, '止まっている敵の投射物は触れると消える。'], ['x_echo', '溜まる傷', '⏳', 'legendary', { x_echo: 1 }, '止まっている間に与えたダメージの30%が時が動いた瞬間にもう一度入る。']],
    ult_legion: [['x_poison', '骨の毒', '☠️', 'uncommon', { x_poison: 1 }, 'スケルトンの攻撃が毒を付与する。'], ['x_bow', '弓兵', '🏹', 'epic', { x_bow: 1 }, 'スケルトンの半分が弓を持って遠くから撃つ。'], ['x_shield', '盾持ち', '🛡️', 'rare', { x_shield: 1 }, 'スケルトンが盾を持って14m以内の敵の注意を引きつける。ボスと強敵には無効。'], ['x_cmd', '将の号令', '📯', 'rare', { x_cmd: 1 }, '自分が銃か近接で攻撃した敵をスケルトンが狙う。その敵へのスケルトンのダメージ+30%。'], ['x_rise', '死者の列', '⚰️', 'legendary', { x_rise: 1 }, '効果中に倒した敵がスケルトンとして1体加わり、残りの効果時間だけ戦う。']],
    ult_titan: [['x_step', '巨人の一歩', '🦶', 'rare', { x_step: 1 }, '効果中、移動速度+20%。ぶつかった敵をノックバックする。ノックバックはボスと強敵には無効。'], ['x_throw', '投げ飛ばし', '🤾', 'rare', { x_throw: 1 }, '効果中、近接を当てた敵を大きく吹き飛ばす。ぶつかった敵にも同じ攻撃の50%のダメージ。吹き飛ばしはボスと強敵には無効。'], ['x_reach', '巨人の腕', '🌙', 'rare', { x_reach: 1 }, '効果中、近接攻撃のリーチ+50%。'], ['x_crush', '踏み潰し', '💢', 'epic', { x_crush: 1 }, '効果中、1m以上の高さから降りると着地点に衝撃が出る（降りた高さ1mにつき40ダメージ・半径5m）。'], ['x_rift', '地走り', '🪨', 'legendary', { x_rift: 1 }, '効果中の重撃が前方へ地を走る衝撃を出す（長さ12m・重撃と同じダメージ）。']],
    ult_execution: [['x_quick', '即決', '⚡', 'uncommon', { x_quick: 1 }, '刻印から発動までが2秒から1秒になる。'], ['x_fear', '見せしめ', '😱', 'rare', { x_fear: 1 }, '断罪で倒れた敵の周囲5mの敵を2秒スタン。ボスには無効。'], ['x_sin', '罪の重さ', '⛓️', 'rare', { x_sin: 1 }, '刻印中に与えたダメージの30%が発動時に上乗せされる。'], ['x_again', '二度目の裁き', '⚖️', 'legendary', { x_again: 1 }, '発動の3秒後、生き残った敵にもう一度同じ断罪が下る。']],
    arrowrain: [['charges', '重ね撃ち', '🏹', 'epic', { charges: 1 }, 'チャージ数+1。'], ['x_pin', '釘付け', '📌', 'rare', { x_pin: 1 }, '矢の雨の中にいる敵は移動速度-40%。ボスと強敵には無効。'], ['x_chase', '追い矢', '🎯', 'epic', { x_chase: 1 }, '矢の雨が中の敵を追って毎秒2mで動く。'], ['x_pierce', '貫く矢', '🔩', 'rare', { x_pierce: 1 }, '矢の雨が敵の正面装甲とシールドを無視する。'], ['x_final', '止めの斉射', '☄️', 'epic', { x_final: 1 }, '最後に一斉に降って2秒分のダメージをまとめて与える。']],
    sk_pile: [['x_nail', '縫い付け', '🧷', 'rare', { x_nail: 1 }, '杭が当たった敵を後ろへ飛ばす。壁に当たると2秒スタン。ボスと強敵には無効。'], ['charges', '二本目', '➕', 'epic', { charges: 1 }, 'チャージ数+1。'], ['x_pierce', '貫通杭', '🗡️', 'rare', { x_pierce: 1 }, '杭が敵を貫いて線上の全員に当たる。周囲への衝撃は杭が止まった地点で起きる。'], ['x_weak', '弱点打ち', '🩸', 'rare', { x_weak: 1 }, '防御ダウン中の敵への会心率+20%。'], ['x_crack', '広がる亀裂', '💢', 'epic', { x_crack: 1 }, '防御ダウン中の敵が倒れると、周囲4mの敵に残り時間ごと防御ダウンが広がる。'], ['x_wedge', 'くさび', '🧨', 'rare', { x_wedge: 1 }, '最大までためて撃つと、2秒後に杭が破裂して周囲4mの敵に60%のダメージ。']],
    rewind: [['oc_ammo', '満タンのマガジン', '♻️', 'uncommon', { oc_ammo: 1 }], ['oc_haste', '時の加速', '👟', 'uncommon', { oc_haste: 1 }], ['x_shade', '時の影', '👤', 'epic', { x_shade: 1 }, '元いた場所に3秒間の囮が残る。'], ['x_wound', '巻き戻る傷', '🔁', 'rare', { x_wound: 1 }, '巻き戻り時、巻き戻した間の与ダメージの20%を周囲8mの敵に与える。'], ['x_again', '二度目の機会', '⏳', 'epic', { x_again: 1 }, '巻き戻り後4秒以内に最初に敵を倒した時、クールタイム-50%。']],
  };
  const descOf = (sm) => Object.keys(sm).map((k) => OH[k] || '').join('');
  const list = [];
  for (const s of [...G.SKILLS, ...G.ULTS]) {
    const ult = !!s.ult, p = s.p, head = `${s.icon}${s.name}：`;
    const mk = (key, name, icon, rarity, sm, desc, max) => list.push({ id: `sk_${s.id}_${key}`, name: `${name}（${s.name}）`, icon, rarity, cat: ult ? 'ult' : 'skill', desc: head + (desc || descOf(sm)), sm, skill: s.id, max: max || 1, kind: 'buff' });
    if (!NODMG.has(s.id)) { mk('dmg', '威力強化', '💥', 'uncommon', { dmg: 0.35 }, s.id === 'sk_sacrament' ? 'ホーリークロスのダメージ+35%。' : 'ダメージ+35%。', 3); if (DMG_BY[s.id]) list[list.length - 1].need = DMG_BY[s.id].map((k) => `sk_${s.id}_${k}`); }
    // mastery: +1 level in a separate layer (shown Lv(base+mastery), numbers use the total) - the only way past Lv 15 (up to 15+3)
    mk('mastery', '習熟', '📘', 'rare', {}, 'スキルレベル+1。', 3);
    list[list.length - 1].mastery = true;
    const rite = !!s.own && s.cd === 0; // (no cooldown to shorten, and boons of its own for how far and how long)
    if (!rite) mk('cd', 'クールタイム短縮', '⏳', 'uncommon', { cd: ult ? 0.12 : 0.15 }, `クールタイム-${ult ? 12 : 15}%。`, 2);
    if (!rite && (p.r || p.len || p.range || p.w || ['blades', 'ult_bladestorm'].includes(s.id))) mk('area', '範囲拡張', '⭕', 'uncommon', { area: 0.25 }, s.id === 'decoy' ? '引きつける範囲+25%。' : '範囲・射程+25%。', 2);
    if (p.dur) mk('dur', '持続延長', '⌛', 'uncommon', { dur: 0.3 }, '効果時間+30%。', 2);
    for (const [key, name, icon, rarity, sm, desc, max] of (UQ[s.id] || []).concat(UQ2[s.id] || [])) mk(key, name, icon, rarity, sm, desc, max || (key === 'charges' ? 2 : 1));
    { const el = G.Elem && G.Elem.skEl(s.id); if (el) { const E = G.Elem.BY[el]; mk('elT', E.name + 'の余波', E.icon, 'uncommon', { x_elT: 1 }, `付与する${E.name}属性の時間+4秒。`); if (!rite) mk('elCd', '属性チャージ', '🔄', 'rare', { x_elCd: 1 }, 'この技で属性反応が起きると、クールタイム-1秒（1秒に1回まで）。'); } }
  }
  for (const b of list) { G.BUFFS.push(b); G.BUFF_BY_ID[b.id] = b; }
  G.SKILL_AUGS = list;
  if (G.Icons) G.Icons.ownIcons();
})();
