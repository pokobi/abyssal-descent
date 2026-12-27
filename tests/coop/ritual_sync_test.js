'use strict';
// The ritual fight seen from a guest's page, against the host's (js/game.js updateObjective 'ritual' / GM.altarOthers; js/coop/host.js
// objSnap al, GM.altarOthers; js/coop/client.js K.handlers.o, guestRitual, altarFinished). Sound off. Checked one by one:
//  0. alone (no co-op): a circle fills at 1/8 a second while one stands in it, holds its thirds and ebbs when left; one who is down
//     chants nothing; each altar's end is told once; every altar done clears the area;
//  1. the same altars on the host and the guest, where the host has them;
//  2. the gauges: nobody in a circle / the host in one / the guest in one / each in another / both in one (no faster than one) / left
//     again - the guest's gauge within 0.05 of the host's at the same moment, the circle in use glowing and chanting on both pages for
//     whoever stands in it, the centre ring with the time left only for the one in it, the panel's line and gauge the host's;
//  3. an altar done: on both, its end told once on each page (the line, the bell), the guest's within a second of the host's; its
//     pillar gone, its circle the done one's; the marks of the altars left on both;
//  4. the reinforcements: their heading and line once on the guest, within a second of the host's; the foes the host's;
//  5. a third player who comes in mid-rite: the altars as the host has them, what was done before it came taken quietly; the three
//     of them in two circles - each page sees both in use;
//  6. down in a circle: a guest who is down chants nothing, nor a host who is down; got up again, the gauges are the host's;
//  7. a guest whose page is loaded again mid-rite: the same as one coming in, quietly;
//  8. every altar done: the area clears on every page within a second of the host, each end told once on each page, the gates open,
//     the marks gone, the foes gone, the clear paid, the panel done;
//  9. no errors on any page.
//   COOP_PORT=9560 node tests/coop/ritual_sync_test.js [--shots=dir]
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const shots = arg('shots', '');
const PORT = +process.env.COOP_PORT || 9560;
const AREA = 4;
// (every fight drawn a ritual, on every page alike: the draw of its kind taken, then the kind put in its place)
const FORCE = `(() => { const GM = G.game; if (GM._so0) return 1; const so = GM._so0 = GM.setupObjective;
  GM.setupObjective = function (n, v) { const r = GM.arng, w = r.weighted; r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('ritual'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return 'ritual'; }; try { return so.call(GM, n, v); } finally { r.weighted = w; } }; return 1; })()`;
// (what each page tells and plays, counted, with the wall's clock - both pages are in one browser: one clock)
const SPY = `(() => { if (window.__rc) return 1; const GM = G.game, U = G.ui, S = G.sfx; const R = window.__rc = { done: [], feed: [], wfeed: [], banner: [], rdone: 0, chant: {}, level: 0, clearAt: 0 };
  const near = (pos) => { const O = GM.objective; if (!O || !O.altars || !pos) return -1; let b = -1, d = 4; O.altars.forEach((a, i) => { const q = Math.hypot(pos.x - a.x, pos.z - a.z); if (q < d) { d = q; b = i; } }); return b; };
  const ad = GM.altarDone; GM.altarDone = function (a) { const O = GM.objective; R.done.push([O && O.altars ? O.altars.indexOf(a) : -1, Date.now()]); return ad.apply(GM, arguments); };
  const fd = U.feed; U.feed = function (t) { const s = String(t); if (s.includes('祭壇の儀式完了')) R.feed.push([s, Date.now()]); if (s.includes('儀式に呼応')) R.wfeed.push([s, Date.now()]); return fd.apply(U, arguments); };
  const bn = U.banner; U.banner = function (a, c) { R.banner.push([String(a), String(c || ''), Date.now()]); return bn.apply(U, arguments); };
  const rd = S.ritualDone; S.ritualDone = function () { R.rdone++; return rd && rd.apply(S, arguments); };
  const chn = S.chant; S.chant = function (k, pos) { const i = near(pos); R.chant[i] = (R.chant[i] || 0) + 1; return chn && chn.apply(S, arguments); };
  const ui = S.ui; S.ui = function (k) { if (k === 'level') R.level++; return ui.apply(S, arguments); };
  setInterval(() => { if (GM.areaCleared && !R.clearAt) R.clearAt = Date.now(); if (!GM.areaCleared) R.clearAt = 0; }, 10);
  return 1; })()`;
