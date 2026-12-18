'use strict';
// The road shop's three stands on a guardian's road in co-op (areas.js AR.spawnRoadShop, js/coop/shop.js, 2026-12-11): the host's
// wares on every screen, on the same stands; each player's own prices (GM.price(its price x 1.15) by that player's boons); one of each
// for everyone - bought by one, gone from every screen; two at once: one has it, the other pays nothing; a guest on the road before the
// host's wares come is given them when they do; one who comes back is given the stands as they stand, sold out included.
//   node tests/coop/roadshop_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9762)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9762;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'R' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const mute = 'G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); 1';
    for (const pg of [h, g]) await pg.eval(mute);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    const ok = async (pg, expr, ms) => { try { await pg.until(expr, ms || 15000); return true; } catch (e) { return false; } };
    const calm = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
    // (the host's stall messages held back for a while: as if the host had not come onto the road yet)
    await h.eval("(() => { const K = G.Coop, s0 = K.send; K.send = function (m) { if (window.__holdMsh && m && m.t === 'msh') return; return s0.apply(this, arguments); }; return 1; })()");
    const go = async (n, field) => {
      for (const pg of [h, g]) await pg.eval(`G.Run.field = () => '${field}'; G.bosses.forArea = () => 'warden'; 1`);
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval(`G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await h.eval(`G.Coop.go(${n}, 'boss'); 1`);
      await ok(g, `G.game.area === ${n} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 60000);
      for (const pg of [h, g]) await pg.running(null, 120000);
      for (const pg of [h, g]) await pg.eval(calm);
      await sleep(800);
    };
    const up = 'G.game.shop && G.game.shop.road && G.game.shop.offers.length === 3';
    const list = 'JSON.stringify(G.game.shop && G.game.shop.road ? G.game.shop.offers.map((o) => [o.kind, o.obj.id, Math.round(o.slot.x * 10), Math.round(o.slot.y * 10), Math.round(o.slot.z * 10)]) : null)';
    const soldList = 'JSON.stringify(G.game.shop && G.game.shop.road ? G.game.shop.offers.map((o) => (o.sold ? 1 : 0)) : null)';
    const sold = (i) => `!!(G.game.shop && G.game.shop.offers[${i}] && G.game.shop.offers[${i}].sold)`;
    const gone = (i) => `!!(G.game.shop && G.game.shop.offers[${i}] && G.game.shop.offers[${i}].mesh && !G.game.shop.offers[${i}].mesh.visible)`;
    // buy as the interact key does: the hook first, then the game's own purchase
    const tap = (i) => `(() => { const GM = G.game, o = GM.shop.offers[${i}]; G.ui.clearScreen(); GM.state = 'playing'; if (!(GM.offerGate && GM.offerGate(o))) GM.buyOffer(o); return 1; })()`;
    // (stand a step from a stand where there is room, look at its ware, press the interact key once)
    const press = (i) => `(() => { const GM = G.game, P = G.player, w = G.world, o = GM.shop.offers[${i}], s = o.slot, f = s.y - 1.15;
      for (const [a, b] of [[0, 1.7], [1.7, 0], [-1.7, 0], [0, -1.7]]) { const x = s.x + a, z = s.z + b; if (!w.boxFree(x - 0.35, f + 0.1, z - 0.35, x + 0.35, f + 1.8, z + 0.35)) continue;
        G.ui.clearScreen(); GM.state = 'playing'; P.pos.set(x, f + 0.01, z); P.vel.set(0, 0, 0); P.grounded = true; P.crouching = false;
        const d = o.pos.clone().sub(P.pos.clone().setY(P.pos.y + 1.62)); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
        setTimeout(() => { G.input.pressed[G.BIND.interact[0]] = true; }, 120); return 1; }
      return 0; })()`;
    // what each pays, counted apart from what comes in meanwhile (every fall of the coins added up)
    const track = "(() => { const run = G.game.run; let v = run.coins; window.__spent = 0; Object.defineProperty(run, 'coins', { configurable: true, enumerable: true, get: () => v, set: (x) => { if (x < v) window.__spent += v - x; v = x; } }); return 1; })()";
    const rich = 'G.game.run.coins = 1000000; 1';

    // ---- a guest on the road before the host's wares come: its stands built with the road itself (coop/shop.js), the host's wares on them
    await h.eval('window.__holdMsh = true; 1');
    await go(7, 'gate');
    await sleep(1500);
    check(await h.eval(up), 'the host set out the road\'s three stands on entering it');
    { const a0 = await h.eval(list), b0 = await g.eval(list); check(await g.eval(up) && a0 === b0 && a0 !== 'null', `the guest, the host's wares held back: its own stands carry the host's wares on the host's stands (${a0} / ${b0})`); }
    await h.eval('window.__holdMsh = false; G.Areas.roadSync(); 1'); // (roadSync on the host's screen sends the stall as it stands: coop/shop.js)
    check(await ok(g, up, 8000), 'the host\'s wares came: the guest\'s stands are up');
    const la = await h.eval(list), lb = await g.eval(list);
    check(la === lb && la !== 'null', `the same wares on the same stands on both screens (${la} / ${lb})`);

    // ---- each one's own prices
    await h.eval(rich); await g.eval(rich);
    await g.eval("for (let k = 0; k < 3; k++) G.player.addBuff('e_discount'); 1");
    await h.eval(track); await g.eval(track);
    // (the guest's boons came after the stall: its prices are worked out again as they are when its stall is built)
    const own = (pg) => pg.eval(`JSON.stringify(G.game.shop.offers.map((o) => [o.price, o.kind === 'revive' ? Math.round(G.game.revivePrice() * 1.15 / 10) * 10 : G.game.price(o.obj.price * 1.15)]))`).then(JSON.parse);
    const ph = await own(h);
    check(ph.every(([a, b]) => a === b), `the host's prices are its own GM.price(x 1.15) (${JSON.stringify(ph)})`);
    // the guest's stall built again by its boons as they are now (the stall as the host has it, asked for again)
    await g.eval("(() => { const GM = G.game; for (const o of GM.shop.offers) if (o.mesh) G.world.group.remove(o.mesh); GM.shop = null; G.Areas.spawnRoadShop(); return 1; })()");
    await ok(g, up, 8000);
    const pg2 = await own(g);
    check(pg2.every(([a, b]) => a === b) && pg2.some(([a], i) => a < ph[i][0]), `the guest pays its own, lower prices (${pg2.map(([a], i) => ph[i][0] + '→' + a).join(', ')})`);
    check(await g.eval(list) === la, 'asked for again (mshq): the same wares');

    // ---- the guest buys one with the interact key: gone from the host's screen too
    {
      const s0 = await g.eval('window.__spent');
      for (let k = 0; k < 6 && !(await g.eval(sold(0))); k++) { await g.eval(press(0)); await sleep(900); await g.eval(calm); }
      const paid = (await g.eval('window.__spent')) - s0, pr = await g.eval('G.game.shop.offers[0].price');
      check(await g.eval(sold(0)) && paid === pr && paid > 0, `the guest bought ware 1 with the interact key (paid ${paid}, its price ${pr})`);
      check(await ok(h, sold(0), 4000) && await h.eval(gone(0)), 'and it is gone from the host\'s screen, its stand empty');
    }
    // ---- the host buys one: gone from the guest's
    {
      const s0 = await h.eval('window.__spent');
      await h.eval(tap(1)); await sleep(700); await h.eval(calm);
      const paid = (await h.eval('window.__spent')) - s0, pr = await h.eval('G.game.shop.offers[1].price');
      check(await h.eval(sold(1)) && paid === pr, `the host bought ware 2 (paid ${paid}, its price ${pr})`);
      check(await ok(g, sold(1), 4000) && await g.eval(gone(1)), 'and it is gone from the guest\'s screen');
    }
    // ---- both at once: one has it, the other pays nothing
    {
      const hs0 = await h.eval('window.__spent'), gs0 = await g.eval('window.__spent');
      await Promise.all([h.eval(tap(2)), g.eval(tap(2))]);
      await sleep(1500);
      await h.eval(calm); await g.eval(calm);
      const hp = (await h.eval('window.__spent')) - hs0, gp = (await g.eval('window.__spent')) - gs0;
      check(await ok(h, sold(2), 4000) && await ok(g, sold(2), 4000), 'the ware both went for is sold out on both screens');
      check((hp > 0) !== (gp > 0), `only one of the two paid for it (host ${hp}, guest ${gp})`);
    }

    // ---- one who comes back is given the stands as they stand
    const sh = await h.eval(soldList);
    await g.close();
    await sleep(9500);
    // (the page opened again is set up as the first was: the field and the guardian the test chose - its world is then the host's)
    g = await ch.page(url('Guest'), "window.addEventListener('DOMContentLoaded', () => { G.Run.field = () => 'gate'; G.bosses.forArea = () => 'warden'; });");
    await g.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 120000);
    await g.eval(mute);
    await g.until(up, 20000).catch(() => {});
    check(await g.eval('G.Coop.fpOk') === true, 'the returning guest built the host\'s world');
    check(await g.eval(list) === la, 'the returning guest sees the same three wares on the same stands');
    check(await g.eval(soldList) === sh, `with what is sold out already (${sh} / ${await g.eval(soldList)})`);

    const errs = h.errs.concat(g.errs);
    check(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nROADSHOP COOP TEST FAILED (${fails.length})` : '\nROADSHOP COOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
