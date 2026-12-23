'use strict';
// What one area, one run or one sitting leaves behind for the next (all of it found by reading, 2026-12-23), solo:
//  (a) fallen while the screen goes dark in a gate: a fall like any other - the gate is not gone through, and it does not go on with you dead;
//  (b) paused in that moment: still paused beyond the gate;
//  (c) a run taken up again: a boon that holds itself back for a while (命綱, 緊急障壁) does not wait for the clock of the time before;
//  (d) the small dragon of 子竜 is there again after a run taken up in the same page (its body was left in the world thrown away);
//  (e) a barrage called and an area left: nothing of it falls in the next (ult_meteor; the flare's shells go by the same rule);
//  (f) things left lying: the worlds they lay in are let go of (groundlook.js), and one lying in the world now is not;
//  (g) a drop of healing on its way to you as you are whole again falls from where it is, not from where it lay;
//  (h) a gun out of a chest whose shape is not made yet does not hold the frame: it comes as the one that stands for its kind.
//   node tests/leftover_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9867;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    const go = async (n, kind) => {
      await J(p, `const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.transitioning = false; G.player.dead = false; GM.enterArea(${n}, '${kind || 'combat'}'); G.enemies.clear(); return 1;`);
      await p.until(`G.world && G.game.area === ${n}`, 60000); await sleep(400);
      await J(p, "const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; G.enemies.clear(); return 1;");
    };
    // a step into an open gate
    const gate = "const w = G.world, t = w.triggers.find((q) => q.kind === 'exit' && q.exit); G.enemies.clear(); GM.areaCleared = true; t.exit.open = true; t.exit.type = 'combat'; P.pos.set((t.x0 + t.x1) / 2, P.pos.y, (t.z0 + t.z1) / 2); GM._steps.checkTriggers();";

    // ---- (a) fallen as the screen goes dark
    await go(2);
    const a0 = await J(p, `const GM = G.game, P = G.player; GM.dev = null; P.revives = 0; ${gate} const went = GM.transitioning; P.invulnT = 0; P.hp = 0; P.dead = true; GM.lastCause = null; GM.playerDied(); return { went, area: GM.area, state: GM.state };`);
    await sleep(3200);
    const a1 = await J(p, "return { area: G.game.area, state: G.game.state, tr: !!G.game.transitioning, dark: document.getElementById('fade').classList.contains('on'), up: !!document.querySelector('#screen *, .screen *') };");
    check(a0.went && a0.state === 'dead' && a1.area === a0.area && a1.state === 'dead' && !a1.tr && !a1.dark, `(a) fallen in the gate: not gone through, the fall goes on (${JSON.stringify([a0, a1])})`);

    // a run anew
    await J(p, "G.ui.clearScreen(); G.player.dead = false; G.game.startRun({ id: 'normal', lv: 0 }, 1); return 1;");
    await p.until("!!G.game.run && !!G.world && !G.game.transitioning", 30000); await sleep(800); await p.running();
    // ---- (b) paused as the screen goes dark
    await go(2);
    const b0 = await J(p, `const GM = G.game, P = G.player; ${gate} GM.state = 'paused'; return GM.area;`);
    await p.until(`G.game.area === ${b0 + 1}`, 30000); await sleep(500);
    const b1 = await J(p, 'return { area: G.game.area, state: G.game.state };');
    check(b1.area === b0 + 1 && b1.state === 'paused', `(b) paused in the gate: paused beyond it (${JSON.stringify(b1)})`);

    // ---- (c) the clock of the time before
    await go(3);
    const c = await J(p, `const GM = G.game, P = G.player; GM.dev = null; P.buffs.set('d_lifeline', 1); P.buffs.set('d_emergency', 1); P.recalc();
      P.buffState.d_lifeline = { last: 1500 }; P.buffState.d_emergency = { last: 1500 }; P.buffState.keep = { last: GM.time - 1, until: GM.time + 900 };
      GM.saveRun(3, 'combat'); const d = GM.loadRun(); if (!d) return 'no save'; d.buffState = JSON.parse(JSON.stringify(P.buffState)); const t = GM.time; GM.applyPlayerSnap(d); const s = P.buffState;
      return { t, life: s.d_lifeline && s.d_lifeline.last, em: s.d_emergency && s.d_emergency.last, kept: s.keep && s.keep.last !== undefined, until: s.keep && s.keep.until };`);
    check(c && c.life === undefined && c.em === undefined && c.kept && c.until === undefined, `(c) a run taken up: what was used before the clock began again does not hold it back (${JSON.stringify(c)})`);

    // ---- (d) the small dragon
    await go(4);
    const d = await J(p, `const GM = G.game, P = G.player; P.hp = P.stats.maxHp; const def = G.BUFF_BY_ID.z_myth, s = P.buffState.z_myth || (P.buffState.z_myth = {}); const tick = () => def.hooks.tick(0.05, 1, s); const mine = () => { let n = 0; G.world.group.traverse((o) => { if (o.geometry && o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius === 0.16) n++; }); return n; };
      tick(); const n0 = mine(); GM.enterArea(4, 'combat'); G.enemies.clear(); GM.state = 'playing'; const n1 = mine(); tick(); return [n0, n1, mine()];`);
    check(d[0] === 1 && d[1] === 0 && d[2] === 1, `(d) the small dragon is in the world it is in now (${d})`);

    // ---- (e) what was called down stays behind
    await go(5);
    const e = await J(p, `const GM = G.game, P = G.player, A = G.abilities, C = G.combat, ex = C.explode; let n = 0; C.explode = function () { n++; return ex.apply(this, arguments); };
      const run = (s) => { for (let t = 0; t < s; t += 0.05) for (let i = 0; i < A.tasks.length; i++) { const q = A.tasks[i]; q.t -= 0.05; if (q.t <= 0) { A.tasks.splice(i--, 1); q.fn(); } } };
      const call = () => { A.tasks.length = 0; n = 0; P.pitch = -0.4; A.castUlt(A.makeSlot('ult_meteor')); };
      try { call(); const k = A.tasks.length; run(12); const here = n; call(); GM.enterArea(6, 'combat'); G.enemies.clear(); GM.state = 'playing'; run(12); return { k, here, there: n }; } finally { C.explode = ex; }`);
    check(e.k > 3 && e.here === e.k && e.there === 0, `(e) meteors called and the area left: ${e.here} of ${e.k} fall here, ${e.there} in the next`);

    // ---- (f) the worlds of what was left lying
    await go(7);
    const f = await J(p, `const GM = G.game, P = G.player, IV = G.Inv, GL = G.GroundLook; const it = () => IV.make('valuable', G.VALUABLES[0].id, 1); const left = [];
      for (let k = 0; k < 3; k++) { IV.dropToGround(it(), P.pos.clone().add(new THREE.Vector3(0.6, 0.4, 0))); left.push(IV.ground.length); GM.enterArea(8 + k, 'combat'); G.enemies.clear(); GM.state = 'playing'; }
      GL.finish(); IV.dropToGround(it(), P.pos.clone().add(new THREE.Vector3(0.6, 0.4, 0))); GL.finish(); const T = GL._T(it()); const worlds = new Set(); let inNow = 0;
      for (const g of T.live) { let q = g; while (q.parent) q = q.parent; worlds.add(q.uuid); if (q.isScene) inNow++; } return { left, live: T.live.length, worlds: worlds.size, inNow };`);
    check(f.left.every((n) => n === 1) && f.live === 1 && f.inNow === 1, `(f) the areas left behind are let go of, the thing lying here is kept (${JSON.stringify(f)})`);

    // ---- (g) a drop of healing let go of on its way
    const g = await J(p, `const GM = G.game, P = G.player, C = G.combat; C.pickups.slice().forEach((q) => G.scene.remove(q.m)); C.pickups.length = 0; GM.dev = null; P.dead = false; P.hp = P.stats.maxHp; P.vel.set(0, 0, 0);
      const f = P.forward(), at = P.pos.clone().add(new THREE.Vector3(f.x * 2.6, 0.4, f.z * 2.6)), q = C.spawnPickup('orb', at, 0.02); for (let i = 0; i < 60; i++) C.update(0.05); q.m.position.x = at.x; q.m.position.z = at.z;
      const lay = [q.m.position.x, q.m.position.z]; P.hp = P.stats.maxHp * 0.5; q.t = 2; for (let i = 0; i < 3; i++) C.update(0.05); const on = q.m.position.clone(); P.hp = P.stats.maxHp; let jump = 0; for (let i = 0; i < 40; i++) { const o = q.m.position.clone(); C.update(0.05); jump = Math.max(jump, Math.hypot(q.m.position.x - o.x, q.m.position.z - o.z)); }
      return { came: +Math.hypot(on.x - lay[0], on.z - lay[1]).toFixed(2), jump: +jump.toFixed(3), rest: !!q.rest, there: C.pickups.includes(q) };`);
    check(g.came > 0.2 && g.jump < 0.05 && g.rest && g.there, `(g) a drop of healing not wanted any more falls from where it is (${JSON.stringify(g)})`);

    // ---- (h) a gun not made yet
    const h = await J(p, `const GL = G.GroundLook, IV = G.Inv; GL.prepReps(); GL.finish(); const W = G.WEAPONS.filter((w) => !['a_ranger'].includes(w.id)).slice(5, 9), out = [];
      for (const w of W) { const it = IV.make('gun', w.id, 1), k = GL._key(it), had = GL._done.has(k), t = performance.now(), L = GL.loot('gun', { it, color: 0xffffff }), ms = performance.now() - t; out.push([had, +ms.toFixed(1), L.group.userData.gl === k, L.group.children.length > 0, !!L.half]); GL.finish(); out[out.length - 1].push(L.group.userData.gl === k); } return out;`);
    check(h.every((r) => r[3] && r[4] && r[5]), `(h) a gun from a chest is there at once and is itself once it is made (ready before, ms, itself at once, seen, its box, itself after: ${JSON.stringify(h)})`);
    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 400));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
