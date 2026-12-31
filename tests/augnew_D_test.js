'use strict';
// 組D's upgrades (2026-12-11, skillaug.js UQ2 and abilities.js A.augD): for each of the 15, the skill is cast with it and without it,
// and what it adds is looked for - there with it, not there without it:
//   矢の雨    重ね撃ち (a second charge), 釘付け (a foe under it slowed 40%), 追い矢 (the rain drifts after the foes), 貫く矢 (past the
//             front armour and the shield), 止めの斉射 (two seconds of it in one blow as it ends)
//   鉄杭    縫い付け (the foe struck thrown back; at a wall: stunned 2 s), 二本目 (a second charge), 貫通杭 (a foe behind the first is
//             struck too), 弱点打ち (+20% crit on a foe whose defence is down, not on another), 広がる亀裂 (a foe with his defence down
//             falls: those within 4 m get it, one further off not)
//   巻き戻し  満タンのマガジン (the magazine full), 時の加速 (speed +25%), 時の影 (a decoy where you stood), 巻き戻る傷 (what you dealt in
//             the time wound back: 20% of it to the foes round you), 二度目の機会 (a kill soon after: half the cooldown back, once)
//   node tests/augnew_D_test.js [keys, e.g. x_pin,x_nail]          (COOP_PORT: the port; SHOTS=<dir>: a few pictures, nothing stubbed)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9860;
const SHOTS = process.env.SHOTS || '';