// (the state of the rite on a page, read just after one of its frames)
const READ = `new Promise((res) => requestAnimationFrame(() => { const GM = G.game, O = GM.objective, hr = document.getElementById('hold-ring'), ob = G.ui.el.objective;
  const mk = [...document.querySelectorAll('#obj-markers .om')].map((e) => e.style.display !== 'none');
  res(JSON.stringify({ at: Date.now(), kind: O && O.kind, al: O && O.altars ? O.altars.map((a) => [+a.p.toFixed(4), a.done ? 1 : 0, +a.fill.scale.x.toFixed(3), a.beam ? 1 : 0, a.ring.material.color.getHex(), +(a.lock || 0).toFixed(3)]) : [],
    occ: O && O.altars ? O.altars.map((a) => (a._in ? 1 : 0)) : [], ring: hr ? /\\bon\\b/.test(hr.className) && /ritual/.test(hr.className) : false, hrc: hr ? hr.className : '',
    head: ob && ob._nh ? ob._nh.head.textContent : '', sub: ob && ob._nh ? ob._nh.sub.textContent : '', segs: ob ? [...ob.querySelectorAll('.ob-seg > u')].map((d) => parseFloat(d.style.width)) : [],
    marks: mk, cleared: !!GM.areaCleared, exits: G.world.exits.map((x) => !!x.open), dead: !!G.player.dead, time: GM.time, wave: O && O.wave,
    foes: G.enemies.list.filter((e) => e.alive && !e.custom && e._nid).map((e) => e._nid).sort((a, b) => a - b), cl: GM.run ? GM.run.areasCleared : -1, rc: window.__rc || null })); }))`;
