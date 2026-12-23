'use strict';
// The rooms the bouts of a fight between players are fought in (js/coop/venue.js), on one page against the machine:
//   - each bout after the first is in a guardian's room of the run, not the same twice running;
//   - its floor stays whole however long the bout lasts, and what was set down on it with it; the machine - standing, walking, fighting -
//     does not fall off it;
//   - all of the guardians' rooms and the last field are made, with floor to stand on and the way in shut.
// (two players in the same room: versus_test.js)          node tests/coop/vsroom_test.js
const R = require('./vs_rig');
(async () => {
  const H = await R.begin(), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await R.open(H), J = p.J; await p.bout({ ai: 'normal' });
    // __f.step(n): n frames, you kept whole and where __f.at says; low: how deep the machine has been
    await p.eval(`(() => { const F = window.__f = { at: null, low: 9, far: 0, whole: true };
      F.step = (n, until) => { const K = G.Coop, P = G.player, GM = G.game; for (let i = 0; i < n; i++) { const b = G.Dev.versus.bots()[0], c = G.world.arenaCenter;
        // (the developer's panel comes up a moment after the first bout is begun: the fight stands still behind it)
        if (K.VS.S.ph !== 'rest' && !P.dead && GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; }
        if (F.whole && !P.dead) P.hp = P.stats.maxHp; if (b) b.hp = b.max; if (F.at && K.VS.S.ph === 'fight') { P.pos.copy(F.at); P.vel.set(0, 0, 0); }
        __vc.step(1); if (b && K.VS.S.ph === 'fight') { F.low = Math.min(F.low, b.pos.y); F.far = Math.hypot(b.pos.x - c.x, b.pos.z - c.z); } if (until && until()) return i; } return -1; };
      F.to = (s) => { const v = G.Coop.VS, d = (s - v.fightT()) * 1000; v.S.t0 -= d; v.H.f0 -= d; };
      F.free = () => { const w = G.world, c = w.arenaCenter; for (let r = 0; r < 5; r += 0.5) for (let k = 0; k < 16; k++) { const x = c.x + Math.cos(k / 8 * 3.1416) * r, z = c.z + Math.sin(k / 8 * 3.1416) * r, y = w.floorBelow(x, c.y + 2.5, z); if (Math.abs(y - c.y) < 0.3 && w.boxFree(x - 0.4, y + 0.1, z - 0.4, x + 0.4, y + 1.9, z + 0.4)) return new THREE.Vector3(x, y + 0.02, z); } return c.clone(); };
      F.grid = () => { const w = G.world, L = []; for (let z = 2.25; z < 75; z += 1.5) for (let x = 2.25; x < 75; x += 1.5) L.push(+w.floorBelow(x, 2.5, z).toFixed(2)); return L; };
      return 1; })()`);
    const phase = async (ph, n) => { for (let i = 0; i < 12; i++) if ((await p.eval(`__f.step(300, () => G.Coop.VS.S.ph === '${ph}' && G.Coop.VS.S.n === ${n})`)) >= 0) return true; return p.eval(`G.Coop.VS.S.ph === '${ph}' && G.Coop.VS.S.n === ${n}`); };
    // ---------------- the draw
    const dr = await J("(() => { const V = G.Coop.Venue, L = V.pool(); let w = L[0], same = 0; const got = new Set(); for (let i = 0; i < 300; i++) { const n = V.draw(w); if (n === w) same++; got.add(n); w = n; } return { L, same, got: got.size, boss: L.every((n) => G.Run.isBoss(n)) }; })()");
    check(dr.L.length >= 3 && dr.boss && dr.same === 0 && dr.got === dr.L.length, 'the guardians\' rooms of the run are drawn, every one of them, never the same twice running ' + JSON.stringify(dr));
    // ---------------- four bouts, the machine of another kind in each
    const rooms = []; let n = 1;
    for (const ai of ['normal', 'still', 'walk', 'strong']) {
      check(await phase('fight', n), `bout ${n} is fought`);
      rooms.push(await p.eval('G.Coop.Venue.at()'));
      const g0 = await J('__f.grid()');
      await p.eval(`G.Dev.versus.set('ai', '${ai}'); __f.at = __f.free(); __f.low = 9; __f.step(30); __f.to(115); 1`);
      // (things of yours out by the wall)
      if (n === 1) await p.eval("(() => { const w = G.world, C = G.combat; let q = null; for (let x = 6; x < 24 && !q; x++) for (let z = 8; z < 24 && !q; z++) { const y = w.floorBelow(x, 2.5, z); if (Math.abs(y) < 0.1 && w.boxFree(x - 1, 0.1, z - 1, x + 1, 2, z + 1)) q = new THREE.Vector3(x, y, z); } C.spawnTurret(q.clone(), 400, 1); C.zone(q.clone(), 2, 400, 'fire', 1, {}); return 1; })()");
      const n0 = n === 1 ? await J('[G.combat.allies.length, G.combat.zones.length]') : null;
      for (let i = 0; i < 24; i++) await p.eval('__f.step(180); 1');
      const end = await J("({ ph: G.Coop.VS.S.ph, t: G.Coop.VS.fightT(), low: __f.low, me: G.player.dead, by: G.game.lastCause, g: __f.grid() })"), deep = Math.min(...g0.filter((y) => y > -20)); // (a room with water in it goes down some way)
      check(end.ph === 'fight' && end.t > 180 && end.g.every((y, i) => Math.abs(y - g0[i]) < 0.011), `room ${rooms[rooms.length - 1]}: at ${end.t.toFixed(0)} s its floor is as it was ${end.ph === 'fight' ? '' : [end.ph, end.me, end.by, p.errs.slice(-2).join(' | ').slice(0, 500)]}`);
      check(end.low > deep - 0.6, `the machine (${ai}) keeps on the floor (${end.low.toFixed(2)})`);
      if (n === 1) { const n1 = await J('[G.combat.allies.length, G.combat.zones.length]'); check(n0[0] > 0 && n0[1] > 0 && n1[0] >= n0[0] && n1[1] >= n0[1], `what was set down there is there still ${n0} -> ${n1}`); }
      await p.eval("__f.at = null; G.player.hp = 1; __f.whole = false; G.combat.damagePlayer(50, { src: 'fall', cause: '落下' }); __f.step(400, () => G.Coop.VS.S.ph !== 'fight'); __f.whole = true; 1");
      check(await p.eval("G.Coop.VS.S.ph === 'end' && G.Coop.VS.S.wn === 1"), 'one who falls has lost');
      check(await phase('rest', n), 'the scores'); await p.eval('__f.step(240); 1');
      check(await p.eval('!G.Coop.Venue.busy() && G.world.venue === G.Coop.VS.H.vn'), 'the next room is there while the scores are up');
      n++;
    }
    check(rooms.every((r, i) => !i || r !== rooms[i - 1]) && rooms.slice(1).every((r) => dr.L.includes(r)), 'the rooms one after another: ' + rooms.join(' '));
    // ---------------- left: the run's own room again
    await p.eval('G.Dev.versus.stop(true); __f.step(120); 1'); await R.sleep(300);
    const hm = await J('[G.Coop.live, G.Coop.Venue.at(), G.game.area, G.game.stage]'); check(!hm[0] && hm[1] === hm[2] && hm[3] === 'boss', 'ended: the room it began in ' + hm);
    // ---------------- every guardian's room
    await p.eval('__vc.stop(); 1'); await p.bout({ ai: 'still' }); await p.eval('window.__of = G.Run.field; 1');
    const F = await J('Object.keys(G.Run.FIELD_BOSS)'), bad = [];
    for (const f of F) {
      const r = await J(`(() => { const K = G.Coop, V = K.Venue; G.Run.field = () => '${f}'; G.bosses.forceSet = [G.Run.FIELD_BOSS['${f}']]; const vn = V.at() === 14 ? 21 : 14; K.VS.H.vn = vn; V.hear({ ph: 'ready', vn });
        const w = G.world, q = __f.free(), g = w.bossGate; return { f: w.field, vn: w.venue === vn, cells: K.VS.cells().length, floor: __f.grid().filter((y) => y > -20).length, y: +(q.y - w.arenaCenter.y).toFixed(2), shut: !g || g.shut === true }; })()`);
      const ok = r.f === f && r.vn && r.cells > 8 && r.floor > 200 && Math.abs(r.y) < 0.5 && r.shut;
      if (!ok) bad.push(f); console.log('      ' + (ok ? '' : 'BAD ') + f + ' ' + JSON.stringify(r));
    }
    check(!bad.length, `the ${F.length} guardians' rooms can be fought in ${bad.join(' ')}`);
    // ---------------- the last field: its tiles stay up
    await p.eval('G.Run.field = window.__of; G.bosses.forceSet = null; __vc.start(); G.Dev.versus.stop(); __f.step(60); __vc.stop(); 1'); await R.sleep(300);
    await p.bout({ ai: 'normal', at: 'last' }); await p.eval('__f.at = __f.free(); __f.low = 9; __f.step(30); __f.to(115); 1'); for (let i = 0; i < 24; i++) await p.eval('__f.step(180); 1');
    const T1 = await J('({ n: G.world.tiles.length, up: G.world.tiles.filter((q) => q.state === "up").length, ph: G.Coop.VS.S.ph, low: __f.low, t: G.Coop.VS.fightT() })');
    check(T1.n > 20 && T1.up === T1.n && T1.ph === 'fight' && T1.t > 180 && T1.low > -0.6, 'the last field: every tile stays up, the machine on them ' + JSON.stringify(T1));
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 700));
  } finally { H.end(); }
  console.log(fails.length ? `\nCOOP VERSUS ROOM TEST FAILED (${fails.length})` : '\nCOOP VERSUS ROOM TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
