'use strict';
// 作業用ロボット beside a sellsword and in the hall of descent (js/engrobot.js; js/rooms2.js, js/lobby.js). In an area: the sellsword stays clear of it, its gun and
// its blow pass the sellsword by, both strike a foe; in the hall: its gun and its blow on the range's targets, out of it, another class put on
// while you sit in it, and down on the lift sat in it - none of it left in the first area.
//   COOP_PORT=n [SHOT=folder] node tests/engrobot_places_test.js      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9737;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`)), shot = async (n) => { if (process.env.SHOT) await p.shot(path.join(process.env.SHOT, n + '.png')).catch(() => 0); };
    await p.eval(`window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume(0); G.game.debug = true;
      window.__ride = () => { const P = G.player, s = P.skills.find((q) => q && q.id === 'ult_robot'); s.cd = 0; G.abilities.castUlt(s); return G.EngRobot.riding(); };
      window.__left = () => { const E = G.EngRobot, P = G.player; return { on: E.riding(), bot: !!E.bot(), temp: P.temps.has('ult_robot'), size: +P.size.toFixed(2), hands: !!P.handsBlocked(), hud: !!document.querySelector('#eng-robot.on') }; };
      window.__look = (v) => { const P = G.player, dx = v.x - P.pos.x, dz = v.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(v.y - P.pos.y - P.eyeH, Math.hypot(dx, dz)); };
      G.ui.clearScreen(); G.save.data.settings.lastClass = G.player.cls = 'engineer'; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1`);
    const bare = (o) => !o.on && !o.bot && !o.temp && o.size < 1.03 && !o.hands && !o.hud;
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 90000); await p.running(undefined, 120000);
    await J("const GM = G.game; G.Run.field = () => 'grave'; GM.enterArea(2, 'combat'); return 1;"); await p.until('!G.game.transitioning && !G.game._warming', 90000); await sleep(1200);
    // ---- the sellsword
    const m0 = await J(`const P = G.player, GM = G.game; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; if (P.cls !== 'engineer') { P.cls = 'engineer'; P.resetRun(); G.weapons.equip(true); } GM.run.merc = { type: Object.keys(G.Rooms2.MERCS || { guard: 1 })[0], lv: 1, xp: 0, left: 8, downs: 0, dArea: GM.area }; G.Rooms2.spawnMerc(); return [!!G.Rooms2.mercAlly, GM.run.merc.type, __ride()];`);
    check(m0[0] && m0[2], 'a sellsword at your side, and into it ' + JSON.stringify(m0)); await p.gameFor(1.3);
    const m1 = await J(`const P = G.player, GM = G.game, al = G.Rooms2.mercAlly; window.__al = al; const f = P.forward().setY(0).normalize(); let d = 9; while (d > 4 && !G.world.los(P.pos.clone().setY(P.pos.y + 1.4), P.pos.clone().addScaledVector(f, d).setY(P.pos.y + 1.2))) d -= 1; const at = P.pos.clone().addScaledVector(f, d); at.y = G.world.floorBelow(at.x, at.y + 2, at.z); const def = G.ENEMIES.find((q) => !q.boss && !q.fly); const e = window.__e = G.enemies.spawn(def, 1, at, {}); e.hp = e.maxHp = 1e6; window.__by = { me: 0, al: 0, hurt: 0 }; const de = G.combat.damageEnemy; G.combat.damageEnemy = function (q, n, i) { if (i && i.src === 'ally') __by.al += n; else __by.me += n; return de.apply(this, arguments); }; window.__h0 = al.ent && al.ent.hp; window.__gap = 9; window.__iv = setInterval(() => { if (e.alive) { e.pos.copy(at); __look(at.clone().setY(at.y + 1)); } const a = G.Rooms2.mercAlly; if (a) __gap = Math.min(__gap, Math.hypot(a.ent.pos.x - P.pos.x, a.ent.pos.z - P.pos.z)); }, 8); return [d, Object.keys(al).slice(0, 30)];`);
    await p.eval('G.input.mouse[0] = true; 1'); await p.gameFor(2); await p.eval('G.input.mouse[0] = false; 1'); await shot('merc_in'); const g1 = await J('return __by;'); check(g1.me > 0, 'its gun on a foe, the sellsword about ' + JSON.stringify([m1[0], g1]));
    // the sellsword right before it
    await J("const P = G.player, a = G.Rooms2.mercAlly, f = P.forward().setY(0).normalize(); a.ent.pos.copy(P.pos).addScaledVector(f, 1.9); window.__mh = [a.ent.hp, a.hp, G.game.run.merc.hp]; G.game.dev.freeze = true; await new Promise((r) => setTimeout(r, 600)); window.__mh = [a.ent.hp, a.hp, G.game.run.merc.hp]; a.ent.pos.copy(P.pos).addScaledVector(f, 1.9); G.input.mouse[0] = true; return 1;"); await p.gameFor(0.3); await p.eval('G.input.mouse[0] = false; G.input.mpressed[2] = true; 1'); await p.gameFor(1.1); const m2 = await J("const a = G.Rooms2.mercAlly; return { was: __mh, is: [a.ent.hp, a.hp, G.game.run.merc.hp], dead: !!a.dead, gap: +__gap.toFixed(2), on: G.EngRobot.riding(), al: __by.al };"); check(!m2.dead && m2.on && JSON.stringify(m2.was) === JSON.stringify(m2.is), 'its gun and its blow pass the sellsword by ' + JSON.stringify(m2));
    await J('clearInterval(__iv); G.EngRobot.leave(); return 1;'); await p.gameFor(1); const l0 = await J('return __left();'); check(bare(l0), 'out of it ' + JSON.stringify(l0));
    // ---- the hall: the range
    await J("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); return 1;"); await sleep(600); const s0 = await J("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { speed: 1 }; G.Lobby.setClass('engineer'); const P = G.player, T = G.Lobby.dummies()[0]; P.pos.set(T.pos.x - 12, 0.02, T.pos.z); P.vel.set(0, 0, 0); window.__t = T; window.__hp0 = T.hp; window.__dd = 0; const de = G.combat.damageEnemy; G.combat.damageEnemy = function (q, n) { __dd += n; return de.apply(this, arguments); }; return [G.Lobby.active, P.cls, __ride()];"); check(s0[0] && s0[1] === 'engineer' && s0[2], 'in the hall, in it ' + JSON.stringify(s0));
    await p.gameFor(1.3); await J("__look(__t.pos.clone().setY(1)); G.input.mouse[0] = true; return 1;"); await p.gameFor(0.8); await p.eval('G.input.mouse[0] = false; 1'); await shot('range_gun'); const d1 = await p.eval('__dd'); check(d1 > 0, `its gun on a target (${d1.toFixed(0)})`);
    await p.gameFor(3); await J("const P = G.player, t = G.Lobby.dummies().find((d) => d.alive && !d.mover) || __t; P.pos.set(t.pos.x - 2.3, 0.02, t.pos.z); P.vel.set(0, 0, 0); __look(t.pos.clone().setY(1)); __dd = 0; G.input.mpressed[2] = true; return 1;"); await p.gameFor(1.1); const d2 = await p.eval('__dd'); check(d2 > 0, `its blow on a target (${d2.toFixed(0)})`); await shot('range_slam');
    await J("G.EngRobot.leave(); return 1;"); await p.gameFor(1); const l1 = await J('return __left();'); check(bare(l1), 'out of it there ' + JSON.stringify(l1));
    await J('return __ride();'); await p.gameFor(1.3); await J("G.Lobby.setClass('soldier'); return 1;"); await p.gameFor(0.8); const l2 = await J('return Object.assign(__left(), { cls: G.player.cls });'); check(bare(l2) && l2.cls === 'soldier', 'another class put on while you sit in it: none of it ' + JSON.stringify(l2));
    // ---- down on the lift, sat in it
    await J("G.Lobby.setClass('engineer'); const O = G.Lobby.LAYOUT.origin, L = G.Lobby.LAYOUT.lift; window.__f = G.Run.field; G.player.pos.set(L.x + O.x, 0.02, L.z + O.z); return __ride();"); const down = await p.until("!G.Lobby.active && G.game.area === 1", 40000).then(() => true, () => false); await p.running(undefined, 90000).catch(() => 0); await sleep(500); const l3 = await J('return __left();'); check(down && bare(l3), 'down on the lift sat in it: none of it in the first area ' + JSON.stringify(l3));
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 700));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
