'use strict';
// The first boon holds the player in the lift chamber until it is chosen (js/meta.js M.firstDue, js/arrival.js AR.holds):
//  - with the first boon bought, a run begins in the room, the screen up, the veil shut (held, drawn shut); walking at it with the screen
//    up, walking / sprinting / jumping / sliding at it with the screen gone, a blast's push, a blink's sweep and the hook take nobody out;
//    touched, the line shows once;
//  - the screen gone without a card taken: due again, and touching the veil brings it back; a card taken: the veil opens, the player walks
//    out;
//  - without the first boon: nothing held, the player walks out;
//  - kept: taken up again (the mid-area save) before choosing, the screen comes back and the veil is shut; after choosing, open.
//   COOP_PORT=9780 CDP_PORT=10780 [SHOTS=<folder>] node tests/startlock_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9932;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const SHOTS = process.env.SHOTS || '';
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.eval('G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume(0); 1');
    // (the same field every time, the great halls, as arrival_test does: the room is the same in every field)
    const start = async (boon) => {
      await p.eval(`G.Meta.data().buy.boon = ${boon ? 1 : 0}; 1`);
      await p.eval("(() => { const R = G.Run, ff = R.fieldsFor; R.fieldsFor = function () { const r = ff.apply(this, arguments); R.fieldsFor = ff; if (Array.isArray(r) && r.length) r[0] = 'halls'; return r; }; return 1; })()");
      await p.eval("window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.game.slot = 3; G.game.startRun({ id: 'hard', lv: 0 }, 0); 1");
      await p.until('!!G.game.run && !!G.world && G.game.area === 1 && !G.game.transitioning', 30000);
      await p.running();
      // (no pointer lock headless: the pause menu that comes up for it, and the one of a run taken up again, are put away, as arrival_test does)
      await p.eval("clearInterval(window._keep); window._keep = setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); 1");
      await sleep(400);
    };
    await p.eval(`window.AT = {
      inRoom: () => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, (R.zF + R.zB) / 2); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; return 1; },
      key: (c, on) => { G.input.keys[c] = on; if (on) G.input.pressed[c] = true; return 1; },
      st: () => { const R = G.world.arrival, P = G.player, g = G.game; return { held: !!G.Arrival.held(), out: !!g.run.arrOut, inside: G.Arrival.inside(P.pos), mine: G.Arrival.mine(),
        z: +(P.pos.z - R.zo).toFixed(2), shut: R.shut == null ? null : +R.shut.toFixed(2), mb: g.run.metaBoon, state: g.state, cards: !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])'), buffs: P.buffs.size }; },
      toasts: () => (AT.log || []).join('|'),
    };
    if (!G.ui._slLog) { G.ui._slLog = 1; const t0 = G.ui.toast; G.ui.toast = function (t) { (AT.log = AT.log || []).push(String(t)); return t0.apply(this, arguments); }; }
    1`);
    // keys held (again every few ms: nothing lets go of them), facing the doorway
    const hold = async (codes, t, o) => {
      o = o || {};
      await p.eval(`G.player.yaw = 0; G.player.pitch = ${o.pitch || 0}; window._hold = setInterval(() => { for (const c of ${JSON.stringify(codes)}) G.input.keys[c] = true; G.player.yaw = 0; }, 10); 1`);
      try {
        if (o.tap) for (let i = 0; i < Math.round(t / 0.3); i++) { await p.eval(`AT.key('${o.tap}', true)`); await p.gameFor(0.15); await p.eval(`AT.key('${o.tap}', false)`); await p.gameFor(0.15); }
        else await p.gameFor(t);
      } finally { await p.eval(`clearInterval(window._hold); for (const c of ${JSON.stringify(codes)}) G.input.keys[c] = false; 1`); }
    };
    const st = () => ev('return AT.st();');
    const closeScreen = "G.ui.clearScreen(); G.game.state = 'playing'; 1";

    // ---- the first boon bought: held in, the screen up
    await start(true);
    const up = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 10000).then(() => true).catch(() => false);
    const A = await st();
    check(up && A.held && A.inside && A.mine, `the run begins in the room, the screen up, held in (${JSON.stringify(A)})`);
    await hold(['KeyW'], 3);
    const A2 = await st();
    check(A2.inside && !A2.out && A2.z > 0.3, `walking at the veil with the screen up: still inside (${JSON.stringify(A2)})`);
    check(/帳が開く/.test(await p.eval('AT.toasts()')), 'touched, the line shows');
    check(A2.shut === 1, `the veil is drawn shut (${A2.shut})`);

    // ---- the screen gone without a card taken (stepped back from the veil: touched, it brings the screen back at once): due again, still held
    await p.eval('AT.inRoom()');
    await p.eval(closeScreen);
    await p.gameFor(0.8);
    const B = await st();
    check(B.held && B.mb === 'due' && !B.cards, `the screen gone without a card: due again, still held (${JSON.stringify(B)})`);
    if (SHOTS) { await p.eval('AT.inRoom(); G.player.pos.z = G.world.arrival.zF + 3.2; 1'); await p.frames(8); await p.shot(path.join(SHOTS, 'a_shut_from_inside.png')); }
    // walking, sprinting and jumping, a slide, at it (the screen gone): still inside
    const n0 = await p.eval("(AT.log || []).filter((t) => /帳が開く/.test(t)).length");
    await p.eval('AT.inRoom()');
    await hold(['KeyW', 'ShiftLeft'], 2.4, { tap: 'Space' });
    const C1 = await st();
    await p.eval('AT.inRoom()');
    await hold(['KeyW', 'ShiftLeft'], 1.2, { tap: 'ControlLeft' });
    const C2 = await st();
    check(C1.inside && !C1.out && C2.inside && !C2.out, `walking, sprinting, jumping and sliding at it: still inside (${JSON.stringify([C1, C2])})`);
    // a blast's push at the doorway; a blink's sweep through it; the hook through it
    await p.eval(`(() => { const R = G.world.arrival, P = G.player; P.pos.set(R.cx, R.fy + 0.05, R.zF + 1.2); P.vel.set(0, 4, -32); P.grounded = false; return 1; })()`);
    await p.gameFor(1);
    const D1 = await st();
    const D2 = await ev(`const R = G.world.arrival, P = G.player; AT.inRoom(); const r = G.abilities.bodyWay(P.pos.clone(), new THREE.Vector3(0, 0, -1), 14); return { z: +(r.pos.z - R.zo).toFixed(2), zF: +(R.zF - R.zo).toFixed(2) };`);
    await p.eval('AT.inRoom(); G.player.pitch = 0.12; G.player.grappleCd = 0; G.input.pressed.KeyF = true; 1');
    await p.gameFor(1.5);
    const D3 = await st();
    await p.eval('const P = G.player; if (P.grapple && P.grapple.state !== "none" && P.detachGrapple) P.detachGrapple(false); 1');
    check(D1.inside && !D1.out, `a blast's push at the doorway: still inside (${JSON.stringify(D1)})`);
    check(D2.z > D2.zF, `a blink's sweep stops at the veil (${JSON.stringify(D2)})`);
    check(D3.inside && !D3.out, `the hook through the doorway: still inside (${JSON.stringify(D3)})`);
    const n1 = await p.eval("(AT.log || []).filter((t) => /帳が開く/.test(t)).length");
    check(n1 - n0 <= 3, `the line not said over and over (${n1 - n0} times in the tries above)`);

    // ---- touching it brings the screen back
    await p.eval(closeScreen);
    await p.gameFor(0.6);
    await p.eval('AT.inRoom(); G.player.pos.z = G.world.arrival.zF + 1.0; 1');
    await hold(['KeyW'], 0.5);
    // (the screen it brings back hidden for the picture: the veil and the line behind it)
    if (SHOTS) { await p.eval("document.getElementById('screens').style.visibility = 'hidden'; 1"); await p.frames(2); await p.shot(path.join(SHOTS, 'b_touched.png')); await p.eval("document.getElementById('screens').style.visibility = ''; 1"); }
    const back = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 3000).then(() => true).catch(() => false);
    check(back, `touched, the screen comes back (${JSON.stringify(await st())})`);

    // ---- a card taken: open, walks out
    await p.eval("document.querySelector('#screens :is(.card, .nu-card)').click(); document.querySelector('#screens :is(.card, .nu-card)').click(); 1");
    const took = await p.until('G.player.buffs.size > 0 && G.game.run.metaBoon === 2', 5000).then(() => true).catch(() => false);
    await p.eval("if (G.game.state === 'buff') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    const E = await st();
    check(took && !E.held, `a card taken: nothing holds (${JSON.stringify(E)})`);
    if (SHOTS) { await p.eval('AT.inRoom(); G.player.pos.z = G.world.arrival.zF + 3.2; 1'); await p.gameFor(1.2); await p.shot(path.join(SHOTS, 'c_opened.png')); }
    await p.gameFor(1.2);
    check((await st()).shut === 0, 'the veil is drawn open again');
    await p.eval('AT.inRoom()');
    await hold(['KeyW'], 3);
    const E2 = await st();
    check(E2.out && !E2.inside, `then it walks out (${JSON.stringify(E2)})`);
    await p.eval('G.game.clearRun(3); 1');

    // ---- without the first boon: nothing held
    await start(false);
    await p.gameFor(2);
    const F = await st();
    check(!F.held && F.inside && F.state === 'playing' && !F.cards, `no first boon: no screen, nothing held (${JSON.stringify(F)})`);
    await p.eval('AT.inRoom()');
    await hold(['KeyW'], 3);
    const F2 = await st();
    check(F2.out && !F2.inside, `no first boon: it walks out (${JSON.stringify(F2)})`);
    await p.eval('G.game.clearRun(3); 1');

    // ---- kept: taken up again before choosing, and after
    await start(true);
    await p.until("G.game.state === 'buff'", 10000).catch(() => {});
    await p.eval(closeScreen);
    await p.gameFor(0.6);
    await p.eval('G.MidSave.tick(); G.game.state = "title"; G.game.continueRun(3); 1');
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning && !G.game._warming', 30000);
    await p.running();
    // (continueRun leaves the state to the click that takes the run up: put to play, as arrival_test does)
    await p.eval("if (G.game.state === 'title') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    await sleep(800);
    const G1 = await st();
    const again = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 10000).then(() => true).catch(() => false);
    check(G1.held && G1.inside && again, `taken up again before choosing: held, inside, the screen comes back (${JSON.stringify(G1)})`);
    await p.eval("document.querySelector('#screens :is(.card, .nu-card)').click(); document.querySelector('#screens :is(.card, .nu-card)').click(); 1");
    await p.until('G.player.buffs.size > 0 && G.game.run.metaBoon === 2', 5000).catch(() => {});
    await p.eval("if (G.game.state === 'buff') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    await p.gameFor(0.3);
    await p.eval('G.MidSave.tick(); G.game.state = "title"; G.game.continueRun(3); 1');
    await p.until('!!G.world && G.game.area === 1 && !G.game.transitioning && !G.game._warming', 30000);
    await p.running();
    // (continueRun leaves the state to the click that takes the run up: put to play, as arrival_test does)
    await p.eval("if (G.game.state === 'title') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    await sleep(800);
    await p.gameFor(2);
    const G2 = await st();
    check(!G2.held && G2.inside && G2.state === 'playing' && !G2.cards && G2.buffs > 0, `taken up again after choosing: inside, nothing holds, no screen (${JSON.stringify(G2)})`);
    await p.eval('AT.inRoom()');
    await hold(['KeyW'], 3);
    const G3 = await st();
    check(G3.out && !G3.inside, `and it walks out (${JSON.stringify(G3)})`);
    await p.eval('G.game.clearRun(3); 1');
    const errs = p.errs || [];
    check(!errs.length, 'no errors on the page ' + errs.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\n${fails.length} failed` : '\nall ok');
  process.exit(fails.length ? 1 : 0);
})();
