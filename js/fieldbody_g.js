'use strict';
// Bodies of their own for three of fieldfoes.js's foes of the foundry, the sanctum and the sea of pillars (they wore the ogre's,
// the gargoyle's and the shaman's):
//   溶鉄の巨人 a hunched giant of slag run out of the furnace and set: a black crust, pitted and ash-grey on what faces up, thick and
//             ropy over the front (where it turns a blade), split over the back and the joints where the iron under it still runs;
//             the right arm a great club of it ending in a fist like a pig of iron, an iron hoop fused round it, scrap bars set in its back
//   天使像     a funeral angel of white marble, less than a man's height, come off a temple's edge: a long robe gathered under the breast,
//             great feathered wings of stone, a calm worn face; streaked grey where the rain ran, lichen in the folds, chips off the edges
//   石の手     a tall thin priest come up from under the pillars in a black robe heavy with water: his right arm stone from the shoulder,
//             basalt in columns as the pillars are, its hand a great one; a staff of black driftwood in the left
// The frame and its ways (reaching, stepping) are fieldbody_c.js's (X.HB); what they do is fieldfoes.js's: the poses read only what
// every screen has of a foe (atk, wind, how it moves), so a guest's copy moves as the host's does.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB;
  if (!H) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, HAND, handFn, headFn, EYE, eyeGeo, flipU, reach, step, gait, toSpine, dirToSpine, phase, settle } = H;
  const SS = () => G.GFX.S, PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const named = (Gm) => { for (const k in Gm) { const g = Gm[k]; if (g && g.isBufferGeometry) g.name = k; } return Gm; };
  const hsh = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
  const dmp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- making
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
  // worked iron: dark in the body, bright where an edge is worn (e: 0..1 how near an edge), rust where neither
  const iron = (c, hi, e, seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 30 + seed, y * 30, z * 30), k = 0.78 + 0.4 * n, w = c01(e(x, y, z)), r = c01((vn(x * 14 + seed, y * 14, z * 14) - 0.55) * 3) * (1 - w);
    o[0] = lerp(lerp(c[0] * k, hi[0], w), 0.3, r * 0.6); o[1] = lerp(lerp(c[1] * k, hi[1], w), 0.16, r * 0.6); o[2] = lerp(lerp(c[2] * k, hi[2], w), 0.09, r * 0.6);
  };
  // A tool's group hangs from the spine with its grip (the origin) at g, its haft (-y) along d, its face (+z) toward f (root space)
  const _gp = V(), _gd = V(), _gf = V(), _gx = V(), _gy = V(), _gm = new THREE.Matrix4(), _hp = V();
  function hold(J, tool, g, d, f) {
    _gp.copy(g); toSpine(J, _gp); _gd.copy(d).normalize(); dirToSpine(J, _gd); _gf.copy(f); dirToSpine(J, _gf);
    _gy.copy(_gd).negate(); _gf.addScaledVector(_gy, -_gf.dot(_gy)); if (_gf.lengthSq() < 1e-6) _gf.set(0, 0, 1); _gf.normalize(); _gx.crossVectors(_gy, _gf);
    _gm.makeBasis(_gx, _gy, _gf); tool.quaternion.setFromRotationMatrix(_gm); tool.position.copy(_gp);
  }
  // a hand on the haft s along it from the grip (after hold)
  function grip(A, P, s, pole) { _hp.copy(_gp).addScaledVector(_gd, s); reach(A, P, _hp.x, _hp.y, _hp.z, pole, _gd, 0); }
  // a leg hanging from the hip (no floor under it): the thigh swung th (+: back), the knee bent kn, the foot's toes down by an
  const dangle = (Lg, th, kn, an, fx) => { Lg.hip.rotation.set(th, 0, fx || 0); Lg.kn.rotation.set(kn, 0, 0); Lg.an.rotation.set(an, 0, -(fx || 0)); };
  const toeOut = (Lg, a) => { Lg.an.rotation.y = a; };
  // a point given in the root's space, into the spine's (for a hand put on the floor or a knee)
  const rootPt = (J, out, x, y, z) => toSpine(J, out.set(x, y, z));

  // ================================================================ 溶鉄の巨人
  // The crust: black slag, glassy and pitted, ash settled grey on what faces up, rust-brown where the iron in it has weathered;
  // scorched red-brown along the lips of its splits. The splits are cut right through it to the molten body under it (a second,
  // smaller shape of each part, lit from within): wide over the back and the joints, closed over the front
  X.PLANCOL.slaggiant = { skin: '#2a2624', sec: '#1a1816', rough: 0.95, blood: 0x2a1408, tex: 'rock' };
  const PSL = { hipY: 1.2, hipX: 0.3, L1: 0.55, L2: 0.52, ank: 0.12, spY: 0.2, T: 1.0, shX: 0.66, A1: 0.66, A2: 0.64, g: 1, gn: 1, hs: 1, hd: 1, gripY: 0.28, nz: 0.3 };
  const SLAG = [0.27, 0.255, 0.24], ASH = [0.6, 0.57, 0.53], OXID = [0.3, 0.15, 0.07], SCORCH = [0.5, 0.2, 0.07];
  // the splits: the lines where a noise crosses its middle, w wide (k: how open here, 0..1)
  const split = (x, y, z, s) => Math.abs(vn(x * 3.1 + s, y * 3.1 - s * 0.7, z * 3.1 + s * 0.3) - 0.5);
  const carve = (S, d, x, y, z, k, s) => (k <= 0.01 ? d : S.smax(d, -Math.max((split(x, y, z, s) - 0.16 * k) * 0.22, -d - 0.075), 0.012));
  const slagCol = (seed, open) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 6 + seed, y * 6, z * 6), m = 0.78 + 0.5 * n, pore = vn(x * 45 + seed, y * 45, z * 45) > 0.74 ? 0.45 : 1;
    const ash = c01((ny - 0.15) * 1.8) * (0.45 + 0.55 * vn(x * 9, y * 9 + seed, z * 9)), ox = c01((vn(x * 5 + seed, y * 5, z * 5) - 0.6) * 3) * 0.7;
    const k = open ? c01(open(x, y, z)) : 0, lip = k > 0.01 ? c01(1 - (split(x, y, z, seed) - 0.16 * k) / 0.09) * k : 0;
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(SLAG[i] * m, OXID[i], ox), ASH[i], ash), SCORCH[i], lip * 0.85) * pore;
  };
  // the molten body under the crust: yellow-white at the heart of a split, falling to orange
  const meltCol = (x, y, z, nx, ny, nz, o) => { const n = vn(x * 7, y * 7, z * 7); o[0] = 1; o[1] = 0.55 + 0.3 * n; o[2] = 0.2 + 0.15 * n; };
  // the slow ropes of a flow set hard (on the front): ridges across, a little wavering
  const ropes = (x, y, z, s) => 0.014 * Math.sin(y * 26 + 3.5 * vn(x * 2 + s, y * 2, z * 2) + x * 3);
  const lumpy = (x, y, z, s, a) => a * ((vn(x * 3.5 + s, y * 3.5, z * 3.5) - 0.5) + 0.35 * (vn(x * 10 + s, y * 10, z * 10) - 0.5));
  const slagGeo = () => gk('g_slag', () => {
    const P = PSL, S = SS(), Gm = {}, T = P.T, HI = [0.42, 0.4, 0.37];
    // one part: its crust (split where open() says) and the molten body inside it
    const part = (name, base, b0, b1, cell, open, seed, inner) => {
      Gm[name] = sculptE((x, y, z) => carve(S, base(x, y, z), x, y, z, open(x, y, z), seed), b0, b1, cell, slagCol(seed, open), 3, HI, 4);
      if (inner !== false) Gm[name + 'M'] = sculpt((x, y, z) => base(x, y, z) + 0.05, b0, b1, cell * 1.9, meltCol, 2);
    };
    // the trunk: a great hunched mass, the right shoulder the higher and broader, the back humped; the front a thick shield of
    // crust in ropes (closed), the back and the shoulders' tops split open
    const trunk = (x, y, z) => {
      const ax = Math.abs(x), r = x < 0 ? 1.14 : 1;
      let d = S.ell(x, y, z, 0, T * 0.56, 0.02, 0.52, T * 0.46, 0.38);
      d = S.smin(d, S.ell(ax, y, z, P.shX - 0.04, T - 0.02 + (x < 0 ? 0.04 : 0), -0.04, 0.29 * r, 0.25 * r, 0.3 * r), 0.15);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.84, -0.18, 0.46, 0.32, 0.32), 0.12);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.14, 0.06, 0.38, 0.26, 0.31), 0.12);
      d = S.smin(d, S.ell(ax, y, z, 0.24, T * 0.64, 0.22, 0.22, 0.24, 0.13), 0.08);
      d += lumpy(x, y, z, 1, 0.045) - ropes(x, y, z, 1) * c01(z * 5);
      return d;
    };
    const openT = (x, y, z) => Math.max(0.3, c01(0.5 - z * 3.2) + c01((y - T * 0.95) * 4) * 0.6);
    part('trunk', trunk, [-1.0, -0.36, -0.62], [1.0, T + 0.42, 0.58], 0.037, openT, 1);
    // scrap set in the slag as it ran: two iron bars out of the hump, bent back, their ends cut
    {
      const bars = [[[-0.2, T * 0.85, -0.4], [-0.3, T * 1.0, -0.64], [-0.44, T * 1.03, -0.74]], [[0.25, T * 0.7, -0.42], [0.36, T * 0.82, -0.68]]];
      const L = [];
      for (const b of bars) for (let i = 0; i + 1 < b.length; i++) {
        const a = V(...b[i]), c = V(...b[i + 1]), m = a.clone().add(c).multiplyScalar(0.5), dir = c.clone().sub(a), len = dir.length(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), e = new THREE.Euler().setFromQuaternion(q);
        L.push(xf(new THREE.CylinderGeometry(0.028, 0.028, len + 0.03, 6, 1), [m.x, m.y, m.z], [e.x, e.y, e.z]));
      }
      Gm.bars = paint(cmerge(L), iron([0.16, 0.13, 0.11], [0.5, 0.42, 0.36], (x, y, z) => (z < -0.62 ? 0.6 : 0.1), 7), 20);
    }
    part('pelvis', (x, y, z) => { let d = S.ell(x, y, z, 0, 0.06, 0.0, 0.42, 0.26, 0.32); d = S.smin(d, S.ell(Math.abs(x), y, z, P.hipX, -0.05, 0, 0.21, 0.22, 0.24), 0.08); return d + lumpy(x, y, z, 2, 0.05); },
      [-0.6, -0.34, -0.42], [0.6, 0.36, 0.42], 0.036, (x, y, z) => 0.5 + c01(-z * 3), 2);
    // the head: small for him and low, sunk into the front of the shoulders; a shelf of brow over two splits where the eyes are,
    // a jaw like a slab
    Gm.head = sculptE((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.1, -0.03, 0.25, 0.15, 0.22);
      d = S.smin(d, S.box(x, y, z, 0, 0.165, 0.12, 0.24, 0.045, 0.1, 0.03), 0.05);
      d = S.smin(d, S.ell(x, y, z, 0, -0.01, 0.07, 0.21, 0.1, 0.17), 0.07);
      d = S.smax(d, -S.box(ax, y, z, 0.09, 0.11, 0.2, 0.06, 0.014, 0.08, 0.01), 0.012);
      return d + lumpy(x, y, z, 3, 0.03);
    }, [-0.32, -0.16, -0.3], [0.32, 0.38, 0.36], 0.019, slagCol(3), 4, [0.42, 0.4, 0.37], 5);
    // the arms: the right a club of slag, thick from the shoulder and swelling to a fist the size of an anvil, a hoop of iron fused
    // round its forearm; the left as a giant's should be. Split open behind and at the elbow, closed over the knuckles
    const openA = (x, y, z) => c01(0.4 - z * 3.5) + c01(0.12 - Math.abs(y) * 2) * 0.8;
    part('upperR', (x, y, z) => { let d = S.cone(x, y, z, 0, 0.02, 0, 0, -P.A1, 0, 0.3, 0.23); d = S.smin(d, S.ell(x, y, z, 0, -0.08, 0, 0.34, 0.28, 0.31), 0.08); return d + lumpy(x, y, z, 4, 0.06); },
      [-0.44, -P.A1 - 0.28, -0.44], [0.44, 0.38, 0.44], 0.034, openA, 4);
    const fistR = (x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -P.A2 + 0.05, 0.02, 0.22, 0.3);
      d = S.smin(d, S.ell(x, y, z, 0, -P.A2 - 0.1, 0.04, 0.36, 0.31, 0.35), 0.1);
      d = S.smin(d, S.ell(x, y, z, 0.02, -P.A2 - 0.27, 0.13, 0.3, 0.14, 0.24), 0.07);
      for (let i = 0; i < 4; i++) d = S.smin(d, S.sph(x, y, z, -0.18 + i * 0.12, -P.A2 - 0.36, 0.24, 0.09), 0.04);
      return d + lumpy(x, y, z, 5, 0.05);
    };
    part('foreR', fistR, [-0.5, -P.A2 - 0.54, -0.48], [0.5, 0.32, 0.52], 0.033, (x, y, z) => c01(0.25 - z * 3) * c01((y + P.A2 * 0.9) * -1 + 0.6), 5);
    // iron still running off the fist: drops drawn out under the knuckles and the heel of it
    Gm.drips = paint(cmerge([[-0.16, 0.02, 0.07], [-0.02, 0.26, 0.09], [0.12, 0.18, 0.06], [0.2, -0.05, 0.05], [-0.25, -0.1, 0.05]].map((q, i) => xf(cmerge([new THREE.SphereGeometry(0.03, 6, 4), xf(new THREE.ConeGeometry(0.028, q[2] * 2, 6, 1), [0, -q[2], 0], [PI, 0, 0])]), [q[0], -P.A2 - 0.4, q[1]]))), meltCol, 10);
    Gm.hoop = paint(xf(new THREE.TorusGeometry(0.29, 0.036, 6, 20), [0, -P.A2 * 0.8, 0.02], [PI / 2 + 0.15, 0, 0.1]), iron([0.15, 0.12, 0.1], [0.55, 0.45, 0.38], (x, y, z) => (Math.abs(x) > 0.22 ? 0.5 : 0.15), 8), 20);
    part('upperL', (x, y, z) => { let d = S.cone(x, y, z, 0, 0.02, 0, 0, -P.A1, 0, 0.22, 0.17); d = S.smin(d, S.ell(x, y, z, 0, -0.08, 0, 0.25, 0.21, 0.24), 0.08); return d + lumpy(x, y, z, 6, 0.05); },
      [-0.34, -P.A1 - 0.22, -0.34], [0.34, 0.3, 0.34], 0.036, openA, 6);
    part('foreL', (x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -P.A2 + 0.04, 0.01, 0.17, 0.19);
      d = S.smin(d, S.ell(x, y, z, 0, -P.A2 - 0.06, 0.03, 0.2, 0.18, 0.2), 0.08);
      for (let i = 0; i < 4; i++) d = S.smin(d, S.cap(x, y, z, 0.12 - i * 0.075, -P.A2 - 0.12, 0.1, 0.13 - i * 0.08, -P.A2 - 0.3, 0.16, 0.05), 0.035);
      return d + lumpy(x, y, z, 7, 0.04);
    }, [-0.34, -P.A2 - 0.4, -0.34], [0.34, 0.26, 0.38], 0.034, (x, y, z) => c01(0.25 - z * 3), 7);
    // the legs: short, thick as pillars, split behind the knee; feet like poured lumps with toes in them
    part('thigh', (x, y, z) => S.cone(x, y, z, 0, 0.04, 0, 0, -P.L1, 0.01, 0.27, 0.21) + lumpy(x, y, z, 8, 0.05), [-0.36, -P.L1 - 0.26, -0.36], [0.36, 0.32, 0.36], 0.036, (x, y, z) => c01(0.2 - z * 3) + c01(0.15 - Math.abs(y + P.L1) * 3), 8);
    part('shin', (x, y, z) => S.cone(x, y, z, 0, 0.0, 0, 0, -P.L2 + 0.04, 0, 0.22, 0.25) + lumpy(x, y, z, 9, 0.05), [-0.34, -P.L2 - 0.24, -0.34], [0.34, 0.24, 0.34], 0.036, (x, y, z) => c01(0.1 - z * 3) * 0.8, 9);
    Gm.foot = sculptE((x, y, z) => {
      let d = S.ell(x, y, z, 0, -P.ank + 0.07, 0.09, 0.22, 0.11, 0.3); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.19), 0.08);
      for (let i = 0; i < 3; i++) d = S.smin(d, S.ell(x, y, z, -0.12 + i * 0.12, -P.ank + 0.06, 0.33, 0.07, 0.06, 0.08), 0.04);
      return S.smax(d + lumpy(x, y, z, 10, 0.03), -(y + P.ank), 0.02);
    }, [-0.32, -P.ank - 0.05, -0.32], [0.32, 0.22, 0.48], 0.032, slagCol(10), 3, [0.42, 0.4, 0.37], 4);
    return named(Gm);
  });

  B.slaggiant = function (root, M) {
    const P = PSL, Gm = slagGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const crust = coat(M.skin, 'rock', { roughness: 0.92 }), fe = mkMat(M, { roughness: 0.6, metalness: 0.65 }, 'castIron');
    const melt = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff5a14, emissiveIntensity: 1.6, roughness: 0.6 }); M.all.push(melt);
    { const lt = G.GFX.tex ? G.GFX.tex('lava') : null; if (lt) { melt.emissiveMap = lt.map; melt.emissive.set(0xff6a20); } }
    M.eye.emissiveIntensity = 1.4;
    const { hips, spine, head, arms, L } = J;
    head.position.set(0, T - 0.14, P.nz);
    const both = (j, k) => { put(j, Gm[k], crust); if (Gm[k + 'M']) put(j, Gm[k + 'M'], melt); };
    both(spine, 'trunk'); put(spine, Gm.bars, fe); both(hips, 'pelvis'); put(head, Gm.head, crust);
    for (const s of [-1, 1]) put(head, eyeGeo(), M.eye, s * 0.09, 0.11, 0.19, 0, 0, s * 0.12, [0.048, 0.009, 0.014]);
    const R = arms[0], Lf = arms[1];
    both(R.sh, 'upperR'); both(R.el, 'foreR'); put(R.el, Gm.hoop, fe); const drips = joint(R.el, 0, 0, 0); put(drips, Gm.drips, melt);
    both(Lf.sh, 'upperL'); both(Lf.el, 'foreL');
    for (const l of L) { both(l.hip, 'thigh'); both(l.kn, 'shin'); put(l.an, Gm.foot, crust); }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, pT: -1, aT: 9, hot: 0 };
    const fa = { vy: 0, blood: 0x2a1408 };
    const pole = V(), tg = V(), tq = V();
    function pose(a, dt) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, k = a.atk || 0, wk = a.walk || 0;
      // the blow is struck the moment the wind-up ends (fieldfoes.js slagslam): pT counts from then while atk holds, aT after it
      if (w > 0) { st.pT = -1; st.aT = 9; } else if (k > 0.01) { st.pT = st.pT < 0 ? 0 : st.pT + dt; st.aT = 0; } else { if (st.pT >= 0) { st.aT = 0; st.pT = -1; } st.aT += dt; }
      // the right arm hauled up and back over the shoulder, the body turned away (..0.7), held shaking; brought over and down onto
      // the floor before him (0.88..1), left there while the iron runs, the left hand braced on the knee; dragged up out of it
      const raise = w > 0 ? seg(w, 0, 0.7) : 0, quiver = w > 0.7 ? Math.sin(t * 33) * 0.012 : 0;
      const down = w > 0 ? seg(w, 0.86, 1) : st.pT >= 0 ? 1 : 0, rec = st.pT < 0 && w === 0 ? c01(1 - st.aT / 0.75) : 0;
      const jolt = st.pT >= 0 ? Math.sin(st.pT * 60) * 0.03 * c01(1 - st.pT / 0.3) : 0;
      const up = raise * (1 - down), bent = Math.max(down, rec), busy = Math.max(up, bent);
      const sw = gait(wk, 0.9 * mv * (1 - busy), 0.12);
      const bob = Math.abs(Math.sin(wk)) * 0.06 * mv, breath = Math.sin(t * 0.8);
      const hy = hy0 - 0.16 - bob + breath * 0.012 - fl * 0.05 + 0.06 * up - 0.12 * bent + jolt;
      hips.position.set(0, hy, -0.08 * up + 0.12 * bent);
      hips.rotation.set(0.12 * bent, Math.sin(wk) * 0.1 * mv - 0.22 * up + 0.12 * bent, Math.cos(wk) * 0.08 * mv + 0.04 * up);
      spine.rotation.set(0.46 + 0.05 * mv + breath * 0.025 - 0.6 * up + 0.48 * bent - fl * 0.22 + quiver + jolt, -Math.sin(wk) * 0.1 * mv - 0.38 * up + 0.2 * bent, -Math.cos(wk) * 0.07 * mv + 0.1 * up - 0.06 * bent);
      head.rotation.set(-0.42 + 0.35 * up - 0.12 * bent + fl * 0.2 + Math.sin(t * 0.45) * 0.04, 0.3 * up - 0.15 * bent + Math.sin(t * 0.23) * 0.22 * (1 - mv) * (1 - busy), 0);
      const stance = 1 - mv;
      // (the right leg is L[0]: drawn back as the arm goes up; the left set forward under the blow)
      step(L[0], P, hy, sw[0] - 0.16 * stance - 0.14 * up - 0.16 * bent, sw[1], sw[2], -0.14);
      step(L[1], P, hy, sw[3] + 0.12 * stance + 0.06 * up + 0.34 * bent, sw[4], sw[5], 0.14);
      toeOut(L[0], -0.38); toeOut(L[1], 0.3);
      settle(root);
      // the club arm: hung heavy before the knee, swung little as he walks
      const swing = Math.sin(wk + PI) * 0.18 * mv;
      tg.set(-0.62, -0.78 + breath * 0.02, 0.42 + swing);
      tg.lerp(tq.set(-0.38, T + 1.25 + quiver * 4, -0.42), up);
      if (bent > 0) { rootPt(J, tq, -0.12, 0.36, 1.14); tg.lerp(tq, bent); }
      reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.9, -0.1 + 0.7 * up, -0.5 + 0.3 * up), null, -0.25);
      // the left: hanging; thrown forward and out to balance him under the raised arm; pressed on the left knee in the blow
      tg.set(0.62, -0.62 + breath * 0.02, 0.28 - swing);
      tg.lerp(tq.set(0.82, T * 0.45, 0.62), up);
      if (bent > 0) { rootPt(J, tq, 0.42, 0.78, 0.52); tg.lerp(tq, bent); }
      reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.9, -0.2, -0.4), null, 0.3);
      // the iron in him burns brighter as he winds up and at the blow, dulls a little between breaths
      st.hot = dmp(st.hot, Math.max(up, 0.8 * bent), 4, dt); drips.visible = up < 0.25;
      melt.emissiveIntensity = 1.35 + 0.2 * Math.sin(t * 1.3) + 1.3 * st.hot;
    }
    function die(k) {
      // the legs give, he goes down on his knees and forward onto his face; the iron in him dulls and goes out
      const k1 = seg(k, 0, 0.4), k2 = seg(k, 0.3, 0.95);
      root.rotation.set(k2 * PI * 0.42, 0, -0.08 * k2); root.position.set(0, k2 * 0.3, k2 * 0.45);
      const hy = lerp(hy0, hy0 - 0.62, k1);
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.46, 0.85, k1) * (1 - k2 * 0.5), 0, 0); head.rotation.set(0.4 * k1, -0.5 * k2, 0.3 * k2);
      step(L[0], P, hy, -0.4 * k1, 0, 0.6 * k1, -0.08); step(L[1], P, hy, -0.3 * k1, 0, 0.6 * k1, 0.1);
      for (const A of arms) { A.sh.rotation.set(-0.5 * k1 - 0.9 * k2, 0, A.s * (0.25 + 0.4 * k2)); A.el.rotation.set(-0.3 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      melt.emissiveIntensity = 1.4 * (1 - k) * (1 - k);
    }
    const model = {
      J, h: 3.0, r: 0.95, fa, core: { r: 0.5, o: V(0, hy0 + 0.5, 0.05) },
      hits: [{ n: head, r: 0.28, part: 'head', o: V(0, 0.13, 0.04) }, { n: spine, r: 0.62, part: 'body', o: V(0, T * 0.55, 0.02) }, { n: hips, r: 0.48, part: 'body', o: V(0, 0.02, 0) },
        { n: L[0].hip, r: 0.25, part: 'body', o: V(0, -P.L1 * 0.6, 0) }, { n: L[1].hip, r: 0.25, part: 'body', o: V(0, -P.L1 * 0.6, 0) }],
      orn: { head, back: spine, backZ: [-0.3, -0.3], backY: T * 0.8 },
      mats: [fe, melt],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt);
      },
      die(e) { die(c01(e.deathT / 1.3)); },
    };
    return model;
  };

  // ================================================================ 天使像
  // White marble gone grey: dark streaks down every face where the rain ran, a crust of grime in the hollows, grey-yellow lichen on
  // what faces up, a faint grey vein through it; the edges of the feathers and the folds chipped. Made at a man's measure and stood
  // in the air at three quarters of it (AS); its feet hang under the hem, it flies on its wings
  X.PLANCOL.angelstat = { skin: '#d8d2c6', sec: '#8a857c', rough: 0.55, blood: 0xb8b2a6, tex: 'rock' };
  const PA = { hipY: 0, hipX: 0.082, L1: 0.44, L2: 0.43, ank: 0.07, spY: 0.1, T: 0.48, shX: 0.163, A1: 0.3, A2: 0.26, g: 0.8, gn: 0.78, hs: 1.0, hd: 1.02, gripY: 0.09, nz: 0.025 };
  const AS = 0.76, MARB = [0.84, 0.82, 0.77], RAIN = [0.4, 0.39, 0.37], LICHEN = [0.55, 0.56, 0.47];
  const marble = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 9 + seed, y * 9, z * 9), m = 0.9 + 0.16 * n;
    const vein = c01(1 - Math.abs(Math.sin((x * 3 + y * 5 + z * 2) * 5 + fbm(x * 3, y * 3 + seed, z * 3) * 9)) * 9) * 0.35;
    const rain = c01((vn(x * 38 + seed, y * 2.2, z * 38) - 0.55) * 2.2) * c01(1 - Math.abs(ny) * 1.2) * 0.75;
    const lich = c01((ny - 0.35) * 2) * c01((vn(x * 8 + seed, y * 8, z * 8) - 0.6) * 4) * 0.45;
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(MARB[i] * m, RAIN[i], vein * 0.5), RAIN[i], rain), LICHEN[i], lich);
  };
  const sheetF = (at, nu, nv, t, wrap) => { const g = sheet(at, nu, nv, t, wrap), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; };
  // a stone feather from a to b (in x-z), lying at height yy: w wide, t thick, narrowing to its tip
  const plume = (S, x, y, z, ax, az, bx, bz, yy, w, t) => S.cone(x, (y - yy) * (w / t), z, ax, 0, az, bx, 0, bz, w, w * 0.8) * (t / w);
  const angelGeo = () => gk('g_angel', () => {
    const P = PA, S = SS(), Gm = {}, T = P.T, HI = [0.92, 0.9, 0.86];
    const trunk = trunkFn(P);
    // the robe over the breast: fine folds falling from the shoulders, gathered by a cord under the breast; the shoulders covered
    Gm.robe = sculptE((x, y, z) => {
      const a = Math.atan2(x, z), g = c01(1 - Math.abs(y - T * 0.6) * 9);
      let d = trunk(x, y, z) - 0.02 - 0.005 * Math.sin(a * 9 + y * 6 + 1.2 * Math.sin(y * 7)) * (1 - g) - 0.006 * g;
      d = S.smin(d, S.sph(Math.abs(x), y, z, P.shX + 0.012, T - 0.045, -0.01, 0.058), 0.03);
      d = S.smin(d, S.tor(x, y, z, 0, T * 0.6, 0.006, 0, 1, 0.04, 0.123, 0.011), 0.008);
      d = S.smax(d, -S.ell(x, y, z, 0, T + 0.02, 0.05, 0.075, 0.07, 0.05), 0.02);
      return d;
    }, [-0.26, -0.14, -0.19], [0.26, T + 0.1, 0.19], 0.016, marble(1), 6, HI, 5);
    Gm.seat = sculptE((x, y, z) => pelvisFn(P)(x, y, z) - 0.026 - 0.004 * Math.sin(Math.atan2(x, z) * 9), [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.02, marble(2), 6, HI, 5);
    // the skirts to the feet in four, falling in deep straight folds; the hem a little lifted where the air takes it
    const skirt = (a0, a1, seed) => paint(sheetF((u, v, o) => {
      const a = lerp(a0, a1, u), r = lerp(0.15, 0.26, Math.pow(v, 0.8)) + 0.03 * Math.pow(Math.abs(Math.sin(a * 5 + seed * 0.3)), 2) * v + 0.008 * Math.sin(a * 13) * v;
      o[0] = Math.sin(a) * r * 1.06; o[1] = lerp(0.08, -0.86 - 0.025 * Math.sin(a * 3 + seed), v); o[2] = Math.cos(a) * r * 0.92;
    }, 12, 10, 0.016), (x, y, z, nx, ny, nz, o) => { marble(seed + 3)(x, y, z, nx, ny, nz, o); const k = 0.74 + 0.26 * Math.abs(Math.sin(Math.atan2(x, z) * 5 + seed * 0.3)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skFR = skirt(-0.02, -1.6, 1); Gm.skFL = skirt(1.62, 0.02, 2); Gm.skBR = skirt(-1.55, -3.14, 3); Gm.skBL = skirt(3.14, 1.53, 4);
    // the arms bare from the short sleeve, rounded and smooth as a carver makes them; the hands open, the fingers together
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.upper = sculptE((x, y, z) => { let d = ua(x, y, z) - 0.004; d = S.smin(d, S.smax(S.cone(x, y, z, 0, 0.04, 0, 0, -0.13, 0.0, 0.07, 0.062), -S.cone(x, y, z, 0, 0.0, 0, 0, -0.16, 0, 0.052, 0.048), 0.006) - 0.003 * Math.sin(Math.atan2(x, z) * 7), 0.01); return d; }, [-0.1, -P.A1 - 0.06, -0.1], [0.1, 0.1, 0.1], 0.0118, marble(5), 6, HI, 5);
    Gm.fore = sculptE((x, y, z) => fa(x, y, z) - 0.003, [-0.07, -P.A2 - 0.04, -0.07], [0.07, 0.06, 0.07], 0.0105, marble(6), 8, HI, 5);
    Gm.handR = sculptE((x, y, z) => handFn(P, [[0.15, 0.2, 0.1], [0.12, 0.18, 0.1], [0.15, 0.2, 0.12], [0.2, 0.25, 0.15]], [0.35, 0.3])(x, y, z), [-0.05, -0.21, -0.06], [0.07, 0.03, 0.07], 0.0062, marble(7), 16, HI, 4);
    Gm.handL = flipX(Gm.handR);
    // only the shins and the bare feet show under the hem
    const sh = shinFn(P);
    Gm.shin = sculptE((x, y, z) => S.smax(sh(x, y, z), y + 0.12, 0.01), [-0.07, -P.L2 - 0.03, -0.07], [0.07, -0.08, 0.07], 0.012, marble(8), 8, HI, 5);
    Gm.foot = sculptE(footFn(P, true), [-0.06, -P.ank - 0.02, -0.08], [0.06, 0.05, 0.2], 0.0105, marble(9), 12, HI, 5);
    // the head: calm, the face of the old carvers, no pupils; the hair parted and drawn back in waves over the ears to a knot
    const hd = headFn(P, { gaunt: 0, gape: 0 });
    Gm.head = sculptE((x, y, z) => {
      let d = hd(x, y, z);
      const a = Math.atan2(x, z), hair = S.smax(S.ell(x, y, z, 0, 0.212, -0.03, 0.084, 0.092, 0.104) - 0.004 * Math.sin(a * 12 + y * 40), -(0.25 - y + (z - 0.02) * 1.6), 0.02);
      d = S.smin(d, hair, 0.012);
      d = S.smin(d, S.ell(x, y, z, 0, 0.17, -0.13, 0.05, 0.045, 0.045) - 0.003 * Math.sin(a * 10 + y * 60), 0.02);
      d = S.smax(d, -S.ell(Math.abs(x), y, z, 0.031, 0.174, 0.1, 0.017, 0.008, 0.008), 0.006);
      return d;
    }, [-0.11, -0.06, -0.19], [0.11, 0.33, 0.15], 0.0092, marble(10), 12, HI, 4);
    // a wing: the arm of it along +x from its root, the feathers lying back (-z), each row over the last; in two, the hand of the wing
    // (the long primaries) from its wrist. Thick, as stone must be; the leading edge rounded
    const wingIn = (x, y, z) => {
      let d = S.cap(x, y, z, 0, 0, 0.02, 0.62, 0.0, 0.04, 0.036);
      d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.06), 0.03);
      d = S.smin(d, S.ell(x, y, z, 0.31, 0.0, -0.12, 0.33, 0.02, 0.17), 0.02);
      for (let i = 0; i < 7; i++) d = S.smin(d, S.ell(x, y, z, 0.04 + i * 0.09, 0.014, -0.04, 0.062, 0.02, 0.075), 0.012);
      for (let i = 0; i < 7; i++) d = S.smin(d, S.ell(x, y, z, 0.07 + i * 0.088, 0.006, -0.15, 0.064, 0.017, 0.095), 0.01);
      for (let i = 0; i < 9; i++) { const x0 = 0.03 + i * 0.068; d = S.smin(d, plume(S, x, y, z, x0, -0.08, x0 + 0.03 + i * 0.008, -0.5 - 0.035 * Math.sin(i * 0.8), -0.003 - i * 0.003, 0.055, 0.021), 0.008); }
      return d - 0.002 * Math.sin(z * 90 + x * 30);
    };
    Gm.wingIn = sculptE(wingIn, [-0.08, -0.06, -0.62], [0.72, 0.06, 0.1], 0.0172, marble(11), 5, HI, 6);
    const wingOut = (x, y, z) => {
      let d = S.cap(x, y, z, 0, 0, 0.04, 0.32, 0.0, 0.06, 0.03);
      d = S.smin(d, S.ell(x, y, z, 0.16, 0.004, -0.03, 0.19, 0.02, 0.11), 0.02);
      for (let i = 0; i < 4; i++) d = S.smin(d, S.ell(x, y, z, 0.03 + i * 0.085, 0.012, 0.0, 0.055, 0.018, 0.07), 0.01);
      for (let i = 0; i < 8; i++) { const x0 = 0.02 + i * 0.042, ang = 0.1 + i * 0.15, len = 0.55 + 0.05 * i - 0.005 * i * i; d = S.smin(d, plume(S, x, y, z, x0, 0.0, x0 + Math.sin(ang) * len, -Math.cos(ang) * len, -i * 0.0035, 0.052, 0.02), 0.007); }
      return d - 0.002 * Math.sin(z * 90 + x * 30);
    };
    Gm.wingOut = sculptE(wingOut, [-0.06, -0.05, -0.7], [1.15, 0.05, 0.1], 0.0172, marble(12), 5, HI, 6);
    return named(Gm);
  });

  B.angelstat = function (root, M) {
    const P = PA, Gm = angelGeo();
    const stone = coat(M.skin, 'rock', { roughness: 0.5 });
    const body = joint(root, 0, -0.02, 0); body.scale.setScalar(AS);
    const J = skeleton(body, P), T = P.T, { hips, spine, head, arms, L } = J;
    put(spine, Gm.robe, stone); put(hips, Gm.seat, stone);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], stone); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.upper : flipU(Gm.upper, 'g_agu'), stone); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'g_agf'), stone); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, stone); }
    for (const l of L) { put(l.kn, Gm.shin, stone); put(l.an, Gm.foot, stone); }
    put(head, Gm.head, stone);
    const wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(spine, s * 0.06, T * 0.8, -0.11); put(sh, s > 0 ? Gm.wingIn : flipU(Gm.wingIn, 'g_awi'), stone);
      const tip = joint(sh, s * 0.62, 0, 0.04); put(tip, s > 0 ? Gm.wingOut : flipU(Gm.wingOut, 'g_awo'), stone);
      sh.rotation.order = 'YZX'; wings.push({ sh, tip, s });
    }
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0, ph: 0, wu: 0, st: 0, rc: 0 };
    const fa = { vy: 0, blood: 0xb8b2a6 };
    const pole = V(), tg = V();
    function pose(a, dt, ph, dead) {
      const t = a.t || 0, w = a.wind || 0, fl = a.flinch || 0, mv = a.mv || 0;
      // the gust: both wings hauled up and back over it, the body arched back, the hands drawn up beside the shoulders (the wind-up);
      // then one great stroke forward and down, the body bowed into it, the hands thrust out open; the wings come back up slowly
      const wu = st.wu, sk2 = st.st, rc = st.rc;
      if (dt) st.ph += dt * lerp(3.2, 1.2, Math.max(wu, sk2)); else st.ph = t * 3.2;
      const amp = (0.32 + 0.12 * mv) * (1 - Math.max(wu, sk2)), f = Math.sin(st.ph), up = Math.cos(st.ph);
      for (const wg of wings) {
        const s = wg.s;
        wg.sh.rotation.x = -0.9 + 0.15 * wu + 0.1 * sk2 + 0.08 * up * amp;
        wg.sh.rotation.z = s * (0.4 + amp * f + 0.35 * wu - 0.3 * sk2 + fl * 0.3 - 0.1 * rc + (dead ? -0.9 * dead : 0));
        wg.sh.rotation.y = s * (0.2 + 0.85 * wu - 1.0 * sk2 - 0.12 * f * amp);
        wg.tip.rotation.y = s * (0.08 + Math.max(0, up) * 0.35 * amp + 0.25 * wu - 0.2 * sk2 + (dead ? 0.6 * dead : 0));
        wg.tip.rotation.z = s * (amp * 0.35 * f - 0.05 * wu - 0.3 * sk2);
      }
      // the body: upright in the air, leaning into its way; arched back in the wind-up, bowed into the stroke; lifted by each beat
      body.rotation.set(0.1 + 0.18 * mv - 0.28 * wu + 0.38 * sk2 - fl * 0.35, 0, fl * 0.2 * Math.sin(t * 30));
      body.position.y = -0.02 - 0.035 * f * amp + 0.04 * wu - 0.05 * sk2;
      hips.position.set(0, 0, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(-0.04 - 0.16 * wu + 0.2 * sk2 + 0.03 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 0.4) * (1 - wu), 0);
      head.rotation.set(0.32 - 0.35 * wu - 0.05 * sk2 + fl * 0.3, 0.12 * Math.sin(t * 0.3) * (1 - wu - sk2 * 0.5), 0.06 * (1 - wu));
      // the feet hang, the toes pointed; swung back as it flies on
      const lift = 0.04 * f * amp;
      dangle(L[0], 0.1 + 0.25 * mv + 0.15 * sk2 - lift, 0.22 + 0.15 * mv, 0.55, -0.02);
      dangle(L[1], -0.04 + 0.12 * mv + 0.1 * sk2 + lift, 0.12 + 0.1 * mv, 0.6, 0.02);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x, blow = 0.35 * sk2 - 0.15 * wu + 0.1 * mv;
      sk.FL.rotation.set(Math.min(0, lt) * 0.5 - 0.04 + blow, 0, 0.03); sk.FR.rotation.set(Math.min(0, rt) * 0.5 - 0.04 + blow, 0, -0.03);
      sk.BL.rotation.set(Math.max(0, lt) * 0.5 + 0.06 + blow + 0.03 * f * amp, 0, 0.03); sk.BR.rotation.set(Math.max(0, rt) * 0.5 + 0.06 + blow + 0.03 * f * amp, 0, -0.03);
      settle(root);
      // the hands: the right laid on the breast, the left held out low, open; up beside the shoulders; thrust out before it
      const R = arms[0], Lf = arms[1];
      tg.set(-0.02, T * 0.66, 0.15).lerp(pole.set(-0.24, T + 0.06, -0.02), wu).lerp(pole.set(-0.16, T * 0.72, 0.46), sk2);
      reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.8, -0.4 + 0.5 * wu, -0.3), null, -0.9 * (1 - sk2) - 1.3 * sk2);
      tg.set(0.26, -0.04, 0.2).lerp(pole.set(0.24, T + 0.06, -0.02), wu).lerp(pole.set(0.16, T * 0.72, 0.46), sk2);
      reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.8, -0.4 + 0.5 * wu, -0.3), null, 0.5 * (1 - sk2) + 1.3 * sk2);
      if (dead) {
        const k = dead;
        body.rotation.set(0.3 * k, 0, 0.5 * k); head.rotation.set(0.5 * k, 0.4 * k, 0.3 * k);
        for (const A of arms) { A.sh.rotation.set(-0.2 * k, 0, A.s * 0.35 * k); A.el.rotation.set(-0.3 * k, 0, 0); }
      }
    }
    const model = {
      J: { body, hips, spine, head, arms, L, wings }, h: 1.4, r: 0.6, fly: true, fa,
      hits: [{ n: head, r: 0.2, part: 'head', o: V(0, 0.17, 0.0) }, { n: spine, r: 0.38, part: 'body', o: V(0, T * 0.35, 0) }, { n: wings[0].sh, r: 0.25, part: 'body', o: V(-0.42, 0, -0.2) }, { n: wings[1].sh, r: 0.25, part: 'body', o: V(0.42, 0, -0.2) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.7 },
      mats: [],
      animate(a) {
        const dt = clock(st, a.t || 0), ph = phase(st, a, dt, 9, false);
        if (ph === 2) st.last = 1;
        const wu = ph === 1 ? seg(a.wind || 0, 0, 0.75) : 0, sk2 = ph === 2 ? seg(st.sT, 0, 0.08) : 0, rc = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.8) : 0;
        st.wu = dmp(st.wu, wu, 10, dt); st.st = Math.max(sk2, rc * 0.9); st.rc = rc;
        if (!sk2 && !rc) st.last = st.rT > 0.8 ? 0 : st.last;
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, ph, 0);
      },
      die(e) { const k = sm(c01(e.deathT / 0.7)); st.wu = 0; st.st = 0; st.rc = 0; pose({ t: e.deathT * 2, atk: 0, wind: 0, flinch: Math.max(0, 0.5 - e.deathT), mv: 0 }, 0, 0, k); },
    };
    return model;
  };

  // ================================================================ 石の手
  // The robe black linen heavy with water, darker and glossy where it is wettest, green-brown slime and silt up from the hem; a rope
  // girdle hung with stones on cords. The right arm is basalt from the shoulder down (the pillars' stone, in six-sided columns cracked
  // across), the robe burst off that shoulder by it; the face drowned grey-blue. The staff a length of black driftwood
  X.PLANCOL.stonehand = { skin: '#5a6066', sec: '#151618', rough: 0.6, blood: 0x2a2e34, tex: 'skin' };
  const PSK = { hipY: 1.0, hipX: 0.088, L1: 0.48, L2: 0.47, ank: 0.072, spY: 0.1, T: 0.52, shX: 0.172, A1: 0.34, A2: 0.3, g: 0.78, gn: 0.74, hs: 1.1, fing: 1.15, hd: 1.0, gripY: 0.1, nz: 0.04 };
  const PSR = Object.assign({}, PSK, { hs: 2.3, g: 1.5, fing: 1.0 });
  const ROBE = [0.085, 0.088, 0.094], SLIME = [0.2, 0.23, 0.13], SILT = [0.24, 0.22, 0.18], BAS = [0.4, 0.405, 0.41], BASHI = [0.66, 0.66, 0.63], DSK = [0.34, 0.38, 0.41], STAFF2 = 2.0;
  const robeCol = (seed, y0) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 11 + seed, y * 11, z * 11), m = 0.8 + 0.4 * n, sl = y0 == null ? 0 : c01((y0 + 0.6 - y) * 2.6 + (n - 0.5) * 1.2), si = y0 == null ? 0 : c01((y0 + 0.12 - y) * 6);
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(ROBE[i] * m, SLIME[i], sl * 0.9), SILT[i], si * 0.8);
  };
  // basalt: dark grey, a little lighter on the faces of its columns, the cracks between them black, a few pale salt marks
  const basalt = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 18 + seed, y * 18, z * 18), m = 0.82 + 0.36 * n, salt = c01((vn(x * 30 + seed, y * 30, z * 30) - 0.7) * 3) * 0.6;
    for (let i = 0; i < 3; i++) o[i] = lerp(BAS[i] * m, [0.55, 0.55, 0.52][i], salt);
  };
  // a six-sided column along -y, r across its flats; cut across every seg (each block turned a little off the last)
  const hexCol = (x, y, z, r, y0, y1, seg0) => {
    const u = (y0 - y) / seg0, b = Math.floor(u), a = b * 0.4, c = Math.cos(a), s = Math.sin(a), px = Math.abs(x * c - z * s), pz = Math.abs(x * s + z * c);
    const j = Math.abs(u - Math.round(u)) * seg0, hx = Math.max(px * 0.866 + pz * 0.5, pz) - r + 0.007 * c01(1 - j / 0.009);
    return Math.max(hx, Math.max(y - y0, y1 - y));
  };
  const sinkGeo = () => gk('g_sinker', () => {
    const P = PSK, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    // the robe on the body: clinging wet, the folds drawn down by the weight of the water; torn away from the stone shoulder
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.02 - 0.005 * Math.sin(a * 7 + y * 5) * c01(1 - Math.abs(y - 0.1) * 3) - 0.003 * Math.sin(y * 45 + a * 4);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.84, -0.01, 0, T + 0.09, -0.01, 0.09, 0.074), 0.025);
      d = S.smax(d, -S.ell(x, y, z, -P.shX - 0.02, T - 0.02, 0, 0.1, 0.12, 0.11) + 0.01 * vn(x * 40, y * 40, z * 40), 0.01);
      return d;
    }, [-0.26, -0.12, -0.2], [0.26, T + 0.14, 0.2], 0.0162, robeCol(1), 6);
    // the stone the right shoulder has become, grown over the collarbone and the shoulder blade in short columns
    Gm.rock = sculptE((x, y, z) => {
      let d = S.ell(x, y, z, -P.shX - 0.01, T - 0.04, -0.005, 0.1, 0.1, 0.1);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, cx = -P.shX + 0.06 * Math.cos(a) - 0.01, cz = 0.065 * Math.sin(a); d = S.smin(d, hexCol(x - cx, y, z - cz, 0.034, T + 0.02 - 0.02 * hsh(i, 3), T - 0.2 + 0.04 * hsh(i, 4), 0.07), 0.006); }
      return d + 0.004 * (vn(x * 40, y * 40, z * 40) - 0.5);
    }, [-0.32, T - 0.26, -0.13], [-0.06, T + 0.08, 0.13], 0.0105, basalt(1), 10, BASHI, 6);
    Gm.rope = sculpt((x, y, z) => {
      const t = trunk(x, y, z), a = Math.atan2(x, z);
      let d = S.smax(t - 0.04 + 0.006 * Math.sin(a * 14 + y * 60), Math.abs(y - 0.05) - 0.014, 0.006);
      for (const [cx, cz, l] of [[0.08, 0.1, 0.26], [-0.02, 0.13, 0.34], [-0.1, 0.09, 0.2]]) { d = S.smin(d, S.cap(x, y, z, cx, 0.05, cz + 0.01, cx * 1.05, 0.05 - l, cz + 0.015, 0.005), 0.004); d = S.smin(d, hexCol(x - cx * 1.05, y, z - cz - 0.02, 0.026, 0.06 - l, -0.02 - l, 0.2), 0.008); }
      return d;
    }, [-0.25, -0.4, -0.2], [0.25, 0.1, 0.2], 0.0105, (x, y, z, nx, ny, nz, o) => (y < -0.1 ? basalt(4) : (x2, y2, z2, a, b, c, q) => { const n = vn(x2 * 50, y2 * 50, z2 * 50); q[0] = 0.22 * (0.8 + 0.4 * n); q[1] = 0.2 * (0.8 + 0.4 * n); q[2] = 0.15 * (0.8 + 0.4 * n); })(x, y, z, nx, ny, nz, o), 10);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.024, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0189, robeCol(2), 6);
    // the skirts to the floor in four, hanging straight and heavy, the hem dragged and torn, slime up it
    const skirt = (a0, a1, seed) => paint(sheetF((u, v, o) => {
      const a = lerp(a0, a1, u), rag = 0.05 * Math.pow(Math.abs(Math.sin(a * 6 + seed)), 4) * v, r = lerp(0.16, 0.3, Math.pow(v, 0.9)) + 0.016 * Math.sin(a * 8 + seed) * v + 0.016 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.06; o[1] = lerp(0.1, -P.hipY + 0.03 + rag, v); o[2] = Math.cos(a) * r * 0.94;
    }, 10, 10, 0.018), (x, y, z, nx, ny, nz, o) => { robeCol(seed, -P.hipY)(x, y, z, nx, ny, nz, o); const k = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 8 + seed)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skFR = skirt(0.06, -1.6, 1); Gm.skFL = skirt(1.62, -0.06, 2); Gm.skBR = skirt(-1.55, -3.14, 3); Gm.skBL = skirt(3.14, 1.53, 4);
    // the hood: deep, pulled forward, dripping; its edge torn
    Gm.hood = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.19, -0.03, 0.12, 0.15, 0.14);
      d = S.smin(d, S.ell(x, y, z, 0, 0.26, -0.1, 0.06, 0.07, 0.08), 0.05);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.17, 0.035, 0.1, 0.13, 0.13), 0.01);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.13, 0.19, 0.085, 0.16, 0.08), 0.02);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.0, -0.02, 0.14, 0.08, 0.13), -S.ell(x, y, z, 0, 0.02, 0.02, 0.07, 0.09, 0.09), 0.02), 0.04);
      return d + 0.004 * Math.sin(Math.atan2(x, z) * 5 + y * 20);
    }, [-0.17, -0.1, -0.2], [0.17, 0.36, 0.2], 0.0142, robeCol(6), 8);
    // the left arm in its sleeve, the hand thin and grey-blue on the staff
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.024 - 0.003 * Math.sin(y * 45 + z * 20), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0146, robeCol(7), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.024 - 0.003 * Math.sin(y * 40 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 * 0.3, 0, 0, -P.A2 + 0.04, -0.02, 0.05, 0.075), 0.02); d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.12, -0.01, 0, -P.A2 + 0.03, -0.02, 0.03, 0.062), 0.004); return S.smax(d, -(y + P.A2 - 0.035), 0.004); }, [-0.12, -P.A2 - 0.06, -0.13], [0.12, 0.07, 0.1], 0.0134, robeCol(8), 6);
    const skCol = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), k = 0.82 + 0.28 * n; o[0] = DSK[0] * k; o[1] = DSK[1] * k; o[2] = DSK[2] * k; };
    Gm.handL = flipX(sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.23, -0.07], [0.09, 0.03, 0.08], 0.0067, skCol, 16));
    // the stone arm: columns of basalt the length of the bones, cracked across, thicker than the arm was; the hand a great one,
    // its fingers each a short column, spread
    Gm.stoneU = sculptE((x, y, z) => { let d = hexCol(x, y, z, 0.074, 0.04, -P.A1 - 0.01, 0.16); d = S.smin(d, hexCol(x - 0.06, y, z + 0.03, 0.04, 0.02, -P.A1 * 0.75, 0.13), 0.006); d = S.smin(d, hexCol(x + 0.025, y, z - 0.065, 0.036, -0.05, -P.A1 + 0.02, 0.12), 0.006); d = S.smin(d, S.sph(x, y, z, 0, -P.A1, 0, 0.06), 0.02); return d + 0.003 * (vn(x * 50, y * 50, z * 50) - 0.5); }, [-0.12, -P.A1 - 0.08, -0.12], [0.13, 0.08, 0.12], 0.0115, basalt(2), 10, BASHI, 6);
    Gm.stoneF = sculptE((x, y, z) => { let d = hexCol(x, y, z, 0.068, 0.02, -P.A2 + 0.01, 0.15); d = S.smin(d, hexCol(x + 0.04, y, z - 0.05, 0.036, -0.03, -P.A2 + 0.03, 0.12), 0.006); d = S.smin(d, hexCol(x - 0.055, y, z + 0.025, 0.032, 0.02, -P.A2 * 0.6, 0.11), 0.006); d = S.smin(d, S.ell(x, y, z, 0, -P.A2 + 0.01, 0, 0.06, 0.035, 0.065), 0.02); return d + 0.003 * (vn(x * 50, y * 50, z * 50) - 0.5); }, [-0.12, -P.A2 - 0.06, -0.12], [0.12, 0.07, 0.12], 0.0115, basalt(3), 10, BASHI, 6);
    Gm.stoneHand = sculptE((x, y, z) => handFn(PSR, [[0.18, 0.28, 0.22], [0.2, 0.3, 0.24], [0.24, 0.32, 0.26], [0.3, 0.36, 0.28]], [0.75, 0.3])(x, y, z) + 0.004 * Math.abs(Math.sin(y * 70)) + 0.003 * (vn(x * 40, y * 40, z * 40) - 0.5),
      [-0.12, -0.5, -0.14], [0.2, 0.06, 0.17], 0.0115, basalt(5), 10, BASHI, 6);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.012, [-0.11, -P.L1 - 0.08, -0.11], [0.11, 0.07, 0.11], 0.0189, robeCol(9), 6);
    Gm.shin = sculpt((x, y, z) => sh(x, y, z) - 0.012 - 0.004 * Math.max(0, Math.sin(y * 70 + x * 25)), [-0.08, -P.L2 - 0.03, -0.08], [0.08, 0.08, 0.08], 0.0162, robeCol(10, -0.5), 7);
    Gm.foot = sculpt(footFn(P, true), [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.0115, (x, y, z, nx, ny, nz, o) => { skCol(x, y, z, nx, ny, nz, o); const k = c01((y + P.ank) * 25); o[0] = lerp(SILT[0], o[0], k); o[1] = lerp(SILT[1], o[1], k); o[2] = lerp(SILT[2], o[2], k); }, 8);
    // the head: drowned - swollen a little at the lips, the cheeks fallen, grey-blue, the hair lank and black from under the hood
    const hd = headFn(P, { gaunt: 0.8, gape: 0.25 });
    Gm.head = sculpt((x, y, z) => { let d = hd(x, y, z); d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.2, -0.03, 0.08, 0.09, 0.1), -(0.24 - y + z * 1.2), 0.02), 0.01); for (let i = 0; i < 5; i++) { const a = -1.2 + i * 0.6; d = S.smin(d, S.cap(x, y, z, Math.sin(a) * 0.075, 0.2, Math.cos(a) * 0.04 - 0.02, Math.sin(a) * 0.08, 0.06 - 0.03 * hsh(i, 2), Math.cos(a) * 0.05 - 0.01, 0.009), 0.01); } return d; },
      [-0.11, -0.06, -0.14], [0.11, 0.31, 0.16], 0.0085, (x, y, z, nx, ny, nz, o) => { const hair = (y > 0.2 - z * 0.9 && z < 0.06) || (Math.abs(x) > 0.065 && y < 0.2 && z < 0.03); if (hair) { o[0] = 0.05; o[1] = 0.05; o[2] = 0.055; return; } skCol(x, y, z, nx, ny, nz, o); if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.35; o[1] *= 0.35; o[2] *= 0.4; } }, 12);
    // the staff (grip at the origin, its foot down -y): black driftwood, crooked, knotted, its head a knob worn smooth
    Gm.staff = sculptE((x, y, z) => {
      const bend = (yy) => 0.02 * Math.sin(yy * 2.2) + 0.012 * Math.sin(yy * 5.3);
      let d = S.cone(x - bend(y), y, z - 0.6 * bend(y + 1), 0, -1.08, 0, 0, STAFF2 - 1.15, 0, 0.018, 0.024);
      for (const yy of [-0.6, -0.1, 0.45]) d = S.smin(d, S.sph(x - bend(yy), y, z, 0.012, yy, 0.0, 0.028), 0.015);
      d = S.smin(d, S.ell(x - bend(STAFF2 - 1.15), y, z, 0.01, STAFF2 - 1.13, 0, 0.045, 0.06, 0.04), 0.03);
      return d + 0.003 * Math.sin(y * 60 + Math.atan2(x, z) * 3);
    }, [-0.1, -1.12, -0.1], [0.1, STAFF2 - 1.0, 0.1], 0.0135, (x, y, z, nx, ny, nz, o) => { const n = vn(x * 30, y * 6, z * 30), k = 0.7 + 0.5 * n; o[0] = 0.09 * k; o[1] = 0.085 * k; o[2] = 0.08 * k; }, 8, [0.3, 0.29, 0.27], 6);
    return named(Gm);
  });

  B.stonehand = function (root, M) {
    const P = PSK, Gm = sinkGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.45 }), cloth = mkMat(M, { roughness: 0.55 }, 'linen'), rock = mkMat(M, { roughness: 0.85 }, 'rock'), wood = mkMat(M, { roughness: 0.75 }, 'walnut');
    M.eye.emissiveIntensity = 0.45;
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, cloth); put(spine, Gm.rock, rock); put(spine, Gm.rope, rock); put(hips, Gm.seat, cloth);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['sk' + k], cloth); }
    const R = arms[0], Lf = arms[1];
    put(R.sh, Gm.stoneU, rock); put(R.el, Gm.stoneF, rock); put(R.hand, Gm.stoneHand, rock);
    put(Lf.sh, flipU(Gm.sleeveU, 'g_ssu'), cloth); put(Lf.el, flipU(Gm.sleeveF, 'g_ssf'), cloth); put(Lf.hand, Gm.handL, skin);
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.shin, cloth); put(l.an, Gm.foot, skin); }
    put(head, Gm.head, skin);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.016, 0, 0, 0, 0.0045); }
    const hood = joint(spine, 0, T, P.nz || 0); put(hood, Gm.hood, cloth);
    const staff = joint(spine, 0, 0, 0); put(staff, Gm.staff, wood);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, last: 0 };
    const fa = { vy: 0, blood: 0x2a2e34 };
    const pole = V(), sG = V(), sD = V(), aG = V(), aD = V(), tg = V(), tq = V(), F0 = V(0, 0, 1);
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      if (ph === 2) st.last = 1;
      // the quake: the staff raised high in the left hand, the stone hand lifted flat to the height of the breast, the head thrown up
      // (..0.6), held trembling; then down onto the right knee, the stone hand slammed flat on the floor and the staff's foot struck
      // down beside it (sT ..0.08); he heaves himself up off the hand again (rT ..0.8)
      const lift = ph === 1 ? seg(w, 0, 0.6) : 0, tremble = ph === 1 && w > 0.6 ? Math.sin(t * 37) * 0.01 * seg(w, 0.6, 1) : 0;
      const slam = ph === 2 ? seg(st.sT, 0, 0.08) : 0, rec = st.last && ph !== 1 && ph !== 2 ? c01(1 - st.rT / 0.8) : 0;
      const low = Math.max(slam, rec), up = lift * (1 - low), jolt = ph === 2 ? Math.sin(st.sT * 55) * 0.025 * c01(1 - st.sT / 0.3) : 0;
      // the body: tall and thin, dragged down on the right by the weight of the stone; he walks slowly, the staff set at each step
      const gt = gait(wk, 0.55 * mv * (1 - low), 0.05, 0.25);
      const bob = Math.cos(wk * 2) * 0.014 * mv, breath = Math.sin(t * 0.7);
      const hy = hy0 - 0.03 + bob - fl * 0.04 + breath * 0.003 + 0.03 * up - 0.42 * low + jolt;
      hips.position.set(0, hy, 0.05 * low);
      hips.rotation.set(0.1 * low, Math.sin(wk) * 0.05 * mv - 0.15 * low, -0.07 + Math.sin(wk) * 0.03 * mv + 0.05 * low);
      spine.rotation.set(0.16 + 0.05 * mv - 0.22 * up + 0.55 * low - fl * 0.25 + breath * 0.01 + tremble, 0.1 * up - 0.2 * low, 0.13 - 0.08 * up - 0.06 * low);
      head.rotation.set(-0.12 - 0.32 * up + 0.05 * low + fl * 0.25 + Math.sin(t * 0.43) * 0.03 * (1 - mv), Math.sin(t * 0.29) * 0.2 * (1 - mv) * (1 - up - low), -0.06 + 0.06 * up);
      hood.rotation.copy(head.rotation); hood.rotation.x *= 0.75; hood.rotation.y *= 0.8;
      const stg = 1 - mv;
      // (down on the right knee in the blow: L[0] folds back and under, the left set forward)
      step(L[0], P, hy, lerp(gt[0] - 0.05 * stg, -0.3, low), lerp(gt[1], 0.0, low), lerp(gt[2], 1.1, low), -0.05);
      step(L[1], P, hy, lerp(gt[3] + 0.08 * stg, 0.38, low), gt[4] * (1 - low), gt[5] * (1 - low), 0.06);
      toeOut(L[0], -0.18); toeOut(L[1], 0.14);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.max(-0.32, Math.min(0, lt) * 0.5) - 0.04, 0, 0.02); sk.FR.rotation.set(Math.max(-0.32, Math.min(0, rt) * 0.5) - 0.04, 0, -0.02);
      sk.BL.rotation.set(Math.min(0.4, Math.max(0, lt) * 0.45) + 0.04, 0, 0.02); sk.BR.rotation.set(Math.min(0.4, Math.max(0, rt) * 0.45) + 0.04, 0, -0.02);
      settle(root);
      const sy = hy + P.spY;
      // the staff (left): stood before him and out to the left; raised high, upright; its foot struck down at his left in the blow
      sD.set(0.03, -1, -0.04 - 0.05 * Math.sin(wk) * mv).normalize(); sG.set(0.3, sy - 0.04 + 0.04 * Math.sin(wk * 2) * mv, 0.24 + 0.05 * Math.sin(wk) * mv);
      aG.set(0.34, sy + T + 0.22 + tremble, 0.18); aD.set(0.05, -1, -0.08);
      sG.lerp(aG, up); sD.lerp(aD, up).normalize();
      aG.set(0.36, hy + 0.66, 0.42); aD.set(0.12, -1, 0.15);
      sG.lerp(aG, low); sD.lerp(aD, low).normalize();
      hold(J, staff, sG, sD, F0);
      grip(Lf, P, 0, pole.set(0.5, -0.5 + 0.6 * up, -0.7));
      // the stone hand: hung heavy beside the knee; lifted flat before the breast; laid flat on the floor before him
      tg.set(-0.27, -0.42 + breath * 0.01, 0.1 + Math.sin(wk + PI) * 0.06 * mv);
      tg.lerp(tq.set(-0.3, T * 0.55, 0.36 + tremble * 3), up);
      if (low > 0) { toSpine(J, tq.set(-0.3, 0.16, 0.52)); tg.lerp(tq, low); }
      reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.8, -0.3, -0.5), null, -0.2 - 1.2 * Math.max(up, low));
    }
    function die(k) {
      // the stone arm drags him down: onto his right knee, then over onto that side; the staff falls from his hand
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.9);
      root.rotation.set(k2 * 0.2, 0, -k2 * PI * 0.45); root.position.set(k2 * 0.3, k2 * 0.15, 0);
      const hy = lerp(hy0, hy0 - 0.45, k1) + 0.2 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.16, 0.6, k1) * (1 - k2 * 0.5), 0, 0.2 * k1); head.rotation.set(0.3 * k1, -0.5 * k2, 0); hood.rotation.copy(head.rotation);
      step(L[0], P, hy, -0.2 * k1, 0, 0.5 * k1, 0); step(L[1], P, hy, 0.05 * k1, 0, 0.3 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.7; l.kn.rotation.x *= 1 - k2 * 0.6; }
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.3 * k2, 0, A.s * (0.15 + 0.4 * k2)); A.el.rotation.set(-0.3 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      staff.visible = k < 0.3;
    }
    const model = {
      J, h: 2.0, r: 0.42, fa, core: { r: 0.18, o: V(0, hy0 + 0.25, 0) },
      hits: [{ n: head, r: 0.19, part: 'head', o: V(0, 0.16, 0.0) }, { n: spine, r: 0.32, part: 'body', o: V(0, T * 0.5, 0.0) }, { n: hips, r: 0.35, part: 'body', o: V(0, -0.45, 0) }],
      orn: { head, back: spine, backZ: [-0.15, -0.15], backY: T * 0.6 },
      mats: [cloth, rock, wood],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); staff.visible = true;
        pose(a, dt, phase(st, a, dt, 9, false));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- who wears which (their plan stays: the skills, and the rest keyed on it)
  const LOOK = { ff_slag: 'slaggiant', ff_cloudguard: 'angelstat', ff_sinker: 'stonehand' };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
})();
