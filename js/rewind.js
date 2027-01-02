'use strict';
// 巻き戻し (abilities.js castSkill, case 'rewind'): the way back, played out. Pressed, nothing is put back at once: for RW.DUR s the body is
// carried back along the way it walked (player.js history, as the bodyWay holds it now: a shut door, a wall, the area's bounds stop it),
// eased in and out, the eye with it. Through that time the player takes no harm (combat.js damagePlayer), is lost to the foes (smokeT, as
// smoke hides: enemies.js target), and does nothing but look round (player.js holds the keys, I.hold). At its end everything is settled
// at once, each as it was at t0 (the moment pressed, less 3 s - 5 s with 長い巻き戻し) and never less than it is now:
//   - where you stood (the end of the way), the HP (player.js hpLog), the shield (P.os and its timed parts, with the time each had left),
//     the magazine of every gun you carry (a gun with no record from then: as far back as its record goes, none: as it is)
//   - the statuses that took hold on you since t0 are gone; those from before are left with the time they have, their stacks no more than
//     they were then
//   - then what the skill gives you on its own: the level's heal, 巻き戻しの癒し, 時の殻 / 時の加速 (skillaug.js skOnCast, held back to
//     here), 巻き戻る傷 and 二度目の機会 (abilities.js A.augD)
// What is seen and heard: the world's colour drains cold (Post.set.sat) under a cold frame whose edges stream inward, the clock's marks
// (as ui.js timeFx draws them) turning backwards; where you leave, a pale shade of you stays a moment and fades, one after another down
// the way (VX.rewindGhost, seen on the others' screens too); a rising, drawn-in sound, and at the end a stop with a snap of light.
// A screen opened (the game paused), a new area, a run ended, a body moved by something else: it ends at once (RW.finish).
(function () {
  const RW = (G.Rewind = { DUR: 0.8, KEEP: 6, stat: { start: 0, end: 0, cut: 0 } });
  const V = G.U.V, U = G.U;
  const ease = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * k * (k * (k * 6 - 15) + 10)); // (smootherstep: slow out, slow in)

  // ================================================================ what is kept, frame by frame
  // the statuses a player can have on them: whether one is on now
  const KINDS = {
    burn: (p) => p.st.burn > 0, poison: (p) => p.st.poison > 0, slow: (p) => p.st.slow > 0, shock: (p) => p.st.shock > 0, shellSlow: (p) => p.st.shellSlow > 0,
    brittle: (p) => p.elBrittle > 0, frozen: (p) => p.elFrozen > 0, aura: (p) => !!(p.au && p.au.t > G.game.time),
  };
  // their stacks / levels (as numbers that only change when a stack is laid on or the status ends)
  const LVK = ['burnLv', 'burnMul', 'poisonStacks', 'slowLv', 'shockLv'];
  const guns = (p) => (G.Dual ? G.Dual.all(p) : p.weapons) || []; // (js/dual.js: the twin of an only gun too)
  const keep = (L, t) => { while (L.length > 1 && L[1].t <= t - RW.KEEP) L.shift(); };
  // (the history begun anew - a new area, up again after a fall, a new run: player.js - also ends a way back under way, where it is)
  RW.clear = function (p) { p._magLog = new Map(); p._osLog = []; p._lvLog = []; p._stOn = {}; if (R && p === G.player && p.rewinding) RW.finish(true); };
  // player.js update, every frame alive (after its own HP log): t the game's time
  RW.record = function (p, t) {
    if (!p._magLog) RW.clear(p);
    // magazines: each gun by itself (a gun put down and picked up again is the same gun)
    for (const w of guns(p)) {
      if (!w || typeof w.mag !== 'number') continue;
      let L = p._magLog.get(w); if (!L) p._magLog.set(w, (L = []));
      if (!L.length || L[L.length - 1].mag !== w.mag) L.push({ t, mag: w.mag });
      keep(L, t);
    }
    if (p._magLog.size > guns(p).length) for (const [w, L] of p._magLog) if (!guns(p).includes(w) && L[L.length - 1].t < t - RW.KEEP) p._magLog.delete(w);
    // the shield: its amount, and the timed parts of it with the time each had left then
    { const L = p._osLog, ts = p.tShields || [], os = p.os || 0, last = L[L.length - 1];
      let sum = 0; for (const s of ts) sum += s.left;
      if (!last || last.os !== os || last.n !== ts.length || Math.abs(last.sum - sum) > 1e-6) L.push({ t, os, n: ts.length, sum, ts: ts.map((s) => ({ left: s.left, t: s.t })) });
      keep(L, t); }
    // statuses: when each took hold (gone, forgotten), and the stacks whenever they change
    { const on = p._stOn;
      for (const k in KINDS) { if (KINDS[k](p)) { if (on[k] == null) on[k] = t; } else if (on[k] != null) delete on[k]; }
      if (p.au && on.aura != null && on.auraEl !== p.au.el) { on.aura = t; on.auraEl = p.au.el; } else if (p.au) on.auraEl = p.au.el;
      const L = p._lvLog, last = L[L.length - 1];
      if (!last || LVK.some((k) => (p.st[k] || 0) !== last[k])) { const e = { t }; for (const k of LVK) e[k] = p.st[k] || 0; L.push(e); }
      keep(L, t); }
  };
  const at = (L, t0) => { if (!L || !L.length) return null; let h = L[0]; for (const e of L) { if (e.t <= t0) h = e; else break; } return h; };
  // what the player had at game time t0 (by the record: the oldest kept where it does not go back that far)
  RW.past = function (p, t0) {
    const out = { hp: p.hpAt ? p.hpAt(t0) : null, mags: new Map(), os: 0, ts: [], lv: null };
    for (const w of guns(p)) { const e = at(p._magLog && p._magLog.get(w), t0); if (e) out.mags.set(w, e.mag); }
    const o = at(p._osLog, t0);
    if (o) { out.os = o.os; out.ts = o.ts.map((s) => ({ left: s.left, t: s.t - Math.max(0, t0 - o.t) })).filter((s) => s.t > 0.01 && s.left > 0.01); }
    out.lv = at(p._lvLog, t0);
    return out;
  };

  // ================================================================ the way back
  let R = null;
  RW.active = () => !!R;
  RW.state = () => R;
  // o: { sk, m, t0, way: the points from where you stand back to where it ends, from }; the past is read now, as it was at t0
  RW.start = function (o) {
    const p = G.player, GM = G.game;
    if (R) RW.finish(true);
    const way = o.way.map((q) => q.clone()), lens = [0];
    for (let i = 1; i < way.length; i++) lens.push(lens[i - 1] + way[i].distanceTo(way[i - 1]));
    R = { t: 0, dur: RW.DUR, t0: o.t0, at0: GM.time, sk: o.sk, m: o.m || {}, way, lens, len: lens[lens.length - 1], from: o.from.clone(), last: p.pos.clone(),
      area: GM.area, world: G.world, run: GM.run, past: RW.past(p, o.t0), after: [], ghostT: 0, ghostN: 0, sat0: G.Post && G.Post.set ? G.Post.set.sat : 1 };
    p.rewinding = R; p.vel.set(0, 0, 0); p.smokeT = Math.max(p.smokeT || 0, 0.12);
    RW.stat.start++;
    look(true);
    G.sfx.rewind && G.sfx.rewind('run', p.pos.clone());
    return R;
  };
  // what is given at the end, held back from the moment it was pressed (skillaug.js skOnCast: 時の殻, 時の加速): true when it is held
  RW.later = function (fn) { if (!R || R.done) return false; R.after.push(fn); return true; };
  // the point s metres along the way
  const along = (s, out) => {
    const W = R.way, Ls = R.lens; if (W.length < 2 || R.len <= 1e-6) return out.copy(W[W.length - 1]);
    let i = 1; while (i < W.length - 1 && Ls[i] < s) i++;
    const a = Ls[i - 1], b = Ls[i], k = b > a ? (s - a) / (b - a) : 1;
    return out.lerpVectors(W[i - 1], W[i], Math.max(0, Math.min(1, k)));
  };
  const _q = V();
  // player.js update, in place of the body's own movement, while the way back is under way
  RW.step = function (p, dt) {
    if (!R) { p.rewinding = null; return; }
    const GM = G.game;
    if (p.dead || GM.run !== R.run) return RW.finish(true, true);
    // (a new area, the history begun anew, or the body put somewhere else by something else - a lift, a guardian's coming: no way back to walk)
    if (G.world !== R.world || GM.area !== R.area || p._histCut || p.pos.distanceTo(R.last) > 1.5) return RW.finish(true);
    R.t += dt;
    const k = Math.min(1, R.t / R.dur), s = ease(k) * R.len;
    // a shade of you left where you were, every few hundredths of a second (fewer on a short way)
    R.ghostT -= dt;
    if (R.ghostT <= 0 && k < 0.97 && R.len > 0.4) { R.ghostT = 0.075; ghost(p); }
    along(s, _q); p.pos.copy(_q); p.vel.set(0, 0, 0); R.last.copy(p.pos);
    p.smokeT = Math.max(p.smokeT || 0, 0.12);
    look(false, k);
    if (k >= 1) RW.finish(false);
  };
  const withSk = (fn) => (G.abilities && G.abilities.withSk ? G.abilities.withSk('rewind', fn) : fn);
  const ghost = (p) => withSk(() => { if (G.vfx.rewindGhost) G.vfx.rewindGhost(p.pos.clone(), p.yaw, 0.55, R.ghostN++); })();
  // the end: cut (a screen opened, a new area, the body moved: what was to be given is given, but you stay where you are); gone (the
  // run over, the player down: nothing is given)
  RW.finish = function (cut, gone) {
    const r = R; if (!r || r.done) return;
    r.done = true; R = null;
    const p = G.player, C = G.combat, A = G.abilities, GM = G.game;
    if (p.rewinding === r) p.rewinding = null;
    look(null);
    if (cut) RW.stat.cut++;
    if (gone || p.dead || GM.run !== r.run) return;
    RW.stat.end++;
    withSk(() => settle(p, r, cut, C, A))();
  };
  function settle(p, r, cut, C, A) {
    const m = r.m, P = r.past;
    if (!cut) { p.pos.copy(r.way[r.way.length - 1]); p.vel.set(0, 0, 0); }
    // the HP (never less than now, never past the max HP of now)
    if (P.hp != null) p.hp = Math.min(p.stats.maxHp, Math.max(p.hp, P.hp));
    // the shield: as it was, with the time its timed parts had left then, where that is more than now (the cap as it always is)
    if (P.os > (p.os || 0) + 1e-6) {
      const cap = C.osMax ? C.osMax() : Infinity, os = Math.min(P.os, cap);
      let left = os; p.tShields = [];
      for (const s of P.ts) { const l = Math.min(s.left, left); if (l > 0.01) { p.tShields.push({ left: l, t: s.t }); left -= l; } }
      p.os = os;
    }
    // the magazines
    for (const w of guns(p)) {
      if (!w || typeof w.mag !== 'number' || !P.mags.has(w)) continue;
      const was = P.mags.get(w), full = G.weapons.stats ? G.weapons.stats(w).mag : was;
      if (was > w.mag) { w.mag = Math.min(was, full); if (w.reloading && w.mag >= full) { w.reloading = false; w.reloadT = 0; } }
    }
    // the statuses that took hold since t0 are gone; the stacks of those left, no more than they were then
    const on = p._stOn || {}, st = p.st;
    const off = (k) => {
      if (k === 'burn') { st.burn = 0; st.burnLv = 0; st.burnMul = 1; } else if (k === 'poison') { st.poison = 0; st.poisonStacks = 0; }
      else if (k === 'slow') { st.slow = 0; st.slowLv = 0; } else if (k === 'shock') { st.shock = 0; st.shockLv = 0; } else if (k === 'shellSlow') st.shellSlow = 0;
      else if (k === 'brittle') p.elBrittle = 0; else if (k === 'frozen') { if (G.Elem && G.Elem.thawPlayer) G.Elem.thawPlayer(true); p.elFrozen = 0; } else if (k === 'aura') p.au = null;
    };
    for (const k in KINDS) {
      if (!KINDS[k](p)) continue;
      if (on[k] == null || on[k] > r.t0 + 1e-9) off(k);
      else if (P.lv) { for (const q of { burn: ['burnLv', 'burnMul'], poison: ['poisonStacks'], slow: ['slowLv'], shock: ['shockLv'] }[k] || []) if ((st[q] || 0) > (P.lv[q] || 0) && (P.lv[q] || 0) > 0) st[q] = P.lv[q]; }
    }
    if (p.recalc) p.recalc();
    // what the skill gives, from now: the level's heal, 巻き戻しの癒し, what was held back, 巻き戻る傷 / 二度目の機会
    if (r.sk) { const hl = 0.006 * A.totalLv(r.sk); if (hl > 0) C.heal(p.stats.maxHp * hl); } // each level: +0.6% max HP healed on the way back
    if (m.x_heal) C.heal(p.stats.maxHp * 0.06);
    for (const fn of r.after) { try { fn(); } catch (e) { console.error(e); } }
    if (A.augD && r.sk) A.augD.rewind(r.sk, m, r.from.clone(), r.t0, 'end');
    // the snap at the end
    G.vfx.nova(p.pos.clone(), 3, 0.25, { style: 'time' }); G.ui.tint('rewind', 0.5); p.fovKick = 12;
    if (G.sfx.rewind) G.sfx.rewind('end', p.pos.clone());
    if (G.weapons) G.weapons.dirty = true;
  }

  // ================================================================ the look of it
  const CLK = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 24a16 16 0 1 1 5 11.5"/><path d="M7 15v9h9"/><path d="M24 15v9l6 4"/></svg>';
  const CSS = `
#rwfx { position: absolute; inset: 0; pointer-events: none; z-index: 2; opacity: 0; overflow: hidden; }
#rwfx .rw-cold { position: absolute; inset: 0; background: radial-gradient(ellipse at center, rgba(120,160,230,0.05) 30%, rgba(70,110,200,0.22) 70%, rgba(20,40,110,0.62) 100%); }
#rwfx .rw-edge { position: absolute; inset: 0; box-shadow: inset 0 0 18vmin rgba(150,190,255,0.45); }
#rwfx canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
#rwfx .rw-clk { position: absolute; color: rgb(205,222,255); opacity: 0; animation: rwClk .8s ease-in-out forwards; }
#rwfx .rw-clk svg { width: 100%; height: 100%; display: block; animation: rwSpin .8s linear forwards; }
@keyframes rwClk { 0% { opacity: 0; transform: scale(1.25); } 30% { opacity: .55; } 100% { opacity: 0; transform: scale(.7); } }
@keyframes rwSpin { from { transform: rotate(0deg); } to { transform: rotate(-300deg); } }
.rw-snap { position: absolute; left: 50%; top: 50%; width: 120vmax; height: 120vmax; margin: -60vmax 0 0 -60vmax; border-radius: 50%; pointer-events: none; z-index: 2;
  box-shadow: inset 0 0 0 1.2vmin rgba(200,225,255,0.55), 0 0 6vmin rgba(150,190,255,0.5); animation: rwSnap .32s cubic-bezier(.5,0,.9,.4) forwards; }
.rw-flash { position: absolute; inset: 0; pointer-events: none; z-index: 2; background: radial-gradient(circle at center, rgba(225,238,255,0.5), rgba(160,195,255,0) 55%); animation: rwFlash .35s ease-out forwards; }
@keyframes rwSnap { from { transform: scale(1); opacity: .2; } 70% { opacity: .9; } to { transform: scale(.02); opacity: 0; } }
@keyframes rwFlash { from { opacity: 0; } 25% { opacity: 1; } to { opacity: 0; } }`;
  let el = null, cv = null, cx = null, streaks = [], clkT = 0;
  function overlay() {
    if (el && el.isConnected) return el;
    if (!document.getElementById('rwfx-css')) { const s = document.createElement('style'); s.id = 'rwfx-css'; s.textContent = CSS; document.head.appendChild(s); }
    el = document.createElement('div'); el.id = 'rwfx';
    el.innerHTML = '<div class="rw-cold"></div><canvas></canvas><div class="rw-edge"></div>';
    (G.ui.el && G.ui.el.hud || document.body).appendChild(el);
    cv = el.querySelector('canvas'); cx = cv.getContext('2d');
    return el;
  }
  // the streaks at the frame's edges: each runs in from the rim towards the middle (drawn back), fading before it gets far
  function drawStreaks(k, dt) {
    const w = Math.max(2, window.innerWidth >> 1), h = Math.max(2, window.innerHeight >> 1);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.clearRect(0, 0, w, h);
    const c0 = w / 2, c1 = h / 2, R1 = Math.hypot(c0, c1);
    while (streaks.length < 70) streaks.push({ a: Math.random() * Math.PI * 2, r: 1 + Math.random() * 0.2, v: 0.9 + Math.random() * 1.1, l: 0.06 + Math.random() * 0.14, w: 0.5 + Math.random() * 1.6 });
    const sp = 0.6 + 1.8 * Math.sin(Math.PI * k);
    for (const s of streaks) {
      s.r -= s.v * sp * dt;
      if (s.r < 0.55) { s.a = Math.random() * Math.PI * 2; s.r = 1.02 + Math.random() * 0.1; }
      const fade = Math.max(0, Math.min(1, (s.r - 0.55) / 0.25)) * Math.min(1, (1.08 - s.r) / 0.1);
      const x0 = c0 + Math.cos(s.a) * R1 * s.r, y0 = c1 + Math.sin(s.a) * R1 * s.r, x1 = c0 + Math.cos(s.a) * R1 * (s.r + s.l), y1 = c1 + Math.sin(s.a) * R1 * (s.r + s.l);
      cx.strokeStyle = `rgba(200,222,255,${(0.35 * fade).toFixed(3)})`; cx.lineWidth = s.w;
      cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x1, y1); cx.stroke();
    }
  }
  let lastT = 0;
  // begin (true), k along the way (false), or over (null)
  function look(begin, k) {
    const Po = G.Post;
    if (begin === null) {
      if (Po && Po.set && R0) Po.set.sat = R0.sat0;
      R0 = null;
      if (el) { el.style.opacity = '0'; el.querySelectorAll('.rw-clk').forEach((c) => c.remove()); }
      const hud = (G.ui.el && G.ui.el.hud) || document.body;
      for (const cls of ['rw-snap', 'rw-flash']) { const b = document.createElement('div'); b.className = cls; hud.appendChild(b); setTimeout(() => b.remove(), 420); }
      return;
    }
    if (begin) { R0 = R; overlay(); streaks = []; clkT = 0; lastT = performance.now(); el.style.opacity = '0'; return; }
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const a = Math.min(1, Math.sin(Math.PI * Math.min(1, k * 1.15)) * 1.4 + (k < 0.5 ? k * 0.6 : 0));
    el.style.opacity = a.toFixed(3);
    if (Po && Po.set && R0) Po.set.sat = R0.sat0 * (1 - 0.72 * a);
    drawStreaks(k, dt);
    clkT -= dt;
    if (clkT <= 0 && k < 0.8) {
      clkT = 0.11;
      const c = document.createElement('div'), sz = 30 + Math.random() * 34, edge = Math.random() < 0.5;
      const x = edge ? (Math.random() < 0.5 ? 3 + Math.random() * 14 : 83 + Math.random() * 14) : 8 + Math.random() * 84, y = edge ? 8 + Math.random() * 84 : (Math.random() < 0.5 ? 4 + Math.random() * 14 : 80 + Math.random() * 14);
      c.className = 'rw-clk'; c.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${sz.toFixed(0)}px;height:${sz.toFixed(0)}px`;
      c.innerHTML = CLK; el.appendChild(c); setTimeout(() => c.remove(), 900);
    }
  }
  let R0 = null;
  // the eye's width while it goes back: drawn in a little, then let go (player.js FOV)
  RW.fovExtra = () => (R ? -7 * Math.sin(Math.PI * Math.min(1, R.t / R.dur)) : 0);

  // ================================================================ the shades of you left down the way (vfx: seen on every screen)
  // One figure (avatar.js), its shape shared by a few copies drawn in a pale light only at their rims and in bands drifting up, as a
  // picture caught on a tape wound back. Made behind the loading screen (VX.warmShow) and used again: never made in play
  const GH_N = 14, ghosts = [];
  let ghMat = null, ghSrc = null;
  const GH_VS = `varying vec3 vN; varying vec3 vV; varying float vY; varying float vD;
    void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); vD = -mv.z; vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * mv; }`;
  const GH_FS = `uniform float uA; uniform float uT; uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vY; varying float vD;
    void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
      float band = 0.5 + 0.5 * sin(vY * 34.0 - uT * 19.0), fine = 0.5 + 0.5 * sin(vY * 140.0 + uT * 7.0);
      // (one standing about the eye - your own, just left - is not drawn over the view: it shows from a step or two away)
      float a = uA * (0.08 + 0.8 * rim) * (0.6 + 0.3 * band + 0.1 * fine) * smoothstep(1.1, 2.4, vD);
      gl_FragColor = vec4(uC * (0.55 + 0.9 * rim), a);
    }`;
  function ghostSet() {
    if (ghosts.length) return true;
    if (!G.avatar || !G.avatar.buildFigure || !G.scene) return false;
    ghMat = new THREE.ShaderMaterial({ vertexShader: GH_VS, fragmentShader: GH_FS, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(0xa8c8ff) } }, transparent: true, depthWrite: true, blending: THREE.AdditiveBlending }); // (writing its depth: a figure's own parts behind its front are not drawn through it)
    const F = G.avatar.buildFigure(), J = F.J;
    // (stood as one caught mid-step, the arms a little out from the body)
    if (J.arms) { J.arms[0].sh.rotation.set(0.25, 0, -0.12); J.arms[1].sh.rotation.set(-0.3, 0, 0.12); J.arms[0].el.rotation.x = -0.35; J.arms[1].el.rotation.x = -0.5; }
    if (J.legs) { J.legs[0].hip.rotation.x = -0.32; J.legs[1].hip.rotation.x = 0.28; J.legs[0].kn.rotation.x = 0.25; J.legs[1].kn.rotation.x = 0.42; }
    if (J.hood) J.hood.visible = true;
    ghSrc = F.root;
    for (let i = 0; i < GH_N; i++) {
      const g = ghSrc.clone(), mat = ghMat.clone();
      mat.uniforms.uC.value = new THREE.Color(i % 3 === 0 ? 0xc0d6ff : 0x9cbcff);
      g.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; o.renderOrder = 4; } else if (o.isSprite) o.visible = false; });
      g.visible = false; g.userData.pool = true; G.scene.add(g); // (pool: game.js scene.updateMatrixWorld)
      ghosts.push({ g, mat, t: 0, life: 1, on: false, n: 0 });
    }
    return true;
  }
  RW.ghostCount = () => ghosts.filter((x) => x.on).length;
  const VX = G.vfx;
  // a shade at pos, facing yaw, fading over life s; n: its place in the line (the later ones a little fainter)
  VX.rewindGhost = function (pos, yaw, life, n) {
    if (!ghostSet()) return null;
    let h = ghosts.find((x) => !x.on); if (!h) { h = ghosts.reduce((a, b) => (a.t > b.t ? a : b)); }
    const g = h.g; if (g.parent !== G.scene) G.scene.add(g);
    g.position.copy(pos); g.rotation.set(0, yaw || 0, 0); g.visible = true;
    h.t = 0; h.life = life || 0.55; h.on = true; h.n = n || 0; h.a0 = Math.max(0.45, 1 - (n || 0) * 0.035); h.ph = Math.random() * 10;
    h.mat.uniforms.uA.value = 0;
    return g;
  };
  const vu = VX.update;
  VX.update = function (dt) {
    const r = vu.apply(VX, arguments);
    for (const h of ghosts) {
      if (!h.on) continue;
      h.t += dt || 0; const k = h.t / h.life;
      if (k >= 1) { h.on = false; h.g.visible = false; continue; }
      h.mat.uniforms.uA.value = h.a0 * Math.min(1, h.t / 0.06) * Math.pow(1 - k, 1.4);
      h.mat.uniforms.uT.value = h.ph + h.t;
      h.g.position.y += (dt || 0) * 0.25; // (lifting a little as it goes, like a breath on cold glass)
    }
    return r;
  };
  const vc = VX.clear;
  VX.clear = function () { const r = vc.apply(VX, arguments); for (const h of ghosts) { h.on = false; h.g.visible = false; } return r; };
  const vw = VX.warmShow;
  VX.warmShow = function () {
    const back = vw ? vw.apply(VX, arguments) : () => {};
    const shown = [];
    try { if (ghostSet()) { const h = ghosts[0]; h.g.position.set(0, -500, 0); h.g.visible = true; h.mat.uniforms.uA.value = 0.01; shown.push(h); } } catch (e) { /* made at the first use */ }
    return () => { back(); for (const h of shown) if (!h.on) h.g.visible = false; };
  };
})();
