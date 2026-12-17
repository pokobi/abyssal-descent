'use strict';
// The road shop on a guardian's road (areas.js AR.spawnRoadShop, 2026-12-11): set out on three stands as the mini shop's
// are, there from the moment the road is entered - two of the three wares that guard you (no two alike) and a throwable that is not
// legendary (or a soul lantern in its place), each at GM.price(its price x 1.15); bought at the stand (gone from it, in the bag),
// not without the coins; the same seed and area, the same wares; what is sold out kept by a save midway (GM.run.road) and by the road
// entered again; a save of the old menu's (GM.run.road = { a, n }) loads without a fault, the stands full; no stone machine, no menu.
// The guardian beaten, the next area has nothing of the road's stands, and the stall after a clear there is its own.
//   node tests/roadshop_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9760)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9760;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.eval("window.__errs = []; window.addEventListener('error', (e) => __errs.push(String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno)); 1");
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(800);
    await p.eval(`window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; G.enemies.clear && G.enemies.clear(); return 1; };
      window.key = (code, down) => { const I = G.input; if (down) { I.keys[code] = true; I.pressed[code] = true; } else { I.keys[code] = false; I.released[code] = true; } };
      window.road = async (n, field) => { const GM = G.game; G.Run.field = () => field; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 };
        GM.enterArea(n, 'boss'); for (let i = 0; i < 400 && (GM.transitioning || GM._warming || !G.world || !G.world.isBoss || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 50)); play(); return !!(G.world && G.world.isBoss); };
      // (a step off a stand on the side where there is room to stand, looking at its ware)
      window.faceStand = (i) => { const GM = G.game, P = G.player, w = G.world, o = GM.shop.offers[i], s = o.slot, f = s.y - 1.15;
        for (const [a, b] of [[0, 1.7], [1.7, 0], [-1.7, 0], [0, -1.7]]) { const x = s.x + a, z = s.z + b; if (!w.boxFree(x - 0.35, f + 0.1, z - 0.35, x + 0.35, f + 1.8, z + 0.35)) continue;
          P.pos.set(x, f + 0.01, z); P.vel.set(0, 0, 0); P.grounded = true; P.crouching = false; const d = o.pos.clone().sub(P.pos.clone().setY(P.pos.y + 1.62)); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); return 1; }
        return 0; };
      window.stock = () => { const S = G.game.shop; return S ? S.offers.map((o) => [o.kind, o.obj.id, o.sold ? 1 : 0]) : null; };
      play(); 1`);
    const tap = async (code) => { await p.eval(`key('${code}', true); 1`); await p.frames(2); await p.eval(`key('${code}', false); 1`); await p.frames(2); };

    for (const [n, field] of [[8, 'grave'], [11, 'sanctum'], [14, 'halls']]) {
      // ---- the road entered: three stands in a row across the way (no stone machine), set out at once
      check(await p.eval(`road(${n}, '${field}')`), `${field}: a guardian's road entered (area ${n})`);
      let r = await J(`const GM = G.game, S = GM.shop, w = G.world;
        if (!S) return { none: 1 };
        const guard = G.ITEMS.filter((x) => x.sub === 'guard').map((x) => x.id);
        return { road: !!S.road, mini: !!S.mini, n: S.offers.length, slots: w.miniSlots.length,
          on: S.offers.every((o, i) => o.slot === w.miniSlots[i] && o.mesh && o.mesh.parent && o.mesh.visible),
          stands: w.miniSlots.map((s) => w.colliders.filter((c) => c.alive !== false && Math.abs((c.x0 + c.x1) / 2 - s.x) < 0.01 && Math.abs((c.z0 + c.z1) / 2 - s.z) < 0.01 && Math.abs(c.y1 - c.y0 - 1.15) < 0.01).length),
          kinds: S.offers.map((o) => o.kind), ids: S.offers.map((o) => o.obj.id),
          g01: S.offers.slice(0, 2).every((o) => o.kind === 'item' && guard.includes(o.obj.id)) && S.offers[0].obj.id !== S.offers[1].obj.id,
          third: S.offers[2].kind === 'revive' ? 'revive' : S.offers[2].obj.cat === 'grenade' && S.offers[2].obj.rarity !== 'legendary' ? 'grenade' : 'bad:' + S.offers[2].obj.id,
          prices: S.offers.map((o) => [o.price, o.kind === 'revive' ? Math.round(GM.revivePrice() * 1.15 / 10) * 10 : GM.price(o.obj.price * 1.15)]),
          menu: w.interactables.some((i) => i.type === 'npc' && i.ev && i.ev.id === 'roadshop'),
          spread: Math.min(...w.miniSlots.map((a, i) => Math.min(...w.miniSlots.filter((b, j) => j !== i).map((b) => Math.hypot(a.x - b.x, a.z - b.z))))),
          basin: w.basin ? Math.min(...w.miniSlots.map((s) => Math.hypot(s.x - w.basin.pos.x, s.z - w.basin.pos.z))) : -1,
          machine: !!w.stoneVendor, row: Math.max(...w.miniSlots.map((s) => Math.abs(s.x - w.miniSlots[0].x))), along: Math.abs(w.miniSlots[2].z - w.miniSlots[0].z), face: w.miniSlots.every((s) => s.face === 'px'), edge: Math.min(...w.miniSlots.map((s) => w.W / 2 - s.x)),
          door: Math.min(...w.miniSlots.map((s) => s.z - w.bossGate.z1)),
          fl: w.miniSlots.map((s) => +w.floorBelow(s.x, s.y + 0.5, s.z).toFixed(2)) };`);
      check(!r.none && r.road && r.mini && r.n === 3 && r.slots === 3 && r.on, `${field}: the road's stall is up at once - 3 wares on the road's 3 stands, drawn (${JSON.stringify(r.kinds)})`);
      check(r.stands && r.stands.every((k) => k === 1), `${field}: each stand has its body (${JSON.stringify(r.stands)})`);
      check(r.g01, `${field}: two of the wares that guard you, not alike (${r.ids.slice(0, 2).join(', ')})`);
      check(r.third === 'grenade' || r.third === 'revive', `${field}: the third a throwable not legendary, or a soul lantern (${r.ids[2]}: ${r.third})`);
      check(r.prices.every(([a, b]) => a === b && a > 0), `${field}: each at GM.price(its price x 1.15) (${JSON.stringify(r.prices)})`);
      check(!r.menu && !r.machine, `${field}: no stone machine, no menu`);
      check(r.row < 0.05 && r.along > 3.5 && r.face && r.edge > 3, `${field}: the stands in a row along the road's left side, bought from the road (x spread ${r.row.toFixed(2)}, z span ${r.along.toFixed(1)}, ${r.edge.toFixed(1)} m left of the middle)`);
      check(r.spread >= 1.9 && r.basin > 1.6 && r.door > 6, `${field}: the stands apart (${r.spread.toFixed(1)} m), clear of the basin (${r.basin.toFixed(1)}), the door (${r.door.toFixed(1)})`);
      check(r.fl.every((y) => Math.abs(y - 1.15) < 0.05 || Math.abs(y) < 0.05), `${field}: on the floor (${r.fl.join(' ')})`);

      // ---- the same seed and area: the same wares (worked out again, and the road entered again)
      const ids0 = JSON.stringify(r.ids);
      r = await J(`return G.Areas.roadStock().map((o) => o.obj.id);`);
      check(JSON.stringify(r) === ids0, `${field}: the same seed and area give the same wares (${JSON.stringify(r)})`);
      check(await p.eval(`road(${n}, '${field}')`), `${field}: the same road entered again`);
      r = await J(`return stock().map((x) => x[1]);`);
      check(JSON.stringify(r) === ids0, `${field}: entered again, the same wares on the stands`);
    }

    // ---- buying (on the stone hall's road, area 14): at the stand, with the interact key
    await p.eval("play(); G.game.run.coins = 100000; 1");
    let r = await J(`const P = G.player, S = G.game.shop, o = S.offers[0]; return { id: o.obj.id, have: o.obj.cat === 'grenade' ? (P.grenades[o.obj.id] || 0) : P.itemCount(o.obj.id), price: o.price, room: P.canAddItem(o.obj.id), faced: faceStand(0) };`);
    check(r.faced === 1 && r.room, `a place to stand by the first stand, and room in the bag (${r.id})`);
    await p.until(`!G.ui.el.interact.classList.contains('hidden') && G.ui.el.interact.textContent.includes(G.game.shop.offers[0].obj.name)`, 8000).catch(() => {});
    const pn = await J(`const e = G.ui.el.interact, o = G.game.shop.offers[0]; return { on: !e.classList.contains('hidden'), text: e.textContent.replace(/\\s+/g, ' '), name: o.obj.name, price: G.U.fmt(o.price) };`);
    check(pn.on && pn.text.includes(pn.name) && pn.text.includes(pn.price), `looked at: the ware's card with its price ${pn.price} (${pn.text.slice(0, 120)})`);
    const c0 = await p.eval('G.game.run.coins');
    await tap('KeyE');
    await p.frames(4);
    let r2 = await J(`const P = G.player, o = G.game.shop.offers[0]; return { sold: o.sold, shown: o.mesh.visible, have: o.obj.cat === 'grenade' ? (P.grenades[o.obj.id] || 0) : P.itemCount(o.obj.id), coins: G.game.run.coins };`);
    check(r2.sold && !r2.shown, 'bought with the interact key: sold, its stand empty');
    check(r2.have === r.have + 1 && c0 - r2.coins === r.price, `in the bag (${r.have} -> ${r2.have}), its price paid (${c0 - r2.coins} / ${r.price})`);

    // ---- not without the coins
    r = await J(`const GM = G.game, o = GM.shop.offers[1]; GM.run.coins = o.price - 1; G.ui.clearScreen(); GM.state = 'playing'; GM.buyOffer(o); return { sold: o.sold, coins: GM.run.coins, price: o.price, shown: o.mesh.visible };`);
    check(!r.sold && r.shown && r.coins === r.price - 1, `not bought without the coins (${r.coins} for ${r.price}): nothing paid, still on its stand`);
    r = await J(`const GM = G.game, o = GM.shop.offers[1]; GM.run.coins = 100000; G.ui.clearScreen(); GM.state = 'playing'; GM.buyOffer(o); G.ui.clearScreen(); GM.state = 'playing'; return { sold: o.sold };`);
    check(r.sold, 'with the coins, the second bought too');

    // ---- kept: a save midway put back (the road set out anew before the run is), and the road entered again
    r = await J(`const GM = G.game; const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); window.__mid = S; return { road: S.run.road || null };`);
    check(r.road && r.road.a === 14 && JSON.stringify(r.road.s) === '[1,1,0]', `the save midway keeps what is sold out with the run (${JSON.stringify(r.road)})`);
    check(await p.eval("(async () => { G.game.run.road = null; return road(14, 'halls'); })()"), 'the road entered again with nothing kept (a page loaded again: the run before the save is put back)');
    r = await J(`return stock();`);
    check(r.every((x) => !x[2]), `set out full first (${JSON.stringify(r)})`);
    r = await J(`G.MidSave.apply(window.__mid); return stock().map((x) => x[2]).concat(G.game.shop.offers.map((o) => (o.mesh.visible ? 1 : 0)));`);
    check(JSON.stringify(r) === '[1,1,0,0,0,1]', `the save put back: the two sold out, their stands empty (${JSON.stringify(r)})`);
    check(await p.eval("road(14, 'halls')"), 'the road entered again (the run as it is)');
    r = await J(`return stock().map((x) => x[2]);`);
    check(JSON.stringify(r) === '[1,1,0]', `entered again: still sold out (${JSON.stringify(r)})`);

    // ---- a save of the old menu's: { a, n } - loads without a fault, the stands set out full
    r = await J(`const GM = G.game; GM.run.road = { a: 14, n: [1, 2, 0, 1, 1, 0] }; const S = JSON.parse(JSON.stringify(window.__mid)); S.run.road = { a: 14, n: [0, 0, 0, 0, 1, 1] }; window.__old = S; return 1;`);
    check(await p.eval("road(14, 'halls')"), 'the road entered with an old save\'s GM.run.road');
    r = await J(`const a = stock(); G.MidSave.apply(window.__old); const b = stock(); return { a, b, n: G.game.shop.offers.length };`);
    check(r.n === 3 && r.a.every((x) => !x[2]) && r.b.every((x) => !x[2]), `the old shape is not read: 3 stands, full (${JSON.stringify(r.b)})`);
    r = await J(`const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); return S.run.road;`);
    check(r && Array.isArray(r.s) && !r.n, `and written in the new shape from then on (${JSON.stringify(r)})`);

    // ---- the guardian beaten: no new stall on the road; the next area has nothing of the road's, its stall after a clear its own
    r = await J(`const GM = G.game, S = GM.shop; window.__roadShop = S; window.__roadMeshes = S.offers.map((o) => o.mesh); GM.bossEngaged = true; GM.clearArea({ boss: true, noPay: true }); return 1;`);
    await sleep(1500);
    r = await J(`return { same: G.game.shop === window.__roadShop, road: !!(G.game.shop && G.game.shop.road) };`);
    check(r.same && r.road, 'the guardian beaten: the road keeps its own stands, no stall after the clear there');
    await p.eval("(() => { const GM = G.game; G.Run.field = () => 'grave'; GM.area = 14; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(15, 'combat'); return 1; })()");
    await p.until("G.world && !G.world.isBoss && !G.game.transitioning && !G.game._warming && G.game.state === 'playing'", 30000).catch(() => {});
    r = await J(`const w = G.world, M = window.__roadMeshes; let inWorld = 0; for (const m of M) { let q = m; while (q && q !== w.group) q = q.parent; if (q === w.group) inWorld++; } return { shop: G.game.shop ? { road: !!G.game.shop.road } : null, inWorld, road: !!w.road };`);
    check(!r.shop && !r.inWorld && !r.road, `the next area: no shop carried over, nothing of the road's stands in it (${JSON.stringify(r)})`);
    await p.eval('play(); 1');
    r = await J(`const GM = G.game; GM.clearArea({ noPay: true }); return 1;`);
    await p.until('G.game.shop && G.game.shop.mini', 8000).catch(() => {});
    r = await J(`const S = G.game.shop; return S ? { road: !!S.road, mini: !!S.mini, n: S.offers.length, other: S !== window.__roadShop } : null;`);
    check(r && r.mini && !r.road && r.n > 0 && r.other, `the stall after a clear there is its own, not the road's (${JSON.stringify(r)})`);

    const errs = JSON.parse(await p.eval('JSON.stringify(window.__errs)'));
    check(!errs.length, `no page errors (${errs.join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nROADSHOP TEST FAILED (${fails.length})` : '\nROADSHOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
