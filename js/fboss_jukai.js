'use strict';
// The guardian of the misty sea of trees (jukai), 枯れ角の大鹿 (THE WITHERED CROWN): a stag as tall as a house whose antlers are two dead trees.
// Half of its face is bare skull; moss and dead saplings stand on its back, roots are wound round its legs and through the hollow in its chest,
// where the one living knot of it still shows. It lies in the mist like a fallen tree until somebody comes.
//  - The knot in the hollow of its chest is the weak spot; a rush into a wall leaves the antlers stuck and the chest open.
//  - Four feet, each planted on a point of the floor until it is its turn to step (stepFeet): nothing slides. The legs are worked out from there
//    (poseBody). In a shared game only the joints go to the guests: how bright this or that burns rides on the places of two hidden joints
//    (sig, sig2), read back on both sides (readLooks). Every joint is made in the constructor.
//  - The roots out of the ground and the boughs that come down are drawn by G.vfx.spikes (kinds 'jroot' and 'jbough', added here), which a shared
//    game already sends on; where each stands and how it leans is worked out from its place alone, the same on every screen.
(function () {
  const ID = 'fb_jukai', FIELD = 'jukai';
  const DEF = {
    id: ID, name: '枯れ角の大鹿', title: 'THE WITHERED CROWN', icon: '🦌', field: true,
    desc: '霧の底で朽ちかけた大鹿。角は枯れ木そのもので、脚に絡んだ根は森の根とつながっている。伏せている間は倒木と見分けがつかない。',
    mech: ['胸の洞が弱点（+50%）', '突進を壁に誘うと角が刺さって隙だらけ（胸の洞 +100%）', '角の薙ぎ払いと踏みつけの衝撃はジャンプで回避', '根の列は列の間へ', '足元の根と枝落としは印の外へ', '真後ろは後ろ蹴りが来る', '角が折れるたびに攻撃が激しくなる'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['fire', 'water'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the surface tier's measure: R.TIER_POW.grave = 4000 / 22)
  const NUM = {
    hp: 4000,
    dmg: { sweep: 26, stomp: 32, ring: 16, kick: 25, charge: 31, roots: 21, burst: 21, leap: 32, shed: 20, gallop: 19 },
    mul: { core: 1.5, coreStuck: 2.0, stuck: 1.15, antler: 0.8, leg: 0.85 },
    stuck: 2.9,
    speed: 3.9, turn: 1.9, range: 6.8, radius: 2.3,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant). Each material's colour over what is painted at the
  // corners; core: the knot; eye; edge: the light caught along its outline
  const VARS = [
    { pelt: [1, 1, 1], bark: [1, 1, 1], moss: [1, 1, 1], bone: [1, 1, 1], core: 0xffa63c, eye: 0xffe2a8, edge: 0x6f7c74, burn: 0 },               // brown, grey wood, green moss
    { ash: 0.9, pelt: [1, 1, 1], bark: [1, 1, 1], moss: [1, 1, 1], bone: [1.1, 1.1, 1.12], core: 0x8fd4ff, eye: 0xc8ecff, edge: 0xa4b4c4, burn: 0 }, // white as birch
    { pelt: [0.36, 0.33, 0.33], bark: [0.3, 0.27, 0.26], moss: [0.5, 0.38, 0.3], bone: [0.62, 0.55, 0.5], core: 0xff4a1c, eye: 0xff6a30, edge: 0x8a3a20, burn: 1 }, // burnt through, still glowing in the cracks
  ];
  const COL = { phys: 0xff5030, root: 0xffa040 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ================================================================ the shapes (made once, kept)
  // Metres, the front +z, its left +x. The body's own middle stands BY over the floor.
  const BY = 4.05, HOOF = 0.24;
  const FORE = { at: [0.5, -0.12, 1.5], l: [0.98, 1.6, 1.4] }, HIND = { at: [0.46, 0.18, -1.55], l: [1.2, 1.5, 1.62] };
  const NK = [[0, 0.72, 1.85], [0, 0, 1.2], [0, 0.02, 1.22]];   // the neck's two joints and the head's, each in the one before
  const PELT = [0.37, 0.305, 0.245], PELTD = [0.2, 0.165, 0.14], MOSS = [0.3, 0.34, 0.17], BARK = [0.43, 0.395, 0.34], BARKD = [0.2, 0.175, 0.15], LICH = [0.58, 0.6, 0.5], BONE = [0.77, 0.71, 0.59], EARTH = [0.34, 0.28, 0.21];
  // an antler of its left side, in the head's space: each bough a line of points and its thickness at both ends; top: what breaks off
  const BEAM = [[0.16, 0.24, -0.04], [0.46, 0.85, -0.3], [1.05, 1.6, -0.55], [1.75, 2.25, -0.45]];
  const TOPB = [[1.75, 2.25, -0.45], [2.3, 2.95, -0.15], [2.5, 3.7, 0.15], [2.35, 4.4, 0.3]];
  const BOUGHS = {
    base: [[BEAM, 0.2, 0.14], [[[0.3, 0.55, -0.15], [0.48, 0.8, 0.45], [0.42, 1.25, 1.0], [0.5, 1.75, 1.25]], 0.11, 0.025], [[[0.72, 1.2, -0.45], [0.95, 1.5, 0.15], [0.85, 2.05, 0.6], [1.0, 2.6, 0.7]], 0.1, 0.02], [[[1.2, 1.75, -0.52], [1.15, 2.3, -0.95], [0.9, 2.95, -1.15], [1.0, 3.5, -1.1]], 0.1, 0.02]],
    top: [[TOPB, 0.14, 0.02], [[[1.95, 2.5, -0.35], [1.75, 3.1, 0.1], [1.45, 3.75, 0.25], [1.5, 4.25, 0.15]], 0.09, 0.016], [[[2.15, 2.75, -0.25], [2.65, 3.1, -0.6], [2.75, 3.65, -0.95], [2.6, 4.15, -1.0]], 0.085, 0.015], [[[2.42, 3.35, 0.02], [2.85, 3.75, 0.3], [2.95, 4.25, 0.35]], 0.06, 0.012]],
  };
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, fbm, vn } = H, Gm = {}; SEEDN = 7;
    const c01 = (v) => clamp(v, 0, 1), mixc = (o, c, k) => { o[0] = lerp(o[0], c[0], k); o[1] = lerp(o[1], c[1], k); o[2] = lerp(o[2], c[2], k); };
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell / 1.6, col, uvk); // (cell: as it comes out)
    // ---- colours
    // the pelt: matted, darker below and down the throat, moss wherever it faces up (mk: how much)
    const pelt = (seed, mk, dk) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 1.9 + seed, y * 1.9, z * 1.9), s = vn(x * 13 + z * 4, y * 3.2 + seed, z * 13), k = 0.66 + 0.34 * n + 0.3 * (s - 0.5);
      for (let i = 0; i < 3; i++) o[i] = lerp(PELT[i], PELTD[i], c01((dk || 0) + (0.45 - n) * 1.4 - ny * 0.35)) * k;
      const m = c01((ny - 0.25) * 1.8 + (fbm(x * 2.6, y * 2.6 + seed, z * 2.6) - 0.5) * 2.2) * (mk ?? 1); mixc(o, [MOSS[0] * (0.7 + s * 0.6), MOSS[1] * (0.7 + s * 0.6), MOSS[2] * (0.7 + s * 0.5)], m);
    };
    const bark = (seed, mk) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 3 + seed, y * 3, z * 3), g = vn(x * 17, y * 5 + seed, z * 17), k = 0.72 + 0.5 * (g - 0.4) + 0.25 * (n - 0.5); for (let i = 0; i < 3; i++) o[i] = lerp(BARK[i], BARKD[i], c01((0.5 - g) * 1.5)) * k;
      mixc(o, LICH, c01((fbm(x * 5 + 3, y * 5, z * 5 + seed) - 0.62) * 5) * 0.7); mixc(o, MOSS, c01((ny - 0.35) * 1.6 + (n - 0.5) * 2) * (mk ?? 0.5));
    };
    const bone = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 5 + seed, y * 5, z * 5), d = c01((n - 0.45) * 2.6) * 0.75, k = 0.8 + 0.3 * vn(x * 30, y * 30 + seed, z * 30) - (ny < -0.3 ? 0.15 : 0); for (let i = 0; i < 3; i++) o[i] = lerp(BONE[i], EARTH[i], d) * k; };
    const mossy = (seed) => (x, y, z, nx, ny, nz, o) => { const s = vn(x * 22, y * 6 + seed, z * 22), k = 0.55 + 0.75 * s; o[0] = MOSS[0] * k * 1.05; o[1] = MOSS[1] * k; o[2] = MOSS[2] * k * 1.1; };
    // ---- a bough: a tube along a line, crooked and ribbed, thinning to its end
    const P0 = V(), T0 = V(), N0 = V(), B0 = V(), Tp = V();
    function limb(pts, r0, r1, o) {
      o = o || {}; const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), rad = o.rad || 7, n = o.seg || Math.max(4, pts.length * 4), sd = o.seed || 1, fl = o.flat || 1, kn = o.knot ?? 0.2, pos = [], ix = [];
      for (let i = 0; i <= n; i++) {
        const k = i / n; cv.getPoint(k, P0); cv.getTangent(k, T0).normalize(); if (!i) N0.set(Math.abs(T0.y) > 0.9 ? 1 : 0, Math.abs(T0.y) > 0.9 ? 0 : 1, 0).cross(T0).normalize(); else { N0.addScaledVector(T0, -N0.dot(T0)).normalize(); } B0.crossVectors(T0, N0);
        const r = lerp(r0, r1, Math.pow(k, 0.85)) * (1 + kn * (vn(k * n * 0.55 + sd * 7.1, sd, 0) - 0.5) * 2);
        for (let j = 0; j < rad; j++) { const a = j / rad * PI * 2, q = r * (1 + 0.16 * Math.sin(a * 3 + sd + k * 5) + 0.14 * (vn(j * 1.7, k * n * 0.8, sd) - 0.5)); pos.push(P0.x + (N0.x * Math.cos(a) * fl + B0.x * Math.sin(a)) * q, P0.y + (N0.y * Math.cos(a) * fl + B0.y * Math.sin(a)) * q, P0.z + (N0.z * Math.cos(a) * fl + B0.z * Math.sin(a)) * q); }
      }
      cv.getPoint(1, P0); cv.getTangent(1, T0); P0.addScaledVector(T0, r1 * 1.5); pos.push(P0.x, P0.y, P0.z); const tip = pos.length / 3 - 1;
      for (let i = 0; i < n; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad; ix.push(a, b, a + rad, b, b + rad, a + rad); }
      for (let j = 0; j < rad; j++) ix.push(n * rad + j, n * rad + (j + 1) % rad, tip);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
    }
    Gm.limb = limb;
    // twigs off a line: n of them, each len long, crooked upward
    const twigs = (L, pts, n, l0, l1, r, from) => {
      const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
      for (let i = 0; i < n; i++) {
        const k = lerp(from ?? 0.35, 0.97, (i + rnd(0.1, 0.9)) / n), a = cv.getPoint(k), t = cv.getTangent(k).normalize(), d = V(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)); d.addScaledVector(t, -d.dot(t) * 0.7).normalize().addScaledVector(t, 0.7).normalize();
        const l = rnd(l0, l1), b = a.clone().addScaledVector(d, l * 0.5), c = b.clone().addScaledVector(d, l * 0.5).add(V(rnd(-0.15, 0.15) * l, rnd(0, 0.3) * l, rnd(-0.15, 0.15) * l));
        L.push(limb([[a.x, a.y, a.z], [b.x + rnd(-0.05, 0.05), b.y, b.z], [c.x, c.y, c.z]], r, 0.006, { rad: 4, seg: 4, seed: i + 3 }));
        if (rnd(0, 1) < 0.5) { const e = b.clone().addScaledVector(d, l * 0.2).add(V(rnd(-0.35, 0.35) * l, rnd(0, 0.35) * l, rnd(-0.35, 0.35) * l)); L.push(limb([[b.x, b.y, b.z], [e.x, e.y, e.z]], r * 0.6, 0.005, { rad: 3, seg: 2, seed: i })); }
      }
    };
    const mir = (L, s) => (s > 0 ? L : L.map((p) => [-p[0], p[1], p[2]]));
    // ---- the antlers (each side drawn for itself: a few boughs fewer on the right, which is the older wood)
    Gm.ant = {};
    for (const s of [1, -1]) for (const k of ['base', 'top']) {
      const L = [], o = k === 'top' ? BEAM[3] : [0, 0, 0];
      BOUGHS[k].forEach(([pts, r0, r1], i) => {
        if (s < 0 && k === 'top' && i === 3) return;
        const q = mir(pts, s).map((p, j) => [p[0] + (j ? rnd(-0.09, 0.09) : 0), p[1] + (j ? rnd(-0.12, 0.12) : 0), p[2] + (j ? rnd(-0.1, 0.1) : 0)]);
        L.push(limb(q, r0, r1, { rad: i ? 7 : 9, seg: i ? 12 : 16, seed: i * 3 + s + 4, knot: 0.26 })); twigs(L, q, i ? 5 : 6, 0.3, 0.85, 0.022, i ? 0.35 : 0.3);
      });
      // (where the top broke off: splinters standing in the beam's end, hidden in it until then)
      if (k === 'base') { const e = mir([BEAM[3]], s)[0]; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2, r = 0.085; L.push(limb([[e[0] + Math.cos(a) * r - s * 0.06, e[1] + Math.sin(a) * r * 0.4 - 0.06, e[2] + Math.sin(a) * r], [e[0] + Math.cos(a) * r + s * 0.08, e[1] + 0.1 + (i % 3) * 0.05, e[2] + Math.sin(a) * r + 0.03]], 0.035, 0.004, { rad: 4, seg: 2, seed: i })); } L.push(limb([[s * 0.13, 0.12, -0.03], [s * 0.17, 0.3, -0.05]], 0.3, 0.24, { rad: 11, seg: 3, seed: 9, knot: 0.1 })); }
      const g = cmerge(L); if (k === 'top') g.translate(-s * o[0], -o[1], -o[2]); Gm.ant[k + s] = paint(g, bark(20 + s, 0.35), 2.2);
    }
    // ---- the trunk, cut in two at the waist (it bends there): the chest with the hollow in it, the rump
    const HOLL = (x, y, z) => S.smin(S.ell(x, y, z, 0.05, -0.42, 2.35, 0.46, 0.62, 0.85), S.ell(x, y, z, 0.72, -0.2, 1.0, 0.5, 0.52, 0.72), 0.3);
    const trunk = (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.0, 1.2, 0.86, 1.16, 1.32);
      d = S.smin(d, S.ell(x, y, z, 0, 0.92, 1.05, 0.4, 0.52, 0.95), 0.45);
      d = S.smin(d, S.ell(x, y, z, 0, -0.45, 1.75, 0.55, 0.78, 0.7), 0.35);
      d = S.smin(d, S.ell(ax, y, z, 0.62, 0.0, 1.5, 0.28, 0.95, 0.5), 0.28);
      d = S.smin(d, S.ell(x, y, z, 0, 0.5, 1.95, 0.56, 0.62, 0.55), 0.35);
      d = S.smin(d, S.ell(x, y, z, 0, 0.12, -0.35, 0.68, 0.78, 1.2), 0.4);
      d = S.smin(d, S.ell(x, y, z, 0, 0.36, -1.5, 0.66, 0.74, 0.86), 0.4);
      d = S.smin(d, S.ell(ax, y, z, 0.44, 0.0, -1.5, 0.32, 0.86, 0.62), 0.3);
      d = S.smin(d, S.cap(x, y, z, 0, 0.92, -1.9, 0, 1.22, 0.9, 0.16), 0.4);
      // (starved: its ribs, the hip bones)
      d += 0.035 * Math.sin(z * 9.5 + y * 1.6) * c01(1 - Math.abs(z - 0.35) * 0.9) * c01((ax - 0.25) * 3) * c01(1.1 - Math.abs(y - 0.05));
      d = S.smin(d, S.ell(ax, y, z, 0.36, 0.86, -1.2, 0.16, 0.13, 0.26), 0.16);
      return d;
    };
    const mat = (x, y, z) => 0.05 * (fbm(x * 2.4 + 4, y * 1.5, z * 2.4) - 0.5) - 0.02 * Math.abs(Math.sin(x * 11 + z * 9 + fbm(x * 3, y, z * 3) * 6)) * c01(0.5 - y);
    const chestFn = (x, y, z) => { let d = trunk(x, y, z) + mat(x, y, z); d = S.smax(d, -HOLL(x, y, z), 0.07); return S.smax(d, -0.42 - z, 0.03); };
    const pc = pelt(1, 1), inHole = (x, y, z) => HOLL(x, y, z) < 0.07;
    Gm.chest = sculpt(chestFn, [-1.15, -1.45, -0.5], [1.15, 1.75, 2.75], 0.068, (x, y, z, nx, ny, nz, o) => { if (inHole(x, y, z)) { const k = 0.35 + 0.4 * vn(x * 9, y * 9, z * 9); o[0] = 0.25 * k; o[1] = 0.15 * k; o[2] = 0.11 * k; } else pc(x, y, z, nx, ny, nz, o); }, 1.1);
    Gm.rump = sculpt((x, y, z) => S.smax(trunk(x, y, z) + mat(x, y, z), z + 0.05, 0.03), [-0.95, -1.05, -2.55], [0.95, 1.35, 0.02], 0.07, pelt(2, 1), 1.1);
    // the skin that still covers the side of the hollow (it tears away in the end)
    Gm.flap = sculpt((x, y, z) => { const t = trunk(x, y, z); let d = S.smax(t + 0.0, -(t + 0.06), 0.01); d = S.smax(d, S.ell(x, y, z, 0.75, -0.2, 1.0, 0.62, 0.66 + 0.08 * Math.sin(z * 11), 0.86), 0.02); return S.smax(d, 0.3 - x, 0.01); }, [0.28, -1.0, 0.05], [1.15, 0.6, 1.95], 0.06, pelt(3, 0.4, 0.15), 1.1);
    // the ribs over the hollow, the roots grown through it, the knot
    {
      const L = []; for (let i = 0; i < 5; i++) { const z = 0.5 + i * 0.27; L.push(limb([[0.25, 0.55, z - 0.12], [0.78, 0.25, z - 0.03], [0.85, -0.3, z + 0.08], [0.5, -0.82, z + 0.2]], 0.055, 0.035, { rad: 6, seg: 9, seed: i, knot: 0.1 })); }
      for (const s of [-1, 1]) L.push(limb([[s * 0.5, 0.05, 1.95], [s * 0.42, -0.35, 2.32], [s * 0.15, -0.9, 2.25]], 0.055, 0.04, { rad: 6, seg: 7, seed: s + 7, knot: 0.1 }));
      Gm.ribs = paint(cmerge(L), bone(4), 3);
      const Q = []; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2 + 0.3, r = 0.44; Q.push(limb([[Math.cos(a) * 0.55, -0.35 + Math.sin(a) * 0.62, 1.2 + rnd(-0.2, 0.3)], [Math.cos(a + 0.5) * r * 0.8, -0.38 + Math.sin(a + 0.5) * r, 1.75], [Math.cos(a + 1.1) * 0.3, -0.38 + Math.sin(a + 1.1) * 0.42, 2.12 + rnd(-0.1, 0.1)], [Math.cos(a + 1.5) * 0.5, -0.4 + Math.sin(a + 1.5) * 0.66, 2.3]], 0.075, 0.03, { rad: 6, seg: 11, seed: i + 11 })); }
      for (let i = 0; i < 4; i++) Q.push(limb([[0.5, -0.5 + i * 0.22, 0.4], [0.72, -0.35 + i * 0.16, 0.8], [0.62, -0.3 + i * 0.1, 1.3], [0.3, -0.3, 1.7]], 0.06, 0.03, { rad: 6, seg: 9, seed: i + 31 }));
      // (and down out of it, along the belly)
      for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1; Q.push(limb([[s * 0.2, -0.75, 2.1], [s * (0.3 + i * 0.05), -1.12, 1.6], [s * (0.35 + i * 0.05), -1.16, 0.9], [s * 0.45, -1.0 - i * 0.02, 0.1], [s * 0.6, -0.62, -0.7]], 0.08 - i * 0.006, 0.025, { rad: 6, seg: 14, seed: i + 41 })); }
      Gm.roots = paint(cmerge(Q), bark(5, 0.3), 2.6);
      Gm.core = sculpt((x, y, z) => S.ell(x, y, z, 0, 0, 0, 0.3, 0.4, 0.3) + 0.09 * (fbm(x * 5 + 2, y * 5, z * 5) - 0.5) + 0.03 * Math.sin(y * 20 + Math.sin(x * 9) * 2), [-0.42, -0.52, -0.42], [0.42, 0.52, 0.42], 0.045, (x, y, z, nx, ny, nz, o) => { const k = 0.5 + 0.5 * Math.pow(Math.abs(Math.sin(y * 10 + Math.sin(x * 9))), 0.6); o[0] = o[1] = o[2] = k; }, 3);
    }
    // what grows on it: saplings along the back, brackets of fungus on the flanks, moss hung from the belly
    {
      const L = [], F = [], M = [];
      for (const [x, y, z, h, lx, lz] of [[0.12, 1.3, 0.75, 1.5, 0.25, -0.5], [-0.22, 1.2, 0.2, 1.0, -0.35, -0.3], [0.2, 0.95, -0.35, 1.25, 0.3, -0.45]]) { const q = [[x, y - 0.25, z], [x + lx * 0.3, y + h * 0.35, z + lz * 0.3], [x + lx * 0.5, y + h * 0.7, z + lz * 0.9], [x + lx, y + h, z + lz]]; L.push(limb(q, 0.07, 0.012, { rad: 6, seg: 10, seed: h * 9 })); twigs(L, q, 7, 0.25, 0.6, 0.016, 0.3); }
      Gm.sapF = paint(cmerge(L), bark(6, 0.4), 2.6);
      const L2 = []; for (const [x, y, z, h, lx, lz] of [[-0.15, 1.1, -0.95, 1.35, -0.3, -0.55], [0.25, 1.05, -1.6, 0.85, 0.35, -0.5]]) { const q = [[x, y - 0.3, z], [x + lx * 0.3, y + h * 0.35, z + lz * 0.3], [x + lx * 0.5, y + h * 0.7, z + lz * 0.9], [x + lx, y + h, z + lz]]; L2.push(limb(q, 0.065, 0.012, { rad: 6, seg: 10, seed: h * 7 })); twigs(L2, q, 6, 0.25, 0.55, 0.016, 0.3); }
      Gm.sapB = paint(cmerge(L2), bark(7, 0.4), 2.6);
      const shelf = (x, y, z, r, s) => xf(new THREE.SphereGeometry(r, 10, 5, 0, PI * 2, 0, PI / 2), [x, y, z], [0, 0, s * -0.12], [0.8, 0.34, 1]);
      for (const [x, y, z, r] of [[-0.86, 0.15, 1.35, 0.26], [-0.88, -0.08, 1.05, 0.2], [-0.82, 0.38, 1.0, 0.18], [-0.7, 0.3, 0.1, 0.17], [-0.86, -0.3, 1.5, 0.15], [0.82, 0.45, 1.75, 0.18]]) F.push(shelf(x, y, z, r, Math.sign(x)));
      Gm.shelf = paint(cmerge(F), (x, y, z, nx, ny, nz, o) => { const k = ny < -0.2 ? 1.25 : 0.75 + 0.35 * Math.abs(Math.sin(Math.hypot(x * 9, z * 9) * 2)); o[0] = 0.55 * k; o[1] = 0.45 * k; o[2] = 0.33 * k; }, 4);
      void M;
    }
    // moss hung in strips: a bunch of them, from its root down -y
    const strand = (n, l0, l1, w, sd) => { const L = []; n = Math.round(n * 1.6); for (let i = 0; i < n; i++) { const x = rnd(-w, w), z = rnd(-0.06, 0.06), l = rnd(l0, l1); L.push(limb([[x, 0.05, z], [x + rnd(-0.06, 0.06), -l * 0.4, z + rnd(-0.05, 0.05)], [x * 0.7 + rnd(-0.06, 0.06), -l, z]], rnd(0.035, 0.07), 0.006, { rad: 4, seg: 5, seed: i + sd, knot: 0.5, flat: 0.35 })); } return paint(cmerge(L), mossy(sd), 3); };
    Gm.hang = [strand(7, 0.6, 1.3, 0.22, 1), strand(6, 0.8, 1.7, 0.18, 2), strand(5, 0.5, 1.0, 0.14, 3)];
    Gm.belly = strand(16, 0.3, 0.9, 0.5, 5);
    // ---- the neck: two lengths along +z, the long dark mane under them
    const mane = (x, y, z, k) => 0.05 * (fbm(x * 3, y * 3, z * 1.5) - 0.5) - 0.045 * Math.abs(Math.sin(x * 12 + fbm(x * 2, y * 2, z * 2) * 5 + z * 2)) * c01(0.25 - y * 2) * k;
    const nc = pelt(4, 0.9, 0.05), mc = pelt(5, 0.1, 0.75), ncol = (x, y, z, nx, ny, nz, o) => (y < -0.08 ? mc : nc)(x, y, z, nx, ny, nz, o);
    Gm.n1 = sculpt((x, y, z) => { let d = S.cone(x * 1.12, y, z, 0, -0.1, -0.35, 0, 0, 1.25, 0.68, 0.45); d = S.smin(d, S.ell(x, y, z, 0, -0.42, 0.45, 0.36, 0.52, 0.85), 0.25); d = S.smin(d, S.ell(x, y, z, 0, -0.75, 0.25, 0.2, 0.42, 0.5), 0.25); return d + mane(x, y, z, 1); }, [-0.85, -1.35, -1.1], [0.85, 0.75, 1.75], 0.07, ncol, 1.3);
    Gm.n2 = sculpt((x, y, z) => { let d = S.cone(x * 1.1, y, z, 0, 0, -0.15, 0, 0.02, 1.25, 0.47, 0.31); d = S.smin(d, S.ell(x, y, z, 0, -0.34, 0.35, 0.26, 0.42, 0.7), 0.2); d = S.smin(d, S.ell(x, y, z, 0, -0.58, 0.2, 0.14, 0.36, 0.34), 0.2); return d + mane(x, y, z, 0.8); }, [-0.62, -1.05, -0.65], [0.62, 0.55, 1.6], 0.055, ncol, 1.3);
    { const L = []; for (let i = 0; i < 84; i++) { const z = rnd(-0.15, 1.12), x = rnd(-0.34, 0.34), y = -0.3 - rnd(0, 0.42) * (1 - Math.abs(x)), l = rnd(0.4, 0.95) * (1.1 - Math.abs(x)); L.push(limb([[x, y, z], [x * 1.12 + rnd(-0.03, 0.03), y - l * 0.35, z - 0.07], [x * 1.05 + rnd(-0.06, 0.06), y - l * 0.72, z - 0.16 + rnd(-0.05, 0.05)], [x * 0.8 + rnd(-0.1, 0.1), y - l, z - 0.3 + rnd(-0.08, 0.08)]], rnd(0.05, 0.1), 0.003, { rad: 4, seg: 5, seed: i, knot: 0.15, flat: 0.3 })); } Gm.mane = paint(cmerge(L), pelt(6, 0.12, 0.8), 2); }
    // ---- the head, along +z: on its left still the hide, on its right the bare skull
    const EYE = [0.235, 0.1, 0.34];
    const skull = (x, y, z) => {
      const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.03, 0.08, 0.29, 0.3, 0.36); d = S.smin(d, S.cone(x, y, z, 0, 0.0, 0.3, 0, -0.1, 1.22, 0.25, 0.125), 0.14); d = S.smin(d, S.cap(ax, y, z, 0.23, 0.02, 0.3, 0.13, -0.1, 0.75, 0.06), 0.08); d = S.smin(d, S.cap(ax, y, z, 0.12, 0.26, -0.02, 0.25, 0.14, 0.3, 0.07), 0.08);
      d = S.smax(d, -S.sph(ax, y, z, 0.3, 0.08, 0.36, 0.125), 0.03); d = S.smax(d, -S.smax(S.ell(x, y, z, 0, 0.05, 1.18, 0.085, 0.12, 0.26), 0.02 - ax, 0.02), 0.02); return d;
    };
    const tear = (x, y, z) => x + 0.05 + 0.07 * Math.sin(z * 9) + 0.06 * (vn(y * 7, z * 7, 2) - 0.5); // (the torn edge down the face: + is hide)
    Gm.skull = sculpt(skull, [-0.5, -0.45, -0.42], [0.5, 0.45, 1.5], 0.032, (x, y, z, nx, ny, nz, o) => { bone(8)(x, y, z, nx, ny, nz, o); const ax = Math.abs(x); if (Math.hypot(ax - 0.27, y - 0.08, z - 0.36) < 0.15 || (Math.hypot(ax, (y - 0.03) * 0.8) < 0.1 && z > 0.98)) { o[0] *= 0.14; o[1] *= 0.12; o[2] *= 0.1; } }, 3);
    Gm.face = sculpt((x, y, z) => { let d = skull(x, y, z) - 0.035; d = S.smin(d, S.ell(x, y, z, 0.05, -0.02, 1.24, 0.13, 0.1, 0.12), 0.06); d = S.smin(d, S.sph(x, y, z, 0.26, 0.09, 0.34, 0.09), 0.03); d = S.smax(d, -S.sph(x, y, z, 0.33, 0.1, 0.38, 0.062), 0.012); d = S.smax(d, -S.sph(x, y, z, 0.085, 0.0, 1.35, 0.035), 0.015); return S.smax(d, -tear(x, y, z), 0.012) + 0.012 * (vn(x * 20, y * 20, z * 20) - 0.5); }, [-0.2, -0.48, -0.45], [0.55, 0.48, 1.55], 0.032, pelt(9, 0.3, 0.1), 2.4);
    { const L = []; for (let i = 0; i < 6; i++) L.push(xf(new THREE.BoxGeometry(0.05, 0.1, 0.075), [-0.13, -0.2 - i * 0.006, 0.62 + i * 0.085], [0, 0, 0.05 * (i % 2)])); Gm.teeth = paint(cmerge(L), bone(12), 6); }
    Gm.jaw = sculpt((x, y, z) => { const ax = Math.abs(x); let d = S.cone(ax, y, z, 0.16, 0.02, 0.05, 0.06, -0.06, 0.95, 0.075, 0.05); d = S.smin(d, S.cap(x, y, z, 0, -0.06, 0.8, 0, -0.06, 1.02, 0.07), 0.05); d = S.smin(d, S.ell(ax, y, z, 0.17, 0.02, 0.06, 0.05, 0.16, 0.14), 0.05); return d; }, [-0.3, -0.24, -0.2], [0.3, 0.24, 1.15], 0.036, (x, y, z, nx, ny, nz, o) => (x > 0.02 ? pelt(10, 0, 0.35) : bone(13))(x, y, z, nx, ny, nz, o), 3);
    Gm.beard = strand(9, 0.3, 0.75, 0.1, 21);
    Gm.ear = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0.32, 0, 0, 0.36, 0.05, 0.15); return S.smax(d, -S.ell(x, y, z, 0.34, -0.01, 0.06, 0.28, 0.04, 0.1), 0.02); }, [-0.1, -0.1, -0.2], [0.72, 0.1, 0.2], 0.036, pelt(14, 0.2), 3);
    Gm.eye = new THREE.SphereGeometry(0.062, 12, 9);
    Gm.EYE = EYE;
    // ---- the legs: each length from its joint down -y; hide above, sinew and bare bone lower down, roots wound round them to the hoof
    const coil = (L, l, r, n, sd) => { for (let i = 0; i < n; i++) { const a0 = i / n * PI * 2 + sd, pts = []; for (let j = 0; j <= 6; j++) { const k = j / 6, a = a0 + k * (3.0 + i * 0.5), q = r * (1.05 + 0.18 * Math.sin(j * 2 + i)); pts.push([Math.cos(a) * q, -l * (0.04 + 0.98 * k), Math.sin(a) * q]); } L.push(limb(pts, 0.045, 0.028, { rad: 5, seg: 16, seed: i + sd })); } };
    const seg = (l, ra, rb, mus, sd) => sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0, 0, -l, 0, ra, rb); d = S.smin(d, S.sph(x, y, z, 0, -l, 0, rb * 1.28), 0.06); if (mus) d = S.smin(d, S.ell(x, y, z, 0, -l * 0.28, mus[0], mus[1], l * 0.42, mus[2]), 0.14); d = S.smin(d, S.cap(x, y, z, 0, -l * 0.25, mus && mus[0] > 0 ? 0.0 : -ra * 0.55, 0, -l * 0.95, -rb * 0.9, rb * 0.4), 0.05); return d + 0.02 * (fbm(x * 6 + sd, y * 4, z * 6) - 0.5); }, [-0.62, -l - 0.3, -0.72], [0.62, 0.55, 0.72], 0.06, pelt(sd, 0.25, 0.15), 1.6);
    const shank = (l, r, sd) => { const g = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0, 0, -l, 0, r * 1.12, r * 0.82); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, r * 1.45), 0.06); d = S.smin(d, S.sph(x, y, z, 0, -l + 0.03, 0, r * 1.22), 0.06); d = S.smin(d, S.cap(x, y, z, 0, -0.1, -r * 1.15, 0, -l + 0.1, -r * 1.0, r * 0.36), 0.03); return d + 0.012 * (fbm(x * 9 + sd, y * 5, z * 9) - 0.5); }, [-0.3, -l - 0.24, -0.34], [0.3, 0.28, 0.3], 0.04, (x, y, z, nx, ny, nz, o) => { const k = c01((-y / l - 0.25 + 0.25 * (vn(x * 7, y * 7 + sd, z * 7) - 0.5)) * 6); pelt(sd, 0.1, 0.45)(x, y, z, nx, ny, nz, o); const q = [0, 0, 0]; bone(sd)(x, y, z, nx, ny, nz, q); mixc(o, q, k * 0.75); }, 2); return g; };
    Gm.leg = {};
    for (const [k, D, a, b, c] of [['f', FORE, [0.36, 0.2, [0.04, 0.3, 0.34]], [0.22, 0.13, [-0.05, 0.2, 0.24]], 0.125], ['h', HIND, [0.42, 0.24, [-0.06, 0.34, 0.46]], [0.25, 0.14, [-0.1, 0.19, 0.28]], 0.135]]) {
      const Lr = []; coil(Lr, D.l[2], c * 1.15, 3, k === 'f' ? 0 : 2); const Lq = []; coil(Lq, D.l[1], b[1] * 1.45, 2, 1);
      Gm.leg[k] = [seg(D.l[0], ...a, k === 'f' ? 15 : 17), seg(D.l[1], ...b, k === 'f' ? 16 : 18), shank(D.l[2], c, k === 'f' ? 19 : 23), paint(cmerge(Lr), bark(8, 0.3), 3), paint(cmerge(Lq), bark(9, 0.3), 3)];
    }
    // the hoof: two toes of black horn, the dew claws, root hairs at the ground (from the fetlock down)
    { const L = [], Q = []; for (const s of [-1, 1]) { L.push(xf(new THREE.CylinderGeometry(0.075, 0.135, 0.24, 9), [s * 0.082, -HOOF + 0.12, 0.09], [-0.28, 0, 0], [0.82, 1, 1.35])); L.push(xf(new THREE.ConeGeometry(0.05, 0.14, 6), [s * 0.1, -0.05, -0.15], [-2.4, 0, 0])); } for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3; Q.push(limb([[Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1 + 0.03], [Math.cos(a) * 0.2, -HOOF + 0.1, Math.sin(a) * 0.24 + 0.04], [Math.cos(a) * 0.36, -HOOF + 0.02, Math.sin(a) * 0.42 + 0.05]], 0.035, 0.01, { rad: 4, seg: 5, seed: i })); } Gm.hoof = paint(cmerge(L), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.5 * vn(x * 9, y * 30, z * 9); o[0] = 0.13 * k; o[1] = 0.11 * k; o[2] = 0.1 * k; }, 4); Gm.hoofR = paint(cmerge(Q), bark(10, 0.2), 3); }
    Gm.tail = sculpt((x, y, z) => S.ell(x, y, z, 0, -0.3, 0, 0.11, 0.38, 0.13) + 0.04 * (fbm(x * 7, y * 4, z * 7) - 0.5), [-0.2, -0.75, -0.25], [0.2, 0.15, 0.25], 0.05, pelt(11, 0.2, 0.3), 2.4);
    // ---- what it brings out of the ground and down from the trees: one size, drawn as many at once
    Gm.spike = [0, 1, 2].map((i) => { const L = [limb([[0, -0.3, 0], [0.16 - i * 0.1, 0.25, 0.06], [-0.1 + i * 0.12, 0.62, -0.05], [0.14, 0.9, 0.1], [0.3, 1.0, 0.16]], 0.15, 0.012, { rad: 8, seg: 13, seed: i * 5 + 2, knot: 0.3 })]; L.push(limb([[0.06, 0.2, 0], [-0.24, 0.42, 0.1 * (i - 1)], [-0.3, 0.68, 0.05]], 0.07, 0.008, { rad: 6, seg: 7, seed: i + 3 })); L.push(limb([[0, 0.45, 0], [0.18, 0.62, -0.2], [0.14, 0.82, -0.28]], 0.05, 0.007, { rad: 5, seg: 6, seed: i + 8 })); L.push(limb([[0.08, 0.0, 0.05], [0.34, 0.16, 0.26], [0.5, -0.1, 0.34]], 0.07, 0.03, { rad: 5, seg: 7, seed: i + 13 })); return paint(cmerge(L), bark(30 + i, 0.15), 1.6); });
    { const q = [[0, 0, 0], [0.05, 0.9, 0.06], [-0.1, 1.9, 0], [0.08, 2.9, 0.1]], L = [limb(q, 0.13, 0.07, { rad: 7, seg: 12, seed: 5, knot: 0.3 })]; for (const [y, x, z] of [[0.8, 0.9, 0.3], [1.5, -0.8, 0.5], [2.1, 0.5, -0.8]]) { const t = [[0, y, 0], [x * 0.55, y + 0.35, z * 0.55], [x, y + 0.95, z]]; L.push(limb(t, 0.06, 0.012, { rad: 5, seg: 7, seed: y * 7 })); twigs(L, t, 3, 0.2, 0.5, 0.015, 0.4); } Gm.bough = paint(cmerge(L), bark(35, 0.3), 1.6); }
    return (GEO = Gm);
  }

  // ================================================================ the body
  // (its edges take a little of the light of the place, so that it is not lost in the mist or the dark)
  function rimOf(m, uni, ash, burn) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = uni; sh.uniforms.uAsh = ash; sh.uniforms.uBurn = burn;
      sh.vertexShader = 'varying vec3 vJk;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vJk = position;');
      // (uAsh: how far all it is painted with has gone white, as birch bark does)
      sh.fragmentShader = 'uniform vec3 uRim;\nuniform float uAsh;\nuniform float uBurn;\nvarying vec3 vJk;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.92) * min(1.0, 0.3 + 2.6 * dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), uAsh);').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  totalEmissiveRadiance += uRim * 0.55 * pow(1.0 - abs(dot(geometryNormal, geometryViewDir)), 3.0);\n  if (uBurn > 0.0) { vec3 q = vJk * 3.1; q += 0.9 * sin(q.yzx * 1.7 + 1.3) + 0.5 * sin(q.zxy * 3.9); float c = min(abs(sin(q.x) + 0.6 * sin(q.y * 1.3)), abs(sin(q.z) + 0.6 * cos(q.y * 1.1))); totalEmissiveRadiance += vec3(1.0, 0.2, 0.03) * uBurn * (1.25 * smoothstep(0.065, 0.0, c) + 0.1 * smoothstep(0.5, 0.0, c)); }');
    };
    m.customProgramCacheKey = () => 'fbJukaiRim';
    return m;
  }
  const glowMat = (hex, o) => new THREE.MeshBasicMaterial(Object.assign({ color: hex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, o || {}));
  function makeMats() {
    const H = HB(), rim = { value: new THREE.Color(0x6f7c74) }, ash = { value: 0 }, burn = { value: 0 }, mk = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.94 }); H.coat(m, tex, o); m.userData.uvk = 1; m.userData.regrained = true; m.envMapIntensity = 0.5; return rimOf(m, rim, ash, burn); };
    const lit = (hex) => new THREE.MeshStandardMaterial({ color: 0x14100a, emissive: new THREE.Color(hex), emissiveIntensity: 0, roughness: 0.3, metalness: 0 }), soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null;
    const core = lit(0xffa63c); core.vertexColors = true; core.color.set(0x5a3a1c);
    return { rim, ash, burn, pelt: mk('fur'), bark: mk('walnut'), moss: mk('fur', { side: THREE.DoubleSide }), bone: mk('rock', { roughness: 0.8 }), horn: mk('rock', { roughness: 0.6 }), core, eye: lit(0xffe2a8), halo: glowMat(0xffa63c, { map: soft }), eyeG: glowMat(0xffe2a8, { map: soft }) };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = !mat.isMeshBasicMaterial; m.receiveShadow = true; parent.add(m); return m; };
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root };
    J.body = joint(root, 0, BY, 0); J.chest = joint(J.body, 0, 0, 0); J.rump = joint(J.body, 0, 0, 0);
    one(J.chest, Gm.chest, M.pelt); one(J.chest, Gm.ribs, M.bone); one(J.chest, Gm.roots, M.bark); one(J.chest, Gm.sapF, M.bark); one(J.chest, Gm.shelf, M.horn); one(J.rump, Gm.rump, M.pelt); one(J.rump, Gm.sapB, M.bark);
    J.flap = joint(J.chest, 0, 0, 0); one(J.flap, Gm.flap, M.pelt);
    J.core = joint(J.chest, 0.02, -0.4, 1.86); one(J.core, Gm.core, M.core); J.halo = [0, PI / 2].map((r) => one(J.core, new THREE.PlaneGeometry(2.6, 2.6), M.halo, 0, 0, 0.25, 0, r * 0.8, 0));
    J.tail = joint(J.rump, 0, 0.62, -2.28); one(J.tail, Gm.tail, M.pelt);
    // ---- the neck and the head
    J.n1 = joint(J.chest, ...NK[0]); one(J.n1, Gm.n1, M.pelt); J.n2 = joint(J.n1, ...NK[1]); one(J.n2, Gm.n2, M.pelt); one(J.n2, Gm.mane, M.pelt); J.mane1 = one(J.n1, Gm.mane, M.pelt, 0, -0.12, -0.15); J.mane1.scale.set(1.25, 1.2, 1.05);
    J.head = joint(J.n2, ...NK[2]); one(J.head, Gm.skull, M.bone); one(J.head, Gm.face, M.pelt); one(J.head, Gm.teeth, M.bone);
    J.jaw = joint(J.head, 0, -0.17, 0.12); one(J.jaw, Gm.jaw, M.bone); one(J.jaw, Gm.beard, M.moss, 0, -0.1, 0.75);
    J.ears = [1, -1].map((s) => { const e = joint(J.head, s * 0.2, 0.17, -0.12), m = one(e, Gm.ear, M.pelt); if (s < 0) { m.scale.set(0.55, 1, 0.9); m.rotation.y = PI; } return e; });
    J.eyes = [1, -1].map((s) => one(J.head, Gm.eye, M.eye, s * (s > 0 ? 0.262 : 0.235), 0.09, 0.355)); J.eyeG = [1, -1].map((s) => one(J.head, new THREE.PlaneGeometry(0.36, 0.36), M.eyeG, s * 0.31, 0.09, 0.4, 0, s * 0.9, 0));
    // ---- the antlers: what stays and what breaks off, the moss hung from them
    J.hang = []; J.ant = [1, -1].map((s) => {
      const A = { s, base: joint(J.head, 0, 0, 0) }; one(A.base, Gm.ant['base' + s], M.bark); A.top = joint(A.base, s * BEAM[3][0], BEAM[3][1], BEAM[3][2]); one(A.top, Gm.ant['top' + s], M.bark);
      for (const [par, k, x, y, z, i] of [[A.base, 1, 0.8, 1.25, -0.42, 0], [A.base, 1, 1.35, 1.92, -0.52, 1], [A.top, 1, 0.5, 0.62, 0.28, 2], [A.top, 1, 0.85, 0.8, -0.1, 0]]) { const j = joint(par, s * x, y, z); one(j, Gm.hang[(i + (s < 0 ? 1 : 0)) % 3], M.moss); J.hang.push(j); void k; }
      return A;
    });
    J.bel = joint(J.chest, 0, -0.95, 0.5); one(J.bel, Gm.belly, M.moss, 0, 0, 0, 0, PI / 2); J.hang.push(J.bel);
    // ---- the legs: left fore, right fore, left hind, right hind
    J.legs = [[1, 'f'], [-1, 'f'], [1, 'h'], [-1, 'h']].map(([s, k]) => {
      const D = k === 'f' ? FORE : HIND, par = k === 'f' ? J.chest : J.rump, L = { s, k, D, par, a: joint(par, s * D.at[0], D.at[1], D.at[2]) }; L.b = joint(L.a, 0, -D.l[0], 0); L.c = joint(L.b, 0, -D.l[1], 0); L.f = joint(L.c, 0, -D.l[2], 0);
      const g = Gm.leg[k]; one(L.a, g[0], M.pelt); one(L.b, g[1], M.pelt); one(L.b, g[4], M.bark); one(L.c, g[2], M.pelt); one(L.c, g[3], M.bark); one(L.f, Gm.hoof, M.horn); one(L.f, Gm.hoofR, M.bark); return L;
    });
    // ---- what it tells the guests' pages by where these stand: eye, knot, the burn in its cracks; awake, hurt
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0);
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v;
    M.pelt.color.setRGB(...v.pelt); M.bark.color.setRGB(...v.bark); M.moss.color.setRGB(...v.moss); M.bone.color.setRGB(...v.bone); M.horn.color.setRGB(...v.bone); M.rim.value.setHex(v.edge); M.ash.value = v.ash || 0;
    M.core.emissive.setHex(v.core); M.halo.color.setHex(v.core); M.eye.emissive.setHex(v.eye); M.eyeG.color.setHex(v.eye);
  }

  // ---------------------------------------------------------------- the pose
  //  hy, hz: the body up / forward; pitch (+ nose down), roll, twist: the whole trunk; flex (+ the back arched, its ends down); n1, n2, hp: the
  //  neck's two lengths and the head, each up or down (+ down); ny: neck and head to its left; nr: the head tilted; jaw; ear (+ laid back)
  //  fl: the fore feet carried (1) at flx, fly, flz (the chest's space, either side of the middle); paw: only the right one, so far up
  //  hk: the hind feet carried, hkx: kicked out behind; lie: the legs folded under it
  const POSE = { hy: 0, hz: 0, pitch: 0, roll: 0, twist: 0, flex: 0, n1: -0.98, n2: 0.16, hp: 1.02, ny: 0, nr: 0, jaw: 0, ear: 0, fl: 0, flx: 0.45, fly: -2.3, flz: 2.3, paw: 0, hk: 0, hkx: 0, lie: 0 };
  // lying: the legs under it, the neck along the ground, the antlers standing up like a dead tree
  const LIE = { hy: -3.0, pitch: 0.02, n1: 0.2, n2: 0.12, hp: -0.1, lie: 1, ear: 0.6 };
  const P1 = V(), P2 = V(), P3 = V(), P4 = V(), DX = V(), DY = V(), DZ = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), SIDE = V();
  // a length of a leg turned to lie from a to b (the root's space); qp: how its parent is turned, out: how it is
  function aim(j, a, b, qp, out) {
    DY.subVectors(a, b).normalize(); DX.copy(SIDE).addScaledVector(DY, -SIDE.dot(DY)).normalize(); DZ.crossVectors(DX, DY); M1.makeBasis(DX, DY, DZ); out.setFromRotationMatrix(M1); j.quaternion.copy(qp).invert().multiply(out);
  }
  const QP = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), QC = new THREE.Quaternion(), QR = new THREE.Quaternion(), HIP = V(), HK = V(), KN = V(), FT = V();
  // one leg: its hoof at F (the root's space: the fetlock HOOF over the ground), its shank leaning t (+ its top forward), the toe turned down by toe
  function poseLeg(L, F, t, toe) {
    const [l1, l2, l3] = L.D.l, hind = L.k === 'h'; L.par.getWorldQuaternion(QP).premultiply(QR); L.a.getWorldPosition(HIP); L.rootOf.worldToLocal(HIP);
    SIDE.set(1, 0, 0).applyQuaternion(QP); SIDE.y *= 0.5; SIDE.normalize(); FT.copy(F);
    { const c = Math.cos(t), s = Math.sin(t), ox = clamp((HIP.x - FT.x) * 0.3, -0.5, 0.5); HK.set(ox, c * l3, s * l3).setLength(l3).add(FT); }
    // (too far for the upper two: the shank gives first, then the hoof comes up off the ground)
    let d = HK.distanceTo(HIP); const mx = l1 + l2 - 0.02, mn = Math.abs(l1 - l2) + 0.12; L.over = Math.max(0, d - mx);
    if (d > mx) { P1.subVectors(HK, HIP).setLength(mx).add(HIP); HK.copy(P1); P2.subVectors(FT, HK); const e = P2.length(); if (e > l3) { FT.copy(HK).addScaledVector(P2, l3 / e); L.off = e - l3; } else { FT.copy(HK).addScaledVector(P2, l3 / (e || 1)); L.off = 0; } } else L.off = 0;
    if (d < mn) { P1.subVectors(HK, HIP); if (P1.lengthSq() < 1e-4) P1.set(0, -1, 0); P1.setLength(mn).add(HIP); P2.subVectors(FT, HK).setLength(l3); HK.copy(P1); FT.copy(HK).add(P2); }
    d = clamp(HK.distanceTo(HIP), mn, mx); const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); P1.subVectors(HK, HIP).normalize();
    // (the elbow back, the stifle forward)
    P2.set(0, 0, hind ? 1 : -1).applyQuaternion(QP); P2.addScaledVector(P1, -P2.dot(P1)); if (P2.lengthSq() < 1e-3) P2.set(0, hind ? -1 : 1, 0).addScaledVector(P1, -P1.y * (hind ? -1 : 1)); P2.normalize(); KN.copy(HIP).addScaledVector(P1, a).addScaledVector(P2, h);
    aim(L.a, HIP, KN, QP, QA); aim(L.b, KN, HK, QA, QB); aim(L.c, HK, FT, QB, QC);
    Q1.setFromAxisAngle(DX.set(1, 0, 0), toe); L.yaw !== undefined && Q1.premultiply(Q2.setFromAxisAngle(DY.set(0, 1, 0), L.yaw)); L.f.quaternion.copy(QC).invert().multiply(Q1);
  }
  const homeOf = (out, i, pos, yaw, sp) => { const s = i % 2 ? -1 : 1, x = s * (i < 2 ? 0.5 : 0.48) * (sp || 1), z = i < 2 ? 1.62 : -1.72, c = Math.cos(yaw), n = Math.sin(yaw); return out.set(pos.x + x * c + z * n, 0, pos.z - x * n + z * c); };
  // everything set from the pose A, the four feet F (the world: p, up: how far into its step), alt: how high the whole is off the floor
  function poseBody(J, A, F, alt, t, still) {
    const R = J.root, br = Math.sin(t * 1.25), b = still ? 0 : 1; R.updateWorldMatrix(true, false); R.getWorldQuaternion(QR).invert();
    J.body.position.set(0, BY + A.hy + alt + br * 0.035 * b, A.hz); J.body.rotation.set(A.pitch, 0, A.roll);
    J.chest.rotation.set(A.flex * 0.5 - br * 0.008, A.twist, 0); J.rump.rotation.set(-A.flex * 0.6, -A.twist * 0.25, 0);
    J.n1.rotation.set(A.n1 + br * 0.02 * b, A.ny * 0.5, 0); J.n2.rotation.set(A.n2 + br * 0.015 * b, A.ny * 0.35, A.nr * 0.3); J.head.rotation.set(A.hp + Math.sin(t * 0.8) * 0.02 * b, A.ny * 0.3, A.nr * 0.7); J.jaw.rotation.x = 0.04 + A.jaw * 0.55;
    J.ears.forEach((e, i) => { const s = i ? -1 : 1, tw = b * Math.max(0, Math.sin(t * 0.9 + i * 2.2) - 0.86) * 3; e.rotation.set(0, s * (0.25 + A.ear * 0.9 - tw), s * (0.35 - A.ear * 0.3)); }); J.tail.rotation.set(0.35 + 0.1 * Math.sin(t * 1.9) * b, 0, 0.16 * Math.sin(t * 2.6) * b);
    R.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = J.legs[i], f = F[i], fore = i < 2; L.rootOf = R; P3.copy(f.p); R.worldToLocal(P3); P3.y += HOOF; L.a.getWorldPosition(P4); R.worldToLocal(P4);
      const up = f.up || 0, dz = P4.z - P3.z; let t0 = fore ? clamp(dz * 0.2, -0.35, 0.55) + 1.05 * up : clamp(-0.16 + dz * 0.26, -0.55, 0.5) + 0.75 * up, toe = up * 0.9; L.yaw = f.yaw || 0;
      let cw = fore ? A.fl : A.hk, paw = 0; if (i === 1 && A.paw > 0.01) { paw = A.paw; }
      if (cw > 0.01) {
        if (fore) { const w = Math.sin(t * 7 + i * 2.4) * 0.16; P1.set(L.s * A.flx, A.fly + w, A.flz - w * 0.6); J.chest.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, cw); t0 = lerp(t0, 0.95 + w * 2 - A.pitch * 0.6, cw); toe = lerp(toe, 0.9, cw); }
        else { const k = A.hkx; P1.set(L.s * (0.42 + 0.1 * k), lerp(-2.35, -2.0, k) + (i === 3 ? 0.18 : 0), lerp(-0.9, -4.75, k)); J.rump.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, cw); t0 = lerp(t0, lerp(0.5, 1.35, k), cw); toe = lerp(toe, lerp(0.9, 1.5, k), cw); }
      }
      if (paw > 0) { P1.set(-0.42, -2.0 + 0.25 * paw, 2.35); J.chest.localToWorld(P1); R.worldToLocal(P1); P3.lerp(P1, paw); t0 = lerp(t0, 0.85, paw); toe = lerp(toe, 0.9, paw); }
      if (A.lie > 0.01) { P1.set(L.s * (fore ? 0.62 : 0.78), HOOF * 0.55, fore ? 0.75 : 0.25); P1.y += 0; P3.lerp(P1, A.lie); t0 = lerp(t0, fore ? 1.45 : -1.4, A.lie); toe = lerp(toe, fore ? 1.3 : 0.1, A.lie); }
      poseLeg(L, P3, t0, toe);
    }
  }
  const stands = (pos, yaw) => [0, 1, 2, 3].map((i) => ({ p: homeOf(V(), i, pos, yaw), up: 0 }));
  // one lying in the mist, asleep
  function poseLying(J, x, z, yaw) { const pos = V(x, 0, z); J.root.position.copy(pos); J.root.rotation.y = yaw; J.root.updateMatrixWorld(true); poseBody(J, Object.assign({}, POSE, LIE), stands(pos, yaw), 0, 0, true); }

  // ================================================================ the roots and the boughs (drawn on every screen: VX.spikes is sent on)
  // points: where they come up. o: { kind: 'jroot', h, r, dur, delay, step, foe, tint } or { kind: 'jbough', delay: until it lands, dur, tint }
  const SPK = { root: null, bough: null }, SMAX = 260, GONE = 0.35, FALL = 0.5, FROM = 17; let spkMat = null;
  const hash = (x, z, i) => { const q = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(z * 10) * 78.233 + i * 37.719) * 43758.5453; return q - Math.floor(q); };
  function spikeSet() {
    if (SPK.root) return SPK; const g = geo(), H = HB(); spkMat = new THREE.MeshStandardMaterial({ roughness: 0.94 }); H.coat(spkMat, 'walnut', null); spkMat.envMapIntensity = 0.5;
    const mk = (ge, n) => { const m = new THREE.InstancedMesh(ge, spkMat, n); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); G.scene.add(m); return { m, list: [] }; };
    SPK.root = g.spike.map((s) => mk(s, SMAX)); SPK.bough = [mk(g.bough, 48)]; return SPK;
  }
  const _c = new THREE.Color(), _e = new THREE.Euler();
  function addRoots(points, o) {
    const S = spikeSet(), v = VARS[o.tint | 0] || VARS[0];
    points.forEach((p, i) => {
      if (o.kind === 'jbough') { const L = S.bough[0].list; if (L.length >= 48) return; const a = hash(p.x, p.z, 1) * 6.28; L.push({ x: p.x, y: p.y || 0, z: p.z, ry: a, tx: PI - 0.35 + hash(p.x, p.z, 2) * 0.5, tz: hash(p.x, p.z, 3) * 0.5 - 0.25, s: (o.h || 1) * (0.85 + hash(p.x, p.z, 4) * 0.3), t: -((o.delay || 0) + (o.step || 0) * i), dur: o.dur ?? 1.4, v, foe: !!o.foe }); return; }
      const R = o.r ?? 1, h = o.h ?? 2, n = o.n ?? 5;
      for (let k = 0; k < n; k++) {
        const w = Math.floor(hash(p.x, p.z, k + 9) * 3) % 3, L = S.root[w].list; if (L.length >= SMAX) continue; const mid = k === 0, a = (k + hash(p.x, p.z, k) * 0.7) / Math.max(1, n - 1) * 6.283, d = mid ? 0 : R * 0.62, hh = h * (mid ? 1 : 0.5 + 0.35 * hash(p.x, p.z, k + 20));
        L.push({ x: p.x + Math.cos(a) * d, y: p.y || 0, z: p.z + Math.sin(a) * d, h: hh, w: mid ? Math.min(hh * 0.8, R * 1.1) : Math.min(hh * 0.9, R * 0.95), ry: -a + (mid ? hash(p.x, p.z, 5) * 6 : 0), tx: 0, tz: mid ? 0 : -0.3 - 0.25 * hash(p.x, p.z, k + 30), t: -((o.delay || 0) + (o.step || 0) * i + (mid ? 0 : 0.02 * k)), dur: o.dur ?? 1.1, rise: o.rise ?? 0.1, v, dust: mid && !o.quiet, foe: !!o.foe });
      }
    });
  }
  const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sp = V(), _ss = V();
  function tickRoots(dt) {
    if (!SPK.root) return; const ts = G.game && G.game.enemyTimeScale !== undefined ? G.game.enemyTimeScale : 1;
    const run = (S, f) => { let n = 0; for (let i = S.list.length - 1; i >= 0; i--) { const s = S.list[i], was = s.t; s.t += s.foe && was < 0 ? dt * ts : dt; if (s.t > s.dur + GONE) { S.list.splice(i, 1); continue; } if (f(s, was)) { S.m.setMatrixAt(n, _sm.compose(_sp, _sq, _ss)); S.m.setColorAt(n++, _c.setRGB(...s.v.bark)); } } if (S.m.count || n) { S.m.count = n; S.m.instanceMatrix.needsUpdate = true; if (S.m.instanceColor) S.m.instanceColor.needsUpdate = true; } };
    for (const S of SPK.root) run(S, (s, was) => {
      if (s.t < 0) return false; if (was < 0 && s.dust) { _sp.set(s.x, s.y + 0.15, s.z); G.fx.dust(_sp.clone(), _ss.set(0, 1, 0).clone(), 0x4a4236, 5); }
      const u = Math.min(1, s.t / s.rise), k = (1 - Math.pow(1 - u, 3)) * (1 + 0.1 * Math.sin(Math.min(1, s.t / 0.35) * PI)) * (s.t > s.dur ? Math.max(0.01, 1 - (s.t - s.dur) / GONE) : 1);
      _e.set(s.tx, s.ry, s.tz, 'YXZ'); _sq.setFromEuler(_e); _sp.set(s.x, s.y - (1 - k) * 0.25, s.z); _ss.set(s.w * (0.6 + 0.4 * k), s.h * Math.max(0.02, k), s.w * (0.6 + 0.4 * k)); return true;
    });
    for (const S of SPK.bough) run(S, (s) => {
      if (s.t < -FALL) return false; const f = clamp((s.t + FALL) / FALL, 0, 1), sink = s.t > s.dur ? (s.t - s.dur) / GONE : 0; _e.set(s.tx, s.ry + (1 - f) * 1.4, s.tz, 'YXZ'); _sq.setFromEuler(_e);
      _sp.set(s.x, s.y + 2.1 * s.s + FROM * (1 - f * f) - 2.6 * s.s * sink, s.z); _ss.setScalar(s.s); return true;
    });
  }
  const tick = (dt) => tickRoots(dt);
  function hookRoots() {
    const VX = G.vfx; if (!VX || !VX.spikes || VX._jukai) return; VX._jukai = true; const sp = VX.spikes, up = VX.update, cl = VX.clear, ws = VX.warmShow;
    VX.spikes = function (points, o) { if (o && (o.kind === 'jroot' || o.kind === 'jbough')) { try { addRoots(points, o); } catch (e) { console.error(e); } return undefined; } return sp.apply(VX, arguments); };
    VX.update = function (dt) { const r = up.apply(VX, arguments); tickRoots(dt); return r; };
    VX.clear = function () { const r = cl.apply(VX, arguments); if (SPK.root) for (const S of SPK.root.concat(SPK.bough)) { S.list.length = 0; S.m.count = 0; } return r; };
    // (drawn once behind the loading screen where it may come: its own field, and a hall it stands in)
    VX.warmShow = function () {
      const back = ws ? ws.apply(VX, arguments) : null; const w = G.world, here = w && (w.field === FIELD || w.biome === FIELD || w.fbJukai); if (!here) return back; const S = spikeSet(), L = S.root.concat(S.bough), c0 = L.map((q) => q.m.count); _sm.makeTranslation(0, -500, 0); for (const q of L) { q.m.setMatrixAt(0, _sm); q.m.count = Math.max(1, q.m.count); q.m.instanceMatrix.needsUpdate = true; }
      return function () { L.forEach((q, i) => { q.m.count = c0[i]; }); if (typeof back === 'function') back(); };
    };
  }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), UP = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const DUST = 0x5a5244, MIST = 0xaeb8b4, CHIP = 0xd8c8a0;
    const KEYS = Object.keys(POSE), FAST = { fl: 1, hk: 1, hkx: 1, paw: 1, ny: 1 };
    // the lines of the antlers that strike: [which antler, its top?, from, to, how thick], in the space of their joint
    const RAKE = []; for (const s of [1, -1]) for (const k of ['base', 'top']) for (const [pts, r] of BOUGHS[k]) for (let i = 0; i + 1 < pts.length; i++) { const o = k === 'top' ? BEAM[3] : [0, 0, 0], q = (p) => V(s * (p[0] - o[0]), p[1] - o[1], p[2] - o[2]); RAKE.push({ i: s > 0 ? 0 : 1, top: k === 'top', a: q(pts[i]), b: q(pts[i + 1]), r, wa: V(), wb: V(), pa: V(), pb: V() }); }

    class Stag extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x2a1a0e;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3.4, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 9; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0);
        this.chip = new THREE.MeshStandardMaterial({ color: 0x6a5c48, roughness: 0.95 });
        this.variant = 0; hookRoots(); world.fbJukai = true;
        const w = world; this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        // (the lamp over the middle of a hall hangs where its head is: it goes up into the trees)
        if (!w.final && w.lightSources) for (const l of w.lightSources) if (!l.flame && !l._jk && l.pos && l.pos.y > 4 && l.pos.y < 11 && hd(l.pos, w.arenaCenter) < 4) { l._jk = true; l.pos.y = 15; l.range = (l.range || 20) * 1.35; l.intensity *= 1.5; }
        if (w.fbJukaiProps) { for (const pr of w.fbJukaiProps) if (pr.parent) pr.parent.remove(pr); w.fbJukaiProps = null; }
        const H = [
          { n: J.chest, r: 1.05, part: 'body', o: V(0, 0.15, 0.95) }, { n: J.core, r: 0.62, part: 'core', o: V(0, 0, 0.35) }, { n: J.chest, r: 0.55, part: 'side', o: V(0.62, -0.2, 0.95) },
          { n: J.rump, r: 0.95, part: 'body', o: V(0, 0.2, -0.45) }, { n: J.rump, r: 1.0, part: 'body', o: V(0, 0.25, -1.55) },
          { n: J.n1, r: 0.62, part: 'body', o: V(0, -0.1, 0.45) }, { n: J.n2, r: 0.46, part: 'body', o: V(0, -0.05, 0.55) }, { n: J.head, r: 0.42, part: 'head', o: V(0, 0, 0.15) }, { n: J.head, r: 0.3, part: 'head', o: V(0, -0.06, 0.85) },
        ];
        for (const A of J.ant) H.push({ n: A.base, r: 0.42, part: 'antler', o: V(A.s * 0.75, 1.2, -0.3) }, { n: A.base, r: 0.45, part: 'antler', o: V(A.s * 1.45, 1.95, -0.45) }, { n: A.top, r: 0.5, part: 'antler', o: V(A.s * 0.55, 0.9, 0.4) });
        for (const L of J.legs) H.push({ n: L.a, r: 0.42, part: 'leg', o: V(0, -0.45, 0) }, { n: L.b, r: 0.34, part: 'leg', o: V(0, -0.5, 0) }, { n: L.b, r: 0.28, part: 'leg', o: V(0, -1.1, 0) }, { n: L.c, r: 0.28, part: 'leg', o: V(0, -0.7, 0) });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 7 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // state
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.lastK = null; this.lastAt = {}; this.alt = 0; this.air = false;
        this.T = Object.assign({}, POSE, LIE); this.A = Object.assign({}, this.T); this.W = {}; this.kP = 6;
        this.look = { eye: 0, core: 0.12, burn: 0, mist: 0 };
        this.F = [0, 1, 2, 3].map(() => ({ p: V(), from: V(), up: 0, u: 0, u0: 0, sw: false, free: false, yaw: 0 })); this.ph = 0; this.gv = V(); this.gw = 0; this.gal = 0; this.swayA = J.hang.map(() => ({ x: 0, z: 0, vx: 0, vz: 0 }));
        // (the knot lights its chest and the mist about it: one of the pool of lights, bosses.js)
        this.light = { pos: V(), color: new THREE.Color(0xffa63c), intensity: 0, range: 11, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        this.setFeet(); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw;
        if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      showPose() { this.state = 'fight'; Object.assign(this.look, { eye: 1, core: 1 }); Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.setFeet(); }
      phaseText() {
        if (this.state === 'stuck') return '💫 角が刺さって動けない — 胸の洞を撃て';
        const HINT = { sweep: '⚠ 角の薙ぎ払い — 跳べ', stomp: '⚠ 踏みつけ — 円から出て衝撃は跳べ', kick: '⚠ 後ろ蹴り — 真後ろから離れろ', charge: '⚠ 突進 — 線から横へ', roots: '⚠ 根の列 — 列の間へ', burst: '⚠ 足元の根 — 動き続けろ', leap: '⚠ 跳躍 — 円から出ろ', shed: '⚠ 枝落とし — 印の外へ', gallop: '⚠ 駆け回り — 足元の印から出ろ' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k];
        return this.phase >= 3 ? '胸の洞が弱点　|　裂けた左の脇腹からも狙える' : '胸の洞が弱点';
      }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul, st = this.state === 'stuck', core = p === 'core' || (p === 'side' && !this.J.flap.visible);
        return core ? (st ? N.coreStuck : N.core) : (p === 'antler' ? N.antler : p === 'leg' ? N.leg : 1) * (st ? N.stuck : 1);
      }
      dispose() { super.dispose(); this.chip.dispose(); for (const k in this.J.M) { const m = this.J.M[k]; if (m && m.dispose) m.dispose(); } } // (the shapes are kept: geo)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.setFeet(); this._gx = this.pos.x; this._gz = this.pos.z; } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt;
        this.kP = 6; Object.assign(this.T, POSE); const lk = this.look; lk.eye = 1; lk.core = damp(lk.core, this.phase >= 3 ? 1.35 : 1, 3, dt); lk.burn = damp(lk.burn, this.phase >= 3 ? 1 : this.phase >= 2 ? 0.7 : 0.45, 2, dt); lk.mist = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') this.state = 'fight';
        if (!this.act && this.alt > 0) this.drop(dt);
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stuck') this.updStuck(dt);
        else if (this.act) this.runAct(dt);
        else {
          const dh = this.playerDistH(), far = dh > NUM.range; this.face(P.pos, dt, NUM.turn * this.speedK * (this.toward(P.pos) < 0.2 ? 0.7 : 1));
          if (far) { const f = this.fwd(T1), k = clamp(this.toward(P.pos), 0, 1); this.stepMove(f.x, f.z, NUM.speed * this.speedK * k, dt); }
          else if (dh < 4.5) { const f = this.fwd(T1); this.stepMove(-f.x, -f.z, NUM.speed * 0.5 * clamp(this.toward(P.pos), 0, 1), dt); }
          this.gazeAt(P.pos);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0) && this.alt <= 0) this.choose(dh);
        }
        if (!this.air && this.state !== 'intro') this.fit(dt);
        this.jolt(dt); this.animate(dt); this.updateHits(); this.bar();
      }
      // a burst of damage over a short time jolts its frame
      jolt(dt) { const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp; this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12; if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.n1 -= Math.min(0.14, this._jolt); this.A.twist += (Math.random() - 0.5) * Math.min(0.12, this._jolt); } if (this._jolt <= 0.01) this._jk = 0; }
      toward(p) { const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) || 1; return ((p.x - this.pos.x) * Math.sin(this.yaw) + (p.z - this.pos.z) * Math.cos(this.yaw)) / d; }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        // (extra's last hall: it does not walk out over a hole)
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; return true; }
        return hit;
      }
      // its length kept out of walls and trunks: a circle under the chest and one under the rump, and one about the antlers held up (gently)
      fit(dt) {
        const w = this.world; if (typeof w.query !== 'function') return; const ox = this.pos.x, oz = this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw), h = this.J.head.getWorldPosition(T0), up = h.y > 5.4;
        for (const [z, r, y0, y1, k] of [[2.1, 1.35, 0.8, 5, 1], [-2.1, 1.15, 0.8, 4.6, 1], [up ? 2.9 : -99, 2.3, 6.2, 8.4, Math.min(1, dt * 3)]]) {
          if (z < -9) continue; const x = this.pos.x + s * z, q = this.pos.z + c * z;
          for (const b of w.query(x - r, y0, q - r, x + r, y1, q + r)) { const cx = clamp(x, b.x0, b.x1), cz = clamp(q, b.z0, b.z1), dx = x - cx, dz = q - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { this.pos.x += dx / d * (r - d) * k; this.pos.z += dz / d * (r - d) * k; } }
        }
        // (one of a group: room for its length between it and the next)
        if (BS.list && BS.list.length > 1) for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 3.6 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } }
        if (w.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; }
      }
      // the head turned on p
      gazeAt(p, k) { const T = this.T, y = U.wrapAngle(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw); T.ny = clamp(y, -1.1, 1.1) * (k ?? 1); const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z), dn = Math.atan2(6.4 - p.y - 1.2, Math.max(4, d - 2)); T.hp = 0.82 + dn * 0.45; T.n1 = -0.98 + dn * 0.12; }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(); Object.assign(T, LIE); this.kP = 30; const e1 = ease((k - 0.9) / 0.9), e2 = ease((k - 1.5) / 1.1), z = ease((k - 4.6) / 0.6);
        lk.eye = k < 0.5 ? 0 : Math.min(1.4, (k - 0.5) * 3); lk.core = 0.12 + ease((k - 0.6) / 1.5) * 0.9; lk.burn = e1 * 0.45; lk.mist = 1 - z;
        if (!this._s1 && k > 0.35) { this._s1 = 1; sfx('monster', this.pos.clone().setY(1.5), 'groan', 0.5, 1.1); sfx('stoneGrind', this.pos.clone(), 1.2); }
        // the head up first, then the hind legs, then the fore
        T.n1 = lerp(LIE.n1, -0.75, e1); T.hp = lerp(LIE.hp, 1.0, e1); T.ear = 0.6 * (1 - e1); T.lie = 1 - e2; T.hy = lerp(LIE.hy, 0, e2); T.pitch = 0.02 + 0.34 * Math.sin(e2 * PI); T.roll = 0.05 * Math.sin(k * 9) * Math.sin(e2 * PI);
        if (!this._s2 && k > 1.55) { this._s2 = 1; FX().dust(this.pos.clone(), UP, DUST, 30); FX().debris(this.pos.clone().setY(1), this.chip, 16, 0.2, 5); sfx('rumble', 0.8, 1.2); sfx('breakObj', this.pos.clone().setY(2), 'wood'); P.addShake(0.35); }
        if (e2 > 0.2 && Math.random() < dt * 14) FX().debris(this.pos.clone().add(V(U.rand(-1.5, 1.5), U.rand(2, 5), U.rand(-2, 2))), this.chip, 2, 0.12, 2);
        // it bellows, the head thrown back, a fore hoof struck on the ground
        if (k > 2.9) { const b = ease((k - 2.9) / 0.5) * (1 - z); T.n1 = lerp(-0.75, -1.1, b); T.n2 = lerp(0.16, -0.1, b); T.hp = lerp(1.0, 0.75, b); T.jaw = b * (0.85 + 0.15 * Math.sin(k * 40)); T.paw = Math.max(0, Math.sin((k - 2.9) * 5)) * b; T.ear = b; T.pitch = -0.06 * b; }
        if (!this._s4 && k > 3.2) { this._s4 = 1; this.bellow(1.4); P.addShake(0.6); G.ui.banner && G.ui.banner(this.def.name, '— 森が立ち上がる —', true); const c = this.pos.clone().setY(0); VX().nova(c, 9, 0.5, { style: 'shock', dome: false, ground: 0xb0b8a8 }); this.ringRoots(5.5, 11, 1.5); }
        if (k > 5.0) { this.state = 'fight'; this.cd = 0.8; }
      }
      bellow(v) { const p = this.J.head.getWorldPosition(V()); sfx('monster', p, 'wail', 0.42, v); sfx('monster', p, 'roar', 0.5, v * 0.8); for (let i = 0; i < 4; i++) FX().smoke(this.partW(this.J.head, 0, -0.1, 1.5 + i * 0.5), 3, 1.0, MIST, 1.6, 1.4); }
      // a ring of roots round it, for show
      ringRoots(R, n, h) { const L = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + 0.2, x = this.pos.x + Math.cos(a) * R, z = this.pos.z + Math.sin(a) * R; if (this.openAt(x, z)) L.push(V(x, 0, z)); } this.spikes(L, { h, r: 0.9, n: 3, dur: 1.3, step: 0.02 }); }
      spikes(L, o) { if (L.length) VX().spikes(L, Object.assign({ kind: 'jroot', tint: this.variant % VARS.length, foe: true }, o)); }
      openAt(x, z) { const w = this.world; if (x < 0.6 || z < 0.6 || x > w.W - 0.6 || z > (w.arenaD || w.D) - 0.6) return false; return this.floorUnder(x, z, 0.5) && !(w.query && w.query(x - 0.3, 0.3, z - 0.3, x + 0.3, 1.5, z + 0.3).length); }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this.speedK = n >= 3 ? 1.22 : 1.1; G.ui.toast(n === 2 ? `🌲 ${this.def.name}の右の角が折れた` : `🌲 ${this.def.name}の脇腹が裂けた`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, J = this.J, P = Pl(); if (this.alt > 0) { this.drop(dt); this.shiftT = Math.min(k, 0.2); }
        // it staggers, head low and thrown from side to side; then up on its hind legs, and down with both fore hooves
        const s = ease(k / 0.4) * (1 - ease((k - 1.1) / 0.4)), r = ease((k - 1.2) / 0.6) * (1 - ease((k - 2.15) / 0.18)), z = ease((k - 2.3) / 0.5); this.kP = k > 2.1 ? 16 : 8; this.look.mist = 1;
        Object.assign(T, { hy: -0.5 * s + 1.1 * r - 0.35 * (k > 2.15 ? 1 - z : 0), hz: -0.65 * r, pitch: 0.12 * s - 0.9 * r, n1: -0.98 + 0.75 * s + 0.35 * r, hp: 1.02 + 0.25 * s + 0.35 * r, ny: Math.sin(k * 9) * 0.5 * s, nr: Math.sin(k * 9 + 0.6) * 0.5 * s, roll: Math.sin(k * 9) * 0.07 * s, fl: r, flx: 0.5, fly: -1.9, flz: 2.1, jaw: Math.max(s * 0.5, r), ear: 1 });
        if (!this._sh && k > 0.6) {
          this._sh = this.phase; const p2 = this.phase === 2, j = p2 ? J.ant[1].top : J.flap, p = this.partW(p2 ? j : J.chest, p2 ? -0.5 : 0.8, p2 ? 0.8 : -0.2, p2 ? 0.3 : 1); j.visible = false;
          FX().debris(p, this.chip, p2 ? 26 : 14, p2 ? 0.4 : 0.25, 8); FX().dust(p, UP, DUST, 18); FX().sparks(p, null, 14, CHIP, 6); sfx('breakObj', p.clone(), 'wood'); sfx('breakObj', p.clone(), 'wood'); sfx('monster', this.pos.clone().setY(5), 'snarl', 0.45, 1.3); P.addShake(0.5);
          if (p2) this.spikes([V(p.x, 0, p.z)], { kind: 'jbough', delay: 0.5, dur: 6, h: 1.1 });
        }
        if (!this._sb && k > 1.5) { this._sb = 1; this.bellow(1.4); }
        if (!this._sl && k > 2.25) { this._sl = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 2).setY(0); VX().nova(c, 10, 0.5, { style: 'shock', dome: false, ground: 0xb0b8a8 }); FX().dust(c, UP, DUST, 26); sfx('impact', c, 'stone'); sfx('rumble', 1.0, 1.2); P.addShake(0.7); this.ringRoots(6, 12, 2.2); this.ringRoots(9.5, 16, 1.6); this.setFeet([0, 1]); }
        if (k > 3.1) { this.state = 'fight'; this._sh = this._sb = this._sl = 0; this.recover(0.5); this.cd = 0.5; }
      }
      // the antlers fast in a wall: it heaves at them
      updStuck(dt) {
        const T = this.T, k = (this.stuckT -= dt), out = ease(1 - k / 0.5), pull = Math.max(0, Math.sin(this.t * 7)); this.kP = 9; this.bowed(1 - out); T.hz -= 0.25 * pull * (1 - out); T.pitch -= 0.05 * pull; T.nr = Math.sin(this.t * 5) * 0.12 * (1 - out); T.roll = Math.sin(this.t * 5) * 0.04; T.hy += 0.35 * (1 - out); T.jaw = 0.3; this.look.core = 1.7 + 0.3 * Math.sin(this.t * 12); this.look.eye = 0.5;
        if (Math.random() < dt * 9) { const p = this.partW(this.J.head, U.rand(-1.5, 1.5), 2.8, 0); FX().dust(p, UP, DUST, 3); FX().debris(p, this.chip, 2, 0.12, 3); }
        if (!this._pull && k < 0.5) { this._pull = 1; const p = this.partW(this.J.head, 0, 2.8, 0); FX().debris(p, this.chip, 14, 0.25, 7); FX().dust(p, UP, DUST, 16); sfx('breakObj', p, 'wood'); sfx('stoneGrind', p.clone(), 0.5); }
        if (k < 0.4) { const f = this.fwd(T1); this.stepMove(-f.x, -f.z, 5, dt); }
        if (k <= 0) { this._pull = 0; this.state = 'fight'; this.recover(0.7); }
      }
      // head down, the antlers levelled before it, e: how far
      bowed(e) { const T = this.T; Object.assign(T, { hy: -0.45 * e, pitch: 0.1 * e, n1: lerp(-0.98, 0.5, e), n2: lerp(0.16, 0.26, e), hp: lerp(1.02, 1.08, e), ear: e, ny: T.ny * (1 - e) }); }

      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99), to = this.toward(Pl().pos), behind = to < -0.25;
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap) && !(a.k === 'kick' ? !behind : behind && (a.k === 'sweep' || a.k === 'stomp')) && !(a.diff && a.diff > rank)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; if (a && quiet) BS.callOff(this); if (this.air) { this.air = false; if (this.alt <= 0) this.setFeet(); } if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)]; }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      arenaClamp(p, m) { const w = this.world; m = m || 3.5; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) {
        if (this.floorUnder(p.x, p.z, r)) return p;
        for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } }
        p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      // the nearest place to p with room for its body (walls, trunks)
      clearOf(p) {
        const w = this.world; if (typeof w.query !== 'function') return p; const free = (x, z) => x > 3 && z > 3 && x < w.W - 3 && z < (w.arenaD || w.D) - 3 && !w.query(x - 1.9, 0.7, z - 1.9, x + 1.9, 5, z + 1.9).length && this.floorUnder(x, z, 1.6);
        if (free(p.x, p.z)) return p; for (let d = 1; d <= 14; d++) for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (free(x, z)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p;
      }
      // how far it is open along f from o (walls; the edge of the floor in extra's last hall), at most L; side: how wide it must be
      openLen(o, f, L, side) { const w = this.world; let l = L; if (w.raycast) for (const q of side ? [-side, 0, side] : [0]) { const h = w.raycast(T2.set(o.x + f.z * q, 1.4, o.z - f.x * q), f, L, { bars: true }); if (h) l = Math.min(l, h.t); } if (w.tiles) { let k = 1; while (k < l && this.floorUnder(o.x + f.x * k, o.z + f.z * k, side ? 1.4 : 0.5)) k += 0.8; l = Math.min(l, k); } return l; }
      // where the antlers are this step, and whether they have gone into them since the last (o: the blow, which keeps that they were looked at)
      rakeSet() { const J = this.J; for (const q of RAKE) { const A = J.ant[q.i], j = q.top ? A.top : A.base; q.pa.copy(q.wa); q.pb.copy(q.wb); q.wa.copy(q.a).applyMatrix4(j.matrixWorld); q.wb.copy(q.b).applyMatrix4(j.matrixWorld); } }
      raked(pad, y0) {
        const P = Pl(), x = P.pos.x, z = P.pos.z, lo = P.pos.y - 0.15, hi = P.pos.y + 1.9;
        for (const q of RAKE) { if (q.top && !this.J.ant[q.i].top.visible) continue; const R = q.r + 0.38 + (pad || 0); for (let n = 1; n <= 3; n++) { const k = n / 3; for (let m = 0; m <= 2; m++) { const g = m / 2, ax = lerp(lerp(q.pa.x, q.wa.x, k), lerp(q.pb.x, q.wb.x, k), g), ay = lerp(lerp(q.pa.y, q.wa.y, k), lerp(q.pb.y, q.wb.y, k), g), az = lerp(lerp(q.pa.z, q.wa.z, k), lerp(q.pb.z, q.wb.z, k), g); if (Math.hypot(x - ax, z - az) < R && ay - R < hi && ay + R > lo && (y0 === undefined || ay > y0 - 1)) return true; } } }
        return false;
      }

      // ---------------------------------------------------------------- the attacks
      // sweep: the head laid to one side, the antlers swept round low before it (jump it, or be out of their reach)
      a_sweep(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.72 : a.wind, fy = this.swingY(a, W), SW = 0.5; if (!a.dir) a.dir = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw) > 0 ? -1 : 1;
        const d = a.dir, set = (e, th) => { this.bowed(e); T.hp = lerp(1.02, 1.0, e); T.n1 -= fy * 0.16 * e; T.ny = th * 0.95; T.twist = th * 0.3; T.roll = -th * 0.06; T.nr = -th * 0.1; };
        if (a.t < W) {
          this.face(P.pos, rdt, 2.4); const e = ease(a.t / W * 1.25); set(e, 1.15 * d * e); T.hz = -0.35 * e;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 1.2]); sfx('monster', this.pos.clone().setY(4), 'growl', 0.5, 1.0); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          this.rakeSet(); return false;
        }
        const s = (a.t - W) / SW;
        if (s <= 1.15) {
          const e = ease(s * 0.9 + 0.05); this.kP = 30; set(1, d * lerp(1.15, -1.2, e)); T.hz = 0.3 * Math.sin(clamp(s, 0, 1) * PI); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.7, 1.3); }
          this.rakeSet(); const at = this.partW(this.J.head, 0, 2.2, 0);
          this.each(a, a.n || 1, { hitP: false }, () => { if (!a.hitP && this.swept(a, 0.6) && this.raked(0.1)) { a.hitP = true; this.hit(a.dmg, 'melee', at.clone().setY(1), null); const tg = T2.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(tg, 7).addScaledVector(T4.set(tg.z, 0, -tg.x), -8 * d); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', at.clone(), 'wood'); } });
          if (Math.random() < 0.7) { const q = this.partW(this.J.head, U.rand(-2, 2), U.rand(2, 4), 0.6); q.y = fy + 0.1; FX().dust(q, UP, DUST, 3); if (Math.random() < 0.3) FX().debris(q, this.chip, 2, 0.12, 5); }
          return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = a.wind * 0.72 * 0.15; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; }
        set(1 - ease((a.t - W - 0.6) / 0.6), -1.1 * d * (1 - ease((a.t - W - 0.6) / 0.6))); this.kP = 7; return a.t > W + SW + a.rec;
      }
      // stomp: up on its hind legs, both fore hooves brought down on the circle; a shock runs out over the floor from it (jump it)
      a_stomp(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HITT = 0.14;
        if (!a.c) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 3.4, 6.2); a.c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R)); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W + HITT, COL.phys, 2.6); sfx('monster', this.pos.clone().setY(5), 'snarl', 0.45, 1.1); }
        const rear = (e) => Object.assign(T, { hy: 1.15 * e, hz: -0.65 * e, pitch: -0.95 * e, n1: -0.98 + 0.5 * e, hp: 1.02 + 0.45 * e, fl: e, flx: 0.42, fly: -1.75, flz: 2.15, ear: e, jaw: 0.5 * e, ny: 0 });
        if (a.t < W) {
          this.face(a.c, rdt, 4); rear(ease(a.t / W * 1.35)); const gap = hd(a.c, this.pos) - 2.5, left = Math.max(0.05, W - a.t); if (gap > 0.05 && a.t > W * 0.3) { const f = this.fwd(T1); this.stepMove(f.x, f.z, Math.min(7, gap / left), rdt); } return false;
        }
        this.kP = 30; Object.assign(T, { hy: -0.7, hz: 0.15, pitch: 0.16, n1: -0.55, hp: 0.95, fl: a.t < W + HITT ? 0.25 : 0, fly: -3.2, flz: 2.6, ear: 1 });
        if (a.t < W + HITT) { if (!a.sw) { a.sw = 1; sfx('whoosh', 0.5, 1.2); } return false; }
        if (!a.land) {
          a.land = 1; a.lt = a.t; const c = a.c, f = this.fwd(T1); this.A.fl = 0; for (const i of [0, 1]) { const q = this.F[i], s = i ? -1 : 1; q.sw = false; q.up = 0; q.p.set(this.pos.x + f.x * 2.3 + f.z * 0.55 * s, 0, this.pos.z + f.z * 2.3 - f.x * 0.55 * s); q.hold = 0.5; }
          VX().nova(c.clone().setY(0), 9, 0.6 / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 }); VX().quake && VX().quake(c.clone(), a.r, f.clone()); this.spikes([0, 1, 2, 3, 4].map((i) => V(c.x + Math.cos(i * 1.257) * a.r * 0.62, c.y, c.z + Math.sin(i * 1.257) * a.r * 0.62)), { h: 1.3, r: 0.7, n: 3, dur: 0.7 });
          FX().dust(c, UP, DUST, 22); FX().debris(V(c.x, c.y + 0.3, c.z), this.chip, 10, 0.25, 8); sfx('impact', c.clone(), 'stone'); sfx('explosion', c.clone(), 0.8); sfx('rumble', 0.6, 0.9); P.addShake(Math.max(0.15, 0.8 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 10, 5); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 });
        }
        const s = a.t - a.lt, rf = 9 * Math.min(1, s / 0.6);
        if (s < 0.65) this.area(() => { const d = hd(P.pos, a.c); if (!a.ring && !a.hitP && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.ring, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > 0.55) { this.kP = 6; Object.assign(T, POSE); this.gazeAt(P.pos); } return s > a.rec;
      }
      // kick: for whoever is behind it: the weight on the fore legs, both hind hooves thrown back (be off its tail)
      a_kick(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HALF = 0.42; const load = (e) => Object.assign(T, { pitch: 0.2 * e, hy: -0.15 * e, hz: 0.35 * e, hk: e, hkx: 0, n1: -0.98 + 0.55 * e, hp: 1.02 + 0.1 * e, ear: e, flex: 0.35 * e });
        if (a.t < W) {
          const back = this.yaw + PI; if (a.t < W - 0.6) { const want = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); this.yaw += clamp(U.wrapAngle(want - back), -1, 1) * Math.min(1, rdt * 2.2); } load(ease((a.t - W * 0.35) / (W * 0.65))); T.ny = clamp(U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), -1, 1);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W, COL.phys, [back, HALF]); sfx('monster', this.pos.clone().setY(4), 'snarl', 0.55, 0.9); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw + PI); return false;
        }
        const s = a.t - W; this.kP = 34; load(1); T.hkx = s < 0.24 ? 1 : 0; T.pitch = 0.32; T.flex = -0.3;
        if (!a.done && s > 0.06) { a.done = 1; const f = this.fwd(T1).clone().negate(), c = this.pos.clone().addScaledVector(f, 4.6).setY(2); sfx('whoosh', 0.6, 1.3); sfx('impact', c.clone(), 'wood'); FX().dust(c.clone().setY(0.2), UP, DUST, 14); this.area(() => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, d = Math.hypot(x, z) || 1; if (d < a.r && (x * f.x + z * f.z) / d > Math.cos(HALF) && P.pos.y < 3.2) { this.hit(a.dmg, 'melee', c.clone(), null); P.vel.addScaledVector(f, 15); P.vel.y = Math.max(P.vel.y, 6); } }); }
        if (s > 0.3) { this.kP = 9; if (!a.dn) { a.dn = 1; this.setFeet([2, 3]); } Object.assign(T, POSE); this.gazeAt(P.pos); } return s > 0.3 + a.rec;
      }
      // the rush: the antlers levelled, straight down the line; into a wall, and they stick in it (be off the line)
      a_charge(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, SP = 17, LK = 0.75, TIP = 7.3;
        if (a.t < W) {
          if (a.t < W - LK) this.face(P.pos, rdt, 4.5); else if (!a.tl) {
            const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0), wall = this.openLen(o, f, 40, 1.4); let l = Math.min(wall - 1.5, Math.max(13, this.playerDistH() + 9)); l = Math.max(2, l); if (!this.world.tiles && wall < 40 && wall - TIP - l < 4) l = wall; a.f = f; a.len = l; a.tl = G.fx.teleLine(o.clone().addScaledVector(f, 1), o.clone().addScaledVector(f, Math.min(wall, l + TIP)), a.wid, W - a.t, COL.phys); a.tele = [a.tl]; sfx('monster', this.pos.clone().setY(3), 'roar', 0.55, 1.1);
          }
          const e = ease(a.t / W * 1.3); this.bowed(e); T.hz = -0.5 * e; T.paw = Math.max(0, Math.sin(a.t * 11)) * (a.t < W - 0.25 ? 0.8 : 0); if (T.paw > 0.5 && !a.pw) { a.pw = 1; const p = this.pos.clone().addScaledVector(this.fwd(T1), 2).setY(0.1); FX().dust(p, UP, DUST, 7); sfx('impact', p, 'dirt'); } if (T.paw < 0.1) a.pw = 0; this.rakeSet(); return false;
        }
        if (!a.end) {
          a.went = a.went || 0; const ox = this.pos.x, oz = this.pos.z, bl = this.stepMove(a.f.x, a.f.z, SP * ease((a.t - W) / 0.22 + 0.25), rdt); a.went += Math.hypot(this.pos.x - ox, this.pos.z - oz); this.bowed(1); this.kP = 14; this.rakeSet();
          this.each(a, 1, { hitP: false }, () => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (!a.hitP && (this.raked(0.05) || (al > -2.4 && al < 4 && Math.abs(si) < 1.25 && P.pos.y < 4.4))) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); P.vel.addScaledVector(a.f, 10).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 9 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'wood'); } });
          if (Math.random() < rdt * 20) FX().debris(this.pos.clone().setY(0.2), this.chip, 2, 0.15, 5); P.addShake(rdt * Math.max(0, 1.5 - this.playerDistH() * 0.06));
          // (the antlers' front at a wall)
          const h = this.world.raycast ? [-1.2, 0, 1.2].map((q) => this.world.raycast(T2.set(this.pos.x + a.f.z * q, 1.3, this.pos.z - a.f.x * q), a.f, TIP, { bars: true })).find((q) => q && q.t < TIP - 0.7) : null;
          if (h && a.went > 0.5) { const c = this.pos.clone().addScaledVector(a.f, h.t).setY(1.6); FX().debris(c, this.chip, 20, 0.35, 9); FX().dust(c, T3.copy(a.f).negate().clone(), DUST, 26); sfx('impact', c.clone(), 'wood'); sfx('explosion', c.clone(), 0.8); sfx('breakObj', c.clone(), 'wood'); P.addShake(0.7); this.act = null; BS.callOff(this); this.state = 'stuck'; this.stuckT = NUM.stuck; this.cd = NUM.cd[this.phase - 1]; G.ui.toast(`💫 ${this.def.name}の角が刺さった！ 好機だ`, 'good'); return false; }
          if ((bl && a.went > 1) || a.went >= a.len || a.t > W + 4) { a.end = a.t; a.v = bl ? 0 : SP * 0.8; sfx('stoneGrind', this.pos.clone(), 0.5); }
          return false;
        }
        // it pulls up: the hind legs under it, earth thrown before the hooves
        const s = a.t - a.end, e = Math.max(0, 1 - s / 0.5); if (e > 0 && a.v) { this.stepMove(a.f.x, a.f.z, a.v * e * e, rdt); if (Math.random() < 0.7) FX().dust(this.pos.clone().addScaledVector(a.f, 2).setY(0.1), UP, DUST, 4); } this.kP = 8; Object.assign(T, { hy: -0.55 * e, pitch: -0.16 * e, hz: -0.5 * e }); if (s > 0.3) this.gazeAt(P.pos); return s > 0.5 + a.rec;
      }
      // rows of roots: a fore hoof struck on the ground, and roots come up in rows running out from it (between the rows, or past their sides)
      a_roots(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GAP = 1.45, LK = 1.0, SP = 21, n = this.phase >= 2 ? 3 : 1, VO = this.phase >= 3 ? 3 : 2, FAN = 0.46, STEP = 1.35; a.vol = a.vol || []; const i = a.vol.length, at = W + i * GAP, k = a.t - (at - 1);
        if (i < VO && !a.cur) this.face(P.pos, rdt, 3.2); this.gazeAt(P.pos);
        const lift = a.cur ? ease(1 - (a.cur.at - a.t - 0.1) / 0.6) : 0; T.paw = a.cur && a.t < a.cur.at - 0.06 ? lift : 0; T.pitch = -0.1 * T.paw; T.hy = a.cur && a.t > a.cur.at ? -0.2 : 0.1 * T.paw; this.kP = 12; void k;
        if (i < VO && !a.cur && a.t >= at - LK) {
          const o = this.pos.clone().setY(0).addScaledVector(this.fwd(T1), 2.0), q = Math.atan2(P.pos.x - o.x, P.pos.z - o.z), cur = (a.cur = { at, o, rows: [], hit: false, y: this.floorOf() }); a.tele = a.tele || [];
          for (let j = 0; j < n; j++) { const y = q + (j - (n - 1) / 2) * FAN + (n > 1 && i % 2 ? FAN / 2 : 0), f = V(Math.sin(y), 0, Math.cos(y)), l = this.openLen(o, f, 22, 0); if (l < 2) continue; cur.rows.push({ f, l }); a.tele.push(G.fx.teleLine(o.clone(), o.clone().addScaledVector(f, l), a.wid, LK, COL.root)); } sfx('monster', this.pos.clone().setY(4), 'growl', 0.6, 0.8);
        }
        const c = a.cur; if (c && a.t >= c.at && !c.go) {
          c.go = 1; const r = this.atkRate(); this.A.paw = 0; const ho = this.pos.clone().addScaledVector(this.fwd(T1), 1.8).setY(0); FX().dust(ho, UP, DUST, 14); sfx('impact', ho, 'stone'); sfx('rumble', 0.6, 0.9); sfx('breakObj', c.o.clone(), 'wood'); P.addShake(Math.max(0.1, 0.4 - this.playerDistH() * 0.015));
          for (const w of c.rows) { const L = []; for (let d = 0.8; d < w.l; d += STEP) { const p = V(c.o.x + w.f.x * d, 0, c.o.z + w.f.z * d); p.y = this.landY(p, 2.4); L.push(p); } this.spikes(L, { h: 2.1, r: a.wid * 0.45, n: 4, dur: 0.75, step: STEP / SP / r, delay: 0.5 / SP / r }); }
        }
        if (c && c.go) { const fr = (a.t - c.at) * SP; this.area(() => { if (c.hit) return; const x = P.pos.x - c.o.x, z = P.pos.z - c.o.z; for (const w of c.rows) { const al = x * w.f.x + z * w.f.z; if (al > 0 && al < w.l + 0.4 && al < fr + 0.4 && al > fr - 2.2 && Math.abs(x * w.f.z - z * w.f.x) < a.wid / 2 + 0.15 && this.over(2.4) < 1.5) { c.hit = true; this.hit(a.dmg, 'aoe', P.pos.clone(), null); P.vel.y = Math.max(P.vel.y, 7); return; } } }, c, 0, { hit: false }, 1.5); if (fr > 24) { a.vol.push(c); a.cur = null; } }
        return a.vol.length >= VO && a.t > W + (VO - 1) * GAP + 1.0 + a.rec;
      }
      // (marks laid one by one on who it goes for, roots out of each: of burst and gallop)
      markRoot(a, p, warn, r) { const c = this.arenaClamp(p, 1.2); c.y = 0; if (!this.floorUnder(c.x, c.z, 0.4)) return; c.y = this.landY(c); a.pts.push({ c, r, at: a.t + warn, tc: this.mark(c.clone(), r, warn, COL.root, 2.6) }); FX().dust(c.clone().setY(c.y + 0.1), UP, DUST, 4); }
      runMarks(a) {
        const P = Pl(); for (const p of a.pts) if (!p.done && a.t >= p.at) { p.done = 1; const c = p.c; this.spikes([c], { h: 2.7, r: p.r * 0.92, n: 7, dur: 0.8, rise: 0.08 }); sfx('breakObj', c.clone(), 'wood'); sfx('impact', c.clone(), 'dirt'); P.addShake(Math.max(0, 0.3 - hd(P.pos, c) * 0.03)); this.area(() => { if (hd(P.pos, c) < p.r && this.felt(c, p.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 4, 7); } }); }
      }
      a_burst(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GAP = 0.5, WARN = 1.1, n = 4 + this.phase; a.pts = a.pts || []; this.face(P.pos, rdt, 1.3); const e = ease(a.t / W), z = ease((a.t - W - n * GAP - 0.4) / 0.5) ; this.gazeAt(P.pos);
        Object.assign(T, { hy: -0.45 * e * (1 - z), n1: lerp(T.n1, -0.1, e * (1 - z)), hp: lerp(T.hp, 0.8, e * (1 - z)), pitch: 0.06 * e * (1 - z), ear: e, flex: 0.12 * Math.sin(a.t * 16) * e * (1 - z) }); this.look.core = 1.5; this.look.burn = 1.2;
        if (!a.sw) { a.sw = 1; sfx('stoneGrind', this.pos.clone(), 1.5); sfx('monster', this.pos.clone().setY(3), 'groan', 0.5, 1.0); this.ringRoots(3.2, 7, 0.9); }
        while (a.t >= W + (a.i || 0) * GAP && (a.i || 0) < n) { const i = a.i || 0; a.i = i + 1; const c = P.pos.clone(); if (i % 3 === 2) c.addScaledVector(T0.copy(P.vel).setY(0), WARN * 0.8 / this.atkRate()); this.markRoot(a, c, WARN, a.r); }
        this.runMarks(a); return a.t > W + (n - 1) * GAP + WARN + a.rec;
      }
      // the spring onto where you stood
      a_leap(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.c) { a.c = this.clearOf(this.solid(this.arenaClamp(P.pos.clone().setY(0)), 2.4)); if (this.world.tiles) this.solid(a.c, 1.6); a.tc = G.fx.telegraph(a.c.clone(), a.r, W + a.air, COL.phys); sfx('monster', this.pos.clone().setY(4), 'snarl', 0.5, 1.1); }
        if (a.t < W) { this.face(a.c, rdt, 5); const e = ease(a.t / W); Object.assign(T, { hy: -1.15 * e, hz: -0.35 * e, pitch: 0.05 * e, flex: 0.3 * e, n1: -0.98 + 0.3 * e, ear: e }); this.kP = 9; return false; }
        if (!a.from) { a.from = this.pos.clone(); a.arc = BS.arcOf(this, a.from, a.c, a.height); this.air = true; FX().dust(this.pos.clone(), UP, DUST, 18); sfx('whoosh', 1.0, 1.0); }
        const f = (a.t - W) / a.air;
        if (f < 1) { this.face(a.c, rdt, 4); this.pos.lerpVectors(a.from, a.c, f); this.alt = Math.sin(f * PI) * a.arc; this.kP = 12; const d = ease((f - 0.72) / 0.28); Object.assign(T, { pitch: lerp(-0.42, 0.3, ease(f)), fl: 1, flx: 0.4, fly: lerp(-1.5, -3.1, d), flz: lerp(1.9, 2.5, d), hk: 1, hkx: 0.75 * (1 - d), flex: lerp(-0.3, 0.3, f), n1: lerp(-0.6, -0.9, f), hp: 1.0, ear: 1 }); return false; }
        if (!a.land) {
          a.land = 1; a.lt = a.t; this.pos.copy(a.c); this.alt = 0; this.air = false; this.A.fl = this.A.hk = 0; this.setFeet(); const c = a.c.clone(); VX().nova(c, a.r, 0.2, { style: 'shock', dome: false, ground: 0xffc080 }); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); FX().dust(c, UP, DUST, 28); FX().debris(c.clone().setY(0.4), this.chip, 12, 0.3, 9); sfx('explosion', c, 1.1); sfx('impact', c.clone(), 'stone'); sfx('rumble', 0.8, 1.0); P.addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.025));
          this.area(() => { if (hd(P.pos, a.c) < a.r && P.pos.y < 2.3) { this.hit(a.dmg, 'aoe', a.c.clone(), null); this.push(a.c, 12, 6); } });
        }
        const s = a.t - a.lt, e = 1 - ease(s / 0.7); this.kP = 14; Object.assign(T, { hy: -1.0 * e, pitch: 0.1 * e, n1: -0.98 + 0.5 * e, ear: e }); if (s > 0.5) this.gazeAt(P.pos); return s > a.rec;
      }
      // the boughs: its antlers beaten against the air, and the dead boughs of the trees above come down on marks (stand off them)
      a_shed(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, WARN = 1.3, GAP = 0.95, N = 3, n = 5 + this.phase; this.face(P.pos, rdt, 1.2); a.pts = a.pts || []; const end = W + (N - 1) * GAP + 0.5, e = ease(a.t / 0.5) * (1 - ease((a.t - end) / 0.5)), q = a.t * 9;
        Object.assign(T, { pitch: -0.14 * e, n1: -0.98 - 0.1 * e, hp: 1.02 - 0.1 * e, ny: Math.sin(q) * 0.55 * e, nr: Math.cos(q) * 0.6 * e, roll: Math.sin(q) * 0.05 * e, ear: e, jaw: 0.6 * e }); this.kP = 16; this.look.mist = 1;
        if (!a.sw) { a.sw = 1; this.bellow(1.1); } if (Math.random() < rdt * 10) FX().debris(this.partW(this.J.head, U.rand(-2, 2), U.rand(1.5, 4), 0), this.chip, 2, 0.12, 4);
        while (a.t >= W + (a.i || 0) * GAP && (a.i || 0) < N) {
          const i = a.i || 0; a.i = i + 1; const L = [P.pos.clone().addScaledVector(T0.copy(P.vel).setY(0), i === 1 ? WARN * 0.7 / this.atkRate() : 0)]; for (let t = 0; t < 60 && L.length < n; t++) { const an = Math.random() * PI * 2, R = U.rand(3.8, 13), c = V(P.pos.x + Math.cos(an) * R, 0, P.pos.z + Math.sin(an) * R); if (L.every((z) => hd(z, c) > a.r * 2 + 1.1)) L.push(c); }
          const S = []; for (const c of L) { this.arenaClamp(c, 1.2); c.y = 0; if (!this.floorUnder(c.x, c.z, 0.4)) continue; c.y = this.landY(c); a.pts.push({ c, at: a.t + WARN }); this.mark(c.clone(), a.r, WARN, COL.phys, 2.8); S.push(c.clone()); } const r = this.atkRate(); this.spikes(S, { kind: 'jbough', delay: WARN / r, dur: 1.0, h: 1 }); sfx('breakObj', P.pos.clone().setY(9), 'wood');
        }
        // (each falls for its last half second, from 17 m, by whoever is up there: tickRoots)
        for (const p of a.pts) if (!p.done && a.t < p.at) { const f = 1 - (p.at - a.t) / this.atkRate() / FALL; if (f > 0) this.downOn(p, p.c, a.r, p.c.y + FROM * (1 - f * f), { up: 2.8, top: FROM + 3 }, () => { this.hit(a.dmg, 'aoe', p.c.clone(), null); this.push(p.c, 5, 3); }); }
        for (const p of a.pts) if (!p.done && a.t >= p.at) { p.done = 1; const c = p.c; FX().dust(c.clone().setY(c.y + 0.2), UP, DUST, 10); FX().debris(c.clone().setY(c.y + 0.5), this.chip, 6, 0.22, 6); sfx('impact', c.clone(), 'wood'); P.addShake(Math.max(0, 0.3 - hd(P.pos, c) * 0.03)); this.area(() => { if (!p.air && hd(P.pos, c) < a.r && this.felt(c, a.r, 2.8)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 5, 3); } }, p, 0, { air: false }); }
        return (a.i || 0) >= N && a.t > W + (N - 1) * GAP + WARN + a.rec;
      }
      // it runs round you, and roots come up where you are as it goes; then it turns in and rushes
      a_gallop(a, dt, rdt) {
        const P = Pl(), W = a.wind, T = this.T, RUN = 2.9, GAP = 0.52, WARN = 1.0, SP = 12.5; a.pts = a.pts || [];
        if (a.t < W) { const e = ease(a.t / W); this.face(P.pos, rdt, 2); this.gazeAt(P.pos); T.paw = Math.max(0, Math.sin(a.t * 12)) * 0.7; T.ear = e; T.hy = -0.2 * e; if (!a.sw) { a.sw = 1; a.sg = Math.random() < 0.5 ? 1 : -1; sfx('monster', this.pos.clone().setY(4), 'roar', 0.6, 1.0); } return false; }
        const s = a.t - W;
        if (s < RUN && !a.stop) {
          const dx = this.pos.x - P.pos.x, dz = this.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1, R = 11.5, tx = dz / d * a.sg, tz = -dx / d * a.sg, k = clamp((d - R) / 5, -0.9, 0.9); let gx = tx - dx / d * k, gz = tz - dz / d * k; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l;
          const want = Math.atan2(gx, gz), tn = clamp(U.wrapAngle(want - this.yaw), -2.6 * rdt, 2.6 * rdt); this.yaw += tn; const f = this.fwd(T1), sp = SP * ease(s / 0.5 + 0.15) * (1 - 0.5 * clamp(Math.abs(U.wrapAngle(want - this.yaw)) - 0.5, 0, 1)), ox = this.pos.x, oz = this.pos.z;
          const ahead = this.openLen(this.pos, f, 5, 1.2); if (ahead < 4.2) { a.sg = -a.sg; a.turn = (a.turn || 0) + 1; if (a.turn > 2) a.stop = 1; } this.stepMove(f.x, f.z, sp, rdt); if (Math.hypot(this.pos.x - ox, this.pos.z - oz) < sp * rdt * 0.3) { a.slow = (a.slow || 0) + rdt; if (a.slow > 0.35) a.stop = 1; }
          this.kP = 10; Object.assign(T, { n1: -0.72, hp: 0.95, ear: 1, roll: clamp(-tn / Math.max(rdt, 1e-3) * 0.06, -0.16, 0.16) }); T.ny = clamp(U.wrapAngle(Math.atan2(-dx, -dz) - this.yaw), -0.9, 0.9) * 0.6;
          if (s >= (a.i || 0) * GAP && a.t < W + RUN - 0.3) { const i = a.i || 0; a.i = i + 1; const c = P.pos.clone(); if (i % 2) c.addScaledVector(T0.copy(P.vel).setY(0), WARN * 0.7 / this.atkRate()); this.markRoot(a, c, WARN, a.r); }
          this.runMarks(a); return false;
        }
        this.runMarks(a); this.face(P.pos, rdt, 4); this.gazeAt(P.pos); if (!a.q) a.q = a.t; if (!a.pts.every((p) => p.done) || a.t < a.q + 0.5) return false;
        if (this.playerDistH() > 7 && this.toward(P.pos) > 0.8 && !this.world.tiles) { const nx = ATTACKS.find((x) => x.k === 'charge'); this.act = null; this.startAct(nx); return false; } return a.t > a.q + 0.5 + a.rec;
      }
      drop(dt) { this.altV = (this.altV || 0) - 30 * dt; this.alt += this.altV * dt; Object.assign(this.T, { fl: 1, fly: -2.6, hk: 1 }); if (this.alt <= 0) { this.alt = 0; this.altV = 0; this.air = false; if (this.world.tiles) this.solid(this.pos, 1.5); this.A.fl = this.A.hk = 0; this.setFeet(); FX().dust(this.pos.clone(), UP, DUST, 18); sfx('impact', this.pos.clone(), 'stone'); } else this.air = true; }

      // ---------------------------------------------------------------- the feet
      setFeet(only) { for (let i = 0; i < 4; i++) if (!only || only.includes(i)) { const f = this.F[i]; homeOf(f.p, i, this.pos, this.yaw); f.sw = false; f.up = 0; f.yaw = 0; f.w = this.yaw; } }
      stepFeet(dt) {
        const k = 1 - Math.exp(-16 * dt), vx = (this.pos.x - this._gx) / dt, vz = (this.pos.z - this._gz) / dt, w = clamp(U.wrapAngle(this.yaw - this._gy) / dt, -6, 6); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw;
        if (Math.hypot(vx, vz) > 60) { this.setFeet(); return; } this.gv.x += (vx - this.gv.x) * k; this.gv.z += (vz - this.gv.z) * k; this.gw += (w - this.gw) * k;
        const sp = Math.hypot(this.gv.x, this.gv.z) + Math.abs(this.gw) * 1.75, g = ease((sp - 6) / 4.5); this.gal = damp(this.gal, g, 8, dt); const G1 = this.gal, duty = lerp(0.62, 0.27, G1), stride = lerp(clamp(1.3 + sp * 0.55, 1.3, 3.5), clamp(sp * 0.56, 4, 9), G1), rate = sp / stride, mv = sp > 0.3; this.mvK = damp(this.mvK || 0, mv ? clamp(sp / 2.5, 0, 1) : 0, 8, dt); if (mv) this.ph = (this.ph + rate * dt) % 1;
        const OW = [0.25, 0.75, 0, 0.5], OG = [0.5, 0.62, 0, 0.12]; let upN = 0; for (const f of this.F) if (f.sw) upN++;
        for (let i = 0; i < 4; i++) {
          const f = this.F[i]; if (f.hold > 0) { f.hold -= dt; continue; } const p = (this.ph + lerp(OW[i], OG[i], G1)) % 1; if ((i < 2 ? this.A.fl : this.A.hk) > 0.5 || this.A.lie > 0.5) { homeOf(f.p, i, this.pos, this.yaw); f.sw = false; f.up = 0; f.w = this.yaw; continue; }
          if (!f.sw) {
            const q = (p - duty) / (1 - duty); homeOf(T0, i, this.pos, this.yaw); const d = hd(T0, f.p);
            if (mv && q >= 0 && q < 0.25) { f.sw = true; f.free = false; f.u0 = q; f.u = 0; f.from.copy(f.p); f.w0 = f.w; upN++; } else if (mv ? d > lerp(1.3, 1.9, G1) && upN < 2 || d > 1.75 || this.J.legs[i].off > 0.02 && d > 0.5 : d > 0.32 && !upN || Math.abs(U.wrapAngle(this.yaw - f.w)) > 0.5 && !upN) { f.sw = true; f.free = true; f.u = 0; f.from.copy(f.p); f.w0 = f.w; upN++; }
          }
          if (f.sw) {
            if (f.free || !mv) { f.free = true; f.u += dt * (mv ? Math.max(3.2, rate / (1 - duty), sp * 0.5) : 2.6); } else { const q = p >= duty ? (p - duty) / (1 - duty) : 1; f.u = Math.max(f.u, (q - f.u0) / (1 - f.u0)); }
            const u = Math.min(1, f.u), left = mv ? Math.min(0.7, ((1 - u) * (1 - duty) + duty * 0.5) / rate) : 0; T1.set(this.pos.x + this.gv.x * left, 0, this.pos.z + this.gv.z * left); homeOf(T0, i, T1, this.yaw + this.gw * left); f.p.lerpVectors(f.from, T0, ease(u)); f.up = Math.sin(u * PI) * lerp(0.6, 1, G1); f.p.y = f.up * lerp(0.5, 0.75, G1) * (i < 2 ? 1 : 0.85); f.w = f.w0 + U.wrapAngle(this.yaw - f.w0) * u;
            if (u >= 1) { f.sw = false; f.up = 0; f.p.y = 0; this.footfall(i, f); }
          }
          f.yaw = clamp(U.wrapAngle(f.w - this.yaw), -0.7, 0.7);
        }
      }
      footfall(i, f) { const P = Pl(), d = f.p.distanceTo(P.pos); if (this.state === 'intro') return; FX().dust(f.p.clone(), UP, DUST, this.gal > 0.5 ? 4 : 2); if (d < 34) { sfx('impact', f.p.clone(), 'dirt'); if (i < 2) P.addShake(Math.max(0, (this.gal > 0.5 ? 0.2 : 0.1) - d * 0.006)); } }
      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, k = this.kP, W = this.W; for (const n of KEYS) A[n] = damp(A[n], T[n], FAST[n] ? Math.max(11, k) : k, dt);
        J.root.position.set(this.pos.x, 0, this.pos.z); J.root.rotation.y = this.yaw; J.root.updateMatrixWorld(true);
        if (dt > 0) { if (this.air) { this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw; this.gv.set(0, 0, 0); for (let i = 0; i < 4; i++) homeOf(this.F[i].p, i, this.pos, this.yaw); } else this.stepFeet(dt); }
        // what the gait does to the trunk: it sinks and swings at a walk, bends and springs at a gallop
        const m = (this.mvK || 0) * (1 - A.lie), g = this.gal, q = this.ph * PI * 2; Object.assign(W, A); W.hy += m * (lerp(-0.13 + 0.05 * Math.cos(q * 2), -0.32 + 0.24 * Math.sin(q + 0.6), g)); W.pitch += m * lerp(0.015 * Math.sin(q * 2), 0.11 * Math.sin(q + 2.1), g); W.flex += m * g * 0.34 * Math.sin(q + 0.4); W.roll += m * (1 - g) * 0.035 * Math.sin(q); W.twist += m * (1 - g) * 0.045 * Math.sin(q + 0.8); W.n1 += m * lerp(0.05 * Math.sin(q * 2 + 0.7), -0.1 * Math.sin(q + 2.1), g);
        poseBody(J, W, this.F, this.alt, this.t);
        // the moss: pendulums, thrown about by how the head moves
        if (dt > 0) J.hang.forEach((j, i) => { const o = this.swayA[i], p = j.getWorldPosition(T0), l = (o.p = o.p || p.clone()), ax = clamp((p.x - l.x) / dt, -25, 25), az = clamp((p.z - l.z) / dt, -25, 25); l.copy(p); const K = 20 + i * 2, wd = Math.sin(this.t * 0.9 + i) * 0.05; o.vx += ((clamp(-ax * 0.05, -1.1, 1.1) + wd - o.x) * K - o.vx * 3) * dt; o.vz += ((clamp(-az * 0.05, -1.1, 1.1) - o.z) * K - o.vz * 3) * dt; o.x = clamp(o.x + o.vx * dt, -1.3, 1.3); o.z = clamp(o.z + o.vz * dt, -1.3, 1.3); DY.set(-o.x, 1, -o.z).normalize(); Q1.setFromUnitVectors(UP, DY); j.parent.getWorldQuaternion(Q2); j.quaternion.copy(Q2.invert()).multiply(Q1).multiply(Q2.setFromAxisAngle(UP, this.yaw)); });
        const lk = this.look; J.sig.position.set(lk.eye, lk.core, lk.burn); J.sig2.position.set(lk.mist, 0, 0);
      }
      updateHits() { this.readLooks(); super.updateHits(); }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now; const { x: eye, y: core, z: burn } = J.sig.position, mist = J.sig2.position.x, pu = 0.82 + 0.18 * Math.sin(now * (this.phase >= 3 ? 5.2 : 3.1)), v = J.v || VARS[0];
        M.eye.emissiveIntensity = eye * 2.4; M.eyeG.opacity = eye * 0.24; M.core.emissiveIntensity = core * 1.9 * pu; M.halo.opacity = clamp(core - 0.1, 0, 2) * 0.16 * pu; M.burn.value = v.burn * burn * pu;
        if (!this._off) { const L = this.light; J.core.getWorldPosition(L.pos); const s = Math.sin(this.root.rotation.y), c = Math.cos(this.root.rotation.y); L.pos.x += s * 1.3; L.pos.z += c * 1.3; L.pos.y = Math.max(0.8, L.pos.y - 0.7); L.intensity = core * (v.ash ? 4 : 7) * pu / (G.LIGHT_K || 1); L.color.copy(M.core.emissive); }
        if (this.dead || !(dt > 0)) return; if (Math.random() < dt * (1.2 + mist * 9)) { const a = Math.random() * 6.28; G.fx.smoke(V(this.root.position.x + Math.cos(a) * 3, 0.3, this.root.position.z + Math.sin(a) * 3), 1, 1.7, MIST, 0.35, 2.4); }
        if (v.burn && Math.random() < dt * 5) G.fx.sparks(this.partW(J.chest, (Math.random() - 0.5) * 1.6, Math.random() * 1.2, Math.random() * 2), null, 1, 0xff6a20, 2);
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: the pose taken back from its joints)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; Object.assign(A, POSE, { hy: J.body.position.y - BY, hz: J.body.position.z, pitch: J.body.rotation.x, roll: J.body.rotation.z, twist: J.chest.rotation.y, n1: J.n1.rotation.x, n2: J.n2.rotation.x, hp: J.head.rotation.x, ny: J.n1.rotation.y * 2 });
        this.alt = A.hy > 1.4 ? A.hy - 0.3 : 0; A.hy -= this.alt; J.legs.forEach((L, i) => { const f = this.F[i]; L.f.getWorldPosition(f.p); f.p.y = 0; f.sw = false; f.up = 0; f.w = this.yaw; }); this._gx = this.pos.x; this._gz = this.pos.z; this._gy = this.yaw; this.look = { eye: J.sig.position.x, core: J.sig.position.y, burn: J.sig.position.z, mist: 0 }; this._placed = 1; this.air = this.alt > 0;
      }
      kill() { const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this.bellow(1.5); }
      updateDeath(dt) {
        const T = this.T, lk = this.look, P = Pl(), J = this.J; this.t += dt; this.kP = 5; Object.assign(T, POSE);
        if (this.alt > 0) { this.drop(dt); this.animate(dt); this.readLooks(); return false; }
        // it rears once more and cannot hold it; the fore legs go, then the hind; the neck along the ground; the roots take it back
        const k = (this.deathT += dt), r = ease(k / 0.6) * (1 - ease((k - 0.9) / 0.35)), d = ease((k - 1.15) / 0.55), h = ease((k - 1.6) / 0.6), n = ease((k - 1.9) / 0.7); this.kP = 11; lk.eye = k < 3 ? 0.9 * (Math.random() < 0.8 ? 1 : 0.3) : Math.max(0, 0.8 - (k - 3)); lk.core = k < 2.6 ? 1.4 + 0.5 * Math.sin(k * 15) : Math.max(0.05, 1.5 - (k - 2.6) * 0.9); lk.burn = lk.core * 0.6; lk.mist = k > 1.5 ? 1 : 0;
        Object.assign(T, { hy: 0.9 * r - 1.3 * d - 1.72 * h, hz: -0.5 * r, pitch: -0.7 * r + 0.42 * d * (1 - h), roll: 0.05 * Math.sin(k * 8) * (1 - h) + 0.2 * h, n1: lerp(-0.98 + 0.3 * r, 0.42, n), n2: lerp(0.16, 0.1, n), hp: lerp(1.02 + 0.3 * r, -0.28, n), nr: 0.35 * n, ny: 0.25 * n, lie: h, fl: Math.max(r, d * (1 - h)), flx: 0.5, fly: lerp(-1.9, -1.6, d), flz: lerp(2.1, 1.1, d), jaw: Math.max(r, 0.5 * n), ear: 1 });
        if (!this._d1 && k > 1.55) { this._d1 = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 2).setY(0); FX().dust(c, UP, DUST, 26); sfx('impact', c, 'stone'); sfx('rumble', 1.0, 1.0); P.addShake(Math.max(0.2, 0.7 - this.playerDistH() * 0.02)); }
        if (!this._d2 && k > 2.35) { this._d2 = 1; const A = J.ant[0], p = this.partW(A.top, 0.5, 0.8, 0.3); if (A.top.visible) { A.top.visible = false; FX().debris(p, this.chip, 24, 0.4, 7); } const c = this.partW(J.head, 0, 0, 0.5).setY(0); FX().dust(c, UP, DUST, 30); FX().debris(c.clone().setY(0.5), this.chip, 12, 0.3, 6); sfx('breakObj', p, 'wood'); sfx('impact', c, 'wood'); sfx('rumble', 1.4, 1.2); P.addShake(Math.max(0.2, 0.9 - this.playerDistH() * 0.02)); }
        for (let i = 0; i < 4; i++) if (!this['_r' + i] && k > 2.9 + i * 0.35) { this['_r' + i] = 1; const L = []; for (let j = 0; j < 6; j++) { const a = j / 6 * PI * 2 + i * 0.5, R = 1.5 + (i % 2) * 0.7, z = (i - 1.5) * 1.2, s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = Math.cos(a) * R, q = z + Math.sin(a) * 1.0; L.push(V(this.pos.x + x * c + q * s, 0, this.pos.z - x * s + q * c)); } this.spikes(L, { h: 2.2 + i * 0.25, r: 0.9, n: 3, dur: 4 - i * 0.35, rise: 0.5, step: 0.05, foe: false }); sfx('stoneGrind', this.pos.clone(), 0.8); }
        this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true);
        if (k > 5.2) { const c = this.partW(J.chest, 0, 0, 1); FX().debris(c, this.chip, 30, 0.45, 11); FX().dust(c, UP, DUST, 30); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its row there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'sweep', wind: 1.05, r: 7.8, dmg: D.sweep, max: 8.5, w: 2.4, rec: 0.7, onto: 2.4 },
      { k: 'stomp', wind: 1.2, r: 3.1, dmg: D.stomp, max: 9, w: 2.1, rec: 1.1, onto: 2.4, ontoLow: 1.6 },
      { k: 'kick', wind: 1.05, r: 6.2, dmg: D.kick, max: 7, w: 4, rec: 0.6, gap: 4, onto: 2.4 },
      { k: 'charge', wind: 1.4, wid: 5.2, dmg: D.charge, min: 9, max: 34, w: 2.0, rec: 0.6, gap: 7, onto: 2.4 },
      { k: 'roots', wind: 1.25, wid: 2.3, dmg: D.roots, min: 4, max: 24, w: 2.1, rec: 0.5, onto: 2.4 },
      { k: 'burst', wind: 0.8, r: 2.1, dmg: D.burst, min: 5, w: 1.7, rec: 0.4, gap: 6, onto: 99 },
      { k: 'leap', wind: 0.85, air: 1.1, r: 4.9, dmg: D.leap, height: 4.2, min: 8, max: 28, w: 1.6, rec: 1.0, phase: 2, onto: 2.2 },
      { k: 'shed', wind: 1.0, r: 1.9, dmg: D.shed, min: 4, w: 1.5, rec: 0.4, gap: 14, heavy: 1, phase: 2, onto: 99 },
      { k: 'gallop', wind: 0.8, r: 2.0, dmg: D.gallop, min: 6, max: 30, w: 1.7, rec: 0.5, gap: 13, phase: 2, onto: 99 },
    ];
    BS.CLS[ID] = Stag;

    // ---------------------------------------------------------------- the hall: it lies there already, asleep, like a tree that came down
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbJukai) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId]; if (w && ids.includes(ID)) { w.fbJukai = true; hookRoots(); }
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbJukaiProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); J.M.core.emissiveIntensity = 0.2; poseLying(J, w.arenaCenter.x + (sp[i] || 0), w.arenaCenter.z - 8, 0); w.group.add(g); w.fbJukaiProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbJukai = true;
    }
  }
  G.FBossJukai = { NUM, VARS, POSE, LIE, geo, buildBody, applyVariant, poseBody, poseLying, tick };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
