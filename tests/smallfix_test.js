'use strict';
// Small things mended together, solo, the game stepped by hand, silent:
//  (a) a chest is opened only with no wall and no floor between (js/game.js GM.chestSeen): not from behind a wall or from under the floor, standing or
//      crouching; from before it, over a low thing, beside a wall as ever
//  (b) 無尽 put into the bag and taken up again is as hot as it would be in the holster (js/weapons.js W.heatKeep / heatBack), overheated too
//  (c) the circlet of 王権 goes with its mark, and is back with the next (js/mythic_stage.js)
//  (d) the foes' warnings on the floor fill on the foes' clock: time slowed to 0.3, stopped (js/fx.js FX.foeClk), and what they warn of comes as they fill
//  (e) the lodger felled with an arm let out: the arm stays as long as it was (js/fboss_backroom.js loose)
//  (f) the great gallery's suits gone from their plinths: the ground there is as a fresh map of it has it (js/bosses.js clearCol)
//   node tests/smallfix_test.js        (about 2 minutes)
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9931;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const enter = async (f, seed, n, kind) => {
      await p.eval(`(() => { const GM = G.game; G.Run.field = () => '${f}'; GM.seed = ${seed}; GM.area = ${n - 1}; GM.transitioning = false; GM.rewardPending = null; G.enemies.clear(); G.bosses.clear(); G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(${n}, '${kind || 'combat'}'); return 1; })()`);
      await p.until(`G.world && G.world.field === '${f}' && G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 120000);
      await p.eval(`(() => { const GM = G.game; G.enemies.clear(); GM.objective = null; GM.waves = null; return 1; })()`);
    };
    await p.eval(`(() => {
      window.__f = (keep) => { const GM = G.game, P = G.player; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } if (!keep) G.enemies.clear(); P.hp = P.stats.maxHp; GM.step(1 / 60, 1); };
      window.__stand = (x, y, z, yaw) => { const P = G.player; P.pos.set(x, y + 0.01, z); P.vel.set(0, 0, 0); P.mantle = null; P.sliding = false; P.crouching = false; P.height = P.standH; P.yaw = yaw || 0; P.pitch = 0; for (const k in G.input.keys) G.input.keys[k] = false; __f(); __f(); };
      window.__deck = () => { const w = G.world, cx = w.W / 2, cz = w.D / 2, L = []; const add = (...a) => { const c = w.addCollider(...a); L.push(c); return c; }; add(cx - 20, 59, cz - 20, cx + 20, 60, cz + 20); return { cx, cz, y: 60, add, off() { for (const c of L) c.alive = false; } }; };
      return 1; })()`);

    // ---------------- (a) ----------------
    await enter('grave', 5137, 3);
    const A = await J(`
      const P = G.player, w = G.world, d = __deck(), K = G.input.keys, B = G.BIND, out = {};
      const it = G.Props.chest(w, d.cx, d.cz, d.y, 0, 1); w.flushDeferred(); let tg = it.pos;
      const look = (x, z, y, low) => { __stand(x, y === undefined ? d.y : y, z); K[B.crouch[0]] = !!low; for (let i = 0; i < 20; i++) { const e = G.camera.position, dx = tg.x - e.x, dy = tg.y - e.y, dz = tg.z - e.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); __f(); } K[B.crouch[0]] = false; return /^chest/.test(String(G.ui._ikey || '')); };
      out.front = look(d.cx, d.cz + 1.6); out.low = look(d.cx, d.cz + 1.6, d.y, true);
      const wall = d.add(d.cx - 4, d.y, d.cz + 0.6, d.cx + 4, d.y + 3, d.cz + 0.9);
      out.wall = look(d.cx, d.cz + 1.6); out.wallLow = look(d.cx, d.cz + 1.6, d.y, true); out.beside = look(d.cx + 1.6, d.cz); out.back = look(d.cx, d.cz - 1.6); wall.alive = false;
      const hip = d.add(d.cx - 4, d.y, d.cz + 0.6, d.cx + 4, d.y + 0.9, d.cz + 0.9); out.over = look(d.cx, d.cz + 1.6); out.overLow = look(d.cx, d.cz + 1.6, d.y, true); hip.alive = false;
      // under the floor it stands on
      d.add(d.cx - 3, d.y - 3.2, d.cz + 21, d.cx + 3, d.y - 3, d.cz + 26); const it2 = G.Props.chest(w, d.cx, d.cz + 23, d.y - 0.6, 0, 1); d.add(d.cx - 3, d.y - 0.8, d.cz + 20.5, d.cx + 3, d.y - 0.6, d.cz + 26); w.flushDeferred();
      tg = it2.pos; out.under = look(d.cx + 0.6, d.cz + 23.6, d.y - 3); out.onIt = look(d.cx + 0.4, d.cz + 24.4, d.y - 0.6);
      it.opened = it2.opened = true; d.off(); return out;`);
    check(A.front && A.low && A.beside && A.back && A.over && A.overLow && A.onIt, 'a chest one stands before is opened: standing, crouching, beside a wall, over a low thing ' + JSON.stringify(A));
    check(!A.wall && !A.wallLow && !A.under, 'not through a wall, standing or crouching, nor through the floor it stands on');

    // ---------------- (b) ----------------
    const H = await J(`
      const P = G.player, W = G.weapons, GM = G.game, def = G.WEAPONS.find((d) => G.heatGun(d)), out = { id: def.id };
      const go = (heat, over, wait) => { const w = W.make(def.id); P.weapons = [w]; P.wIdx = 0; P.meleeMode = false; W.equip(true); __f(); w.heat = heat; w.overheat = over; w.heatHi = heat; w.heatShotT = GM.time; const it = GM.gunItem(w); P.weapons = []; const sv = JSON.parse(JSON.stringify(it)); GM.time += wait; GM.takeGun(sv, true); const n = P.weapons[0]; return [+(n.heat || 0).toFixed(2), +(n.overheat || 0).toFixed(2)]; };
      out.hot = go(0.9, 0, 0.1); out.half = go(0.8, 0, 2); out.cold = go(0.9, 0, 9); out.over = go(1, 3, 0.5); out.done = go(1, 3, 4); out.reset = go(0.9, 0, -30); return out;`);
    check(H.hot[0] > 0.8 && H.half[0] > 0.25 && H.half[0] < 0.35 && H.cold[0] === 0 && H.over[1] > 2.3 && H.over[1] < 2.6 && H.done[1] === 0 && H.reset[0] === 0, 'put away and taken up at once it is as hot as it was, cooler by the time between: ' + JSON.stringify(H));

    // ---------------- (c) ----------------
    // (timed on the game's own clock: it runs slower for a moment now and then)
    const C = await J(`
      const P = G.player, W = G.weapons, GM = G.game; W.meleeBusy && 0; const w = W.make('y_crown'); P.weapons = [w]; P.wIdx = 0; P.meleeMode = false; W.equip(true); __f();
      const s = G.world.spawn || P.pos, e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal || G.ENEMIES[0], 3, P.pos.clone().add(new THREE.Vector3(0, 0, -4)), { noLoot: true }); e.hp = e.maxHp = 1e8; e.update = function () {};
      const rings = () => { let n = 0; G.scene.traverse((o) => { const u = o.visible && o.isMesh && o.material && o.material.uniforms; if (u && u.uTicks && u.uTicks.value === 8) n++; }); return n; };
      const run = (t) => { const t1 = GM.time + t; for (let i = 0; i < 6000 && GM.time < t1; i++) __f(1); }; const out = { none: rings() };
      W.crown(e); run(1); out.on = rings(); run(8); out.nine = rings(); run(1.5); out.off = rings(); out.mark = +(e.st.mark || 0).toFixed(2); W.crown(e); run(1); out.again = rings(); e.alive = false; G.enemies.clear(); __f(); return out;`);
    check(C.none === 0 && C.on === 1 && C.nine === 1 && C.off === 0 && C.again === 1, 'the circlet stands over the crowned one for as long as the crown holds, and again with the next: ' + JSON.stringify(C));

    // ---------------- (d) ----------------
    const T = await J(`
      const P = G.player, GM = G.game, FX = G.fx, out = [], w = G.world;
      const marks = [], t0 = FX.telegraph; let inFoes = false; const eu = G.enemies.update; G.enemies.update = function () { inFoes = true; try { return eu.apply(this, arguments); } finally { inFoes = false; } };
      FX.telegraph = function (p, r, dur) { const o = t0.apply(this, arguments); if (inFoes && o) marks.push({ o, n: 0, d: dur, r, hit: null, p: p.clone() }); return o; };
      const dmg = G.combat.damagePlayer; G.combat.damagePlayer = function (a, i) { const at = i && i.attacker; let b = null; for (const m of marks) if (m.o.active || m.gone < 6) if (!m.hit && Math.hypot(P.pos.x - m.p.x, P.pos.z - m.p.z) < m.r + 0.6) b = m; if (b && inFoes) b.hit = +(b.k).toFixed(2); return 0; };
      const step = (scale) => { GM.slows.length = 0; if (scale < 1) GM.slowTime(1 - scale, 5); __f(1); for (const m of marks) { if (m.gone !== undefined) { m.gone++; continue; } if (!m.o.active) { m.gone = 0; continue; } m.n++; m.k = m.o.t / m.o.ml; } };
      const trial = (scale, id) => { G.enemies.clear(); marks.length = 0; const at = w.spawn ? new THREE.Vector3(w.spawn.x, w.spawn.y || 0, w.spawn.z) : P.pos.clone(); __stand(at.x, w.floorBelow(at.x, at.y + 1.5, at.z), at.z);
        const e = G.enemies.spawn(G.ENEMY_BY_ID[id], 9, P.pos.clone().add(new THREE.Vector3(1.8, 0, 1.8)), { noLoot: true }); if (!e) return null; e.hp = e.maxHp = 1e8; e.aggro = true; const x = P.pos.clone();
        for (let i = 0; i < 60 * 40 && marks.filter((m) => m.gone !== undefined).length < 2; i++) { P.pos.copy(x); P.vel.set(0, 0, 0); step(scale); }
        const L = marks.filter((m) => m.gone !== undefined || m.n > 30); return L.slice(0, 3).map((m) => ({ s: +(m.n / 60).toFixed(2), d: +m.d.toFixed(2), hit: m.hit })); };
      const ids = ['brute_normal', 'golem_normal', 'beetle_normal', 'mantis_normal'].filter((id) => G.ENEMY_BY_ID[id]), res = {};
      for (const id of ids) res[id] = { one: trial(1, id), slow: trial(0.3, id) };
      // stopped: a mark half full does not go on
      let stop = null; { G.enemies.clear(); FX.foeClk = true; const o = t0.call(FX, P.pos.clone(), 2, 1); FX.foeClk = false; GM.slows.length = 0; for (let i = 0; i < 30; i++) __f(1); const k0 = o.t / o.ml; GM.slowTime(1, 5); for (let i = 0; i < 90; i++) __f(1); stop = [+k0.toFixed(2), +(o.t / o.ml).toFixed(2), o.active]; GM.slows.length = 0; GM.chronoT = 0; }
      FX.telegraph = t0; G.enemies.update = eu; G.combat.damagePlayer = dmg; GM.slows.length = 0; GM.enemyTimeScale = 1; G.enemies.clear(); return { res, stop };`);
    let nS = 0, okS = 0, hS = 0, okH = 0; for (const id in T.res) { for (const m of T.res[id].slow || []) { nS++; if (m.s > m.d * 2.4) okS++; if (m.hit !== null) { hS++; if (m.hit > 0.85) okH++; } } }
    console.log('     ' + JSON.stringify(T.res));
    check(nS > 1 && okS === nS, `time slowed to 0.3: the foes' marks take that much longer to fill (${okS} of ${nS})`);
    check(hS === 0 || okH === hS, `and what they warn of comes as they are full (${okH} of ${hS} that struck)`);
    check(T.stop[2] && Math.abs(T.stop[1] - T.stop[0]) < 0.08, 'time all but stopped: a mark half full stays so ' + JSON.stringify(T.stop));

    // ---------------- (f) (e) ----------------
    await enter('halls', 77, 10, 'boss');
    const F = await J(`
      const w = G.world, n = (w.fbHallsProps || []).length; G.bosses.clear(); G.bosses.hideProps(w); const nb = w.nb.slice(), st = w.fbHalls.stands; w.buildNav(); let d = 0, far = 0; for (let i = 0; i < nb.length; i++) if (nb[i] !== w.nb[i]) { const x = i % w.N % w.Wn - w.xo + 0.5, z = ((i % w.N) / w.Wn | 0) - w.zo + 0.5; if (st.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) d++; else far++; } return { n, d, far };`);
    check(F.n === 8 && F.d === 0, `the suits gone, the map of the ground by their plinths is as a new one has it (${F.n} suits, ${F.d} cells otherwise; ${F.far} elsewhere, by the gates)`);
    await enter('backroom', 77, 10, 'boss');
    const E = await J(`
      const w = G.world, BS = G.bosses, P = G.player, GM = G.game; BS.clear(); const b = BS.start('fb_backroom', 10, w); b.state = 'fight'; b.introT = 99; if (w.arenaCenter) b.pos.set(w.arenaCenter.x, b.pos.y, w.arenaCenter.z); P.pos.set(b.pos.x, 0.05, b.pos.z + 14);
      const st = () => { __f(1); }; for (let i = 0; i < 30; i++) { b.act = null; b.cd = 9; st(); }
      const dir = new THREE.Vector3(0, 0, 1); b.e0.copy(b.J.arm.l.el.position); b.lash = { k: 1, sd: 'l', back: 0, dir, len: 13, fl: 0, t: 0.1, o: b.pos.clone() }; for (let i = 0; i < 10; i++) { b.act = null; b.cd = 9; st(); }
      G.save.data.settings.lastBlow = false;   /* (its slow moment runs on the wall clock: these frames go by in none of it) */
      b.hp = 0; b.kill(); let r = null, L0 = 0; const len = () => { let s = 0; for (let i = 1; i < r.n; i++) s += Math.hypot(r.p[i * 3] - r.p[i * 3 - 3], r.p[i * 3 + 1] - r.p[i * 3 - 2], r.p[i * 3 + 2] - r.p[i * 3 - 1]); return s; }; const at = () => { const F = b.J.F, i = r.b.i; return 0; };
      const out = []; for (let i = 0; i < 60 * 3 && !b._gone; i++) { st(); if (!r) { r = (b._ropes || []).find((q) => q.k === 'arml') || null; if (r) out.push(+r.b.L.toFixed(1), +len().toFixed(1)); } else if (i % 20 === 0) out.push(+len().toFixed(1)); } return out;`);
    check(E.length > 3 && E[1] > E[0] * 1.2 && E.slice(2, 5).every((v) => v > E[1] * 0.85), `the lodger felled with an arm let out: it stays as long as it was (its length at rest, as it dropped, after: ${JSON.stringify(E)})`);
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSMALLFIX TEST FAILED (${fails.length})` : '\nSMALLFIX TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
