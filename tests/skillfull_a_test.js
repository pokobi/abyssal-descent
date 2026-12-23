'use strict';
// The eight upgrades of js/skillfull_a.js (docs/skill_boons_spec.md, 3): each skill set off by its key with the upgrade, tapped and held
// to its last step. Seven do nothing of theirs on a tap; 風下 does it either way.
//   串刺し   the first foe goes to the wall with the spear and is stunned 2 s from there; one behind it is struck, not taken; not a guardian;
//            never over the edge of the floor
//   火の尾   the way the ball flew burns 3 s, a foe in it every half second; one beside it not
//   鉄くず   the foes' shots within 6 m are taken while it draws, none after, and hurt no one
//   破城槌   -48% from behind while it runs, the whole shield of the one it meets gone
//   氷柱     60% of the spear's blow and ice within 3 m, 2 s after
//   水たまり 6 s of water on whoever stands in it, and on no one else
//   くさび   60% of the stake's blow within 4 m, 2 s after, where the foe it is in has gone to
//   風下     1.5 m a second the way it was thrown, stopped by a wall
//   after    nothing of any of them left: no object, no task, no zone, no shot; nor when the area is left half way
//   node tests/skillfull_a_test.js [names, e.g. spear,toxic]        (COOP_PORT: the port)
// The game's clock is stepped by hand, nothing is drawn and nothing is heard.
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9913;

