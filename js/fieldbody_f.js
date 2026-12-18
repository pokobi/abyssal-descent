'use strict';
// Bodies of their own for four of fieldfoes.js's foes of the ice cave and the shaft (they wore the old wraith's and golem's):
//   霜の亡霊 a gaunt traveller frozen where he lay, carried a hand over the floor: a hooded greatcoat and a shoulder cape stiff with
//           hoarfrost, its hem torn into tatters hung with icicles, the beard frozen white, the hands bare and black at the fingertips
//   鎖の亡者 a dead hoistman hanging as from the winding rope: the neck broken and the head fallen to one side, the lift's chain
//           wound about his chest and over his shoulder, its end a forged cargo hook in his right hand, a coil of it in his left
//   氷の番人 a hunched giant of glacier ice: grey moraine banded through it and stones frozen in, a ridge of six-sided crystals
//           grown out of the back and the forearms, fists the size of a man's chest
//   岩の番人 a block figure hewn out of the shaft wall: square cut, the strata in it, the chisel's marks and the half-round grooves of
//           the drill holes, iron rock bolts and their plates driven into its cracks, a head of one stone with two drilled eyes
// The frame and its ways (reaching, stepping, the strike read from atk and wind) are fieldbody_c.js's (X.HB); what they do is
// fieldfoes.js's: the poses read only what every screen has of a foe, so a guest's copy moves as the host's does.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB;
  if (!H) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, HAND, handFn, headFn, EYE, eyeGeo, flipU, reach, step, toSpine, dirToSpine, phase, sag, settle, inRoot } = H;
  const SS = () => G.GFX.S, PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const named = (Gm) => { for (const k in Gm) { const g = Gm[k]; if (g && g.isBufferGeometry) g.name = k; } return Gm; };
  const hsh = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

  // ---------------------------------------------------------------- colours
  // c, varied by a noise of fineness f (j: how much); frost (FROST) laid on where the surface faces up and on its ridges
  const FROST = [0.8, 0.86, 0.9];
  const frosty = (c, j, f, seed, amt) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * f + seed, y * f, z * f + seed * 0.3), m = 1 + (n - 0.5) * j * 2, k = c01((ny - 0.35) * 1.8 + (vn(x * 22 + seed, y * 22, z * 22) - 0.5) * 1.6 + (amt || 0));
    o[0] = lerp(c[0] * m, FROST[0], k); o[1] = lerp(c[1] * m, FROST[1], k); o[2] = lerp(c[2] * m, FROST[2], k);
  };
  // c with grime (SOOT) in the creases of the noise
  const SOOT = [0.06, 0.055, 0.05];
  const grimy = (c, j, f, seed, amt) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * f + seed, y * f, z * f + seed * 0.3), m = 1 + (n - 0.5) * j * 2, s = c01((vn(x * 7 + seed, y * 7, z * 7) - 0.5) * 2.2 + (amt || 0));
    o[0] = lerp(c[0] * m, SOOT[0], s); o[1] = lerp(c[1] * m, SOOT[1], s); o[2] = lerp(c[2] * m, SOOT[2], s);
  };
  // worked iron: dark in the body, bright where an edge is worn (e: 0..1 how near an edge), rust where neither
  const iron = (c, hi, e, seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 30 + seed, y * 30, z * 30), k = 0.78 + 0.4 * n, w = c01(e(x, y, z)), r = c01((vn(x * 14 + seed, y * 14, z * 14) - 0.55) * 3) * (1 - w);
    o[0] = lerp(lerp(c[0] * k, hi[0], w), 0.3, r * 0.6); o[1] = lerp(lerp(c[1] * k, hi[1], w), 0.16, r * 0.6); o[2] = lerp(lerp(c[2] * k, hi[2], w), 0.09, r * 0.6);
  };
  // a sculpted hard thing: its outward edges and ridges lit toward hi, its hollows left dark
  function sculptE(fn, b0, b1, cell, col, uvk, hi, amt) {
    const g = sculpt(fn, b0, b1, cell, col, uvk), ps = g.attributes.position, c = g.attributes.color.array, r = 0.014, q = hi.map((v) => Math.pow(v, 2.2));
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
      const m = (fn(x + r, y, z) + fn(x - r, y, z) + fn(x, y + r, z) + fn(x, y - r, z) + fn(x, y, z + r) + fn(x, y, z - r)) / 6 - fn(x, y, z), k = c01((m / r - 0.04) * (amt || 6));
      c[i * 3] = lerp(c[i * 3], q[0], k); c[i * 3 + 1] = lerp(c[i * 3 + 1], q[1], k); c[i * 3 + 2] = lerp(c[i * 3 + 2], q[2], k);
    }
    return g;
  }
  // icicles hung from points (each [x, y, z, length, radius]): cones point down, a little crooked, one shape
  function icicles(list, seed) {
    const parts = list.map((p, i) => xf(new THREE.ConeGeometry(p[4], p[3], 5, 1), [p[0], p[1] - p[3] / 2, p[2]], [PI + (hsh(i, seed) - 0.5) * 0.25, hsh(i, seed + 1) * 3, (hsh(i, seed + 2) - 0.5) * 0.25]));
    return paint(cmerge(parts), (x, y, z, nx, ny, nz, o) => { const n = vn(x * 60 + seed, y * 60, z * 60); o[0] = 0.62 + 0.2 * n; o[1] = 0.74 + 0.16 * n; o[2] = 0.82 + 0.12 * n; }, 20);
  }
  // a six-sided crystal from the origin up y: its body r across, h long, a point of tip on it (one shape for many)
  const crystal = (r, h, tip) => cmerge([xf(new THREE.CylinderGeometry(r, r * 1.08, h, 6, 1), [0, h / 2, 0]), xf(new THREE.ConeGeometry(r, tip, 6, 1), [0, h + tip / 2, 0])]);

  // ---------------------------------------------------------------- holding a thing (fieldbody_d.js's way)
  // A tool's group hangs from the spine with its grip (the origin) at g, its haft (-y) along d, its face (+z) toward f (root space)
  const _gp = V(), _gd = V(), _gf = V(), _gx = V(), _gy = V(), _gm = new THREE.Matrix4();
  function hold(J, tool, g, d, f) {
    _gp.copy(g); toSpine(J, _gp); _gd.copy(d).normalize(); dirToSpine(J, _gd); _gf.copy(f); dirToSpine(J, _gf);
    _gy.copy(_gd).negate(); _gf.addScaledVector(_gy, -_gf.dot(_gy)); if (_gf.lengthSq() < 1e-6) _gf.set(0, 0, 1); _gf.normalize(); _gx.crossVectors(_gy, _gf);
    _gm.makeBasis(_gx, _gy, _gf); tool.quaternion.setFromRotationMatrix(_gm); tool.position.copy(_gp);
  }
  // a leg hanging from the hip (no floor under it): the thigh swung th (+: back), the knee bent kn, the foot's toes down by an
  const dangle = (Lg, th, kn, an, fx) => { Lg.hip.rotation.set(th, 0, fx || 0); Lg.kn.rotation.set(kn, 0, 0); Lg.an.rotation.set(an, 0, -(fx || 0)); };
  const toeOut = (Lg, a) => { Lg.an.rotation.y = a; };

  // ================================================================ 霜の亡霊
  X.PLANCOL.rimeghost = { skin: '#8a98a2', sec: '#2a3038', rough: 0.85, blood: 0x7a8c98, tex: 'skin' };
  // (hipY: the hips a hand higher than a man's stand: the feet hang over the floor)
  const PR = { hipY: 1.22, hipX: 0.082, L1: 0.45, L2: 0.44, ank: 0.07, spY: 0.1, T: 0.49, shX: 0.165, A1: 0.35, A2: 0.31, g: 0.74, gn: 0.7, hs: 1.15, fing: 1.2, hd: 1.0, gripY: 0.1, nz: 0.04 };
  const RCLOAK = [0.42, 0.45, 0.48], RSKIN = [0.6, 0.66, 0.7], RWRAP = [0.3, 0.27, 0.23], RFUR = [0.46, 0.44, 0.41];
  const rimeGeo = () => gk('f_rime', () => {
    const P = PR, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    const wool = (seed, amt) => frosty(RCLOAK, 0.22, 12, seed, (amt || 0) + 0.05);
    // the greatcoat: buttoned to the throat, a rope tied about the waist, stiff folds
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.026 - 0.004 * Math.sin(a * 6 + y * 9) - 0.003 * Math.sin(y * 50 + a * 3) * c01(1 - Math.abs(y - 0.05) * 5);
      d = S.smin(d, S.sph(Math.abs(x), y, z, P.shX + 0.01, T - 0.04, -0.01, 0.062), 0.03);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.034, Math.abs(x - 0.025) - 0.012, 0.004), 0.004);
      d = S.smin(d, S.tor(x, y, z, 0, 0.07, 0.008, 0, 1, 0.08, 0.142, 0.016), 0.01);
      return d;
    }, [-0.28, -0.12, -0.21], [0.28, T + 0.12, 0.21], 0.0162, (x, y, z, nx, ny, nz, o) => (Math.abs(y - 0.07 - z * 0.08) < 0.022 && Math.hypot(x, z) > 0.12 ? grimy(RWRAP, 0.3, 30, 3) : wool(1, 0))(x, y, z, nx, ny, nz, o), 6);
    // the shoulder cape: round from the neck to over the upper arm, cut ragged, icicles hung from its hem
    const capeAt = (u, v, o) => { const a = (u - 0.5) * 2 * PI, rag = 0.05 * Math.pow(Math.abs(Math.sin(a * 5 + 1.3)), 3) + 0.025 * vn(a * 4, 2, 1), k = c01(v / 0.45), r = 0.09 + (0.165 + 0.015 * Math.cos(a)) * Math.sin(k * PI / 2) + 0.025 * c01((v - 0.45) / 0.55) + 0.006 * Math.sin(a * 11) * v; o[0] = Math.sin(a) * r * 1.12; o[1] = T + 0.06 - 0.075 * k * k - (0.2 + rag) * c01((v - 0.4) / 0.6); o[2] = Math.cos(a) * r * 0.86 - 0.015; };
    Gm.cape = paint(sheet(capeAt, 28, 8, 0.016, true), wool(2, 0.15), 6);
    { const L = [], q = [0, 0, 0]; for (let i = 0; i < 28; i++) { if (hsh(i, 5) < 0.4) continue; capeAt(i / 28, 1, q); L.push([q[0] * 0.97, q[1] + 0.008, q[2] * 0.97, 0.04 + 0.08 * hsh(i, 6), 0.008 + 0.006 * hsh(i, 7)]); } Gm.capeIce = icicles(L, 3); }
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.024, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0189, wool(3, -0.3), 6);
    // the skirts to the shin in four, lapped before and split behind, torn at the hem into stiff tatters; icicles along it
    const skirtAt = (a0, a1, seed) => (u, v, o) => {
      const a = lerp(a0, a1, u), rag = 0.09 * Math.pow(Math.abs(Math.sin(a * 7 + seed)), 4) + 0.05 * vn(a * 9 + seed, 3, 1), len = 0.74 - rag;
      const r = lerp(0.165, 0.25, Math.pow(v, 0.9)) + 0.014 * Math.sin(a * 9 + seed) * v + 0.016 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.1, -len, v); o[2] = Math.cos(a) * r * 0.92;
    };
    const SK = { FR: [-0.04, -1.55, 1], FL: [1.62, 0.1, 2], BR: [-1.5, -3.08, 3], BL: [3.1, 1.48, 4] };
    for (const k in SK) {
      const at = skirtAt(SK[k][0], SK[k][1], SK[k][2]);
      Gm['sk' + k] = paint(sheet(at, 10, 9, 0.017), (x, y, z, nx, ny, nz, o) => { wool(SK[k][2] + 4, -0.2)(x, y, z, nx, ny, nz, o); const f = 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 9 + SK[k][2])); o[0] *= f; o[1] *= f; o[2] *= f; }, 6);
      const L = [], q = [0, 0, 0];
      for (let i = 0; i <= 10; i++) { if (hsh(i, SK[k][2] * 7) < 0.45) continue; at(i / 10, 1, q); L.push([q[0] * 0.96, q[1] + 0.01, q[2] * 0.96, 0.05 + 0.1 * hsh(i, SK[k][2] * 7 + 1), 0.009 + 0.007 * hsh(i, SK[k][2] * 7 + 2)]); }
      Gm['ice' + k] = icicles(L, SK[k][2]);
    }
    // the sleeves stiff, the cuffs wide and frozen; the hands bare, thin, blue-grey and black at the ends of the fingers
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.026 - 0.003 * Math.sin(y * 50 + z * 20), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0146, wool(5, 0), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.026 - 0.003 * Math.sin(y * 45 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.11, 0, 0, -P.A2 + 0.03, 0, 0.052, 0.066), 0.012); d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.08, 0, 0, -P.A2 + 0.02, 0, 0.034, 0.054), 0.004); return S.smax(d, -(y + P.A2 - 0.03), 0.004); }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0134, wool(6, 0), 6);
    { const L = []; for (let i = 0; i < 9; i++) { if (hsh(i, 9) < 0.35) continue; const a = i / 9 * PI * 2; L.push([Math.sin(a) * 0.06, -P.A2 + 0.03, Math.cos(a) * 0.06, 0.03 + 0.05 * hsh(i, 10), 0.007]); } Gm.cuffIce = icicles(L, 8); }
    const bite = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 50, y * 50, z * 50), k = 0.82 + 0.3 * n, b = c01((-y - 0.125 * P.hs) * 30 + (n - 0.5) * 2); o[0] = lerp(RSKIN[0] * k, 0.07, b); o[1] = lerp(RSKIN[1] * k, 0.065, b); o[2] = lerp(RSKIN[2] * k, 0.075, b); };
    Gm.handR = sculpt(handFn(P, HAND.claw, [0.7, 0.4]), [-0.06, -0.23, -0.07], [0.09, 0.03, 0.08], 0.0067, bite, 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    // the legs wrapped in strips of cloth bound with cord; boots of hide bound the same
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.014 - 0.004 * Math.max(0, Math.sin(y * 70 + x * 20)), [-0.11, -P.L1 - 0.08, -0.11], [0.11, 0.07, 0.11], 0.0171, frosty(RWRAP, 0.25, 16, 8, -0.4), 6);
    Gm.boot = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.018 - 0.005 * Math.max(0, Math.sin(y * 60 + x * 25)); d = S.smin(d, S.cone(x, y, z, 0, -0.18, 0.004, 0, -P.L2 + 0.02, 0.006, 0.054, 0.05), 0.012); return d; }, [-0.1, -P.L2 - 0.03, -0.1], [0.1, 0.08, 0.1], 0.0162, frosty([0.17, 0.14, 0.11], 0.25, 18, 9, -0.3), 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.014, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.0115, frosty([0.15, 0.12, 0.1], 0.25, 18, 10, -0.3), 8);
    // the head: gaunt, the mouth fallen open, the nose and the ears black with frost; the beard frozen into a white mass of points
    const hd = headFn(P, { gaunt: 1, gape: 0.35 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.16], 0.0085, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 30, y * 30, z * 30), k = 0.84 + 0.25 * n;
      o[0] = RSKIN[0] * k; o[1] = RSKIN[1] * k; o[2] = RSKIN[2] * k;
      const blk = Math.max(c01((z - 0.098) * 60) * c01(1 - Math.abs(y - 0.16) * 20), c01((Math.abs(x) - 0.07) * 50) * c01(1 - Math.abs(y - 0.17) * 18), c01(1 - Math.hypot(x, (y - 0.115) * 1.6) * 30) * c01((z - 0.07) * 40));
      o[0] = lerp(o[0], 0.08, blk * 0.85); o[1] = lerp(o[1], 0.07, blk * 0.85); o[2] = lerp(o[2], 0.08, blk * 0.85);
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.35; o[1] *= 0.36; o[2] *= 0.4; }
    }, 12);
    Gm.beard = sculpt((x, y, z) => {
      let d = S.smax(S.ell(x, y, z, 0, 0.1, 0.045, 0.068, 0.07, 0.06), -S.ell(x, y, z, 0, 0.15, 0.0, 0.07, 0.07, 0.08), 0.012);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.115, 0.1, 0.026, 0.018, 0.04), 0.008);
      for (let i = 0; i < 7; i++) { const bx = (i - 3) * 0.018, bz = 0.075 - Math.abs(i - 3) * 0.008; d = S.smin(d, S.cone(x, y, z, bx, 0.06, bz, bx * 1.1, -0.02 - 0.03 * hsh(i, 12), bz + 0.012, 0.014, 0.002), 0.012); }
      for (const s of [-1, 1]) d = S.smin(d, S.cap(x, y, z, s * 0.016, 0.2, 0.088, s * 0.048, 0.202, 0.08, 0.008), 0.006);
      return d - 0.002 * Math.sin(y * 300 + x * 120);
    }, [-0.1, -0.07, -0.04], [0.1, 0.22, 0.14], 0.0082, (x, y, z, nx, ny, nz, o) => { const n = vn(x * 120, y * 40, z * 120); o[0] = 0.6 + 0.25 * n; o[1] = 0.64 + 0.24 * n; o[2] = 0.68 + 0.22 * n; }, 24);
    // the hood: deep, about the face a ruff of fur gone stiff and white at the tips; its fall onto the back
    Gm.hood = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.19, -0.025, 0.104, 0.14, 0.128);
      d = S.smin(d, S.cone(x, y, z, 0, 0.24, -0.08, 0, 0.3, -0.17, 0.06, 0.012), 0.04);
      d = S.smin(d, S.cap(x, y, z, 0, 0.16, -0.08, 0, -0.04, -0.11, 0.08), 0.05);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.185, -0.01, 0.094, 0.118, 0.12), 0.01);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.16, 0.14, 0.085, 0.13, 0.1), 0.02);
      d = S.smin(d, S.tor(x, y, z, 0, 0.175, 0.07, 0, 0.12, 1, 0.094, 0.016) - 0.005 * vn(Math.atan2(x, y - 0.175) * 14, z * 30, 1), 0.01);
      return d - 0.003 * Math.sin(Math.atan2(x, z) * 8 + y * 20);
    }, [-0.16, -0.1, -0.24], [0.16, 0.38, 0.14], 0.0105, (x, y, z, nx, ny, nz, o) => { const r = Math.hypot(x, (y - 0.175) * 0.9) > 0.07 && z > 0.035; (r ? frosty(RFUR, 0.25, 20, 13, 0.3) : wool(14, -0.25))(x, y, z, nx, ny, nz, o); }, 8);
    return named(Gm);
  });

  B.rimeghost = function (root, M) {
    const P = PR, Gm = rimeGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.6 }), wool = mkMat(M, { roughness: 1 }, 'wool'), hide = mkMat(M, { roughness: 0.8 }, 'leather');
    const ice = mkMat(M, { roughness: 0.12, metalness: 0.05 }, 'ice');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, wool); put(spine, Gm.cape, wool); put(spine, Gm.capeIce, ice); put(hips, Gm.seat, wool);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], wool); put(sk[k], Gm['ice' + k], ice); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'f_rsu'), wool); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'f_rsf'), wool); put(A.el, Gm.cuffIce, ice); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, hide); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.beard, ice); put(head, Gm.hood, wool);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.01, 0, 0, 0, 0.0062); }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, sway: 0 };
    const fa = { vy: 0, blood: 0x7a8c98 };
    const pole = V(), tg = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0;
      if (ph === 2) st.last = 1;
      st.sway = dt ? U.damp(st.sway, mv, 3, dt) : mv;
      const dr = st.sway;
      // the breath into the hands: up to the mouth (..0.5), the shoulders drawn in, the head bowed into them, shaking (..1)
      const cup = ph === 1 ? seg(w, 0, 0.5) : 0, hunch = ph === 1 ? seg(w, 0.3, 1) : 0, shiver = ph === 1 && w > 0.5 ? Math.sin(t * 37) * 0.012 : 0;
      // and out: the arms flung wide before him as the breath goes (sT ..0.12), held, sinking
      const fling = ph === 2 ? seg(st.sT, 0, 0.12) : 0, rec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.55) : 0;
      const out = Math.max(fling, rec * 0.9), busy = Math.max(cup, out);
      // the body: carried a hand over the floor, rising and falling slowly; leaning into the way it goes, the legs and the coat behind
      const hy = hy0 + Math.sin(t * 1.5) * 0.045 + Math.sin(t * 0.61) * 0.02 - fl * 0.03 - 0.03 * hunch + 0.05 * fling;
      hips.position.set(0, hy, -0.06 * hunch + 0.05 * fling);
      hips.rotation.set(-0.12 * dr - 0.05 * hunch, Math.sin(t * 0.37) * 0.08 * (1 - busy), 0);
      spine.rotation.set(0.16 + 0.22 * dr + 0.3 * hunch - 0.25 * fling - fl * 0.35 + Math.sin(t * 1.5 + 0.6) * 0.02 + shiver, Math.sin(t * 0.29) * 0.06 * (1 - busy), Math.sin(t * 0.43) * 0.04);
      head.rotation.set(-0.05 + 0.4 * hunch - 0.45 * fling + 0.1 * dr + fl * 0.3 + Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.31) * 0.2 * (1 - busy) * (1 - dr), 0.12 * (1 - busy) * Math.sin(t * 0.23));
      // the legs hang, the feet's toes down; they trail as it moves and swing a little out of time with each other
      for (const l of L) { const s = l.s, ph2 = t * 1.1 + (s > 0 ? 1.7 : 0); dangle(l, 0.06 + 0.45 * dr + 0.05 * Math.sin(ph2) - 0.12 * fling + 0.1 * hunch, 0.22 + 0.25 * dr + 0.06 * Math.sin(ph2 + 0.8) + 0.15 * hunch, 0.75 + 0.1 * Math.sin(ph2 + 1.4), s * 0.03); toeOut(l, s * 0.15); }
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x, flare = 0.25 * dr + 0.35 * fling - 0.05 * hunch;
      sk.FL.rotation.set(lt * 0.6 + flare, 0, 0.03 + 0.05 * fling); sk.FR.rotation.set(rt * 0.6 + flare, 0, -0.03 - 0.05 * fling);
      sk.BL.rotation.set(lt * 0.5 + flare * 1.2 - 0.02, 0, 0.03); sk.BR.rotation.set(rt * 0.5 + flare * 1.2 - 0.02, 0, -0.03);
      settle(root);
      // the hands: hanging a little before it, loose, the fingers crooked; to the mouth; flung out wide
      for (const A of arms) {
        const s = A.s, sw = Math.sin(t * 1.2 + (s > 0 ? 2 : 0)) * 0.03;
        tg.set(s * 0.25, -0.26 + sw, 0.1 - 0.12 * dr);
        tg.lerp(pole.set(s * 0.035, T + 0.08, 0.2), cup);
        tg.lerp(pole.set(s * 0.58, T * 0.82, 0.32), out);
        reach(A, P, tg.x, tg.y + shiver, tg.z, pole.set(s * 0.7, -0.5, -0.4 + 0.5 * cup), null, s * (0.3 - 0.9 * cup + 1.2 * out));
      }
    }
    function die(k) {
      // it is let fall: the feet down to the floor, the knees go, and over onto its face
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * PI * 0.47, 0, 0.12 * k2); root.position.set(0, -0.2 * k1 + k2 * 0.2, k2 * 0.3);
      const hy = lerp(hy0, 0.6, k1) + 0.36 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.2, 0.7, k1) * (1 - k2), 0, 0); head.rotation.set(0.3 * k1 * (1 - k2) - 0.2 * k2, 0.6 * k2, 0);
      for (const l of L) dangle(l, -0.9 * k1 * (1 - k2) + 0.1 * k2, 1.6 * k1 * (1 - k2 * 0.8), 0.3, 0);
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.3 * k2, 0, A.s * (0.15 + 0.4 * k2)); A.el.rotation.set(-0.5 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0.2 * k1 * (1 - k2), 0, 0);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.33, r: 0.42, fa, hover: true, core: { r: 0.2, o: V(0, hy0 + 0.25, 0) },
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.18, 0.02) }, { n: spine, r: 0.21, part: 'body', o: V(0, T * 0.52, 0.02) }, { n: hips, r: 0.2, part: 'body', o: V(0, -0.1, 0) }, { n: hips, r: 0.2, part: 'body', o: V(0, -0.45, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [wool, hide, ice],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, phase(st, a, dt, 99, false));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ================================================================ 鎖の亡者
  X.PLANCOL.chainghost = { skin: '#6a6660', sec: '#2a2622', rough: 0.85, blood: 0x3a3028, tex: 'skin' };
  const PH = { hipY: 1.2, hipX: 0.085, L1: 0.42, L2: 0.41, ank: 0.07, spY: 0.1, T: 0.46, shX: 0.17, A1: 0.33, A2: 0.3, g: 0.82, gn: 0.8, hs: 1.12, fing: 1.05, hd: 0.97, gripY: 0.1, nz: 0.03 };
  const JACK = [0.22, 0.24, 0.25], VEST = [0.36, 0.34, 0.3], HTROU = [0.17, 0.16, 0.15], HSKIN = [0.44, 0.42, 0.39], CHI = [0.2, 0.19, 0.18];
  // the lift's chain: links heavier than a jailer's, laid one draw however long (LINK the pitch from one to the next)
  const LINK = 0.072;
  const hLinkGeo = () => gk('f_hlink', () => paint(xf(new THREE.TorusGeometry(0.03, 0.0095, 4, 8), [0, 0, 0], [0, 0, 0], [1, 1.5, 1]), iron(CHI, [0.46, 0.43, 0.4], () => 0.35, 31), 30));
  const _cd = V(), _cp = V(), _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion(), _cq3 = new THREE.Quaternion(), _cm = new THREE.Matrix4(), UP = V(0, 1, 0), ONE = V(1, 1, 1);
  function lay(im, pts, n, k, i0) {
    let carry = 0; i0 = i0 || 0;
    for (let i = i0; i + 1 < i0 + n; i++) {
      const a = pts[i], b = pts[i + 1]; _cd.subVectors(b, a); const Ln = _cd.length(); if (Ln < 1e-4) continue; _cd.divideScalar(Ln);
      _cq.setFromUnitVectors(UP, _cd); let s = carry;
      for (; s < Ln && k < im.userData.max; s += LINK) { _cp.copy(a).addScaledVector(_cd, s); _cq2.setFromAxisAngle(UP, k & 1 ? PI / 2 : 0); _cm.compose(_cp, _cq3.copy(_cq).multiply(_cq2), ONE); im.setMatrixAt(k++, _cm); }
      carry = s - Ln;
    }
    return k;
  }
  const hookGeo = () => gk('f_hook', () => {
    const S = SS();
    // a forged cargo hook, its eye at the origin (where the chain is shackled), the shank down -y, the bill curling round to +z
    return sculptE((x, y, z) => {
      let d = S.tor(x, y, z, 0, -0.03, 0, 1, 0, 0, 0.032, 0.012);
      d = S.smin(d, S.cone(x, y, z, 0, -0.06, 0, 0, -0.17, 0, 0.02, 0.026), 0.01);
      const pts = []; for (let i = 0; i <= 10; i++) { const a = -0.15 + i / 10 * 3.6, r = 0.085 - 0.012 * i / 10; pts.push([0, -0.255 + Math.cos(a) * -r, Math.sin(a) * -r]); }
      d = S.smin(d, S.chain(x, y, z, pts, 0.03, 0.009, 0.01, 1.02), 0.02);
      return S.smax(d, Math.abs(x) - 0.022, 0.006);
    }, [-0.06, -0.37, -0.14], [0.06, 0.03, 0.14], 0.0067, iron([0.16, 0.15, 0.14], [0.55, 0.52, 0.48], (x, y, z) => (Math.abs(x) - 0.012) * 40, 32), 14, [0.5, 0.47, 0.43], 6);
  });
  // a coil of the chain hung over a hand: three loops of links from the origin down
  const coilGeo = () => gk('f_coil', () => {
    const L = [];
    for (let j = 0; j < 3; j++) { const R = 0.15 + 0.025 * j, n = Math.floor(2 * PI * R / LINK); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, x = (j - 1) * 0.02, y = -R + Math.cos(a) * R * 1.05, z = Math.sin(a) * R * 0.5 + 0.02 * j, ta = Math.atan2(-Math.sin(a) * 1.05, Math.cos(a) * 0.5); L.push(xf(new THREE.TorusGeometry(0.03, 0.0095, 4, 8), [x, y, z], [ta, i & 1 ? PI / 2 : 0, 0], [1, 1.5, 1])); } }
    return paint(cmerge(L), iron(CHI, [0.46, 0.43, 0.4], () => 0.35, 33), 30);
  });
  const hookBodyGeo = () => gk('f_chaing', () => {
    const P = PH, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the work jacket of oiled canvas hanging open over a vest, a broad belt; black with the shaft's grime about the hem and cuffs
    Gm.jacket = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.024 - 0.004 * Math.sin(a * 5 + y * 12) - 0.003 * Math.sin(y * 48 + a * 3);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.86, -0.025, 0, T + 0.06, -0.02, 0.1, 0.085), 0.02);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.84, 0.02, 0, T + 0.12, 0.0, 0.06, 0.07), 0.008);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.034, Math.abs(y - 0.07) - 0.03, 0.004), 0.004);
      return d;
    }, [-0.28, -0.12, -0.21], [0.28, T + 0.14, 0.21], 0.0162, (x, y, z, nx, ny, nz, o) => {
      const open = z > 0.06 && Math.abs(x) < 0.055 + 0.03 * c01((y - T * 0.5) * 4), belt = Math.abs(y - 0.07) < 0.032 && !open;
      (belt ? grimy([0.15, 0.11, 0.08], 0.3, 20, 2, -0.3) : open ? grimy(VEST, 0.2, 30, 3, -0.1) : grimy(JACK, 0.22, 14, 1, -0.2 + c01((0.05 - y) * 4)))(x, y, z, nx, ny, nz, o);
    }, 6);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.02 - 0.003 * Math.sin(x * 40 + y * 30), [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0171, grimy(HTROU, 0.2, 14, 4, -0.2), 6);
    // the jacket's skirt: to the top of the thigh, open before, torn at one side
    Gm.skirt = paint(sheet((u, v, o) => { const a = lerp(0.42, 2 * PI - 0.42, u), r = lerp(0.17, 0.215, v) + 0.006 * Math.sin(a * 7) * v; o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.04, -0.24 + 0.06 * Math.pow(Math.max(0, Math.sin(a * 3 + 1)), 6) + 0.02 * vn(a * 6, 1, 1), v); o[2] = Math.cos(a) * r * 0.95; }, 22, 4, 0.014), grimy(JACK, 0.22, 14, 5, 0.1), 6);
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.02 - 0.003 * Math.sin(y * 50 + z * 30), [-0.11, -P.A1 - 0.06, -0.11], [0.11, 0.1, 0.11], 0.0146, grimy(JACK, 0.22, 16, 6, -0.2), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.02 - 0.003 * Math.sin(y * 45 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.08, 0, 0, -P.A2 + 0.03, 0, 0.044, 0.05), 0.01); return S.smax(d, -(y + P.A2 - 0.03), 0.004); }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0134, grimy(JACK, 0.22, 16, 7, 0.1), 6);
    const dskin = (seed, amt) => grimy(HSKIN, 0.25, 40, seed, amt);
    Gm.handR = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.21, -0.07], [0.09, 0.03, 0.08], 0.0067, dskin(9, 0.1), 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.016 - 0.003 * Math.sin(y * 36 + x * 24), [-0.12, -P.L1 - 0.08, -0.12], [0.12, 0.07, 0.12], 0.0171, grimy(HTROU, 0.22, 14, 10, -0.1), 6);
    // the trousers torn off ragged below the knee, the shin bare and grey; worn boots to the ankle
    Gm.shin = sculpt((x, y, z) => { let d = sh(x, y, z); d = S.smin(d, S.smax(sh(x, y, z) - 0.018, -0.1 - 0.03 * vn(Math.atan2(x, z) * 3, 1, 1) - y, 0.006), 0.004); d = S.smin(d, S.smax(sh(x, y, z) - 0.02, y + P.L2 - 0.12, 0.006), 0.006); return d; }, [-0.1, -P.L2 - 0.03, -0.1], [0.1, 0.08, 0.1], 0.0146, (x, y, z, nx, ny, nz, o) => (y > -0.13 ? grimy(HTROU, 0.22, 14, 11, 0) : y < -P.L2 + 0.13 ? grimy([0.12, 0.095, 0.075], 0.25, 18, 12, 0) : dskin(13, -0.1))(x, y, z, nx, ny, nz, o), 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.016, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.011, grimy([0.12, 0.095, 0.075], 0.25, 18, 14, 0), 8);
    // the head: dead and grimed, the jaw hanging; the hair matted flat with the wet
    const hd = headFn(P, { gaunt: 0.85, gape: 0.5 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.15], 0.0085, (x, y, z, nx, ny, nz, o) => {
      dskin(15, -0.25)(x, y, z, nx, ny, nz, o);
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.35; o[1] *= 0.33; o[2] *= 0.32; }
    }, 12);
    Gm.hair = sculpt((x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, 0.2, -0.02, 0.081, 0.088, 0.1) - 0.004 * Math.sin(z * 160 + x * 60), -S.ell(x, y, z, 0, 0.22, 0.02, 0.085, 0.075, 0.11), 0.01); d = S.smax(d, 0.12 - y + 0.06 * c01(-z * 8), 0.01); return d; }, [-0.11, 0.08, -0.14], [0.11, 0.3, 0.12], 0.0081, grimy([0.13, 0.12, 0.11], 0.2, 60, 16, -0.3), 30);
    // the chain about him: twice round the chest and once over the left shoulder, crossed at the back
    const wrap = []; const add = (x, y, z) => wrap.push([x, y, z]);
    for (let i = 0; i <= 60; i++) { const u = i / 60, a = u * 4 * PI + 0.4, y = T * (0.32 + 0.22 * u) + 0.03 * Math.sin(a * 2), r = 0.145 + 0.01 * Math.sin(a); add(Math.sin(a) * r * 1.25 * (P.shX / 0.165), y, Math.cos(a) * r * 0.85); }
    for (let i = 0; i <= 14; i++) { const u = i / 14; add(lerp(-0.1, P.shX + 0.02, Math.sin(u * PI / 2)) * 1, T * 0.54 + (T + 0.06 - T * 0.54) * Math.sin(u * PI), lerp(0.13, -0.12, u)); }
    const L = []; let carry = 0; const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), dv = V(), up = V(0, 1, 0);
    for (let i = 0; i + 1 < wrap.length; i++) {
      const a = V(...wrap[i]), b = V(...wrap[i + 1]); dv.subVectors(b, a); const Ln = dv.length(); dv.divideScalar(Ln); q.setFromUnitVectors(up, dv);
      let s = carry; for (; s < Ln; s += LINK) { const p = a.clone().addScaledVector(dv, s), qq = q.clone().multiply(q2.setFromAxisAngle(up, L.length & 1 ? PI / 2 : 0)), e = new THREE.Euler().setFromQuaternion(qq); L.push(xf(new THREE.TorusGeometry(0.03, 0.0095, 4, 8), [p.x, p.y, p.z], [e.x, e.y, e.z], [1, 1.5, 1])); }
      carry = s - Ln;
    }
    Gm.wrap = paint(cmerge(L), iron(CHI, [0.46, 0.43, 0.4], () => 0.35, 34), 30);
    return named(Gm);
  });

  B.chainghost = function (root, M) {
    const P = PH, Gm = hookBodyGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.75 }), cloth = mkMat(M, { roughness: 1 }, 'linen'), hide = mkMat(M, { roughness: 0.75 }, 'leather');
    const fe = mkMat(M, { roughness: 0.45, metalness: 0.78 }, 'castIron');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.jacket, cloth); put(spine, Gm.wrap, fe); put(hips, Gm.seat, cloth);
    const sk = joint(hips, 0, 0, 0); put(sk, Gm.skirt, cloth);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'f_hsu'), cloth); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'f_hsf'), cloth); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.shin, skin); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.hair, hide);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.012, 0, 0, 0, 0.0058); }
    // the coil in the left hand; the hook on its chain from the right (the links laid each frame, in the root's space)
    const coilJ = joint(arms[1].hand, -0.004, -P.gripY, 0.0); put(coilJ, coilGeo(), fe, 0, 0.02, 0, 0, PI / 2, 0);
    const hook = joint(root, 0, 0, 0); put(hook, hookGeo(), fe);
    const ch = new THREE.InstancedMesh(hLinkGeo(), fe, 120); ch.count = 0; ch.frustumCulled = false; ch.castShadow = true; ch.userData.max = 120; root.add(ch);
    const PT = []; for (let i = 0; i < 24; i++) PT.push(V());
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, sway: 0, spin: 0 };
    const fa = { vy: 0, blood: 0x3a3028 };
    const pole = V(), tg = V(), tg2 = V(), hP = V(), lP = V(), wP = V(), kP = V(), dn = V(), DOWN = V(0, -1, 0);
    // the hook hung from a (its eye) toward b
    const hang = (a, b) => { hook.position.copy(a); dn.subVectors(b, a).normalize(); hook.quaternion.setFromUnitVectors(DOWN, dn); };
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0;
      if (ph === 2) st.last = 1;
      st.sway = dt ? U.damp(st.sway, mv, 3, dt) : mv;
      const dr = st.sway;
      // the swing: the right arm out and up, the hook whirled round beside him on an arm's length of chain, faster and faster
      const lift = ph === 1 ? seg(w, 0, 0.3) : 0;
      if (ph === 1) st.spin += dt * lerp(7, 16, w); else st.spin = 0;
      // the cast: the arm brought over and down at you (sT ..0.14), the chain run out; then hauled in hand over hand
      const cast = ph === 2 ? seg(st.sT, 0, 0.14) : 0, haul = ph === 2 ? seg(st.sT, 0.22, 0.34) : 0, rec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.5) : 0;
      const busy = Math.max(lift, cast, rec);
      // the body: hung as from a rope, turning a little on it; the head fallen onto the right shoulder, the neck broken
      const hy = hy0 + Math.sin(t * 1.3) * 0.04 - fl * 0.03 + 0.04 * cast;
      hips.position.set(0, hy, 0.04 * cast - 0.03 * haul * (0.5 + 0.5 * Math.sin(st.sT * 15)));
      hips.rotation.set(-0.1 * dr, Math.sin(t * 0.4) * 0.14 * (1 - busy) - 0.2 * lift * (1 - cast) + 0.15 * cast, Math.sin(t * 0.53) * 0.03);
      spine.rotation.set(0.12 + 0.2 * dr - 0.18 * lift * (1 - cast) + 0.35 * cast * (1 - haul * 0.5) + 0.12 * haul * Math.sin(st.sT * 15) - fl * 0.3, Math.sin(t * 0.31) * 0.1 * (1 - busy) - 0.25 * lift * (1 - cast) + 0.3 * cast * (1 - haul), 0.05 * lift);
      head.rotation.set(0.3 - 0.15 * lift - 0.2 * cast + fl * 0.3 + Math.sin(t * 0.9) * 0.04, 0.15 + Math.sin(t * 0.4 + 1) * 0.1, -0.6 + 0.2 * busy + Math.sin(t * 1.3) * 0.05);
      for (const l of L) { const s = l.s, p = t * 1.2 + (s > 0 ? 1.9 : 0); dangle(l, 0.04 + 0.4 * dr + 0.04 * Math.sin(p) - 0.15 * cast, 0.18 + 0.22 * dr + 0.05 * Math.sin(p + 0.7), 0.8 + 0.08 * Math.sin(p + 1.2), s * 0.04); toeOut(l, s * 0.1); }
      sk.rotation.set(0.15 * dr + 0.1 * cast, 0, 0);
      settle(root);
      const R = arms[0], Lf = arms[1];
      // the right hand: down at his side with the hook hanging from it; up and out for the swing; flung at you; then hauling
      tg.set(-0.25, -0.24 + Math.sin(t * 1.1) * 0.02, 0.08);
      tg.lerp(pole.set(-0.42, T + 0.05 + 0.05 * Math.sin(st.spin), 0.02 + 0.05 * Math.cos(st.spin)), lift);
      tg.lerp(pole.set(-0.08, T * 0.75, 0.55), cast);
      // the left: the coil held before him at the hip; it pays the chain out, then both hands haul, one past the other
      tg2.set(0.2, -0.1, 0.2);
      if (haul > 0) {
        const c = st.sT * 2.2 * PI * 2, u1 = 0.5 + 0.5 * Math.sin(c), u2 = 0.5 - 0.5 * Math.sin(c);
        tg.lerp(pole.set(-0.05, T * lerp(0.3, 0.6, u1), lerp(0.55, 0.12, u1)), haul); tg2.lerp(pole.set(0.06, T * lerp(0.3, 0.6, u2), lerp(0.55, 0.12, u2)), haul);
      }
      tg2.lerp(pole.set(0.2, 0.0, 0.18), rec);
      reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.6, -0.4, -0.5 + 0.6 * lift), null, -0.3);
      reach(Lf, P, tg2.x, tg2.y, tg2.z, pole.set(0.7, -0.5, -0.3), null, 0.4);
      settle(root);
      // the hook and its chain
      inRoot(root, R.hand, -0.004, -P.gripY, 0, hP); inRoot(root, Lf.hand, 0.004, -P.gripY, 0.02, lP); inRoot(root, spine, -0.08, T * 0.34, 0.13, wP);
      const fly = ph === 2;
      hook.visible = !fly;
      let n = 0;
      if (!fly) {
        if (lift > 0) { const r = 0.62 * lift; kP.set(hP.x - 0.05, hP.y + Math.cos(st.spin) * r - 0.62 * (1 - lift), hP.z + Math.sin(st.spin) * r); }
        else kP.set(hP.x + Math.sin(t * 1.3) * 0.03, hP.y - 0.4, hP.z + 0.04 + Math.sin(t * 1.1 + 0.5) * 0.05 * (1 + dr) - 0.12 * dr);
        const eye = PT[23].copy(kP); dn.subVectors(kP, hP); const cl0 = Math.max(0.05, dn.length() - 0.0); dn.normalize();
        hang(eye, PT[22].copy(eye).addScaledVector(dn, 1)); PT[0].copy(hP); PT[1].copy(eye);
        n = lay(ch, PT, 2, n); void cl0;
      } else {
        // run out ahead of him from the hand toward where it flies (it goes on past here as the cast's line)
        const out = haul > 0 ? 2.4 : Math.min(2.4, st.sT * 34);
        PT[0].copy(hP); PT[1].set(hP.x * 0.5, lerp(hP.y, 1.15, 0.5), hP.z + out * 0.5); PT[2].set(0, 1.15, hP.z + out);
        n = lay(ch, PT, 3, n);
      }
      // from the hand back to the chain about his chest, slack below; and the coil's end to it
      const s0 = 4; sag(wP, hP, 0.18 + 0.1 * (1 - busy), -9, PT, s0, 8); n = lay(ch, PT, 8, n, s0);
      sag(lP, wP, 0.1, -9, PT, s0, 6); n = lay(ch, PT, 6, n, s0);
      ch.count = n; ch.instanceMatrix.needsUpdate = true;
    }
    function die(k) {
      // let go: the feet down to the floor, the knees, and over onto his side; the chain falls about him
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * PI * 0.45, 0, -0.3 * k2); root.position.set(0, -0.2 * k1 + k2 * 0.2, k2 * 0.3);
      const hy = lerp(hy0, 0.6, k1) + 0.36 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.15, 0.6, k1) * (1 - k2), 0, 0); head.rotation.set(0.3, 0.2, -0.6 - 0.3 * k2);
      for (const l of L) dangle(l, -0.9 * k1 * (1 - k2) + 0.1 * k2, 1.6 * k1 * (1 - k2 * 0.8), 0.3, 0);
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.3 * k2, 0, A.s * (0.15 + 0.4 * k2)); A.el.rotation.set(-0.5 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      hook.visible = k < 0.3; ch.count = 0;
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.3, r: 0.42, fa, hover: true, core: { r: 0.19, o: V(0, hy0 + 0.24, 0) },
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.18, 0.02) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0.02) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.08, 0) }, { n: hips, r: 0.17, part: 'body', o: V(0, -0.42, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [cloth, hide, fe],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); hook.visible = true;
        pose(a, dt, phase(st, a, dt, 99, false));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ================================================================ 氷の番人
  X.PLANCOL.icegiant = { skin: '#8fb4c8', sec: '#3a4a54', rough: 0.3, blood: 0x9ab8c8, tex: 'skin' };
  // (a frame as a man's, drawn out: long arms, short thick legs, the head on the front of the shoulders)
  const PI_ = { hipY: 1.12, hipX: 0.25, L1: 0.54, L2: 0.5, ank: 0.11, spY: 0.2, T: 0.95, shX: 0.56, A1: 0.66, A2: 0.68, g: 1, gn: 1, hs: 1, hd: 1, gripY: 0.2, nz: 0.16 };
  const ICE = [0.6, 0.7, 0.76], SILT = [0.42, 0.44, 0.44], STONE = [0.26, 0.25, 0.24];
  // glacier ice: blue, banded with grey silt along its layers, frost white where it faces up; stones (in(x, y, z) < 0) dark grey
  const glacier = (seed, inStone) => (x, y, z, nx, ny, nz, o) => {
    if (inStone && inStone(x, y, z) < 0.012) { const n = fbm(x * 30 + seed, y * 30, z * 30), k = 0.75 + 0.5 * n; o[0] = STONE[0] * k; o[1] = STONE[1] * k; o[2] = STONE[2] * k; return; }
    const n = fbm(x * 7 + seed, y * 7, z * 7), b = Math.sin((y + 0.25 * z + n * 0.5) * 26 + seed), silt = c01((b - 0.8) * 5) * 0.7, m = 0.9 + 0.2 * n;
    const fr = c01((ny - 0.2) * 1.8 + (vn(x * 25 + seed, y * 25, z * 25) - 0.5) * 1.4 + 0.15);
    o[0] = lerp(lerp(ICE[0] * m, SILT[0], silt), FROST[0], fr); o[1] = lerp(lerp(ICE[1] * m, SILT[1], silt), FROST[1], fr); o[2] = lerp(lerp(ICE[2] * m, SILT[2], silt), FROST[2], fr);
  };
  // lumps of a mass of ice: broad swells and smaller facets
  const lumps = (x, y, z, s, a) => a * ((vn(x * 4 + s, y * 4, z * 4) - 0.5) * 1.0 + (vn(x * 11 + s, y * 11, z * 11) - 0.5) * 0.35);
  // stones frozen into a part: [x, y, z, r] each
  const stones = (list, S) => (x, y, z) => { let d = 9; for (const q of list) d = Math.min(d, S.ell(x, y, z, q[0], q[1], q[2], q[3], q[3] * 0.8, q[3] * 0.9) + 0.01 * (vn(x * 40, y * 40, z * 40) - 0.5)); return d; };
  const iceGeo = () => gk('f_icegiant', () => {
    const P = PI_, S = SS(), Gm = {}, T = P.T;
    // the trunk: a great breast and shoulders, the back humped; the belly drawn in under it
    const stT = stones([[0.22, T * 0.55, 0.3, 0.07], [-0.3, T * 0.3, 0.24, 0.06], [0.42, T * 0.9, -0.1, 0.08], [-0.15, T * 0.75, -0.36, 0.07], [0.05, T * 0.18, 0.27, 0.05]], S);
    const trunk = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, T * 0.58, 0.0, 0.48, T * 0.46, 0.36);
      d = S.smin(d, S.ell(ax, y, z, P.shX - 0.05, T - 0.02, -0.03, 0.27, 0.24, 0.28), 0.14);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.82, -0.15, 0.42, 0.3, 0.3), 0.12);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.12, 0.04, 0.32, 0.24, 0.27), 0.12);
      d = S.smin(d, S.ell(ax, y, z, 0.2, T * 0.62, 0.22, 0.2, 0.22, 0.12), 0.08);
      d += lumps(x, y, z, 1, 0.07);
      return S.smin(d, stT(x, y, z), 0.01);
    };
    Gm.trunk = sculptE(trunk, [-0.95, -0.35, -0.65], [0.95, T + 0.38, 0.55], 0.036, glacier(1, stT), 3, [0.78, 0.88, 0.94], 5);
    // the crystals of the back: grown out of the hump in a ridge, leaning back, of unequal height
    const C = [];
    for (let i = 0; i < 11; i++) {
      const u = i / 10, x = (hsh(i, 2) - 0.5) * 0.7, y = T * (0.55 + 0.45 * u) + 0.05, z = -0.32 - 0.08 * Math.sin(u * PI), h = 0.22 + 0.32 * hsh(i, 3) * (1 - Math.abs(x)), r = 0.045 + 0.04 * hsh(i, 4);
      C.push(xf(crystal(r, h, r * 1.6), [x, y, z], [-0.9 - 0.4 * hsh(i, 5), hsh(i, 6) * 3, (x) * -1.2 + (hsh(i, 7) - 0.5) * 0.4]));
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const h = 0.18 + 0.15 * hsh(i, 8 + s), r = 0.04 + 0.02 * hsh(i, 9); C.push(xf(crystal(r, h, r * 1.5), [s * (P.shX + 0.05 + 0.06 * i), T + 0.1 - 0.05 * i, -0.08 + 0.06 * (i - 1.5)], [-0.3, i, s * -(0.5 + 0.25 * i)])); }
    const crysCol = (x, y, z, nx, ny, nz, o) => { const n = vn(x * 20, y * 20, z * 20), e = Math.pow(Math.abs(nx * 0.7 + nz * 0.7), 4); o[0] = 0.55 + 0.15 * n + 0.2 * e; o[1] = 0.72 + 0.12 * n + 0.15 * e; o[2] = 0.82 + 0.1 * n + 0.1 * e; };
    Gm.crys = paint(cmerge(C), crysCol, 6);
    Gm.pelvis = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, 0.06, 0.0, 0.4, 0.24, 0.3); d = S.smin(d, S.ell(Math.abs(x), y, z, P.hipX, -0.04, 0, 0.2, 0.2, 0.22), 0.08); return d + lumps(x, y, z, 2, 0.05); }, [-0.55, -0.3, -0.4], [0.55, 0.36, 0.4], 0.036, glacier(2), 3);
    // the head: small for him, low on the shoulders; a jutting brow of ice over two deep slits, a heavy jaw
    const stH = stones([[0.09, 0.24, 0.1, 0.035]], S);
    Gm.head = sculptE((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.1, 0.0, 0.2, 0.18, 0.2);
      d = S.smin(d, S.box(x, y, z, 0, 0.17, 0.13, 0.17, 0.045, 0.08, 0.04), 0.05);
      d = S.smin(d, S.ell(x, y, z, 0, -0.0, 0.1, 0.16, 0.1, 0.14), 0.06);
      d = S.smax(d, -S.box(ax, y, z, 0.075, 0.115, 0.21, 0.05, 0.016, 0.06, 0.012), 0.015);
      d = S.smax(d, -S.box(x, y, z, 0, 0.0, 0.24, 0.1, 0.012, 0.05, 0.008), 0.012);
      d += lumps(x, y, z, 3, 0.035);
      return S.smin(d, stH(x, y, z), 0.008);
    }, [-0.3, -0.16, -0.26], [0.3, 0.34, 0.34], 0.017, glacier(3, stH), 4, [0.78, 0.88, 0.94], 6);
    // the arms: the upper arm thick, the forearm thicker, swelling to a fist like a boulder of ice with stones in its knuckles
    Gm.upper = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0.02, 0, 0, -P.A1, 0, 0.21, 0.165); d = S.smin(d, S.ell(x, y, z, 0, -0.1, 0, 0.24, 0.2, 0.23), 0.08); return d + lumps(x, y, z, 4, 0.05); }, [-0.32, -P.A1 - 0.2, -0.32], [0.32, 0.3, 0.32], 0.034, glacier(4), 3);
    const stF = stones([[-0.1, -P.A2 - 0.02, 0.15, 0.05], [0.08, -P.A2 - 0.06, 0.16, 0.045], [0.0, -P.A2 * 0.4, -0.2, 0.05]], S);
    const fore = (x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -P.A2 + 0.05, 0.01, 0.17, 0.24);
      d = S.smin(d, S.ell(x, y, z, 0, -P.A2 - 0.06, 0.04, 0.24, 0.2, 0.24), 0.1);
      d = S.smin(d, S.ell(x, y, z, 0.02, -P.A2 - 0.18, 0.1, 0.2, 0.1, 0.15), 0.06);
      d += lumps(x, y, z, 5, 0.05);
      return S.smin(d, stF(x, y, z), 0.008);
    };
    Gm.fore = sculptE(fore, [-0.36, -P.A2 - 0.36, -0.36], [0.36, 0.25, 0.4], 0.03, glacier(5, stF), 3, [0.78, 0.88, 0.94], 5);
    { const L = []; for (let i = 0; i < 5; i++) { const h = 0.12 + 0.14 * hsh(i, 11), r = 0.03 + 0.02 * hsh(i, 12); L.push(xf(crystal(r, h, r * 1.5), [-0.2 - 0.02 * i, -0.12 - i * 0.12, -0.08 + 0.05 * Math.sin(i * 2)], [0, i, 1.1 + 0.3 * hsh(i, 13)])); } Gm.foreCrys = paint(cmerge(L), crysCol, 6); }
    Gm.thigh = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0.04, 0, 0, -P.L1, 0.01, 0.24, 0.19); return d + lumps(x, y, z, 6, 0.045); }, [-0.32, -P.L1 - 0.24, -0.32], [0.32, 0.3, 0.32], 0.034, glacier(6), 3);
    Gm.shin = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0.0, 0, 0, -P.L2 + 0.04, 0, 0.19, 0.22); return d + lumps(x, y, z, 7, 0.04); }, [-0.3, -P.L2 - 0.2, -0.3], [0.3, 0.22, 0.3], 0.034, glacier(7), 3);
    Gm.foot = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, -P.ank + 0.06, 0.08, 0.2, 0.1, 0.28); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.17), 0.08); d += lumps(x, y, z, 8, 0.03); return S.smax(d, -(y + P.ank), 0.02); }, [-0.3, -P.ank - 0.05, -0.3], [0.3, 0.2, 0.42], 0.03, glacier(8), 3);
    return named(Gm);
  });

  B.icegiant = function (root, M) {
    const P = PI_, Gm = iceGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const ice = coat(M.skin, 'ice', { roughness: 0.22, metalness: 0.02 }), crys = mkMat(M, { roughness: 0.06, metalness: 0.08 }, 'ice');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.trunk, ice); put(spine, Gm.crys, crys); put(hips, Gm.pelvis, ice); put(head, Gm.head, ice);
    for (const s of [-1, 1]) put(head, eyeGeo(), M.eye, s * 0.075, 0.115, 0.17, 0, 0, s * 0.15, [0.04, 0.009, 0.012]);
    for (const A of arms) { put(A.sh, Gm.upper, ice); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'f_igf'), ice); put(A.el, A.s < 0 ? Gm.foreCrys : flipU(Gm.foreCrys, 'f_igc'), crys); }
    for (const l of L) { put(l.hip, Gm.thigh, ice); put(l.kn, Gm.shin, ice); put(l.an, Gm.foot, ice); }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0 };
    const fa = { vy: 0, blood: 0x9ab8c8 };
    const pole = V(), tg = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the hammer: both fists raised over the head together, rearing back (..0.6), held, shaking; brought down on the floor before him
      // (sT ..0.1), held there while the ice runs; pushed back up off the floor (rT ..0.7)
      const up = ph === 1 ? seg(w, 0, 0.6) : 0, quiver = ph === 1 && w > 0.6 ? Math.sin(t * 31) * 0.012 : 0;
      const down = ph === 2 ? seg(st.sT, 0, 0.1) : 0, rec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.7) : 0;
      const slam = Math.max(down, rec), busy = Math.max(up, slam);
      const sw = H.gait(wk, 0.95 * mv * (1 - busy), 0.13);
      const bob = Math.abs(Math.sin(wk)) * 0.05 * mv, breath = Math.sin(t * 0.9);
      const hy = hy0 - 0.06 - bob + breath * 0.012 - fl * 0.05 + 0.12 * up * (1 - down) - 0.38 * slam;
      hips.position.set(0, hy, -0.12 * up * (1 - down) + 0.18 * slam);
      hips.rotation.set(0.1 * slam, Math.sin(wk) * 0.1 * mv, Math.cos(wk) * 0.07 * mv);
      spine.rotation.set(0.42 + 0.06 * mv + breath * 0.02 - 0.55 * up * (1 - down) + 0.55 * slam - fl * 0.2 + quiver, -Math.sin(wk) * 0.1 * mv, -Math.cos(wk) * 0.06 * mv);
      head.rotation.set(-0.35 + 0.4 * up * (1 - down) - 0.25 * slam + fl * 0.2 + Math.sin(t * 0.5) * 0.04, Math.sin(t * 0.27) * 0.25 * (1 - mv) * (1 - busy), 0);
      const stance = 1 - mv;
      step(L[0], P, hy, sw[0] - 0.12 * stance - 0.15 * slam, sw[1], sw[2], -0.06);
      step(L[1], P, hy, sw[3] + 0.1 * stance + 0.25 * slam, sw[4], sw[5], 0.06);
      toeOut(L[0], -0.25); toeOut(L[1], 0.25);
      settle(root);
      // the arms: hanging heavy before him, swung as he goes; raised together over the head; driven into the floor at arm's length
      for (const A of arms) {
        const s = A.s, swing = Math.sin(wk + (s > 0 ? PI : 0)) * 0.25 * mv;
        tg.set(s * 0.66, -0.62 + breath * 0.02, 0.3 + swing);
        tg.lerp(pole.set(s * 0.14, T + 0.95, 0.25 + quiver * 4), up * (1 - down));
        if (slam > 0) { pole.set(s * 0.2, 0.2, 1.35); toSpine(J, pole); tg.lerp(pole, slam); }
        reach(A, P, tg.x, tg.y, tg.z, pole.set(s * 0.9, -0.1 + 0.6 * up, -0.6), null, s * 0.3);
      }
    }
    function die(k) {
      // the legs give, he goes down on his knees and over onto his face; the ice settles under him
      const k1 = seg(k, 0, 0.4), k2 = seg(k, 0.3, 0.95);
      root.rotation.set(k2 * PI * 0.4, 0, 0.1 * k2); root.position.set(0, k2 * 0.3, k2 * 0.4);
      const hy = lerp(hy0, hy0 - 0.6, k1);
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.42, 0.8, k1) * (1 - k2 * 0.5), 0, 0); head.rotation.set(0.4 * k1, 0.5 * k2, 0.3 * k2);
      step(L[0], P, hy, -0.4 * k1, 0, 0.6 * k1, -0.06); step(L[1], P, hy, -0.3 * k1, 0, 0.6 * k1, 0.06);
      for (const A of arms) { A.sh.rotation.set(-0.6 * k1 - 0.8 * k2, 0, A.s * (0.2 + 0.4 * k2)); A.el.rotation.set(-0.3 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
    }
    const model = {
      J, h: 3.05, r: 0.95, fa, core: { r: 0.45, o: V(0, hy0 + 0.45, 0.1) },
      hits: [{ n: head, r: 0.2, part: 'head', o: V(0, 0.1, 0.05) }, { n: spine, r: 0.5, part: 'body', o: V(0, T * 0.58, 0) }, { n: hips, r: 0.36, part: 'body', o: V(0, 0.02, 0) },
        { n: arms[0].el, r: 0.24, part: 'body', o: V(0, -P.A2, 0.04) }, { n: arms[1].el, r: 0.24, part: 'body', o: V(0, -P.A2, 0.04) }],
      orn: { head, back: spine, backZ: [-0.3, -0.3], backY: T * 0.8 },
      mats: [crys],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, phase(st, a, dt, 99, false));
      },
      die(e) { die(c01(e.deathT / 1.2)); },
    };
    return model;
  };

  // ================================================================ 岩の番人
  X.PLANCOL.stoneguard = { skin: '#7a7064', sec: '#3a342e', rough: 0.95, blood: 0x6a6056, tex: 'rock' };
  const PK = { hipY: 1.0, hipX: 0.27, L1: 0.5, L2: 0.46, ank: 0.12, spY: 0.18, T: 1.0, shX: 0.6, A1: 0.58, A2: 0.58, g: 1, gn: 1, hs: 1, hd: 1, gripY: 0.17, nz: 0.06 };
  const SAND = [0.45, 0.44, 0.42], SHALE = [0.35, 0.35, 0.35], RUST = [0.36, 0.2, 0.1];
  // hewn rock: in beds of sandstone and shale, darker in the chisel's strokes, paler in a drill hole's groove; rust run down under
  // each bolt (bolts: [x, y, z] in the part's space)
  const hewn = (seed, bolts, grooves) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 9 + seed, y * 9, z * 9), bed = Math.sin((y + n * 0.1 + 0.05 * x) * 8 + seed), sh = c01(bed * 2 - 0.6) * 0.8, m = 0.82 + 0.34 * n;
    let r = c01(lerp(SAND[0], SHALE[0], sh) * m), g = lerp(SAND[1], SHALE[1], sh) * m, b = lerp(SAND[2], SHALE[2], sh) * m;
    const ch = c01((Math.sin(x * 70 + y * 35 + z * 50 + n * 6) - 0.7) * 3) * 0.18; r *= 1 - ch; g *= 1 - ch; b *= 1 - ch;
    if (grooves && grooves(x, y, z) < 0.012) { r = lerp(r, 0.55, 0.4); g = lerp(g, 0.52, 0.4); b = lerp(b, 0.47, 0.4); }
    for (const q of bolts || []) { const dy = q[1] - y, dx = Math.abs(x - q[0]) + Math.abs(z - q[2]) * 0.6; if (dy > 0 && dy < 0.32 && dx < 0.03 + dy * 0.05) { const k = (1 - dy / 0.32) * 0.75 * (0.6 + 0.4 * vn(x * 80, y * 20, z * 80)); r = lerp(r, RUST[0], k); g = lerp(g, RUST[1], k); b = lerp(b, RUST[2], k); } }
    o[0] = r; o[1] = g; o[2] = b;
  };
  // beds (each a slight step in the face), the chisel's strokes, a few cracks
  const dressed = (x, y, z, seed) => -0.012 * sm(c01(Math.sin((y + 0.05 * x) * 8 + seed) * 2)) + 0.0025 * Math.sin(x * 70 + y * 35 + z * 50) + 0.004 * (vn(x * 12 + seed, y * 12, z * 12) - 0.5);
  // a rock bolt driven in at p, its plate square to the face toward n (a unit axis: 'x', '-x', 'z', '-z')
  function boltGeo(list) {
    const L = [];
    for (const q of list) {
      const [x, y, z, ax] = q, rot = ax === 'z' ? [PI / 2, 0, 0] : ax === '-z' ? [-PI / 2, 0, 0] : ax === 'x' ? [0, 0, -PI / 2] : [0, 0, PI / 2], a = rot;
      L.push(xf(new THREE.BoxGeometry(0.14, 0.016, 0.14), [x, y, z], a));
      const off = (k) => (ax === 'z' ? [x, y, z + k] : ax === '-z' ? [x, y, z - k] : ax === 'x' ? [x + k, y, z] : [x - k, y, z]);
      L.push(xf(new THREE.CylinderGeometry(0.032, 0.032, 0.035, 6), off(0.022), a));
      L.push(xf(new THREE.CylinderGeometry(0.011, 0.011, 0.06, 6), off(0.05), a));
    }
    return paint(cmerge(L), iron([0.2, 0.18, 0.16], [0.55, 0.5, 0.44], (x, y, z) => 0.35, 41), 20);
  }
  const rockGeo = () => gk('f_stoneguard', () => {
    const P = PK, S = SS(), Gm = {}, T = P.T;
    // the trunk: one block, the shoulders a wider slab over it, the waist cut in; two drill holes' grooves down the front, a crack
    // across the breast with a bolt either side of it, the back left rough where it came out of the wall
    const grT = (x, y, z) => Math.min(S.cap(x, y, z, 0.2, T * 0.1, 0.36, 0.22, T * 0.9, 0.36, 0.026), S.cap(x, y, z, -0.3, T * 0.25, 0.36, -0.28, T * 0.75, 0.36, 0.024), S.cap(x, y, z, 0.53, T * 0.3, 0.1, 0.53, T * 0.8, 0.14, 0.024));
    const bT = [[-0.12, T * 0.62, 0.35, 'z'], [0.27, T * 0.45, 0.35, 'z'], [0.5, T * 0.55, -0.1, 'x'], [-0.48, T * 0.85, -0.05, '-x']];
    Gm.trunk = sculptE((x, y, z) => {
      let d = S.box(x, y, z, 0, T * 0.5, 0, 0.47, T * 0.4, 0.33, 0.05);
      d = S.smin(d, S.box(x, y, z, 0, T * 0.88, -0.03, 0.66, 0.17, 0.36, 0.05), 0.04);
      d = S.smin(d, S.box(x, y, z, 0, T * 0.08, 0, 0.36, 0.16, 0.27, 0.04), 0.05);
      d += dressed(x, y, z, 1) + 0.04 * c01(-z - 0.2) * (vn(x * 7, y * 7, z * 7) - 0.3);
      d = S.smax(d, -grT(x, y, z), 0.006);
      d = S.smax(d, -S.box(x, y, z, 0.05 + 0.08 * Math.sin(x * 9), T * 0.55 + 0.06 * x, 0.33, 0.48, 0.006, 0.06, 0.002), 0.004);
      return d;
    }, [-0.78, -0.2, -0.5], [0.78, T + 0.15, 0.48], 0.032, hewn(1, bT, grT), 3, [0.6, 0.56, 0.5], 5);
    Gm.boltT = boltGeo(bT);
    Gm.pelvis = sculptE((x, y, z) => { let d = S.box(x, y, z, 0, 0.0, 0, 0.42, 0.16, 0.28, 0.04); return d + dressed(x, y, z, 2); }, [-0.55, -0.25, -0.4], [0.55, 0.25, 0.4], 0.03, hewn(2), 3, [0.6, 0.56, 0.5], 5);
    // the head: a single stone set on the shoulders without a neck, a heavy brow, two holes drilled for eyes, a groove for the mouth
    Gm.head = sculptE((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.box(x, y, z, 0, 0.13, 0.03, 0.17, 0.15, 0.17, 0.03);
      d = S.smin(d, S.box(x, y, z, 0, 0.21, 0.15, 0.18, 0.035, 0.06, 0.015), 0.02);
      d += dressed(x, y, z, 3) * 0.7;
      d = S.smax(d, -S.cap(ax, y, z, 0.068, 0.145, 0.25, 0.068, 0.145, 0.12, 0.026), 0.006);
      d = S.smax(d, -S.box(x, y, z, 0, 0.04, 0.2, 0.08, 0.008, 0.03, 0.004), 0.004);
      return d;
    }, [-0.25, -0.1, -0.2], [0.25, 0.32, 0.28], 0.013, hewn(3), 4, [0.6, 0.56, 0.5], 5);
    // the arms: blocks one on another, the elbow a rounded boss between them; a fist like a dressed stone, the fingers cut in it
    Gm.upper = sculptE((x, y, z) => { let d = S.box(x, y, z, 0, -P.A1 * 0.45, 0, 0.16, P.A1 * 0.5, 0.16, 0.035); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.2), 0.05); return d + dressed(x, y, z, 4); }, [-0.28, -P.A1 - 0.1, -0.28], [0.28, 0.25, 0.28], 0.03, hewn(4), 3, [0.6, 0.56, 0.5], 5);
    const bF = [[-0.19, -P.A2 * 0.45, 0, '-x']];
    Gm.fore = sculptE((x, y, z) => {
      let d = S.box(x, y, z, 0, -P.A2 * 0.45, 0.01, 0.18, P.A2 * 0.45, 0.18, 0.035);
      d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.17), 0.04);
      d = S.smin(d, S.box(x, y, z, 0, -P.A2 - 0.08, 0.03, 0.2, 0.13, 0.19, 0.045), 0.03);
      for (let i = 0; i < 3; i++) d = S.smax(d, -S.box(x, y, z, 0, -P.A2 - 0.13 + i * 0.0, 0.23, 0.25, 0.006, 0.05, 0.002) + 0.0 * i, 0.004);
      for (let i = 0; i < 3; i++) d = S.smax(d, -S.box(x, y, z, -0.1 + i * 0.1, -P.A2 - 0.17, 0.2, 0.006, 0.06, 0.04, 0.002), 0.004);
      return d + dressed(x, y, z, 5);
    }, [-0.32, -P.A2 - 0.28, -0.3], [0.32, 0.22, 0.32], 0.03, hewn(5, bF), 3, [0.6, 0.56, 0.5], 5);
    Gm.boltF = boltGeo(bF);
    Gm.thigh = sculptE((x, y, z) => { let d = S.box(x, y, z, 0, -P.L1 * 0.5, 0, 0.19, P.L1 * 0.5, 0.19, 0.04); d = S.smin(d, S.sph(x, y, z, 0, -P.L1, 0.02, 0.17), 0.04); return d + dressed(x, y, z, 6); }, [-0.3, -P.L1 - 0.2, -0.3], [0.3, 0.12, 0.3], 0.03, hewn(6), 3, [0.6, 0.56, 0.5], 5);
    Gm.shin = sculptE((x, y, z) => { let d = S.box(x, y, z, 0, -P.L2 * 0.48, 0, 0.18, P.L2 * 0.48, 0.18, 0.035); return d + dressed(x, y, z, 7); }, [-0.28, -P.L2 - 0.12, -0.28], [0.28, 0.12, 0.28], 0.03, hewn(7), 3, [0.6, 0.56, 0.5], 5);
    Gm.foot = sculptE((x, y, z) => { let d = S.box(x, y, z, 0, -P.ank + 0.07, 0.07, 0.2, 0.07, 0.27, 0.03); d = S.smin(d, S.box(x, y, z, 0, 0, 0, 0.16, 0.08, 0.16, 0.03), 0.04); return S.smax(d + dressed(x, y, z, 8), -(y + P.ank), 0.01); }, [-0.3, -P.ank - 0.05, -0.3], [0.3, 0.14, 0.4], 0.028, hewn(8), 3, [0.6, 0.56, 0.5], 5);
    return named(Gm);
  });

  B.stoneguard = function (root, M) {
    const P = PK, Gm = rockGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const rock = coat(M.skin, 'rock', { roughness: 0.95 }), fe = mkMat(M, { roughness: 0.55, metalness: 0.7 }, 'castIron');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.trunk, rock); put(spine, Gm.boltT, fe); put(hips, Gm.pelvis, rock); put(head, Gm.head, rock);
    for (const s of [-1, 1]) put(head, eyeGeo(), M.eye, s * 0.068, 0.145, 0.15, 0, 0, 0, 0.014);
    for (const A of arms) { put(A.sh, Gm.upper, rock); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'f_sgf'), rock); put(A.el, A.s < 0 ? Gm.boltF : flipU(Gm.boltF, 'f_sgb'), fe); }
    for (const l of L) { put(l.hip, Gm.thigh, rock); put(l.kn, Gm.shin, rock); put(l.an, Gm.foot, rock); }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0 };
    const fa = { vy: 0, blood: 0x6a6056 };
    const pole = V(), tg = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the stamp: the weight onto the left leg, the right knee drawn up high and both arms up and out (..0.7), held; the foot driven
      // down and the fists down at his sides with it (sT ..0.08), the whole of him shaken by it; straightened (rT ..0.6)
      const shift = ph === 1 ? seg(w, 0, 0.35) : 0, knee = ph === 1 ? seg(w, 0.2, 0.7) : 0, quiver = ph === 1 && w > 0.7 ? Math.sin(t * 29) * 0.01 : 0;
      const stamp = ph === 2 ? seg(st.sT, 0, 0.08) : 0, shake = ph === 2 ? Math.sin(st.sT * 70) * 0.03 * c01(1 - st.sT / 0.35) : 0, rec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.6) : 0;
      const after = Math.max(stamp, rec), busy = Math.max(shift, after);
      const sw = H.gait(wk, 0.8 * mv * (1 - busy), 0.1);
      const bob = Math.abs(Math.sin(wk)) * 0.04 * mv;
      const hy = hy0 - 0.04 - bob - fl * 0.04 + 0.04 * knee * (1 - stamp) - 0.14 * after + shake;
      hips.position.set(0.12 * shift * (1 - after * 0.7), hy, 0);
      hips.rotation.set(0, Math.sin(wk) * 0.06 * mv, Math.cos(wk) * 0.06 * mv + 0.1 * shift * (1 - after));
      spine.rotation.set(0.1 + 0.04 * mv - 0.12 * knee * (1 - stamp) + 0.25 * after - fl * 0.15 + shake, -Math.sin(wk) * 0.05 * mv, -Math.cos(wk) * 0.04 * mv - 0.14 * shift * (1 - after));
      head.rotation.set(-0.08 - 0.15 * knee * (1 - stamp) + 0.15 * after + fl * 0.15, Math.sin(t * 0.21) * 0.35 * (1 - mv) * (1 - busy), 0.06 * shift * (1 - after));
      const stance = 1 - mv;
      // (the right leg is L[0]: up, then down hard a step before him)
      step(L[0], P, hy, lerp(sw[0] - 0.06 * stance, 0.28, knee * (1 - stamp)) + 0.18 * stamp, lerp(sw[1], 0.55, knee * (1 - stamp)), lerp(sw[2], 0.5, knee * (1 - stamp)), -0.04 - 0.12 * shift * (1 - after));
      step(L[1], P, hy, sw[3] + 0.06 * stance - 0.08 * after, sw[4], sw[5], 0.04 - 0.1 * shift * (1 - after));
      toeOut(L[0], -0.15); toeOut(L[1], 0.15);
      settle(root);
      for (const A of arms) {
        const s = A.s, swing = Math.sin(wk + (s > 0 ? PI : 0)) * 0.2 * mv;
        tg.set(s * 0.74, -0.3, 0.08 + swing);
        tg.lerp(pole.set(s * 0.95, T + 0.45 + quiver * 3, 0.2), knee * (1 - stamp));
        tg.lerp(pole.set(s * 0.85, -0.25, 0.2), after);
        reach(A, P, tg.x, tg.y, tg.z, pole.set(s * 0.9, -0.2 + 0.5 * knee, -0.5), null, s * 0.2);
      }
    }
    function die(k) {
      // it cracks through and topples on its back, the head knocked off its shoulders
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.25, 0.9);
      root.rotation.set(-k2 * PI * 0.45, 0, -0.08 * k2); root.position.set(0, k2 * 0.25, -k2 * 0.35);
      const hy = lerp(hy0, hy0 - 0.35, k1);
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(0.1 - 0.15 * k1, 0, 0.1 * k1); head.position.set(0.05 * k2, P.T + 0.08 * k2, P.nz - 0.12 * k2); head.rotation.set(-0.6 * k2, 0.8 * k2, 0.4 * k2);
      step(L[0], P, hy, 0.15 * k1, 0, 0, -0.04); step(L[1], P, hy, -0.1 * k1, 0, 0, 0.04);
      for (const A of arms) { A.sh.rotation.set(-0.2 * k1 - 1.0 * k2, 0, A.s * (0.3 + 0.6 * k2)); A.el.rotation.set(-0.2 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
    }
    const model = {
      J, h: 2.95, r: 0.9, fa, core: { r: 0.42, o: V(0, hy0 + 0.5, 0) },
      hits: [{ n: head, r: 0.19, part: 'head', o: V(0, 0.13, 0.04) }, { n: spine, r: 0.5, part: 'body', o: V(0, T * 0.55, 0) }, { n: hips, r: 0.33, part: 'body', o: V(0, 0, 0) },
        { n: arms[0].el, r: 0.22, part: 'body', o: V(0, -P.A2 * 0.7, 0.02) }, { n: arms[1].el, r: 0.22, part: 'body', o: V(0, -P.A2 * 0.7, 0.02) }],
      orn: { head, back: spine, backZ: [-0.3, -0.3], backY: T * 0.8 },
      mats: [fe],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); head.position.set(0, P.T, P.nz);
        pose(a, dt, phase(st, a, dt, 99, false));
      },
      die(e) { die(c01(e.deathT / 1.2)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- who wears which (their plan stays: the skills, and the rest keyed on it)
  const LOOK = { ff_rimewraith: 'rimeghost', ff_hookwraith: 'chainghost', ff_icewarden: 'icegiant', ff_rockwarden: 'stoneguard' };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
})();
