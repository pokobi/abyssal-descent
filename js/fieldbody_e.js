'use strict';
// Bodies of their own for four of fieldfoes.js's foes (they wore the golem's, the bat's, the shaman's and the old knight's):
//   廃都の番兵 a temple guard's statue of weathered sandstone, half again a man's height: a crested helm closed over the face, a
//             carved cuirass, a skirt of strips; a great bronze shield on the left arm whose face is a polished hollow (a burning
//             mirror: the ray is the low sun caught in it), a bronze-headed spear in the right
//   ハゲワシ   a griffon vulture: broad wings fingered at the tips, a short square tail, a bald grey-pink neck out of a pale ruff,
//             a heavy hooked bill
//   墓守       a tall stooped sexton in a hooded black cassock to the floor: a handbell in the right hand, an iron candle-staff with a
//             thick tallow candle in the left
//   亡霊の槍兵 a dead foot soldier of an old war: a combed morion, a dented breastplate over a rotted quilted coat, a half-pike
// The human frame (and the ways of sculpting it, standing on it, reaching with it) is fieldbody_c.js's (X.HB). What they do is
// fieldfoes.js's: the poses read only what every screen has of a foe (atk, wind, how it moves), so a guest's copy moves as the
// host's does.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB;
  if (!H) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, hue, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, HAND, handFn, headFn, EYE, eyeGeo, flipU, reach, step, gait, toSpine, hangAt, dirToSpine, phase, nearPlayer, settle } = H;
  const SS = () => G.GFX.S, PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));

  // ---------------------------------------------------------------- colours and making
  // worked metal: dark in the body of it, bright where an edge has been worn (e(x, y, z): 0..1 how near an edge), rust in the pits
  const metal = (c, hi, e, seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 30 + seed, y * 30, z * 30), k = 0.78 + 0.4 * n, w = c01(e(x, y, z)), r = c01((vn(x * 14 + seed, y * 14, z * 14) - 0.6) * 3) * (1 - w);
    o[0] = lerp(lerp(c[0] * k, hi[0], w), 0.3, r * 0.6); o[1] = lerp(lerp(c[1] * k, hi[1], w), 0.17, r * 0.6); o[2] = lerp(lerp(c[2] * k, hi[2], w), 0.1, r * 0.6);
  };
  // a sculpted piece whose outward edges and ridges are lit toward hi (how much the surface falls away about a corner), hollows left dark
  function sculptM(fn, b0, b1, cell, col, uvk, hi, amt) {
    const g = sculpt(fn, b0, b1, cell, col, uvk), ps = g.attributes.position, c = g.attributes.color.array, r = 0.012, q = hi.map((v) => Math.pow(v, 2.2));
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
      const m = (fn(x + r, y, z) + fn(x - r, y, z) + fn(x, y + r, z) + fn(x, y - r, z) + fn(x, y, z + r) + fn(x, y, z - r)) / 6 - fn(x, y, z), k = c01((m / r - 0.04) * (amt || 6));
      c[i * 3] = lerp(c[i * 3], q[0], k); c[i * 3 + 1] = lerp(c[i * 3 + 1], q[1], k); c[i * 3 + 2] = lerp(c[i * 3 + 2], q[2], k);
    }
    return g;
  }
  const flat0 = (c) => (x, y, z, nx, ny, nz, o) => { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; };
  // (fieldbody_c.js's sheet: the faces seen are the inner ones, their normals turned in - lit from behind, the sky's colour. Turned out)
  const sheetF = (at, nu, nv, t, wrap) => { const g = sheet(at, nu, nv, t, wrap), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; };
  const named = (Gm) => { for (const k in Gm) { const g = Gm[k]; if (g && g.isBufferGeometry) g.name = k; else if (Array.isArray(g)) g.forEach((q, i) => { q.name = k + i; }); } return Gm; };
  const glowM = (M, col, k) => { const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: col, emissiveIntensity: k, vertexColors: true, roughness: 0.4 }); M.all.push(m); return m; };

  // ---------------------------------------------------------------- holding a thing
  // A tool's group hangs from the spine with its grip (the origin) at g and its haft (-y) along d, its face (+z) toward f (made square
  // to d): all three in the root's space. The hands then reach for points along the haft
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
  // a hand hanging free: out from the hip, a little before it, swung as it walks
  function hangFree(J, A, P, len, out, fwd, sw) { hangAt(J, A, len, out); out.x += A.s * -0.045; out.z += fwd + sw; return out; }
  const toeOut = (Lg, a) => { Lg.an.rotation.y = a; };

  // ================================================================ 廃都の番兵
  // Sandstone in beds (the bands of it weathered out at different depths), sand lying in the hollows and on what faces up, lichen
  // on the tops, chips knocked off the edges. The whole of him is made at a man's measure and stood up half again as big (SNK)
  X.PLANCOL.sentinel = { skin: '#a89070', sec: '#5a6a48', rough: 0.95, blood: 0x9a8a6a, tex: 'rock' };
  const PSN = { hipY: 0.92, hipX: 0.105, L1: 0.44, L2: 0.43, ank: 0.08, spY: 0.11, T: 0.52, shX: 0.215, A1: 0.32, A2: 0.28, g: 1.36, gn: 1.4, hs: 1.12, hd: 1.0, gripY: 0.105 };
  const SNK = 1.7, SPEAR = 2.0;
  const SAND = [0.76, 0.63, 0.47], SAND2 = [0.6, 0.48, 0.35], LICH = [0.4, 0.42, 0.34], DUST = [0.86, 0.77, 0.6];
  const BRZ = [0.34, 0.22, 0.1], BRZHI = [0.88, 0.68, 0.4], PAT = [0.2, 0.34, 0.28];
  const stone = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 8 + seed, y * 8, z * 8 + seed * 0.7), b = 0.5 + 0.5 * Math.sin(y * 34 + n * 6 + seed), k = 0.82 + 0.32 * n;
    const li = ny > 0.2 ? c01((fbm(x * 5 + 3, y * 5, z * 5 + seed) - 0.55) * 6) * c01(ny * 1.6) : 0, du = c01((ny - 0.55) * 3) * (1 - li);
    const pit = c01((vn(x * 60 + seed, y * 60, z * 60) - 0.76) * 5);
    for (let i = 0; i < 3; i++) { let v = lerp(SAND[i], SAND2[i], b * 0.6) * k; v = lerp(v, DUST[i], du * 0.45); v = lerp(v, LICH[i], li * 0.8); o[i] = v * (1 - 0.4 * pit); }
  };
  // bronze: polished bright where pol() says, green-blue patina gathered where it is not, dark between
  const bronze = (seed, pol) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 14 + seed, y * 14, z * 14), p = c01(pol(x, y, z, nx, ny, nz)), pat = (1 - p) * c01((n - 0.38) * 2.6), k = 0.75 + 0.45 * n;
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(BRZ[i] * k, BRZHI[i], p * 0.85), PAT[i], pat * 0.85);
  };
  // chips knocked off his edges (in each part's own space): [x, y, z, r]
  const chips = (S, d, x, y, z, list) => { for (const c of list) d = S.smax(d, -S.sph(x, y, z, c[0], c[1], c[2], c[3]), 0.012); return d; };
  const SHR = 0.46, dish = (r) => 0.05 + 0.32 * r * r;
  const sentGeo = () => gk('e_sentinel', () => {
    const P = PSN, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the cuirass: a muscled breastplate - the chest, the ridges of the belly, the line down the middle, a flared lower edge
    Gm.cuirass = sculpt((x, y, z) => {
      const ax = Math.abs(x);
      let d = trunk(x, y, z) - 0.034;
      d = S.smin(d, S.ell(ax, y, z, 0.085, T * 0.7, 0.105, 0.088, 0.062, 0.05), 0.045);
      for (let i = 0; i < 3; i++) d = S.smin(d, S.ell(ax, y, z, 0.042, T * (0.44 - i * 0.13), 0.112 - i * 0.004, 0.036, 0.032, 0.024), 0.022);
      d += 0.005 * c01(1 - ax * 70) * c01(z * 10) * c01((y - 0.04) * 8);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.052, Math.abs(y - 0.01) - 0.022, 0.006), 0.008);
      d = S.smax(d, -0.03 - y, 0.004);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.8, 0.0, 0, T + 0.12, 0.005, 0.07, 0.066), 0.006);
      return chips(S, d, x, y, z, [[0.17, 0.0, 0.1, 0.03], [-0.12, T * 0.85, 0.12, 0.022], [-0.2, 0.02, -0.06, 0.028]]);
    }, [-0.42, -0.08, -0.3], [0.42, T + 0.14, 0.3], 0.0216, stone(1), 4);
    // the skirt: two rows of strips hung from the cuirass's edge, the under row between the upper ones (in the hips' space)
    const strips = (N, off, R0, R1, top, bot, th) => (x, y, z) => {
      const a = Math.atan2(x, z), st = 2 * PI / N, i = Math.round((a - off) / st), da = a - off - i * st, r = Math.hypot(x, z * 1.12);
      const tx = r * Math.sin(da), rr = r * Math.cos(da) - lerp(R0, R1, c01((top - y) / (top - bot)));
      return S.box(tx, y, rr, 0, (top + bot) / 2, 0, PI * R1 / N - 0.006, (top - bot) / 2, th, 0.006);
    };
    const s1 = strips(14, 0, 0.2, 0.235, 0.1, -0.2, 0.011), s2 = strips(14, PI / 14, 0.19, 0.22, 0.08, -0.15, 0.01);
    Gm.skirt = sculpt((x, y, z) => S.smin(s1(x, y, z), s2(x, y, z), 0.004), [-0.3, -0.24, -0.28], [0.3, 0.14, 0.3], 0.0135, stone(2), 5);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.014, [-0.26, -0.2, -0.22], [0.26, 0.22, 0.22], 0.0189, stone(3), 4);
    // the arms bare and heavy, the tunic's short sleeve at the shoulder; a bracer on the forearm
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.arm = sculpt((x, y, z) => { let d = ua(x, y, z) - 0.004; d = S.smin(d, S.smax(ua(x, y, z) - 0.024 - 0.004 * Math.sin(Math.atan2(x, z) * 7), y + 0.13, 0.008), 0.006); return chips(S, d, x, y, z, [[0.05, -0.2, 0.03, 0.018]]); }, [-0.12, -P.A1 - 0.06, -0.12], [0.12, 0.1, 0.12], 0.0162, stone(4), 5);
    Gm.fore = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.003; d = S.smin(d, S.smax(fa(x, y, z) - 0.018, Math.abs(y + P.A2 * 0.55) - 0.07, 0.006), 0.006); return d; }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0146, stone(5), 5);
    Gm.handR = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.07, -0.22, -0.08], [0.1, 0.04, 0.09], 0.0074, stone(6), 12);
    Gm.handL = flipX(Gm.handR);
    // the legs bare, greaves from the knee, sandalled feet
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, true);
    Gm.thigh = sculpt((x, y, z) => chips(S, th(x, y, z) - 0.004, x, y, z, [[-0.05, -0.2, 0.05, 0.02]]), [-0.13, -P.L1 - 0.08, -0.13], [0.13, 0.08, 0.13], 0.0189, stone(7), 5);
    Gm.greave = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.02; d = S.smin(d, S.ell(x, y, z, 0, 0.0, 0.035, 0.05, 0.05, 0.035), 0.015); d -= 0.005 * c01(1 - Math.abs(x) * 30) * c01(z * 10); return S.smax(d, -(y + P.L2 - 0.06), 0.006); }, [-0.11, -P.L2 - 0.04, -0.11], [0.11, 0.08, 0.12], 0.0182, stone(8), 5);
    Gm.foot = sculpt((x, y, z) => { let d = ft(x, y, z) - 0.002; d = S.smin(d, S.smax(ft(x, y, z) - 0.012, Math.abs(y + P.ank - 0.012) - 0.01, 0.004), 0.004); d = S.smin(d, S.smax(sh(x, y + P.L2, z) - 0.012, Math.abs(y - 0.02) - 0.012, 0.004), 0.004); return d; }, [-0.08, -P.ank - 0.02, -0.1], [0.08, 0.08, 0.27], 0.0122, stone(9), 8);
    // the neck, and the helm closed over the face: two eyes cut in it, the cheek-pieces parted by a slit to the chin, a nose-guard,
    // the back flared over the nape; a crest of stone horsehair from the brow to the nape
    Gm.neck = sculpt((x, y, z) => S.cap(x, y, z, 0, -0.05, -0.006, 0, 0.12, 0.004, 0.058 * P.gn), [-0.1, -0.12, -0.1], [0.1, 0.2, 0.1], 0.0122, stone(10), 6);
    Gm.helm = sculpt((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.2, -0.004, 0.1, 0.13, 0.123);
      d = S.smin(d, S.ell(x, y, z, 0, 0.1, 0.03, 0.088, 0.1, 0.1), 0.04);
      d = S.smax(d, -(y - 0.02 + 0.05 * c01(z * 8)), 0.01);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.07, -0.05, 0.105, 0.07, 0.09), -(y - 0.0), 0.01), 0.03);
      d = S.smax(d, -S.ell(ax, y, z, 0.038, 0.175, 0.13, 0.026, 0.014, 0.05), 0.006);
      d = S.smax(d, -S.box(x, y, z, 0, 0.08, 0.13, 0.012, 0.075, 0.05, 0.004), 0.006);
      d = S.smin(d, S.box(x, y, z, 0, 0.15, 0.123, 0.012, 0.045, 0.012, 0.006), 0.006);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.21, -0.004, 0.104, 0.134, 0.127), Math.abs(y - 0.195) - 0.008, 0.004), 0.004);
      const cx = x * 2.6;
      d = S.smin(d, S.chain(cx, y, z, [[0, 0.27, 0.1], [0, 0.37, 0.05], [0, 0.41, -0.04], [0, 0.39, -0.14], [0, 0.31, -0.21], [0, 0.18, -0.25]], 0.075, 0.05, 0.02, 1.0) / 2.6, 0.012);
      d -= 0.002 * Math.sin(z * 160) * c01((y - 0.3) * 6);
      return chips(S, d, x, y, z, [[0.09, 0.05, 0.08, 0.02], [0.0, 0.42, -0.06, 0.025]]);
    }, [-0.15, -0.05, -0.3], [0.15, 0.48, 0.2], 0.0101, stone(11), 8);
    // the shield (its grip at the origin, +z its face): a broad dish of bronze, its face hollow and polished as a mirror, a rolled
    // rim; behind, the band for the forearm and the grip at the rim's edge
    const cz = 0.1;
    Gm.shield = paint(sheetF((u, v, o) => { const a = u * 2 * PI, r = lerp(0.04, 1, v) * SHR; o[0] = Math.sin(a) * r; o[1] = 0.07 + Math.cos(a) * r; o[2] = cz + dish(v) * 0.4 - 0.002 * fbm(Math.sin(a) * 8, v * 8, 2); }, 28, 7, 0.02, true), bronze(1, (x, y, z, nx, ny, nz) => (nz > 0.2 ? 1.25 - 1.0 * c01((Math.hypot(x, y - 0.07) / SHR - 0.72) * 4) : 0)), 6);
    Gm.rim = paint(cmerge([xf(new THREE.TorusGeometry(SHR, 0.03, 6, 36), [0, 0.07, cz + dish(1) * 0.4])]), bronze(2, (x, y, z, nx) => 0.25 + 0.4 * (nx > 0.6 ? 1 : 0)), 10);
    Gm.porpax = paint(cmerge([xf(new THREE.BoxGeometry(0.06, 0.12, 0.03), [0, 0.07, cz - 0.045]), xf(new THREE.TorusGeometry(0.045, 0.012, 4, 10), [0, 0.0, cz - 0.05], [PI / 2, 0, 0], [1, 1, 0.6])]), bronze(3, () => 0.1), 14);
    // the spear: a dark shaft, a leaf of bronze, a spike at the butt (its grip at the origin; the head up +y, the butt down -y)
    Gm.spear = paint(cmerge([
      xf(new THREE.CylinderGeometry(0.019, 0.022, SPEAR, 7, 1), [0, SPEAR / 2 - 0.7, 0]),
    ]), hue([0.22, 0.16, 0.11], 0.3, 6, 12), 6);
    Gm.spearHead = sculptM((x, y, z) => {
      const y0 = SPEAR - 0.7, u = c01((y - y0) / 0.36), w = 0.06 * Math.sin(Math.pow(u, 0.75) * PI) * (1 - u * 0.2);
      let d = S.smax(S.box(x, y, z, 0, y0 + 0.18, 0, w, 0.18, 0.008 + 0.012 * (1 - Math.abs(x) / 0.06), 0.003), Math.abs(x) - w, 0.003);
      d = S.smin(d, S.cone(x, y, z, 0, y0 - 0.1, 0, 0, y0 + 0.02, 0, 0.026, 0.02), 0.01);
      d = S.smin(d, S.cone(x, y, z, 0, -0.62, 0, 0, -0.86, 0, 0.026, 0.006), 0.01);
      return d;
    }, [-0.08, -0.9, -0.04], [0.08, SPEAR - 0.2, 0.04], 0.0067, bronze(4, (x, y) => (Math.abs(x) > 0.035 ? 0.9 : 0.25)), 12, BRZHI, 6);
    return named(Gm);
  });

  B.sentinel = function (root, M) {
    const P = PSN, Gm = sentGeo(), T = P.T, hy0 = P.hipY;
    const body = joint(root, 0, 0, 0); body.scale.setScalar(SNK);
    const J = skeleton(body, P);
    const rock = coat(M.skin, 'rock', { roughness: 0.92 });
    const brz = mkMat(M, { roughness: 0.32, metalness: 0.9 }, 'castIron'), wood = mkMat(M, { roughness: 0.85 }, 'walnut');
    M.eye.emissiveIntensity = Math.min(M.eye.emissiveIntensity || 1, 0.9);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.cuirass, rock); put(hips, Gm.skirt, rock); put(hips, Gm.seat, rock);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.arm : flipU(Gm.arm, 'e_sar'), rock); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'e_sfo'), rock); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, rock); }
    for (const l of L) { put(l.hip, Gm.thigh, rock); put(l.kn, Gm.greave, rock); put(l.an, Gm.foot, rock); }
    put(head, Gm.neck, rock); put(head, Gm.helm, rock);
    for (const s of [-1, 1]) put(head, eyeGeo(), M.eye, s * 0.038, 0.175, 0.1, 0, 0, 0, 0.011);
    const shield = joint(spine, 0, 0, 0); put(shield, Gm.shield, brz); put(shield, Gm.rim, brz); put(shield, Gm.porpax, brz);
    const spear = joint(spine, 0, 0, 0); put(spear, Gm.spear, wood); put(spear, Gm.spearHead, brz);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0 };
    const fa = { vy: 0, blood: 0x9a8a6a };
    const pole = V(), hG = V(), hD = V(), hF = V(), sG = V(), sD = V(), aG = V(), aD = V(), bG = V(), bD = V(), tmp = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the ray: the shield swung up to the sky to take the sun (..0.4 of the wind), brought down square before his breast (..0.85),
      // held braced as the light goes out of it; lowered again after
      const lift = ph === 1 ? seg(w, 0, 0.4) : 0, aimW = ph === 1 ? seg(w, 0.4, 0.85) : 0, brace = ph === 1 ? seg(w, 0.7, 1) : ph === 2 ? 1 : 0;
      const shine = ph === 2 ? 1 : 0, rec = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.8) : 0;
      const aim = Math.max(aimW, shine, rec), up = lift * (1 - aimW);
      const kick = shine ? Math.exp(-st.sT * 7) : 0, shake = shine ? Math.sin(t * 55) * 0.004 : 0;
      // the body: heavy, square, the weight going over from foot to foot; the shield side forward as he aims
      const sw = gait(wk, 0.5 * mv * (1 - brace), 0.05);
      const bob = Math.abs(Math.sin(wk)) * 0.018 * mv, breath = 0;
      const hy = hy0 - 0.02 - bob - fl * 0.03 + breath - 0.07 * brace + 0.02 * up - 0.03 * rec;
      hips.position.set(Math.sin(wk) * 0.025 * mv, hy, -0.03 * kick);
      hips.rotation.set(0, Math.sin(wk) * 0.05 * mv - 0.22 * aim * (1 - rec * 0.5) + 0.1 * up, Math.sin(wk) * 0.04 * mv + Math.sin(t * 40) * 0.02 * fl);
      spine.rotation.set(0.04 + 0.03 * mv - 0.12 * up + 0.08 * brace - 0.1 * kick - fl * 0.2, -0.12 * aim + 0.18 * up, -0.03 * up + shake);
      head.rotation.set(-0.05 - 0.45 * up + 0.12 * aim - 0.06 * brace + fl * 0.2 + Math.sin(t * 0.4) * 0.02 * (1 - mv), 0.3 * aim * (1 - shine * 0.3) - 0.2 * up + Math.sin(t * 0.27) * 0.18 * (1 - mv) * (1 - aim) * (1 - up), 0);
      const stg = 1 - mv;
      step(L[1], P, hy, sw[3] + 0.12 * stg + 0.16 * brace, sw[4], sw[5], 0.06 + 0.06 * brace);
      step(L[0], P, hy, sw[0] - 0.1 * stg - 0.2 * brace, sw[1], sw[2], -0.06 - 0.06 * brace);
      toeOut(L[0], -0.2 - 0.2 * brace); toeOut(L[1], 0.08);
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      // the shield (left): at his side turned out; up over his head, its face to the sky; square before his breast, face forward
      aG.set(0.3, sy + 0.02 + 0.02 * Math.sin(wk) * mv, 0.14); aD.set(0.1, -1, 0.15); hF.set(1, 0.05, 0.55);
      blendK(hG, hD, aG, aD, bG.set(0.2, sy + T + 0.34, 0.24), bD.set(0.1, -0.3, -1), up);
      hF.lerp(tmp.set(0.15, 1, 0.45), up);
      bG.set(0.05, sy + T * 0.55 + shake, 0.45 - 0.05 * kick); bD.set(0, -1, 0.0);
      blendK(hG, hD, hG, hD, bG, bD, aim); hF.lerp(tmp.set(-0.05, 0.03, 1), aim).normalize();
      hG.y += fl * 0.04;
      hold(J, shield, hG, hD, hF);
      grip(Lf, P, 0, pole.set(1, -0.4, -0.3));
      // the spear (right): stood on its butt at his side as a staff; leaned out and planted as he braces
      sD.set(0.02, -1, -0.04 - 0.12 * Math.sin(wk) * mv).normalize(); sG.set(-0.31, sy - 0.08, 0.16 + 0.08 * Math.sin(wk) * mv);
      blendK(sG, sD, sG, sD, aG.set(-0.36, sy + 0.02, 0.16), aD.set(0.22, -1, -0.12), brace);
      hold(J, spear, sG, sD, tmp.set(0, 0, 1));
      grip(R, P, 0, pole.set(-0.7, -0.3, -0.6));
    }
    function die(k) {
      // a statue toppled: stiff, over backward from the heels, faster as it goes; the spear falls from the hand
      const f = k * k;
      root.rotation.set(-f * PI * 0.47, 0, 0.12 * f); root.position.set(0, 0.05 * Math.sin(f * PI), 0);
      spine.rotation.set(0.04, 0, 0); head.rotation.set(-0.1 * f, 0.2 * f, 0);
      spear.visible = k < 0.25;
    }
    const model = {
      J, h: (hy0 + P.spY + T + 0.42) * SNK, r: 1.0, fa, core: { r: 0.25 * SNK, o: V(0, (hy0 + 0.3) * SNK, 0) },
      hits: [{ n: head, r: 0.15 * SNK, part: 'head', o: V(0, 0.17, 0.01) }, { n: spine, r: 0.27 * SNK, part: 'body', o: V(0, T * 0.52, 0.02) }, { n: hips, r: 0.23 * SNK, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.2, -0.2], backY: T * 0.6 },
      mats: [brz, wood],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); spear.visible = true;
        pose(a, dt, phase(st, a, dt, 9, false));
      },
      die(e) { die(c01(e.deathT / 0.9)); },
    };
    return model;
  };

  // ================================================================ ハゲワシ
  // Buff-brown coverts over dark flight feathers, the greater coverts' pale tips a band along the wing; seven long fingers at each
  // wing's end. It soars: wings out and a little raised, a heavy beat now and then
  X.PLANCOL.vulture = { skin: '#6a4e34', sec: '#a89a80', rough: 0.9, blood: 0x4a0a0a, tex: 'skin' };
  const COV = [0.36, 0.26, 0.16], FLT = [0.11, 0.085, 0.07], RUFF = [0.78, 0.72, 0.6], NECKC = [0.56, 0.47, 0.46], HORN = [0.62, 0.57, 0.45];
  // the feathers' own picture: close barbs off a shaft, the rows' tips over them (grey: the colours are the corners')
  const vfTex = () => gk('e_vfTex', () => {
    const cv = document.createElement('canvas'), S = 256; cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, S, S);
    let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1100; i++) { const x = rnd() * S, y = rnd() * S, l = 4 + rnd() * 12, a = -0.55 + rnd() * 0.25; g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,250,240' : '30,24,20'},${0.05 + rnd() * 0.13})`; g.lineWidth = 0.6 + rnd() * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const x = (c + (r % 2) * 0.5) * S / 8, y = r * S / 8; g.strokeStyle = 'rgba(24,18,14,0.3)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, S / 15, 0.15 * PI, 0.85 * PI); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  });
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // a feather's colour: c along it, tc toward the tip (from tip0 of its length), its shaft a shade lighter, some faded
  const fCol = (L, c, tc, tip0, old) => (x, y, z, nx, ny, nz, o) => {
    const u = c01(x / L), j = vn(x * 30, z * 30, L * 10), tip = sm(c01((u - tip0) / Math.max(0.05, 1 - tip0))), sh = Math.abs(z) < 0.0035 ? 1.25 : 1;
    for (let i = 0; i < 3; i++) o[i] = lerp(c[i], tc[i], tip) * (0.82 + 0.32 * j) * sh * (1 + old * 0.25);
  };
  // one feather along +x from its root: a thin blade, rounded tip, a little cupped; fing: the outer primaries' narrowed fingers
  function feather(L, W, fing, col, seed) {
    const n = 9, pts = [], wAt = (u, s) => W * (u < 0.12 ? 0.45 + u * 4.5 : 1) * (fing && u > 0.42 ? 1 - (u - 0.42) * (s ? 1.25 : 0.7) : 1) * (u > 0.82 ? Math.sqrt(Math.max(0, 1 - ((u - 0.82) / 0.18) ** 2)) * 0.85 + 0.15 : 1);
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([u * L, wAt(u, 1) * 0.4]); }
    for (let i = n; i >= 0; i--) { const u = i / n; pts.push([u * L, -wAt(u, 0) * 0.6]); }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: 0.004, bevelEnabled: false, curveSegments: 2 });
    g.translate(0, 0, -0.002); g.rotateX(-PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = x / L; p.setY(i, p.getY(i) + (fing ? 0.05 : -0.03) * L * u * u + Math.abs(z) * 0.16 * (1 - u) - (hsh(i, seed, 3) - 0.5) * 0.003 * u); }
    g.computeVertexNormals();
    const out = paint(g, col);
    const uv = out.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
    return out;
  }
  // a feather laid with its root at r, pointing along angle a in x-z (0 = +x, -PI/2 = back), lifted dy, tilted
  const lay = (f, r, a, dy, tilt) => xf(f, [r[0], r[1] + (dy || 0), r[2]], [tilt || 0, -a, 0]);
  const tierF = (x, y, z, f) => 0.0035 * ((z * f + 0.35 * Math.sin(x * 37 + y * 23)) - Math.floor(z * f + 0.35 * Math.sin(x * 37 + y * 23)));
  const vultGeo = () => gk('e_vulture', () => {
    const S = SS(), G0 = {};
    // the body's coat: buff above, browner and streaked below, the down of the crop pale
    const bodyCol = (x, y, z, nx, ny, nz, o) => {
      const j = vn(x * 40, y * 40, z * 40), k = fbm(x * 8, y * 8, z * 8), under = c01(-ny * 1.5), str = 0.5 + 0.5 * Math.sin(x * 140 + k * 4);
      for (let i = 0; i < 3; i++) o[i] = COV[i] * (0.78 + 0.45 * j) * (1 - under * 0.35 * str) + 0.04 * k;
      if (z > 0.13 && y < 0.02) { const c = c01((z - 0.13) * 20) * c01(-y * 20); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], RUFF[i] * 0.8, c * 0.6); }
    };
    G0.body = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0, -0.01, 0.13, 0.12, 0.24);
      d = S.smin(d, S.ell(x, y, z, 0, -0.03, 0.09, 0.125, 0.115, 0.14), 0.05);
      d = S.smin(d, S.ell(x, y, z, 0, 0.0, -0.21, 0.075, 0.05, 0.12), 0.05);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.07, 0.05, 0.08, 0.07, 0.05, 0.11), 0.04);
      d = S.smin(d, S.ell(x, y, z, 0, -0.09, -0.17, 0.065, 0.045, 0.1), 0.04);
      return d + tierF(x, y, z, 12);
    }, [-0.19, -0.18, -0.36], [0.19, 0.16, 0.27], 0.0105, bodyCol, 5);
    // the ruff: a collar of pale down and lance feathers about the root of the neck, thick and ragged
    G0.ruff = sculpt((x, y, z) => {
      const a = Math.atan2(x, y), r = Math.hypot(x, y);
      let d = Math.hypot(r - 0.05, z + 0.01) - 0.03 - 0.01 * fbm(a * 3 + 5, z * 30, 1) - 0.005 * Math.sin(a * 9 + z * 50);
      for (let i = 0; i < 9; i++) { const b = (i / 9) * 2 * PI + 0.3, cx = Math.sin(b) * 0.07, cy = Math.cos(b) * 0.07; d = S.smin(d, S.cone(x, y, z, cx * 0.8, cy * 0.8, 0.0, cx * 1.25, cy * 1.25, -0.06, 0.02, 0.003), 0.012); }
      return d;
    }, [-0.17, -0.17, -0.11], [0.17, 0.17, 0.07], 0.0078, (x, y, z, nx, ny, nz, o) => { const j = fbm(x * 50, y * 50, z * 50); for (let i = 0; i < 3; i++) o[i] = RUFF[i] * (0.78 + 0.35 * j); }, 8);
    // the neck: long, bare, wrinkled, grey-pink, a little white down on it (its root at the origin, along +z)
    const neckCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 120, y * 120, z * 120), dn = c01((fbm(x * 60, y * 60, z * 60) - 0.55) * 5); for (let i = 0; i < 3; i++) o[i] = lerp(NECKC[i] * (0.85 + 0.25 * j), 0.82, dn * 0.6); };
    G0.neck = sculpt((x, y, z) => S.chain(x, y, z, [[0, 0, -0.03], [0, 0.015, 0.05], [0, 0.02, 0.12], [0, 0.01, 0.19]], 0.032, 0.024, 0.01, 1.0) + 0.0018 * Math.sin(z * 260 + x * 40), [-0.06, -0.05, -0.08], [0.06, 0.08, 0.24], 0.0058, neckCol, 9);
    // the head: small and bald, whitish down on the crown, the brow heavy over the eye (its root at the origin)
    G0.head = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.012, 0.0, 0.034, 0.034, 0.048);
      d = S.smin(d, S.ell(x, y, z, 0, 0.012, 0.035, 0.027, 0.026, 0.03), 0.015);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.022, 0.026, 0.022, 0.013, 0.007, 0.018), 0.008);
      return d;
    }, [-0.06, -0.04, -0.07], [0.06, 0.07, 0.08], 0.0042, (x, y, z, nx, ny, nz, o) => { neckCol(x, y, z, nx, ny, nz, o); if (ny > 0.3) for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.85, c01((ny - 0.3) * 2) * 0.7); }, 12);
    // the bill: deep and strongly hooked, pale horn, a dark cere at its root; the lower half apart (it opens)
    const billCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 90, y * 90, z * 90), cere = z < 0.058 ? 0.35 : 1; for (let i = 0; i < 3; i++) o[i] = HORN[i] * (0.85 + 0.2 * j) * cere; };
    G0.bill = sculpt((x, y, z) => {
      const xx = x / 0.66;
      let d = S.chain(xx, y, z, [[0, 0.004, 0.04], [0, 0.008, 0.07], [0, 0.004, 0.1], [0, -0.012, 0.115], [0, -0.03, 0.112]], 0.021, 0.004, 0.006, 1.0);
      d = S.smin(d, S.ell(xx, y, z, 0, 0.002, 0.052, 0.022, 0.02, 0.018), 0.01);
      return Math.max(d, -(y + 0.006));
    }, [-0.03, -0.045, 0.02], [0.03, 0.04, 0.14], 0.0026, billCol, 12);
    G0.jaw = sculpt((x, y, z) => { const xx = x / 0.66; return Math.max(S.cone(xx, y, z, 0, -0.004, 0.0, 0, -0.004, 0.06, 0.014, 0.005), y + 0.002); }, [-0.03, -0.03, -0.02], [0.03, 0.02, 0.08], 0.0026, billCol, 12);
    // a wing (built for +x): the arm with its broad secondaries, the greater coverts with their pale tips, the lesser coverts; the hand
    // with its primaries, the outer seven fingered and spread
    const wing = (side) => {
      const arm = sculpt((x, y, z) => S.smin(S.cap(x, y / 0.55, z, 0, 0, 0.0, 0.22, 0, 0.045, 0.045), S.cap(x, y / 0.55, z, 0.22, 0, 0.045, 0.44, 0, 0.01, 0.03), 0.04), [-0.06, -0.05, -0.06], [0.48, 0.05, 0.11], 0.0065, bodyCol, 6);
      const A = [arm];
      for (let i = 0; i < 12; i++) { const x = 0.02 + i * 0.036, Lf = 0.3 + Math.sin(i / 11 * PI) * 0.02, f = feather(Lf, 0.085, false, fCol(Lf, FLT, [0.07, 0.055, 0.045], 0.7, hsh(i, side, 1) * 0.5), i + side * 20); A.push(lay(f, [x, -0.006 - i * 0.0006, 0.015], -PI / 2 + 0.015 * i + (hsh(i, side, 2) - 0.5) * 0.05, 0, -0.04)); }
      for (let i = 0; i < 10; i++) { const x = 0.03 + i * 0.043, f = feather(0.15, 0.07, false, fCol(0.15, COV, [0.72, 0.65, 0.52], 0.78, 0.1), i + 40); A.push(lay(f, [x, 0.008, 0.03], -PI / 2 + 0.025 * i, 0.004, -0.08)); }
      for (let i = 0; i < 10; i++) { const x = 0.02 + i * 0.044, f = feather(0.08, 0.06, false, fCol(0.08, COV, COV, 1, 0.15), i + 60); A.push(lay(f, [x, 0.017, 0.045], -PI / 2 + 0.05, 0.006, -0.12)); }
      const hand = [sculpt((x, y, z) => S.cap(x, y / 0.55, z, 0, 0, 0, 0.13, 0, -0.01, 0.024), [-0.04, -0.04, -0.05], [0.17, 0.04, 0.05], 0.0065, bodyCol, 6)];
      for (let i = 0; i < 10; i++) {
        const k = i / 9, fing = i >= 3, Lf = 0.3 + 0.14 * Math.sin(Math.min(1, k * 1.2) * PI * 0.6), f = feather(Lf, fing ? 0.075 : 0.08, fing, fCol(Lf, FLT, [0.06, 0.05, 0.04], 0.6, hsh(i, side, 4) * 0.5), i + 80 + side * 9);
        hand.push(lay(f, [0.01 + k * 0.12, -0.004 - k * 0.004, 0.004 + k * 0.01], -PI / 2 + 0.3 + k * 1.5 + (fing ? (k - 0.5) * 0.18 : 0), 0, 0.04 * k));
      }
      for (let i = 0; i < 8; i++) { const k = i / 7, f = feather(0.12, 0.06, false, fCol(0.12, [0.2, 0.15, 0.1], [0.13, 0.1, 0.08], 0.6, 0.2), i + 120); hand.push(lay(f, [0.005 + k * 0.11, 0.01, 0.014], -PI / 2 + 0.4 + k * 1.2, 0.004, -0.06)); }
      let ga = cmerge(A), gh = cmerge(hand);
      if (side < 0) { ga = flipX(ga); gh = flipX(gh); }
      return [ga, gh];
    };
    G0.wR = wing(1); G0.wL = wing(-1);
    // the tail: short and square, dark; two halves that fan
    const tail = (side) => { const T = []; for (let i = 0; i < 6; i++) { const Lf = 0.2 - i * 0.004, f = feather(Lf, 0.07, false, fCol(Lf, [0.16, 0.12, 0.09], FLT, 0.5, hsh(i, side, 6) * 0.5), i + 150 + side * 7); T.push(lay(f, [0.012 * i, -0.002 * i, 0], -PI / 2 + 0.05 * i, 0.0015 * i, 0)); } const g = cmerge(T); return side < 0 ? flipX(g) : g; };
    G0.tR = tail(1); G0.tL = tail(-1);
    // a leg: the feathered thigh, a bare grey shank, four thick toes with dark claws
    G0.thigh = sculpt((x, y, z) => S.ell(x, y, z, 0, -0.03, 0, 0.042, 0.07, 0.05) + tierF(x, y, z, 30) * 0.6, [-0.06, -0.11, -0.07], [0.06, 0.05, 0.07], 0.0068, bodyCol, 9);
    const legCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 200, y * 200, z * 200), c0 = (y < -0.016 && (z > 0.05 || z < -0.045)) ? 0.25 : 1; const k = (0.4 + 0.08 * j) * c0; o[0] = k; o[1] = k * 0.96; o[2] = k * 0.93; };
    G0.shank = sculpt((x, y, z) => S.cap(x, y, z, 0, -0.06, 0, 0, -0.17, 0.02, 0.013) + 0.0014 * Math.sin(y * 240), [-0.025, -0.19, -0.025], [0.025, -0.04, 0.05], 0.0048, legCol, 14);
    G0.foot = sculpt((x, y, z) => {
      let d = S.sph(x, y, z, 0, 0, 0, 0.016);
      for (const [dx, l] of [[-0.024, 0.058], [0, 0.07], [0.024, 0.058]]) d = S.smin(d, S.chain(x, y, z, [[0, 0, 0], [dx * 0.7, -0.005, l * 0.55], [dx, -0.02, l * 0.9], [dx, -0.04, l * 0.98]], 0.009, 0.003, 0.004), 0.007);
      d = S.smin(d, S.chain(x, y, z, [[0, 0, 0], [0, -0.006, -0.04], [0, -0.026, -0.056]], 0.008, 0.003, 0.004), 0.007);
      return d;
    }, [-0.045, -0.055, -0.07], [0.045, 0.025, 0.085], 0.0046, legCol, 14);
    return named(G0);
  });
  B.vulture = function (root, M) {
    const VG = vultGeo(), fm = coat(M.skin, null, { roughness: 0.78, metalness: 0.05 }), bm = coat(M.sec, null, { roughness: 0.5 });
    fm.map = vfTex(); const ft = G.GFX.tex ? G.GFX.tex('fur') : null; if (ft) { fm.normalMap = ft.normalMap; fm.normalScale = new THREE.Vector2(0.45, 0.45); }
    const sk = mkMat(M, { roughness: 0.7 }, 'skin');
    M.eye.emissiveIntensity = 0.5;
    const body = joint(root, 0, 0, 0); put(body, VG.body, fm); put(body, VG.ruff, fm, 0, 0.035, 0.2);
    const neck = joint(body, 0, 0.035, 0.2); put(neck, VG.neck, sk);
    const head = joint(neck, 0, 0.012, 0.19); put(head, VG.head, sk); put(head, VG.bill, bm);
    const jaw = joint(head, 0, -0.006, 0.05); put(jaw, VG.jaw, bm);
    for (const s of [-1, 1]) put(head, eyeGeo(), M.eye, s * 0.027, 0.02, 0.03, 0, 0, 0, 0.0065);
    const wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(body, s * 0.1, 0.05, 0.08), w = s > 0 ? VG.wR : VG.wL; put(sh, w[0], fm);
      const tip = joint(sh, s * 0.44, 0, 0.01); put(tip, w[1], fm);
      wings.push({ sh, tip, s });
    }
    const tail = joint(body, 0, 0.005, -0.3), tails = [];
    for (const s of [-1, 1]) { const tj = joint(tail, s * 0.008, 0, 0); put(tj, s > 0 ? VG.tR : VG.tL, fm); tails.push({ tj, s }); }
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.06, -0.09, -0.02); put(hip, VG.thigh, fm); put(hip, VG.shank, bm);
      const foot = joint(hip, 0, -0.17, 0.02); put(foot, VG.foot, bm);
      legs.push({ hip, foot, s });
    }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, cl: 0, so: 0, fl: 0, sm: 0, gl: 1, ph: 0 };
    const fa = { vy: 0 };
    function pose(a, dt, dead) {
      const t = a.t || 0, w = a.wind || 0, fl = a.flinch || 0, mv = a.mv || 0;
      const climb = st.cl, stoop = st.so, flare = st.fl;
      const talon = Math.max(stoop * seg(st.sT, 0.12, 0.35), flare);
      // the beat: mostly held out soaring; slow deep heavy beats as it climbs to its mark and as it pulls out of the dive
      const busy = Math.max(climb, flare);
      st.gl = dt ? U.damp(st.gl, c01(0.65 + Math.sin(t * 0.45 + 1.1) * 1.6) * (1 - busy), 3, dt) : c01(0.65 + Math.sin(t * 0.45 + 1.1) * 1.6) * (1 - busy);
      const gl = st.gl * (1 - stoop);
      if (dt) st.ph += dt * lerp(4.6, 6.2, busy); else st.ph = t * 5;
      const amp = lerp(0.85, 0.04, gl) * (1 - stoop), f = Math.sin(st.ph), up = Math.cos(st.ph);
      for (const wg of wings) {
        const s = wg.s;
        wg.sh.rotation.z = s * (lerp(0.1, 0.16, gl) + amp * 0.7 * f + fl * 0.4 + stoop * 0.3 - flare * 0.1 + 0.03 * Math.sin(t * 0.8 + s));
        wg.sh.rotation.y = s * (-0.1 * f * amp + stoop * 0.95 - flare * 0.15);
        wg.sh.rotation.x = 0.1 * up * amp + flare * 0.25 - stoop * 0.15;
        const fold = Math.max(0, up) * 0.7 * amp * (1 - gl);
        wg.tip.rotation.y = s * (fold + stoop * 1.0); wg.tip.rotation.z = s * (amp * 0.3 * f + 0.12 * gl - stoop * 0.15);
      }
      // the body: level soaring, nose up climbing, down the length of the dive, up again in the flare
      body.rotation.x = 0.04 + 0.04 * mv - 0.32 * climb + 0.95 * stoop - 0.65 * flare - fl * 0.35;
      body.rotation.z = fl * 0.3 * Math.sin(t * 30) + Math.sin(t * 0.6) * 0.06 * gl;
      body.position.y = -0.04 * f * amp;
      tail.rotation.x = 0.05 + 0.06 * Math.sin(t * 0.9) + 0.4 * flare + 0.2 * climb - 0.15 * stoop - 0.12 * up * amp;
      for (const tj of tails) tj.tj.rotation.y = tj.s * (0.12 + 0.3 * Math.max(flare, climb) - 0.1 * stoop + 0.06 * gl);
      // the head: it looks down and about as it soars; down at its mark as it climbs, forward in the dive, up in the flare
      const look = Math.floor(t * 0.9), lk = (hsh(look, 5, 1) - 0.5) * 1.0 * (1 - busy) * (1 - stoop);
      st.sm = dt ? U.damp(st.sm, lk, 8, dt) : lk;
      neck.rotation.set(0.35 * gl + 0.75 * climb - 0.55 * stoop - 0.5 * flare - fl * 0.3, st.sm * 0.6, st.sm * 0.15);
      head.rotation.set(0.25 * gl + 0.2 * climb + 0.45 * stoop + 0.3 * flare, st.sm * 0.4, 0);
      jaw.rotation.x = 0.04 + 0.3 * climb * (0.5 + 0.5 * Math.sin(t * 9)) + 0.35 * flare + w * 0.1;
      // the feet: tucked back under the tail, swung forward with the talons open at the end of the dive and in the flare
      for (const l of legs) {
        l.hip.rotation.x = lerp(1.15, -0.75, talon) + 0.1 * climb;
        l.hip.rotation.z = -l.s * (0.04 + talon * 0.12);
        l.foot.rotation.x = lerp(1.1, -0.5, talon);
      }
      if (dead) {
        // dead: it falls in a heap - one wing flung up, the other crumpled under it, the neck hanging
        const k = dead;
        wings[0].sh.rotation.set(0.3 * k, wings[0].s * 0.2 * k, wings[0].s * (1.1 * k)); wings[0].tip.rotation.set(0, wings[0].s * 0.4 * k, wings[0].s * -0.6 * k);
        wings[1].sh.rotation.set(-0.2 * k, wings[1].s * 0.6 * k, wings[1].s * -0.5 * k); wings[1].tip.rotation.set(0, wings[1].s * 1.3 * k, 0);
        body.rotation.set(0.5 * k, 0, 0.9 * k); body.position.y = 0;
        neck.rotation.set(1.0 * k, 0.7 * k, 0.4 * k); head.rotation.set(0.6 * k, 0.4 * k, 0.5 * k); jaw.rotation.x = 0.3 * k;
        for (const l of legs) { l.hip.rotation.x = 0.2; l.foot.rotation.x = 1.2; }
        for (const tj of tails) tj.tj.rotation.y = tj.s * 0.1;
      }
    }
    const model = {
      J: { body, neck, head, jaw, wings, tail, legs }, h: 0.8, r: 0.45, fly: true, fa,
      hits: [{ n: head, r: 0.11, part: 'head', o: V(0, 0.01, 0.03) }, { n: body, r: 0.26, part: 'body', o: V(0, 0, 0) }, { n: wings[0].sh, r: 0.22, part: 'body', o: V(-0.3, 0, -0.08) }, { n: wings[1].sh, r: 0.22, part: 'body', o: V(0.3, 0, -0.08) }],
      orn: { head, back: body, backZ: [0, 0], backY: 0.1 },
      mats: [sk],
      animate(a) {
        const dt = clock(st, a.t || 0), ph = phase(st, a, dt, 9, false);
        if (ph === 2) st.last = 1;
        const climb = ph === 1 ? 1 : 0, stoop = ph === 2 ? 1 : 0, flare = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.7) : 0;
        st.cl = dt ? U.damp(st.cl, climb, 6, dt) : climb; st.so = dt ? U.damp(st.so, stoop, 10, dt) : stoop; st.fl = dt ? U.damp(st.fl, flare, 12, dt) : flare;
        if (!stoop && !flare) st.last = st.rT > 0.7 ? 0 : st.last;
        pose(a, dt, 0);
      },
      die(e) { const k = sm(c01(e.deathT / 0.6)), f = Math.max(0, 0.6 - e.deathT); pose({ t: e.deathT * 2, atk: 0, wind: 0, flinch: f, mv: 0 }, 0, k); },
    };
    return model;
  };

  // ================================================================ 墓守
  // Black wool gone brown-grey with age and dust, the hem caked with grave earth; a rope girdle and a string of bone beads; dead grey
  // skin, white stubble. The bell's brass is dull, the staff's iron black, the candle's tallow yellowed and run
  X.PLANCOL.sexton = { skin: '#7a7670', sec: '#1a1816', rough: 0.9, blood: 0x3a2a20, tex: 'skin' };
  const PGC = { hipY: 0.95, hipX: 0.085, L1: 0.47, L2: 0.46, ank: 0.072, spY: 0.1, T: 0.5, shX: 0.168, A1: 0.35, A2: 0.3, g: 0.74, gn: 0.7, hs: 1.12, fing: 1.2, hd: 1.0, gripY: 0.1, nz: 0.04 };
  const CASS = [0.075, 0.07, 0.068], EARTH = [0.2, 0.16, 0.115], GSKIN = [0.34, 0.33, 0.31], BRASS = [0.42, 0.32, 0.15], TALLOW = [0.78, 0.7, 0.5], STAFF = 1.75;
  // the wool: near black, rubbed browner on the folds, dust in it, earth up from the hem (y0: the hem's height in the part's space)
  const wool = (seed, y0) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 12 + seed, y * 12, z * 12), m = 0.85 + 0.35 * n, rub = c01((vn(x * 22 + seed, y * 22, z * 22) - 0.58) * 3), mud = y0 == null ? 0 : c01((y0 + 0.32 - y) * 3.2) * (0.7 + 0.3 * n);
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(CASS[i] * m, [0.17, 0.15, 0.13][i], rub * 0.6), EARTH[i], mud);
  };
  const graveGeo = () => gk('e_sexton', () => {
    const P = PGC, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the cassock: close to the body, its folds down from the girdle; the girdle a rope, its end knotted and hung
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.024 - 0.004 * Math.sin(a * 6 + y * 8) * c01(1 - Math.abs(y - 0.1) * 4) - 0.003 * Math.sin(y * 50 + a * 3);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.84, -0.01, 0, T + 0.1, -0.01, 0.09, 0.075), 0.025);
      return d;
    }, [-0.26, -0.12, -0.2], [0.26, T + 0.14, 0.2], 0.0162, wool(1), 6);
    Gm.rope = sculpt((x, y, z) => {
      const t = trunk(x, y, z), a = Math.atan2(x, z);
      let d = S.smax(t - 0.042 + 0.006 * Math.sin(a * 14 + y * 60), Math.abs(y - 0.06) - 0.014, 0.006);
      d = S.smin(d, S.chain(x, y, z, [[0.06, 0.06, 0.12], [0.075, -0.06, 0.13], [0.07, -0.25, 0.12], [0.08, -0.4, 0.11]], 0.013, 0.011, 0.006, 1.0), 0.008);
      d = S.smin(d, S.sph(x, y, z, 0.07, -0.25, 0.12, 0.022), 0.006);
      d = S.smin(d, S.sph(x, y, z, 0.08, -0.42, 0.11, 0.018), 0.006);
      return d;
    }, [-0.25, -0.46, -0.2], [0.25, 0.1, 0.2], 0.0108, hue([0.42, 0.36, 0.26], 0.25, 30, 3), 10);
    // the beads: bone, a string of them hung from the girdle on the right, a little cross of bone at its end
    Gm.beads = paint(cmerge(Array.from({ length: 13 }, (q, i) => { const u = i / 12, a = u * PI; return xf(new THREE.SphereGeometry(0.0115, 6, 4), [-0.075 - Math.sin(a) * 0.05, 0.05 - Math.sin(a * 0.5) * 0.28 - u * 0.02, 0.12 + Math.sin(a) * 0.01]); }).concat([xf(new THREE.BoxGeometry(0.014, 0.07, 0.01), [-0.075, -0.27, 0.12]), xf(new THREE.BoxGeometry(0.045, 0.012, 0.01), [-0.075, -0.255, 0.12])])), hue([0.7, 0.66, 0.56], 0.2, 60, 4), 20);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.024, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0189, wool(2), 6);
    // the skirts: to the floor all round in four, the hem heavy and dragged, earth up it
    const skirt = (a0, a1, seed) => paint(sheetF((u, v, o) => {
      const a = lerp(a0, a1, u), fr = 0.014 * vn(a * 16 + seed, 4, 1) * v * v, r = lerp(0.165, 0.33, Math.pow(v, 0.85)) + 0.018 * Math.sin(a * 8 + seed) * v + 0.02 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.08; o[1] = lerp(0.1, -P.hipY + 0.02 + fr * 2, v); o[2] = Math.cos(a) * r * 0.94;
    }, 10, 10, 0.018), (x, y, z, nx, ny, nz, o) => { wool(seed, -P.hipY)(x, y, z, nx, ny, nz, o); const k = 0.74 + 0.26 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 8 + seed)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skFR = skirt(-0.02, -1.6, 1); Gm.skFL = skirt(1.62, 0.02, 2); Gm.skBR = skirt(-1.55, -3.14, 3); Gm.skBL = skirt(3.14, 1.53, 4);
    // the cape over the shoulders to the elbow, ragged at its edge, and the hood up, deep, the face in its shadow
    Gm.cape = paint(sheetF((u, v, o) => {
      const a = lerp(-PI * 0.98, PI * 0.98, u), rag = 0.035 * vn(a * 7, 2, 3) * v, r = lerp(0.085, 0.27, Math.pow(v, 0.7)) + 0.012 * Math.sin(a * 9) * v;
      o[0] = Math.sin(a) * r * 1.12; o[1] = lerp(T + 0.08, T - 0.3 - rag * 3, v) - 0.04 * Math.pow(Math.abs(Math.cos(a)), 2) * v; o[2] = Math.cos(a) * r * 0.86 - 0.01;
    }, 16, 6, 0.014), wool(5), 6);
    Gm.hood = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.19, -0.03, 0.118, 0.145, 0.14);
      d = S.smin(d, S.ell(x, y, z, 0, 0.27, -0.1, 0.06, 0.06, 0.07), 0.05);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.17, 0.035, 0.1, 0.13, 0.13), 0.01);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.14, 0.18, 0.085, 0.15, 0.08), 0.02);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.0, -0.02, 0.13, 0.08, 0.12), -S.ell(x, y, z, 0, 0.02, 0.02, 0.07, 0.09, 0.09), 0.02), 0.04);
      d += 0.004 * Math.sin(Math.atan2(x, z) * 5 + y * 20);
      return d;
    }, [-0.16, -0.1, -0.2], [0.16, 0.36, 0.18], 0.0124, wool(6), 8);
    // the sleeves wide at the cuff and hanging; the hands long, the knuckles big
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.024 - 0.003 * Math.sin(y * 45 + z * 20), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0146, wool(7), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.026 - 0.003 * Math.sin(y * 40 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 * 0.3, 0, 0, -P.A2 + 0.04, -0.03, 0.05, 0.085), 0.02); d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.12, -0.01, 0, -P.A2 + 0.03, -0.03, 0.03, 0.07), 0.004); return S.smax(d, -(y + P.A2 - 0.035 - 0.03 * c01(-z * 10)), 0.004); }, [-0.12, -P.A2 - 0.06, -0.14], [0.12, 0.07, 0.1], 0.0134, wool(8), 6);
    const skCol = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), m = vn(x * 90, y * 90, z * 90), k = 0.82 + 0.28 * n - (m > 0.72 ? 0.18 : 0); o[0] = GSKIN[0] * k; o[1] = GSKIN[1] * k; o[2] = GSKIN[2] * k * 1.02; };
    Gm.handR = sculpt((x, y, z) => handFn(P, HAND.grip, [0.9, 0.6])(x, y, z) + 0.001 * Math.sin(y * 300), [-0.06, -0.23, -0.07], [0.09, 0.03, 0.08], 0.0067, skCol, 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.012, [-0.11, -P.L1 - 0.08, -0.11], [0.11, 0.07, 0.11], 0.0189, hue([0.08, 0.075, 0.07], 0.2, 14, 8), 6);
    Gm.boot = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.014; d = S.smax(d, y + 0.2, 0.01); d = S.smin(d, S.cone(x, y, z, 0, -0.2, 0.004, 0, -0.26, 0.006, 0.048, 0.05), 0.01); return d; }, [-0.09, -P.L2 - 0.03, -0.09], [0.09, 0.08, 0.09], 0.0162, hue([0.12, 0.1, 0.08], 0.25, 18, 9, () => 0.4), 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.012, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.0115, hue([0.12, 0.1, 0.08], 0.25, 18, 10, () => 0.5), 8);
    // the head: long, hollow at the cheeks and temples, the nose long and hooked, the lip drawn back; white stubble on the jaw
    const hd = headFn(P, { gaunt: 1.0, gape: 0.15 });
    Gm.head = sculpt((x, y, z) => { let d = hd(x, y, z); d = S.smin(d, S.cone(x, y, z, 0, 0.18, 0.1, 0, 0.13, 0.128, 0.011, 0.01), 0.008); return d; }, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.16], 0.0085, (x, y, z, nx, ny, nz, o) => {
      skCol(x, y, z, nx, ny, nz, o);
      if (y < 0.14 && y > 0.05 && z > 0.0) { const k = vn(x * 400, y * 400, z * 400) > 0.55 ? 1.6 : 1; o[0] *= k; o[1] *= k; o[2] *= k; }
      if (Math.abs(Math.abs(x) - 0.031) < 0.021 && Math.abs(y - 0.174) < 0.018 && z > 0.065) { o[0] *= 0.3; o[1] *= 0.28; o[2] *= 0.27; }
    }, 12);
    // the bell (its handle in the hand at the origin; the bell hangs below it, mouth down): a turned wooden handle, a brass bell
    Gm.bell = sculptM((x, y, z) => {
      const r = Math.hypot(x, z);
      let d = S.cap(x, y, z, 0, 0.06, 0, 0, -0.07, 0, 0.016);
      d = S.smin(d, S.sph(x, y, z, 0, 0.065, 0, 0.022), 0.01);
      const prof = lerp(0.03, 0.085, Math.pow(c01((-0.08 - y) / 0.15), 1.6)) + 0.006 * c01((-0.215 - y) * 60);
      let b = S.smax(r - prof, Math.abs(y + 0.155) - 0.075, 0.006);
      b = S.smax(b, -S.smax(r - prof + 0.008, y + 0.1, 0.004), 0.003);
      d = S.smin(d, b, 0.01);
      return d;
    }, [-0.1, -0.25, -0.1], [0.1, 0.1, 0.1], 0.0084, (x, y, z, nx, ny, nz, o) => (y > -0.075 ? hue([0.22, 0.15, 0.09], 0.3, 40, 21) : metal(BRASS, [0.78, 0.64, 0.38], () => (y < -0.21 ? 0.7 : 0.15), 21))(x, y, z, nx, ny, nz, o), 14, [0.75, 0.6, 0.34], 6);
    Gm.clapper = paint(cmerge([xf(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 4), [0, -0.05, 0]), xf(new THREE.SphereGeometry(0.016, 7, 5), [0, -0.1, 0])]), metal([0.15, 0.14, 0.13], [0.4, 0.38, 0.35], () => 0.2, 22), 20);
    // the candle-staff (its grip at the origin; the foot down -y, the light up +y): a black iron rod, a spike at the foot, a knop
    // where the hand goes, a drip-pan and a pricket at the top; a thick candle on it, burnt down at a slant and run over
    Gm.staff = sculptM((x, y, z) => {
      let d = S.cap(x, y, z, 0, -0.93, 0, 0, STAFF - 0.95, 0, 0.012);
      d = S.smin(d, S.cone(x, y, z, 0, -0.93, 0, 0, -1.0, 0, 0.012, 0.003), 0.006);
      for (const yy of [0.12, -0.12, STAFF - 1.05]) d = S.smin(d, S.ell(x, y, z, 0, yy, 0, 0.022, 0.016, 0.022), 0.008);
      const yt = STAFF - 0.95;
      d = S.smin(d, S.smax(S.cone(x, y, z, 0, yt - 0.03, 0, 0, yt + 0.005, 0, 0.02, 0.075), -S.cone(x, y, z, 0, yt - 0.01, 0, 0, yt + 0.02, 0, 0.02, 0.07), 0.004), 0.006);
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; d = S.smin(d, S.cap(x, y, z, Math.sin(a) * 0.065, yt, Math.cos(a) * 0.065, Math.sin(a) * 0.07, yt + 0.025, Math.cos(a) * 0.07, 0.004), 0.004); }
      return d;
    }, [-0.1, -1.02, -0.1], [0.1, STAFF - 0.9, 0.1], 0.0092, metal([0.09, 0.085, 0.08], [0.36, 0.33, 0.3], () => 0, 23), 10, [0.4, 0.37, 0.33], 6);
    Gm.candle = sculpt((x, y, z) => {
      const y0 = STAFF - 0.95;
      let d = S.smax(S.cap(x, y, z, 0, y0, 0, 0, y0 + 0.2, 0, 0.034), y - (y0 + 0.19 - 0.03 * x / 0.034), 0.006);
      d = S.smax(d, -S.sph(x, y, z, 0, y0 + 0.21, 0, 0.022), 0.006);
      for (const [a, l] of [[0.4, 0.09], [2.3, 0.14], [4.1, 0.06], [5.3, 0.11]]) d = S.smin(d, S.cap(x, y, z, Math.sin(a) * 0.034, y0 + 0.18, Math.cos(a) * 0.034, Math.sin(a) * 0.037, y0 + 0.18 - l, Math.cos(a) * 0.037, 0.007), 0.008);
      d = S.smin(d, S.ell(x, y, z, 0.02, y0 + 0.01, 0.03, 0.035, 0.008, 0.03), 0.01);
      return d;
    }, [-0.07, STAFF - 1.0, -0.07], [0.07, STAFF - 0.7, 0.07], 0.0072, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 60, y * 60, z * 60); for (let i = 0; i < 3; i++) o[i] = TALLOW[i] * (0.8 + 0.3 * n); }, 12);
    Gm.wick = paint(xf(new THREE.CylinderGeometry(0.0025, 0.003, 0.03, 4), [0, STAFF - 0.95 + 0.205, 0]), flat0([0.05, 0.04, 0.03]), 20);
    Gm.flame = paint(xf(new THREE.SphereGeometry(1, 8, 6), [0, 0, 0], null, [0.013, 0.034, 0.013]), flat0([1, 0.75, 0.45]), 20);
    return named(Gm);
  });
  B.sexton = function (root, M) {
    const P = PGC, Gm = graveGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.7 }), cloth = mkMat(M, { roughness: 1 }, 'wool'), hide = mkMat(M, { roughness: 0.75 }, 'leather');
    const iron = mkMat(M, { roughness: 0.5, metalness: 0.75 }, 'castIron'), tallow = mkMat(M, { roughness: 0.55 }, null), flameM = glowM(M, 0xffa850, 2.2);
    M.eye.emissiveIntensity = 0.35;
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, cloth); put(spine, Gm.cape, cloth); put(hips, Gm.seat, cloth);
    const girdle = joint(spine, 0, 0, 0); put(girdle, Gm.rope, hide); put(girdle, Gm.beads, tallow);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], cloth); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'e_gsu'), cloth); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'e_gsf'), cloth); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.014, 0, 0, 0, 0.0055); }
    const hood = joint(spine, 0, T, P.nz || 0); put(hood, Gm.hood, cloth);
    const bell = joint(spine, 0, 0, 0); put(bell, Gm.bell, iron); const clap = joint(bell, 0, -0.1, 0); put(clap, Gm.clapper, iron);
    const staff = joint(spine, 0, 0, 0); put(staff, Gm.staff, iron); put(staff, Gm.candle, tallow); put(staff, Gm.wick, tallow);
    const flame = joint(staff, 0, STAFF - 0.95 + 0.245, 0); const fl0 = put(flame, Gm.flame, flameM);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, cv: 0, cs: 0 };
    const fa = { vy: 0, blood: 0x3a2a20 };
    const pole = V(), bG = V(), bD = V(), sG = V(), sD = V(), aG = V(), aD = V(), cG = V(), cD = V(), tmp = V(), F0 = V(0, 0, 1);
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the call: the staff lifted and struck down before him (..0.25 of the wind), the bell raised over his head (..0.5), rung
      // hard three times, his head bowed to the floor; then the bell flung down toward where they come up, the staff leaned after it
      const strike = ph === 1 ? Math.sin(seg(w, 0, 0.25) * PI) : 0, plant = ph === 1 ? seg(w, 0.12, 0.25) : ph === 2 ? 1 : 0;
      const raise = ph === 1 ? seg(w, 0.18, 0.5) : 0, ring = ph === 1 ? seg(w, 0.42, 0.55) * (1 - seg(w, 0.95, 1)) : 0;
      const fling = ph === 2 ? seg(st.sT, 0, 0.12) : 0, rec = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.7) : 0;
      const call = Math.max(raise * (1 - fling), 0), down = Math.max(fling, rec);
      const sw3 = Math.sin(Math.max(0, w - 0.45) / 0.55 * PI * 6) * ring;
      // the body: stooped, the head pushed forward out of the hood; he shuffles, leaning on the staff
      const gt = gait(wk, 0.5 * mv, 0.045, 0.2);
      const bob = Math.cos(wk * 2) * 0.012 * mv, breath = Math.sin(t * 0.8);
      const hy = hy0 - 0.03 + bob - fl * 0.04 + breath * 0.003 - 0.04 * plant + 0.03 * call - 0.08 * down;
      hips.position.set(0, hy, -0.02);
      hips.rotation.set(0, Math.sin(wk) * 0.05 * mv - 0.1 * call + 0.15 * down + 0.06 * sw3, Math.sin(wk) * 0.03 * mv + 0.04 * sw3);
      spine.rotation.set(0.32 + 0.04 * mv - 0.22 * call + 0.3 * down + 0.08 * strike - fl * 0.3 + breath * 0.012, 0.12 * call - 0.2 * down + 0.1 * sw3, -0.06 * call + 0.05 * sw3);
      head.rotation.set(-0.26 + 0.45 * ring + 0.2 * call * (1 - ring) - 0.15 * down + fl * 0.25 + Math.sin(t * 0.5) * 0.03 * (1 - mv), -0.1 * call + Math.sin(t * 0.31) * 0.22 * (1 - mv) * (1 - call), 0.05 * sw3);
      hood.rotation.copy(head.rotation); hood.rotation.x *= 0.7; hood.rotation.y *= 0.8;
      const stg = 1 - mv;
      step(L[1], P, hy, gt[3] + 0.1 * stg + 0.16 * down, gt[4], gt[5], 0.04);
      step(L[0], P, hy, gt[0] - 0.06 * stg - 0.06 * down, gt[1], gt[2], -0.04);
      toeOut(L[0], -0.2); toeOut(L[1], 0.12);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.8 - 0.06, 0, 0.02); sk.FR.rotation.set(Math.min(0, rt) * 0.8 - 0.06, 0, -0.02);
      sk.BL.rotation.set(Math.max(0, lt) * 0.5 + 0.04, 0, 0.02); sk.BR.rotation.set(Math.max(0, rt) * 0.5 + 0.04, 0, -0.02);
      girdle.rotation.set(0, 0, 0);
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      // the staff (left): stood on its foot before him and out to the left, the light over his head; lifted and struck down; leaned
      // after the bell
      sD.set(-0.04, -1, -0.05 - 0.06 * Math.sin(wk) * mv).normalize(); sG.set(0.3, sy - 0.02 + 0.04 * Math.sin(wk * 2) * mv, 0.28 + 0.05 * Math.sin(wk) * mv);
      sG.y += 0.12 * strike; sG.z += 0.06 * plant;
      blendK(sG, sD, sG, sD, aG.set(0.24, sy + 0.04, 0.36), aD.set(0.12, -1, -0.32), down);
      hold(J, staff, sG, sD, F0);
      grip(Lf, P, 0, pole.set(0.45, -0.5, -0.8));
      // the bell (right): hung at his side; raised over his head and swung side to side; flung down before him
      aG.set(-0.22, sy - 0.22 + 0.03 * Math.sin(wk) * mv, 0.17); aD.set(0.05, -1, 0.15);
      bG.set(-0.32, sy + T + 0.48, 0.22 + 0.04 * sw3); bD.set(0.85 * sw3, -1, 0.25);
      blendK(cG, cD, aG, aD, bG, bD, call * (1 - down));
      bG.set(-0.14, sy + T * 0.3, 0.5); bD.set(-0.1, -0.5, 1);
      blendK(cG, cD, cG, cD, bG, bD, down);
      hold(J, bell, cG, cD, tmp.set(0, 0, 1));
      grip(R, P, 0, pole.set(-0.3 - 0.5 * call, -0.4 + 0.5 * call, -1 + 0.6 * call));
      // the clapper lags the swing; the flame leans away from how the staff moves
      const cv = -sw3 * 0.9 - fling * 0.5 + 0.08 * Math.sin(t * 2.3) * mv;
      st.cv = dt ? U.damp(st.cv, cv, 14, dt) : cv; clap.rotation.set(0, 0, st.cv);
      const sv = -0.3 * mv - 0.5 * (strike + down) + 0.06 * Math.sin(t * 7.1);
      st.cs = dt ? U.damp(st.cs, sv, 8, dt) : sv; flame.rotation.set(st.cs, 0, 0.05 * Math.sin(t * 5.3));
      fl0.scale.set(1, 0.9 + 0.12 * Math.sin(t * 13) * Math.sin(t * 7.7), 1);
    }
    function die(k) {
      // down onto his knees, then over on his side; the staff falls the other way, its light out; the bell rolls from his hand
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * 0.3, 0, k2 * PI * 0.46); root.position.set(-k2 * 0.25, k2 * 0.15, 0);
      const hy = lerp(hy0, hy0 - 0.45, k1) + 0.2 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.32, 0.65, k1) * (1 - k2 * 0.5), 0, 0); head.rotation.set(0.3 * k1, 0.5 * k2, 0); hood.rotation.copy(head.rotation);
      step(L[0], P, hy, -0.15 * k1, 0, 0.4 * k1, 0); step(L[1], P, hy, -0.05 * k1, 0, 0.4 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.7; l.kn.rotation.x *= 1 - k2 * 0.6; }
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.3 * k2, 0, A.s * (0.15 + 0.4 * k2)); A.el.rotation.set(-0.4 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      staff.visible = bell.visible = k < 0.3; flameM.emissiveIntensity = 2.2 * (1 - k);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.34, r: 0.42, fa, core: { r: 0.18, o: V(0, hy0 + 0.25, 0) },
      hits: [{ n: head, r: 0.125, part: 'head', o: V(0, 0.17, 0.0) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.52, 0.0) }, { n: hips, r: 0.19, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [cloth, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); staff.visible = bell.visible = true; flameM.emissiveIntensity = 2.2;
        pose(a, dt, phase(st, a, dt, 9, false));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ================================================================ 亡霊の槍兵
  // A quilted linen coat gone grey-brown with earth and old stains, a breastplate and morion black with age and rust, bright only
  // where they are scraped; hose rotted to rags, boots to the knee. The dead face grey-blue under the brim
  X.PLANCOL.pikeman = { skin: '#6a7070', sec: '#2a2622', rough: 0.85, blood: 0x2a2a20, tex: 'skin' };
  const PPK = { hipY: 0.93, hipX: 0.088, L1: 0.45, L2: 0.44, ank: 0.074, spY: 0.1, T: 0.49, shX: 0.175, A1: 0.32, A2: 0.28, g: 0.88, gn: 0.84, hs: 1.05, hd: 1.0, gripY: 0.098, nz: 0.02 };
  const LIN = [0.3, 0.27, 0.22], STAIN = [0.16, 0.12, 0.09], RSTEEL = [0.12, 0.115, 0.11], RHI = [0.52, 0.48, 0.42], RUST = [0.3, 0.15, 0.07], DSKIN = [0.29, 0.31, 0.32];
  const PIKE0 = 0.4, PIKE1 = 1.68;
  const linen = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 10 + seed, y * 10, z * 10), m = 0.82 + 0.35 * n, sn = c01((fbm(x * 4 + seed, y * 4 + 7, z * 4) - 0.5) * 3.5), mud = c01((-0.25 - y) * 3) * (0.6 + 0.4 * n);
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(LIN[i] * m, STAIN[i], sn * 0.7), STAIN[i] * 0.8, mud);
  };
  // old steel: black, rust in patches and in the hollows, bright on the edges and ridges (sculptM adds those)
  const rsteel = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 18 + seed, y * 18, z * 18), r = c01((fbm(x * 7 + seed, y * 7 + 3, z * 7) - 0.48) * 3.5), k = 0.8 + 0.4 * n;
    for (let i = 0; i < 3; i++) o[i] = lerp(RSTEEL[i] * k, RUST[i] * (0.7 + 0.5 * n), r * 0.75);
  };
  const dents = (S, d, x, y, z, list) => { for (const c of list) d = S.smax(d, -S.sph(x, y, z, c[0], c[1], c[2], c[3]), 0.02); return d; };
  const pikeGeo = () => gk('e_pikeman', () => {
    const P = PPK, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the coat: quilted in diamonds, thick, standing collar
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.03 - 0.0035 * (Math.abs(Math.sin(a * 5 + y * 18)) + Math.abs(Math.sin(a * 5 - y * 18)));
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.84, -0.01, 0, T + 0.08, -0.008, 0.095, 0.08), 0.025);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.9, 0.004, 0, T + 0.14, 0.004, 0.06, 0.062), 0.008);
      return d;
    }, [-0.28, -0.12, -0.21], [0.28, T + 0.12, 0.21], 0.0162, linen(1), 6);
    // the breastplate and back: a ridge down the front, a turned edge at the waist and about the arms, the plate cut away at the
    // shoulders (the coat shows there); dented
    Gm.plate = sculptM((x, y, z) => {
      const ax = Math.abs(x);
      let d = trunk(x, y, z) - 0.05;
      d -= 0.012 * c01(1 - ax * 18) * c01(z * 10) * c01((y - 0.02) * 4) * c01((T * 0.85 - y) * 6);
      d = S.smax(d, -S.sph(ax, y, z, P.shX + 0.04, T - 0.03, -0.0, 0.11), 0.012);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.78, 0.0, 0, T + 0.12, 0.004, 0.08, 0.075), 0.008);
      d = S.smax(d, 0.0 - y, 0.004);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.06, Math.abs(y - 0.01) - 0.016, 0.004), 0.006);
      return dents(S, d, x, y, z, [[0.08, T * 0.45, 0.16, 0.03], [-0.11, T * 0.25, 0.14, 0.025], [0.05, T * 0.7, -0.16, 0.03]]);
    }, [-0.33, -0.04, -0.25], [0.33, T + 0.1, 0.27], 0.0189, rsteel(2), 10, RHI, 7);
    // the tassets: a plate over each thigh hung from the waist
    Gm.tasset = sculptM((x, y, z) => {
      const r = 0.12;
      let d = S.smax(Math.abs(Math.hypot(x, z + 0.03) - r) - 0.008, Math.abs(y + 0.12) - 0.12, 0.004);
      d = S.smax(d, -z + 0.0 - 0.02, 0.006);
      d = S.smax(d, Math.abs(x) - 0.09, 0.006);
      for (let i = 1; i < 3; i++) d = S.smin(d, S.smax(Math.abs(Math.hypot(x, z + 0.03) - r - 0.007) - 0.004, Math.abs(y + i * 0.08) - 0.006, 0.002), 0.003);
      return d;
    }, [-0.12, -0.26, -0.05], [0.12, 0.02, 0.15], 0.0128, rsteel(3), 12, RHI, 6);
    // the coat's skirts to above the knee, ragged, in four
    const skirt = (a0, a1, seed) => paint(sheetF((u, v, o) => {
      const a = lerp(a0, a1, u), rag = 0.05 * vn(a * 9 + seed, 3, 1) * v, r = lerp(0.17, 0.25, v) + 0.012 * Math.sin(a * 8 + seed) * v;
      o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.06, -0.42 + rag, v); o[2] = Math.cos(a) * r * 0.92;
    }, 8, 6, 0.016), linen(seed + 3), 6);
    Gm.skFR = skirt(-0.03, -1.6, 1); Gm.skFL = skirt(1.6, 0.03, 2); Gm.skBR = skirt(-1.55, -3.14, 3); Gm.skBL = skirt(3.14, 1.55, 4);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.024, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0189, linen(5), 6);
    // the sleeves quilted and puffed, the hands bare and dead
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.03 - 0.004 * Math.abs(Math.sin(y * 40)), [-0.12, -P.A1 - 0.08, -0.12], [0.12, 0.1, 0.12], 0.0146, linen(6), 6);
    Gm.sleeveF = sculpt((x, y, z) => { const d = fa(x, y, z) - 0.022 - 0.003 * Math.abs(Math.sin(y * 45)); return S.smax(d, -(y + P.A2 - 0.035), 0.004); }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0134, linen(7), 6);
    const skCol = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), m = vn(x * 90, y * 90, z * 90), k = 0.8 + 0.3 * n - (m > 0.7 ? 0.2 : 0); o[0] = DSKIN[0] * k; o[1] = DSKIN[1] * k; o[2] = DSKIN[2] * k; };
    Gm.handR = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.21, -0.07], [0.09, 0.03, 0.08], 0.0067, skCol, 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => { const d = th(x, y, z) - 0.012 - 0.003 * Math.sin(y * 40 + x * 30); return S.smax(d, -S.sph(x, y, z, 0.03, -P.L1 * 0.6, 0.05, 0.03), 0.01); }, [-0.12, -P.L1 - 0.08, -0.12], [0.12, 0.07, 0.12], 0.0189, hue([0.24, 0.14, 0.11], 0.25, 14, 8, () => 0.3), 6);
    // boots to the knee, the tops turned down
    Gm.boot = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.02; d = S.smin(d, S.smax(sh(x, y, z) - 0.034, Math.abs(y + 0.04) - 0.045, 0.006), 0.008); return S.smax(d, y - 0.02, 0.006); }, [-0.11, -P.L2 - 0.03, -0.11], [0.11, 0.06, 0.11], 0.0162, hue([0.13, 0.1, 0.075], 0.25, 18, 9, () => 0.25), 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.014, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.25], 0.0115, hue([0.13, 0.1, 0.075], 0.25, 18, 10, () => 0.35), 8);
    // the dead face: sunk, the jaw hanging, grey-blue
    const hd = headFn(P, { gaunt: 1.0, gape: 0.5 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.16], 0.0085, (x, y, z, nx, ny, nz, o) => {
      skCol(x, y, z, nx, ny, nz, o);
      if (Math.abs(Math.abs(x) - 0.031) < 0.021 && Math.abs(y - 0.174) < 0.018 && z > 0.065) { o[0] *= 0.25; o[1] *= 0.22; o[2] *= 0.22; }
      if (Math.abs(y - 0.105) < 0.016 && z > 0.07 && Math.abs(x) < 0.025) { o[0] *= 0.3; o[1] *= 0.25; o[2] *= 0.25; }
    }, 12);
    // the morion: a high dome, a comb standing from it front to back, the brim drawn up to points before and behind; a strap
    Gm.helm = sculptM((x, y, z) => {
      let d = S.smax(S.ell(x, y, z, 0, 0.215, -0.012, 0.102, 0.105, 0.118), -(y - 0.17), 0.006);
      d = S.smin(d, S.smax(Math.abs(x) - 0.009, S.ell(x, y, z, 0, 0.225, -0.012, 1, 0.155, 0.135), 0.004), 0.01);
      const yb = 0.175 + 0.13 * Math.pow(Math.abs(z + 0.012) / 0.23, 2.2) - 0.012 * Math.pow(Math.abs(x) / 0.16, 2);
      const br = S.smax(Math.abs(y - yb) - 0.008, (Math.hypot(x / 0.155, (z + 0.012) / 0.235) - 1) * 0.15, 0.004);
      d = S.smin(d, br, 0.012);
      d = S.smin(d, S.tor(x, y, z, 0, 0.178, -0.012, 0, 1, 0, 0.1, 0.006), 0.004);
      return dents(S, d, x, y, z, [[0.06, 0.31, 0.05, 0.03], [-0.08, 0.27, -0.07, 0.025]]);
    }, [-0.18, 0.13, -0.27], [0.18, 0.4, 0.25], 0.0098, rsteel(4), 12, RHI, 7);
    Gm.strap = sculpt((x, y, z) => S.smax(Math.abs(S.ell(x, y, z, 0, 0.14, 0.01, 0.085, 0.11, 0.09)) - 0.004, Math.abs(z - 0.01 + 0.25 * (y - 0.1)) - 0.012, 0.003), [-0.1, 0.0, -0.08], [0.1, 0.19, 0.12], 0.0054, hue([0.18, 0.12, 0.08], 0.25, 30, 11), 10);
    // the half-pike (its rear grip at the origin, the head along -y): an ash pole gone grey, a leaf of iron on a socket, two langets
    // nailed down the pole; an iron shoe at the butt (+y)
    Gm.pole = paint(cmerge([xf(new THREE.CylinderGeometry(0.0165, 0.018, PIKE0 + PIKE1 - 0.22, 7, 1), [0, (PIKE0 - (PIKE1 - 0.22)) / 2, 0])]), hue([0.3, 0.26, 0.21], 0.3, 6, 12), 6);
    Gm.pikeHead = sculptM((x, y, z) => {
      const y0 = -PIKE1 + 0.22, u = c01((y0 - y) / 0.22), w = 0.036 * Math.sin(Math.pow(u, 0.7) * PI) * (1 - 0.25 * u);
      let d = S.smax(S.box(x, y, z, 0, y0 - 0.11, 0, w, 0.11, 0.006 + 0.01 * c01(1 - Math.abs(x) / 0.036), 0.002), Math.abs(x) - w, 0.002);
      d = S.smin(d, S.cone(x, y, z, 0, y0 + 0.06, 0, 0, y0 - 0.01, 0, 0.022, 0.014), 0.008);
      for (const s of [-1, 1]) d = S.smin(d, S.box(x, y, z, s * 0.018, y0 + 0.2, 0, 0.004, 0.16, 0.007, 0.002), 0.004);
      d = S.smin(d, S.cap(x, y, z, 0, PIKE0 - 0.05, 0, 0, PIKE0 + 0.01, 0, 0.021), 0.006);
      return d;
    }, [-0.05, -PIKE1 - 0.03, -0.03], [0.05, PIKE0 + 0.05, 0.03], 0.0061, rsteel(5), 14, RHI, 6);
    return named(Gm);
  });
  B.pikeman = function (root, M) {
    const P = PPK, Gm = pikeGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.7 }), cloth = mkMat(M, { roughness: 1 }, 'linen'), hide = mkMat(M, { roughness: 0.75 }, 'leather');
    const steel = mkMat(M, { roughness: 0.55, metalness: 0.7 }, 'castIron'), wood = mkMat(M, { roughness: 0.85 }, 'walnut');
    M.eye.emissiveIntensity = Math.min(M.eye.emissiveIntensity || 1, 0.8);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, cloth); put(spine, Gm.plate, steel); put(hips, Gm.seat, cloth);
    const tas = [joint(hips, -0.1, -0.0, 0.03), joint(hips, 0.1, -0.0, 0.03)]; for (const q of tas) put(q, Gm.tasset, steel);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], cloth); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'e_psu'), cloth); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'e_psf'), cloth); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.helm, steel); put(head, Gm.strap, hide);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.012, 0, 0, 0, 0.0068); }
    const pike = joint(spine, 0, 0, 0); put(pike, Gm.pole, wood); put(pike, Gm.pikeHead, steel);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0 };
    const fa = { vy: 0, blood: 0x2a2a20 };
    const pole = V(), pG = V(), pD = V(), aG = V(), aD = V(), bG = V(), bD = V(), tg = V(), tmp = V(), F0 = V(0, 0, 1);
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the charge: the pike brought down off the shoulder to level at the hip (..0.5 of the wind), the weight back on the rear foot
      // and the body low (..1); run down the lane behind the point; pulled up after, the point dipping
      const lower = ph === 1 ? seg(w, 0, 0.5) : 0, set = ph === 1 ? seg(w, 0.45, 1) : 0, run = ph === 2 ? 1 : 0;
      const rec = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.6) : 0;
      const level = Math.max(lower, run, rec), dip = rec * Math.sin(c01(st.rT / 0.6) * PI);
      // carried at the slope on the shoulder walking; stood upright beside him at rest
      const carry = mv * (1 - level), rest = (1 - mv) * (1 - level);
      const sw = gait(wk, (0.6 + 0.75 * run) * mv * (1 - set * (1 - run)), 0.07 + 0.06 * run);
      const bob = Math.cos(wk * 2) * (0.016 + 0.02 * run) * mv, breath = Math.sin(t * 0.9);
      const hy = hy0 - 0.02 + bob - fl * 0.04 + breath * 0.003 - 0.1 * set * (1 - run) - 0.07 * run - 0.03 * rec;
      hips.position.set(0, hy, -0.06 * set * (1 - run) + 0.05 * run);
      hips.rotation.set(0, Math.sin(wk) * 0.06 * mv * (1 - run * 0.5) + 0.3 * level * (1 - run * 0.3), Math.sin(wk) * 0.03 * mv);
      spine.rotation.set(0.06 + 0.04 * mv + 0.12 * lower - 0.05 * set * (1 - run) + 0.32 * run - 0.1 * rec - fl * 0.3 + breath * 0.01, -0.22 * level * (1 - run * 0.3), 0);
      head.rotation.set(-0.06 - 0.08 * level - 0.22 * run + fl * 0.25 + Math.sin(t * 0.45) * 0.03 * (1 - mv), -0.1 * level + Math.sin(t * 0.29) * 0.18 * (1 - mv) * (1 - level), 0);
      const stg = 1 - mv;
      step(L[1], P, hy, sw[3] + 0.08 * stg + 0.22 * set * (1 - run), sw[4], sw[5], 0.05);
      step(L[0], P, hy, sw[0] - 0.06 * stg - 0.28 * set * (1 - run), sw[1], sw[2], -0.05);
      toeOut(L[0], -0.18 - 0.3 * set * (1 - run)); toeOut(L[1], 0.08);
      tas[0].rotation.set(Math.min(0, L[0].hip.rotation.x) * 0.8, 0, -0.05); tas[1].rotation.set(Math.min(0, L[1].hip.rotation.x) * 0.8, 0, 0.05);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.85, 0, 0.03); sk.FR.rotation.set(Math.min(0, rt) * 0.85, 0, -0.03);
      sk.BL.rotation.set(Math.max(0, lt) * 0.6 + 0.08 * run, 0, 0.03); sk.BR.rotation.set(Math.max(0, rt) * 0.6 + 0.08 * run, 0, -0.03);
      settle(root);
      const R = arms[0], Lf = arms[1], sy = hy + P.spY;
      // the pike: stood on its butt at rest (the right hand high on it); at the slope on the right shoulder walking; level at the hip,
      // the right hand at the butt end and the left before it, for the charge
      aD.set(0.03, 1, 0.06).normalize(); aG.set(-0.3, PIKE0 + 0.01, 0.2);
      bD.set(-0.12, 0.72, -0.68).normalize(); bG.set(-0.2, sy + T * 0.55, 0.16 + 0.03 * Math.sin(wk) * mv);
      blendK(pG, pD, aG, aD, bG, bD, carry / Math.max(1e-3, carry + rest));
      bD.set(0.04, -0.05 + 0.05 * set - 0.35 * dip, 1).normalize(); bG.set(-0.2, sy - 0.04 + 0.04 * run, 0.04 + 0.05 * run - 0.06 * set * (1 - run));
      blendK(pG, pD, pG, pD, bG, bD, level);
      if (fl > 0) pG.y += fl * 0.04;
      hold(J, pike, pG, pD, F0);
      const sR = 0.55 * rest / Math.max(1e-3, rest + carry) * (1 - level);
      grip(R, P, sR, level > 0.5 ? pole.set(-0.6, -0.8, -0.3) : pole.set(-0.7, -0.3, -0.5));
      // the left: free at his side, swung as he walks; on the pike before the right as it comes down
      hangFree(J, Lf, P, 0.58, tg, 0.1, -Math.sin(wk) * 0.14 * mv);
      if (level > 0.02) { tmp.copy(_gp).addScaledVector(_gd, 0.55); tg.lerp(tmp, sm(c01(level * 1.4))); }
      if (level > 0.6) reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.7, -0.6, -0.2), _gd, 0);
      else reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.25, -0.2, -1), null, 0.2);
    }
    function die(k) {
      // down on his knees, then on his face; the pike falls from his hands
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * PI * 0.47, 0, -0.12 * k2); root.position.set(0, k2 * 0.2, k2 * 0.3);
      const hy = lerp(hy0, hy0 - 0.45, k1) + 0.42 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.06, 0.5, k1) * (1 - k2), 0, 0); head.rotation.set(0.3 * k1 * (1 - k2) - 0.3 * k2, 0.6 * k2, 0);
      step(L[0], P, hy, -0.15 * k1, 0, 0.4 * k1, 0); step(L[1], P, hy, -0.05 * k1, 0, 0.4 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.85; l.kn.rotation.x *= 1 - k2 * 0.8; }
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.2 * k2, 0, A.s * (0.15 + 0.3 * k2)); A.el.rotation.set(-0.4 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      pike.visible = k < 0.3;
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.36, r: 0.45, fa, core: { r: 0.2, o: V(0, hy0 + 0.25, 0) },
      hits: [{ n: head, r: 0.13, part: 'head', o: V(0, 0.19, 0.0) }, { n: spine, r: 0.22, part: 'body', o: V(0, T * 0.52, 0.02) }, { n: hips, r: 0.19, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.17, -0.17], backY: T * 0.6 },
      mats: [cloth, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); pike.visible = true;
        pose(a, dt, phase(st, a, dt, 9, false));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- who wears which (their plan stays: the skills, and the rest keyed on it)
  const LOOK = { ff_sentinel: 'sentinel', ff_vulture: 'vulture', ff_gravecaller: 'sexton', ff_pikeman: 'pikeman' };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
})();
