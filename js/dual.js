'use strict';
// 両手撃ち (突撃兵): a gun in each hand, each with everything of its own.
//   the right hand's: the gun in hand as ever (P.weapon, W.cool, W.anim ...), fired by the button that aims. The left hand's: the next of the guns
//   carried in the order of their keys, fired by the trigger (each button the gun on its own side; on a phone the other way round: D.sided); with one gun carried, its twin (D.twin): one more of the same, of
//   which only the magazine and what its fire does to it are its own. It is never among P.weapons: not sold, not dropped, not saved.
//   weapons.js runs a gun a frame (W.gunTick) with whatever W and P hold for the hand; D.asLeft puts the left hand's own in their place for
//   as long as it has its turn (P.handGun is the gun P.weapon gives then), so that traits, boons, recoil, rounds and wear go by the gun that fired.
//   D.DMG, D.SPR: what two guns cost each of them. One gun in both hands (D.flip: its own key again) is the gun as in anyone's hands.
//   G.DualView (dualview.js) draws it: muzzle(side), model(side), eject(side, s), frame(dt); without it the shots come from where they would.
// D.st(): { on, k: 0..1 (the change of hold), R / L: { shotT, n, rel: 0..1 or -1, relT, mag, max, anim }, free: s left }, P.dual the same (null: not now)
(function () {
  const W = G.weapons, I = G.input, U = G.U, C = G.combat, CL = G.Classes, D = (G.Dual = {});
  const P = () => G.player, now = () => (G.game ? G.game.time : 0);
  D.DMG = 1; D.SPR = 1.35;
  D.FREE = 4;                                // 撃ち放題, s
  const FLIP = 0.28;                         // s from one hold to the other

  // ---------------- which hands hold what ----------------
  D.can = (p) => { p = p || P(); return !!p && p.cls === 'assault' && !!p.weapons; };
  D.one = () => !!(P()._cs && P()._cs.one);  // (the one gun held in both hands, by choice)
  // whether the guns are at two hands' numbers (W.stats): by the hold chosen, not by what the hands do this moment - the screens show them so
  D.cuts = () => D.can() && !D.one();
  D.on = function () {
    const p = P(); if (!D.can(p) || D.one() || p.meleeMode || p.dead || p.duelLock || !p.weapons[p.wIdx]) return false;
    return !W.standGun() && !W.standIn() && !W.rapidLeft();
  };
  // (what the twin has of the gun it is the twin of, there and then)
  const SAME = ['id', 'def', 'atts', 'ver', 'dur', 'kills', 'soul', 'soulArea', 'el', 'kit', 'glg', 'farSight'], twins = new WeakMap();
  D.twin = function (w) {
    let t = twins.get(w); if (t) return t;
    t = { twinOf: w, mag: 0, reloading: false, reloadT: 0, bloom: 0, magAcc: 0, ramp: 0, burstQ: 0, charge: 0, spin: 0 };
    for (const x of SAME) Object.defineProperty(t, x, { get: () => w[x], set: (v) => { w[x] = v; }, enumerable: false });
    twins.set(w, t); t.mag = W.stats(t).mag; return t;
  };
  const leftOf = function (p) {
    const r = p.weapons[p.wIdx]; if (!r) return null;
    let n = 0, o = null; for (const w of p.weapons) if (w) { n++; if (w !== r) o = w; }
    if (n < 2) return D.twin(r); if (n === 2) return o;
    const L = W.gunsInOrder(); return L[(L.indexOf(r) + 1) % L.length] || o;
  };
  D.left = () => (D.can() ? leftOf(P()) : null);
  D.right = () => P().weapons[P().wIdx] || null;
  D.isLeft = (w) => !!w && D.on() && w === leftOf(P());
  // every gun there is to run: those carried, and the twin
  D.all = function (p) {
    p = p || P(); const L = p.weapons || []; if (p !== P() || !D.can(p) || D.one()) return L;
    const l = leftOf(p); return l && l.twinOf ? L.concat(l) : L;
  };

  // the guns in the hands now (what is given "to the gun in hand" is given to both)
  D.hands = function (p) { p = p || P(); const r = p.weapons && p.weapons[p.wIdx]; return !r ? [] : p === P() && D.on() ? [r, leftOf(p)] : [r]; };

  // (in which hand a gun is, in a list of what one has: '' where that says nothing)
  D.tag = (w) => (!w || !D.cuts() ? '' : w === D.right() ? '右手' : w === D.left() ? '左手' : '');

  // ---------------- the left hand's turn ----------------
  const AUTO = 0.15, FAR = 0.06;             // (see D.run: two guns of one rate fire in turn, not as one)
  const OWN = ['cool', 'trigBuf', 'flameLoop', 'spinLoop', 'burstHits'], KICK = ['kick', 'kv', 'kw', 'kickR', 'flash', 'flashS', 'spinA', 'light', 'tw'];
  const fresh = () => ({ shotT: -9, n: 0, rel: -1, relT: 0, mag: 0, max: 0 });
  const H = { R: fresh(), L: fresh() }, LW = { cool: 0, trigBuf: 0, flameLoop: null, spinLoop: null, burstHits: 0 };
  H.R.anim = W.anim; H.L.anim = { kick: 0, kv: 0, kw: 30, kickR: 0, flash: 0, flashS: 1, spinA: 0, light: 0, tw: 0 };
  let side = 'R', lastR = null, lastL = null, q = false, go = false, k = 0;
  D.side = () => side;
  const swap = (a, b, ks) => { for (const x of ks) { const v = a[x]; a[x] = b[x]; b[x] = v; } };
  // what its shots ask of the model when nobody draws it (weapons.js: a silencer, a flash hider)
  const plain = new WeakMap(), stub = function (w) {
    let m = plain.get(w); if (m && m.ver === w.ver) return m.M;
    const a = w.atts.muzzle && G.ATT_BY_ID[w.atts.muzzle], v = a && a.visual, M = { suppressed: v === 'supp' || v === 'supp2', flashHider: v === 'flash', bare: true };
    plain.set(w, { ver: w.ver, M }); return M;
  };
  // (the button pressed for something else - a low throw, a skill put away, the sights of one gun - fires nothing until it is let go. Pressed with
  // the melee weapon in hand it is as the trigger is: held, the gun taken up fires. seen: what it was pressed for this frame, 1 the gun, 2 another thing)
  let spent = false, seen = 0;
  const wanted = () => G.GrenHold.active() || G.ItemAnim.busy() || !!(G.abilities.flareHeld && G.abilities.flareHeld());
  // the mouse's left button is the left gun's, its right one the right gun's. Inside D.run they stand as weapons.js reads them: 0 the right gun's,
  // 2 the left one's (a phone's buttons do as they are: the big one is the gun in hand's)
  D.sided = () => !window.G_MOBILE;
  D.buf = (sd, v) => { const o = sd === 'L' ? LW : W; o.trigBuf = Math.max(o.trigBuf || 0, v); };
  let turned = false;
  D.asLeft = function (f) {
    const p = P(), w = D.left(); if (side === 'L' || !w) return f();
    const V = G.DualView, m = W.useModel((V && V.model && V.model('L')) || stub(w)), m0 = I.mouse[0], p0 = I.mpressed[0], h0 = p.handGun;
    side = 'L'; p.handGun = w; swap(W, LW, OWN); swap(W.anim, H.L.anim, KICK); D.firing = 'L'; const b = (spent && !turned) || !!(V && V.leftBusy && V.leftBusy()); I.mouse[0] = !!I.mouse[2] && !b; I.mpressed[0] = !!I.mpressed[2] && !b;
    try { return f(); } finally { D.firing = null; I.mouse[0] = m0; I.mpressed[0] = p0; swap(W.anim, H.L.anim, KICK); swap(W, LW, OWN); p.handGun = h0; side = 'R'; W.useModel(m); }
  };
  const quiet = () => { for (const x of ['flameLoop', 'spinLoop']) if (LW[x]) { LW[x].stop(); LW[x] = null; } };
  D.loops = () => !!(LW.flameLoop || LW.spinLoop);
  const sl0 = W.stopLoops; W.stopLoops = function () { sl0(); quiet(); };
  const settle = (w) => { if (!w) return; W.interruptReload(w); w.charge = 0; w.spin = 0; w.burstQ = 0; w.ramp = 0; };
  // the guns have changed hands: what each has left to wait goes with it, out of the hands too (due: when each is ready again)
  let due = new WeakMap(), shots = new WeakMap();
  const firsts = new WeakMap();
  D.first = (w) => { let f = firsts.get(w); if (!f) firsts.set(w, (f = { k: 0, on: false })); return f; };   // (撃ち始め: combat.js C.firstRounds)
  const noteDue = (w, c) => { if (w) due.set(w, now() + Math.max(0, c || 0)); }, waitOf = (w, dt) => Math.max(0, (due.get(w) ?? -9) - now() + dt);
  function sync(dt) {
    const r = D.right(), l = D.left(); if (r === lastR && l === lastL) return l;
    if (lastR || lastL) W.cool = waitOf(r, dt); LW.cool = waitOf(l, dt);
    if (lastL && lastL !== r && lastL !== l) settle(lastL);
    LW.trigBuf = 0; W.trigBuf = 0; quiet(); q = false; lastR = r; lastL = l;
    for (const x of ['kick', 'kv', 'flash']) H.L.anim[x] = 0;
    return l;
  }

  // ---------------- a frame of both (weapons.js W.update) ----------------
  D.run = function (w, s, dt) {
    if (I.mpressed[2]) seen = wanted() ? 2 : 1; else if (W.anim.throwT > 0) seen = 2;
    if (!D.sided()) return both(w, s, dt);
    const m = I.mouse, d = I.mpressed, m0 = m[0], m2 = m[2], d0 = d[0], d2 = d[2];
    m[0] = !!m2 && !spent; d[0] = !!d2 && !spent; m[2] = m0; d[2] = d0; turned = true;
    try { both(w, s, dt); } finally { turned = false; m[0] = m0; m[2] = m2; d[0] = d0; d[2] = d2; }
  };
  function both(w, s, dt) {
    const l = sync(dt), sl = W.stats(l);
    if (I.hit('reload')) q = true;
    W.gunTick(w, s, dt, true);
    // both held, both of a like rate: the left one's first round falls half way between two of the right one's
    { const iv = 60 / s.rpm / W.fireK(w, s), t = now(), a = t - H.R.shotT; if (I.mouse[0] && I.mouse[2] && iv < AUTO && Math.abs(s.rpm / sl.rpm - 1) < 0.02 && !s.burst && !sl.burst && !sl.charge && !sl.spinup && a >= 0 && iv > dt && a < iv / 2 && t - H.L.shotT > Math.max(iv * 1.6, dt * 2.5) && LW.cool <= 0) LW.cool = Math.min(FAR, iv / 2 - a) + dt; }
    D.asLeft(() => {
      if (sl.noReload && l.mag < sl.mag) { l.regenAcc = (l.regenAcc || 0) + sl.mag * 0.35 * dt; while (l.regenAcc >= 1 && l.mag < sl.mag) { l.mag++; l.regenAcc -= 1; } }
      W.gunTick(l, sl, dt, true);
    });
    reloads(w, W.stats(w), l, W.stats(l)); noteDue(w, W.cool); noteDue(l, LW.cool);
  }
  // What the hands are at goes before a reload
  const taken = function () {
    const p = P(), A = G.abilities, an = W.anim;
    if (W.switchT > 0 || an.melee > 0 || an.throwT > 0 || p.mantle || p.pileState || G.ItemAnim.busy() || G.GrenHold.active() || A.wheelOpen() || G.game.search || p.handsBlocked()) return true;
    if (p.sprinting && !D.runFire() && !(q && p.has('m_sprintreload'))) return true;   // (ダッシュリロード: asked for by the key, both on the run)
    if (G.CastAnim && G.CastAnim.busy && G.CastAnim.busy()) return true;
    if ((G.Arena2 && G.Arena2.mending()) || (A.flareHeld && A.flareHeld())) return true;
    for (const h of Object.values(p.handsHooks || {})) if (h.active()) return true;
    return false;
  };
  // One at a time: the empty one by itself, the other firing on; by the key both, the one with less of its rounds first (one whose trigger
  // is held by then is let be)
  function reloads(w, s, l, sl) {
    if (w.reloading || l.reloading) return;
    const short = (x, sx) => !sx.noReload && x.mag < sx.mag && !W.reloadIdle(x, sx), a = short(w, s), b = short(l, sl);
    if (!a && !b) { q = false; return; }
    const ea = a && w.mag <= 0, eb = b && l.mag <= 0, key = I.hit('reload'); if (!ea && !eb && !q) return;
    if (key ? P().handsBlocked() : taken()) return;
    let left = eb && !ea;
    if (!ea && !eb) { left = b && (!a || l.mag / sl.mag < w.mag / s.mag); if (I.mouse[left ? 2 : 0] && !key) { q = false; return; } }
    go = true; try { if (left) D.asLeft(() => W.startReload(l, sl)); else W.startReload(w, s); } finally { go = false; }
  }
  D.waits = () => !go && D.on();   // (weapons.js W.startReload: here it is only begun by what stands above)
  // a run is held up by a reload as with any gun; firing on the run (全速射撃) it is not
  D.reloadHolds = () => { const r = D.right(), l = D.left(); return !!((r && r.reloading) || (l && l.reloading)) && !P().has('m_sprintreload') && !D.runFire(); };
  D.runFire = () => CL.has('assault_2b') && !P().meleeMode;

  // ---------------- 秘伝 ----------------
  // 撃ち放題: a kill, and for a while no round is spent (the same as of any effect that gives that: it stands in the row of those on you)
  D.onKill = function () {
    const p = P(); if (!CL.has('assault_2a') || p.dead) return;
    const t = p.temps.get('assault_free'); if (t) { t.t = t.max = D.FREE; return; }
    const pk = CL.PERK.assault_2a; C.temp('assault_free', D.FREE, { infAmmo: 1 }, pk.icon, pk.name);
    if (G.sfx.mech) G.sfx.mech('magIn', 0, 0.5);
  };
  D.free = () => { const t = P().temps && P().temps.get('assault_free'); return t ? Math.max(0, t.t) : 0; };

  // ---------------- one gun or two: the key of the gun in hand ----------------
  D.flip = function () {
    const p = P(); if (!D.can(p) || p.meleeMode || p.dead || !p.weapon || W.standGun() || W.standIn() || p.handsBlocked()) return false;
    const st = CL.state(), l = D.left(); p.beginHands('switch'); settle(l); settle(p.weapon);
    st.one = !st.one; q = false; spent = !!I.mouse[2]; W.trigBuf = LW.trigBuf = 0; W.switchMax = W.switchT = FLIP; W.adsT = 0; W.dirty = true;
    G.sfx.mech('switch'); G.ui.refreshWeapon(); return true;
  };

  // ---------------- what comes in from elsewhere ----------------
  // A round of the left gun that lands later: what it sets off goes to the gun it came from. Rounds given back by a blow go to the gun that
  // dealt it (one of neither's: the right one); by anything else (the time, an item, a place) to both
  let giving = false;
  const de0 = C.damageEnemy;
  C.damageEnemy = function (e, d, info) {
    const g = giving; giving = true;
    try {
      if (side === 'R' && info && info.weapon && info.weapon !== P().weapon && D.isLeft(info.weapon)) return D.asLeft(() => de0.apply(this, arguments));
      return de0.apply(this, arguments);
    } finally { giving = g; }
  };
  for (const n of ['refill', 'refillN', 'finishReload']) {
    const f = C[n]; C[n] = function () { const r = f.apply(this, arguments); if (side === 'R' && !giving && D.on()) D.asLeft(() => f.apply(this, arguments)); return r; };
  }
  // f(when the gun was last fired), once for each hand's gun, each time as the gun in hand: what it gives goes to that one alone
  D.each = function (f) { const g = giving, at = (w) => shots.get(w) ?? -9; giving = true; try { f(at(D.right())); D.asLeft(() => f(at(D.left()))); } finally { giving = g; } };
  for (const n of ['shoot', 'fireFlame']) { const f = W[n]; W[n] = function (w) { if (w && D.can()) shots.set(w, now()); if (D.on()) { const h = H[side]; h.shotT = now(); h.n++; } return f.apply(this, arguments); }; }

  // ---------------- for who draws it ----------------
  D.muzzle = function () {
    if (!P() || !D.on()) return null; const v = G.DualView; if (v && v.muzzle) { const m = v.muzzle(side); if (m) return m.clone(); }
    return side === 'L' ? G.camera.localToWorld(U.V(-0.15, -0.1, -0.9)) : null;
  };
  D.eject = function (s) {
    if (!D.on()) return false; const v = G.DualView; if (v && v.eject) { v.eject(side, s); return true; } return side === 'L';
  };
  // (how fast one goes with the two of them: as with the heavier)
  D.moveMul = (k) => (D.on() ? Math.min(k, W.stats(leftOf(P())).moveMul) : k);
  // the cone of each hand's gun now, degrees
  D.spread = (sd) => (sd === 'L' ? D.asLeft(() => W.currentSpread(W.stats(D.left()))) : W.currentSpread(W.stats(D.right())));
  D.drawn = function (dt) {
    // (the left gun's kick: the spring of weapons.js W.animate, which runs the right one's)
    const a = H.L.anim, kk = a.kw || 30, T = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(kk * T / 0.12)), h = T / n;
    for (let i = 0; i < n; i++) { a.kv += (-kk * kk * a.kick - 2 * 0.68 * kk * a.kv) * h; a.kick += a.kv * h; }
    if (a.kick < -0.25) { a.kick = -0.25; a.kv = Math.max(0, a.kv); } if (a.kick > 1.6) { a.kick = 1.6; a.kv = Math.min(0, a.kv); }
    a.tw = U.damp(a.tw || 0, a.kickR, 70, dt); if (a.flash > 0) a.flash -= dt;
    fill(); if (G.DualView && G.DualView.frame) G.DualView.frame(dt);
  };
  const ST = { on: false, k: 0, R: H.R, L: H.L, free: 0 };
  function fill() {
    const p = P(); ST.on = D.on(); ST.k = k; ST.free = D.free();
    for (const sd of ['R', 'L']) { const w = sd === 'R' ? p.weapons && D.right() : D.left(), h = H[sd]; if (!w) continue; h.rel = w.reloading && w.reloadDur > 0 ? U.clamp(1 - w.reloadT / w.reloadDur, 0, 1) : -1; h.relT = w.reloading ? Math.max(0, w.reloadT) : 0; h.mag = w.mag; h.max = W.stats(w).mag; }
    p.dual = ST.on ? ST : null; return ST;
  }
  D.st = fill;
  // (every frame: classes.js CL.tick)
  D.tick = function (dt) {
    const p = P(), on = D.on(); if (!I.mouse[2]) spent = false; else if (I.mpressed[2]) { if (seen === 2 || (!seen && !p.meleeMode && (!on || wanted()))) spent = true; else spent = false; } seen = 0;
    k = U.clamp(k + (on ? dt : -dt) / FLIP, 0, 1);
    if (!D.can(p)) { p.dual = null; if (D.loops()) quiet(); return; }
    if (!on && !p.meleeMode) noteDue(D.right(), W.cool);
    if (!on) { if (D.loops()) quiet(); q = false; const l = D.left(); if (l && l.twinOf && l.reloading) W.interruptReload(l); }
    fill();
  };
  // a run begun anew, or a bout
  D.reset = function () { q = spent = false; seen = 0; due = new WeakMap(); shots = new WeakMap(); lastR = lastL = null; quiet(); LW.cool = LW.trigBuf = 0; for (const h of [H.R, H.L]) { h.shotT = -9; h.n = 0; } const p = P(); if (p) p.dual = null; };
  // kept with a save: the hold, the twin's rounds, and of each gun (the twin last) what is left of 撃ち始め
  D.keep = function () { if (!D.can()) return undefined; const l = D.left(), o = {}; if (D.one()) o.one = 1; if (l && l.twinOf) o.m = l.mag; const f = P().weapons.concat(l && l.twinOf ? l : []).map((w) => (w ? D.first(w).k : 0)); if (f.some(Boolean)) o.f = f; return Object.keys(o).length ? o : undefined; };
  D.back = function (o) { if (!o || !D.can()) return; CL.state().one = !!o.one; W.dirty = true; const l = D.left(); if (l && l.twinOf && o.m !== undefined) l.mag = Math.max(0, Math.min(W.stats(l).mag, +o.m || 0));
    if (Array.isArray(o.f)) P().weapons.concat(l && l.twinOf ? l : []).forEach((w, i) => { if (w) { const f = D.first(w); f.k = Math.max(0, Math.min(5, +o.f[i] || 0)); f.on = f.k > 0; } }); };
})();
