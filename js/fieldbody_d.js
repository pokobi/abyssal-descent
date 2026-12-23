'use strict';
// Bodies of their own for four of fieldfoes_b.js's foes (they borrowed the villager's, the knight's and the smith's):
//   坑夫の亡者   a thin miner bent at the back, long in the arm: a leather cap with a lamp at its brow, a sooted linen shirt, braces,
//               a leather apron to the knee, the charges tied at his left hip; a pick held two-handed
//   呪われた騎士 a heavy knight in blackened plate: a great helm with two short horns, a torn mantle, a kite shield broader than
//               he is on the left arm, a greatsword in the right
//   鍵番         a tall bony old warder in a long grey coat to the floor: a ring of great keys over his left shoulder, an iron key
//               as long as he is tall carried like a staff
//   火夫         a thin stoker stripped to the waist, sooted and scarred: a leather apron and cap, a long ladle of molten rock and a
//               flat shovel, one in the hands and the other across the back
// The frame (and the ways of sculpting it, standing on it, reaching with it) is fieldbody_c.js's (X.HB). What they do is
// fieldfoes_b.js's: the poses read only what every screen has of a foe (atk, wind, how it moves), so a guest's copy moves as the
// host's does. Of the two strikes each has, the wind-up's length tells which it is.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB;
  if (!H) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, hue, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, HAND, handFn, headFn, EYE, eyeGeo, flipU, reach, step, gait, toSpine, hangAt, dirToSpine, phase, nearPlayer, inRoot, settle } = H;
  const SS = () => G.GFX.S, PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));

  // ---------------------------------------------------------------- colours
  // sooted: the colour c, blackened where the soot lies (more low and in the creases of the noise)
  const SOOT = [0.06, 0.055, 0.05];
  const sooty = (c, j, f, seed, amt) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * f + seed, y * f, z * f + seed * 0.3), m = 1 + (n - 0.5) * j * 2, s = c01((vn(x * 7 + seed, y * 7, z * 7) - 0.5) * 2.2 + (amt || 0));
    o[0] = lerp(c[0] * m, SOOT[0], s); o[1] = lerp(c[1] * m, SOOT[1], s); o[2] = lerp(c[2] * m, SOOT[2], s);
  };
  // worked metal: dark in the body of it, bright where an edge has been worn (e(x, y, z): 0..1 how near an edge)
  const metal = (c, hi, e, seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 30 + seed, y * 30, z * 30), k = 0.78 + 0.4 * n, w = c01(e(x, y, z)), r = c01((vn(x * 14 + seed, y * 14, z * 14) - 0.6) * 3) * (1 - w);
    o[0] = lerp(lerp(c[0] * k, hi[0], w), 0.3, r * 0.6); o[1] = lerp(lerp(c[1] * k, hi[1], w), 0.17, r * 0.6); o[2] = lerp(lerp(c[2] * k, hi[2], w), 0.1, r * 0.6);
  };
  // a sculpted piece of metal: its outward edges and ridges lit toward hi (how much the surface falls away about a corner: the mean of
  // the field a little to each side of it), its hollows left dark
  function sculptM(fn, b0, b1, cell, col, uvk, hi, amt) {
    const g = sculpt(fn, b0, b1, cell, col, uvk), ps = g.attributes.position, c = g.attributes.color.array, r = 0.012, q = hi.map((v) => Math.pow(v, 2.2));
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
      const m = (fn(x + r, y, z) + fn(x - r, y, z) + fn(x, y + r, z) + fn(x, y - r, z) + fn(x, y, z + r) + fn(x, y, z - r)) / 6 - fn(x, y, z), k = c01((m / r - 0.04) * (amt || 6));
      c[i * 3] = lerp(c[i * 3], q[0], k); c[i * 3 + 1] = lerp(c[i * 3 + 1], q[1], k); c[i * 3 + 2] = lerp(c[i * 3 + 2], q[2], k);
    }
    return g;
  }
  const flat = (c) => (x, y, z, nx, ny, nz, o) => { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; };
  const named = (Gm) => { for (const k in Gm) { const g = Gm[k]; if (g && g.isBufferGeometry) g.name = k; else if (Array.isArray(g)) g.forEach((q, i) => { q.name = k + i; }); } return Gm; };
  const glowM = (M, col, k) => { const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, vertexColors: true, roughness: 0.4 }); M.all.push(m); return m; };

  // ---------------------------------------------------------------- holding a thing
  // A tool's group hangs from the spine with its grip (the origin) at g and its haft (-y) along d, its face (+z) toward f (made square
  // to d): all three in the root's space. The hands then reach for points along the haft (out: the grip and the haft's way in the
  // spine's space)
  const _gp = V(), _gd = V(), _gf = V(), _gx = V(), _gy = V(), _gm = new THREE.Matrix4();
  function hold(J, tool, g, d, f) {
    _gp.copy(g); toSpine(J, _gp); _gd.copy(d).normalize(); dirToSpine(J, _gd); _gf.copy(f); dirToSpine(J, _gf);
    _gy.copy(_gd).negate(); _gf.addScaledVector(_gy, -_gf.dot(_gy)); if (_gf.lengthSq() < 1e-6) _gf.set(0, 0, 1); _gf.normalize(); _gx.crossVectors(_gy, _gf);
    _gm.makeBasis(_gx, _gy, _gf); tool.quaternion.setFromRotationMatrix(_gm); tool.position.copy(_gp);
  }
  // a hand on the haft s along it from the grip (after hold)
  const _hp = V();
  function grip(A, P, s, pole) { _hp.copy(_gp).addScaledVector(_gd, s); reach(A, P, _hp.x, _hp.y, _hp.z, pole, _gd, 0); }
  // keys of a tool's way (a grip point, a haft's way) blended: k from a to b
  const blendK = (oG, oD, aG, aD, bG, bD, k) => { oG.copy(aG).lerp(bG, k); oD.copy(aD).lerp(bD, k).normalize(); };
  // a hand hanging free: not against the hip (out from it, a little before it, the elbow soft), swung as it walks
  function hangFree(J, A, P, len, out, fwd, sw) { hangAt(J, A, len, out); out.x += A.s * -0.045; out.z += fwd + sw; return out; }
  // a step's toes turned out a little (the sole's own turn about the leg)
  const toeOut = (Lg, a) => { Lg.an.rotation.y = a; };

  // ---------------------------------------------------------------- 坑夫の亡者
  X.PLANCOL.minerd = { skin: '#6e665a', sec: '#2a241e', rough: 0.85, blood: 0x3a2a18, tex: 'skin' };
  const PM = { hipY: 0.85, hipX: 0.085, L1: 0.41, L2: 0.4, ank: 0.07, spY: 0.1, T: 0.45, shX: 0.165, A1: 0.335, A2: 0.305, g: 0.8, gn: 0.8, hs: 1.12, fing: 1.05, hd: 0.97, gripY: 0.1, nz: 0.02 };
  const SHIRT = [0.19, 0.21, 0.24], LEATH = [0.33, 0.2, 0.11], TROUM = [0.25, 0.21, 0.16], BOOTM = [0.14, 0.105, 0.08], MSKIN = [0.44, 0.4, 0.34], CAPC = [0.2, 0.15, 0.1];
  const PICK = 0.92;
  // three charges of red paper bound twice with cord, a fuse out of the middle one: along y, the fuse up (one is drawn, two hang)
  const chargeGeo = () => gk('d_charge', () => {
    const st = [], tie = [], pos = [[-0.034, -0.01], [0, 0.02], [0.034, -0.01]];
    for (const p of pos) st.push(xf(new THREE.CylinderGeometry(0.0175, 0.0175, 0.25, 8, 1), [p[0], 0, p[1]]));
    for (const y of [-0.07, 0.07]) tie.push(xf(new THREE.TorusGeometry(0.052, 0.005, 3, 12), [0, y, 0.003], [PI / 2, 0, 0], [1, 1, 0.72]));
    const paper = paint(cmerge(st), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 60, y * 60, z * 60), e = Math.abs(y) > 0.115 ? 0.6 : 1; o[0] = (0.5 + 0.12 * n) * e; o[1] = (0.16 + 0.04 * n) * e; o[2] = (0.1 + 0.03 * n) * e; }, 14);
    const cord = paint(cmerge(tie.concat([xf(new THREE.CylinderGeometry(0.0035, 0.0035, 0.09, 4, 1), [0.004, 0.165, 0.022], [0, 0, 0.25])])), hue([0.42, 0.36, 0.26], 0.2, 50, 3), 20);
    return cmerge([paper, cord]);
  });
  const minerGeo = () => gk('d_miner', () => {
    const P = PM, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the shirt: open at the throat, rumpled, sooted (more about the belly and the shoulders); braces over it
    Gm.shirt = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.016 - 0.004 * Math.sin(a * 6 + y * 14) * c01(1 - Math.abs(y - T * 0.35) * 3) - 0.003 * Math.sin(y * 55 + a * 4);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.86, -0.02, 0, T + 0.05, -0.012, 0.085, 0.07), 0.02);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.78, 0.13, 0, T + 0.08, 0.06, 0.012, 0.075), 0.012);
      return d;
    }, [-0.28, -0.12, -0.2], [0.28, T + 0.12, 0.22], 0.0162, sooty(SHIRT, 0.18, 14, 2, -0.15), 6);
    Gm.straps = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.03, Math.abs(y - 0.05) - 0.03, 0.004);
      for (const s of [-1, 1]) { const sx = s * lerp(0.07, 0.1, c01((y - T * 0.3) / (T * 0.6))); d = S.smin(d, S.smax(S.smax(t - 0.026, Math.abs(x - sx) - 0.016, 0.003), -(y - 0.04), 0.004), 0.004); }
      d = S.smin(d, S.box(x, y, z, 0.0, 0.05, 0.118, 0.024, 0.026, 0.008, 0.004), 0.004);
      return d;
    }, [-0.28, -0.04, -0.2], [0.28, T + 0.08, 0.2], 0.0115, hue(LEATH, 0.25, 22, 4), 8);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.02 - 0.003 * Math.sin(x * 40 + y * 30), [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0171, sooty(TROUM, 0.2, 14, 5, -0.2), 6);
    // the apron: hide to above the knee, cut square, its corners curled, scorched about the hem
    Gm.apron = paint(sheet((u, v, o) => { const a = lerp(1.05, -1.05, u), r = 0.168 + 0.02 * v + 0.006 * Math.sin(u * 11) + 0.02 * Math.pow(Math.abs(u - 0.5) * 2, 4) * v; o[0] = Math.sin(a) * r * 1.08; o[1] = lerp(0.1, -0.44 + 0.02 * Math.pow(Math.abs(u - 0.5) * 2, 2), v); o[2] = Math.cos(a) * r * 0.86 + 0.025 * v; }, 10, 6, 0.01), (x, y, z, nx, ny, nz, o) => { hue(LEATH, 0.3, 12, 6)(x, y, z, nx, ny, nz, o); const k = 1 - 0.6 * c01((-y - 0.36) * 14) * vn(x * 30, y * 30, 1); o[0] *= k; o[1] *= k; o[2] *= k; }, 7);
    // the sleeves rolled to the elbow (the roll a thick band), the forearms bare and sinewy, the hands big and grimed
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeve = sculpt((x, y, z) => { let d = ua(x, y, z) - 0.018 - 0.003 * Math.sin(y * 50 + z * 30); return d; }, [-0.11, -P.A1 - 0.06, -0.11], [0.11, 0.1, 0.11], 0.0146, sooty(SHIRT, 0.2, 16, 7, -0.1), 6);
    const RY = -P.A2 * 0.42;
    Gm.fore = sculpt((x, y, z) => { const f = fa(x, y, z); let d = f + 0.0015 * Math.sin(y * 90) * c01(-y * 8); d = S.smin(d, S.smax(f - 0.016 - 0.003 * Math.sin(y * 60 + x * 40), RY - y, 0.006), 0.004); return S.smin(d, S.smax(f - 0.03, Math.abs(y - RY) - 0.022, 0.008), 0.006); }, [-0.09, -P.A2 - 0.03, -0.09], [0.09, 0.07, 0.09], 0.0101, (x, y, z, nx, ny, nz, o) => (y > RY - 0.024 ? sooty(SHIRT, 0.2, 16, 8, -0.1) : sooty(MSKIN, 0.2, 30, 8, -0.15))(x, y, z, nx, ny, nz, o), 10);
    Gm.handR = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.21, -0.07], [0.09, 0.03, 0.08], 0.0067, sooty(MSKIN, 0.2, 40, 9, 0.15), 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.016 - 0.003 * Math.sin(y * 36 + x * 24), [-0.12, -P.L1 - 0.08, -0.12], [0.12, 0.07, 0.12], 0.0171, sooty(TROUM, 0.22, 14, 10, -0.1), 6);
    // boots to the middle of the shin, laced, the trousers tucked in and bagged over them
    Gm.boot = sculpt((x, y, z) => {
      let d = sh(x, y, z) - 0.018 - 0.003 * Math.sin(y * 40);
      d = S.smin(d, S.cone(x, y, z, 0, -0.17, 0.004, 0, -0.24, 0.006, 0.06, 0.066), 0.02);
      d = S.smin(d, S.cone(x, y, z, 0, -0.24, 0.003, 0, -P.L2 + 0.02, 0.0, 0.05, 0.048), 0.012);
      return d;
    }, [-0.1, -P.L2 - 0.03, -0.1], [0.1, 0.1, 0.1], 0.0146, (x, y, z, nx, ny, nz, o) => { const lo = y < -0.215; (lo ? hue(BOOTM, 0.25, 18, 11) : sooty(TROUM, 0.22, 14, 11, -0.1))(x, y, z, nx, ny, nz, o); if (lo && z > 0.03 && Math.abs(x) < 0.02 && Math.sin(y * 110) > 0.4) { o[0] *= 1.8; o[1] *= 1.7; o[2] *= 1.5; } }, 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.014, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.011, hue(BOOTM, 0.25, 18, 12), 8);
    // the head: hollow-cheeked, the jaw slack, stubbled and grimed; a rag knotted about the throat
    const hd = headFn(P, { gaunt: 0.8, gape: 0.25 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.15], 0.0085, (x, y, z, nx, ny, nz, o) => {
      sooty(MSKIN, 0.25, 30, 13, -0.25)(x, y, z, nx, ny, nz, o);
      if (y < 0.15 && y > 0.06 && z > 0.0) { const k = 0.72 + 0.2 * vn(x * 400, y * 400, z * 400); o[0] *= k; o[1] *= k; o[2] *= k; }
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.4; o[1] *= 0.38; o[2] *= 0.36; }
    }, 12);
    Gm.rag = sculpt((x, y, z) => {
      let d = S.tor(x, y, z, 0, 0.0, 0.002, 0, 1, 0.12, 0.064, 0.02);
      d = S.smin(d, S.ell(x, y, z, 0, -0.02, 0.075, 0.03, 0.022, 0.02), 0.01);
      for (const s of [-1, 1]) d = S.smin(d, S.cap(x, y, z, 0.0, -0.03, 0.08, s * 0.02, -0.11, 0.09, 0.012), 0.008);
      return d + 0.003 * Math.sin(Math.atan2(x, z) * 9 + y * 30);
    }, [-0.1, -0.14, -0.1], [0.1, 0.05, 0.13], 0.0081, sooty([0.34, 0.18, 0.13], 0.2, 26, 14, -0.2), 10);
    // the cap: a crown of boiled leather, a narrow brim, a bracket at the brow for the lamp
    const k = P.hd;
    Gm.cap = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.235 * k, -0.012 * k, 0.088 * k, 0.088 * k, 0.104 * k);
      d = S.smax(d, 0.2 * k - y, 0.004);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.21 * k, -0.012 * k, 0.1 * k, 0.03, 0.12 * k), Math.abs(y - 0.205 * k) - 0.008, 0.003), 0.004);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.27 * k, -0.012 * k, 0.09 * k, 0.09 * k, 0.106 * k) - 0.004, Math.abs(x) - 0.012, 0.003), 0.004);
      d = S.smin(d, S.box(x, y, z, 0, 0.245 * k, 0.098 * k, 0.018, 0.026, 0.012, 0.004), 0.006);
      return d;
    }, [-0.12, 0.17, -0.14], [0.12, 0.34, 0.15], 0.0084, (x, y, z, nx, ny, nz, o) => { hue(CAPC, 0.25, 20, 15)(x, y, z, nx, ny, nz, o); if (y < 0.215 * k) { o[0] *= 0.7; o[1] *= 0.68; o[2] *= 0.66; } }, 9);
    // the lamp: a little iron pot with a lens before, a reflector behind the flame; its origin on the bracket
    Gm.lampBody = paint(cmerge([xf(new THREE.CylinderGeometry(0.03, 0.026, 0.045, 10, 1), [0, 0, 0.022], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.031, 0.006, 4, 12), [0, 0, 0.045]), xf(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 5), [0, 0.03, 0.012])]), metal([0.3, 0.26, 0.2], [0.62, 0.55, 0.42], (x, y, z) => (z - 0.038) * 60, 16), 30);
    Gm.lampLens = paint(xf(new THREE.CircleGeometry(0.026, 10), [0, 0, 0.046]), flat([1, 0.85, 0.55]));
    // the pick: an ash haft (the grip end swelled), an iron head, a point one way and a chisel the other (+z the point)
    Gm.haft = paint(cmerge([xf(new THREE.CylinderGeometry(0.019, 0.023, PICK, 8, 1), [0, -PICK / 2, 0]), xf(new THREE.SphereGeometry(0.026, 8, 5), [0, -0.005, 0], null, [1, 0.6, 1])]), hue([0.4, 0.3, 0.2], 0.25, 9, 17), 5);
    Gm.pickHead = sculpt((x, y, z) => {
      const y0 = -PICK + 0.06;
      let d = S.chain(x, y, z, [[0, y0 + 0.0, -0.2], [0, y0 + 0.028, -0.1], [0, y0 + 0.04, 0], [0, y0 + 0.028, 0.11], [0, y0 - 0.02, 0.23]], 0.03, 0.008, 0.006, 1.05);
      d = S.smin(d, S.box(x, y, z, 0, y0 + 0.035, 0, 0.034, 0.05, 0.04, 0.008), 0.012);
      d = S.smin(d, S.smax(S.box(x, y, z, 0, y0 + 0.004, -0.2, 0.03, 0.016, 0.02, 0.003), -(z + 0.22), 0.002), 0.01);
      return d;
    }, [-0.06, -PICK - 0.06, -0.33], [0.06, -PICK + 0.16, 0.34], 0.0067, metal([0.2, 0.19, 0.18], [0.62, 0.6, 0.56], (x, y, z) => Math.max((Math.abs(z) - 0.16) * 14, (Math.abs(x) - 0.026) * 30), 18), 16);
    return named(Gm);
  });

  B.minerd = function (root, M) {
    const P = PM, Gm = minerGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.8 }), cloth = mkMat(M, { roughness: 1 }, 'linen'), hide = mkMat(M, { roughness: 0.72 }, 'leather');
    const iron = mkMat(M, { roughness: 0.42, metalness: 0.8 }, 'castIron'), wood = mkMat(M, { roughness: 0.85 }, 'walnut'), lampG = glowM(M, 0xffc060, 2.4);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.shirt, cloth); put(spine, Gm.straps, hide); put(hips, Gm.seat, cloth);
    const ap = joint(hips, 0, 0, 0); put(ap, Gm.apron, hide);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeve : flipU(Gm.sleeve, 'd_msl'), cloth); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'd_mfa'), cloth); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.rag, cloth); put(head, Gm.cap, hide);
    const lamp = joint(head, 0, 0.245 * P.hd, 0.11 * P.hd); put(lamp, Gm.lampBody, iron); const lens = put(lamp, Gm.lampLens, lampG);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.006, 0, 0, 0, 0.0075); }
    // the charges at the left hip (one bundle of the three goes with each throw, and is back after it); the one in the hand, its fuse lit
    const CG = chargeGeo(), belt = joint(hips, 0.17, 0.02, 0.06); belt.rotation.set(0.15, 0.4, -0.12);
    const hung = [put(belt, CG, cloth, -0.03, -0.05, 0, 0.1, 0, 0.12), put(belt, CG, cloth, 0.035, -0.06, -0.02, -0.08, 0.5, -0.05)];
    const inHand = joint(arms[1].hand, -0.004, -P.gripY, 0.0); const held = put(inHand, CG, cloth, 0, 0, 0, PI / 2, 0, 0); held.visible = false;
    const spark = put(held, eyeGeo(), lampG, 0.006, 0.21, 0.03, 0, 0, 0, 0.011); spark.visible = false;
    const pick = joint(spine, 0, 0, 0); put(pick, Gm.haft, wood); put(pick, Gm.pickHead, iron);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, swing: 0 };
    const fa = { vy: 0, blood: 0x3a2a18 };
    const pole = V(), tg = V(), tg2 = V(), gG = V(), gD = V(), aG = V(), aD = V(), bG = V(), bD = V(), lp = V(), fc = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const pk = st.far, bl = 1 - pk;
      if (ph === 2) st.last = pk ? 2 : 1;
      // the pick: raised over the head (..0.55), held trembling; brought down (sT 0..0.07) into the floor, held, worked loose (0.3..0.5)
      const raise = pk && ph === 1 ? seg(w, 0, 0.55) : 0, down = pk && ph === 2 ? seg(st.sT, 0, 0.07) : 0, pry = pk && ph === 2 ? seg(st.sT, 0.28, 0.5) : 0;
      const pRec = st.last === 2 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.45) : 0;
      // the charge: drawn from the hip (..0.3), its fuse put to the lamp (..0.62), the arm swung back (..1); tossed underhand (sT ..0.16);
      // then the arm up before the face as it backs off, until it blows
      const draw = bl && ph === 1 ? seg(w, 0, 0.3) : 0, light = bl && ph === 1 ? seg(w, 0.26, 0.6) : 0, cock = bl && ph === 1 ? seg(w, 0.6, 1) : 0;
      const toss = bl && ph === 2 ? seg(st.sT, 0, 0.16) : 0, guard = bl && ph === 2 ? seg(st.sT, 0.3, 0.75) : 0;
      const bRec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.5) : 0;
      const pkBusy = Math.max(raise, down, pRec), blBusy = Math.max(draw, cock, toss * (1 - guard));
      // the body: bent at the back, the head up to see; lower and over as the pick goes in
      const sw = gait(wk, 0.58 * mv * (1 - pkBusy) * (1 - blBusy * 0.6), 0.09);
      const bob = Math.cos(wk * 2) * 0.016 * mv, breath = Math.sin(t * 1.2);
      const strk = down * (1 - pry * 0.6) + pRec * 0.4;
      const hy = hy0 - 0.025 + bob - fl * 0.04 + breath * 0.004 - 0.03 * raise - 0.17 * strk - 0.07 * cock + 0.02 * toss - 0.06 * guard * (1 - bRec * 0) - 0.04 * bRec;
      hips.position.set(0, hy, -0.03 * strk);
      hips.rotation.set(0, Math.sin(wk) * 0.07 * mv + 0.12 * raise * (1 - down) - 0.32 * cock * (1 - toss) + 0.25 * toss * (1 - guard) + 0.12 * draw * (1 - light), Math.sin(wk) * 0.03 * mv);
      spine.rotation.set(0.3 + 0.07 * mv - 0.42 * raise * (1 - down) + 0.85 * strk - 0.25 * pry * down + 0.18 * light * (1 - cock) + 0.12 * cock - 0.1 * toss + 0.2 * guard - fl * 0.35 + breath * 0.012,
        -Math.sin(wk) * 0.06 * mv - 0.1 * raise + 0.22 * draw * (1 - light) - 0.2 * cock * (1 - toss) + 0.2 * toss * (1 - guard), 0.04 * draw * (1 - light));
      head.rotation.set(-0.26 - 0.06 * mv + 0.3 * raise * (1 - down) - 0.4 * strk + 0.38 * light * (1 - cock) - 0.1 * cock - 0.15 * guard + fl * 0.3 + Math.sin(t * 0.6) * 0.04 * (1 - mv),
        Math.sin(t * 0.41) * 0.3 * (1 - mv) * (1 - pkBusy) * (1 - blBusy) - 0.15 * draw * (1 - light), 0);
      // the legs: never square - the left a little before the right; wide for the pick, back on the right foot for the throw
      const wide = Math.max(raise, strk), stg = 1 - mv;
      step(L[0], P, hy, sw[0] - 0.07 * stg - 0.2 * wide - 0.14 * cock + 0.08 * toss * (1 - guard) - 0.06 * guard, sw[1], sw[2], -0.05 * wide - 0.02);
      step(L[1], P, hy, sw[3] + 0.09 * stg + 0.2 * wide + 0.12 * cock - 0.05 * guard, sw[4], sw[5], 0.05 * wide + 0.02);
      toeOut(L[0], -0.15); toeOut(L[1], 0.12);
      ap.rotation.set(Math.min(L[0].hip.rotation.x, L[1].hip.rotation.x) * 0.8 - 0.04 * strk, 0, 0);
      const R = arms[0], Lf = arms[1];
      // the pick (in the root's space: the grip end, the haft's way toward the head; its point faces the way the head goes round)
      settle(root);
      const sh0 = hy + P.spY + T * 0.9;
      if (pkBusy > 0) {
        // over the head, the haft back over the right shoulder; into the floor 0.95 before him
        aG.set(-0.05, sh0 + 0.32, 0.08); aD.set(-0.05, 0.25, -1).normalize();
        bD.set(-0.02, -0.62, 0.78).normalize(); bG.set(-0.06, 0.0, 0.98).addScaledVector(bD, -PICK);
        const k = down > 0 ? down * (1 - pry * 0.25) : raise * (1 - pRec) + pRec * 0.65;
        if (down > 0) { blendK(gG, gD, aG, aD, bG, bD, k); if (pry > 0) { gG.y += 0.1 * pry; gD.y -= 0.1 * pry; gD.normalize(); } }
        else { tg.set(-0.12, hy - 0.08, 0.25); tg2.set(0, -0.3, 1).normalize(); if (pRec > 0) blendK(gG, gD, tg, tg2, bG, bD, pRec * 0.7); else blendK(gG, gD, tg, tg2, aG, aD, raise); }
        if (ph === 1 && w > 0.55) { gG.x += Math.sin(t * 41) * 0.006; }
        fc.set(0, -gD.z, gD.y);
        hold(J, pick, gG, gD, fc);
        grip(Lf, P, 0.07, pole.set(0.8, -0.4, -0.3)); grip(R, P, lerp(0.42, 0.28, Math.max(raise, down)), pole.set(-0.8, -0.4, -0.2));
      } else {
        // carried low in the right hand, the head before him, swung as it walks
        const swg = Math.sin(wk) * 0.18 * mv;
        tg.set(-0.19, hy - 0.16 + 0.03 * Math.cos(wk * 2) * mv, 0.12 + swg * 0.6);
        gD.set(0.06, -0.42 + 0.1 * Math.sin(wk) * mv, 1).normalize(); gG.copy(tg).addScaledVector(gD, -0.56);
        fc.set(0, -1, -0.3);
        hold(J, pick, gG, gD, fc);
        grip(R, P, 0.56, pole.set(-0.5, -0.2, -0.9));
        // the left: hanging free, or at the charges, the lamp, back, out, up before the face
        hangFree(J, Lf, P, 0.53, tg, 0.1, -swg * 0.8);
        if (draw > 0 || cock > 0 || toss > 0 || guard > 0 || bRec > 0) {
          inRoot(root, head, 0, 0.245 * P.hd, 0.2, lp); toSpine(J, lp);
          tg2.set(0.2, hy - 0.04, 0.1); toSpine(J, tg2); tg.lerp(tg2, draw * (1 - light));
          tg.lerp(lp, light * (1 - cock));
          tg2.set(0.24, hy - 0.2, -0.26); toSpine(J, tg2); tg.lerp(tg2, cock * (1 - toss));
          tg2.set(0.1, hy + 0.42, 0.62); toSpine(J, tg2); tg.lerp(tg2, toss * (1 - guard));
          tg2.set(0.04, hy + P.spY + T + 0.12, 0.3); toSpine(J, tg2); tg.lerp(tg2, Math.max(guard, bRec * 0.8));
        }
        reach(Lf, P, tg.x, tg.y, tg.z, guard > 0.3 ? pole.set(0.6, -0.8, 0.2) : pole.set(0.6, -0.3, -0.7), null, 0.25);
      }
      // the charge in the hand from the moment it is drawn until it is let go; its fuse alight from the lamp on
      const inH = bl && ((ph === 1 && w > 0.24) || (ph === 2 && st.sT < 0.05));
      held.visible = inH; spark.visible = inH && (ph === 2 || w > 0.5);
      if (spark.visible) spark.scale.setScalar(0.009 + 0.004 * Math.abs(Math.sin(t * 37)));
      hung[0].visible = !(bl && (ph === 2 || (ph === 1 && w > 0.24))) || st.sT > 2.4;
      lens.material.emissiveIntensity = 2.4 * (1 + (light > 0.5 && light < 1 ? 0.3 * Math.sin(t * 30) : 0));
    }
    function die(k) {
      // the knees go, he sits back on his heels, then over onto his left side; the pick falls from the hand
      const k1 = seg(k, 0, 0.4), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(0.2 * k2, 0, k2 * 1.35); root.position.set(-0.2 * k2, 0.08 * k2, 0);
      const hy = lerp(hy0, hy0 - 0.5, k1);
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0.2 * k1, 0);
      spine.rotation.set(lerp(0.3, 0.7, k1) - 0.3 * k2, 0, 0); head.rotation.set(0.4 * k1 - 0.2 * k2, 0.4 * k2, 0.2 * k2);
      step(L[0], P, hy, -0.12 * k1, 0, 0.6 * k1, 0); step(L[1], P, hy, 0.05 * k1, 0, 0.6 * k1, 0);
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.2 * k2, 0, A.s * (0.1 + 0.4 * k2)); A.el.rotation.set(-0.5 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      pick.visible = k < 0.25; held.visible = false; spark.visible = false; lens.material.emissiveIntensity = 2.4 * (1 - k);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.33, r: 0.42, fa, core: { r: 0.19, o: V(0, hy0 + 0.24, 0) },
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.19, 0.0) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0.01) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [cloth, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); pick.visible = true;
        // (the pick's wind-up is the longer: phase() calls it the far one)
        pose(a, dt, phase(st, a, dt, 0.68, !nearPlayer(root, 4.5)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 呪われた騎士
  X.PLANCOL.cknight = { skin: '#2a2a2e', sec: '#3a1410', rough: 0.4, blood: 0x2a0a08, tex: 'steel' };
  const PK = { hipY: 0.95, hipX: 0.1, L1: 0.45, L2: 0.44, ank: 0.08, spY: 0.11, T: 0.52, shX: 0.205, A1: 0.33, A2: 0.29, g: 1.12, gn: 1.2, hs: 1.12, hd: 1.0, gripY: 0.105 };
  const STEEL = [0.12, 0.118, 0.125], STEELHI = [0.5, 0.4, 0.38], MANT = [0.11, 0.04, 0.035], HORN = [0.16, 0.14, 0.11];
  const BLADE = 1.16;
  const plate = (seed) => metal(STEEL, [0.2, 0.19, 0.2], () => 0, seed);
  const knightGeo = () => gk('d_knight', () => {
    const P = PK, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the cuirass: the breast swelled and keeled, drawn in at the waist; a fauld of three lames below it; the gorget about the neck
    Gm.cuirass = sculptM((x, y, z) => {
      let d = trunk(x, y, z) - 0.048;
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.6, 0.05, P.shX * 0.86, T * 0.3, 0.16), 0.05);
      d -= 0.008 * c01(1 - Math.abs(x) * 28) * c01(z * 12) * c01((y - T * 0.15) * 6);
      for (let i = 0; i < 3; i++) { const yb = -0.02 - i * 0.055; d = S.smin(d, S.smax(trunk(x, y, z) - 0.06 - i * 0.008, Math.abs(y - yb) - 0.024, 0.004), 0.004); }
      d = S.smax(d, -0.17 - y, 0.004);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.82, -0.01, 0, T + 0.07, -0.005, 0.13, 0.085), 0.03);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.8, 0, 0, T + 0.12, 0.005, 0.07, 0.06), 0.006);
      return d;
    }, [-0.38, -0.22, -0.26], [0.38, T + 0.13, 0.3], 0.0216, plate(1), 14, STEELHI, 7);
    // the tassets: two plates over the thighs, hung from the fauld (they ride the thighs)
    const tasset = () => paint(sheet((u, v, o) => { const a = lerp(-0.62, 0.62, u), r = 0.2 + 0.03 * v; o[0] = Math.sin(a) * r * 0.7; o[1] = lerp(0.0, -0.27, v) - 0.03 * Math.pow(Math.abs(u - 0.5) * 2, 2); o[2] = Math.cos(a) * r * 0.62 - 0.08; }, 8, 4, 0.012), plate(2), 14);
    Gm.tasset = tasset();
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.03, [-0.3, -0.2, -0.24], [0.3, 0.24, 0.24], 0.0189, hue([0.13, 0.12, 0.12], 0.25, 30, 3), 20);
    // the pauldron: a dome over the shoulder and three lames under it (in the shoulder's space)
    Gm.paul = sculptM((x, y, z) => {
      let d = S.smax(S.ell(x, y, z, -0.025, 0.02, 0, 0.15, 0.11, 0.15), -S.ell(x, y, z, -0.025, -0.0, 0, 0.12, 0.09, 0.12), 0.006);
      d = S.smax(d, -(y + 0.02), 0.004);
      for (let i = 0; i < 3; i++) { const yb = -0.04 - i * 0.045; d = S.smin(d, S.smax(S.smax(S.ell(x, y, z, -0.01, yb + 0.03, 0, 0.13 - i * 0.012, 0.09, 0.13 - i * 0.01), -S.ell(x, y, z, -0.01, yb + 0.03, 0, 0.11 - i * 0.012, 0.08, 0.11 - i * 0.01), 0.004), Math.abs(y - yb) - 0.022, 0.003), 0.003); }
      d = S.smax(d, x - 0.06, 0.01);
      return d;
    }, [-0.2, -0.2, -0.18], [0.1, 0.15, 0.18], 0.0142, plate(4), 14, STEELHI, 8);
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.rere = sculptM((x, y, z) => S.smin(ua(x, y, z) - 0.024, S.sph(x, y, z, 0, -P.A1, 0, 0.062), 0.01), [-0.12, -P.A1 - 0.08, -0.12], [0.12, 0.08, 0.12], 0.0135, plate(5), 14, STEELHI, 6);
    // the vambrace and the couter's wing at the elbow; the gauntlet, its cuff flared
    Gm.vamb = sculptM((x, y, z) => { let d = fa(x, y, z) - 0.02; d = S.smin(d, S.smax(S.ell(x, y, z, 0.03, 0.0, -0.02, 0.05, 0.05, 0.02), -S.sph(x, y, z, 0, 0, 0, 0.03), 0.004), 0.008); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.06, 0, 0, -P.A2 + 0.005, 0, 0.042, 0.056), 0.01); return d; }, [-0.1, -P.A2 - 0.04, -0.1], [0.12, 0.08, 0.1], 0.0122, plate(6), 14, STEELHI, 6);
    Gm.handR = sculptM((x, y, z) => handFn(P, HAND.grip, [0.9, 0.6])(x, y, z) - 0.008, [-0.07, -0.22, -0.08], [0.1, 0.04, 0.09], 0.0074, plate(7), 16, STEELHI, 5);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, false);
    Gm.cuisse = sculptM((x, y, z) => { let d = th(x, y, z) - 0.026; d = S.smin(d, S.sph(x, y, z, 0, -P.L1, 0.03, 0.065), 0.012); d = S.smin(d, S.smax(S.ell(x, y, z, 0.035, -P.L1, 0.03, 0.03, 0.06, 0.05), -S.sph(x, y, z, 0, -P.L1, 0.0, 0.05), 0.004), 0.006); return d; }, [-0.14, -P.L1 - 0.1, -0.14], [0.14, 0.08, 0.14], 0.0196, plate(8), 14, STEELHI, 6);
    Gm.greave = sculptM((x, y, z) => { let d = sh(x, y, z) - 0.024; d -= 0.006 * c01(1 - Math.abs(x) * 30) * c01(z * 10); return d; }, [-0.11, -P.L2 - 0.04, -0.11], [0.11, 0.08, 0.12], 0.0182, plate(9), 14, STEELHI, 6);
    Gm.sabaton = sculptM((x, y, z) => { let d = ft(x, y, z) - 0.018; d -= 0.004 * Math.max(0, Math.sin(z * 70)) * c01(z * 10); return d; }, [-0.08, -P.ank - 0.03, -0.11], [0.08, 0.08, 0.27], 0.0142, plate(10), 14, STEELHI, 6);
    // the great helm: flat on top, a slit for the eyes, breaths on the right cheek, a cross of bars; two short horns out of its sides
    Gm.helm = sculptM((x, y, z) => {
      let d = S.box(x, y, z, 0, 0.19, 0.005, 0.1, 0.14, 0.112, 0.07);
      d = S.smin(d, S.cone(x, y, z, 0, 0.05, 0.0, 0, 0.12, 0.0, 0.11, 0.105), 0.02);
      d = S.smax(d, y - 0.33, 0.01);
      d = S.smin(d, S.box(x, y, z, 0, 0.19, 0.115, 0.012, 0.12, 0.01, 0.004), 0.006);
      d = S.smin(d, S.box(x, y, z, 0, 0.215, 0.11, 0.105, 0.012, 0.012, 0.004), 0.006);
      d = S.smax(d, -S.box(x, y, z, 0, 0.18, 0.12, 0.085, 0.006, 0.06, 0.002), 0.002);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) d = S.smax(d, -S.box(x, y, z, -0.04 - j * 0.026, 0.12 - i * 0.022, 0.12, 0.008, 0.0045, 0.05, 0.002), 0.002);
      const ax = Math.abs(x);
      d = S.smin(d, S.chain(ax, y, z, [[0.09, 0.24, 0.0], [0.15, 0.27, 0.01], [0.2, 0.33, 0.04], [0.22, 0.41, 0.09]], 0.032, 0.006, 0.008, 1.02), 0.012);
      return d;
    }, [-0.27, -0.0, -0.14], [0.27, 0.47, 0.16], 0.0108, (x, y, z, nx, ny, nz, o) => (Math.abs(x) > 0.105 && y > 0.2 ? hue(HORN, 0.3, 40, 11) : plate(11))(x, y, z, nx, ny, nz, o), 14, STEELHI, 7);
    // the mantle: torn into strips toward the hem, hung from the shoulders down the back to the calves
    Gm.mantle = [0, 1, 2, 3].map((i) => paint(sheet((u, v, o) => {
      const U0 = lerp(i / 4, (i + 1) / 4 + 0.02, u), x = (U0 - 0.5) * lerp(0.46, 0.7, v), rag = 0.18 * vn(U0 * 14 + i, 3, 1) + (i === 1 ? 0.1 : i === 3 ? 0.16 : 0);
      o[0] = x; o[1] = lerp(T + 0.02, -0.7 + rag * (0.5 + 0.5 * Math.abs(Math.sin(U0 * 31))), v); o[2] = -0.17 - 0.08 * v - 0.05 * Math.cos(x * 7) * v - 0.02 * Math.sin(U0 * 40 + v * 6);
    }, 5, 9, 0.008), (x, y, z, nx, ny, nz, o) => { hue(MANT, 0.3, 14, 12 + i)(x, y, z, nx, ny, nz, o); const k = 0.6 + 0.4 * c01((y + 0.7) * 3); o[0] *= k; o[1] *= k; o[2] *= k; }, 6));
    // the shield: a kite broader than his shoulders, curved to him, rimmed with iron, battered (the grip at the origin; +z its face)
    const SW = 0.37, top = 0.46, bot = -0.74, kz = 0.09, curve = (x) => kz - 0.55 * x * x;
    const half = (v) => (v < 0.32 ? SW * (1 - 0.06 * Math.pow(1 - v / 0.32, 2)) : SW * Math.cos((v - 0.32) / 0.68 * PI / 2) * (1 - 0.15 * (v - 0.32)));
    const yAt = (u, v) => lerp(top + 0.04 * Math.cos((u - 0.5) * PI), bot, v);
    Gm.shield = paint(sheet((u, v, o) => { const x = (u - 0.5) * 2 * half(v); o[0] = x; o[1] = yAt(u, v); o[2] = curve(x) - 0.006 * fbm(x * 30, v * 30, 1); }, 14, 16, 0.024), (x, y, z, nx, ny, nz, o) => {
      plate(12)(x, y, z, nx, ny, nz, o); const dent = vn(x * 22, y * 22, 3), sc = Math.max(0, Math.sin(x * 140 + y * 60) - 0.97) * 10;
      const k = 0.85 + 0.25 * dent + sc * 0.6; o[0] *= k; o[1] *= k; o[2] *= k;
    }, 6);
    const rim = []; for (let i = 0; i <= 8; i++) { const u = i / 8, x = (u - 0.5) * 2 * half(0); rim.push(V(x, yAt(u, 0), curve(x) + 0.004)); }
    for (let i = 1; i <= 16; i++) { const v = i / 16, x = half(v); rim.push(V(x, yAt(1, v), curve(x) + 0.004)); }
    for (let i = 15; i >= 1; i--) { const v = i / 16, x = -half(v); rim.push(V(x, yAt(0, v), curve(x) + 0.004)); }
    Gm.rim = paint(cmerge([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 64, 0.016, 5, true)].concat(rim.filter((q, i) => i % 3 === 1).map((q) => xf(new THREE.SphereGeometry(0.011, 5, 3), [q.x * 0.93, q.y * 0.95 - 0.01, q.z + 0.012])))), (x, y, z, nx, ny, nz, o) => metal([0.16, 0.15, 0.15], STEELHI, () => (nz > 0.5 ? 0.6 : 0.1), 13)(x, y, z, nx, ny, nz, o), 14);
    Gm.grip = paint(cmerge([xf(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6), [0, 0, 0]), xf(new THREE.BoxGeometry(0.06, 0.03, 0.09), [0, 0.09, 0.04]), xf(new THREE.BoxGeometry(0.06, 0.03, 0.09), [0, -0.09, 0.04]), xf(new THREE.BoxGeometry(0.05, 0.05, 0.02), [0.0, 0.28, 0.06])]), hue([0.22, 0.15, 0.1], 0.3, 30, 14), 14);
    // the greatsword: the blade along -y from the grip (the origin), its edges to ±z; a broad cross, a wheel pommel
    Gm.blade = (() => {
      const N = 10, pos = [], idx = [], sec = (u) => { const w = lerp(0.036, 0.024, u) * (u > 0.86 ? Math.sqrt(c01((1 - u) / 0.14)) : 1), th = lerp(0.0085, 0.005, u); return [[0, 0, w], [th, 0, 0], [0, 0, -w], [-th, 0, 0]]; };
      for (let i = 0; i <= N; i++) { const u = i / N, y = -0.14 - u * BLADE; for (const q of sec(u)) pos.push(q[0], y, q[2]); }
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + (j + 1) % 4, c = a + 4, d = b + 4; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const ng = g.toNonIndexed(); ng.computeVertexNormals();
      return paint(ng, (x, y, z, nx, ny, nz, o) => { metal([0.2, 0.2, 0.21], [0.66, 0.62, 0.6], () => c01((Math.abs(z) - 0.014) * 60), 15)(x, y, z, nx, ny, nz, o); if (Math.abs(z) < 0.008 && y < -0.2 && y > -0.14 - BLADE * 0.7) { o[0] *= 0.55; o[1] *= 0.55; o[2] *= 0.55; } }, 20);
    })();
    Gm.hilt = paint(cmerge([xf(new THREE.BoxGeometry(0.03, 0.04, 0.32), [0, -0.12, 0]), xf(new THREE.CylinderGeometry(0.02, 0.022, 0.24, 7), [0, 0.0, 0]), xf(new THREE.CylinderGeometry(0.04, 0.04, 0.022, 10), [0, 0.135, 0], [0, 0, PI / 2])]), (x, y, z, nx, ny, nz, o) => (Math.abs(y) < 0.12 ? hue([0.14, 0.1, 0.08], 0.3, 60, 16) : metal([0.18, 0.17, 0.17], STEELHI, () => 0.3, 16))(x, y, z, nx, ny, nz, o), 20);
    return named(Gm);
  });

  B.cknight = function (root, M, opts, def) {
    const P = PK, Gm = knightGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    coat(M.skin, 'steel', { roughness: 0.36, metalness: 0.85 });
    const steel = M.skin, cloth = mkMat(M, { roughness: 1 }, 'wool'), hide = mkMat(M, { roughness: 0.7 }, 'leather'), slit = glowM(M, def && def.base ? def.eye : 0xff2a18, 2.6), worn = mkMat(M, { roughness: 0.62, metalness: 0.6 }, 'castIron');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.cuirass, steel); put(hips, Gm.seat, hide);
    const tas = [joint(hips, -0.1, 0.0, 0.02), joint(hips, 0.1, 0.0, 0.02)]; for (const q of tas) put(q, Gm.tasset, steel);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.paul : flipU(Gm.paul, 'd_kpa'), steel); put(A.sh, A.s < 0 ? Gm.rere : flipU(Gm.rere, 'd_kre'), steel); put(A.el, A.s < 0 ? Gm.vamb : flipU(Gm.vamb, 'd_kva'), steel); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, steel); }
    // (the pauldrons sit outward on the shoulder: the dome's middle out past the arm's pivot)
    for (const A of arms) { const p = A.sh.children.find((c) => c.isMesh); p.position.set(A.s * 0.02, 0.0, 0); }
    for (const l of L) { put(l.hip, Gm.cuisse, steel); put(l.kn, Gm.greave, steel); put(l.an, Gm.sabaton, steel); }
    put(head, Gm.helm, steel);
    for (const s of [-1, 1]) put(head, eyeGeo(), slit, s * 0.034, 0.18, 0.09, 0, 0, 0, 0.012);
    const cape = joint(spine, 0, T, -0.02), strips = Gm.mantle.map((g) => { const q = joint(cape, 0, 0, 0); put(q, g, cloth, 0, -T, 0); return q; });
    const shield = joint(spine, 0, 0, 0); put(shield, Gm.shield, worn); put(shield, Gm.rim, steel); put(shield, Gm.grip, hide);
    const sword = joint(spine, 0, 0, 0); put(sword, Gm.blade, worn); put(sword, Gm.hilt, steel);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, ramp: 0, sway: 0, swv: 0 };
    const fa = { vy: 0, blood: 0x2a0a08 };
    const pole = V(), sG = V(), sD = V(), sF = V(), aG = V(), aD = V(), bG = V(), bD = V(), hG = V(), hD = V(), hF = V(), tmp = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0, k = a.atk || 0;
      const push = st.far, wh = 1 - push;
      if (ph === 1) st.ramp = 1; if (ph === 2) { st.last = push ? 1 : 2; st.ramp = 0; } if (ph === 0) st.ramp = 0;
      // the push: crouched behind the shield squared before him (..0.6 of the wind), driven down the lane, then straightened
      const brace = push && ph === 1 ? seg(w, 0, 0.6) : 0, drive = push && ph === 2 ? 1 : 0;
      const pRec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.45) : 0;
      const sq = Math.max(brace, drive, pRec);
      // the wheel: coiled to the right with the blade back (the wind), then all of him round to the left behind the blade held out
      const coil = wh && ph === 1 ? seg(w, 0, 0.8) : 0, out = wh && (ph === 2 || (ph === 3 && st.ramp)) ? (ph === 2 ? 1 : sm(c01(k))) : 0;
      const wRec = st.last === 2 && ph !== 1 && ph !== 2 && !st.ramp ? c01(1 - st.rT / 0.4) : 0;
      const spin = Math.max(coil, out, wRec);
      // the body: heavy, never square to you - the shield side forward
      const sw = gait(wk, (0.7 + 0.3 * drive) * mv * (1 - coil) * (1 - out), 0.08 + 0.03 * drive);
      const bob = Math.cos(wk * 2) * 0.02 * mv, breath = Math.sin(t * 1.0);
      const hy = hy0 - 0.03 + bob - fl * 0.04 + breath * 0.004 - 0.13 * sq - 0.08 * coil - 0.06 * out;
      hips.position.set(0, hy, 0.04 * sq);
      hips.rotation.set(0, 0.3 * (1 - spin) + Math.sin(wk) * 0.06 * mv - 0.2 * sq * (1 - pRec) - 0.35 * coil + 0.3 * out * (1 - wRec) + 0.25 * wRec, Math.sin(wk) * 0.03 * mv);
      spine.rotation.set(0.1 + 0.05 * mv + 0.32 * sq + 0.15 * coil + 0.1 * out - fl * 0.3 + breath * 0.01, -0.12 * (1 - spin) * (1 - sq) - 0.1 * sq - 0.55 * coil + 0.45 * out, 0.05 * out);
      head.rotation.set(-0.1 - 0.05 * mv - 0.28 * sq - 0.1 * coil - 0.05 * out + fl * 0.25 + Math.sin(t * 0.5) * 0.03 * (1 - mv), -0.18 * (1 - spin) * (1 - sq) + 0.1 * sq + 0.5 * coil - 0.35 * out + Math.sin(t * 0.33) * 0.15 * (1 - mv) * (1 - sq) * (1 - spin), 0);
      // the legs: the left before the right; wide and low behind the shield; the left the pivot of the wheel, the right swept round
      const stg = 1 - mv * (1 - drive);
      step(L[1], P, hy, sw[3] + 0.16 * stg + 0.18 * sq - 0.06 * coil - 0.1 * out, sw[4], sw[5], 0.07 + 0.05 * sq - 0.05 * out);
      step(L[0], P, hy, sw[0] - 0.12 * stg - 0.22 * sq + 0.1 * coil - 0.05 * out, sw[1], sw[2], -0.06 - 0.06 * sq - 0.2 * out);
      toeOut(L[0], -0.25 - 0.2 * sq); toeOut(L[1], 0.1);
      tas[0].rotation.set(Math.min(0, L[0].hip.rotation.x) * 0.75, 0, -0.05); tas[1].rotation.set(Math.min(0, L[1].hip.rotation.x) * 0.75, 0, 0.05);
      // the mantle: behind him, blown back as he walks and drives, thrown out as he wheels round
      const sv = 0.12 * mv + 0.35 * drive + 0.7 * out * (1 - wRec) + 0.05 * Math.sin(t * 1.7);
      st.swv += ((sv - st.sway) * 20 - st.swv * 4) * dt; st.sway += st.swv * dt; if (!dt) st.sway = sv;
      cape.rotation.set(-0.18 * sq + 0.05, 0, 0); strips.forEach((q, i) => q.rotation.set(-Math.max(0, st.sway) * (0.7 + 0.2 * i % 2) - 0.03 * Math.sin(t * 2.3 + i * 1.7) * (0.3 + mv), 0, (i - 1.5) * 0.03 * st.sway + (out ? (i - 1.5) * -0.08 : 0)));
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      // the shield (left): at his breast turned a little outward; squared before him and low for the push; drawn in for the wheel
      aG.set(0.14, sy + T * 0.38, 0.33); aD.set(0.0, -1, 0.06); hF.set(0.35, 0, 1);
      bG.set(0.02, sy + T * 0.32, 0.4); bD.set(0, -1, -0.08);
      blendK(hG, hD, aG, aD, bG, bD, sq); hF.lerp(tmp.set(0, 0, 1), sq);
      if (spin > 0) { tmp.set(0.2, sy + T * 0.42, 0.2); hG.lerp(tmp, spin * 0.7); hF.lerp(_x0.set(0.9, 0, 0.5), spin * 0.6); }
      hG.z += Math.sin(wk) * 0.03 * mv; hG.y += fl * 0.06;
      hold(J, shield, hG, hD, hF);
      grip(Lf, P, 0, pole.set(1, -0.3, -0.2));
      // the sword (right): down at his side, its point before him; back along the hip behind the shield; back to the right for the
      // wheel, then held out at the length of the arm, flat
      aG.set(-0.27, sy - 0.12 + 0.03 * Math.sin(wk) * mv, 0.16); aD.set(-0.12, -0.78, 0.62); sF.set(0, 0, 1);
      bG.set(-0.26, sy - 0.02, -0.02); bD.set(-0.05, -0.35, -1);
      blendK(sG, sD, aG, aD, bG, bD, sq * 0.9);
      if (coil > 0 || out > 0 || wRec > 0) {
        tmp.set(-0.32, sy + 0.05, -0.18); _x0.set(-0.55, 0.05, -1).normalize();
        sG.lerp(tmp, coil * (1 - out)); sD.lerp(_x0, coil * (1 - out)).normalize();
        tmp.set(-0.6, sy + T * 0.62, 0.22); _x0.set(-1, 0.04, 0.3).normalize();
        const kk = Math.max(out, wRec * 0.6); sG.lerp(tmp, kk); sD.lerp(_x0, kk).normalize(); sF.set(0, 0.2, 1);
      }
      hold(J, sword, sG, sD, sF);
      grip(R, P, 0, spin > 0.3 ? pole.set(-0.4, -0.9, -0.3) : pole.set(-0.7, -0.3, -0.6));
    }
    const _x0 = V();
    function die(k) {
      // down on his knees under the weight, then forward over the shield; the sword goes
      const k1 = seg(k, 0, 0.4), k2 = seg(k, 0.35, 0.95);
      root.rotation.set(k2 * PI * 0.46, 0, 0.1 * k2); root.position.set(0, k2 * 0.25, k2 * 0.35);
      const hy = lerp(hy0, hy0 - 0.5, k1) + 0.5 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.1, 0.45, k1) * (1 - k2), 0, 0); head.rotation.set(0.5 * k1 * (1 - k2), 0.3 * k2, 0);
      step(L[0], P, hy, -0.12 * k1, 0, 0.5 * k1, 0); step(L[1], P, hy, 0.08 * k1, 0, 0.4 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.85; l.kn.rotation.x *= 1 - k2 * 0.8; }
      for (const A of arms) { A.sh.rotation.set(-0.4 * k1 - 0.5 * k2, 0, A.s * (0.15 + 0.3 * k2)); A.el.rotation.set(-0.5 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      sword.visible = k < 0.3;
      shield.position.set(0.25, T * 0.2 - 0.25 * k1, 0.3); shield.rotation.set(-0.3 - 1.0 * k2, 0.2, 0);
      for (const q of strips) q.rotation.set(-0.3 * k2, 0, 0);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.38, r: 0.5, fa, core: { r: 0.24, o: V(0, hy0 + 0.3, 0) },
      hits: [{ n: head, r: 0.135, part: 'head', o: V(0, 0.19, 0.0) }, { n: spine, r: 0.27, part: 'body', o: V(0, T * 0.52, 0.01) }, { n: hips, r: 0.23, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.2, -0.2], backY: T * 0.6 },
      mats: [cloth, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); sword.visible = true;
        pose(a, dt, phase(st, a, dt, 0.72, nearPlayer(root, 3.6)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 鍵番
  X.PLANCOL.turnkey = { skin: '#7a7064', sec: '#2a2622', rough: 0.85, blood: 0x3a2a1a, tex: 'skin' };
  const PT = { hipY: 0.93, hipX: 0.082, L1: 0.46, L2: 0.45, ank: 0.072, spY: 0.1, T: 0.49, shX: 0.165, A1: 0.355, A2: 0.31, g: 0.72, gn: 0.68, hs: 1.15, fing: 1.22, hd: 1.0, gripY: 0.1, nz: 0.035 };
  const GCOAT = [0.2, 0.2, 0.195], OSKIN = [0.46, 0.43, 0.38], BRASSD = [0.42, 0.33, 0.17], KIRON = [0.2, 0.18, 0.16];
  const KEYL = 0.6;
  // a key of the ring (its bow at the origin, the stem down -y to the bit, the bit's wards toward +z): brass bow, iron stem
  const ringKeyGeo = (L) => cmerge([
    xf(new THREE.TorusGeometry(0.05 * L / KEYL, 0.012 * L / KEYL, 5, 12), [0, -0.05 * L / KEYL, 0], [0, PI / 2, 0]),
    xf(new THREE.CylinderGeometry(0.014 * L / KEYL, 0.012 * L / KEYL, L - 0.1 * L / KEYL, 6), [0, -0.1 * L / KEYL - (L - 0.1 * L / KEYL) / 2, 0]),
    xf(new THREE.CylinderGeometry(0.022 * L / KEYL, 0.022 * L / KEYL, 0.02 * L / KEYL, 8), [0, -0.12 * L / KEYL, 0]),
    xf(new THREE.BoxGeometry(0.012 * L / KEYL, 0.09 * L / KEYL, 0.07 * L / KEYL), [0, -L + 0.06 * L / KEYL, 0.035 * L / KEYL]),
    xf(new THREE.BoxGeometry(0.012 * L / KEYL, 0.02 * L / KEYL, 0.03 * L / KEYL), [0, -L + 0.09 * L / KEYL, 0.08 * L / KEYL]),
    xf(new THREE.BoxGeometry(0.012 * L / KEYL, 0.02 * L / KEYL, 0.03 * L / KEYL), [0, -L + 0.035 * L / KEYL, 0.08 * L / KEYL]),
  ]);
  const keyCol = (L) => (x, y, z, nx, ny, nz, o) => { const b = y > -0.08 * L / KEYL; (b ? metal(BRASSD, [0.75, 0.62, 0.36], () => 0.25 + 0.5 * Math.abs(nz), 21) : metal(KIRON, [0.5, 0.46, 0.42], () => (y < -L + 0.12 * L / KEYL ? 0.5 : 0.1), 22))(x, y, z, nx, ny, nz, o); };
  const turnGeo = () => gk('d_turnkey', () => {
    const P = PT, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    const wear = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 12 + seed, y * 12, z * 12), m = 0.85 + 0.3 * n, rub = c01((vn(x * 25 + seed, y * 25, z * 25) - 0.6) * 3); o[0] = lerp(GCOAT[0] * m, 0.3, rub * 0.5); o[1] = lerp(GCOAT[1] * m, 0.29, rub * 0.5); o[2] = lerp(GCOAT[2] * m, 0.27, rub * 0.5); };
    // the coat: buttoned to the throat, a high collar standing about the neck, a wide belt; the shoulders bony under it
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.022 - 0.003 * Math.sin(a * 7 + y * 10) - 0.003 * Math.sin(y * 60 + a * 2) * c01(1 - Math.abs(y - 0.05) * 6);
      d = S.smin(d, S.sph(Math.abs(x), y, z, P.shX + 0.01, T - 0.04, -0.01, 0.06), 0.03);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.84, -0.01, 0, T + 0.14, -0.012, 0.1, 0.085), 0.025);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.9, 0.002, 0, T + 0.2, 0.0, 0.058, 0.066), 0.008);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.03, Math.abs(x - 0.02) - 0.012, 0.004), 0.004);
      return d;
    }, [-0.28, -0.12, -0.2], [0.28, T + 0.2, 0.2], 0.0162, wear(1), 6);
    Gm.belt = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.032, Math.abs(y - 0.06) - 0.034, 0.004);
      for (let i = 0; i < 6; i++) d = S.smin(d, S.sph(x, y, z, 0.03, T * (0.2 + i * 0.13), 0.098 + 0.012 * Math.sin(i * 0.9 + 0.4), 0.009), 0.002);
      d = S.smin(d, S.box(x, y, z, 0.0, 0.06, 0.11, 0.03, 0.03, 0.008, 0.004), 0.004);
      return d;
    }, [-0.28, -0.04, -0.2], [0.28, T + 0.02, 0.2], 0.0115, (x, y, z, nx, ny, nz, o) => (Math.abs(y - 0.06) < 0.04 ? hue([0.16, 0.12, 0.09], 0.25, 20, 2) : metal(BRASSD, [0.7, 0.6, 0.36], () => 0.4, 2))(x, y, z, nx, ny, nz, o), 8);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.02, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0189, wear(3), 6);
    // the skirts: to the floor in four, lapped before and split behind; the hem thick and frayed, dragged
    const skirt = (a0, a1, seed) => paint(sheet((u, v, o) => {
      const a = lerp(a0, a1, u), fr = 0.012 * vn(a * 18 + seed, 4, 1) * v * v, r = lerp(0.16, 0.3, Math.pow(v, 0.9)) + 0.014 * Math.sin(a * 9 + seed) * v + 0.02 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.1, -P.hipY + 0.03 + fr * 2, v); o[2] = Math.cos(a) * r * 0.92;
    }, 10, 10, 0.016), (x, y, z, nx, ny, nz, o) => { wear(seed)(x, y, z, nx, ny, nz, o); const k = (0.78 + 0.22 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 9 + seed))) * (1 - 0.35 * c01((-y - P.hipY + 0.2) * 6)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skFR = skirt(-0.04, -1.55, 1); Gm.skFL = skirt(1.62, 0.1, 2); Gm.skBR = skirt(-1.5, -3.08, 3); Gm.skBL = skirt(3.1, 1.48, 4);
    // the sleeves long and loose, wide at the cuff; the hands long, knuckled, the old skin over them
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.024 - 0.003 * Math.sin(y * 50 + z * 20), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0146, wear(5), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.024 - 0.003 * Math.sin(y * 45 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.1, 0, 0, -P.A2 + 0.03, 0, 0.05, 0.062), 0.012); d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.08, 0, 0, -P.A2 + 0.02, 0, 0.032, 0.05), 0.004); return S.smax(d, -(y + P.A2 - 0.03), 0.004); }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0134, wear(6), 6);
    Gm.handR = sculpt((x, y, z) => handFn(P, HAND.grip, [0.9, 0.6])(x, y, z) + 0.001 * Math.sin(y * 300), [-0.06, -0.23, -0.07], [0.09, 0.03, 0.08], 0.0067, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 50, y * 50, z * 50), k = 0.82 + 0.3 * n; o[0] = OSKIN[0] * k; o[1] = OSKIN[1] * k * 0.98; o[2] = OSKIN[2] * k * 0.95; }, 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.012, [-0.11, -P.L1 - 0.08, -0.11], [0.11, 0.07, 0.11], 0.0189, hue([0.13, 0.12, 0.115], 0.2, 14, 8), 6);
    Gm.boot = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.016; d = S.smax(d, y + 0.12, 0.01); d = S.smin(d, S.cone(x, y, z, 0, -0.12, 0.004, 0, -0.18, 0.006, 0.05, 0.05), 0.01); return d; }, [-0.09, -P.L2 - 0.03, -0.09], [0.09, 0.08, 0.09], 0.0162, hue([0.1, 0.085, 0.07], 0.25, 18, 9), 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.012, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.0115, hue([0.1, 0.085, 0.07], 0.25, 18, 10), 8);
    // the head: bald and long, the skull's bones under the skin, a long nose, the eyes sunk; thin white hair about the back of it
    const hd = headFn(P, { gaunt: 0.95, gape: 0.1 });
    Gm.head = sculpt((x, y, z) => { let d = hd(x, y, z); d = S.smin(d, S.cone(x, y, z, 0, 0.17, 0.1, 0, 0.13, 0.125, 0.01, 0.012), 0.008); d = S.smax(d, -S.ell(Math.abs(x), y, z, 0.055, 0.25, 0.05, 0.02, 0.03, 0.03), 0.02); return d; }, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.16], 0.0085, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 30, y * 30, z * 30), m = vn(x * 80, y * 80, z * 80), k = 0.84 + 0.25 * n - (m > 0.72 ? 0.2 : 0);
      o[0] = OSKIN[0] * k; o[1] = OSKIN[1] * k; o[2] = OSKIN[2] * k * 0.96;
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.38; o[1] *= 0.34; o[2] *= 0.32; }
    }, 12);
    Gm.hair = sculpt((x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, 0.19, -0.035, 0.083, 0.07, 0.09) - 0.004 * Math.sin(y * 200 + x * 80), -S.ell(x, y, z, 0, 0.24, 0.01, 0.09, 0.07, 0.11), 0.01); d = S.smax(d, 0.13 - y, 0.01); return S.smax(d, z - 0.02, 0.02); }, [-0.1, 0.1, -0.14], [0.1, 0.28, 0.05], 0.0081, hue([0.62, 0.6, 0.56], 0.15, 60, 11), 30);
    // the ring of keys: an iron ring, seven keys on it of two lengths (drawn three of them, and the ring slung over his shoulder)
    Gm.ring = paint(xf(new THREE.TorusGeometry(0.2, 0.015, 5, 24), [0, 0, 0], [0, PI / 2, 0]), metal(KIRON, [0.5, 0.46, 0.42], () => 0.3, 23), 20);
    Gm.rkey = paint(ringKeyGeo(KEYL), keyCol(KEYL), 20);
    Gm.rkeyS = paint(ringKeyGeo(KEYL * 0.7), keyCol(KEYL * 0.7), 20);
    // the long key (its grip at the origin; the bit at -y, its wards to +z; the bow up at +y): an iron stem, a brass bow worked in a
    // quatrefoil, a collar, the bit cut with wards
    const LK = 1.25;
    Gm.lkey = sculptM((x, y, z) => {
      let d = S.cap(x, y, z, 0, 0.36, 0, 0, -LK, 0, 0.021);
      d = S.smin(d, S.cone(x, y, z, 0, 0.36, 0, 0, 0.3, 0, 0.04, 0.026), 0.008);
      for (const yy of [0.25, -0.9]) d = S.smin(d, S.cap(x, y, z, 0, yy - 0.012, 0, 0, yy + 0.012, 0, 0.032), 0.006);
      // the bow: a ring and four lobes
      const by = 0.47;
      d = S.smin(d, S.tor(x, y, z, 0, by, 0, 1, 0, 0, 0.085, 0.016), 0.008);
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; d = S.smin(d, S.tor(x, y, z, 0, by + Math.cos(a) * 0.085, Math.sin(a) * 0.085, 1, 0, 0, 0.034, 0.011), 0.006); }
      // the bit
      let bit = S.box(x, y, z, 0, -LK + 0.13, 0.09, 0.014, 0.12, 0.08, 0.004);
      bit = S.smax(bit, -S.box(x, y, z, 0, -LK + 0.13, 0.15, 0.03, 0.03, 0.03, 0.002), 0.003);
      bit = S.smax(bit, -S.box(x, y, z, 0, -LK + 0.06, 0.12, 0.03, 0.015, 0.015, 0.002), 0.003);
      bit = S.smax(bit, -S.box(x, y, z, 0, -LK + 0.2, 0.13, 0.03, 0.012, 0.03, 0.002), 0.003);
      return S.smin(d, bit, 0.008);
    }, [-0.05, -LK - 0.04, -0.13], [0.05, 0.58, 0.19], 0.0101, (x, y, z, nx, ny, nz, o) => (y > 0.3 ? metal(BRASSD, [0.78, 0.64, 0.38], () => 0.2, 24) : metal(KIRON, [0.46, 0.42, 0.38], () => 0, 25))(x, y, z, nx, ny, nz, o), 14, [0.6, 0.55, 0.48], 7);
    return named(Gm);
  });

  B.turnkey = function (root, M) {
    const P = PT, Gm = turnGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY, LK = 1.25;
    const skin = coat(M.skin, 'skin', { roughness: 0.72 }), wool = mkMat(M, { roughness: 1 }, 'wool'), hide = mkMat(M, { roughness: 0.75 }, 'leather');
    const iron = mkMat(M, { roughness: 0.48, metalness: 0.75 }, 'castIron');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, wool); put(spine, Gm.belt, hide); put(hips, Gm.seat, wool);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], wool); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'd_tsu'), wool); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'd_tsf'), wool); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, wool); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.hair, skin);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.008, 0, 0, 0, 0.0078); }
    // the ring over the left shoulder: its top on the shoulder, the keys hanging before and behind (three of them go with a throw)
    const ring = joint(spine, P.shX + 0.04, T + 0.03, -0.01); ring.rotation.set(0, 0, -0.25); put(ring, Gm.ring, iron);
    const rk = [];
    for (let i = 0; i < 7; i++) { const a = PI * 0.62 + i * 0.27 - (i > 3 ? 0 : 0), q = joint(ring, 0, Math.cos(a) * 0.2, Math.sin(a) * 0.2); q.rotation.set(-0.12 * (i - 3) * 0.5, 0, 0.05 * (i - 3)); rk.push({ q, m: put(q, i % 2 ? Gm.rkeyS : Gm.rkey, iron, 0, 0, 0, 0, i * 0.7, 0) }); }
    // the three in the left hand while it throws, fanned
    const fan = joint(arms[1].hand, -0.004, -P.gripY, 0.0), fk = [0, 1, 2].map((i) => put(fan, Gm.rkey, iron, 0, 0.05, 0, PI / 2 + (i - 1) * 0.28, 0, 0));
    fan.visible = false;
    const key = joint(spine, 0, 0, 0); put(key, Gm.lkey, iron);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, aT: 0, inA: 0, gone: 0 };
    const fa = { vy: 0, blood: 0x3a2a1a };
    const _tk = V(), pole = V(), tg = V(), tg2 = V(), kG = V(), kD = V(), kF = V(), aG = V(), aD = V(), bG = V(), bD = V(), plant = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0, k = a.atk || 0;
      const lock = st.far, th = 1 - lock;
      if (ph === 1 || ph === 0) st.inA = 0; if (ph === 2 && !st.inA) { st.inA = 1; st.aT = 0; st.last = lock ? 1 : 2; }
      if (st.inA) st.aT += dt; const aT = st.inA ? st.aT : 0;
      // the lock: the long key driven into the floor beside him (..0.2), the three keys off the ring (..0.55), the arm back (..1); flung
      // (aT ..0.15); the chain hauled in hand over hand (atk at 0.5); one last heave (atk 1 again); the key pulled out of the floor after
      const lk = lock ? 1 : 0;
      const stick = lk * (ph === 1 ? seg(w, 0, 0.2) : ph === 2 || ph === 3 ? 1 : st.last === 1 ? c01(1 - st.rT / 0.5) : 0);
      const pull = lk && ph === 1 ? seg(w, 0.15, 0.55) : 0, back = lk && ph === 1 ? seg(w, 0.55, 1) : 0;
      const fling = lk && st.inA ? seg(aT, 0, 0.15) : 0, haul = lk && st.inA && k > 0.3 && k < 0.7 ? 1 : 0, heave = lk && st.inA && aT > 1.5 && k > 0.9 ? seg(aT, 1.62, 1.75) : 0;
      const after = lk && st.inA ? seg(aT, 0.2, 0.6) * (1 - haul) * (1 - heave) : 0;
      // the thrust: the key brought down level at the hip and drawn back (..0.5), held; run out at a lunge (sT ..0.08), turned in the
      // lock (aT 0.45 ..0.55), drawn back (..0.75)
      const ready = th && ph === 1 ? seg(w, 0, 0.5) : 0, lunge = th && st.inA ? seg(aT, 0, 0.08) * (1 - seg(aT, 0.6, 0.78)) : 0, turn = th && st.inA ? seg(aT, 0.45, 0.55) : 0;
      const tRec = st.last === 2 && !st.inA && ph !== 1 ? c01(1 - st.rT / 0.4) : 0;
      const lv = Math.max(ready, th && st.inA ? 1 : 0, tRec);
      // the body: tall and bent a little at the neck, the head thrust forward; the left foot before the right
      const sw = gait(wk, 0.62 * mv, 0.07);
      const bob = Math.cos(wk * 2) * 0.014 * mv, breath = Math.sin(t * 0.9);
      const hy = hy0 - 0.02 + bob - fl * 0.04 + breath * 0.003 - 0.1 * lv * (1 - lunge * 0.4) - 0.05 * lunge - 0.04 * back - 0.08 * haul - 0.05 * heave;
      hips.position.set(0, hy, 0.55 * lunge - 0.05 * heave);
      hips.rotation.set(0, Math.sin(wk) * 0.06 * mv + 0.15 * (1 - lv) * (1 - lock * Math.max(pull, back, fling)) - 0.35 * lv * (1 - lunge * 0.6) + 0.4 * back * (1 - fling) - 0.25 * fling * (1 - after) + 0.1 * haul, 0);
      spine.rotation.set(0.12 + 0.04 * mv + 0.18 * lv + 0.2 * lunge - 0.1 * back + 0.25 * fling * (1 - after) + 0.12 * haul * (1 + Math.sin(aT * 16.8)) * 0.5 - 0.22 * heave - fl * 0.3 + breath * 0.01,
        -0.1 * (1 - lv) * (1 - lock * Math.max(pull, back)) + 0.3 * lv * (1 - lunge * 0.5) + 0.2 * turn * lunge - 0.2 * pull * (1 - back) + 0.45 * back * (1 - fling) - 0.4 * fling * (1 - after), 0.06 * turn);
      head.rotation.set(-0.12 - 0.12 * lv - 0.1 * lunge + 0.08 * back + 0.15 * pull * (1 - back) - 0.1 * haul + fl * 0.25 + Math.sin(t * 0.47) * 0.04 * (1 - mv),
        0.12 * (1 - lv) - 0.25 * lv * (1 - lunge * 0.5) + 0.3 * pull * (1 - back) - 0.4 * back * (1 - fling) + 0.3 * fling * (1 - after) + Math.sin(t * 0.3) * 0.25 * (1 - mv) * (1 - lv) * (1 - lock * stick), 0);
      const stg = 1 - mv;
      step(L[1], P, hy, sw[3] + 0.1 * stg + 0.28 * lv + 0.2 * lunge + 0.12 * back + 0.1 * haul, sw[4], sw[5], 0.04 + 0.04 * lv);
      step(L[0], P, hy, sw[0] - 0.08 * stg - 0.2 * lv - 0.18 * back - 0.15 * haul - 0.1 * heave, sw[1], sw[2], -0.04 - 0.04 * lv);
      toeOut(L[0], -0.22); toeOut(L[1], 0.08);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.8, 0, 0.02); sk.FR.rotation.set(Math.min(0, rt) * 0.8, 0, -0.02);
      sk.BL.rotation.set(Math.max(0, lt) * 0.6 - 0.02, 0, 0.02); sk.BR.rotation.set(Math.max(0, rt) * 0.6 - 0.02, 0, -0.02);
      ring.rotation.set(Math.sin(wk * 2) * 0.08 * mv + 0.03 * Math.sin(t * 1.3), 0, -0.25 + 0.1 * back);
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      // the long key: a staff in the right hand, its bow on the floor; driven bit-first into the floor beside him for the lock; level at
      // the hip for the thrust, both hands on it
      aD.set(-0.02, -1, -0.06).normalize(); aG.set(-0.3, 0.0, 0.2 + 0.06 * Math.sin(wk) * mv).addScaledVector(aD, -LK - 0.02);
      kF.set(0, 0, 1);
      if (lv > 0) {
        bD.set(0.02, 0.02, 1).normalize(); bG.set(-0.16, sy - 0.08, -0.12);
        if (lunge > 0) { bG.z += 0.62 * lunge; bG.y += 0.12 * lunge; bD.set(0.02, 0.08, 1).normalize(); }
        blendK(kG, kD, aG, aD, bG, bD, Math.max(ready, th && st.inA ? 1 : 0, tRec));
        const rr = turn * PI / 2; kF.set(0, 0, 1).lerp(_tk.set(Math.sin(rr), Math.cos(rr), 0), Math.max(ready, th && st.inA ? 1 : 0, tRec));
        if (turn > 0 && turn < 1) { kD.x += 0.25 * Math.sin(turn * PI); kD.normalize(); }
        hold(J, key, kG, kD, kF);
        grip(R, P, 0.0, pole.set(-0.6, -0.8, -0.2)); grip(Lf, P, 0.42, pole.set(0.6, -0.8, 0.1));
      } else {
        if (stick > 0) { plant.set(-0.42, 0, 0.34); bD.set(-0.06, -1, -0.05).normalize(); bG.copy(plant).addScaledVector(bD, -(LK - 0.12)); blendK(kG, kD, aG, aD, bG, bD, stick); kG.y += 0.18 * Math.sin(stick * PI); kF.set(0, 0, 1).lerp(_tk.set(1, 0, 0), stick); }
        else { kG.copy(aG); kD.copy(aD); }
        hold(J, key, kG, kD, kF);
        // the right hand on the staff, off it while it stands in the floor (both hands then for the keys and the chain)
        const onKey = 1 - c01(stick * 2 - 1);
        const Rfree = stick > 0.97;
        if (!Rfree) grip(R, P, 0, pole.set(-0.6, -0.4, -0.6));
        // the left: free at his side; to the ring, back with the keys; flung out; both on the chain, hand over hand; the heave
        hangFree(J, Lf, P, 0.6, tg, 0.12, -Math.sin(wk) * 0.12 * mv);
        hangFree(J, R, P, 0.6, tg2, 0.12, Math.sin(wk) * 0.12 * mv);
        if (lk) {
          const ch = Math.max(haul, heave);
          tg.lerp(aG.set(0.16, T + 0.06, 0.12), pull * (1 - back));
          tg.lerp(aG.set(0.42, T * 0.55, -0.3), back * (1 - fling));
          tg.lerp(aG.set(0.05, T * 0.5, 0.6), fling * (1 - after) * (1 - ch));
          tg.lerp(aG.set(0.08, T * 0.2, 0.45), after * (1 - ch));
          tg2.lerp(aG.set(-0.06, T * 0.25, 0.35), after * (1 - ch));
          if (ch > 0) {
            const c = aT * 2.67 * PI * 2, u1 = 0.5 + 0.5 * Math.sin(c), u2 = 0.5 - 0.5 * Math.sin(c);
            tg.lerp(aG.set(0.06, T * lerp(0.15, 0.35, u1), lerp(0.55, 0.12, u1)), haul * (1 - heave));
            tg2.lerp(aG.set(-0.06, T * lerp(0.15, 0.35, u2), lerp(0.55, 0.12, u2)), haul * (1 - heave));
            tg.lerp(aG.set(0.08, T * 0.4, 0.05), heave); tg2.lerp(aG.set(-0.08, T * 0.38, 0.05), heave);
          }
        }
        reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.6, -0.4, -0.6), null, 0.25);
        if (Rfree) reach(R, P, tg2.x, tg2.y, tg2.z, pole.set(-0.6, -0.4, -0.6), null, -0.25);
        void onKey;
      }
      // the keys: three off the ring from the pull until a while after the lock is done; in the hand from the pull to the fling
      fan.visible = lk && ((ph === 1 && w > 0.42) || (st.inA && aT < 0.06));
      if (lk && ph === 1 && w > 0.42) st.gone = 1; if (st.gone && !st.inA && ph !== 1 && st.rT > 1.2) st.gone = 0;
      for (let i = 0; i < 3; i++) rk[i * 2 + 1 === 7 ? 6 : i * 2 + 1].m.visible = !st.gone;
      for (const q of rk) if (q.m.visible) q.q.rotation.x = -0.06 * (rk.indexOf(q) - 3) + Math.sin(wk * 2 + rk.indexOf(q)) * 0.08 * mv;
    }
    function die(k) {
      // he folds: the knees, then down on his back along the length of him; the key falls across
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.25, 0.9);
      root.rotation.set(-k2 * PI * 0.47, 0, 0); root.position.set(0, k2 * 0.16, -k2 * 0.3);
      const hy = lerp(hy0, hy0 - 0.42, k1) + k2 * 0.32;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.12, -0.25, k1) + k2 * 0.2, 0, 0); head.rotation.set(-0.5 * k1 + 0.4 * k2, 0.4 * k2, 0);
      step(L[0], P, hy, lerp(0, 0.25, k1), 0, 0, 0); step(L[1], P, hy, lerp(0.05, 0.15, k1), 0, 0, 0);
      if (k2 > 0) { for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.6; l.kn.rotation.x *= 1 - k2 * 0.5; } }
      for (const A of arms) { A.sh.rotation.set(-0.5 * k1 - 1.4 * k2, 0, A.s * (0.2 + 0.8 * k2)); A.el.rotation.set(-0.4 * k1 + 0.2 * k2, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      key.visible = k < 0.3; fan.visible = false;
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.32, r: 0.42, fa, core: { r: 0.19, o: V(0, hy0 + 0.25, 0) },
      hits: [{ n: head, r: 0.115, part: 'head', o: V(0, 0.18, 0.02) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0.0) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [wool, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); key.visible = true;
        pose(a, dt, phase(st, a, dt, 0.82, nearPlayer(root, 3.4)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- the keys he throws (fieldfoes_a.js show('ky')): the ring's own keys made
  // large, stood in the floor, a chain of links from each to the next (slack on the floor, then taut), and the one he hauls on
  const KFX = { L: 0.62, pitch: 0.085 };
  const fxKeyGeo = () => gk('d_fxkey', () => paint(ringKeyGeo(KFX.L), keyCol(KFX.L), 20));
  const fxLinkGeo = () => gk('d_fxlink', () => paint(xf(new THREE.TorusGeometry(0.036, 0.011, 3, 6), [0, 0, 0], [0, 0, 0], [1, 1.45, 1]), metal(KIRON, [0.45, 0.42, 0.38], () => 0.3, 26), 30));
  let FXMAT = null;
  const fxMat = () => FXMAT || (FXMAT = coat(new THREE.MeshStandardMaterial({ roughness: 0.5 }), 'castIron', { metalness: 0.75, roughness: 0.5 }));
  const _ka = V(), _kb = V(), _kd = V(), _kp = V(), TOP = [V(), V(), V()], _kq = new THREE.Quaternion(), _kq2 = new THREE.Quaternion(), _kq3 = new THREE.Quaternion(), _km = new THREE.Matrix4(), _kup = V(0, 1, 0), _kone = V(1, 1, 1);
  // links along a slack run from a to b (sagging by s, kept off the floor at fy) from link n on: the next free link
  function fxRun(im, a, b, s, fy, n) {
    const N = 10, max = im.userData.max; let carry = 0; _ka.copy(a);
    for (let j = 1; j <= N; j++) {
      const u = j / N; _kb.copy(a).lerp(b, u); _kb.y = Math.max(fy + 0.03, _kb.y - Math.sin(u * PI) * s);
      _kd.subVectors(_kb, _ka); const l = _kd.length();
      if (l > 1e-4) {
        _kd.divideScalar(l); _kq.setFromUnitVectors(_kup, _kd); let x = carry;
        for (; x < l && n < max; x += KFX.pitch) { _kp.copy(_ka).addScaledVector(_kd, x); _kq2.setFromAxisAngle(_kup, n & 1 ? PI / 2 : 0); _kq3.copy(_kq).multiply(_kq2); _km.compose(_kp, _kq3, _kone); im.setMatrixAt(n++, _km); }
        carry = x - l;
      }
      _ka.copy(_kb);
    }
    return n;
  }
  const FA = G.FieldFoesA;
  if (FA && FA.BUILD && FA.TICK) {
    const BD = FA.BUILD, TK = FA.TICK, b0 = BD.ky, t0 = TK.ky;
    const ok = () => G.GFX && G.GFX.S && G.GFX.Geo;
    BD.ky = function () {
      if (!ok()) return b0();
      try {
        const g = new THREE.Group(), K3 = (g.userData.keys = []);
        for (let i = 0; i < 3; i++) { const q = new THREE.Group(), m = new THREE.Mesh(fxKeyGeo(), fxMat()); m.castShadow = true; m.position.y = KFX.L - 0.1; q.add(m); g.add(q); K3.push(q); }
        const im = new THREE.InstancedMesh(fxLinkGeo(), fxMat(), 400); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.userData.max = 400; g.add(im); g.userData.chain = im; g.userData.mine = true;
        return g;
      } catch (e) { return b0(); }
    };
    // (as fieldfoes_a.js's: thrown turning over - one after another -, stuck (tf), slack then snapped taut (tw), held (th), all hauled in (tc))
    TK.ky = function (o) {
      if (!o.g.userData.mine) return t0(o);
      const K3 = o.g.userData.keys, im = o.g.userData.chain, t1 = o.tf + o.tw, t2 = t1 + o.th, top = TOP, fy = o.c.y;
      for (let i = 0; i < 3; i++) {
        const q = K3[i], p = o.p[i], s0 = i * 0.07;
        if (o.t < o.tf) { const u = c01((o.t - s0) / (o.tf - s0)); q.visible = o.t >= s0; q.position.copy(o.a).lerp(p, u); q.position.y += 1.4 * 4 * u * (1 - u); q.rotation.set((1 - u) * 9.4, i * 2.1, (1 - u) * 3); }
        else if (o.t < t2) { q.visible = true; q.position.copy(p).setY(p.y - 0.1); q.rotation.set(0, i * 2.1, o.t < o.tf + 0.2 ? Math.sin(o.t * 70) * 0.1 : 0.04 * (i - 1)); }
        else { const u = Math.min(1, (o.t - t2) / o.tc); q.position.copy(p).lerp(o.c, u * u * 0.9).setY(p.y - 0.1 + 0.15 * u); q.rotation.set(0.5 * u, i * 2.1, 0); }
        top[i].copy(q.position).setY(q.position.y + (o.t < o.tf ? 0.3 : 0.42));
      }
      let n = 0;
      if (o.t >= o.tf) {
        const sl = o.t < t1 ? 0.5 : 0.02;
        for (let i = 0; i < 3; i++) n = fxRun(im, top[i], top[(i + 1) % 3], sl, fy, n);
        // (and from the key on his side back to his hands: slack until it is snapped taut, then shortening as he hauls)
        if (o.t >= t1) { const u = c01((o.t - t1) / (o.th + o.tc)); _ka.copy(o.a); _ka.y -= 0.35; n = fxRun(im, _ka, top[0], 0.05 * (1 - u), fy, n); }
      }
      im.count = n; im.instanceMatrix.needsUpdate = true;
      if (!o.hit && o.t >= o.tf) { o.hit = true; for (const p of o.p) { G.fx.sparks(p.clone().setY(p.y + 0.1), V(0, 1, 0), 5, 0xffd090, 3); G.fx.dust(p, V(0, 1, 0), 0x6a6050, 4); if (G.sfx.impact) G.sfx.impact(p, 'metal'); } }
      if (!o.taut && o.t >= t1) { o.taut = true; if (G.sfx.chain) G.sfx.chain(0.7, 0.9); for (let i = 0; i < 3; i++) G.fx.sparks(top[i].clone().lerp(top[(i + 1) % 3], 0.5), V(0, 1, 0), 4, 0xffd090, 3); }
      if (!o.shut && o.t >= t2 + o.tc) { o.shut = true; G.fx.dust(o.c, V(0, 1, 0), 0x7a6e60, 12); G.fx.sparks(o.c.clone().setY(o.c.y + 0.4), V(0, 1, 0), 12, 0xffd090, 5); if (G.sfx.impact) G.sfx.impact(o.c, 'metal'); const P = G.player; if (P && P.addShake && P.pos) P.addShake(Math.max(0, 0.3 - P.pos.distanceTo(o.c) * 0.05)); }
      return o.t < t2 + o.tc + 0.35;
    };
  }

  // ---------------------------------------------------------------- 火夫
  X.PLANCOL.stoker = { skin: '#5e5248', sec: '#2a221c', rough: 0.8, blood: 0x3a1a10, tex: 'skin' };
  const PS = { hipY: 0.9, hipX: 0.085, L1: 0.43, L2: 0.42, ank: 0.07, spY: 0.1, T: 0.47, shX: 0.168, A1: 0.33, A2: 0.29, g: 0.84, gn: 0.82, hs: 1.12, hd: 0.97, gripY: 0.1, nz: 0.04 };
  const SSKIN = [0.42, 0.36, 0.31], BURN = [0.36, 0.17, 0.12], APRONS = [0.22, 0.14, 0.09], TROUS = [0.18, 0.16, 0.14];
  const LADLE = 1.42, SHOVEL = 1.15;
  const stokerGeo = () => gk('d_stoker', () => {
    const P = PS, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the skin: grey with soot, scarred by burns (smooth, shiny, red-brown patches) on the breast, the arms, the back
    const burnt = (seed, amt) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 26 + seed, y * 26, z * 26), b = c01((vn(x * 6 + seed, y * 6, z * 6 + seed) - 0.62) * 6) * (amt ?? 1), s = c01((vn(x * 9, y * 9 + seed, z * 9) - 0.45) * 2);
      const k = 0.85 + 0.25 * n;
      o[0] = lerp(lerp(SSKIN[0] * k, BURN[0], b), 0.08, s * 0.55); o[1] = lerp(lerp(SSKIN[1] * k, BURN[1], b), 0.07, s * 0.55); o[2] = lerp(lerp(SSKIN[2] * k, BURN[2], b), 0.06, s * 0.55);
    };
    // the bare trunk: lean and corded, the ribs under the skin, the shoulders round with work
    Gm.trunk = sculpt((x, y, z) => {
      let d = trunk(x, y, z);
      d += 0.0025 * Math.sin((y - T * 0.3) * 60) * c01(1 - Math.abs(y - T * 0.55) / (T * 0.25)) * c01(Math.abs(x) * 9 - 0.25);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.06, T * 0.7, 0.06, 0.065, 0.05, 0.03), 0.03);
      d = S.smin(d, S.ell(Math.abs(x), y, z, P.shX * 0.6, T * 0.85, -0.02, 0.09, 0.05, 0.06), 0.04);
      return d;
    }, [-0.27, -0.12, -0.17], [0.27, T + 0.08, 0.18], 0.0135, burnt(1), 9);
    // the apron: a bib on a strap about the neck, to below the knee, scorched and holed at its hem; its ties about the waist
    Gm.bib = sculpt((x, y, z) => {
      let d = S.smax(trunk(x, y, z) - 0.012, S.box(x, y, z, 0, T * 0.4, 0.2, 0.135 - (y - T * 0.4) * 0.12, T * 0.42, 0.2, 0.02), 0.008);
      d = S.smax(d, -z + 0.02, 0.01);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.014, Math.abs(Math.abs(x) - 0.085 + (y - T) * 0.3) - 0.012, 0.004), 0.004);
      d = S.smax(d, y - T - 0.05, 0.004);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.014, Math.abs(y - 0.04) - 0.012, 0.003), 0.004);
      return d;
    }, [-0.26, -0.04, -0.2], [0.26, T + 0.08, 0.2], 0.0142, (x, y, z, nx, ny, nz, o) => { hue(APRONS, 0.3, 12, 2)(x, y, z, nx, ny, nz, o); const k = 1 - 0.5 * c01((vn(x * 12, y * 12, 2) - 0.55) * 3); o[0] *= k; o[1] *= k; o[2] *= k; }, 7);
    Gm.apron = paint(sheet((u, v, o) => { const a = lerp(0.95, -0.95, u), r = 0.17 + 0.03 * v + 0.006 * Math.sin(u * 13), hem = 0.03 * vn(u * 9, 1, 2); o[0] = Math.sin(a) * r * 1.08; o[1] = lerp(0.06, -0.56 + hem, v); o[2] = Math.cos(a) * r * 0.84 + 0.035 * v; }, 9, 7, 0.012), (x, y, z, nx, ny, nz, o) => { hue(APRONS, 0.3, 12, 3)(x, y, z, nx, ny, nz, o); const k = 1 - 0.65 * c01((-y - 0.4) * 8) * vn(x * 25, y * 25, 3) - 0.3 * c01((vn(x * 12, y * 12, 4) - 0.55) * 3); o[0] *= k; o[1] *= k; o[2] *= k; }, 7);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.018, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0171, hue(TROUS, 0.22, 14, 5), 6);
    // the arms bare, sinewed, burnt; gauntlets of thick hide to the middle of the forearm
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.upper = sculpt((x, y, z) => ua(x, y, z) - 0.004 + 0.0015 * Math.sin(y * 80), [-0.1, -P.A1 - 0.06, -0.1], [0.1, 0.09, 0.1], 0.0108, burnt(6), 9);
    Gm.fore = sculpt((x, y, z) => { const f = fa(x, y, z); let d = f - 0.002; return S.smin(d, S.smax(f - 0.026 - 0.003 * Math.sin(y * 60), y + P.A2 * 0.45, 0.006), 0.006); }, [-0.09, -P.A2 - 0.04, -0.09], [0.09, 0.07, 0.09], 0.0108, (x, y, z, nx, ny, nz, o) => (y < -P.A2 * 0.45 + 0.004 ? hue([0.2, 0.15, 0.1], 0.3, 20, 7) : burnt(7))(x, y, z, nx, ny, nz, o), 9);
    Gm.handR = sculpt((x, y, z) => handFn(P, HAND.grip, [0.9, 0.6])(x, y, z) - 0.008, [-0.07, -0.22, -0.08], [0.1, 0.04, 0.09], 0.0074, hue([0.2, 0.15, 0.1], 0.3, 30, 8), 12);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.016 - 0.003 * Math.sin(y * 34 + x * 20), [-0.12, -P.L1 - 0.08, -0.12], [0.12, 0.07, 0.12], 0.0171, hue(TROUS, 0.22, 14, 9), 6);
    // the trousers rolled to the knee, the shins bound in rags, clogs of wood shod with iron
    Gm.shin = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.012 + 0.003 * Math.sin(y * 70 + x * 15); d = S.smin(d, S.cap(x, y, z, 0, -0.03, 0.004, 0, -0.06, 0.004, 0.064), 0.02); return d; }, [-0.1, -P.L2 - 0.03, -0.1], [0.1, 0.1, 0.1], 0.0146, (x, y, z, nx, ny, nz, o) => hue(y > -0.09 ? TROUS : [0.3, 0.27, 0.22], 0.25, 20, 10)(x, y, z, nx, ny, nz, o), 7);
    Gm.foot = sculpt((x, y, z) => { let d = footFn(P, false)(x, y, z) - 0.018; d = S.smin(d, S.box(x, y, z, 0, -P.ank + 0.02, 0.05, 0.05, 0.02, 0.13, 0.015), 0.01); return d; }, [-0.08, -P.ank - 0.02, -0.11], [0.08, 0.06, 0.25], 0.0115, (x, y, z, nx, ny, nz, o) => hue(y < -P.ank + 0.04 ? [0.24, 0.17, 0.11] : [0.3, 0.27, 0.22], 0.25, 20, 11)(x, y, z, nx, ny, nz, o), 8);
    // the head: the face scarred down one side, no brows; a leather hood with a cape over the neck and shoulders, its face open
    const hd = headFn(P, { gaunt: 0.6, gape: 0.15 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.15], 0.0085, (x, y, z, nx, ny, nz, o) => {
      burnt(12, x > 0 ? 1.4 : 0.4)(x, y, z, nx, ny, nz, o);
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.4; o[1] *= 0.36; o[2] *= 0.34; }
    }, 12);
    const k = P.hd;
    Gm.hood = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.2 * k, -0.02 * k, 0.092 * k, 0.11 * k, 0.11 * k);
      d = S.smin(d, S.cone(x, y, z, 0, 0.12, -0.03, 0, -0.03, -0.02, 0.1, 0.19), 0.04);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.15 * k, 0.1 * k, 0.068 * k, 0.1 * k, 0.09 * k), 0.012);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.18 * k, -0.016 * k, 0.078 * k, 0.1 * k, 0.098 * k), 0.006);
      d = S.smax(d, -(y + 0.06), 0.01);
      return d + 0.003 * Math.sin(Math.atan2(x, z) * 8 + y * 30);
    }, [-0.22, -0.08, -0.17], [0.22, 0.33, 0.16], 0.0128, (x, y, z, nx, ny, nz, o) => { hue([0.19, 0.13, 0.09], 0.3, 14, 13)(x, y, z, nx, ny, nz, o); const kk = 1 - 0.4 * c01((vn(x * 10, y * 10, 5) - 0.55) * 3); o[0] *= kk; o[1] *= kk; o[2] *= kk; }, 8);
    // the ladle: a wooden grip at the origin, an iron rod down -y to a deep cast bowl (its mouth to +z), its lip pinched to a pour
    Gm.ladle = sculptM((x, y, z) => {
      let d = S.cap(x, y, z, 0, 0.02, 0, 0, -LADLE + 0.1, 0.0, 0.013);
      d = S.smin(d, S.cap(x, y, z, 0, -LADLE + 0.12, 0, 0, -LADLE - 0.0, 0.04, 0.016), 0.01);
      const bx = 0, by = -LADLE - 0.06, bz = 0.06;
      let bowl = S.sph(x, y, z, bx, by, bz, 0.11);
      bowl = S.smax(bowl, -S.sph(x, y, z, bx, by, bz, 0.095), 0.004);
      bowl = S.smax(bowl, z - bz, 0.004);
      bowl = S.smin(bowl, S.tor(x, y, z, bx, by, bz, 0, 0, 1, 0.103, 0.009), 0.004);
      return S.smin(d, bowl, 0.012);
    }, [-0.13, -LADLE - 0.19, -0.07], [0.13, 0.04, 0.2], 0.0101, metal([0.13, 0.115, 0.1], [0.5, 0.4, 0.32], () => 0, 14), 14, [0.55, 0.42, 0.32], 6);
    Gm.ladleGrip = paint(xf(new THREE.CylinderGeometry(0.022, 0.025, 0.34, 7), [0, -0.12, 0]), hue([0.22, 0.15, 0.09], 0.3, 20, 15), 8);
    Gm.lava = paint(xf(new THREE.SphereGeometry(0.088, 10, 6), [0, -LADLE - 0.06, 0.04], null, [1, 1, 0.3]), (x, y, z, nx, ny, nz, o) => { const n = vn(x * 60, y * 60, z * 60); o[0] = 1; o[1] = 0.45 + 0.4 * n; o[2] = 0.12 + 0.1 * n; });
    // the shovel: an ash haft with a T at the grip, a broad flat blade of iron (its face to +z), its edge worn bright
    Gm.shovel = paint(cmerge([xf(new THREE.CylinderGeometry(0.018, 0.02, SHOVEL, 7), [0, -SHOVEL / 2, 0]), xf(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 6), [0, 0.02, 0], [0, 0, PI / 2])]), hue([0.36, 0.27, 0.18], 0.3, 10, 16), 6);
    Gm.blade = sculptM((x, y, z) => {
      const y0 = -SHOVEL - 0.02;
      let d = S.box(x, y, z, 0, y0 - 0.17, 0.02, 0.15, 0.17, 0.004, 0.002);
      for (const s2 of [-1, 1]) d = S.smin(d, S.box(x, y, z, s2 * 0.148, y0 - 0.15, 0.036, 0.004, 0.15, 0.018, 0.002), 0.006);
      d = S.smin(d, S.cone(x, y, z, 0, y0 + 0.05, 0, 0, y0 - 0.05, 0.016, 0.022, 0.032), 0.01);
      return d;
    }, [-0.17, -SHOVEL - 0.24, -0.04], [0.17, -SHOVEL + 0.07, 0.07], 0.0101, (x, y, z, nx, ny, nz, o) => metal([0.13, 0.12, 0.11], [0.55, 0.5, 0.46], () => c01((-SHOVEL - 0.31 - y) * 30), 17)(x, y, z, nx, ny, nz, o), 12, [0.5, 0.45, 0.4], 5);
    return named(Gm);
  });

  B.stoker = function (root, M) {
    const P = PS, Gm = stokerGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.68 }), hide = mkMat(M, { roughness: 0.78 }, 'leather'), cloth = mkMat(M, { roughness: 1 }, 'wool');
    const iron = mkMat(M, { roughness: 0.55, metalness: 0.7 }, 'castIron'), wood = mkMat(M, { roughness: 0.85 }, 'walnut'), lavaM = glowM(M, 0xff7a28, 2.6);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.trunk, skin); put(spine, Gm.bib, hide); put(hips, Gm.seat, cloth);
    const ap = joint(hips, 0, 0, 0); put(ap, Gm.apron, hide);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.upper : flipU(Gm.upper, 'd_sup'), skin); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'd_sfo'), skin); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, hide); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.shin, cloth); put(l.an, Gm.foot, wood); }
    put(head, Gm.head, skin); put(head, Gm.hood, hide);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.006, 0, 0, 0, 0.0075); }
    // the two tools: each either in the hands or across the back (the one not in use), the lava in the ladle's bowl
    const mk = (a, b, extra) => { const g = joint(spine, 0, 0, 0); put(g, a, iron); put(g, b, wood); return g; };
    const ladle = mk(Gm.ladle, Gm.ladleGrip), lava = put(ladle, Gm.lava, lavaM), shovel = mk(Gm.blade, Gm.shovel);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, sh: 0, fill: 1 };
    const fa = { vy: 0, blood: 0x3a1a10 };
    const pole = V(), tG = V(), tD = V(), tF = V(), aG = V(), aD = V(), bG = V(), bD = V(), _s = V(), wpos = V();
    const TB = G.FieldFoesB;
    function onBack(g) { g.position.set(-0.08, T * 0.05, -0.17); g.quaternion.setFromEuler(_eu.set(0.1, 0, 2.75)); }
    const _eu = new THREE.Euler();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const ld = st.far, ci = 1 - ld;
      if (ph === 2) st.last = ld ? 1 : 2;
      // near the lava trench a deep scoop of it; else the bowl only dipped to the floor and turned
      root.updateWorldMatrix(true, false); wpos.setFromMatrixPosition(root.matrixWorld);
      const deep = TB && TB.trenchDist && G.world && G.world.trench ? (TB.trenchDist(wpos) < 10 ? 1 : 0) : 0;
      // the ladle: down to the floor (..0.45, a scoop through it when it is lava), up and back over the right shoulder (..0.85); swung over
      // and out (sT ..0.16), the bowl empty; it watches it land
      const dip = ld && ph === 1 ? seg(w, 0, 0.3) * (1 - seg(w, 0.42, 0.62)) : 0, scoop = ld && ph === 1 ? seg(w, 0.2, 0.42) : 0, rise = ld && ph === 1 ? seg(w, 0.45, 0.88) : 0;
      const swing = ld && ph === 2 ? seg(st.sT, 0, 0.16) : 0, lRec = st.last === 1 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.5) : 0;
      if (ld && ph === 1 && w > 0.3) st.fill = Math.max(st.fill, c01((w - 0.3) / 0.12));
      if (ld && ph === 2 && st.sT > 0.06) st.fill = 0;
      // the shovel: taken from the back (..0.3), its blade put to the floor behind and to the right (..1); dragged across and flung up
      // (sT ..0.14), held up; kept in the hands a while after
      if (ci && ph === 1 && w > 0.18) st.sh = 1;
      if (st.sh && ph === 0 && st.rT > 1.6) st.sh = 0;
      const swap = ci && ph === 1 ? Math.sin(c01(w / 0.3) * PI) : 0, set = ci && ph === 1 ? seg(w, 0.3, 0.9) : 0, sweep = ci && ph === 2 ? seg(st.sT, 0, 0.14) : 0;
      const cRec = st.last === 2 && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.45) : 0;
      const busy = Math.max(dip, rise, swing, set, sweep);
      // the body: hunched, round-shouldered, the head low and forward
      const sw = gait(wk, 0.55 * mv * (1 - busy), 0.08);
      const bob = Math.cos(wk * 2) * 0.016 * mv, breath = Math.sin(t * 1.4);
      const low = dip * (deep ? 1 : 0.6), drag = set * (1 - sweep * 0.6);
      const hy = hy0 - 0.03 + bob - fl * 0.04 + breath * 0.005 - 0.2 * low - 0.04 * rise * (1 - swing) - 0.13 * drag - 0.04 * sweep;
      hips.position.set(0, hy, 0.05 * swing * (1 - lRec) - 0.02 * low);
      hips.rotation.set(0, Math.sin(wk) * 0.07 * mv + 0.1 - 0.4 * rise * (1 - swing) + 0.35 * swing * (1 - lRec * 0.5) - 0.2 * low - 0.4 * drag + 0.5 * sweep * (1 - cRec * 0.5), 0);
      spine.rotation.set(0.38 + 0.05 * mv + 0.5 * low - 0.3 * rise * (1 - swing) + 0.35 * swing + 0.35 * drag + 0.1 * sweep - fl * 0.3 + breath * 0.015,
        -Math.sin(wk) * 0.06 * mv - 0.08 - 0.35 * rise * (1 - swing) + 0.3 * swing - 0.3 * drag + 0.35 * sweep, 0.1 * rise * (1 - swing));
      head.rotation.set(-0.35 - 0.05 * mv - 0.3 * low + 0.25 * rise * (1 - swing) - 0.3 * swing - 0.2 * drag + fl * 0.3 + Math.sin(t * 0.7) * 0.05 * (1 - mv), 0.08 + 0.3 * rise * (1 - swing) - 0.25 * swing + 0.3 * drag - 0.3 * sweep + Math.sin(t * 0.37) * 0.25 * (1 - mv) * (1 - busy), 0);
      const wide = Math.max(low, rise, swing, drag, sweep), stg = 1 - mv;
      step(L[1], P, hy, sw[3] + 0.1 * stg + 0.2 * wide + 0.1 * swing, sw[4], sw[5], 0.04 + 0.04 * wide);
      step(L[0], P, hy, sw[0] - 0.06 * stg - 0.18 * wide - 0.05 * swing, sw[1], sw[2], -0.04 - 0.05 * wide);
      toeOut(L[0], -0.2); toeOut(L[1], 0.15);
      ap.rotation.set(Math.min(L[0].hip.rotation.x, L[1].hip.rotation.x) * 0.8, 0, 0);
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      const shov = st.sh === 1;
      // the tool in the hands: the right hand at its grip, the left down the haft
      if (!shov) {
        onBack(shovel);
        // carried: the bowl before him low, the rod slanting down; to the floor; over the shoulder; out over his head and down
        aD.set(0.12, -0.42, 1).normalize(); aG.set(-0.24, sy - 0.22 + 0.02 * Math.sin(wk) * mv, -0.05);
        bD.set(0.2, -0.95, 0.5).normalize(); bG.set(-0.18, sy - 0.1, 0.0);
        if (deep) { bD.set(0.25, -0.9, 0.45).normalize(); bG.set(-0.14, sy - 0.04, 0.05); }
        blendK(tG, tD, aG, aD, bG, bD, dip);
        if (scoop > 0 && dip > 0) { tD.z += 0.3 * Math.sin(scoop * PI) * (deep ? 1 : 0.5); tD.normalize(); }
        bD.set(-0.15, 0.55, -1).normalize(); bG.set(-0.18, sy + T + 0.1, 0.2);
        tG.lerp(bG, rise * (1 - swing)); tD.lerp(bD, rise * (1 - swing)).normalize();
        bD.set(0.0, -0.55, 1).normalize(); bG.set(-0.12, sy + T * 0.55, 0.32);
        const ks = Math.max(swing, lRec * 0.8); tG.lerp(bG, ks); tD.lerp(bD, ks).normalize();
        tF.set(0, 1, 0.3 * swing);
        hold(J, ladle, tG, tD, tF);
        grip(R, P, 0.0, pole.set(-0.6, -0.5, -0.5)); grip(Lf, P, 0.5, pole.set(0.7, -0.5, -0.2));
        lava.visible = st.fill > 0.02; lava.scale.setScalar(Math.max(0.05, st.fill));
      } else {
        onBack(ladle); lava.visible = st.fill > 0.02;
        // the shovel: its blade to the floor behind and right; dragged across before him and up to the left
        aD.set(0.05, -0.6, 1).normalize(); aG.set(-0.2, sy - 0.15, -0.02);
        bD.set(-0.35, -0.6, 0.35).normalize(); bG.set(-0.34, sy - 0.1, -0.12);
        blendK(tG, tD, aG, aD, bG, bD, set);
        bD.set(0.6, -0.35, 1).normalize(); bG.set(-0.05, sy + 0.05, 0.25);
        const ks = Math.max(sweep, cRec * 0.7); tG.lerp(bG, ks); tD.lerp(bD, ks).normalize();
        if (swap > 0) { _s.set(-0.1, sy + T + 0.05, -0.1); tG.lerp(_s, swap * 0.8); }
        tF.set(0, 1, 0.2);
        hold(J, shovel, tG, tD, tF);
        grip(R, P, 0.0, pole.set(-0.6, -0.5, -0.5)); grip(Lf, P, 0.55, pole.set(0.7, -0.5, -0.2));
      }
      lavaM.emissiveIntensity = 2.6 * (0.85 + 0.15 * Math.sin(t * 6.3) * Math.sin(t * 2.1));
    }
    function die(k) {
      // forward onto his knees and over onto his face, the tools fall from his hands
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * PI * 0.47, 0, -0.15 * k2); root.position.set(0, k2 * 0.2, k2 * 0.3);
      const hy = lerp(hy0, hy0 - 0.45, k1) + 0.42 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.38, 0.6, k1) * (1 - k2), 0, 0); head.rotation.set(0.2 * k1 * (1 - k2) - 0.3 * k2, 0.7 * k2, 0);
      step(L[0], P, hy, -0.15 * k1, 0, 0.4 * k1, 0); step(L[1], P, hy, -0.05 * k1, 0, 0.4 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.85; l.kn.rotation.x *= 1 - k2 * 0.8; }
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.2 * k2, 0, A.s * (0.15 + 0.3 * k2)); A.el.rotation.set(-0.4 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      ladle.visible = shovel.visible = k < 0.3; lavaM.emissiveIntensity = 2.6 * (1 - k);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.3, r: 0.42, fa, core: { r: 0.19, o: V(0, hy0 + 0.24, 0) },
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.18, 0.02) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0.02) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [hide, cloth],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); ladle.visible = shovel.visible = true;
        pose(a, dt, phase(st, a, dt, 0.75, nearPlayer(root, 5)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- who wears which (their plan stays: the skills, and the rest keyed on it)
  const LOOK = { ff_miner: 'minerd', ff_knight: 'cknight', ff_turnkey: 'turnkey', ff_stoker: 'stoker' };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
})();
