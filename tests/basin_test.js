'use strict';
// The healing basin by a guardian's road (rooms2.js R2.buildBasin): it stands on every guardian's road (w.road) and nowhere else (not
// by the stall after a cleared area); level floor, nothing standing in it, clear of the stone machine; the stone machine's wares on their
// three stands (areas.js AR.spawnRoadShop) have no healing among them, and it has no menu any more; looked at, it says what it gives and costs as the merchant hall's fountain does
// (GM.FOUNTAIN: 30% of max HP, 120 + 8 x the area with the shop's prices), and the interact key drinks; not with the HP full, not
// without the coins; once a road (GM.run.treated), drawn down with its light out after; kept by a save midway and by the area
// entered again (a page loaded again finds it dry); a new road has its own.
//   node tests/basin_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9935)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9935;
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
      window.road = async (n, field) => { const GM = G.game; G.Run.field = () => field; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: false, speed: 1 };
        GM.enterArea(n, 'boss'); for (let i = 0; i < 400 && (GM.transitioning || GM._warming || !G.world || !G.world.isBoss || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 50)); play(); return !!(G.world && G.world.isBoss); };
      window.face = (d) => { const P = G.player, B = G.world.basin, a = 0.3; P.pos.set(B.pos.x + Math.cos(a) * d, B.pos.y + 0.02, B.pos.z + Math.sin(a) * d); P.vel && P.vel.set(0, 0, 0); P.yaw = Math.atan2(P.pos.x - B.pos.x, P.pos.z - B.pos.z); P.pitch = -0.5; return 1; };
      play(); 1`);
    const tap = async (code) => { await p.eval(`key('${code}', true); 1`); await p.frames(2); await p.eval(`key('${code}', false); 1`); await p.frames(2); };
    const panel = () => J(`const e = G.ui.el.interact; return { on: !e.classList.contains('hidden'), text: e.textContent.replace(/\\s+/g, ' ') };`);

    // ---- a guardian's road: the basin stands where the road kept its place
    check(await p.eval("road(8, 'grave')"), 'a guardian\'s road entered (墓所)');
    let r = await J(`const w = G.world, B = w.basin, h = w.miniHeal;
      const fl = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].map(([a, b]) => w.floorBelow(B.pos.x + a, B.pos.y + 0.5, B.pos.z + b));
      const own = w.colliders.filter((c) => c.alive && Math.abs((c.x0 + c.x1) / 2 - B.pos.x) < 0.01 && Math.abs((c.z0 + c.z1) / 2 - B.pos.z) < 0.01 && c.y1 - c.y0 > 0.85 && c.y1 - c.y0 < 1).length;
      const others = w.colliders.filter((c) => c.alive && c.x0 < B.pos.x + 0.7 && c.x1 > B.pos.x - 0.7 && c.z0 < B.pos.z + 0.7 && c.z1 > B.pos.z - 0.7 && c.y1 > B.pos.y + 0.05 && c.y0 < B.pos.y + 2.2).length - own;
      return { has: !!B, at: B && B.pos.distanceTo(h) < 1e-6, fl, own, others, machine: !!w.stoneVendor, st: Math.min(...w.miniSlots.map((s) => Math.hypot(s.x - B.pos.x, s.z - B.pos.z))), mesh: !!(B && B.g.parent), light: w.lightSources.includes(B.light) && B.light.intensity > 0,
        treat: G.Rooms2.TREAT === undefined };`);
    check(r.has && r.at && r.mesh && r.light, `the basin stands at the road's kept place (w.miniHeal), drawn and lit`);
    check(r.fl.every((y) => Math.abs(y) < 0.04) && r.own === 1 && r.others === 0, `on level floor (${r.fl.join(' ')}), its own collider, nothing else standing in it (${r.others})`);
    check(!r.machine && r.st > 2.6, `no stone machine; clear of the shop's stands (${r.st.toFixed(1)} m)`);

    // ---- the road's shop: three stands, no healing among them; no menu
    r = await J(`const S = G.game.shop, menu = G.world.interactables.some((i) => i.type === 'npc' && i.ev && i.ev.id === 'roadshop');
      return { road: !!(S && S.road), labels: S ? S.offers.map((o) => o.obj.name + ' ' + (o.obj.desc || '')) : [], menu };`);
    check(r.road && r.labels.length === 3 && !r.labels.some((l) => /癒し|手当て|回復/.test(l)) && !r.menu, `the road's stands: ${r.labels.length} wares, no healing, no menu (${r.labels.map((l) => l.split(' ')[0]).join(' / ')})`);
    r = await J(`return { treat: G.Rooms2.TREAT === undefined };`);
    check(r.treat, 'R2.TREAT gone');

    // ---- looked at: the panel as the fountain's
    await p.eval('play(); G.player.hp = 30; G.game.run.coins = 5000; G.game.run.treated = null; face(2.0); 1');
    await p.until("!G.ui.el.interact.classList.contains('hidden') && /水盆/.test(G.ui.el.interact.textContent)", 10000).catch(() => {});
    let pn = await panel();
    r = await J(`const GM = G.game, P = G.player; return { cost: GM.fountainCost(), want: GM.price(120 + 8 * GM.area), heal: Math.round(GM.fountainHeal()), frac: GM.FOUNTAIN.frac, max: P.stats.maxHp };`);
    check(r.cost === r.want && r.frac === 0.3, `the price is the fountain's: ${r.cost} (GM.price(120 + 8 x ${8}) = ${r.want}), 30% of max HP`);
    check(pn.on && /癒しの水盆/.test(pn.text) && pn.text.includes(`HPを最大HPの30%（${r.heal}）回復する`) && pn.text.includes(String(r.cost)) && /1回のみ/.test(pn.text) && /飲む/.test(pn.text), `looked at: ${pn.text}`);

    // ---- not with the HP full, not without the coins
    r = await J(`const P = G.player, GM = G.game; P.hp = P.stats.maxHp; const c0 = GM.run.coins; const a = G.Rooms2.useBasin(); P.hp = 30; GM.run.coins = GM.fountainCost() - 1; const b = G.Rooms2.useBasin(); const c1 = GM.run.coins; GM.run.coins = 5000;
      return { a, b, kept: c1 === GM.fountainCost() - 1, treated: GM.run.treated || null, used: G.Rooms2.basinUsed() };`);
    check(!r.a && !r.b && r.kept && !r.treated && !r.used, 'not drunk with the HP full, nor without the coins (nothing paid, still full)');

    // ---- the interact key drinks: 30% of max HP, its price paid, once
    await p.eval('play(); G.player.hp = 30; G.game.run.coins = 5000; face(2.0); 1');
    await p.until("!G.ui.el.interact.classList.contains('hidden') && /水盆/.test(G.ui.el.interact.textContent)", 10000).catch(() => {});
    r = await J(`return { hp: G.player.hp, c: G.game.run.coins };`);
    await tap('KeyE');
    await p.frames(3);
    const r2 = await J(`const GM = G.game, P = G.player; return { hp: P.hp, c: GM.run.coins, cost: GM.fountainCost(), heal: GM.fountainHeal(), treated: GM.run.treated, used: G.Rooms2.basinUsed(), area: GM.area };`);
    check(Math.abs(r2.hp - Math.min(100000, r.hp + r2.heal)) < 0.6 && r.c - r2.c === r2.cost, `drunk with the key: HP ${r.hp} -> ${r2.hp.toFixed(1)} (+${r2.heal.toFixed(1)}), ${r.c - r2.c} coins paid`);
    check(r2.used && r2.treated === 'treat' + r2.area, `marked on the run: ${r2.treated}`);
    r = await J(`const P = G.player, GM = G.game; P.hp = 20; const c0 = GM.run.coins; const ok = G.Rooms2.useBasin(); return { ok, paid: c0 - GM.run.coins, hp: P.hp };`);
    check(!r.ok && r.paid === 0 && r.hp === 20, 'a second draught: none (nothing paid, no HP)');
    await p.frames(6);
    pn = await panel();
    check(pn.on && /もう涸れている/.test(pn.text) && !/飲む/.test(pn.text.replace(/飲めない/g, '')), `looked at once drunk: ${pn.text}`);
    // drawn down, its light out (game time)
    await p.until('G.world.basin.k === 0', 8000).catch(() => {});
    r = await J(`const B = G.world.basin; return { k: B.k, li: B.light.intensity, y: B.water.position.y, s: B.water.scale.x };`);
    check(r.k === 0 && r.li === 0 && r.y < 0.82 && r.s < 0.75, `drawn down: water at ${r.y.toFixed(3)} m, ${r.s.toFixed(2)} wide, the light ${r.li}`);

    // ---- kept: a save midway, and the area entered again (a page loaded again on this road)
    r = await J(`const GM = G.game; const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); GM.run.treated = null; G.MidSave.apply(S); return { treated: GM.run.treated, used: G.Rooms2.basinUsed() };`);
    check(r.used && r.treated === 'treat8', `kept by a save midway (${r.treated})`);
    check(await p.eval("road(8, 'grave')"), 'the same road entered again');
    await p.frames(4);
    r = await J(`const B = G.world.basin, P = G.player, GM = G.game; P.hp = 20; GM.run.coins = 5000; const ok = G.Rooms2.useBasin(); return { has: !!B, k: B && B.k, li: B && B.light.intensity, ok, c: GM.run.coins };`);
    check(r.has && r.k === 0 && r.li === 0 && !r.ok && r.c === 5000, `entered again: found dry (k ${r.k}, light ${r.li}), not drunk again`);

    // ---- a new road (another field: the stone hall): its own draught
    check(await p.eval("road(14, 'halls')"), 'the next guardian\'s road entered (a stone hall)');
    r = await J(`const w = G.world, B = w.basin, P = G.player, GM = G.game; P.hp = 20; GM.run.coins = 5000; const used0 = G.Rooms2.basinUsed(); const ok = G.Rooms2.useBasin();
      const fl = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].map(([a, b]) => w.floorBelow(B.pos.x + a, B.pos.y + 0.5, B.pos.z + b));
      return { has: !!B, used0, ok, treated: GM.run.treated, paid: 5000 - GM.run.coins, cost: GM.fountainCost(), want: GM.price(120 + 8 * 14), fl };`);
    check(r.has && !r.used0 && r.ok && r.treated === 'treat14' && r.paid === r.cost && r.cost === r.want, `a new road: its own basin, drunk once for ${r.paid} (${r.want})`);
    check(r.fl.every((y) => Math.abs(y) < 0.04), `on level floor there too (${r.fl.join(' ')})`);

    // ---- not by the stall after a cleared area
    r = await J(`const GM = G.game; G.Run.field = () => 'grave'; GM.area = 14; GM.transitioning = false; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(15, 'combat'); return 1;`);
    await p.until("G.world && !G.world.isBoss && !G.game.transitioning && G.game.state === 'playing'", 20000).catch(() => {});
    r = await J(`const w = G.world; G.Areas.spawnMiniShop(); return { basin: !!w.basin, road: !!w.road, stall: !!(G.game.shop && G.game.shop.mini) };`);
    check(!r.basin && !r.road, `no basin off a guardian's road (after a clear: stall ${r.stall}, basin ${r.basin})`);

    const errs = JSON.parse(await p.eval('JSON.stringify(window.__errs)'));
    check(!errs.length, `no page errors (${errs.join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nBASIN TEST FAILED (${fails.length})` : '\nBASIN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