function setup() {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, I = G.input, E = G.enemies, SC = G.SkillCast, VX = G.vfx, V = (x, y, z) => new THREE.Vector3(x, y, z), DT = 1 / 60;
  const T = (window.__fa = { t: 0, log: [], wet: [] });
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; if (G.Post) G.Post.active = false;
  // a floor of its own over the area, a wall across it 20 m ahead
  const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, Y = 120, home = V(cx, Y, cz);
  w.addCollider(cx - 14, Y - 1, cz - 24, cx + 14, Y, cz + 12, { surf: 'stone' }); w.addCollider(cx - 14, Y, cz - 21, cx + 14, Y + 8, cz - 20, { surf: 'stone' });
  w.reachMask = null; GM.objective = null; GM.waves = null; E.clear(); GM.dev = { god: true, speed: 1 };
  w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) { const h = e.hp, s = e.shield || 0, r = de.apply(this, arguments); T.log.push({ e, t: T.t, a, sk: (i && i.sk) || C.curSk, src: i && i.src, proc: !!(i && i.proc), d: Math.max(0, h - e.hp), sh: s - (e.shield || 0) }); return r; };
  const eg = G.Elem.give; G.Elem.give = function (e, el) { T.wet.push({ e, el, t: T.t }); return eg.apply(this, arguments); };
  const step = (n) => { for (let i = 0; i < n; i++) { for (const f of T.foes) if (f.keep) f.e.pos.copy(f.keep); GM.step(DT, 1); T.t += DT; } };
  T.run = (s, each) => { const t0 = T.t; for (let i = 0, n = Math.round(s / DT); i < n; i++) { if (each) each(T.t - t0); step(1); } };
  T.foes = [];
  T.scene0 = 0;
  // foes: [right, ahead, { hp, sh, boss, free }]; one not free is put back where it was every frame
  T.clean = (id, ups, foes) => {
    I.clear(); SC.putAway(); G.CastAnim.stop(); for (const z of C.zones.slice()) VX.zoneEnd(z); C.clear(); VX.clear(); A.tasks.length = 0; A.flows.length = 0; A.charge = null; A.guard = null; G.fx.clearTelegraphs();
    if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.transitioning = false; GM.rewardPending = null; GM.areaCleared = false; GM.objective = null; GM.waves = null;
    for (const f of T.foes) { f.e.alive = false; if (f.e.remove) f.e.remove(); } E.list.length = 0; T.foes = [];
    P.dead = false; P.temps.clear(); P.buffs.clear(); for (const k of ups) { const n = 'sk_' + id + '_' + k; if (!G.BUFF_BY_ID[n]) throw new Error('no upgrade ' + n); P.buffs.set(n, 1); } P._skm = null; P.recalc(); P._skm = null; P.stats.critChance = 0;
    P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.grounded = true; P.dragT = 0; P.hp = P.stats.maxHp; P.invulnT = 0; P.grapple.state = 'none';
    while (P.skills.length < 4) P.skills.push(null); P.skills[0] = P.skills[2] = P.skills[3] = null; P.skills[1] = A.makeSlot(id); P.skills[1].cd = 0;
    T.foes = (foes || []).map(([x, d, o]) => {
      o = o || {}; const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, V(home.x + x, Y, home.z - d), { noLoot: true, noSplit: true }); e.update = () => {}; e.spawning = false; e.noReward = true; e.maxHp = e.hp = o.hp || 1e7; e.shield = e.maxShield = o.sh || 0; if (o.boss) e.boss = true;
      e.pos.set(home.x + x, Y, home.z - d); e.model.group.position.copy(e.pos); e.updateHits(); const uh = e.updateHits; e.update = function () { this.model.group.position.copy(this.pos); uh.call(this); };
      return { e, keep: o.free ? null : e.pos.clone() };
    });
    step(4); P.pos.copy(home); P.vel.set(0, 0, 0); T.log.length = 0; T.wet.length = 0; T.scene0 = G.scene.children.length; T.live0 = VX.liveCount();
  };
  // the skill's key down, held so long, let up (one that is placed: the key, then fire)
  T.cast = (hold) => {
    const id = P.skills[1].id, k = G.BIND.skill2[0], place = SC.T[id] && SC.T[id].k === 'place';
    I.pressed[k] = true; I.keys[k] = true; step(1);
    if (place) { step(1); I.keys[k] = false; I.released[k] = true; step(10); I.mpressed[0] = true; I.mouse[0] = true; step(1); I.mouse[0] = false; I.mreleased[0] = true; }
    else { step(Math.max(1, Math.round(hold / DT))); I.keys[k] = false; I.released[k] = true; }
    let n = 0; while (!(P.skills[1].cd > 0) && n++ < 90) step(1);   // (from here on the throw has left the hand)
    return P.skills[1].cd > 0;
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  T.hits = (i, f) => T.log.filter((l) => l.e === T.foes[i].e && (!f || f(l)));
  T.at = (i) => { const p = T.foes[i].e.pos; return [r2(p.x - home.x), r2(home.z - p.z), r2(p.y - Y)]; };
  T.left = () => ({ live: VX.liveCount() - T.live0, tasks: A.tasks.length, flows: A.flows.length, zones: C.zones.length, shots: C.projectiles.length, scene: G.scene.children.length - T.scene0 });
  const FULL = 1.15, TAP = 0.05, of = (k) => (k ? FULL : TAP);

  T.spear = (k) => {
    T.clean('spear', ['x_skewer'], [[0, 6, { free: 1 }], [0, 12]]); T.cast(of(k)); const S = { stun: 0, late: 0 };
    T.run(1.5, () => { S.stun = Math.max(S.stun, T.foes[0].e.st.stun || 0); }); S.at = T.at(0); S.other = T.at(1); S.hit = T.hits(1).length; T.run(5); S.left = T.left(); return S;
  };
  T.spear2 = () => {
    const o = {}; T.clean('spear', ['x_skewer'], [[0, 6, { free: 1, boss: 1 }]]); T.cast(FULL); T.run(1.5); o.boss = T.at(0);
    // (the edge of the floor, 12 m behind)
    T.clean('spear', ['x_skewer'], [[0, -5, { free: 1 }]]); P.yaw = Math.PI; T.cast(FULL); T.run(1.5); o.edge = T.at(0); P.yaw = 0; return o;
  };
  T.fireball = (k) => {
    T.clean('fireball', ['x_tail'], [[0.7, 8], [3.6, 8]]); T.cast(of(k)); T.run(1.2); const n = T.hits(0, (l) => l.proc).length; T.run(5);
    const L = T.hits(0, (l) => l.proc); return { n, all: L.length, span: L.length ? r2(L[L.length - 1].t - L[0].t) : 0, gap: L.length > 1 ? r2(L[1].t - L[0].t) : 0, beside: T.hits(1, (l) => l.proc).length, left: T.left() };
  };
  T.magnet = (k) => {
    T.clean('magnet', ['x_scrap'], [[0, 9]]); const o = {}; const shot = (x, d) => C.spawnProjectile({ kind: 'bolt', pos: V(home.x + x, Y + 1.5, home.z - d), vel: V(-x * 0.2, 0, 1), owner: 'enemy', dmg: 20, radius: 0.1, life: 9 });
    T.cast(of(k)); T.run(0.35); const a = shot(4, 9), b = shot(12, 9); T.run(0.55); o.near = C.projectiles.includes(a) && a.owner === 'enemy'; o.far = C.projectiles.includes(b) && b.owner === 'enemy';
    T.run(1); const c = shot(4, 9); T.run(0.4); o.after = C.projectiles.includes(c) && c.owner === 'enemy'; for (const p of [a, b, c]) if (C.projectiles.includes(p)) C.dropProjectile(p); T.run(3); o.left = T.left(); return o;
  };
  T.ram = (k) => {
    T.clean('sk_shieldrush', ['x_ram'], [[0, 5, { sh: 1e5 }]]); const o = { rear: [] }, e = T.foes[0].e; T.cast(of(k));
    T.run(1.5, () => { if (A.charge && A.charge.going) o.rear.push(r2(A.rushGuard(100, { src: 'x', pos: P.pos.clone().add(V(0, 1, 6)) }))); }); o.rear = [Math.min(...o.rear), Math.max(...o.rear)]; o.sh = e.shield; o.after = A.rushGuard(100, { src: 'x', pos: P.pos.clone().add(V(0, 1, 6)) }); T.run(2.5); o.left = T.left(); return o;
  };
  T.icespear = (k) => {
    T.clean('icespear', ['x_icicle'], [[1.4, 18.8], [5.5, 18.8], [0, 6]]); T.cast(of(k)); T.run(1.8); const early = T.hits(0, (l) => l.proc).length; T.run(1.2); const L = T.hits(0, (l) => l.proc), own = T.hits(2, (l) => !l.proc && l.sk === 'icespear')[0];
    const o = { early, n: L.length, k: L.length && own ? r2(L[0].a / own.a) : 0, ice: T.wet.filter((q) => q.e === T.foes[0].e && q.el === 'ice').length, far: T.hits(1, (l) => l.proc).length }; T.run(3); o.left = T.left(); return o;
  };
  T.waterbolt = (k) => {
    T.clean('waterbolt', ['x_puddle'], [[0, 9], [1.2, 9], [6, 9]]); T.cast(of(k)); T.run(8); const L = T.wet.filter((q) => q.e === T.foes[1].e && q.el === 'water'), z = L.slice(-1)[0];
    return { n: L.length, span: L.length ? r2(z.t - L[0].t) : 0, out: T.wet.filter((q) => q.e === T.foes[2].e).length, left: T.left() };
  };
  T.pile = (k) => {
    T.clean('sk_pile', ['x_wedge'], [[0, 6], [2.5, 6], [6, 6], [7, 2]]); T.cast(of(k)); T.run(1); const f = T.foes[0]; f.keep = V(home.x + 6, Y, home.z - 3);   // (the one it is in goes elsewhere: it bursts there)
    T.run(1.8); const q = (l) => l.proc && l.sk === 'sk_pile', own = T.hits(0, (l) => !l.proc)[0], L = T.hits(0, q), o = { n: L.length, k: L.length && own ? r2(L[0].a / own.a) : 0, at: L.length && own ? r2(L[0].t - own.t) : 0, old: T.hits(1, q).length, near: [T.hits(2, q).length, T.hits(3, q).length] }; T.run(2); o.left = T.left(); return o;
  };
  T.toxic = (k) => {
    T.clean('toxic', k ? ['x_drift'] : [], []); P.pitch = -0.2; T.cast(TAP); T.run(0.05); const z = C.zones[0]; if (!z) return { none: 1 }; const a = z.pos.clone(); T.run(2); const o = { d: r2(a.z - z.pos.z), x: r2(z.pos.x - a.x) };
    T.run(Math.max(0, z.dur - z.t - 0.1)); o.wall = r2(z.pos.z - (home.z - 20)); T.run(2); o.left = T.left(); return o;
  };
  // the area left half way through each
  T.away = (id, up) => { T.clean(id, [up], [[0, 8]]); T.cast(FULL); T.run(0.5); const n = T.log.length; GM.area++; C.clear(); VX.clear(); T.run(3); const o = { hits: T.log.length - n, left: T.left() }; GM.area--; return o; };
}

