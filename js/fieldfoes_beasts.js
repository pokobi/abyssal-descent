'use strict';
// The bodies of three of fieldfoes_b.js's foes, beasts of their fields (their attacks are there; here, how they look and move):
//   廃坑 鉱石虫 (orebeetle): a low, broad beetle of rock plates, ore crystals grown out of its back; it rolls up into a ball
//   石柱の海 闇泳ぎのエイ (voidray): a great flat ray swimming in the air, a long whip of a tail with a sting
//   水没回廊 大ヒル (leech): a thick worm of rings, a round sucker of a mouth; it goes along by stretching and drawing itself in
// How an attack shows is read from what every screen is sent of a foe (atk, wind): the attacks set atk to a value of their own while
// they last (fieldfoes_b.js), so a guest's copy takes the same shape as the host's. A part of the look that needs a moment of its own
// (a crystal shed, a bounce off a wall) is kept by the body itself, from its own clock.
(function () {
  const E = G.enemies, X = E._, B = X.B, mesh = X.mesh, joint = X.joint;
  const U = G.U, V = U.V;
  const FF = G.FieldFoes, wear = FF.wear, mergeParts = FF.mergeParts;
  let PG = null;
  const PGs = () => (PG = PG || G.Props.PG);
  const XG = () => G.GFX.Geo;
  const TX = (n) => (n && G.GFX && G.GFX.tex ? G.GFX.tex(n) : null);
  const GEO = {};
  const gk = (k, f) => GEO[k] || (GEO[k] = f());
  const part = (parent, geo, mat, x, y, z, rx, ry, rz, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); if (s) { if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s); } m.castShadow = true; parent.add(m); return m; };
  const fr = (x) => x - Math.floor(x);
  const sm = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const band = (v, lo, hi) => v >= lo - 0.005 && v <= hi + 0.005;
  // a value noise in space (the same everywhere: the shapes are made alike for every body of the kind)
  const h3 = (x, y, z, s) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453);
  const vn = (x, y, z, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
    const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => h3(xi + i, yi + j, zi + k, s);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), xf), L(c(0, 1, 0), c(1, 1, 0), xf), yf), L(L(c(0, 0, 1), c(1, 0, 1), xf), L(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
  };
  // a surface's grain laid on a shape made here: each face takes the plane it faces most (k: repeats to the unit)
  function boxUV(g, k) {
    const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) {
      const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)), x = P.getX(i) * k, y = P.getY(i) * k, z = P.getZ(i) * k;
      if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
  // a body's skin and second skin given one of gfx.js's surfaces (as enemies.js does for the kinds it knows)
  function grain(m, name, k) { const t = TX(name); if (!t) return; m.map = t.map; m.normalMap = t.normalMap; m.roughnessMap = t.orm; m.aoMap = t.orm; m.color.multiplyScalar(1.25); m.userData.uvk = k; }
  // how long since the body was last animated (its own clock: frozen, it stands still), and whether it jumped (a body just made)
  const tick = (S, t) => { const d = t - (S.t ?? t); S.t = t; return d < 0 || d > 0.25 ? -1 : d; };

  Object.assign(X.PLANCOL, {
    orebeetle: { skin: '#4a5a6a', sec: '#16171a', rough: 0.95, blood: 0x2c3438, tex: 'rock' },
  });

  // ---------------------------------------------------------------- 鉱石虫
  // Seven plates of rock over its back, one behind another like a woodlouse's (so it can roll itself up), the first a broad shield over
  // the head. Out of the middle plates grow crystals of the ore it eats, the tallest in the middle: from the side a ridge of peaks. Under
  // it a belly of black plates, six short thick legs, a small head with heavy jaws and clubbed feelers. The plates are chipped and
  // cracked, the crystals broken here and there; flecks of ore in the rock
  const OB = { N: 7, L: 0.17, BY: 0.38, BW: 0.3, TH: 0.95, REST: 0.13 };
  const OB_PLATE = [[0.37, 0.15, 0.22], [0.44, 0.17, 0.15], [0.47, 0.185, 0.15], [0.48, 0.19, 0.15], [0.46, 0.18, 0.15], [0.4, 0.155, 0.15], [0.3, 0.12, 0.16]];
  // crystals of each plate: [x, z, height, radius, lean out, lean back, broken]
  const OB_CRYS = [null,
    [[-0.13, 0.0, 0.14, 0.042, -0.4, 0.25]],
    [[0.1, 0.0, 0.25, 0.056, 0.3, 0.3]],
    [[-0.04, 0.0, 0.33, 0.068, -0.1, 0.3], [0.14, 0.04, 0.12, 0.036, 0.65, 0.15]],
    [[0.06, 0.0, 0.22, 0.06, 0.2, 0.42, 1]],
    [[-0.09, 0.0, 0.11, 0.04, -0.35, 0.45]],
    null];
  // one plate of rock: a dome of lumpy stone, thicker at its rear edge (it laps over the next), sockets raised where its crystals grow
  // and a chip broken out of one; s: which plate
  const obPlate = (s) => gk('ob_plate' + s, () => {
    const [hx, hy, hz] = OB_PLATE[s], g = new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.62), P = g.attributes.position, q = new THREE.Vector3();
    const cr = OB_CRYS[s] || [];
    for (let i = 0; i < P.count; i++) {
      q.fromBufferAttribute(P, i);
      let r = 1 + (vn(q.x * 2.6, q.y * 2.6, q.z * 2.6, s) - 0.5) * 0.3 + (vn(q.x * 6.5, q.y * 6.5, q.z * 6.5, s + 9) - 0.5) * 0.14;
      r += Math.max(0, -q.z - 0.55) * 0.5 * Math.max(0, q.y);                                    // (the rear lip)
      r += Math.max(0, Math.abs(q.x) - 0.8) * 0.4;                                                // (the plate's edge turned down over the flank)
      r -= Math.abs(q.x) < 0.08 ? 0.03 * q.y : 0;                                                 // (the seam down the middle)
      for (const c of cr) { const cx = c[0] / hx, cz = c[1] / hz, d2 = (q.x - cx) ** 2 + (q.z - cz) ** 2; r += 0.22 * Math.exp(-d2 / 0.03) * Math.max(0, q.y); }
      if (s === 2) { const d2 = (q.x + 0.62) ** 2 + (q.y - 0.5) ** 2 + (q.z - 0.3) ** 2; r -= 0.32 * Math.exp(-d2 / 0.025); }   // (a chip out of it)
      if (s === 5) { const d2 = (q.x - 0.5) ** 2 + (q.y - 0.7) ** 2 + (q.z + 0.1) ** 2; r -= 0.2 * Math.exp(-d2 / 0.02); }
      q.multiplyScalar(r); q.y = Math.max(q.y, -0.26);
      P.setXYZ(i, q.x * hx, q.y * hy, q.z * hz + (s === 0 ? 0.05 : 0));
    }
    g.computeVertexNormals(); return boxUV(g, 3.2);
  });
  // the crystals of one plate: six-sided, pointed, leaning out of their sockets; one snapped off short
  const obCrys = (s) => gk('ob_crys' + s, () => XG().merge(OB_CRYS[s].map((c) => {
    const [x, z, h, r, lo, lb, br] = c, top = br ? 0 : h * 0.32;
    const parts = [new THREE.CylinderGeometry(r * 0.82, r, h, 6, 1).translate(0, h / 2, 0)];
    if (top) parts.push(new THREE.ConeGeometry(r * 0.82, top, 6).translate(0, h + top / 2, 0));
    else parts.push(new THREE.CylinderGeometry(r * 0.55, r * 0.82, 0.02, 6).translate(0, h + 0.01, 0));   // (the snapped end)
    return XG().xf(XG().merge(parts), [x, -0.03, z], [-lb, 0, -lo], [1, 1, 0.85]);
  })));
  // flecks of ore in the rock of a plate
  const obFleck = (s) => gk('ob_fleck' + s, () => {
    const [hx, hy, hz] = OB_PLATE[s], L = [];
    for (let i = 0; i < 4; i++) {
      const a = (i * 2.39 + s) % (Math.PI * 2), u = 0.35 + 0.5 * h3(i, s, 1, 3), x = Math.cos(a) * u, z = Math.sin(a) * u * 0.8, y = Math.sqrt(Math.max(0, 1 - x * x - z * z));
      L.push(XG().xf(new THREE.OctahedronGeometry(0.012 + 0.008 * h3(i, s, 2, 5), 0), [x * hx * 1.02, y * hy * 1.02, z * hz * 1.02], [i, i * 2, 0], [1.4, 0.5, 1]));
    }
    return XG().merge(L);
  });
  // the shards a shed crystal breaks into, and what a struck one throws (one material for all: they outlive the body)
  let SHARD = null;
  const shardMat = () => SHARD || (SHARD = new THREE.MeshStandardMaterial({ color: 0x2a5a74, emissive: 0x4ad8ff, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.1, flatShading: true }));

  B.orebeetle = function (root, M) {
    PGs();
    const { N, L, BY, BW, TH, REST } = OB;
    grain(M.skin, 'rock', 3.2); M.skin.roughness = 1; M.skin.flatShading = true; M.skin.color.set(0x343d46).multiplyScalar(1.25);
    M.sec.map = null; M.sec.roughness = 0.5; M.sec.color.set(0x111214);
    { const t = TX('chitin'); if (t) { M.sec.normalMap = t.normalMap; M.sec.normalScale = new THREE.Vector2(0.6, 0.6); M.sec.userData.uvk = 6; } }
    const crysM = new THREE.MeshStandardMaterial({ color: 0x1a3644, emissive: 0x4ad8ff, emissiveIntensity: 0.12, roughness: 0.42, metalness: 0, flatShading: true }); M.all.push(crysM);
    M.eye.emissiveIntensity = 0.9;
    // the ball: what turns as it rolls (its middle is where the rolled-up body's middle is)
    const ball = joint(root, 0, BW, 0);
    const segs = [], hinges = [], crys = [];
    segs[3] = joint(ball, 0, 0, 0);
    for (let i = 2; i >= 0; i--) { segs[i] = joint(segs[i + 1], 0, 0, L); hinges[i] = { j: segs[i], s: 1 }; }
    for (let i = 4; i < N; i++) { segs[i] = joint(segs[i - 1], 0, 0, -L); hinges[i] = { j: segs[i], s: -1 }; }
    for (let i = 0; i < N; i++) {
      const sg = segs[i], [hx, hy, hz] = OB_PLATE[i];
      part(sg, obPlate(i), M.skin, 0, 0, 0);
      // the belly plate under it, and the soft black between the plates
      mesh(sg, PG.sph, M.sec, hx * (i === N - 1 ? 0.6 : 0.8), 0.07, hz * (i === N - 1 ? 0.6 : 0.85), 0, i === N - 1 ? 0.0 : -0.03, i === 0 ? 0.04 : 0);
      mesh(sg, PG.sph, M.sec, hx * 0.9, 0.09, 0.05, 0, 0.02, -hz * 0.75);
      if (i === 2 || i === 3) part(sg, obFleck(i), crysM, 0, 0, 0);
      if (OB_CRYS[i]) { const cj = joint(sg, 0, hy * 0.93, 0); part(cj, obCrys(i), crysM, 0, 0, 0); crys.push({ j: cj, i, h: Math.max(...OB_CRYS[i].map((c) => c[2])) }); }
    }
    // the head under the shield: a rounded black head, jaws, eyes at its sides, clubbed feelers
    const head = joint(segs[0], 0, -0.06, 0.21); head.scale.setScalar(1.12);
    mesh(head, PG.sph, M.sec, 0.15, 0.1, 0.12, 0, 0, 0);
    mesh(head, PG.sph, M.sec, 0.11, 0.07, 0.08, 0, -0.02, 0.07);                                 // the face
    mesh(head, PG.sph, M.sec, 0.07, 0.035, 0.06, 0, -0.06, 0.1);                                 // under the jaws
    for (const s of [-1, 1]) { mesh(head, PG.sph, M.dark, 0.035, 0.03, 0.03, s * 0.115, 0.02, 0.05); mesh(head, PG.sph, M.eye, 0.02, 0.018, 0.016, s * 0.122, 0.025, 0.062); }
    const jaws = [], feel = [];
    for (const s of [-1, 1]) {
      const jw = joint(head, s * 0.06, -0.04, 0.11);
      mesh(jw, PG.sph, M.sec, 0.04, 0.032, 0.045, 0, 0, 0.01);
      mesh(jw, PG.cone, M.sec, 0.034, 0.15, 0.024, -s * 0.02, 0, 0.08, Math.PI / 2, 0, s * 0.35);
      mesh(jw, PG.cone, M.sec, 0.02, 0.07, 0.017, -s * 0.06, 0, 0.14, Math.PI / 2, 0, s * 1.3);   // the hooked tip
      for (let k = 0; k < 2; k++) mesh(jw, PG.cone, M.sec, 0.01, 0.03, 0.01, -s * (0.012 + k * 0.014), 0, 0.05 + k * 0.035, 0, 0, s * Math.PI / 2);   // its teeth
      jaws.push({ j: jw, s });
      const fj = joint(head, s * 0.085, 0.04, 0.09), f2 = joint(fj, s * 0.03, 0.03, 0.08);
      mesh(fj, PG.cyl8, M.sec, 0.014, 0.1, 0.014, s * 0.015, 0.015, 0.04, 1.1, 0, -s * 0.35);
      for (let k = 0; k < 3; k++) mesh(f2, PG.sph, M.sec, 0.017 + k * 0.005, 0.017 + k * 0.005, 0.022, s * k * 0.012, k * 0.012, k * 0.022);   // the club
      feel.push({ j: fj, k: f2, s });
    }
    // six short thick legs: a hip, a heavy thigh up and out, a shin down to the ground with spurs, a hooked foot
    const legs = [];
    const LEG = [[0.24, 0.26, 0.55, 0], [0.0, 0.28, 0.0, 1], [-0.24, 0.25, -0.6, 0]];
    for (const [z, x, yaw, g] of LEG) for (const s of [-1, 1]) {
      const cx = joint(ball, s * x, -0.05, z); cx.rotation.y = -s * yaw;
      const fm = joint(cx, 0, 0, 0);
      mesh(fm, PG.sph, M.sec, 0.07, 0.065, 0.075, 0, 0, 0);                                        // the hip
      mesh(fm, PG.cyl8, M.sec, 0.062, 0.2, 0.055, s * 0.1, 0, 0, 0, 0, Math.PI / 2);
      mesh(fm, PG.sph, M.sec, 0.075, 0.06, 0.06, s * 0.09, 0.012, 0);                               // its swell
      mesh(fm, PG.sph, M.sec, 0.055, 0.052, 0.052, s * 0.2, 0, 0);                                  // the knee
      const tb = joint(fm, s * 0.2, 0, 0);
      mesh(tb, PG.cyl8, M.sec, 0.05, 0.22, 0.046, s * 0.11, 0, 0, 0, 0, Math.PI / 2);
      mesh(tb, PG.cone, M.sec, 0.04, 0.2, 0.036, s * 0.3, 0, 0, 0, 0, -s * Math.PI / 2);
      for (const b of [0.1, 0.2, 0.29]) mesh(tb, PG.cone, M.sec, 0.016, 0.06, 0.016, s * b, -0.04, 0, 0, 0, s * 2.4);
      mesh(tb, PG.cone, M.sec, 0.026, 0.075, 0.02, s * 0.37, -0.012, 0, 0, 0, -s * Math.PI / 2 + s * 0.4);   // the foot's hook
      legs.push({ cx, fm, tb, s, yaw, g: (g + (s > 0 ? 1 : 0)) % 2, z });
    }
    // cracks in the rock (dark seams)
    for (const [i, x, y, z, l, ry, rz] of [[3, 0.25, 0.15, 0.02, 0.16, 0.5, 0.5], [3, 0.31, 0.12, -0.07, 0.09, -0.4, 0.6], [3, -0.22, 0.15, 0.04, 0.12, 0.8, -0.5], [3, -0.33, 0.1, -0.05, 0.1, -0.3, -0.7]]) mesh(segs[i], PG.box, M.dark, 0.008, 0.014, l, x, y, z, 0.2, ry, rz);
    mergeParts('ob', root, new Set([M.skin, M.sec, crysM]));
    // rolled up, what shows in the ring's sides: the black belly drawn in tight, its plates' seams running out from the middle like
    // spokes, the legs folded flat over it with their hooked feet out at the rim (shown only as it rolls up)
    const Rc0 = OB.L / (2 * Math.sin(OB.TH / 2)), belly = joint(ball, 0, 0, 0);
    mesh(belly, PG.sph, M.sec, 0.24, Rc0 * 1.25, Rc0 * 1.25, 0, 0, 0);
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) { const a = (3 - i - 0.5) * OB.TH; mesh(belly, PG.box, M.dark, 0.012, 0.01, Rc0 * 1.1, s * 0.205, Math.sin(a) * Rc0 * 0.62, Math.cos(a) * Rc0 * 0.62, -a, 0, 0); }
    belly.visible = false;

    // ---- how it moves. S: what the body keeps of itself between frames
    const S = { t: null, curl: 0, roll: 0, ry: null, px: null, pz: null, bump: 0, shed: 0, shedT: 99, post: 1, lift: 0, was: 0 };
    const ev = { bounce: 0, shed: 0, clack: 0 };
    const RB = (OB.BY) * 1.0;   // (the rolled-up ball's radius, to the plates' backs)
    const Rc = L / (2 * Math.sin(TH / 2));
    const pose = (curl, jit, t) => {
      for (let i = 0; i < N; i++) { const h = hinges[i]; if (!h) continue; h.j.rotation.x = h.s * (REST + (TH - REST) * curl) + (jit ? Math.sin(t * 61 + i * 2.1) * jit : 0); h.j.rotation.z = jit ? Math.sin(t * 47 + i * 1.3) * jit * 0.6 : 0; }
      segs[3].position.y = Rc * curl; segs[3].rotation.x = jit ? Math.sin(t * 53) * jit * 0.5 : 0;
    };
    const legPose = (a, fold, splay) => {
      for (const l of legs) {
        const ph = a.walk * 1.25 + (l.g ? Math.PI : 0), sw = Math.sin(ph), up = Math.max(0, Math.cos(ph));
        const mv = a.mv * (1 - fold);
        l.cx.rotation.y = -l.s * (l.yaw * (1 - fold * 0.6) + sw * 0.3 * mv);
        l.fm.rotation.z = l.s * (0.4 + up * 0.3 * mv - fold * 1.25 + splay * -0.25);
        l.tb.rotation.z = -l.s * (1.55 + fold * 1.45 - splay * 0.35);
        l.cx.rotation.x = fold * (l.z > 0 ? 0.5 : l.z < 0 ? -0.5 : 0);
        l.cx.scale.setScalar(1 - 0.22 * sm((fold - 0.55) / 0.45));   // (drawn in flat on the belly, the feet out at the rim)
      }
    };
    const crysAt = (k) => { for (const c of crys) c.j.scale.set(1, k, 1); };
    return {
      J: { ball, segs, head, jaws, feel, legs, crys, ev }, h: 0.75, r: 0.95, mats: [crysM], noCore: true,
      hits: [{ n: head, r: 0.15, part: 'head', o: V(0, -0.01, 0.05) }, { n: segs[3], r: 0.36, part: 'body', o: V(0, 0.02, 0) }, { n: segs[1], r: 0.3, part: 'body', o: V(0, 0.02, 0) }, { n: segs[5], r: 0.27, part: 'body', o: V(0, 0.02, 0) }],
      orn: { head, back: segs[3], backZ: [0, 0], backY: 0.2 },
      animate(a) {
        const dt = tick(S, a.t), fresh = dt < 0, d = Math.max(0, dt);
        const run = a.atk >= 0.95, rollWind = band(a.atk, 0.24, 0.26) && a.wind > 0, shake = !a.atk && a.wind > 0;
        const falling = band(a.atk, 0.65, 0.67), burst = band(a.atk, 0.79, 0.81);
        // rolled up: in the wind-up it draws in its legs, then its head, then rolls itself shut; it opens again after
        const want = run ? 1 : rollWind ? sm((a.wind - 0.15) / 0.75) : 0;
        if (fresh || want >= S.curl) S.curl = want; else S.curl = Math.max(want, S.curl - d * 2.6);
        if (S.was && !run) S.post = 0;
        S.was = run ? 1 : 0; S.post = Math.min(1, S.post + d * 0.9);
        const curl = S.curl, fold = Math.max(curl, rollWind ? sm(a.wind / 0.4) : 0);
        // the turning: by how far the body has come along the ground (so it rolls true on every screen)
        const g = root.parent, px = g ? g.position.x : 0, pz = g ? g.position.z : 0, ry = g ? g.rotation.y : 0;
        if (!fresh && S.px != null && curl > 0.9) {
          const dx = px - S.px, dz = pz - S.pz, f = dx * Math.sin(ry) + dz * Math.cos(ry);
          S.roll += f / (RB * 1.15);
          let dy = ry - S.ry; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
          if (run && Math.abs(dy) > 0.5) { S.bump = 1; ev.bounce = 1; }
        }
        S.px = px; S.pz = pz; S.ry = ry;
        S.bump = Math.max(0, S.bump - d * 5);
        // the crystals: shaken loose (they fall off it), grown back slowly after
        if (falling && S.shed < 0.5) { S.shed = 1; S.shedT = 0; ev.shed = 1; }
        if (!falling && !burst) S.shed = 0;
        S.shedT += d;
        const regrow = S.shedT < 0.12 ? 1 - S.shedT / 0.12 * 0.72 : Math.min(1, 0.28 + sm((S.shedT - 1.5) / 5) * 0.72);
        crysAt(regrow);
        const glow = shake ? a.wind * a.wind : falling ? 1 : burst ? 0.5 : 0;
        crysM.emissiveIntensity = 0.12 + glow * 0.7 + (run ? 0.08 : 0);
        // rattling its plates in the shake; the plates jolt as it strikes a wall
        const jit = shake ? 0.035 * a.wind * a.wind : falling ? 0.03 : S.bump * 0.05;
        pose(curl, jit, a.t);
        // the ball: rolling (and riding up on its crystals as they come round under it), or the body on its legs
        let lift = 0;
        if (curl > 0.01) {
          for (const c of crys) { const ang = (3 - c.i) * TH * curl + S.roll * curl, rho = Rc * curl + OB_PLATE[c.i][1] + c.h * c.j.scale.y * 0.9, y = rho * Math.cos(ang); if (-y > RB) lift = Math.max(lift, -y - RB); }
          if (lift > 0.02 && S.lift <= 0.02 && run) ev.clack = 1;
        }
        S.lift = lift;
        ball.rotation.x = S.roll * curl - a.flinch * 0.18 * (1 - curl) + (rollWind ? -0.12 * sm(a.wind / 0.5) * (1 - curl) : 0);
        ball.rotation.z = Math.sin(a.walk * 1.25) * 0.03 * a.mv * (1 - curl) + (1 - S.post) * Math.sin(S.post * 20) * 0.12 * (1 - S.post);
        const stand = shake ? 0.05 * sm(a.wind * 2) : 0, crouch = burst ? -0.06 : falling ? 0.03 : 0;
        ball.position.y = BW + (BY - BW) * curl + lift * curl + Math.abs(Math.sin(a.walk * 2.5)) * 0.012 * a.mv * (1 - curl) + stand + crouch + (a.stunned ? -0.05 : 0) - curl * 0.005;
        ball.scale.set(1 + S.bump * 0.06, 1 - S.bump * 0.08, 1 + S.bump * 0.04);
        belly.visible = curl > 0.5; belly.scale.setScalar(Math.max(0.01, sm((curl - 0.5) / 0.5)));
        legPose(a, fold, (a.stunned ? 1 : 0) + (1 - S.post) * 0.6 + (burst ? 0.5 : 0));
        // the head: feeling about at rest, drawn in under the shield to roll, thrown up when struck
        head.rotation.x = Math.sin(a.t * 0.9) * 0.06 + fold * 0.7 + (shake ? 0.15 * a.wind : 0) - a.flinch * 0.35 + (a.stunned ? 0.3 : 0);
        head.rotation.y = Math.sin(a.t * 0.6) * 0.12 * (1 - fold) + (shake ? Math.sin(a.t * 40) * 0.05 * a.wind : 0);
        const open = 0.18 + Math.max(0, Math.sin(a.t * 1.7)) * 0.2 + (shake ? 0.35 * a.wind : 0) + (falling ? 0.5 : 0) + a.flinch * 0.4 - fold * 0.3;
        for (const jw of jaws) jw.j.rotation.y = jw.s * Math.max(-0.1, open);
        for (const f of feel) { f.j.rotation.x = Math.sin(a.t * 2.3 + f.s) * 0.25 - 0.1 + fold * 1.3; f.j.rotation.y = f.s * (0.3 + Math.sin(a.t * 1.7 + f.s * 2) * 0.2) * (1 - fold); f.k.rotation.x = Math.sin(a.t * 3.1 + f.s) * 0.3; }
      },
      // it rolls over on to its side (the crystals under it), the legs drawn up and kicking, then still; the light goes out of the ore
      die(e) {
        const T = e.deathT, I = e.model.inner, side = e.yaw > 0 ? 1 : -1, k = sm(T / 0.55);
        I.rotation.z = 0; I.position.y = 0;
        S.curl = 0; pose(0, Math.max(0, 0.03 * (1 - T)), T); belly.visible = false;
        ball.rotation.set(-0.08 * k, 0, side * 1.62 * k);
        ball.position.y = BW + Math.sin(Math.min(1, T / 0.55) * Math.PI) * 0.18 + k * 0.12;
        ball.scale.set(1, 1, 1);
        const kick = Math.exp(-T * 1.6);
        for (const l of legs) {
          const q = Math.sin(T * 13 + l.z * 9 + l.s) * kick;
          l.cx.scale.setScalar(1); l.cx.rotation.x = 0; l.cx.rotation.y = -l.s * l.yaw * 0.6; l.fm.rotation.z = l.s * (0.4 + k * 0.9 + q * 0.35); l.tb.rotation.z = -l.s * (1.55 + k * 0.9 + q * 0.4);
        }
        head.rotation.x = 0.4 * k; for (const jw of jaws) jw.j.rotation.y = jw.s * (0.5 - 0.4 * k);
        crysM.emissiveIntensity = Math.max(0.01, 0.12 * (1 - T / 1.4)); M.eye.emissiveIntensity = Math.max(0, 0.9 * (1 - T / 0.8));
      },
      // what it throws off as it goes (each screen its own)
      fx(e, dt, near) {
        const R = Math.random, q = new THREE.Vector3();
        if (ev.bounce) {
          ev.bounce = 0;
          for (const c of crys) { c.j.getWorldPosition(q); G.fx.sparks(q, null, near ? 6 : 3, 0x9ae8ff, 5); }
          e.centerPos && G.fx.dust(e.centerPos(), V(0, 0.6, 0), 0x6a6458, 5);
        }
        if (ev.clack) { ev.clack = 0; if (near) { q.set(e.pos.x, e.pos.y + 0.05, e.pos.z); G.fx.sparks(q, V(0, 1, 0), 3, 0x9ae8ff, 3); } }
        if (ev.shed) {
          ev.shed = 0;
          for (const c of crys) { c.j.getWorldPosition(q); q.y += 0.1; G.fx.debris(q, shardMat(), 3, 0.08, 3.5); G.fx.sparks(q, V(0, 1, 0), 4, 0x80e8ff, 3); }
        }
        if (S.curl > 0.9 && e.atk >= 0.95 && R() < dt * 12) { q.set(e.pos.x + (R() - 0.5) * 0.4, e.pos.y + 0.05, e.pos.z + (R() - 0.5) * 0.4); G.fx.dust(q, V(0, 0.4, 0), 0x5a5a60, 1); }
      },
    };
  };

  // ---------------------------------------------------------------- 闇泳ぎのエイ
  // A flat diamond of a ray: a thick middle (the head with its eyes on top and the breathing holes behind them) thinning out to two
  // pointed wings, a pale belly with the mouth and the gill slits, two small fins at the root of the tail; a whip of a tail as long as
  // the body is wide, a sting of bone at its end. Black-violet slick hide above, a thin violet line of light along the wings' front
  // edges. It swims in the air: waves run back along the wings, slow beats over them. The wings are one shape bent each frame
  const VR = { S: 0.92, NU: 14, NV: 12, TAIL: [0.24, 0.22, 0.2, 0.18, 0.17, 0.16, 0.14, 0.12] };
  const vrLE = (a) => 0.5 - 0.53 * Math.pow(a, 0.9) + 0.07 * Math.sin(Math.PI * a);
  const vrTE = (a) => -0.03 - 0.43 * Math.pow(1 - a, 1.4);
  const vrT = (a) => (0.058 * Math.pow(1 - a, 2.2) + 0.006 * (1 - a)) * (1 - Math.pow(a, 8));
  // the shape at rest (top, belly, the lines of light): places, corners, uv; each body is given its own copy to bend
  const vrRest = () => gk('vr_rest', () => {
    const { S, NU, NV } = VR, nc = NU * 2 + 1, nr = NV + 1, P = [], UV = [], I = [], groups = [];
    const at = (u, v, top) => {
      const a = Math.abs(u), zl = vrLE(a), zt = vrTE(a), z = zl + (zt - zl) * v, x = u * S, p = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.6), T = vrT(a);
      const hump = 0.022 * Math.exp(-((a / 0.22) ** 2) - (((z - 0.22) / 0.2) ** 2));
      return [x, top ? T * p + hump : -T * p * 0.55, z];
    };
    for (const top of [1, 0]) {
      const base = P.length / 3, i0 = I.length;
      for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const u = i / NU - 1, v = j / NV, q = at(u, v, top); P.push(...q); UV.push(q[0] * 3, q[2] * 3); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < nc - 1; i++) {
        const a = base + j * nc + i, b = a + 1, c = a + nc, d = c + 1;
        if (top) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
      }
      groups.push([i0, I.length - i0, top ? 0 : 1]);
    }
    // the lines of light: a thin band over the top along each wing's front edge
    const i0 = I.length, NS = 14;
    for (const sd of [-1, 1]) {
      const base = P.length / 3;
      for (let i = 0; i <= NS; i++) for (const v of [0.03, 0.07]) {
        const a = 0.16 + (0.97 - 0.16) * i / NS, w = v === 0.03 ? v : 0.03 + 0.04 * (1 - a * 0.6), q = at(sd * a, w, 1); P.push(q[0], q[1] + 0.003, q[2]); UV.push(0, 0);
      }
      for (let i = 0; i < NS; i++) { const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3; if (sd > 0) I.push(a, c, b, c, d, b); else I.push(a, b, c, c, b, d); }
    }
    groups.push([i0, I.length - i0, 2]);
    return { P: new Float32Array(P), UV: new Float32Array(UV), I, groups };
  });
  Object.assign(X.PLANCOL, { voidray: { skin: '#1c1424', sec: '#8a8690', rough: 0.35, blood: 0x2a1030, tex: 'skin' } });

  B.voidray = function (root, M) {
    PGs();
    const { TAIL } = VR, R0 = vrRest();
    // (a slick hide: no grain of scales on it, only a fine unevenness under the shine; the belly paler and duller)
    M.skin.map = null; M.skin.roughness = 0.3; M.skin.metalness = 0.05; M.skin.color.set(0x1d1426);
    M.sec.map = null; M.sec.roughness = 0.6; M.sec.color.set(0x77737c);
    { const t = TX('leather'); if (t) for (const m of [M.skin, M.sec]) { m.normalMap = t.normalMap; m.normalScale = new THREE.Vector2(0.35, 0.35); } }
    const glowM = new THREE.MeshStandardMaterial({ color: 0x140c18, emissive: M.eye.emissive.clone(), emissiveIntensity: 0.22, roughness: 0.4 });
    const boneM = new THREE.MeshStandardMaterial({ color: 0x4a4038, emissive: M.eye.emissive.clone(), emissiveIntensity: 0, roughness: 0.45 });
    M.all.push(glowM, boneM); M.eye.emissiveIntensity = 0.7;
    const geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(R0.P.slice(), 3);
    geo.setAttribute('position', pos); geo.setAttribute('uv', new THREE.BufferAttribute(R0.UV.slice(), 2)); geo.setIndex(R0.I.slice());
    for (const [s0, n, m] of R0.groups) geo.addGroup(s0, n, m);
    geo.computeVertexNormals(); pos.setUsage(THREE.DynamicDrawUsage);
    const body = joint(root, 0, 0, 0), disc = part(body, geo, [M.skin, M.sec, glowM], 0, 0, 0);
    disc.frustumCulled = false;
    // the eyes on top of the head, the holes it breathes through behind them; the fins at the tail's root
    for (const s of [-1, 1]) {
      mesh(body, PG.sph, M.skin, 0.045, 0.03, 0.055, s * 0.11, 0.058, 0.27);
      mesh(body, PG.sph, M.dark, 0.022, 0.014, 0.026, s * 0.118, 0.078, 0.285); mesh(body, PG.sph, M.eye, 0.012, 0.008, 0.014, s * 0.12, 0.083, 0.295);
      mesh(body, PG.sph, M.dark, 0.026, 0.01, 0.034, s * 0.1, 0.058, 0.17, 0, s * 0.3, 0);
      mesh(body, PG.sph, M.skin, 0.1, 0.014, 0.075, s * 0.1, -0.005, -0.44, 0, s * 0.5, 0);
    }
    // under it: the mouth, the gill slits in two rows
    mesh(body, PG.box, M.dark, 0.11, 0.008, 0.012, 0, -0.04, 0.33);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) mesh(body, PG.box, M.dark, 0.035, 0.006, 0.006, s * (0.12 + k * 0.01), -0.036, 0.22 - k * 0.04, 0, s * (0.5 + k * 0.08), 0);
    // the tail: a whip of joints, a sting of bone at its end with teeth along it
    const tail = [], tailS = []; let tp = body, tz = -0.45, tr = 0.034;
    for (let i = 0; i < TAIL.length; i++) {
      const l = TAIL[i], j = joint(tp, 0, 0.0, tz), sj = joint(j, 0, 0, 0), r1 = tr * (1 - 0.17);
      mesh(sj, PG.sph, M.skin, tr, tr * 0.85, tr * 0.9, 0, 0, 0);
      mesh(sj, PG.cyl8, M.skin, tr * 0.96, l, tr * 0.82, 0, 0, -l / 2, Math.PI / 2);
      tail.push(j); tailS.push(sj); tp = j; tz = -l; tr = r1;
    }
    const sting = joint(tp, 0, 0, tz);
    mesh(sting, PG.cone, boneM, 0.016, 0.16, 0.01, 0, 0, -0.08, -Math.PI / 2);
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) mesh(sting, PG.cone, boneM, 0.005, 0.022, 0.004, s * (0.012 - k * 0.002), 0, -0.03 - k * 0.03, -Math.PI / 2 - 0.2, 0, s * 0.6);
    mergeParts('vr', root, new Set([M.skin, M.sec, disc]));
    // (each joint's piece of the tail hangs on a node of its own (tailS), drawn out along its length as the lash stretches it)
    const TL = TAIL.reduce((s, l) => s + l, 0), STL = 0.16, tgt = new THREE.Vector3();

    // ---- how it moves: the bend of the wings each frame (a few numbers eased towards what it is doing), the tail's joints, the body
    const S = { t: null, pf: 0, pu: 0, Af: 0.05, wf: 2.2, Au: 0.045, wu: 5, ku: 8, ex: 1.3, dih: 0, sweep: 0, lift: 0, pitch: 0, roll: 0, dip: 0, sg: 0, lash: 0, ry: null, yr: 0, skip: 0 };
    const P0 = R0.P, PA = pos.array, NV3 = P0.length / 3;
    const bend = (force) => {
      if (!force && ++S.skip % 2 && root.parent && G.camera && root.parent.position.distanceTo(G.camera.position) > 30) return;
      const pf = Math.sin(S.pf), Af = S.Af, Au = S.Au, ku = S.ku, ex = S.ex, dih = S.dih, sw = S.sweep, rl = S.roll;
      for (let i = 0; i < NV3; i++) {
        const x = P0[i * 3], y = P0[i * 3 + 1], z = P0[i * 3 + 2], a = Math.min(1, Math.abs(x) / VR.S), a2 = a * a;
        const und = Au * Math.pow(a, ex) * Math.sin(S.pu + ku * z + (x < 0 ? 0.35 : 0));
        PA[i * 3 + 1] = y - 0.035 * a2 + dih * a2 + Af * Math.pow(a, 1.7) * pf + und + rl * x * a;
        PA[i * 3 + 2] = z - sw * a2;
      }
      pos.needsUpdate = true; geo.computeVertexNormals();
    };
    const ease = (k, v, r, d) => { S[k] += (v - S[k]) * Math.min(1, r * d); };
    return {
      J: { body, disc, tail, sting }, h: 0.5, r: 0.45, fly: true, own: [geo],
      hits: [{ n: body, r: 0.15, part: 'head', o: V(0, 0.03, 0.3) }, { n: body, r: 0.26, part: 'body', o: V(0, 0, -0.02) },
        { n: body, r: 0.17, part: 'body', o: V(-0.42, 0, -0.03) }, { n: body, r: 0.17, part: 'body', o: V(0.42, 0, -0.03) },
        { n: body, r: 0.1, part: 'body', o: V(-0.68, -0.01, -0.04) }, { n: body, r: 0.1, part: 'body', o: V(0.68, -0.01, -0.04) }],
      orn: { head: body, back: body, backZ: [0, 0], backY: 0.07 },
      animate(a) {
        const dt = tick(S, a.t), fresh = dt < 0, d = fresh ? 1 : dt;
        const glide = a.atk >= 0.95, passW = !a.atk && a.wind > 0, stingW = band(a.atk, 0.19, 0.21) && a.wind > 0, strike = a.atk >= 0.64 && a.atk <= 0.91 && !a.wind;
        const u = strike ? (0.9 - a.atk) / 0.25 : 0, w = a.wind;
        // the turn it is making (from how its heading changes): it banks into it
        const g = root.parent, ry = g ? g.rotation.y : 0;
        if (!fresh && S.ry != null && dt > 0) { let dy = ry - S.ry; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; ease('yr', U.clamp(dy / dt, -3, 3), 4, d); }
        S.ry = ry;
        // what the wings do
        let Af = 0.05 + 0.05 * a.mv, wf = 2.2 + 1.2 * a.mv, Au = 0.045, wu = 5, ku = 8, ex = 1.3, dih = 0, sweep = 0, lift = Math.sin(a.t * 1.1) * 0.03, pitch = -0.04 * a.mv, dip = 0;
        if (passW) { const k = sm(w / 0.6); Af *= 1 - k * 0.7; Au = 0.045 + 0.02 * k; wu = 5 + 5 * k; dih = 0.22 * k; lift = 0.12 * k; pitch = -0.12 * k; }
        if (glide) { Af = 0; Au = 0.03; wu = 15; ku = 13; ex = 3; dih = -0.04; sweep = 0.12; pitch = 0.14; dip = -0.45; }
        if (stingW) { const k = sm(w / 0.7), l = sm((w - 0.8) / 0.2); Af = 0.03; dih = -0.1 * k + 0.25 * l; pitch = -0.9 * k * (1 - l) + 0.3 * l; dip = -0.55 * l; lift = 0.16 * k; }
        if (strike) { const l = 1 - sm((u - 0.25) / 0.75); Af = 0.03; dih = 0.25 * l; pitch = 0.3 * l; dip = -0.55 * l; }
        if (a.stunned) { Af = 0.015; wf = 1.2; dih = -0.12; pitch = 0.15; }
        dih += a.flinch * 0.3; pitch -= a.flinch * 0.25;
        const r = fresh ? 99 : glide || strike ? 10 : 5;
        ease('Af', Af, r, d); ease('wf', wf, r, d); ease('Au', Au, r, d); ease('wu', wu, r, d); ease('ku', ku, r, d); ease('ex', ex, r, d); ease('dih', dih, r * 1.4, d); ease('sweep', sweep, r, d);
        ease('lift', lift, 6, d); ease('pitch', pitch, glide || strike || stingW ? 12 : 5, d); ease('dip', dip, glide || strike || stingW ? 9 : 3, d);
        S.roll = -S.yr * 0.06;
        S.pf += S.wf * d; S.pu += S.wu * d;
        bend(fresh);
        body.position.y = S.lift + S.dip + Math.sin(S.pf - 0.6) * S.Af * 0.25;
        body.rotation.x = S.pitch + Math.sin(S.pf + 1.2) * S.Af * 0.3; body.rotation.z = S.yr * 0.12; body.position.z = 0;
        // the tail: a slow wave down it; drawn out straight in the glide; in the wind-up the body stands up on end and the tail is arched
        // back over it; then the body pitches over forwards and the tail comes over the top, drawn out to its whole length, the sting
        // down on the far end of the marked lane (fieldfoes_b.js K.sting: LEN 6 m from under it), held there a moment, drawn back
        const cock = stingW ? sm(w / 0.75) : 0, lash = stingW ? sm((w - 0.8) / 0.2) : strike ? 1 - sm((u - 0.35) / 0.65) : 0;
        // (drawn back: first it is drawn in short along the ground, then dropped back under the body as it swims on)
        const pull = strike ? 1 - sm((u - 0.2) / 0.3) : lash, over = strike ? Math.PI * 2 : 0;
        const CK = [0.75, 0.7, 0.6, 0.5, 0.45, 0.35, 0.25, 0.1], calm = glide ? 0.15 : 1;
        let phi = 0, k = 1;
        if (lash > 0) {
          // where the lane's far end is, in the body's own space; the body pitched over steeper than the line down to it
          if (g) {
            const gp = g.position, fy = G.world && G.world.navFloor ? G.world.navFloor(gp.x + Math.sin(ry) * 6, gp.z + Math.cos(ry) * 6, gp.y) : -Infinity;
            tgt.set(gp.x + Math.sin(ry) * 6, isFinite(fy) && fy > gp.y - 9 ? fy + 0.05 : gp.y - 3.2, gp.z + Math.cos(ry) * 6);
            g.updateWorldMatrix(true, true); root.worldToLocal(tgt);
          } else tgt.set(0, -1.9, 3.4);
          const bz = 0.5 * lash, by = U.lerp(body.position.y, -0.3, lash), p = U.lerp(body.rotation.x, U.clamp(Math.atan2(by - tgt.y, tgt.z - bz) + 0.5, 0.7, 1.3), lash);
          body.position.set(0, by, bz); body.rotation.x = p; S.pitch = p; S.dip = by - S.lift;
          const ty = tgt.y - by, tz = tgt.z - bz, cy = ty * Math.cos(p) + tz * Math.sin(p), cz = -ty * Math.sin(p) + tz * Math.cos(p) + 0.45;
          phi = Math.atan2(cy, -cz); if (phi < 0.5) phi += Math.PI * 2;
          k = U.clamp((Math.hypot(cy, cz) - STL) / TL, 1, 3.4);
        }
        const kk = 1 + (k - 1) * pull, th = 1 + 0.4 * pull;
        for (let i = 0; i < tail.length; i++) {
          const wv = Math.sin(a.t * 2.1 - i * 0.75) * 0.07 * calm + Math.sin(a.t * 17 - i) * 0.02 * (glide ? 1 : 0);
          const rest = wv * (1 - cock) + CK[i] * cock - S.pitch * (i === 0 ? 0.6 : 0) * (1 - cock);
          // (laid out: all the bend at its root, a little whip left in it until it is drawn out straight)
          const laid = i === 0 ? phi + 0.3 * (1 - lash) : -0.3 * (1 - lash) / 7;
          tail[i].rotation.x = i === 0 ? rest + over + (laid - rest - over) * lash : rest + (laid - rest) * lash;
          tail[i].rotation.y = (Math.sin(a.t * 1.4 - i * 0.6) * 0.1 * (i / tail.length) * calm * (1 - cock) - S.yr * 0.05 * (i < 3 ? 1 : 0)) * (1 - lash);
          tailS[i].scale.set(th, th, kk);
          if (i) tail[i].position.z = -TAIL[i - 1] * kk;
        }
        sting.position.z = -TAIL[TAIL.length - 1] * kk;
        // the lines of light and the sting
        glowM.emissiveIntensity = 0.22 + (passW ? w * 0.8 : 0) + (glide ? 0.9 : 0);
        boneM.emissiveIntensity = stingW ? 0.2 + 2.2 * w : strike ? 2.4 * (1 - u) : 0;
      },
      // the wings stop: it slides down out of the air, turning over as it falls, and lies on its back, the wings draped; the edges
      // shiver a moment, the light along them goes out
      die(e) {
        const T = e.deathT, I = e.model.inner, side = e.yaw > 0 ? 1 : -1, k = sm((T - 0.15) / 0.7);
        I.rotation.z = side * Math.PI * k; I.rotation.x = 0.15 * Math.sin(Math.min(1, T / 0.8) * Math.PI); I.position.y = -0.18 * k;
        S.Af = 0.04 * Math.exp(-T * 3); S.pf += 0.1 + Math.sin(T * 7) * 0.05; S.Au = 0.03 * Math.exp(-T * 1.5); S.pu += 0.25; S.ex = 2; S.ku = 10;
        S.dih = 0.12 * k - 0.15 * (1 - k); S.sweep = 0; S.roll = 0; bend(true);
        body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
        for (let i = 0; i < tail.length; i++) { tailS[i].scale.set(1, 1, 1); if (i) tail[i].position.z = -TAIL[i - 1]; }
        sting.position.z = -TAIL[TAIL.length - 1];
        for (let i = 0; i < tail.length; i++) { tail[i].rotation.x = (-0.05 + Math.sin(i * 1.7) * 0.08) * k + Math.sin(T * 9 - i) * 0.1 * Math.exp(-T * 2); tail[i].rotation.y = Math.sin(i * 2.3 + 1) * 0.12 * k; }
        glowM.emissiveIntensity = Math.max(0, 0.22 * (1 - T / 1.2)); boneM.emissiveIntensity = 0; M.eye.emissiveIntensity = Math.max(0, 0.7 * (1 - T / 0.6));
      },
      fx(e, dt, near) {
        // the glide: a black smoke off the wing tips and the tail
        if (e.atk >= 0.95 && Math.random() < dt * 30) {
          const q = new THREE.Vector3(Math.random() < 0.5 ? -0.85 : 0.85, 0, -0.1); disc.localToWorld(q); G.fx.smoke(q, 1, 0.45, 0x120e18, 0.15, 1.1);
          if (Math.random() < 0.5) { tail[5].getWorldPosition(q); G.fx.smoke(q, 1, 0.35, 0x120e18, 0.1, 0.9); }
        }
      },
    };
  };

  // ---------------------------------------------------------------- 大ヒル
  // A worm as long as a man is tall and as thick as a thigh: flattened, ringed all along, thickest two thirds of the way back. Wet dark
  // green, two yellow lines down its back broken by black flecks. At the front a round sucker with a thick lip, red inside, three pale
  // jaws in it and a dark throat; small dark eye spots over it. At the back a broad sucker under the tail. It goes by drawing itself in
  // and stretching out again, the waves running back along it
  const LC = { N: 11, A: 5, L: 0.17, RY: 0.2, RAD: [0.12, 0.165, 0.2, 0.225, 0.245, 0.26, 0.27, 0.265, 0.245, 0.215, 0.17] };
  // the skin's rings (s: along the body in joints, 0 the front joint; past the ends, the neck and the drawn-out tail), the corners
  // round each ring (flattened, the belly flat), their colours and uv: made once, shared; each body bends its own copy of the places
  const LC_SIDES = 22, LC_PER = 6, LC_S0 = -0.8, LC_S1 = LC.N - 1 + 1.1;
  const lcTube = () => gk('lc_tube', () => {
    const { N, RAD } = LC, NR = Math.round((LC_S1 - LC_S0) * LC_PER) + 1, NC = LC_SIDES + 1, n = NR * NC + 1;
    const S = new Float32Array(NR), R = new Float32Array(NR), EX = new Float32Array(NC), EY = new Float32Array(NC);
    const col = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    const radAt = (s) => { const i = Math.max(0, Math.min(N - 2, Math.floor(s))), t = sm(Math.max(0, Math.min(1, s - i))); return RAD[i] + (RAD[i + 1] - RAD[i]) * t; };
    for (let k = 0; k < NC; k++) {
      const a = k / LC_SIDES * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      EX[k] = c * (1 + 0.06 * Math.max(0, -sn)); EY[k] = 0.78 * (sn >= 0 ? sn : -Math.pow(-sn, 1.6) * 0.5);   // (round over the back, flat beneath)
    }
    for (let j = 0; j < NR; j++) {
      const s = LC_S0 + (LC_S1 - LC_S0) * j / (NR - 1); S[j] = s;
      let r = s < 0 ? RAD[0] * (1 - 0.32 * sm(-s / -LC_S0)) : s > N - 1 ? RAD[N - 1] * (1 - 0.78 * Math.pow((s - N + 1) / (LC_S1 - N + 1), 1.3)) : radAt(s);
      // the rings: three to a joint, each swelling to its back edge and lapped over the next
      const an = fr(s * 3 + 0.3), lap = 0.05 * an - 0.075 * sm((an - 0.84) / 0.16);
      R[j] = r * (1 + lap * (s > N - 1 + 0.6 ? 0.3 : 1));
      for (let k = 0; k < NC; k++) {
        const v = j * NC + k, a = k / LC_SIDES, sn = Math.sin(a * Math.PI * 2), x = Math.cos(a * Math.PI * 2);
        // dark green, paler and duller beneath; two yellow lines down the back broken by black flecks; the rings' furrows darker
        let c = [0.024, 0.038, 0.018];
        if (sn < -0.2) c = [0.045, 0.045, 0.026];
        const line = (k === 4 || k === 7) && s > 0.3 && s < N - 0.6;
        if (line) c = h3(Math.floor(s * 3), x > 0 ? 1 : 2, 0, 7) < 0.25 ? [0.008, 0.008, 0.006] : [0.24, 0.16, 0.03];
        else if (sn > 0.3 && h3(Math.floor(s * 7), Math.floor(a * 30), 1, 3) < 0.07) c = [0.007, 0.008, 0.006];
        const fur = 1 - 0.45 * sm((an - 0.8) / 0.2);
        col[v * 3] = c[0] * fur; col[v * 3 + 1] = c[1] * fur; col[v * 3 + 2] = c[2] * fur;
        uv[v * 2] = a * 2; uv[v * 2 + 1] = s * 0.6;
        if (j < NR - 1 && k < LC_SIDES) { const b = v + NC; idx.push(v, b, v + 1, v + 1, b, b + 1); }
      }
    }
    const tip = NR * NC; col[tip * 3] = 0.024; col[tip * 3 + 1] = 0.038; col[tip * 3 + 2] = 0.018;
    for (let k = 0; k < LC_SIDES; k++) { const v = (NR - 1) * NC + k; idx.push(v, tip, v + 1); }
    return { NR, NC, n, S, R, EX, EY, col: new THREE.BufferAttribute(col, 3), uv: new THREE.BufferAttribute(uv, 2), idx };
  });
  Object.assign(X.PLANCOL, { leech: { skin: '#1e2a1c', sec: '#3a3a2a', rough: 0.15, blood: 0x4a0a0a, tex: 'skin' } });
  B.leech = function (root, M) {
    PGs();
    const { N, A, L, RY, RAD } = LC;
    // (wet: a smooth hide that shines, a fine unevenness under the shine)
    M.skin.map = null; M.skin.roughness = 0.2; M.skin.metalness = 0.05; M.skin.color.set(0x26321f);
    { const t = TX('leather'); if (t) { M.skin.normalMap = t.normalMap; M.skin.normalScale = new THREE.Vector2(0.5, 0.5); M.skin.userData.uvk = 7; } }
    const fleshM = new THREE.MeshStandardMaterial({ color: 0x5a1216, roughness: 0.3 });
    M.all.push(fleshM); M.tooth.color.set(0x8a7c68);
    const body = joint(root, 0, RY, 0), segs = [], hinge = [];
    segs[A] = joint(body, 0, 0, 0);
    for (let i = A - 1; i >= 0; i--) { segs[i] = joint(segs[i + 1], 0, 0, L); hinge[i] = 1; }
    for (let i = A + 1; i < N; i++) { segs[i] = joint(segs[i - 1], 0, 0, -L); hinge[i] = -1; }
    // the body: one skin drawn over the joints each frame (lc_skin), its rings shallow and lapped one over the next, flat beneath,
    // the yellow lines and the flecks painted on, the tail drawn out to a point over its sucker
    const tube = lcTube(), geo = new THREE.BufferGeometry(), tpos = new THREE.BufferAttribute(new Float32Array(tube.n * 3), 3);
    geo.setAttribute('position', tpos); geo.setAttribute('color', tube.col.clone()); geo.setAttribute('uv', tube.uv.clone()); geo.setIndex(tube.idx);
    tpos.setUsage(THREE.DynamicDrawUsage);
    const tubeM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.16, metalness: 0.08 }); M.all.push(tubeM);
    { const t = TX('leather'); if (t) { tubeM.normalMap = t.normalMap; tubeM.normalScale = new THREE.Vector2(0.3, 0.3); } }
    const skinM = new THREE.Mesh(geo, tubeM); skinM.frustumCulled = false; skinM.castShadow = true; body.add(skinM);
    // the front sucker: a thick lip round a red cup, three jaws, the throat; eye spots over it
    const mouth = joint(segs[0], 0, -0.01, 0.15);
    mesh(mouth, PG.torus, M.skin, 0.1, 0.085, 0.55, 0, 0, 0.0);
    mesh(mouth, PG.sph, M.skin, 0.115, 0.095, 0.06, 0, 0, -0.03);
    mesh(mouth, PG.sph, fleshM, 0.092, 0.075, 0.02, 0, 0, 0.012);
    mesh(mouth, PG.sph, M.dark, 0.035, 0.03, 0.02, 0, -0.005, 0.02);
    for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3; mesh(mouth, PG.sph, M.tooth, 0.012, 0.03, 0.012, Math.cos(a) * 0.038, Math.sin(a) * 0.032, 0.026, 0, 0, a + Math.PI / 2); }
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) mesh(segs[0], PG.sph, M.dark, 0.008, 0.005, 0.008, s * (0.025 + k * 0.02), 0.09 - k * 0.004, 0.11 - k * 0.03);
    // the tail's sucker, broad, under its end
    mesh(segs[N - 1], PG.sph, M.skin, 0.17, 0.045, 0.16, 0, -0.1, -0.08);
    mergeParts('lc', root, new Set([M.skin]));

    // ---- how it moves
    const S = { t: null, sub: 0, sinkY: 0, rear: 0, lt: 0, prev: 0, yr: 0, ry: null, sq: 0, ev: 0 };
    const ev = { splash: 0, spit: 0 };
    const ease = (k, v, r, d) => { S[k] += (v - S[k]) * Math.min(1, r * d); };
    const lay = (a, o) => {
      // o: { wave, amp, lift, rear, thrust, flat, curlY, sq }
      for (let i = 0; i < N; i++) {
        // (a long wave: the front drawn out thin while the back is drawn up thick behind it, then the other way)
        const j = segs[i], q = Math.sin(o.wave - i * 0.32), f = 1 + o.amp * 1.35 * q - o.sq;
        if (i !== A) j.position.z = hinge[i] * L * f;
        const sc = 1 - (f - 1) * 0.7; j.scale.set(sc, sc, 1);
        let rx = o.lift * Math.sin(o.wave - i * 0.55 + 1.4) * (o.swim ? 1.8 : 1);
        if (i < A) { const k = (A - i) / A; rx += -o.rear * (i >= 2 ? 0.32 : -0.28) + o.thrust * (i >= 2 ? 0.1 : 0.2) + o.nod * k; }
        else if (i > A) rx += o.tailUp * (i - A) / (N - A) * 0.2;
        j.rotation.x = i === A ? 0 : rx;
        j.rotation.y = i === A ? 0 : (i < A ? 1 : -1) * o.curlY * (0.6 + Math.abs(i - A) * 0.1) + (o.swim ? Math.sin(o.wave * 0.7 - i * 0.6) * 0.05 : 0);
      }
      skin();
    };
    // the skin laid over the joints as they now are (in the body's space): each ring on a smooth line through the joints, turned and
    // swollen as the joints about it are (far off, every other frame)
    const JM = segs.map(() => new THREE.Matrix4()), JC = segs.map(() => new THREE.Vector3()), JX = segs.map(() => new THREE.Vector3()), JY = segs.map(() => new THREE.Vector3()), JZ = segs.map(() => new THREE.Vector3());
    const cp = new THREE.Vector3(), cx = new THREE.Vector3(), cy = new THREE.Vector3(), PA = tpos.array;
    let skip = 1;
    const cr = (a, b, c, d, t, k) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3); };
    function skin(force) {
      if (!force && ++skip % 2 && root.parent && G.camera && root.parent.position.distanceTo(G.camera.position) > 24) return;
      segs[A].updateMatrix(); JM[A].copy(segs[A].matrix);
      for (let i = A - 1; i >= 0; i--) { segs[i].updateMatrix(); JM[i].multiplyMatrices(JM[i + 1], segs[i].matrix); }
      for (let i = A + 1; i < N; i++) { segs[i].updateMatrix(); JM[i].multiplyMatrices(JM[i - 1], segs[i].matrix); }
      for (let i = 0; i < N; i++) {
        const e = JM[i].elements, s = segs[i].scale.x;
        JC[i].set(e[12], e[13], e[14]); JX[i].set(e[0], e[1], e[2]).normalize().multiplyScalar(s); JY[i].set(e[4], e[5], e[6]).normalize().multiplyScalar(s); JZ[i].set(e[8], e[9], e[10]).normalize();
      }
      const { NR, NC, S: SS, R: RR, EX, EY } = tube, n1 = N - 1;
      for (let j = 0; j < NR; j++) {
        const s = SS[j], r = RR[j];
        if (s < 0) { cp.copy(JC[0]).addScaledVector(JZ[0], -s * L); cx.copy(JX[0]); cy.copy(JY[0]); }
        else if (s > n1) { cp.copy(JC[n1]).addScaledVector(JZ[n1], -(s - n1) * L); cx.copy(JX[n1]); cy.copy(JY[n1]); }
        else {
          const i = Math.min(n1 - 1, Math.floor(s)), t = s - i, a = JC[Math.max(0, i - 1)], b = JC[i], c = JC[i + 1], d = JC[Math.min(n1, i + 2)];
          cp.set(cr(a, b, c, d, t, 'x'), cr(a, b, c, d, t, 'y'), cr(a, b, c, d, t, 'z'));
          cx.copy(JX[i]).lerp(JX[i + 1], t); cy.copy(JY[i]).lerp(JY[i + 1], t);
        }
        for (let k = 0; k < NC; k++) { const v = (j * NC + k) * 3, ex = EX[k] * r, ey = EY[k] * r; PA[v] = cp.x + cx.x * ex + cy.x * ey; PA[v + 1] = cp.y + cx.y * ex + cy.y * ey; PA[v + 2] = cp.z + cx.z * ex + cy.z * ey; }
      }
      const tv = NR * NC * 3; cp.copy(JC[n1]).addScaledVector(JZ[n1], -(LC_S1 - n1 + 0.12) * L); PA[tv] = cp.x; PA[tv + 1] = cp.y; PA[tv + 2] = cp.z;
      tpos.needsUpdate = true; geo.computeVertexNormals();
    }
    return {
      J: { body, segs, mouth, ev, rad: RAD }, h: 0.5, r: 0.42, mats: [], noCore: true, own: [geo],
      hits: [{ n: segs[0], r: 0.16, part: 'head', o: V(0, 0.01, 0.07) }, { n: segs[3], r: 0.24, part: 'body' }, { n: segs[6], r: 0.27, part: 'body' }, { n: segs[9], r: 0.22, part: 'body' }],
      orn: { head: segs[0], back: segs[A], backZ: [0, 0], backY: 0.2 },
      animate(a) {
        const dt = tick(S, a.t), fresh = dt < 0, d = fresh ? 1 : dt;
        const under = band(a.atk, 0.89, 0.91), leap = a.atk >= 0.95, spitW = !a.atk && a.wind > 0, spit = a.atk >= 0.59 && a.atk <= 0.86 && !a.wind;
        const u = spit ? (0.85 - a.atk) / 0.25 : 0;
        if (leap && !(S.prev >= 0.95)) { S.lt = 0; if (S.prev > 0.85) ev.splash = 1; }
        if (spit && !(S.prev >= 0.59 && S.prev <= 0.86)) ev.spit = 1;
        S.prev = a.atk; S.lt += d;
        // the turn it makes: the tail swings out behind it
        const g = root.parent, ry = g ? g.rotation.y : 0;
        if (!fresh && S.ry != null && dt > 0) { let dy = ry - S.ry; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; ease('yr', U.clamp(dy / dt, -4, 4), 5, d); }
        S.ry = ry;
        // under the water: as deep as the water lets it go (in shallows, down into the silt: what shows is the wake)
        let sinkY = -0.5;
        const zn = g && G.Water && G.Water.at ? G.Water.at(g.position, 1.6, 0.7) : null;
        if (zn) sinkY = Math.min(0, (zn.y || 0) + 0.01 - 0.47 - g.position.y);
        const subW = under ? (a.wind > 0 ? sm(a.wind / 0.9) : 1) : 0;
        if (fresh) S.sub = subW; else if (subW > S.sub) S.sub = subW; else S.sub = Math.max(subW, S.sub - d * (leap ? 6 : 2.5));
        S.sinkY = sinkY;
        const k = spitW ? sm(a.wind / 0.8) : spit ? 1 - sm((u - 0.3) / 0.7) : 0;
        ease('rear', k, fresh ? 99 : 10, d);
        const walkW = a.walk * (under ? 2.2 : 1.5);
        lay(a, {
          wave: walkW, amp: (under ? 0.08 : 0.16) * Math.max(a.mv, under ? 1 : 0) * (1 - S.rear) + (leap ? -0.06 : 0) + Math.sin(a.t * 1.3) * 0.02,
          lift: (under ? 0.1 : 0.05) * Math.max(a.mv, under ? 1 : 0), swim: under,
          rear: S.rear, thrust: spit ? (1 - u) * 0.6 * (1 - sm((u - 0.5) / 0.5)) : 0,
          nod: (spitW && a.wind < 0.5 ? 0 : 0) + (under && a.wind > 0 ? 0.25 * subW : 0) + (leap ? -0.35 + 0.7 * sm(S.lt / 0.45) : 0) + (!a.atk && !a.wind && !a.mv ? Math.sin(a.t * 0.8) * 0.12 - 0.08 : 0) + (a.stunned ? 0.2 : 0),
          tailUp: under && a.wind > 0 ? -subW * 2 : leap ? 0.6 * (1 - sm(S.lt / 0.5)) : 0,
          curlY: -S.yr * 0.05 + (a.stunned ? Math.sin(a.t * 2) * 0.05 : 0), sq: a.flinch * 0.15 + (spitW ? 0.06 * k : 0) - (leap ? 0.08 : 0),
        });
        // the throat swells as it gathers the slime; the mouth gapes to throw it, and to bite as it leaps
        const sw = spitW ? sm((a.wind - 0.2) / 0.6) * 0.25 : 0; segs[1].scale.multiplyScalar(1 + sw); segs[2].scale.multiplyScalar(1 + sw * 0.6);
        const gape = leap ? 1.45 : spit ? 1 + 0.6 * (1 - sm(u / 0.6)) : spitW ? (a.wind > 0.85 ? 1.3 : 0.75) : under ? 0.8 : 1 + Math.max(0, Math.sin(a.t * 2.1)) * 0.08;
        mouth.scale.set(gape, gape, 1);
        body.position.y = RY + S.sinkY * S.sub + (leap ? 0.05 : 0) + (spitW ? 0.0 : 0);
        body.rotation.x = (under && a.wind > 0 ? 0.25 * Math.sin(Math.min(1, a.wind) * Math.PI) : 0) + (leap ? -0.3 + 0.6 * sm(S.lt / 0.5) : 0);
        body.rotation.z = a.flinch * 0.15 * Math.sin(a.t * 30);
      },
      // it writhes, curling and straightening, and goes slack in a loose curve on its side
      die(e) {
        const T = e.deathT, I = e.model.inner, side = e.yaw > 0 ? 1 : -1, k = sm(T / 0.9), wr = Math.exp(-T * 1.8);
        I.rotation.z = side * 1.1 * k; I.position.y = 0.06 * k;
        body.position.y = RY; body.rotation.set(0, 0, 0); mouth.scale.set(0.9, 0.9, 1);
        lay({}, { wave: T * 9, amp: 0.1 * wr, lift: 0.06 * wr, swim: true, rear: 0, thrust: 0, nod: 0.1 * k, tailUp: 0, curlY: side * (0.16 * k + Math.sin(T * 7) * 0.2 * wr), sq: -0.04 * k });
      },
      fx(e, dt, near) {
        const q = new THREE.Vector3(), Wt = G.Water;
        if (ev.splash) { ev.splash = 0; segs[2].getWorldPosition(q); if (Wt && Wt.splash && Wt.at(q, 1.6, 1)) Wt.splash(q, 0.9); else G.fx.dust(q, V(0, 1, 0), 0x6a7a60, 6); }
        if (ev.spit) { ev.spit = 0; mouth.getWorldPosition(q); G.fx.blood(q, V(Math.sin(e.yaw), 0.6, Math.cos(e.yaw)), 0x6a8a28, near ? 10 : 5); }
        // under the water: a wake running before it, bubbles
        if (S.sub > 0.6 && Wt && Wt.ripple && (S.ev -= dt) <= 0) { S.ev = 0.11; segs[1].getWorldPosition(q); Wt.ripple(q.x, q.z, 0.4); if (Math.random() < 0.4) { segs[4].getWorldPosition(q); Wt.ripple(q.x, q.z, 0.25); } }
        // out of it: drops running off it
        if (S.sub < 0.1 && near && Math.random() < dt * 2.5) { segs[(Math.random() * N) | 0].getWorldPosition(q); G.fx.blood(q, null, 0x2a3424, 1); }
      },
    };
  };

  // ---------------------------------------------------------------- the foes put into these bodies
  const use = (id, plan, o) => { const d = G.ENEMY_BY_ID && G.ENEMY_BY_ID[id]; if (d) Object.assign(d, { plan }, o || {}); };
  use('ff_orebeetle', 'orebeetle', { orn: null });
  use('ff_voidray', 'voidray');

  // ---------------------------------------------------------------- what they throw off, on every screen
  const EP = E.Enemy.prototype, animE0 = EP.animate;
  EP.animate = function (dt) {
    animE0.call(this, dt);
    const m = this.model;
    if (m && m.fx && this.alive && !this.dying && this.state !== 'spawn') { const d = this.pos.distanceTo(G.camera.position); if (d < 40) m.fx(this, dt, d < 26); }
  };
  // a body bent each frame has a shape of its own (model.own): it goes with the body
  const rem0 = EP.remove;
  EP.remove = function () { const r = rem0.apply(this, arguments), o = this.model && this.model.own; if (o) for (const g of o) g.dispose(); return r; };
})();
