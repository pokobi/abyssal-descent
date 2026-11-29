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
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSWAY TEST FAILED (${fails.length})` : '\nSWAY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
