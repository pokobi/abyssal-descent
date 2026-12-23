'use strict';
// The things on the ground move as bodies do (js/itemphys.js):
//  - in four fields, 40 things of every kind let go over ground that can be walked to: each at rest within 3 s, on what is under it (2 cm),
//    not in anything solid, not in the lava, within a hand's reach; a broad one (a coat, a shield) lies, it does not stand;
//  - fifty at once cost less than 2 ms a frame, and next to nothing once they lie;
//  - thrown out of your hands one lands in front of you; one still in the air can be taken up; a shot and a blast stir them;
//  - a save keeps where and how each lies (one in the air: where it will); a save of before, with no way it lies, is still read;
//  - what flies out of the fallen bounces, and sets off to you when it always did.
//   COOP_PORT=9927 node tests/itemphys_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9927;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.noPick = {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running(); await sleep(400);
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.eval(`(() => {
      const GM = G.game, IV = G.Inv, IP = G.ItemPhys;
      let s = 1; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      window.T = {
        rnd, seed: (n) => (s = n),
        // (its frames stopped but for what a step asks: the test turns the clock)
        enter(field, n) { G.Run.field = () => field; G.Sky.force = null; G.enemies.clear(); GM.transitioning = false; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(n, 'combat'); G.enemies.clear(); GM.objective = null; GM.waves = null; GM.dev = { god: true, speed: 1 }; GM.areaCleared = false; GM.state = 'paused'; IV.reset(); T.spots = null; return G.world; },
        kinds: () => { const L = [], one = (t, l) => { for (let i = 0; i < 6; i++) { const d = l[Math.floor(rnd() * l.length)]; if (d) L.push(IV.make(t, d.id, 1)); } };
          one('gun', G.WEAPONS.filter((d) => d.id !== 'starter')); one('melee', G.MELEE.filter((d) => !G.isDefaultMelee(d.id))); for (let i = 0; i < 6; i++) L.push(IV.makeArmor(G.ARMOR[Math.floor(rnd() * G.ARMOR.length)].id));
          one('item', G.ITEMS); one('valuable', G.VALUABLES); one('part', G.PARTS || []); one('att', G.ATTACHMENTS || G.ATTS || []); return L; },
        at() { const w = G.world; if (!T.spots) { T.spots = []; for (let i = 0; i < w.nf.length; i++) if (!w.nb[i] && w.nf[i] > w.killY + 2 && (!w.reachMask || w.reachMask[i])) T.spots.push(i); } const i = T.spots[Math.floor(rnd() * T.spots.length)], c = i % w.N; return new THREE.Vector3(c % w.Wn - w.xo + rnd(), w.nf[i], Math.floor(c / w.Wn) - w.zo + rnd()); },
        step(t) { let top = 0, sum = 0, n = 0; for (let k = 0; k < Math.round(t * 60); k++) { if (G.world.movers && G.FieldGen.tickMovers) G.FieldGen.tickMovers(G.world, 1 / 60); const t0 = performance.now(); IP.update(1 / 60); const d = performance.now() - t0; sum += d; n++; top = Math.max(top, d); } return { top, mean: sum / n }; },
      };
      return 1; })()`);
    for (const f of ['foundry', 'flooded', 'castle', 'dusk']) {
      const r = await ev(`T.seed(${f.length * 77 + 5}); const w = T.enter('${f}', 2), IP = G.ItemPhys, P = G.player, o = { n: 0, late: [], bad: [], back: 0, belt: 0, worst: 0, afloat: 0, edge: [] };
        const K = T.kinds(); for (let i = 0; i < 40; i++) { const at = T.at(), it = K[i % K.length], a = T.rnd() * 6.28, v = T.rnd() * 3.2; P.pos.copy(at); P.vel.set(0, 0, 0);
          const gr = i % 2 ? G.Inv.dropToGround(it, at.clone().setY(at.y + 1.3), { v: [Math.cos(a) * v, 1.5, Math.sin(a) * v], yaw: a }) : G.Inv.dropToGround(it, at.clone().setY(at.y + 0.4)); gr.from = at; }
        P.pos.set(w.spawn.x, w.spawn.y, w.spawn.z);
        const L = G.Inv.ground; o.n = L.length; for (const g of L) g.end = 0; let t = 0; while (t < 8 && L.some((g) => g.b.awake)) { T.step(1 / 60); t += 1 / 60; for (const g of L) { if (g.b.awake) g.end = t; if (g.b.belt) g.belt = 1; if (g.b.backs) g.bk = 1; } }
        for (const g of L) { const q = IP.audit(g.b, w), nm = g.it.type + ':' + g.it.id; o.back += g.bk ? 1 : 0; o.belt += g.belt ? 1 : 0; o.afloat += g.b.adrift ? 1 : 0; if (!g.bk && !g.belt) o.worst = Math.max(o.worst, g.end); if (g.end > 3 && !g.bk && !g.belt) o.late.push(nm + ' ' + g.end.toFixed(2)); if (g.b.broad && !g.b.adrift && Math.abs(1 - 2 * (g.b.qx * g.b.qx + g.b.qz * g.b.qz)) < 0.5) o.edge.push(nm); if (g.b.awake || q.sunk > 0.02 || (!g.b.adrift && !(q.air < 0.02)) || !q.within || q.lava || q.unseen) o.bad.push(nm + ' ' + JSON.stringify(q)); if (Math.abs(g.pos.y - g.g.position.y - 0.3) > 0.01 || !g.ring.visible) o.bad.push(nm + ' its ring or its mark'); }
        return o;`);
      check(r.n === 40 && !r.late.length && !r.bad.length && r.edge.length < 2, `${f}: 40 things at rest (the last at ${r.worst.toFixed(2)} s; ${r.back} fell where no one goes and came back, ${r.belt} rode a belt, ${r.afloat} afloat, ${r.edge.length} broad one(s) left standing on edge) ${r.late.concat(r.bad).join(' | ')}`);
    }
    { // fifty at once
      const r = await ev(`T.seed(3); const w = T.enter('castle', 2), P = G.player, at = T.at(), K = T.kinds(), m = G.ItemPhys.MAX_LIVE; P.pos.copy(at); G.ItemPhys.MAX_LIVE = 99; const go = () => { G.Inv.reset(); for (let i = 0; i < 50; i++) G.Inv.dropToGround(K[i % K.length], at.clone().add(new THREE.Vector3(T.rnd() * 3 - 1.5, 1.2, T.rnd() * 3 - 1.5)), { v: [T.rnd() * 4 - 2, 2, T.rnd() * 4 - 2] }); };
        go(); T.step(4); go(); const a = T.step(1), rest = T.step(3), still = G.Inv.ground.every((g) => !g.b.awake), b = T.step(5); G.ItemPhys.MAX_LIVE = m; go(); T.step(1 / 60); const live = G.Inv.ground.filter((g) => g.b.awake).length; T.step(4); return { mean: a.mean, top: a.top, idle: b.mean, still, live, m, end: G.Inv.ground.every((g) => !g.b.awake) };`);
      check(r.still && r.mean < 2, `fifty at once: ${r.mean.toFixed(2)} ms a frame (the worst ${r.top.toFixed(2)}), ${r.idle.toFixed(4)} ms once they lie`);
      check(r.idle < 0.1 && r.live <= r.m && r.end, `no more than ${r.m} move at once (${r.live}), the rest laid down where they were`);
    }
    { // out of the hands; taken in the air; stirred
      const r = await ev(`const w = G.world, P = G.player, IP = G.ItemPhys, IV = G.Inv; IV.reset(); const o = {}; let s = null; for (const q of [w.spawn]) { P.pos.set(q.x, q.y, q.z); P.vel.set(0, 0, 0); } P.pitch = 0; P.yaw = w.spawn.yaw || 0; for (let k = 0; k < 16; k++) { P.yaw = k * Math.PI / 8; const f = P.forward(); if (!w.raycast(P.pos.clone().setY(P.pos.y + 0.5), f, 4)) break; }
        const g = IV.toss(IV.make('gun', G.WEAPONS[3].id, 1)); o.y0 = g.b.y - P.pos.y; o.air = g.b.awake; o.ring = g.ring.visible; const f = P.forward(); T.step(3); o.f = (g.b.x - P.pos.x) * f.x + (g.b.z - P.pos.z) * f.z; o.side = Math.abs((g.b.x - P.pos.x) * f.z - (g.b.z - P.pos.z) * f.x); o.still = !g.b.awake && g.ring.visible;
        const c = new THREE.Vector3(P.pos.x, P.pos.y + 1.62, P.pos.z), d = new THREE.Vector3(g.b.x, g.b.y, g.b.z).sub(c), l = d.length(); IP.shot(c, d.normalize(), l + 0.05); o.shot = g.b.awake; T.step(3); o.still2 = !g.b.awake; G.combat.explode(new THREE.Vector3(g.b.x + 1, g.b.y + 0.2, g.b.z), 4, 1, { src: 'grenade', noFx: true }); o.blast = g.b.awake; T.step(3); o.still3 = !g.b.awake;
        const h = IV.toss(IV.make('item', G.ITEMS[0].id, 1)); T.step(0.1); const n = P.bag.items.length; o.took = h.b.awake && IV.pickUp(h) && !IV.ground.includes(h); T.step(0.1); return o;`);
      check(r.air && !r.ring && r.y0 > 0.9 && r.y0 < 1.7 && r.f > 0.8 && r.f < 4 && r.side < 1.2 && r.still, `thrown away: from the hands (${r.y0.toFixed(2)} m up), ${r.f.toFixed(2)} m in front, its ring only once it lies`);
      check(r.shot && r.still2 && r.blast && r.still3, 'a shot and a blast stir it, and it lies still again');
      check(r.took, 'one still in the air is taken up');
    }
    { // a save part-way, and one of before
      const r = await ev(`T.seed(8); T.enter('castle', 2); const IV = G.Inv, w = G.world, K = T.kinds(), P = G.player, at = T.at(); P.pos.copy(at); for (let i = 0; i < 12; i++) { const q = T.at(); q.y += 0.6; IV.dropToGround(K[i * 3 % K.length], q); if (i % 4 === 3) T.step(0.5); }
        const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())), left = IV.ground.filter((g) => g.b.awake).length; T.step(4); const was = IV.ground.map((g) => [g.b.x, g.b.y, g.b.z, g.b.qx, g.b.qy, g.b.qz, g.b.qw]);
        const back = (old) => { IV.reset(); const s = JSON.parse(JSON.stringify(S)); if (old) s.ground = s.ground.map((g) => ({ it: g.it, pos: g.pos.map((v) => Math.round(v * 100) / 100) })); G.MidSave.apply(s); const aw = IV.ground.filter((g) => g.b.awake).length; T.step(2); return { aw, L: IV.ground.map((g) => { const q = G.ItemPhys.audit(g.b, G.world); return { p: [g.b.x, g.b.y, g.b.z], q: [g.b.qx, g.b.qy, g.b.qz, g.b.qw], ok: q.sunk < 0.02 && q.air < 0.02 && q.within }; }) }; };
        const a = back(false), b = back(true); const d = a.L.map((g, i) => Math.hypot(g.p[0] - was[i][0], g.p[1] - was[i][1], g.p[2] - was[i][2])), tw = a.L.map((g, i) => 1 - Math.abs(g.q[0] * was[i][3] + g.q[1] * was[i][4] + g.q[2] * was[i][5] + g.q[3] * was[i][6]));
        const lie = b.L.map((g, i) => Math.hypot(g.p[0] - was[i][0], g.p[2] - was[i][2])); G.game.state = 'paused'; return { left, aw: a.aw, n: a.L.length, far: Math.max(...d), tw: Math.max(...tw), who: IV.ground.map((g) => g.it.type + ':' + g.it.id)[d.indexOf(Math.max(...d))], ok: a.L.every((g) => g.ok), oldN: b.L.length, oldOk: b.L.every((g) => g.ok), oldFar: Math.max(...lie), plain: JSON.stringify(S.ground).length };`);
      check(r.left > 3 && r.left < 12 && r.n === 12 && r.far < 0.05 && r.tw < 0.001 && r.ok, `saved with ${r.left} of 12 in the air: each lies where it came to rest, as it lay (at most ${(r.far * 100).toFixed(1)} cm off, ${r.who})`);
      check(r.oldN === 12 && r.oldOk && r.oldFar < 1.2, `a save of before is read: 12 laid flat (at most ${(r.oldFar * 100).toFixed(0)} cm aside)`);
    }
    { // what flies out of the fallen
      const r = await ev(`const C = G.combat, P = G.player, w = G.world, o = { n: 0 }; P.pos.set(w.spawn.x, w.spawn.y, w.spawn.z); C.pickups.length = 0; const f = P.forward().setY(0).normalize(), at = P.pos.clone().addScaledVector(f, 9); const q = w.nearestGround(at.x, at.y, at.z, 20); at.set(q.x, q.y + 1.2, q.z);
        for (let i = 0; i < 8; i++) C.spawnPickup('coin', at, 1); C.spawnPickup('loot', at, 0, { color: 0xffffff, shape: 'gun', land: () => { o.land = 1; } }); const L = C.pickups.slice(); o.bodies = L.filter((p) => p.b).length; const c0 = G.game.run.coins; let t = 0, low = 9; const st = L.map(() => 0);
        for (; t < 7 && C.pickups.length; t += 1 / 60) { C.update(1 / 60); L.forEach((p, i) => { if (!p.homing) { low = Math.min(low, p.m.position.y - w.floorBelow(p.m.position.x, p.m.position.y + 0.3, p.m.position.z)); if (p.b.t > 0.2 && p.b.hit === 0 && p.b.tc > 0) o.n = 1; } else if (!st[i]) st[i] = t; }); } o.first = Math.min(...st); o.last = Math.max(...st); o.low = low; o.t = t; o.coins = G.game.run.coins - c0; return o;`).catch((e) => ({ err: String(e).slice(0, 300) }));
      check(r.bodies === 9 && r.low > -0.03 && r.first > 0.48 && r.last < 1.65 && r.coins === 8 && r.land === 1, `what flies out of the fallen: bodies till they set off to you (${r.first} - ${r.last} s, as before), none under the floor ${JSON.stringify(r)}`);
    }
    check(!p.errs.length, 'no errors ' + p.errs.join(' | '));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
