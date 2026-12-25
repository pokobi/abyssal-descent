'use strict';
// 秘伝の書 (js/tome.js): a guardian's fall drops a scroll (two in easy at the first, none at the last guardian or with nothing left to
// choose); it lies on floor you can walk to and stand by (never in a pit, lava, water or a wall: checked in the guardian halls and an
// ordinary area of several fields, from many points); picked up, the hands open it and the choice is up within 1.2 s, the game held as on
// the perk screen; a gate does not let you on while it lies there (you are put back out of the gate, told, and its marker shown); the
// choice taken away unchosen lays it back down; a run resumed in the area puts it back where it lay, so a perk is never lost.
//   node tests/tome_test.js [field ...]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9893;
const FIELDS = process.argv.slice(2).length ? process.argv.slice(2) : ['battlefield', 'flooded', 'foundry', 'frozen', 'catacombs', 'spire', 'mine', 'pillars'];

const PAGE = `
window.TT = {
  // every scroll place from many points of this area checked on its own: on the walkers' floor, the ground right under it, above the
  // area's fall, in no water / lava / poison / vent, nothing over it to a man's height, room to stand beside it
  places() {
    const w = G.world, TM = G.Tome, bad = [], ats = [];
    let n = 0;
    if (w.arenaCenter) ats.push(w.arenaCenter.clone());
    let s = 12345; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 24; k++) { const x = rnd() * w.W, z = rnd() * w.D, y = w.floorBelow(x, 30, z); ats.push(new THREE.Vector3(x, y > -50 ? y : 0, z)); }
    const inF = (q, x, z) => x > q.x0 - 0.3 && x < q.x1 + 0.3 && z > q.z0 - 0.3 && z < q.z1 + 0.3;
    // (and with you standing right there: up on a roof, down in the melt of the foundry)
    const P = G.player, home = P.pos.clone(); for (let k = 0; k < 24; k++) { const x = rnd() * w.W, z = rnd() * w.D, y = w.floorBelow(x, 1, z); if (y > (w.killY || -9)) ats.push(Object.assign(new THREE.Vector3(x, y, z), { here: true })); }
    for (const at of ats) for (const sl of [{ i: 0, n: 1 }, { i: 1, n: 3 }]) {
      P.pos.copy(at.here ? at : home);
      for (const p of TM._spots(at, 2, sl)) {
        n++;
        const why = [];
        const i = w.navIdx(p.x, p.z, p.y + 1.5);
        if (i < 0 || !(w.nf[i] > -50) || Math.abs(w.nf[i] - p.y) > 0.2 || (w.reachMask && !w.reachMask[i])) why.push('off the floor you walk');
        const fb = w.floorBelow(p.x, p.y + 1, p.z); if (!(Math.abs(fb - p.y) < 0.15)) why.push('ground ' + (fb > -50 ? fb.toFixed(2) : 'none'));
        if (p.y < (w.killY || -9) + 1) why.push('in a pit');
        if ((w.deepWater || []).some((q) => inF(q, p.x, p.z))) why.push('deep water');
        const f = (w.fields || []).find((q) => /lava|poison|vent|water/.test(q.kind) && p.y < (q.y || 0) + 1 && inF(q, p.x, p.z)); if (f) why.push(f.kind);
        if (w.voidBelow && w.voidBelow(p.x, p.y + 0.2, p.z)) why.push('over the void');
        if (!w.boxFree(p.x - 0.3, p.y + 0.06, p.z - 0.3, p.x + 0.3, p.y + 1.8, p.z + 0.3)) why.push('in a wall');
        if (why.length && bad.length < 4) bad.push([+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), why.join('+')]);
        else if (why.length) bad.push(0);
      }
    }
    P.pos.copy(home);
    return { n, bad: bad.length, ex: bad.filter(Boolean) };
  },
  // a guardian of area n falls d m ahead
  guardian(n) {
    const GM = G.game, P = G.player; G.ui.clearScreen(); GM.state = 'playing'; GM.rewardPending = null; G.Classes._offering = false;
    GM.area = n; GM.stage = 'boss'; GM.areaCleared = false; const f = P.forward(); f.y = 0; f.normalize(); GM._bossAt = P.pos.clone().addScaledVector(f, 5);
    GM.clearArea({ boss: true }); return 1;
  },
  noBoon() { const GM = G.game; if (G.ui._buffApi && document.querySelector(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)')) G.ui._buffApi.pick(0); return 1; },
  landed() { return G.Tome.list.filter((t) => t.landed && !t.gone).length; },
  pick() { const t = G.Tome.list.find((q) => q.landed && !q.gone); return !!t && G.Tome.pick(t); },
  gate() { const w = G.world; const t = (w.triggers || []).find((q) => q.kind === 'exit' && q.exit && q.exit.open); return t ? (t._r || t) : null; },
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
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); // (debug: no pause when the page gets no pointer lock - a test cannot click)
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);
    const gt = () => p.eval('G.game.time');
    const waitT = async (dt) => { const t0 = await gt(); await p.until(`G.game.time - ${t0} > ${dt}`, 60000); };
    // (a card taken, the game asks for the pointer back (GM.resume: 'resuming' until the player's click locks it); a test has no click: given back here)
    // (first the card screen gone and its own hand-back done: the boon's and the perk's take effect a moment after the click)
    const back = async (pg) => {
      for (let i = 0; i < 40; i++) { if (await pg.eval("!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon]), #screens :is(.pk-card, .nu-pk)') && G.game.state !== 'buff'")) break; await sleep(100); }
      await sleep(500);
      return pg.eval("(() => { const GM = G.game; if (GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } return 1; })()");
    };
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(150); } return false; };
    const enter = async (field, n, kind) => {
      await p.eval(`G.Run.field = () => '${field}'; G.bosses.clear && G.bosses.clear(); G.game.area = ${n - 1}; G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(${n}, '${kind}'); 1`);
      await p.until(`G.world && G.world.biome === '${field}' && !G.game.transitioning`, 60000);
      await p.running(); await p.eval("G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1 }; 1"); await waitT(0.3);
    };

    // ---------------- where it lies: the guardian halls (and an ordinary area: a scroll owed turns up anywhere)
    for (const f of FIELDS) {
      for (const [n, kind] of [[7, 'boss'], [9, 'combat']]) {
        if (kind === 'combat' && FIELDS.indexOf(f) % 3) continue;
        await enter(f, n, kind);
        const r = await J(p, 'return TT.places();');
        check(r.n >= 80 && r.bad === 0, `${f} ${kind}: every place a scroll is laid (${r.n}) is floor you walk to and stand by - no pit, lava, water or wall${r.bad ? ' — ' + JSON.stringify(r.ex) : ''}`);
      }
    }

    // ---------------- how many fall
    await enter('battlefield', 7, 'boss');
    await p.eval("(() => { const P = G.player; P.cls = 'soldier'; G.game.run.cls = 'soldier'; P.perks = []; P._cs = null; P.recalc(); G.Run.set('normal'); return 1; })()");
    const cnt = async (n, easy, perks) => {
      await p.eval(`G.Tome._clear(); G.Run.set('${easy ? 'easy' : 'normal'}'); G.player.perks = ${JSON.stringify(perks || [])}; TT.guardian(${n}); 1`);
      // (the boon comes once the clear's banner is down: waited for, taken, and the game given back)
      await waitJs('!!document.querySelector(":is(.bs-cards .card, [data-sig=pick-boon] .nu-card)") || !G.game.rewardPending', 8000); await p.eval('TT.noBoon(); 1'); await sleep(700); await back(p); await sleep(1300);
      return p.eval('G.Tome.list.length');
    };
    const c1 = await cnt(7), c2 = await cnt(7, true), c3 = await cnt(14, false, ['soldier_1a']), c4 = await cnt(14, false, ['soldier_1a', 'soldier_2a']);
    check(c1 === 1 && c2 === 2 && c3 === 1 && c4 === 0, `scrolls that fall: normal 1 (${c1}), easy at the first guardian 2 (${c2}), the 2nd guardian 1 (${c3}), nothing left to choose 0 (${c4})`);
    await p.eval("G.Run.set('normal'); G.Tome._clear(); G.player.perks = []; 1");

    // ---------------- held at the gate while it lies there
    await cnt(7);
    const g0 = await J(p, 'const r = TT.gate(); return r ? { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 } : null;');
    check(!!g0, 'the guardian hall has an open gate once it falls');
    if (g0) {
      await p.eval(`(() => { const P = G.player, y = G.world.floorBelow(${g0.x}, 3, ${g0.z} + 5); P.pos.set(${g0.x}, (y > -50 ? y : 0) + 0.05, ${g0.z} + 5); P.vel.set(0, 0, 0); return 1; })()`);
      await waitT(0.2);
      await p.eval(`(() => { const P = G.player; P.pos.x = ${g0.x}; P.pos.z = ${g0.z}; return 1; })()`);
      await waitT(0.25);
      const h = await J(p, `const P = G.player, r = TT.gate(), nag = document.getElementById('tome-nag');
        return { trans: !!G.game.transitioning, out: !(P.pos.x > r.x0 && P.pos.x < r.x1 && P.pos.z > r.z0 && P.pos.z < r.z1), nag: !!nag && nag.classList.contains('on'), txt: nag ? nag.textContent : '', mark: !!document.querySelector('#tome-marks .tm') };`);
      check(!h.trans && h.out && h.nag && /秘伝の書を拾っていない/.test(h.txt) && h.mark, `into the gate with the scroll still lying there: kept back out of it, told ("${h.txt.slice(0, 40)}"), the marker shown`);
    }

    // ---------------- the safety valve: held back a third time (1.5 s or more apart) with the scroll more than 6 m off, it is brought to your feet
    if (g0) {
      const into = async () => { await waitT(1.6); await p.eval(`(() => { const P = G.player; P.pos.x = ${g0.x}; P.pos.z = ${g0.z}; return 1; })()`); await waitT(0.25); };
      const far0 = await p.eval(`(() => { const t = G.Tome.list[0]; return t ? Math.round(Math.hypot(t.pos.x - ${g0.x}, t.pos.z - ${g0.z})) : -1; })()`);
      // (pushed back again and again inside 1.5 s: one hold)
      await p.eval(`(() => { const P = G.player; P.pos.x = ${g0.x}; P.pos.z = ${g0.z}; return 1; })()`); await waitT(0.25);
      const n1 = await p.eval('G.Tome.holds');
      await into();
      const n2 = await p.eval('G.Tome.holds'), still = await p.eval('G.Tome.list.length === 1 && G.Tome.list[0].landed');
      await into();
      await waitJs('G.Tome.list.length === 1 && G.Tome.list[0].landed', 4000);
      const v = await J(p, `const P = G.player, t = G.Tome.list[0], a = G.game.run.tomeAt; return { d: t ? Math.round(Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z) * 10) / 10 : -1, rec: !!t && !!a && a.p.length === 1 && Math.hypot(a.p[0][0] - t.pos.x, a.p[0][2] - t.pos.z) < 0.05, holds: G.Tome.holds, toast: /足元に現れた/.test(document.getElementById('toasts').textContent), trans: !!G.game.transitioning };`);
      check(far0 > 6 && n1 === 1 && n2 === 2 && still && v.d >= 0 && v.d <= 6 && v.rec && v.holds === 0 && v.toast && !v.trans, `safety valve: the scroll ${far0} m off; holds counted ${n1}, ${n2} (pushes inside 1.5 s one), at the third it is brought ${v.d} m from your feet, told, the run's record moved, the count back to 0`);
    }

    // ---------------- picked up: the hands open it, the choice up within 1.2 s, the game held as on the perk screen
    await p.eval("(() => { const t = G.Tome.list[0], P = G.player; P.pos.set(t.pos.x + 1, t.pos.y + 0.05, t.pos.z); P.vel.set(0, 0, 0); return 1; })()");
    await waitT(0.1);
    const k = await p.eval('TT.pick()');
    const up = await waitJs("!!document.querySelector(':is(.pk-wrap.tome .pk-card, .nu-page.tome .nu-pk)')", 4000);
    const s = await J(p, "return { at: G.Tome.shownAt, st: G.game.state, anim: G.Tome.reading && G.Tome.reading.anim, n: document.querySelectorAll(':is(.pk-card, .nu-pk)').length, t: (document.querySelector(':is(.pk-title, .np-perk .nu-ttl)') || {}).textContent, hid: !G.Tome.list[0].g.visible };");
    check(k && up && s.n === 2 && /一の巻/.test(s.t) && s.st === 'buff' && s.hid, `picked up: 一の巻 on the open scroll (${s.n} cards), the game held as on the perk screen (${s.st}), the scroll off the floor`);
    check(s.anim && s.at > 0 && s.at <= 1.2, `the hands open it, the choice is up ${s.at && s.at.toFixed(2)} s after it is picked up (no more than 1.2 s)`);

    // ---------------- the choice taken away unchosen: laid back down, still owed
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await waitT(0.2);
    const ab = await J(p, "const t = G.Tome.list[0]; return { back: !!t && t.g.visible && !t.gone, reading: !!G.Tome.reading, due: G.Classes.perkDue(), must: G.Tome.mustPick() };");
    check(ab.back && !ab.reading && ab.due === 1 && ab.must, 'the choice closed without a card taken: the scroll lies there again, the perk still owed, the gates still held');

    // ---------------- a run resumed in this area: put back where it lay
    const before = await p.eval('JSON.stringify(G.game.run.tomeAt)');
    await p.eval("(() => { const at = JSON.parse(JSON.stringify(G.game.run.tomeAt)); G.Tome._clear(); G.game.run.tomeAt = at; G.Classes._dueT = 0; return 1; })()");
    const re = await waitJs('G.Tome.list.length === 1', 5000);
    const same = await J(p, `const a = ${before}, t = G.Tome.list[0]; return !!t && a && a.p.length === 1 && Math.hypot(t.pos.x - a.p[0][0], t.pos.z - a.p[0][2]) < 0.05;`);
    check(re && same, `after a resume (the scroll gone, the run's record kept): it is put back where it lay (${before})`);

    // ---------------- read: the perk is the player's, the gate lets them on
    await p.eval("(() => { const t = G.Tome.list[0], P = G.player; P.pos.set(t.pos.x + 1, t.pos.y + 0.05, t.pos.z); return 1; })()");
    await waitT(0.1);
    await p.eval('TT.pick()');
    await waitJs("!!document.querySelector(':is(.pk-wrap.tome .pk-card, .nu-page.tome .nu-pk)')", 4000);
    await p.eval("G.ui._buffApi.pick(0); 1"); await sleep(900);
    const done = await J(p, "return { perks: G.player.perks.join(), st: G.game.state, left: G.Tome.list.length, at: G.game.run.tomeAt && G.game.run.tomeAt.p.length, must: G.Tome.mustPick(), cur: (G.CastAnim.current() || {}).id || '' };");
    check(done.perks === 'soldier_1a' && done.st !== 'buff' && done.left === 0 && done.at === 0 && !done.must, `a card taken: ${done.perks}, the scroll used up and gone from the run's record, back to the game, the gates open`);
    if (g0) {
      await back(p);
      await p.eval(`(() => { const P = G.player; P.pos.x = ${g0.x}; P.pos.z = ${g0.z}; return 1; })()`);
      const went = await waitJs('G.game.transitioning || G.game.area !== 7', 4000);
      check(went, 'and into the gate: on to the next area');
    }
    // ---------------- the last guardian (the run ends there): none
    await enter('battlefield', 21, 'boss');
    const c5 = await cnt(21);
    check(c5 === 0, `the last guardian: no scroll (${c5})`);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nTOME TEST FAILED (${fails.length})` : '\nTOME TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