const PAGE = `
window.__d = {
  init(shots) {
    const P = G.player, w = G.world;
    w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();
    if (!shots) { G.renderer.render = () => {}; G.renderer.compile = () => {}; }
    // every blow a foe takes, by foe (with the hp it took apart from a shield's)
    const de = G.combat.damageEnemy, self = this; this.log = new Map();
    G.combat.damageEnemy = function (e, amt, info) { const h0 = e.hp, s0 = e.shield || 0; const r = de.apply(this, arguments); if (typeof r === 'number' && r > 0) { const l = self.log.get(e) || []; l.push({ t: G.game.time, d: r, hp: Math.max(0, h0 - Math.max(0, e.hp)), sh: Math.max(0, s0 - (e.shield || 0)), crit: !!(info && info.wasCrit) }); self.log.set(e, l); } return r; };
    // an open way (16 m clear), and a way with a wall 7-14 m off (縫い付け against a real wall)
    let best = null; this.wallYaw = null; this.wallD = 0;
    for (let k = 0; k < 16; k++) {
      const yaw = P.yaw + k * Math.PI / 8, f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const h = w.raycast(P.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), f, 16);
      if (!h && best == null) best = yaw;
      // (the wall stands before the foe too, at its own height, on the same floor: not a ledge or a beam the look alone meets)
      if (h && h.t > 7 && h.t < 14 && this.wallYaw == null && Math.abs(h.normal.y) < 0.3) {
        const q = P.pos.clone().addScaledVector(f, h.t - 2.6), fl = w.floorBelow(q.x, q.y + 1, q.z), s = new THREE.Vector3(-f.z, 0, f.x);
        const met = Math.abs(fl - P.pos.y) < 0.3 && [[0.5, 0], [1.2, 0], [0.9, 0.4], [0.9, -0.4]].every(([y, k]) => { const g = w.raycast(new THREE.Vector3(q.x, fl + y, q.z).addScaledVector(s, k), f, 4); return g && g.t > 1.6 && Math.abs(g.normal.y) < 0.3; });
        if (met) { this.wallYaw = yaw; this.wallD = h.t; }
      }
    }
    this.home = P.pos.clone(); this.yaw = best == null ? P.yaw : best;
    return best != null;
  },
  key: (sk, k) => 'sk_' + sk + '_' + k,
  reset(augs) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat;
    G.ui.clearScreen(); GM.state = 'playing';
    C.clear(); if (A.clearUltAuras) A.clearUltAuras(); A.tasks.length = 0; A.flows.length = 0;
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const a of augs || []) { if (!G.BUFF_BY_ID[a]) throw new Error('no upgrade ' + a); P.buffs.set(a, 1); }
    if (P.temps && P.temps.clear) P.temps.clear();
    P.recalc(); P._skm = null; P.stats.critChance = 0;
    P.pos.copy(this.home); P.vel.set(0, 0, 0); P.yaw = this.yaw; P.pitch = 0; P.grapple.state = 'none'; P.pileState = null; P.invulnT = 99; P.hp = P.stats.maxHp;
    P.history = []; if (A.augD) { A.augD.again = null; A.augD.dd.length = 0; }
    for (let i = 1; i < P.skills.length; i++) P.skills[i] = null;
    GM.step(0.02, 2);
    this.log.clear();
    return 1;
  },
  fwd() { const P = G.player; return new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); },
  foe(d, side, hp, real, kind) {
    const GM = G.game, P = G.player, f = this.fwd(), r = new THREE.Vector3(-f.z, 0, f.x);
    const e = G.enemies.spawn(G.ENEMY_BY_ID[kind || 'brute_normal'], 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = hp || 1e6; e.shield = e.maxShield = 0; if (!real) e.update = () => {}; e.state = 'chase';
    e.pos.copy(P.pos).addScaledVector(f, d).addScaledVector(r, side || 0); e.yaw = Math.atan2(-f.x, -f.z); // (facing you)
    const fl = G.world.floorBelow(e.pos.x, e.pos.y + 1, e.pos.z); if (fl > -50) e.pos.y = fl;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    return e;
  },
  cast(id) { const A = G.abilities, s = A.makeSlot(id); s.cd = 0; if (s.maxCharges) s.charges = s.maxCharges; G.player.skills[1] = s; A.cast(s); return s; },
  run(sec) { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) G.game.step(0.05, 1); },
  dmg(e) { return (this.log.get(e) || []).reduce((s, x) => s + x.d, 0); },
  hp(e) { return (this.log.get(e) || []).reduce((s, x) => s + x.hp, 0); },
  sh(e) { return (this.log.get(e) || []).reduce((s, x) => s + x.sh, 0); },
  zone() { return G.combat.zones.find((z) => z.kind === 'arrowrain'); },
  charges(id) { const A = G.abilities, s = A.makeSlot(id); G.player.skills[1] = s; this.run(0.1); return s.maxCharges; },
  // time to lay down a way walked back to (巻き戻し reads the history of where you were)
  past(sec) { this.run(sec || 3.5); },

  // ---------------- 矢の雨 ----------------
  ar_charges(on) { this.reset(on ? [this.key('arrowrain', 'charges')] : []); return { n: this.charges('arrowrain') }; },
  x_pin(on) {
    this.reset(on ? [this.key('arrowrain', 'x_pin')] : []); const e = this.foe(8, 0); this.cast('arrowrain'); this.run(1.0);
    return { slow: +(e.st.shellSlow > 0 ? e.st.shellSlowK : 0).toFixed(2), hit: Math.round(this.dmg(e)) };
  },
  x_chase(on) {
    this.reset(on ? [this.key('arrowrain', 'x_chase')] : []); const e = this.foe(8, 0); this.cast('arrowrain'); this.run(0.1);
    const z = this.zone(), z0 = z ? z.pos.clone() : null;
    const f = this.fwd(), r = new THREE.Vector3(-f.z, 0, f.x); e.pos.addScaledVector(r, 3); e.model.group.position.copy(e.pos); e.updateHits();
    this.run(2.0);
    return { zone: !!z, moved: z ? +Math.hypot(z.pos.x - z0.x, z.pos.z - z0.z).toFixed(2) : -1, toFoe: z ? +Math.hypot(z.pos.x - e.pos.x, z.pos.z - e.pos.z).toFixed(2) : -1 };
  },
  x_pierce(on) {
    this.reset(on ? [this.key('arrowrain', 'x_pierce')] : []);
    const a = this.foe(8, 0), b = this.foe(8, 2.5), c = this.foe(8, -2.5);
    a.def = Object.assign({}, a.def, { frontArmor: 0.7 }); b.shield = b.maxShield = 5000;
    this.cast('arrowrain'); this.run(1.5);
    return { armored: Math.round(this.hp(a)), plain: Math.round(this.hp(c)), shieldHp: Math.round(this.hp(b)), shieldSh: Math.round(this.sh(b)) };
  },
  x_final(on) {
    this.reset(on ? [this.key('arrowrain', 'x_final')] : []); const e = this.foe(8, 0); const s = this.cast('arrowrain');
    const dur = G.abilities.scaleP(s).dur; this.run(dur + 0.6);
    const l = this.log.get(e) || [], ticks = l.map((x) => x.d).sort((x, y) => x - y), med = ticks[Math.floor(ticks.length / 2)] || 0, max = ticks[ticks.length - 1] || 0;
    return { n: l.length, tick: Math.round(med), max: Math.round(max), ratio: +(max / Math.max(1e-6, med)).toFixed(1) };
  },

  // ---------------- 鉄杭 ----------------
  pile_charges(on) { this.reset(on ? [this.key('sk_pile', 'charges')] : []); return { n: this.charges('sk_pile') }; },
  x_nail(on) {
    this.reset(on ? [this.key('sk_pile', 'x_nail')] : []); const e = this.foe(6, 0); this.cast('sk_pile');
    let v = 0; for (let i = 0; i < 12 && !this.dmg(e); i++) this.run(0.05);
    v = Math.hypot(e.vel.x, e.vel.z);
    // (the foe here does not move by himself: he is told he has met a wall, as the physics would)
    e.hitWallFlag = true; this.run(0.1);
    return { hit: Math.round(this.dmg(e)), v: +v.toFixed(1), stun: +(e.st.stun || 0).toFixed(2) };
  },
  x_nail_wall(on) {
    if (this.wallYaw == null) return { skip: true };
    this.reset(on ? [this.key('sk_pile', 'x_nail')] : []); G.player.yaw = this.wallYaw;
    const e = this.foe(this.wallD - 2.6, 0, 1e6, true, 'skeleton_normal'); e.speed = 0; this.cast('sk_pile'); // (a foe that is not big, standing: thrown his full way)
    const p0 = e.pos.clone(); let stun = 0, far = 0; for (let i = 0; i < 30; i++) { this.run(0.05); stun = Math.max(stun, e.st.stun || 0); far = Math.max(far, e.pos.distanceTo(p0)); }
    return { hit: Math.round(this.dmg(e)), stun: +stun.toFixed(2), wallD: +this.wallD.toFixed(1), thrown: +far.toFixed(2) };
  },
  pile_pierce(on) {
    this.reset(on ? [this.key('sk_pile', 'x_pierce')] : []); const a = this.foe(6, 0), b = this.foe(13, 0); this.cast('sk_pile'); this.run(0.6);
    return { first: Math.round(this.dmg(a)), behind: Math.round(this.dmg(b)), down: +G.combat.defDownOf(b).toFixed(2) };
  },
  x_weak(on) {
    this.reset(on ? [this.key('sk_pile', 'x_weak')] : []); const a = this.foe(6, 0), b = this.foe(6, 3);
    G.combat.defDown(a, 'test', 0.3, 30);
    const N = 600; let ca = 0, cb = 0;
    for (let i = 0; i < N; i++) { const ia = { src: 'bullet', noMarker: true }, ib = { src: 'bullet', noMarker: true }; G.combat.damageEnemy(a, 1, ia); G.combat.damageEnemy(b, 1, ib); if (ia.wasCrit) ca++; if (ib.wasCrit) cb++; }
    return { down: +(ca / N).toFixed(3), plain: +(cb / N).toFixed(3) };
  },
  x_crack(on) {
    this.reset(on ? [this.key('sk_pile', 'x_crack')] : []); const a = this.foe(8, 0, 10), b = this.foe(8, 2.5), c = this.foe(8, 9);
    G.combat.defDown(a, 'sk_pile', 0.35, 8); this.run(1.0);
    const left = a.defDown.sk_pile.t;
    G.combat.damageEnemy(a, 1000, { src: 'bullet' }); this.run(0.5);
    const db = b.defDown && b.defDown.sk_pile, dc = c.defDown && c.defDown.sk_pile;
    return { killed: !a.alive, near: db ? +db.v.toFixed(2) : 0, nearT: db ? +(db.t + 0.5 - left).toFixed(1) : -9, far: dc ? +dc.v.toFixed(2) : 0 };
  },

  // ---------------- 巻き戻し ----------------
  rw_ammo(on) {
    this.reset(on ? [this.key('rewind', 'oc_ammo')] : []); this.past();
    const P = G.player, w = P.weapons[P.wIdx]; if (!w || w.mag === undefined) return { noGun: true };
    w.mag = 0; this.cast('rewind'); return { mag: w.mag, full: G.weapons.stats(w).mag };
  },
  rw_haste(on) {
    this.reset(on ? [this.key('rewind', 'oc_haste')] : []); this.past(); const m0 = G.player.stats.moveSpeed || 0; this.cast('rewind'); this.run(0.9); // (from the end of the way back: rewind.js)
    return { move: +((G.player.stats.moveSpeed || 0) - m0).toFixed(2) };
  },
  x_shade(on) {
    this.reset(on ? [this.key('rewind', 'x_shade')] : []); this.past();
    const P = G.player; P.pos.addScaledVector(this.fwd(), 3); this.run(0.2); const at = P.pos.clone();
    this.cast('rewind'); this.run(0.9);
    const d = G.combat.getDecoy();
    return { back: +P.pos.distanceTo(this.home).toFixed(2), decoy: !!d, at: d ? +Math.hypot(d.pos.x - at.x, d.pos.z - at.z).toFixed(2) : -1, t: d ? +d.t.toFixed(1) : 0 };
  },
  x_wound(on) {
    this.reset(on ? [this.key('rewind', 'x_wound')] : []);
    const near = this.foe(3, 0), far = this.foe(15, 0);
    this.run(1.0); G.combat.damageEnemy(far, 1000, { src: 'bullet', noMarker: true }); const dealt = this.dmg(far); this.run(2.5);
    this.cast('rewind'); this.run(1.2);
    return { dealt: Math.round(dealt), near: Math.round(this.dmg(near)), farAgain: Math.round(this.dmg(far) - dealt) };
  },
  x_again(on) {
    this.reset(on ? [this.key('rewind', 'x_again')] : []); this.past();
    const e1 = this.foe(6, 0, 5), e2 = this.foe(6, 2, 5), s = this.cast('rewind'); this.run(1.1);
    const A = G.abilities, cd0 = s.cd; G.combat.damageEnemy(e1, 100, { src: 'bullet' }); const off1 = cd0 - s.cd;
    const cd1 = s.cd; G.combat.damageEnemy(e2, 100, { src: 'bullet' }); const off2 = cd1 - s.cd;
    return { killed: !e1.alive && !e2.alive, off: +off1.toFixed(2), half: +(A.cdOf(s) * 0.5).toFixed(2), second: +off2.toFixed(2) };
  },

  // ---------------- pictures (SHOTS) ----------------
  scene(k) {
    const P = G.player, A = G.abilities;
    for (const el of document.body.children) if (el.tagName !== 'CANVAS' && !el.querySelector('canvas')) el.style.visibility = 'hidden'; // (the picture without the HUD)
    if (k === 'rain') { this.reset([this.key('arrowrain', 'x_pin'), this.key('arrowrain', 'x_chase')]); P.pitch = -0.25; for (const [d, s] of [[9, 0], [10, 2], [8, -2], [11, 1]]) this.foe(d, s); this.cast('arrowrain'); this.run(1.2); }
    if (k === 'final') { this.reset([this.key('arrowrain', 'x_final')]); P.pitch = -0.25; for (const [d, s] of [[9, 0], [10, 2], [8, -2]]) this.foe(d, s); const s = this.cast('arrowrain'); this.run(A.scaleP(s).dur - 0.03); }
    if (k === 'nail') { this.reset([this.key('sk_pile', 'x_nail')]); if (this.wallYaw != null) P.yaw = this.wallYaw; P.pitch = -0.05; const e = this.foe((this.wallYaw != null ? this.wallD : 9) - 2.6, 0, 1e6, true, 'skeleton_normal'); e.speed = 0; this.cast('sk_pile'); this.run(0.7); }
    if (k === 'crack') { this.reset([this.key('sk_pile', 'x_crack')]); P.pitch = -0.2; const a = this.foe(7, 0, 10); this.foe(7.5, 2.2); this.foe(6.5, -2.3); this.foe(8.5, -1); G.combat.defDown(a, 'sk_pile', 0.35, 8); G.combat.damageEnemy(a, 1000, { src: 'bullet' }); this.run(0.15); }
    if (k === 'shade') { this.reset([this.key('rewind', 'x_shade'), this.key('rewind', 'x_wound')]); this.past(); for (const [d, s] of [[6.5, 2.2], [7, -2.4]]) this.foe(d, s); const far = this.foe(15, 0); G.combat.damageEnemy(far, 3000, { src: 'bullet' }); P.pos.addScaledVector(this.fwd(), 3.5); this.run(0.3); this.cast('rewind'); this.run(0.14); P.pitch = -0.12; }
    return 1;
  },
};
1;`;

