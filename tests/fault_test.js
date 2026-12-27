'use strict';
// A fault in one part of the game stops that part, not the frame (js/util.js G.fault, game.js PARTS): with one of them throwing at every
// frame the player still moves, the parts after it still run, the picture is drawn; one foe that throws leaves the others going; a shot in
// the air that throws is taken off after a third of a second; a guardian that throws leaves the exits and the menus. Each is said once.
//   node tests/fault_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(`(async () => {
      const GM = G.game, P = G.player; GM.dev = { god: true, speed: 1 }; G.Run.field = () => 'hamlet'; GM.enterArea(8, 'combat');
      for (let i = 0; i < 300 && (GM.transitioning || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 1000));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // how the frames go over a while: the picture, the last part of a frame, the clock
      window.__F = async (ms) => { const u0 = G.ui.update; let ui = 0; G.ui.update = function () { ui++; return u0.apply(this, arguments); }; const n0 = G.renderer.info.render.frame, t0 = GM.time, c0 = GM.frameN; await wait(ms); G.ui.update = u0; return { drawn: G.renderer.info.render.frame - n0, ui, t: GM.time - t0, n: GM.frameN - c0 }; };
      window.__said = () => [...document.querySelectorAll('#fatal div')].map((d) => d.textContent.slice(0, 60)); return 1; })()`);
    const errs0 = p.errs.length;
    check(errs0 === 0, 'nothing wrong before ' + p.errs.join(' | ').slice(0, 200));
    const whole = (f) => f.n > 5 && f.drawn >= f.n && f.ui >= f.n - 1 && f.t > 0.1;
    // (an area just entered is still being readied for a while, and the picture may stand for a second or two after: counted once it goes)
    let r = null; for (let i = 0; i < 40 && !(r && whole(r)); i++) r = await p.eval('__F(1200)');
    check(whole(r), 'as it is: ' + JSON.stringify(r));
    // a part in the middle of the frame, the player's own, the foes' as a whole
    for (const [o, k] of [['G.Fields', 'update'], ['G.player', 'update'], ['G.enemies', 'update'], ['G.fx', 'update'], ['G.abilities', 'update']]) {
      r = await p.eval(`(async () => { const o = ${o}, own = Object.prototype.hasOwnProperty.call(o, '${k}'), f = o.${k}, n0 = G.faults; o.${k} = () => { throw new Error('test ${o}'); }; let r = null; for (let i = 0; i < 12; i++) { r = await __F(900); if (r.n > 5) break; } if (own) o.${k} = f; else delete o.${k}; r.faults = G.faults - n0; r.said = __said().filter((t) => t.includes('test ${o}')).length; return r; })()`);
      check(whole(r) && r.faults >= r.n - 2 && r.said === 1, `${o}.${k} throws at every frame: the rest goes on, said once ` + JSON.stringify(r));
    }
    // one foe of two
    r = await p.eval(`(async () => { const E = G.enemies, P = G.player, DEF = G.ENEMY_BY_ID.skeleton || Object.values(G.ENEMY_BY_ID)[0]; E.clear();
      const a = E.spawn(DEF, 6, P.pos.clone().add(G.U.V(3, 0, -8)), { noReward: true }), b = E.spawn(DEF, 6, P.pos.clone().add(G.U.V(-3, 0, -8)), { noReward: true }); await new Promise((r) => setTimeout(r, 400));
      let na = 0, nb = 0; const u = b.update; b.update = () => { nb++; throw new Error('test foe'); }; const ua = a.update; a.update = function () { na++; return ua.apply(this, arguments); };
      const f = await __F(1000), hp = b.hp; G.combat.damageEnemy(b, 1e6, { src: 'gun' }); await new Promise((r) => setTimeout(r, 200));
      return Object.assign(f, { na, nb, dead: !b.alive || b.hp <= 0 || b.hp < hp }); })()`);
    check(whole(r) && r.na > 5 && r.nb > 5 && r.dead, 'one foe throws: the other goes on, and it can still be shot ' + JSON.stringify(r));
    // a shot in the air
    r = await p.eval(`(async () => { const C = G.combat, P = G.player, n0 = C.projectiles.length; C.spawnProjectile({ kind: 'soul', pos: P.eye ? P.eye() : P.pos.clone().setY(P.pos.y + 1.6), vel: G.U.V(0, 0.4, 0), owner: 'player', dmg: 1, radius: 0.3, life: 9, info: { src: 'buff' } });
      const p = C.projectiles[C.projectiles.length - 1]; Object.defineProperty(p, 'owner', { get() { throw new Error('test shot'); } }); const f = await __F(1500); return Object.assign(f, { left: C.projectiles.includes(p), bad: p._bad }); })()`);
    check(whole(r) && !r.left && r.bad === 20, 'a shot throws: taken off after 20 frames ' + JSON.stringify(r));
    // the guardian
    r = await p.eval(`(async () => { const GM = G.game; GM.enterArea(7, 'boss'); for (let i = 0; i < 400 && (GM.transitioning || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 100));
      if (!G.bosses.active) { G.bosses.startArea(GM.area, G.world); await new Promise((r) => setTimeout(r, 1500)); }
      const b = G.bosses.active; if (!b) return { none: 1 }; b.update = () => { throw new Error('test guardian'); }; const f = await __F(1200); G.InvUI.open && G.InvUI.open(); await new Promise((r) => setTimeout(r, 500)); f.menu = GM.state; G.InvUI.close && G.InvUI.close(); delete b.update; return f; })()`);
    check(!r.none && whole(r) && r.menu === 'inv', 'a guardian throws: the frame goes on, the menus open ' + JSON.stringify(r));
    const odd = p.errs.slice(errs0).filter((e) => !/test (G\.|foe|shot|guardian)/.test(e)); check(!odd.length, 'nothing else ' + odd.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { fails.push('broke off'); console.log('FAIL broke off: ' + (e.stack || e)); }
  await ch.close(); srv.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nall fine'); process.exit(fails.length ? 1 : 0);
})();