(async () => {
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), want = process.argv[2] ? process.argv[2].split(',') : null;
  let fails = 0;
  const ok = (c, m, x) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!c) fails++; };
  const near = (a, b, k) => Math.abs(a - b) <= k, bare = (l) => !!l && l.live <= 0 && !l.tasks && !l.flows && !l.zones && !l.shots && l.scene <= 4;   // (scene: the game's own pools may have grown by a few)
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(`(${setup})(); 1`);
    const both = async (n, f) => { if (want && !want.includes(n)) return; const a = await J(`__fa.${n}(0)`), b = await J(`__fa.${n}(1)`); f(a, b); ok(bare(b.left), `  ${n}: nothing left of it`, b.left); };
    const defs = await J("['sk_spear_x_skewer', 'sk_fireball_x_tail', 'sk_magnet_x_scrap', 'sk_sk_shieldrush_x_ram', 'sk_icespear_x_icicle', 'sk_waterbolt_x_puddle', 'sk_sk_pile_x_wedge', 'sk_toxic_x_drift'].map((k) => G.BUFF_BY_ID[k]).map((b) => b && [b.name.replace(/（.*）$/, ''), b.rarity])");
    ok(defs.every(Boolean) && defs.map((d) => d.join(' ')).join() === '串刺し rare,火の尾 rare,鉄くず epic,破城槌 epic,氷柱 rare,水たまり rare,くさび rare,風下 rare', 'the eight are there', defs);
    await both('spear', (a, b) => {
      ok(near(a.at[1], 6, 0.1) && !a.stun, '串刺し, a tap: it stays where it was', a);
      ok(b.at[1] > 18.8 && b.at[1] < 20 && Math.abs(b.at[2]) < 0.05 && b.stun > 1.9 && b.stun < 2.8, '  held: at the wall, on the floor, stunned', b);
      ok(near(b.other[1], 12, 0.1) && b.hit === 1, '  the one behind it struck once, not taken', [b.other, b.hit]);
    });
    if (!want || want.includes('spear')) { const o = await J('__fa.spear2()'); ok(near(o.boss[1], 6, 0.1), '  a guardian is not taken', o.boss); ok(o.edge[1] < -9 && o.edge[1] > -12.05 && Math.abs(o.edge[2]) < 0.05, '  it stops at the edge of the floor', o.edge); }
    await both('fireball', (a, b) => { ok(!a.all, '火の尾, a tap: nothing burns', a); ok(b.all >= 6 && b.all <= 8 && near(b.gap, 0.5, 0.05) && b.span > 2.4 && b.span < 3.6 && !b.beside, '  held: every half second for 3 s, not the one beside it', b); });
    await both('magnet', (a, b) => { ok(a.near && a.far, '鉄くず, a tap: the shots fly on', a); ok(!b.near && b.far && b.after, '  held: the one within reach is taken, not the far one, nor one after it is over', b); });
    await both('ram', (a, b) => { ok(a.rear[0] === 100 && a.sh > 0, '破城槌, a tap: struck from behind as ever, the shield not all gone', a); ok(b.rear[1] < 60 && b.rear[0] > 35 && b.sh <= 0 && b.after === 100, '  held: about half from behind, the whole shield gone, no more once it is over', b); });
    await both('icespear', (a, b) => { ok(!a.n, '氷柱, a tap: nothing after', a); ok(!b.early && b.n === 1 && near(b.k, 0.6, 0.05) && b.ice >= 1 && !b.far, '  held: 60% once and ice, 2 s after, within 3 m', b); });
    await both('waterbolt', (a, b) => { ok(a.n === 0, '水たまり, a tap: none', a); ok(b.n >= 11 && b.n <= 13 && b.span > 5 && b.span < 6.1 && !b.out, '  held: 6 s of water on those in it only', b); });
    await both('pile', (a, b) => { ok(!a.n, 'くさび, a tap: it does not burst', a); ok(b.n === 1 && near(b.k, 0.6, 0.05) && near(b.at, 2, 0.1) && !b.old && b.near[0] === 1 && b.near[1] === 1, '  held: 60% once, 2 s after, round where the foe it is in has gone to', b); });
    await both('toxic', (a, b) => { ok(near(a.d, 0, 0.01), '風下, without it: it stays', a); ok(near(b.d, 3, 0.15) && near(b.x, 0, 0.6) && b.wall > 0.8, '  with it, on a tap: 3 m in 2 s the way it was thrown, stopped by the wall', b); });
    if (!want) for (const [id, up] of [['spear', 'x_skewer'], ['fireball', 'x_tail'], ['magnet', 'x_scrap'], ['sk_shieldrush', 'x_ram'], ['icespear', 'x_icicle'], ['waterbolt', 'x_puddle'], ['sk_pile', 'x_wedge'], ['toxic', 'x_drift']]) { const o = await J(`__fa.away('${id}', '${up}')`); ok(!o.hits && bare(o.left), `${id}, the area left half way: nothing goes on`, o); }
    ok(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { fails++; console.log('FAIL threw: ' + ((e && e.stack) || e)); } finally { ch.close(); srv.close(); }
  console.log(`${((Date.now() - T0) / 1000).toFixed(0)}s  ` + (fails ? `SKILLFULL_A TEST FAILED (${fails})` : 'SKILLFULL_A TEST PASSED'));
  process.exit(fails ? 1 : 0);
})();
