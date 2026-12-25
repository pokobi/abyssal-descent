'use strict';
// A guardian's slam, shock or mark on the floor takes everyone who stands in it (js/bosses.js Boss.area, js/coop/host.js), two pages: the host
// and a guest. The one it goes for has all of it, anyone else in it K.BESIDE of it. Sound off.
//  1. a mark laid by the test, both ways round (at the host, at the guest): the one it goes for out of it and the other in it - the other alone;
//     both in it - both, once; both out of it, a step from its edge - neither;
//  2. a shock that is jumped: over the one who is in the air, on the host; and on the guest's own page, where the word of it comes a little late;
//  3. some of the fields' guardians let go at the two of them on one spot: each slam on the one is on the other, by the shares above, once each;
//  4. a strong foe's slam on the floor it stands on;
//  5. no errors on either page.
//   COOP_PORT=9986 node tests/coop/boss_mark_test.js      (ROOT=<another copy of the game>; ONLY=laid,gate,hunt: some of it; SECS=n: a look)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9986, N = 5, E = 16, SECS = +process.env.SECS || 25;
const FIELDS = ['gate', 'grave', 'shaft', 'hamlet', 'foundry', 'plant'];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], only = (process.env.ONLY || '').split(',').filter(Boolean), want = (f) => !only.length || only.includes(f);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { const b = G.bosses.active; ${js} })())`));
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive, and where the test wants each of them)
    for (const pg of [h, g]) await pg.eval(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead && !window.__raw) P.hp = P.stats.maxHp; if (window.__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15); 1`);
    // every blow of the guardian's own on a piece of ground the host deals out: [whom, when (the game's own time), how much]
    await h.eval(`(() => { window.__blows = []; const C = G.combat, K = G.Coop, d = C.damagePlayer, n = K.net, s = n.send;
      C.damagePlayer = function (a, i) { const b = G.bosses.active, by = window.__by; window.__by = !!(b && i && i.src === 'aoe' && b.parts.includes(i.attacker)); try { if (!K.swap && __by) __blows.push([0, +G.game.time.toFixed(3), a]); return d.apply(this, arguments); } finally { window.__by = by; } };
      n.send = function (to, m) { if (m && m.t === 'dmg' && window.__by) __blows.push([to, +G.game.time.toFixed(3), m.a]); return s.apply(this, arguments); }; return 1; })()`);
    const blows = async () => JSON.parse(await h.eval('JSON.stringify(__blows)')), of = (L, id) => L.filter((x) => x[0] === id), side = await h.eval('G.Coop.BESIDE');
    // let go for a while: it rests little, is never down, and goes for the one asked for (the other unseen)
    const loose = async (secs, aim, near) => {
      await h.eval(`(() => { const b = G.bosses.active; __blows.length = 0; clearInterval(window.__go); window.__aim = ${JSON.stringify(aim || '')}; window.__near = ${!!near}; b.graceT = 0; b.state = 'fight'; delete b.update;
        window.__go = setInterval(() => { b.hp = b.maxHp; if (b.cd > 0.3) b.cd = 0.3; if (__near && !b.act && b.state === 'fight') { const to = __aim === 'guest' ? G.Coop.players.get(1).to : G.player.pos, c = G.world.arenaCenter, x = c.x - to.x, z = c.z - to.z, l = Math.hypot(x, z) || 1; if (Math.hypot(b.pos.x - to.x, b.pos.z - to.z) > 7.5) { b.pos.x = to.x + x / l * 6; b.pos.z = to.z + z / l * 6; } } G.player.smokeT = __aim === 'guest' ? 1 : 0; }, 15); return 1; })()`);
      await sleep(secs * 1000);
      await h.eval('clearInterval(__go); G.player.smokeT = 0; G.bosses.active.update = () => {}; 1'); await sleep(300);
      return blows();
    };
    // (some moves are of the body, not the ground: let go again until it has struck a few times, stood near them between its moves)
    const enough = async (aim) => { let L = []; for (let i = 0; i < 4 && L.length < 6; i++) L = L.concat(await loose(SECS, aim, i > 0)); return L; };
    // (paired by the time they land: the shares of a pair are 1 and BESIDE, whichever of the two it went for)
    const shared = (name, L) => {
      const A = of(L, 0), B = of(L, 1), left = B.slice(); let pairs = 0, off = 0, lone = 0;
      for (const x of A) { const k = left.findIndex((y) => Math.abs(y[1] - x[1]) < 0.12 && Math.abs(Math.min(x[2], y[2]) / Math.max(x[2], y[2]) - side) < 0.03); if (k >= 0) { left.splice(k, 1); pairs++; } else if (left.some((y) => Math.abs(y[1] - x[1]) < 0.12)) off++; else lone++; }
      lone += left.length;
      check(pairs >= 2, `${name}: its slams take the both of them (${pairs} times)`);
      check(lone + off <= Math.max(1, (A.length + B.length) * 0.12), `${name}: a slam on the one is a slam on the other beside them, all of it and ${side} of it (${lone} alone, ${off} of another size, of ${A.length + B.length})`);
    };

    // ================= a hall, the two of them in it =================
    for (const pg of [h, g]) await pg.eval(`G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'boss'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()`);
    await h.until('G.world._hallOpen === true', 15000).catch(() => {});
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.arenaCenter.x, z = w.arenaCenter.z + 4; __at = [x, Math.max(0, w.floorBelow(x, 6, z)) + 0.05, z]; return 1; })()`);
    await h.until('G.bosses.active && G.game.bossEngaged', 40000); await g.until('G.bosses.active && G.game.bossEngaged', 20000);
    const put = async (field) => {
      await g.eval('G.bosses.clear(); 1');
      const id = await h.eval(`(() => { const BS = G.bosses; BS.clear(); G.enemies.clear(); const id = G.Run.fixedBoss('${field}'), b = BS.start(id, ${N}, G.world); b.update = () => {}; b.pos.set(G.world.arenaCenter.x, b.pos.y, G.world.arenaCenter.z - 3); return id; })()`);
      await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}'`, 20000); await sleep(500);
    };

    // ================= 1, 2: laid by the test =================
    if (want('laid')) {
      await put('gate');
      const at = async (pg, x) => { await pg.eval(`(() => { const w = G.world, X = w.arenaCenter.x + ${x}, z = w.arenaCenter.z + 4; __at = [X, Math.max(0, w.floorBelow(X, 6, z)) + 0.05, z]; return 1; })()`); };
      // (a mark of 2.5 m on the middle, at the one it goes for: struck once, on the next step it goes for them. With no move on it goes for the
      // nearest: it is stood by the one asked for)
      const lay = async (aim, low) => {
        await h.eval(`(() => { const b = G.bosses.active, w = G.world, P = G.player, c = w.arenaCenter.clone(); c.z += 4; c.y = 0; __blows.length = 0; let done = false; b.state = 'fight'; const to = ${aim === 'guest' ? 'G.Coop.players.get(1).to' : 'P.pos'}; b.pos.set(to.x, b.pos.y, to.z - 3);
          b.update = function () { if (done || !!G.Coop.swap !== ${aim === 'guest'}) return; done = true; this.area(() => { if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 2.5 && P.pos.y < ${low || 3}) this.hurtPlayer(10, 'aoe', c.clone()); }${low ? `, null, 0, null, ${low}` : ''}); }; return 1; })()`);
        await sleep(900); const L = await blows(); await h.eval('G.bosses.active.update = () => {}; 1'); return L;
      };
      for (const [aim, me, you, id] of [['host', h, g, 1], ['guest', g, h, 0]]) {
        await at(me, 4); await at(you, 0.5); await sleep(700); let L = await lay(aim);
        check(of(L, 1 - id).length === 0 && of(L, id).length === 1, `at the ${aim}, who is out of it: the other in it is struck, alone (${JSON.stringify(L.map((x) => [x[0], x[2]]))})`);
        await at(me, 0); await sleep(700); L = await lay(aim);
        const a = of(L, 1 - id), c = of(L, id);
        check(a.length === 1 && c.length === 1 && Math.abs(c[0][2] / a[0][2] - side) < 0.02, `at the ${aim}, both in it: each once, the other ${side} of it (${JSON.stringify(L.map((x) => [x[0], x[2]]))})`);
        await at(me, 3.2); await at(you, 3.6); await sleep(700); L = await lay(aim);
        check(L.length === 0, `at the ${aim}, both a step out of it: neither (${JSON.stringify(L.map((x) => [x[0], x[2]]))})`);
        // (in the air over it: held there, as the test holds them)
        await at(me, 0); await at(you, 0.5); await you.eval('__at[1] += 1.4; 1'); await sleep(700); L = await lay(aim, 0.6);
        check(of(L, 1 - id).length === 1 && of(L, id).length === 0, `at the ${aim}, a shock that is jumped: over the other, who is in the air (${JSON.stringify(L.map((x) => [x[0], x[2]]))})`);
      }
      // (the word of a shock on its way as they jump: not on the one who is over it by then)
      const took = async (up) => JSON.parse(await g.eval(`(() => { const P = G.player, C = G.combat, d = C.damagePlayer, y = P.pos.y, gr = P.grounded, v = P.vel.y; let n = 0; C.damagePlayer = () => { n++; return 0; }; P.pos.y += ${up}; P.grounded = ${!up}; P.vel.y = 0;
        try { G.Coop.handlers.dmg({ t: 'dmg', a: 5, s: 'aoe', j: y + 0.6 }); } finally { C.damagePlayer = d; P.pos.y = y; P.grounded = gr; P.vel.y = v; } return JSON.stringify(n); })()`));
      const lo = await took(0), hi = await took(1);
      check(lo === 1 && hi === 0, `the word of a jumped shock on the guest's own page: struck on the ground (${lo}), not in the air (${hi})`);
    }

    // ================= 3: the fields' guardians =================
    const spot = async (pg) => { await pg.eval(`(() => { const w = G.world, x = w.arenaCenter.x, z = w.arenaCenter.z + 4; __at = [x, Math.max(0, w.floorBelow(x, 6, z)) + 0.05, z]; return 1; })()`); };
    for (const f of FIELDS) {
      if (!want(f)) continue;
      await put(f); for (const pg of [h, g]) await spot(pg); await sleep(500);
      shared(f, await enough());
      if (f === 'gate' || f === 'shaft') shared(f + ', at the guest', await enough('guest'));
    }

    // ================= 4: a strong foe =================
    if (want('hunt')) {
      for (const pg of [h, g]) await pg.eval('__at = null; G.bosses.clear(); 1');
      await h.eval(`G.game.area = ${E} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
      await h.eval(`G.Coop.go(${E}, 'elite'); 1`);
      await g.until(`G.game.area === ${E} && G.game.stage === 'elite' && G.Coop.fpOk !== undefined`, 90000);
      for (const pg of [h, g]) await pg.running(null, 120000);
      await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 1', 30000);
      const S = await J(h, `const w = G.world, l = G.Hunt.plan.list.map((e) => e.s).sort((p, q) => q.r - p.r)[0]; return { x: l.x, z: l.z, y: w.floorBelow(l.x, 3, l.z) };`);
      for (const id of ['minotaur', 'behemoth']) {
        await g.eval('G.bosses.clear(); 1');
        await h.eval(`(() => { const BS = G.bosses; BS.clear(); const b = BS.start('${id}', ${E}, G.world); b.pos.set(${S.x}, ${S.y}, ${S.z}); b.root.position.copy(b.pos); b.hu.awake = true; b.update = () => {}; return 1; })()`);
        await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}'`, 20000);
        for (const pg of [h, g]) await pg.eval(`__at = [${S.x + 3}, ${S.y + 0.05}, ${S.z}]; 1`); await sleep(500);
        shared(`${id}, a strong foe on a floor at ${S.y.toFixed(1)}`, await enough());
        shared(`${id}, at the guest`, await enough('guest'));
      }
    }
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nBOSS MARK TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nBOSS MARK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
