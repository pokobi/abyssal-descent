'use strict';
// 巻き戻し (2026-12-11): "3秒前の位置とHPに巻き戻る" - the HP it gives back, case by case. Each case is played out in game time inside one
// step of the page (GM.step at a fixed dt), with the HP the player had at every moment logged by the test; the rewind is cast at the end
// and the HP it leaves is held up against that log:
//   expected = min(max HP now, max(HP now, HP 3 s ago)), then the level's heal (0.6% of max HP a level) and 巻き戻しの癒し (6%) on top
//   (through C.heal, so 回復量 counts and max HP caps)
// The cases: nothing happened / a blow inside the 3 s / a blow before them / healed above what it was / the flask drunk in between (its
// draughts are not given back) / max HP lowered in between (never past the max HP of now) / max HP raised / an overshield (not given
// back: HP only) / a burn ticking (the burn goes on) / the level's heal and 巻き戻しの癒し / a blow just past the 3 s (no sample gap) /
// 長い巻き戻し (5 s) at 165 fps and at 20 fps / down and back up within the 3 s (the life before the fall is not reached into) / a new area
// (nothing yet: the skill does not go off and costs nothing) / the clock set back (a new run) / not while down / a menu open stops the
// clock (paused: game time does not run).
// The way back played out (rewind.js, 2026-12-11): the cast is followed by G.Rewind.DUR s of play before the HP is read. And: not done
// before ~0.8 s, the body carried back bit by bit, settled at the end / no harm of any kind while it goes, no new status, the foes lose
// you, no moving, shooting or switching, the look free / every gun's magazine / the shield and its timed parts / the statuses / 長い巻き戻し's
// 5 s for all of them / 時の殻 and 二度目の機会 from the end / a time stop cast meanwhile, a screen opened, a new area: ended at once.
//   node tests/rewind_test.js [case,case]      (COOP_PORT: the page's port, the browser's is +1000; default 9760)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9760;

