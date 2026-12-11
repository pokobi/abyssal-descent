'use strict';
// 煙幕弾 in co-op (2026-12-11): a smoke can thrown by either player pours on both screens (one cloud each, the can with it), and the
// foes - the host's to run - lose whoever they look for in it: the guest's smoke is made a real zone on the host (drawn once: the host
// already draws what the guest sends). Whoever's can it is, anyone standing in it is hidden from the foes, as in one's own (2026-12-11,
// the owner's call): the host in a guest's, a guest in the host's, a third in another guest's; out of it or once it is gone, seen again.
// It ends with its maker's on every screen, the hiding too, though the screens' games run at their own pace (one made slow on purpose
// here). Waits go by the games' state, not the wall clock. Also told, not failed: who 煙幕 (the cloak's smoke, no can) hides - left as it was.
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
    const g2 = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest2${q}`);
    await g2.booted();
    await g2.until('window.G && G.Coop && G.Coop.id === 2', 90000);
    for (const pg of [h, g, g2]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    for (const pg of [g, g2]) await pg.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);   // (three pages starting on a busy machine)
    for (const pg of [h, g, g2]) await pg.running();
    for (const pg of [g, g2]) await pg.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(3000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const quiet = `G.ui.clearScreen(); G.game.state = 'playing'; G.game.objective = null; G.game.waves = null;`;
    await h.eval(`${quiet} for (const e of G.enemies.list) if (!e.ally) { e.hp = 0; e.alive = false; } 1`); await g.eval(`${quiet} 1`); await g2.eval(`${quiet} 1`);
    await sleep(800);
    // the guest stands 6 m off the host; a foe 3 m before the guest, held still
    await J(h, `const P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z), f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      window.SP = P.pos.clone().addScaledVector(f, 6); window.FOE = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().addScaledVector(f, 9), { noSplit: true }); FOE.speed = 0; FOE.blindT = 0; return 1;`);
    const sp = await J(h, `return [SP.x, SP.y, SP.z, FOE.pos.x, FOE.pos.y, FOE.pos.z];`);
    await g.eval(`G.player.pos.set(${sp[0]}, ${sp[1]}, ${sp[2]}); G.player.vel.set(0, 0, 0); 1`);
    await sleep(1200);

    // waits go by the games' own state, never by the clock on the wall: a page made slow runs its game slower (a frame counts for 0.05 s at most)
    const ok = async (pg, expr, ms) => { try { await pg.until(expr, ms || 15000); return true; } catch (e) { return false; } };
    const SMK = `G.combat.zones.filter((z) => z.kind === 'smoke')`;
    const poured = (pg, t) => ok(pg, `${SMK}.some((z) => z.t >= ${t || 1.3})`, 20000);
    const ownGone = (pg) => ok(pg, `${SMK}.length === 0`, 60000);
    const ps = (id) => `!!((G.Coop.players.get(${id}) || {}).ps & 16)`;

    // ---- the guest's can, at the foe
    await g.eval(`G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${sp[3]}, ${sp[4]} + 0.4, ${sp[5]}), 0); 1`);
    await poured(g); await ok(h, 'FOE.blindT > 0', 10000);
    let rg = await J(g, `return { clouds: G.vfx.smokeCount(), zones: ${SMK}.length, smokeT: G.player.smokeT };`);
    let rh = await J(h, `const zs = ${SMK}; return { clouds: G.vfx.smokeCount(), zones: zs.length, noLook: zs.map((z) => !!z.noLook), blind: FOE.blindT, guestHidden: ${ps(1)} };`);
    console.log('      guest', JSON.stringify(rg), 'host', JSON.stringify(rh));
    check(rg.clouds === 1 && rg.zones === 1, `the guest's own smoke: one cloud on the guest's screen (${rg.clouds})`);
    check(rh.clouds === 1, `the guest's smoke on the host's screen: one cloud, not two (${rh.clouds})`);
    check(rh.zones === 1 && rh.noLook[0] === true && rh.blind > 0, `on the host it is a real zone (drawn by the other) and the foe in it has lost sight (blindT ${(+rh.blind).toFixed(2)})`);
    await ownGone(g);
    const gone1 = await ok(h, `G.vfx.smokeCount() === 0 && ${SMK}.length === 0`, 4000), gone1g = await ok(g, 'G.vfx.smokeCount() === 0', 4000);
    rh = await J(h, `return { clouds: G.vfx.smokeCount(), zones: ${SMK}.length };`);
    check(gone1 && gone1g, `gone on both screens when it is gone on its maker's (host ${rh.clouds}/${rh.zones})`);

    // whether each one is hidden from the foes: one's own smokeT, and what the host goes by for each guest (its ps 16: host.js pick, withTarget)
    const seen = async () => {
      const a = await J(h, `const t = FOE.target(); return { h: G.player.smokeT > 0, hT: !!(t && t.isPlayer && t.invisible), g1: ${ps(1)}, g2: ${ps(2)}, clouds: G.vfx.smokeCount() };`);
      a.g1own = (await J(g, `return G.player.smokeT > 0;`)); a.g2own = (await J(g2, `return G.player.smokeT > 0;`)); return a;
    };
    const at = (pg, v) => pg.eval(`G.player.pos.set(${v[0]}, ${v[1]}, ${v[2]}); G.player.vel.set(0, 0, 0); 1`);
    const HP = await J(h, `return [G.player.pos.x, G.player.pos.y, G.player.pos.z];`), GP = [sp[0], sp[1], sp[2]];
    const hostSees = (pg, k) => ok(h, `G.player.smokeT <= 0 && !${ps(1)} && !${ps(2)}`, k || 6000);

    // ---- the guest's can over the host (the third, Guest2, standing by the host): both hidden, the guest outside it not
    await at(g2, HP); await ok(h, `(G.Coop.players.get(2) || { to: { distanceTo: () => 9 } }).to.distanceTo(G.player.pos) < 1`, 8000);
    await g.eval(`G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${HP[0]}, ${HP[1]} + 0.4, ${HP[2]}), 0); 1`);
    await poured(g); await ok(h, `G.player.smokeT > 0 && ${ps(2)}`, 10000);
    let s = await seen(); console.log('      ', JSON.stringify(s));
    check(s.h && s.hT, `the host in the guest's smoke is hidden: its foe's target is unseen`);
    check(s.g2own && s.g2, `the third in the guest's smoke is hidden too (on its side and as the host goes by it)`);
    check(!s.g1own && !s.g1, `the guest outside its own smoke is not`);
    await ownGone(g);
    const back2 = await hostSees(), gone2 = await ok(h, 'G.vfx.smokeCount() === 0', 4000);
    s = await seen(); console.log('      ', JSON.stringify(s));
    check(back2 && gone2 && !s.hT, `once it is gone on its maker's, the host and the third are seen again`);

    // ---- the host's can over the guest: hidden; out of it, seen; back in, hidden; once it is gone, seen
    await h.eval(`G.combat.zones.length = 0; FOE.blindT = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${GP[0]}, ${GP[1]} + 0.4, ${GP[2]}), 0); 1`);
    await poured(h); await ok(h, ps(1), 10000);
    s = await seen(); console.log('      ', JSON.stringify(s));
    check(s.clouds === 1 && (await J(g, `return G.vfx.smokeCount();`)) === 1, `the host's smoke: one cloud on each screen`);
    check(s.g1own && s.g1, `the guest in the host's smoke is hidden (smokeT on its side, ps 16 on the host)`);
    check(!s.h && !s.g2, `the host and the third, 6 m off, are not`);
    await at(g, HP);
    check(await ok(h, `!${ps(1)}`, 6000) && !(await J(g, `return G.player.smokeT > 0;`)), `the guest stepped out of it is seen again`);
    await at(g, GP);
    check(await ok(h, ps(1), 6000), `back in, hidden again`);
    await ownGone(h);
    check(await ok(h, `!${ps(1)}`, 6000) && await ok(g, 'G.vfx.smokeCount() === 0 && G.player.smokeT <= 0', 4000), `once it is gone on its maker's the guest is seen again, its copy gone`);

    // ---- the screens' clocks apart: one game running at half pace, one at twice - each copy still ends with its maker's smoke
    await at(g, HP);   // (the guest throws over the host and itself)
    await h.eval('G.game.dev.speed = 0.5; 1');
    await g.eval(`G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${HP[0]}, ${HP[1]} + 0.4, ${HP[2]}), 0); 1`);
    await poured(g); await ok(h, 'G.player.smokeT > 0', 10000);
    await ownGone(g);
    const rs = await J(h, `const zs = ${SMK}; return { zones: zs.length, t: G.vfx.smokeCount() };`);
    const slowEnd = await ok(h, `${SMK}.length === 0`, 1500) && await ok(h, 'G.player.smokeT <= 0', 6000);
    check(slowEnd, `a host running at half pace: the guest's smoke stops hiding it when the guest's is gone, not 6 of its own seconds on (${JSON.stringify(rs)})`);
    check(await ok(h, 'G.vfx.smokeCount() === 0', 8000), `... and its cloud there fades out after it`);
    await h.eval('G.game.dev.speed = 2; 1');
    await g.eval(`G.combat.zones.length = 0; G.abilities.grenadeEffect('g_smoke', new THREE.Vector3(${HP[0]}, ${HP[1]} + 0.4, ${HP[2]}), 0); 1`);
    await poured(g, 4.2);   // (the host's copy well past its 6 s by its own clock)
    const fast = await J(h, `return { zones: ${SMK}.length, hidden: G.player.smokeT > 0, clouds: G.vfx.smokeCount() };`);
    check(fast.zones === 1 && fast.hidden && fast.clouds === 1, `a host running at twice the pace: still hidden while the guest's smoke is there (${JSON.stringify(fast)})`);
    await ownGone(g);
    check(await ok(h, `${SMK}.length === 0 && G.vfx.smokeCount() === 0`, 1500), `... and gone with it`);
    await h.eval('G.game.dev.speed = 1; 1'); await hostSees(); await at(g, GP);

    // ---- told, not failed: 煙幕 (the cloak's smoke, no can) is left as it was - who it hides
    await h.eval(`G.combat.zones.length = 0; G.combat.zone(new THREE.Vector3(${GP[0]}, ${GP[1]}, ${GP[2]}), 5, 6, 'smoke', 0); 1`);
    await poured(h); await ok(h, ps(1), 3000);
    s = await seen(); console.log(`      (煙幕 of the host's over the guest: the guest ${s.g1 ? 'is' : 'is NOT'} hidden)`);
    await h.eval('G.combat.zones.length = 0; 1'); await at(g, HP); await at(h, GP); await hostSees();
    await g.eval(`G.combat.zones.length = 0; G.combat.zone(new THREE.Vector3(${GP[0]}, ${GP[1]}, ${GP[2]}), 5, 6, 'smoke', 0); 1`);
    await poured(g); await ok(h, 'G.player.smokeT > 0', 3000);
    s = await seen(); console.log(`      (煙幕 of the guest's over the host: the host ${s.h ? 'is' : 'is NOT'} hidden)`);
    await h.eval('G.combat.zones.length = 0; 1'); await g.eval('G.combat.zones.length = 0; 1');
    const errs = h.errs.concat(g.errs, g2.errs);
    check(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `COOP SMOKE TEST FAILED (${fails.length})` : 'COOP SMOKE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
