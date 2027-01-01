'use strict';
// The mythic arms' presentation (js/mythic_stage.js): a shaft of light where one lies, the moment it is picked up, what clings to it in
// the hand and the HUD's frame, its own shot, its effect made plain, its own death for what it kills, the draw and the inspect - and
// none of it for a plain arm. All 14 (10 guns, 4 melee) are held and the guns fired once each.
//   node tests/mythic_stage_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

const GUNS = ['y_midas', 'y_echo', 'y_maw', 'y_hive', 'y_ruin', 'y_hasso', 'y_eternal', 'y_moon', 'y_crown', 'y_tide', 'y_storm'];
const MELEE = ['m_devour', 'm_midas', 'm_kusanagi', 'm_abyss'];

const PAGE = `
window.T = {
  // a dummy foe dz m straight ahead that never moves, facing you
  mk(dz, hp) {
    const P = G.player, f = new THREE.Vector3(-Math.sin(T.yaw), 0, -Math.cos(T.yaw));
    const pos = P.pos.clone().addScaledVector(f, dz);
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, pos, { noSplit: true });
    e.maxHp = e.hp = hp || 1e6; e.shield = e.maxShield = 0; const up = e.update; e.update = function (dt) { if (this.dying) return up.call(this, dt); }; e.state = 'chase';
    e.yaw = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z); e.model.group.rotation.y = e.yaw;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    return e;
  },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); },
  face() {
    const P = G.player, o = P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); let best = -1, by = 0;
    for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8, h = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = h ? h.t : 40; if (t > best) { best = t; by = y; } }
    T.yaw = P.yaw = by; P.pitch = 0; return best;
  },
  step(sec) { const n = Math.max(1, Math.round(sec / 0.02)); G.game.step(0.02, n); },
  gun(id, draw) { const P = G.player, W = G.weapons, w = W.make(id); w.mag = 99; P.weapons = [w]; P.wIdx = 0; P.meleeMode = false; W.equip(!draw); if (W.melee) W.melee.show(false); return w; },
  melee(id) { const P = G.player; P.melee = G.weapons.makeMelee(id); G.weapons.setMelee(); P.meleeMode = true; G.weapons.ms.draw = null; return P.melee; },
  fire(w) { const P = G.player, W = G.weapons, sp0 = W.currentSpread; P.pitch = 0; P.yaw = T.yaw; W.currentSpread = () => 0; try { W.shoot(w, W.stats(w)); } finally { W.currentSpread = sp0; P.pitch = 0; P.yaw = T.yaw; } },
  kill(e, info) { G.combat.damageEnemy(e, 1e9, Object.assign({ src: 'bullet', weapon: G.player.weapon, pos: e.centerPos(), dir: new THREE.Vector3(-Math.sin(T.yaw), 0, -Math.cos(T.yaw)) }, info || {})); return !e.alive; },
  drop(id, d) { const P = G.player, f = new THREE.Vector3(-Math.sin(T.yaw), 0, -Math.cos(T.yaw)); const it = G.Inv.make(G.MELEE_BY_ID[id] ? 'melee' : 'gun', id, 1, { gun: {} }); G.Inv.dropToGround(it, P.pos.clone().addScaledVector(f, d)); return G.Inv.ground[G.Inv.ground.length - 1]; },
  st() { return G.MythicStage.state(); },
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
    check(await J(p, `return !!G.MythicStage && typeof G.MythicStage.state === 'function';`), 'G.MythicStage is loaded');
    await J(p, `const GM = G.game; GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; T.face(); T.clean(); T.step(0.3); return 1;`);
    const plainId = await J(p, `const d = G.WEAPONS.find((w) => !w.mythic && w.rarity === 'common' && !w.flame) || G.WEAPONS.find((w) => !w.mythic); return d.id;`);

    // ---------------- found: a shaft of light on the ground; none for a plain arm
    const f = await J(p, `T.drop('y_midas', 8); T.drop('${plainId}', 6); T.step(3); return T.st();`);
    check(f.beaconsNow === 1 && f.beaconIds.includes('y_midas') && f.beaconSrc.includes('ground'), `a mythic on the ground has its shaft of light, a plain one none (${f.beaconsNow}: ${f.beaconIds} from ${f.beaconSrc})`);
    check(f.beaconDisp >= 1, `the mythic floats over its mark (${f.beaconDisp})`);
    check(f.reveals >= 1, `seen from where you stand it is revealed once (${f.reveals})`);

    // ---------------- picked up: time slows, a big name, then all of it gone
    const pu = await J(p, `const gr = G.Inv.ground.find((g) => g.it && g.it.id === 'y_midas'); G.Inv.pickUp(gr); T.step(0.2); return T.st();`);
    check(pu.pickups === 1 && pu.lastPickup === 'y_midas' && pu.banner, `picked up: its name across the screen (${pu.pickups} ${pu.lastPickup}, banner ${pu.banner})`);
    check(pu.timeK < 1, `picked up: time slows for a moment (x${pu.timeK.toFixed(2)})`);
    const pu2 = await J(p, `T.step(3); return T.st();`);
    check(pu2.timeK === 1 && !pu2.banner && pu2.beaconsNow === 0, `after it: time at full speed, the name gone, the shaft gone (x${pu2.timeK}, banner ${pu2.banner}, ${pu2.beaconsNow})`);
    const pu3 = await J(p, `const it = G.Inv.make('gun', 'y_midas', 1, { gun: {} }); const n0 = T.st().pickups; G.Inv.dropToGround(it, G.player.pos.clone()); T.step(0.3); G.Inv.pickUp(G.Inv.ground[G.Inv.ground.length - 1]); T.step(0.3); return { n0, n: T.st().pickups };`);
    check(pu3.n === pu3.n0, `the same mythic picked up again in the run: no second fanfare (${pu3.n0} -> ${pu3.n})`);

    // ---------------- held: motes on it, the HUD's own frame; every one of the 14
    // (motes come by chance, 1.5 a second at the least - 無尽 while it is cold: one in ten times none within 1.6 s. One that has shown
    // none yet is held on, 8 s in all)
    const held = await J(p, `const out = {};
      const hold = (id) => { const m0 = T.st().motes; T.step(1.6); const s = T.st(); let n = s.motes - m0; for (let t = 1.6; !(n > 0) && t < 8; t += 0.4) { T.step(0.4); n = T.st().motes - m0; } out[id] = [s.held, n, s.hud]; };
      for (const id of ${JSON.stringify(GUNS)}) { T.gun(id); hold(id); }
      for (const id of ${JSON.stringify(MELEE)}) { T.melee(id); hold(id); }
      return out;`);
    const badHeld = Object.entries(held).filter(([id, v]) => v[0] !== id || !(v[1] > 0) || !v[2]);
    check(!badHeld.length, `all 14 held: its motes in the hand and the HUD's frame (${badHeld.length ? JSON.stringify(badHeld) : 'ok'})`);

    // ---------------- fired: each gun's own shot; the effects made plain
    const fire = await J(p, `T.clean(); G.game.run.coins = 9999; const e = T.mk(6); const out = {};
      for (const id of ${JSON.stringify(GUNS)}) { const w = T.gun(id); T.step(0.3); if (id === 'y_moon') w.moonN = 5; if (id === 'y_tide') G.Elem.setAura(e, 'water'); T.fire(w); T.step(0.15); }
      T.step(1); const s = T.st(); return { shots: s.shots, procs: s.procs };`);
    const noShot = GUNS.filter((id) => !(fire.shots[id] >= 1));
    check(!noShot.length, `all 10 guns fire their own shot (${noShot.length ? 'none for ' + noShot : JSON.stringify(fire.shots)})`);
    const wantProc = ['y_midas', 'y_moon', 'y_maw', 'y_tide'], noProc = wantProc.filter((id) => !(fire.procs[id] >= 1));
    check(!noProc.length, `黄金律 / 月影 / 喰らう顎 / 潮 made plain when they go off (${noProc.length ? 'missing ' + noProc : JSON.stringify(fire.procs)})`);
    const echo = await J(p, `const w = T.gun('y_echo'); T.step(0.3); const n0 = T.st().procs.y_echo || 0; for (let i = 0; i < 4; i++) { T.fire(w); T.step(0.15); } return [n0, T.st().procs.y_echo || 0];`);
    check(echo[1] > echo[0], `残響: the fourth shot shown (${echo[0]} -> ${echo[1]})`);

    // ---------------- killed: its own death, gun and blade
    const kill = await J(p, `T.clean(); const w = T.gun('y_midas'); T.step(0.3); const e = T.mk(6); const k0 = T.kill(e); T.step(0.4); const a = T.st();
      T.melee('m_kusanagi'); T.step(0.3); const e2 = T.mk(3); T.kill(e2, { src: 'melee', weapon: null }); T.step(0.4); const b = T.st();
      T.step(4); return { k0, a: a.kills, b: b.kills, now: a.killsNow, after: T.st().killsNow };`);
    check(kill.k0 && kill.a.y_midas === 1 && kill.now >= 1, `a kill with 黄金律 has its own death (${JSON.stringify(kill.a)}, ${kill.now} playing)`);
    check(kill.b.m_kusanagi === 1, `a kill with 天叢雲 has its own death (${JSON.stringify(kill.b)})`);
    check(kill.after === 0, `the deaths are over in a few seconds (${kill.after} left)`);

    // ---------------- drawn and inspected
    const dr = await J(p, `const d0 = Object.assign({}, T.st().draws); T.gun('y_moon', true); T.step(0.1); const pose = T.st().pose; T.step(1.5); const d1 = T.st().draws;
      G.MythicStage.inspect(); T.step(0.1); const ins = T.st().inspects; T.step(3); return { d0: d0.y_moon || 0, d1: d1.y_moon || 0, pose, ins: ins.y_moon || 0, end: T.st().pose };`);
    check(dr.d1 > dr.d0 && dr.pose && dr.pose.id === 'y_moon', `drawn: its own draw (${dr.d0} -> ${dr.d1}, ${JSON.stringify(dr.pose)})`);
    check(dr.ins >= 1 && !dr.end, `inspected: its own turn in the hand, then back to rest (${dr.ins}, ${JSON.stringify(dr.end)})`);

    // ---------------- a plain arm: none of it
    const pl = await J(p, `T.clean(); const s0 = JSON.stringify([T.st().shots, T.st().kills, T.st().draws]); const w = T.gun('${plainId}', true); T.step(1); const e = T.mk(6); T.fire(w); T.step(0.2); T.kill(e); T.step(0.4); const s = T.st();
      return { same: s0 === JSON.stringify([s.shots, s.kills, s.draws]), held: s.held, heldN: s.heldN, hud: s.hud, beacons: s.beaconsNow };`);
    check(pl.same && pl.held === null && pl.heldN === 0 && !pl.hud && pl.beacons === 0, `a plain arm: no motes, no frame, no own shot, death or draw (${JSON.stringify(pl)})`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nMYTHIC STAGE TEST FAILED (${fails.length})` : '\nMYTHIC STAGE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
