'use strict';
// Guardians in groups (js/multiboss.js, runplan.js R.bossCount / R.bossSetFor), solo:
//  - how many stand in a hall: extra lv 6-10 (the nightmare) two, lv 11 (the abyss) three, every other difficulty one (extra's last area too: R.MULTI_LAST, its group all deep - bossabyss.js)
//  - the draw: the same for the same run (seeded), never a guardian met earlier in the run, a same-guardian group about one time in ten
//  - their health together is one guardian's (each 1/n of its own); a forced pair of the same guardian
//  - a long fight of three: never two big moves at once
//  - a duel: the others step out of the ring, take no harm, do not attack; when it ends they come back one after another
//  - one falls: the fight goes on, the others unchanged; all fall: the fight ends once (one chest, the exits, the flask refilled once)
//   node tests/multiboss_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9561;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, code) => JSON.parse(await p.eval('JSON.stringify(' + code + ')'));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'extra', lv: 5 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(400);

    // ---------------- counts ----------------
    const cnt = await J(p, `(() => { const R = G.Run, o = {};
      for (const d of [{ id: 'easy', lv: 0 }, { id: 'normal', lv: 0 }, { id: 'hard', lv: 0 }].concat([1,2,3,4,5,6,7,8,9,10,11].map((lv) => ({ id: 'extra', lv }))))
        o[d.id + d.lv] = [R.bossCount(undefined, d), R.bossCount(7, d), R.bossCount(14, d), R.bossCount(21, d)];
      return o; })()`);
    console.log('     ', JSON.stringify(cnt));
    check(['easy0', 'normal0', 'hard0', 'extra1', 'extra4', 'extra5'].every((k) => cnt[k].every((n) => n === 1)), 'one guardian up to extra 5 (lv 5)');
    check([6, 7, 8, 9, 10].every((lv) => cnt['extra' + lv][0] === 2 && cnt['extra' + lv][1] === 2 && cnt['extra' + lv][2] === 2), 'nightmare 1-5 (lv 6-10): two at once');
    check(cnt.extra11[0] === 3 && cnt.extra11[1] === 3 && cnt.extra11[2] === 3, 'abyss (lv 11): three at once');
    check(cnt.extra1[3] === 1 && cnt.extra5[3] === 1 && cnt.extra6[3] === 2 && cnt.extra10[3] === 2 && cnt.extra11[3] === 3, 'the last area: its group as any hall (extra lv 1-5 one, nightmare lv 6-10 two, abyss lv 11 three)');

    // ---------------- the draw ----------------
    const dr = await J(p, `(() => { const R = G.Run, GM = G.game, s0 = GM.seed, cur = R.cur, o = { det: true, rep: 0, same: 0, groups: 0, sizes: {}, lastOne: true, onlyOk: true };
      try {
        for (const lv of [6, 11]) { R.cur = { id: 'extra', lv };
          for (let s = 1; s <= 400; s++) { GM.seed = s * 7919 + lv;
            const a = R.bossSetFor(7), b = R.bossSetFor(14), a2 = R.bossSetFor(7), last = R.bossSetFor(21);
            if (a.join() !== a2.join() || R.bossFor(7) !== a[0]) o.det = false;
            if (last.length !== (lv >= 11 ? 3 : 2) || last.includes('sovereign')) o.lastOne = false;
            for (const g of [a, b]) { o.sizes[g.length] = (o.sizes[g.length] || 0) + 1; o.groups++; if (new Set(g).size === 1) o.same++; if (g.some((id) => !G.bosses.multiOk(id))) o.onlyOk = false; }
            const ua = new Set(a); if (b.some((id) => ua.has(id))) o.rep++;
          } }
      } finally { GM.seed = s0; R.cur = cur; }
      return o; })()`);
    console.log('     ', JSON.stringify(dr));
    check(dr.det, 'the same run draws the same group (and its first is the old single draw)');
    check(dr.rep === 0, 'a guardian met earlier in the run is not met again');
    check(dr.sizes[2] === 800 && dr.sizes[3] === 800, 'groups of two at extra 5, of three at extra 10');
    check(dr.same > 1600 * 0.05 && dr.same < 1600 * 0.16, `about one group in ten is one guardian repeated (${dr.same} of 1600)`);
    check(dr.onlyOk, 'only guardians that can share a hall are drawn into a group');
    check(dr.lastOne, 'the last area draws its group (never the sovereign)');

    // ---------------- health ----------------
    const enter = async (set, n) => {
      await p.eval(`G.bosses.forceSet = ${JSON.stringify(set)}; G.bosses.clear(); G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(${n || 7}, 'boss'); 1`);
      await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter", 20000);
      await sleep(400);
      await p.eval("(() => { const w = G.world, P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
      await p.until(`G.bosses.all().length === ${set.length}`, 20000);
    };
    // a guardian alone, as the hall would hold it, for the health to compare with
    const solo = {};
    for (const id of ['lich', 'arbiter', 'foxfire']) {
      await enter([id]);
      solo[id] = await p.eval('G.bosses.active.maxHp');
    }
    await enter(['lich', 'arbiter']);
    const h2 = await J(p, "G.bosses.all().map((b) => ({ id: b.def.id, mx: b.maxHp, hp: b.hp }))");
    check(h2.length === 2 && Math.abs(h2[0].mx - solo.lich / 2) < 2 && Math.abs(h2[1].mx - solo.arbiter / 2) < 2, `a pair: each half of its own health ${JSON.stringify(h2)} / ${JSON.stringify(solo)}`);
    const bars = await J(p, "(() => { const m = document.getElementById('boss-multi'); return { multi: document.getElementById('bossbar').classList.contains('multi'), n: m ? m.children.length : 0, vis: m ? getComputedStyle(m).display : '' }; })()");
    check(bars.multi && bars.n === 2 && bars.vis === 'flex', 'two bars side by side ' + JSON.stringify(bars));
    await enter(['lich', 'arbiter', 'foxfire']);
    const h3 = await J(p, "G.bosses.all().map((b) => ({ id: b.def.id, mx: b.maxHp }))");
    check(h3.length === 3 && Math.abs(h3[0].mx - solo.lich / 3) < 2 && Math.abs(h3[1].mx - solo.arbiter / 3) < 2 && Math.abs(h3[2].mx - solo.foxfire / 3) < 2, 'a trio: each a third of its own ' + JSON.stringify(h3));
    // a pair of one guardian
    await enter(['hollowknight', 'hollowknight']);
    const same = await J(p, "G.bosses.all().map((b) => ({ id: b.def.id, x: +b.pos.x.toFixed(1), mbI: b.mbI }))");
    check(same.length === 2 && same[0].id === 'hollowknight' && same[1].id === 'hollowknight' && same[0].x !== same[1].x, 'a forced pair of the same guardian, apart from each other ' + JSON.stringify(same));

    // ---------------- a long fight of three: one big move at a time ----------------
    await enter(['ashdrake', 'karakuri', 'weaver']);
    await p.eval(`(() => { window.__mb = { frames: 0, over: 0, big: {}, maxBig: 0 }; const P = G.player; P.invulnT = 1e9; const d0 = G.combat.damagePlayer; G.combat.damagePlayer = function () { return 0; };
      const BS = G.bosses, t0 = BS.tick; BS.tick = function (dt) { const r = t0.apply(this, arguments); let n = 0; for (const b of BS.all()) if (!b.dead && BS.isBig(b, b.act)) { n++; const k = b.def.id + ':' + (b.act.k || b.act.id); __mb.big[k] = (__mb.big[k] || 0) + 1; } __mb.frames++; if (n > 1) __mb.over++; __mb.maxBig = Math.max(__mb.maxBig, n); return r; };
      for (const b of BS.all()) for (const q of b.parts) { q.hp = q.maxHp = 1e9; } for (const b of BS.all()) { b.hp = b.maxHp = 1e9; } return 1; })()`);
    // stepped by hand (the page's own frames are slow in a background tab): 90 s of fight
    for (let k = 0; k < 18; k++) await p.eval("(() => { const GM = G.game; for (let i = 0; i < 300; i++) { const dt = 1 / 60; GM.time += dt; G.player.pos.set(G.world.arenaCenter.x + Math.sin(GM.time * 0.3) * 8, 0, G.world.arenaCenter.z + Math.cos(GM.time * 0.3) * 8); G.enemies.update(dt); G.bosses.tick(dt); G.combat.update(dt); G.fx.update(dt, G.camera, G.renderer); } return 1; })()");
    const lg = await J(p, '__mb');
    console.log('      big moves seen:', JSON.stringify(lg.big));
    check(lg.frames >= 5000 && lg.over === 0, `90 s of three guardians: never two big moves at once (${lg.over} of ${lg.frames} frames)`);
    check(Object.keys(lg.big).length >= 3, 'and big moves did happen');

    // ---------------- a duel ----------------
    await enter(['hollowknight', 'lich']);
    await p.eval("(() => { window.__hits = []; G.combat.damagePlayer = function (dmg, info) { if (info && info.attacker && info.attacker.boss) __hits.push({ id: ((G.bosses.ownerOf(info.attacker) || info.attacker).def || {}).id, duel: !!G.Duel.cur }); return 0; }; const b = G.bosses.all()[0]; b.hp = b.maxHp * 0.69; return 1; })()");
    await p.until('!!G.Duel.cur', 8000).catch(() => {});
    await sleep(1500);
    const du = await J(p, `(() => { const D = G.Duel.cur, BS = G.bosses, [a, b] = BS.all(); if (!D) return { on: false };
      const q = b.parts[0], hp0 = b.hp; const r = G.combat.damageEnemy(q, 999, { src: 'bullet', pos: q.centerPos() });
      return { on: true, duelist: D.b === a, held: !!b._held, act: !!b.act, dist: Math.hypot(b.pos.x - D.c.x, b.pos.z - D.c.z), R: D.R, dmg: r, hp: b.hp === hp0, minions: G.enemies.list.filter((e) => e.alive && !e.boss).length }; })()`);
    console.log('     ', JSON.stringify(du));
    check(du.on && du.duelist, 'the first guardian calls its duel');
    check(du.held && !du.act, 'the other waits, no attack under way');
    check(du.dmg === 0 && du.hp, 'the waiting one takes no harm');
    await p.until('G.Duel.cur && G.Duel.cur.combo', 12000).catch(() => {});
    await sleep(3000);
    const du2 = await J(p, "(() => { const D = G.Duel.cur, b = G.bosses.all()[1]; return { on: !!D, dist: D ? Math.hypot(b.pos.x - D.c.x, b.pos.z - D.c.z) : 0, R: D ? D.R : 0, other: __hits.filter((h) => h.duel && h.id !== 'hollowknight').length, hits: __hits.slice(-12) }; })()");
    check(du2.dist > du2.R, `it stands outside the ring (${du2.dist.toFixed(1)} > ${du2.R})`);
    check(du2.other === 0, 'no blow of it lands during the duel ' + JSON.stringify(du2.hits));
    await p.eval('G.Duel.abort(); 1');
    await sleep(300);
    const rel = await J(p, "G.bosses.all().map((b) => ({ held: !!b._held, cd: b.cd }))");
    check(rel.every((r) => !r.held) && rel[1].cd > 1.4, 'after the duel it comes back, its first attack a moment later ' + JSON.stringify(rel));

    // ---------------- the fall ----------------
    await enter(['lich', 'arbiter', 'foxfire']);
    await p.eval(`(() => { window.__end = { def: 0, clear: 0, refill: 0, gates: 0 }; const GM = G.game;
      if (!GM.__mbw) { GM.__mbw = 1; const o = GM.onBossDefeated; GM.onBossDefeated = function () { __end.def++; return o.apply(this, arguments); }; const f = G.Flask && G.Flask.refill; if (f) G.Flask.refill = function () { __end.refill++; return f.apply(this, arguments); }; const g = G.Areas.openGates; G.Areas.openGates = function () { __end.gates++; return g.apply(this, arguments); }; }
      G.combat.damagePlayer = function () { return 0; }; return 1; })()`);
    const chests0 = await p.eval("G.world.interactables.filter((i) => i.type === 'chest').length");
    await p.eval("(() => { const [a, b, c] = G.bosses.all(); window.__hpB = b.maxHp; window.__hpC = c.maxHp; for (const q of a.parts) q.hp = 0; a.hp = 0; a.kill(); return 1; })()");
    await p.until('G.bosses.list.length && G.bosses.list[0]._gone', 15000).catch(() => {});
    const one = await J(p, "({ cleared: !!G.game.areaCleared, left: G.bosses.all().length, def: __end.def, same: G.bosses.all()[0].maxHp === __hpB && G.bosses.all()[1].maxHp === __hpC, bars: document.getElementById('boss-multi') ? document.getElementById('boss-multi').children.length : 0, shown: !document.getElementById('bossbar').classList.contains('hidden') })");
    check(!one.cleared && one.left === 2 && one.def === 0, 'one falls: the fight goes on ' + JSON.stringify(one));
    check(one.same, 'the others are not made stronger');
    check(one.shown && one.bars === 2, 'the bars stay up for the rest');
    await p.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
    await p.until('G.game.areaCleared', 15000).catch(() => {});
    await sleep(800);
    const fin = await J(p, `({ cleared: !!G.game.areaCleared, def: __end.def, refill: __end.refill, gates: __end.gates, chests: G.world.interactables.filter((i) => i.type === 'chest').length - ${chests0}, list: G.bosses.list.length, bar: document.getElementById('bossbar').classList.contains('hidden') })`);
    console.log('     ', JSON.stringify(fin));
    check(fin.cleared && fin.def === 1, 'all fallen: the fight ends once');
    check(fin.refill === 1 && fin.gates === 1 && fin.chests === 1, 'one chest, the exits open, the flask refilled once');
    check(fin.bar && fin.list === 0, 'the bars go');

    // ---------------- the save in the middle of a run ----------------
    const rs = await J(p, `(() => { const R = G.Run, GM = G.game, s0 = GM.seed, cur = R.cur; try { R.cur = { id: 'extra', lv: 7 }; GM.seed = 424242; const a = R.bossSetFor(14).join(); R.bossSetFor(7); GM.seed = 1; R.bossSetFor(14); GM.seed = 424242; return { a, b: R.bossSetFor(14).join() }; } finally { GM.seed = s0; R.cur = cur; } })()`);
    check(rs.a === rs.b && rs.a.split(',').length === 2, 'resumed on the same seed: the same group ' + rs.a);
    const errs = p.errs.filter((e) => !/favicon|404/.test(e));
    check(!errs.length, 'no error on the page ' + errs.slice(0, 3).join(' | '));
  } catch (e) { console.error(e); fails.push('exception: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nMULTIBOSS FAILED (${fails.length})` : '\nMULTIBOSS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
