'use strict';
// 二輪兵 between two (js/coop/bikesync.js), each way: the other sees the machine, what it does and where; what it strikes is the host's to count;
// off it, it is gone; one who comes back into the run sees it at once.
//   node tests/coop/bike_test.js      COOP_PORT: the port; SHOT=<folder>: pictures of what the other sees
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9733, SHOT = process.env.SHOT;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.lastClass = 'rider'; G.player.cls = 'rider'; G.Warm = null; 1");
    if (!SHOT) for (const pg of [h, g]) await pg.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; 1');
    await h.eval('G.Coop.begin(); 1'); await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) await pg.running(); await sleep(3000);
    for (const pg of [h, g]) await pg.eval("(() => { const P = G.player; G.game.dev = { god: true, speed: 1 }; if (P.cls !== 'rider') { P.cls = 'rider'; P.resetRun(); G.weapons.equip(true); } G.ui.clearScreen(); G.game.state = 'playing'; window.__k = new Set(); const d = G.input.down; G.input.down = (a) => __k.has(a) || d.call(G.input, a); window.__v = []; for (const f of ['bikeHit', 'bikeWave', 'bikeBoom', 'bikeOn', 'bikeOff']) { const o = G.vfx[f]; if (o) G.vfx[f] = function () { __v.push(f); return o.apply(this, arguments); }; } window.__ride = () => { const s = P.skills.find((q) => q && q.id === 'sk_ride'); G.Classes.state().core = 100; s.cd = 0; G.abilities.cast(s); return G.Bike.on(); }; return 1; })()");
    await h.eval("(() => { G.game.waves = null; G.game.objective = null; G.enemies.clear(); return 1; })()"); await sleep(500);
    for (const [me, other, label] of [[h, g, 'the host'], [g, h, 'the guest']]) {
      const rp = "[...G.Coop.players.values()].find((q) => q.id !== G.Coop.id)";
      const on = await me.eval('__ride()'); await sleep(900);
      const a = JSON.parse(await other.eval(`(() => { const r = ${rp}; return JSON.stringify([r.bike && r.bike.k, r.bike && +r.bike.core.toFixed(2)]); })()`)); check(on && a[0] === 'ride' && a[1] > 0.5, `${label} on the machine, seen by the other ${JSON.stringify(a)}`);
      if (SHOT) { await other.eval(`(() => { const r = ${rp}, P = G.player; P.pos.copy(r.pos).add(new THREE.Vector3(3.2, 0, 1.6)); P.vel.set(0, 0, 0); const d = r.pos.clone().sub(P.pos); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = -0.1; return 1; })()`); await sleep(300); await other.shot(path.join(SHOT, 'coop_' + label.slice(4) + '.png')); }
      await me.eval("window.__p0 = G.player.pos.clone(); __k.add('forward'); 1"); await sleep(600); const mv = JSON.parse(await other.eval(`(() => { const r = ${rp}; return JSON.stringify([r.bike && r.bike.spd]); })()`)); await me.eval('__k.clear(); 1'); check(mv[0] > 3, `and under way, ${mv[0]} m/s`); await sleep(1200);
      // a foe before it, the host's
      await h.eval(`(() => { G.enemies.clear(); const P = ${me === h ? 'G.player' : rp}, y = P.yaw || 0; window.__e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().add(new THREE.Vector3(-Math.sin(y) * 2.6, 0, -Math.cos(y) * 2.6)), { noSplit: true }); __e.maxHp = __e.hp = 1e6; __e.shield = __e.maxShield = 0; return 1; })()`); await sleep(1000);
      await other.eval('__v.length = 0; 1');
      await me.eval("(() => { const P = G.player, e = G.enemies.list.find((q) => q.alive); const d = e.pos.clone().sub(P.pos); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = 0; G.input.mpressed[0] = G.input.mouse[0] = true; return 1; })()"); await sleep(1100); await me.eval('G.input.mouse[0] = false; 1'); await sleep(600);
      const hp = await h.eval('1e6 - __e.hp'), v = await other.eval('__v.join()'); check(hp >= 100 && /bikeHit/.test(v), `殴打: the host counts ${Math.round(hp)}, the other sees ${v.slice(0, 80)}`);
      // the leap
      await me.eval("(() => { const P = G.player, u = P.skills.find((q) => q && q.id === 'ult_meteorride'); u.cd = 0; P.pitch = -0.5; G.abilities.cast(u); return 1; })()"); await sleep(1300);
      const u = JSON.parse(await other.eval(`(() => { const r = ${rp}; return JSON.stringify([r.bike && r.bike.k, +(r.pos.y - G.world.floorBelow(r.pos.x, r.pos.y, r.pos.z)).toFixed(1)]); })()`)); check(u[0] === 'hover' || u[0] === 'rise', `大跳躍: seen up there ${JSON.stringify(u)}`);
      for (let i = 0; i < 8 && !(await me.eval('!!(G.Bike.spot() && G.Bike.spot().ok)')); i++) { await me.eval('G.player.yaw += 0.8; G.player.pitch = -0.9; 1'); await sleep(120); } // (the area is another each time: turned to where one may land)
      const why = await me.eval("(() => { const P = G.player, v = (q) => q && [q.x, q.y, q.z].map((n) => +n.toFixed(1)).join('/'), u = P.skills.find((q) => q && q.id === 'ult_meteorride'), t = G.Bike.spot && G.Bike.spot(); G.abilities.cast(u); return JSON.stringify([G.world.field || G.world.biome, v(P.pos), +P.yaw.toFixed(2), +P.pitch.toFixed(2), t && t.ok, t && v(t.at), u.cd]); })()"); console.log('     at', why); await sleep(2400); const lan = await me.eval("JSON.stringify([G.player.bike && G.player.bike.k, +(G.player.pos.y - G.world.floorBelow(G.player.pos.x, G.player.pos.y + 0.5, G.player.pos.z)).toFixed(1), __v.slice(-3)])");
      const v2 = await other.eval('__v.join()'); check(/bikeBoom/.test(v2), `and its landing (${v2.slice(-60)}; there ${lan})`);
      await me.eval("G.Bike.off('key'); 1"); await sleep(1100); check(await other.eval(`!${rp}.bike || ${rp}.bike.k === 'off'`), 'off it: gone for the other');
    }
    // on it while the other is down and gets up, and a foe's blow on it
    await g.eval('__ride()'); await sleep(600); await g.eval("G.game.dev.god = false; G.player.phoenixUsed = true; G.player.hp = 1; G.combat.damagePlayer(1e6, { src: 'enemy', fixed: true }); 1"); await sleep(1500);
    const dn = JSON.parse(await g.eval('JSON.stringify([!!(G.player.dead || G.player.down || (G.Coop.down && G.Coop.down())), G.Bike.on()])')); check(!dn[1], 'down: off it ' + JSON.stringify(dn));
    const sn = await h.eval("(() => { const r = [...G.Coop.players.values()].find((q) => q.id !== G.Coop.id); return !r.bike || r.bike.k === 'off'; })()"); check(sn, 'and for the other');
    // the one on the machine gets a friend up: off it to do so, and they stand
    await h.eval("(() => { const r = [...G.Coop.players.values()].find((q) => q.id !== G.Coop.id), P = G.player; if (G.Bike.on()) G.Bike.off('key'); P.pos.copy(r.pos); P.pos.x += 1; P.vel.set(0, 0, 0); return 1; })()"); await sleep(700);
    const on2 = await h.eval('__ride()'); await sleep(700); const was = await g.eval('!!G.player.dead'); await h.eval("__k.add('interact'); 1"); await sleep(900); const mid = await h.eval('G.Bike.on()'); let up = false;
    for (let i = 0; i < 40 && !up; i++) { await sleep(300); up = await g.eval('!G.player.dead && G.player.hp > 0'); } await h.eval('__k.clear(); 1');
    check(on2 && was && !mid && up, `a friend got up by one on the machine ${JSON.stringify([on2, was, mid, up])}`);
    await sleep(600); check(await g.eval('__ride()') && await h.eval('__ride()'), 'both ride again after it');
    for (const [pg, n] of [[h, 'host'], [g, 'guest']]) check(!pg.errs.length, `no errors on the ${n} ` + pg.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
