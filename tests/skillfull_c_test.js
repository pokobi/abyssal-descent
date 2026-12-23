'use strict';
// The eight upgrades of js/skillfull_c.js (docs/skill_boons_spec.md, 3): each skill set off by its key with the upgrade, tapped and held
// to its last step. Six do nothing of theirs on a tap; 引き波 and 二本目の光線 do it every time.
//   折り返し       back from the last foe to the first, half of what the way out dealt each
//   避雷針         six bolts, a second apart, on the first foe struck and no other: a fifth each
//   朝日           no status left, a shield of 30 for 8 s
//   血の池         five draughts, a second apart, a fifth each, from those within its reach; you are healed
//   数珠つなぎ     a quarter of what one takes goes into each of the others, once, for 5 s; not into one that was not hauled in
//   雷雲           three foes a second for 5 s, a quarter each, spread over them
//   引き波         the foes the wave struck are carried back to 4 m from you, not a guardian
//   二本目の光線   half as wide, half as strong, after the foe the first is not on
//   after          nothing of any of them left: no object, no task, no zone, no shot, no aura; nor when the area is left half way
//   node tests/skillfull_c_test.js [names, e.g. chain,drain]        (COOP_PORT: the port)
// The game's clock is stepped by hand, nothing is drawn and nothing is heard.
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9921;

