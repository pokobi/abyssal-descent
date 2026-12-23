'use strict';
// What there is to hide behind in a fight between players (js/coop/cover.js), one page, against the machine: none of it in the room before; up
// when a bout is made ready, 10 to 16 of it, half of it the other half turned about the middle; it stands on the floor, stops shots, sight, the
// blast and a body, and is not broken by any of it; the two start out of each other's sight; the same from the same word (a guest's page); the
// CPU gets about among it and is never in it; after a draw it is the same, in the next bout another way; ended, nothing of it is left.
//   node tests/coop/vscover_test.js [field]      (about a minute and a half)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9985, FIELD = process.argv[2] || 'castle';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    const J = async (e) => JSON.parse(await p.eval(`JSON.stringify(${e})`));
    const got = (e, ms) => p.until(e, ms || 15000).then(() => true, () => false);
    // (the bouts' own part, G.Coop.VS, is there from the first room on: caught as it comes)
    // (sound off, nothing drawn; no pointer to be had here: kept in play while a bout is on, but for the pause between two bouts; your health full)
    await p.eval(`G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false;
      { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
      { const P = G.player, pu = P.update; P.update = function (dt) { if (G.game.bout && !this.dead) this.hp = this.stats.maxHp; return pu.call(this, dt); }; }
      setInterval(() => { const K = G.Coop, GM = G.game; if (K.boutOn && K.boutOn() && K.VS.S.ph !== 'rest' && (GM.state === 'resuming' || GM.state === 'paused')) { G.ui.clearScreen(); GM.state = 'playing'; } }, 50);
      G.Run.field = () => '${FIELD}'; G.bosses.forArea = () => G.Run.FIELD_BOSS['${FIELD}'];
      G.Dev.enable(); for (const [k, v] of [['ai', 'still'], ['w', 'rifle'], ['ar', 'same'], ['n', 1], ['at', 'hall']]) G.Dev.versus.set(k, v);
      window.__cv = { ms: [], w: null, n0: 0, nav: 0, bad: 0, stuck: 0, still: 0, went: 0, at: null };
      window.__sum = () => { const w = G.world; let h = 0; for (let i = 0; i < w.nf.length; i++) h = (Math.imul(h, 31) + Math.round(Math.max(-99, w.nf[i]) * 50) * 2 + (w.nb[i] ? 1 : 0)) | 0; return h; };
      { const on = (V) => { const o = V.open; V.open = function () { const w = G.world; window.__cv.n0 = w.colliders.length; window.__cv.nav = window.__sum(); window.__cv.none = !G.Coop.Cover.here(); return o.apply(this, arguments); }; return V; };
        if (G.Coop.VS) on(G.Coop.VS); else Object.defineProperty(G.Coop, 'VS', { configurable: true, enumerable: true, get: () => undefined, set(V) { Object.defineProperty(G.Coop, 'VS', { value: on(V), writable: true, configurable: true, enumerable: true }); } }); }
      { const C = G.Coop.Cover, s = C.bout; C.bout = function () { const t = performance.now(), w = G.world; if (!C.here()) { window.__cv.n0 = w.colliders.length; window.__cv.nav = window.__sum(); } // (each bout is in another room)
          s.apply(this, arguments); window.__cv.ms.push(Math.round(performance.now() - t)); }; } 1`);
    const phase = (ph, n, ms) => got(`G.Coop.VS && G.Coop.VS.S.ph === '${ph}'${n ? ` && G.Coop.VS.S.n === ${n}` : ''}`, ms || 20000);
    const HERE = '(() => { const b = G.Coop.Cover.here(); return b && { n: b.L.length, d: b.d, cols: b.on.length, y: b.y, box: b.on.reduce((s, c) => s + c.x0 * 3 + c.y1 * 5 + c.z0 * 7 + c.x1, 0).toFixed(2) }; })()';
    await p.eval("G.Dev.versus.start(['normal', '0']); 1");
    check(await phase('ready', 1, 60000), 'the first bout is made ready');
    check(await p.eval("G.world.field === '" + FIELD + "' && window.__cv.none"), 'in the hall of ' + FIELD + ', nothing of it there before');
    // ---------------- what stands there
    const a = await J(HERE); check(!!a && a.n >= 10 && a.n <= 16, 'it is up: ' + JSON.stringify(a));
    const q = await J(`(() => { const w = G.world, b = G.Coop.Cover.here(), c = w.arenaCenter, o = { twin: 0, floor: 0, grid: 0, drawn: !!(b.group.parent && b.group.children.length && b.group.children.every((m) => m.geometry.attributes.position.count > 3)) };
      for (const k of b.on) { if (!b.on.some((q) => Math.abs(q.x0 + k.x1 - 2 * c.x) < 0.02 && Math.abs(q.z0 + k.z1 - 2 * c.z) < 0.02 && Math.abs(q.y1 - k.y1) < 0.02)) o.twin++; if (w.colliders[k.idx] !== k || k.alive === false) o.grid++; }
      for (const l of b.L) { let y0 = 1e9; for (const k of b.on) if (k.x1 > l.x - 1.3 && k.x0 < l.x + 1.3 && k.z1 > l.z - 1.3 && k.z0 < l.z + 1.3) y0 = Math.min(y0, k.y0); if (Math.abs(y0 - b.y) > 0.12) o.floor++; } return o; })()`);
    check(q.drawn && !q.twin && !q.floor && !q.grid, 'drawn, on the floor, one half the other turned about ' + JSON.stringify(q));
    const s = await J(`(() => { const w = G.world, sp = G.Coop.VS.S.sp, V = (q, h) => new THREE.Vector3(q[0], q[1] + h, q[2]); let seen = 0; for (const a of [1.02, 1.62]) for (const b of [0.4, 1.1, 1.75]) { if (w.los(V(sp[0], a), V(sp[1], b))) seen++; if (w.los(V(sp[1], a), V(sp[0], b))) seen++; }
      const near = Math.min(...sp.map((q) => Math.min(...G.Coop.Cover.here().on.map((c) => Math.hypot(Math.max(0, c.x0 - q[0], q[0] - c.x1), Math.max(0, c.z0 - q[2], q[2] - c.z1)))))); return { seen, near, far: Math.hypot(sp[0][0] - sp[1][0], sp[0][2] - sp[1][2]) }; })()`);
    check(!s.seen && s.near > 2.7 && s.far > 30, 'the two start far apart, neither in sight of the other, room about them ' + JSON.stringify(s));
    // ---------------- the same from the same word, as on a guest's page
    const again = await J(`(() => { const C = G.Coop.Cover, d = JSON.parse(JSON.stringify(C.here().d)), ph = G.Coop.VS.S.ph; C.away(); const gone = !C.here() && G.world.colliders.length === window.__cv.n0 && window.__sum() === window.__cv.nav; C.hear({ ph, cv: d }); return { gone, now: ${HERE} }; })()`);
    check(again.gone && JSON.stringify(again.now) === JSON.stringify(a), 'taken away and put up again from the word alone: the same');
    // ---------------- what it stops
    check(await phase('fight', 1), 'the fight');
    const st = await J(`(() => { const w = G.world, b = G.Coop.Cover.here(), P = G.player, V = (x, y, z) => new THREE.Vector3(x, y, z), o = { ray: 0, los: 0, n: 0, walk: 0, low: 0, high: 0 };
      for (const l of b.L) { const dx = l.r & 1 ? 1 : 0, dz = 1 - dx, A = V(l.x - dx * 3.2, b.y + 0.7, l.z - dz * 3.2), B = V(l.x + dx * 3.2, b.y + 0.7, l.z + dz * 3.2); if (l.mid) continue; o.n++;
        const h = w.raycast(A, B.clone().sub(A).normalize(), 6.4); if (h && h.c.cover) o.ray++; if (!w.los(A, B)) o.los++;
        const pos = A.clone(); pos.y = b.y + 0.02; const vel = V(dx * 6, 0, dz * 6), st = { canStep: true }; for (let i = 0; i < 90; i++) { vel.x = dx * 6; vel.z = dz * 6; w.moveBox(pos, vel, 1 / 60, 0.35, 1.8, st); } if ((pos.x - l.x) * dx + (pos.z - l.z) * dz < 0 || Math.abs(pos.x - A.x) + Math.abs(pos.z - A.z) < 5) o.walk++;
        if (l.k === 'L' || l.k === 'U') { const eye = V(A.x, b.y + 1.62, A.z), far = V(B.x + dx * 6, b.y + 1.4, B.z + dz * 6), dk = V(A.x + dx * 1.9, b.y + 1.02, A.z + dz * 1.9); if (!w.raycast(eye, V(dx, 0, dz), 6)) o.high++; if (w.raycast(dk, V(dx, 0, dz), 4)) o.low++; void far; } }
      o.lows = b.L.filter((l) => l.k === 'L' || l.k === 'U').length; return o; })()`);
    check(st.ray === st.n && st.los === st.n && st.walk === st.n, 'shots, sight and a body are stopped by every one of them ' + JSON.stringify(st));
    check(st.low === st.lows && st.high === st.lows, 'the low ones: crouching behind them is out of sight, standing one shoots over them');
    const br = await J(`(() => { const b = G.Coop.Cover.here(), R = G.Coop.VS.rival().pos, l = b.L.filter((q) => Math.hypot(q.x - R.x, q.z - R.z) > 10).pop(), n = b.on.filter((c) => c.alive !== false).length; for (let i = 0; i < 6; i++) G.combat.explode(new THREE.Vector3(l.x, b.y + 1, l.z), 5, 9999, { src: 'skill' }); return [n, b.on.filter((c) => c.alive !== false).length, G.Coop.Cover.here() === b]; })()`);
    check(br[0] === br[1] && br[2], 'no blast breaks it ' + JSON.stringify(br));
    // ---------------- the CPU among it
    await p.eval(`G.Dev.versus.set('ai', 'normal'); { const c = window.__cv, w = G.world; c.t = setInterval(() => { const b = G.Dev.versus.bots()[0], S = G.Coop.VS.S; if (!b || S.ph !== 'fight') { c.at = null; return; } const H = G.Coop.Cover.here(); if (H && H.on.some((k) => b.pos.x > k.x0 - 0.2 && b.pos.x < k.x1 + 0.2 && b.pos.z > k.z0 - 0.2 && b.pos.z < k.z1 + 0.2 && b.pos.y + 0.6 < k.y1 && b.pos.y + 1.5 > k.y0)) c.bad++;
      if (c.at) { const d = Math.hypot(b.pos.x - c.at.x, b.pos.z - c.at.z); c.went += d; c.still = d < 0.05 ? c.still + 1 : 0; c.stuck = Math.max(c.stuck, c.still); } c.at = { x: b.pos.x, z: b.pos.z }; void w; }, 100); } 1`);
    await sleep(14000); const cp = await J('({ bad: window.__cv.bad, stuck: window.__cv.stuck, went: Math.round(window.__cv.went) })');
    check(cp.went > 15 && !cp.bad && cp.stuck < 50, 'the CPU goes about among it, never in it, never held up long ' + JSON.stringify(cp));
    // ---------------- a draw: the same again. Won: another
    await p.eval("G.Dev.versus.set('ai', 'still'); G.Coop.VS.draw(); 1"); check(await phase('ready', 2, 12000) && JSON.stringify(await J(HERE)) === JSON.stringify(a), 'after a draw the same stands there');
    check(await phase('fight', 2), 'and the fight'); await p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = Math.min(1, b.hp); const P = G.player; P.pos.set(b.pos.x, b.pos.y + 0.02, b.pos.z + 3); P.vel.set(0, 0, 0); } 1');
    await p.eval(`(() => { const I = G.input, P = G.player; window.__fire = setInterval(() => { const R = G.Coop.VS.rival(); if (!R || G.Coop.VS.S.ph !== 'fight') { I.mouse[0] = false; clearInterval(window.__fire); return; } const t = R.hitW[1].w, dx = t.x - P.pos.x, dz = t.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(t.y - P.pos.y - P.eyeH, Math.hypot(dx, dz)); I.mouse[0] = !I.mouse[0]; if (I.mouse[0]) I.mpressed[0] = true; }, 60); return 1; })()`);
    check(await phase('rest', 2, 20000), 'the second bout is won'); await sleep(1500); await p.eval('G.Coop.VS.sayReady(); 1');
    check(await phase('ready', 3, 30000), 'the third is made ready'); const b = await J(HERE);
    check(!!b && b.n >= 10 && (b.d[2] !== a.d[2] ? b.d[1] !== a.d[1] : (b.d[0] & 3) !== (a.d[0] & 3)), 'it stands another way now ' + JSON.stringify(b));
    const ms = await J('window.__cv.ms'); console.log('     ms to put it up, bout by bout: ' + ms.join(' ')); check(ms[ms.length - 1] < 120, 'made ahead between the bouts: no long stop at the start');
    // ---------------- ended
    await p.eval('clearInterval(window.__cv.t); G.Coop.VS.finish(); 1'); check(await got("!!document.getElementById('vs-home')", 8000), 'ended: the scores');
    const z = await J("({ here: !!G.Coop.Cover.here(), left: G.world.colliders.filter((c) => c.cover).length, group: !!G.world.group.getObjectByName('cover'), n: G.world.colliders.length - window.__cv.n0, nav: window.__sum() === window.__cv.nav })");
    check(!z.here && !z.left && !z.group && z.n === 0 && z.nav, 'nothing of it left, the ways across the room as they were ' + JSON.stringify(z));
    await p.eval("document.getElementById('vs-home').click(); 1"); check(await got('G.Lobby.active', 40000), 'and back to the hall');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 700));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nVSCOVER TEST FAILED (${fails.length})` : '\nVSCOVER TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