const PAGE = `
const I = G.input;
window.__r = {
  init() {
    G.renderer.render = () => {}; G.renderer.compile = () => {};
    const P = G.player; this.home = P.pos.clone(); this.yaw = P.yaw;
    return 1;
  },
  reset(augs) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat;
    G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: false, speed: 1 }; GM.objective = null; GM.waves = null;
    C.clear(); if (A.clearUltAuras) A.clearUltAuras(); A.tasks.length = 0; A.flows.length = 0;
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    for (const a of augs || []) { if (!G.BUFF_BY_ID[a]) throw new Error('no upgrade ' + a); P.buffs.set(a, 1); }
    if (P.temps && P.temps.clear) P.temps.clear();
    P.devMods = null; P.dead = false; P.st = {}; P.os = 0; P.tShields = [];
    P.recalc(); P._skm = null;
    P.pos.copy(this.home); P.vel.set(0, 0, 0); P.yaw = this.yaw; P.pitch = 0; P.grapple.state = 'none'; P.pileState = null;
    P.invulnT = 0; P.hp = P.stats.maxHp; P.flask = G.Flask.max();
    if (G.Rewind) { G.Rewind.finish(true, true); G.Rewind.clear(P); } P.rewinding = null; P.smokeT = 0;
    P.history = []; if (P.hpLog) P.hpLog = [];
    P.elBrittle = 0; P.elFrozen = 0; P.au = null; I.clear();
    while (P.weapons.length > 1) P.weapons.pop(); P.wIdx = 0; for (const w of P.weapons) { w.reloading = false; w.mag = G.weapons.stats(w).mag; }
    if (A.augD) { A.augD.again = null; A.augD.dd.length = 0; }
    for (let i = 1; i < P.skills.length; i++) P.skills[i] = null;
    this.log = [];
    return 1;
  },
  hit(n) { const P = G.player; P.invulnT = 0; return G.combat.damagePlayer(n, { src: 'ranged', fixed: true }); },
  // plays sec seconds of game time at dt a frame; ev: [[at s from now, fn]] done between frames, the HP logged after them
  play(sec, ev, dt) {
    const GM = G.game, P = G.player; dt = dt || 0.05; this.dt = dt;
    const t0 = GM.time, todo = (ev || []).slice().sort((a, b) => a[0] - b[0]);
    const n = Math.round(sec / dt);
    for (let i = 0; i <= n; i++) {
      while (todo.length && GM.time - t0 >= todo[0][0] - 1e-9) todo.shift()[1]();
      this.log.push({ t: GM.time, hp: P.hp, os: P.os, dead: P.dead });
      if (i < n) GM.step(dt, 1);
    }
  },
  // the HP at game time t, by the test's own log
  hpAt(t) { let h = this.log[0]; for (const e of this.log) if (e.t <= t + 1e-9) h = e; return h; },
  slot(lv) { const A = G.abilities, s = A.makeSlot('rewind'); s.lv = lv || 0; G.player.skills[1] = s; return s; },
  cast(s, back) {
    const GM = G.game, P = G.player, A = G.abilities, m = A.skm('rewind');
    s = s || this.slot(); s.cd = 0;
    back = back || (3 + (m.x_time ? 2 : 0));
    const before = P.hp, mx = P.stats.maxHp, now = GM.time, past = this.hpAt(now - back), L = A.totalLv(s), hk = Math.max(0, 1 + P.stats.healMul);
    const os0 = past.os, flask0 = P.flask;
    A.cast(s);
    const went = s.cd > 0;
    if (went) this.play(G.Rewind.DUR + 0.1, null, this.dt);
    let exp = Math.min(mx, Math.max(before, past.hp));
    if (L > 0) exp = Math.min(mx, exp + mx * 0.006 * L * hk);
    if (m.x_heal) exp = Math.min(mx, exp + mx * 0.06 * hk);
    return { went, before: +before.toFixed(1), past: +past.hp.toFixed(1), exp: +exp.toFixed(1), got: +P.hp.toFixed(1), max: mx, lv: L, os0: +os0.toFixed(1), os: +P.os.toFixed(1), flask0, flask: P.flask };
  },
  // ---- the cases ----
  none() { this.reset(); this.play(3.6); return this.cast(); },
  hit_in() { this.reset(); this.play(3.6, [[2.0, () => this.hit(40)]]); return this.cast(); },
  hit_before() { this.reset(); this.play(4.6, [[0.6, () => this.hit(40)]]); return this.cast(); },
  hit_twice() { this.reset(); this.play(4.6, [[0.4, () => this.hit(30)], [2.4, () => this.hit(40)]]); return this.cast(); },
  healed_above() { this.reset(); this.play(4.6, [[0.4, () => this.hit(60)], [2.4, () => G.combat.heal(40, true)]]); return this.cast(); },
  flask() {
    this.reset(); this.play(4.6, [[0.4, () => this.hit(30)], [1.4, () => this.hit(50)], [2.0, () => G.Flask.apply()]]);
    const r = this.cast(); r.regenLeft = !!G.player.temps.get('regen_flask'); return r;
  },
  flask_mid() {
    this.reset(); this.play(4.0, [[0.4, () => this.hit(80)], [3.3, () => G.Flask.apply()]]);
    const r = this.cast(); r.regenLeft = !!G.player.temps.get('regen_flask'); this.play(2.2); r.after2s = +G.player.hp.toFixed(1); return r;
  },
  maxhp_down() { this.reset(); this.play(3.6, [[2.0, () => { G.player.devMods = { maxHpPct: -0.35 }; G.player.recalc(); }], [2.5, () => this.hit(20)]]); return this.cast(); },
  maxhp_down_lv() { this.reset(); const s = this.slot(4); this.play(3.6, [[2.0, () => { G.player.devMods = { maxHpPct: -0.35 }; G.player.recalc(); }], [2.5, () => this.hit(20)]]); return this.cast(s); },
  maxhp_up() { this.reset(); this.play(3.6, [[1.6, () => { G.player.devMods = { maxHpPct: 0.5 }; G.player.recalc(); }], [2.5, () => this.hit(30)]]); return this.cast(); },
  shield() { this.reset(); this.play(3.6, [[0.2, () => G.combat.overshield(30)], [2.0, () => this.hit(50)]]); return this.cast(); },
  burn() {
    this.reset(); this.play(3.6, [[1.0, () => { const st = G.player.st; st.burn = 6; st.burnLv = 2; }]]);
    const r = this.cast(); r.burnLeft = +(G.player.st.burn || 0).toFixed(2); this.play(0.5); r.after = +G.player.hp.toFixed(1); return r;
  },
  lv_heal() { this.reset(); const s = this.slot(6); this.play(3.6, [[0.3, () => this.hit(50)], [2.0, () => this.hit(20)]]); return this.cast(s); },
  x_heal() { this.reset(['sk_rewind_x_heal']); this.play(3.6, [[0.3, () => this.hit(50)], [2.0, () => this.hit(20)]]); return this.cast(); },
  // a blow 0.05 s before "3 s ago" (50 frames a second), at every phase of the 0.1 s samples: it was taken by then, so it is not undone
  edge() {
    const out = [];
    for (let k = 0; k < 6; k++) {
      this.reset(); this.play(0.02 * k, null, 0.02);
      const T = 3.6, at = T - 3 - 0.05; this.play(T, [[at, () => this.hit(40)]], 0.02);
      out.push(this.cast());
    }
    const bad = out.filter((r) => Math.abs(r.got - r.exp) > 0.6);
    return { n: out.length, bad: bad.length, got: out.map((r) => r.got), exp: out.map((r) => r.exp) };
  },
  long_fast() { this.reset(['sk_rewind_x_time']); this.play(6.5, [[1.2, () => this.hit(30)], [1.8, () => this.hit(40)]], 1 / 165); return this.cast(); },
  long_slow() { this.reset(['sk_rewind_x_time']); this.play(6.5, [[1.2, () => this.hit(30)], [1.8, () => this.hit(40)]], 0.05); return this.cast(); },
  // down (as one who is down lies: no history is kept), up again 2 s later with half the HP, the rewind 0.6 s after: 3 s ago was
  // the life before the fall
  revive() {
    this.reset(); const P = G.player;
    this.play(3.0, [[1.4, () => { P.hp = 0; P.dead = true; }], [2.4, () => { P.dead = false; P.hp = P.stats.maxHp * 0.5; P.invulnT = 0; }]]);
    const r = this.cast(); r.up = +(P.stats.maxHp * 0.5).toFixed(1); return r;
  },
  // an area just come into (spawnAt clears what was kept): at once, and 1 s on with a blow in it
  area() {
    this.reset(); this.play(3.6, [[1.0, () => this.hit(40)]]);
    const P = G.player; P.spawnAt(G.world); this.home = P.pos.clone(); this.log = [{ t: G.game.time, hp: P.hp, os: P.os }];
    const s = this.slot(); const r0 = this.cast(s);
    this.play(1.2, [[0.5, () => this.hit(30)]]); const r1 = this.cast();
    return { now: r0, later: r1 };
  },
  // the clock set back with the history left (as a new run's clock starts at 0): nothing from "the future" is used
  clock_back() {
    this.reset(); this.play(3.6, [[1.0, () => this.hit(60)]]);
    const P = G.player; G.combat.heal(1000, true); G.game.time -= 50; this.log = []; this.play(1.0, [[0.4, () => this.hit(20)]]);
    return this.cast();
  },
  down() {
    this.reset(); this.play(3.6, [[2.0, () => this.hit(40)]]);
    const P = G.player; P.dead = true; const s = this.slot(); s.cd = 0; const h0 = P.hp; G.abilities.cast(s); const r = { went: s.cd > 0, hp0: h0, hp: P.hp }; P.dead = false; return r;
  },
  // ---- the way back played out ----
  // walked a few metres (put forward a little at a time, the way kept as walked), hit inside the 3 s, cast: looked at as it goes
  walk(sec, ev) {
    const P = G.player, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), e = (ev || []).slice();
    for (let k = 0.25; k < sec; k += 0.25) e.push([k, () => { const q = P.pos.clone().addScaledVector(f, 0.22); const sw = G.abilities.bodyWay(P.pos, f.clone(), 0.22); P.pos.copy(sw.pos); }]);
    this.play(sec, e);
  },
  timing() {
    this.reset(); this.walk(3.6, [[2.0, () => this.hit(40)]]);
    const P = G.player, s = this.slot(); s.cd = 0; const before = P.hp, p0 = P.pos.clone();
    G.abilities.cast(s); const R = G.Rewind.state(); if (!R) return { went: false };
    const end = R.way[R.way.length - 1].clone(), len = R.len, d = [];
    for (let i = 0; i < 16; i++) { G.game.step(0.05, 1); d.push({ t: +(0.05 * (i + 1)).toFixed(2), on: !!P.rewinding, back: +P.pos.distanceTo(p0).toFixed(2), hp: +P.hp.toFixed(1) }); }
    G.game.step(0.05, 2);
    return { went: true, len: +len.toFixed(2), before: +before.toFixed(1), d, done: !P.rewinding, hp: +P.hp.toFixed(1), off: +P.pos.distanceTo(end).toFixed(3), stat: G.Rewind.stat };
  },
  guard() {
    this.reset(); this.play(3.6, [[2.0, () => this.hit(30)]]);
    const P = G.player, C = G.combat, W = G.weapons, s = this.slot(); s.cd = 0;
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal || Object.values(G.ENEMY_BY_ID)[0], 5, P.pos.clone().add(new THREE.Vector3(3, 0, 0)), { noSplit: true });
    const tgt0 = e && e.target ? e.target().invisible : null;
    P.weapons.push(W.make(P.weapons[0].id)); const w = P.weapons[0], m0 = w.mag;
    G.abilities.cast(s); G.game.step(0.05, 1);
    const hp0 = P.hp, yaw0 = P.yaw, wIdx0 = P.wIdx, out = { tgt0 };
    out.melee = C.damagePlayer(40, { src: 'melee', fixed: true }); out.shot = C.damagePlayer(40, { src: 'ranged', fixed: true });
    C.explode(P.pos.clone(), 4, 80, { enemy: true }); out.fall = C.damagePlayer(30, { src: 'fall', fixed: true });
    out.statusFree = !(P.st.burn > 0) && !(P.st.poison > 0);
    C.damagePlayer(10, { src: 'ranged', fixed: true, burn: 3, poison: 3, slow: 3 });
    out.statusFree = out.statusFree && !(P.st.burn > 0) && !(P.st.poison > 0) && !(P.st.slow > 0);
    out.tgt = e && e.target ? e.target().invisible : null;
    I.keys.KeyW = true; I.mouse[0] = true; I.pressed.Digit2 = true; I.pressed.KeyR = true; I.mx = 120;
    const pw = P.pos.clone(); G.game.step(0.05, 1);
    I.keys.KeyW = false; I.mouse[0] = false;
    out.hpSame = Math.abs(P.hp - hp0) < 1e-6; out.mag = w.mag === m0; out.wIdx = P.wIdx === wIdx0; out.reload = !w.reloading; out.looked = Math.abs(P.yaw - yaw0) > 0.05;
    I.keys.KeyQ = true; I.pressed.KeyQ = true; const cd2 = s.cd; G.game.step(0.05, 1); I.keys.KeyQ = false;
    out.noSkill = s.cd <= cd2;
    G.game.step(0.05, 14); out.done = !P.rewinding; out.smokeLeft = +P.smokeT.toFixed(2);
    G.game.step(0.05, 6); out.tgtAfter = e && e.target ? e.target().invisible : null;
    if (e) { e.alive = false; e.remove && e.remove(); }
    return out;
  },
  // magazines: A emptied inside (back), B reloaded inside (kept full), C picked up inside then fired (back to when it came), D emptied
  // before the 3 s (kept)
  ammo(augs, T) {
    this.reset(augs); T = T || 3.6; const P = G.player, W = G.weapons, id = P.weapons[0].id;
    const A = P.weapons[0], B = W.make(id), D = W.make(id), full = W.stats(A).mag; P.weapons.push(B, D);
    let Cw = null; B.mag = 2; D.mag = 30 > full ? 1 : Math.max(1, full - 3);
    this.play(T, [[T - 2.6, () => { A.mag = 1; }], [T - 2.0, () => { B.mag = full; }], [T - 1.6, () => { Cw = W.make(id); Cw.mag = full - 1; P.weapons.push(Cw); }], [T - 0.8, () => { Cw.mag = 0; }], [0.2, () => { D.mag = 0; }]]);
    this.cast();
    return { full, A: A.mag, B: B.mag, C: Cw.mag, Cwas: full - 1, D: D.mag };
  },
  // shield: lost inside (back, with the timed part's time as it was then); gained inside (not taken off)
  shield_lost() {
    this.reset(); const P = G.player, C = G.combat;
    this.play(3.6, [[0.2, () => C.overshield(20)], [0.3, () => C.timedShield(25, 6, 150)], [2.0, () => this.hit(60)]]);
    const os1 = P.os; this.cast();
    const t = P.tShields.map((q) => +q.t.toFixed(2)), left = P.tShields.map((q) => +q.left.toFixed(1));
    return { os1: +os1.toFixed(1), os: +P.os.toFixed(1), t, left, cap: +C.osMax().toFixed(1) };
  },
  shield_gained() {
    this.reset(); const P = G.player, C = G.combat;
    this.play(3.6, [[2.0, () => C.overshield(30)]]); const os1 = P.os; this.cast(); return { os1: +os1.toFixed(1), os: +P.os.toFixed(1) };
  },
  // statuses: poison from before (3 stacks; 2 more laid on inside), burn and 脆化 begun inside
  status(augs, T) {
    this.reset(augs); T = T || 3.6; const P = G.player, st = P.st;
    this.play(T, [[T - (T > 4 ? 5.4 : 3.4), () => { st.poison = 12; st.poisonStacks = 3; }], [T - 1.5, () => { st.poisonStacks = 5; st.poison = 12; }], [T - 1.0, () => { st.burn = 6; st.burnLv = 2; }], [T - 0.7, () => { P.elBrittle = 5; }]]);
    const pz = st.poison; this.cast();
    return { burn: +(st.burn || 0).toFixed(2), burnLv: st.burnLv || 0, poison: +(st.poison || 0).toFixed(2), poisonWas: +pz.toFixed(2), stacks: st.poisonStacks || 0, brittle: P.elBrittle || 0 };
  },
  long_all() {
    const a = this.ammo(['sk_rewind_x_time'], 5.6), s = this.status(['sk_rewind_x_time'], 5.6);
    this.reset(['sk_rewind_x_time']); const P = G.player, C = G.combat;
    this.play(5.6, [[0.4, () => C.overshield(25)], [1.2, () => this.hit(40)]]); const r = this.cast();
    return { a, s, hp: r.got, exp: r.exp, os: +P.os.toFixed(1) };
  },
  // 時の殻: the shield comes at the end, not as it is pressed; 二度目の機会 from the end
  aug_timing() {
    this.reset(['sk_rewind_oc_shield', 'sk_rewind_x_again']); const P = G.player, A = G.abilities;
    this.play(3.6); const s = this.slot(); s.cd = 0; A.cast(s); G.game.step(0.05, 1);
    const mid = { os: +P.os.toFixed(1), again: !!(A.augD && A.augD.again) };
    G.game.step(0.05, 18);
    return { mid, os: +P.os.toFixed(1), again: !!(A.augD && A.augD.again), againUntil: A.augD && A.augD.again ? +(A.augD.again.until - G.game.time).toFixed(2) : null };
  },
  // a time stop cast while it goes (refused: nothing else is cast), a new area meanwhile (ended where it is, values settled)
  overlap() {
    this.reset(); this.play(3.6, [[2.0, () => this.hit(40)]]); const P = G.player, A = G.abilities;
    const s = this.slot(); s.cd = 0; const ts = A.makeSlot('chrono'); P.skills[2] = ts; ts.cd = 0;
    A.cast(s); G.game.step(0.05, 2); A.cast(ts); const tsWent = ts.cd > 0; P.skills[2] = null;
    const c0 = G.Rewind.stat.cut; const hp0 = P.hp;
    P.spawnAt(G.world); G.game.step(0.05, 1);
    return { tsWent, ended: !P.rewinding, cut: G.Rewind.stat.cut - c0, hpUp: P.hp > hp0 };
  },
};
1;`;

