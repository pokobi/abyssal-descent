'use strict';
// The last foe of an area falls (js/lastblow.js): the world slows for a moment and is itself again, the words of the clear come after it, the
// boon after them. Not with a foe that is not the last, nor in an area held to the end of its time, nor when it is turned off; the last of an elite hunt too; with a guardian
// it comes with the blow, not with the clear seconds later; never in a fight between players. With others about: tests/coop/lastblow_sync_test.js.
//   node tests/lastblow_test.js         (SHOTS=<folder>: what is seen, at six moments of it)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9995, SHOTS = process.env.SHOTS;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); }
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    await p.eval(`(() => {
      const GM = G.game, P = G.player; GM.dev = { god: true, speed: 1 };
      const DEF = Object.values(G.ENEMY_BY_ID).find((d) => d.plan === 'skeleton' && !d.revive) || Object.values(G.ENEMY_BY_ID)[0];
      window.__L = { field: G.Run.field,
        // an area of a kind with two foes of its last wave left, 7 m before you
        async area(n, kind) {
          G.Run.field = () => 'hamlet'; GM.enterArea(n, 'combat');
          for (let i = 0; i < 300 && (GM.transitioning || GM.state !== 'playing'); i++) await new Promise((r) => setTimeout(r, 100));
          await new Promise((r) => setTimeout(r, 1200));
          const O = GM.objective; O.kind = kind; O.wave = O.waves.length; O.waveT = 99; O.t = 0; O.dur = 9e9; GM.enrageReset && GM.enrageReset();
          for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.remove(); e.removed = true; }
          const f = P.pos.clone(), a = P.yaw, L = [];
          for (const s of [-1.2, 1.2]) { const q = new THREE.Vector3(f.x - Math.sin(a) * 7 + Math.cos(a) * s, 0, f.z - Math.cos(a) * 7 - Math.sin(a) * s); q.y = Math.max(f.y - 2, G.world.floorBelow(q.x, f.y + 1.5, q.z)); const e = G.enemies.spawn(DEF, 1, q); if (e) { e.stunT = 99; if (e.state === 'spawn') e.state = 'chase'; L.push(e); } }
          return (this.foes = L).length;
        },
        // the pictures coming steadily for three seconds (what an area just entered still builds is no part of what is measured), 40 s at the most
        async calm() { const t0 = performance.now(); let n = 0, was = t0, big = 0; while (n < 180 && performance.now() - t0 < 40000) { await new Promise((q) => requestAnimationFrame(q)); const t = performance.now(), d = t - was; was = t; big = Math.max(big, d); n = d < 60 ? n + 1 : 0; } return [Math.round(performance.now() - t0), Math.round(big)]; },
        kill(i) { const e = this.foes[i]; e.shield = 0; e.hp = 0; G.combat.killEnemy(e, { src: 'bullet' }, 0); },
        // every frame for so long: the world's pace, whether the area is cleared, whether the words are up
        async rec(ms) { const r = [], t0 = performance.now(); while (performance.now() - t0 < ms) { await new Promise((q) => requestAnimationFrame(q)); r.push([performance.now() - t0, GM.timeScale, GM.areaCleared ? 1 : 0, G.ui.el.banner.classList.contains('show') && /AREA|CLEAR|FALLEN/.test(G.ui.el.banner.textContent) ? 1 : 0, GM.state === 'buff' ? 1 : 0]); } return r; } };
      return 1; })()`);
    const sum = (r) => { const slow = r.filter((q) => q[1] < 0.5), clear = r.find((q) => q[2]), words = r.find((q) => q[3]), boon = r.find((q) => q[4]); return { min: Math.min(...r.map((q) => q[1])), from: slow.length ? slow[0][0] : -1, to: slow.length ? slow[slow.length - 1][0] : -1, end: r[r.length - 1][1], gap: Math.max(...r.map((q, i) => q[0] - (i ? r[i - 1][0] : 0))), clear: clear ? clear[0] : -1, words: words ? words[0] : -1, boon: boon ? boon[0] : -1 }; };
    const n0 = await p.eval("__L.area(3, 'exterminate')"); check(n0 === 2, `two foes stand before you (${n0})`);
    const calm = async () => console.log('     steady after, longest picture (ms): ' + (await p.eval('__L.calm()')).join(', '));
    await calm();
    let r = sum(await p.eval("(async () => { G.ui.el.banner.classList.remove('show'); __L.kill(0); return __L.rec(900); })()"));
    check(r.min > 0.9 && r.clear < 0, `one of two falls: nothing of it (pace ${r.min.toFixed(2)})`);
    r = sum(await p.eval("(async () => { G.ui.el.banner.classList.remove('show'); __L.kill(1); return __L.rec(3200); })()"));
    check(r.min < 0.2 && r.from < 250, `the last one falls: the world all but stops (pace ${r.min.toFixed(2)}, from ${Math.round(r.from)} ms)`);
    check(r.to < 1100 && r.end > 0.99, `and is itself again soon (slow until ${Math.round(r.to)} ms, then ${r.end})`);
    check(r.words > 450 && r.words < 1300, `the words of the clear come after it (${Math.round(r.words)} ms)`);
    check(r.boon < 0 || r.boon - r.words > 500, `and the boon after the words (${Math.round(r.boon)} ms)`);
    check(await p.eval('G.LastBlow.n') === 1, 'once');
    await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; 1");
    await p.eval("__L.area(4, 'survive')"); await calm();
    r = sum(await p.eval("(async () => { __L.kill(0); __L.kill(1); G.game.objective.t = 1e10; return __L.rec(900); })()"));
    check(r.clear >= 0 && r.min > 0.9, `an area held to the end of its time: not then (cleared ${r.clear >= 0}, pace ${r.min.toFixed(2)}, longest picture ${Math.round(r.gap)} ms)`);
    await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; G.LastBlow.hooks.off = true; 1");
    await p.eval("__L.area(5, 'exterminate')"); await calm();
    r = sum(await p.eval("(async () => { G.ui.el.banner.classList.remove('show'); __L.kill(0); __L.kill(1); return __L.rec(900); })()"));
    check(r.clear >= 0 && r.min > 0.9 && r.words >= 0 && r.words < 400 + r.gap, `turned off: nothing of it, the words at once (${Math.round(r.words)} ms, longest picture ${Math.round(r.gap)} ms)`);
    await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; G.LastBlow.hooks.off = false; 1");
    // (a fight between players: never)
    const bout = JSON.parse(await p.eval("(() => { const GM = G.game, was = GM.bout, n = G.LastBlow.n; GM.bout = true; G.LastBlow.fell({ centerPos: () => G.player.pos.clone() }); const w = G.LastBlow.clear({}); GM.bout = was; return JSON.stringify([w, G.LastBlow.n - n]); })()"));
    check(bout[0] === 0 && bout[1] === 0, `in a fight between players: nothing of it (${bout})`);
    if (SHOTS) {
      await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; __L.area(9, 'exterminate')");
      await p.eval("(async () => { __L.kill(0); const e = __L.foes[1]; G.player.pitch = -0.04; await new Promise((r) => setTimeout(r, 500)); window.__ri = G.game.rewardIn; G.game.rewardIn = () => {}; G.LastBlow.hooks.at = 0; __L.kill(1); return 1; })()");
      for (const t of [0.04, 0.12, 0.22, 0.36, 0.55, 0.8]) { await p.eval(`(async () => { G.LastBlow.hooks.at = ${t}; await new Promise((r) => setTimeout(r, 250)); return 1; })()`); await p.shot(path.join(SHOTS, `t${t}.png`)); }
      await p.eval('G.LastBlow.hooks.at = null; 1'); await sleep(700); await p.shot(path.join(SHOTS, 'words.png')); await p.eval('G.game.rewardIn = window.__ri; 1');
    }
    // the elite hunt: killed within a frame, as a shot does it (the area is cleared in that same frame)
    await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; G.Run.field = () => 'hamlet'; G.game.enterArea(9, 'elite'); 1");
    await p.until("G.game.stage === 'elite' && G.game.area === 9 && !G.game.transitioning && !!G.bosses.active", 90000); await sleep(1500); await calm();
    r = sum(await p.eval("(async () => { G.ui.el.banner.classList.remove('show'); const C = G.combat, u = C.update; C.update = function () { C.update = u; for (const b of G.bosses.all().slice()) if (b && b.hu && !b.dead) { b.hp = 0; b.kill(); } return u.apply(this, arguments); }; return __L.rec(3200); })()"));
    check(r.clear >= 0 && r.min < 0.2 && r.to < 1300 && r.end > 0.99, `the last of an elite hunt falls: the same (pace ${r.min.toFixed(2)}, until ${Math.round(r.to)} ms; cleared at ${Math.round(r.clear)} ms, longest picture ${Math.round(r.gap)} ms)`);
    // a guardian: with the blow
    await p.eval("G.ui.clearScreen && G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; G.Run.field = __L.field; G.bosses.clear(); G.game.enterArea(7, 'boss'); 1");
    await p.until("!G.game.transitioning && G.game.stage === 'boss' && !!G.world.arenaCenter", 60000); await sleep(1500);
    await p.eval("(() => { const w = G.world, P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()"); // (into the hall)
    await p.until('!!G.bosses.active', 60000); await sleep(1500); await calm();
    r = sum(await p.eval("(async () => { const n = G.LastBlow.n, b = G.bosses.active; if (b.engage) try { b.engage(); } catch (e) {} b.hp = 0; for (const q of G.bosses.list || []) q.hp = 0; for (const q of G.bosses.list && G.bosses.list.length ? G.bosses.list : [b]) if (!q.dead) q.kill(); const r = await __L.rec(9000); r[0][1] = G.LastBlow.n === n + 1 ? r[0][1] : -1; return r; })()"));
    check(r.min >= 0 && r.min < 0.2 && r.from < 250 && r.to < 1100, `a guardian falls: with the blow, once (pace ${r.min.toFixed(2)}, ${Math.round(r.from)} - ${Math.round(r.to)} ms; cleared at ${Math.round(r.clear)} ms)`);
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 300));
  } catch (e) { check(false, 'the test ran: ' + (e.stack || e)); }
  if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close();
  console.log(fails.length ? `\n${fails.length} failure(s)` : '\nall fine'); process.exit(fails.length ? 1 : 0);
})();
