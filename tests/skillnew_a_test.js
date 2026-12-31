'use strict';
// ワイヤートラップ (sk_wire), 迫撃砲 (sk_mortar) and 列車砲 (ult_train): js/skillnew_a.js, and setting a skill at several spots one after another (js/skillcast.js
// pts). By the real keys and buttons, the game's clock stepped by hand:
//   - their numbers as they are given (price, rarity, cooldown, power), and as they come out: the blow, the reach, the times, the counts
//   - several spots: put by fire, taken back by the sights' button, put away by its key with nothing spent, set off by its key once there is one
//     (迫撃砲), held and let go with the setting castRelease (and 2.5 s after the last), the gun not fired by the clicks
//   - ワイヤートラップ: holds a foe 2 s, an elite one 1 s, a guardian not at all; one foe once in 3 s; six cuts; 12 s; not one flying over; three at most
//   - nothing left of any of them once they are over, or when the area is left
//   node tests/skillnew_a_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9927;

function page() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), GM = G.game, P = G.player, I = G.input, A = G.abilities, C = G.combat, E = G.enemies, SC = G.SkillCast;
  window.requestAnimationFrame = () => 0;
  Object.defineProperty(I, 'locked', { get: () => true, set: () => {}, configurable: true });
  C.damagePlayer = () => 0; G.world.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();   // (no storm: its bolts would strike the foes too)
  const T = (window.__t = { log: [], t: 0 });
  const de = C.damageEnemy; C.damageEnemy = function (e, a, i) { if (i && ['sk_wire', 'sk_mortar', 'ult_train'].includes(i.sk) && !i.proc) T.log.push({ t: +T.t.toFixed(3), i: T.foes.indexOf(e), a: +a.toFixed(1), sk: i.sk }); return de.apply(this, arguments); };
  const ex = C.explode; T.boom = []; C.explode = function (p, r, d, i) { if (i && ['sk_mortar', 'ult_train'].includes(i.sk)) T.boom.push({ t: +T.t.toFixed(3), x: p.x, z: p.z, r, d: +d.toFixed(1) }); return ex.apply(this, arguments); };
  const key = (c, on) => { if (on) { if (!I.keys[c]) I.pressed[c] = true; I.keys[c] = true; } else { if (I.keys[c]) I.released[c] = true; I.keys[c] = false; } };
  const btn = (b, on) => { if (on) { if (!I.mouse[b]) I.mpressed[b] = true; I.mouse[b] = true; } else { if (I.mouse[b]) I.mreleased[b] = true; I.mouse[b] = false; } };
  // an open flat way, 30 m long and 9 wide, in the area (looked at every half metre: a thin stone in it stops the wire short)
  T.find = () => {
    const w = G.world; let best = null, bs = -1;
    for (let i = 0; i < 2500; i++) {
      const c = w.randomOpenCell({ next: Math.random }); if (!c) continue;
      const y = w.floorBelow(c.x, w.spawn.y + 1.5, c.z); if (y < -50 || Math.abs(y - w.spawn.y) > 3) continue;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, d = V(-Math.sin(a), 0, -Math.cos(a)), s = V(-d.z, 0, d.x); let L = 0;
        for (let l = 0; l <= 30; l += 0.5) { let ok = true; for (let o = -4; o <= 4; o += 0.5) { const x = c.x + d.x * l + s.x * o, z = c.z + d.z * l + s.z * o, f = w.floorBelow(x, y + 1, z); if (Math.abs(f - y) > 0.35 || !w.boxFree(x - 0.4, y + 0.3, z - 0.4, x + 0.4, y + 2, z + 0.4)) { ok = false; break; } } if (!ok) break; L = l; }
        if (L > bs) { bs = L; best = { p: V(c.x, y, c.z), a, d, s }; }
      }
      if (bs >= 26) break;
    }
    T.home = best; return bs;
  };
  T.step = (n) => { for (let i = 0; i < n; i++) { for (const e of T.foes) if (e.pin) { e.pos.copy(e.pin); e.vel.set(0, 0, 0); } GM.step(1 / 60, 1); I.endFrame(); T.t += 1 / 60; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } } };
  T.run = (s) => T.step(Math.round(s * 60));
  T.at = (l, o) => T.home.p.clone().addScaledVector(T.home.d, l).addScaledVector(T.home.s, o || 0);
  T.foe = (l, o, q) => {
    q = q || {}; const at = T.at(l, o); at.y += q.up || 0;
    const e = E.spawn(G.ENEMY_BY_ID[q.id || 'skeleton_normal'], 5, at, { noLoot: true }); e.maxHp = e.hp = 1e7; e.shield = e.maxShield = 0; e.armor = 0; e.speed = 0; e.atkCd = 1e9; e.state = 'chase'; e.stateT = 0; e.pin = at.clone(); e.elite = !!q.elite; e.boss = !!q.boss;
    if (e.model && e.model.group) e.model.group.scale.setScalar(1); T.foes.push(e); return e;
  };
  T.clean = (id) => {
    if (SC.active()) SC.putAway(); E.clear(); T.foes = []; C.clear(); if (A.clearUltAuras) A.clearUltAuras(); G.vfx.clear(); GM.objective = null; GM.waves = null; G.ui.clearScreen(); GM.state = 'playing';
    P.temps && P.temps.clear && P.temps.clear(); P.recalc(); P._skm = null; P.stats.critChance = 0; P.dead = false; P.hp = P.stats.maxHp; if (P.meleeMode) G.weapons.switchTo(0);
    P.pos.copy(T.home.p); P.vel.set(0, 0, 0); P.yaw = T.home.a; P.pitch = -0.1; T.step(30); P.pos.copy(T.home.p);
    const u = !!G.SKILL_BY_ID[id].ult; T.slot = u ? 0 : 1; T.sk = P.skills[T.slot] = A.makeSlot(id); T.sk.cd = 0; T.kc = G.BIND['skill' + (T.slot + 1)][0]; T.log.length = 0; T.boom.length = 0; T.t = 0; T.live0 = G.vfx.liveCount();
  };
  T.look = (l, o) => { const e = P.eyePos ? P.eyePos() : G.camera.position, q = T.at(l, o), d = q.sub(e); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); T.step(2); };
  T.key = (s) => { key(T.kc, true); T.run(s || 0.05); key(T.kc, false); T.step(2); };
  T.click = (b) => { btn(b || 0, true); T.step(2); btn(b || 0, false); T.step(2); };
  T.n = () => { const S = SC.now(); return S && S.pts ? S.pts.length : -1; };
  T.near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  T.power = () => A.power(T.sk); T.ultPower = () => A.ultPower(T.sk);
}

