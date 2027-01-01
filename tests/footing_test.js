'use strict';
// Where a body may be, and the ways there, solo, the game stepped by hand, silent:
//  (a) under a low roof: a jump there leaves you crouched; stood up into it, you are neither thrown to its far edge nor set under the floor
//  (b) a body a hair inside a long thing (a fence it brushed as it fell) is not set down at that thing's far end (js/world.js moveBox)
//  (c) a blink, a dash or a leap cast on the way up a ledge takes you on from the ledge (js/player.js endMantle)
//  (d) every place the routes lead through has a direction to go in (js/world.js updateFlow and flowDir say the same at corners)
//  (e) the foundry: from every bay there is a way back to the entrance (its stairs are not built over); a carriage takes you along
//      without drawing you into what stands by its stop (js/field_foundry.js)
//  (f) nothing on foot is set down where it could not walk out again (js/world.js leadsOut): a pit made for it; and the two fields that had
//      such places (js/field_dusk.js, js/field_shaft.js) have ways out of them now
//  (g) where a crate, a barrel or an urn stood and was broken, a foe may walk (js/world.js reachOpen)
//   node tests/footing_test.js        (about 1.5 minutes)
const path = require('path');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9931;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted(360000);
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const enter = async (f, seed, n) => {
      await p.eval(`(() => { const GM = G.game; G.Run.field = () => '${f}'; GM.seed = ${seed}; GM.area = ${n - 1}; GM.transitioning = false; GM.rewardPending = null; G.enemies.clear(); G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(${n}, 'combat'); return 1; })()`);
      await p.until(`G.world && G.world.field === '${f}' && G.game.stage === 'combat' && G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 120000);
      await p.eval(`(() => { const GM = G.game; G.enemies.clear(); GM.objective = null; GM.waves = null; return 1; })()`);
    };
    await p.eval(`(() => {
      const V = G.player.pos.constructor;
      // one frame of the game; how far you went along the floor in it
      window.__f = () => { const GM = G.game, P = G.player; if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } G.enemies.clear(); P.hp = P.stats.maxHp; const a = P.pos.clone(); GM.step(1 / 60, 1); return Math.hypot(P.pos.x - a.x, P.pos.z - a.z); };
      window.__stand = (x, y, z, yaw) => { const P = G.player; P.pos.set(x, y + 0.01, z); P.vel.set(0, 0, 0); P.mantle = null; P.sliding = false; P.crouching = false; P.height = P.standH; P.yaw = yaw || 0; P.pitch = 0; for (const k in G.input.keys) G.input.keys[k] = false; __f(); __f(); };
      // a flat open floor of your own, high over the area: at (cx, 60, cz), 40 m to a side
      window.__deck = () => { const w = G.world, cx = w.W / 2, cz = w.D / 2, L = []; const add = (...a) => { const c = w.addCollider(...a); L.push(c); return c; }; add(cx - 20, 59, cz - 20, cx + 20, 60, cz + 20); return { cx, cz, y: 60, add, off() { for (const c of L) c.alive = false; } }; };
      window.__xyz = (v) => v.toArray().map((q) => +q.toFixed(2));
      return 1; })()`);

    // ---------------- (a) (b) (c) on a floor of its own ----------------
    await enter('grave', 5137, 3);
    const A = await J(`
      const P = G.player, K = G.input.keys, B = G.BIND, d = __deck(), out = {};
      d.add(d.cx - 10, d.y + 1.4, d.cz - 6, d.cx + 10, d.y + 1.8, d.cz + 6);
      __stand(d.cx, d.y, d.cz + 9);
      K[B.crouch[0]] = true; for (let i = 0; i < 12; i++) __f(); K[B.forward[0]] = true; let far = 0; for (let i = 0; i < 400 && P.pos.z > d.cz + 1; i++) far = Math.max(far, __f()); K[B.forward[0]] = false;
      out.in = +(P.pos.z - d.cz).toFixed(2); K[B.crouch[0]] = false; for (let i = 0; i < 5; i++) far = Math.max(far, __f());
      K[B.jump[0]] = true; G.input.pressed[B.jump[0]] = true; far = Math.max(far, __f()); K[B.jump[0]] = false; for (let i = 0; i < 90; i++) far = Math.max(far, __f());
      out.low = { far: +far.toFixed(2), crouching: P.crouching, y: +(P.pos.y - d.y).toFixed(2) };
      // stood up into the roof all the same
      P.crouching = false; P.height = P.standH; P.vel.set(0, 5, 0); K[B.forward[0]] = true; far = 0; for (let i = 0; i < 30; i++) far = Math.max(far, __f()); K[B.forward[0]] = false;
      out.up = { far: +far.toFixed(2), y: +(P.pos.y - d.y).toFixed(2) }; d.off(); return out;`);
    check(A.in < 1.3 && A.low.crouching && A.low.far < 0.4 && Math.abs(A.low.y) < 0.2, `a jump under a low roof: you stay down where you are (${JSON.stringify(A.low)}, ${A.in} m from its middle)`);
    check(A.up.far < 0.6 && A.up.y > -0.1, `stood up into it: not thrown out, not under the floor (${JSON.stringify(A.up)})`);
    const Bx = await J(`
      const P = G.player, w = G.world, d = __deck(), V = P.pos.constructor; d.add(d.cx - 15, d.y, d.cz - 0.1, d.cx + 15, d.y + 2, d.cz + 0.1); let worst = 0;
      for (const side of [-1, 1]) for (const deep of [0.005, 0.03, 0.08]) for (const [vx, vz] of [[6, 0], [-6, 0], [6, 6], [-6, 6], [6, -6], [-6, -6], [0, 6], [0, -6]]) {
        const q = new V(d.cx, d.y + 0.01, d.cz + side * (0.1 + P.hw - deep)), a = q.clone(); w.pp = true; try { w.moveBox(q, new V(vx, -1, vz), 1 / 120, P.hw, P.standH, { canStep: true }); } finally { w.pp = false; }
        worst = Math.max(worst, q.distanceTo(a)); }
      d.off(); return +worst.toFixed(2);`);
    check(Bx < 0.5, `a hair inside a 30 m fence: a step moves you ${Bx} m at the most`);
    for (const id of ['blink', 'dash', 'leap']) {
      const r = await J(`
        const P = G.player, K = G.input.keys, B = G.BIND, A = G.abilities, d = __deck(); d.add(d.cx - 6, d.y, d.cz - 18, d.cx + 6, d.y + 1.2, d.cz);
        __stand(d.cx, d.y, d.cz + 0.6); K[B.forward[0]] = true; K[B.jump[0]] = true; G.input.pressed[B.jump[0]] = true; let n = 0; while (!P.mantle && n++ < 60) __f(); const up = !!P.mantle; for (let i = 0; i < 4; i++) __f();
        const mid = !!P.mantle; K[B.forward[0]] = false; K[B.jump[0]] = false; const s = A.makeSlot('${id}'), z0 = P.pos.z; A.castNow(s); for (let i = 0; i < 30; i++) __f();
        const r = { up, mid, on: +(z0 - P.pos.z).toFixed(1), y: +(P.pos.y - d.y).toFixed(2) }; d.off(); return r;`);
      check(r.up && r.mid && r.on > 3 && r.y > 1, `${id} on the way up a ledge: ${r.on} m on from it in half a second (${JSON.stringify(r)})`);
    }

    // ---------------- (d) the routes and the steering ----------------
    await p.eval(`window.__gen = (f, n, seed) => { G.Run.field = () => f; const w = G.LevelGen.generate(n, seed, { gates: 3, kind: 'combat' }); if (!w.nf) w.buildNav(); return w; }; window.__at = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; }; 1`);
    for (const [f, n, seed] of [['sanctum', 3, 4001], ['pillars', 3, 4001], ['castle', 5, 4195], ['mine', 5, 4195], ['gate', 4, 4098], ['hamlet', 3, 4001]]) {
      const r = await J(`
        const w = __gen('${f}', ${n}, ${seed}), rng = new G.RNG(7), R = w.reach(w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y)), ok = [], out = { x: 0, z: 0 }, no = []; for (let i = 0; i < R.length; i++) if (R[i] && !w.nb[i]) ok.push(i);
        let cells = 0; for (let t = 0; t < 12; t++) { const a = __at(w, ok[Math.floor(rng.next() * ok.length)]); w.updateFlow(a[0], a[2], a[1]); for (const j of ok) { if (j === w.flowTarget || !(w.ndist[j] < Infinity)) continue; cells++; const q = __at(w, j); if (!w.flowDir(q[0], q[2], out, q[1])) no.push(q); } }
        return { field: w.field, cells, no: no.length, at: no.slice(0, 2) };`);
      check(r.field === f && r.cells > 5000 && !r.no, `${f}: a direction from every place on a route (${JSON.stringify(r)})`);
    }

    // ---------------- (e) the foundry ----------------
    for (const [n, seed] of [[4, 4098], [6, 4292], [4, 4486], [3, 90001]]) {
      const r = await J(`
        const w = __gen('foundry', ${n}, ${seed}), R = w.reach(w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y)); w.updateFlow(w.spawn.x, w.spawn.z, w.spawn.y); let open = 0; const no = [];
        for (let i = 0; i < R.length; i++) if (R[i] && !w.nb[i]) { open++; if (!(w.ndist[i] < Infinity)) no.push(i); } return { open, no: no.length, at: no.slice(0, 2).map((i) => __at(w, i)) };`);
      check(r.open > 500 && !r.no, `foundry ${seed}: a way back from everywhere (${JSON.stringify(r)})`);
    }
    for (const seed of [5131, 5134]) {
      await enter('foundry', seed, 8);
      const M = await J(`
        const P = G.player, w = G.world, FG = G.FieldGen, L = (w.movers || []).filter((m) => m.dx || m.dz); let far = 0, inside = 0, rode = 0, at = null;
        for (const m of L.slice(0, 6)) {
          for (const q of w.movers) q.t = 0; FG.tickMovers(w, 1e-6); let on = null; for (const u of [0, -1, 1]) for (const v of [0, -1, 1]) { const x = (m.x0 + m.x1) / 2 + u, z = (m.z0 + m.z1) / 2 + v; if (!on && w.boxFree(x - 0.4, m.y + 0.05, z - 0.4, x + 0.4, m.y + 1.9, z + 0.4)) on = [x, z]; } if (!on) { rode++; continue; }
          __stand(on[0], m.y, on[1]); const a = P.pos.clone(); let run = 0, best = 0;
          for (let i = 0; i < 60 * 12; i++) { const s = __f(); if (s > far) { far = s; at = __xyz(P.pos); } best = Math.max(best, Math.hypot(P.pos.x - a.x, P.pos.z - a.z)); const h = P.height; run = w.boxFree(P.pos.x - P.hw + 0.03, P.pos.y + 0.06, P.pos.z - P.hw + 0.03, P.pos.x + P.hw - 0.03, P.pos.y + h - 0.02, P.pos.z + P.hw - 0.03) ? 0 : run + 1; inside = Math.max(inside, run); }
          if (best > 2) rode++;
        }
        return { n: Math.min(6, L.length), rode, far: +far.toFixed(2), inside, at };`);
      check(M.n > 0 && M.rode === M.n && M.far < 0.5 && M.inside < 7, `foundry ${seed}: the carriages take you along, and never into anything (${JSON.stringify(M)})`);
    }

    // ---------------- (f) no foe in a hole ----------------
    // (a ring of wall 1.4 m high with a step up to it from outside: walked on to, dropped into, not walked out of)
    const pit = await J(`
      const w = __gen('grave', 3, 5137), W = w.Wn, flat = (i) => !w.nb[i] && w.reachMask[i] && Math.abs(w.nf[i]) < 0.05; let at = null;
      for (let z = 4; z < w.Dn - 12 && !at; z++) for (let x = 4; x < W - 12 && !at; x++) { let ok = true; for (let b = 0; b < 8 && ok; b++) for (let a = 0; a < 7 && ok; a++) ok = flat((z + b) * W + x + a); if (ok) at = [x + 1 - w.xo, z + 1 - w.zo]; }
      if (!at) return { at };
      const [X, Z] = at, add = (x0, z0, x1, z1, y) => w.addCollider(x0, -0.5, z0, x1, y, z1); add(X, Z, X + 5, Z + 1, 1.4); add(X, Z + 4, X + 5, Z + 5, 1.4); add(X, Z + 1, X + 1, Z + 4, 1.4); add(X + 4, Z + 1, X + 5, Z + 4, 1.4); add(X + 1, Z + 5, X + 4, Z + 6, 0.7);
      w.buildNav(); w.reachMask = w.reach(w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y)); w.updateFlow(w.spawn.x, w.spawn.z, w.spawn.y);
      const inPit = (x, z) => x > X + 1 && x < X + 4 && z > Z + 1 && z < Z + 4, rng = new G.RNG(5); let hole = 0, all = 0, no = 0, pit = 0, open = 0;
      for (let i = 0; i < w.nf.length; i++) if (w.reachMask[i] && !w.nb[i] && w.npen[i] <= 0.4 && !(w.ndist[i] < Infinity)) hole++;
      for (let k = 0; k < 400; k++) { const c = w.randomOpenCell(rng, (x, z, i) => w.reachMask[i]); if (c) { all++; if (!(w.ndist[c.i] < Infinity)) no++; } if (w.randomOpenCell(rng, (x, z, i) => w.reachMask[i] && inPit(x, z))) pit++; }
      w.leadsOut = () => true; for (let k = 0; k < 40; k++) if (w.randomOpenCell(rng, (x, z, i) => w.reachMask[i] && inPit(x, z))) open++;
      return { at, hole, all, no, pit, open };`);
    check(pit.hole === 9 && pit.all > 300 && !pit.no && !pit.pit && pit.open > 0, `a pit walked into and not out of: nothing on foot set down in it (${JSON.stringify(pit)}; open: with nobody asking)`);
    for (const [f, n, seed] of [['dusk', 6, 4292], ['shaft', 5, 4195]]) {
      const r = await J(`
        const w = __gen('${f}', ${n}, ${seed}), rng = new G.RNG(5); w.updateFlow(w.spawn.x, w.spawn.z, w.spawn.y); let hole = 0, picked = 0, no = 0; for (let i = 0; i < w.nf.length; i++) if (w.reachMask[i] && !w.nb[i] && w.npen[i] <= 0.4 && !(w.ndist[i] < Infinity)) hole++;
        for (let k = 0; k < 400; k++) { const c = w.randomOpenCell(rng, (x, z, i) => w.reachMask[i]); if (!c) continue; picked++; if (!(w.ndist[c.i] < Infinity)) no++; } return { hole, picked, no };`);
      check(r.hole === 0 && r.picked > 300 && !r.no, `${f}: a way out of every place one can get to, and nothing on foot set down where there is none (${JSON.stringify(r)})`);
    }

    // ---------------- (g) where a crate stood ----------------
    // (and a wall that was there when the area was made and is gone: one storey, and two whose plan is made anew, js/world.js navPatch)
    for (const [f, n, seed] of [['grave', 4, 4195], ['dusk', 4, 4195]]) {
      const r = await J(`
        const w = __gen('${f}', ${n}, ${seed}), si = () => w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y), x = w.spawn.x - 3, z = w.spawn.z - 6, c = w.addCollider(x, 0, z, x + 5, 3, z + 2), un = () => { const R = w.reach(si()); let k = 0; for (let i = 0; i < R.length; i++) if (R[i] !== w.reachMask[i]) k++; return k; };
        w.buildNav(); w.reachMask = w.reach(si()); c.alive = false; w.removeCollider(c); const M = w.reachMask.slice(); w.navPatch(x, z, x + 5, z + 2); const off = un(); w.reachMask = M; return { layers: w.L, stood: un(), off };`);
      check(r.stood > 5 && r.off === 0, `${f}: a wall gone, a foe may walk where it stood (${JSON.stringify(r)})`);
    }
    for (const [f, n, seed] of [['halls', 5, 4195], ['plant', 5, 4195], ['castle', 5, 4195], ['foundry', 4, 4098],
      ['fightpit', 8, 7003],
      ['library', 8, 1010762300]]) {
      const r = await J(`
        const w = __gen('${f}', ${n}, ${seed}), was = G.world, s = w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y), D = w.destructibles.filter((d) => d.alive && d.col), nb = w.nb.slice(), M = w.reachMask.slice(); let opened = 0, no = 0, more = 0; const at = [];
        G.world = w; try { for (const d of D) G.combat.removeDestructibleSilent(d); const R = w.reach(s);
          for (let i = 0; i < R.length; i++) { if (w.reachMask[i] && !R[i]) more++; if (!R[i] || w.nb[i]) continue; if (nb[i]) opened++; const q = __at(w, i); if (!w.reachMask[i] || !G.enemies.walkOk(q[0], q[2], w.nf[i])) { no++; if (at.length < 3) at.push(q); } }
          for (let i = 0; i < M.length; i++) if (M[i] && !w.reachMask[i]) more++; } finally { G.world = was; }
        return { things: D.length, layers: w.L, opened, no, more, at };`);
      check(r.things > 3 && r.opened > 0 && !r.no && !r.more, `${f}: every place come open where a thing was broken is one a foe may walk on (${JSON.stringify(r)})`);
    }
    check(!p.errs.length, 'no page error ' + p.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'the test stopped: ' + (e.stack || e)); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `FOOTING TEST FAILED (${fails.length})` : 'FOOTING TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
