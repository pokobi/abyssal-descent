'use strict';
// The controls' page (js/nuisys.js) shows each control done: the soldier's own figure, on the class screen's stage (js/nuiclass.js), runs,
// climbs, reloads, throws. A move is a few places in time - where the grip is and which way the weapon points, where the left hand, the hips
// and the two feet are, how the hips, the chest and the head turn - and the joints are worked out from them (avatar.js reach2), as the
// guard's stances and the idle's are. Figure space: +z ahead, +y up, +x the weapon hand's side, the ground at 0.
//   MV.on(S, id)       the move shown on the stage S from its beginning
//   MV.step(S, dt)     the next frame of it
//   MV.has(id)
(function () {
  const AV = G.avatar; if (!AV || !AV.QM || !AV.reach2) return;
  const QM = AV.QM, MV = (G.Moves = {}), PI = Math.PI;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const mixV = (a, b, k) => (typeof a === 'number' ? mix(a, b, k) : a.map((x, i) => mix(x, b[i], k)));
  const bump = (t, a, l) => { const u = (t - a) / l; return u < 0 || u > 1 ? 0 : u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8; };

  // p: the whole figure moved; y: the hips' height; b, c: the hips' and the chest's turns; h: the head's, as seen from outside; g: the grip,
  // d: where the weapon points, u: its top (a blade: its edge); lk: the left hand on the gun (1) or at l (0); f0, f1: the left and the right
  // foot, t0, t1: which way they point
  const BASE = { p: [0, 0, 0], y: 0.915, b: [0.05, 0, 0], c: [0.06, 0.34, 0], h: [0.02, 0, 0], g: [0.15, 1.3, 0.26], d: [-0.1, -0.05, 1], u: [0, 1, 0], lk: 1, l: [-0.24, 1.15, 0.26], f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16], t0: -0.1, t1: 0.45 };
  const KEYS = Object.keys(BASE);
  // (a run's hold: the gun across the body)
  const RUN = { y: 0.89, b: [0.26, 0, 0], c: [0.1, 0.12, 0], h: [0.05, 0, 0], g: [0.17, 1.1, 0.25], d: [-0.72, 0.28, 0.62], u: [0.2, 0.92, 0.2], t0: 0, t1: 0.1 };
  // the legs of a walk or a run at t; returns how fast the ground goes by
  function gait(o, t, rate, len, lift, k) {
    k = k === undefined ? 1 : k; const w = t * rate, s = Math.sin(w), a = Math.max(0, Math.cos(w + 0.45)), b = Math.max(0, -Math.cos(w + 0.45));
    o.f0 = mixV(o.f0, [-0.1, 0.05 + lift * a, len * s], k); o.f1 = mixV(o.f1, [0.11, 0.05 + lift * b, -len * s], k);
    o.y += k * (0.03 * Math.abs(Math.cos(w)) - 0.02); o.c = [o.c[0], o.c[1] + k * 0.12 * s, o.c[2]]; o.g = [o.g[0], o.g[1] + k * 0.018 * Math.sin(w * 2), o.g[2] + k * 0.012 * s];
    return k * len * rate * 0.9;
  }
  const arc = (t, a, b, h) => { const u = (t - a) / (b - a); return u <= 0 || u >= 1 ? 0 : 4 * h * u * (1 - u); };

  // A move: s how long, k its places ([when, what has changed since the place before]; 0: the plain stance again), go(o, t, X) what goes
  // on top of them each frame (X: what else stands on the stage; returns the ground's speed), w what is in the hand (gun, mel, none),
  // yaw the way it faces, cam [how high, how far, how far aside] the eye, cut: it does not run into its own beginning (the picture goes dark between)
  const SIDE = 0.92, FULL = [1.0, 6.1], NEAR = [1.3, 4.1];
  const LEDGE = 1.12;
  const MOVES = {
    walk: { s: 60, k: [[0, { y: 0.92, f0: [-0.1, 0.05, 0], f1: [0.11, 0.05, 0], t0: 0, t1: 0.15 }]], go: (o, t) => gait(o, t, 6.3, 0.26, 0.09) },
    run: { s: 60, k: [[0, RUN]], go: (o, t) => gait(o, t, 9.6, 0.46, 0.27) },
    jump: { s: 1.9, k: [[0, 0], [0.2, 0], [0.42, { y: 0.7, b: [0.36, 0, 0], h: [-0.1, 0, 0], g: [0.17, 1.05, 0.3], d: [-0.2, 0.1, 1] }], [0.54, { y: 0.96, b: [0.05, 0, 0], g: [0.15, 1.34, 0.28] }],
      [0.8, { b: [0.16, 0, 0], y: 0.9, f0: [-0.13, 0.3, 0.2], f1: [0.14, 0.2, -0.26], g: [0.16, 1.36, 0.28] }], [1.08, { b: [0.08, 0, 0], y: 0.94, f0: [-0.13, 0.05, 0.2], f1: [0.15, 0.03, -0.12] }], [1.2, { y: 0.74, b: [0.3, 0, 0], f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16], g: [0.16, 1.1, 0.28] }], [1.55, 0], [1.9, 0]],
      go: (o, t) => { o.p = [0, arc(t, 0.5, 1.12, 0.62), 0]; return 0; } },
    // (up onto a block that stands before it: the hands on its edge, the chest over them, a knee, and stood up)
    climb: { s: 2.9, cut: true, w: 'none', yaw: 1.25, cam: [1.35, 7.2, 0.5], k: [[0, { lk: 0, g: [0.27, 1.0, 0.16], l: [-0.27, 1.0, 0.16], c: [0.05, 0, 0] }], [0.2, {}], [0.4, { y: 0.68, b: [0.4, 0, 0], g: [0.3, 0.85, 0.05], l: [-0.3, 0.85, 0.05] }],
      [0.62, { y: 0.93, b: [0.1, 0, 0], h: [-0.35, 0, 0], p: [0, 0.32, 0.06], f0: [-0.12, -0.02, -0.04], f1: [0.13, 0.02, -0.16] }], [0.95, { p: [0, 0.42, 0.13], b: [0.18, 0, 0], f0: [-0.12, 0.14, 0.02], f1: [0.13, 0, -0.12] }],
      [1.4, { p: [0, 0.98, 0.18], b: [0.62, 0, 0], h: [0.1, 0, 0], f0: [-0.13, 0.2, 0.05], f1: [0.13, 0.05, -0.12] }], [1.75, { p: [0, LEDGE, 0.42], y: 0.62, b: [0.75, 0, 0], h: [0.1, 0, 0], f0: [-0.14, 0.03, 0.42], f1: [0.13, 0.08, -0.12] }],
      [2.2, { p: [0, LEDGE, 0.8], y: 0.915, b: [0.05, 0, 0], h: [0, 0, 0], g: [0.27, 0.98, 0.1], l: [-0.27, 0.98, 0.1], f0: [-0.13, 0.03, 0.12], f1: [0.13, 0.03, -0.1] }], [2.9, {}]],
      go: (o, t, X) => {
        X.block.visible = true; const k = sm((t - 0.42) / 0.16) * (1 - sm((t - 1.72) / 0.22)); if (k <= 0) return 0;
        const e = (x) => QM.sub([x, LEDGE + 0.05, 0.5], o.p); o.g = mixV(o.g, e(0.24), k); o.l = mixV(o.l, e(-0.24), k); return 0;
      } },
    // (off a wall that stands before it: up at it, a boot planted on it, and pushed back off it, higher)
    walljump: { s: 2.5, cut: true, yaw: 1.25, cam: [1.45, 7.2, 0.3], k: [[0, {}], [0.2, {}], [0.38, { y: 0.7, b: [0.34, 0, 0], h: [-0.2, 0, 0], g: [0.17, 1.05, 0.3], d: [-0.2, 0.1, 1] }], [0.5, { y: 0.95, b: [0.02, 0, 0], h: [-0.15, 0, 0], g: [0.16, 1.34, 0.26], f0: [-0.12, 0.12, 0.1], f1: [0.14, 0.06, -0.2] }],
      [0.68, { y: 0.84, b: [-0.12, 0, 0], h: [0.05, 0, 0], f0: [-0.1, 0.44, 0.44], f1: [0.13, 0.3, 0.05] }], [0.78, { y: 0.76, b: [-0.16, 0, 0], g: [0.17, 1.12, 0.3], f0: [-0.1, 0.42, 0.44] }],
      [0.94, { y: 0.93, b: [-0.24, 0, 0], h: [0.18, 0, 0], g: [0.18, 1.36, 0.24], d: [-0.05, 0.12, 1], f0: [-0.11, 0.18, 0.52], f1: [0.14, 0.36, 0.12] }], [1.2, { b: [0.06, 0, 0], h: [0.1, 0, 0], y: 0.92, f0: [-0.13, 0.12, 0.24], f1: [0.15, 0.14, -0.1] }],
      [1.4, { y: 0.72, b: [0.32, 0, 0], h: [0, 0, 0], g: [0.16, 1.08, 0.28], d: [-0.1, -0.05, 1], f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16] }], [1.8, 0], [2.5, 0]],
      go: (o, t, X) => {
        X.block.visible = true; X.tall = 2; const a = clamp((t - 0.44) / 0.24, 0, 1), u = clamp((t - 0.78) / 0.56, 0, 1), FAR = -0.85;
        o.p = u > 0 ? [0, Math.max(0, 0.5 + 1.9 * u - 2.4 * u * u), mix(0, FAR, u)] : [0, 0.5 * Math.sin(a * PI / 2), mix(FAR, 0, a)];
        if (t > 0.68 && t < 1.2) { X.dust(o, t - 0.68, 0.5); } return 0;
      } },
    crouch: { s: 2.4, k: [[0, 0], [0.4, 0], [0.72, { y: 0.5, b: [0.16, 0, 0], c: [0.1, 0.34, 0], g: [0.15, 0.96, 0.3], f0: [-0.13, 0.03, 0.3], f1: [0.15, 0.1, -0.26] }], [1.8, {}], [2.15, 0], [2.4, 0]] },
    slide: { s: 2.3, k: [[0, RUN], [0.7, RUN], [0.95, { y: 0.31, b: [-0.52, 0, 0], c: [0.2, 0.3, 0], h: [0.05, 0, 0], g: [0.16, 0.76, 0.18], d: [-0.12, 0.06, 1], u: [0, 1, 0], f0: [-0.12, 0.08, 0.76], f1: [0.2, 0.07, 0.3] }], [1.62, {}], [1.9, Object.assign({}, RUN, { f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16] })], [2.3, {}]],
      go: (o, t, X) => { const k = t < 0.78 ? 1 - sm((t - 0.66) / 0.12) : sm((t - 1.74) / 0.16), v = gait(o, t, 9.6, 0.46, 0.27, k); if (t > 0.85 && t < 1.7) X.dust(o, t, 0.6); return Math.max(v, t > 0.7 && t < 1.8 ? mix(6, 3.4, clamp((t - 0.8) / 0.9, 0, 1)) : 0); } },
    grapple: { s: 2.6, k: [[0, 0], [0.2, { lk: 0, l: [-0.2, 1.72, 0.42], c: [-0.06, 0.1, 0], h: [-0.4, 0, 0], g: [0.27, 1.02, 0.16], d: [0.05, -0.5, 0.86] }], [0.5, {}],
      [0.8, { p: [0, 0.4, 0], b: [0.42, 0, 0], c: [-0.05, 0.15, 0], h: [-0.25, 0, 0], l: [-0.12, 1.86, 0.55], g: [0.3, 1.05, 0.0], f0: [-0.12, 0.2, -0.3], f1: [0.13, 0.08, -0.52] }], [1.25, { p: [0, 0.56, 0], f0: [-0.12, 0.12, -0.38], f1: [0.13, 0.16, -0.46] }], [1.7, { p: [0, 0.5, 0], f0: [-0.12, 0.2, -0.2], f1: [0.13, 0.1, -0.4] }],
      [1.88, { p: [0, 0.34, 0], b: [0.12, 0, 0], h: [0, 0, 0], l: [-0.3, 1.3, 0.3], f0: [-0.13, 0.1, 0.16], f1: [0.15, 0.06, -0.12] }], [2.02, { p: [0, 0, 0], y: 0.72, b: [0.32, 0, 0], g: [0.17, 1.02, 0.28], f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16] }], [2.4, 0], [2.6, 0]],
      go: (o, t, X) => { if (t > 0.3 && t < 1.74) X.rope = sm((t - 0.3) / 0.16); return t > 0.55 && t < 1.95 ? 6.5 * sm((t - 0.55) / 0.3) * (1 - sm((t - 1.7) / 0.3)) : 0; } },
    pile: { s: 2.3, k: [[0, 0], [0.18, { y: 0.72, b: [0.3, 0, 0], g: [0.2, 1.05, 0.2] }], [0.34, { y: 0.95, b: [0, 0, 0] }], [0.66, { y: 0.92, b: [0.12, 0, 0], h: [0.4, 0, 0], lk: 0, l: [-0.16, 2.02, 0.05], g: [0.24, 1.86, -0.08], d: [0, 0.75, -0.66], u: [0, 0.6, 0.8], f0: [-0.14, 0.34, 0.2], f1: [0.15, 0.28, -0.3] }], [0.8, {}],
      [0.98, { y: 0.5, b: [0.62, 0, 0], c: [0.16, -0.2, 0], h: [0.15, 0, 0], l: [-0.08, 0.13, 0.52], g: [0.42, 1.02, -0.2], d: [0.3, 0.1, -0.95], u: [0, 1, 0], f0: [-0.17, 0.03, 0.34], f1: [0.17, 0.1, -0.3] }], [1.5, {}], [1.95, 0], [2.3, 0]],
      go: (o, t, X) => { const up = 0.72; o.p = [0, t < 0.3 ? 0 : t < 0.8 ? up * sm((t - 0.3) / 0.34) : up * (1 - Math.pow(clamp((t - 0.8) / 0.16, 0, 1), 2)), 0]; if (t > 0.95) X.dust(o, t - 0.95, 1.6); return 0; } },
    shoot: { s: 1.9, cam: NEAR, k: [[0, { g: [0.13, 1.4, 0.25], d: [-0.06, -0.02, 1], h: [0.04, 0, 0.08] }]], go: (o, t, X) => shots(o, t, X, [0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1.05]) },
    ads: { s: 2.6, cam: NEAR, k: [[0, { g: [0.17, 1.2, 0.24] }], [0.35, {}], [0.62, { g: [0.08, 1.5, 0.23], d: [-0.02, -0.01, 1], c: [0.1, 0.42, 0], h: [0.07, 0, 0.2] }], [2, {}], [2.3, { g: [0.17, 1.2, 0.24], d: [-0.1, -0.05, 1], c: [0.06, 0.34, 0], h: [0.02, 0, 0] }], [2.6, {}]], go: (o, t, X) => shots(o, t, X, [1.1, 1.55]) },
    reload: { s: 2.7, cam: NEAR, k: [[0, 0], [0.25, 0], [0.5, { g: [0.13, 1.26, 0.28], d: [-0.34, 0.36, 0.87], u: [0.55, 0.8, 0], h: [0.3, -0.1, 0], lk: 0, l: [-0.02, 1.16, 0.4] }], [0.72, { l: [-0.06, 1.0, 0.36] }], [0.98, { l: [-0.24, 0.98, 0.1] }], [1.3, { l: [-0.05, 1.03, 0.37] }], [1.48, { l: [-0.02, 1.17, 0.4], g: [0.13, 1.29, 0.28] }], [1.6, { g: [0.13, 1.26, 0.28] }], [1.85, { d: [-0.22, 0.12, 0.95], u: [-0.3, 0.9, 0], l: [-0.02, 1.42, 0.38], h: [0.12, 0, 0] }], [2, { l: [0.04, 1.42, 0.26] }], [2.3, 0], [2.7, 0]] },
    swap: { s: 2.4, cam: NEAR, k: [[0, 0], [0.4, 0], [0.75, { g: [0.32, 0.92, -0.12], d: [0.1, -0.9, -0.3], u: [0, 0.3, -1], lk: 0, l: [-0.22, 1.2, 0.28], c: [0.05, 0.62, 0] }], [1.0, {}], [1.4, 0], [2.4, 0]], hand: (t) => (t < 0.86 || t > 2.2 ? 'gun' : 'gun2') },
    // (a cut down from the shoulder, and one back)
    melee: { s: 2.2, w: 'mel', cam: [1.2, 4.7], k: [[0, { lk: 0, g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], u: [0, 0.2, 1], l: [-0.2, 1.2, 0.28] }], [0.3, {}], [0.55, { g: [0.36, 1.58, -0.06], d: [0.35, 0.85, -0.4], c: [-0.04, 0.62, 0], b: [0, 0.1, 0] }], [0.7, { g: [-0.04, 1.12, 0.52], d: [-0.7, -0.1, 0.7], c: [0.2, -0.4, 0], b: [0.16, -0.1, 0] }], [0.84, { g: [-0.22, 1.0, 0.34], d: [-0.95, -0.2, -0.1] }], [1.02, {}],
      [1.18, { g: [0.32, 1.26, 0.42], d: [0.75, 0.15, 0.6], u: [0.4, 0, -1], c: [0.05, 0.42, 0], b: [0.08, 0.1, 0] }], [1.32, { g: [0.42, 1.3, 0.12], d: [0.9, 0.25, -0.3] }], [1.75, { g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], u: [0, 0.2, 1], c: [0.06, 0.34, 0], b: [0.05, 0, 0] }], [2.2, {}]] },
    heavy: { s: 2.2, w: 'mel', cam: [1.2, 4.7], k: [[0, { lk: 0, g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], u: [0, 0.2, 1], l: [-0.2, 1.2, 0.28] }], [0.25, {}], [0.6, { y: 0.84, g: [0.3, 1.72, -0.12], d: [0.1, 0.7, -0.72], c: [-0.14, 0.7, 0], b: [-0.05, 0.12, 0], l: [-0.28, 1.36, 0.36] }], [0.95, {}], [1.1, { y: 0.74, g: [0.0, 0.86, 0.62], d: [-0.25, -0.35, 0.9], c: [0.34, -0.3, 0], b: [0.34, 0, 0], l: [-0.34, 1.05, 0.05], f0: [-0.13, 0.03, 0.36] }], [1.45, {}], [1.85, { y: 0.915, g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], c: [0.06, 0.34, 0], b: [0.05, 0, 0], l: [-0.2, 1.2, 0.28], f0: [-0.13, 0.03, 0.18] }], [2.2, {}]] },
    guard: { s: 2.6, w: 'mel', cam: [1.2, 4.7], k: [[0, { lk: 0, g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], u: [0, 0.2, 1], l: [-0.2, 1.2, 0.28] }], [0.3, {}], [0.48, { y: 0.88, b: [0.1, 0, 0], c: [0.1, 0.18, 0], g: [0.18, 1.3, 0.38], d: [-0.8, 0.55, 0.2], u: [0, 0.2, 1], l: [-0.16, 1.42, 0.36] }], [2.1, {}], [2.35, { y: 0.915, b: [0.05, 0, 0], c: [0.06, 0.34, 0], g: [0.28, 1.12, 0.26], d: [-0.3, 0.75, 0.55], l: [-0.2, 1.2, 0.28] }], [2.6, {}]],
      go: (o, t, X) => { const k = Math.max(bump(t, 0.95, 0.4), bump(t, 1.55, 0.4)); if (k > 0) { o.g = [o.g[0], o.g[1] + 0.01 * k, o.g[2] - 0.09 * k]; o.l = [o.l[0], o.l[1], o.l[2] - 0.08 * k]; o.b = [o.b[0] - 0.14 * k, 0, 0]; o.p = [0, 0, -0.05 * k]; } const s = Math.max(bump(t, 0.95, 0.22), bump(t, 1.55, 0.22)); if (s > 0) X.spark = s; return 0; } },
    grenade: { s: 2.4, w: 'none', cam: [1.3, 5.2], k: [[0, { lk: 0, g: [0.2, 1.2, 0.3], l: [-0.1, 1.2, 0.3], h: [0.2, 0, 0] }], [0.35, { l: [-0.28, 1.12, 0.22] }], [0.75, { g: [0.44, 1.56, -0.3], l: [-0.16, 1.42, 0.5], c: [-0.08, 0.72, 0], b: [-0.06, 0.1, 0], h: [-0.08, 0, 0], y: 0.88 }], [1.0, {}], [1.16, { g: [0.12, 1.66, 0.52], l: [-0.32, 1.1, 0.0], c: [0.16, -0.32, 0], b: [0.16, -0.05, 0], y: 0.9, f1: [0.15, 0.05, -0.2] }], [1.34, { g: [-0.06, 1.1, 0.5] }], [1.8, { g: [0.24, 1.06, 0.2], l: [-0.26, 1.06, 0.2], c: [0.06, 0.2, 0], b: [0.05, 0, 0], h: [0, 0, 0], f1: [0.15, 0.03, -0.16] }], [2.4, { g: [0.2, 1.2, 0.3], l: [-0.1, 1.2, 0.3], h: [0.2, 0, 0] }]],
      go: (o, t, X) => { X.nade = t < 1.12 ? 1 : t < 1.62 ? 2 : 0; X.nt = (t - 1.12) / 0.5; return 0; } },
    skill: { s: 2.3, cam: [1.25, 4.6], k: [[0, 0], [0.3, 0], [0.62, { lk: 0, l: [-0.24, 1.12, 0.12], g: [0.27, 1.06, 0.18], d: [0, -0.4, 0.9], c: [0.02, -0.12, 0], y: 0.88 }], [1.0, {}], [1.14, { l: [-0.1, 1.44, 0.58], c: [0.12, 0.3, 0], b: [0.12, 0, 0], y: 0.9 }], [1.55, {}], [1.95, 0], [2.3, 0]], go: (o, t, X) => { X.glow = t > 0.55 && t < 1.05 ? sm((t - 0.55) / 0.4) * 0.6 : t < 1.6 && t >= 1.05 ? 1.9 * (1 - (t - 1.05) / 0.55) : 0; return 0; } },
    ult: { s: 2.8, cam: [1.15, 5.4], k: [[0, 0], [0.25, 0], [0.7, { lk: 0, y: 0.72, b: [0.3, 0, 0], h: [0.25, 0, 0], l: [-0.14, 1.0, 0.36], g: [0.28, 0.98, 0.14], d: [0.1, -0.5, 0.85] }], [1.2, {}], [1.38, { y: 0.95, b: [-0.1, 0, 0], c: [-0.12, 0, 0], h: [-0.25, 0, 0], l: [-0.34, 1.98, 0.12], g: [0.34, 1.2, 0.02], d: [0.2, -0.3, 0.9] }], [2.0, {}], [2.45, 0], [2.8, 0]], go: (o, t, X) => { X.glow = t > 0.5 && t < 1.25 ? sm((t - 0.5) / 0.6) * 1.1 : t < 2.2 && t >= 1.25 ? 3.4 * (1 - (t - 1.25) / 0.95) : 0; return 0; } },
    flask: { s: 2.9, cam: NEAR, k: [[0, { g: [0.2, 1.16, 0.24], d: [-0.05, -0.35, 0.93], lk: 0, l: [-0.27, 0.98, 0.06] }], [0.25, {}], [0.6, { l: [-0.17, 1.3, 0.3], h: [0.12, 0.1, 0] }], [0.95, { l: [-0.13, 1.6, 0.25], h: [-0.34, 0, 0], c: [-0.05, 0.2, 0] }], [1.95, { h: [-0.42, 0, 0] }], [2.3, { l: [-0.22, 1.2, 0.26], h: [0, 0, 0], c: [0.06, 0.34, 0] }], [2.65, { l: [-0.27, 0.98, 0.06] }], [2.9, {}]], go: (o, t, X) => { X.drink = t > 0.18 && t < 2.62 ? clamp((t - 0.85) / 0.25, 0, 1) * (1 - clamp((t - 1.95) / 0.3, 0, 1)) : -1; return 0; } },
    use: { s: 2.3, k: [[0, 0], [0.3, 0], [0.7, { y: 0.62, b: [0.42, 0, 0], h: [0.3, 0, 0], g: [0.27, 0.92, 0.12], d: [0.05, -0.55, 0.8], lk: 0, l: [-0.08, 0.5, 0.62], f0: [-0.13, 0.03, 0.26], f1: [0.15, 0.09, -0.26] }], [1.2, {}], [1.6, { y: 0.915, b: [0.05, 0, 0], h: [0.2, 0, 0], l: [-0.1, 1.2, 0.34], f0: [-0.13, 0.03, 0.18], f1: [0.15, 0.03, -0.16], g: [0.2, 1.16, 0.24] }], [2.0, 0], [2.3, 0]], go: (o, t, X) => { X.thing = t < 0.95 ? 1 : t < 1.75 ? 2 : 0; return 0; } },
    look: { s: 4, cam: NEAR, k: [[0, 0], [0.4, 0], [1.1, { c: [0.06, 0.84, 0], h: [0, 0.7, 0], g: [0.36, 1.3, 0.12], d: [0.6, 0, 0.8] }], [1.5, {}], [2.5, { c: [0.06, -0.12, 0], h: [0, -0.6, 0], g: [-0.02, 1.3, 0.3], d: [-0.68, 0, 0.72] }], [2.9, {}], [3.6, 0], [4, 0]] },
    inspect: { s: 4, cam: NEAR, k: [[0, 0], [0.4, 0], [0.9, { g: [0.13, 1.27, 0.3], d: [-0.74, 0.36, 0.56], u: [0.3, 0.9, 0], h: [0.35, -0.1, 0] }], [1.7, { u: [0.9, 0.5, 0.2] }], [2.6, { u: [-0.5, 0.9, 0] }], [3.2, 0], [4, 0]] },
    ping: { s: 2.4, cam: NEAR, k: [[0, 0], [0.3, 0], [0.62, { lk: 0, l: [-0.14, 1.5, 0.62], g: [0.24, 1.12, 0.18], d: [0, -0.4, 0.92], c: [0.05, 0.42, 0] }], [1.5, {}], [1.9, 0], [2.4, 0]] },
    rest: { s: 60, k: [[0, 0]] },
  };
  // the gun fired at the moments of l: thrown back, a light at its muzzle
  function shots(o, t, X, l) {
    let k = 0, f = 0; for (const a of l) { k = Math.max(k, bump(t, a, 0.14)); f = Math.max(f, bump(t, a, 0.055)); }
    o.g = [o.g[0], o.g[1] + 0.008 * k, o.g[2] - 0.035 * k]; o.d = [o.d[0], o.d[1] + 0.035 * k, o.d[2]]; o.c = [o.c[0] - 0.03 * k, o.c[1], 0]; X.flash = f; return 0;
  }
  MV.has = (id) => !!MOVES[id];
  for (const id in MOVES) { let p = BASE; MOVES[id].at = MOVES[id].k.map(([t, o]) => [t, (p = Object.assign({}, o === 0 ? BASE : p, o || null))]); }
  const at = (L, t) => {
    if (L.length < 2) return Object.assign({}, L[0][1]);
    let i = 0; while (i < L.length - 2 && t >= L[i + 1][0]) i++;
    const A = L[i], B = L[i + 1], k = sm((t - A[0]) / Math.max(1e-3, B[0] - A[0])), o = {}; for (const n of KEYS) o[n] = mixV(A[1][n], B[1][n], k); return o;
  };

  // ---------------- the joints ----------------
  const _Q = new THREE.Quaternion(), arr = (q) => [q.x, q.y, q.z, q.w], put = (ob, q) => ob.quaternion.set(q[0], q[1], q[2], q[3]);
  const wrist = (q, a) => { const w = q[3] < 0 ? -1 : 1, g = 2 * Math.acos(clamp(q[3] * w, -1, 1)); if (g <= a) return q; const k = Math.sin(a / 2) / Math.sin(g / 2); return [q[0] * w * k, q[1] * w * k, q[2] * w * k, Math.cos(a / 2)]; };
  const muzzle = (w) => { const u = w.userData; if (u.mvZ === undefined) { const b = new THREE.Box3(), a = new THREE.Box3(), m = new THREE.Matrix4(), inv = new THREE.Matrix4(); w.updateWorldMatrix(true, true); inv.copy(w.matrixWorld).invert(); w.traverse((o) => { if (!o.isMesh || !o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); a.union(b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); }); u.mvZ = a.isEmpty() ? 0.5 : clamp(-a.min.z, 0.15, 1.1); } return u.mvZ; };
  // the figure put in the places of o, what it holds with it. Where its grip, its muzzle and its left hand came to, into out
  function pose(F, o, held, out) {
    const J = F.J, K = F.mvK || (F.mvK = AV.skel(J)), P0 = [o.p[0], o.p[1] + o.y, o.p[2]], qb = QM.eul(o.b[0], o.b[1], o.b[2]), qc = QM.eul(o.c[0], o.c[1], o.c[2]), qbI = QM.inv(qb), qbc = QM.mul(qb, qc), qbcI = QM.inv(qbc);
    J.body.position.set(P0[0], P0[1], P0[2]); put(J.body, qb); put(J.chest, qc); put(J.head, QM.mul(qbcI, QM.eul(o.h[0], o.h[1], o.h[2])));
    const rel = (p) => QM.add(p, o.p), toC = (p) => QM.sc(QM.sub(QM.rot(QM.inv(qc), QM.rot(qbI, QM.sub(p, P0))), K.chest), 1 / K.cs);
    for (let i = 0; i < 2; i++) {
      const a = i ? o.t1 : o.t0, R = AV.reach2(K.hip[i], QM.rot(qbI, QM.sub(rel(i ? o.f1 : o.f0), P0)), K.T1, K.T2, QM.rot(qbI, [Math.sin(a), 0, Math.cos(a)]), 1);
      put(J.legs[i].hip, R.q); put(J.legs[i].kn, QM.eul(R.x, 0, 0));
    }
    const arm = (i, p) => { const s = J.arms[i].sh.position, R = AV.reach2([s.x, s.y, s.z], toC(p), K.L1, K.L2, QM.rot(qbcI, [(i ? 1 : -1) * 0.55, -1, -0.4]), -1), e = QM.eul(R.x, 0, 0); put(J.arms[i].sh, R.q); put(J.arms[i].el, e); return QM.mul(qbc, QM.mul(R.q, e)); };
    const g = rel(o.g), q1 = arm(1, g), d = QM.nrm(o.d), u = QM.nrm(QM.sub(o.u, QM.sc(d, QM.dot(o.u, d)))); let h = [0, 0, 0, 1], dir = d;
    if (held && held.w) {
      const wq = held.q, W = held.b ? QM.mul(QM.basis(QM.cross(d, u), d, u), QM.inv(held.axes)) : QM.basis(QM.cross(d, u), u, QM.sc(d, -1));
      h = wrist(QM.mul(QM.inv(q1), QM.mul(W, QM.inv(wq))), 1.35); dir = QM.rot(QM.mul(QM.mul(q1, h), wq), held.b || [0, 0, -1]);
    }
    put(J.arms[1].hand, h); const grip = QM.add(g, QM.rot(QM.mul(q1, h), QM.sc(K.hold, K.cs)));
    let l = rel(o.l); if (o.lk > 0 && held && held.gun) l = mixV(l, QM.add(QM.add(grip, QM.sc(dir, clamp(muzzle(held.w) * 0.5, 0.12, 0.34))), [0, -0.035, 0]), o.lk);
    const q0 = arm(0, l); put(J.arms[0].hand, [0, 0, 0, 1]);
    out.grip = grip; out.dir = dir; out.left = l; out.leftUp = QM.rot(q0, [0, -1, 0]); out.q1 = QM.mul(q1, h);
  }

  // ---------------- what else stands on the stage ----------------
  // the ground: worn flags with dark joints, its edge lost in the dark; it goes by under a run. Drawn here, once
  function flags() {
    const n = 512, c = document.createElement('canvas'), b = document.createElement('canvas'); c.width = c.height = b.width = b.height = n; const x = c.getContext('2d'), y = b.getContext('2d'), r = (a) => { const v = Math.sin(a * 91.7 + 13.1) * 43758.5; return v - Math.floor(v); };
    x.fillStyle = '#1d1a17'; x.fillRect(0, 0, n, n); y.fillStyle = '#000'; y.fillRect(0, 0, n, n);
    const rows = [0, 118, 262, 388, 512]; let q = 1;
    for (let j = 0; j < 4; j++) { const cut = [0, 150 + r(q++) * 60, 330 + r(q++) * 60, 512]; for (let i = 0; i < 3; i++) { const v = 78 + r(q++) * 34, g = 4, x0 = cut[i] + g, y0 = rows[j] + g, w = cut[i + 1] - cut[i] - g * 2, h = rows[j + 1] - rows[j] - g * 2; x.fillStyle = `rgb(${v},${v * 0.95},${v * 0.88})`; x.fillRect(x0, y0, w, h); const u = 150 + r(q++) * 60; y.fillStyle = `rgb(${u},${u},${u})`; y.fillRect(x0, y0, w, h); } }
    for (let i = 0; i < 5200; i++) { const a = r(i + 0.3) * n, e = r(i + 0.7) * n, s = 1 + r(i + 0.11) * 3.4, k = r(i + 0.9) > 0.5; x.fillStyle = k ? `rgba(230,220,200,${0.03 + r(i) * 0.05})` : `rgba(0,0,0,${0.05 + r(i) * 0.1})`; x.fillRect(a, e, s, s); y.fillStyle = k ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.14)'; y.fillRect(a, e, s, s); }
    const T = (cv, col) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (col) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return [T(c, true), T(b)];
  }
  function edge() { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, '#fff'); g.addColorStop(0.42, '#c8c8c8'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, n, n); return new THREE.CanvasTexture(c); }
  function build(S) {
    const X = (S.mv = { g: new THREE.Group(), t: 0, id: null, rope: 0, cam: FULL.slice() }), [map, bump0] = flags(), add = (o) => { X.g.add(o); return o; };
    map.repeat.set(3.2, 3.2); bump0.repeat.set(3.2, 3.2);
    X.floor = add(new THREE.Mesh(new THREE.CircleGeometry(3.6, 56), new THREE.MeshStandardMaterial({ map, bumpMap: bump0, bumpScale: 1.6, roughness: 0.94, metalness: 0, alphaMap: edge(), transparent: true, envMapIntensity: 0.35 })));
    X.floor.rotation.x = -PI / 2; X.floor.receiveShadow = true; X.map = map; X.bump = bump0;
    const m2 = map.clone(), b2 = bump0.clone(); m2.repeat.set(0.8, 0.62); b2.repeat.set(0.8, 0.62); m2.needsUpdate = b2.needsUpdate = true;
    X.block = add(new THREE.Mesh(new THREE.BoxGeometry(1.7, LEDGE, 1.5), new THREE.MeshStandardMaterial({ map: m2, bumpMap: b2, bumpScale: 2, roughness: 0.92, metalness: 0, envMapIntensity: 0.4 }))); X.block.castShadow = X.block.receiveShadow = true;
    X.line = add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 6), new THREE.MeshStandardMaterial({ color: 0xb8a888, roughness: 0.8 })));
    const soft = G.Tex && G.Tex.spr && G.Tex.spr.soft, spr = (c, add2) => add(new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: c, transparent: true, depthWrite: false, blending: add2 ? THREE.AdditiveBlending : THREE.NormalBlending })));
    X.fl = spr(0xffc070, true); X.gl = spr(0xffd9a0, true); X.gl2 = spr(0xfff6e4, true); X.sp = spr(0xffe2a8, true); X.puff = []; for (let i = 0; i < 9; i++) X.puff.push(spr(0x8a7f70, false));
    const item = (it) => { try { const o = G.GroundLook.of(it, true).group; return add(o); } catch (e) { return add(new THREE.Group()); } };
    X.nd = item({ type: 'item', id: 'g_frag', n: 1 }); X.bt = item({ type: 'item', id: 'h_water', n: 1 }); X.th = item({ type: 'item', id: 'g_frag', n: 1 });
    X.dust = (o, t, k) => { X.dk = k; X.dt = t; X.dz = o.f0[2]; };
    return X;
  }

  // ---------------- on the stage ----------------
  // what may be in its hand: the gun it was made with, a second one, a blade
  function hands(F) {
    if (F.mvH) return F.mvH; const J = F.J, H = (F.mvH = {}), st = F.st || {};
    if (st.w) H.gun = { w: st.w, q: arr(st.w.quaternion), gun: true };
    if (!J.hold) { J.hold = new THREE.Group(); J.hold.position.set(0, -0.02, 0.06); J.arms[1].hand.add(J.hold); }
    try { const g = G.weapons.displayModel(G.WEAPON_BY_ID[F.mvGun2 || 'sg_pump'] || Object.values(G.WEAPON_BY_ID).find((d) => d.arch === 'shotgun'), {}), w = new THREE.Group(); g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); w.add(g); AV.unturn(w); if (st.w) w.quaternion.copy(st.w.quaternion); J.hold.add(w); H.gun2 = { w, q: arr(w.quaternion), gun: true }; } catch (e) { /* one gun then */ }
    const md = G.MELEE_BY_ID.m_machete || G.MELEE_BY_ID[F.mvMel], M = md ? AV.holdMelee(J, md) : null;
    if (M && M.b) { const e = QM.nrm(QM.sub(M.e, QM.sc(M.b, QM.dot(M.e, M.b)))), q = arr(M.w.quaternion), p = QM.rot(q, QM.sc(M.gp, M.w.scale.x)); M.w.position.set(-p[0], -p[1], -p[2]); H.mel = { w: M.w, q, b: M.b, axes: QM.basis(QM.cross(M.b, e), M.b, e) }; }
    F.root.traverse((o) => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = !(o.material && o.material.transparent); o.receiveShadow = true; } });
    return H;
  }
  // (before the stage's shaders are made: all that will be shown on it is there)
  MV.ready = (S) => { const X = S.mv || build(S); if (X.g.parent !== S.sc) S.sc.add(X.g); if (S.fig) hands(S.fig); return X; };
  MV.on = function (S, id) { const X = MV.ready(S); X.id = MOVES[id] ? id : 'rest'; X.t = 0; X.fresh = true; };
  MV.off = (S) => { if (S.mv && S.mv.g.parent) S.mv.g.parent.remove(S.mv.g); };
  const O = {}, vis = (o, on) => { if (o.visible !== on) o.visible = on; };
  MV.step = function (S, dt) {
    const X = S.mv, F = S.fig, D = X && MOVES[X.id]; if (!D || !F) return;
    X.t += dt; const L = D.s; if (X.t >= L) X.t %= L;
    const t = X.t, o = at(D.at, t); X.rope = X.flash = X.glow = X.nade = X.spark = X.thing = 0; X.drink = -1; X.dk = 0; X.tall = 1; vis(X.block, false);
    const v = (D.go && D.go(o, t, X)) || 0, H = hands(F), name = D.hand ? D.hand(t) : D.w || 'gun', held = H[name] || null;
    for (const n in H) vis(H[n].w, H[n] === held);
    if (H.gun2 && name === 'gun2' && !H.gun2.w.visible) vis(H.gun2.w, true);
    pose(F, o, held, O);
    // the way it faces, turned by the hand too; the ground under it goes by
    const yaw = (D.yaw === undefined ? SIDE : D.yaw) + S.yaw, c = D.cam || FULL, k = X.fresh ? 1 : Math.min(1, dt * 5); X.fresh = false;
    F.root.rotation.y = yaw; X.g.rotation.y = yaw; X.g.scale.x = -1; X.map.offset.y = X.bump.offset.y = (X.map.offset.y - v * dt * 3.2 / 7.2) % 1;
    X.cam[0] = mix(X.cam[0], c[0], k); X.cam[1] = mix(X.cam[1], c[1], k); X.cam[2] = mix(X.cam[2] || 0, c[2] || 0, k); S.cam.position.set(X.cam[2], X.cam[0], X.cam[1]);
    // (everything on the stage is in the figure's own space: the group turns with it)
    const set = (s, p, r, a) => { vis(s, a > 0.004); if (a <= 0.004) return; s.position.set(p[0], p[1], p[2]); s.scale.setScalar(r); s.material.opacity = Math.min(1, a); };
    X.block.scale.y = X.tall; X.block.position.set(0, LEDGE / 2 * X.tall, 0.5 + 0.75);
    vis(X.line, X.rope > 0); if (X.rope > 0) { const a = O.left, b = QM.add(a, QM.sc(QM.nrm([-0.04, 0.72, 0.7]), 3.4 * X.rope)), m = QM.sc(QM.add(a, b), 0.5), dd = QM.sub(b, a); X.line.position.set(m[0], m[1], m[2]); X.line.scale.set(1, QM.len(dd), 1); X.line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...QM.nrm(dd))); }
    const mz = held && held.gun ? QM.add(O.grip, QM.add(QM.sc(O.dir, muzzle(held.w) + 0.06), [0, 0.045, 0])) : [0, 0, 0];
    set(X.fl, mz, 0.34 + 0.2 * X.flash, X.flash); const lh = QM.add(O.left, QM.sc(O.leftUp, 0.1)); set(X.gl, lh, 0.3 + 0.55 * X.glow, 0.55 * Math.min(1.3, X.glow)); set(X.gl2, lh, 0.1 + 0.16 * X.glow, Math.min(1, X.glow));
    set(X.sp, QM.add(O.grip, QM.sc(O.dir, 0.34)), 0.18 + 0.3 * X.spark, X.spark);
    // the throwable: in the hand, then on its way
    vis(X.nd, X.nade > 0); if (X.nade === 1) { const p = QM.add(O.grip, QM.rot(O.q1, [0, -0.05, 0])); X.nd.position.set(p[0], p[1], p[2]); X.nl = p; put(X.nd, O.q1); } else if (X.nade === 2) { const n = X.nt, p = X.nl || [0, 1.6, 0.4]; X.nd.position.set(p[0] * (1 - n), p[1] + 0.9 * n - 1.1 * n * n, p[2] + 3.4 * n); X.nd.rotation.x = n * 9; }
    vis(X.bt, X.drink >= 0); if (X.drink >= 0) { const p = QM.add(O.left, QM.sc(O.leftUp, 0.07)); X.bt.position.set(p[0], p[1], p[2]); X.bt.rotation.set(-2.1 * X.drink, 0, 0); }
    vis(X.th, X.thing > 0); if (X.thing === 1) X.th.position.set(-0.08, 0.06, 0.66); else if (X.thing === 2) { const p = QM.add(O.left, QM.sc(O.leftUp, 0.08)); X.th.position.set(p[0], p[1], p[2]); }
    for (let i = 0; i < X.puff.length; i++) { const a = i / X.puff.length * 6.283 + 0.4, u = X.dk > 1 ? clamp(X.dt / 0.8, 0, 1) : ((X.dt * 1.7 + i * 0.37) % 1), r = X.dk > 1 ? 0.2 + 0.95 * Math.sqrt(u) : 0; const p = X.dk > 1 ? [Math.cos(a) * r, 0.08 + 0.12 * u, 0.3 + Math.sin(a) * r] : [Math.cos(a) * 0.14, 0.05 + 0.12 * u, X.dz - 0.1 - u * 1.1]; set(X.puff[i], p, (0.3 + 0.55 * u) * (X.dk > 1 ? 1 : 0.7), X.dk ? 0.24 * (1 - u) * Math.min(1, u * 8) : 0); }
    // (a move that cannot run into its beginning: dark for a moment)
    const dark = !!D.cut && (t > L - 0.16 || t < 0.02); if (X.dark !== dark && S.cv) { X.dark = dark; S.cv.classList.toggle('dk', dark); }
  };
})();
