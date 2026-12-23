'use strict';
// The nine upgrades of js/skillfull_b.js (docs/skill_boons_spec.md, 3): each skill set off with the upgrade, tapped and held to its last
// step. Seven do nothing of theirs on a tap; 引きずり込み and 水柱 do it either way.
//   真空         half the blow again 0.5 s after the wave, those struck brought back before where you stood; not one behind you
//   焼き切り     30% of the shield it broke, whatever your own damage is; nothing where the shield held or there was none
//   霜柱         one that falls frozen freezes those within 3 m, and those do not pass it on
//   名指し       an elite and a great foe of an elite area at 15% or less are taken, not at 20%, never a guardian; without it no elite is, however low
//   地盤沈下     40% slower for 5 s, not a guardian
//   せり上がり   an ordinary foe goes up some 2 m and takes half the blow as it lands; a guardian does not
//   氷河期       30% slower for 6 s after the ice lets go; a guardian's walk as well, not its moves
//   引きずり込み what is held comes to the middle; not a guardian
//   水柱         100 once to all in it as the whirl ends, an ordinary foe thrown up
//   net          a guest's: the host is asked for what moves a foe, and does it
//   after        nothing of any of them left: no object, no task, no zone; nor when the area is left half way
//   node tests/skillfull_b_test.js [names, e.g. shockwave,grasp]        (COOP_PORT: the port)
// The game's clock is stepped by hand, nothing is drawn and nothing is heard.
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9915;

