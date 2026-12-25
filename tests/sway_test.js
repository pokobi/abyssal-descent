'use strict';
// The hand weapon held in the first-person hands moves smoothly while you run (sprint): no shaking at the frame rate.
// The hand that holds a hilt turns about it, frame by frame, so that its forearm runs to the elbow (itemanim.js rollTo); where the
// run's tilt put the hilt out of the wrist's reach, that turn swung between two answers every frame and the blade shook (2026-11-29).
// For a knife, a sword, a hammer and the twin fangs, at steady 144 and 60 frames a second and at uneven frames (7, 14, 27 ms mixed):
// the wrist, the hilt and the point of the blade, in the view, each frame, stand near the line through the frames on either side
// (a smooth path), and their sideways motion turns back no oftener than the stride does.
//   node tests/sway_test.js          (COOP_PORT: the port)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9947;

function page(id, mode) {
  const P = G.player, I = G.input, W = G.weapons, GM = G.game;
  GM.dev = { god: true, noCd: true, speed: 1 };
  let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const dts = (secs) => { const o = []; let t = 0; while (t < secs) { let d = mode === 'c60' ? 1 / 60 : 1 / 144; if (mode === 'mix') { const r = rnd(); d = r < 0.55 ? 0.007 : r < 0.9 ? 0.014 : 0.027; } o.push(d); t += d; } return o; };
  P.melee = W.makeMelee(id); P.meleeMode = true; W.equip(true); if (W.melee && W.melee.show) W.melee.show(true);
  if (!window.__swayP0) {
    for (let i = 0; i < 90; i++) GM.step(1 / 60, 1);
    // (a way to run straight along: the one of eight that goes furthest)
    const p0 = P.pos.clone(); let best = -1, yaw = 0;
    for (let k = 0; k < 8; k++) {
      I.clear(); P.pos.copy(p0); P.vel && P.vel.set(0, 0, 0); P.yaw = k * Math.PI / 4; P.sprinting = false; P.sprintToggle = false;
      I.keys.KeyW = true; for (let i = 0; i < 120; i++) GM.step(1 / 60, 1);
      const d = Math.hypot(P.pos.x - p0.x, P.pos.z - p0.z); if (d > best) { best = d; yaw = P.yaw; }
    }
    window.__swayP0 = { p: p0, yaw };
  }
  const S0 = window.__swayP0;
  I.clear(); P.pos.copy(S0.p); P.vel && P.vel.set(0, 0, 0); P.yaw = S0.yaw; P.pitch = 0.02; P.sprinting = false; P.sprintToggle = false; P._spCancel = false;
  for (let i = 0; i < 40; i++) GM.step(1 / 60, 1);
  I.clear(); I.keys.KeyW = true; I.keys.ShiftLeft = true; I.pressed.ShiftLeft = true;
  for (const d of dts(0.8)) GM.step(d, 1);
  const root = W.vmRoot.children.filter((c) => c.visible).pop(), r = root.children[0];
  const wg = r.children.find((c) => c.isGroup && c.children.length > 2) || r.children[0];
  let rh = null; root.traverse((o) => { if (o.userData && o.userData.hold && o.userData.hold.right && !rh) rh = o; });
  const rec = { t: [], k: {} }, keys = ['hx', 'hy', 'gx', 'gy', 'tx', 'ty']; for (const k of keys) rec.k[k] = [];
  const a = new THREE.Vector3(); let t = 0, spr = 0, n = 0;
  for (const d of dts(1.6)) {
    GM.step(d, 1); t += d; n++; if (P.sprinting) spr++;
    W.vmRoot.updateMatrixWorld(true); rec.t.push(t);
    if (rh) a.setFromMatrixPosition(rh.userData.hold.hq.matrixWorld); else a.setFromMatrixPosition(r.matrixWorld); rec.k.hx.push(a.x); rec.k.hy.push(a.y);
    a.set(0, 0, 0).applyMatrix4(wg.matrixWorld); rec.k.gx.push(a.x); rec.k.gy.push(a.y);
    a.set(0, 0.32, 0).applyMatrix4(wg.matrixWorld); rec.k.tx.push(a.x); rec.k.ty.push(a.y);
  }
  I.clear();
  // roughness: each frame's distance (mm) from the line through its neighbours, at their times (median, so that a landing's dip counts once)
  const out = { spr: spr / n };
  for (const k of keys) {
    const y = rec.k[k], e = [];
    for (let i = 1; i < y.length - 1; i++) { const f = (rec.t[i] - rec.t[i - 1]) / (rec.t[i + 1] - rec.t[i - 1]); e.push(Math.abs(y[i] - (y[i - 1] + (y[i + 1] - y[i - 1]) * f)) * 1000); }
    e.sort((p, q) => p - q);
    let fl = 0, last = 0; for (let i = 1; i < y.length; i++) { const v = y[i] - y[i - 1]; if (Math.abs(v) < 1e-6) continue; const s = Math.sign(v); if (last && s !== last) fl++; last = s; }
    out[k] = { med: +e[e.length >> 1].toFixed(3), p90: +e[Math.floor(e.length * 0.9)].toFixed(3), flips: +(fl / t).toFixed(1) };
  }
  return JSON.stringify(out);
}

