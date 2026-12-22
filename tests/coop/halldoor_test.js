'use strict';
// The guardian's hall in co-op (2026-12-11): until everyone standing stands before its door, it stays shut on every screen - the door
// (the sliding stone one; the portcullis in the other fields) as well as the unseen wall - and it opens on all of them when they do. It
// was the door that one's own coming near opened, on that player's screen, while the others were still on the road.
// And the last field of the extra: there the two walk up the road to the door themselves (2026-12-22).
//   node tests/coop/halldoor_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9705)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9705;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'D' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const ok = async (pg, expr, ms) => { try { await pg.until(expr, ms || 15000); return true; } catch (e) { return false; } };
    const go = async (n, field) => {
      for (const pg of [h, g]) await pg.eval(`G.Run.field = () => '${field}'; G.bosses.forArea = () => 'warden'; 1`);
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval(`G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await h.eval(`G.Coop.go(${n}, 'boss'); 1`);
      await ok(g, `G.game.area === ${n} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 60000);
      for (const pg of [h, g]) await pg.running(null, 120000);
      for (const pg of [h, g]) await pg.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
      await sleep(800);
    };
    // where one stands: before the door (in the gathering place), or back on the road
    const stand = (pg, where) => pg.eval(`(() => { const w = G.world, P = G.player, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + ${where === 'door' ? 6.5 : 30};
      P.pos.set(x, w.floorBelow(x, 6, z) + 0.05, z); P.vel.set(0, 0, 0); return 1; })()`);
    // the hall's state on a screen: the door (how far open), the portcullis (how high), the unseen wall, the bars solid
    const look = (pg) => J(pg, `const w = G.world, d = w.slideDoor, g = w.bossGate; return { door: d ? +d.k.toFixed(2) : null, doorSolid: d ? d.col.alive !== false : null, pc: g && g.pc ? +g.pc.position.y.toFixed(2) : null, wall: !!w._hall, open: !!w._hallOpen };`);
    const shut = (s) => (s.door === null || (s.door < 0.05 && s.doorSolid)) && (s.pc === null || s.pc < 0.3) && s.wall && !s.open;
    const opened = (s) => (s.door === null || s.door >= 0.95) && (s.pc === null || s.pc > 5.5) && !s.wall && s.open;

    let n = 3;
    for (const field of ['gate', 'castle']) {
      n += 4;
      await go(n, field);
      const has = await J(h, `return { slide: !!G.world.slideDoor, pc: !!(G.world.bossGate && G.world.bossGate.pc), stage: G.game.stage };`);
      console.log('   ', field, JSON.stringify(has));
      // one before the door, the other on the road: shut on both screens, whoever is the one before it
      for (const [first, other, who] of [[h, g, 'the host'], [g, h, 'the guest']]) {
        await stand(other, 'road'); await stand(first, 'door');
        await sleep(2500);
        const a = await look(h), b = await look(g);
        console.log('     ', who, 'before it: host', JSON.stringify(a), 'guest', JSON.stringify(b));
        check(shut(a) && shut(b), `${field}: ${who} alone before the door - shut on both screens (door, portcullis and wall)`);
      }
      // both before it: open on both, together
      await stand(h, 'door'); await stand(g, 'door');
      const both = await ok(h, 'G.world._hallOpen === true', 8000) && await ok(g, 'G.world._hallOpen === true', 4000);
      const t0 = Date.now(); await ok(h, `(() => { const w = G.world, d = w.slideDoor, g = w.bossGate; return (!d || d.k > 0.95) && (!g || !g.pc || g.pc.position.y > 5.5); })()`, 8000);
      await ok(g, `(() => { const w = G.world, d = w.slideDoor, g = w.bossGate; return (!d || d.k > 0.95) && (!g || !g.pc || g.pc.position.y > 5.5); })()`, 8000);
      const a = await look(h), b = await look(g);
      console.log('      both before it: host', JSON.stringify(a), 'guest', JSON.stringify(b), Date.now() - t0, 'ms');
      check(both && opened(a) && opened(b), `${field}: both before it - open on both screens`);
      // and it stays open for one stepping back
      await stand(g, 'road'); await sleep(1500);
      const c = await look(h), e = await look(g);
      check(opened(c) && opened(e), `${field}: open for good once it has opened (one stepping back)`);
    }

    // The last field of the extra (its ledge lies behind its sliding door, p688): the gathering place is before the door, and is come to
    // on foot, from where the area begins - it was laid at the ledge once, past the shut door, where nobody could come
    n = +(await h.eval("(() => { for (let k = 5; k < 60; k++) if (G.Run.isLast(k) && G.Run.isBoss(k)) return k; return 0; })()"));
    for (const pg of [h, g]) await pg.eval("G.BossAbyss.pick = 'warden'; 1");
    await go(n, 'castle');
    const last = await J(h, `const w = G.world; return { n: G.game.area, abyss: w.abyss, ledge: w.ledgeZ, slide: !!w.slideDoor, z: +G.player.pos.z.toFixed(1) };`);
    console.log('    the last field', JSON.stringify(last));
    check(last.abyss === 'warden' && last.ledge && last.slide, `the last field is the one with its ledge behind a sliding door (area ${n})`);
    // walked up the road with the key held, looking at the door, until it can go no further or the door opens (or half a minute): one who
    // walks on through it begins the fight, and it is shut behind them
    const walkIn = async (pg) => {
      await pg.eval(`(() => { const P = G.player, w = G.world; P.pos.set(w.spawn.x, w.spawn.y + 0.05, w.spawn.z); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; window._hold = setInterval(() => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.input.keys.KeyW = !w._hallOpen; P.yaw = 0; }, 10); return 1; })()`);
      let z0 = 1e9, z = 1e9;
      for (let i = 0; i < 60; i++) { await sleep(500); z = +(await pg.eval('G.player.pos.z')); if (i > 3 && Math.abs(z - z0) < 0.05) break; z0 = z; }
      await pg.eval('clearInterval(window._hold); G.input.keys.KeyW = false; 1');
      return +z.toFixed(1);
    };
    const zh = await walkIn(h); await sleep(1500);
    const a1 = await look(h), b1 = await look(g);
    console.log('      the host walked to z', zh, JSON.stringify(a1), 'guest', JSON.stringify(b1));
    check(zh < last.z - 40 && shut(a1) && shut(b1), 'the last field: the host alone, come on foot - shut on both screens');
    const zg = await walkIn(g);
    const bothL = await ok(h, 'G.world._hallOpen === true', 8000) && await ok(g, 'G.world._hallOpen === true', 4000);
    for (const pg of [h, g]) await ok(pg, 'G.world.slideDoor.k > 0.95', 8000);
    const a2 = await look(h), b2 = await look(g);
    console.log('      the guest walked to z', zg, 'host', JSON.stringify(a2), 'guest', JSON.stringify(b2));
    check(bothL && opened(a2) && opened(b2), 'the last field: both come on foot - open on both screens');
    const errs = h.errs.concat(g.errs);
    check(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `HALLDOOR TEST FAILED (${fails.length})` : 'HALLDOOR TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
