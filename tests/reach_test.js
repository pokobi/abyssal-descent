'use strict';
// How high the blows go, solo, the game stepped by hand, silent:
//  (a) the hall's judge (js/fboss_sanctum.js): its swing meets one standing on a plinth as one on the floor, goes under one who jumped on
//      either, and what counts as "over the floor" for its shocks is told from the plinth's top; the swing's warning lies on that top too
//  (b) a foe's leap under a low roof (js/world.js arcRoom, js/enemies.js leapUp): its head stays under it, it comes down where and when it
//      would have in the open; a great foe's too (js/bosses.js BS.leapTo)
//  (c) the elite hunt's great foes and one on a floor over theirs (js/huntup.js): they come up or strike there, most blows land, their
//      bodies never jump from one place to another, and from the far end of the field they come before they strike
//   node tests/reach_test.js        (about 1.5 minutes; every great foe on more fields: hunt_logic_test.js)
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9913;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await J(`
      window.__hits = 0; const C = G.combat, dp = C.damagePlayer; C.damagePlayer = function (a) { if (a > 0) window.__hits++; return dp.apply(this, arguments); };
      G.Hunt.pick = () => [window.__one]; G.Hunt.count = () => 1;
      // one step of the game, you held where you are to stand
      window.__step = (dt, you, vy) => { const P = G.player, GM = G.game; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.pos.set(you[0], you[1], you[2]); P.vel.set(0, vy || 0, 0); P.hp = P.stats.maxHp; P.dead = false; P.st = {}; GM.step(dt, 1); };
      return 1;`);
    const enter = async (n, f, kind, seed) => {
      await J(`const GM = G.game; G.Run.field = () => '${f}'; GM.seed = ${seed}; GM.area = ${n - 1}; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(${n}, '${kind}'); return 1;`);
      await p.until(`G.world && G.game.stage === '${kind}' && G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 90000);
    };

    // ---------------- (a) the judge ----------------
    await enter(5, 'sanctum', 'boss', 7001);
    const A = await J(`
      const GM = G.game, P = G.player, BS = G.bosses, w = G.world;
      const c = w.arenaCenter; for (let i = 0; i < 200 && (i < 60 || !BS.active); i++) __step(0.05, [c.x, 0.05, c.z + 8]); const b = BS.active; // (it comes of itself after 1.8 s)
      if (!b || !b.plinths) return null;
      // it has done waking, and it alone fights: no duel is called, one beside it keeps still
      G.Duel.want = G.Duel.begin = () => {}; const quiet = () => { for (const q of BS.list) if (q && q !== b) { q.cd = 1e9; if (q.act) q.endAct(true); } };
      for (let i = 0; i < 400 && b.state !== 'fight'; i++) { quiet(); __step(0.05, [c.x, 0.05, c.z + 8]); }
      const pl = b.plinths[0], sw = b.S.attacks.find((q) => q.k === 'swipe'), y1 = BS.standY(), out = { id: b.def.id, rows: [] };
      const top = (() => { P.pos.set(pl.x, 3, pl.z); return w.floorBelow(pl.x, 3, pl.z); })(); out.top = top;
      // away from the plinth towards the middle of the hall: the judge
      const l = Math.hypot(c.x - pl.x, c.z - pl.z) || 1, ux = (c.x - pl.x) / l, uz = (c.z - pl.z) / l;
      for (const [name, y, x, z] of [['floor', 0.02, c.x + 3, c.z + 3], ['plinth', top + 0.02, pl.x, pl.z]]) for (const jump of [false, true]) {
        const dx = name === 'floor' ? 0 : ux, dz = name === 'floor' ? -1 : uz, D = 7; let marks = 0;
        if (b.act) b.endAct(true); for (let i = 0; i < 12; i++) { quiet(); b.cd = 1e9; b.pos.x = x + dx * D; b.pos.z = z + dz * D; b.yaw = Math.atan2(-dx, -dz); __step(1 / 60, [x, y, z]); }
        b.cd = 1e9; b.startAct(sw); const a = b.act; window.__hits = 0; let feet = null, tj = -1;
        for (let i = 0; i < 400 && b.act === a; i++) {
          quiet(); b.cd = 1e9; b.graceT = 0; P.invulnT = 0; b.pos.x = x + dx * D; b.pos.z = z + dz * D;
          // (a jump as yours: 7.6 m/s up, 22 m/s2 down)
          if (jump && tj < 0 && a.t > a.wind - 0.05) tj = 0; let h = 0; if (tj >= 0) { h = Math.max(0, 7.6 * tj - 11 * tj * tj); tj += 1 / 60; } __step(1 / 60, [x, y + h, z], h > 0 ? 7.6 - 22 * tj : 0);
          if (a.t > 0.1 && a.t < a.wind - 0.1) { marks = Math.max(marks, G.fx.teleAll().filter((o) => o.active && Math.abs(o.m.position.y - top) < 0.15).length); feet = b.feet(); }
        }
        out.rows.push({ name, jump, hits: window.__hits, marks, feet });
      }
      return out;`);
    check(!!A, `(a) the judge stands in its hall`);
    if (A) {
      const r = (n, j) => A.rows.find((q) => q.name === n && q.jump === j);
      console.log('      ' + A.rows.map((q) => `${q.name}${q.jump ? ' jumped' : ''}: ${q.hits} hits, warnings on the top ${q.marks}`).join('   ') + `   top ${A.top.toFixed(2)} m`);
      check(r('floor', false).hits > 0, '(a) its swing meets one on the floor');
      check(r('plinth', false).hits > 0, '(a) its swing meets one on a plinth');
      check(r('floor', true).hits === 0 && r('plinth', true).hits === 0, '(a) jumped over on both');
      check(r('plinth', false).marks > 0, '(a) its warning lies on the plinth too');
      check(Math.abs(r('plinth', false).feet) < 0.15, `(a) its shocks count from the plinth's top (${r('plinth', false).feet})`);
    }

    // ---------------- (b) low roofs ----------------
    await enter(6, 'grave', 'combat', 7002);
    const B = await J(`
      const E = G.enemies, w = G.world, BS = G.bosses, GM = G.game, P = G.player; GM.objective = null; GM.waves = null;
      const s = G.Hunt.spots(w, 1, w.spawn)[0], sx = s.x, sz = s.z, far = [sx, 0.05, sz + 14], out = [];
      const roofs = []; const roof = (h) => { for (const c of roofs) w.removeCollider(c); roofs.length = 0; if (h) roofs.push(w.addCollider(sx - 9, h, sz - 9, sx + 9, h + 0.3, sz + 9)); };
      const def = G.ENEMIES ? G.ENEMIES.find((d) => /ghoul|zombie|wolf|dog/.test(d.id)) : null, d0 = def || E.spawn && Object.values(G.ENEMY_BY_ID).find((d) => !d.fly && d.h > 1.5 && d.h < 2.1);
      for (const h of [0, 2.6]) {
        E.clear(); roof(h); const e = E.spawn(d0, 6, new THREE.Vector3(sx - 3, 0.02, sz), { noLoot: true }); for (let i = 0; i < 20; i++) { e.st.stun = 1; __step(1 / 60, far); e.pos.x = sx - 3; e.pos.z = sz; }
        e.vel.set(9, 0, 0); e.leapUp(7); let top = 0, t = 0, kept = 0; const y0 = e.pos.y;
        do { e.st.stun = 1; __step(1 / 120, far); t += 1 / 120; top = Math.max(top, e.pos.y + e.height); } while (!e.grounded && t < 3);
        out.push({ id: d0.id, h, top, t, x: e.pos.x - (sx - 3), height: e.height });
      }
      E.clear();
      const fake = { pos: new THREE.Vector3(sx - 4, 0, sz), J: { height: 3 }, S: { radius: 1 }, world: w }; const L = [];
      for (const h of [0, 5]) { roof(h); const q = BS.leapTo(fake, new THREE.Vector3(sx + 4, 0, sz), 6); L.push({ h, arc: q.arc, x: q.x - sx }); }
      roof(0); return { out, L };`);
    { const [o, r] = B.out, [O, R] = B.L;
      console.log(`      ${o.id} (${o.height.toFixed(1)} m): in the open its head to ${o.top.toFixed(2)} m, down after ${o.t.toFixed(2)} s, ${o.x.toFixed(2)} m on; under a roof at ${r.h}: ${r.top.toFixed(2)} m, ${r.t.toFixed(2)} s, ${r.x.toFixed(2)} m. A great foe's leap: ${O.arc.toFixed(1)} m high, under 5 m ${R.arc.toFixed(1)} m`);
      check(o.top > r.h && r.top <= r.h + 0.01, '(b) its head stays under a low roof it would have struck');
      check(Math.abs(o.t - r.t) < 0.06 && Math.abs(o.x - r.x) < 0.5, '(b) and it comes down at the same moment and place');
      check(O.arc > 5.5 && R.arc > 0.5 && R.arc < 2.1 && Math.abs(O.x - R.x) < 0.1, "(b) a great foe's leap goes lower too, to the same place"); }

    // ---------------- (c) the great foes and a higher floor ----------------
    for (const [id, seed] of [['madman', 7104], ['lich', 7107]]) {
      await J(`window.__one = '${id}'; return 1;`); await enter(9, 'castle', 'elite', seed);
      const q = await J(`
        const H = G.Hunt, GM = G.game, P = G.player, w = G.world, st = [P.pos.x, P.pos.y, P.pos.z];
        for (let k = 0; k < 40 && !(H.plan && H.plan.done); k++) __step(0.05, st);
        const b = G.bosses.list.find((x) => x && x.hu) || G.bosses.active; if (!b || !b.hu) return null; const x0 = b.pos.x, z0 = b.pos.z;
        const run = (you, secs) => {
          const r = { moves: 0, hit: 0, first: null, d1: null, step: 0, up: false, y: you[1] }; let act = null, last = null, px = b.pos.x, pz = b.pos.z, py = H.feet(b);
          for (let t = 0; t < secs && !b.dead; t += 0.05) {
            const k0 = b.act && (b.act.k || b.act.id); window.__hits = 0; __step(0.05, you); b.hp = Math.max(b.hp, b.maxHp * 0.9); for (const e of G.enemies.list) if (e.alive && !e.boss) e.alive = false;
            const k = b.act && (b.act.k || b.act.id);
            if (b.act && b.act !== act && b.act.t < 0.3 && !b.act.edge && !['summon', 'shield', 'blink', 'mblink', 'clones'].includes(k)) { r.moves++; last = { hit: 0 }; if (r.first === null) { r.first = t; r.d1 = Math.hypot(b.pos.x - you[0], b.pos.z - you[2]); } }
            act = b.act; if (window.__hits && last && !last.hit) { last.hit = 1; r.hit++; }
            if (!/blink|shadow/.test((k || '') + (k0 || ''))) r.step = Math.max(r.step, Math.hypot(b.pos.x - px, H.feet(b) - py, b.pos.z - pz)); px = b.pos.x; pz = b.pos.z; py = H.feet(b);
            if (Math.abs(py - you[1]) < 1) r.up = true;
          }
          return r;
        };
        const far = run(st, 24);
        // the nearest place 2.5 - 8 m over its ground, beside where it began
        let best = null, bd = 1e9; const hu = b.hu, idc = hu.cp[(Math.floor(z0) + (w.zo || 0)) * w.Wn + Math.floor(x0) + (w.xo || 0)];
        for (let i = 0; i < w.nf.length; i++) { const c = i % w.N; if (w.nb[i] || !(w.nf[i] > 2.5 && w.nf[i] < 8) || (w.reachMask && !w.reachMask[i])) continue; const x = c % w.Wn - (w.xo || 0) + 0.5, z = ((c / w.Wn) | 0) - (w.zo || 0) + 0.5, d = Math.hypot(x - x0, z - z0); if (d < bd) { bd = d; best = [x, w.nf[i] + 0.05, z]; } }
        const high = best ? run(best, 26) : null; return { far, high, way: Math.hypot(st[0] - x0, st[2] - z0) };`);
      check(!!q && !!q.high, `(c) ${id}: stands, with a floor over its own near by`); if (!q || !q.high) continue;
      for (const k of ['far', 'high']) { const r = q[k]; console.log(`      ${id} ${k}: you at ${r.y.toFixed(1)} m, first move after ${r.first === null ? '-' : r.first.toFixed(1)} s from ${r.d1 === null ? '-' : r.d1.toFixed(0)} m, ${r.hit}/${r.moves} came to you, on your floor ${r.up}, most in a step ${r.step.toFixed(2)} m`); }
      check(q.far.first !== null && q.far.d1 < 31, `(c) ${id}: comes from ${q.way.toFixed(0)} m off before its first move`);
      check(q.high.moves > 2 && q.high.hit >= q.high.moves * 0.6, `(c) ${id}: its moves reach a floor over its own (${q.high.hit}/${q.high.moves})`);
      check(q.far.step < 1.6 && q.high.step < 1.6, `(c) ${id}: it goes there on its legs or in a leap, never put there`);
    }
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `REACH TEST FAILED (${fails.length})` : 'REACH TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
