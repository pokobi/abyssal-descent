'use strict';
// The travelling merchant's stall after a clear (the mini shop) is one for everyone in co-op (js/coop/shop.js): the same wares on the same stands on every
// screen, one of each for everyone (bought by one, sold out for all; two at once: the host says who is first, the other pays nothing), each player's own
// prices, each player's own healing basin, the stall as it stands for one who comes back; the merchant hall stays each one's own.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8971;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(1500);
    const rich = 'G.game.run.coins = 1000000; 1';
    await h.eval(rich); await g.eval(rich);
    // (the guest haggles: its prices are its own)
    await g.eval("for (let k = 0; k < 3; k++) G.player.addBuff('e_discount'); 1");
    const calm = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
    // ---- the clear: the stall goes up on both screens, the host's
    await h.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } G.game.clearArea(); G.ui.clearScreen(); G.game.state = "playing"; 1');
    const up = 'G.game.shop && G.game.shop.mini && G.game.shop.offers.length > 0';
    await h.until(up, 10000).catch(() => {});
    await g.until(up, 10000).catch(() => {});
    await h.eval(calm); await g.eval(calm);
    const list = 'JSON.stringify(G.game.shop ? G.game.shop.offers.map((o) => [o.kind, o.obj.id, o.lv || 0, Math.round(o.slot.x * 10), Math.round(o.slot.y * 10), Math.round(o.slot.z * 10)]) : null)';
    const la = await h.eval(list), lb = await g.eval(list);
    const n = la && la !== 'null' ? JSON.parse(la).length : 0;
    check(n > 0, `the host's stall went up after the clear (${n} wares)`);
    check(la === lb, `the guest's stall has the same wares on the same stands (${la} / ${lb})`);
    // the prices: each player's own (the guest's boons take 36% off; the forge and the tome are priced by what each carries)
    const prices = 'JSON.stringify(G.game.shop ? G.game.shop.offers.map((o) => [o.kind, o.price]) : [])';
    const pa = JSON.parse(await h.eval(prices)), pb = JSON.parse(await g.eval(prices));
    const fixed = pa.map((x, i) => i).filter((i) => pa[i][0] !== 'forge' && pa[i][0] !== 'tome');
    if (fixed.length) check(fixed.every((i) => pb[i] && pb[i][1] < pa[i][1]), `the guest pays its own, lower prices (${fixed.map((i) => pa[i][1] + '→' + (pb[i] || [])[1]).join(', ')})`);
    else console.log('note: only a forge / tome on the stall this time: the price check is left out');

    // helpers: buy as the interact key does (the hook first, then the game's own purchase), and answer a choice it opens with its first option
    const tap = (i) => `(() => { const GM = G.game, o = GM.shop.offers[${i}]; G.ui.clearScreen(); GM.state = 'playing'; if (!(GM.offerGate && GM.offerGate(o))) GM.buyOffer(o); return 1; })()`;
    const pick = "(() => { if (G.game.state !== 'modal') return 0; for (const el of document.querySelectorAll('.choice')) { el.click(); if (G.game.state !== 'modal') return 1; } return 2; })()";
    const settle = async (pg) => { await sleep(700); await pg.eval(pick); await sleep(300); await pg.eval(calm); };
    // (stand a step from a thing, look at it, press the interact key once)
    const press = (posExpr, floorExpr) => `(() => { const GM = G.game, P = G.player, t = ${posExpr}, f = ${floorExpr}; const k = (window.__pk = (window.__pk || 0) + 1) % 4, dir = [[0, 1.7], [1.7, 0], [0, -1.7], [-1.7, 0]][k];
      G.ui.clearScreen(); GM.state = 'playing'; P.pos.set(t.x + dir[0], f + 0.01, t.z + dir[1]); P.vel.set(0, 0, 0); P.grounded = true; P.crouching = false;
      const d = t.clone().sub(P.pos.clone().setY(P.pos.y + 1.62)); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      setTimeout(() => { G.input.pressed[G.BIND.interact[0]] = true; }, 120); return 1; })()`;
    const sold = (i) => `!!(G.game.shop && G.game.shop.offers[${i}] && G.game.shop.offers[${i}].sold)`;
    const coins = 'G.game.run.coins';

    // ---- the guest buys one (with the interact key): sold out for the host too
    if (n >= 1) {
      const c0 = await g.eval(coins);
      for (let k = 0; k < 6 && !(await g.eval(sold(0))); k++) { await g.eval(press('G.game.shop.offers[0].pos', 'G.game.shop.offers[0].slot.y - 1.15')); await settle(g); }
      const c1 = await g.eval(coins);
      check(await g.eval(sold(0)) && c1 < c0, `the guest bought ware 1 with the interact key (${c0} → ${c1})`);
      await h.until(sold(0), 4000).catch(() => {});
      check(await h.eval(sold(0)), 'and it is sold out on the host\'s screen');
      check(await h.eval('!G.game.shop.offers[0].mesh.visible'), 'its stand is gone there');
    }
    // ---- the host buys one: sold out for the guest
    if (n >= 2) {
      const c0 = await h.eval(coins);
      await h.eval(tap(1)); await settle(h);
      const c1 = await h.eval(coins);
      check(await h.eval(sold(1)) && c1 < c0, `the host bought ware 2 (${c0} → ${c1})`);
      await g.until(sold(1), 4000).catch(() => {});
      check(await g.eval(sold(1)) && await g.eval('!G.game.shop.offers[1].mesh.visible'), 'and it is sold out on the guest\'s screen');
    }
    // ---- both at once: one has it, the other pays nothing
    if (n >= 3) {
      await h.eval(rich); await g.eval(rich);
      await Promise.all([h.eval(tap(2)), g.eval(tap(2))]);
      await Promise.all([settle(h), settle(g)]);
      await sleep(800);
      await Promise.all([settle(h), settle(g)]);
      const ch0 = await h.eval(coins), cg0 = await g.eval(coins);
      check(await h.eval(sold(2)) && await g.eval(sold(2)), 'the ware both went for is sold out on both screens');
      check((ch0 < 1000000) !== (cg0 < 1000000), `only one of the two paid for it (host ${1000000 - ch0}, guest ${1000000 - cg0})`);
    } else console.log(`note: ${n} wares on the stall: the two-at-once part is left out`);

    // ---- the healing basin: once each
    const hurt = 'G.player.hp = Math.round(G.player.stats.maxHp * 0.4); 1';
    await h.eval(hurt); await g.eval(hurt);
    for (let k = 0; k < 6 && !(await h.eval('G.game.shop.healUsed')); k++) { await h.eval(press('G.game.shop.healPos', 'G.game.shop.healPos.y - 1.0')); await sleep(700); }
    check(await h.eval('G.game.shop.healUsed') && await h.eval('G.player.hp > G.player.stats.maxHp * 0.6'), 'the host used the healing basin');
    await sleep(600);
    check(!(await g.eval('G.game.shop.healUsed')), 'the guest can still use its own');
    for (let k = 0; k < 6 && !(await g.eval('G.game.shop.healUsed')); k++) { await g.eval(press('G.game.shop.healPos', 'G.game.shop.healPos.y - 1.0')); await sleep(700); }
    check(await g.eval('G.game.shop.healUsed') && await g.eval('G.player.hp > G.player.stats.maxHp * 0.6'), 'and did');

    // ---- one who comes back is given the stall as it stands
    const soldList = 'JSON.stringify(G.game.shop && G.game.shop.mini ? G.game.shop.offers.map((o) => (o.sold ? 1 : 0)) : null)';
    const sh = await h.eval(soldList);
    await g.close();
    await sleep(9500);
    g = await ch.page(url('Guest'));
    await g.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 90000);
    await g.eval(off);
    await g.until(up, 15000).catch(() => {});
    check(await g.eval(list) === la, 'the returning guest sees the same stall');
    check(await g.eval(soldList) === sh, `with what is sold out already (${sh} / ${await g.eval(soldList)})`);

    // ---- the merchant hall: each one's own
    await h.eval('G.ui.clearScreen(); G.game.enterArea(G.game.area + 1, "shop"); 1');
    const hall = 'G.game.stage === "shop" && G.game.shop && !G.game.shop.mini && G.game.shop.offers.length > 0 && !G.game.transitioning && !G.game._warming';
    await h.until(hall, 60000); await g.until(hall, 60000);
    await h.eval(calm); await g.eval(calm); await h.eval(rich);
    await sleep(500);
    await h.eval(tap(0)); await settle(h);
    check(await h.eval(sold(0)), 'the host bought a ware in the merchant hall');
    await sleep(1200);
    check(await g.eval('G.game.shop.offers.every((o) => !o.sold)'), 'nothing is sold out in the guest\'s hall');
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMINISHOP TEST FAILED (${fails.length})` : '\nMINISHOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
