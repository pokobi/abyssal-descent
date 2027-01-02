'use strict';
// The guns that are worked by hand, in the first-person view:
//   pump  - a shotgun's fore-end drawn back and run home after each shot, the spent shell out as it comes back; loaded shell by shell
//           through the gate under the action; pumped once more at the end of a reload from empty
//   bolt  - a sniper rifle's bolt: the right hand off the grip to its knob, up, back (the case out), home, down, and to the grip again;
//           so too at the start and the end of a reload
//   break - the side by side (data_weapons.js sxs): nothing to work after a shot; broken open to load, the spent shells out, a shell
//           into each chamber, snapped shut
// The parts go by what is heard: the times are those of audio.js MECH (pump, boltBack, boltFwd) and of the recorded steps of a reload
// (rl_g_pump, rl_b_open, rl_b_close). A gun that fires faster than its action was worked is worked faster (GW.plan); how fast it fires, how long
// it reloads and when it may fire again are not touched here.
// weapons.js calls GW.fit when a gun is taken up, GW.shot when it fires, GW.body and GW.parts as it is drawn; the shapes of the hands
// at work are hand.js GRIP.knob, GRIP.shell.
(function () {
  const U = G.U, V3 = THREE.Vector3, QT = THREE.Quaternion, V = (x, y, z) => new V3(x, y, z);
  const GW = (G.GunWork = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const up = (t, a, b) => sm((t - a) / Math.max(1e-4, b - a));
  // a part thrown over: slow off, fast into its stop
  const thrown = (t, a, b) => { const u = clamp((t - a) / Math.max(1e-4, b - a), 0, 1); return Math.pow(u, 1.7); };

  // how a gun is worked (its definition, or null for one that works itself)
  GW.of = (d) => { if (!d) return null; const b = d.base || d; return d.arch === 'shotgun' ? (d.sxs || b.sxs ? 'break' : 'pump') : d.arch === 'sniper' && !(d.semi || b.semi) ? 'bolt' : null; };
  // when it is worked after a shot (s after it). T: the time to the next shot (s; none: as long as it likes). at: the pump's start / the bolt's way
  // back; k: how much faster than usual; the rest: when each part is where. The pump's own times are the sound's: back at 0.09, on
  // again from 0.15, home at 0.235
  const PUMP = [0.09, 0.15, 0.235], REPUMP = [0.08, 0.2, 0.3];
  GW.plan = function (d, T) {
    const kind = GW.of(d); if (!kind || kind === 'break') return kind ? { kind, k: 1 } : null;
    if (!(T > 0.05)) T = 9;
    if (kind === 'pump') { const at = Math.min(0.35, Math.max(Math.min(0.1, T * 0.35), T - 0.265)), k = Math.max(1, 0.235 / Math.max(0.05, T - 0.02 - at)); return { kind, at, k, end: at + 0.235 / k }; }
    const u = clamp((T - 0.04) / 0.9, 0.25, 1); return { kind, u, at: 0.4 * u, fwd: 0.6 * u, k: 1 / u, end: 0.94 * u };
  };

  // where the fore-end is t after the shot (0 forward, 1 back; a: when it starts, k: how much faster, P: its three times), and the bolt
  // (x: s after the shot at its usual pace): how far it is turned up and drawn back
  const slideAt = (t, a, k, P) => { const b = a + P[0] / k, c = a + P[1] / k, d = a + P[2] / k; return t < b ? thrown(t, a, b) : t < c ? 1 : 1 - thrown(t, c, d); };
  const liftAt = (x) => up(x, 0.33, 0.405) - up(x, 0.652, 0.71), backAt = (x) => thrown(x, 0.402, 0.468) - clamp((x - 0.595) / 0.057, 0, 1);

  // ------------------------------------------------ the hands at work
  // a hand of its own shape (hand.js GRIP[name]) with its sleeve, put into the gun's space by its wrist. right: false: the left one, a mirror of it
  function handOf(name, right) {
    const X = G.GFX, W = G.weapons, m = W.mats, H = X && X.Hand; if (!H || !H.GRIP[name] || !m) return null;
    const hs = H.get(name, right), fa = H.GRIP[name].forearm, s = right ? 1 : -1, g = new THREE.Group();
    g.add(new THREE.Mesh(hs.hand, m.glove), new THREE.Mesh(hs.pad, m.gloveDk), new THREE.Mesh(hs.strap, m.gloveDk));
    const arm = W.armOn(g, right, fa.dir, fa.back, undefined, fa);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    g.visible = false;
    return { g, arm, at: V(fa.at[0] * s, fa.at[1], fa.at[2]), d0: V(fa.dir[0] * s, fa.dir[1], fa.dir[2]).normalize(), a0: arm ? arm.quaternion.clone() : null };
  }
  // the forearm turned from the cuff to where the elbow is (E, the gun's space)
  const _e = V(), _q = new QT(), _qa = new QT();
  function elbow(h, E) { if (!h.arm) return; _e.copy(E).sub(h.g.position).applyQuaternion(_q.copy(h.g.quaternion).invert()).sub(h.at).normalize(); h.arm.quaternion.copy(_qa.setFromUnitVectors(h.d0, _e)).multiply(h.a0); }
  // the wrist's turn when the fingers run along d and the palm faces n (hand.js: the palm to -y, the fingers to -z); mirrored for the left hand
  const _x = V(), _y = V(), _z = V(), _mb = new THREE.Matrix4();
  function turnOf(d, n, s, out) { _z.set(-d[0] * s, -d[1], -d[2]).normalize(); _y.set(-n[0] * s, -n[1], -n[2]); _y.addScaledVector(_z, -_y.dot(_z)).normalize(); _x.crossVectors(_y, _z); out.setFromRotationMatrix(_mb.makeBasis(_x, _y, _z)); if (s < 0) { out.y = -out.y; out.z = -out.z; } return out; }
  const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

  // a gun taken up (weapons.js W.equip): what it needs to be worked is made ready on its model
  GW.fit = function (M, def) {
    const kind = GW.of(def); M.gw = null; if (!kind || !M.lHand || !M.rHand) return;
    const X = G.GFX, H = X && X.Hand, w = (M.gw = { kind, L0: M.lHand.position.clone(), R0: M.rHand.position.clone(), z: 0, lw: 0, brk: 0 });
    if (!H || !H.GRIP.knob || !X.HAND_WRIST) return;
    if (kind === 'bolt') {
      const h = handOf('knob', true); if (!h || !M.bolt) return;
      const pl = H.placement(H.GRIP.trig), a = X.HAND_WRIST;
      w.h = h; w.b0 = M.bolt.position.clone(); w.pq = pl.q; w.pt = pl.t; w.pqi = pl.q.clone().invert(); w.F0 = pl.t.clone().add(w.R0);
      w.E = V(a.at[0], a.at[1], a.at[2]).addScaledVector(V(a.dir[0], a.dir[1], a.dir[2]).normalize(), 0.27).add(w.R0);
      M.group.add(h.g);
    } else {
      const h = handOf('shell', false); if (!h) return;
      const a = X.HAND_WRIST_FORE, PG = G.Props.PG, m = G.weapons.mats;
      w.h = h; w.E = V(-a.at[0], a.at[1], a.at[2]).addScaledVector(V(-a.dir[0], a.dir[1], a.dir[2]).normalize(), 0.27).add(w.L0);
      // the shell between its fingers: brass to the heel of the hand, the hull ahead
      const sh = (w.shell = new THREE.Group()), hull = new THREE.Mesh(PG.cyl, GW.hullMat || (GW.hullMat = new THREE.MeshStandardMaterial({ color: 0x6a1c16, roughness: 0.6 }))), br = new THREE.Mesh(PG.cyl, m.brass);
      hull.scale.set(0.0098, 0.045, 0.0098); br.scale.set(0.0104, 0.014, 0.0104); hull.rotation.x = br.rotation.x = Math.PI / 2; hull.position.z = -0.027; br.position.z = 0.002;
      for (const o of [hull, br]) { o.castShadow = false; o.frustumCulled = false; sh.add(o); }
      sh.visible = false; M.group.add(h.g, sh);
    }
  };

  // ------------------------------------------------ its times
  let st = null;   // the last shot's working: { M, w, t0, plan, out: the case is out }
  // (w.spent: fired and not worked since - loaded or put away first: it is worked at the end of the next reload, whatever was left in it)
  const now = () => G.game.time;
  // a shot (T: the time to the next, s): how it will be worked, for the sound to go by (audio.js)
  GW.shot = function (w, M, T) {
    if (G.Dual && G.Dual.side() === 'L') { if (w) w.spent = false; return GW.plan(w && w.def, T); }   // (the left gun of two: dualview.js works it)
    const plan = GW.plan(w && w.def, T); st = plan && plan.kind !== 'break' && M ? { M, w, t0: now(), plan, out: false } : null; if (w) w.spent = false;
    return plan;
  };
  // put away, or loaded before it was worked: what has not begun is not done (nor heard)
  GW.drop = function () { if (!st) return; if (now() - st.t0 < st.plan.at) { if (G.sfx.workStop) G.sfx.workStop(); st.w.spent = true; } st = null; };
  GW.where = () => S;
  GW.busy = () => (st ? { t: now() - st.t0, plan: st.plan } : null);   // (for the tests)

  const S = { slide: 0, E: 0, pull: 0, knock: 0, lift: 0, back: 0, hand: 0, brk: 0, ads: 0, phi: -1, n: 0, open: 0 };   // where everything is, this frame
  function state(M, w) {
    const g = M.gw; S.slide = S.E = S.pull = S.knock = S.lift = S.back = S.hand = S.brk = S.open = 0; S.phi = -1; S.n = 0;
    if (st && (st.M !== M || st.w !== w || now() < st.t0)) GW.drop();
    if (st && w.reloading && now() - st.t0 < st.plan.at) GW.drop();
    let t = st ? now() - st.t0 : -1; if (st && t > st.plan.end + 0.4) { st = null; t = -1; }
    if (g.kind === 'pump') {
      let a = 0, k = 1, P = PUMP, on = false;
      if (st) { a = st.plan.at; k = st.plan.k; on = true; }
      // (the pump that ends a reload from empty: weapons.js shellsIn)
      else if (w.pumpT !== undefined && now() >= w.pumpT && now() - w.pumpT < 0.7) { t = now() - w.pumpT; k = w.pumpK || 1; P = REPUMP; on = true; }
      if (on) {
        const b = a + P[0] / k, d = a + P[2] / k;
        S.slide = slideAt(t, a, k, P);
        S.E = up(t, a - 0.13, a) * (1 - up(t, d, d + 0.2));
        S.pull = S.slide; S.knock = t > d ? Math.exp(-(t - d) * 16) * Math.sin(Math.min(1, (t - d) * 22) * Math.PI * 0.5) : 0;
        if (st && !st.out && t >= b) { st.out = true; GW.eject(w); }
        if (!st && w.pumpOut && t >= b) { w.pumpOut = false; GW.eject(w); }
      }
      if (w.reloading) shells(w, S);
    } else if (g.kind === 'break') {
      if (w.reloading) shells(w, S);
      const el = w.reloading ? w.reloadDur - Math.max(0, w.reloadT) : 0, kk = w.reloading ? clamp((w.reloadPer || 1) / 0.6, 0.3, 1) : 1;
      if (w.reloading) { S.open = up(el, 0.05 * kk, 0.32 * kk); S.n = w.reloadIn || 0; if (el > 0.24 * kk && w.reloadOut !== w.reloadBase + 1) { w.reloadOut = w.reloadBase + 1; for (let i = 0; i < Math.min(2, w.reloadMiss || 0); i++) GW.eject(w, i); } }
      if (w.pumpT !== undefined && now() >= w.pumpT && now() - w.pumpT < 0.5) { const q = now() - w.pumpT, k = w.pumpK || 1; S.open = 1 - thrown(q, 0, 0.1 / k); S.knock = q > 0.1 / k ? Math.exp(-(q - 0.1 / k) * 13) * Math.sin(Math.min(1, (q - 0.1 / k) * 22) * Math.PI * 0.5) : 0; S.phi = -1; }
      S.E = S.open;
    } else {
      // the bolt: after a shot; and opened and shut in a reload, at its sounds
      let q = null;
      if (st) q = { t: t / st.plan.u, a: 0.4, b: 0.6 };
      else if (w.reloading) {
        const el = w.reloadDur - Math.max(0, w.reloadT), pl = !!w.reloadPlan, a = (pl ? 0.1 : 0.12) * w.reloadDur, b = (pl ? 0.8 : 0.85) * w.reloadDur, k = clamp(w.reloadDur / 1.6, 0.4, 1);
        if (el < (a + b) / 2) q = { t: (el - a) / k + 0.4 - (pl ? 0.03 : 0), a: 0.4, b: 99 }; else q = { t: (el - b) / k + 0.6 - (pl ? 0.02 : 0), a: -99, b: 0.6 };
        q.rl = true;
      }
      if (q) {
        const x = q.t; S.lift = liftAt(q.a < 0 ? Math.max(x, 0.5) : q.b > 9 ? Math.min(x, 0.5) : x); S.back = backAt(q.a < 0 ? Math.max(x, 0.5) : q.b > 9 ? Math.min(x, 0.5) : x);
        // (in a reload the hand goes to the grip between the two)
        S.hand = q.rl ? (q.b > 9 ? up(x, 0.12, 0.32) * (1 - up(x, 0.52, 0.76)) : up(x, 0.38, 0.57) * (1 - up(x, 0.74, 0.94))) : up(x, 0.12, 0.32) * (1 - up(x, 0.72, 0.94));
        S.E = S.hand; S.pull = S.back; S.knock = x > 0.652 && q.b < 9 ? Math.exp(-(x - 0.652) * 14) * Math.sin(Math.min(1, (x - 0.652) * 20) * Math.PI * 0.5) : 0;
        if (st && !st.out && x >= 0.45) { st.out = true; GW.eject(w); }
        if (q.rl && w.spent && q.b > 9 && x >= 0.45) { w.spent = false; GW.eject(w); }
      }
    }
  }
  // a reload shell by shell: which shell (n: how many are in) and how far the next has come (phi 0..1, in at 1)
  function shells(w, S) {
    const el = w.reloadDur - Math.max(0, w.reloadT), miss = w.reloadMiss || 0, per = w.reloadPer > 0 ? w.reloadPer : w.reloadDur * 0.85 / Math.max(1, miss), n = Math.min(miss, Math.floor(el / per + 1e-9));
    S.n = n; S.phi = n < miss ? el / per - n : -1; S.per = per; S.last = n >= miss ? el - miss * per : -1;
  }
  GW.eject = function (w, i) { const W = G.weapons; if (W.ejectCase) W.ejectCase(W.curStats || W.stats(w), i); };

  // ------------------------------------------------ the gun itself, moved by it (added to where weapons.js has it; the gun's own measure)
  const O = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
  GW.body = function (M, w, ads, lens) {
    O.x = O.y = O.z = O.rx = O.ry = O.rz = 0; const g = M.gw; if (!g || !w) return O;
    state(M, w); S.ads = ads;
    // (with the eye at a lens the bolt is worked shorter and lower, so that the hand stays small beside it)
    if (lens && g.kind === 'bolt') { S.back *= 1 - 0.55 * ads; S.lift *= 1 - 0.4 * ads; }
    const h = 1 - ads, e = S.E, k = lens ? h : 1;   // (through a lens the gun lies still: its reticle is drawn on it)
    if (g.kind === 'pump') {
      // tipped up and over to the left hand's side, drawn to the shoulder with the pump, thrown on by it as it goes home
      O.x -= 0.012 * e * h; O.y += (0.004 * e - 0.006 * S.pull) * h; O.z += (0.022 * S.pull - 0.016 * S.knock) * (1 - 0.5 * ads) * k;
      O.rx += (0.1 * e - 0.05 * S.pull) * h + (0.014 * S.pull - 0.012 * S.knock) * k; O.ry += 0.07 * e * h; O.rz -= (0.17 * e + 0.05 * S.pull) * h + 0.03 * e * ads * k;
    } else if (g.kind === 'bolt') {
      O.x -= 0.014 * e * h; O.y += 0.006 * e * h; O.z += (0.014 * S.pull - 0.01 * S.knock) * k;
      O.rx += 0.05 * e * h + (0.012 * S.pull - 0.01 * S.knock) * k; O.ry += 0.05 * e * h; O.rz -= (0.16 * e + 0.05 * S.lift) * h + 0.035 * S.lift * ads * k;
    } else {
      O.y -= 0.03 * S.knock * h * 0.3; O.rx -= 0.05 * S.knock * k; O.z += 0.012 * S.knock * k;
    }
    return O;
  };
  // how the gun is held while it is loaded, in place of weapons.js's own way: a pump gun with its belly to the light and to the hand
  // that feeds it, a side by side with its muzzles up, so that its breeches lie open to the eye; there at once and kept there until the
  // last shell is in
  GW.held = function (M, w, dt, o) {
    const g = M.gw; if (!g || g.kind === 'bolt') return false;
    const on = w.reloading && !(w.reloadPump || S.last >= 0 && S.n >= (w.reloadMiss || 0)); g.hl = U.damp(g.hl || 0, on ? 1 : 0, on ? 12 : 10, dt); if (g.hl < 0.0005) g.hl = 0;
    const a = g.hl;
    if (g.kind === 'pump') { o.x = -0.035 * a; o.y = -0.012 * a; o.z = 0.02 * a; o.rx = 0.3 * a; o.ry = 0.2 * a; o.rz = -0.72 * a; }
    else { o.x = -0.04 * a; o.y = -0.035 * a; o.z = -0.01 * a; o.rx = 0.46 * a; o.ry = 0.2 * a; o.rz = 0.06 * a; }
    return true;
  };

  // ------------------------------------------------ its parts and the hands on them (after weapons.js has put the gun and its hands)
  const UNDER_D = [-0.3, 0.86, -0.42], UNDER_N = [-0.88, -0.3, 0.1];
  const TRAVEL = 0.078, BACK = 0.076, LIFT = 0.95, OPEN = 0.6;
  const TINY = 1e-4, _p = V(), _a = V(), _E = V(), _q1 = new QT(), _q2 = new QT();
  // the bolt turned up (0..1) about its own line and drawn back (0..1)
  function turnBolt(M, b0, lift, back) { const v = LIFT * lift, c = Math.cos(v), s = Math.sin(v), x = b0.x, y = b0.y - 0.025; M.bolt.position.set(x * c - y * s, 0.025 + x * s + y * c, b0.z + BACK * back); M.bolt.rotation.z = v; }
  // a side by side's barrels let down about the pin (rad), the hand under the fore-end round it with them (gunlook.js: looked over)
  GW.tip = function (M, v) {
    const L = M.lHand, a = -v, p = M.brk.position; M.brk.rotation.x = a; if (!L) return;
    const y = L.position.y - p.y, z = L.position.z - p.z, c = Math.cos(a), s = Math.sin(a); L.position.y = p.y + y * c - z * s; L.position.z = p.z + y * s + z * c; L.rotation.x = a;
  };
  // the gun in a friend's hands (coop: body.js; M: its model, no hands on it): t s after its shot, open: how far a side by side is
  // broken to be loaded (0..1). -> what the arms do with it: k, how far the fore-end / the bolt is drawn; e, how far the hand is on it
  const SH = { k: 0, e: 0 };
  GW.shown = function (M, d, t, open) {
    const kind = GW.of(d); SH.k = SH.e = 0; if (!kind) return SH;
    if (kind === 'break') { if (M.brk) M.brk.rotation.x = -OPEN * open; return SH; }
    if (!M.bolt) return SH; const b0 = M.gw0 || (M.gw0 = M.bolt.position.clone()), p = M.gwP || (M.gwP = GW.plan(d, 60 / (d.rpm || 60)));
    if (kind === 'pump') { SH.k = t < p.end + 0.05 ? slideAt(t, p.at, p.k, PUMP) : 0; SH.e = up(t, p.at - 0.16, p.at) * (1 - up(t, p.end, p.end + 0.22)); M.bolt.position.z = b0.z + TRAVEL * SH.k; return SH; }
    const x = t / p.u, on = x < 1; SH.k = on ? backAt(x) : 0; SH.e = on ? up(x, 0.2, 0.35) * (1 - up(x, 0.7, 0.95)) : 0; turnBolt(M, b0, on ? liftAt(x) : 0, SH.k); return SH;
  };
  const away = (o, k) => o.scale.setScalar(k ? TINY : 1);   // (out of sight, but still where it is: others ask where the hand is, and hide it their own way)
  GW.parts = function (M, w, dt) {
    const g = M.gw; if (!g || !w) return;
    const L = M.lHand, R = M.rHand, h = g.h;
    if (g.kind === 'pump' && M.bolt) {
      if (!M.boltBase) M.boltBase = M.bolt.position.clone();
      M.bolt.position.z = M.boltBase.z + TRAVEL * S.slide;
      // (the hand goes with it; not one that has let it go - for the next shell)
      L.position.z = g.L0.z + TRAVEL * S.slide;
    } else if (g.kind === 'break' && M.brk) {
      g.brk = w.reloading || S.open > 0 ? S.open : U.damp(g.brk, 0, 24, dt); if (g.brk < 0.001) g.brk = 0;
      L.position.z = g.L0.z; GW.tip(M, OPEN * g.brk);
      if (M.heads) M.heads.forEach((o, i) => { o.visible = w.reloading && w.reloadOut === w.reloadBase + 1 ? i < S.n || i >= (w.reloadMiss || 0) : true; });
    } else if (g.kind === 'bolt' && M.bolt && g.b0) {
      turnBolt(M, g.b0, S.lift, S.back);
    }
    if (!h) return;
    if (g.kind === 'bolt') {
      const k = S.hand, on = k > 0.002;
      if (on) {
        // from the grip out to the knob (pinched between the thumb and two fingers) and with it: the wrist's place and turn
        const v = LIFT * S.lift, c = Math.cos(v), s = Math.sin(v), kx = 0.0215, ky = -0.022;
        _p.set(M.bolt.position.x + kx * c - ky * s, M.bolt.position.y + kx * s + ky * c, M.bolt.position.z);
        // (aiming: from below, so that the hand stays under the sight's picture)
        turnOf(mix3(mix3([-0.36, 0.42, -0.84], [-0.42, 0.24, -0.86], S.lift), UNDER_D, S.ads), mix3(mix3([-0.85, -0.5, 0.1], [-0.7, -0.7, 0.1], S.lift), UNDER_N, S.ads), 1, _q1);
        _a.set(-0.02, -0.077, -0.099).applyQuaternion(_q1); _p.sub(_a);
        _q2.copy(g.pq).slerp(_q1, k); _p.lerpVectors(g.F0, _p, k); const o = Math.sin(k * Math.PI); _p.x += 0.03 * o; _p.y += 0.008 * o; _p.z += 0.015 * o;
        const own = k < 0.45;   // (its own shape on the grip until it is well off it)
        if (own) { R.quaternion.copy(_q2).multiply(g.pqi); R.position.copy(_p).sub(_a.copy(g.pt).applyQuaternion(R.quaternion)); }
        else { h.g.position.copy(_p); h.g.quaternion.copy(_q2); elbow(h, g.E); }
        away(R, !own); h.g.visible = !own && R.visible;
      } else if (g.on) { R.position.copy(g.R0); R.rotation.set(0, 0, 0); away(R, false); h.g.visible = false; }
      g.on = on; return;
    }
    // the hand that feeds it: off the fore-end, down for a shell, up with it to the gate (a pump gun's, under the action) or over the open
    // breech (a side by side's), pressed in as it is heard; back on the fore-end after the last
    let want = 0; if (w.reloading && S.slide < 0.02) { if (S.phi >= 0) want = g.kind === 'break' ? up(S.n + S.phi, 0.34, 0.5) : 1; }
    g.lw = want > g.lw ? Math.min(want, g.lw + dt * 9) : Math.max(want, g.lw - dt * (S.last >= 0 ? 12 : 9));
    const k = sm(g.lw);
    if (k > 0.002) {
      const f = S.phi < 0 ? 1 : S.phi, brk = g.kind === 'break', i = Math.min(1, S.n);
      // (r: how far it is out for the next shell; q: the shell's way in)
      const r = brk ? up(f, 0.02, 0.3) * (1 - up(f, 0.42, 0.72)) : up(f, 0.04, 0.34) * (1 - up(f, 0.4, 0.74)), q = up(f, 0.76, 0.98);
      let d, n;
      if (brk) {
        // the breech of chamber i, in the tipped barrels' line
        const a = -OPEN * g.brk, c = Math.cos(a), s = Math.sin(a), y = 0.04 - M.brk.position.y, z = -0.052 - M.brk.position.z + 0.056 * (1 - q);
        _p.set(i ? 0.0142 : -0.0142, M.brk.position.y + y * c - z * s, M.brk.position.z + y * s + z * c); g.sx = a; d = [0.56, -0.12, -0.82]; n = [0.62, -0.7, 0.35];
      } else { _p.set(-0.002, -0.013 - 0.033 * (1 - q) * (1 - q), -0.02 - 0.05 * q); g.sx = 0.16 * (1 - q); d = [0.5, 0.42, -0.76]; n = [0.62, 0.74, 0.2]; }
      _p.x -= (brk ? 0.12 : 0.1) * r; _p.y -= (brk ? 0.22 : 0.2) * r; _p.z += (brk ? 0.1 : 0.09) * r;
      const shy = S.phi < 0 || f < 0.2 || (f > 0.985);
      g.shell.visible = !shy && h.g.visible && k > 0.3; g.shell.position.copy(_p); g.shell.rotation.set(g.sx, 0, 0);
      turnOf(d, n, -1, _q1); _a.set(0.02, -0.077, -0.099).applyQuaternion(_q1); _p.sub(_a);
      // from (and back to) the fore-end: the wrist there, in this hand's own measure
      _p.lerpVectors(_a.copy(L.position), _p, k); h.g.position.copy(_p); h.g.quaternion.copy(_q1);
      // (its elbow low on the left, and with it as it goes down for a shell)
      _E.set(brk ? -0.2 : -0.17, brk ? -0.045 : -0.15, brk ? 0.17 : 0.15).add(_p).lerp(g.E, 1 - k); elbow(h, _E);
      const own = k < 0.4;
      if (own) L.position.copy(_p);
      away(L, !own); h.g.visible = !own && L.visible; if (own || !h.g.visible) g.shell.visible = false;
    } else if (g.on) { away(L, false); h.g.visible = g.shell.visible = false; L.position.x = g.L0.x; }
    g.on = k > 0.002;
  };
})();
