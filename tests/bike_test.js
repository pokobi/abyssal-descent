'use strict';
// 二輪兵 in the game itself (js/bike.js): on and off the machine, each of its blows on a foe before it, a guardian, a thing that breaks; its gauge; what
// puts it down (an area's end, a wait over, a death); the run put down and taken up again; the hall of descent; the phone's buttons.
//   COOP_PORT=n [SHOT=folder] node tests/bike_test.js [phone]      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9747, PHONE = process.argv[2] === 'phone';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${PHONE ? 'mobile' : 'pc'}=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`)), shot = async (n) => { if (process.env.SHOT) await p.shot(path.join(process.env.SHOT, (PHONE ? 'm_' : '') + n + '.png')).catch(() => 0); };
    await p.eval(`window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume(0); G.game.debug = true; G.ui.clearScreen(); G.save.data.settings.lastClass = G.player.cls = 'rider'; G.game.startRun({ id: 'normal', lv: 0 }, 0);
      window.__k = (k, on) => { const c = G.BIND[k][0]; if (on) { if (!G.input.keys[c]) G.input.pressed[c] = true; G.input.keys[c] = true; } else G.input.keys[c] = false; };
      window.__up = () => { for (const k of Object.keys(G.BIND)) __k(k, 0); G.input.mouse[0] = G.input.mouse[2] = false; };
      window.__sk = (id) => { const s = G.player.skills.find((q) => q && q.id === id); s.cd = 0; G.abilities.cast(s); return G.Bike.on(); };
      window.__foe = (d, id) => { const P = G.player, E = G.enemies; if (window.__e && __e.alive) __e.pos.set(0, -400, 0); const f = P.forward().setY(0).normalize(), at = P.pos.clone().addScaledVector(f, d); window.__e = E.spawn(G.ENEMY_BY_ID[id || 'brute_normal'], 5, at, { noSplit: true }); __e.maxHp = __e.hp = 1e7; __e.shield = __e.maxShield = 0; __e.pos.copy(at); clearInterval(window.__pin); const e = __e; window.__pin = setInterval(() => { if (!e.alive || e !== __e) return; e.pos.x = at.x; e.pos.z = at.z; if (e.vel) e.vel.set(0, 0, 0); }, 16); return 1; };
      window.__lost = () => Math.round(1e7 - __e.hp); 1`);
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 90000); await p.running(undefined, 120000);
    await J("G.Run.field = () => 'grave'; G.game.enterArea(2, 'combat'); return 1;"); await p.until('!G.game.transitioning && !G.game._warming', 90000); await sleep(1200);
    await J(`const P = G.player, GM = G.game, w = G.world; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.waves = null; GM.objective = null; G.enemies.clear(); if (P.cls !== 'rider') { P.cls = 'rider'; P.resetRun(); G.weapons.equip(true); }
      let best = null; for (let i = 0; i < 300; i++) { const c = w.randomOpenCell(new G.RNG(i + 3)); if (!c) continue; const y = w.floorBelow(c.x, (c.y || 0) + 3, c.z); if (y < -50) continue; for (let a = 0; a < 6.2; a += 0.5) { const h = w.raycast(G.U.V(c.x, y + 0.7, c.z), G.U.V(-Math.sin(a), 0, -Math.cos(a)), 30), s = h ? h.t : 30; if (!best || s > best.s) best = { s, x: c.x, y, z: c.z, a }; } }
      window.__home = () => { P.pos.set(best.x, best.y + 0.01, best.z); P.vel.set(0, 0, 0); P.yaw = best.a; P.pitch = 0; G.Classes.state().core = 100; }; __home(); return 1;`);
    const kit = await J("const P = G.player; return [P.cls, P.skills.map((s) => s && s.id), P.weapons.map((w) => w && w.def.id), P.stats.maxHp, !!document.querySelector('#rdcore.on')];");
    check(kit[1].includes('sk_ride') && kit[1].includes('ult_meteorride') && kit[2].includes('r_judge') && kit[4], 'sets out with its own, the gauge up ' + JSON.stringify(kit));
    const on = await J("return __sk('sk_ride');"); await p.gameFor(0.6); const g1 = await J("const e = document.getElementById('rdgauge'); return [G.Bike.st().k, !!e && e.classList.contains('on'), getComputedStyle(document.querySelector('#crosshair')).opacity];");
    check(on && g1[0] === 'ride' && g1[1], 'on the machine, the arc by the sights ' + JSON.stringify(g1)); await shot('on');
    if (PHONE) {
      const face = () => J("const b = (id) => { const e = document.querySelector('.mb[data-id=' + id + '] .mi'); return e ? e.innerHTML.length : -1; }; return [b('fire'), b('ads'), b('reload'), b('crouch')];");
      const a = await face(); await J("G.Bike.off('key'); return 1;"); await p.gameFor(0.6); const b = await face(); check(['0', '1', '2'].every((i) => a[i] > 0 && a[i] !== b[i]), 'the fire, sights and reload buttons have faces of their own on it ' + a + ' / ' + b); await shot('foot');
    } else {
      // ---- each blow
      const blow = async (n, d, js, secs, lo) => { await J(`__up(); if (G.Bike.on()) G.Bike.off('key'); __home(); if (!G.Bike.on()) __sk('sk_ride'); return 1;`); await p.gameFor(0.5); await J(`__foe(${d}); return 1;`); await p.gameFor(1.3); await J('G.Classes.state().core = 100; return 1;'); // (a foe just come is not struck)
        await J(js + '; return 1;'); await p.gameFor(secs); await J('__up(); return 1;'); const l = await J('return __lost();'); check(l >= lo, `${n}: ${l}`); await p.gameFor(0.4); };
      await blow('殴打', 2.4, 'G.input.mouse[0] = G.input.mpressed[0] = true', 0.4, 100);
      await blow('突進', 9, 'G.input.mouse[2] = true; setTimeout(() => { G.input.mouse[0] = G.input.mpressed[0] = true; }, 150)', 0.9, 200);
      await blow('体当たり', 7, "__k('forward', 1); __k('sprint', 1)", 1, 80);
      await blow('足払い', 5, "__k('forward', 1); setTimeout(() => __k('crouch', 1), 150); setTimeout(() => { G.input.mouse[0] = G.input.mpressed[0] = true; }, 450)", 1, 150);
      await blow('落下攻撃', 3, "__k('jump', 1); setTimeout(() => { __k('jump', 0); __k('crouch', 1); }, 420)", 1.2, 180);
      // (by the game's own clock, not the wall's: on a busy machine the second press came before the aim)
      { await J(`__up(); if (G.Bike.on()) G.Bike.off('key'); __home(); if (!G.Bike.on()) __sk('sk_ride'); return 1;`); await p.gameFor(0.5); await J('__foe(9); return 1;'); await p.gameFor(1.3); await J("G.Classes.state().core = 100; G.player.pitch = -0.5; __sk('ult_meteorride'); return 1;"); await p.gameFor(0.9);
        await J('const P = G.player, d = __e.pos.clone().sub(G.camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); return 1;'); await p.gameFor(0.3);
        const at = () => J("const b = G.player.bike, r = (v) => v && [v.x, v.y, v.z].map((q) => +q.toFixed(1)); return [b && b.k, r(G.player.pos), r(__e.pos), __e.alive, r(b && b.ult && (b.ult.to || b.ult.spot))];"), a = await at(); await J("__sk('ult_meteorride'); return 1;"); await p.gameFor(1.2); const l = await J('return __lost();'); check(l >= 1500, `大跳躍: ${l} ${JSON.stringify(a)} ${JSON.stringify(await at())}`); await p.gameFor(0.4); }
      await shot('after');
      // ---- a counter and a word with somebody, from the saddle: nothing runs on behind the screen, and it rides on after
      for (const [n, js, nokey] of [['the counter', 'G.Pawn._top = {}; G.Pawn.open()', true], ['a talk', "G.Areas.talk({ pos: G.player.pos.clone(), ev: { name: 'x', title: 'x', icon: '🔧', desc: 'x', text: 'x', opts: () => [{ icon: '↩', label: 'x', onPick: () => {} }] } })"]]) {
        await J("__up(); if (G.Bike.on()) G.Bike.off('key'); __home(); __sk('sk_ride'); return 1;"); await p.gameFor(0.6); await J('G.Classes.state().core = 80; return 1;'); await J(js + '; return 1;'); await sleep(500);
        const a = await J((nokey ? '' : "__k('forward', 1); G.input.mouse[0] = G.input.mpressed[0] = true; ") + "return [G.game.state, G.Bike.on(), G.Bike.core(), G.player.pos.x, G.player.pos.z];"); await sleep(900);
        const b = await J("__up(); return [G.game.state, G.Bike.on(), G.Bike.core(), G.player.pos.x, G.player.pos.z];"); await J("G.ui.clearScreen(); G.game.state = 'playing'; return 1;"); await p.gameFor(0.3);
        const c = await J("__k('forward', 1); return [G.Bike.on(), G.player.pos.x, G.player.pos.z];"); await p.gameFor(0.5); const d = await J('__up(); return [G.Bike.on(), G.player.pos.x, G.player.pos.z];');
        check(a[0] !== 'playing' && b[1] && (a[0] === 'inv' || Math.abs(a[2] - b[2]) < 0.5) && Math.hypot(a[3] - b[3], a[4] - b[4]) < 0.3 && d[0] && Math.hypot(c[1] - d[1], c[2] - d[2]) > 1, `${n} from the saddle: still, then on ${JSON.stringify([a, b, c, d])}`);
      }
      // ---- what puts it down
      await J("if (G.Bike.on()) G.Bike.off('key'); __home(); __sk('sk_ride'); return 1;"); await p.gameFor(0.5); await J("G.Classes.state().core = 1; return 1;"); await p.gameFor(0.8); check(await p.eval('!G.Bike.on()'), 'the core run out: off it');
      await J("__home(); __sk('sk_ride'); return 1;"); await p.gameFor(0.5); await J("G.Classes.state().core = 73; G.game.enterArea(3, 'combat'); return 1;"); await p.until('!G.game.transitioning && !G.game._warming', 90000); await sleep(800);
      const nx = await J('return [G.Bike.on(), Math.round(G.Bike.core()), G.player.height, G.Arrival && G.Arrival.active ? 1 : 0];'); check(!nx[0] && nx[1] > 60 && nx[2] > 1.7, 'the next area: on foot, what was in the core kept ' + JSON.stringify(nx));
      // ---- a guardian's room
      await J("G.game.enterArea(5, 'boss'); return 1;"); await p.until('!G.game.transitioning && !G.game._warming', 90000); await sleep(1500);
      await J("const P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.copy(G.game.hallSpot(G.world)); P.vel.set(0, 0, 0); G.game.engage(); return 1;"); await p.until('!!G.bosses.active', 30000).catch(() => 0); await sleep(4000);
      const bs = await J("const P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; const b = (G.bosses.active && G.bosses.active.ent) || G.bosses.active || G.enemies.list.find((e) => e.boss && e.alive); G.game.bossEngaged = true; if (!b) return ['no guardian']; G.Classes.state().core = 50; window.__b = b; window.__b0 = b.hp + (b.shield || 0); return [(b.def && b.def.name) || b.name, b.hp];");
      await J("if (!window.__b) return 0; const P = G.player, c = __b.pos, d = (__b.radius || 1) + 1.6, a = P.pos.clone().sub(c).setY(0).normalize(); P.pos.set(c.x + a.x * d, G.world.floorBelow(c.x + a.x * d, c.y + 1.5, c.z + a.z * d) + 0.02, c.z + a.z * d); P.yaw = Math.atan2(a.x, a.z); P.pitch = 0; G.Classes.state().core = 90; __sk('sk_ride'); return 1;"); await p.gameFor(0.45); await J("if (!window.__b) return 0; const P = G.player, c = __b.pos; P.yaw = Math.atan2(P.pos.x - c.x, P.pos.z - c.z); G.input.mouse[0] = G.input.mpressed[0] = true; return 1;"); await p.gameFor(1.2); await J('__up(); return 1;');
      const bh = await J('return window.__b ? Math.round(__b0 - __b.hp - (__b.shield || 0)) : -1;'); check(bh > 0, `a guardian struck ${JSON.stringify(bs)}: ${bh}`); await shot('boss');
      // ---- put down and taken up again
      const sv = await J("if (!G.Bike.on()) __sk('sk_ride'); G.Classes.state().core = 64; const o = G.Classes.keep ? G.Classes.keep() : null; return o && o.co;"); check(sv === undefined || sv === null || sv === 64, 'the core in what is kept: ' + sv);
      // ---- dead on it
      await J("const P = G.player; if (!G.Bike.on()) { G.Classes.state().core = 60; __sk('sk_ride'); } return 1;"); await p.gameFor(0.5); await J("G.game.dev.god = false; const P = G.player; P.phoenixUsed = true; P.hp = 1; G.combat.damagePlayer(1e6, { src: 'enemy', fixed: true }); return 1;"); await p.gameFor(0.5).catch(() => 0); await sleep(600);
      const dd = await J('return [!!G.player.dead, G.Bike.on()];'); check(dd[0] && !dd[1], 'dead: off it ' + JSON.stringify(dd));
      // ---- the hall: the range, nothing used up
      await J("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); return 1;"); await sleep(800); await J("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { speed: 1 }; G.Lobby.setClass('rider'); const P = G.player, T = G.Lobby.dummies()[0]; P.pos.set(T.pos.x - 2.4, 0.02, T.pos.z); P.vel.set(0, 0, 0); P.yaw = -Math.PI / 2; P.pitch = 0; window.__dd = 0; const d0 = G.combat.damageEnemy; G.combat.damageEnemy = function (e, d, o) { const r = d0.apply(this, arguments); if (G.Lobby.dummies().includes(e)) __dd += d; return r; }; return __sk('sk_ride');");
      await p.gameFor(0.6); await J("G.input.mouse[0] = G.input.mpressed[0] = true; return 1;"); await p.gameFor(0.5); await J('__up(); return 1;'); const ld = await J('return [Math.round(__dd), G.Bike.on()];'); check(ld[0] > 0 && ld[1], 'the hall: a target struck ' + JSON.stringify(ld)); await shot('hall');
      await J("G.Lobby.setClass('soldier'); return 1;"); await p.gameFor(0.6); const l2 = await J("return [G.Bike.on(), !!document.querySelector('#rdcore.on'), !!document.querySelector('#rdgauge.on')];"); check(!l2[0] && !l2[1] && !l2[2], 'another class put on: none of it left ' + JSON.stringify(l2));
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 900));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