function setup() {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, I = G.input, E = G.enemies, SC = G.SkillCast, VX = G.vfx, BS = G.bosses, V = (x, y, z) => new THREE.Vector3(x, y, z), DT = 1 / 60;
  const T = (window.__fb = { t: 0, log: [] });
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; if (G.Post) G.Post.active = false;
  // a floor of its own over the area
  const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, Y = 120, home = V(cx, Y, cz);
  w.addCollider(cx - 24, Y - 1, cz - 30, cx + 24, Y, cz + 24, { surf: 'stone' });
  w.reachMask = null; GM.objective = null; GM.waves = null; E.clear(); GM.dev = { god: true, speed: 1 };
  w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) { const h = e.hp, s = e.shield || 0, r = de.apply(this, arguments); T.log.push({ e, t: T.t, a, sk: (i && i.sk) || C.curSk, src: i && i.src, proc: !!(i && i.proc), rx: i && i.rx, d: Math.max(0, h - e.hp), sh: s - (e.shield || 0), y: e.pos.y - Y }); return r; };
  const step = (n) => { for (let i = 0; i < n; i++) { for (const f of T.foes) if (f.keep) f.e.pos.copy(f.keep); GM.step(DT, 1); T.t += DT; } };
  T.run = (s, each) => { const t0 = T.t; for (let i = 0, n = Math.round(s / DT); i < n; i++) { if (each) each(T.t - t0); step(1); } };
  T.foes = []; T.scene0 = 0; T.live0 = 0;
  // foes: [right, ahead, { hp, max, sh, boss (a guardian), great (a great foe of an elite area), free }]; one not free is put back where it
  // was every frame, a free one falls and is pushed as in the game but takes no step of its own
  T.clean = (id, ups, foes) => {
    I.clear(); SC.putAway(); G.CastAnim.stop(); for (const z of C.zones.slice()) VX.zoneEnd(z); C.clear(); VX.clear(); A.tasks.length = 0; A.flows.length = 0; A.charge = null; A.guard = null; G.fx.clearTelegraphs();
    if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.transitioning = false; GM.rewardPending = null; GM.areaCleared = false; GM.objective = null; GM.waves = null;
    for (const f of T.foes) { f.e.alive = false; if (f.e.remove) f.e.remove(); } E.list.length = 0; T.foes = [];
    P.dead = false; P.temps.clear(); P.buffs.clear(); for (const k of ups) { const n = 'sk_' + id + '_' + k; if (!G.BUFF_BY_ID[n]) throw new Error('no upgrade ' + n); P.buffs.set(n, 1); } P._skm = null; P.recalc(); P._skm = null; P.stats.critChance = 0;
    P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.grounded = true; P.dragT = 0; P.hp = P.stats.maxHp; P.invulnT = 0; P.grapple.state = 'none';
    while (P.skills.length < 4) P.skills.push(null); P.skills[0] = P.skills[2] = P.skills[3] = null; P.skills[1] = A.makeSlot(id); P.skills[1].cd = 0;
    T.foes = (foes || []).map(([x, d, o]) => {
      o = o || {}; const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, V(home.x + x, Y, home.z - d), { noLoot: true, noSplit: true }); e.update = () => {}; e.spawning = false; e.noReward = true; e.maxHp = o.max || o.hp || 1e7; e.hp = o.hp || 1e7; e.shield = e.maxShield = o.sh || 0;
      if (o.boss) e.boss = true; if (o.elite) e.elite = true; if (o.great) { e.boss = e.huCC = e.elite = true; }
      e.pos.set(home.x + x, Y, home.z - d); e.grounded = true; e.model.group.position.copy(e.pos); e.updateHits(); const uh = e.updateHits, f = { e, keep: o.free ? null : e.pos.clone() };
      e.update = function (dt) { if (!this.alive) return; C.updateStatus(this, dt); if (!f.keep && this.alive) this.physics(dt, 0, 0, 0); this.model.group.position.copy(this.pos); uh.call(this); };
      return f;
    });
    step(4); P.pos.copy(home); P.vel.set(0, 0, 0); T.log.length = 0; T.scene0 = G.scene.children.length; T.live0 = VX.liveCount();
  };
  // held to its last step (full) or not at all: a skill by its key (one that is placed: the key, then fire), an ultimate as skillcast.js lets it go
  T.cast = (full) => {
    const sk = P.skills[1], id = sk.id, k = G.BIND.skill2[0], place = SC.T[id] && SC.T[id].k === 'place';
    if (A.isUlt(sk)) { A.cast(sk, { chg: SC.worth(sk, full ? 3 : 1) }); step(1); return; }
    I.pressed[k] = true; I.keys[k] = true; step(1);
    if (place) { step(1); I.keys[k] = false; I.released[k] = true; step(10); I.mpressed[0] = true; I.mouse[0] = true; step(1); I.mouse[0] = false; I.mreleased[0] = true; }
    else { step(full ? 69 : 3); I.keys[k] = false; I.released[k] = true; }
    let n = 0; while (!(sk.cd > 0) && n++ < 90) step(1);   // (from here on it has gone off)
  };
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  T.hits = (i, f) => T.log.filter((l) => l.e === T.foes[i].e && (!f || f(l)));
  T.at = (i) => { const p = T.foes[i].e.pos; return [r2(p.x - home.x), r2(home.z - p.z), r2(p.y - Y)]; };
  T.left = () => ({ live: VX.liveCount() - T.live0, tasks: A.tasks.length, flows: A.flows.length, zones: C.zones.length, scene: G.scene.children.length - T.scene0 });
  const late = (l) => l.proc, own = (l) => !l.proc;

  T.shockwave = (k) => {
    T.clean('shockwave', ['x_vacuum'], [[0, 5, { free: 1 }], [2, 6, { free: 1, sh: 1e6 }], [0, -6, { free: 1 }]]); T.cast(k); T.run(0.45); const far = T.at(0)[1], n0 = T.hits(0, late).length; T.run(1.6);
    const a = T.hits(0, own), l = T.hits(0, late), s = T.hits(1, own), sl = T.hits(1, late), o = { far, n0, n: l.length, k: l.length ? r3(l[0].a / a[0].a) : 0, dt: l.length ? r2(l[0].t - a[0].t) : 0, sh: sl.length ? r3(sl[0].sh / s[0].sh) : 0, at: T.at(0), side: T.at(1), behind: T.hits(2).length }; T.run(3); o.left = T.left(); return o;
  };
  T.emp = (k) => {
    T.clean('emp', ['x_fuse'], [[0, 5, { sh: 30 }], [3, 5, { sh: 1e6 }], [-3, 5]]); P.stats.dmg += 0.5; T.foes[0].e.elite = true; T.cast(k); T.run(1.5); const q = (l) => l.src === 'buff', L = T.hits(0, q), o = { sh: T.foes[0].e.shield, n: L.length, d: L.length ? r2(L[0].d) : 0, held: T.hits(1, q).length, bare: T.hits(2, q).length }; T.run(3); o.left = T.left(); return o;
  };
  T.frostnova = (k) => {
    T.clean('frostnova', ['x_hoar'], []); const r = SC.at(P.skills[1], k ? 3 : 1, () => A.scaleP(P.skills[1]).r); T.clean('frostnova', ['x_hoar'], [[0, r - 0.5], [0, r + 2], [0, r + 4.6]]); T.cast(k); T.run(0.7); const fz = (i) => T.foes[i].e.st.frozen > 0 || !!T.foes[i].e._elFrozen, o = { a: fz(0), b0: fz(1) };
    const hit = (i) => { const e = T.foes[i].e; C.damageEnemy(e, 1e9, { src: 'bullet' }); if (e.alive && !(e.hp > 0)) C.killEnemy(e, { src: 'bullet' }); }; hit(0); o.dead = !T.foes[0].e.alive; T.run(0.3); o.b = fz(1); o.c = fz(2); hit(1); T.run(0.3); o.on = fz(2); T.run(9); o.left = T.left(); return o;
  };
  T.harvest = (k) => {
    T.clean('harvest', ['x_named'], [[0, 5, { great: 1, max: 1e6, hp: 1.4e5 }], [3, 5, { great: 1, max: 1e6, hp: 2e5 }], [-3, 5, { boss: 1, max: 1e6, hp: 5e4 }], [5, 5, { max: 1e6, hp: 2e5 }], [-5, 5, { elite: 1, max: 1e6, hp: 1.4e5 }], [0, -5, { elite: 1, max: 1e6, hp: 2e5 }]]); T.cast(k); T.run(1); const o = { great: T.foes[0].e.hp, over: T.hits(1).length, guardian: T.hits(2).length, plain: T.foes[3].e.hp, elite: T.foes[4].e.hp, eliteOver: T.hits(5).length }; T.run(4); o.left = T.left(); return o;
  };
  T.quake = (k) => {
    T.clean('quake', ['x_sink'], [[0, 4], [3, 4, { boss: 1 }], [-3, 4, { great: 1 }]]); T.cast(k); T.run(0.6); const S = (i) => { const s = T.foes[i].e.st; return s.shellSlow > 0 ? [r2(s.shellSlow), s.shellSlowK] : 0; }, o = { a: S(0), boss: S(1), great: S(2) };
    T.foes[0].e.st.stun = 0; if (G.Elem.slowOf(T.foes[0].e) === 0) o.mul = r3(C.speedMul(T.foes[0].e) / ((1 + P.stats.enemySpeed) * G.Depth.speedMul(T.foes[0].e))); T.run(4.9); o.after = S(0); T.run(3); o.left = T.left(); return o;
  };
  T.groundpound = (k) => {
    T.clean('groundpound', ['x_heave'], [[0, 3, { free: 1 }], [1.2, 3.5, { free: 1, boss: 1 }]]); T.cast(k); let top = 0, topB = 0; T.run(2.5, () => { top = Math.max(top, T.foes[0].e.pos.y - Y); topB = Math.max(topB, T.foes[1].e.pos.y - Y); });
    const a = T.hits(0, own), l = T.hits(0, late), o = { top: r2(top), topB: r2(topB), n: l.length, k: l.length ? r3(l[0].a / a[0].a) : 0, dt: l.length ? r2(l[0].t - a[0].t) : 0, y: l.length ? r2(l[0].y) : 0, boss: T.hits(1, late).length }; T.run(2.5); o.left = T.left(); return o;
  };
  T.ult_cryo = (k) => {
    T.clean('ult_cryo', ['x_iceage'], [[0, 4], [3, 4, { boss: 1 }], [-3, 4, { great: 1 }]]); const own0 = BS.ownerOf, at0 = BS.active, g = T.foes[1].e, bo = { pos: V(0, 0, 0), parts: [], act: null, dead: false, update(dt) { this.pos.x += 3 * dt; } };
    BS.ownerOf = (e) => (e === g ? bo : own0.apply(BS, arguments)); const o = { frozen: 0, slow: 0, great: 0 }; let t0 = 0;
    // (a guardian's walk for a second, asked of BS.update itself)
    const walk = (act) => { const x = bo.pos.x; bo.act = act || null; BS.active = bo; try { for (let i = 0; i < 60; i++) BS.update(DT); } finally { BS.active = at0; bo.act = null; } return r2(bo.pos.x - x); };
    try {
      T.cast(k); T.run(0.8); o.walk = walk(); o.move = walk({ t: 0 });
      T.run(20, (t) => { const s = T.foes[0].e.st, q = T.foes[2].e.st; if (s.frozen > 0) { o.frozen = t; t0 = t; } else if (s.slow > 0) o.slow = t - t0; if (q.frozen > 0) o.gf = t; else if (q.shellSlow > 0) { o.great = t - (o.gf || 0); o.gk = q.shellSlowK; } }); o.walk2 = walk();
    } finally { BS.ownerOf = own0; }
    o.slow = r2(o.slow); o.great = r2(o.great); o.frozen = r2(o.frozen); o.left = T.left(); return o;
  };
  // (the two that are placed: the foes are put round where it was laid)
  const around = (z, L) => L.forEach(([x, d], i) => { const f = T.foes[i], p = V(z.pos.x + x, Y, z.pos.z - d); f.e.pos.copy(p); if (f.keep) f.keep.copy(p); });
  T.grasp = (k) => {
    T.clean('grasp', k ? ['x_drag'] : [], [[0, 20, { free: 1 }], [2, 20, { free: 1, boss: 1 }]]); P.pitch = -0.25; T.cast(0); const z = C.zones.find((q) => q.kind === 'grasp'); if (!z) return { none: 1 }; around(z, [[z.r - 1, 0], [0, 2]]); const D = (i) => r2(Math.hypot(T.foes[i].e.pos.x - z.pos.x, T.foes[i].e.pos.z - z.pos.z)), o = { from: D(0) };
    T.run(z.dur - z.t - 0.05); o.to = D(0); o.boss = D(1); T.run(4); o.left = T.left(); return o;
  };
  T.whirlpool = (k) => {
    T.clean('whirlpool', k ? ['x_spout'] : [], [[0, 20, { free: 1 }], [2, 20, { free: 1, boss: 1 }], [4, 20]]); P.pitch = -0.25; T.cast(0); const z = C.zones.find((q) => q.kind === 'whirl'); if (!z) return { none: 1 }; around(z, [[1.5, 0], [0, 2], [z.r + 2, 0]]);
    T.run(Math.max(0, z.dur - z.t - 0.05)); T.log.length = 0; let top = 0, topB = 0; T.run(1.2, () => { top = Math.max(top, T.foes[0].e.pos.y - Y); topB = Math.max(topB, T.foes[1].e.pos.y - Y); }); const L = T.hits(0, own), sc = 100 * A.power(P.skills[1]), o = { n: L.length, k: L.length ? r3(L[0].a / sc) : 0, boss: T.hits(1, own).length, out: T.hits(2).length, by: [...new Set(T.hits(2).map((l) => [l.src, l.sk, l.rx].filter(Boolean).join(' ')))], top: r2(top), topB: r2(topB) }; T.run(3); o.left = T.left(); return o;
  };
  // a guest's: the machine that moves the foe is asked to (F.toHost), and what that one does when it is asked (F.fromGuest)
  T.net = () => {
    const F = A.fullB, h0 = F.toHost, sent = [], o = {}; F.toHost = (m) => { sent.push(m); return true; };
    try { T.clean('groundpound', ['x_heave'], [[0, 3, { free: 1 }]]); T.foes[0].e._rep = true; T.foes[0].e._nid = 7; T.cast(1); T.run(2); o.sent = sent.map((m) => [m.k, m.a.join(), m.v]); o.late = T.hits(0, late).length; } finally { F.toHost = h0; }
    T.clean('groundpound', [], [[0, 3, { free: 1 }], [3, 3, { free: 1, boss: 1 }], [4, 6, { free: 1 }]]); const find = (n) => (T.foes[n] ? T.foes[n].e : null); let top = 0, topB = 0;
    F.fromGuest({ k: 1, a: [0, 1, 99], v: 50 }, find); F.fromGuest({ k: 3, a: [home.x + 4, Y, home.z - 9, 5], v: 1.5 }, find); F.fromGuest({ k: 3, a: ['x'], v: 1 }, find); F.fromGuest({ k: 1, a: [null], v: 'x' }, find);
    T.run(3, () => { top = Math.max(top, T.foes[0].e.pos.y - Y); topB = Math.max(topB, T.foes[1].e.pos.y - Y); }); o.top = r2(top); o.topB = r2(topB); o.drawn = r2(9 - T.at(2)[1]); o.left = T.left(); return o;
  };
  // the area left half way through each
  T.away = (id, up) => { T.clean(id, [up], [[0, 5, { sh: 20, free: 1 }]]); if (id === 'grasp' || id === 'whirlpool') P.pitch = -0.4; T.cast(1); T.run(0.35); const n = T.log.length; GM.area++; C.clear(); VX.clear(); T.run(3.5); const o = { hits: T.log.slice(n).filter((l) => l.src !== 'dot').length, by: [...new Set(T.log.slice(n).map((l) => [l.src, l.sk, l.rx].filter(Boolean).join(' ')))], left: T.left() }; GM.area--; return o; };
}

