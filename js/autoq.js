'use strict';
// The graphics quality picked for the machine, once: on the first visit only (a new save: util.js marks it settings.autoQ = { st: 'wait' }).
// A player with a save from before, a player who has set the quality by hand, and a phone (mobile.js: low at first) are never touched.
// What the owner asked for above all: a strong PC must never be put down by a moment of weight at the start. So:
//  1. the graphics card's name first (NAMES below): one that is plainly strong stays on high, and nothing is measured;
//  2. otherwise the GPU's own time for a frame (a timer query; where there is none, the time between frames) is measured, only once
//     the first area is up and has settled (never on the title, the loading screen or while shaders are made), and the value taken
//     is one of the faster frames (CFG.pct): a frame held up by something passing does not count;
//  3. near the line the higher step is kept (CFG.lean); a step put down is looked at once more later, in a quiet moment, and put back
//     up when there is room (CFG.raise). Nothing more after that: the first choice and that one look, never up and down;
//  4. the player is told (a toast, once) only when the step is not high - and once more if the look raises it.
// A change of step is made at the next area's fade (enterArea, before the world is built): made in play, every material's shader is
// made again in the frame after (seconds of standstill on a slow machine), behind the fade it is the warm-up's work.
(function () {
  const AQ = (G.AutoQ = {});
  const STEPS = ['high', 'med', 'low'], JP = { high: '高', med: '中', low: '低' };

  // ---- every number of the choice, in one place (how each was settled: docs/tools/out/rep_autoq.md) ----
  AQ.CFG = {
    budget: 16.7,     // ms of GPU work a frame may take: one frame of a 60 Hz screen
    lean: 1.25,       // "when in doubt, the higher": a step is chosen while its (foreseen) time is within budget x lean
    raise: 1.0,       // the one look again raises only with room: the step above foreseen within budget x raise
    settle: 4,        // s of steady play in an area (after its fade and warm-up) before a frame is measured
    quiet: 1.5,       // s after a shader program was made (it holds the frame) before frames count again
    frames: 48,       // frames measured for a choice
    pct: 0.25,        // the value taken: a quarter of the way up from the fastest frame (the slow ones never count)
    early: 3,         // after `earlyN` frames, a value over budget x early decides at once: a machine far too slow is not left on high long
    earlyN: 16,
    reviewAfter: 90,  // s of play after a lowered step took effect before the one look again (in a quiet moment: no foe near, no guardian)
    quietR: 22,       // m: no live foe nearer than this for the look again
    // the GPU time of each step for the same screen pixels, relative to high (this game, measured on an RTX 3060 Ti in a battlefield
    // area at 1600x900, render scale 1 and 1.5: rep_autoq.md). A step's foreseen time = the measured time x (cost x its pixels) / (cost x pixels of the step
    // it was measured on); pixels = (render scale, game.js QP .pr, capped by the screen's devicePixelRatio) squared.
    cost: { high: 1, med: 0.9, low: 0.5 },
  };

  // ---- the graphics card's name ----
  // A verdict for the renderer's name (WEBGL_debug_renderer_info): 'high' = plainly strong, high without measuring; 'soft' = drawn on
  // the CPU; 'weak' = an integrated or old card; null = not in the table (measured, as 'weak' and 'soft' are).
  // Strong (owner's list): NVIDIA RTX (but the RTX 2050 and the small workstation A500 / A1000), GTX 10xx / 16xx of x60 and up, TITAN;
  // AMD Radeon RX of the middle and up (RX 480 / 580 / 590, Vega 56 / 64, 5600 and up, 6600 and up, 7600 and up, 9060 and up), Radeon VII;
  // Apple M series; Intel Arc A5xx / A7xx and B5xx and up.
  AQ.NAMES = [
    [/swiftshader|llvmpipe|softpipe|software (rasterizer|renderer)|basic render driver/i, 'soft'],
    [/\bTITAN\b/i, 'high'],
    [/\bRTX\s*A(\d{3,4})(?!\d)/i, (n) => (n >= 2000 ? 'high' : 'weak')],
    [/\bRTX\s*(\d{4})(?!\d)/i, (n) => (n === 2050 ? 'weak' : 'high')],
    [/\bGTX\s*(\d{3,4})(?!\d)/i, (n) => (n >= 1000 && n % 100 >= 60 ? 'high' : 'weak')],
    [/\bRX\s*Vega\s*(\d+)/i, (n) => (n >= 56 ? 'high' : 'weak')],
    [/\bRX\s*(\d{3,4})(?!\d)/i, (n) => (n < 1000 ? (n % 100 >= 80 ? 'high' : 'weak') : n >= 9000 ? (n % 100 >= 60 ? 'high' : 'weak') : Math.floor((n % 1000) / 100) >= 6 ? 'high' : 'weak')],
    [/\bRadeon\s*VII\b/i, 'high'],
    [/\bApple\s*M\d/i, 'high'],
    [/\bArc(?:\(TM\))?\s*[AB](\d{3})(?!\d)/i, (n) => (n >= 500 ? 'high' : 'weak')],
    [/\bIntel\b.*\b(HD|UHD|Iris|Arc)\b|\bGeForce\s*(GT|MX)\s*\d|\bRadeon\b.*\b(Vega\s*\d|Graphics)|\bMali\b|\bAdreno\b|\bPowerVR\b/i, 'weak'],
  ];
  AQ.verdict = function (name) {
    const s = String(name || '');
    for (const [re, v] of AQ.NAMES) {
      const m = s.match(re); if (!m) continue;
      if (typeof v === 'string') return v;
      const a = m.slice(1).map((x) => (/^\d+$/.test(x) ? +x : x));
      return v(...a);
    }
    return null;
  };
  AQ.gpuName = function (gl) {
    if (AQ.debug.name != null) return AQ.debug.name;
    try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String((e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''); } catch (e) { return ''; }
  };

  // ---- the choice from a measured time ----
  // the pixels drawn on a step (its render scale, held to the screen's own density, squared) times its cost for the same pixels
  AQ.rel = function (step, dpr) {
    const q = (G.game && G.game.QP && G.game.QP[step]) || { pr: 1 }, pr = Math.min(dpr || window.devicePixelRatio || 1, q.pr);
    return AQ.CFG.cost[step] * pr * pr;
  };
  // the highest step whose foreseen time is within budget x k, from `ms` measured on step `on`
  AQ.choose = function (ms, on, k, dpr) {
    const C = AQ.CFG, base = AQ.rel(on, dpr);
    for (const s of STEPS) if (ms * AQ.rel(s, dpr) / base <= C.budget * (k == null ? C.lean : k)) return s;
    return 'low';
  };
  AQ.pick = function (list, pct) {
    const a = list.slice().sort((x, y) => x - y);
    return a.length ? a[Math.min(a.length - 1, Math.floor((pct == null ? AQ.CFG.pct : pct) * (a.length - 1)))] : 0;
  };

  // ---- the save's mark: settings.autoQ ----
  // { st: 'wait' } a first visit, not decided yet; 'apply' a step chosen, made at the next area's fade; 'rev' the step put down,
  // waiting for the one look again; 'apply2' that look raised it, made at the next fade; 'done' nothing more (also: set by hand).
  // q: the step this put on (what the setting must still be, or the player changed it); ms: what was measured; by: name / gpu / frame.
  const S = () => G.save.data.settings;
  const mark = () => { const a = S().autoQ; return a && typeof a === 'object' ? a : null; };
  const done = (why) => { const a = mark(); if (!a) return; a.st = 'done'; if (why) a.end = why; G.save.write(); ses.reset(); };
  AQ.debug = { name: null, k: 1 };   // (tests and the shot tool: a renderer name put in place of the real one, a factor on the measured time)

  // what this page holds while measuring (never saved)
  const ses = {
    gl: null, tq: null, q: null, qFrame: null, pending: [], samples: [], noRes: 0, useRaf: false,
    since: 0, progN: -1, progT: 0, prevT: 0, prevOk: false, playS: 0, toast: null,
    reset() { this.samples = []; this.since = 0; this.prevOk = false; },
  };
  AQ._ses = ses;

  // boot (game.js, right after the renderer is made): the name, for a first visit
  AQ.boot = function (renderer) {
    ses.gl = renderer.getContext();
    try { ses.tq = ses.gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { ses.tq = null; }
    // a person who changes the quality on the settings screen has chosen: nothing is changed for them again
    if (!AQ._hooked) {
      AQ._hooked = true;
      document.addEventListener('change', (e) => { if (e.target && e.target.id === 's-quality' && mark() && mark().st !== 'done') done('hand'); }, true);
    }
    AQ.judgeName();
  };
  AQ.judgeName = function () {
    const a = mark(); if (!a || a.st !== 'wait') return;
    if (window.G_MOBILE) { done('mobile'); return; }   // (a phone keeps its own first setting: mobile.js)
    const name = AQ.gpuName(ses.gl), v = AQ.verdict(name);
    a.v = v || 'unknown';
    if (v === 'high') { a.q = 'high'; a.by = 'name'; done('name'); return; }
    a.q = S().quality; G.save.write();   // measured from here on, on the step the game starts with (high)
  };

  // is this step still the one this put on? (a hand on the settings screen, or the GPU-loss safety step, game.js ctxReload, changed it)
  const ours = (a) => S().quality === a.q && !(G.game && G.game.gfxSafe > 0);

  // enterArea, before the world is made (behind the fade): a chosen step is made here
  AQ.onArea = function () {
    const a = mark(); ses.since = 0; ses.prevOk = false;
    if (!a || (a.st !== 'apply' && a.st !== 'apply2')) return;
    const from = a.from || 'high';
    if (S().quality !== from || (G.game && G.game.gfxSafe > 0)) { done('hand'); return; }
    const up = a.st === 'apply2';
    S().quality = a.q; a.st = up ? 'done' : 'rev'; if (up) a.end = 'raised';
    G.save.write();
    try { G.game.applyQuality(); } catch (e) { /* the world is made for the setting all the same: setWorld reads it */ }
    // (the lights of the pool beyond the new step's number left out of the scene now, as its next update does (world.js LightPool):
    // a shader is made for the number of lights, and the warm-up behind this fade must make them for the number play will have)
    const LP = G.LightPool; if (LP && LP.lights) { const act = Math.min(LP.N, LP.active || LP.N); LP.lights.forEach((l, i) => { l.visible = i < act; }); }
    ses.toast = a.q; ses.playS = 0; ses.reset(); ses.changed = true;
  };
  // ...and, with the area's own warm-up (game.js enterArea, the same black), the shaders of the new step for what that warm-up does not
  // draw: what the hands hold (warmup.js W._vmSet: gun, hands, items, sights), and whatever of the area is hidden now and shown later
  // (made visible for the compile only). A session's shaders were all made for the step it started on; without this the first frames
  // after the fade made dozens on the spot (measured: 3 - 7 s of standstill on this PC, high -> medium / low).
  AQ.warm = function () {
    if (!ses.changed) return null;
    ses.changed = false;
    const r = G.renderer, Wp = G.weapons, W = G.Warm, t0 = performance.now();
    const cmp = (sc, cam) => (G.Post && G.Post.withTarget ? G.Post.withTarget(() => r.compile(sc, cam)) : r.compile(sc, cam));
    const draw = (sc, cam, held) => { if (G.Post && G.Post.drawWarm) G.Post.drawWarm(sc, cam, held); };
    try {
      const vs = Wp && Wp.vmScene, set = W && W._vmSet;
      if (vs && Wp.vmCam) { if (set) vs.add(set); try { vs.updateMatrixWorld(true); cmp(vs, Wp.vmCam); draw(vs, Wp.vmCam, true); } finally { if (set) vs.remove(set); } }
    } catch (e) { /* made at their first draw */ }
    try {
      const sc = G.scene, cam = G.camera, hid = [];
      sc.traverse((o) => { if (!o.visible && !o.isLight) { hid.push(o); o.visible = true; } });
      try { sc.updateMatrixWorld(true); const f = () => { cmp(sc, cam); draw(sc, cam); }; if (G.fx && G.fx.withWarm) G.fx.withWarm(f); else f(); } finally { for (const o of hid) o.visible = false; }
    } catch (e) { /* made at their first draw */ }
    // (compile only starts the drivers' work: wait for it here, not at the first frame)
    return new Promise((res) => {
      const tick = () => {
        const ps = r.info.programs || [];
        let pending = false; for (const p of ps) if (p && p.isReady && !p.isReady()) { pending = true; break; }
        if (!pending || performance.now() - t0 > 15000) { ses.warmMs = Math.round(performance.now() - t0); res(); } else setTimeout(tick, 8);
      };
      tick();
    });
  };

  // every frame, around the drawing (game.js frame: pre before render, post after)
  const eligible = (GM) => GM.state === 'playing' && !GM.transitioning && !GM._warming && !GM.ctxLost && !document.hidden && GM.stage && GM.stage !== 'title' && !!G.world && !(G.Perf && G.Perf.on);
  const quietNow = () => {
    if (G.bosses && G.bosses.active) return false;
    const P = G.player; if (!P || !P.pos || !G.enemies) return true;
    const r2 = AQ.CFG.quietR * AQ.CFG.quietR;
    for (const e of G.enemies.list) if (e.alive && e.pos && e.pos.distanceToSquared(P.pos) < r2) return false;
    return true;
  };
  AQ.pre = function (now) {
    const GM = G.game;
    if (AQ._cal) { calPre(); return; }
    if (ses.toast && eligible(GM)) { const q = ses.toast; ses.toast = null; try { G.ui.toast(`画質を『${JP[q]}』に設定しました（設定で変えられます）`); } catch (e) { /* no HUD */ } }
    const a = mark();
    if (!a || (a.st !== 'wait' && a.st !== 'rev')) { ses.frame = false; return; }
    if (!ours(a)) { done('hand'); ses.frame = false; return; }
    collect();
    const ok = eligible(GM), dt = ses.prevT ? (now - ses.prevT) / 1000 : 0;
    ses.prevT = now;
    if (!ok) { ses.since = 0; ses.prevOk = false; ses.frame = false; return; }
    if (a.st === 'rev') { if (dt > 0 && dt < 0.5) ses.playS += dt; if (ses.playS < AQ.CFG.reviewAfter || !quietNow()) { ses.since = 0; ses.prevOk = false; ses.frame = false; return; } }
    // a shader program made since the last frame: that frame and the next CFG.quiet s do not count
    const R = G.renderer, pn = (R.info.programs || []).length;
    if (pn !== ses.progN) { ses.progN = pn; ses.progT = now; }
    if (!ses.since) ses.since = now;
    const settled = now - ses.since >= AQ.CFG.settle * 1000 && now - ses.progT >= AQ.CFG.quiet * 1000;
    // without a timer query: the time since the last frame that counted (the frame before must have counted too)
    if (settled && (ses.useRaf || !ses.tq) && ses.prevOk) ses.samples.push((now - ses.prevRaf) * AQ.debug.k);
    ses.prevRaf = now; ses.prevOk = settled;
    ses.frame = settled; ses.framePn = pn;
    if (settled && ses.tq && !ses.useRaf && !ses.q) { try { ses.q = ses.gl.createQuery(); ses.gl.beginQuery(ses.tq.TIME_ELAPSED_EXT, ses.q); } catch (e) { ses.q = null; } }
    if (ses.samples.length) decide(a);
  };
  AQ.post = function () {
    if (!ses.q) return;
    const gl = ses.gl, q = ses.q; ses.q = null;
    if (ses.calQ) { ses.calQ = false; try { gl.endQuery(ses.tq.TIME_ELAPSED_EXT); } catch (e) { return; } if (AQ._cal) AQ._cal.pend.push(q); return; }
    try { gl.endQuery(ses.tq.TIME_ELAPSED_EXT); } catch (e) { return; }
    // (a program made while this frame was drawn: the time is the driver's, not the frame's)
    const clean = (G.renderer.info.programs || []).length === ses.framePn;
    ses.pending.push([q, clean]);
  };
  // the timer results come some frames later; a disjoint (the GPU's clock upset) throws away what is waiting
  function collect() {
    if (!ses.tq || !ses.pending.length) return;
    const gl = ses.gl;
    let dis = false; try { dis = gl.getParameter(ses.tq.GPU_DISJOINT_EXT); } catch (e) { /* none */ }
    for (let i = 0; i < ses.pending.length; i++) {
      const [q, clean] = ses.pending[i];
      let ready = false; try { ready = gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); } catch (e) { ready = true; }
      if (!ready && !dis) continue;
      if (ready && !dis && clean) { try { ses.samples.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 * AQ.debug.k); } catch (e) { /* lost */ } }
      try { gl.deleteQuery(q); } catch (e) { /* gone */ }
      ses.pending.splice(i--, 1);
    }
    // (a driver that never answers: the frames' own times from here on)
    if (ses.pending.length > 90) { for (const [q] of ses.pending) { try { gl.deleteQuery(q); } catch (e) { /* gone */ } } ses.pending = []; ses.useRaf = true; ses.samples = []; }
  }
  function decide(a) {
    const C = AQ.CFG, n = ses.samples.length;
    const v = AQ.pick(ses.samples);
    const far = n >= C.earlyN && v > C.budget * C.early;
    if (n < C.frames && !far) return;
    const by = ses.tq && !ses.useRaf ? 'gpu' : 'frame', cur = S().quality;
    if (a.st === 'wait') {
      const q = AQ.choose(v, cur, C.lean);
      a.ms = Math.round(v * 10) / 10; a.by = by; a.n = n;
      if (STEPS.indexOf(q) <= STEPS.indexOf(cur)) { a.q = cur; done('kept'); return; }
      a.from = cur; a.q = q; a.st = 'apply'; G.save.write(); ses.reset();
      return;
    }
    // the one look again: only up, and only with room
    const up = AQ.choose(v, cur, C.raise);
    a.ms2 = Math.round(v * 10) / 10; a.n2 = n;
    if (STEPS.indexOf(up) < STEPS.indexOf(cur)) { a.from = cur; a.q = up; a.st = 'apply2'; G.save.write(); ses.reset(); return; }
    done('stay');
  }

  // what it stands at, for the shot tool and the tests
  AQ.state = () => JSON.stringify({ mark: mark(), quality: S().quality, n: ses.samples.length, v: ses.samples.length ? Math.round(AQ.pick(ses.samples) * 100) / 100 : null, tq: !!ses.tq, raf: ses.useRaf, playS: Math.round(ses.playS), name: AQ.gpuName(ses.gl) });
  // start again as a first visit (tests / shots only): the step back on high, the name read again (AQ.debug.name if set)
  AQ.restart = function () { S().quality = 'high'; S().autoQ = { st: 'wait' }; ses.reset(); ses.playS = 0; ses.toast = null; ses.useRaf = false; try { G.game.applyQuality(); } catch (e) { /* not booted */ } AQ.judgeName(); return AQ.state(); };
  // the GPU time of the current step over n frames of play, ms at the given share (calibration: rep_autoq.md). Taken by the same hooks
  // around the drawing as the choice (pre / post), on every frame it is called through, settled or not.
  AQ.measure = function (n, pct) {
    if (!ses.tq) return Promise.resolve('no timer query');
    return new Promise((res) => { AQ._cal = { n, pct, got: [], pend: [], res }; });
  };
  function calPre() {
    const c = AQ._cal, gl = ses.gl;
    for (let i = 0; i < c.pend.length; i++) { if (gl.getQueryParameter(c.pend[i], gl.QUERY_RESULT_AVAILABLE)) { c.got.push(gl.getQueryParameter(c.pend[i], gl.QUERY_RESULT) / 1e6); gl.deleteQuery(c.pend[i]); c.pend.splice(i--, 1); } }
    if (c.got.length >= c.n) { AQ._cal = null; for (const q of c.pend) gl.deleteQuery(q); c.res(JSON.stringify({ q: S().quality, pick: +AQ.pick(c.got, c.pct).toFixed(2), med: +AQ.pick(c.got, 0.5).toFixed(2), min: +Math.min(...c.got).toFixed(2), max: +Math.max(...c.got).toFixed(2) })); return; }
    if (!ses.q) { ses.q = gl.createQuery(); gl.beginQuery(ses.tq.TIME_ELAPSED_EXT, ses.q); ses.calQ = true; }
  }
})();
