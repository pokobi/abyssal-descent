'use strict';
// 二輪兵: how the machine and the one on it stand, what burns about them, what is heard. Nothing here decides anything (js/bike.js does).
//   BF.pose(J, P, dt)             your own figure (avatar.js). true: it is on the machine and is posed
//   BF.other(rp, B, J, dt)        a team-mate's (coop/body.js), from rp.bike alone: right for one who comes in halfway
//   BF.ride(J, root, st, o, dt)   any figure on a machine: o { pos, yaw (where it looks), vel, who, mine }. st: bike.js BK.st()
//   BF.hit(pos, k, kind) BF.wave(from, dir) BF.boom(pos, r, kind) BF.mark(c, r, ok) BF.markOff()   once each, told by bike.js
//   VX.bikeHit VX.bikeWave VX.bikeBoom VX.bikeOn VX.bikeOff   the same on every screen (VX.shared)
// The machine is set as a whole about a point of the ground under it (turned, nose up, laid over), then lifted so that no part of it is under the
// floor; the rider is set on it: the soles on the pegs and the hands on the grips by two bones each, whatever it does.
(function () {
  const BM = G.BikeModel; if (!BM) return;
  const BF = (G.BikeFx = {}), U = G.U, VX = G.vfx || (G.vfx = {}), TAU = Math.PI * 2, HP = Math.PI / 2, N = BM.N;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), clamp = U.clamp, lerp = U.lerp, c01 = (x) => clamp(x, 0, 1), rnd = (a, b) => a + Math.random() * (b - a), ss = (t) => { t = c01(t); return t * t * (3 - 2 * t); };
  const snd = (k, pos) => { if (G.sfx && G.sfx.bike) G.sfx.bike(k, pos || null); };
  const W3 = V(0, 1, 0);
  BF.floorAt = (x, y, z) => G.world.floorBelow(x, y, z);

  // ================================================================ the ways it stands. Each a set of numbers for the moment t of T, s the side:
  //   yaw (to the left +), pit (nose up +), rol (laid over to the right +), lif, fwd: the machine; piv: the point on its length it turns about
  //   L bent forward, B the breast's own bend, S leant to the right, W turned to the right, up risen off the saddle (0..1), hd the head let down
  //   fr fire in the pipes, wh fire at the tyres, sq how far it sits down on its springs, sc its size
  const P0 = { yaw: 0, pit: 0, rol: 0, lif: 0, fwd: 0, piv: 0, L: 0.34, B: 0.1, S: 0, W: 0, up: 0, hd: 0, fr: 0.28, wh: 0.1, sq: 0, sc: 1 }, KEYS = Object.keys(P0);
  // the value at t of a line of [t, v] with every bend rounded
  const kf = (t, ...a) => { if (t <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (t < a[i][0]) { const p = a[i - 1], q = a[i]; return lerp(p[1], q[1], ss((t - p[0]) / (q[0] - p[0]))); } return a[a.length - 1][1]; };
  const SWA = 0.13, SWB = 0.29, ARC = 1.5;
  const WAYS = {
    ride: (o, t, T, s, st) => { const v = c01(st.spd / 14); o.L = 0.3 + 0.12 * v; o.fr = 0.2 + 0.18 * v; o.wh = 0.06 + 0.12 * v; if (st.full) { o.L = 0.66; o.B = 0.2; o.hd = -0.05; o.fr = 1.15; o.wh = 0.9; o.pit = 0.05; o.sq = 0.03; } },
    mount: (o, t, T) => { o.fwd = kf(t, [0, -1.5], [0.24, 0.1], [T, 0]); o.pit = kf(t, [0, 0.75], [0.16, 0.5], [0.3, -0.05], [T, 0]); o.piv = -0.84; o.sc = kf(t, [0, 0.5], [0.16, 1]); o.up = kf(t, [0, 1.5], [0.14, 1.3], [0.3, 0], [T, 0]); o.sq = kf(t, [0.2, 0], [0.3, 0.075], [T, 0.02]); o.L = kf(t, [0, 0.1], [0.2, 0.5], [T, 0.34]); o.fr = 1.3; o.wh = 1.1; },
    // thrown from one side to the other about its back wheel: hauled up and back, whipped flat across the front, its irons leading, carried past
    swing: (o, t, T, s) => {
      const u = c01((t - SWA) / (SWB - SWA)); o.piv = -0.84; o.yaw = s * (t < SWA ? kf(t, [0, -1.66], [0.07, -1.8], [SWA, -ARC]) : t < SWB ? -ARC + 2 * ARC * u : kf(t, [SWB, ARC], [0.36, 1.84], [T, 1.7]));
      o.pit = kf(t, [0, 0.4], [0.08, 0.62], [SWA, 0.5], [0.21, 0.2], [SWB, 0.26], [0.37, 0.5], [T, 0.42]); o.rol = s * kf(t, [0, 0.1], [0.08, 0.3], [0.19, 0.95], [SWB, 0.85], [0.38, 0.25], [T, 0.02]); o.fwd = kf(t, [0, 0.2], [0.08, 0.05], [0.21, 1.0], [SWB, 0.85], [T, 0.3]); o.lif = kf(t, [0.05, 0.04], [0.2, 0.3], [0.33, 0.1], [T, 0.05]);
      // (he hauls against it: his weight behind and to the other side, then is dragged round by it)
      o.up = 0.85; o.L = kf(t, [0, 0.3], [0.08, 0.12], [0.2, 0.62], [SWB, 0.55], [T, 0.32]); o.S = s * kf(t, [0, 0.1], [0.08, 0.3], [0.2, -0.62], [SWB, -0.5], [0.38, 0.05], [T, 0.1]); o.W = s * kf(t, [0, -0.1], [0.08, -0.35], [0.18, 0.3], [0.28, 0.42], [T, 0]); o.fr = kf(t, [0, 0.5], [0.12, 1.25], [0.3, 1.1], [T, 0.5]); o.wh = kf(t, [0, 0.4], [0.12, 1.3], [0.3, 1.2], [T, 0.5]);
    },
    aim: (o, t) => { o.sq = 0.06; o.pit = -0.02; o.L = 0.74; o.B = 0.22; o.hd = -0.05; o.fr = 0.5 + 0.35 * ss(t / 0.5); o.wh = 0.5 * ss(t / 0.5); },
    charge: (o, t) => { o.pit = kf(t, [0, 0.0], [0.05, 0.2], [0.14, -0.02]); o.piv = -0.84; o.sq = kf(t, [0, 0.08], [0.1, 0.02]); o.L = 0.86; o.B = 0.26; o.hd = -0.12; o.fr = 1.5; o.wh = 1.3; },
    // laid down on its side across the way it goes, its wheels leading
    slide: (o, t, T, s) => { const k = Math.min(ss(t / 0.13), t >= T ? 1 : ss((T - t) / 0.17 + 0.0)); o.yaw = -s * 1.2 * k; o.rol = s * 1.13 * k; o.S = -s * 0.5 * k; o.W = s * 0.25 * k; o.L = 0.42; o.up = 0.12 * k; o.fr = 0.55; o.wh = 0.55; },
    sweep: (o, t, T, s) => { const u = c01((t - 0.06) / 0.36), e = kf(t, [0, 1], [0.4, 1], [T, 0.25]); o.yaw = -s * 1.2 * e + s * TAU * u; o.rol = s * kf(t, [0, 1.1], [0.1, 1.2], [0.4, 1.15], [T, 0.3]); o.piv = 0.55; o.S = -s * 0.55 * e; o.W = -s * 0.3 * e; o.L = 0.5; o.up = 0.3 * e; o.fr = 1.5 * e; o.wh = 1.35 * e; },
    jump: (o, t, T, s, st) => { o.pit = (st.pitch || 0) + 0.42 * (1 - ss(t / 0.3)) * ss(t / 0.05); o.piv = -0.3; o.up = 0.75; o.L = 0.42; o.fr = 0.45 + 0.7 * (1 - ss(t / 0.35)); o.wh = 0.35; o.sq = -0.06; },
    drop: (o, t) => { o.pit = kf(t, [0, 0.5], [0.07, 0.62], [0.2, -0.24]); o.up = 1.1; o.L = 0.55; o.lif = 0.1 * ss(t / 0.1); o.fr = 1.3; o.wh = 1.3; o.sq = -0.06; },
    land: (o, t, T) => { o.pit = kf(t, [0, -0.16], [0.12, 0.05], [T, 0]); o.sq = kf(t, [0, 0.06], [0.06, 0.14], [0.22, -0.02], [T, 0]); o.L = kf(t, [0, 0.95], [0.12, 0.85], [T, 0.36]); o.B = kf(t, [0, 0.35], [T, 0.1]); o.up = kf(t, [0, 0.4], [0.08, 0], [T, 0]); o.fr = kf(t, [0, 1.4], [T, 0.4]); o.wh = kf(t, [0, 1.4], [T, 0.2]); },
    wheelie: (o, t) => { o.pit = kf(t, [0, 0], [0.13, 1.12], [0.24, 1.02]) + 0.018 * Math.sin(t * 9); o.piv = -0.84; o.up = 0.85; o.L = 0.98; o.B = 0.12; o.hd = -0.3; o.fr = 0.75; o.wh = 0.5; },
    hook: (o, t, T, s, st) => { o.pit = clamp(st.pitch || 0, -0.9, 0.9); o.up = 0.5; o.L = 0.7; o.B = 0.2; o.fr = 1.4; o.wh = 1.1; },
    rise: (o, t) => { o.pit = kf(t, [0, 0.2], [0.1, 1.05], [0.42, 0.5]); o.piv = -0.5; o.up = 0.7; o.L = 0.62; o.fr = 1.6; o.wh = 1.5; },
    hover: (o, t) => { o.pit = -0.3 + 0.04 * Math.sin(t * 3.1); o.rol = 0.05 * Math.sin(t * 2.3); o.lif = 0.06 * Math.sin(t * 4.1); o.up = 0.9; o.L = 0.4; o.hd = 0.22; o.fr = 1.0; o.wh = 1.4; },
    fall: (o, t, T, s, st) => { o.pit = clamp(st.pitch ? st.pitch : -0.95, -1.15, -0.55); o.up = 0.95; o.L = 0.72; o.B = 0.2; o.hd = -0.25; o.fr = 1.6; o.wh = 1.6; },
  };
  WAYS.off = WAYS.ride;
  // how long it takes from whatever it was to the next
  const MIX = { ride: 0.24, swing: 0.065, charge: 0.06, slide: 0.1, sweep: 0.05, jump: 0.08, drop: 0.06, land: 0.04, wheelie: 0.07, aim: 0.18, hook: 0.1, rise: 0.06, hover: 0.25, fall: 0.1, mount: 0.001 };

  // ================================================================ two bones to a place. R: that which turns with the joint's parent, as a matrix from the space the place is given in
  const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _inv = new THREE.Matrix4(), DN = V(0, -1, 0);
  // j: the upper joint, k: the lower (hung from it at k.position), e: the end in the lower's own space, to: the place in j's parent's space, pole: the
  // way the elbow / the knee goes there; s: +1 a knee (it bends back), -1 an elbow
  function reach(j, k, e, to, pole, s, w) {
    const L1 = k.position.length(), L2 = Math.hypot(e.y, e.z), d = _a.copy(to).sub(j.position), D = clamp(d.length(), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.004); d.normalize();
    const ca = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), a = Math.acos(ca), cb = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1), bend = Math.PI - Math.acos(cb);
    const side = _b.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), u = _c.copy(d).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize();
    // (its own -y down the upper bone, its z the way the joint points: a knee's forward, an elbow's back)
    const y = _d.copy(u).negate(), z = _e.copy(side).multiplyScalar(s * Math.cos(a)).addScaledVector(d, -Math.sin(a) * s).normalize(), x = _f.crossVectors(y, z); _m.makeBasis(x, y, z); _q.setFromRotationMatrix(_m);
    const off = Math.atan2(e.z, -e.y); _q2.setFromEuler(new THREE.Euler(s * bend + off * 1, 0, 0));
    if (w >= 1) { j.quaternion.copy(_q); k.quaternion.copy(_q2); } else { j.quaternion.slerp(_q, w); k.quaternion.slerp(_q2, w); }
  }
  BF.reach = reach;

  // ================================================================ one machine and its rider
  const figs = new Set(), SOLE = V(0, -0.452, 0.045), PALM = V(0, -0.3 - 0.052, 0.012), EYE = new THREE.Euler();
  let clock = 0;
  function fresh() { const b = BM.build(); b.root.traverse((o) => { o.frustumCulled = false; }); return { b, cur: Object.assign({}, P0), from: null, mix: 1, k: '', n: -1, roll: 0, rf: 0, y: 0, vy: 0, hf: 0, hr: 0, gr: 0, wyaw: null, lag: V(), lagV: V(), up: V(0, 1, 0), w: 0, air: 0, seen: 0, sm: 0, wm: 0, st: null, pos: V(), size: 1, tk: 0, trail: null }; }
  const spare = []; BF.take = () => spare.pop() || fresh();
  const PROBE = [[0.37, 0.27, 0.05], [0.545, 1.09, 0.19], [0.39, 0.42, 0.49], [0.33, 0.52, -1.16], [0.3, 0.22, 0.2], [0.14, 0.09, 0.3], [0.14, 0.09, -0.26], [0.36, 0.6, 0.5], [0.15, 0.96, -0.74]];
  // the machine as the numbers say, in the space of the figure's root (its +z ahead); o: see the head of this file
  function stand(F, st, o, dt) {
    const k = WAYS[st.k] ? st.k : 'ride', T = st.T || 1, s = st.side || 1;
    if (F.k !== k || F.n !== st.n) { F.from = Object.assign({}, F.cur); F.mix = 0; F.was = F.k; F.k = k; F.n = st.n; F.begun = true; F.s = s; }
    const g = F.goal || (F.goal = {}); Object.assign(g, P0); WAYS[k](g, st.t || 0, T, s, st);
    F.mix = Math.min(1, F.mix + dt / (F.was === 'swing' && k === 'ride' ? 0.34 : MIX[k] || 0.15)); const m = ss(F.mix), c = F.cur;
    for (const q of KEYS) { if (F.mix >= 1 || !F.from) c[q] = g[q]; else if (q === 'yaw') c.yaw = F.from.yaw + U.wrapAngle(g.yaw - F.from.yaw) * m; else c[q] = lerp(F.from[q], g[q], m); }
    c.yaw = F.mix >= 1 && k !== 'sweep' ? U.wrapAngle(c.yaw) : c.yaw;
    // the ground under each wheel: where it is not laid over and not in the air, it lies along it and rides over what stands out of it
    const up = F.up, tu = _a.set(st.up ? st.up[0] : 0, st.up ? st.up[1] : 1, st.up ? st.up[2] : 0); if (up.dot(tu) < -0.9) up.addScaledVector(_b.set(Math.cos(st.yaw), 0, -Math.sin(st.yaw)), 0.3); up.lerp(tu, Math.min(1, dt * 15)).normalize();
    const flat = up.y > 0.97, by = (st.yaw === undefined ? o.yaw : st.yaw) + Math.PI, size = o.size || 1, at = F.at || (F.at = V()); if (st.at) at.set(st.at[0], st.at[1], st.at[2]); else at.copy(o.pos); if (o.off) at.copy(o.off);
    const grounded = o.air === undefined ? !/^(jump|drop|hook|rise|hover|fall)$/.test(k) : !o.air; F.air = grounded ? 0 : F.air + dt;
    if (flat && grounded) {
      const dx = Math.sin(by + c.yaw), dz = Math.cos(by + c.yaw), get = (z, was) => { const f = BF.floorAt(at.x + dx * z * size, at.y + 0.75, at.z + dz * z * size); return f > at.y - 0.8 && f < at.y + 0.8 ? f : was === undefined ? at.y : clamp(was, at.y - 0.3, at.y + 0.3); };
      const hf = get(N.af[2]), hr = get(N.ar[2]), q = F.land ? 1 : Math.min(1, dt * 15); F.land = false; F.hf = clamp(lerp(F.hf, hf, q), hf - 0.3, hf + 0.3); F.hr = clamp(lerp(F.hr, hr, q), hr - 0.3, hr + 0.3); F.tf = hf - F.hf; F.tr = hr - F.hr;
    } else { F.hf = F.hr = at.y; F.tf = F.tr = 0; if (!grounded) F.land = true; }
    const slope = flat ? Math.atan2(F.hf - F.hr, N.base * size) * (1 - c01(Math.abs(c.rol) * 1.2)) * (1 - c01(c.pit * 1.4)) : 0, lift = flat ? (Math.abs(c.rol) > 0.5 || c.pit > 0.5 ? Math.max(Math.min(F.hf, F.hr), at.y) : (F.hr * N.af[2] - F.hf * N.ar[2]) / N.base) - at.y : 0; F.gr = lerp(F.gr, lift, Math.min(1, dt * 20));
    // its springs: thrown down by a landing, pushed back by a pull at the grips
    F.acc = lerp(F.acc || 0, dt > 0 ? clamp(((st.spd || 0) - (F.spd || 0)) / dt, -60, 60) : 0, Math.min(1, dt * 8)); F.spd = st.spd || 0; const vy = o.vel ? o.vel.y : 0; if (grounded && F.airT > 0.12 && flat) F.vy -= clamp(-(F.fallV || 0) * 0.11, 0, 1.3); F.airT = F.air; if (!grounded) F.fallV = vy;
    const N2 = 2; for (let i = 0; i < N2; i++) { const h = Math.min(dt, 0.05) / N2; F.vy += (-210 * (F.y + c.sq) - 15 * F.vy) * h; F.y = clamp(F.y + F.vy * h, -0.13, 0.08); }
    // turned: the way it goes, up from its ground; then its own turn, its nose, its lean
    const Q = F.Q || (F.Q = new THREE.Quaternion()), QB = F.QB || (F.QB = new THREE.Quaternion()); if (flat) QB.setFromAxisAngle(W3, by); else { const f = _b.set(Math.sin(by), 0, Math.cos(by)); const w = st.vel; if (w && Math.hypot(w[0], w[1], w[2]) > 1) F.dir = (F.dir || V()).set(w[0], w[1], w[2]).normalize(); if (F.dir) f.copy(F.dir); f.addScaledVector(up, -f.dot(up)); if (f.lengthSq() < 1e-3) f.set(0, 1, 0).addScaledVector(up, -up.y); f.normalize(); _m.makeBasis(_c.crossVectors(up, f), up, f); QB.setFromRotationMatrix(_m); }
    const lean = (st.lean || 0) * (1 - c01(Math.abs(c.rol))), pit = c.pit + slope + clamp(F.acc * 0.0022, -0.05, 0.07) + (k === 'ride' || k === 'aim' ? st.pitch || 0 : 0), buzz = (0.0018 + 0.0022 * c.fr) * Math.sin(clock * 71);
    EYE.set(-pit, c.yaw, c.rol + lean, 'YXZ'); Q.copy(QB).multiply(_q.setFromEuler(EYE));
    const X = F.X || (F.X = V()); _a.set(0, 0, c.piv).applyQuaternion(_q.setFromAxisAngle(W3, c.yaw * 0).premultiply(QB)); _b.set(0, 0, c.piv).applyQuaternion(Q); X.copy(_a).sub(_b).addScaledVector(up, c.lif + buzz); _c.set(0, 0, 1).applyQuaternion(QB); X.addScaledVector(_c, c.fwd);
    // (nothing of it under the floor)
    if (grounded) {
      let low = 0; _d.set(1, 0, 0).applyQuaternion(Q); const ax = Math.abs(_d.dot(up)), rs = Math.sqrt(Math.max(0, 1 - ax * ax)); for (const [p, r, w] of [[N.af, N.rf, 0.085], [N.ar, N.rr, 0.122]]) low = Math.min(low, _a.set(p[0], p[1], p[2]).applyQuaternion(Q).add(X).dot(up) - r * rs - w * ax);
      for (const p of PROBE) for (const q of [-1, 1]) low = Math.min(low, _a.set(p[0] * q, p[1], p[2]).applyQuaternion(Q).add(X).dot(up)); X.addScaledVector(up, -low); F.low = low;
    }
    const body = F.y * (1 - c01(c.pit)); X.addScaledVector(_a.set(0, 1, 0).applyQuaternion(Q), body);
    const wp = F.wp || (F.wp = V()); wp.copy(X).multiplyScalar(size).add(at); wp.y += F.gr;
    // what its turning does to the one on it: he comes after it
    const yw = by + c.yaw, dy = F.wyaw === null || dt <= 0 ? 0 : clamp(U.wrapAngle(yw - F.wyaw) / dt, -22, 22); F.wyaw = yw; const pv = F.pv === undefined || dt <= 0 ? 0 : clamp((pit - F.pv) / dt, -14, 14); F.pv = pit;
    const L = F.lag, LV = F.lagV, tx = clamp(dy * 0.03, -0.42, 0.42), ty = clamp(pv * 0.03 - F.acc * 0.006, -0.3, 0.3), h = Math.min(dt, 0.05); LV.x += ((tx - L.x) * 190 - LV.x * 17) * h; LV.y += ((ty - L.y) * 170 - LV.y * 16) * h; L.x = clamp(L.x + LV.x * h, -0.6, 0.6); L.y = clamp(L.y + LV.y * h, -0.5, 0.5);
    // the wheels
    const on = grounded && c.rol * c.rol < 0.4, v = (st.spd || 0) / size; F.w = on ? lerp(F.w, v / N.rr, Math.min(1, dt * 20)) : Math.max(F.w * Math.exp(-dt * 0.6), 30 * c.wh); const spin = k === 'aim' || k === 'wheelie' ? Math.max(F.w, 34) : k === 'charge' ? Math.max(F.w, 90) : F.w; F.roll += spin * dt; F.rf += (k === 'aim' ? v / N.rf : F.w * N.rr / N.rf) * dt;
    const bd = grounded ? -body : -0.055; BM.set(F.b, F.set = Object.assign(F.set || {}, { steer: clamp(-(st.steer || 0) * 0.42 * (1 - c01(v / 26) * 0.6) + (k === 'slide' || k === 'sweep' ? -s * 0.35 : 0) + (k === 'swing' ? s * 0.12 : 0), -0.5, 0.5), roll: F.roll, rf: F.rf, df: bd + (F.tf || 0) * 0.8 * (1 - c01(c.pit * 3)), dr: bd + (F.tr || 0) * 0.8, core: st.core === undefined ? 0.5 : st.core, burn: c01(c.fr - 0.3), heat: c01(0.25 + c.wh * 0.6 + v * 0.02), t: clock }));
  }
  // the one on it. J: the figure, its body's own group set with the machine; w: how far he is on it (0..1)
  const HIP = V(), TG = V(), PO = V(), bodyM = new THREE.Matrix4(), chestM = new THREE.Matrix4(), ONE = V(1, 1, 1), HQ = new THREE.Quaternion();
  function seat(F, J, o, w) {
    const c = F.cur, L = F.lag, up = c.up, b = F.b;
    let lean = c.L + L.y, sway = c.S - (F.st.lean || 0) * 0.28, tw = c.W + L.x * 1.0;
    // (no further off it than his arms are long: whatever throws him about, both hands stay on the bars)
    b.root.updateMatrixWorld(true); _m2.copy(b.root.matrixWorld).invert(); const GR = F.GR || (F.GR = [V(), V()]); J.arms.forEach((a, i) => { const g = GR[i].setFromMatrixPosition(b.grip[i ? 0 : 1].matrixWorld).applyMatrix4(_m2); g.x = -g.x; g.y += 0.016; });
    for (let it = 0; it < 6; it++) {
      _a.set(Math.sin(sway) * 0.1 * (0.4 + up), 0.888 + 0.16 * Math.min(up, 1.6), -0.345 + 0.07 * up - 0.08 * c01(lean - 0.5)); _q.setFromEuler(EYE.set(lean, tw * 0.55, -sway * 0.7, 'YXZ')); _q2.setFromEuler(EYE.set(c.B + 0.1 * lean, tw * 0.6, -sway * 0.35, 'YXZ')); let far = 0;
      J.arms.forEach((a, i) => { _b.copy(a.sh.position).applyQuaternion(_q2).add(J.chest.position).applyQuaternion(_q).add(_a); far = Math.max(far, _b.distanceTo(GR[i]) - (a.el.position.length() + 0.342)); }); if (far <= 0) break; sway *= 0.72; tw *= 0.72; if (it) lean = Math.min(0.95, lean + 0.07);
    }
    // (the hips: on the saddle, or off it over the pegs; swung out to the side he leans)
    HIP.set(-Math.sin(-sway) * 0.1 * (0.4 + up), 0.73 + 0.158 + 0.16 * Math.min(up, 1.6) - 0.025 * c01(c.L), -0.345 + 0.07 * up - 0.08 * c01(lean - 0.5) + (F.k === 'wheelie' ? -0.07 : 0)); 
    const B = J.body, C = J.chest, k = w; B.position.lerp(HIP, k); EYE.set(lean, tw * 0.55, -sway * 0.7, 'YXZ'); B.quaternion.slerp(_q.setFromEuler(EYE), k); EYE.set(c.B + 0.1 * lean, tw * 0.6, -sway * 0.35, 'YXZ'); C.quaternion.slerp(_q.setFromEuler(EYE), k);
    // the head: to where he looks, level as far as a neck goes
    { const look = U.wrapAngle(F.face), rel = clamp(-look - tw * 1.1, -1.15, 1.15), pit = F.cur.pit; EYE.set(clamp(-(lean + c.B + 0.1 * lean) * 0.82 + c.hd + pit * 0.75 - (o.pitch || 0) * 0.5, -0.85, 0.7), rel, sway * 0.7 - (F.cur.rol) * 0.45, 'YXZ'); J.head.quaternion.slerp(_q.setFromEuler(EYE), k); }
    bodyM.compose(B.position, B.quaternion, ONE); _inv.copy(bodyM).invert();
    // the feet: the ball of each on its peg, the knees out past the tank
    J.legs.forEach((l, i) => { const s = i ? 1 : -1, g = b.peg[i ? 0 : 1].position; TG.set(-g.x, g.y, g.z).applyMatrix4(_inv); PO.set(s * (0.42 + 0.5 * c01(up - 0.2) * 0.3), 0.25, 1).normalize(); PO.applyQuaternion(_q2.copy(B.quaternion).invert()); reach(l.hip, l.kn, SOLE, TG, PO, 1, k); });
    // the hands: closed on the grips wherever the bars are turned
    chestM.compose(C.position, C.quaternion, C.scale).premultiply(bodyM); _inv.copy(chestM).invert(); b.root.updateMatrixWorld(true); _m2.copy(b.root.matrixWorld).invert();
    J.arms.forEach((a, i) => { const s = i ? 1 : -1, g = b.grip[i ? 0 : 1]; TG.setFromMatrixPosition(g.matrixWorld).applyMatrix4(_m2); TG.x = -TG.x; TG.y += 0.016; TG.applyMatrix4(_inv); PO.set(s * (0.8 - 0.4 * c01(Math.abs(sway) * 1.6)), -0.72 + 0.35 * c01(c.L) - 0.4 * c01(Math.abs(sway) * 1.6), -0.35).normalize(); HQ.copy(B.quaternion).multiply(C.quaternion).invert(); PO.applyQuaternion(HQ); reach(a.sh, a.el, PALM, TG, PO, -1, k);
      // (the wrist: the fingers over the bar and down in front of it)
      HQ.copy(B.quaternion).multiply(C.quaternion).multiply(a.sh.quaternion).multiply(a.el.quaternion).invert(); EYE.set(-1.05, 0, -s * 0.16, 'YXZ'); a.hand.quaternion.slerp(_q.copy(HQ).multiply(_q2.setFromEuler(EYE)), k * 0.75); });
    F.J = J;
    // (your own, while the eye is still in his head)
    const near = F.mine && G.camera && F.wp ? G.camera.position.distanceTo(_a.set(F.wp.x, F.wp.y + 1.5, F.wp.z)) : 99, high = F.st && (F.st.k === 'hover' || F.st.k === 'rise');
    F.close = (high && near < 2.9) || (!!F.mine && !!G.Bike && !!G.Bike.veil && G.Bike.veil()); J.body.visible = !F.close && near > 1.3 && (!F.mine || G.avatar.tpK === undefined || G.avatar.tpK > 0.3);
  }
  // put the two in the figure's own root: o.root, o.pos, o.yaw
  function place(F, o) {
    const r = o.root, sz = o.size || 1, b = F.b; if (b.root.parent !== r) r.add(b.root); b.root.visible = !F.close; r.updateMatrixWorld(true); _q.copy(r.quaternion).invert(); b.root.quaternion.copy(_q).multiply(F.Q); b.root.position.copy(F.wp).sub(r.position).applyQuaternion(_q).divideScalar(sz); b.root.scale.setScalar(F.cur.sc);
    F.face = U.wrapAngle(o.yaw + Math.PI - (F.wyaw === null ? o.yaw + Math.PI : F.wyaw));
  }
  const unseat = (J, t) => { if (!J || !J.body) return; J.body.visible = true; const g = J.body.parent; g.position.set(0, 0, 0); g.quaternion.identity(); if (t) return; for (const a of J.arms) a.hand.rotation.set(0, 0, 0); for (const q of [J.head]) q.rotation.set(0, 0, 0); };
  BF.ride = function (J, root, st, o, dt) {
    let F = J._bike; if (!F) { F = J._bike = BF.take(); F.J = J; F.cur = Object.assign({}, P0); F.mix = 1; F.from = null; F.k = ''; F.wyaw = null; F.pv = undefined; F.y = F.vy = 0; F.up.set(0, 1, 0); F.land = true; F.lag.set(0, 0, 0); F.lagV.set(0, 0, 0); F.on = 0; F.gone = null; F.hand = 0; F.spd = st.spd || 0; F.gr = 0; figs.add(F); }
    o.root = root; F.o = o; F.st = st; F.seen = clock; F.mine = !!o.mine; F.who = o.who; F.size = o.size || 1; F.vel = o.vel;
    if (st.k === 'off') return leave(F, J, st, o, dt);
    if (F.gone) { F.gone = null; F.from = null; F.mix = 1; }
    stand(F, st, o, dt); place(F, o); const turned = J.body.parent; F.hand = Math.min(1, F.hand + dt / 0.16); const w = ss(F.hand);
    turned.position.copy(F.b.root.position).multiplyScalar(w); turned.quaternion.identity().slerp(F.b.root.quaternion, w); seat(F, J, o, w);
    for (const g of [J.gun, J.hold, J.gH && J.gH.w, J.gH && J.gH.sg]) if (g) g.visible = false; F.hid = true; fireOf(F, dt); F.begun = false; return true;
  };
  const show = (F, J) => { if (!F.hid) return; F.hid = false; for (const g of [J.gun, J.hold, J.gH && J.gH.w]) if (g) g.visible = true; };
  // got off: it runs on without him a little way and burns up; he lands on his feet
  function leave(F, J, st, o, dt) {
    if (!F.gone) { F.gone = { t: 0, p: F.wp ? F.wp.clone() : o.pos.clone(), v: Math.min(13, (F.spd || 0) * 0.9 + 3), y: F.wyaw === null ? o.yaw + Math.PI : F.wyaw, c0: Object.assign({}, F.cur) }; show(F, J); if (F.mine) VX.bikeOff(o.pos); }
    const g = F.gone; g.t += dt; const u = c01(g.t / 0.32), b = F.b; g.p.x += Math.sin(g.y) * g.v * dt; g.p.z += Math.cos(g.y) * g.v * dt; F.hand = Math.max(0, F.hand - dt / 0.14); const w = ss(F.hand);
    if (F.Q) { const r = o.root; _q2.setFromEuler(EYE.set(-0.55 * ss(u) - F.cur.pit * (1 - u), g.y, F.cur.rol * (1 - u) + 0.35 * u, 'YXZ')); F.Q.copy(_q2); F.wp.copy(g.p); F.wp.y += 0.35 * ss(u) * (o.size || 1); r.updateMatrixWorld(true); _q.copy(r.quaternion).invert(); b.root.quaternion.copy(_q).multiply(F.Q); b.root.position.copy(F.wp).sub(r.position).applyQuaternion(_q).divideScalar(o.size || 1); b.root.scale.setScalar(Math.max(0.01, 1 - 0.55 * u * u)); b.root.visible = u < 1; }
    F.cur.fr = 1.5 * (1 - u); F.cur.wh = 1.5 * (1 - u * 0.5);
    const turned = J.body.parent; if (w > 0) { turned.position.y = 0.3 * w; turned.position.x = turned.position.z = 0; turned.quaternion.identity(); for (const l of J.legs) { l.hip.rotation.x = lerp(l.hip.rotation.x, -0.9, w); l.kn.rotation.x = lerp(l.kn.rotation.x, 1.3, w); } J.body.rotation.x = lerp(J.body.rotation.x, 0.3, w); } else unseat(J, true);
    for (const a of J.arms) a.hand.quaternion.slerp(_q.identity(), Math.min(1, dt * 16)); if (u < 1 && Math.random() < dt * 90) lick(_a.copy(F.wp).add(_b.set(rnd(-0.5, 0.5), rnd(0.2, 1), rnd(-0.8, 0.8))), 0.5, 0.35); fireOf(F, dt); return false;
  }
  // put away: nothing of the ride is left on the figure
  function drop(F) { const J = F.J; figs.delete(F); if (J) { J._bike = null; unseat(J); show(F, J); } F.J = null; const r = F.b.root; r.visible = false; if (r.parent) r.parent.remove(r); unlamp(F); if (F.snd) { F.snd.stop(); F.snd = null; } F.trail = null; if (spare.length < 3) spare.push(F); else BM.dispose(F.b); }

  BF.pose = function (J, P, dt) {
    const st = P.bike; if (!st || P.dead) { if (J && J._bike) drop(J._bike); return false; }
    st.wide = !!(P.buffs && P.buffs.get('rd_wide'));
    return BF.ride(J, G.avatar.root, st, Object.assign(mineO, { pos: P.pos, yaw: P.yaw, pitch: P.pitch, vel: P.vel, size: P.size || 1, who: P, mine: true, air: !P.grounded && !(st.up && st.up[1] < 0.9) && !(P.coyote > 0.02) }), dt);
  };
  const mineO = {};
  BF.other = function (rp, B, J, dt) { if (rp.cls === 'rider') BF.expect = true;
    const st = BF.step ? BF.step(rp, dt) : rp.bike; if (!st || rp.dead) { if (J._bike) drop(J._bike); return false; }
    const r = BF.ride(J, B.root, st, Object.assign(B.bikeO || (B.bikeO = {}), { pos: rp.pos, yaw: rp.yaw, pitch: rp.pitch, vel: rp.vel, size: rp.sz || 1, who: rp, mine: false, air: !rp.gnd && !(st.up && st.up[1] < 0.9) }), dt); if (r || B.bikeH) for (const g of [B.gun, B.wpn, B.held]) if (g && g.isObject3D) g.visible = !r; B.bikeH = r; return r;
  };

  // ================================================================ the fire: its light is its own, drawn over what is behind it, thin enough to see through
  const TIME = { value: 0 }, FOG = { value: 0.02 }; { const f0 = VX.setFog; if (f0) VX.setFog = function (c, d) { FOG.value = d; return f0.apply(VX, arguments); }; }
  const NOI = `float h(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }`;
  const mat = (vs, fs, u, o) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uT: TIME, uFogD: FOG }, u || {}), vertexShader: vs, fragmentShader: 'uniform float uT; uniform float uFogD; varying vec2 vU; varying float vD; varying float vN; varying vec2 vK;\n' + NOI + fs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }, o || {}));
  const VSI = 'attribute vec2 aK; varying vec2 vU; varying float vD; varying float vN; varying vec2 vK; void main() { vU = uv; vK = aK; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; vec3 q = normalize(normalMatrix * mat3(instanceMatrix) * normal); vN = abs(dot(q, normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }';
  const VSM = 'varying vec2 vU; varying float vD; varying float vN; varying vec2 vK; void main() { vU = uv; vK = vec2(1.0, 0.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; vec3 q = normalize(normalMatrix * normal); vN = abs(dot(q, normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }';
  const FOGK = ' * exp(-uFogD * uFogD * vD * vD)';
  // ---- a tongue of fire: a strip along a bent line, turned to the eye, drawn as fire is: torn at its edge, deep red at the skin and at the tip, pale at
  // the heart; what is behind it is dimmed by how thick it is (before snow or a lit wall it is still fire). All of them on all machines are one draw
  const LQ = () => (window.G_MOBILE || (G.save && G.save.data.settings.quality === 'low') ? 0.5 : G.save && G.save.data.settings.quality === 'med' ? 0.75 : 1);
  const COVER = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const RAMP = 'vec3 ramp(float k) { return mix(vec3(0.42, 0.014, 0.001), vec3(1.5, 0.17, 0.006), smoothstep(0.0, 0.45, k)) + vec3(1.0, 0.62, 0.04) * smoothstep(0.42, 0.8, k) + vec3(0.5, 0.95, 0.5) * smoothstep(0.78, 1.0, k); }\n';
  const TGV = `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec2 vQ; varying float vD; varying vec2 vS;
    void main() { float y = position.y; vec3 p = mix(mix(iA.xyz, iB.xyz, y), mix(iB.xyz, iC.xyz, y), y), t = mix(iB.xyz - iA.xyz, iC.xyz - iB.xyz, y); vec3 mv = (viewMatrix * vec4(p, 1.0)).xyz, tv = mat3(viewMatrix) * t, sd = cross(tv, normalize(mv)); float l = length(sd); sd = l > 1e-4 ? sd / l : vec3(1.0, 0.0, 0.0);
      mv += sd * position.x * iA.w; vQ = position.xy; vD = -mv.z; vS = vec2(iB.w, iC.w); gl_Position = projectionMatrix * vec4(mv, 1.0); }`;
  const TGF = 'uniform float uT; uniform float uFogD; varying vec2 vQ; varying float vD; varying vec2 vS;\n' + NOI + RAMP + `void main() { float x = vQ.x, y = vQ.y, s = vS.y, a = n(vec2(x * 1.3 + s, y * 2.0 - uT * 2.9 + s)), b = n(vec2(x * 4.6 - s, y * 3.4 - uT * 5.2)), c = n(vec2(x * 11.0 + s * 2.0, y * 6.0 - uT * 9.0));
      float xx = x + (a - 0.5) * 1.15 * y + (b - 0.5) * 0.5 * y, w = 0.86 * sqrt(smoothstep(-0.03, 0.26, y)) * pow(max(1.0 - y, 0.0), 0.7), d = 1.0 - abs(xx) / max(w, 0.02), q = b * 0.58 + c * 0.42;
      float body = smoothstep(0.0, 0.3, d - (1.0 - q) * (0.22 + 1.05 * y)), heat = clamp(d * 0.95 - y * 0.7 + (q - 0.5) * 1.15 + 0.06, 0.0, 1.0), l = body * min(vS.x, 1.0) * exp(-uFogD * uFogD * vD * vD) * smoothstep(0.5, 1.9, vD);
      gl_FragColor = vec4(ramp(heat * (0.75 + 0.25 * vS.x)) * l * 0.9, l * 0.84); }`;
  const MAXG = 460; let tgs = null, ng = 0;
  function tongues() {
    if (tgs) return tgs; const g = new THREE.InstancedBufferGeometry(), P = [], I = [], R = 7; for (let i = 0; i <= R; i++) P.push(-1, i / R, 0, 1, i / R, 0); for (let i = 0; i < R; i++) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    const ia = () => new THREE.InstancedBufferAttribute(new Float32Array(MAXG * 4), 4).setUsage(THREE.DynamicDrawUsage), at = ['iA', 'iB', 'iC'].map((k) => { const a = ia(); g.setAttribute(k, a); return a; }); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial(Object.assign({ uniforms: { uT: TIME, uFogD: FOG }, vertexShader: TGV, fragmentShader: TGF, transparent: true, depthWrite: false, side: THREE.DoubleSide }, COVER))); o.frustumCulled = false; o.renderOrder = 4; o.userData.fx = true; return (tgs = { o, g, at });
  }
  // from p, by m, to e; w half its width, k how strong, s its own seed
  const tongue = (p, m, e, w, k, s) => { if (ng >= MAXG || k < 0.03) return; const [A, B, C] = tongues().at, i = ng++; A.setXYZW(i, p.x, p.y, p.z, w); B.setXYZW(i, m.x, m.y, m.z, k); C.setXYZW(i, e.x, e.y, e.z, s % 50); };
  const hs = (i) => { const q = Math.sin(i * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
  // tongues let go of: along the line it has run, off an iron that strikes, round a blast. Each stands where it was lit and burns out
  const WKN = 150, WK = []; let wkI = 0;
  const light = (p, up, h, life, k, v, wd) => { let w = WK[wkI]; if (!w) w = WK[wkI] = { p: V(), u: V(), v: V() }; wkI = (wkI + 1) % WKN; w.p.copy(p); w.u.copy(up); if (v) w.v.copy(v); else w.v.set(0, 0, 0); w.h = h; w.wd = wd; w.t = clock; w.life = life; w.k = k; w.s = Math.random() * 50; };
  const _g = V(), _h = V(), _i = V(), _j = V();
  function burning() { for (const w of WK) { const u = (clock - w.t) / w.life; if (!(u >= 0 && u < 1)) continue; const h = w.h * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.12))) * (1 - 0.35 * u); _g.copy(w.p).addScaledVector(w.v, w.life * (1 - Math.exp(-2.5 * u)) * 0.4).addScaledVector(w.u, -0.14 * h); _h.copy(_g).addScaledVector(w.u, h * 0.5); _i.copy(_g).addScaledVector(w.u, h).addScaledVector(w.v, -0.03 * h); tongue(_g, _h, _i, h * (w.wd || 0.34), w.k * (1 - u * u), w.s); } }
  // the light of it all on what stands round it: one of the field's own lamps (world.js LightPool takes the nearest of them), carried along
  const LAMP = { col: '#ff7a24', range: 10 };
  function lampOf(F, k) {
    const w = G.world; if (!w || !w.lightSources) return; let L = F.lamp; if (L && F.lampW !== w) L = F.lamp = null;
    if (!L) { L = F.lamp = { pos: V().copy(F.wp), color: LAMP.col, intensity: 0, range: LAMP.range, flame: 0, emit: false, ph: 0, prio: F.mine ? 4 : 1, steady: true, bike: true }; F.lampW = w; w.lightSources.push(L); }
    // (behind it and over its tail: it falls on the back of the rider, on the fender and on the ground; slow in its changes, never a flicker)
    _g.set(0, 0, -1.6).applyQuaternion(F.Q); L.pos.copy(F.wp).add(_g).addScaledVector(F.up, 0.85); L.intensity = k * (1 + 0.07 * Math.sin(clock * 7.3) + 0.05 * Math.sin(clock * 12.1)); L.range = LAMP.range * (0.85 + 0.15 * Math.min(2, k / 6));
  }
  const unlamp = (F) => { const L = F.lamp; if (!L) return; L.intensity = 0; const l = F.lampW && F.lampW.lightSources, i = l ? l.indexOf(L) : -1; if (i >= 0) l.splice(i, 1); F.lamp = F.lampW = null; };
  // ---- from the pipes: a torn sleeve of fire with a white root. vK: (how strong, its own seed). All the pipes of all the machines are one draw
  const PIPE = `void main() { float y = 1.0 - vU.y, a = vU.x * 8.0; float q = n(vec2(a + vK.y, y * 4.0 - uT * 11.0)) * 0.6 + n(vec2(a * 2.0, y * 9.0 - uT * 21.0 + vK.y)) * 0.4, b = smoothstep(1.0, 0.2, y + (q - 0.5) * 1.1 * y);
    float l = b * smoothstep(0.0, 0.6, vN) * vK.x${FOGK}; vec3 c = mix(vec3(1.25, 0.72, 0.3), vec3(0.95, 0.17, 0.02), smoothstep(0.0, 0.55, y + (q - 0.5) * 0.4)); c = mix(vec3(1.9, 1.35, 0.6), c * vec3(1.25, 0.9, 0.5), smoothstep(0.0, 0.3, y)); gl_FragColor = vec4(c * l, l * 0.6); }`;
  // ---- about a tyre: tongues that stand out of its tread and lean back from the way it turns
  const TYRE = `void main() { float y = vU.y, a = vU.x; float q = n(vec2(a * 26.0 + uT * 9.0 + y * 3.0, y * 2.2 - uT * 3.4 + vK.y)) * 0.62 + n(vec2(a * 54.0 + uT * 15.0 + y * 5.0, y * 4.0 - uT * 6.0)) * 0.38;
    float b = smoothstep(y * 1.05, y * 1.05 + 0.28, q * (0.78 + 0.5 * vK.x)) * smoothstep(0.0, 0.05, y) * (1.0 - y * 0.6), l = b * min(1.0, vK.x * 1.3)${FOGK}; vec3 c = mix(vec3(1.2, 0.58, 0.18), vec3(0.85, 0.13, 0.015), smoothstep(0.05, 0.6, y)); gl_FragColor = vec4((c * vec3(1.25, 0.8, 0.5) + vec3(0.7, 0.45, 0.06) * smoothstep(0.2, 0.0, y)) * l, l * 0.55); }`;
  const MAXM = 8, MAXF = MAXM * 4, MAXT = MAXM * 6; let inst = null;
  function instances() {
    if (inst) return inst; const mk = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage)); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.renderOrder = 3; o.userData.fx = true; return o; };
    const pg = new THREE.LatheGeometry([[0.03, 0], [0.056, -0.06], [0.07, -0.18], [0.064, -0.42], [0.04, -0.72], [0.004, -1]].map((p) => new THREE.Vector2(p[0], p[1])), 10); { const u = pg.attributes.uv, y = pg.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, 1 + y.getY(i)); }
    // (a fan about the axle, seen from the side; a cowl over the tread, seen from behind)
    const ring = (flat) => { const P = [], uv = [], nn = [], I = [], A = 48, R = flat ? 3 : 2; for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) { const a = i / A * TAU, v = j / R, r = 1 + v * 0.46, x = flat ? 0 : (v * 2 - 1) * 0.3, rr = flat ? r : 1.0 + 0.34 * v * 0 + 0.02; P.push(x, Math.sin(a) * rr, Math.cos(a) * rr); nn.push(flat ? 1 : 0, flat ? 0 : Math.sin(a), flat ? 0 : Math.cos(a)); uv.push(i / A, v); } for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const q = i * (R + 1) + j; I.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); return g; };
    return (inst = { pipe: mk(pg, mat(VSI, PIPE, null, COVER), MAXF), tyre: mk(ring(true), mat(VSI, TYRE, null, COVER), MAXT) });
  }
  const lick = (p, s, v, d) => { G.fx.flame.spawn(p.x, p.y, p.z, (d ? d.x : 0) + rnd(-0.5, 0.5), (d ? d.y : 0) + rnd(0.5, 1.6), (d ? d.z : 0) + rnd(-0.5, 0.5), v * rnd(0.7, 1.3), s * rnd(0.7, 1.2), 0.04, 1.15, 0.5, 0.14, 0.8, -1.2, 2); };
  let nf = 0, nt = 0; const ZERO = V(), _p = V(), _s = V(), _w = V(), _x = V();
  // the tongues that stand on the machine itself: on both its tyres, from the pipes, out of the engine past his knees, off the tail
  const _ax = V(), _e1 = V(), _e2 = V(), _n = V(), _bk = V(), _c0 = V();
  function blaze(F, K, H, C, sz) {
    const b = F.b, q = LQ() * (F.mine ? 1 : 0.7), up = F.up, v = F.vel || ZERO, id = F.b.root.id * 3.1, sp = Math.min(22, v.length ? v.length() : 0); _bk.set(v.x, v.y, v.z).multiplyScalar(-0.026); if (_bk.length() > 0.5) _bk.setLength(0.5); _ax.set(0, 0, 1).applyQuaternion(F.Q);
    [[b.wr, N.rr, 0.125, 21, 1], [b.wf, N.rf, 0.088, 17, 0.9]].forEach(([w, R, hw, n0, kk], j) => {
      w.matrixWorld.decompose(_c0, _q, _s); _n.set(1, 0, 0).applyQuaternion(_q); _e1.copy(up).addScaledVector(_n, -up.dot(_n)); if (_e1.lengthSq() < 0.08) _e1.copy(_ax).addScaledVector(_n, -_ax.dot(_n)); _e1.normalize(); _e2.crossVectors(_n, _e1); const n = Math.round(n0 * q);
      for (let i = 0; i < n; i++) { const rate = 1.5 + 0.9 * hs(i + j * 40) + H * 0.6, ph = clock * rate + hs(i * 3 + j * 17), cy = Math.floor(ph), u = ph - cy, r = hs(cy * 1.7 + i * 9.3 + j * 31 + id), side = i % 2 ? 1 : -1, a = ((i + r) / n) * TAU - u * Math.min(1.1, sp * 0.06), env = Math.sin(Math.PI * Math.pow(u, 0.7)), low = 0.5 - 0.5 * Math.cos(a), h = sz * (0.36 + 0.34 * H) * (0.55 + 0.6 * r) * (0.4 + 0.6 * env) * (1 - 0.35 * low) * (0.7 + 0.3 * C);
        _h.copy(_e1).multiplyScalar(Math.cos(a)).addScaledVector(_e2, Math.sin(a)); _g.copy(_c0).addScaledVector(_h, R * sz * 0.95).addScaledVector(_n, side * hw * sz * (0.35 + 0.75 * hs(i + 5))); _i.copy(_h).multiplyScalar(0.55 * h).addScaledVector(up, 0.25 * h); _j.copy(_g).add(_i); _i.copy(_g).addScaledVector(_h, 0.35 * h).addScaledVector(up, 0.85 * h).addScaledVector(_bk, h * 1.5); tongue(_g, _j, _i, h * 0.36, kk * Math.min(1, env * 1.3) * (0.7 + 0.3 * H) * (0.45 + 0.55 * C), i * 3.7 + cy * 1.3); } });
    // (the pipes: a root that holds still, a tail that is thrown about and rises)
    const pn = q > 0.6 ? 3 : 1; b.noz.forEach((o, i) => { o.matrixWorld.decompose(_g, _q, _s); _h.set(0, -1, 0).applyQuaternion(_q); for (let j = 0; j < pn; j++) { const s = i * 7.7 + j * 13.3 + id, w1 = Math.sin(clock * (5.1 + j) + s), w2 = Math.cos(clock * (4.3 + j * 1.3) + s * 1.7), L = sz * (0.2 + 0.72 * K) * (1 - 0.2 * j + 0.1 * w1); _j.copy(_g).addScaledVector(_h, L * 0.5); _i.copy(_g).addScaledVector(_h, L * (0.92 + 0.1 * j)).addScaledVector(up, L * (0.14 + 0.16 * j + 0.06 * w2)).addScaledVector(_bk, L * 0.7); _i.addScaledVector(_n.set(1, 0, 0).applyQuaternion(F.Q), L * 0.1 * w1); tongue(_g, _j, _i, sz * (0.07 + 0.065 * K) * (1 + 0.3 * j), (0.95 - 0.18 * j) * (0.6 + 0.4 * C), s); } });
    // (out of the engine along both flanks; off the end of the fender)
    const en = q > 0.6 ? 4 : 2; for (let i = 0; i < en * 2; i++) { const s = i % 2 ? 1 : -1, ph = clock * (1.7 + 0.5 * hs(i + 70)) + hs(i + 90), cy = Math.floor(ph), u = ph - cy, r = hs(cy * 2.3 + i * 5.1 + id), env = Math.sin(Math.PI * Math.pow(u, 0.75)), h = sz * (0.22 + 0.2 * r + 0.16 * K) * (0.5 + 0.5 * C); _g.set(s * 0.13 * sz, (0.5 + 0.22 * r) * sz, (0.42 - 0.5 * hs(cy + i * 3.3)) * sz).applyQuaternion(F.Q).add(F.wp); _n.set(s, 0, 0).applyQuaternion(F.Q); _j.copy(_g).addScaledVector(_n, h * 0.24).addScaledVector(up, h * 0.3).addScaledVector(_ax, -h * 0.25); _i.copy(_g).addScaledVector(_n, h * 0.2).addScaledVector(up, h * 0.75).addScaledVector(_ax, -h * 0.5).addScaledVector(_bk, h * 1.6); tongue(_g, _j, _i, h * 0.27, env * (0.4 + 0.5 * C), i * 5.3 + cy); }
    const tn = Math.round((3 + 4 * c01(K - 0.9)) * q); for (let i = 0; i < tn; i++) { const s = (i + 0.5) / tn * 2 - 1, w1 = Math.sin(clock * (4.1 + i * 0.6) + i * 2.1), L = sz * (0.26 + 0.62 * c01(K - 0.5)) * (1 + 0.16 * w1) * (1 - 0.3 * Math.abs(s)); _g.set(s * 0.12 * sz, 0.52 * sz, -1.2 * sz).applyQuaternion(F.Q).add(F.wp); _j.copy(_g).addScaledVector(_ax, -L * 0.45).addScaledVector(up, L * 0.14); _i.copy(_g).addScaledVector(_ax, -L * 0.95).addScaledVector(up, L * (0.42 + 0.1 * w1)).addScaledVector(_bk, L * 0.5); tongue(_g, _j, _i, L * 0.2, 0.75 * (0.5 + 0.5 * C), i * 9.1 + id); }
  }
  // what burns on one machine this frame, and what it leaves behind it. It burns as it stands, too; more with its speed, more in a blow, and by how
  // full its heart is (C: at the last of it embers and short tongues, full: white at the root)
  function fireOf(F, dt) {
    const c = F.cur, b = F.b, I = instances(), st = F.st, K0 = F.fk === undefined ? (F.fk = c.fr) : (F.fk = lerp(F.fk, c.fr, Math.min(1, dt * 16))), H0 = (F.hk = lerp(F.hk || 0, c.wh, Math.min(1, dt * 12))), core = st.core === undefined ? 0.5 : c01(st.core), C = (F.ck = lerp(F.ck === undefined ? core : F.ck, core, Math.min(1, dt * 5))), gone = st.k === 'off' ? c01(K0 / 1.5) : 1;
    const K = Math.min(1.9, (0.3 + K0 * 1.08) * (0.52 + 0.48 * C)) * gone, H = Math.min(1.5, (0.34 + H0 * 0.95) * (0.58 + 0.42 * C)) * gone; if (F.wp && F.Q) lampOf(F, (1.9 + 1.8 * C + 2.4 * c01(K0 - 0.3)) * gone); if (!b.root.visible) return; b.root.updateMatrixWorld(true); const sz = F.size * c.sc;
    b.noz.forEach((o, i) => { if (nf >= MAXF || K < 0.04) return; o.matrixWorld.decompose(_p, _q, _s); const j = 1 + 0.1 * Math.sin(clock * 23 + i * 1.7), idle = 1; _s.set(1, 1, 1).multiplyScalar(sz * (0.72 + 0.3 * K)); _s.y = sz * (0.1 + 0.62 * K) * j * idle; _m.compose(_p, _q, _s); I.pipe.setMatrixAt(nf, _m); I.pipe.geometry.attributes.aK.setXY(nf, Math.min(1.1, 0.35 + 0.6 * K), i * 7.3 + F.b.root.id); nf++; });
    if (H > 0.12) for (const [w, r, hw] of [[b.wf, N.rf, 0.07], [b.wr, N.rr, 0.105]]) for (const x of [-hw, hw]) { if (nt >= MAXT) break; w.matrixWorld.decompose(_p, _q, _s); _p.add(_x.set(x * sz, 0, 0).applyQuaternion(_q)); _s.set(sz, sz * r * 0.985, sz * r * 0.985); _m.compose(_p, _q, _s); I.tyre.setMatrixAt(nt, _m); I.tyre.geometry.attributes.aK.setXY(nt, Math.min(1.15, H * (w === b.wf ? 0.8 : 1)), x * 90 + F.b.root.id); nt++; }
    blaze(F, K, H, C, sz);
    if (st.k === 'off') return;
    // sparks and tongues off the tread, smoke under a wheel that spins or slides
    const v = F.vel || ZERO, sp = st.spd || 0, up = F.up, gr = F.air <= 0, dens = F.mine ? 1 : 0.55; F.sm += dt * dens * ((H0 > 0.3 ? 34 * H0 : 0) + (gr && sp > 3 ? 7 + 9 * C : 2));
    // embers that come off it and are carried up and away
    F.em = (F.em || 0) + dt * dens * (9 + 15 * C + 22 * c01(K0 - 0.5)); while (F.em > 1) { F.em--; _p.set(rnd(-0.26, 0.26), rnd(0.25, 0.95), rnd(-1.15, 1)).multiplyScalar(sz).applyQuaternion(F.Q).add(F.wp); G.fx.streak.spawn(_p.x, _p.y, _p.z, v.x * 0.45 + rnd(-0.7, 0.7), v.y * 0.4 + rnd(0.7, 2.3), v.z * 0.45 + rnd(-0.7, 0.7), rnd(0.45, 1), rnd(0.008, 0.014), 2.6, 0.95, 0.16, -0.9, 1.1, 0.035); }
    while (F.sm > 1) { F.sm--; const back = Math.random() < 0.62; (back ? b.wr : b.wf).getWorldPosition(_p); _p.addScaledVector(up, -(back ? N.rr : N.rf) * sz * (gr ? 0.9 : rnd(-1, 1))); _p.x += rnd(-0.1, 0.1); _p.z += rnd(-0.1, 0.1); _w.set(v.x * 0.35, v.y * 0.3, v.z * 0.35).addScaledVector(up, rnd(0.3, 1.4)); if (Math.random() < 0.4) lick(_p, 0.42 + 0.26 * H, 0.13, _w); if (Math.random() < 0.75 * H) G.fx.streak.spawn(_p.x, _p.y, _p.z, v.x * 0.4 + rnd(-2, 2), rnd(0.6, 3), v.z * 0.4 + rnd(-2, 2), rnd(0.2, 0.45), 0.012, 1.7, 0.7, 0.18, 7, 0.8, 0.03); }
    const skid = (st.k === 'slide' || st.k === 'sweep' || (st.k === 'aim' && sp < 9)) && gr; if (skid) { F.wm += dt * 26 * dens; while (F.wm > 1) { F.wm--; b.wr.getWorldPosition(_p); _p.addScaledVector(up, -0.3 * sz); const g = rnd(0.3, 0.42); G.fx.norm.spawn(_p.x + rnd(-0.3, 0.3), _p.y, _p.z + rnd(-0.3, 0.3), v.x * 0.15 + rnd(-0.7, 0.7), rnd(0.2, 0.8), v.z * 0.15 + rnd(-0.7, 0.7), rnd(0.4, 0.8), 0.15, rnd(0.6, 1), g, g * 0.96, g * 0.9, 0.26, -0.2, 2); if (st.k !== 'aim' && Math.random() < 0.7) { _p.set(rnd(-0.3, 0.3), 0, rnd(-0.6, 0.6)).add(F.wp); G.fx.streak.spawn(_p.x, _p.y + 0.05, _p.z, v.x * 0.5 + rnd(-3, 3), rnd(0.5, 3.4), v.z * 0.5 + rnd(-3, 3), rnd(0.15, 0.4), 0.012, 2, 1.1, 0.4, 12, 0.6, 0.03); } } }
    // the line it burns along the ground
    if (gr && !skid && (st.full || st.k === 'charge' || (st.k === 'land' && st.t < 0.1) || (sp > 2.5 && /^(ride|aim|wheelie)$/.test(st.k))) || gr && st.k === 'slide') { b.wr.getWorldPosition(_p); _p.addScaledVector(up, -N.rr * sz + 0.018 - 0.0); if (up.y > 0.9) { const f = BF.floorAt(_p.x, _p.y + 0.5, _p.z); if (f > _p.y - 0.6) _p.y = f + 0.02; } burnTo(F, _p, up, st.k === 'charge' ? 1.35 : st.k === 'slide' ? 0.7 : st.full ? 1.05 : 0.5 + 0.35 * C);
      // (low flames that stand on it a moment)
      F.wkd = (F.wkd || 0) + sp * dt; const gap = (st.full || st.k === 'charge' ? 0.2 : 0.26) / (LQ() * dens); for (let i = 0; F.wkd > gap && i < 4; i++) { F.wkd -= gap; if (i === 3) F.wkd = 0; _p.addScaledVector(_w.set(v.x, v.y, v.z).normalize(), i ? -gap : 0); _p.x += rnd(-0.1, 0.1) * sz; _p.z += rnd(-0.1, 0.1) * sz; light(_p, up, sz * (st.k === 'charge' ? 0.75 : st.full ? 0.5 : 0.24 + 0.14 * C) * rnd(0.5, 1.35), (st.k === 'charge' ? 0.6 : st.full ? 0.5 : 0.42) * rnd(0.7, 1.2), 0.9, null, 0.55); } } else F.trail = null;
    if (st.k === 'swing' || st.k === 'sweep') { swath(F, st);
      // (fire torn off both its wheels as it is thrown round)
      if (st.k === 'swing' ? st.t > SWA - 0.02 && st.t < SWB + 0.04 : st.t < 0.44) { F.tq = (F.tq || 0) + dt * 85 * dens * LQ(); while (F.tq > 1) { F.tq--; (Math.random() < 0.7 ? b.wf : b.wr).getWorldPosition(_p); _p.x += rnd(-0.35, 0.35); _p.y += rnd(-0.2, 0.35); _p.z += rnd(-0.35, 0.35); light(_p, up, rnd(0.45, 0.9) * sz, rnd(0.18, 0.34), 1); } } }
    voice(F, dt, sp, K0);
    if ((st.k === 'charge' || st.k === 'fall' || (st.k === 'hook' && sp > 10)) && F.b.root.visible) cone(F, st);
  }

  // ---- the burnt line: a strip laid on the ground, glowing then black, gone within a second and a half. One strip for all
  const TN = 260; let tr = null;
  const TRF = `uniform float uNow; void main() { float x = abs(vU.x * 2.0 - 1.0), age = uNow - vK.x, q = n(vec2(vU.x * 7.0, vU.y * 5.0)), e = smoothstep(1.0, 0.55, x + (q - 0.5) * 0.5);
    float hot = exp(-age * 3.6) * vK.y, dark = smoothstep(1.5, 0.5, age) * min(1.0, vK.y); float fg = exp(-uFogD * uFogD * vD * vD); vec3 c = (mix(vec3(0.9, 0.06, 0.002), vec3(1.5, 0.36, 0.02), smoothstep(0.35, 1.0, hot * (0.5 + q))) + vec3(0.8, 0.5, 0.08) * smoothstep(0.8, 1.2, hot * (0.5 + q))) * hot * e * (0.12 + 1.3 * q * q);
    gl_FragColor = vec4(c * fg, e * dark * 0.62 * fg); }`;
  function strip() {
    if (tr) return tr; const g = new THREE.BufferGeometry(), P = new Float32Array(TN * 4 * 3), A = new Float32Array(TN * 4 * 2), uv = new Float32Array(TN * 4 * 2), I = []; for (let i = 0; i < TN; i++) { const k = i * 4; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8); A.fill(-99, i * 8, i * 8 + 8); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(A, 2).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I);
    const m = mat('attribute vec2 aA; varying vec2 vU; varying float vD; varying float vN; varying vec2 vK; void main() { vU = uv; vK = aA; vN = 1.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }', TRF, { uNow: { value: 0 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; o.visible = false; o.userData.fx = true; return (tr = { o, i: 0, last: -99, L: 0 });
  }
  function burnTo(F, p, up, k) {
    const S = strip(), q = F.trail, w = 0.14 * F.size * (k > 1.2 ? 1.5 : 1); if (!q) { F.trail = { p: p.clone(), x: null }; return; } const d = _w.copy(p).sub(q.p), l = d.length(); if (l < 0.22) return; if (l > 4) { F.trail = { p: p.clone(), x: null }; return; } const x = _x.crossVectors(d.divideScalar(l), up).normalize(), P = S.o.geometry.attributes.position, A = S.o.geometry.attributes.aA, U2 = S.o.geometry.attributes.uv, b = S.i * 4, x0 = q.x || x; S.L = (S.L + l) % 1000;
    P.setXYZ(b, q.p.x - x0.x * w, q.p.y - x0.y * w, q.p.z - x0.z * w); P.setXYZ(b + 1, q.p.x + x0.x * w, q.p.y + x0.y * w, q.p.z + x0.z * w); P.setXYZ(b + 2, p.x - x.x * w, p.y - x.y * w, p.z - x.z * w); P.setXYZ(b + 3, p.x + x.x * w, p.y + x.y * w, p.z + x.z * w);
    for (let i = 0; i < 4; i++) { A.setXY(b + i, clock, k); U2.setXY(b + i, i % 2, S.L - (i < 2 ? l : 0)); } P.needsUpdate = A.needsUpdate = U2.needsUpdate = true; S.i = (S.i + 1) % TN; S.last = clock; F.trail = { p: p.clone(), x: x.clone() };
  }

  // ---- the swath of a blow: a sheet of fire over all the ground the machine is swung through, as far out as it strikes
  const SWF = RAMP + `uniform float uA0; uniform float uA1; uniform float uK; void main() { float a = vU.x, r = vU.y, d = (uA1 - a) * sign(uA1 - uA0), len = abs(uA1 - uA0) + 0.001; float q = n(vec2(r * 15.0 + a * 0.9, a * 2.6 - uT * 3.0)) * 0.55 + n(vec2(r * 38.0 + 3.0 - a, a * 5.5 - uT * 6.0)) * 0.45; d += (n(vec2(r * 9.0, uT * 9.0)) - 0.75) * 0.3;
    float tail = d < 0.0 ? 0.0 : exp(-d * 2.1) * smoothstep(0.0, 0.05, d), in0 = step(0.0, (a - uA0) * sign(uA1 - uA0)), rim = smoothstep(0.0, 0.3, r) * smoothstep(1.0, 0.93, r + (q - 0.5) * 0.12), edge = smoothstep(0.55, 0.95, r);
    float l = tail * in0 * rim * smoothstep(0.3, 0.85, q + edge * 0.3 + exp(-d * 9.0) * 0.3) * uK${FOGK}; float ht = clamp(edge * 0.25 + exp(-d * 5.0) * 0.35 + (q - 0.5) * 1.5 + 0.22, 0.0, 1.0); gl_FragColor = vec4(ramp(ht) * l, l * 0.5); }`;
  const SW = []; function sheetGeo(a) { const P = [], uv = [], nn = [], I = [], A = Math.round(a * 18), R = 6, rs = [0.9, 1.5, 2.1, 2.7, 3.1, 3.35, 3.5], ys = [0.55, 0.62, 0.72, 0.84, 0.95, 1.08, 1.24]; for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) { const t = (i / A - 0.5) * a; P.push(Math.sin(t) * rs[j], ys[j], Math.cos(t) * rs[j]); nn.push(0, 1, 0); uv.push(t, j / R); } for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const q = i * (R + 1) + j; I.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); return g; }
  let shG = null; const sheets = () => shG || (shG = { swing: sheetGeo(3.3), sweep: sheetGeo(TAU) });
  function swath(F, st) {
    const sweep = st.k === 'sweep', a = sweep ? 0.06 : SWA, b = sweep ? 0.42 : SWB; if (st.t < a || F.swN === st.n && F.sw && F.sw.n !== st.n) return; let s = F.sw;
    if (!s || s.n !== st.n || s.who !== F) { s = SW.find((x) => !x.who); if (!s) { if (SW.length >= 6) return; const g = sheets(), o = new THREE.Mesh(g.swing, mat(VSM, SWF, { uA0: { value: 0 }, uA1: { value: 0 }, uK: { value: 1 } }, COVER)); o.frustumCulled = false; o.renderOrder = 2; o.userData.fx = true; SW.push((s = { o })); } s.who = F; s.n = st.n; s.fade = 1; F.sw = s; s.o.geometry = sheets()[sweep ? 'sweep' : 'swing']; s.sweep = sweep; s.s = st.side || 1; s.yaw = (st.yaw === undefined ? F.o.yaw : st.yaw) + Math.PI; s.k = sweep ? 4 / 3.5 : (st.wide ? 1.3 : 1); }
    const u = c01((st.t - a) / (b - a)), q = s.o.material.uniforms; s.u = u; if (!sweep) s.yaw = (st.yaw === undefined ? F.o.yaw : st.yaw) + Math.PI; q.uA0.value = sweep ? -Math.PI * s.s : -ARC * s.s - 0.1 * s.s; q.uA1.value = q.uA0.value + (sweep ? TAU : 2 * ARC + 0.2) * u * s.s; q.uK.value = 0.9; s.at = clock;
    s.o.position.copy(F.at); s.o.position.y += F.gr - (sweep ? 0.42 : 0.06) + (F.up.y > 0.9 ? 0 : 0); if (F.up.y > 0.97) s.o.quaternion.setFromAxisAngle(W3, s.yaw + (sweep ? Math.PI * s.s : 0)); else s.o.quaternion.copy(F.QB); s.o.scale.set(s.k * F.size, F.size * (sweep ? 0.7 : 1), s.k * F.size); if (s.o.parent !== G.scene) G.scene.add(s.o); s.o.visible = true;
  }

  // ---- the air it goes through afire: a hood before it
  const COF = RAMP + `uniform float uK; void main() { float y = vU.y, q = n(vec2(vU.x * 22.0, y * 3.0 - uT * 11.0)) * 0.55 + n(vec2(vU.x * 51.0, y * 7.0 - uT * 22.0)) * 0.45; float l = smoothstep(0.4 + y * 0.3, 0.72 + y * 0.2, q) * smoothstep(0.0, 0.1, y) * (1.0 - y) * pow(1.0 - vN, 1.3) * uK${FOGK}; gl_FragColor = vec4(ramp(clamp(q * 1.3 - y * 0.7 - 0.05, 0.0, 1.0)) * l * smoothstep(0.02, 0.24, y) * 1.25, l * 0.4); }`;
  let cones = []; function cone(F, st) {
    let s = cones.find((x) => x.who === F) || cones.find((x) => !x.who); if (!s) { if (cones.length >= 4) return; const g = new THREE.LatheGeometry([[0.03, 1.75], [0.3, 1.62], [0.56, 1.25], [0.74, 0.6], [0.86, -0.3], [0.94, -1.3], [0.96, -2.1]].map((p) => new THREE.Vector2(p[0], p[1])), 20); g.rotateX(HP); const u = g.attributes.uv, z = g.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, c01((1.75 - z.getZ(i)) / 3.85)); const o = new THREE.Mesh(g, mat(VSM, COF, { uK: { value: 0 } }, COVER)); o.frustumCulled = false; o.renderOrder = 3; o.userData.fx = true; cones.push((s = { o, k: 0 })); }
    s.who = F; s.at = clock; s.k = Math.min(1, (s.k || 0) + 0.2); s.o.material.uniforms.uK.value = s.k * (st.k === 'fall' ? 1.3 : 1); s.o.position.copy(F.wp); s.o.position.addScaledVector(_a.set(0, 1, 0).applyQuaternion(F.Q), 0.62 * F.size); if (st.k === 'charge') s.o.quaternion.copy(F.QB); else s.o.quaternion.copy(F.Q); s.o.scale.setScalar(F.size * (st.k === 'fall' ? 1.25 : 1)); if (s.o.parent !== G.scene) G.scene.add(s.o); s.o.visible = true;
  }

  // ---- 炎波: a low breaking wave of fire along the floor, 12 m in all, and the strip it burns
  const WVF = RAMP + `uniform float uK; void main() { float y = vU.y, x = vU.x; float q = n(vec2(x * 9.0, y * 2.4 - uT * 7.0 + vK.y)) * 0.62 + n(vec2(x * 21.0, y * 5.0 - uT * 13.0)) * 0.38, side = smoothstep(1.0, 0.5, abs(x * 2.0 - 1.0)); float b = smoothstep(y * 0.95, y * 0.95 + 0.3, q * 1.08 * side), l = b * (1.0 - y * 0.35) * side * smoothstep(-0.02, 0.16, y) * uK${FOGK}; gl_FragColor = vec4(ramp(clamp(q * 1.15 - y * 0.75 + 0.1, 0.0, 1.0)) * l, l * 0.45); }`;
  const WV = []; function waveMesh() { const P = [], uv = [], nn = [], I = [], A = 16, R = 5; for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) { const u = i / A * 2 - 1, v = j / R; P.push(u * 1.25, v * 1.9 * (1 - 0.35 * u * u), 0.35 * (1 - u * u) - 0.5 * u * u * 0.6 + 0.5 * v * v); nn.push(0, 0, 1); uv.push(i / A, v); } for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const q = i * (R + 1) + j; I.push(q, q + R + 1, q + 1, q + 1, q + R + 1, q + R + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); return g; }
  let wvG = null;
  VX.bikeWave = function (from, dir) {
    let s = WV.find((x) => !x.on); if (!s) { if (WV.length >= 6) s = WV[0]; else { const o = new THREE.Mesh(wvG || (wvG = waveMesh()), mat(VSM, WVF, { uK: { value: 0 } }, COVER)); o.frustumCulled = false; o.renderOrder = 3; o.userData.fx = true; WV.push((s = { o })); } }
    s.on = true; s.s = 0; s.p = V(from.x, from.y, from.z); s.d = V(dir.x, 0, dir.z).normalize(); const f = BF.floorAt(s.p.x, s.p.y + 0.3, s.p.z); if (f > s.p.y - 2.2) s.p.y = f; s.F = { size: 2.2, trail: null }; s.o.rotation.y = Math.atan2(s.d.x, s.d.z); snd('wave', s.p);
  };
  function waves(dt) {
    for (const s of WV) { if (!s.on) { s.o.visible = false; continue; } const h = 26 * dt; s.s += h; const nx = _a.copy(s.p).addScaledVector(s.d, h), f = BF.floorAt(nx.x, s.p.y + 0.9, nx.z), hit = G.world.raycast ? G.world.raycast(_b.copy(s.p).setY(s.p.y + 0.9), s.d, h + 0.3) : null; if (s.s >= 12 || hit && hit.t < h + 0.25) { s.on = false; s.o.visible = false; for (let i = 0; i < 8; i++) lick(_b.copy(s.p).add(_c.set(rnd(-0.8, 0.8), rnd(0.1, 0.9), rnd(-0.8, 0.8))), 0.5, 0.3); continue; }
      if (f > s.p.y - 1.2 && f < s.p.y + 1) nx.y = lerp(s.p.y, f, Math.min(1, dt * 22)); s.p.copy(nx); s.o.position.copy(s.p); s.o.position.y += 0.02; s.o.material.uniforms.uK.value = Math.min(1, s.s / 1.2) * Math.min(1, (12 - s.s) / 2.5) * 0.95; if (s.o.parent !== G.scene) G.scene.add(s.o); s.o.visible = true; burnTo(s.F, _b.copy(s.p).setY(s.p.y + 0.02), W3, 0.8); for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) { const q = rnd(-1, 1); lick(_b.set(s.p.x - s.d.z * q, s.p.y + rnd(0.1, 1.2), s.p.z + s.d.x * q), 0.5, 0.3, _c.copy(s.d).multiplyScalar(6)); } }
  }

  // ---- where it will come down: a ring that burns on the ground itself, red and cold where it cannot
  const MKF = `uniform float uOk; void main() { vec2 p = vU * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x), q = n(vec2(a * 9.0, r * 10.0 - uT * 2.2)) * 0.6 + n(vec2(a * 21.0, r * 22.0 - uT * 4.4)) * 0.4; float ring = smoothstep(0.045, 0.0, abs(r - 0.955)), fire = smoothstep(0.62, 0.95, r) * smoothstep(0.97, 0.94, r) * smoothstep(0.3, 0.8, q), pul = smoothstep(0.08, 0.0, abs(r - fract(1.0 - uT * 0.9) * 0.95)) * 0.35 * smoothstep(0.1, 0.4, r), mid = smoothstep(0.06, 0.035, r);
    float l = (ring * 0.9 + fire * 0.75 + pul + mid + smoothstep(1.0, 0.0, r) * 0.05) * step(r, 1.0)${FOGK}; vec3 c = mix(vec3(0.75, 0.05, 0.04), vec3(1.35, 0.52, 0.1), uOk); gl_FragColor = vec4(c * l, 1.0); }`;
  let mk = null;
  function markMesh() { if (mk) return mk; const g = new THREE.CircleGeometry(1, 48); g.rotateX(-HP); mk = new THREE.Mesh(g, mat(VSM, MKF, { uOk: { value: 1 } }, { depthTest: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); mk.frustumCulled = false; mk.renderOrder = 4; mk.visible = false; mk.userData.fx = true; return mk; }
  BF.mark = function (c, r, ok) { const o = markMesh(); if (o.parent !== G.scene) G.scene.add(o); const k = o.visible ? 0.45 : 1; _a.set(c.x, (c.y || 0) + 0.07, c.z); o.position.lerp(_a, k); o.scale.set(r, 1, r); const u = o.material.uniforms.uOk; u.value = lerp(u.value, ok ? 1 : 0, k); o.visible = true; };
  BF.markOff = () => { if (mk) mk.visible = false; };

  // ================================================================ one-off: a blow, a blast, called and gone
  VX.shared = VX.shared || []; VX.shared.push('bikeHit', 'bikeWave', 'bikeBoom', 'bikeOn', 'bikeOff');
  const puff = (p, n, v, s, g0, a, up) => { for (let i = 0; i < n; i++) { const t = rnd(0, TAU), k = rnd(0.4, 1) * v, g = rnd(g0, g0 + 0.1); G.fx.norm.spawn(p.x, p.y, p.z, Math.cos(t) * k, rnd(0.2, 1) * (up || 1), Math.sin(t) * k, rnd(0.5, 1.1), s * 0.25, rnd(s * 0.6, s), g, g * 0.96, g * 0.9, a, -0.15, 2.4); } };
  VX.bikeHit = function (at, k, kind) {
    const p = V(at.x, at.y, at.z); k = k || 1; G.fx.flash(p, 0xffa050, 12 * k, 0.12, 7); G.fx.sparks(p, null, Math.round(7 + 7 * k), 0xffc070, 8 + 3 * k); if (kind === 'guard') { snd('guard', p); return; }
    for (let i = 0; i < 5 * k; i++) G.fx.flame.spawn(p.x, p.y, p.z, rnd(-3, 3), rnd(-1, 4), rnd(-3, 3), rnd(0.14, 0.28), 0.34 * k, 0.05, 1.3, 0.6, 0.18, 0.9, -1, 3); if (kind !== 'ram' && kind !== 'wave' && G.world.mats) G.fx.debris(p, G.world.mats.metal || G.world.mats.rock, 3, 0.045, 7); if (kind !== 'wave') puff(p, 2, 1.6, 0.6 * k, 0.28, 0.26); snd(kind === 'ram' || kind === 'wave' ? 'ram' : 'hit', p);
  };
  VX.bikeBoom = function (at, r, kind) {
    const p = V(at.x, at.y, at.z), f = BF.floorAt(p.x, p.y + 0.5, p.z), y = f > p.y - 2.5 ? f : p.y; p.y = y + 0.25; const ult = kind === 'ult', P = G.player;
    G.fx.flash(V(p.x, p.y + 1, p.z), 0xffb060, ult ? 110 : 30, ult ? 0.36 : 0.22, r * 3.2); G.fx.shockRing(V(p.x, y + 0.08, p.z), 0xffa050, ult ? 1.3 : 0.7, r * 1.02); if (kind !== 'off') G.fx.decal(V(p.x, y + 0.01, p.z), V(0, 1, 0), 'scorch', r * (ult ? 0.9 : 0.7));
    const n = ult ? 54 : 24; for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(-0.1, 0.1), v = r * rnd(1.6, 3.4), d = rnd(0.2, 0.9); G.fx.flame.spawn(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d, Math.cos(a) * v, rnd(0.5, ult ? 7 : 3.5), Math.sin(a) * v, rnd(0.22, 0.5), ult ? 1.1 : 0.6, 0.1, 1.4, 0.62, 0.17, 0.95, -2, 3.2); }
    G.fx.sparks(p, V(0, 1, 0), ult ? 50 : 20, 0xffb050, ult ? 16 : 10); if (kind !== 'off' && G.world.mats) G.fx.debris(p, G.world.mats.rock, ult ? 24 : 9, ult ? 0.17 : 0.09, ult ? 14 : 8);
    for (let i = 0; i < (ult ? 30 : 13); i++) { const a = rnd(0, TAU), v = r * rnd(0.8, 1.7), g = rnd(0.3, 0.42); G.fx.norm.spawn(p.x + Math.cos(a) * 0.6, y + 0.1, p.z + Math.sin(a) * 0.6, Math.cos(a) * v, rnd(0.2, 1.2), Math.sin(a) * v, rnd(0.7, 1.4), 0.3, rnd(0.9, ult ? 2.3 : 1.4), g, g * 0.95, g * 0.88, 0.34, -0.05, 2.5); }
    for (let i = 0, m = Math.round((ult ? 48 : kind === 'off' ? 10 : 30) * LQ()); i < m; i++) { const a = (Math.floor(i / 3) * 3 + 1.5 + rnd(-0.5, 0.5)) / m * TAU, d = r * (Math.floor(i / 3) % 3 ? 0.72 : 0.36) + rnd(-0.22, 0.22); light(_a.set(p.x + Math.cos(a) * d, y + 0.02, p.z + Math.sin(a) * d), W3, (ult ? rnd(0.9, 2.1) : rnd(0.4, 1)), rnd(0.35, ult ? 0.95 : 0.6), 1, _b.set(Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4), 0.46); }
    if (ult) { for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), d = rnd(0, 1.6), g = rnd(0.1, 0.2); G.fx.norm.spawn(p.x + Math.cos(a) * d, p.y + rnd(0, 1), p.z + Math.sin(a) * d, rnd(-0.7, 0.7), rnd(3, 10), rnd(-0.7, 0.7), rnd(1.1, 2.2), 0.8, rnd(1.6, 2.8), g, g * 0.9, g * 0.84, 0.42, -0.4, 1.3); } for (let i = 0; i < 22; i++) { const a = rnd(0, TAU), d = rnd(0, 1.2); G.fx.flame.spawn(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d, rnd(-1, 1), rnd(6, 15), rnd(-1, 1), rnd(0.3, 0.6), 1.3, 0.2, 1.4, 0.7, 0.22, 0.95, -1, 1.5); } }
    if (P) P.addShake((ult ? 1 : 0.3) * c01(1.3 - P.pos.distanceTo(p) / (r * 3.5))); snd(ult ? 'ult' : kind === 'off' ? 'off' : 'slam', p);
  };
  VX.bikeOn = function (at) { const p = V(at.x, at.y + 0.5, at.z); G.fx.flash(p, 0xff9040, 28, 0.24, 9); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, v = rnd(2, 5); G.fx.flame.spawn(p.x + Math.cos(a) * 0.5, p.y - 0.3, p.z + Math.sin(a) * 0.5, Math.cos(a) * v, rnd(1, 4), Math.sin(a) * v, rnd(0.2, 0.42), 0.6, 0.08, 1.3, 0.58, 0.16, 0.9, -2, 2.6); } puff(V(p.x, p.y - 0.4, p.z), 8, 3, 0.9, 0.3, 0.3); snd('mount', p); };
  VX.bikeOff = function (at) { const p = V(at.x, at.y + 0.6, at.z); for (let i = 0; i < 14; i++) lick(_a.copy(p).add(_b.set(rnd(-0.7, 0.7), rnd(-0.4, 0.5), rnd(-0.7, 0.7))), 0.6, 0.36); puff(p, 6, 1.6, 0.8, 0.24, 0.28); snd('off', p); };
  // a hit holds the picture for a breath: your own only (the machine is held by bike.js; here the eye's jolt)
  BF.hit = (pos, k, kind) => { VX.bikeHit(pos, k, kind); };
  BF.wave = (from, dir) => VX.bikeWave(from, dir);
  BF.boom = (pos, r, kind) => VX.bikeBoom(pos, r, kind);
  // what begins, as it is heard (your own; the others' by what their machine does: voice())
  const CUE = { swing: 'swing', charge: 'charge', slide: 'slide', sweep: 'sweep', jump: 'jump', wheelie: 'wheelie', rise: 'rise', fall: 'fall', drop: 'fall', hook: 'charge' };
  function cue(F, st) { if (!F.begun) return; if (st.k === 'mount') { if (F.mine) VX.bikeOn(F.at); return; } const c = CUE[st.k]; if (c) snd(c, F.mine ? null : F.wp); else if (st.k === 'ride' && F.was === 'jump') snd('land', F.mine ? null : F.wp); }

  // ---- the engine: one's own by a loop that goes up and down with it, another's from where it is
  let ranAt = 0, watch = 0; const hush = () => { watch = 0; let any = false; if (performance.now() - ranAt > 250) { for (const F of figs) if (F.snd) { F.snd.stop(); F.snd = null; } } else for (const F of figs) if (F.snd) any = true; if (any) watch = setTimeout(hush, 120); };
  function voice(F, dt, sp, K) {
    cue(F, F.st); const s = F.st, r = (F.rev = lerp(F.rev || 0.8, (s.k === 'aim' ? 1.9 : s.k === 'charge' ? 2.5 : s.k === 'swing' ? 1.75 : s.k === 'wheelie' ? 1.7 : s.k === 'rise' || s.k === 'fall' ? 2.4 : s.full ? 2.1 : 0.85 + 0.75 * c01(sp / 16)) + (F.air > 0.1 ? 0.25 : 0), Math.min(1, dt * 9))), low = s.core < 0.08 && s.k !== 'hover' ? 0.55 + 0.45 * Math.sign(Math.sin(clock * 21)) : 1;
    if (F.mine) { ranAt = performance.now(); if (!F.snd && G.sfx.loop) { F.snd = G.sfx.loop('bike'); } if (F.snd) F.snd.set((0.62 + 0.3 * c01(r - 1)) * low, r, c01(K - 0.4) * 0.7); if (!watch) watch = setTimeout(hush, 120); if (s.core < 0.08 && (F.lowT = (F.lowT || 0) - dt) <= 0) { F.lowT = 0.28; snd('low'); for (const o of F.b.noz) { o.getWorldPosition(_a); G.fx.norm.spawn(_a.x, _a.y, _a.z, rnd(-0.5, 0.5), rnd(0.5, 1), rnd(-0.5, 0.5), 0.7, 0.1, 0.6, 0.12, 0.11, 0.1, 0.5, -0.3, 2); } } }
    else if (G.sfx.loopFrom && F.who) G.sfx.loopFrom('bike' + F.who.id, 'bike', F.wp, 0.75);
  }

  // ================================================================ each frame, after the figures (G.fx's own round: fx.js)
  // (on foot, a few at each frame: the pictures, the shapes and the shaders of the machine and of one's own figure go to the card before the first
  // ride. All at once, as he got on, they held the picture still for a quarter of a second)
  const primed = new Set(); let prime = null, primeAt = 0;
  function priming() {
    const P = G.player; if (!prime) {
      if (clock < primeAt || !P || !G.scene || !(P.cls === 'rider' || BF.expect) || !G.game || G.game.state !== 'playing') return; primeAt = clock + 2; const L = [], own = P.cls === 'rider' && G.avatar && G.avatar.root;
      for (const o of [BF.warm(), own]) if (o) o.traverse((m) => { if (!m.isMesh || Array.isArray(m.material)) return; const k = m.geometry.uuid + m.material.uuid; if (!primed.has(k)) { primed.add(k); L.push(m); } }); if (!L.length) return; prime = { L, g: new THREE.Group() }; prime.g.position.y = -500;
    }
    prime.g.clear(); if (!prime.L.length) { G.scene.remove(prime.g); prime = null; return; }
    for (const m of prime.L.splice(0, 2)) { const t = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, m.material, 1) : new THREE.Mesh(m.geometry, m.material); t.castShadow = m.castShadow; t.receiveShadow = m.receiveShadow; t.frustumCulled = false; prime.g.add(t); } if (prime.g.parent !== G.scene) G.scene.add(prime.g);
  }
  BF.tick = function (dt) {
    try { priming(); } catch (e) { prime = null; primeAt = clock + 60; }
    clock += dt; TIME.value = clock; if (inst || figs.size) { const I = instances(); for (const [o, n] of [[I.pipe, nf], [I.tyre, nt]]) { o.count = n; o.visible = n > 0; if (n) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.aK.needsUpdate = true; if (o.parent !== G.scene && G.scene) G.scene.add(o); } } } nf = nt = 0;
    burning(); if (tgs || ng) { const Q = tongues(); Q.g.instanceCount = ng; Q.o.visible = ng > 0; if (ng) { for (const a of Q.at) { a.updateRange.offset = 0; a.updateRange.count = ng * 4; a.needsUpdate = true; } if (Q.o.parent !== G.scene && G.scene) G.scene.add(Q.o); } ng = 0; }
    if (tr) { tr.o.material.uniforms.uNow.value = clock; tr.o.visible = clock - tr.last < 1.7; if (tr.o.visible && tr.o.parent !== G.scene) G.scene.add(tr.o); }
    for (const s of SW) if (s.who && clock - s.at > 0.02) { s.fade -= dt / 0.16; const q = s.o.material.uniforms; q.uK.value = 0.9 * Math.max(0, s.fade); q.uA1.value += s.s * dt * 2; if (s.fade <= 0) { s.who = null; s.o.visible = false; } }
    for (const s of cones) if (s.who && clock - s.at > 0.02) { s.k -= dt / 0.14; s.o.material.uniforms.uK.value = Math.max(0, s.k); if (s.k <= 0) { s.who = null; s.k = 0; s.o.visible = false; } }
    waves(dt); for (const F of [...figs]) if (clock - F.seen > 0.25) drop(F);
  };
  BF.clear = function () { for (const F of [...figs]) drop(F); for (const s of SW) { s.who = null; s.o.visible = false; } for (const s of cones) { s.who = null; s.o.visible = false; } for (const s of WV) { s.on = false; s.o.visible = false; } BF.markOff(); for (const w of WK) w.life = 0; ng = 0; if (tgs) { tgs.g.instanceCount = 0; tgs.o.visible = false; } if (tr) { tr.last = -99; tr.o.visible = false; } };
  { const cl = VX.clear; VX.clear = function () { BF.clear(); return cl ? cl.apply(VX, arguments) : undefined; }; }
  if (G.fx) { const u0 = G.fx.update; G.fx.update = function (dt) { try { BF.tick(dt); } catch (e) { console.error(e); } return u0.apply(G.fx, arguments); }; }

  // ---------------- made behind the loading screen, and kept: the machine whole, and every fire of it
  let warmG = null; const ws0 = VX.warmShow;
  BF.warm = function () {
    if (warmG) return warmG; warmG = new THREE.Group(); const F = fresh(); spare.push(F); const b = BM.build(); b.root.visible = true; warmG.add(b.root); const I = instances(), m = new THREE.Matrix4(); for (const o of [I.pipe, I.tyre]) { const c = new THREE.InstancedMesh(o.geometry, o.material, 1); c.setMatrixAt(0, m); warmG.add(c); } const S = sheets(); warmG.add(new THREE.Mesh(S.swing, mat(VSM, SWF, { uA0: { value: -1 }, uA1: { value: 1 }, uK: { value: 1 } }, COVER)), new THREE.Mesh(wvG || (wvG = waveMesh()), mat(VSM, WVF, { uK: { value: 1 } }, COVER)), new THREE.Mesh(S.swing, mat(VSM, COF, { uK: { value: 1 } }, COVER)), new THREE.Mesh(S.swing, tongues().o.material), markMesh().clone(), strip().o.clone());
    warmG.traverse((o) => { o.visible = true; o.frustumCulled = false; }); return warmG;
  };
  VX.warmShow = function () { const back = ws0 ? ws0.apply(VX, arguments) : null; let own = null, was = false; try { const P = G.player; if (G.scene && P && (P.cls === 'rider' || BF.warmAll)) { const g = BF.warm(); g.position.set(0, -500, 0); G.scene.add(g); if (G.sfx && G.sfx.bikePrep) G.sfx.bikePrep(); own = G.avatar && G.avatar.root; if (own && own.parent) { was = own.visible; own.visible = true; } else own = null; } } catch (e) { /* made at its first use */ } return () => { if (back) back(); if (own) own.visible = was; if (warmG && warmG.parent) warmG.parent.remove(warmG); }; };
  BF.figs = figs; BF.WAYS = WAYS; BF.P0 = P0;
})();
