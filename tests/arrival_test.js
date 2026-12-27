'use strict';
// The lift chamber of the first area (js/arrival.js), alone:
//  - a new run begins in the room: the player is inside it, sheltered (G.Arrival.mine), the area's clock held;
//  - every field of the draw gets one (or says it has none: w.arrivalNone, listed), the way out of its doorway on the ground, no foe in it;
//  - every field: the room is dug behind the entrance gate, outside the area (nothing of it stands in the area but the veil and its
//    threshold, in the gate's own opening), nothing of the field stands in it, and it is closed but for the veil - a box of 0.3 m,
//    flooded out from the spawn, reaches nowhere outside it - ; the hook, jumps (climbing onto what is in front), a slide and a blast's
//    push take nobody out of it, nor anyone in from the area (the hook at the gate's top, over it, at the doorway, at an angle; a jump, a
//    slide and a blast at the veil);
//  - sheltered: damagePlayer does nothing, no burning / freezing / the sky's element, the foes see nobody (target().invisible) and the HP
//    does not go down with foes set round the doorway;
//  - no fighting: the fire button and the skills' keys are held back (the magazine and the cooldowns stay), the line shows; the bag opens;
//  - the first boon is offered inside (when the meta is on: a slot);
//  - the frenzy and the speed bonus count from the first step out (areaStartT held, GM.enrage.t 0);
//  - the doorway's veil: backing off and jumping inside keeps the player inside; walked out slowly on coarse frames (taps of the key, as a
//    phone's slow walk), the player is out (arrOut / arrGo) and clear of the room; walking back, the veil holds it outside; put back inside
//    (not sheltered then) or into the doorway itself, it walks out again; the veil is alive all along, no grate;
//  - kept: the mid-area save and continueRun come back out of the room when one had stepped out, inside it when not;
//  - a phone (844 x 390, ?mobile=1): the same walk out, the same veil.
//   COOP_PORT=9910 CDP_PORT=9911 node tests/arrival_test.js
// (every other test leaves the room out, tests/coop/cdp.js: window.ABYSS_NOARR. This one takes that away before its run starts)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9930;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const SHOTS = process.env.SHOTS || '';
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const evOn = (pg) => async (js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const ev = evOn(p);
    // (each run of the test begins in the same field, the great halls: what is checked here is the room and its rules, the same in every
    // field - every field's own room is checked further down. The draw of the fields comes out differently as the save changes - the
    // runs counted, the last fields - and a field drawn without room for it had nothing to check)
    const startOn = async (pg, slot) => {
      await pg.eval("(() => { const R = G.Run, ff = R.fieldsFor; R.fieldsFor = function () { const r = ff.apply(this, arguments); R.fieldsFor = ff; if (Array.isArray(r) && r.length) r[0] = 'halls'; return r; }; return 1; })()");
      await pg.eval(`window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.slot = ${slot == null ? 'null' : slot}; G.game.startRun({ id: 'hard', lv: 0 }, 0); 1`);
      await pg.until('!!G.game.run && !!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
      await pg.running();
      await sleep(600);
    };
    const start = (slot) => startOn(p, slot);
    // the helpers of a page: put the player somewhere, walk it with the keys, coarse frames (BURN ms spent in every frame)
    const HELP = `window.AT = {
      inRoom: () => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, (R.zF + R.zB) / 2); P.vel.set(0, 0, 0); P.yaw = 0; return 1; },
      out: (d) => { const R = G.world.arrival, P = G.player; P.pos.set(R.out.x, R.out.y + 0.05, R.out.z - (d || 0)); P.vel.set(0, 0, 0); P.yaw = 0; return 1; },
      foes: () => G.enemies.list.filter((e) => e.alive && !e.boss && !e.ally),
      toasts: () => (AT.log || []).join('|'),
      key: (c, on) => { G.input.keys[c] = on; if (on) G.input.pressed[c] = true; return 1; },
      // a body moved about by the game for a while from where it was put, its keys held (sim, go, stop), each frame looked at (rec): kept in
      // the room ('in') or kept out of it and within the area ('out'); the first wrong place kept
      sim: (o) => { const P = G.player, R = G.world.arrival; G.game.run.arrOut = o.want === 'out' ? 1 : 0; P.pos.set(R.cx + o.x, R.fy + (o.y || 0.05), R.zo + o.z); P.vel.set(0, 0, 0);
        if (P.grapple.state !== 'none' && P.detachGrapple) P.detachGrapple(false); P.grapple.state = 'none'; P.grappleCd = 0; P.mantle = null; if (P.sliding && P.endSlide) P.endSlide();
        AT.K = o.keys || []; AT.yaw = o.yaw; AT.pitch = o.pitch || 0; P.yaw = o.yaw; P.pitch = AT.pitch; AT.rec = null; AT.recWant = o.want;
        clearInterval(AT.hold); AT.hold = setInterval(() => { for (const k of AT.K) { G.input.keys[k] = true; if (k === 'Space' || k === 'ControlLeft') G.input.pressed[k] = true; } G.player.yaw = AT.yaw; G.player.pitch = AT.pitch; }, 10); return 1; },
      go: (o) => { const P = G.player; if (o.vel) { P.vel.set(o.vel[0], o.vel[1], o.vel[2]); P.grounded = false; } if (o.hook) G.input.pressed.KeyF = true; AT.rec = { want: AT.recWant, bad: 0, n: 0, where: null }; return 1; },
      stop: () => { clearInterval(AT.hold); for (const k of AT.K || []) G.input.keys[k] = false; const P = G.player, R = G.world.arrival, r = AT.rec || {}; AT.rec = null;
        const gs = P.grapple.state; if (gs !== 'none' && P.detachGrapple) P.detachGrapple(false);
        return { bad: r.bad, n: r.n, where: r.where, gs, end: [P.pos.x - R.cx, P.pos.y - R.fy, P.pos.z - R.zo].map((v) => +v.toFixed(2)) }; },
      st: () => { const R = G.world.arrival, P = G.player, g = G.game; return { out: !!g.run.arrOut, go: !!g.run.arrGo, mine: G.Arrival.mine(), inside: G.Arrival.inside(P.pos), z: P.pos.z, zo: R.zo, zF: R.zF, hw: P.hw, veil: !!(R.veil && R.veil.alive) }; },
    };
    // (every line shown, kept: a line on screen lasts three seconds and two at most are up at once)
    if (!G.ui._atLog) { G.ui._atLog = 1; const t0 = G.ui.toast; G.ui.toast = function (t) { (AT.log = AT.log || []).push(String(t)); return t0.apply(this, arguments); }; }
    // (each frame of a sim: in the room as it should be, or out of it and within the area - never past the veil's outer face in the room's
    // footprint under its roof, nor past the area's south edge)
    if (!window._recF) { window._recF = 1; const f = () => { const r = AT.rec; if (r) { const P = G.player, R = G.world.arrival, w = G.world, p = P.pos;
      const inside = G.Arrival.inside(p), bad = r.want === 'in' ? !inside : (inside || p.z > w.D - 0.3 || (p.z > R.zo + 0.02 && Math.abs(p.x - R.cx) < G.Arrival.HX + 0.6 && p.y < R.fy + G.Arrival.HR - 0.1));
      // (out of the room through its doorway, under the veil's top, from inside it: the way out, as it should be - nothing after looked at)
      if (r.want === 'in' && !r.via && !inside && r.was && p.z <= R.zo + 0.05 && Math.abs(p.x - R.cx) < G.Arrival.GW + 0.05 && p.y < R.fy + G.Arrival.GH) r.via = 1;
      r.was = inside; if (r.via) { requestAnimationFrame(f); return; }
      r.n++; if (bad) { r.bad++; if (!r.where) r.where = [p.x - R.cx, p.y - R.fy, p.z - R.zo].map((v) => +v.toFixed(2)); } } requestAnimationFrame(f); }; requestAnimationFrame(f); }
    if (!window._burn) { window._burn = 1; const f = () => { const t = performance.now(); while (performance.now() - t < +(window.BURN || 0)) {} requestAnimationFrame(f); }; requestAnimationFrame(f); }
    1`;
    const keep = "setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; 1";
    // (the key held down again every few ms: a page put back from a pause - no pointer lock headless - lets go of every key)
    const walk = async (pg, code, t) => { await pg.eval(`G.player.yaw = 0; window._hold = setInterval(() => { G.input.keys['${code}'] = true; G.player.yaw = 0; }, 10); 1`); try { await pg.gameFor(t); } finally { await pg.eval(`clearInterval(window._hold); AT.key('${code}', false)`); } };
    // walked out slowly: taps of the forward key on coarse frames, until the page has it out; then on a little
    const slowOut = async (pg) => {
      await pg.eval('window.BURN = 60; G.player.yaw = 0; 1');
      let s = null;
      for (let i = 0; i < 250; i++) {
        await pg.eval("AT.key('KeyW', true)"); await pg.frames(1); await pg.eval("AT.key('KeyW', false)"); await pg.frames(1);
        s = JSON.parse(await pg.eval('JSON.stringify(AT.st())'));
        if (s.out) break;
      }
      await pg.gameFor(0.4);
      await walk(pg, 'KeyW', 0.6);
      await pg.eval('window.BURN = 0; 1');
      return JSON.parse(await pg.eval('JSON.stringify(AT.st())'));
    };
    await start(null);
    // (a PC page pauses at once headless, with no pointer lock to be had: kept running here)
    await p.eval(keep);
    await p.eval(HELP);

    // ---- the room is there, the player in it
    const A = await ev(`const R = G.world.arrival, A = G.Arrival, P = G.player;
      return { room: !!R, none: !!G.world.arrivalNone, inside: !!(R && A.inside(P.pos)), mine: A.mine(), safe: A.safe(), hold: A.holding(), noFight: A.noFight(),
        out: !!G.game.run.arrOut, go: !!G.game.run.arrGo, veil: !!(R && R.veil && R.veil.alive), field: G.world.field || G.world.biome };`);
    check(A.room && !A.none, `the first area has the lift chamber (${A.field})`);
    check(A.inside && A.mine && A.safe && A.noFight, `a new run begins inside it, sheltered (${JSON.stringify(A)})`);
    check(A.hold && !A.out && !A.go && A.veil, 'nobody out yet: the clock held, the veil in the doorway');
    // (the first wave comes some 0.6 s of game time in: waited for in the game's time, not the clock's - a busy machine's frames are slow)
    await p.until('AT.foes().length > 0', 20000).catch(() => {});
    const F = await ev(`const R = G.world.arrival, A = G.Arrival; return { near: AT.foes().filter((e) => A.near(e.pos.x, e.pos.z, 2)).length, n: AT.foes().length };`);
    check(F.n > 0, `the foes are in the field from the start (${F.n})`);
    check(F.near === 0, `no foe in or at the room (${F.near})`);
    if (SHOTS) { await p.eval("G.player.yaw = 0; G.player.pitch = 0; 1"); await p.frames(6); await p.shot(path.join(SHOTS, 'arr_01_from_inside.png')); }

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
    // foes round the doorway see nobody, and do nothing to the player; they do not come in through the veil
    const T = await ev(`const R = G.world.arrival, A = G.Arrival, P = G.player, out = [];
      for (const e of AT.foes().slice(0, 4)) { e.pos.set(R.cx + (out.length - 1.5) * 1.2, R.fy + 0.05, R.zo - 1.6); out.push(e); }
      const t = out.map((e) => e.target());
      window.AT.h0 = P.hp; return { n: out.length, inv: t.every((x) => x && x.invisible && x.sheltered) };`);
    await p.gameFor(4);
    const T2 = await ev(`const R = G.world.arrival; return { hp: G.player.hp, h0: AT.h0, mine: G.Arrival.mine(), inRoom: AT.foes().filter((e) => G.Arrival.inside(e.pos)).length };`);
    check(T.n > 0 && T.inv, `a foe's target() is invisible while sheltered (${JSON.stringify(T)})`);
    check(T2.hp >= T2.h0 && T2.mine && !T2.inRoom, `four seconds with foes at the door: no HP lost, none came in (${JSON.stringify(T2)})`);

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

    // ---- backing off and jumping inside: still inside, still sheltered
    await p.eval('AT.inRoom()');
    await p.eval("AT.key('KeyS', true)");
    for (let i = 0; i < 5; i++) { await p.eval("AT.key('Space', true)"); await p.gameFor(0.25); await p.eval("AT.key('Space', false)"); await p.gameFor(0.25); }
    await p.eval("AT.key('KeyS', false)");
    await p.gameFor(0.8);
    const BJ = await ev('return AT.st();');
    check(BJ.inside && BJ.mine && !BJ.out, `backing off and jumping inside: still inside, sheltered (${JSON.stringify(BJ)})`);

    // ---- walked out slowly, on coarse frames: out, and clear of the room
    await p.eval('AT.inRoom()');
    const O = await slowOut(p);
    check(O.out && O.go && !O.mine && !O.inside && O.z + O.hw <= O.zo + 0.01, `walked out slowly: out, the clock started, clear of the doorway (${JSON.stringify(O)})`);
    check(/敵に見つかる/.test(await p.eval('AT.toasts()')), 'the line on stepping out');
    // (from here on the foes are held and the player is not hurt: what is looked at is where it can walk)
    await p.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    if (SHOTS) { await p.eval("G.player.yaw = Math.PI; G.player.pitch = 0; 1"); await p.frames(6); await p.shot(path.join(SHOTS, 'arr_02_from_outside.png')); await p.eval('G.player.yaw = 0; 1'); }
    await p.gameFor(1.5);
    const C2 = await ev(`const g = G.game; return { run: g.time - g.areaStartT > 1, et: g.enrage.t };`);
    check(C2.run && C2.et > 0, `the clock and the frenzy run once out (${JSON.stringify(C2)})`);
    // walking back: the veil holds the player outside
    await p.eval('AT.out(0.2)');
    await walk(p, 'KeyS', 2);
    const BA = await ev('return AT.st();');
    check(!BA.inside && BA.z + BA.hw <= BA.zo + 0.01 && BA.veil, `walking back, the veil holds the player outside (${JSON.stringify(BA)})`);
    // half through the veil, out already, stepping back: no further in than the veil's outer face
    await p.eval(`(() => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, R.zo - 0.1); P.vel.set(0, 0, 0); return 1; })()`);
    await p.frames(2);
    await walk(p, 'KeyS', 1.5);
    const HB = await ev('return AT.st();');
    check(!HB.inside && HB.z <= HB.zo + 0.001, `half through the veil, stepping back: held at its outer face (${JSON.stringify(HB)})`);
    // put back inside (teleported): not sheltered, can fight, and walks out
    await p.eval('AT.inRoom()');
    await sleep(300);
    const BK = await ev(`const P = G.player, h0 = P.hp; G.game.dev.god = false; const d = G.combat.damagePlayer(5, { src: 'test' }); G.game.dev.god = true; return { mine: G.Arrival.mine(), noFight: G.Arrival.noFight(), d, h0, h: P.hp };`);
    check(!BK.mine && !BK.noFight && BK.h < BK.h0, `put back inside after stepping out: not sheltered, can fight (${JSON.stringify(BK)})`);
    await walk(p, 'KeyW', 3);
    const WO = await ev('return AT.st();');
    check(!WO.inside && WO.z < WO.zo, `put back inside, it walks out again (${JSON.stringify(WO)})`);
    // put into the doorway itself (in the veil's box), facing either way: it walks out
    for (const dz of [0.05, 0.3, 0.55]) {
      await p.eval(`(() => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx + 0.4, R.fy + 0.05, R.zo + ${dz}); P.vel.set(0, 0, 0); return 1; })()`);
      await walk(p, 'KeyW', 1.5);
      const D = await ev('return AT.st();');
      check(!D.inside && D.z < D.zo - 0.3, `put in the doorway (${dz} m in), it walks out (${JSON.stringify(D)})`);
    }
    // half through the veil, a moment of a slow step at a time, back and forth: never set back inside
    await p.eval(`(() => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, R.zF + P.hw + 0.3); P.vel.set(0, 0, 0); return 1; })()`);
    await p.eval('window.BURN = 60; 1');
    let back = 0, pz = await p.eval('G.player.pos.z');
    for (let i = 0; i < 60; i++) {
      await p.eval(`AT.key('${i % 5 === 4 ? 'KeyS' : 'KeyW'}', true)`); await p.frames(1); await p.eval("AT.key('KeyW', false); AT.key('KeyS', false)"); await p.frames(1);
      const s = await ev('return AT.st();');
      if (s.z - pz > 0.5) back++; // (a jump back into the room, as the grate's box once did)
      pz = s.z;
      if (s.out && !s.inside && s.z + s.hw <= s.zo - 0.05) break;
    }
    await p.eval('window.BURN = 0; 1');
    const HF = await ev('return AT.st();');
    check(!back && !HF.inside, `a step at a time through the doorway: never set back inside (${back}; ${JSON.stringify(HF)})`);

    // ---- every field of the draw: a room, or a name
    // (ARR_FIELDS=a,b: only those, while working on them)
    const fields = (await ev(`const R = G.Run; return Object.keys(G.FieldGen.gen || {}).filter((f) => !R.isField || R.isField(f)).filter((f) => !R.RETIRED || !R.RETIRED.has(f));`)).filter((f) => !process.env.ARR_FIELDS || process.env.ARR_FIELDS.split(',').includes(f));
    const none = [], bad = [], inA = [], intr = [], leaks = [], moves = [], walls = [];
    // (the bodies' tries: x across from the veil's middle, z from its outer face - inside, the room's middle at +3.6, its back at +6.8;
    // outside, in front of the gate - aims as yaw and pitch, the keys held, a push given, how long)
    const SIMS = [
      { what: 'in: the hook straight up', want: 'in', x: 0, z: 3.6, yaw: 0, pitch: 1.5, keys: ['KeyW'], hook: 1, t: 2 },
      { what: 'in: the hook at the top of the doorway', want: 'in', x: 0, z: 6.8, yaw: 0, pitch: 0.78, keys: ['KeyW'], hook: 1, t: 2.2 },
      { what: 'in: the hook at a front corner', want: 'in', x: 1.5, z: 6.8, yaw: -0.45, pitch: 0.85, keys: ['KeyW'], hook: 1, t: 2.2 },
      { what: "in: the hook at the back wall's top", want: 'in', x: 0, z: 1.8, yaw: Math.PI, pitch: 0.95, keys: ['KeyW'], hook: 1, t: 2 },
      { what: 'in: jumping at a side wall', want: 'in', x: 0, z: 3.6, yaw: Math.PI / 2, keys: ['KeyW', 'Space'], t: 1.4 },
      { what: 'in: jumping at the back wall', want: 'in', x: 1, z: 3.6, yaw: Math.PI, keys: ['KeyW', 'Space'], t: 1.4 },
      { what: 'in: a slide at the back wall', want: 'in', x: -1, z: 1.4, yaw: Math.PI, keys: ['KeyW', 'ShiftLeft', 'ControlLeft'], t: 1.2 },
      { what: 'in: a blast up', want: 'in', x: 0.5, z: 3.6, yaw: 0, vel: [0, 34, 0], t: 1.6 },
      { what: 'in: a blast at a side wall', want: 'in', x: 0, z: 3.6, yaw: 0, vel: [30, 16, 0], t: 1.4 },
      { what: 'in: a blast at the back', want: 'in', x: 0, z: 2.5, yaw: 0, vel: [0, 18, 30], t: 1.4 },
      { what: "out: the hook at the gate's top", want: 'out', x: 0, z: -7, yaw: Math.PI, pitch: 0.62, keys: ['KeyW'], hook: 1, t: 2.4 },
      { what: "out: the hook over the gate, at the room's roof", want: 'out', x: 0, z: -12, yaw: Math.PI, pitch: 0.45, keys: ['KeyW'], hook: 1, t: 2.6 },
      { what: 'out: the hook at the doorway', want: 'out', x: 0.5, z: -6, yaw: Math.PI, pitch: 0.05, keys: ['KeyW'], hook: 1, t: 1.6 },
      { what: "out: the hook at the gate's side, at an angle", want: 'out', x: -7, z: -8, yaw: Math.PI - 0.75, pitch: 0.5, keys: ['KeyW'], hook: 1, t: 2.4 },
      { what: 'out: jumping at the veil', want: 'out', x: 0, z: -2.5, yaw: Math.PI, keys: ['KeyW', 'Space'], t: 1.5 },
      { what: 'out: a slide at the veil', want: 'out', x: -0.8, z: -6, yaw: Math.PI, keys: ['KeyW', 'ShiftLeft', 'ControlLeft'], t: 1.5 },
      { what: 'out: a blast at the gate', want: 'out', x: 0.3, z: -3, yaw: Math.PI, vel: [0, 12, 34], t: 1.5 },
    ];
    for (const f of fields) {
      await p.eval(`G.game.run.fields[0] = ${JSON.stringify(f)}; G.game.run.arrOut = 0; G.game.run.arrGo = 0; G.game.run.arrHi = 0; G.game.areaCleared = false; G.game.enterArea(1, 'combat'); 1`);
      await p.until('!G.game.transitioning && !!G.world', 30000).catch(() => {});
      await sleep(400);
      const r = await ev(`const w = G.world, R = w.arrival, A = G.Arrival, P = G.player;
        if (!R) return { f: w.field || w.biome, none: !!w.arrivalNone };
        const fo = w.floorBelow(R.out.x, R.fy + 0.6, R.out.z), sp = w.spawn;
        const near = AT.foes().filter((e) => A.near(e.pos.x, e.pos.z, 2)).length;
        let navOk = true, shut = true;
        if (w.nf && w.navIdx) {
          const i = w.navIdx(R.out.x, R.out.z, R.fy); navOk = i >= 0 && (!w.reachMask || !!w.reachMask[i]);
          const j = w.navIdx(R.cx, (R.zF + R.zB) / 2, R.fy); shut = !w.reachMask || j < 0 || !w.reachMask[j];
        }
        return { f: w.field || w.biome, inside: A.inside(P.pos), spawnIn: A.inside(sp), outFloor: Math.abs(fo - R.fy) < 0.5, near, navOk, shut };`);
      if (r.inside === undefined) { none.push(r.none ? f : f + ' (built nothing, said nothing)'); continue; }
      if (!(r.inside && r.spawnIn && r.outFloor && r.near === 0 && r.navOk && r.shut)) bad.push(JSON.stringify(Object.assign({ id: f }, r)));
      // where it stands: behind the gate, nothing of it in the area but the veil and the threshold under it (in the gate's opening); nothing
      // of the field in it; closed but for the veil (flooded with a box of 0.3 m from the spawn, the veil a wall: nowhere outside reached)
      const g = await ev(`const w = G.world, R = w.arrival, A = G.Arrival, D = w.D;
        const mine = w.colliders.filter((c) => c.tag === 'arrival' && c.alive !== false);
        const inArea = mine.filter((c) => c.z0 < D - 0.15 && !(c.arrVeil || c.y1 <= R.fy + 0.05)).length, veilAt = R.veil.z0 >= D - 1.3 && R.veil.z1 <= D + 1e-6;
        const foreign = A.foreign(w).map((c) => (c.mk || c.surf || '?') + (c.ghost ? '(unseen)' : '')).slice(0, 4);
        const fires = (w.fireRects || []).filter((q) => q.x1 > R.cx - A.HX && q.x0 < R.cx + A.HX && q.z1 > R.zo && q.y > R.fy - 0.5 && q.y < R.fy + A.HR).length;
        const st = 0.2, h = 0.15, X0 = R.cx - 7, Y0 = R.fy - 1, Z0 = R.zo - 3, nx = 70, ny = 60, nz = Math.ceil((R.zB + 3 - Z0) / st), seen = new Uint8Array(nx * ny * nz), q = [];
        const free = (i, j, k) => { const x = X0 + i * st, y = Y0 + j * st, z = Z0 + k * st; return !w.query(x - h, y - h, z - h, x + h, y + h, z + h).some((c) => !c.enemyOnly); };
        const s0 = [Math.round((w.spawn.x - X0) / st), Math.round((R.fy + 0.6 - Y0) / st), Math.round((w.spawn.z - Z0) / st)];
        q.push(s0); seen[(s0[2] * ny + s0[1]) * nx + s0[0]] = 1; let n = 0, leak = null;
        while (q.length && !leak && n < 300000) { const [i, j, k] = q.pop(); n++;
          const x = X0 + i * st, y = Y0 + j * st, z = Z0 + k * st;
          if (z < R.zo - 0.05 || z > R.zB + 0.05 || y > R.fy + A.HR + 0.05 || Math.abs(x - R.cx) > A.HX + 0.05) { leak = [x - R.cx, y - R.fy, z - R.zo].map((v) => +v.toFixed(2)); break; }
          for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const I = i + a, J = j + b, K = k + c; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) { leak = 'the edge of the search'; break; } const id = (K * ny + J) * nx + I; if (seen[id]) continue; seen[id] = 1; if (free(I, J, K)) q.push([I, J, K]); } }
        return { inArea, veilAt, foreign, fires, cells: n, leak };`);
      if (g.inArea || !g.veilAt) inA.push(`${f}: ${g.inArea} pieces in the area, veil ${g.veilAt ? 'in the gate' : 'out of the gate'}`);
      if (g.foreign.length || g.fires) intr.push(`${f}: ${g.foreign.join(',')}${g.fires ? ' fire ' + g.fires : ''}`);
      if (g.leak || g.cells < 500) leaks.push(`${f}: ${JSON.stringify(g.leak)} (${g.cells} cells)`);
      // the body: the hook, jumps, a slide and a blast, inside and from the area
      for (const S of SIMS) {
        await p.eval(`AT.sim(${JSON.stringify(S)})`); await p.frames(3);
        await p.eval(`AT.go(${JSON.stringify(S)})`);
        await p.gameFor(S.t || 1.6);
        const o = await ev('return AT.stop();');
        if (o.bad) moves.push(`${f} ${S.what}: ${o.bad}/${o.n} frames wrong, first at ${JSON.stringify(o.where)} (grapple ${o.gs}, ended at ${JSON.stringify(o.end)})`);
      }
      // and the way out: from the spawn, walked straight ahead through the doorway, out into the area
      {
        const sz = await ev('return +(G.world.spawn.z - G.world.arrival.zo).toFixed(2);');
        const S = { what: 'walking out', want: 'in', x: 0, z: sz, yaw: 0, keys: ['KeyW'], t: 2.5 };
        await p.eval(`AT.sim(${JSON.stringify(S)})`); await p.frames(3);
        await p.eval(`AT.go(${JSON.stringify(S)})`);
        await p.gameFor(S.t);
        const o = await ev('return AT.stop();');
        if (!(o.end[2] < -2)) walls.push(`${f}: from the spawn, walking ahead ended at ${JSON.stringify(o.end)}`);
      }
    }
    console.log('  fields: ' + fields.length + (none.length ? ', no room in: ' + none.join(', ') : ''));
    check(!none.length, 'every field of the draw has its lift chamber' + (none.length ? ' (none in: ' + none.join(', ') + ')' : ''));
    check(!bad.length, 'every room: the player inside, ground past the doorway, the way out reached by the foes\' ways and the room not, no foe in it' + (bad.length ? '\n    ' + bad.join('\n    ') : ''));
    check(!inA.length, 'every room stands behind the gate: nothing of it in the area but the veil in the gate\'s opening' + (inA.length ? '\n    ' + inA.join('\n    ') : ''));
    check(!intr.length, 'nothing of the field stands in any room (no box, seen or unseen, no fire)' + (intr.length ? '\n    ' + intr.join('\n    ') : ''));
    check(!leaks.length, 'every room is closed but for the veil (flooded from the spawn: nowhere outside reached)' + (leaks.length ? '\n    ' + leaks.join('\n    ') : ''));
    check(!walls.length, 'from every room\'s spawn, walking ahead takes the player out through the doorway' + (walls.length ? '\n    ' + walls.join('\n    ') : ''));
    const hk = moves.filter((m) => /hook/.test(m)), mv = moves.filter((m) => !/hook/.test(m));
    check(!hk.length, 'the hook takes nobody out of a room nor into one' + (hk.length ? '\n    ' + hk.join('\n    ') : ''));
    check(!mv.length, 'jumps, a slide and a blast take nobody out of a room nor into one' + (mv.length ? '\n    ' + mv.join('\n    ') : ''));

    // ---- the first boon inside, and kept across a save (a slot: the meta on, a run that is saved)
    // (the first boon is one of the meta's buys: bought here, as meta_test does)
    await p.eval('G.Meta.data().buy.boon = 1; 1');
    await start(3);
    const M = await p.until("G.game.state === 'buff'", 8000).then(() => true).catch(() => false);
    const Mi = await ev(`return { mine: G.Arrival.mine(), st: G.game.state, meta: !!(G.Meta && G.Meta.on && G.Meta.on()) };`);
    check(!Mi.meta || (M && Mi.mine), `the first boon is offered inside the room (${JSON.stringify(Mi)})`);
    // (the card taken - the boon is given a moment after the click - before the save: the first boon holds the player in until then)
    await p.eval("{ const b = document.querySelector('#screens :is(.card, .nu-card)'); if (b) { b.click(); if (b.classList.contains('nu-card')) b.click(); } } 1");
    await p.until('G.player.buffs.size > 0', 5000).catch(() => {});
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    // not out yet: a restart comes back inside
    await p.eval('G.MidSave.tick(); 1');
    await p.eval("G.game.state = 'title'; G.game.continueRun(3); 1");
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
    await sleep(800);
    const R1 = await ev(`return { mine: G.Arrival.mine(), out: !!G.game.run.arrOut };`);
    check(R1.mine && !R1.out, `taken up again before stepping out: inside, sheltered (${JSON.stringify(R1)})`);
    // out: a restart comes back out, outside the veil, which holds
    await p.eval("G.game.state = 'playing'; AT.out(1.5)");
    await p.gameFor(0.8);
    await p.eval('G.MidSave.tick(); 1');
    // (a save of an older build: the grate's flag still in it)
    await p.eval("G.game.run.arrShut = 1; G.MidSave.tick(); 1");
    await p.eval("G.game.state = 'title'; G.game.continueRun(3); 1");
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
    await sleep(800);
    await p.eval("G.game.state = 'playing'; 1");
    const R2 = await ev(`const R = G.world.arrival; return { mine: G.Arrival.mine(), out: !!G.game.run.arrOut, go: !!G.game.run.arrGo, veil: !!(R && R.veil && R.veil.alive), inside: G.Arrival.inside(G.player.pos) };`);
    check(R2.out && R2.go && R2.veil && !R2.mine && !R2.inside, `taken up again after stepping out: outside, the veil there (${JSON.stringify(R2)})`);
    await walk(p, 'KeyS', 2);
    const R3 = await ev('return AT.st();');
    check(!R3.inside && R3.z + R3.hw <= R3.zo + 0.01, `taken up again, walking back: held outside (${JSON.stringify(R3)})`);
    await p.eval('G.game.clearRun(3); 1');
    const errs = p.errs || [];
    check(!errs.length, 'no errors on the page ' + errs.slice(0, 2).join(' | ').slice(0, 300));

    // ---- a phone: the same walk out, the same veil
    process.env.COOP_W = '844'; process.env.COOP_H = '390';
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await m.until("window.G && G.game && G.game.state === 'title'", 90000);
    await m.booted();
    // (the first boon bought above is in the save this page shares: not here - held in until it is chosen, this walk is of the veil alone)
    await m.eval('G.Meta.data().buy.boon = 0; 1');
    await startOn(m, null);
    await m.eval(keep); await m.eval(HELP);
    const evm = evOn(m);
    const M0 = await evm('return AT.st();');
    check(M0.inside && M0.mine && M0.veil, `a phone: the run begins inside, sheltered (${JSON.stringify(M0)})`);
    if (SHOTS) { await m.eval("G.player.yaw = 0; G.player.pitch = 0; AT.out(-0.55); G.player.pos.z = G.world.arrival.zo + 0.05; 1"); await m.frames(6); await m.shot(path.join(SHOTS, 'arr_03_phone_passing.png')); await m.eval('AT.inRoom()'); }
    const MO = await slowOut(m);
    check(MO.out && !MO.inside && MO.z + MO.hw <= MO.zo + 0.01, `a phone: walked out slowly, out and clear (${JSON.stringify(MO)})`);
    await walk(m, 'KeyS', 2);
    const MB = await evm('return AT.st();');
    check(!MB.inside && MB.z + MB.hw <= MB.zo + 0.01, `a phone: walking back, held outside (${JSON.stringify(MB)})`);
    check(!(m.errs || []).length, 'no errors on the phone ' + (m.errs || []).slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\n${fails.length} failed` : '\nall ok');
  process.exit(fails.length ? 1 : 0);
})();
