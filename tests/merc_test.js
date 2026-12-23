'use strict';
// The mercenaries (js/rooms2.js spawnMerc, js/mercfigs.js), solo, the game stepped by hand:
//  - each of the five is a figure of its own with its marks, goes to a foe and strikes it: what a blow does and the time from one to the
//    next as its table says (R2.mercStats, MERCS cd), never sooner than its range allows;
//  - down for 10 s, lying, then up with half its HP; the bowman's arrow and the others' blows leave from their weapon;
//  - 衛生兵 gives back its share of your HP every few seconds, and takes the bandage out for it; the next area: it is there beside you;
//  - an elite area, on a field of one storey and on one of storeys: it comes up to the great foe and strikes it, and does not stand in it;
//  - the captain at his post is a person who turns to you.
//   COOP_PORT=9955 [SHOTS=<folder>] node tests/merc_test.js [flat field, default grave] [field of storeys, default foundry]      (about 1.5 min, the sound off)
const path = require('path'), fs = require('fs');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9955, SHOTS = process.env.SHOTS || '';
const FLAT = process.argv[2] || 'grave', TALL = process.argv[3] || 'foundry';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted(360000);
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const shot = async (n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.shot(path.join(SHOTS, 'merc_' + n + '.png')); } };
    await p.eval("window.ABYSS_NOARR = 1; G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && !G.game._warming', 90000);
    await p.running(undefined, 120000);
    await J(`
      const GM = G.game, P = G.player, C = G.combat, R2 = G.Rooms2;
      GM.dev = { god: true, speed: 1 };
      window.__hits = []; const de = C.damageEnemy; C.damageEnemy = function (e, d, i) { if (i && i.src === 'ally') __hits.push({ t: GM.time, e, d, x: R2.mercAlly ? R2.mercAlly.ent.pos.x : 0, z: R2.mercAlly ? R2.mercAlly.ent.pos.z : 0 }); return de.apply(this, arguments); };
      window.__shots = []; const sh = G.MercFigs.shot; G.MercFigs.shot = function (t, a, b) { const w = R2.mercAlly.mdl.fig.tip(new THREE.Vector3()); __shots.push(w.distanceTo(a)); return sh.apply(this, arguments); };
      // secs of play by hand; hold: you stay where you are; each: every step
      window.__run = (secs, each) => { for (let t = 0; t < secs; t += 1 / 30) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } P.dead = false; P.st = {}; if (each) { if (each(t) === false) return t; } GM.step(1 / 30, 1); } return secs; };
      window.__enter = async (n, kind, f, seed) => { G.Run.field = () => f; GM.seed = seed; GM.area = n - 1; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(n, kind); for (let i = 0; i < 1200 && (GM._warming || GM.transitioning); i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 500)); return !!G.world; };
      window.__hire = (type) => { GM.run.merc = { type, lv: 1, xp: 0, left: 8, downs: 0, dArea: GM.area }; if (R2.mercAlly) { R2.mercAlly.dead = true; __run(0.1); } __hits.length = 0; __shots.length = 0; return R2.spawnMerc(); };
      // an open cell some way off you, in your sight
      window.__spot = (d0, d1) => { const w = G.world, a = new THREE.Vector3(P.pos.x, P.pos.y + 1.2, P.pos.z); let best = null, bs = 1e9; for (let i = 0; i < w.N; i++) { if (w.nb[i] || (w.reachMask && !w.reachMask[i])) continue; const x = (i % w.Wn) - w.xo + 0.5, z = ((i / w.Wn) | 0) - w.zo + 0.5, d = Math.hypot(x - P.pos.x, z - P.pos.z); if (d < d0 || d > d1 || Math.abs(w.nf[i] - P.pos.y) > 1) continue; const s = Math.abs(d - (d0 + d1) / 2) + w.npen[i] * 4; if (s < bs && w.los(a, new THREE.Vector3(x, w.nf[i] + 1.2, z))) { bs = s; best = new THREE.Vector3(x, w.nf[i], z); } } return best; };
      return 1;`);
    // ---- the five, each at an ordinary foe that stands still
    await J(`await __enter(2, 'combat', '${FLAT}', 4242); return 1;`);
    const kinds = await J('return Object.keys(G.Rooms2.MERCS);');
    check(kinds.join() === 'sword,bow,shield,mage,medic', 'the five of them: ' + kinds.join());
    for (const k of kinds) {
      const r = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2, d = R2.MERCS.${k};
        for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.removed = true; }
        const a = __hire('${k}'); const s = __spot(8, 13) || P.pos.clone(), e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, s, { noSplit: true }); e.maxHp = e.hp = 1e9; e.knockback = () => {}; for (let i = 0; i < 120 && e.spawning; i++) e.update(1 / 30); e.pos.copy(s); e.spawning = false; if (e.updateHits) e.updateHits(); e.update = () => {};
        let marks = 0, meshes = 0; a.mdl.group.traverse((o) => { if (o.userData.allyFx) marks++; else if (o.isMesh) meshes++; });
        const yaw = [], feet = a.ent.pos.y; __run(9, () => { P.hp = P.stats.maxHp; });
        const h = __hits.filter((q) => q.e === e), gaps = h.slice(1).map((q, i) => q.t - h[i].t), far = Math.max(...h.map((q) => Math.hypot(q.x - e.pos.x, q.z - e.pos.z) - e.radius));
        const st = R2.mercStats(GM.run.merc), out = { name: d.name, n: h.length, first: h[0] && h[0].t, dmg: [...new Set(h.map((q) => q.d))], want: st.dmg, lo: Math.min(...gaps), hi: Math.max(...gaps), cd: d.cd, range: d.range, far, marks, meshes, tip: Math.max(...__shots), near: Math.hypot(a.ent.pos.x - e.pos.x, a.ent.pos.z - e.pos.z) };
        // down, lying, and up again
        a.hurt(1e9); const down = a.down; __run(5); const lie = a.mdl.fig.lie, d5 = a.down; __run(5.3); out.down = [down, lie, +d5.toFixed(1), a.down <= 0, +(a.hp / R2.mercStats(GM.run.merc).cap).toFixed(2), GM.run.merc.downs];
        e.alive = false; e.removed = true; return out;`);
      console.log('  ', JSON.stringify(r));
      check(r.n >= 3 && r.meshes > 10 && r.marks > 10, `${r.name}: a figure with its marks, strikes (${r.n} blows, ${r.meshes} pieces)`);
      check(r.dmg.length === 1 && Math.abs(r.dmg[0] - r.want) < 1e-6, `${r.name}: a blow does ${r.want} (${r.dmg.join('/')})`);
      check(r.lo >= r.cd - 0.05 && r.hi <= r.cd + (k === 'bow' ? 0.2 : 0.08), `${r.name}: one every ${r.cd} s (${r.lo.toFixed(2)} - ${r.hi.toFixed(2)})`);
      check(r.far <= r.range + 1.05, `${r.name}: from within its reach (${r.far.toFixed(1)} of ${r.range} m)`);
      check(r.tip < 0.6, `${r.name}: out of its weapon (${r.tip.toFixed(2)} m off its end)`);
      check(r.down[0] === 10 && r.down[1] > 0.5 && r.down[3] && Math.abs(r.down[4] - 0.5) < 0.12 && r.down[5] === 1, `${r.name}: down 10 s, lying, up with half (${r.down.join(' ')})`);
      await shot('foe_' + k);
    }
    // ---- 衛生兵: your HP
    const M = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2; for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.removed = true; }
      const s = __spot(20, 30) || __spot(8, 20), e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, s, { noSplit: true }); e.maxHp = e.hp = 1e9; e.update = () => {}; e.untargetable = true;
      const a = __hire('medic'), heal = G.combat.heal; let got = []; G.combat.heal = function (v) { got.push([+GM.time.toFixed(2), v]); return heal.apply(this, arguments); }; __run(9, () => { P.hp = P.stats.maxHp * 0.5; }); G.combat.heal = heal;
      const out = { got, want: P.stats.maxHp * R2.mercStats(GM.run.merc).healPct, tends: a.ent.tends }; got = []; e.alive = false; e.removed = true; return out;`);
    check(M.got.length === 2 && M.got.every((g) => Math.abs(g[1] - M.want) < 1e-6) && Math.abs(M.got[1][0] - M.got[0][0] - 4) < 0.1 && M.tends === 2, `傭兵衛生兵: ${M.want} HP every 4 s, the bandage out each time (${JSON.stringify(M)})`);
    // ---- the next area, and the great foes of an elite one: one storey, storeys
    for (const [f, what] of [[FLAT, 'one storey'], [TALL, 'storeys']]) {
      const A = await J(`const R2 = G.Rooms2, P = G.player; G.game.run.merc = { type: 'sword', lv: 1, xp: 0, left: 8, downs: 0, dArea: 0 }; const old = R2.mercAlly, H = G.Hunt; H.pick = () => [H.OK[0]]; H.count = () => 1; await __enter(9, 'elite', '${f}', 7100);
        const a = R2.mercAlly; return { there: !!a && a !== old && !a.dead, d: a ? Math.hypot(a.ent.pos.x - P.pos.x, a.ent.pos.z - P.pos.z) : null, L: G.world.navLayers || 1, id: H.OK[0] };`);
      check(A.there && A.d < 12, `the next area (${f}): it is there with you (${A.d && A.d.toFixed(1)} m)`); check((A.L > 1) === (what === 'storeys'), `${f}: ${what}`);
      for (const k of kinds) {
        const r = await J(`const GM = G.game, P = G.player, R2 = G.Rooms2, H = G.Hunt; for (const e of G.enemies.list) if (e.alive && !e.boss) { e.alive = false; e.removed = true; }
          for (let i = 0; i < 40 && !(H.plan && H.plan.done); i++) __run(0.1); const b = G.bosses.list.find((x) => x && x.hu) || G.bosses.active; if (!b) return null;
          const a = __hire('${k}'), d = R2.MERCS.${k}, S = {}; let into = 0, all = 0, n = 0;
          const secs = __run(30, () => { P.hp = P.stats.maxHp; b.hp = b.maxHp * 0.95; a.hp = R2.mercStats(GM.run.merc).cap; for (const e of G.enemies.list) if (e.alive && !e.boss) { e.alive = false; e.removed = true; }
            all++; for (const q of b.parts) if (q.alive) { const o = R2.mercSpan(q, a.ent.pos, S); if (!o.up && o.gap < -0.45) { into++; break; } } n = __hits.length; return n < 6; });
          return { id: b.def.id, secs: +secs.toFixed(1), n, on: __hits.every((q) => q.e.boss), into: +(into / Math.max(1, all)).toFixed(2), dist: +Math.hypot(a.ent.pos.x - b.pos.x, a.ent.pos.z - b.pos.z).toFixed(1), dmg: [...new Set(__hits.map((q) => q.d))], want: R2.mercStats(GM.run.merc).dmg };`);
        console.log('  ', f, k, JSON.stringify(r));
        check(r && r.n >= 3 && r.on, `${f}: ${k} comes up to the great foe and strikes it (${r && r.n} in ${r && r.secs} s)`);
        check(r && r.into < 0.25, `${f}: ${k} does not stand inside it (${r && r.into})`);
      }
      await shot('elite_' + f);
    }
    // ---- the captain at his post
    const C = await J(`const P = G.player; await __enter(4, 'merc', '${FLAT}', 4242); const it = G.world.interactables.find((x) => x.type === 'npc' && x.ev && x.ev.id === 'merc'); if (!it) return null; const m = it.model.group.position;
      P.pos.set(m.x + 2.5, P.pos.y, m.z + 1.5); __run(2, () => { P.pos.x = m.x + 2.5; P.pos.z = m.z + 1.5; P.vel.set(0, 0, 0); }); const f = it.model.fig; let n = 0; f.group.traverse((o) => { if (o.isMesh) n++; });
      return { type: f.type, off: Math.abs(G.U.wrapAngle(f.group.rotation.y - Math.atan2(P.pos.x - m.x, P.pos.z - m.z))), n, left: G.MercFigs.needed().length, names: Object.values(G.Rooms2.MERCS).map((d) => d.name) };`);
    check(C && C.type === 'captain' && C.n > 10 && C.off < 0.2 && C.left === 0, `the captain, turned to you, and all he has to hire made ready behind the black (${JSON.stringify(C)})`);
    check(C && C.names.includes('傭兵術士') && !C.names.includes('傭兵魔術師'), 'their names');
    await shot('captain');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `MERC TEST FAILED (${fails.length})` : 'MERC TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
