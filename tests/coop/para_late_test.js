'use strict';
// 空挺兵 as those see it who came late or are down (js/coop/parasync.js, core.js jt, watch.js): a third player comes in while the pack burns and
// has it alight at once, then the missiles and the rockets; one who fell and watches sees the same, with the fuel of the one watched
// on the HUD and their own put back as they get up.
//   COOP_PORT=n node tests/coop/para_late_test.js      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9737;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], P = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, e) => JSON.parse(await p.eval(`JSON.stringify(${e})`));
  try {
    const room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase(), ORG = `http://127.0.0.1:${PORT}/coop.html?room=${room}&local=1&lat=30&jit=10`;
    const PREP = "G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); } 1";
    const h = await ch.page(ORG + '&host=1&name=Ann'); P.push(h); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted(); await h.eval(PREP); await h.eval("G.save.data.settings.lastClass = G.player.cls = 'para'; 1");
    const g = await ch.page(ORG + '&name=Ben'); P.push(g); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000); await g.eval(PREP); await g.eval("G.save.data.settings.lastClass = G.player.cls = 'para'; 1");
    await h.eval('G.Coop.begin(); 1'); await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 120000); for (const pg of P) await pg.running(); await sleep(2000);
    const PLAY = "(() => { const P = G.player; G.game.dev = { god: true, speed: 1 }; setInterval(() => { const GM = G.game; if (GM.state !== 'playing' && GM.state !== 'inv') { G.ui.clearScreen(); GM.state = 'playing'; } }, 100); window.__k = new Set(); const d = G.input.down; G.input.down = (a) => __k.has(a) || d.call(G.input, a); const s = G.combat.projectiles; window.__p = []; s.push = function (o) { __p.push(o.look); return Array.prototype.push.apply(this, arguments); }; return 1; })()";
    await h.eval("if (G.player.cls !== 'para') { G.player.cls = 'para'; G.player.resetRun(); G.weapons.equip(true); } 1"); await g.eval("if (G.player.cls !== 'para') { G.player.cls = 'para'; G.player.resetRun(); G.weapons.equip(true); } 1"); for (const pg of P) await pg.eval(PLAY);
    await h.eval('G.game.waves = null; G.game.objective = null; G.enemies.clear(); setInterval(() => { if (window.__keep) G.Classes.state().fuel = 80; }, 20); 1');
    // up in the air, and there for as long as it takes
    const rise = "window.__keep = true; G.player.vel.y = 7; G.player.grounded = false; G.player.pos.y += 0.4; __k.add('jump'); 1", rp = '[...G.Coop.players.values()].find((q) => q.id === 0)';
    const SEE = `(() => { const r = ${rp}, F = []; G.scene.traverse((o) => { if (o.isMesh && o.visible && o.material.uniforms && o.material.uniforms.uA && o.material.uniforms.uFogD) { let q = o, v = true; while (q) { if (!q.visible) v = false; q = q.parent; } const w = o.getWorldPosition(new THREE.Vector3()); if (v && r && w.distanceTo(r.pos) < 3) F.push(o.material.uniforms.uK.value); } }); return [r ? r.jet | 0 : -1, F.length, r ? +(r._jtK || 0).toFixed(2) : 0, r ? r.cls : '']; })()`;
    await h.eval(rise); await sleep(800); const c = await ch.page(ORG + '&name=Cid'); P.push(c); await c.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 120000); await c.eval(PREP); await c.running(); await c.eval(PLAY); await sleep(700);
    const air = await h.eval('G.player.jet | 0'), s1 = await J(c, SEE); check(air > 0 && s1[0] > 0 && s1[1] === 4 && s1[2] > 0.9 && s1[3] === 'para', `come in while it burns: alight there too (${air}; ${s1})`);
    const shoot = async (pg, who) => {
      await h.eval('window.__keep = false; __k.clear(); 1'); await sleep(1500);
      await h.eval("(() => { G.enemies.clear(); const P = G.player, w = G.world, e0 = P.chestPos(); let at = null; for (let k = 0; k < 24 && !at; k++) { const y = k / 24 * 6.283, x = P.pos.x - Math.sin(y) * 9, z = P.pos.z - Math.cos(y) * 9, f = w.floorBelow(x, P.pos.y + 1.5, z); if (Math.abs(f - P.pos.y) < 1.5 && w.los(e0, new THREE.Vector3(x, f + 1, z))) at = new THREE.Vector3(x, f, z); } window.__e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, at || P.pos.clone(), { noSplit: true }); __e.maxHp = __e.hp = 1e6; __e.shield = __e.maxShield = 0; return 1; })()"); await sleep(1000);
      const AIM = "const P = G.player, d = __e.centerPos().sub(G.camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));";
      await pg.eval('__p.length = 0; 1'); await h.eval(`(() => { ${AIM} const s = P.skills.find((q) => q && q.id === 'sk_missile'); s.cd = 0; G.abilities.cast(s); return 1; })()`); await sleep(2200);
      const m = await pg.eval("__p.filter((q) => q === 'pa_missile').length"); await h.eval("(() => { const u = G.player.skills.find((q) => q && q.id === 'ult_bombrun'); u.cd = 0; G.abilities.castUlt(u); return 1; })()"); await sleep(800); const jt = await J(pg, SEE);
      await h.eval(`(() => { ${AIM} G.input.mouse[0] = true; return 1; })()`); await sleep(1300); await h.eval('G.input.mouse[0] = false; 1'); await sleep(900);
      const r = await pg.eval("__p.filter((q) => q === 'pa_rocket').length"), n = 12 - await h.eval('G.Para.bomb() ? G.Para.bomb().n : 12');
      check(m === 2 && r >= 2 && r === n, `${who}: both missiles (${m}), the rockets (${r} of ${n})`); check(jt[0] > 0 && jt[1] === 4, `and the pack in 爆撃 (${jt})`); await h.eval('if (G.Para.bomb()) G.Para.bomb().t = 0.01; 1'); await sleep(900);
    };
    await shoot(c, 'who came late');
    // ---- down, and watching (the guest is a paratrooper too: its own fuel is another)
    await g.eval("G.Classes.state().fuel = 23; G.game.dev = { god: false, speed: 1 }; { const p = G.player; p.revives = 0; p.invulnT = 0; p.stats.dodge = 0; p.os = 0; p.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); } 1");
    await g.until('G.player.dead === true', 6000); await g.until("document.documentElement.classList.contains('watching') && G.Coop.Watch.ready()", 8000).catch(() => {}); await sleep(500);
    const HUD = "(() => { const e = document.getElementById('jetfuel'), q = document.getElementById('jetgauge'), s = document.querySelector('#coop-spec b'); return [!!e && e.classList.contains('on'), e ? +e.querySelector('.jf-n').textContent : -1, !!q && q.classList.contains('on'), s ? s.textContent : '', Math.round(G.Classes.state().fuel)]; })()";
    if ((await J(g, HUD))[3] !== 'Ann') { await g.eval("window.dispatchEvent(new MouseEvent('mousedown', { button: 0 })); 1"); await sleep(1200); }
    const own0 = await g.eval('Math.round(G.Classes.state().fuel)'); await h.eval(rise); await sleep(1300); const s2 = await J(g, SEE), w = await J(g, HUD);
    check(w[3] === 'Ann' && s2[0] > 0 && s2[1] === 4, `watching: the pack alight (${s2}; ${w[3]})`); check(w[0] && Math.abs(w[1] - 80) <= 3 && w[2], `the fuel on the HUD is that of the one watched (${w})`); check(w[4] === own0, `one's own as it was (${w[4]} / ${own0})`);
    await shoot(g, 'who watches');
    await g.eval('G.game.dev = { god: true, speed: 1 }; G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); 1'); await g.until("!G.player.dead && !document.documentElement.classList.contains('watching')", 6000).catch(() => {}); await sleep(200);
    const b2 = await J(g, HUD); check(b2[0] && Math.abs(b2[1] - b2[4]) <= 2 && !(await g.eval("document.documentElement.classList.contains('watching')")), `up again: one's own fuel on the HUD (${b2})`);
    for (const [pg, n] of [[h, 'host'], [g, 'watcher'], [c, 'late one']]) check(!pg.errs.length, `no errors on the ${n} ` + pg.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