function setup() {
  const GM = G.game, P = G.player, C = G.combat, A = G.abilities, I = G.input, E = G.enemies, SC = G.SkillCast, VX = G.vfx, V = (x, y, z) => new THREE.Vector3(x, y, z), DT = 1 / 60;
  const T = (window.__fc = { t: 0, log: [] });
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; if (G.Post) G.Post.active = false;
  // a floor of its own over the area, a wall across it 20 m ahead
  const w = G.world, b = w.bounds || { x0: 0, x1: w.W, z0: 0, z1: w.D }, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, Y = 120, home = V(cx, Y, cz);
  w.addCollider(cx - 14, Y - 1, cz - 24, cx + 14, Y, cz + 12, { surf: 'stone' }); w.addCollider(cx - 14, Y, cz - 21, cx + 14, Y + 8, cz - 20, { surf: 'stone' });
  w.reachMask = null; GM.objective = null; GM.waves = null; E.clear(); GM.dev = { god: true, speed: 1 };
  w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts and the rain's water find the foes up here too)
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) { const h = e.hp, s = e.shield || 0, r = de.apply(this, arguments); T.log.push({ e, t: T.t, a, sk: (i && i.sk) || C.curSk, src: i && i.src, nm: !!(i && i.noMarker), d: Math.max(0, h - e.hp), sh: s - (e.shield || 0) }); return r; };
  const step = (n) => { for (let i = 0; i < n; i++) { for (const f of T.foes) if (f.keep) f.e.pos.copy(f.keep); GM.step(DT, 1); T.t += DT; } };
  T.run = (s, each) => { const t0 = T.t; for (let i = 0, n = Math.round(s / DT); i < n; i++) { if (each) each(T.t - t0); step(1); } };
  T.foes = [];
  T.scene0 = 0;
  // foes: [right, ahead, { hp, sh, boss, free }]; one not free is put back where it was every frame
  T.clean = (id, ups, foes) => {
    I.clear(); SC.putAway(); G.CastAnim.stop(); for (const z of C.zones.slice()) VX.zoneEnd(z); C.clear(); VX.clear(); A.tasks.length = 0; A.flows.length = 0; A.auras.length = 0; A.charge = null; A.guard = null; G.fx.clearTelegraphs();
    if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.transitioning = false; GM.rewardPending = null; GM.areaCleared = false; GM.objective = null; GM.waves = null;
    for (const f of T.foes) { f.e.alive = false; if (f.e.remove) f.e.remove(); } E.list.length = 0; T.foes = [];
    P.dead = false; P.st = {}; P.os = 0; if (P.tShields) P.tShields.length = 0; P.temps.clear(); P.buffs.clear(); for (const k of ups) { const n = 'sk_' + id + '_' + k; if (!G.BUFF_BY_ID[n]) throw new Error('no upgrade ' + n); P.buffs.set(n, 1); } P._skm = null; P.recalc(); P._skm = null; P.stats.critChance = 0;
    P.pos.copy(home); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.grounded = true; P.dragT = 0; P.hp = P.stats.maxHp; P.invulnT = 0; P.grapple.state = 'none';
    while (P.skills.length < 4) P.skills.push(null); P.skills[0] = P.skills[1] = P.skills[2] = P.skills[3] = null; T.slot = id.startsWith('ult_') ? 0 : 1; P.skills[T.slot] = A.makeSlot(id); P.skills[T.slot].cd = 0;
    T.foes = (foes || []).map(([x, d, o]) => {
      o = o || {}; const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 5, V(home.x + x, Y, home.z - d), { noLoot: true, noSplit: true }); e.update = () => {}; e.spawning = false; e.noReward = true; e.maxHp = e.hp = o.hp || 1e7; e.shield = e.maxShield = o.sh || 0; if (o.boss) e.boss = true;
      e.pos.set(home.x + x, Y, home.z - d); e.model.group.position.copy(e.pos); e.updateHits(); const uh = e.updateHits; e.update = function () { this.model.group.position.copy(this.pos); uh.call(this); };
      return { e, keep: o.free ? null : e.pos.clone() };
    });
    step(4); P.pos.copy(home); P.vel.set(0, 0, 0); T.log.length = 0; T.scene0 = G.scene.children.length; T.live0 = VX.liveCount();
  };
  // the skill's key down, held so long, let up (one that is placed: the key, then fire)
  T.cast = (hold) => {
    const sk = P.skills[T.slot], id = sk.id, k = G.BIND[T.slot ? 'skill2' : 'skill1'][0], place = SC.T[id] && SC.T[id].k === 'place';
    I.pressed[k] = true; I.keys[k] = true; step(1);
    if (place) { step(1); I.keys[k] = false; I.released[k] = true; step(10); I.mpressed[0] = true; I.mouse[0] = true; step(1); I.mouse[0] = false; I.mreleased[0] = true; }
    else { step(Math.max(1, Math.round(hold / DT))); I.keys[k] = false; I.released[k] = true; }
    let n = 0; while (!(sk.cd > 0) && n++ < 90) step(1);   // (from here on the throw has left the hand)
    return sk.cd > 0;
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  T.of = (l) => T.foes.findIndex((f) => f.e === l.e);
  T.at = (i) => { const p = T.foes[i].e.pos; return [r2(p.x - home.x), r2(home.z - p.z), r2(p.y - Y)]; };
  T.left = () => ({ live: VX.liveCount() - T.live0, tasks: A.tasks.length, flows: A.flows.length, zones: C.zones.length, shots: C.projectiles.length, auras: A.auras.length, scene: G.scene.children.length - T.scene0 });
  const FULL = 1.15, FULL_U = 1.55, TAP = 0.05, of = (k) => (k ? FULL : TAP);   // (an ultimate's last step is at 1.4 s)

  // what the skill dealt by itself (own) and what came after it (more): [which foe, how much, when], the times from the first blow
  const sorted = (id) => { const L = T.log.filter((l) => l.sk === id), t0 = L.length ? L[0].t : 0, f = (l) => [T.of(l), l.a, r2(l.t - t0)]; return { own: L.filter((l) => !l.nm).map(f), more: L.filter((l) => l.nm).map(f) }; };
  const ratios = (o) => [...new Set(o.more.map(([i, a]) => { const w = o.own.find((q) => q[0] === i); return w ? r2(a / w[1]) : -1; }))];
  const gaps = (o) => o.more.slice(1).map((q, i) => r2(q[2] - o.more[i][2]));

  T.chain = (k) => {
    T.clean('chain', ['x_back'], [[0, 8], [3, 11], [6, 13]]); P.pitch = -0.07; const c = T.cast(of(k)); T.run(2.5); const o = sorted('chain');
    return { c, own: o.own.map((q) => q[0]), more: o.more.map((q) => q[0]), k: ratios(o), at: o.more.map((q) => q[2]), left: T.left() };
  };
  T.chain2 = (k) => {
    T.clean('chain2', ['x_rod'], [[0, 8], [3, 11]]); P.pitch = -0.07; const c = T.cast(of(k)); T.run(8.5); const o = sorted('chain2');
    return { c, own: o.own.map((q) => q[0]), more: o.more.map((q) => q[0]), k: ratios(o), gap: gaps(o), left: T.left() };
  };
  T.holynova = (k) => {
    T.clean('holynova', ['x_dawn'], [[0, 6]]); P.st = { slow: 9 }; const c = T.cast(of(k)); T.run(0.1); const o = { c, st: P.st.slow > 0, os: Math.round(P.os) }; T.run(8.3); o.end = Math.round(P.os); o.left = T.left(); return o;
  };
  T.drain = (k) => {
    T.clean('drain', ['x_pool'], [[0, 6], [0, 18]]); const c = T.cast(of(k)); P.hp = P.stats.maxHp * 0.3; const h = P.hp; T.run(7); const o = sorted('drain');
    return { c, own: o.own.map((q) => q[0]), more: o.more.map((q) => q[0]), k: ratios(o), gap: gaps(o), heal: P.hp > h + 0.5, left: T.left() };
  };
  T.anchor = (k) => {
    T.clean('anchorstorm', ['x_tie'], [[0, 9], [3, 9], [-3, 9], [0, 11, { boss: true }]]); const c = T.cast(of(k)); T.run(0.6); const o = { c };
    const strike = () => { T.log.length = 0; C.damageEnemy(T.foes[0].e, 1000, { src: 'bullet', noBuffs: true }); const d = T.log[0].d; T.run(0.3); return T.log.slice(1).map((l) => [T.of(l), r2((l.d + l.sh) / d)]); };
    o.first = strike(); T.run(1.5); o.second = strike(); T.run(3.2); o.after = strike(); T.run(2); o.left = T.left(); return o;
  };
  T.judge = (k) => {
    T.clean('ult_judgement', ['x_cloud'], [[0, 8], [4, 9], [-4, 9], [2, 14], [-2, 14]]); const c = T.cast(k ? FULL_U : TAP); T.run(8); const o = sorted('ult_judgement');
    return { c, own: o.own.length, n: o.more.length, k: ratios(o), each: T.foes.map((f, i) => o.more.filter((q) => q[0] === i).length), span: o.more.length ? r2(o.more[o.more.length - 1][2] - o.more[0][2]) : 0, left: T.left() };
  };
  T.tsunami = (k) => {
    T.clean('ult_tsunami', k ? ['x_ebb'] : [], [[0, 12, { free: 1 }], [3, 15, { free: 1, boss: 1 }], [-3, 9, { free: 1 }]]); const c = T.cast(TAP); T.run(1.2); const o = { c, before: T.at(0) }; T.run(4.5); o.at = [0, 1, 2].map(T.at); o.own = sorted('ult_tsunami').own.length; o.left = T.left(); return o;
  };
  T.orbital = (k) => {
    T.clean('ult_orbital', k ? ['x_twin'] : [], [[7, 9], [0, 5]]); P.pitch = -0.3; const c = T.cast(TAP); T.run(0.1); const m = A.auras.find((a) => !a.seek), b = A.auras.find((a) => a.seek), o = { c, n: A.auras.length };
    if (b) { o.r = r2(b.r / m.r); o.dps = r2(b.dps / m.dps); T.run(3); o.d = r2(Math.hypot(b.pt.x - T.foes[0].e.pos.x, b.pt.z - T.foes[0].e.pos.z)); o.y = r2(b.pt.y - Y); } T.run(6); o.hit = [0, 1].map((i) => T.log.filter((l) => T.of(l) === i).length); T.run(1); o.left = T.left(); return o;
  };
  // the area left half way through each
  T.away = (id, up) => { T.clean(id, [up], [[0, 8], [2, 8]]); P.pitch = -0.07; T.cast(T.slot ? FULL : FULL_U); T.run(0.5); const n = T.log.length; GM.area++; C.clear(); VX.clear(); A.clearUltAuras(); T.run(3); const o = { hits: T.log.length - n, left: T.left() }; GM.area--; return o; };
}

