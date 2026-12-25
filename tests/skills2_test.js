'use strict';
// The two first skills of 剣士 and 重装兵 (abilities.js): 居合斬り (sk_rushcut) and 盾突進 (sk_shieldrush).
//   - the classes start with them; 加速装置 and 茨の鎧 are still skills of the shop and the chests
//   - 居合斬り: ~11 m along the view with nothing about (up too, when you look up); stopped by a wall, never through it; through a
//     foe on the way, cutting it (one 連斬 layer, the held weapon's blow x its rate); a kill brings the cooldown back, a cut alone does
//     not
//   - 盾突進: ~8 m ahead; the foe it meets takes the blow, is knocked away and stunned (~1.5 s), and the charge goes on past it; a
//     guardian takes the blow but is not knocked or stunned, and stops the charge; a wall stops it too (never through it); a blow from
//     ahead during it is cut by 48% (60% before the toughness cut of 2026-12-04), one from behind is not
//   node tests/skills2_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9893;

const PAGE = `
window.__s2 = {
  init() {
    const P = G.player, w = G.world, V = THREE.Vector3;
    const ray = (o, yaw, y, len) => w.raycast(o.clone().add(new V(0, y, 0)), new V(-Math.sin(yaw), 0, -Math.cos(yaw)), len);
    const flat = (o, yaw, len) => { for (let d = 1; d <= len; d++) { const q = o.clone().add(new V(-Math.sin(yaw) * d, 0, -Math.cos(yaw) * d)); if (Math.abs(w.floorBelow(q.x, q.y + 1, q.z) - o.y) > 0.4) return false; } return true; };
    // where to stand: where the run starts, else (the area is not the same run to run) open floor elsewhere in it that can be walked to
    const homes = [P.pos.clone()];
    for (let i = 0; i < 400 && homes.length < 60; i++) {
      const c = w.randomOpenCell({ next: Math.random }, (x, z, idx) => !w.reachMask || w.reachMask[idx]); if (!c) continue;
      const y = w.floorBelow(c.x, c.y + 1, c.z); if (y > -50) homes.push(new V(c.x, y, c.z));
    }
    this.home = null; this.yaw = null; this.wyaw = null; this.whome = null; this.wd = 0; let inc0 = 30;
    for (const o of homes) {
      for (let k = 0; k < 32; k++) {
        const yaw = P.yaw + k * Math.PI / 16;
        // (open ahead along the floor, and up ahead too, for the cast looking up)
        const upAhead = () => !w.raycast(o.clone().add(new V(0, 1.2, 0)), new V(-Math.sin(yaw) * Math.cos(0.6), Math.sin(0.6), -Math.cos(yaw) * Math.cos(0.6)), 12);
        if (this.yaw === null && !ray(o, yaw, 1.2, 17) && !ray(o, yaw, 0.4, 17) && !ray(o, yaw, 3.5, 17) && flat(o, yaw, 16) && upAhead()) { this.yaw = yaw; this.home = o; }
        const h = ray(o, yaw, 1.2, 9), h2 = ray(o, yaw, 0.4, 9);
        // (the wall met most nearly square, under 30 degrees off: one met glancing is slid along by design)
        if (h && h2 && h.t > 3.5 && h.t < 8 && Math.abs(h.t - h2.t) < 0.6 && flat(o, yaw, Math.floor(h.t) - 1)) {
          const inc = Math.acos(Math.min(1, Math.abs(Math.sin(yaw) * h.normal.x + Math.cos(yaw) * h.normal.z))) * 180 / Math.PI;
          if (inc < inc0) { inc0 = inc; this.wyaw = yaw; this.wd = h.t; this.whome = o; }
        }
      }
      if (this.yaw !== null && inc0 < 12) break;
    }
    const moved = !!this.home && this.home !== homes[0];
    if (!this.home) this.home = homes[0];
    return JSON.stringify({ open: this.yaw !== null, wall: this.wyaw !== null, wd: +this.wd.toFixed(2), inc: Math.round(inc0), elsewhere: moved, spots: homes.length });
  },
  // wall: stand where the wall was found (whome) in place of where the open way is
  clean(yaw, pitch, wall) {
    const GM = G.game, P = G.player, A = G.abilities, C = G.combat;
    G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 };
    C.clear(); if (A.rush) A.rush = null; if (A.charge) A.charge = null; A.guard = null;
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    if (P.temps && P.temps.clear) P.temps.clear();
    P.recalc(); P._skm = null; P.stats.critChance = 0;
    const at = wall && this.whome ? this.whome : this.home;
    P.pos.copy(at); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch || 0; P.grapple.state = 'none'; P.pileState = null; P.invulnT = 0;
    GM.step(1 / 60, 20);
    P.pos.copy(at); P.vel.set(0, 0, 0);
    this.p0 = P.pos.clone(); this.maxY = P.pos.y;
    return 1;
  },
  // a foe d m ahead along the way, standing still (its hits where it stands); boss: a guardian's rules
  dummy(d, hp, boss) {
    const P = G.player, GM = G.game, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = hp || 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.pos.copy(P.pos).addScaledVector(f, d); e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    if (boss) e.boss = true;
    return e;
  },
  cast(id) { const P = G.player, A = G.abilities, s = A.makeSlot(id); s.cd = 0; P.skills[1] = s; this.s = s; A.cast(s); return 1; },
  run(sec) { const P = G.player, n = Math.round(sec * 60); for (let i = 0; i < n; i++) { G.game.step(1 / 60, 1); this.maxY = Math.max(this.maxY, P.pos.y); } return 1; },
  moved() { const P = G.player, d = P.pos.clone().sub(this.p0), f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); return { h: Math.hypot(d.x, d.z), along: d.x * f.x + d.z * f.z, side: Math.abs(d.x * f.z - d.z * f.x), up: this.maxY - this.p0.y }; },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const J = async (js) => JSON.parse(await p.eval(js));
  let p;
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    // (the kits: before a run is made)
    const kit = await J("JSON.stringify({ blade: G.Classes.BY.blade.skill, heavy: G.Classes.BY.heavy.skill, rush: !!G.SKILL_BY_ID.sk_rushcut, shield: !!G.SKILL_BY_ID.sk_shieldrush, haste: !!G.SKILL_BY_ID.haste, thorn: !!G.SKILL_BY_ID.thornarmor, rar: [G.SKILL_BY_ID.sk_rushcut.rarity, G.SKILL_BY_ID.sk_shieldrush.rarity] })");
    ok(kit.blade === 'sk_rushcut' && kit.heavy === 'sk_shieldrush', `剣士 starts with 居合斬り, 重装兵 with 盾突進 (${kit.blade}, ${kit.heavy})`);
    ok(kit.rush && kit.shield && kit.haste && kit.thorn, '加速装置 and 茨の鎧 are still skills (for the shop and the chests)');
    ok(kit.rar[0] === 'uncommon' && kit.rar[1] === 'uncommon', `both are uncommon (${kit.rar})`);
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);
    // (a run's first area is drawn at random and not every one has 16 m clear: areas of the same draw every time, until one that has)
    let where = {};
    for (let i = 0; i < 12 && !(where.open && where.wall); i++) {
      await p.eval(`(() => { G.Run.field = () => 'dusk'; G.game.seed = ${4242 + i * 977}; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1`);
      await sleep(300); await p.running();
      await p.eval("G.game.dev = { god: true, speed: 1 }; G.game.objective = null; 1");
      where = await J('__s2.init()');
      console.log(`      seed ${4242 + i * 977} ` + JSON.stringify(where));
    }
    ok(where.open, 'an open way of 16 m to run along');

    // ---- 居合斬り: the way, with nothing about
    await p.eval('__s2.clean(__s2.yaw, 0); G.player.melee = G.weapons.makeMelee("m_machete"); __s2.cast("sk_rushcut"); __s2.run(0.6)');
    let m = await J('JSON.stringify(__s2.moved())');
    const dist = await J('JSON.stringify(G.abilities.rushDist(__s2.s))');
    console.log(`      rush on open ground: ${m.h.toFixed(2)} m (along ${m.along.toFixed(2)}, aside ${m.side.toFixed(2)}), its distance ${dist}`);
    ok(m.along > dist - 1.5 && m.along < dist + 1.8 && m.side < 0.8, `居合斬り goes ~${dist} m along the view with no foe about (${m.along.toFixed(2)} m)`);
    ok(await J('JSON.stringify(G.abilities.ready(__s2.s) === false && __s2.s.cd > 10)'), 'with nothing cut, the cooldown runs (more than 10 s)');
    // (looking up: it goes up)
    await p.eval('__s2.clean(__s2.yaw, 0.6); __s2.cast("sk_rushcut"); __s2.run(0.5)');
    m = await J('JSON.stringify(__s2.moved())');
    ok(m.up > 2.5, `looking up it goes up as well (rose ${m.up.toFixed(2)} m)`);

    // ---- a wall
    if (where.wall) {
      await p.eval('__s2.clean(__s2.wyaw, 0, true); __s2.cast("sk_rushcut"); __s2.run(0.6)');
      m = await J('JSON.stringify(__s2.moved())');
      // (a wall between where it started and where it ended: gone through it)
      const THRU = `(() => { const P = G.player, w = G.world, a = __s2.p0.clone(), b = P.pos.clone(); a.y += 1.2; b.y += 1.2; const d = b.clone().sub(a), L = d.length(); if (L < 0.05) return 'false'; d.divideScalar(L); return JSON.stringify(!!w.raycast(a, d, L)); })()`;
      const through = await J(THRU);
      console.log(`      rush at a wall ${where.wd} m ahead: stopped ${m.along.toFixed(2)} m on`);
      ok(m.along < where.wd && !through, `stopped by the wall, not through it (${m.along.toFixed(2)} of ${where.wd} m)`);
      // 盾突進 at the same wall: stopped at it (met square or near it: not slid along it to the end of its 8 m), never through it
      await p.eval('__s2.clean(__s2.wyaw, 0, true); G.player.cls = "heavy"; __s2.cast("sk_shieldrush"); __s2.run(0.9)');
      m = await J('JSON.stringify(__s2.moved())');
      const through2 = await J(THRU), went = await J('JSON.stringify(G.player.pos.distanceTo(__s2.p0))');
      console.log(`      盾突進 at the wall: ${m.along.toFixed(2)} m on, ${went.toFixed(2)} m in all`);
      ok(m.along < where.wd && !through2, `盾突進 is stopped by the wall too, not through it (${m.along.toFixed(2)} of ${where.wd} m)`);
    } else console.log('      (no wall 3.5 - 8 m off here: the wall is not tried)');

    // ---- a foe on the way: cut, passed, a layer of 連斬; then a kill gives the cooldown back
    await p.eval('__s2.clean(__s2.yaw, 0); G.player.cls = "blade"; G.player.melee = G.weapons.makeMelee("m_machete"); __s2.e = __s2.dummy(5); __s2.cast("sk_rushcut"); __s2.run(0.9)');
    const cut = await J(`(() => { const e = __s2.e, A = G.abilities; return JSON.stringify({ took: Math.round(1e6 - e.hp), want: Math.round(A.rushCutDmg(__s2.s)), layers: G.Classes.blade ? G.Classes.blade() : -1, cd: __s2.s.cd, m: __s2.moved() }); })()`);
    console.log('      ' + JSON.stringify(cut));
    ok(cut.took > cut.want * 0.6 && cut.took < cut.want * 1.6, `the foe on the way is cut for its blow x its rate (${cut.took}, ~${cut.want})`);
    ok(cut.m.along > 8.5, `the run goes through the foe, not stopped by it (${cut.m.along.toFixed(2)} m)`);
    ok(cut.layers >= 1, `the cut adds a layer of 連斬 (${cut.layers})`);
    ok(cut.cd > 10, `a cut that does not kill leaves the cooldown running (${cut.cd.toFixed(1)} s)`);
    await p.eval('__s2.clean(__s2.yaw, 0); __s2.e = __s2.dummy(5, 5); __s2.cast("sk_rushcut"); __s2.run(1.0)');
    const kill = await J('JSON.stringify({ dead: !__s2.e.alive || __s2.e.hp <= 0, cd: __s2.s.cd, ready: G.abilities.ready(__s2.s) })');
    ok(kill.dead && (kill.ready || kill.cd < 0.5), `a kill brings the cooldown back (${JSON.stringify(kill)})`);

    // ---- 投槍・氷槍・火球・水弾: along the line of the sights, however far, a foe just beside them drawing them off no more, and no drop
    for (const [id, kind] of [['spear', 'spear'], ['icespear', 'icespear'], ['fireball', 'fireball'], ['waterbolt', 'waterorb']]) {
      const fly = await J(`(() => { __s2.clean(__s2.yaw, 0.03); const P = G.player, e = __s2.dummy(9), s = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
        e.pos.addScaledVector(s, e.radius + 0.5); e.model.group.position.copy(e.pos); e.updateHits(); const o = P.eyePos(), d = P.forward(); __s2.cast('${id}');
        let q = null; for (let i = 0; i < 12 && !(q = G.combat.projectiles.find((p) => p.kind === '${kind}' && p.owner === 'player')); i++) G.game.step(1 / 60, 1); let off = 0, far = 0; // (it goes as the hand comes through: CA.MAX_DELAY, 0.12 s)
       
        for (let i = 0; q && i < 18 && far < 13 && !q.stuck && G.combat.projectiles.includes(q); i++) { G.game.step(1 / 60, 1); const v = q.pos.clone().sub(o); far = v.dot(d); off = Math.max(off, v.addScaledVector(d, -far).length()); }
        return JSON.stringify({ found: !!q, off: +off.toFixed(3), far: +far.toFixed(1) }); })()`);
      ok(fly.found && fly.off < 0.03 && fly.far > 8, `${id} flies where the sights are (${JSON.stringify(fly)})`);
    }

    // ---- 盾突進: on open ground, a foe, a guardian
    await p.eval('__s2.clean(__s2.yaw, 0); G.player.cls = "heavy"; __s2.cast("sk_shieldrush"); __s2.run(0.8)');
    m = await J('JSON.stringify(__s2.moved())');
    const sdist = await J('JSON.stringify(G.abilities.shieldDist(__s2.s))');
    ok(m.along > sdist - 1.2 && m.along < sdist + 1.8, `盾突進 goes ~${sdist} m ahead (${m.along.toFixed(2)} m)`);
    // (begun out of a run to the side: none of that is left in it)
    await p.eval('__s2.clean(__s2.yaw, 0); G.player.vel.set(Math.cos(G.player.yaw) * 6.9, 0, -Math.sin(G.player.yaw) * 6.9); __s2.cast("sk_shieldrush"); __s2.run(0.8)');
    m = await J('JSON.stringify(__s2.moved())');
    ok(m.side < 0.1 && m.along > sdist - 1.2, `begun while you run sideways it goes straight ahead (${m.side.toFixed(2)} m to the side, ${m.along.toFixed(2)} m on)`);
    // (its lane is shown in the air too, on the floor under you; and the view is not turned off the aim while the shield is up, nor on the run)
    const lane = await J(`(() => { __s2.clean(__s2.yaw, 0); const P = G.player, sk = G.abilities.makeSlot('sk_shieldrush'), y0 = P.pos.y, f = P.forward(), T = G.SkillCast.T.sk_shieldrush, at = () => T.spot(sk, { lv: 1 });
      const pts = (q) => q ? q.loops[0].pts.filter((v) => v.length > 2) : [], a = pts(at()); P.pos.y = y0 + 1.3; P.grounded = false; const b = pts(at()); P.pos.y = y0;
      const mid = b.reduce((s, v) => [s[0] + v[0] / b.length, s[1] + v[1] / b.length], [0, 0]), dx = mid[0] - P.pos.x, dz = mid[1] - P.pos.z;
      return JSON.stringify({ a: a.length, b: b.length, up: Math.max(0, ...b.map((v) => Math.abs(v[2] - y0))), off: Math.abs(dx * f.z - dz * f.x) }); })()`);
    ok(lane.a > 10 && lane.b === lane.a && lane.up < 0.5 && lane.off < 0.05, `its lane stays on the floor while you jump, straight ahead (${JSON.stringify(lane)})`);
    for (const mv of ['sk_shieldrush_ch', 'spear_ch', 'sk_shieldcharge', 'sk_javelin']) {
      const turn = await J(`(() => { __s2.clean(__s2.yaw, 0); G.CastAnim.play('${mv}'); let y = 0, d = 0; for (let i = 0; i < 78; i++) { G.game.step(1 / 60, 1); const b = G.CastAnim.body(); y = Math.max(y, Math.abs(b.y)); d = Math.max(d, Math.abs(b.d) + Math.abs(b.f)); } G.CastAnim.stop(); return JSON.stringify({ y, d }); })()`);
      ok(turn.y < 1e-3 && turn.d > 0.005, `${mv}: the body moves, the view is not turned off the aim (${JSON.stringify(turn)})`);
    }
    await p.eval('__s2.clean(__s2.yaw, 0); __s2.e = __s2.dummy(4); __s2.cast("sk_shieldrush"); __s2.run(0.45)');
    const hitS = await J(`(() => { const e = __s2.e; return JSON.stringify({ took: Math.round(1e6 - e.hp), stun: +((e.st && e.st.stun) || 0).toFixed(2), kb: !!(e.kbT > 0 || (e.vel && e.vel.length() > 1)), m: __s2.moved() }); })()`);
    console.log('      ' + JSON.stringify(hitS));
    ok(hitS.took > 50, `the foe it meets takes the blow (${hitS.took})`);
    ok(hitS.stun > 0.9 && hitS.stun <= 1.6, `and is stunned ~1.5 s (${hitS.stun} s left)`);
    ok(hitS.kb, 'and knocked away');
    ok(hitS.m.along > 5.0, `the charge goes on past it, a plain foe thrown aside (${hitS.m.along.toFixed(2)} m)`);
    await p.eval('__s2.clean(__s2.yaw, 0); __s2.e = __s2.dummy(4, 1e6, true); __s2.cast("sk_shieldrush"); __s2.run(0.45)');
    const boss = await J(`(() => { const e = __s2.e; return JSON.stringify({ took: Math.round(1e6 - e.hp), stun: +((e.st && e.st.stun) || 0).toFixed(2), kb: !!(e.kbT > 0), m: __s2.moved() }); })()`);
    console.log('      ' + JSON.stringify(boss));
    ok(boss.took > 50 && boss.stun === 0 && !boss.kb, 'a guardian takes the blow but is neither knocked nor stunned');
    ok(boss.m.along < 4.2, `and the charge stops at it (${boss.m.along.toFixed(2)} m)`);

    // ---- 盾突進: a blow from ahead during it is cut by 48% (the toughness cut, x0.8), one from behind is not
    const guard = await J(`(() => {
      __s2.clean(__s2.yaw, 0); const P = G.player, C = G.combat, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
      __s2.cast('sk_shieldrush'); __s2.run(0.15); P.invulnT = 0;
      // (set after the cast, which works the stats out again: before it, max HP went back to the class's own 120 and the second blow
      // was cut short by the HP that was left)
      P.stats.armor = 0; G.game.dev.god = false; P.hp = P.stats.maxHp = 5000;
      // (each blow on its own: 鉄壁 of the 重装兵, 10% less for 3 s after a hit, put out before each, or the first softens the second)
      const hit = (s) => { const h0 = P.hp; P.invulnT = 0; if (P._cs) P._cs.ironT = 0; C.damagePlayer(100, { src: 'melee', pos: P.pos.clone().addScaledVector(f, 3 * s) }); return Math.round(h0 - P.hp); };
      const a = hit(1), b = hit(-1), on = !!G.abilities.guard;
      G.game.dev.god = true; P.recalc(); P.hp = P.stats.maxHp;
      return JSON.stringify({ front: a, back: b, guardOn: on });
    })()`);
    console.log('      ' + JSON.stringify(guard));
    ok(guard.back > 0 && Math.abs(guard.front / guard.back - 0.52) < 0.08, `a blow from ahead is cut by 48% (${guard.front} of ${guard.back})`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nSKILLS2 TEST FAILED (' + fails + ')' : '\nSKILLS2 TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