// The holding hand in a heavy blow and its way back, and in a guard (raised, struck twice, let go), frame by frame at 60 a second:
// how far past the wrist's reach the forearm asks it to bend (rad), how far the wrist's bend moves in a frame (rad), how far the hand
// turns about the hilt in a frame (deg), and in how many frames the elbow stands inside the view (the upper arm then covers it).
// (2026-11-30: after the turn's rewrite the wrist stood bent to its end through a guard, the back of the hand to the eye, and after a
// heavy blow the elbow came into the view and the upper arm covered it; before it, the hand turned 20-35 degrees a frame about the hilt)
function gripPage(id, sc) {
  const P = G.player, I = G.input, W = G.weapons, GM = G.game, LIM = G.GFX.Hand.LIM.wrist;
  const key = (c, on) => { if (on) { I.keys[c] = true; I.pressed[c] = true; } else delete I.keys[c]; };
  const hit = () => { const f = P.forward(); W.guardAbsorb(10, { pos: new THREE.Vector3(P.pos.x + f.x * 2, P.pos.y, P.pos.z + f.z * 2), src: 'melee' }); };
  const K = sc === 'heavy' ? { 0: () => { I.mouse[2] = true; I.mpressed && (I.mpressed[2] = true); }, 1: () => { I.mouse[2] = false; } }
    : { 0: () => key('KeyR', true), 22: hit, 34: hit, 46: () => key('KeyR', false) };
  GM.dev = { god: true, noCd: true, speed: 1 };
  // (the time the holding hands' grip takes in a frame (IA.aim, rollTo in it), its most in any frame from the weapon taken in hand on)
  const IA = G.ItemAnim, aim0 = IA.aim; let aT = 0, aimMax = 0;
  IA.aim = function () { const t = performance.now(); try { return aim0.apply(this, arguments); } finally { aT += performance.now() - t; } };
  const step = () => { aT = 0; GM.step(1 / 60, 1); aimMax = Math.max(aimMax, aT); };
  I.clear(); P.melee = W.makeMelee(id); P.meleeMode = true; W.equip(true); if (W.melee && W.melee.show) W.melee.show(true);
  if (window.__swayP0) P.pos.copy(window.__swayP0.p); P.vel && P.vel.set(0, 0, 0); P.yaw = Math.PI / 4; P.pitch = 0.02;
  for (let i = 0; i < 70; i++) step();
  try { G.enemies.clear(); } catch (e) { }
  const root = W.vmRoot.children.filter((c) => c.visible).pop(), r = root.children[0];
  const wg = r.children.find((c) => c.isGroup && c.children.length > 2) || r.children[0];
  let rh = null; root.traverse((o) => { if (o.userData && o.userData.hold && o.userData.hold.right && !rh) rh = o; });
  if (!rh) { IA.aim = aim0; return JSON.stringify({ none: 1 }); }
  const h = rh.userData.hold, cam = W.vmCam, v = new THREE.Vector3(), wj = new THREE.Vector3(), mi = new THREE.Matrix4();
  const q1 = new THREE.Quaternion(), qw = new THREE.Quaternion(), q2 = new THREE.Quaternion(), s = new THREE.Vector3();
  const ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * cam.aspect;
  const out = { past: 0, past1: 0, dw: 0, dwAt: -1, dR: 0, dRAt: -1, inView: 0 };
  let lw = null, lq = null;
  for (let f = 0; f < 60; f++) {
    if (K[f]) K[f]();
    step(); if (I.mpressed) { I.mpressed[0] = false; I.mpressed[2] = false; }
    W.vmRoot.updateMatrixWorld(true);
    h.hq.matrixWorld.decompose(wj, qw, s); wj.setFromMatrixPosition(h.hq.matrixWorld);
    v.subVectors(h.E, wj); mi.copy(h.hq.matrixWorld).invert(); v.transformDirection(mi);
    // (the bend the forearm asks for, and how far it lies from the nearest bend the wrist can make)
    const fl = Math.atan2(-v.y, Math.max(0.05, v.z)), dv = Math.asin(Math.max(-1, Math.min(1, v.x)));
    const cF = Math.max(LIM[0][0], Math.min(LIM[0][1], fl)), cD = Math.max(LIM[1][0], Math.min(LIM[1][1], dv)), cc = Math.cos(cD);
    const past = Math.acos(Math.max(-1, Math.min(1, Math.sin(cD) * v.x - cc * Math.sin(cF) * v.y + cc * Math.cos(cF) * v.z)));
    // (a guard's steady part, and a heavy blow's way back, after the wind and the swing)
    if (sc === 'guard' ? f >= 14 && f < 44 : f >= 20) out.past = Math.max(out.past, past);
    out.past1 = Math.max(out.past1, past);
    wg.getWorldQuaternion(q1); q2.copy(q1).invert().multiply(qw);
    if (lw && f > 2) {
      const dw = Math.max(Math.abs(h.w[0] - lw[0]), Math.abs(h.w[1] - lw[1])), dR = lq.angleTo(q2) * 57.3;
      if (dw > out.dw) { out.dw = dw; out.dwAt = f; }
      if (dR > out.dR) { out.dR = dR; out.dRAt = f; }
    }
    lw = [h.w[0], h.w[1]]; lq = q2.clone();
    if (h.E.z < -0.02 && Math.max(Math.abs(h.E.x) / (-h.E.z * tx), Math.abs(h.E.y) / (-h.E.z * ty)) < 1) out.inView++;
  }
  I.clear();
  for (const k of ['past', 'past1', 'dw', 'dR']) out[k] = +out[k].toFixed(3);
  out.aimMax = +aimMax.toFixed(2); IA.aim = aim0;
  return JSON.stringify(out);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.autoSprint = false; G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(2500);
    await p.eval(`(() => { const GM = G.game; G.Run.field = () => 'battlefield'; GM.seed = 4242; GM.area = 7; GM.transitioning = false; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.enterArea(8, 'combat'); return 1; })()`);
    await p.until("G.world && G.world.field === 'battlefield' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.dev.speed = 0; 1");
    for (const id of ['m_basic', 'm_katana', 'm_hammer', 'm_venom']) {
      for (const mode of ['c144', 'c60', 'mix']) {
        const r = JSON.parse(await p.eval(`(${page.toString()})('${id}', '${mode}')`));
        console.log(`      ${id} ${mode}: ` + JSON.stringify(r));
        check(r.spr > 0.9, `${id} ${mode}: the run goes on (sprinting ${r.spr.toFixed(2)})`);
        // (the shaking was 30-45 mm off the line most frames, its sideways motion turning back 40-100 times a second; a smooth run's
        // is well under a millimetre and turns back with the stride, a few times a second)
        const bad = ['hx', 'hy', 'gx', 'gy', 'tx', 'ty'].filter((k) => r[k].med > 1.5 || r[k].p90 > 4);
        check(!bad.length, `${id} ${mode}: the wrist, the hilt and the point move along smooth paths (off the line: ${bad.map((k) => k + ' ' + r[k].med + '/' + r[k].p90).join(', ') || 'all small'})`);
        check(r.tx.flips < 20 && r.hx.flips < 20, `${id} ${mode}: their sideways motion turns back no oftener than the stride (${r.tx.flips} / ${r.hx.flips} a second)`);
      }
    }
    // (the turn's rewrite of 2026-11-29 left the wrist 0.6-1.1 rad past its reach through a guard and put the elbow in the view for
    // 15 frames after a heavy blow; the version before it was within 0.5 but turned the hand by up to 35 degrees in a frame. A spear's
    // heavy thrust brings the hand to the middle of the view, its forearm along it, as it always has: its elbow is not counted)
    for (const id of ['m_basic', 'm_katana', 'm_hammer', 'm_spear', 'm_scythe', 'm_buckler']) {
      for (const sc of ['heavy', 'guard']) {
        const r = JSON.parse(await p.eval(`(${gripPage.toString()})('${id}', '${sc}')`));
        console.log(`      ${id} ${sc}: ` + JSON.stringify(r));
        if (r.none) { check(false, `${id} ${sc}: a holding hand is found`); continue; }
        check(r.past < 0.45, `${id} ${sc}: the wrist bends within its reach toward the forearm (past it by ${r.past} rad, at most 0.45)`);
        check(r.dw < 0.45, `${id} ${sc}: the wrist's bend does not jump between frames (${r.dw} rad at frame ${r.dwAt}, at most 0.45)`);
        check(r.dR < 30, `${id} ${sc}: the hand does not jump about the hilt between frames (${r.dR.toFixed(1)} degrees at frame ${r.dRAt}, under 30)`);
        // (the grip's search took 0.3-0.6 ms at most in a frame, 2026-11-30; 1.3-4.7 before. 10 ms leaves room for a busy machine; the
        // machine may still stop the page for longer in the middle of one, 12.5 ms on 2026-12-25: over it, the same swing is measured
        // again, twice at most - a search that is slow itself is slow every time)
        const ms = [r.aimMax];
        while (ms[ms.length - 1] >= 10 && ms.length < 3) ms.push(JSON.parse(await p.eval(`(${gripPage.toString()})('${id}', '${sc}')`)).aimMax);
        check(ms[ms.length - 1] < 10, `${id} ${sc}: the grip's reckoning takes under 10 ms in any frame (at most ${ms.join(' / ')} ms)`);
        if (id !== 'm_spear') check(r.inView <= 2, `${id} ${sc}: the elbow stays out of the view (in it ${r.inView} frames)`);
      }
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSWAY TEST FAILED (${fails.length})` : '\nSWAY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
