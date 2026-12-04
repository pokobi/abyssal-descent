'use strict';
// The lift chamber of the first area (js/arrival.js), alone:
//  - a new run begins in the room: the player is inside it, sheltered (G.Arrival.mine), the area's clock held;
//  - every field of the draw gets one (or says it has none: w.arrivalNone, listed), the way out of its doorway on the ground, no foe in it;
//  - sheltered: damagePlayer does nothing, no burning / freezing / the sky's element, the foes see nobody (target().invisible) and the HP
//    does not go down with foes set round the doorway;
//  - no fighting: the fire button and the skills' keys are held back (the magazine and the cooldowns stay), the line shows; the bag opens;
//  - the first boon is offered inside (when the meta is on: a slot);
//  - the frenzy and the speed bonus count from the first step out (areaStartT held, GM.enrage.t 0);
//  - stepping out: arrOut / arrGo, one way (back inside, not sheltered), the grate down (arrShut, its box alive);
//  - kept: the mid-area save and continueRun come back out of the room when one had stepped out, inside it when not.
//   COOP_PORT=9930 node tests/arrival_test.js
// (every other test leaves the room out, tests/coop/cdp.js: window.ABYSS_NOARR. This one takes that away before its run starts)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9930;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    // (each run of the test begins in the same field, the great halls: what is checked here is the room and its rules, the same in every
    // field - every field's own room is checked further down. The draw of the fields comes out differently as the save changes - the
    // runs counted, the last fields - and a field drawn without room for it had nothing to check)
    const start = async (slot) => {
      await p.eval("(() => { const R = G.Run, ff = R.fieldsFor; R.fieldsFor = function () { const r = ff.apply(this, arguments); R.fieldsFor = ff; if (Array.isArray(r) && r.length) r[0] = 'halls'; return r; }; return 1; })()");
      await p.eval(`window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.slot = ${slot == null ? 'null' : slot}; G.game.startRun({ id: 'hard', lv: 0 }, 0); 1`);
      await p.until('!!G.game.run && !!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
      await p.running();
      await sleep(600);
    };
    await start(null);
    // (a PC page pauses at once headless, with no pointer lock to be had: kept running here)
    await p.eval("setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; 1");
    await p.eval(`window.AT = {
      inRoom: () => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, (R.zF + R.zB) / 2); P.vel.set(0, 0, 0); return 1; },
      out: (d) => { const R = G.world.arrival, P = G.player; P.pos.set(R.out.x, R.out.y + 0.05, R.out.z - (d || 0)); P.vel.set(0, 0, 0); return 1; },
      foes: () => G.enemies.list.filter((e) => e.alive && !e.boss && !e.ally),
      toasts: () => [...document.querySelectorAll('.toast, .toastSmall, #toasts *')].map((e) => e.textContent).join('|'),
    }; 1`);

    // ---- the room is there, the player in it
    const A = await ev(`const R = G.world.arrival, A = G.Arrival, P = G.player;
      return { room: !!R, none: !!G.world.arrivalNone, inside: !!(R && A.inside(P.pos)), mine: A.mine(), safe: A.safe(), hold: A.holding(), noFight: A.noFight(),
        out: !!G.game.run.arrOut, go: !!G.game.run.arrGo, shut: !!G.game.run.arrShut, gate: !!(R && R.gate.alive), field: G.world.field || G.world.biome };`);
    check(A.room && !A.none, `the first area has the lift chamber (${A.field})`);
    check(A.inside && A.mine && A.safe && A.noFight, `a new run begins inside it, sheltered (${JSON.stringify(A)})`);
    check(A.hold && !A.out && !A.go && !A.shut && !A.gate, 'nobody out yet: the clock held, the grate up');
    // (the first wave comes some 0.6 s of game time in: waited for in the game's time, not the clock's - a busy machine's frames are slow)
    await p.until('AT.foes().length > 0', 20000).catch(() => {});
    const F = await ev(`const R = G.world.arrival, A = G.Arrival; return { near: AT.foes().filter((e) => A.near(e.pos.x, e.pos.z, 2)).length, n: AT.foes().length };`);
    check(F.n > 0, `the foes are in the field from the start (${F.n})`);
    check(F.near === 0, `no foe in or at the room (${F.near})`);

    // ---- sheltered: no harm
    const H = await ev(`const P = G.player, h0 = P.hp;
      const d = G.combat.damagePlayer(50, { src: 'test', from: P.pos.clone().add(new THREE.Vector3(0, 0, -3)) });
      if (G.Elem && G.Elem.envPlayer) G.Elem.envPlayer('fire', 0, true);
      if (G.Elem && G.Elem.freezePlayer) G.Elem.freezePlayer();
      P.st.burn = 3; P.st.poison = 3;
      return { d, h0, h: P.hp, frozen: P.elFrozen || 0 };`);
    await sleep(300);
    const H2 = await ev(`const P = G.player; return { burn: P.st.burn || 0, poison: P.st.poison || 0, frozen: P.elFrozen || 0, hp: P.hp };`);
    check(!H.d && H.h === H.h0, `damagePlayer does nothing inside (${JSON.stringify(H)})`);
    check(!H2.burn && !H2.poison && !H2.frozen, `statuses are gone at once inside (${JSON.stringify(H2)})`);
    // foes round the doorway see nobody, and do nothing to the player
    const T = await ev(`const R = G.world.arrival, A = G.Arrival, P = G.player, out = [];
      for (const e of AT.foes().slice(0, 4)) { e.pos.set(R.cx + (out.length - 1.5) * 1.2, R.fy + 0.05, R.zo - 1.6); out.push(e); }
      const t = out.map((e) => e.target());
      window.AT.h0 = P.hp; return { n: out.length, inv: t.every((x) => x && x.invisible && x.sheltered) };`);
    await p.gameFor(4);
    const T2 = await ev(`return { hp: G.player.hp, h0: AT.h0, mine: G.Arrival.mine() };`);
    check(T.n > 0 && T.inv, `a foe's target() is invisible while sheltered (${JSON.stringify(T)})`);
    check(T2.hp >= T2.h0 && T2.mine, `four seconds with foes at the door: no HP lost (${JSON.stringify(T2)})`);

    // ---- no fighting
    const W = await ev(`const P = G.player, w = P.weapons[P.wIdx]; window.AT.mag = w ? w.mag : null; window.AT.cd = P.skills.map((s) => (s ? s.cd || 0 : 0));
      G.input.mouse[0] = true; G.input.mpressed[0] = true; for (const c of (G.BIND.skill1 || [])) { G.input.pressed[c] = true; G.input.keys[c] = true; } return 1;`);
    await p.gameFor(0.8);
    await p.until('/武器を構えられない/.test(AT.toasts())', 5000).catch(() => {});
    const W2 = await ev(`const P = G.player, w = P.weapons[P.wIdx]; G.input.mouse[0] = false; for (const c of (G.BIND.skill1 || [])) G.input.keys[c] = false;
      return { mag: w ? w.mag : null, mag0: AT.mag, cd: P.skills.map((s) => (s ? s.cd || 0 : 0)), cd0: AT.cd, t: AT.toasts() };`);
    check(W2.mag === W2.mag0, `the fire button does nothing inside (${W2.mag0} -> ${W2.mag})`);
    check(JSON.stringify(W2.cd) === JSON.stringify(W2.cd0), 'the first skill is not used inside');
    check(/武器を構えられない/.test(W2.t), 'the reason shows in one line');
    const B = await ev(`G.InvUI.open(null); return G.game.state;`);
    check(B === 'inv' || B === 'modal', `the bag opens inside (${B})`);
    await p.eval("G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- the clock held
    await p.gameFor(1.5);
    const C = await ev(`const g = G.game; return { held: Math.abs(g.time - g.areaStartT) < 0.2, et: g.enrage.t, on: g.enrage.on };`);
    check(C.held, 'areaStartT follows the clock while nobody is out');
    check(!C.et && !C.on, `no frenzy while nobody is out (${JSON.stringify(C)})`);

    // ---- stepping out, one way
    await p.eval('AT.out(1.5)');
    await sleep(600);
    const O = await ev(`const g = G.game, R = G.world.arrival; return { out: !!g.run.arrOut, go: !!g.run.arrGo, shut: !!g.run.arrShut, gate: R.gate.alive, mine: G.Arrival.mine(), t: AT.toasts() };`);
    check(O.out && O.go && !O.mine, `stepping out: out, the clock started (${JSON.stringify(O)})`);
    check(O.shut && O.gate, 'alone and out: the grate is down');
    check(/敵に見つかる/.test(O.t), 'the line on stepping out');
    await p.gameFor(1.5);
    const C2 = await ev(`const g = G.game; return { run: g.time - g.areaStartT > 1, et: g.enrage.t };`);
    check(C2.run && C2.et > 0, `the clock and the frenzy run once out (${JSON.stringify(C2)})`);
    await p.eval('AT.inRoom()');
    await sleep(300);
    const BK = await ev(`const P = G.player, h0 = P.hp; const d = G.combat.damagePlayer(5, { src: 'test' }); return { mine: G.Arrival.mine(), noFight: G.Arrival.noFight(), d, h0, h: P.hp };`);
    check(!BK.mine && !BK.noFight && BK.h < BK.h0, `back inside after stepping out: not sheltered, can fight (${JSON.stringify(BK)})`);

    // ---- every field of the draw: a room, or a name
    const fields = await ev(`const R = G.Run; return Object.keys(G.FieldGen.gen || {}).filter((f) => !R.isField || R.isField(f)).filter((f) => !R.RETIRED || !R.RETIRED.has(f));`);
    const none = [], bad = [];
    for (const f of fields) {
      await p.eval(`G.game.run.fields[0] = ${JSON.stringify(f)}; G.game.run.arrOut = 0; G.game.run.arrGo = 0; G.game.run.arrShut = 0; G.game.run.arrHi = 0; G.game.areaCleared = false; G.game.enterArea(1, 'combat'); 1`);
      await p.until('!G.game.transitioning && !!G.world', 30000).catch(() => {});
      await sleep(400);
      const r = await ev(`const w = G.world, R = w.arrival, A = G.Arrival, P = G.player;
        if (!R) return { f: w.field || w.biome, none: !!w.arrivalNone };
        const fo = w.floorBelow(R.out.x, R.fy + 0.6, R.out.z), sp = w.spawn;
        const near = AT.foes().filter((e) => A.near(e.pos.x, e.pos.z, 2)).length;
        let navOk = true; if (w.nf && w.navIdx) { const i = w.navIdx(R.out.x, R.out.z, R.fy); navOk = i >= 0 && (!w.reachMask || !!w.reachMask[i]); }
        return { f: w.field || w.biome, inside: A.inside(P.pos), spawnIn: A.inside(sp), outFloor: Math.abs(fo - R.fy) < 0.5, near, navOk };`);
      if (r.inside === undefined) { none.push(r.none ? f : f + ' (built nothing, said nothing)'); continue; }
      if (!(r.inside && r.spawnIn && r.outFloor && r.near === 0 && r.navOk)) bad.push(JSON.stringify(Object.assign({ id: f }, r)));
    }
    console.log('  fields: ' + fields.length + (none.length ? ', no room in: ' + none.join(', ') : ''));
    check(!none.length, 'every field of the draw has its lift chamber' + (none.length ? ' (none in: ' + none.join(', ') + ')' : ''));
    check(!bad.length, 'every room: the player inside, ground past the doorway, the way out reached by the foes\' ways, no foe in it' + (bad.length ? '\n    ' + bad.join('\n    ') : ''));

    // ---- the first boon inside, and kept across a save (a slot: the meta on, a run that is saved)
    // (the first boon is one of the meta's buys: bought here, as meta_test does)
    await p.eval('G.Meta.data().buy.boon = 1; 1');
    await start(3);
    const M = await p.until("G.game.state === 'buff'", 8000).then(() => true).catch(() => false);
    const Mi = await ev(`return { mine: G.Arrival.mine(), st: G.game.state, meta: !!(G.Meta && G.Meta.on && G.Meta.on()) };`);
    check(!Mi.meta || (M && Mi.mine), `the first boon is offered inside the room (${JSON.stringify(Mi)})`);
    await p.eval("const b = document.querySelector('.buffCard, .card'); if (b) b.click(); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    // not out yet: a restart comes back inside
    await p.eval('G.MidSave.tick(); 1');
    await p.eval("G.game.state = 'title'; G.game.continueRun(3); 1");
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
    await sleep(800);
    const R1 = await ev(`return { mine: G.Arrival.mine(), out: !!G.game.run.arrOut, shut: !!G.game.run.arrShut };`);
    check(R1.mine && !R1.out && !R1.shut, `taken up again before stepping out: inside, sheltered (${JSON.stringify(R1)})`);
    // out: a restart comes back out, the grate down, without a drop
    await p.eval("G.game.state = 'playing'; AT.out(1.5)");
    await p.gameFor(0.8);
    await p.eval('G.MidSave.tick(); 1');
    await p.eval("G.game.state = 'title'; G.game.continueRun(3); 1");
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
    await sleep(800);
    const R2 = await ev(`const R = G.world.arrival; return { mine: G.Arrival.mine(), out: !!G.game.run.arrOut, go: !!G.game.run.arrGo, shut: !!G.game.run.arrShut, gate: !!(R && R.gate.alive), k: R && R.k, inside: G.Arrival.inside(G.player.pos) };`);
    check(R2.out && R2.go && R2.shut && R2.gate && R2.k === 1 && !R2.mine && !R2.inside, `taken up again after stepping out: outside, the grate already down (${JSON.stringify(R2)})`);
    await p.eval('G.game.clearRun(3); 1');
    const errs = p.errs || [];
    check(!errs.length, 'no errors on the page ' + errs.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\n${fails.length} failed` : '\nall ok');
  process.exit(fails.length ? 1 : 0);
})();
