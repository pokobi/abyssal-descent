'use strict';
// 組B's upgrades (2026-12-11, skillaug.js UQ2 and ultimates.js A.augB): for each of the 29, the ultimate is cast with it and without it,
// and what it adds is looked for - there with it, not there without it:
//   絨毯爆撃  狙い撒き (a narrower fan thrown harder), 補充 (one of what is carried back), 粘着 (every kind sticks), 誘爆 (a foe its blast
//                 kills bursts again), 二投目 (as many thrown again)
//   闇討ち        忍び足 (a shot heard by nobody), 影打ち (the first hit on a foe +100%, the next not), 残像 (a decoy left), 影縫い (struck from behind:
//                 stunned; from the front: not), 影渡り (a kill +1 s)
//   弔いの鐘      余韻 (a 3 s stun), 早鐘 (the tolls half as far apart), 響き渡る (through a wall), 割れ鐘 (防御ダウン), 最後の鐘 (a foe it kills bursts)
//   鬼神化        止まらぬ手 (reload +50%), 踏み荒らし (a foe run into thrown), 鬼の咆哮 (thrown and stunned at the cast), 血気 (a kill +0.5 s),
//                 羅刹 (more damage at half HP)
//   神降ろし      神速 (jump, speed), 神威 (a foe near slowed, one far not), 後光 (a skill used: a ring of light), 昇天の一撃 (a blow as it ends)
//   オーバーチャージ        迅雷 (speed), 一斉放電 (a foe near struck, and one beyond through him), 余剰電力 (a skill used: a bolt), 出力全開 (a skill's
//                 reach x1.3), 急速充電 (a kill by a skill: 2 s off the cooldown)
//   node tests/augnew_B_test.js [keys, e.g. x_aim,x_pin]          (COOP_PORT: the port; SHOTS=<dir>: a few pictures, nothing stubbed)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9862;
const SHOTS = process.env.SHOTS || '';