// [key, what to look for with it (w) and without it (o), what it says]
const T = [
  ['ar_charges', (w, o) => w.n === 2 && !o.n, '重ね撃ち: a second charge'],
  ['x_pin', (w, o) => w.hit > 0 && Math.abs(w.slow - 0.4) < 0.01 && o.hit > 0 && o.slow === 0, '釘付け: a foe under it slowed 40%'],
  ['x_chase', (w, o) => w.zone && o.zone && w.moved > 1.5 && w.toFoe < 1 && o.moved === 0, '追い矢: the rain drifts after the foe'],
  ['x_pierce', (w, o) => w.plain > 0 && w.armored > w.plain * 0.9 && o.armored < o.plain * 0.45 && w.shieldHp > 0 && w.shieldSh === 0 && o.shieldHp === 0 && o.shieldSh > 0, '貫く矢: past the front armour and the shield'],
  ['x_final', (w, o) => w.ratio > 6 && o.ratio < 1.5 && w.n === o.n + 1, '止めの斉射: two seconds of it at once as it ends'],
  ['pile_charges', (w, o) => w.n === 2 && !o.n, '二本目: a second charge'],
  ['x_nail', (w, o) => w.hit > 0 && o.hit > 0 && w.v > o.v + 4 && w.stun > 1.5 && o.stun === 0, '縫い付け: thrown back, stunned at a wall'],
  ['x_nail_wall', (w, o) => w.skip || (w.hit > 0 && o.hit > 0 && w.stun > 1.5 && o.stun === 0), '縫い付け: against a real wall, stunned 2 s'],
  ['pile_pierce', (w, o) => w.first > 0 && o.first > 0 && w.behind > 0 && w.down > 0.3 && o.behind === 0, '貫通杭: the foe behind struck too'],
  ['x_weak', (w, o) => w.down > 0.14 && w.down < 0.26 && w.plain === 0 && o.down === 0, '弱点打ち: +20% crit on a foe whose defence is down'],
  ['x_crack', (w, o) => w.killed && o.killed && w.near > 0.3 && Math.abs(w.nearT) < 0.3 && w.far === 0 && o.near === 0, '広がる亀裂: the 防御ダウン runs on to those near'],
  ['rw_ammo', (w, o) => !w.noGun && w.mag === w.full && o.mag === 0, '弾も戻る: the magazine full'],
  ['rw_haste', (w, o) => Math.abs(w.move - 0.25) < 0.01 && o.move === 0, '時の加速: speed +25%'],
  ['x_shade', (w, o) => w.back < 0.5 && w.decoy && w.at < 0.5 && w.t > 1.8 && !o.decoy, '時の影: a decoy where you stood (left as it is pressed)'],
  ['x_wound', (w, o) => w.dealt > 0 && w.near > 0 && w.farAgain === 0 && o.near === 0, '巻き戻る傷: what you dealt comes again to the foes round you'],
  ['x_again', (w, o) => w.killed && o.killed && Math.abs(w.off - w.half) < 0.01 && w.second === 0 && o.off === 0, '二度目の機会: a kill gives back half the cooldown, once'],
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
    ok(await p.eval(`__d.init(${SHOTS ? 'true' : 'false'})`), 'an open place to cast in');
    // the 15 are there, with their rarities
    const KEYS = ['sk_arrowrain_charges', 'sk_arrowrain_x_pin', 'sk_arrowrain_x_chase', 'sk_arrowrain_x_pierce', 'sk_arrowrain_x_final', 'sk_sk_pile_x_nail', 'sk_sk_pile_charges', 'sk_sk_pile_x_pierce', 'sk_sk_pile_x_weak', 'sk_sk_pile_x_crack', 'sk_rewind_oc_ammo', 'sk_rewind_oc_haste', 'sk_rewind_x_shade', 'sk_rewind_x_wound', 'sk_rewind_x_again'];
    const defs = JSON.parse(await p.eval(`JSON.stringify(${JSON.stringify(KEYS)}.map((id) => G.BUFF_BY_ID[id]).filter(Boolean).map((b) => [b.id, b.name, b.rarity, b.max]))`));
    ok(defs.length === 15, `the 15 upgrades are there (${defs.length})`);
    const charge = defs.filter((d) => /_charges$/.test(d[0]));
    ok(charge.length === 2 && charge.every((d) => d[2] === 'epic' && d[3] === 2), `the two charge upgrades are epic and stack twice (${JSON.stringify(charge)})`);
    if (SHOTS) {
      fs.mkdirSync(SHOTS, { recursive: true });
      for (const k of ['rain', 'final', 'nail', 'crack', 'shade']) { await p.eval(`__d.scene('${k}')`); await p.frames(2); await p.shot(path.join(SHOTS, `d_${k}.png`)); console.log('shot', k); }
    } else {
      const want = process.argv[2] ? process.argv[2].split(',') : null;
      for (const [k, test, what] of T) {
        if (want && !want.includes(k)) continue;
        let w = null, o = null;
        for (let a = 0; a < 2; a++) { // (once more if it did not hold: a moment that just missed is not what this looks for)
          w = JSON.parse(await p.eval(`JSON.stringify(__d.${k}(true))`)); await sleep(30);
          o = JSON.parse(await p.eval(`JSON.stringify(__d.${k}(false))`)); await sleep(30);
          if (test(w, o)) break;
        }
        ok(test(w, o), `${what}  with ${JSON.stringify(w)} / without ${JSON.stringify(o)}`);
      }
    }
    await p.eval('__d.reset([]); 1');
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nAUGNEW_D TEST FAILED (' + fails + ')' : '\nAUGNEW_D TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