// ev: runs an expression in the page and gives its value. The checks alone, so that they can be asked of the game wherever it runs
async function checks(ev, want, ok) {
  const near = (a, b, k) => Math.abs(a - b) <= k, bare = (l) => !!l && l.live <= 0 && !l.tasks && !l.flows && !l.zones && l.scene <= 4;   // (scene: the game's own pools may have grown by a few)
  const both = async (n, f) => { if (want && !want.includes(n)) return; const a = await ev(`__fb.${n}(0)`), b = await ev(`__fb.${n}(1)`); f(a, b); ok(bare(b.left), `  ${n}: nothing left of it`, b.left); };
  const defs = await ev("['sk_shockwave_x_vacuum', 'sk_emp_x_fuse', 'sk_frostnova_x_hoar', 'sk_harvest_x_named', 'sk_quake_x_sink', 'sk_groundpound_x_heave', 'sk_ult_cryo_x_iceage', 'sk_grasp_x_drag', 'sk_whirlpool_x_spout'].map((k) => G.BUFF_BY_ID[k]).map((b) => b && [b.name.replace(/（.*）$/, ''), b.rarity])");
  ok(defs.every(Boolean) && defs.map((d) => d.join(' ')).join() === '真空 epic,焼き切り epic,霜柱 epic,名指し legendary,地盤沈下 rare,せり上がり rare,氷河期 rare,引きずり込み epic,水柱 epic', 'the nine are there', defs);
  await both('shockwave', (a, b) => {
    ok(!a.n && a.at[1] > 5.5, '真空, a tap: pushed away and no more', a);
    ok(!b.n0 && b.n === 1 && near(b.k, 0.5, 0.01) && near(b.dt, 0.45, 0.15) && b.far > 5.5 && near(b.sh, 0.5, 0.02) && !b.behind, '  held: half the blow again half a second after, not on one behind you', b);
    ok(b.at[1] > 2 && b.at[1] < 4 && Math.hypot(b.side[0], b.side[1]) < 4, '  and they are before where you stood', [b.at, b.side]);
  });
  await both('emp', (a, b) => { ok(!(a.sh > 0) && !a.n, '焼き切り, a tap: the shield broken and no more', a); ok(!(b.sh > 0) && b.n === 1 && near(b.d, 9, 0.1) && !b.held && !b.bare, '  held: 30% of the shield it broke, whatever your own damage is; not where it held, nor where there was none', b); });
  await both('frostnova', (a, b) => { ok(a.a && a.dead && !a.b, '霜柱, a tap: only the one it reached', a); ok(b.a && b.dead && !b.b0 && b.b && !b.c && !b.on, '  held: the one 2.5 m from where it fell freezes as well, not one farther, and it goes no further', b); });
  await both('harvest', (a, b) => { ok(a.great > 0 && a.elite > 0 && !a.eliteOver && !(a.plain > 0), '名指し, a tap: the ordinary one alone, no elite, no great one', a); ok(!(b.great > 0) && !(b.elite > 0) && !b.over && !b.eliteOver && !b.guardian && !(b.plain > 0), '  held: the elite and the great one taken at 14%, not at 20%, never a guardian', b); });
  await both('quake', (a, b) => { ok(!a.a && !a.great, '地盤沈下, a tap: no slower', a); ok(b.a && b.a[0] > 4.2 && b.a[0] <= 5 && b.a[1] === 0.4 && !b.boss && b.great && (b.mul === undefined || near(b.mul, 0.6, 0.01)) && !b.after, '  held: 40% slower for 5 s, a great one too, not a guardian', b); });
  await both('groundpound', (a, b) => { ok(!a.n && a.top < 0.8, 'せり上がり, a tap: not thrown up', a); ok(b.top > 1.8 && b.top < 2.8 && b.topB < 0.8 && b.n === 1 && near(b.k, 0.5, 0.01) && b.dt > 0.7 && b.dt < 1.2 && b.y < 0.2 && !b.boss, '  held: up some 2 m, half the blow as it lands; not a guardian', b); });
  await both('ult_cryo', (a, b) => {
    ok(a.frozen > 0 && a.slow < 0.1 && near(a.walk, 3, 0.05), '氷河期, a tap: free is free', a);
    ok(b.frozen > a.frozen && near(b.slow, 6, 0.2) && near(b.great, 6, 0.3) && near(b.gk, 0.3, 0.001), '  held: 6 s more after the ice, a great one too', b);
    ok(near(b.walk, 2.1, 0.05) && near(b.move, 3, 0.05) && near(b.walk2, 3, 0.05), "  a guardian's walk 30% slower, not its moves, and over in the end", [b.walk, b.move, b.walk2]);
  });
  await both('grasp', (a, b) => { ok(near(a.to, a.from, 0.1), '引きずり込み, without it: held where it is', a); ok(b.to < 1.7 && near(b.boss, 2, 0.1), '  with it, on a tap: brought to the middle, not a guardian', b); });
  await both('whirlpool', (a, b) => { ok(!a.n && a.top < 0.1, '水柱, without it: it ends', a); ok(b.n === 1 && near(b.k, 1, 0.01) && b.boss === 1 && !b.out && b.top > 1.6 && b.topB < 0.1, '  with it, on a tap: 100 once to those in it, the ordinary one thrown up', b); });
  if (!want || want.includes('net')) { const o = await ev('__fb.net()'); ok(o.sent.length === 1 && o.sent[0].join() === '1,7,10' && o.late === 1, "a guest's: the host is asked to throw it up, the second blow still falls", o); ok(o.top > 2.8 && o.top < 3.6 && o.topB < 0.1 && o.drawn > 1 && o.drawn < 1.7 && bare(o.left), '  the host asked: thrown (never harder than it should), drawn in, not a guardian', o); }
  if (!want) for (const [id, up] of [['shockwave', 'x_vacuum'], ['emp', 'x_fuse'], ['frostnova', 'x_hoar'], ['quake', 'x_sink'], ['groundpound', 'x_heave'], ['ult_cryo', 'x_iceage'], ['grasp', 'x_drag'], ['whirlpool', 'x_spout']]) { const o = await ev(`__fb.away('${id}', '${up}')`); ok(!o.hits && bare(o.left), `${id}, the area left half way: nothing goes on`, o); }
}
module.exports = { setup, checks };

if (require.main === module) (async () => {
  const { serve, launch } = require('./coop/cdp');
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), want = process.argv[2] ? process.argv[2].split(',') : null;
  let fails = 0;
  const ok = (c, m, x) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(`(${setup})(); 1`);
    await checks(J, want, ok);
    ok(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { fails++; console.log('FAIL threw: ' + ((e && e.stack) || e)); } finally { ch.close(); srv.close(); }
  console.log(`${((Date.now() - T0) / 1000).toFixed(0)}s  ` + (fails ? `SKILLFULL_B TEST FAILED (${fails})` : 'SKILLFULL_B TEST PASSED'));
  process.exit(fails ? 1 : 0);
})();
