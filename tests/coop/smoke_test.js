'use strict';
// 煙幕弾 in co-op (2026-12-11): a smoke can thrown by either player pours on both screens (one cloud each, the can with it), and the
// foes - the host's to run - lose whoever they look for in it: the guest's smoke is made a real zone on the host (drawn once: the host
// already draws what the guest sends). Also told, not failed: whether one standing in the other's smoke is hidden (smokeT is each
// player's own: a guest in the host's smoke is not, as of 2026-12-11).
//   node tests/coop/smoke_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9703)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9703;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(3000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const quiet = `G.ui.clearScreen(); G.game.state = 'playing'; G.game.objective = null; G.game.waves = null;`;
    await h.eval(`${quiet} for (const e of G.enemies.list) if (!e.ally) { e.hp = 0; e.alive = false; } 1`); await g.eval(`${quiet} 1`);
    await sleep(800);
    // the guest stands 6 m off the host; a foe 3 m before the guest, held still
    await J(h, `const P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z), f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      window.SP = P.pos.clone().addScaledVector(f, 6); window.FOE = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().addScaledVector(f, 9), { noSplit: true }); FOE.speed = 0; FOE.blindT = 0; return 1;`);
    const sp = await J(h, `return [SP.x, SP.y, SP.z, FOE.pos.x, FOE.pos.y, FOE.pos.z];`);
    await g.eval(`G.player.pos.set(${sp[0]}, ${sp[1]}, ${sp[2]}); G.player.vel.set(0, 0, 0); 1`);
    await sleep(1200);

    // ---- the guest's can, at the foe
    await g.eval(`G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${sp[3]}, ${sp[4]} + 0.4, ${sp[5]}), 0); 1`);
    await sleep(2000);
    let rg = await J(g, `return { clouds: G.vfx.smokeCount(), zones: G.combat.zones.filter((z) => z.kind === 'smoke').length, smokeT: G.player.smokeT };`);
    let rh = await J(h, `const zs = G.combat.zones.filter((z) => z.kind === 'smoke'); return { clouds: G.vfx.smokeCount(), zones: zs.length, noLook: zs.map((z) => !!z.noLook), blind: FOE.blindT, guestHidden: !!((G.Coop.players.get(1) || {}).ps & 16) };`);
    console.log('      guest', JSON.stringify(rg), 'host', JSON.stringify(rh));
    check(rg.clouds === 1 && rg.zones === 1, `the guest's own smoke: one cloud on the guest's screen (${rg.clouds})`);
    check(rh.clouds === 1, `the guest's smoke on the host's screen: one cloud, not two (${rh.clouds})`);
    check(rh.zones === 1 && rh.noLook[0] === true && rh.blind > 0, `on the host it is a real zone (drawn by the other) and the foe in it has lost sight (blindT ${(+rh.blind).toFixed(2)})`);
    console.log(`      (the guest ${rg.smokeT > 0 ? 'is' : 'is not'} hidden by its own smoke on its side; the host sees the guest as unseen: ${rh.guestHidden})`);
    await sleep(5500);
    rh = await J(h, `return { clouds: G.vfx.smokeCount(), zones: G.combat.zones.filter((z) => z.kind === 'smoke').length };`);
    rg = await J(g, `return { clouds: G.vfx.smokeCount() };`);
    check(rh.clouds === 0 && rh.zones === 0 && rg.clouds === 0, `gone on both screens after its 6 s (host ${rh.clouds}/${rh.zones}, guest ${rg.clouds})`);

    // ---- the host's can, over the guest: drawn on the guest's screen with its can; is the guest hidden in it?
    await h.eval(`G.combat.zones.length = 0; FOE.blindT = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${sp[0]}, ${sp[1]} + 0.4, ${sp[2]}), 0); 1`);
    await sleep(2000);
    rg = await J(g, `return { clouds: G.vfx.smokeCount(), smokeT: G.player.smokeT };`);
    rh = await J(h, `return { clouds: G.vfx.smokeCount(), guestHidden: !!((G.Coop.players.get(1) || {}).ps & 16) };`);
    console.log('      guest', JSON.stringify(rg), 'host', JSON.stringify(rh));
    check(rg.clouds === 1 && rh.clouds === 1, `the host's smoke: one cloud on each screen (host ${rh.clouds}, guest ${rg.clouds})`);
    console.log(`      (told: the guest standing in the host's smoke is ${rh.guestHidden ? '' : 'NOT '}hidden from the foes)`);
    await h.eval('G.combat.zones.length = 0; 1');
    const errs = h.errs.concat(g.errs);
    check(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `COOP SMOKE TEST FAILED (${fails.length})` : 'COOP SMOKE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