const T = [
  ['none', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'nothing happened: HP as it is'],
  ['hit_in', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got > r.before, 'a blow inside the 3 s: undone'],
  ['hit_before', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got === r.before, 'a blow before the 3 s: kept'],
  ['hit_twice', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'two blows, one before and one inside: only the one inside undone'],
  ['healed_above', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got === r.before, 'healed above what it was: HP not lowered'],
  ['flask', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.flask === r.flask0, 'the flask drunk inside the 3 s: HP back, the draught not given back'],
  ['flask_mid', (r) => r.went && r.got >= r.exp - 0.6 && r.regenLeft && r.after2s > r.got, 'the flask still mending: what is left of it goes on (mending on the way back too)'],
  ['maxhp_down', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got <= r.max + 1e-6, 'max HP lowered inside the 3 s (level 0): never past the max HP of now'],
  ['maxhp_down_lv', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.got <= r.max + 1e-6, 'max HP lowered inside the 3 s (level 4): never past the max HP of now'],
  ['maxhp_up', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'max HP raised inside the 3 s'],
  ['shield', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && Math.abs(r.os - r.os0) < 0.6, 'an overshield spent inside the 3 s: HP and the overshield back'],
  ['burn', (r) => r.went && Math.abs(r.got - r.exp) < 0.6 && r.burnLeft <= 0 && r.after === r.got, 'a burn begun inside the 3 s: HP back, the burn gone'],
  ['lv_heal', (r) => r.went && r.lv === 6 && Math.abs(r.got - r.exp) < 0.6, "the level's heal on top (0.6% a level)"],
  ['x_heal', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '巻き戻しの癒し: 6% on top'],
  ['edge', (r) => r.bad === 0, 'a blow just past "3 s ago", at every phase of the samples: kept'],
  ['long_fast', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '長い巻き戻し (5 s) at 165 frames a second'],
  ['long_slow', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, '長い巻き戻し (5 s) at 20 frames a second'],
  ['revive', (r) => r.went && Math.abs(r.got - r.up) < 0.6, 'down and up again inside the 3 s: the HP from before the fall is not reached'],
  ['area', (r) => !r.now.went && r.now.got === r.now.before && r.later.went && Math.abs(r.later.got - r.later.exp) < 0.6, 'a new area: nothing kept yet (no cast, no cooldown); 1 s on, back to its start'],
  ['clock_back', (r) => r.went && Math.abs(r.got - r.exp) < 0.6, 'the clock set back: only what came after it is used'],
  ['down', (r) => !r.went && r.hp === r.hp0, 'not while down'],
  ['timing', (r) => r.went && r.len > 0.5 && r.d[13].on && r.d.slice(0, 14).every((q) => q.hp === r.before) && r.d[3].back > 0.02 && r.d[3].back < r.d[9].back && r.d[9].back < r.len && r.done && r.off < 0.05 && r.hp > r.before,
    'the way back: still going at 0.7 s, the body carried back bit by bit, the HP as it was until the end; at the end where the way ends, the HP back'],
  ['guard', (r) => r.melee === 0 && r.shot === 0 && r.fall === 0 && r.hpSame && r.statusFree && r.tgt === true && r.mag && r.wIdx && r.reload && r.looked && r.noSkill && r.done && r.tgtAfter === false,
    'on the way back: no blow, shot, blast, fall or status; the foe loses you (and finds you after); no shot, reload, switch or skill; the look free'],
  ['ammo', (r) => r.A === r.full && r.B === r.full && r.C === r.Cwas && r.D === 0, 'magazines: emptied inside back; reloaded inside kept; picked up inside back to as it came; emptied before kept'],
  ['shield_lost', (r) => Math.abs(r.os - Math.min(45, r.cap)) < 0.6 && r.os1 < 45 && r.t.length === 1 && r.t[0] > 5.5 && r.t[0] < 5.8 && Math.abs(r.left[0] - 25) < 0.6,
    'shield lost inside: back, its timed part with the time it had then (6 s from 0.3 s, 3 s ago: ~5.7 s left)'],
  ['shield_gained', (r) => Math.abs(r.os - r.os1) < 0.01 && r.os > 0, 'shield gained inside: not taken off'],
  ['status', (r) => r.burn === 0 && r.burnLv === 0 && r.brittle === 0 && r.poison > 0 && r.poisonWas - r.poison < 1.0 && r.poison < r.poisonWas && r.stacks === 3,
    'statuses: burn and 脆化 begun inside gone; the poison from before goes on with its time, its stacks back to 3'],
  ['long_all', (r) => r.a.A === r.a.full && r.a.C === r.a.Cwas && r.a.D === 0 && r.s.burn === 0 && r.s.stacks === 3 && Math.abs(r.hp - r.exp) < 0.6 && r.os > 0,
    '長い巻き戻し: 5 s for the magazines, the statuses, the HP and the shield'],
  ['aug_timing', (r) => r.mid.os === 0 && !r.mid.again && r.os > 0 && r.again && r.againUntil > 3.5, '時の殻 and 二度目の機会: from the end of the way back, not the press'],
  ['overlap', (r) => !r.tsWent && r.ended && r.cut === 1 && r.hpUp, 'a time stop refused while it goes; a new area meanwhile: ended at once, the HP settled'],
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
    await p.eval('__r.init()');
    const want = process.argv[2] ? process.argv[2].split(',') : null;
    for (const [k, test, what] of T) {
      if (want && !want.includes(k)) continue;
      const r = JSON.parse(await p.eval(`JSON.stringify(__r.${k}())`));
      ok(test(r), `${what}  ${JSON.stringify(r)}`);
      await sleep(30);
    }
    // a menu open: the game's clock stands (the 3 s are game time), and the history with it
    if (!want || want.includes('paused')) {
      const r = JSON.parse(await p.eval("__r.reset(); G.game.dev = { god: true, speed: 1 }; G.game.state = 'paused'; window.__pt = [G.game.time, G.player.history.length]; JSON.stringify(1)"));
      await sleep(1500);
      const q = JSON.parse(await p.eval("const o = { dt: +(G.game.time - __pt[0]).toFixed(3), dh: G.player.history.length - __pt[1] }; G.game.state = 'playing'; JSON.stringify(o)"));
      ok(r === 1 && q.dt === 0 && q.dh === 0, `a menu open: the game's clock and the history stand still ${JSON.stringify(q)}`);
    }
    if (!want || want.includes('paused_mid')) {
      await p.eval("__r.reset(); __r.play(3.6, [[2.0, () => __r.hit(40)]]); __r.s1 = __r.slot(); __r.s1.cd = 0; window.__h0 = G.player.hp; G.abilities.cast(__r.s1); G.game.step(0.05, 2); G.game.state = 'paused'; 1");
      await sleep(400);
      const q = JSON.parse(await p.eval("window.__o = { on: !!G.player.rewinding, up: G.player.hp > __h0, sat: G.Post && G.Post.set ? G.Post.set.sat : 1 }; G.game.state = 'playing'; JSON.stringify(__o)"));
      ok(!q.on && q.up && Math.abs(q.sat - 1) < 1e-6, `a screen opened on the way back: ended at once, settled, the colour back ${JSON.stringify(q)}`);
    }
    // real frames (not stepped): the look of it on screen, the sound asked for at the start and the end
    // (asked for, not played: on a machine whose audio falls behind what is asked is turned away, audio.js tooMuch)
    if (!want || want.includes('live')) {
      await p.eval("__r.reset(); __r.play(3.6, [[2.0, () => __r.hit(40)]]); window.__asked = { run: 0, end: 0 }; { const f = G.sfx.rewind; G.sfx.rewind = function (k) { __asked[k]++; return f.apply(this, arguments); }; } __r.s1 = __r.slot(); __r.s1.cd = 0; G.abilities.cast(__r.s1); 1");
      await sleep(250);
      const a = JSON.parse(await p.eval("JSON.stringify({ on: !!G.player.rewinding, fx: +(document.getElementById('rwfx') || { style: { opacity: 0 } }).style.opacity, ghosts: G.Rewind.ghostCount(), sat: G.Post && G.Post.set ? G.Post.set.sat : 1, run: __asked.run })"));
      await sleep(900);
      const b = JSON.parse(await p.eval("JSON.stringify({ on: !!G.player.rewinding, end: __asked.end, runs: __asked.run, played: G.sfx.rewindStat, refused: (G.sfx.vstat || {}).refused, sat: G.Post && G.Post.set ? G.Post.set.sat : 1 })"));
      ok(a.on && a.fx > 0.2 && a.sat < 0.9 && a.run === 1 && !b.on && b.end === 1 && b.runs === 1 && Math.abs(b.sat - 1) < 1e-6, `live: cold frame and drained colour while it goes, the sound at start and end once each ${JSON.stringify({ a, b })}`);
    }
    await p.eval("__r.reset(); G.game.dev = { god: true, speed: 1 }; 1");
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nREWIND TEST FAILED (' + fails + ')' : '\nREWIND TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
