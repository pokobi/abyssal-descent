'use strict';
// What one area, one run or one sitting leaves behind for the next (all of it found by reading, 2026-12-23), solo:
//  (a) fallen while the screen goes dark in a gate: a fall like any other - the gate is not gone through, and it does not go on with you dead;
//  (b) paused in that moment: still paused beyond the gate;
//  (c) a run taken up again: a boon that holds itself back for a while (命綱, 緊急障壁) does not wait for the clock of the time before;
//  (d) the small dragon of 子竜 is there again after a run taken up in the same page (its body was left in the world thrown away);
//  (e) a barrage called and an area left: nothing of it falls in the next (ult_meteor; the flare's shells go by the same rule);
//  (f) things left lying: the worlds they lay in are let go of (groundlook.js), and one lying in the world now is not;
//  (g) a drop of healing on its way to you as you are whole again falls from where it is, not from where it lay;
//  (h) a gun out of a chest whose shape is not made yet does not hold the frame: it comes as the one that stands for its kind;
//  (i) put aside as the screen goes dark in a gate: no area begins in the hall, and the box by the gates is not there;
//  (j) put aside or given up in the light of the last rift: no clear; gone through it: a clear;
//  (k) what a foe lets go of over the death screen is not in the next run's bag;
//  (l) a magazine sold or gone into the cauldron leaves no more rounds than the gun holds; a melted piece's lock goes with it;
//  (m) an item in use as the run is written down, not in effect yet, is in the bag as it is taken up again;
//  (n) the cauldron's panel comes back for its second use, not after you have left it;
//  (o) a gun taken off the rack comes into the hands, whatever was sold while the hand was on its way;
//  (p) the shrine's prayer fills the HP up to what the max is once the curses are gone;
//  (q) the stalker of an area begun again is not a kill of the run taken back;
//  (r) the gold mimic comes once an area, a run taken up again or not, and its time to flee runs on;
//  (s) a relic at the auction with three held: one is given up for it, and nothing is paid when none is;
//  (t) 弾薬帯 with no room for its grenade: what lies on the floor is the same however often the run is taken up again.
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

    // ---- (i) the run put aside as the screen goes dark in the gate, a box standing by the gates
    const fresh = async () => {
      await J(p, "const GM = G.game; GM.dev = null; G.ui.clearScreen(); G.player.dead = false; GM.transitioning = false; GM.startRun({ id: 'normal', lv: 0 }, 1); return 1;");
      await p.until("!!G.game.run && !G.game.run.lobby && !!G.world && !G.game.transitioning", 30000); await sleep(800); await p.running();
    };
    const seen = "const GM = G.game; return { hall: !!(G.Lobby && G.Lobby.active), hallWorld: !!G.world.lobby, area: GM.area, state: GM.state, won: !!GM.won, tr: !!GM.transitioning, dark: document.getElementById('fade').classList.contains('on'), light: !!document.getElementById('rift-fade'), boxes: G.Haul.boxes.length };";
    await fresh(); await go(2);
    const i0 = await J(p, `const GM = G.game, P = G.player, IV = G.Inv; GM.dev = null; GM.saveRun(2, 'combat'); IV.away(IV.make('valuable', G.VALUABLES[0].id, 1)); ${gate} const went = GM.transitioning, box = G.Haul.boxes.length; GM.state = 'paused'; const can = GM.canSuspend(); GM.suspend(); return { went, box, can };`);
    await sleep(1800);
    const i1 = await J(p, seen);
    check(i0.went && i0.box === 1 && i0.can && i1.hall && i1.hallWorld && i1.area === 0 && !i1.tr && !i1.dark && i1.boxes === 0, `(i) put aside in the gate: in the hall, no area begins there, no box of the area's (${JSON.stringify([i0, i1])})`);

    // ---- (j) given up in the light of the last rift, put aside in it, and gone through it
    const light = "const GM = G.game, P = G.player; GM.dev = null; GM.saveRun(GM.area, 'combat'); GM.areaCleared = true; G.Rift.open(P.pos.clone(), false); G.Rift.enter();";
    await fresh(); await go(2);
    await J(p, `${light} GM.state = 'paused'; GM.suspend(); return 1;`); await sleep(2900);
    const j1 = await J(p, seen);
    await fresh(); await go(2);
    await J(p, `${light} GM.state = 'paused'; GM.abandon(); return 1;`); await sleep(2900);
    const j2 = await J(p, seen.replace('return {', "return { out: !!document.querySelector('.retreat-panel'), clear: !!document.querySelector('.victory-panel'), "));
    await fresh(); await go(2);
    await J(p, `${light} return 1;`); await sleep(2900);
    const j3 = await J(p, seen.replace('return {', "return { clear: !!document.querySelector('.victory-panel'), "));
    check(j1.hall && !j1.won && j1.state !== 'modal' && !j1.light && j2.out && !j2.clear && !j2.won && !j2.light && j3.won && j3.clear && !j3.light, `(j) the last light: left or given up in it is no clear, gone through it is one (${JSON.stringify([j1, j2, j3])})`);

    // ---- (k) what a foe lets go of after the end of a run
    await fresh(); await go(2);
    const k0 = await J(p, "const GM = G.game, P = G.player, IV = G.Inv; GM.dev = null; P.revives = 0; P.hp = 0; P.dead = true; GM.lastCause = null; GM.playerDied(); const it = IV.make('valuable', G.VALUABLES[0].id, 1); IV.onLoot([it], null); return { owed: G.Haul.pending(), state: GM.state };");
    await fresh();
    const k1 = await J(p, "const P = G.player; return { owed: G.Haul.pending(), got: P.bag.items.filter((o) => o.type === 'valuable').length, area: G.game.area };");
    check(k0.owed === 1 && k0.state === 'dead' && k1.owed === 0 && k1.got === 0 && k1.area === 1, `(k) let go of over the death screen: not in the next run's bag (${JSON.stringify([k0, k1])})`);

    // ---- (l) a magazine sold or gone into the cauldron, a locked piece gone into it
    await go(2);
    const l0 = await J(p, `const GM = G.game, P = G.player, W = G.weapons, IV = G.Inv, w = P.weapons[0], out = {};
      const big = G.ATTACHMENTS.find((a) => { if (a.slot !== 'mag' || !G.attOk(a, w)) return false; const was = w.atts.mag; delete w.atts.mag; w.ver++; const n = W.stats(w).mag; w.atts.mag = a.id; w.ver++; const m = W.stats(w).mag; if (was) w.atts.mag = was; else delete w.atts.mag; w.ver++; return m > n; });
      if (!big) return { none: 1 };
      const on = () => { w.atts.mag = big.id; w.ver++; w.mag = W.stats(w).mag; return w.mag; };
      out.full = on(); G.Areas.alchItems().find((o) => o.uid === 'att:w:0:mag').consume(); out.alch = w.mag; out.cap = W.stats(w).mag; on();
      const d = G.ARMOR.find((x) => x.slot === G.ARMOR_SLOTS[0].id); IV.equip(P, IV.make('armor', d.id, 1), null); IV.setLock(P, d.slot, true); const L0 = IV.locked(P, d.slot); G.Areas.alchItems().find((o) => o.uid === 'eq:' + d.slot).consume(); P.equip[d.slot] = IV.make('armor', d.id, 1); out.lock = [L0, IV.locked(P, d.slot)];
      G.Pawn.open(); const row = document.querySelector('#inv-ui.ib-pawn .iv-as[data-as="0:mag"] .iv-it'); if (row) row.dispatchEvent(new MouseEvent('mouseenter')); out.row = !!row && document.querySelector('#inv-ui .iv-card').textContent.includes(big.name); return out;`);
    // (taken off onto the table it is out of the gun already, and the gun holds what it can; the rounds do not come back with the coins)
    await p.eval(`(() => { const w = G.player.weapons[0]; G.Pawn.lay({ as: { w, sl: 'mag' } }); G.Inv.changed(G.player.bag); })(); 1`); await sleep(300);
    const l1 = await J(p, "const b = document.querySelector('#inv-ui [data-pw=sell]'), c0 = G.game.run.coins, v = G.Pawn.sum().v; if (b) b.click(); return !!b && v > 0 && G.game.run.coins === c0 + v && !G.Pawn.laid().length;"); await sleep(300);
    const l2 = await J(p, "const w = G.player.weapons[0], r = { mag: w.mag, cap: G.weapons.stats(w).mag, on: w.atts.mag || null }; G.InvUI.close(); return r;");
    check(l0.full > l0.cap && l0.alch === l0.cap && l0.row && l1 && !l2.on && l2.mag === l2.cap && l0.lock[0] && !l0.lock[1], `(l) a gun's magazine sold or melted holds no more than it can, a melted piece's lock is gone (${JSON.stringify([l0, l1, l2])})`);
    // ---- (m) an item in the hands as the run is written down
    await go(2);
    const m0 = await J(p, "const P = G.player, A = G.abilities, S = () => JSON.parse(JSON.stringify(G.MidSave.snapshot())); P.meleeMode = false; P.addItem('u_plate', 1); const had = P.itemCount('u_plate'); A.useItemId('u_plate'); const s = S(); const o = { had, out: P.itemCount('u_plate'), hand: s.player.hand || null }; G.ItemAnim.abort(); A.usingId = null; o.none = S().player.hand || null; G.MidSave.apply(s); o.back = P.itemCount('u_plate'); return o;");
    check(m0.had >= 1 && m0.out === m0.had - 1 && m0.hand === 'u_plate' && !m0.none && m0.back === m0.had, `(m) in use and not yet in effect: there again as the run is taken up (${JSON.stringify(m0)})`);

    // ---- (n) the cauldron's panel left at once after a transmutation, and not left
    await go(2, 'alchemy');
    const melt = "const GM = G.game, P = G.player; for (const id of ['u_plate', 'u_plate']) P.addItem(id, 1); G.Areas.useAlchemy(); const S0 = [...document.querySelectorAll('#screens .ns-tile')].length;";
    const n0 = await J(p, `${melt} return { n: S0, state: GM.state, panel: !!document.getElementById('alch-close') };`);
    const back = async (leave) => { await J(p, `const GM = G.game; GM.state = 'modal'; G.Areas._alchAgain(); ${leave ? 'G.ui.clearScreen(); GM.resume();' : ''} return 1;`); await sleep(700); return J(p, "return { panel: !!document.getElementById('alch-close'), state: G.game.state };"); };
    const n1 = await back(true); await J(p, "G.ui.clearScreen(); return 1;"); const n2 = await back(false);
    check(n0.panel && !n1.panel && n1.state !== 'modal' && n2.panel && n2.state === 'modal', `(n) the cauldron: its panel comes back for the second time, and not after you have left it (${JSON.stringify([n0, n1, n2])})`);

    // ---- (o) a gun off the rack, another sold before it is in the hands
    await go(2);
    const o0 = await J(p, "const P = G.player, W = G.weapons, L = G.WEAPONS.filter((x) => !x.mythic).slice(0, 3); P.weapons.length = 0; for (const d of L) { const w = W.make(d.id); w.mag = W.stats(w).mag; P.weapons.push(w); } P.wIdx = 0; P.meleeMode = false; W.equip(true); const nw = P.weapons[2]; P.weapons.splice(1, 1); G.game._toHand(nw); const a = P.weapon === nw; P.weapons.splice(P.weapons.indexOf(nw), 1); P.wIdx = 0; let err = ''; try { G.game._toHand(nw); } catch (e) { err = String(e); } return { a, still: P.weapon === P.weapons[0], err };");
    check(o0.a && o0.still && !o0.err, `(o) off the rack: the one bought comes into the hands, whatever was sold meanwhile (${JSON.stringify(o0)})`);
    // ---- (p) the prayer under a curse on the max HP
    await go(3);
    const p0 = await J(p, "const P = G.player; P.buffs.set('c_frail', 2); P.recalc(); P.hp = 5; const low = P.stats.maxHp; G.Areas.useShrine({ used: false }); const b = [...document.querySelectorAll('.choice')].find((e) => e.textContent.includes('祈る')); if (b) { b.click(); if (b.classList.contains('on')) b.click(); } return { b: !!b, low, max: P.stats.maxHp, hp: P.hp, left: P.buffs.get('c_frail') || 0 };");
    check(p0.b && p0.max > p0.low && p0.hp === p0.max && !p0.left, `(p) the prayer: the curses go and the HP is full of what the max is without them (${JSON.stringify(p0)})`);
    await sleep(900);

    // ---- (q) the stalker whose world is gone, and one still about
    await go(3);
    const q0 = await J(p, "const GM = G.game, D = G.Depth, out = []; for (const gone of [true, false]) { const e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.wraith_normal || G.ENEMIES.find((x) => x.plan === 'wraith'), noMut: true }); D.cur = { list: ['stalker'], t: 0, stalker: e }; e.stalker = true; e.ignoreCount = true; if (gone) G.enemies.clear(); const k = GM.run.kills; D.endArea(); out.push(GM.run.kills - k, D.cur === null); } return out;");
    check(q0[0] === 0 && q0[1] && q0[2] === 1 && q0[3], `(q) a stalker that went with its world is no kill of the run begun again (${q0})`);

    // ---- (r) the gold mimic and a run taken up again
    await go(3);
    const r0 = await J(p, "const GM = G.game, S = () => JSON.parse(JSON.stringify(G.MidSave.snapshot())), out = {}, n = () => G.enemies.list.filter((e) => e.alive && e.def.id === 'mimic_gold').length; GM.mimic = null; GM.mimicT = -0.01; const a = S(); GM.mimicT = 12; G.MidSave.apply(a); out.came = GM.mimicT; GM.mimicT = 9.5; const b = S(); GM.mimicT = 20; G.MidSave.apply(b); out.toCome = GM.mimicT; GM.mimicT = -1; const m = GM.spawnEnemy({ def: G.ENEMY_BY_ID.mimic_gold, near: true }); m.escapeT = 7.5; GM.mimic = m; const c = S(); G.MidSave.apply(c); out.esc = GM.mimic && GM.mimic.escapeT; out.n = n(); const e = c.enemies.find((x) => x.mimic); delete e.esc; delete c.mimicT; GM.mimicT = 11; G.MidSave.apply(c); out.old = [GM.mimic && GM.mimic.escapeT, GM.mimicT, n()]; return out;");
    check(r0.came < 0 && r0.toCome === 9.5 && r0.esc === 7.5 && r0.n === 1 && r0.old[0] === 20 && r0.old[1] === 11 && r0.old[2] === 1, `(r) the gold mimic comes once, and its time runs on, after a run is taken up (${JSON.stringify(r0)})`);

    // ---- (s) a relic won at the auction with three held
    await go(10, 'auction');
    const s0 = await J(p, "const GM = G.game, P = G.player, L = G.BUFFS.filter((b) => b.cat === 'relic'); for (const b of L) P.buffs.delete(b.id); for (const b of L.slice(0, 3)) P.addBuff(b.id); Object.assign(G.Rooms2.lots[0], { kind: 'relic', obj: L[3], price: 100, rival: 0, sold: false }); GM.run.coins = 5000; return { id: L[3].id, name: L[3].name, first: L[0].name, n: GM.relicCount() };");
    const bid = async (what) => {
      const a = await J(p, `G.Areas.talk(G.world.interactables.find((i) => i.ev && i.ev.id === 'auction')); const b = [...document.querySelectorAll('.choice')].find((e) => e.textContent.includes(${JSON.stringify(s0.name)})); if (!b) return null; const on = !b.classList.contains('disabled'), told = b.textContent.includes('入れ替え'), bid = +((b.textContent.match(/入札\\s*([\\d,]+)/) || [])[1] || '').replace(/,/g, ''); b.click(); if (b.classList.contains('on')) b.click(); return { on, told, bid };`);
      await sleep(700);
      const b = await J(p, `const b = ${what}; if (b) { b.click(); if (b.classList.contains('on')) b.click(); } return !!b;`); await sleep(700);
      return J(p, `const a = ${JSON.stringify(a)}, P = G.player; return Object.assign({ asked: ${b}, coins: G.game.run.coins, sold: G.Rooms2.lots[0].sold, has: P.has('${s0.id}'), n: G.game.relicCount(), state: G.game.state }, a);`);
    };
    const s1 = await bid("document.querySelector('#c-cancel')");
    const s2 = await bid(`[...document.querySelectorAll('.choice')].find((e) => e.textContent.includes('${s0.first} を手放す')) || [...document.querySelectorAll('#screens .nu-card:not(.np-new)')].find((e) => e.textContent.includes('${s0.first}'))`);
    check(s0.n === 3 && s1.on && s1.told && s1.asked && s1.coins === 5000 && !s1.sold && !s1.has && s1.n === 3 && s2.asked && s2.bid > 100 && s2.coins === 5000 - s2.bid && s2.sold && s2.has && s2.n === 3, `(s) the auction with three relics: put aside, nothing is paid; one given up for it, it is yours (${JSON.stringify([s0, s1, s2])})`);

    // ---- (t) the grenade of 弾薬帯 laid at your feet, and the run taken up again
    await go(4);
    const t0 = await J(p, "const GM = G.game, P = G.player, IV = G.Inv, S = () => JSON.parse(JSON.stringify(G.MidSave.snapshot())), n = (id) => IV.ground.filter((g) => g.it.id === id).reduce((a, g) => a + (g.it.n || 1), 0), out = []; P.buffs.set('e_bandolier', 1); P.recalc(); for (let i = 0; i < 900 && IV.give(P, 'item', 'g_frag', 1); i++); const back = (s) => { GM.enterArea(4, 'combat'); if (s) G.MidSave.apply(s); }; back(); IV.dropToGround(IV.make('item', 'u_plate', 1), P.pos.clone()); out.push([n('g_frag'), n('u_plate'), IV.ground.length]); for (let i = 0; i < 2; i++) { back(S()); out.push([n('g_frag'), n('u_plate'), IV.ground.length]); } P.buffs.delete('e_bandolier'); P.recalc(); return out;");
    check(t0[0][0] === 1 && t0[0][1] === 1 && t0.every((q) => q.join() === '1,1,2'), `(t) the floor is the same each time the run is taken up again (${JSON.stringify(t0)})`);
    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 400));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
