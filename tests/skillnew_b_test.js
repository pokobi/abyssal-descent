'use strict';
// 投網 (sk_net) and レールガン (sk_rail), js/skillnew_b.js, on a floor of the test's own over the field (nothing on it but what is put there):
//   - what they cost and wait; both come in the shop and the chests, neither with a class from the start
//   - レールガン: 190 / 300 / 450 to everyone on its line up to 80 m, at 0 / 1 / 2 s; standing still while it is held (a blow still pushes), not on
//     a tap; the third step through a wall up to 1 m thick, the others through none; put away it costs nothing
//   - 投網: 3 / 4 / 5.5 m wide, 2 / 2.5 / 3.2 s held, 35 whatever the step; an elite as long; a guardian not held, 30% slower for as long;
//     a flyer on the ground until it is over; 25 m at most; none behind a wall; put away it costs nothing
//   - nothing of either left in the scene when it is over, nor when the area is cleared in the middle of it
//   node tests/skillnew_b_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9929;

const PAGE = `
window.__nb = {
  V: (x, y, z) => new THREE.Vector3(x, y, z),
  init() {
    const w = G.world, P = G.player, c = w.bounds ? { x: (w.bounds.x0 + w.bounds.x1) / 2, z: (w.bounds.z0 + w.bounds.z1) / 2 } : P.pos;
    // (clear of whatever stands that high in the field that was drawn)
    const free = (y) => { for (let x = c.x - 48; x < c.x + 48; x += 4) for (let z = c.z - 16; z < c.z + 16; z += 4) if (!w.boxFree(x, y + 0.1, z, x + 4, y + 7, z + 4)) return false; return true; };
    const Y = this.y = [70, 130, 200, 300, 450, 700].find(free) || 70; this.c = this.V(c.x, Y, c.z);
    w.addCollider(c.x - 48, Y - 1, c.z - 48, c.x + 48, Y, c.z + 48, { surf: 'stone' });
    w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset(); // (no storm: its bolts find the foes up here too)
    P.clampBounds = (p) => p; w.reachMask = null; // (the way is 96 m long, wider than some areas: neither their bounds nor their flyers' air up here)
    this.log = []; const de = G.combat.damageEnemy, me = this;
    G.combat.damageEnemy = function (e, a, i) { const h = e.hp + (e.shield || 0), r = de.apply(this, arguments), d = h - e.hp - (e.shield || 0); if (d > 0.5) me.log.push({ e, d, t: G.game.time, sk: i && i.sk }); return r; };
    this.clean(); return 1;
  },
  clean() {
    const GM = G.game, P = G.player, C = G.combat, I = G.input;
    G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.objective = null; GM.waves = null;
    C.clear(); G.vfx.clear(); if (G.SkillCast.active()) G.SkillCast.putAway(); I.clear && I.clear();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const q of this.walls || []) G.world.removeCollider(q); this.walls = [];
    P.recalc(); P.stats.critChance = 0; P.pos.copy(this.c); P.pos.x -= 40; P.vel.set(0, 0, 0); P.yaw = -Math.PI / 2; P.pitch = 0; P.grapple.state = 'none';
    this.log.length = 0; this.run(0.4); P.pos.copy(this.c); P.pos.x -= 40; P.vel.set(0, 0, 0); return 1;
  },
  run(sec, f) { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { G.game.step(1 / 60, 1); if (f) f(i / 60); } return 1; },
  // a foe d m ahead of where you stand, s m to the side; still: it does nothing (its statuses go on)
  foe(id, d, s, o) {
    o = o || {}; const P = G.player, p = this.V(P.pos.x + d, this.y + (o.up || 0), P.pos.z + (s || 0)), e = G.enemies.spawn(G.ENEMY_BY_ID[id], 5, p, { noSplit: true, noLoot: true });
    e.maxHp = e.hp = 1e7; e.shield = e.maxShield = 0; e.state = 'chase'; e.stateT = 0; e.model.group.scale.setScalar(1); e.model.inner.position.y = 0; e.mut = null; e.atkCd = 1e9;
    e.pos.copy(p); e.model.group.position.copy(p); // (the floor up here is a roof to the area's own, and a flyer is brought in under a roof)
    if (!o.live) e.update = function (dt) { G.combat.updateStatus(this, dt); };
    if (o.elite) e.elite = true; if (o.boss) e.boss = true;
    e.updateHits(); return e;
  },
  wall(d, thick) { const P = G.player, x = P.pos.x + d; this.walls.push(G.world.addCollider(x, this.y, P.pos.z - 8, x + thick, this.y + 6, P.pos.z + 8, { surf: 'stone' })); },
  key(on) { const I = G.input, c = G.BIND.skill2[0]; if (on) { I.pressed[c] = true; I.keys[c] = true; } else { I.released[c] = true; I.keys[c] = false; } },
  // the skill's key held for hold s, then let go (alt: put away at that second)
  cast(id, hold, o) {
    o = o || {}; const P = G.player, sk = G.abilities.makeSlot(id); sk.cd = 0; P.skills[1] = sk; this.sk = sk; Object.defineProperty(G.input, 'locked', { get: () => true, set() {}, configurable: true });
    this.key(true); this.run(hold, (t) => { if (o.alt && Math.abs(t - o.alt) < 0.009) { G.input.mpressed[2] = true; G.input.mouse[2] = true; } if (o.each) o.each(t); }); G.input.mouse[2] = false; this.key(false); this.run(o.after === undefined ? 0.3 : o.after); return sk;
  },
  hits(e) { return this.log.filter((l) => l.e === e).map((l) => Math.round(l.d)); },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0, p;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const J = async (js) => JSON.parse(await p.eval(`(() => { const T = __nb, P = G.player, C = G.combat; ${js} })()`));
  const near = (a, b, k) => Math.abs(a - b) <= (k === undefined ? 1.5 : k);
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    const kit = JSON.parse(await p.eval("JSON.stringify({ first: Object.values(G.Classes.BY).map((c) => c.skill), net: G.SKILL_BY_ID.sk_net, rail: G.SKILL_BY_ID.sk_rail, way: ['sk_net', 'sk_rail'].map((i) => G.SkillCast.way(i)) })"));
    ok(kit.net && kit.net.rarity === 'uncommon' && kit.net.price === 2800 && kit.rail && kit.rail.rarity === 'legendary' && kit.rail.price === 5100, '投網 uncommon at 2800, レールガン legendary at 5100');
    ok(!kit.first.includes('sk_net') && !kit.first.includes('sk_rail'), 'no class starts with either');
    console.log('      ' + JSON.stringify(kit.way));
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await sleep(500); await p.running();
    await p.eval('window.requestAnimationFrame = () => 0; 1'); await sleep(100);
    await p.eval(PAGE); await p.eval('__nb.init()');

    // ---------------- レールガン
    for (const [hold, want, name] of [[0.05, 190, 'a tap'], [1.1, 300, 'held 1 s'], [2.1, 450, 'held 2 s']]) {
      const r = await J(`T.clean(); const L = [[8, 0], [20, 0.1], [79, 0]].map(([d, s]) => T.foe('brute_normal', d, s)), off = T.foe('brute_normal', 12, 5), far = T.foe('brute_normal', 84, 0); P.pitch = 0;
        for (const e of L.concat(far)) { e.hitW = [{ w: T.V(e.pos.x, P.eyePos().y, e.pos.z), r: 0.5, part: 'body' }]; e.updateHits = () => {}; }
        const sk = T.cast('sk_rail', ${hold}); return JSON.stringify({ h: L.map((e) => T.hits(e)), off: T.hits(off), far: T.hits(far), cd: sk.cd, sk: T.log.every((l) => l.sk === 'sk_rail') });`);
      ok(r.h.every((h) => h.length === 1 && near(h[0], want, 1.5)), `レールガン, ${name}: ${want} to each of three on the line, 8 to 79 m off (${JSON.stringify(r.h)})`);
      ok(!r.off.length && !r.far.length, `  nothing to one beside the line, nor to one 84 m off (${JSON.stringify([r.off, r.far])})`);
      if (hold < 1) ok(r.cd > 16 && r.cd <= 16.8 && r.sk, `  its cooldown is 16.8 s (${r.cd.toFixed(2)} left), its blows under its own name`);
    }
    {
      const r = await J(`T.clean(); const x0 = P.pos.clone(), f = G.BIND.forward[0], j = G.BIND.jump[0]; let top = 0, pushed = 0; G.input.keys[f] = true;
        T.cast('sk_rail', 1.6, { after: 0, each: (t) => { if (Math.abs(t - 0.5) < 0.009) { T.x1 = P.pos.clone(); G.input.pressed[j] = true; } if (t > 0.5) top = Math.max(top, P.pos.y - x0.y); if (Math.abs(t - 1.2) < 0.009) { T.x2 = P.pos.clone(); P.vel.z = 9; } } });
        const x3 = P.pos.clone(); T.run(0.5); const x4 = P.pos.clone(); G.input.keys[f] = false;
        return JSON.stringify({ held: T.x2.distanceTo(T.x1), top, push: Math.abs(x3.z - T.x2.z), after: x4.distanceTo(x3) });`);
      ok(r.held < 0.05 && r.top < 0.05, `held, neither the walk nor the jump moves you (${r.held.toFixed(3)} m, ${r.top.toFixed(3)} m up)`);
      ok(r.push > 0.3, `a blow still pushes you while it is held (${r.push.toFixed(2)} m)`);
      ok(r.after > 1.2, `let go, you walk again (${r.after.toFixed(2)} m in 0.5 s)`);
      const q = await J(`T.clean(); const f = G.BIND.forward[0]; G.input.keys[f] = true; T.run(0.3); const a = P.pos.clone(); T.cast('sk_rail', 0.06, { after: 0.3 }); G.input.keys[f] = false; return JSON.stringify({ d: P.pos.distanceTo(a), n: T.sk.cd > 0 });`);
      ok(q.d > 1 && q.n, `a tap goes off as you walk (${q.d.toFixed(2)} m on the way)`);
    }
    for (const [hold, thick, thru] of [[2.1, 0.9, true], [2.1, 1.3, false], [1.1, 0.3, false], [0.05, 0.3, false]]) {
      const r = await J(`T.clean(); T.wall(10, ${thick}); const e = T.foe('brute_normal', 16, 0), n = T.foe('brute_normal', 6, 0); for (const q of [e, n]) { q.hitW = [{ w: T.V(q.pos.x, P.eyePos().y, q.pos.z), r: 0.5, part: 'body' }]; q.updateHits = () => {}; } T.cast('sk_rail', ${hold}); return JSON.stringify({ e: T.hits(e), n: T.hits(n) });`);
      ok((r.e.length === 1) === thru && r.n.length === 1, `${hold > 2 ? 'the third step' : hold > 1 ? 'the second' : 'a tap'} ${thru ? 'goes through' : 'is stopped by'} a wall ${thick} m thick (${JSON.stringify([r.n, r.e])})`);
    }
    for (const id of ['sk_rail', 'sk_net']) {
      const r = await J(`T.clean(); const e = T.foe('brute_normal', 8, 0); T.cast('${id}', 1.4, { alt: 0.9, after: 1.5 }); return JSON.stringify({ cd: T.sk.cd, h: T.hits(e), live: G.vfx.liveCount(), on: G.SkillCast.active() });`);
      ok(r.cd <= 0 && !r.h.length && !r.on, `${id} put away before it is let go: no blow, no cooldown (${r.cd})`);
    }

    // ---------------- 投網
    const pitch = -Math.atan2(1.62, 9);
    for (const [hold, rad, sec, name] of [[0.05, 3, 2, 'a tap'], [0.6, 4, 2.5, 'held 0.5 s'], [1.1, 5.5, 3.2, 'held 1 s']]) {
      const r = await J(`T.clean(); P.pitch = ${pitch}; const w = G.abilities.netWay(${rad}), dx = w.end.x - P.pos.x, k = G.ENEMY_BY_ID.skeleton_normal, L = [];
        const e0 = T.foe('skeleton_normal', dx, 0), R = e0.radius; e0.alive = false; e0.remove(); G.enemies.list.length = 0;
        const a = T.foe('skeleton_normal', dx, ${rad} + R - 0.15), b = T.foe('skeleton_normal', dx, -(${rad} + R + 0.15)), el = T.foe('skeleton_normal', dx + 1, 1, { elite: true });
        T.cast('sk_net', ${hold}, { after: 0 }); let on = {}, off = {}; const t0 = G.game.time;
        T.run(5.5, () => { for (const [n, e] of [['a', a], ['b', b], ['el', el]]) { const h = C.speedMul(e) === 0; if (h && on[n] === undefined) on[n] = G.game.time; if (!h && on[n] !== undefined && off[n] === undefined) off[n] = G.game.time; } });
        return JSON.stringify({ dx, a: off.a - on.a, el: off.el - on.el, b: on.b !== undefined, ha: T.hits(a), hel: T.hits(el), hb: T.hits(b), cd: T.sk.cd, live: G.vfx.liveCount() });`);
      ok(near(r.a, sec, 0.06) && near(r.el, sec, 0.06), `投網, ${name}: held ${sec} s, an elite as long (${(r.a || 0).toFixed(2)}, ${(r.el || 0).toFixed(2)} s)`);
      ok(r.ha.length === 1 && near(r.ha[0], 35, 1) && r.hel.length === 1 && near(r.hel[0], 35, 1), `  35 to each (${JSON.stringify([r.ha, r.hel])})`);
      ok(!r.b && !r.hb.length, `  ${rad} m wide: one just out of it is left alone`);
      ok(r.live === 0, `  nothing of the net left afterwards (${r.live})`);
    }
    {
      const r = await J(`T.clean(); P.pitch = ${pitch}; const w = G.abilities.netWay(3), dx = w.end.x - P.pos.x, e = T.foe('skeleton_normal', dx, 0, { boss: true }); const n0 = T.log.length;
        const b = { parts: [e], pos: e.pos, dead: false, id: 'x', def: { id: 'x', name: 'x' } }, a0 = G.bosses.active; let run = 0, real = 0, seen = 0, held = false; T.cast('sk_net', 0.05, { after: 0 });
        T.run(3.5, () => { if (C.speedMul(e) === 0) held = true; if (e.st.bslow > 0) seen += 1 / 60; });
        e.st.bslow = 1; b.update = (dt) => { run += dt; }; G.bosses.active = b; try { G.bosses.update(0.1); } finally { G.bosses.active = a0; }
        return JSON.stringify({ held, seen, run, h: T.hits(e) });`);
      ok(!r.held && near(r.seen, 2, 0.06), `a guardian is not held, but slowed for 2 s (${r.seen.toFixed(2)} s)`);
      ok(near(r.run, 0.07, 0.001), `its time runs 30% slower (${r.run.toFixed(3)} s of 0.1)`);
      ok(r.h.length === 1, `and it takes the one blow (${JSON.stringify(r.h)})`);
    }
    for (const id of ['bat_normal', 'gargoyle_normal']) {
      const r = await J(`T.clean(); const e = T.foe('${id}', 9, 0, { up: 4, live: true }); T.run(0.6, () => { e.vel.set(0, 0, 0); e.pos.x = P.pos.x + 9; e.pos.z = P.pos.z; }); const y0 = e.pos.y - T.y, to = e.centerPos().sub(P.eyePos()); P.pitch = Math.atan2(to.y, Math.hypot(to.x, to.z)); P.yaw = Math.atan2(-to.x, -to.z);
        T.cast('sk_net', 0.05, { after: 0 }); let down = null, on = null, off = null, hi = 0; T.run(5, () => { const y = e.pos.y - T.y; if (on === null && !(e.st.net > 0)) { e.vel.x = e.vel.z = 0; e.pos.x = P.pos.x + 9; e.pos.z = P.pos.z; } if (e.st.net > 0) { if (on === null) on = G.game.time; if (y < 0.5 && down === null) down = G.game.time; if (down !== null && e.st.net > 0.3) hi = Math.max(hi, y); } else if (on !== null && off === null) off = G.game.time; });
        return JSON.stringify({ y0, fall: down - on, held: off - on, hi, y1: e.pos.y - T.y, got: on !== null });`);
      ok(r.got && r.fall >= 0 && r.fall < 0.9 && r.hi < 0.5, `${id}: from ${r.y0.toFixed(1)} m up to the ground in ${(r.fall || 0).toFixed(2)} s, and no higher than ${r.hi.toFixed(2)} m until the net is gone`);
      ok(near(r.held, 2, 0.06) && r.y1 > 1, `  free after 2 s (${(r.held || 0).toFixed(2)}), it flies again (${r.y1.toFixed(1)} m up)`);
    }
    {
      const r = await J(`T.clean(); P.pitch = -0.02; const w = G.abilities.netWay(3); return JSON.stringify({ d: Math.hypot(w.end.x - P.pos.x, w.end.z - P.pos.z) });`);
      ok(r.d > 20 && r.d <= 25.1, `thrown at the horizon it comes down ${r.d.toFixed(1)} m off (25 at most)`);
      const q = await J(`T.clean(); T.wall(9, 0.4); P.pitch = -0.15; const b = T.foe('skeleton_normal', 10.4, 0), a = T.foe('skeleton_normal', 7.6, 0); T.cast('sk_net', 0.05, { after: 1.6 }); return JSON.stringify({ a: T.hits(a), b: T.hits(b) });`);
      ok(q.a.length === 1 && !q.b.length, `one behind the wall it comes down before is not in it (${JSON.stringify(q)})`);
      const s = await J(`T.clean(); const n0 = G.scene.children.length; T.foe('skeleton_normal', 8, 0); P.pitch = -0.2; T.cast('sk_net', 0.05, { after: 0.9 }); const mid = G.vfx.liveCount(); G.vfx.clear(); const a = G.vfx.liveCount(); T.cast('sk_rail', 0.05, { after: 0.4 }); const m2 = G.vfx.liveCount(); G.vfx.clear(); return JSON.stringify({ mid, a, m2, end: G.vfx.liveCount() });`);
      ok(s.mid > 0 && s.m2 > 0 && !s.a && !s.end, `the area cleared in the middle of them, nothing of them is left (${JSON.stringify(s)})`);
    }
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nSKILLNEW_B TEST FAILED (' + fails + ')' : '\nSKILLNEW_B TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