const PAGE = `
window.__b = {
  init(shots) {
    const P = G.player, w = G.world;
    w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();
    if (!shots) { G.renderer.render = () => {}; G.renderer.compile = () => {}; }
    // every blow a foe takes, by foe
    const de = G.combat.damageEnemy, self = this; this.log = new Map();
    G.combat.damageEnemy = function (e, amt, info) { const r = de.apply(this, arguments); if (typeof r === 'number' && r > 0) { const l = self.log.get(e) || []; l.push({ t: G.game.time, d: r }); self.log.set(e, l); } return r; };
    const sp = G.combat.spawnProjectile; this.thrown = 0;
    G.combat.spawnProjectile = function (pr) { const r = sp.apply(this, arguments); if (pr && pr.owner === 'player' && pr.info && pr.info.ult && pr.info.grenade) self.thrown++; return r; };
    let best = null;
    for (let k = 0; k < 8 && !best; k++) {
      const yaw = P.yaw + k * Math.PI / 4, f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const h = w.raycast(P.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), f, 16);
      if (!h) best = yaw;
    }
    this.home = P.pos.clone(); this.yaw = best == null ? P.yaw : best;
    return best != null;
  },
  key: (ult, k) => 'sk_' + ult + '_' + k,
  reset(augs) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat;
    G.ui.clearScreen(); GM.state = 'playing';
    C.clear(); if (A.clearUltAuras) A.clearUltAuras(); if (A.rifts) A.rifts.length = 0; if (A.shadowEnd) A.shadowEnd();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const a of augs || []) { if (!G.BUFF_BY_ID[a]) throw new Error('no upgrade ' + a); P.buffs.set(a, 1); }
    if (P.temps && P.temps.clear) P.temps.clear();
    P.recalc(); P._skm = null;
    P.pos.copy(this.home); P.vel.set(0, 0, 0); P.yaw = this.yaw; P.pitch = 0; P.grapple.state = 'none'; P.pileState = null; P.invulnT = 99; P.hp = P.stats.maxHp;
    G.world.los = this.los0 || (this.los0 = G.world.los);
    GM.step(0.02, 2);
    this.log.clear(); this.thrown = 0;
    return 1;
  },
  fwd() { const P = G.player; return new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); },
  foe(d, side, hp) {
    const GM = G.game, P = G.player, f = this.fwd(), r = new THREE.Vector3(-f.z, 0, f.x);
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = hp || 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.pos.copy(P.pos).addScaledVector(f, d).addScaledVector(r, side || 0); e.yaw = Math.atan2(-f.x, -f.z); // (facing you)
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    return e;
  },
  cast(id) { const A = G.abilities, s = A.makeSlot(id); s.cd = 0; G.player.skills[0] = s; A.cast(s); return s; },
  run(sec) { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) G.game.step(0.05, 1); },
  dmg(e) { return (this.log.get(e) || []).reduce((s, x) => s + x.d, 0); },
  temp(id) { const t = G.player.temps.get(id); return t ? t.t : 0; },
  aSkill() { return G.SKILLS.find((s) => s.p && s.p.r && !s.ult).id; },

  // ---------------- each one: [with, without] compared in the test ----------------
  x_aim(on) {
    this.reset(on ? [this.key('ult_bandolier', 'x_aim')] : []); this.cast('ult_bandolier'); this.run(1.0);
    const f = this.fwd(), ps = G.combat.projectiles.filter((p) => p.owner === 'player' && p.info && p.info.ult);
    let amax = 0, sp = 0;
    for (const p of ps) { const h = Math.hypot(p.vel.x, p.vel.z); sp += h; amax = Math.max(amax, Math.acos(Math.max(-1, Math.min(1, (p.vel.x * f.x + p.vel.z * f.z) / h))) * 180 / Math.PI); }
    return { n: ps.length, amax: Math.round(amax), sp: +(sp / Math.max(1, ps.length)).toFixed(1) };
  },
  x_refill(on) {
    this.reset(on ? [this.key('ult_bandolier', 'x_refill')] : []);
    const P = G.player, A = G.abilities; P.addItem('g_sticky', 1); P.grenadeSel = 'g_sticky';
    const a = A.grenHave('g_sticky'); this.cast('ult_bandolier'); this.run(0.2);
    return { before: a, after: A.grenHave('g_sticky') };
  },
  x_glue(on) {
    this.reset(on ? [this.key('ult_bandolier', 'x_glue')] : []); this.cast('ult_bandolier'); this.run(1.0);
    const ps = G.combat.projectiles.filter((p) => p.owner === 'player' && p.info && p.info.ult);
    const plain = ps.filter((p) => { const k = (p.look || '').replace('gl_', ''), it = G.ITEM_BY_ID[k]; return !(it && it.data && it.data.sticky); });
    return { n: ps.length, plain: plain.length, stick: plain.filter((p) => p.sticky && !p.bounce).length };
  },
  x_chain(on) {
    this.reset(on ? [this.key('ult_bandolier', 'x_chain')] : []);
    const a = this.foe(8, 0, 10), b = this.foe(8, 2, 1e6);
    G.combat.damageEnemy(a, 1000, { src: 'explosion', ult: true, grenade: true, bdBlast: 400 });
    this.run(0.5);
    return { killed: !a.alive, near: Math.round(this.dmg(b)) };
  },
  x_twice(on) {
    this.reset(on ? [this.key('ult_bandolier', 'x_twice')] : []); this.cast('ult_bandolier'); this.run(3.0);
    return { thrown: this.thrown };
  },
  x_hush(on) {
    this.reset(on ? [this.key('ult_shadow', 'x_hush')] : []); const e = this.foe(15, 0); this.cast('ult_shadow'); this.run(0.2);
    G.enemies.heardShot(G.player.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 'rifle', false);
    return { heard: !!(e.inv && e.inv.end > G.game.time) };
  },
  x_first(on) {
    this.reset(on ? [this.key('ult_shadow', 'x_first')] : []); const e = this.foe(7, 0); this.cast('ult_shadow'); this.run(0.2);
    const C = G.combat, d1 = C.damageEnemy(e, 100, { src: 'bullet', forceCrit: true }); this.run(0.05);
    const d2 = C.damageEnemy(e, 100, { src: 'bullet', forceCrit: true }); this.run(0.05);
    const d3 = C.damageEnemy(e, 100, { src: 'bullet', forceCrit: true });
    return { r12: +(d1 / d2).toFixed(2), r23: +(d2 / d3).toFixed(2) };
  },
  x_after(on) {
    this.reset(on ? [this.key('ult_shadow', 'x_after')] : []); const at = G.player.pos.clone(); this.cast('ult_shadow'); this.run(0.2);
    const d = G.combat.getDecoy();
    return { decoy: !!d, at: d ? +d.pos.distanceTo(at).toFixed(2) : -1, t: d ? +d.t.toFixed(1) : 0 };
  },
  x_pin(on) {
    this.reset(on ? [this.key('ult_shadow', 'x_pin')] : []);
    const back = this.foe(6, -1.5), front = this.foe(6, 1.5), P = G.player;
    back.yaw = Math.atan2(back.pos.x - P.pos.x, back.pos.z - P.pos.z); // (turned away from you)
    this.cast('ult_shadow'); this.run(0.2);
    G.combat.damageEnemy(back, 10, { src: 'bullet' }); G.combat.damageEnemy(front, 10, { src: 'bullet' });
    return { back: +(back.st.stun || 0).toFixed(2), front: +(front.st.stun || 0).toFixed(2) };
  },
  x_walk(on) {
    this.reset(on ? [this.key('ult_shadow', 'x_walk')] : []); const e = this.foe(6, 0, 5); this.cast('ult_shadow'); this.run(0.2);
    const t0 = this.temp('ult_shadow'); G.combat.damageEnemy(e, 100, { src: 'bullet' });
    return { killed: !e.alive, add: +(this.temp('ult_shadow') - t0).toFixed(2) };
  },
  x_linger(on) {
    this.reset(on ? [this.key('ult_bell', 'x_linger')] : []); const e = this.foe(10, 0); this.cast('ult_bell');
    let mx = 0; for (let i = 0; i < 12; i++) { this.run(0.05); mx = Math.max(mx, e.st.stun || 0); }
    return { stun: +mx.toFixed(2) };
  },
  x_quick(on) {
    this.reset(on ? [this.key('ult_bell', 'x_quick')] : []); const e = this.foe(10, 0), s = this.cast('ult_bell');
    for (let i = 0; i < 52; i++) { if (i > 2) G.abilities.key(s, 0); this.run(0.05); } // (its key pressed over and over: each toll as soon as it can)
    const t = (this.log.get(e) || []).map((x) => x.t);
    return { n: t.length, gap: t.length > 2 ? +(t[2] - t[1]).toFixed(2) : -1, plan: G.abilities.bellPlan && G.abilities.bellPlan.gap };
  },
  x_far(on) {
    this.reset(on ? [this.key('ult_bell', 'x_far')] : []); const e = this.foe(10, 0); G.world.los = () => false; // (a wall between)
    this.cast('ult_bell'); this.run(0.6); G.world.los = this.los0;
    return { hit: Math.round(this.dmg(e)) };
  },
  x_crack(on) {
    this.reset(on ? [this.key('ult_bell', 'x_crack')] : []); const e = this.foe(10, 0); this.cast('ult_bell'); this.run(0.6);
    return { dd: +(G.combat.defDownOf(e) || 0).toFixed(2) };
  },
  x_toll(on) {
    this.reset(on ? [this.key('ult_bell', 'x_toll')] : []);
    const a = this.foe(10, 0), b = this.foe(10, 2.5); a.maxHp = 1000; a.hp = 50;
    const bc = () => b.centerPos(); G.world.los = (p, q) => q.distanceTo(bc()) > 0.3 && this.los0.call(G.world, p, q); // (the bell does not reach b)
    this.cast('ult_bell'); this.run(0.8); G.world.los = this.los0;
    return { killed: !a.alive, near: Math.round(this.dmg(b)) };
  },
  x_reload(on) {
    this.reset(on ? [this.key('ult_berserk', 'x_reload')] : []); const r0 = G.player.stats.reloadSpeed || 0; this.cast('ult_berserk'); this.run(0.1);
    return { add: +((G.player.stats.reloadSpeed || 0) - r0).toFixed(2) };
  },
  x_trample(on) {
    this.reset(on ? [this.key('ult_berserk', 'x_trample')] : []); this.cast('ult_berserk'); this.run(0.1);
    const e = this.foe(0.95, 0); this.run(0.15);
    return { thrown: +(e.kbT || 0).toFixed(2), v: +Math.hypot(e.vel.x, e.vel.z).toFixed(1) };
  },
  x_roar(on) {
    this.reset(on ? [this.key('ult_berserk', 'x_roar')] : []); const e = this.foe(4, 0); this.cast('ult_berserk'); this.run(0.5);
    return { stun: +(e.st.stun || 0).toFixed(2), thrown: +(e.kbT || 0).toFixed(2) };
  },
  x_zeal(on) {
    this.reset(on ? [this.key('ult_berserk', 'x_zeal')] : []); const e = this.foe(6, 0, 5); this.cast('ult_berserk'); this.run(0.2);
    const t0 = this.temp('ult_berserk'); G.combat.damageEnemy(e, 100, { src: 'bullet' });
    return { killed: !e.alive, add: +(this.temp('ult_berserk') - t0).toFixed(2) };
  },
  x_rakshasa(on) {
    this.reset(on ? [this.key('ult_berserk', 'x_rakshasa')] : []); const e = this.foe(7, 0); this.cast('ult_berserk'); this.run(0.2);
    const P = G.player, C = G.combat, full = C.damageEnemy(e, 100, { src: 'bullet', forceCrit: true });
    P.hp = P.stats.maxHp * 0.5; const half = C.damageEnemy(e, 100, { src: 'bullet', forceCrit: true }); P.hp = P.stats.maxHp;
    return { r: +(half / full).toFixed(3) };
  },
  x_swift(on) {
    this.reset(on ? [this.key('ult_godfall', 'x_swift')] : []); const s = G.player.stats, j0 = s.jumpPower || 0, m0 = s.moveSpeed || 0;
    this.cast('ult_godfall'); this.run(0.1);
    return { jump: +((G.player.stats.jumpPower || 0) - j0).toFixed(2), move: +((G.player.stats.moveSpeed || 0) - m0).toFixed(2) };
  },
  x_awe(on) {
    this.reset(on ? [this.key('ult_godfall', 'x_awe')] : []); const n = this.foe(3, 0), f = this.foe(9, 0); this.cast('ult_godfall'); this.run(0.4);
    return { near: +(n.st.shellSlow || 0).toFixed(2), far: +(f.st.shellSlow || 0).toFixed(2) };
  },
  x_halo(on) {
    this.reset(on ? [this.key('ult_godfall', 'x_halo')] : []); const e = this.foe(3, 0), far = this.foe(9, 0); this.cast('ult_godfall'); this.run(0.5);
    const d0 = this.dmg(e); G.buffs.emit('onSkill', { skill: G.abilities.makeSlot(this.aSkill()) }); this.run(0.5);
    return { near: Math.round(this.dmg(e) - d0), far: Math.round(this.dmg(far)) };
  },
  x_ascend(on) {
    this.reset(on ? [this.key('ult_godfall', 'x_ascend')] : []); const e = this.foe(10, 0); this.cast('ult_godfall');
    const dur = this.temp('ult_godfall'); this.run(dur - 0.5); const before = this.dmg(e); this.run(1.5);
    return { dur: +dur.toFixed(1), before: Math.round(before), after: Math.round(this.dmg(e)) };
  },
  x_volt(on) {
    this.reset(on ? [this.key('ult_overcharge', 'x_volt')] : []); const m0 = G.player.stats.moveSpeed || 0; this.cast('ult_overcharge'); this.run(0.1);
    return { move: +((G.player.stats.moveSpeed || 0) - m0).toFixed(2) };
  },
  x_burst(on) {
    this.reset(on ? [this.key('ult_overcharge', 'x_burst')] : []); const a = this.foe(5, 0), b = this.foe(11, 0), c = this.foe(15, 6); this.cast('ult_overcharge'); this.run(0.7);
    return { near: Math.round(this.dmg(a)), beyond: Math.round(this.dmg(b)), farOff: Math.round(this.dmg(c)) };
  },
  x_surplus(on) {
    this.reset(on ? [this.key('ult_overcharge', 'x_surplus')] : []); const e = this.foe(10, 0); this.cast('ult_overcharge'); this.run(0.2);
    G.buffs.emit('onSkill', { skill: G.abilities.makeSlot(this.aSkill()) }); this.run(0.1);
    return { hit: Math.round(this.dmg(e)) };
  },
  x_amp(on) {
    this.reset(on ? [this.key('ult_overcharge', 'x_amp')] : []); const A = G.abilities, s = A.makeSlot(this.aSkill()), r0 = A.scaleP(s).r;
    this.cast('ult_overcharge'); this.run(0.1);
    return { k: +(A.scaleP(s).r / r0).toFixed(3) };
  },
  x_rapid(on) {
    this.reset(on ? [this.key('ult_overcharge', 'x_rapid')] : []); const e = this.foe(6, 0, 5), s = this.cast('ult_overcharge'); this.run(0.1);
    const cd0 = s.cd; G.combat.damageEnemy(e, 100, { src: 'skill', sk: this.aSkill() });
    return { killed: !e.alive, off: +(cd0 - s.cd).toFixed(2) };
  },
};
1;`;

