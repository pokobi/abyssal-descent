'use strict';
// 空挺兵 between two (js/coop/parasync.js), each way: the other sees the pack burn and the body lean to it, the missiles and rockets fly and burst, and
// what they strike is the host's to count. A pack left alight goes out with its wearer's landing.
//   node tests/coop/para_test.js      COOP_PORT: the port; SHOT=<folder>: pictures of what the other sees
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9731, SHOT = process.env.SHOT;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'P' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.lastClass = 'para'; G.player.cls = 'para'; G.Warm = null; 1");
    if (!SHOT) for (const pg of [h, g]) await pg.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; 1');
    await h.eval('G.Coop.begin(); 1'); await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) await pg.running(); await sleep(3000);
    for (const pg of [h, g]) await pg.eval("(() => { const P = G.player; G.game.dev = { god: true, speed: 1 }; if (P.cls !== 'para') { P.cls = 'para'; P.resetRun(); G.weapons.equip(true); } G.ui.clearScreen(); G.game.state = 'playing'; window.__k = new Set(); const d = G.input.down; G.input.down = (a) => __k.has(a) || d.call(G.input, a); const L = G.combat.projectiles; window.__p = []; L.push = function (o) { __p.push([o.owner, o.look || o.kind]); return Array.prototype.push.call(this, o); }; window.__v = []; for (const n of ['paraShot', 'paraHit', 'paraNuke', 'paraLift', 'paraBurst']) { const f = G.vfx[n]; G.vfx[n] = function () { __v.push(n); return f.apply(this, arguments); }; } return 1; })()");
    await h.eval("(() => { G.game.waves = null; G.game.objective = null; G.enemies.clear(); return 1; })()"); await sleep(500);
    for (const [me, other, label] of [[h, g, 'the host'], [g, h, 'the guest']]) {
      const rp = "[...G.Coop.players.values()].find((q) => q.id !== G.Coop.id)";
      await me.eval("G.Classes.state().fuel = 100; G.player.vel.y = 7; G.player.grounded = false; G.player.pos.y += 0.4; __k.add('jump'); 1"); await sleep(1100);
      const up = JSON.parse(await other.eval(`(() => { const r = ${rp}, F = []; G.scene.traverse((o) => { if (o.isMesh && o.visible && o.parent.visible && o.material.uniforms && o.material.uniforms.uA && o.material.uniforms.uFogD) F.push(o.material.uniforms.uK.value); }); return JSON.stringify([r.jet | 0, F.length, r._jtK || 0, r.body && r.body.J && !!G.avatar.jetNozzles(r.body.J)]); })()`));
      check(up[0] > 0 && up[1] === 4 && up[2] > 0.9, `${label} rises: the other sees the pack alight and the body in it (${up})`);
      if (SHOT) { await other.eval(`(() => { const r = ${rp}, P = G.player, a = r.pos.clone().sub(P.pos); P.pos.copy(r.pos).add(new THREE.Vector3(3.4, 0, 2)); P.vel.set(0, 0, 0); const d = r.pos.clone().sub(P.pos); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = 0.1; return 1; })()`); await sleep(250); await other.shot(path.join(SHOT, 'coop_' + label.slice(4) + '.png')); }
      await me.eval("__k.clear(); 1"); await sleep(2500); check(await other.eval(`(${rp}.jet | 0) === 0`), 'down again: it is out');
      // a foe before them, the host's; the shooter's missiles and rockets
      await h.eval(`(() => { G.enemies.clear(); const P = ${me === h ? 'G.player' : rp}, y = P.yaw || 0; window.__e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().add(new THREE.Vector3(-Math.sin(y) * 9, 0, -Math.cos(y) * 9)), { noSplit: true }); __e.maxHp = __e.hp = 1e6; __e.shield = __e.maxShield = 0; return 1; })()`); await sleep(1200);
      await me.eval("__p.length = __v.length = 0; 1"); await other.eval("__p.length = __v.length = 0; 1");
      const shot = await me.eval("(() => { const P = G.player, A = G.abilities, s = P.skills.find((q) => q && q.id === 'sk_missile'), e = G.enemies.list.find((q) => q.alive); if (!e) return 'no foe'; const d = e.pos.clone().sub(P.pos); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = 0; s.cd = 0; A.cast(s); return 'cast'; })()"); await sleep(2600);
      const r1 = JSON.parse(await other.eval("JSON.stringify([__p.filter((q) => q[1] === 'pa_missile').length, __v.filter((q) => q === 'paraShot').length, __v.filter((q) => q === 'paraHit').length])")), hp1 = await h.eval('1e6 - __e.hp');
      check(shot === 'cast' && r1[0] === 2 && r1[1] === 2 && r1[2] === 2 && hp1 >= 270 && hp1 < 600, `誘導ミサイル: both seen to go and to burst (${r1}), the host counts ${Math.round(hp1)}`);
      await me.eval("(() => { const P = G.player, u = P.skills.find((q) => q && q.id === 'ult_bombrun'); u.cd = 0; G.abilities.castUlt(u); return 1; })()"); await sleep(700);
      await me.eval("(() => { const P = G.player, e = G.enemies.list.find((q) => q.alive), d = e.centerPos().sub(G.camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); G.input.mouse[0] = true; return 1; })()"); await sleep(1500); await me.eval('G.input.mouse[0] = false; 1'); await sleep(1200);
      const r2 = await other.eval("__p.filter((q) => q[1] === 'pa_rocket').length"), hp2 = await h.eval('1e6 - __e.hp') - hp1, left = await me.eval('G.Para.bomb() ? G.Para.bomb().n : -1');
      check(r2 >= 2 && r2 === 12 - left && hp2 >= 200, `爆撃: ${r2} rockets seen, ${left} left, the host counts ${Math.round(hp2)}`);
      await me.eval('if (G.Para.bomb()) G.Para.bomb().t = 0.01; 1'); await sleep(900);
    }
    for (const [pg, n] of [[h, 'host'], [g, 'guest']]) check(!pg.errs.length, `no errors on the ${n} ` + pg.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
