'use strict';
// 無尽 (y_eternal), the gun kept in check by its heat (js/weapons.js W.HEAT): no magazine and no reload; 10 s of unbroken fire overheats it,
// an overheated gun will not fire for 3 s, let go it is cold in 4 s, fired in bursts it never overheats; it cools in the holster; the
// HUD shows its heat in place of the rounds; nothing fits its magazine socket; the boons of an empty reload go off when it overheats.
// All timed by the game's clock (G.game.step), the trigger held through the input's own state.
//   node tests/heat_test.js          (COOP_PORT=n: its server on n, its browser on n + 1000)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9893;

const PAGE = `
window.T = {
  face() {
    const P = G.player, o = P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); let best = -1, by = 0;
    for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8, h = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = h ? h.t : 40; if (t > best) { best = t; by = y; } }
    P.yaw = by; P.pitch = 0; return best;
  },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); },
  // the guns in hand: the heat gun first, a plain machine gun second
  arm() { const P = G.player, W = G.weapons, a = W.make('y_eternal'), b = W.make(G.WEAPONS.find((d) => d.arch === 'lmg' && !d.trait).id); P.weapons = [a, b]; P.wIdx = 0; P.meleeMode = false; W.equip(true); W.switchT = 0; if (W.melee) W.melee.show(false); return a; },
  shots: 0, reloads: [], ends: 0,
  hook() {
    const W = G.weapons, s0 = W.shoot; W.shoot = function () { T.shots++; return s0.apply(this, arguments); };
    const em = G.buffs.emit; G.buffs.emit = function (k, c) { if (k === 'onReload') T.reloads.push(!!(c && c.empty)); if (k === 'onReloadEnd') T.ends++; return em.apply(this, arguments); };
  },
  hold(on) { G.input.mouse[0] = !!on; },
  // steps of 1/60 s until cond() or max seconds; the game time it took
  until(cond, max) { const t0 = G.game.time; for (let i = 0; i < max * 60 && !cond(); i++) G.game.step(1 / 60, 1); return G.game.time - t0; },
  step(sec) { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) G.game.step(1 / 60, 1); },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.eval(PAGE);
    await J(p, `const GM = G.game; G.ui.clearScreen && G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; T.face(); T.clean(); T.hook(); T.arm(); T.step(0.5); return 1;`);

    // ---------------- the numbers, in one place
    const H = await J(p, `return G.weapons.HEAT;`);
    check(H.FILL === 10 && H.COOL === 4 && H.LOCK === 3, `W.HEAT: 10 s to overheat, 4 s to cool, 3 s locked (${JSON.stringify(H)})`);

    // ---------------- 10 s of fire overheats it (about 125 rounds); no round leaves the magazine, no reload
    const a = await J(p, `const W = G.weapons, w = G.player.weapon, mag0 = w.mag; T.shots = 0; T.reloads.length = 0; T.hold(true);
      T.until(() => T.shots > 0, 1); const t0 = G.game.time, n0 = T.shots;
      const dt = T.until(() => w.overheat > 0, 13);
      T.ra = { dt, shots: T.shots - n0 + 1, heat: w.heat, over: w.overheat, mag0, mag: w.mag, full: W.stats(w).mag, reloading: w.reloading, reloads: T.reloads.slice() };
      // (on at once in the same call: between two calls the page's own frames would run the lock's clock)
      const e0 = T.ends, n1 = T.shots;
      const half = T.until(() => w.overheat < 1.5, 3); const midHeat = w.heat, midShots = T.shots - n1;
      // (counted to the last frame it is locked: the frame the lock ends, it fires at once)
      let shotsLocked = 0, heat0 = 1; const rest = T.until(() => { if (!(w.overheat > 0)) return true; shotsLocked = T.shots - n1; heat0 = w.heat; return false; }, 3);
      const firstAgain = T.until(() => T.shots > n1, 0.5); T.hold(false);
      T.rb = { locked: half + rest, midHeat, midShots, shotsLocked, heat0, firstAgain, ends: T.ends - e0 };
      return T.ra;`);
    const b = await J(p, `return T.rb;`);
    check(Math.abs(a.dt - 10) < 0.15, `unbroken fire overheats it in 10 s by the game's clock (${a.dt.toFixed(3)} s)`);
    check(a.shots >= 122 && a.shots <= 127, `about 125 rounds before it overheats (${a.shots})`);
    check(a.mag === a.mag0 && a.mag === a.full && !a.reloading, `no round left the magazine and no reload began (${a.mag0} -> ${a.mag} of ${a.full}, reloading ${a.reloading})`);
    check(a.reloads.length === 1 && a.reloads[0] === true, `overheating is an empty reload to the boons, once (${JSON.stringify(a.reloads)})`);

    // ---------------- overheated: it will not fire, held or pulled; ready again in 3 s, its heat gone
    check(Math.abs(b.locked - 3) < 0.05, `overheated it stays locked 3 s (${b.locked.toFixed(3)} s)`);
    check(b.midShots === 0 && b.shotsLocked === 0, `no shot while it is overheated, the trigger held (${b.shotsLocked})`);
    check(Math.abs(b.midHeat - 0.5) < 0.03 && b.heat0 < 0.01, `its heat runs down to nothing over the lock (half way ${b.midHeat.toFixed(3)}, its last locked frame ${b.heat0.toFixed(4)})`);
    check(b.firstAgain < 0.1, `ready again, it fires at once with the trigger held (${b.firstAgain.toFixed(3)} s)`);
    check(b.ends === 1, `the cooled gun is a reload done to the boons, once (${b.ends})`);
    // (a pull while locked: no shot)
    const b2 = await J(p, `const w = G.player.weapon; T.hold(true); T.until(() => w.overheat > 0, 13); T.hold(false); T.step(0.2); const n0 = T.shots;
      for (let i = 0; i < 5; i++) { G.input.mpressed[0] = true; T.step(0.1); } const pulled = T.shots - n0; T.until(() => !(w.overheat > 0), 4); return { pulled };`);
    check(b2.pulled === 0, `pulls on an overheated gun fire nothing (${b2.pulled})`);

    // ---------------- let go: from full heat to cold in 4 s
    const c = await J(p, `const w = G.player.weapon; T.hold(false); T.step(0.2); w.heat = 1; w.heatShotT = -99; w.overheat = 0;
      const half = T.until(() => w.heat <= 0.5, 5); const all = half + T.until(() => w.heat <= 0, 5); return { half, all };`);
    check(Math.abs(c.all - 4) < 0.05 && Math.abs(c.half - 2) < 0.05, `let go, full heat is gone in 4 s, half of it in 2 s (${c.all.toFixed(3)} s, ${c.half.toFixed(3)} s)`);

    // ---------------- fired in bursts with pauses it never overheats
    const d = await J(p, `const w = G.player.weapon, n0 = T.shots; let top = 0, over = false;
      for (let k = 0; k < 10; k++) { T.hold(true); for (let i = 0; i < 120; i++) { G.game.step(1 / 60, 1); top = Math.max(top, w.heat); if (w.overheat > 0) over = true; } T.hold(false); T.step(1); }
      return { shots: T.shots - n0, top, over };`);
    check(!d.over && d.shots > 230, `2 s bursts with 1 s pauses for 30 s: never overheats (${d.shots} rounds, top heat ${d.top.toFixed(2)})`);

    // ---------------- the reload key does nothing; nothing fits its magazine socket
    const e = await J(p, `const W = G.weapons, w = G.player.weapon; T.hold(false); T.step(0.2); W.startReload(w, W.stats(w)); const r1 = w.reloading;
      const ext = G.ATT_BY_ID.g_ext, plain = G.player.weapons[1];
      return { r1, noMag: G.ATTACHMENTS.filter((x) => x.slot === 'mag').every((x) => !G.attOk(x, w)), plainExt: G.attOk(ext, plain), optic: G.attOk(G.ATT_BY_ID.o_reddot, w) };`);
    check(!e.r1, `a reload asked for does not begin (${e.r1})`);
    check(e.noMag && e.plainExt && e.optic, `no magazine part fits it (a plain machine gun still takes one; its other sockets as before) (${JSON.stringify(e)})`);

    // ---------------- a magazine's share put back is that share of heat taken off; none while it is locked
    const f = await J(p, `const w = G.player.weapon; w.heat = 0.6; w.heatShotT = G.game.time + 99; G.combat.refill(0.2); const a = w.heat; G.combat.refillN(25); const b = w.heat; w.heatShotT = -99;
      w.overheat = 2; w.heat = 0.66; G.combat.refill(1); const c = w.heat; w.overheat = 0; w.heat = 0; return { a, b, c };`);
    check(Math.abs(f.a - 0.4) < 1e-6 && f.b < f.a && Math.abs(f.c - 0.66) < 1e-6, `C.refill / refillN take heat off, not while overheated (${f.a.toFixed(3)}, ${f.b.toFixed(3)}, ${f.c})`);

    // ---------------- the HUD: its heat in place of the rounds; another gun: the rounds again; overheated: 過熱
    const g = await J(p, `const W = G.weapons, w = G.player.weapon; w.heat = 0.8; w.heatShotT = G.game.time + 99; T.step(0.1);
      const el = document.getElementById('heat-gauge'), am = document.getElementById('ammo'), arc = document.getElementById('heat-arc');
      const s1 = { gauge: !!el && el.style.display !== 'none', ammo: am.style.display, w: el && el.querySelector('.hg-bar i').style.width, arc: arc && arc.style.opacity };
      const fill = el.querySelector('.hg-bar i'); W.overheat(w); T.step(0.2); const s2 = { txt: el.querySelector('.hg-s').textContent, over: el.classList.contains('over'), same: fill === el.querySelector('.hg-bar i') && el === document.getElementById('heat-gauge') };
      T.until(() => !(w.overheat > 0), 4); w.heatShotT = -99;
      W.switchTo(1); T.until(() => !(W.switchT > 0), 1); T.step(0.1); const s3 = { gauge: el.style.display, ammo: am.style.display, arc: arc.style.opacity };
      W.switchTo(0); T.until(() => !(W.switchT > 0), 1); T.step(0.1);
      return { s1, s2, s3 };`);
    check(g.s1.gauge && g.s1.ammo === 'none' && g.s1.w === '80%' && g.s1.arc === '1', `in hand: the heat bar in place of the rounds, at its heat, and the arc by the crosshair while hot (${JSON.stringify(g.s1)})`);
    check(g.s2.txt === '過熱' && g.s2.over && g.s2.same, `overheated: 過熱 on the bar, the same nodes kept (${JSON.stringify(g.s2)})`);
    check(g.s3.gauge === 'none' && g.s3.ammo === '' && g.s3.arc === '0', `another gun in hand: the rounds again, no bar, no arc (${JSON.stringify(g.s3)})`);

    // ---------------- it cools in the holster; its overheat runs out there too
    const h = await J(p, `const W = G.weapons, a = G.player.weapons[0]; a.heat = 0.8; a.heatShotT = -99; W.switchTo(1); T.step(1); const k1 = a.heat; T.step(3.3); const k2 = a.heat;
      W.overheat(a); T.step(3.1); const o = a.overheat; W.switchTo(0); T.until(() => !(W.switchT > 0), 1); return { k1, k2, o };`);
    check(Math.abs(h.k1 - 0.55) < 0.03 && h.k2 === 0 && h.o === 0, `put away it cools as fast, and its lock runs out (${h.k1.toFixed(3)}, ${h.k2}, lock left ${h.o})`);

    // ---------------- seen: the barrel's glow follows its heat; its overheating made plain
    const m = await J(p, `const w = G.player.weapon; w.heat = 0.9; w.heatShotT = G.game.time + 99; T.step(0.6); const s = G.MythicStage.state(), vm = G.MythicStage._vm();
      const r = { heat: s.heat, glow: vm.glow.visible, barrel: vm.barrel.filter((x) => x.visible).length }; w.heat = 0; w.heatShotT = -99; T.step(0.5); return Object.assign(r, { st: G.MythicStage.state().heatEv, cold: vm.glow.visible });`);
    check(m.heat > 0.85 && m.glow && m.barrel >= 2 && !m.cold, `hot, the barrel glows along its length; cold, it does not (${JSON.stringify(m)})`);
    check(m.st && m.st.over >= 3 && m.st.ready >= 2 && m.st.deny >= 1, `overheating, coming ready and a pull while locked each made plain (${JSON.stringify(m.st)})`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nHEAT TEST FAILED (${fails.length})` : '\nHEAT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
