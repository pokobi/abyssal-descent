'use strict';
// The place a run ended in behind the screen of its end (nuiplace.js, nuiend.js, a PC), headless Chrome:
//  - dead, given up and cleared: the picture stands behind the numbers, the camera level, the eyes over the ground and clear of the walls
//  - it is one still picture: the game behind is not drawn while it stands, and is drawn again once it is gone
//  - wherever it ended there is one: dead in the void (the last ground stood on), in deep water (over its face), with the camera left at a
//    friend being watched (a spot by you all the same), close against a wall
//  - nothing that stands right before the eyes fills it, whether it stops a ray or not; nothing the game calls out lies over the screen: what is
//    said of the others meanwhile is told once it is closed
//  - it is as dark under the words on snow as in a cellar
//  - nothing stops for it: from the moment the words stand until well after the picture is there the page goes on, on a slow machine (a quarter
//    of the speed) and a large screen too; with the graphics card late with its answers the words stand on the dark, and it comes in afterwards
//   COOP_PORT=n node tests/endplace_test.js   (the browser on n+1)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9871;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { const P = G.player, GM = G.game, w = G.world, L = G.NuPlace, wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${js} })()))()`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.lobbyAsked = true; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; 1");
    const go = async (f) => { await p.eval("G.ui.clearScreen(); G.game.deathFrozen = false; G.player.dead = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.until('!!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby && !G.game.transitioning', 90000); await p.running(undefined, 120000);
      await p.eval(`(() => { const GM = G.game; GM.run.fields = ['${f}', '${f}', '${f}']; GM.route = ['combat', 'combat']; GM.area = 2; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(3, 'combat'); return 1; })()`); await p.until('G.game.area === 3 && !G.game.transitioning', 90000); await p.running(undefined, 120000); await sleep(600); await p.eval('G.game.revivesLeft = () => 0; 1'); };
    // what stands on the screen: the picture, how bright the part under the words is, whether the frames of the game are still drawn
    const LOOK = `const cv = document.querySelector('.ne-place > canvas'), c = G.camera, e = c.position; let hi = 1; if (cv) { const t = document.createElement('canvas'); t.width = 64; t.height = 36; const g = t.getContext('2d'); g.drawImage(cv, 0, 0, 64, 36); const q = g.getImageData(0, 15, 64, 21).data; hi = 0; for (let i = 0; i < q.length; i += 4) hi = Math.max(hi, (q[i] * .2126 + q[i + 1] * .7152 + q[i + 2] * .0722) / 255); }
      const f0 = G.renderer.info.render.frame; await wait(500); const f1 = G.renderer.info.render.frame, d = new THREE.Vector3(); c.getWorldDirection(d);
      return { cv: !!cv, ms: Math.round(L._s.ms), w: cv && cv.width, of: Math.min(1920, G.renderer.domElement.width), hi: +hi.toFixed(3), drawn: f1 - f0, held: L.held(), level: Math.abs(c.rotation.z) < 0.01 && Math.abs(d.y) < 0.15, over: +(e.y - w.floorBelow(e.x, e.y, e.z)).toFixed(2), free: !w.query(e.x - .2, e.y - .2, e.z - .2, e.x + .2, e.y + .2, e.z + .2).some((q) => !q.ghost && !q.enemyOnly), off: +Math.hypot(e.x - P.pos.x, e.z - P.pos.z).toFixed(1), y: +e.y.toFixed(2), ahead: +((w.raycast(e, d, 60) || { t: 60 }).t).toFixed(1), wet: (w.deepWater || []).some((q) => e.x > q.x0 && e.x < q.x1 && e.z > q.z0 && e.z < q.z1 && e.y < q.y + .3) };`;
    const good = (r) => r.cv && r.w === r.of && r.held && r.level && r.free && !r.wet && r.ahead > 2;
    // (the picture is waited for, not a set time: soon after an area is entered the graphics driver may keep every frame waiting for some seconds,
    // and it then comes in late over the dark, as it is meant to: looked at below, "the card late with its answers")
    const die = (js, asIs) => J(`G.ui.clearScreen(); await wait(200); GM.deathFrozen = false; P.dead = false; GM.state = 'playing'; G.enemies.clear(); GM.run.rid = ''; L._s.cv = L._s.run = null; { ${js} } P.hp = 0; P.dead = true; P.deathT = 0; GM.lastCause = '奈落'; GM.playerDied(); await wait(2600); ${asIs ? '' : 'for (let i = 0; i < 120 && !L._s.on; i++) await wait(100); await wait(L._s.ms > 1500 ? 900 : 0);'} ${LOOK}`);

    await go('frozen');
    const snow = await die(''); check(good(snow) && snow.off < 6, 'dead on the ice: a level picture from beside you ' + JSON.stringify(snow));
    check(snow.drawn === 0, 'it stands still: the game behind is not drawn (' + snow.drawn + ' draws in half a second)');
    // (said in play, the page before this one well closed: said while a page stands it is kept for afterwards, and looked at only every 0.4 s)
    await J("G.ui.clearScreen(); GM.deathFrozen = false; P.dead = false; P.hp = 50; GM.state = 'playing'; await wait(700); G.ui.toast('古い知らせ', 'good'); return document.querySelectorAll('#toasts .toast').length;");
    const box = await die("const k = L._pick, m = window.__box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshStandardMaterial({ color: 0xd08030 })); m.position.copy(k.e).add(new THREE.Vector3(-Math.sin(k.yaw), 0, -Math.cos(k.yaw)).multiplyScalar(2)); G.scene.add(m);");
    const seen = await J("const c = G.camera, q = __box.position.clone().project(c), d = __box.position.distanceTo(c.position), n = document.querySelectorAll('#toasts .toast').length; G.scene.remove(__box); G.ui.toast('仲間の知らせ', 'coop'); return { x: +q.x.toFixed(2), z: q.z, d: +d.toFixed(1), near: +L._pick.near.toFixed(3), were: L._last.filter((k) => k.near !== undefined).map((k) => +k.near.toFixed(3)), n, held: document.querySelectorAll('#toasts .toast').length };");
    check(good(box) && (Math.abs(seen.x) > 1.2 || seen.z > 1 || seen.d > 3) && seen.near < 0.02, 'a cask put right before the eyes: it looks another way ' + JSON.stringify(seen));
    const told = await J("G.ui.clearScreen(); GM.deathFrozen = false; P.dead = false; P.hp = 50; GM.state = 'playing'; await wait(1000); return [...document.querySelectorAll('#toasts .toast')].map((e) => e.textContent);");
    // (the run goes on in this test, so what was said of it is told too)
    check(seen.n === 0 && seen.held === 0 && told.includes('仲間の知らせ') && !told.includes('古い知らせ'), 'nothing called out lies over the screen, what was said of the others is told once it is closed ' + JSON.stringify([seen.n, seen.held, told]));
    // Three times each, the middle one counts (a wait may be another program's): how long the picture took, the longest wait between two frames
    // while it was made and in the second and a half after, how much of that was the page's own work (long tasks), the same wait in play before it,
    // and what each piece of the making took (and the shaders it had to make)
    const PACE = `const s = L._s, at = s.at, span = (a, b) => { const f = __fr.filter((t) => t > a && t < b); let g = f.length ? f[0] - a : b - a, w = 0; for (let i = 1; i < f.length; i++) if (f[i] - f[i - 1] > g) { g = f[i] - f[i - 1]; w = f[i - 1] - a; } return { g: Math.round(g), w: Math.round(w), n: f.length }; };
      from = at - s.ms, q = span(from, at + 1500), b = span(__t0, __t0 + 600), l = __lt.filter((e) => e[0] + e[1] > from && e[0] < at + 1500).map((e) => [Math.round(e[0] - from), Math.round(e[1])]); __on = false;
      return { ms: Math.round(s.ms), gap: q.g, when: q.w, frames: q.n, play: b.g, long: l, laps: s.laps.map((e) => e.join(' ')).join(', ') };`;
    const pace = async (n) => {
      const l = []; for (let i = 0; i < 3; i++) {
        await die("window.__fr = []; window.__lt = []; window.__on = true; window.__t0 = performance.now(); if (!window.__po) { window.__po = new PerformanceObserver((o) => { for (const e of o.getEntries()) __lt.push([e.startTime, e.duration]); }); __po.observe({ entryTypes: ['longtask'] }); } const tick = () => { __fr.push(performance.now()); if (__on) requestAnimationFrame(tick); }; requestAnimationFrame(tick); await wait(650);");
        const r = await J(PACE); console.log(`     pace, ${n} ${JSON.stringify(r)}`); l.push(r);
      }
      return l.sort((a, b) => a.gap - b.gap)[1];
    };
    const p1 = await pace('as it is');
    await p.send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false }); await sleep(800); await p.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const p2 = await pace('2560 x 1440 at a quarter of the speed'); await p.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(800);
    check(p1.gap < Math.max(150, 2 * p1.play) && p2.gap < Math.max(450, 2 * p2.play) && p1.frames > 20, `nothing stops for the picture: the longest wait ${p1.gap} ms, on a slow machine ${p2.gap} ms (it was there after ${p1.ms} and ${p2.ms} ms; in play the longest is ${p1.play} and ${p2.play} ms)`);
    const deaf = await die("const gl = G.renderer.getContext(); gl.clientWaitSync = () => gl.TIMEOUT_EXPIRED;", true);
    const words = await J("const e = document.querySelector('.ne-word'), r = e && e.getBoundingClientRect(); let n = 0, on = true; const f = () => { n++; if (on) requestAnimationFrame(f); }; f(); await wait(600); on = false; const o = { words: !!r && r.width > 50 && !!document.querySelector('#d-title'), frames: n, busy: L._s.busy }; delete G.renderer.getContext().clientWaitSync; await wait(3500); return Object.assign(o, { cv: !!document.querySelector('.ne-place > canvas'), after: L._s.busy });");
    check(!deaf.cv && words.words && words.frames > 10 && words.busy && words.cv && !words.after, 'the card late with its answers: the words stand on the dark and the page goes on, the picture comes in afterwards ' + JSON.stringify([deaf.cv, words]));
    const back = await J("G.ui.clearScreen(); await wait(300); const a = G.renderer.info.render.frame; await wait(500); return { held: L.held(), drawn: G.renderer.info.render.frame - a };");
    check(!back.held && back.drawn > 3, 'the screen gone, the game is drawn again ' + JSON.stringify(back));
    const cam = await die('G.camera.position.set(P.pos.x + 30, P.pos.y + 12, P.pos.z + 30); const uu = P.updateDeadCam; P.updateDeadCam = () => {}; setTimeout(() => { P.updateDeadCam = uu; }, 2000)');
    check(good(cam) && cam.off < 6, 'with the camera away at a friend: still from where you fell ' + JSON.stringify(cam));
    const pit = await die('P.lastSafe.copy(P.pos); window.__safe = P.pos.toArray(); P.pos.set(P.pos.x + 3, -40, P.pos.z)');
    check(good(pit) && pit.over > 0.5 && pit.over < 8, 'dead in the void: from the last ground stood on ' + JSON.stringify(pit));

    await go('catacombs');
    const wall = await die("let b = null; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, d = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), h = w.raycast(P.chestPos(), d, 60); if (h && (!b || h.t < b.t)) b = { t: h.t, a, d }; } P.pos.addScaledVector(b.d, Math.max(0, b.t - 0.45)); P.yaw = b.a");
    check(good(wall) && wall.ahead > 3, 'dead with your face to a wall: it looks another way ' + JSON.stringify(wall));
    check(snow.hi < 0.3 && wall.hi < 0.3, `dark under the words on the ice and underground (at its brightest ${snow.hi} and ${wall.hi})`);

    await go('flooded');
    const wet = await die('const d = (w.deepWater || [])[0]; if (d) P.pos.set((d.x0 + d.x1) / 2, d.y - 1.6, (d.z0 + d.z1) / 2)');
    check(good(wet), 'dead under the water: from over it ' + JSON.stringify(wet));
    const quit = await J(`G.ui.clearScreen(); P.dead = false; GM.deathFrozen = false; P.hp = 50; GM.state = 'playing'; await wait(200); GM.run._quit = 0; GM.abandon(); await wait(1200); ${LOOK}`);
    check(good(quit) && await J("return !!document.querySelector('#screens .ne-retreat .ne-word') && !!document.querySelector('#q-title');"), 'given up: the same screen, its own picture ' + JSON.stringify(quit));
    const won = await J(`G.ui.clearScreen(); GM.state = 'modal'; await wait(200); G.ui.victory({ first: false }); await wait(1200); ${LOOK}`);
    check(good(won) && await J("return !!document.querySelector('#screens .ne-clear .ne-word') && !!document.querySelector('#v-title');"), 'cleared: the same again ' + JSON.stringify(won));
    const errs = (p.errs || []).filter((e) => !/favicon/.test(e)); check(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'the test ran: ' + (e.stack || e)); }
  if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close();
  console.log(fails.length ? `ENDPLACE TEST FAILED (${fails.length})` : 'ENDPLACE TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