(async () => {
  const T0 = Date.now(), srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), want = process.argv[2] ? process.argv[2].split(',') : null;
  let fails = 0;
  const ok = (c, m, x) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}${x === undefined ? '' : '  ' + JSON.stringify(x)}`); if (!c) fails++; };
  const near = (a, b, k) => Math.abs(a - b) <= k, bare = (l) => !!l && l.live <= 0 && !l.tasks && !l.flows && !l.zones && !l.shots && !l.auras && l.scene <= 4;   // (scene: the game's own pools may have grown by a few)
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(`(${setup})(); 1`);
    const both = async (n, f) => { if (want && !want.includes(n)) return; const a = await J(`__fc.${n}(0)`), b = await J(`__fc.${n}(1)`); f(a, b); ok(bare(b.left), `  ${n}: nothing left of it`, b.left); };
    const defs = await J("['sk_chain_x_back', 'sk_chain2_x_rod', 'sk_holynova_x_dawn', 'sk_drain_x_pool', 'sk_anchorstorm_x_tie', 'sk_ult_judgement_x_cloud', 'sk_ult_tsunami_x_ebb', 'sk_ult_orbital_x_twin'].map((k) => G.BUFF_BY_ID[k]).map((b) => b && [b.name.replace(/（.*）$/, ''), b.rarity])");
    ok(defs.every(Boolean) && defs.map((d) => d.join(' ')).join() === '折り返し epic,避雷針 legendary,朝日 rare,血の池 epic,数珠つなぎ epic,雷雲 epic,引き波 epic,二本目の光線 legendary', 'the eight are there', defs);
    const one = (o, v) => o.k.length === 1 && near(o.k[0], v, 0.011), sec = (o) => o.gap.every((g) => near(g, 1, 0.05));
    await both('chain', (a, b) => { ok(a.c && a.own.join() === '0,1,2' && !a.more.length, '折り返し, a tap: out, and not back', a); ok(b.c && b.more.join() === '2,1,0' && one(b, 0.5) && near(b.at[0], 0.3, 0.06), '  held: back the way it came, half', b); });
    await both('chain2', (a, b) => { ok(a.c && a.own.length === 2 && !a.more.length, '避雷針, a tap: none', a); ok(b.more.length === 6 && b.more.every((i) => i === 0) && one(b, 0.2) && sec(b), '  held: six on the first foe, a second apart, a fifth each', b); });
    await both('holynova', (a, b) => { ok(a.c && a.st && a.os === 0, '朝日, a tap: the status stays, no shield', a); ok(b.c && !b.st && b.os === 30 && b.end === 0, '  held: no status, a shield of 30, gone after 8 s', b); });
    await both('drain', (a, b) => { ok(a.c && a.own.join() === '0' && !a.more.length, '血の池, a tap: once', a); ok(b.more.length === 5 && b.more.every((i) => i === 0) && one(b, 0.2) && sec(b) && b.heal, '  held: five more, a second apart, a fifth each, and healed', b); });
    await both('anchor', (a, b) => {
      const two = (L) => L.length === 2 && L.map((q) => q[0]).sort().join() === '1,2' && L.every((q) => near(q[1], 0.25, 0.01));
      ok(a.c && !a.first.length, '数珠つなぎ, a tap: each on his own', a); ok(b.c && two(b.first) && two(b.second) && !b.after.length, '  held: a quarter into each of the two others, not the guardian, none after 5 s', b);
    });
    await both('judge', (a, b) => { ok(a.c && a.own === 5 && !a.n, '雷雲, a tap: the one blow', a); ok(b.own === 5 && b.n === 15 && one(b, 0.25) && b.each.every((n) => n === 3) && b.span > 3.9 && b.span < 4.6, '  held: three a second for 5 s, a quarter each, spread over them', b); });
    await both('tsunami', (a, b) => { ok(a.c && a.own === 3 && near(a.at[0][1], 12, 0.1), '引き波, without it: they stay where the wave left them', a); ok(b.c && b.own === 3 && near(b.at[0][1], 4, 0.3) && near(b.at[2][1], 4, 0.3) && near(b.at[1][1], 15, 0.1) && Math.abs(b.at[0][2]) < 0.05, '  with it, on a tap: carried back to 4 m, not the guardian', b); });
    await both('orbital', (a, b) => { ok(a.c && a.n === 1 && !a.hit[0], '二本目の光線, without it: one', a); ok(b.c && b.n === 2 && b.r === 0.5 && b.dps === 0.5 && b.d < 0.6 && Math.abs(b.y) < 0.1 && b.hit[0] >= 8, '  with it, on a tap: the second on the foe the first is not on', b); });
    if (!want) for (const [id, up] of [['chain', 'x_back'], ['chain2', 'x_rod'], ['holynova', 'x_dawn'], ['drain', 'x_pool'], ['anchorstorm', 'x_tie'], ['ult_judgement', 'x_cloud'], ['ult_tsunami', 'x_ebb'], ['ult_orbital', 'x_twin']]) { const o = await J(`__fc.away('${id}', '${up}')`); ok(!o.hits && bare(o.left), `${id}, the area left half way: nothing goes on`, o); }
    ok(!p.errs.length, 'no errors on the page ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { fails++; console.log('FAIL threw: ' + ((e && e.stack) || e)); } finally { ch.close(); srv.close(); }
  console.log(`${((Date.now() - T0) / 1000).toFixed(0)}s  ` + (fails ? `SKILLFULL_C TEST FAILED (${fails})` : 'SKILLFULL_C TEST PASSED'));
  process.exit(fails ? 1 : 0);
})();
