'use strict';
// A guardian's swings and rushes go through everyone in their way (js/bosses.js Boss.each, js/coop/host.js), two pages: the host and a guest.
// Sound off.
//  1. both on one spot, some of the fields' guardians let go at them: every blow of the body on the one is on the other as well, whichever
//     of the two it goes for, and none lands twice on the same one;
//  2. the one it goes for on the spot and the other at the far end: the other is not touched by it, the host far off and the guest far off;
//  3. the same of a strong foe of the elite hunt, on the floor it stands on;
//  4. a guest's guard holds against a blow meant for the host: it is the guest's own page that takes it (what is shut out there takes no health);
//  5. no errors on either page.
//   COOP_PORT=9987 node tests/coop/boss_through_test.js      (ROOT=<another copy of the game>; ONLY=gate,mine: some of them; SECS=n: a look)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9987, N = 5, E = 16, SECS = +process.env.SECS || 25;
const FIELDS = ['gate', 'castle', 'mine', 'dusk', 'frozen', 'hamlet', 'battlefield'];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], only = (process.env.ONLY || '').split(',').filter(Boolean), want = (f) => !only.length || only.includes(f);
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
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
    // every blow of the guardian's body the host deals out: [whom, when (the game's own time)]. Its own only: the soldiers the castle's calls in
    // strike as well, each at the one it goes for
    await h.eval(`(() => { window.__blows = []; const C = G.combat, K = G.Coop, d = C.damagePlayer, n = K.net, s = n.send;
      C.damagePlayer = function (a, i) { const b = G.bosses.active, by = window.__by; window.__by = !!(b && i && i.src === 'melee' && b.parts.includes(i.attacker)); try { if (!K.swap && __by) __blows.push([0, +G.game.time.toFixed(3)]); return d.apply(this, arguments); } finally { window.__by = by; } };
      n.send = function (to, m) { if (m && m.t === 'dmg' && window.__by) __blows.push([to, +G.game.time.toFixed(3)]); return s.apply(this, arguments); }; return 1; })()`);
    // let go for a while: it rests little, is never down, and goes for the one asked for (the other unseen)
    const loose = async (secs, aim, near) => {
      await h.eval(`(() => { const b = G.bosses.active; __blows.length = 0; clearInterval(window.__go); window.__aim = ${JSON.stringify(aim || '')}; window.__near = ${!!near}; b.graceT = 0; b.state = 'fight'; delete b.update;
        window.__go = setInterval(() => { b.hp = b.maxHp; if (b.cd > 0.3) b.cd = 0.3; if (__near && !b.act && b.state === 'fight') { const to = __aim === 'guest' ? G.Coop.players.get(1).to : G.player.pos, c = G.world.arenaCenter, x = c.x - to.x, z = c.z - to.z, l = Math.hypot(x, z) || 1; if (Math.hypot(b.pos.x - to.x, b.pos.z - to.z) > 7.5) { b.pos.x = to.x + x / l * 6; b.pos.z = to.z + z / l * 6; } } G.player.smokeT = __aim === 'guest' ? 1 : 0; }, 15); return 1; })()`);
      await sleep(secs * 1000);
      await h.eval('clearInterval(__go); G.player.smokeT = 0; G.bosses.active.update = () => {}; 1'); await sleep(300);
      return JSON.parse(await h.eval('JSON.stringify(__blows)'));
    };
    // (some moves take the ground, not the body: let go again until it has struck a few times, stood near them between its moves - the mine's keeps
    // off, and spits)
    const enough = async (aim) => { let L = []; for (let i = 0; i < 4 && L.length < 6; i++) L = L.concat(await loose(SECS, aim, i > 0)); return L; };
    const of = (L, id) => L.filter((x) => x[0] === id).map((x) => x[1]);
    // (a blow on the one with none on the other within a step or two of it: where each page has the other a little later)
    const lone = (A, B) => A.filter((t) => !B.some((u) => Math.abs(u - t) < 0.12)).length;
    const twice = (A) => A.filter((t, i) => i && t - A[i - 1] < 0.1).length;
    const together = (name, L) => {
      const a = of(L, 0), c = of(L, 1), odd = lone(a, c) + lone(c, a);
      check(a.length + c.length >= 4, `${name}: it strikes (the host ${a.length} times, the guest ${c.length})`);
      check(odd <= Math.max(1, (a.length + c.length) * 0.08), `${name}: a blow on the one is a blow on the other beside them (${odd} alone of ${a.length + c.length})`);
      check(!twice(a) && !twice(c), `${name}: none lands twice on the same one (${twice(a)}, ${twice(c)})`);
    };

    // ================= 1, 2: the fields' guardians =================
    for (const pg of [h, g]) await pg.eval(`G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'boss'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()`);
    await h.until('G.world._hallOpen === true', 15000).catch(() => {});
    const spot = async (pg, dz) => { await pg.eval(`(() => { const w = G.world, x = w.arenaCenter.x, z = ${dz === undefined ? 'w.arenaCenter.z + 4' : dz}; __at = [x, Math.max(0, w.floorBelow(x, 6, z)) + 0.05, z]; return 1; })()`); };
    for (const pg of [h, g]) await spot(pg);
    await h.until('G.bosses.active && G.game.bossEngaged', 40000); await g.until('G.bosses.active && G.game.bossEngaged', 20000);
    const put = async (field) => {
      await g.eval('G.bosses.clear(); 1');
      const id = await h.eval(`(() => { const BS = G.bosses; BS.clear(); G.enemies.clear(); const id = G.Run.fixedBoss('${field}'), b = BS.start(id, ${N}, G.world); b.update = () => {}; b.pos.set(G.world.arenaCenter.x, b.pos.y, G.world.arenaCenter.z - 3); return id; })()`);
      await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}'`, 20000); await sleep(500);
    };
    for (const f of FIELDS) {
      if (!want(f)) continue;
      await put(f); for (const pg of [h, g]) await spot(pg); await sleep(500);
      together(f, await enough());
      if (f !== 'gate' && f !== 'mine') continue;
      // (at the guest: the host is looked at as its turn ends)
      together(f + ', at the guest', await enough('guest'));
      for (const [far, near, id] of [[g, h, 1], [h, g, 0]]) {
        await spot(far, '3'); await spot(near, 'w.arenaD - 6'); await h.eval('(() => { const b = G.bosses.active; b.pos.z = G.world.arenaD - 10; return 1; })()'); await sleep(500);
        let L = []; for (let i = 0; i < 4 && of(L, 1 - id).length < 2; i++) L = L.concat(await loose(10, id ? '' : 'guest', i > 0));
        const a = of(L, 1 - id), c = of(L, id);
        check(a.length >= 1 && c.length <= a.length * 0.34, `${f}: the ${id ? 'guest' : 'host'} at the far end of the hall (${c.length} blows, the one it goes for ${a.length})`);
      }
    }

    // ================= 4: taken on the guest's own page =================
    if (want('gate')) {
      await put('gate'); for (const pg of [h, g]) await spot(pg); await sleep(500);
      await g.eval('window.__raw = 1; G.game.dev = null; window.__took = 0; { const d = G.combat.damagePlayer; G.combat.damagePlayer = function () { const p0 = G.player.hp, r = d.apply(this, arguments); __took += Math.max(0, p0 - G.player.hp); G.player.hp = G.player.stats.maxHp; return r; }; } window.__inv = setInterval(() => { G.player.invulnT = 0.5; }, 10); 1');
      const L = await loose(12); const shut = await g.eval('__took');
      await g.eval('clearInterval(__inv); G.player.invulnT = 0; 1'); await sleep(600);
      const L2 = await loose(12), open = await g.eval('__took');
      check(of(L, 1).length >= 1 && shut === 0 && of(L2, 1).length >= 1 && open > 0, `what the guest's page shuts out takes no health (${of(L, 1).length} blows sent, ${shut} taken; then ${of(L2, 1).length} sent, ${Math.round(open)} taken)`);
      await g.eval('window.__raw = 0; G.game.dev = { god: true, speed: 1 }; 1');
    }

    // ================= 3: a strong foe =================
    if (want('hunt')) {
      for (const pg of [h, g]) await pg.eval('__at = null; G.bosses.clear(); 1');
      await h.eval(`G.game.area = ${E} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
      await h.eval(`G.Coop.go(${E}, 'elite'); 1`);
      await g.until(`G.game.area === ${E} && G.game.stage === 'elite' && G.Coop.fpOk !== undefined`, 90000);
      for (const pg of [h, g]) await pg.running(null, 120000);
      await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 1', 30000);
      const S = await J(h, `const w = G.world, l = G.Hunt.plan.list.map((e) => e.s).sort((p, q) => q.r - p.r)[0]; return { x: l.x, z: l.z, y: w.floorBelow(l.x, 3, l.z) };`);
      for (const id of ['minotaur', 'hollowknight']) {
        await g.eval('G.bosses.clear(); 1');
        await h.eval(`(() => { const BS = G.bosses; BS.clear(); const b = BS.start('${id}', ${E}, G.world); b.pos.set(${S.x}, ${S.y}, ${S.z}); b.root.position.copy(b.pos); b.hu.awake = true; b.update = () => {}; return 1; })()`);
        await g.until(`!!G.bosses.active && G.bosses.active.def.id === '${id}'`, 20000);
        for (const pg of [h, g]) await pg.eval(`__at = [${S.x + 3}, ${S.y + 0.05}, ${S.z}]; 1`); await sleep(500);
        together(`${id}, a strong foe on a floor at ${S.y.toFixed(1)}`, await enough());
        together(`${id}, at the guest`, await enough('guest'));
      }
    }
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nBOSS THROUGH TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nBOSS THROUGH TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