const SOLO = `
window.T = {
  setup() {
    const GM = G.game; G.enemies.clear(); GM.areaCleared = false; GM.clearSweep = false;
    const r = GM.arng, w = r.weighted;
    r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('ritual'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return 'ritual'; };
    try { GM.setupObjective(6); } finally { r.weighted = w; }
    GM.objective.waves = []; // (no foes in the way of what is looked at: the rite alone)
    GM.areaStartT = GM.time; GM.rewardIn = () => {}; GM.state = 'playing';
    return GM.objective.kind;
  },
  pin(i) { clearInterval(window.__pin); const P = G.player; window.__pin = setInterval(() => { const a = i >= 0 ? G.game.objective.altars[i] : null, w = G.world; if (a) P.pos.set(a.x, a.y + 0.1, a.z); else P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z); P.vel.set(0, 0, 0); }, 20); return 1; },
  read() { const O = G.game.objective; return { t: G.game.time, al: O.altars.map((a) => [a.p, a.done ? 1 : 0, a.lock || 0]), cleared: !!G.game.areaCleared, rc: window.__rc }; },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], errs = [], delays = {};
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(READ));
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  try {
    // ================= 0. alone =================
    {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
      await p.until("window.G && G.game && G.game.state === 'title'", 120000);
      await p.booted(360000);
      await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
      await p.until('!!G.game.run && !!G.world', 60000); await sleep(800);
      await p.running(undefined, 120000);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: true, speed: 1, freeze: true }; 1");
      await p.eval(SOLO); await p.eval(SPY);
      check(await J(p, 'return T.setup();') === 'ritual' && await p.eval('G.game.objective.altars.length') >= 2, 'alone: a ritual is set up');
      await p.eval('T.pin(0)');
      await sleep(400);
      const a = await J(p, 'return T.read();'); await sleep(2000); const b = await J(p, 'return T.read();');
      const rate = (b.al[0][0] - a.al[0][0]) / (b.t - a.t);
      check(Math.abs(rate - 1 / 8) < 0.012, `alone: a circle stood in fills at 1/8 a second (${rate.toFixed(4)})`);
      await p.until('G.game.objective.altars[0].p > 0.4', 10000);
      await p.eval('T.pin(-1)'); await sleep(1500);
      const c = await J(p, 'return T.read();');
      check(c.al[0][0] >= 1 / 3 - 1e-6 && c.al[0][2] >= 1 / 3 - 1e-6 && c.al[0][0] < 0.42, `alone: left, it ebbs and holds its third (${c.al[0][0].toFixed(3)}, held ${c.al[0][2].toFixed(3)})`);
      check(c.rc.level >= 1, `alone: the chime of a third (${c.rc.level})`);
      // down in a circle: nothing
      await p.eval("T.pin(1); G.player.dead = true; 1"); await sleep(300);
      const d0 = await J(p, 'return T.read();'); await sleep(1500); const d1 = await J(p, 'return T.read();');
      await p.eval('G.player.dead = false; 1');
      check(d1.al[1][0] <= d0.al[1][0] + 1e-6, `alone: one who is down in a circle chants nothing (${d0.al[1][0].toFixed(3)} -> ${d1.al[1][0].toFixed(3)})`);
      const n = await p.eval('G.game.objective.altars.length');
      for (let i = 0; i < n; i++) { await p.eval(`T.pin(${i})`); await p.until(`G.game.objective.altars[${i}].done`, 20000).catch(() => {}); }
      await p.eval('T.pin(-1)');
      await p.until('G.game.areaCleared', 5000).catch(() => {});
      const e = await J(p, 'return T.read();');
      check(e.cleared && e.al.every((x) => x[1]), 'alone: every altar done clears the area');
      check(e.rc.feed.length === n && e.rc.rdone === n && e.rc.done.length === n, `alone: each altar's end told once (lines ${e.rc.feed.length}, bells ${e.rc.rdone}, of ${n})`);
      errs.push(...p.errs.map((x) => 'solo: ' + x));
      await p.close();
    }

    // ================= the host and a guest =================
    const q = '&local=1&lat=60&jit=30', room = 'Q' + Math.random().toString(36).slice(2, 6).toUpperCase();
    // (a guest's page: the draw put in place, and the counting begun, from its first moment - one coming in mid-fight builds its area and
    // hears the host's word before a test could reach it)
    const guest = async (name) => {
      const pg = await ch.page('about:blank');
      await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function () { const iv = setInterval(function () { if (window.G && G.game && G.game.setupObjective && G.ui && G.ui.feed && G.sfx && G.game.altarDone) { clearInterval(iv); ${FORCE}; ${SPY}; } }, 2); })();` });
      await pg.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?room=${room}&name=${name}${q}` });
      return pg;
    };
    const view = { w: 960, h: 540 };
    const big = async (pg) => { if (shots) await pg.send('Emulation.setDeviceMetricsOverride', { width: view.w, height: view.h, deviceScaleFactor: 1, mobile: false }); };
    const off = shots ? 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1'
      : 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
    await h.booted(360000); await h.eval(off); await big(h);
    await sleep(300);
    const g = await guest('Guest');
    await g.booted(360000);
    await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    await g.eval(off); await big(g);
    await h.eval(FORCE); await h.eval(SPY);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    await g.eval('G.Coop.fpOk = undefined; 1');
    await h.eval(`G.game.area = ${AREA - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${AREA}, 'combat'); 1`);
    await g.until(`G.game.area === ${AREA} && G.game.stage === 'combat' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    // (kept playing - no pointer lock headless - and well; the foes held still: the rite is what is looked at)
    const KEEP = "clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead) G.player.hp = G.player.stats.maxHp; }, 100); G.game.rewardIn = () => {}; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; 1";
    const DEV = 'G.game.dev = { god: true, speed: 1, freeze: true }; 1';
    for (const pg of [h, g]) { await pg.eval(KEEP); await pg.eval(DEV); }
    await sleep(800);
    // ---- 1. the altars ----
    const H0 = await rd(h), G0 = await rd(g);
    check(await g.eval('G.Coop.fpOk') === true && H0.kind === 'ritual' && G0.kind === 'ritual', 'a ritual, the same area on both pages');
    const nAl = H0.al.length;
    const pos = (pg) => pg.eval('JSON.stringify(G.game.objective.altars.map((a) => [+a.x.toFixed(2), +a.y.toFixed(2), +a.z.toFixed(2)]))');
    check(nAl >= 2 && await pos(h) === await pos(g), `the same altars in the same places (${nAl}: ${await pos(g)})`);
    check(G0.al.every((a) => a[3] === 1 && a[1] === 0) && G0.marks.filter(Boolean).length === nAl, 'on the guest every altar has its pillar and its mark');
    // where a player stands: in circle i, or (i < 0) at the area's start
    const pin = (pg, i, dx) => pg.eval(`(() => { clearInterval(window.__pin); const P = G.player; window.__pin = setInterval(() => { const a = ${i} >= 0 ? G.game.objective.altars[${i}] : null, w = G.world; if (a) P.pos.set(a.x + ${dx || 0}, a.y + 0.1, a.z); else P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z); P.vel.set(0, 0, 0); }, 20); })(); 1`);
    // (for the pictures: a player a few metres off circle i, looking at it)
    const look = (pg, i, turn) => pg.eval(`(() => { clearInterval(window.__pin); const a = G.game.objective.altars[${i}], P = G.player, V = G.U.V; let at = null; for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) { const an = k * Math.PI / 4 + ${turn || 0}, x = a.x + Math.sin(an) * 7, z = a.z + Math.cos(an) * 7; if (G.world.los(V(a.x, a.y + 1.2, a.z), V(x, a.y + 1.6, z))) { at = [x, z]; break; } } at = at || [a.x, a.z + 7]; window.__pin = setInterval(() => { P.pos.set(at[0], a.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(a.x - at[0]), -(a.z - at[1])); P.pitch = -0.3; }, 20); })(); 1`);
    // the guest's gauges against the host's at the same moment (the host's read either side of the guest's, taken between them by the wall's clock)
    const drift = async (pg, n, what, tol) => {
      const ds = [];
      for (let i = 0; i < n; i++) {
        const a = await rd(h), b = await rd(pg), c = await rd(h);
        const k = (b.at - a.at) / Math.max(1, c.at - a.at);
        const d = b.al.map((x, j) => (a.al[j][1] || c.al[j][1] ? 0 : x[0] - (a.al[j][0] + (c.al[j][0] - a.al[j][0]) * k)));
        ds.push(d);
        if (d.some((x) => Math.abs(x) > (tol || 0.05))) console.log(`      (${what}: a sample off ${JSON.stringify(d.map((x) => +x.toFixed(3)))} - host ${JSON.stringify(a.al.map((x) => x[0]))} / ${JSON.stringify(c.al.map((x) => x[0]))}, guest ${JSON.stringify(b.al.map((x) => x[0]))}, in use ${JSON.stringify(b.occ)})`);
        await sleep(200);
      }
      const mx = Math.max(...ds.flat().map(Math.abs));
      check(mx <= (tol || 0.05), `${what}: the guest's gauges within ${tol || 0.05} of the host's (largest ${mx.toFixed(3)})`);
      return mx;
    };
    const panel = async (pg2, what) => {
      // the panel: its line and its gauge, the host's (read together: the gauges by the same tolerance)
      const a = await rd(h), b = await rd(pg2);
      const sOk = a.segs.length === b.segs.length && a.segs.every((x, i) => Math.abs(x - b.segs[i]) <= 6);
      check(!!a.head && a.segs.length > 0 && a.head === b.head && sOk, `${what}: the panel's line and gauge the host's ("${b.head}" ${JSON.stringify(b.segs)} / "${a.head}" ${JSON.stringify(a.segs)})`);
    };
    const maxD = {};
    // the guest's gauge of circle i, every 0.1 s while it fills: it goes on smoothly - it does not stand still, go back or leap
    // (not with the pictures drawn: three pages drawing at once, a page's frames come a quarter of a second apart and more)
    const smooth = async (pg, i, what) => {
      if (shots) return;
      const ps = [];
      for (let k = 0; k < 24; k++) { await sleep(100); ps.push((await rd(pg)).al[i][0]); }
      let flat = 0, back = 0, leap = 0; for (let k = 1; k < ps.length; k++) { if (ps[k] <= ps[k - 1]) flat++; if (ps[k] < ps[k - 1] - 0.003) back++; if (ps[k] - ps[k - 1] > 0.06) leap++; }
      check(flat <= 3 && back === 0 && leap === 0, `${what}: the guest's gauge goes on smoothly (stood still ${flat}, went back ${back}, leapt ${leap} of ${ps.length - 1}: ${ps.map((x) => x.toFixed(3)).join(' ')})`);
    };
    // (a test of its own for each part: the gauges of the altars not done put back to nothing on every page - the host's word follows -
    // lest one part's chanting finish an altar the next part wants to look at)
    const RESET = "(() => { const O = G.game.objective; for (const a of O.altars) if (!a.done) { a.p = 0; a.lock = 0; a._cue = 0; a.nearCue = false; delete a._hp; delete a._ht; delete a._hr; a.fill.scale.setScalar(0.01); } if (G.Coop.role === 'host') G.Coop._objKey = ''; return 1; })()";
    const reset = async (...pgs) => { await h.eval(RESET); await sleep(500); for (const pg of pgs) await pg.eval(RESET); await sleep(700); }; // (the host's words on their way when it was put back land first)
    // ---- 2. the gauges ----
    await pin(h, -1); await pin(g, -1); await sleep(1500);
    maxD.empty = await drift(g, 4, 'nobody in a circle');
    // the host in circle 0
    const ch0 = (await rd(g)).rc.chant[0] || 0;
    await pin(h, 0); await sleep(800);
    maxD.host = await drift(g, 6, 'the host in circle 0');
    await smooth(g, 0, 'the host in circle 0');
    { const a = await rd(h), b = await rd(g);
      check(a.ring && !b.ring, `the host in circle 0: the centre ring on the host's page only (host ${a.ring}, guest ${b.ring})`);
      check(b.occ[0] === 1 && (b.rc.chant[0] || 0) > ch0, `the host in circle 0: on the guest's page it is in use - glowing, sparking, chanting (${b.occ[0]}, chants ${(b.rc.chant[0] || 0) - ch0})`);
      check(b.al[0][2] > 0.2 && Math.abs(b.al[0][2] - b.al[0][0]) < 0.01, `the guest's circle on the ground fills with it (${b.al[0][2]})`); }
    await panel(g, 'the host in circle 0');
    if (shots) { await pin(h, -1); await reset(g); await pin(h, 0); await sleep(2500); }
    if (shots) {
      // the guest a few metres off, looking at the host in its circle; the host looking at the pillar of another
      await g.eval("(() => { clearInterval(window.__pin); const a = G.game.objective.altars[0], P = G.player, V = G.U.V; let at = null; for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) { const an = k * Math.PI / 4, x = a.x + Math.sin(an) * 7, z = a.z + Math.cos(an) * 7; if (G.world.los(V(a.x, a.y + 1.2, a.z), V(x, a.y + 1.6, z))) { at = [x, z]; break; } } at = at || [a.x, a.z + 7]; window.__pin = setInterval(() => { P.pos.set(at[0], a.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(a.x - at[0]), -(a.z - at[1])); P.pitch = -0.25; }, 20); })(); 1");
      await sleep(1500);
      fs.mkdirSync(shots, { recursive: true });
      await h.shot(path.join(shots, '1_progress_host.png')); await g.shot(path.join(shots, '1_progress_guest.png'));
      await pin(g, -1); await pin(h, -1); await reset(g); await pin(h, 0); await sleep(800); // (the time the pictures took given back)
    }
    // the guest in circle 1, the host away
    const hc1 = (await rd(h)).rc.chant[1] || 0;
    await pin(h, -1); await pin(g, 1); await sleep(800);
    maxD.guest = await drift(g, 6, 'the guest in circle 1');
    await smooth(g, 1, 'the guest in circle 1');
    { const a = await rd(h), b = await rd(g);
      check(b.ring && !a.ring, `the guest in circle 1: the centre ring on the guest's page only (guest ${b.ring}, host ${a.ring})`);
      check(a.al[1][0] > 0.1 && (a.rc.chant[1] || 0) > hc1, `the guest in circle 1: it fills on the host, and chants there (${a.al[1][0]}, chants ${(a.rc.chant[1] || 0) - hc1})`); }
    await panel(g, 'the guest in circle 1');
    // each in another: both fill
    await pin(h, -1); await pin(g, -1); await reset(g);
    await pin(h, 0); await pin(g, 1); await sleep(1000);
    { const a1 = await rd(h); await sleep(1500); const a2 = await rd(h); const dt = a2.time - a1.time;
      check((a2.al[0][0] - a1.al[0][0]) / dt > 0.1 && (a2.al[1][0] - a1.al[1][0]) / dt > 0.1, `each in another circle: both fill (${((a2.al[0][0] - a1.al[0][0]) / dt).toFixed(3)} / ${((a2.al[1][0] - a1.al[1][0]) / dt).toFixed(3)} a second)`); }
    maxD.each = await drift(g, 6, 'each in another circle');
    // both in one: no faster than one (the host's count kept as it is)
    await pin(h, -1); await pin(g, -1); await reset(g);
    await pin(h, 2 % nAl); await pin(g, 2 % nAl, 0.8); await sleep(1000);
    { const a1 = await rd(h); await sleep(1500); const a2 = await rd(h); const j = 2 % nAl, r = (a2.al[j][0] - a1.al[j][0]) / (a2.time - a1.time);
      check(Math.abs(r - 1 / 8) < 0.015, `both in one circle: it fills as for one (${r.toFixed(4)} a second)`); }
    maxD.both = await drift(g, 6, 'both in one circle');
    // left: the gauges ebb to their thirds alike
    await pin(h, -1); await pin(g, -1); await sleep(2500);
    maxD.left = await drift(g, 6, 'all left');
    { const b = await rd(g); check(b.occ.every((x, i) => !x || b.al[i][1]) && !b.ring, `all left: no circle in use on the guest, no centre ring (${JSON.stringify(b.occ)} ${b.hrc})`); }
    await panel(g, 'all left');
    await reset(g);

    // ---- 3. an altar done (the guest finishes circle 1) ----
    const DONE = 1;
    await pin(g, DONE);
    await h.until(`G.game.objective.altars[${DONE}].done`, 30000).catch(() => {});
    await g.until(`G.game.objective.altars[${DONE}].done`, 5000).catch(() => {});
    await pin(g, -1);
    await sleep(600);
    { const a = await rd(h), b = await rd(g);
      const th = (a.rc.done.find((x) => x[0] === DONE) || [])[1], tg = (b.rc.done.find((x) => x[0] === DONE) || [])[1];
      delays.done = tg - th;
      check(a.al[DONE][1] && b.al[DONE][1], 'an altar done: on both pages');
      check(th && tg && tg - th < 1000, `the guest's within a second of the host's (${tg - th} ms)`);
      check(b.rc.feed.length === 1 && b.rc.rdone === 1 && a.rc.feed.length === 1 && a.rc.rdone === 1, `its end told once on each page (guest lines ${b.rc.feed.length} bells ${b.rc.rdone}; host ${a.rc.feed.length} / ${a.rc.rdone})`);
      check(b.al[DONE][3] === 0 && b.al[DONE][4] === a.al[DONE][4] && a.al[DONE][3] === 0, `its pillar gone, its circle the done one's on the guest (${b.al[DONE][4].toString(16)})`);
      check(JSON.stringify(a.marks) === JSON.stringify(b.marks) && b.marks.filter(Boolean).length === nAl - 1, `the marks of the altars left, the same on both (${JSON.stringify(b.marks)})`); }
    await panel(g, 'an altar done');
    if (shots) {
      for (const pg of [h, g]) await pg.eval(`(() => { clearInterval(window.__pin); const a = G.game.objective.altars[${DONE}], P = G.player, V = G.U.V; let at = null; for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) { const an = k * Math.PI / 4 + (G.Coop.role === 'host' ? 0 : 0.35), x = a.x + Math.sin(an) * 7, z = a.z + Math.cos(an) * 7; if (G.world.los(V(a.x, a.y + 1.2, a.z), V(x, a.y + 1.6, z))) { at = [x, z]; break; } } at = at || [a.x, a.z + 7]; window.__pin = setInterval(() => { P.pos.set(at[0], a.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(a.x - at[0]), -(a.z - at[1])); P.pitch = -0.3; }, 20); })(); 1`);
      await sleep(1200);
      await h.shot(path.join(shots, '2_done_host.png')); await g.shot(path.join(shots, '2_done_guest.png'));
      await pin(h, -1); await pin(g, -1);
    }

    // ---- 4. the reinforcements ----
    await h.until('G.game.objective.wave >= 2', 10000).catch(() => {});
    await sleep(1500);
    { const a = await rd(h), b = await rd(g);
      const hb = a.rc.banner.filter((x) => /^第\d+波$/.test(x[0])), gb = b.rc.banner.filter((x) => /^第\d+波$/.test(x[0]));
      delays.wave = gb.length && hb.length ? gb[0][2] - hb[0][2] : -1;
      check(a.wave >= 2 && hb.length === 1 && gb.length === 1 && b.rc.wfeed.length === 1, `the reinforcements: their heading and line once on the guest (banners ${gb.length}, lines ${b.rc.wfeed.length}; host ${hb.length})`);
      check(delays.wave >= 0 && delays.wave < 1000, `within a second of the host's (${delays.wave} ms)`);
      await sleep(500);
      const a2 = await rd(h), b2 = await rd(g);
      check(a2.foes.length > 0 && JSON.stringify(a2.foes) === JSON.stringify(b2.foes), `the foes the host's (${b2.foes.length} / ${a2.foes.length})`); }

    // ---- 5. a third player, come in mid-rite ----
    const t3 = await guest('Third');
    await t3.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${AREA} && G.Coop.fpOk !== undefined`, 180000).catch(async (e) => {
      console.log('      (the newcomer, not in:', await t3.eval("JSON.stringify({ id: window.G && G.Coop && G.Coop.id, live: window.G && G.Coop && G.Coop.live, run: !!(window.G && G.game.run), area: window.G && G.game.area, state: window.G && G.game.state, fp: window.G && G.Coop && G.Coop.fpOk, scr: (document.getElementById('screens') || {}).innerText, msg: window.G && G.Coop && G.Coop.fpMsg })").catch(() => '?'), 'host players', await h.eval('G.Coop.players.size').catch(() => '?'), ')');
      throw e; });
    await t3.eval(off); await t3.running(undefined, 120000);
    await t3.eval(KEEP); await t3.eval(DEV);
    await sleep(2000);
    { const c = await rd(t3);
      check(await t3.eval('G.Coop.fpOk') === true && c.al[DONE][1] === 1 && c.al[DONE][3] === 0, 'come in mid-rite: the altar done before stands done, its pillar gone');
      check(c.rc.feed.length === 0 && c.rc.rdone === 0, `and quietly - no line nor bell for what was done before it came (lines ${c.rc.feed.length}, bells ${c.rc.rdone})`); }
    maxD.late = await drift(t3, 4, 'come in mid-rite');
    // the three: the guest in circle 0, the newcomer in circle 2, the host away
    const c2 = 2 % nAl === DONE ? 0 : 2 % nAl, c0 = c2 === 0 ? (DONE === 2 ? 3 : 2) % nAl : 0;
    if (c0 !== c2 && c0 !== DONE) {
      await reset(g, t3);
      await pin(h, -1); await pin(g, c0); await pin(t3, c2); await sleep(1500);
      const a = await rd(h), b = await rd(g), c = await rd(t3);
      await sleep(1000); const a2 = await rd(h);
      check(a2.al[c0][0] > a.al[c0][0] && a2.al[c2][0] > a.al[c2][0], `three of them: both circles fill on the host (${a.al[c0][0]} -> ${a2.al[c0][0]}, ${a.al[c2][0]} -> ${a2.al[c2][0]})`);
      check(b.occ[c0] && b.occ[c2] && c.occ[c0] && c.occ[c2], `each guest sees both circles in use (guest ${JSON.stringify(b.occ)}, newcomer ${JSON.stringify(c.occ)})`);
      maxD.three = Math.max(await drift(g, 4, 'three of them (the guest)'), await drift(t3, 4, 'three of them (the newcomer)'));
    }

    // ---- 6. down in a circle ----
    await pin(t3, -1); await pin(h, -1); await pin(g, -1); await reset(g, t3);
    await pin(g, c0);
    await sleep(500);
    await g.eval("G.game.dev = { god: false, speed: 1, freeze: true }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await h.until('[...G.Coop.players.values()].some((p) => p.id === 1 && p.dead)', 5000).catch(() => {});
    await sleep(600);
    { const a = await rd(h); await sleep(1500); const a2 = await rd(h), b = await rd(g);
      check(b.dead && a2.al[c0][0] <= a.al[c0][0] + 0.002, `a guest who is down in a circle chants nothing (${a.al[c0][0]} -> ${a2.al[c0][0]})`);
      check(!b.ring && !b.occ[c0], `and has no centre ring there (${b.hrc}, in use ${b.occ[c0]}, game time ${a.time.toFixed(2)} -> ${b.time.toFixed(2)})`); }
    maxD.down = await drift(g, 4, 'down');
    await g.eval('G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await pin(g, -1);
    await sleep(1200);
    check(!(await rd(g)).dead, 'the guest got up again');
    maxD.up = await drift(g, 4, 'got up again');
    // the host down in a circle
    await pin(h, c0); await sleep(500);
    await h.eval("G.game.dev = { god: false, speed: 1, freeze: true }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await sleep(500);
    { const a = await rd(h); await sleep(1500); const a2 = await rd(h);
      check(a.dead && a2.al[c0][0] <= a.al[c0][0] + 0.002, `a host who is down in a circle chants nothing (${a.al[c0][0]} -> ${a2.al[c0][0]})`); }
    await h.eval('G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await pin(h, -1);
    await sleep(800);

    // ---- 7. the newcomer's page loaded again mid-rite ----
    errs.push(...t3.errs.map((e) => 'newcomer: ' + e));
    await t3.close();
    await h.until('G.Coop.players.size === 2', 30000).catch(() => {});
    const t4 = await guest('Third');
    await t4.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${AREA} && G.Coop.fpOk !== undefined`, 180000);
    await t4.eval(off); await t4.running(undefined, 120000);
    await t4.eval(KEEP); await t4.eval(DEV);
    await sleep(2000);
    let doneBefore = 0;
    { const c = await rd(t4); doneBefore = c.al.filter((x) => x[1]).length;
      check(c.al[DONE][1] === 1 && c.rc.feed.length === 0 && c.rc.rdone === 0, `loaded again: the altar done stands done, quietly (lines ${c.rc.feed.length}, bells ${c.rc.rdone})`); }
    maxD.reload = await drift(t4, 4, 'loaded again');
    await panel(t4, 'loaded again');

    // ---- 8. every altar done ----
    const cl0 = (await rd(g)).cl;
    for (let i = 0; i < nAl; i++) {
      if (i === DONE) continue;
      await pin(h, i);
      await h.until(`G.game.objective.altars[${i}].done`, 30000).catch(() => {});
      if (shots && i === [...Array(nAl).keys()].filter((x) => x !== DONE).pop()) {
        // the last one: the guest looking on from a few metres off
        await g.eval(`(() => { clearInterval(window.__pin); const a = G.game.objective.altars[${i}], P = G.player, V = G.U.V; let at = null; for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) { const an = k * Math.PI / 4, x = a.x + Math.sin(an) * 7, z = a.z + Math.cos(an) * 7; if (G.world.los(V(a.x, a.y + 1.2, a.z), V(x, a.y + 1.6, z))) { at = [x, z]; break; } } at = at || [a.x, a.z + 7]; window.__pin = setInterval(() => { P.pos.set(at[0], a.y + 0.1, at[1]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(a.x - at[0]), -(a.z - at[1])); P.pitch = -0.3; }, 20); })(); 1`);
      }
    }
    await h.until('G.game.areaCleared', 10000).catch(() => {});
    for (const pg of [g, t4]) await pg.until('G.game.areaCleared', 10000).catch(() => {});
    if (shots) { const last = [...Array(nAl).keys()].filter((x) => x !== DONE).pop(); await look(h, last, 0); await look(g, last, 0.6); await sleep(500); await h.shot(path.join(shots, '3_clear_host.png')); await g.shot(path.join(shots, '3_clear_guest.png')); await pin(h, -1); await pin(g, -1); }
    await sleep(1500);
    { const a = await rd(h), b = await rd(g), c = await rd(t4);
      delays.dones = a.rc.done.map(([i, t]) => { const x = b.rc.done.find((y) => y[0] === i); return x ? x[1] - t : null; });
      check(delays.dones.every((d) => d !== null && d < 1000), `each altar done on the guest within a second of the host (${JSON.stringify(delays.dones)} ms)`);
      delays.clear = Math.max(b.rc.clearAt - a.rc.clearAt, c.rc.clearAt - a.rc.clearAt);
      check(a.cleared && b.cleared && c.cleared, 'every altar done: the area clears on every page');
      check(a.rc.clearAt && b.rc.clearAt && c.rc.clearAt && delays.clear < 1000, `within a second of the host (${b.rc.clearAt - a.rc.clearAt} / ${c.rc.clearAt - a.rc.clearAt} ms)`);
      check(b.al.every((x) => x[1] && !x[3]) && c.al.every((x) => x[1] && !x[3]), 'every altar done on the guests, no pillar left');
      check(b.rc.feed.length === nAl && b.rc.rdone === nAl && a.rc.feed.length === nAl && a.rc.rdone === nAl, `each end told once on each page (guest lines ${b.rc.feed.length} bells ${b.rc.rdone}; host ${a.rc.feed.length} / ${a.rc.rdone}; of ${nAl})`);
      check(c.rc.feed.length === nAl - doneBefore && c.rc.rdone === nAl - doneBefore, `the page loaded again: those done after it came, once each (${c.rc.feed.length} / ${c.rc.rdone} of ${nAl - doneBefore})`);
      check(b.exits.some(Boolean) && c.exits.some(Boolean) && JSON.stringify(a.exits) === JSON.stringify(b.exits), `the gates open alike (${JSON.stringify(b.exits)} / ${JSON.stringify(a.exits)})`);
      check(!b.marks.some(Boolean) && !c.marks.some(Boolean), 'the marks gone');
      check(!a.foes.length && !b.foes.length && !c.foes.length, `the foes gone (${a.foes.length} / ${b.foes.length} / ${c.foes.length})`);
      check(b.cl === cl0 + 1, `the clear paid on the guest (${cl0} -> ${b.cl})`);
      check(/目標達成/.test(a.sub) && /目標達成/.test(b.sub) && /目標達成/.test(c.sub) && !!a.head && b.head === a.head, `the panel done on every page ("${b.head}" ${b.sub} / "${a.head}" ${a.sub})`); }
    console.log(`      gauges, largest gap: ${Object.entries(maxD).map(([k, v]) => k + ' ' + v.toFixed(3)).join(', ')}`);
    console.log(`      delays (guest - host): altar done ${delays.done} ms (each ${JSON.stringify(delays.dones)}), reinforcements ${delays.wave} ms, clear ${delays.clear} ms`);
    errs.push(...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e), ...t4.errs.map((e) => 'newcomer again: ' + e));
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2500));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nRITUAL SYNC TEST FAILED (${fails.length})` : '\nRITUAL SYNC TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
