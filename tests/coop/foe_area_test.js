'use strict';
// A foe's blow that takes a piece of the floor, an arc or the way it goes gets everyone who stands in it, all of it for each (js/enemies.js E.all,
// js/coop/host.js), two pages: the host and a guest. Sound off.
//  1. some of them let go at the host and at the guest: both in it - each once, by as much; the one it goes for gone from it by the time it
//     strikes - the other alone;
//  2. the word of one that is jumped, on the guest's own page: on the ground struck, thrown and slowed, in the air none of the three;
//  3. a bite is still for the one it goes for;
//  4. no errors on either page.
//   COOP_PORT=9985 node tests/coop/foe_area_test.js      (ROOT=<another copy of the game>; ONLY=<ids>: some of them)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9985, N = 5;
// [foe, its move, { low: jumped, one: only the one it goes for, when: where it comes down is settled, if not as it begins, far: how far off it is put (a slime's
// bounce goes no farther than some two metres) }]
const FOES = [['brute_normal', 'slam', { low: 1 }], ['slime_normal', 'bounce', { when: 'T.attackState && T.attackState.leapt', far: 2.5 }], ['ff_vulture', 'divebomb', {}], ['ff_prisoner', 'sweep', { low: 1 }], ['ff_jailer', 'cage', {}], ['ff_dog', 'bite', { one: 1 }]];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], only = (process.env.ONLY || '').split(',').filter(Boolean);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive, and where the test wants each of them)
    for (const pg of [h, g]) await pg.eval(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (window.__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15); 1`);
    // a wide flat floor: a guardian's hall, the guardian still and out of the way
    for (const pg of [h, g]) await pg.eval(`G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'boss'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()`);
    await h.until('G.world._hallOpen === true', 15000).catch(() => {});
    const at = (pg, x) => pg.eval(`(() => { const w = G.world, X = w.arenaCenter.x + ${x}, z = w.arenaCenter.z + 4; __at = [X, Math.max(0, w.floorBelow(X, 6, z)) + 0.05, z]; return 1; })()`);
    for (const pg of [h, g]) await at(pg, 0);
    await h.until('G.bosses.active && G.game.bossEngaged', 40000); await g.until('G.bosses.active && G.game.bossEngaged', 20000);
    await h.eval(`(() => { const b = G.bosses.active; b.update = () => {}; b.pos.set(G.world.arenaCenter.x, b.pos.y, 6); return 1; })()`);
    // what the foe under test deals out: [whom, how much, how high it is jumped]; and what reaches the guest's own page
    await h.eval(`(() => { window.__blows = []; const C = G.combat, K = G.Coop, d = C.damagePlayer, n = K.net, s = n.send; let by = false;
      C.damagePlayer = function (a, i) { const was = by; by = !!(i && window.T && i.attacker === T); try { if (!K.swap && by) __blows.push([0, +a.toFixed(3)]); return d.apply(this, arguments); } finally { by = was; } };
      n.send = function (to, m) { if (m && m.t === 'dmg' && by) __blows.push([to, m.a, m.j]); return s.apply(this, arguments); }; return 1; })()`);
    await g.eval('(() => { window.__got = 0; const C = G.combat, d = C.damagePlayer; C.damagePlayer = function (a, i) { __got++; return d.apply(this, arguments); }; return 1; })()');

    // one move of it, at the one asked for: off (both in it, or that one away from it once it has begun)
    const strike = async (id, mv, aim, off, when, far) => {
      const me = aim ? g : h;
      for (const pg of [h, g]) { await pg.eval('G.player.faCageT = 0; 1'); await at(pg, 0); }
      await sleep(250);
      await h.eval(`(() => { clearInterval(window.__go); if (window.T) { T.alive = false; T.remove(); T.removed = true; } for (const e of G.enemies.list) { e.alive = false; e.remove(); e.removed = true; } if (G.combat.purgeHostile) G.combat.purgeHostile();
        const c = G.world.arenaCenter, e = window.T = G.enemies.spawn(G.ENEMY_BY_ID['${id}'], 1, new THREE.Vector3(c.x, 0.05, c.z + 4 - ${far || 6.5}), { noLoot: true }); Object.assign(e, { maxHp: 5e6, hp: 5e6, ignoreCount: true, noReward: true, aware: true }); __blows.length = 0; window.__was = 0; window.__end = 0;
        window.__go = setInterval(() => { e.hp = e.maxHp; e.spotT = 9; e._spotBy = ${aim}; if (__was === 0 && e.atkCd > 0.1) e.atkCd = 0.1; if (e._mv) { e._mv.force = '${mv}'; e._mv.cd = {}; e._mv.last = ''; if (e._mv.seen < 6) e._mv.seen = 6; }
          if (e.attackState && !__was) __was = 1; if (__was && !e.attackState && !__end) __end = performance.now(); if (__end) e.atkCd = 99; }, 10); return 1; })()`);
      await h.until('__was === 1', 12000);
      if (off) { if (when) await h.until(when, 12000); else await sleep(200); await at(me, 7); }
      await h.until('__end > 0 && performance.now() - __end > 150', 12000); await sleep(120);
      return JSON.parse(await h.eval('JSON.stringify(__blows)'));
    };
    const of = (L, id) => L.filter((x) => x[0] === id), say = (L) => JSON.stringify(L.map((x) => [x[0] ? 'guest' : 'host', x[1]]));
    for (const [id, mv, { low, one, when, far }] of FOES) {
      if (only.length && !only.includes(id)) continue;
      for (const aim of [0, 1]) {
        const who = aim ? 'guest' : 'host', n0 = await g.eval('__got');
        let L = await strike(id, mv, aim, false, when, far); const a = of(L, aim), b = of(L, 1 - aim);
        if (one) { check(a.length >= 1 && !b.length, `${id} ${mv}, at the ${who}: theirs alone, with the other on the same spot (${say(L)})`); continue; }
        check(a.length === 1 && b.length === 1 && Math.abs(a[0][1] - b[0][1]) < 0.02, `${id} ${mv}, at the ${who}, both in it: each once, by as much (${say(L)})`);
        const n1 = await g.eval('__got'); check(n1 - n0 === of(L, 1).length, `  and so many reach the guest's own page (${n1 - n0})`);
        if (mv === 'cage') { const c = await Promise.all([h, g].map((pg) => pg.eval('G.player.faCageT > 0'))); check(c.every(Boolean), `  and both are shut in, each on their own page (${c})`); }
        if (low) check(of(L, 1).every((x) => x[2] > 0.1), `  with the height it is jumped at, for the guest (${of(L, 1).map((x) => x[2])})`);
        L = await strike(id, mv, aim, true, when, far);
        check(!of(L, aim).length && of(L, 1 - aim).length === 1, `${id} ${mv}, the ${who} gone from it: the other alone (${say(L)})`);
      }
    }
    await h.eval('clearInterval(__go); T.alive = false; T.remove(); T.removed = true; 1');

    // ---- the word of one that is jumped, as it comes to the guest's page
    const took = async (up) => JSON.parse(await g.eval(`(() => { const P = G.player, H = G.Coop.handlers, at = window.__at; window.__at = null; const y = P.pos.y, gr = P.grounded, v = P.vel.clone(), sl = P.st.slow, n0 = __got; P.pos.y += ${up}; P.grounded = ${!up}; P.vel.set(0, 0, 0); P.st.slow = 0;
      try { H.dmg({ t: 'dmg', a: 5, s: 'melee', j: y + 0.5 }); H.kick({ t: 'kick', v: [6, 0, 0], j: y + 0.5 }); H.pfx({ t: 'pfx', o: { slow: 2 }, j: y + 0.5 }); return JSON.stringify([__got - n0, P.vel.x > 1, P.st.slow > 0]); } finally { P.pos.y = y; P.grounded = gr; P.vel.copy(v); P.st.slow = sl; window.__at = at; } })()`));
    const lo = await took(0), hi = await took(1);
    check(lo[0] === 1 && lo[1] && lo[2], `the word of a jumped blow, on the ground: struck, thrown and slowed (${lo})`);
    check(hi[0] === 0 && !hi[1] && !hi[2], `the same in the air: none of it (${hi})`);
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nFOE AREA TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nFOE AREA TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