(async () => {
  let fails = 0; const T0 = Date.now();
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  const near = (a, b, d) => Math.abs(a - b) <= d;
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.save.data.settings.castRelease = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval("(() => { const GM = G.game; G.Run.field = () => 'grave'; G.enemies.clear(); GM.seed = 7001; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(9, 'combat'); return 1; })()");
    await p.until('!G.game._warming && !!G.world', 120000); await sleep(500);
    await p.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; (${page})(); 1`);
    const J = async (x) => JSON.parse(await p.eval(`JSON.stringify((() => { const T = __t, A = G.abilities, P = G.player, SC = G.SkillCast; ${x} })())`));
    const X = (x) => J('return ' + x + ';');   // (one thing asked, in place of a few steps)
    const way = await X('T.find()'); ok(way >= 20, `an open way found (${way} m)`);

    // ---- as they are given
    const tb = await X("['sk_wire', 'sk_mortar', 'ult_train'].map((k) => { const d = G.SKILL_BY_ID[k]; return [d.name, d.rarity, d.price, d.cd, d.p.dmg]; })");
    ok(JSON.stringify(tb) === JSON.stringify([['ワイヤートラップ', 'rare', 3200, 14, 129], ['迫撃砲', 'epic', 4200, 16, 176], ['列車砲', 'legendary', 9200, 130, 480]]), 'their numbers as they were set');
    ok(await X("['sk_wire', 'sk_mortar', 'ult_train'].every((k) => G.SKILL_AUGS.filter((b) => b.skill === k).length >= 6 && SC.kind(k) === 'place' && !!SC.way(k))"), 'upgrades of their own, and their cards tell how they are set');

    // ---- 迫撃砲: put, taken back, put away
    let r = await J("T.clean('sk_mortar'); const w = P.weapon, m0 = w && w.mag; T.look(12, 0); T.key(); const a = T.n(); T.click(); const b = T.n(); T.click(2); const c = T.n(); T.click(); T.look(12, 5); T.click(); const d = T.n(); T.click(2); T.click(2); const e = T.n(); T.click(2); const f = T.n(), on = SC.active(); return { a, b, c, d, e, f, on, cd: T.sk.cd, mag: w ? w.mag === m0 : true, boom: T.boom.length };");
    ok(r.a === 0 && r.b === 1 && r.c === 0 && r.d === 2 && r.e === 0, `fire puts a spot, the sights' button takes the last back (${[r.a, r.b, r.c, r.d, r.e]})`);
    ok(r.f === -1 && !r.on && r.cd === 0 && !r.boom, 'with none left it puts it away, nothing spent'); ok(r.mag, 'the clicks fired no round');
    r = await J("T.clean('sk_mortar'); T.look(12, 0); T.key(); T.key(); return { on: SC.active(), cd: T.sk.cd };"); ok(!r.on && r.cd === 0, 'its key with none put: put away, nothing spent');
    // three spots
    r = await J("T.clean('sk_mortar'); const f = T.foe(12, 0), g = T.foe(12, 5.9), h = T.foe(20, -3); T.look(12, 0); T.key(); T.click(); T.look(12, 0); T.click(); T.look(20, -3); T.t = 0; T.click(); const cd = T.sk.cd; T.run(2.4); T.run(6); return { cd, boom: T.boom, log: T.log, pw: T.power(), n: T.n(), live: G.vfx.liveCount() - T.live0, at: [T.at(12, 0), T.at(20, -3)] };");
    ok(near(r.cd, 19.2, 0.1), `its cooldown, 19.2 s (${r.cd.toFixed(2)})`);
    ok(r.boom.length === 3 && near(r.boom[0].t, 1.0, 0.05) && near(r.boom[1].t, 1.4, 0.05) && near(r.boom[2].t, 1.8, 0.05), `three shells, at 1.0, 1.4 and 1.8 s (${r.boom.map((b) => b.t)})`);
    ok(r.boom.every((b) => near(b.d, 150, 1) && b.r === 4), `each 150 over 4 m (${r.boom.map((b) => b.d + ' / ' + b.r)})`);
    ok(Math.hypot(r.boom[0].x - r.at[0].x, r.boom[0].z - r.at[0].z) < 0.6 && Math.hypot(r.boom[2].x - r.at[1].x, r.boom[2].z - r.at[1].z) < 0.6, 'where they were put');
    ok(r.log.filter((l) => l.i === 0).length === 2 && r.log.filter((l) => l.i === 1).length === 0 && r.log.filter((l) => l.i === 2).length === 1, `the foe under two is struck twice, one past the edge (and the 0.6 m more every blast reaches) not at all (${JSON.stringify(r.log.map((l) => [l.i, l.a]))})`);
    ok(r.live === 0, `nothing left of it (${r.live})`);
    // fewer: its key again; held and let go
    r = await J("T.clean('sk_mortar'); T.look(12, 0); T.key(); T.click(); T.key(); T.run(2.5); return { n: T.boom.length, cd: T.sk.cd };"); ok(r.n === 1 && r.cd > 0, 'its key again, one put: that one goes');
    r = await J("G.save.data.settings.castRelease = true; T.clean('sk_mortar'); T.look(12, 0); T.key(0.3); const a = T.n(); T.key(0.05); const b = T.n(); T.run(2.2); const c = T.n(); T.t = 0; T.run(0.5); const d = T.n(); T.run(2.0); const e = T.boom.length; T.clean('sk_mortar'); T.look(12, 0); T.key(0.3); T.key(0.3); T.key(0.3); T.run(2.5); const f = T.boom.length; G.save.data.settings.castRelease = false; return { a, b, c, d, e, f };");
    ok(r.a === 1 && r.b === 2, `held and let go: each puts one (${r.a}, ${r.b})`); ok(r.c === 2 && r.d === -1 && r.e === 2, `left alone 2.5 s it goes off (${r.c} ${r.d} ${r.e})`); ok(r.f === 3, 'the third sets it off');

    // ---- ワイヤートラップ
    r = await J("T.clean('sk_wire'); T.look(8, -6); T.key(); T.click(); const a = T.n(), c0 = T.sk.cd; T.look(8, 9); const sp = SC.now().spot, L = sp && sp.at ? T.near(sp.at, SC.now().pts[0]) : 0; T.click(2); T.click(2); return { a, c0, L, ok: sp && sp.ok, on: SC.active(), cd: T.sk.cd, w: A.wires().length, live: (T.run(0.3), G.vfx.liveCount() - T.live0) };");
    ok(r.a === 1 && r.c0 === 0 && near(r.L, 10, 0.05), `the second stake at most 10 m from the first (${r.L.toFixed(2)})`); ok(!r.on && r.cd === 0 && r.w === 0 && r.live === 0, 'put away: nothing spent, the first stake gone');
    const set = "T.look(8, -4); T.key(); T.click(); T.look(8, 4); T.t = 0; T.click();";
    r = await J(`T.clean('sk_wire'); const a = T.foe(8, -3), b = T.foe(8, -1, { elite: 1 }), c = T.foe(8, 1, { boss: 1 }), d = T.foe(8, 3, { up: 2.2 }); ${set} const cd = T.sk.cd; T.run(0.35); const root = T.foes.map((e) => +(e.st.root || 0).toFixed(2)); T.run(2.4); const n1 = T.log.length; T.run(0.7); const n2 = T.log.length; const left = A.wires()[0]; T.run(3.5); return { cd, root, log: T.log, n1, n2, left, after: A.wires().length };`);
    ok(near(r.cd, 16.8, 0.1), `its cooldown, 16.8 s, from the second stake on (${r.cd.toFixed(2)})`);
    ok(near(r.root[0], 2, 0.2) && near(r.root[1], 1, 0.2) && r.root[2] === 0 && r.root[3] === 0, `held 2 s, an elite 1 s, a guardian not (${r.root})`);
    { const q = await J(`T.clean('sk_wire'); const a = T.foe(8, 0, { boss: 1 }); a.huCC = true; ${set} T.run(0.35); return { root: a.st.root || 0, n: T.log.length };`); ok(q.root === 0 && q.n === 1, `a great one of an elite area is cut, not held (${q.root}, ${q.n})`); }
    ok(r.log.length && r.log.every((l) => near(l.a, 110, 1)), `each cut 110 (${r.log[0] && r.log[0].a})`); ok(!r.log.some((l) => l.i === 3), 'one flying over it is not touched');
    ok(r.n1 === 3 && r.n2 === 6, `the same foe once in 3 s (${r.n1}, then ${r.n2})`); ok(!r.left && r.after === 0 && r.log.length === 6, `parted at the sixth cut (${r.log.length})`);
    r = await J(`T.clean('sk_wire'); ${set} T.run(11.6); const a = A.wires().length; T.run(0.5); const b = A.wires().length; T.run(1.5); return { a, b, live: G.vfx.liveCount() - T.live0 };`); ok(r.a === 1 && r.b === 0 && r.live === 0, `it stands 12 s, then is gone (${r.a} ${r.b} ${r.live})`);
    r = await J("T.clean('sk_wire'); for (let i = 0; i < 4; i++) { T.sk.cd = 0; T.look(6 + i * 3, -3); T.key(); T.click(); T.look(6 + i * 3, 3); T.click(); T.step(10); } return { n: A.wires().length, z: A.wires().map((w) => Math.round(T.near(w.a, T.home.p))) };"); ok(r.n === 3, `three at once, the oldest taken down for a fourth (${r.n})`);

    // ---- 列車砲
    r = await J("T.clean('ult_train'); const f = T.foe(9, 0); T.look(6, 0); T.key(); T.click(); const a = T.n(), c0 = T.sk.cd; T.look(20, 0); T.t = 0; T.click(); const cd = T.sk.cd; T.run(3.6); T.run(6.5); return { a, c0, cd, boom: T.boom, log: T.log, o: T.at(6, 0), d: T.home.d, live: G.vfx.liveCount() - T.live0 };");
    const along = r.boom.map((b) => (b.x - r.o.x) * r.d.x + (b.z - r.o.z) * r.d.z);
    ok(r.a === 1 && r.c0 === 0 && near(r.cd, 130, 0.2), `the start, then the way; its cooldown 130 s (${r.cd.toFixed(1)})`);
    ok(r.boom.length >= 4 && near(r.boom[0].t, 1.5, 0.05) && r.boom.every((b, i) => !i || near(b.t - r.boom[i - 1].t, 0.35 * Math.round((b.t - r.boom[i - 1].t) / 0.35), 0.03)), `from 1.5 s on, 0.35 s apart (${r.boom.map((b) => b.t)})`);
    ok(r.boom.every((b) => near(b.d, 480, 1) && b.r === 6), 'each 480 over 6 m'); ok(along.every((l) => near((l - 3) / 6, Math.round((l - 3) / 6), 0.12) && l < 34), `6 m apart along the line (${along.map((l) => l.toFixed(1))})`);
    ok(r.log.filter((l) => l.i === 0).length === 2, `a foe standing still is struck by two (${r.log.length})`); ok(r.live === 0, `nothing left of it (${r.live})`);
    r = await J("const me = P.inBounds, y = T.home.p.y; const w = G.world, b = w.floorBelow; let n = -1; try { w.floorBelow = function (x, yy, z) { const l = (x - T.home.p.x) * T.home.d.x + (z - T.home.p.z) * T.home.d.z; return l > 13 ? -100 : b.apply(this, arguments); }; n = A.trainPts(T.home.p.clone(), T.home.d.clone(), { len: 36, n: 6 }).map((q) => (q ? 1 : 0)); } finally { delete w.floorBelow; } return n;");
    ok(JSON.stringify(r) === '[1,1,0,0,0,0]', `none where there is no floor (${JSON.stringify(r)})`);

    // ---- the area left: nothing goes on
    r = await J(`T.clean('sk_wire'); ${set} T.step(5); const a = A.wires().length; if (A.clearUltAuras) A.clearUltAuras(); G.vfx.clear(); return { a, b: A.wires().length, live: G.vfx.liveCount(), save: (() => { try { JSON.stringify(P.st); return true; } catch (e) { return false; } })() };`);
    ok(r.a === 1 && r.b === 0 && r.live === 0 && r.save, 'cleared with the area');
    const errs = p.errs || []; ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.log('crashed', (e && e.stack) || e); fails++; } finally { ch.close(); srv.close(); }
  console.log(`${((Date.now() - T0) / 1000).toFixed(0)} s`); console.log(fails ? '\nSKILLNEW A TEST FAILED (' + fails + ')' : '\nSKILLNEW A TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
