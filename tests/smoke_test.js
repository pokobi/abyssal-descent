'use strict';
// 発煙弾 back (2026-12-11): a rare throwable (180, a 1.0 s fuse) that bursts into no blast and does no damage, but leaves a can pouring
// out a cloud of 5 m that stands 6 s (a launcher's round and the blast boons do not change it; a クラスター弾 little one 55% of it, 60% as
// long). The cloud spreads in about a second, and works only as far as it has spread (vfx.js VX.smokeReach): a foe in it loses you
// (blindT), you in it are not seen (smokeT: E.target gives an unseen target), and when it is gone so is all of that. Thrown from the
// hand it is what lands that pours. No longer retired: an older save's smoke cans stay cans. In the grenades' loot and the codex.
//   node tests/smoke_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9936)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9936;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(800);
    await p.eval(`window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; G.enemies.clear && G.enemies.clear(); G.game.objective = null; G.game.waves = null; return 1; };
      play(); G.game.dev = { god: true, speed: 1 }; 1`);

    // ---- what it is
    let r = await J(`const it = G.ITEM_BY_ID.g_smoke; if (!it) return { none: true }; const d = it.data;
      return { cat: it.cat, name: it.name, rar: it.rarity, price: it.price, fuse: d.fuse, rad: d.r, dur: d.dur, dmg: d.dmg, zone: d.zone, desc: it.desc, retired: !!(G.RETIRED_ITEMS && G.RETIRED_ITEMS.g_smoke),
        loot: G.ITEMS.filter((x) => x.cat === 'grenade' && !x.noLoot).some((x) => x.id === 'g_smoke'), codex: G.ITEMS.includes(it), icon: [...String(it.icon)].length === 1 && it.icon !== '🌫️', slot: it.slot,
        model: !!(G.GFX.grenGeo && G.GFX.grenGeo('g_smoke')) };`);
    check(!r.none && r.cat === 'grenade' && r.name === '発煙弾' && r.rar === 'rare' && r.price === 180, `発煙弾: a rare throwable for 180 (${JSON.stringify([r.cat, r.name, r.rar, r.price])})`);
    check(r.fuse === 1 && r.rad === 5 && r.dur === 6 && r.dmg === 0 && r.zone === 'smoke', `a 1.0 s fuse, 5 m, 6 s, no damage (${JSON.stringify([r.fuse, r.rad, r.dur, r.dmg, r.zone])})`);
    check(/半径5m/.test(r.desc) && /6秒/.test(r.desc) && /見失う/.test(r.desc), `its words say 5 m and 6 s: ${r.desc}`);
    check(!r.retired && r.loot && r.codex && r.slot === 'g', `not retired; in the grenades' loot and the codex; a G pocket throwable (${JSON.stringify([r.retired, r.loot, r.codex, r.slot])})`);
    check(r.icon && r.model, `a drawn icon and a shaped model of its own (${JSON.stringify([r.icon, r.model])})`);

    // ---- an older save's smoke cans stay cans (they were turned into coins while it was retired)
    r = await J(`const P = G.player, IV = G.Inv, c0 = P.retiredCoins || 0; IV.load(P, { bag: [{ t: 'item', id: 'g_smoke', n: 2, x: 0, y: 0 }] });
      const o = { n: P.itemCount('g_smoke'), coins: (P.retiredCoins || 0) - c0 }; IV.clearItems(P, true); return o;`);
    check(r.n === 2 && r.coins === 0, `an older save's 2 smoke cans kept as they are, no coins for them (${JSON.stringify(r)})`);

    // ---- one going off beside a foe: no blast, no damage, a can and a cloud of its own size (even from a launcher's small blast)
    await p.eval(`(() => { const P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z); P.vel.set(0, 0, 0);
      const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); const at = P.pos.clone().addScaledVector(f, 2.5);
      window.FOE = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, at, { noSplit: true }); FOE.blindT = 0; window.HP0 = FOE.hp;
      P.smokeT = 0; G.combat.zones.length = 0; return 1; })()`);
    await sleep(1500);
    await p.eval(`(() => { window.PG0 = G.renderer.info.programs.length; G.abilities.grenadeEffect('g_smoke', FOE.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0, { r: 2.5 });
      window.SZ = G.combat.zones.find((z) => z.kind === 'smoke'); return 1; })()`);
    r = await J(`const z = window.SZ; return z ? { r: z.r, dur: z.dur, can: z.can, dps: z.dps, n: G.combat.zones.length, clouds: G.vfx.smokeCount() } : null;`);
    check(r && r.r === 5 && r.dur === 6 && r.can === 1 && !r.dps, `a smoke zone of 5 m for 6 s with its can, no damage over time (${JSON.stringify(r)})`);
    await p.until('window.SZ.t >= 0.05', 10000);
    await p.until('window.SZ.t >= 0.4', 10000);
    r = await J(`return { clouds: G.vfx.smokeCount(), reach0: G.vfx.smokeReach(0), reach1: G.vfx.smokeReach(1.1), reachH: G.vfx.smokeReach(0.4), progs: G.renderer.info.programs.length - PG0 };`);
    check(r.progs === 0, `no shader made when the first can pours: the cloud, its haze and the can were warmed at boot (${r.progs} new)`);
    check(r.clouds === 1 && Math.abs(r.reach0 - 0.1) < 1e-6 && r.reach1 === 1 && r.reachH > 0.5 && r.reachH < 0.9, `one cloud drawn; it spreads from a tenth of its radius to all of it in 1.1 s (${JSON.stringify(r)})`);
    await p.until('window.SZ.t >= 1.3', 10000);
    r = await J(`const P = G.player, z = window.SZ, d = Math.hypot(P.pos.x - z.pos.x, P.pos.z - z.pos.z), t = FOE.target();
      return { blind: FOE.blindT, hpLost: HP0 - FOE.hp, smokeT: P.smokeT, d, unseen: !!(t && t.isPlayer && t.invisible) };`);
    check(r.blind > 0, `the foe in it has lost you (blindT ${r.blind.toFixed(2)})`);
    check(r.hpLost === 0, `no damage to it (${r.hpLost})`);
    check(r.d < 5 && r.smokeT > 0 && r.unseen, `you in it (${r.d.toFixed(1)} m from its middle) are hidden: smokeT ${r.smokeT.toFixed(2)}, the foe's target unseen ${r.unseen}`);
    // it ends at 6 s: the zone gone, then the blindness and your cover, the cloud and the haze
    await p.until('!G.combat.zones.includes(window.SZ)', 15000);
    r = await J(`return { t: window.SZ.t };`);
    check(r.t >= 5.99 && r.t < 6.2, `the zone lasted 6 s (${r.t.toFixed(2)})`);
    await p.eval(`window.T0 = G.game.time; 1`);
    await p.until('G.game.time - window.T0 >= 1.3', 15000);
    r = await J(`const P = G.player; return { blind: FOE.blindT, smokeT: P.smokeT, clouds: G.vfx.smokeCount() };`);
    check(r.blind <= 0 && r.smokeT === 0 && r.clouds === 0, `then gone: the foe sees again, you are not hidden, no cloud left (${JSON.stringify(r)})`);

    // ---- it works only as far as it has spread: you 4.3 m out are hidden not at once, but within a second and a bit
    await p.eval(`(() => { const P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z); if (window.FOE) { FOE.hp = 0; FOE.alive = false; } G.enemies.clear && G.enemies.clear(); P.smokeT = 0;
      const f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), at = P.pos.clone().addScaledVector(f, 4.3); const fl = G.world.floorBelow(at.x, P.pos.y + 1, at.z); at.y = fl > -50 ? fl : P.pos.y;
      window.SZ = G.combat.zone(at, 5, 6, 'smoke', 0, { can: 1 }); return 1; })()`);
    await p.until('window.SZ.t >= 0.12', 10000);
    r = await J(`return { smokeT: G.player.smokeT, t: window.SZ.t };`);
    check(r.smokeT === 0, `4.3 m from where it started, not hidden while it is still spreading (t ${r.t.toFixed(2)})`);
    await p.until('window.SZ.t >= 1.6', 10000);
    r = await J(`return { smokeT: G.player.smokeT };`);
    check(r.smokeT > 0, `hidden once it has spread over you (smokeT ${r.smokeT.toFixed(2)})`);
    await p.eval(`G.combat.zones.length = 0; 1`);

    // ---- a クラスター弾 little one: 55% of it, 60% as long
    r = await J(`const P = G.player; G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', P.pos.clone(), 0, { r: 2, child: true }); const z = G.combat.zones.find((q) => q.kind === 'smoke'); const o = z ? { r: z.r, dur: z.dur } : null; G.combat.zones.length = 0; return o;`);
    check(r && Math.abs(r.r - 2.75) < 1e-6 && Math.abs(r.dur - 3.6) < 1e-6, `a little one: 2.75 m for 3.6 s (${JSON.stringify(r)})`);

    // ---- thrown from the hand: it flies as its own model, and where it comes to rest after its fuse it pours
    await p.eval(`(() => { const P = G.player; G.Inv.give(P, 'item', 'g_smoke', 2); P.refillPockets && P.refillPockets(); P.grenadeSel = 'g_smoke'; P.pitch = -0.35; P.beginHands('grenade'); G.GrenHold.toggle(); return 1; })()`);
    await p.until('G.GrenHold.active()', 10000);
    await sleep(600);
    r = await J(`G.combat.zones.length = 0; window.TT = G.game.time; G.abilities.releaseGrenade('g_smoke'); const pr = G.combat.projectiles.find((q) => q.look === 'gl_g_smoke'); return pr ? { fuse: pr.fuse, dmg: pr.dmg } : null;`);
    check(r && r.fuse === 1 && r.dmg === 0, `thrown: it flies as 発煙弾 with a 1.0 s fuse and no damage (${JSON.stringify(r)})`);
    await p.until("G.combat.zones.some((z) => z.kind === 'smoke') || G.game.time - window.TT > 4", 15000);
    r = await J(`const z = G.combat.zones.find((q) => q.kind === 'smoke'); return { dt: G.game.time - window.TT, z: z ? { r: z.r, can: z.can } : null };`);
    check(r.z && r.z.r === 5 && r.z.can === 1 && r.dt >= 0.95, `it poured where it came to rest after its fuse (${JSON.stringify(r)})`);
    await p.eval(`G.combat.zones.length = 0; 1`);

    const errs = await p.eval('JSON.stringify((window.__errs || []).slice(0, 5))');
    if (errs !== '[]') console.log('page errors', errs);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `SMOKE TEST FAILED (${fails.length})` : 'SMOKE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