// [key, what to look for with it (w) and without it (o), what it says]
const T = [
  ['x_aim', (w, o) => w.n === 8 && o.n === 8 && w.amax < o.amax * 0.6 && w.sp > o.sp * 1.25, '狙い撒き: a narrower fan, thrown harder'],
  ['x_refill', (w, o) => w.after === w.before + 1 && o.after === o.before, '補充: one carried back'],
  ['x_glue', (w, o) => w.plain > 0 && w.stick === w.plain && o.plain > 0 && o.stick === 0, '粘着: every kind sticks'],
  ['x_chain', (w, o) => w.killed && o.killed && w.near > 0 && o.near === 0, '誘爆: the foe killed bursts again'],
  ['x_twice', (w, o) => w.thrown === 16 && o.thrown === 8, '二投目: as many thrown again'],
  ['x_hush', (w, o) => !w.heard && o.heard, '忍び足: the shot not heard'],
  ['x_first', (w, o) => w.r12 > 1.8 && w.r23 > 0.95 && w.r23 < 1.05 && o.r12 > 0.95 && o.r12 < 1.05, '影打ち: the first hit on a foe +100%, the next not'],
  ['x_after', (w, o) => w.decoy && w.at < 0.5 && w.t > 5 && !o.decoy, '残像: a decoy where you stood'],
  ['x_pin', (w, o) => w.back > 0.5 && w.front === 0 && o.back === 0, '影縫い: from behind stunned, from the front not'],
  ['x_walk', (w, o) => w.killed && o.killed && Math.abs(w.add - 1) < 0.01 && Math.abs(o.add) < 0.01, '影渡り: a kill +1 s'],
  ['x_linger', (w, o) => w.stun > 2.5 && o.stun > 1.5 && o.stun <= 2.01, '余韻: a 3 s stun'],
  ['x_quick', (w, o) => w.n === 3 && o.n === 3 && Math.abs(w.gap - 0.45) < 0.08 && Math.abs(o.gap - 0.9) < 0.08 && w.plan === 0.45, '早鐘: the next toll twice as soon'],
  ['x_far', (w, o) => w.hit > 0 && o.hit === 0, '響き渡る: through a wall'],
  ['x_crack', (w, o) => w.dd > 0.15 && o.dd === 0, '割れ鐘: 防御ダウン'],
  ['x_toll', (w, o) => w.killed && o.killed && w.near > 0 && o.near === 0, '最後の鐘: the foe killed bursts'],
  ['x_reload', (w, o) => w.add >= 0.5 && o.add === 0, '止まらぬ手: reload +50%'],
  ['x_trample', (w, o) => w.thrown > 0 && o.thrown === 0, '踏み荒らし: a foe run into thrown'],
  ['x_roar', (w, o) => w.stun > 1 && w.thrown > 0 && o.stun === 0 && o.thrown === 0, '鬼の咆哮: thrown and stunned'],
  ['x_zeal', (w, o) => w.killed && o.killed && Math.abs(w.add - 0.5) < 0.01 && Math.abs(o.add) < 0.01, '血気: a kill +0.5 s'],
  ['x_rakshasa', (w, o) => w.r > 1.08 && o.r > 0.98 && o.r < 1.02, '羅刹: more at half HP'],
  ['x_swift', (w, o) => w.jump >= 0.3 && w.move >= o.move + 0.2 - 1e-6 && o.jump === 0, '神速: jump +30%, speed +20%'],
  ['x_awe', (w, o) => w.near > 0 && w.far === 0 && o.near === 0, '神威: a foe near slowed, one far not'],
  ['x_halo', (w, o) => w.near > 0 && w.far === 0 && o.near === 0, '後光: a ring of light as a skill is used'],
  ['x_ascend', (w, o) => w.before === 0 && w.after > 0 && o.after === 0, '昇天の一撃: a blow as it ends'],
  ['x_volt', (w, o) => w.move >= 0.2 && o.move === 0, '迅雷: speed +20%'],
  ['x_burst', (w, o) => w.near > 0 && w.beyond > 0 && w.farOff === 0 && o.near === 0 && o.beyond === 0, '一斉放電: struck near, and beyond through him'],
  ['x_surplus', (w, o) => w.hit > 0 && o.hit === 0, '余剰電力: a bolt as a skill is used'],
  ['x_amp', (w, o) => Math.abs(w.k - 1.3) < 0.01 && Math.abs(o.k - 1) < 0.01, '出力全開: a skill reaches x1.3'],
  ['x_rapid', (w, o) => w.killed && o.killed && Math.abs(w.off - 2) < 0.01 && Math.abs(o.off) < 0.01, '急速充電: a kill by a skill, 2 s off'],
];

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("G.game.dev = { god: true, speed: 1 }; G.game.objective = null; G.game.waves = null; 1");
    await p.eval(PAGE);
    ok(await p.eval(`__b.init(${SHOTS ? 'true' : 'false'})`), 'an open place to cast in');
    // the 29 are there, with their rarities
    const defs = JSON.parse(await p.eval(`JSON.stringify(Object.values(G.BUFF_BY_ID).filter((b) => /^sk_ult_(bandolier|shadow|bell|berserk|godfall|overcharge)_x_/.test(b.id) && ${JSON.stringify(T.map((t) => t[0]))}.includes(b.id.replace(/^sk_ult_[a-z]+_/, ''))).map((b) => [b.id, b.name, b.rarity]))`));
    ok(defs.length === 29, `the 29 upgrades are there (${defs.length})`);
    const want = process.argv[2] ? process.argv[2].split(',') : null;
    for (const [k, test, what] of T) {
      if (want && !want.includes(k)) continue;
      let w = null, o = null;
      for (let a = 0; a < 2; a++) { // (once more if it did not hold: a moment that just missed is not what this looks for)
        w = JSON.parse(await p.eval(`JSON.stringify(__b.${k}(true))`)); await sleep(30);
        o = JSON.parse(await p.eval(`JSON.stringify(__b.${k}(false))`)); await sleep(30);
        if (test(w, o)) break;
      }
      ok(test(w, o), `${what}  with ${JSON.stringify(w)} / without ${JSON.stringify(o)}`);
    }
    await p.eval('__b.reset([]); 1');
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nAUGNEW_B TEST FAILED (' + fails + ')' : '\nAUGNEW_B TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
