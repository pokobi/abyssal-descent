'use strict';
// The guardian of the sanctum (天空の神殿): 天秤の主, the temple's own cult statue, stepped down off its plinth.
// A robed figure of marble near ten metres high: a chiton in fine folds under a mantle thrown over the left shoulder, wings of stone
// slabs laid over each other in rows, a stone spear in the right hand and a pair of scales in the left. The right half of its face has
// broken away; the head is hollow and a light burns in it (the weak point). Under the stone there is light: it shows in cracks as it is
// hurt, and in the third form the stone falls off the breast and the arms. The small winged statues of the hall (天使像, ff_cloudguard,
// fieldbody_g.js) are made after it, in its stone.
// One guardian a field (G.Run.FIELD_BOSS.sanctum). Its own class on BS.Boss, its state machine its own; the attacks are listed in
// S.attacks (tests/bosstest.js, tests/fboss_test.js force each). In a shared game only the joints' poses go to the guests: how bright the
// light is, how stone it looks and which of the hall's small statues woke ride on the places of hidden joints (sig) and are read back on
// both sides in readLooks. Every joint is made in the constructor (the guests build the same body and pose it joint by joint).
// The hall: the sanctum's inner layout (levelgen ARENA.sanctum: eight great pillars, cover from its light), its plinth at the north end
// with the statue on it praying (the area's warm-up draws it), four small statues on low blocks along the walls.
(function () {
  const ID = 'fb_sanctum', FIELD = 'sanctum';
  // ---- the codex entry
  const DEF = {
    id: ID, name: '天秤の主', title: 'THE JUDGE', icon: '⚖️', field: true,
    desc: '天空の神殿の奥で祈っていた神像。石の槍を振るい天秤で広間を傾ける。割れた顔の奥に光が宿る。',
    mech: ['割れた顔の奥の光が弱点（+80%）', '翼の付け根が弱点（+50%）', '光を溜める間に顔を撃つと怯む', '槍の薙ぎはジャンプで回避', '光の放射は柱の陰へ', '天秤が傾いたら軽い側へ', '第3形態は石が剥がれる（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['wind', 'volt'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the deep tier's measure: R.TIER_POW.ruin = 6500 / 30)
  const NUM = {
    hp: 6500,
    dmg: { swipe: 36, thrust: 44, gust: 16, lance: 28, scales: 9, descent: 42, ring: 20, radiance: 44, wake: 24 },
    mul: { core: 1.8, coreCharge: 2.4, wroot: 1.5, wing: 0.6, stone: 0.3, bare: 1.15, stun: 1.3 },
    breakAt: 0.09,          // radiance: a share of its health taken while it gathers the light stops it
    stun: 2.6,              // stopped so: on its knees this long
    statueMax: 7,           // a statue at most this long (sooner if the small statues fall)
    speed: 3.0, turn: 1.4, range: 10, radius: 3.0,
    cd: [1.6, 1.3, 1.05],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks of the body (a group of two or three in the extra wears them: setVariant)
  const VARS = [
    { stone: '#ffffff', bronze: '#f0d8a8', glow: 0xffd890, core: 0xffe0a0, bare: 0xffc870 },   // white marble, a warm gold light
    { stone: '#5a6068', bronze: '#b0c0c8', glow: 0x8ad0ff, core: 0xa8e4ff, bare: 0x70b8ff },   // dark stone, a cold blue light
    { stone: '#d2a878', bronze: '#e8b890', glow: 0xff8a70, core: 0xffa890, bare: 0xff6a50 },   // sandstone, a rose-red light
  ];
  const COL = { phys: 0xff5030, holy: 0xffe0a0, wind: 0xc8d8e8 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the plinths are set there too)
  const SC = 4.8;          // the figure is made at a man's measure (model units) and stood up this many times bigger
  const PLINTH = { r: 3.3, h: 1.3, z: -17 }; // its plinth: radius, height, how far north of the hall's middle
  const TOP = PLINTH.h + 0.05, TOPR = PLINTH.r * 0.98; // (its top as you stand on it)
  // how high what you stand on may be for a swing to come at its height, and for a shock along the floor to run up over it
  const SWING_UP = 3.6, SHOCK_UP = 1.6;
  const DECOR = [[-16, -26], [16, -26], [-29, -10], [29, -10]]; // the small statues: off the hall's middle (x, z)

  // ================================================================ the figure, made once (shared by every body: the looks are on the materials)
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const HBo = () => G.enemies && G.enemies._ && G.enemies._.HB;
  const PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  // the frame: a heroic man's measure (fieldbody_c.js's skeleton reads it)
  const P = { hipY: 1.0, hipX: 0.098, L1: 0.47, L2: 0.46, ank: 0.075, spY: 0.1, T: 0.56, shX: 0.195, A1: 0.33, A2: 0.29, g: 1.1, gn: 1.05, hs: 1.12, hd: 1.04, gripY: 0.09, nz: 0.022, belly: 0 };
  const WIN = 0.7, WOUT = 0.95; // a wing's inner part (to its wrist) and the reach of its long slabs
  // marble: white gone grey, streaks where the rain ran down, grime in the hollows (the sculpt darkens them), lichen on what faces up,
  // a grey vein through it; worn bright on the edges
  const MARB = [0.86, 0.84, 0.8], RAIN = [0.42, 0.41, 0.39], LICH = [0.56, 0.57, 0.47], HI = [0.95, 0.93, 0.89];
  const marble = (seed) => (x, y, z, nx, ny, nz, o) => {
    const H = HBo(), n = H.fbm(x * 8 + seed, y * 8, z * 8), m = 0.9 + 0.17 * n;
    const vein = c01(1 - Math.abs(Math.sin((x * 3 + y * 5 + z * 2) * 4 + H.fbm(x * 3, y * 3 + seed, z * 3) * 9)) * 8) * 0.4;
    const rain = c01((H.vn(x * 34 + seed, y * 1.8, z * 34) - 0.52) * 2.2) * c01(1 - Math.abs(ny) * 1.2) * 0.7;
    const lich = c01((ny - 0.3) * 2) * c01((H.vn(x * 7 + seed, y * 7, z * 7) - 0.58) * 4) * 0.5;
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(MARB[i] * m, RAIN[i], vein * 0.5), RAIN[i], rain), LICH[i], lich);
  };
  const BRZ = [0.86, 0.7, 0.42], PAT = [0.42, 0.62, 0.52];
  const bronze = (seed) => (x, y, z, nx, ny, nz, o) => { const H = HBo(), n = H.fbm(x * 20 + seed, y * 20, z * 20), p = c01((H.vn(x * 26, y * 26 + seed, z * 26) - 0.45) * 2.5) * 0.8; for (let i = 0; i < 3; i++) o[i] = lerp(BRZ[i] * (0.8 + 0.4 * n), PAT[i], p); };
  // a sculpted stone part: its outward edges and ridges worn bright, its hollows dark (as fieldbody_g.js's sculptE)
  function carve(fn, b0, b1, cell, col, amt) {
    const H = HBo(), g = H.sculpt(fn, b0, b1, cell, col, 4), ps = g.attributes.position, c = g.attributes.color.array, r = 0.014, q = HI.map((v) => Math.pow(v, 2.2));
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
      const m = (fn(x + r, y, z) + fn(x - r, y, z) + fn(x, y + r, z) + fn(x, y - r, z) + fn(x, y, z + r) + fn(x, y, z - r)) / 6 - fn(x, y, z), k = c01((m / r - 0.04) * (amt || 6));
      c[i * 3] = lerp(c[i * 3], q[0], k); c[i * 3 + 1] = lerp(c[i * 3 + 1], q[1], k); c[i * 3 + 2] = lerp(c[i * 3 + 2], q[2], k);
    }
    return g;
  }
  // a stone slab of a wing lying in the x-z plane at height y0: from (x0, z0) along the angle ang (0: back, -z; +: toward +x), len long,
  // w0 wide at its root narrowing to w1 at its tip, t thick; a low ridge along its middle
  function slab(S, x, y, z, x0, y0, z0, ang, len, w0, w1, t) {
    const px = x - x0, pz = z - z0, sa = Math.sin(ang), ca = Math.cos(ang);
    const al = px * sa - pz * ca, ac = px * ca + pz * sa, k = c01(al / len), hw = lerp(w0, w1, k) * 0.5;
    const qx = Math.abs(ac) - hw + 0.004, qy = Math.abs(y - y0) - t * 0.5 + 0.004, qz = Math.abs(al - len * 0.5) - len * 0.5 + 0.004;
    let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.004;
    d = S.smax(d, (al - len) + Math.abs(ac) * 0.6 - hw * 0.45, 0.012); // (its tip blunt-pointed)
    d = S.smin(d, Math.hypot(ac, y - y0 - t * 0.45) - 0.006 + (al < 0.02 || al > len * 0.92 ? 1 : 0), 0.006);
    return d;
  }
  // a crack drawn over a shape's surface: from p a wandering line, each step put back on the surface (fn) and leaving it at most a
  // little; returns the points
  function crackPath(fn, p0, dir0, n, stepL, seed) {
    const pts = [], p = p0.slice(), d = dir0.slice(), e = 0.004;
    const grad = (q) => { const gx = fn(q[0] + e, q[1], q[2]) - fn(q[0] - e, q[1], q[2]), gy = fn(q[0], q[1] + e, q[2]) - fn(q[0], q[1] - e, q[2]), gz = fn(q[0], q[1], q[2] + e) - fn(q[0], q[1], q[2] - e), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
    const proj = (q) => { for (let i = 0; i < 4; i++) { const v = fn(q[0], q[1], q[2]), g = grad(q); q[0] -= g[0] * v; q[1] -= g[1] * v; q[2] -= g[2] * v; } };
    proj(p);
    for (let i = 0; i <= n; i++) {
      const g = grad(p); pts.push(V(p[0] + g[0] * 0.003, p[1] + g[1] * 0.003, p[2] + g[2] * 0.003));
      const a = Math.sin(seed * 12.9898 + i * 4.1) * 43758.5453, wob = (a - Math.floor(a) - 0.5) * 1.3;
      // turn the way a little about the normal, keep it on the surface
      const cx = g[1] * d[2] - g[2] * d[1], cy = g[2] * d[0] - g[0] * d[2], cz = g[0] * d[1] - g[1] * d[0];
      d[0] += cx * wob; d[1] += cy * wob; d[2] += cz * wob;
      const dn = d[0] * g[0] + d[1] * g[1] + d[2] * g[2]; d[0] -= g[0] * dn; d[1] -= g[1] * dn; d[2] -= g[2] * dn;
      const l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      p[0] += d[0] * stepL; p[1] += d[1] * stepL; p[2] += d[2] * stepL; proj(p);
    }
    return pts;
  }
  // the cracks of one part as one shape: thin tubes along each path, tapering at its ends (merged)
  function crackGeo(fn, list, r) {
    const gs = [];
    for (const [p0, d0, n, st, seed, rr] of list) {
      const pts = crackPath(fn, p0, d0, n, st, seed); if (pts.length < 3) continue;
      const cu = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(cu, pts.length * 2, (rr || 1) * r, 4, false);
      const ps = g.attributes.position, L = pts.length * 2 + 1;
      for (let i = 0; i < ps.count; i++) { const ring = Math.floor(i / 5), k = Math.sin(Math.min(1, ring / (L - 1)) * PI); const c = cu.getPointAt(Math.min(1, ring / (L - 1))); ps.setXYZ(i, c.x + (ps.getX(i) - c.x) * (0.25 + 0.75 * k), c.y + (ps.getY(i) - c.y) * (0.25 + 0.75 * k), c.z + (ps.getZ(i) - c.z) * (0.25 + 0.75 * k)); }
      gs.push(g.toNonIndexed());
    }
    if (!gs.length) return null;
    const g = G.GFX && G.GFX.Geo ? G.GFX.Geo.merge(gs) : gs[0]; g.computeBoundingSphere(); return g;
  }

  // every shape of the figure (in the frame's spaces: the torso in the spine's, the skirts in the hips', a wing in its root's ...)
  const GEO = {};
  function shapes() {
    if (GEO.ok) return GEO;
    const H = HBo(), S = G.GFX.S, Gm = GEO, T = P.T;
    const trunk = H.trunkFn(P);
    // ---- the chiton over the breast: fine folds falling from the shoulders, gathered under the breast by a cord; the mantle's roll
    // thrown over the left shoulder, across the breast to the right hip and round the back up again
    const mantle = [[0.17, T - 0.005, 0.03], [0.11, T * 0.84, 0.115], [0.03, T * 0.6, 0.15], [-0.07, T * 0.38, 0.155], [-0.15, T * 0.14, 0.13], [-0.185, -0.01, 0.06], [-0.18, -0.03, -0.06], [-0.1, T * 0.18, -0.14], [0.02, T * 0.46, -0.15], [0.12, T * 0.75, -0.125], [0.175, T - 0.005, -0.03]];
    const mantleFn = (x, y, z) => {
      let d = 1e9;
      for (let k = -1; k <= 1; k++) { const off = k * 0.03; d = S.smin(d, S.chain(x, y + off * 0.6, z, mantle, 0.034 - Math.abs(k) * 0.006, 0.034 - Math.abs(k) * 0.006, 0.02), 0.02); }
      return d - 0.004 * Math.sin(y * 70 + x * 40);
    };
    const robe = (x, y, z) => {
      const a = Math.atan2(x, z), gd = c01(1 - Math.abs(y - T * 0.6) * 8);
      let d = trunk(x, y, z) - 0.022 - 0.006 * Math.sin(a * 11 + y * 6 + 1.3 * Math.sin(y * 7)) * (1 - gd) - 0.007 * gd;
      d = S.smin(d, S.sph(Math.abs(x), y, z, P.shX + 0.012, T - 0.045, -0.01, 0.068), 0.035);
      d = S.smin(d, S.tor(x, y, z, 0, T * 0.6, 0.008, 0, 1, 0.04, 0.142, 0.012), 0.008);
      d = S.smax(d, -S.ell(x, y, z, 0, T + 0.02, 0.06, 0.08, 0.075, 0.07), 0.02);
      return S.smin(d, mantleFn(x, y, z), 0.012);
    };
    Gm.robe = carve(robe, [-0.31, -0.16, -0.23], [0.31, T + 0.11, 0.23], 0.0105, marble(1), 6);
    // the same broken open (the third form): pieces gone off the breast and the back, the edges of the breaks sharp
    const holes = (x, y, z) => { const n = H.vn(x * 15 + 3, y * 15, z * 15); return (0.6 - n) * 0.08 + 0.004 * Math.sin(x * 160 + y * 90); };
    const robeB = (x, y, z) => S.smax(robe(x, y, z), -holes(x, y, z) * (y > 0.08 && y < T - 0.02 ? 1 : 0) - (y > 0.08 && y < T - 0.02 ? 0 : 1), 0.004);
    Gm.robeB = carve(robeB, [-0.31, -0.16, -0.23], [0.31, T + 0.11, 0.23], 0.0105, marble(2), 7);
    // the light body under it (the third form)
    Gm.inner = H.sculpt((x, y, z) => trunk(x, y, z) - 0.006, [-0.27, -0.1, -0.2], [0.27, T + 0.08, 0.2], 0.016, () => [1, 1, 1], 3);
    // ---- the hips and the seat under the skirts, a sash knotted over them
    const pelvis = H.pelvisFn(P);
    Gm.seat = carve((x, y, z) => { let d = pelvis(x, y, z) - 0.03 - 0.004 * Math.sin(Math.atan2(x, z) * 9); d = S.smin(d, S.tor(x, y, z, 0, 0.1, 0, 0, 1, 0.05, 0.2, 0.018) - 0.003 * Math.sin(Math.atan2(x, z) * 20), 0.012); d = S.smin(d, S.ell(x, y, z, 0.12, 0.1, 0.17, 0.035, 0.03, 0.02), 0.012); return d; }, [-0.27, -0.2, -0.24], [0.27, 0.17, 0.24], 0.012, marble(3), 6);
    // the skirts to the feet in four, deep straight folds; the hem a little lifted and uneven
    const sheetF = (at, nu, nv, t, wrap) => { const g = H.sheet(at, nu, nv, t, wrap), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); return g; };
    const skirt = (a0, a1, seed) => H.paint(sheetF((u, v, o) => {
      const a = lerp(a0, a1, u), r = lerp(0.2, 0.36, Math.pow(v, 0.75)) + 0.034 * Math.pow(Math.abs(Math.sin(a * 6 + seed * 0.3)), 2) * v + 0.01 * Math.sin(a * 15) * v;
      o[0] = Math.sin(a) * r * 1.06; o[1] = lerp(0.1, -P.hipY + 0.07 - 0.03 * Math.sin(a * 3 + seed) - 0.02 * Math.cos(a * 2), v); o[2] = Math.cos(a) * r * 0.92;
    }, 16, 14, 0.022), (x, y, z, nx, ny, nz, o) => { marble(seed + 3)(x, y, z, nx, ny, nz, o); const k = 0.72 + 0.28 * Math.abs(Math.sin(Math.atan2(x, z) * 6 + seed * 0.3)); o[0] *= k; o[1] *= k; o[2] *= k; }, 4);
    Gm.skFR = skirt(-0.02, -1.6, 1); Gm.skFL = skirt(1.62, 0.02, 2); Gm.skBR = skirt(-1.55, -3.14, 3); Gm.skBL = skirt(3.14, 1.53, 4);
    // ---- the arms: bare and smooth as a carver makes them; a short sleeve at the shoulder; the right shut on the spear, the left on the
    // scales' ring. The left forearm carries the mantle's end hanging from it
    const ua = H.upperArmFn(P), fa = H.forearmFn(P);
    Gm.upper = carve((x, y, z) => { let d = ua(x, y, z) - 0.006; d = S.smin(d, S.smax(S.cone(x, y, z, 0, 0.05, 0, 0, -0.14, 0.0, 0.08, 0.072), -S.cone(x, y, z, 0, 0.0, 0, 0, -0.17, 0, 0.06, 0.055), 0.006) - 0.004 * Math.sin(Math.atan2(x, z) * 7), 0.01); return d; }, [-0.11, -P.A1 - 0.06, -0.11], [0.11, 0.1, 0.11], 0.0095, marble(5), 6);
    Gm.fore = carve((x, y, z) => fa(x, y, z) - 0.005, [-0.08, -P.A2 - 0.05, -0.08], [0.08, 0.06, 0.08], 0.0085, marble(6), 7);
    Gm.handR = carve(H.handFn(P, H.HAND.grip, [0.9, 0.7]), [-0.07, -0.21, -0.07], [0.09, 0.03, 0.08], 0.0055, marble(7), 5);
    Gm.handL = H.flipX(carve(H.handFn(P, [[1.0, 1.3, 0.9], [1.1, 1.4, 0.9], [1.15, 1.4, 0.9], [1.2, 1.4, 0.9]], [0.8, 0.6]), [-0.07, -0.21, -0.07], [0.09, 0.03, 0.08], 0.0055, marble(8), 5));
    Gm.drape = H.paint(sheetF((u, v, o) => { const a = lerp(-1.2, 1.4, u); o[0] = Math.sin(a) * 0.05 + 0.01 * Math.sin(u * 20) * v; o[1] = lerp(-0.08, -0.42, v) - 0.04 * Math.sin(u * PI); o[2] = Math.cos(a) * 0.05 - 0.03 * v; }, 10, 8, 0.014), marble(9), 4);
    // ---- the legs under the skirts: shins and the feet in sandals
    const sh = H.shinFn(P), ft = H.footFn(P, true);
    Gm.shin = carve((x, y, z) => S.smax(sh(x, y, z) - 0.004, y + 0.1, 0.01), [-0.08, -P.L2 - 0.04, -0.08], [0.08, -0.06, 0.08], 0.011, marble(10), 6);
    Gm.foot = carve((x, y, z) => { let d = ft(x, y, z) - 0.002; d = S.smin(d, S.tor(x, y, z, 0, -0.03, 0, 0, 1, 0.2, 0.04, 0.006), 0.004); d = S.smin(d, S.box(x, y, z, 0, -P.ank + 0.006, 0.05, 0.05, 0.008, 0.13, 0.006), 0.006); d = S.smin(d, S.cap(x, y, z, -0.03, -P.ank + 0.02, 0.07, 0.03, -0.035, 0.0, 0.005), 0.004); d = S.smin(d, S.cap(x, y, z, 0.03, -P.ank + 0.02, 0.07, -0.03, -0.035, 0.0, 0.005), 0.004); return d; }, [-0.07, -P.ank - 0.02, -0.09], [0.07, 0.05, 0.22], 0.0075, marble(11), 5);
    // ---- the head: the face of the old carvers, calm, no pupils; the hair waved back to a knot. Its right half broken away to a hollow,
    // the edge of the break jagged
    const hd = H.headFn(P, { gaunt: 0, gape: 0 }), k = P.hd;
    const headSolid = (x, y, z) => {
      let d = hd(x, y, z);
      const a = Math.atan2(x, z), hair = S.smax(S.ell(x, y, z, 0, 0.212 * k, -0.03 * k, 0.088 * k, 0.096 * k, 0.106 * k) - 0.005 * Math.sin(a * 12 + y * 40), -(0.25 * k - y + (z - 0.02) * 1.6), 0.02);
      d = S.smin(d, hair, 0.012);
      d = S.smin(d, S.ell(x, y, z, 0, 0.17 * k, -0.13 * k, 0.052, 0.046, 0.046) - 0.004 * Math.sin(a * 10 + y * 60), 0.02);
      return d;
    };
    const jag = (y, z) => 0.002 + 0.012 * Math.sin(y * 85 + z * 30) + 0.009 * Math.sin(y * 190 - z * 70) + 0.016 * (H.vn(y * 30, z * 30, 7) - 0.5);
    const headFn = (x, y, z) => {
      let d = headSolid(x, y, z);
      const cut = Math.max(x + jag(y, z), -(z + 0.005 - (y - 0.15) * 0.25));
      d = S.smax(d, -cut, 0.003);
      d = S.smax(d, -(S.ell(x, y, z, 0, 0.19 * k, 0.0, 0.058 * k, 0.07 * k, 0.07 * k)), 0.006);
      return d;
    };
    Gm.head = carve(headFn, [-0.12, -0.06, -0.2], [0.12, 0.34, 0.16], 0.0068, marble(12), 4);
    // the diadem: a band of bronze with leaves standing up from it (round the head, broken off where the head is)
    Gm.diadem = H.sculpt((x, y, z) => {
      const a = Math.atan2(x, z), rr = Math.hypot(x / 1.0, (z + 0.025) / 1.12);
      let d = Math.hypot(rr - 0.094 * k, y - 0.245 * k) - 0.007;
      const leaf = Math.abs(((a / PI * 9) % 1 + 1) % 1 - 0.5);
      d = S.smin(d, Math.max(Math.hypot(rr - 0.096 * k, 0) - 0.005, Math.abs(y - 0.262 * k) - 0.02 + leaf * 0.045), 0.004);
      return S.smax(d, -(-(x + 0.02)), 0.004);
    }, [-0.13, 0.2, -0.16], [0.13, 0.31, 0.14], 0.0045, bronze(1), 8);
    // the light inside the head
    Gm.core = new THREE.IcosahedronGeometry(0.05, 2);
    Gm.halo = new THREE.PlaneGeometry(2.6, 2.6); // (a soft glow turned to the eye each frame)
    // ---- the wings: an arm of stone along +x (the root's), the slabs lying back from it, row over row; in two, the long slabs of the
    // hand from its wrist
    const wingIn = (x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0.02, WIN, 0.0, 0.03, 0.05, 0.03);
      d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.07), 0.03);
      for (let i = 0; i < 8; i++) d = S.smin(d, slab(S, x, y, z, 0.03 + i * 0.085, 0.022, 0.03, -0.03 * i, 0.16, 0.085, 0.04, 0.026), 0.006);
      for (let i = 0; i < 9; i++) d = S.smin(d, slab(S, x, y, z, 0.02 + i * 0.077, 0.006, -0.08, -0.02 * i, 0.24, 0.088, 0.04, 0.026), 0.005);
      for (let i = 0; i < 11; i++) d = S.smin(d, slab(S, x, y, z, 0.0 + i * 0.064, -0.012 - i * 0.002, -0.17, -0.025 * (i - 3), 0.46 + 0.03 * Math.sin(i * 1.7), 0.1, 0.09, 0.028), 0.004);
      return d;
    };
    Gm.wingIn = carve(wingIn, [-0.1, -0.06, -0.72], [WIN + 0.12, 0.07, 0.12], 0.0105, marble(13), 7);
    const wingOut = (x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0.03, 0.36, 0.0, 0.06, 0.032, 0.02);
      for (let i = 0; i < 5; i++) d = S.smin(d, slab(S, x, y, z, 0.02 + i * 0.075, 0.016, 0.03, 0.05 * i, 0.18, 0.08, 0.035, 0.024), 0.005);
      for (let i = 0; i < 13; i++) { const ang = 0.06 + i * 0.095, len = 0.58 + 0.04 * i - 0.0026 * i * i; d = S.smin(d, slab(S, x, y, z, 0.0 + i * 0.03, -0.004 - i * 0.0028, -0.03, ang, len, 0.11, 0.1, 0.024), 0.004); }
      return d;
    };
    Gm.wingOut = carve(wingOut, [-0.09, -0.06, -1.0], [1.3, 0.07, 0.12], 0.0105, marble(14), 7);
    // ---- the spear: a stone shaft bound with bronze, a long leaf of stone for its head, a butt spike (the grip at 0, the head toward +z)
    Gm.spear = carve((x, y, z) => {
      let d = S.cap(x, y, z, 0, 0, -0.62, 0, 0, 1.02, 0.036);
      // the head: a long leaf, thick down its middle rib, thin at its edges
      const leaf = Math.max(S.ell(x, y, z, 0, 0, 1.24, 0.072, 0.05, 0.26), Math.abs(y) - 0.006 - 0.016 * c01(1 - Math.abs(x) / 0.072));
      d = S.smin(d, leaf, 0.008);
      d = S.smin(d, S.cone(x, y, z, 0, 0, -0.62, 0, 0, -0.78, 0.022, 0.003), 0.006);
      return d;
    }, [-0.09, -0.05, -0.8], [0.09, 0.05, 1.48], 0.0068, marble(15), 6);
    Gm.spearBz = H.sculpt((x, y, z) => { let d = 1e9; for (const zz of [-0.52, -0.08, 0.08, 0.96]) d = Math.min(d, S.tor(x, y, z, 0, 0, zz, 0, 0, 1, 0.037, 0.0075)); d = Math.min(d, S.tor(x, y, z, 0, 0, -0.3, 0, 0, 1, 0.037, 0.006)); d = Math.min(d, S.cone(x, y, z, 0, 0, 0.97, 0, 0, 1.07, 0.044, 0.03)); return d; }, [-0.053, -0.053, -0.6], [0.053, 0.053, 1.1], 0.0045, bronze(2), 8);
    Gm.blade = new THREE.ConeGeometry(0.085, 0.56, 4, 1); Gm.blade.rotateX(PI / 2); Gm.blade.translate(0, 0, 1.2); Gm.blade.scale(1, 0.25, 1);
    // ---- the scales: a bronze beam on a ring, two pans on three chains each (the pans in their own joints, hung at the beam's ends)
    Gm.beam = H.sculpt((x, y, z) => { let d = S.cap(x, y, z, -0.2, 0, 0, 0.2, 0, 0, 0.009); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.02), 0.01); d = Math.min(d, S.tor(x, y, z, 0, 0.05, 0, 0, 0, 1, 0.026, 0.006)); d = Math.min(d, S.cap(x, y, z, 0, 0.02, 0, 0, 0.09, 0, 0.006)); for (const s of [-1, 1]) d = S.smin(d, S.sph(x, y, z, s * 0.2, 0, 0, 0.013), 0.008); return d; }, [-0.24, -0.04, -0.04], [0.24, 0.12, 0.04], 0.004, bronze(3), 8);
    Gm.pan = H.sculpt((x, y, z) => { const rr = Math.hypot(x, z); let d = S.smax(Math.hypot(rr * 0.9, (y + 0.2) * 2.2) - 0.08, y + 0.2 - 0.014, 0.004); d = S.smax(d, -(Math.hypot(rr * 0.9, (y + 0.2) * 2.2 - 0.012) - 0.072), 0.003); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; d = Math.min(d, S.cap(x, y, z, 0, 0, 0, Math.sin(a) * 0.07, -0.19, Math.cos(a) * 0.07, 0.003)); } return d; }, [-0.1, -0.25, -0.1], [0.1, 0.02, 0.1], 0.0045, bronze(4), 8);
    // ---- the cracks the light shows through (stage 1: the second form; 2: the third; 3: as it falls), on the robe, the head and the wings
    const crk = (fn, n, box, seed0, stepL, len) => { const L = []; for (let i = 0; i < n; i++) { const h = (j) => { const a = Math.sin((seed0 + i) * 78.233 + j * 37.719) * 43758.5453; return a - Math.floor(a); }; L.push([[lerp(box[0], box[3], h(1)), lerp(box[1], box[4], h(2)), lerp(box[2], box[5], h(3))], [h(4) - 0.5, -0.7 - h(5) * 0.3, h(6) - 0.5], len + Math.floor(h(7) * len * 0.6), stepL, seed0 + i, 0.8 + h(8) * 0.6]); } return L; };
    const rb = [-0.2, 0.05, -0.15, 0.2, T - 0.02, 0.18];
    Gm.crack1 = crackGeo(robe, crk(robe, 7, rb, 11, 0.014, 9), 0.0042);
    Gm.crack2 = crackGeo(robe, crk(robe, 9, rb, 31, 0.014, 12), 0.0045);
    Gm.crack3 = crackGeo(robe, crk(robe, 12, [-0.25, -0.1, -0.2, 0.25, T, 0.2], 61, 0.016, 14), 0.005);
    Gm.crackH = crackGeo(headSolid, crk(headSolid, 5, [0.0, 0.08, -0.06, 0.08, 0.27, 0.1], 91, 0.008, 9), 0.0026);
    Gm.crackW = crackGeo(wingIn, crk(wingIn, 6, [0.02, 0.0, -0.4, 0.65, 0.02, 0.0], 121, 0.016, 10), 0.0045);
    const skf = (x, y, z) => { const r = Math.hypot(x / 1.06, z / 0.92), v = c01((0.1 - y) / (P.hipY - 0.03)); return r - (lerp(0.2, 0.36, Math.pow(v, 0.75)) + 0.012) + (y > 0.1 ? 1 : 0); };
    Gm.crackS = crackGeo(skf, crk(skf, 8, [-0.3, -0.85, -0.25, 0.3, -0.1, 0.3], 151, 0.02, 12), 0.005);
    Gm.ok = true;
    return Gm;
  }

  // ---- the plinth: a round drum of white stone on two steps, its mouldings, a band of worn letters (the hall's own stone)
  function plinthGeo() {
    if (GEO.plinth) return GEO.plinth;
    const pts = [[PLINTH.r + 0.6, 0], [PLINTH.r + 0.6, 0.22], [PLINTH.r + 0.3, 0.25], [PLINTH.r + 0.3, 0.45], [PLINTH.r + 0.05, 0.5], [PLINTH.r - 0.05, 0.58], [PLINTH.r - 0.15, 0.62], [PLINTH.r - 0.15, PLINTH.h - 0.2], [PLINTH.r - 0.02, PLINTH.h - 0.16], [PLINTH.r + 0.06, PLINTH.h - 0.06], [PLINTH.r + 0.06, PLINTH.h], [0.001, PLINTH.h]];
    GEO.plinth = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 40);
    GEO.plinthTop = new THREE.CylinderGeometry(PLINTH.r * 0.98, PLINTH.r * 0.98, 0.06, 40, 1); GEO.plinthTop.translate(0, PLINTH.h + 0.03, 0);
    return GEO.plinth;
  }

  // ================================================================ one body
  function makeMats() {
    const H = HBo();
    // (no texture: the rock's maps lay a net of cracks over all of it, and marble is smooth; its veins and grime are in the vertex colours)
    const stone = H.coat(new THREE.MeshStandardMaterial({ roughness: 0.6 }), null, { roughness: 0.42 });
    const bz = H.coat(new THREE.MeshStandardMaterial({ roughness: 0.4 }), 'steel', { roughness: 0.42, metalness: 0.35 });
    const M = {
      stone, bz,
      bare: new THREE.MeshStandardMaterial({ color: 0xe0d8c8, emissive: new THREE.Color(0xffc870), emissiveIntensity: 0.35, roughness: 0.3, metalness: 0 }),
      chip: new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.75 }),
      heavy: new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.2, depthWrite: false }), // (the heavy half of the hall) // (the bits that fly off it: the fx's own shapes carry no colours of their own)
      core: new THREE.MeshBasicMaterial({ color: 0x100804 }), // (unlit: how bright it burns is set in readLooks)
      coreC: new THREE.Color(0xffe0a0),
      halo: new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null }), // (seen through the wings wrapped round it)
      crack: new THREE.MeshBasicMaterial({ color: 0x000000 }),
      crackC: new THREE.Color(0xffd890),
      blade: new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    };
    stone.emissive = new THREE.Color(0xffd890); stone.emissiveIntensity = 0;
    return M;
  }
  // the look of one variant on a body's materials
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M;
    M.stone.color.set(v.stone); M.bz.color.set(v.bronze); M.bare.emissive.setHex(v.bare); M.chip.color.set(v.stone).multiply(new THREE.Color(0xd0cac0)); M.heavy.color.setHex(v.glow);
    M.coreC.setHex(v.core); M.halo.color.setHex(v.glow); M.crackC.setHex(v.glow); M.blade.color.setHex(v.glow); M.stone.emissive.setHex(v.glow);
    J.v = v; J.k = k;
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow !== false; m.receiveShadow = shadow !== false; parent.add(m); return m; };
  // Front is +z. The figure in model units under J.fig (scaled SC); its feet at 0
  function buildBody(root) {
    const H = HBo(), Gm = shapes(), M = makeMats(), J = { M, root };
    J.lift = joint(root, 0, 0, 0);                   // (up off the floor: flight, the plinth)
    J.fig = joint(J.lift, 0, 0, 0); J.fig.scale.setScalar(SC);
    const K = H.skeleton(J.fig, P); Object.assign(J, K);
    const { hips, spine, head, arms, L } = K;
    J.robe = one(spine, Gm.robe, M.stone); J.robeB = one(spine, Gm.robeB, M.stone); J.robeB.visible = false;
    J.inner = one(spine, Gm.inner, M.bare, false); J.inner.visible = false;
    one(hips, Gm.seat, M.stone);
    J.sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { J.sk[k] = joint(hips, 0, 0, 0); one(J.sk[k], Gm['sk' + k], M.stone); }
    J.upperS = []; J.upperB = [];
    for (const A of arms) {
      const up = A.s < 0 ? Gm.upper : H.flipU(Gm.upper, 'fbs_up'), fo = A.s < 0 ? Gm.fore : H.flipU(Gm.fore, 'fbs_fo');
      J.upperS.push(one(A.sh, up, M.stone), one(A.el, fo, M.stone));
      const b1 = one(A.sh, up, M.bare, false), b2 = one(A.el, fo, M.bare, false); b1.scale.setScalar(0.97); b2.scale.setScalar(0.97); b1.visible = b2.visible = false; J.upperB.push(b1, b2);
      one(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.stone);
    }
    J.drape = joint(arms[1].el, 0.0, -0.12, 0.0); one(J.drape, Gm.drape, M.stone);
    for (const l of L) { one(l.kn, Gm.shin, M.stone); one(l.an, Gm.foot, M.stone); }
    one(head, Gm.head, M.stone); one(head, Gm.diadem, M.bz);
    J.core = one(head, Gm.core, M.core, false); J.core.position.set(-0.02, 0.19 * P.hd, 0.01);
    J.halo = one(head, Gm.halo, M.halo, false); J.halo.position.copy(J.core.position); J.halo.scale.setScalar(0.08);
    // the wings, from the back (each: its root and its hand)
    J.wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(spine, s * 0.07, P.T * 0.8, -0.14); sh.rotation.order = 'YZX';
      one(sh, s > 0 ? Gm.wingIn : H.flipU(Gm.wingIn, 'fbs_wi'), M.stone);
      const tip = joint(sh, s * WIN, 0, 0.02); tip.rotation.order = 'YZX';
      one(tip, s > 0 ? Gm.wingOut : H.flipU(Gm.wingOut, 'fbs_wo'), M.stone);
      const ck = Gm.crackW ? one(sh, s > 0 ? Gm.crackW : H.flipU(Gm.crackW, 'fbs_cw'), M.crack, false) : null; if (ck) ck.visible = false;
      J.wings.push({ s, sh, tip, ck });
    }
    // the spear and the scales: joints of the spine, set at the hands each frame (the hands reach for them)
    J.spear = joint(spine, 0, 0, 0); one(J.spear, Gm.spear, M.stone); one(J.spear, Gm.spearBz, M.bz);
    J.blade = one(J.spear, Gm.blade, M.blade, false); J.blade.scale.set(1.3, 1.3, 1.0);
    J.scales = joint(spine, 0, 0, 0); J.beam = joint(J.scales, 0, -0.09, 0); one(J.beam, Gm.beam, M.bz);
    J.pans = [-1, 1].map((s) => { const p = joint(J.beam, s * 0.2, 0, 0); one(p, Gm.pan, M.bz); return p; });
    // the cracks the light shows through
    J.cracks = [];
    for (const [g, par] of [[Gm.crack1, spine], [Gm.crackH, head], [Gm.crack2, spine], [Gm.crackS, hips], [Gm.crack3, spine]]) { if (!g) { J.cracks.push(null); continue; } const m = one(par, g, M.crack, false); m.visible = false; J.cracks.push(m); }
    // the signal joints (what the looks are, for the guests: readLooks)
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0); J.sig3 = joint(root, 0, 0, 0);
    J.height = 10;
    return J;
  }

  // ================================================================ the pose (joints from a few numbers; the same on the dormant copy)
  const _t = V(), _p = V(), _d = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _u = V(), _x = V(), _y = V(), _z = V(), _w = V();
  const UPV = V(0, 1, 0);
  // (rs: how far the shaft is let out through the hand, its head that much further off)
  // the base pose a: { crouch, lean, twist, roll, rs, rh:[x,y,z], rd:[x,y,z], rp:[x,y,z], lh, lp, tilt, wF, wU, wW, beat, headP, headY, gait:[zR,yR,pR,zL,yL,pL], lift, kneel }
  function pose(J, a, t) {
    const H = HBo(), { hips, spine, head, arms, L } = J;
    J.lift.position.y = a.lift || 0;
    hips.position.set(0, P.hipY - a.crouch, 0); hips.rotation.set(a.lean * 0.3, a.twist * 0.3, a.roll);
    spine.rotation.set(a.lean * 0.7, a.twist * 0.7, 0);
    head.rotation.set(a.headP, a.headY, 0);
    // the legs: on the floor each foot where the gait (or a stance) sets it; in the air they hang
    const air = (a.lift || 0) > 0.6;
    if (air) {
      for (let i = 0; i < 2; i++) { const Lg = L[i]; Lg.hip.rotation.set(0.15 + 0.1 * i, 0, 0); Lg.kn.rotation.set(0.35 + 0.1 * i, 0, 0); Lg.an.rotation.set(0.6, 0, 0); }
    } else {
      const g = a.gait;
      for (let i = 0; i < 2; i++) H.step(L[i], P, P.hipY - a.crouch, g[i * 3] + (a.kneel || 0) * (i ? -0.16 : 0.12), g[i * 3 + 1], g[i * 3 + 2], (i ? 1 : -1) * 0.03 + a.roll);
    }
    // the skirts follow the thighs
    const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x, blow = (a.blow || 0);
    J.sk.FL.rotation.set(Math.min(0, lt) * 0.5 - 0.02 + blow, 0, 0.02); J.sk.FR.rotation.set(Math.min(0, rt) * 0.5 - 0.02 + blow, 0, -0.02);
    J.sk.BL.rotation.set(Math.max(0, lt) * 0.5 + 0.04 + blow * 0.6, 0, 0.02); J.sk.BR.rotation.set(Math.max(0, rt) * 0.5 + 0.04 + blow * 0.6, 0, -0.02);
    J.fig.updateMatrixWorld(true);
    // the arms: the right to the spear's grip, the left to the scales' ring
    const R = arms[0], Lf = arms[1];
    H.reach(R, P, a.rh[0], a.rh[1], a.rh[2], _p.set(a.rp[0], a.rp[1], a.rp[2]), null, 0);
    H.reach(Lf, P, a.lh[0], a.lh[1], a.lh[2], _p.set(a.lp[0], a.lp[1], a.lp[2]), null, 0);
    J.fig.updateMatrixWorld(true);
    // the spear: its grip where the right hand shut, its head along rd
    gripAt(J, R, _t);
    _d.set(a.rd[0], a.rd[1], a.rd[2]).normalize(); J.spear.position.copy(_t).addScaledVector(_d, a.rs || 0); _q.setFromUnitVectors(_z.set(0, 0, 1), _d); J.spear.quaternion.copy(_q);
    // the scales: hung from the left hand, upright in the world whatever the body does; the beam tilted
    gripAt(J, Lf, _t); J.scales.position.copy(_t);
    spine.getWorldQuaternion(_q).invert(); J.root.getWorldQuaternion(QR); J.scales.quaternion.copy(_q.multiply(QR));
    J.beam.rotation.z = a.tilt || 0;
    for (const pn of J.pans) pn.rotation.z = -(a.tilt || 0) + Math.sin(t * 1.3 + pn.position.x * 9) * 0.04;
    // the wings
    for (const wg of J.wings) {
      const s = wg.s, f = a.wF, u = a.wU, w = a.wW, b = a.beat || 0;
      const fl = Math.sin(t * 5.5) * b;
      // folded (f) / raised (u) / beating (b), then drawn round to the front (w: the arm forward, the slabs hanging down, the hand
      // across the breast - a shell of stone round it; angles found by trying them)
      const sx = lerp(-0.85, -1.25, f) + 0.35 * u + fl * 0.15, sz = lerp(0.32, 0.38, f) + 0.55 * u + fl * 0.55;
      const sy = lerp(0.12, 1.3, f) - 0.25 * u + Math.sin(t * 0.7 + s) * 0.03 * (1 - f), ty = lerp(0.1, 0.45, f) + 0.15 * u + Math.max(0, Math.cos(t * 5.5)) * 0.3 * b, tz = fl * 0.35;
      wg.sh.rotation.set(lerp(sx, -1.55, w), s * lerp(sy, -1.1, w), s * lerp(sz, 0.2, w));
      wg.tip.rotation.set(0, s * lerp(ty, 0.2, w), s * lerp(tz, -1.1, w));
    }
    J.drape.rotation.set(0.1 + a.lean * 0.3, 0, 0);
  }
  const QR = new THREE.Quaternion();
  // where a hand's grip is, in the spine's space
  function gripAt(J, A, out) { A.hand.updateWorldMatrix(true, false); out.set(0, -P.gripY, 0).applyMatrix4(A.hand.matrixWorld); J.spine.updateWorldMatrix(true, false); return J.spine.worldToLocal(out); }
  const GAIT0 = [0.03, 0, 0, -0.03, 0, 0];
  // praying on the plinth: the hands together before the breast, the spear leaned into the crook of the right arm, the wings folded
  // up behind, the head bowed
  const PRAY = { crouch: 0.02, lean: 0.05, twist: 0, roll: 0, rh: [-0.03, 0.4, 0.17], rd: [0.08, 1, -0.12], rp: [-0.9, -0.5, -0.4], lh: [0.03, 0.42, 0.17], lp: [0.9, -0.5, -0.4], tilt: 0, wF: 1, wU: 0.15, wW: 0, beat: 0, headP: 0.42, headY: 0, gait: GAIT0, lift: 0, blow: 0 };
  const IDLE = { crouch: 0.03, lean: 0.03, twist: 0, roll: 0, rh: [-0.27, 0.2, 0.2], rd: [0.02, 1, 0.06], rp: [-0.8, -0.6, -0.3], lh: [0.28, 0.16, 0.24], lp: [0.8, -0.6, -0.3], tilt: 0, wF: 0.45, wU: 0, wW: 0, beat: 0, headP: 0.12, headY: 0, gait: GAIT0, lift: 0, blow: 0 };
  const KEYS = ['crouch', 'lean', 'twist', 'roll', 'tilt', 'wF', 'wU', 'wW', 'beat', 'headP', 'headY', 'lift', 'blow', 'kneel', 'rs'];
  const VKEYS = ['rh', 'rd', 'rp', 'lh', 'lp'];
  const copyPose = (src) => { const o = {}; for (const k of KEYS) o[k] = src[k] || 0; for (const k of VKEYS) o[k] = src[k].slice(); o.gait = (src.gait || GAIT0).slice(); return o; };
  const setPose = (dst, src) => { for (const k of KEYS) dst[k] = src[k] || 0; for (const k of VKEYS) { dst[k][0] = src[k][0]; dst[k][1] = src[k][1]; dst[k][2] = src[k][2]; } return dst; };

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID] || !HBo()) return;
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), YV = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const ease = (x) => { x = U.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    function segDist(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = U.clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1); return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)); }
    const lerp3 = (o, a, b, k) => { o[0] = a[0] + (b[0] - a[0]) * k; o[1] = a[1] + (b[1] - a[1]) * k; o[2] = a[2] + (b[2] - a[2]) * k; return o; };

    class StatueBoss extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0xd8d2c6;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root));
        J.anim = (b, dt) => b.animate(dt);
        this.variant = 0; applyVariant(J, 0);
        const w = world;
        // where it wakes: on its plinth if the hall has one (the north end), else a little north of the middle; the dormant copies go
        this.plinths = w.fbSanctumPlinths || null;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z + (this.plinths ? PLINTH.z : -8)); this.yaw = 0;
        if (w.fbSanctumProps) { for (const pr of w.fbSanctumProps) if (pr.parent) pr.parent.remove(pr); w.fbSanctumProps = null; }
        // what a shot hits: the light in the broken face, the breast, the hips and the skirts, the roots of the wings, the wings, the arms
        const H = [
          { n: J.spine, r: 2.0, part: 'body', o: V(0, 0.36, 0.0) },
          { n: J.head, r: 0.85, part: 'core', o: V(-0.025, 0.18, 0.03) },
          { n: J.spine, r: 1.75, part: 'body', o: V(0, 0.08, 0.02) },
          { n: J.hips, r: 1.9, part: 'body', o: V(0, -0.38, 0) },
          { n: J.hips, r: 2.1, part: 'body', o: V(0, -0.72, 0) },
        ];
        for (const wg of J.wings) { H.push({ n: J.spine, r: 0.85, part: 'wroot', o: V(wg.s * 0.1, P.T * 0.8, -0.2) }); H.push({ n: wg.sh, r: 1.3, part: 'wing', o: V(wg.s * 0.4, 0, -0.22) }); H.push({ n: wg.tip, r: 1.3, part: 'wing', o: V(wg.s * 0.35, 0, -0.4) }); }
        for (const A of J.arms) H.push({ n: A.el, r: 0.75, part: 'body', o: V(0, -0.1, 0) });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 10 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        // state
        this.state = 'intro'; this.introT = 0; this.cd = 2.2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.owned = []; this.lancesL = []; this.heavy = null; this.lastK = null; this.lastAt = {};
        this.mv = 0; this.walk = 0; this.home = null; this.decorMask = 0;
        this.T = copyPose(this.plinths ? PRAY : IDLE); this.A = copyPose(this.T);
        if (this.plinths) { this.T.lift = this.A.lift = PLINTH.h; }
        this.look = { core: 0, charge: 0, stone: 1, wake: 0, blade: 0, crack: 0 };
        this.gFoot = [0, 0];
        // (a model only - the codex, an echo - stands awake: it has no hall to wake in)
        if (typeof world.query !== 'function') { this.state = 'fight'; this.T = copyPose(IDLE); this.A = copyPose(IDLE); Object.assign(this.look, { core: 1, stone: 0, wake: 1 }); }
        this.animate(0);
        this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      own(o) { G.scene.add(o); this.owned.push(o); return o; }
      phaseText() {
        if (this.state === 'stun') return '💫 光が乱れた — 総攻撃！';
        if (this.state === 'statue') return '🗿 像に戻った — 動き出した像を倒せ';
        if (this.act && this.act.k === 'radiance' && this.act.t < this.act.wind) return '✨ 光を溜めている — 顔の光を撃て（被ダメージ+140%）';
        return this.phase >= 3 ? '石が剥がれた（被ダメージ+15%）　|　顔の光と翼の付け根が弱点' : '顔の光と翼の付け根が弱点';
      }
      dmgMulOf(info) {
        const p = info && info.part, N = NUM.mul;
        if (this.state === 'statue') return p === 'core' ? 1 : N.stone;
        let m = p === 'core' ? (this.act && this.act.k === 'radiance' && this.act.t < this.act.wind ? N.coreCharge : N.core) : p === 'wroot' ? N.wroot : p === 'wing' ? N.wing : 1;
        if (this.phase >= 3 && p !== 'wing') m *= N.bare;
        if (this.state === 'stun') m *= N.stun;
        return m;
      }
      extraDispose() {
        this.dropHeavy();
        for (const o of this.owned) if (o.parent) o.parent.remove(o);
        this.owned = []; this.lancesL = [];
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.findHome(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        if (this.state === 'fight' || this.state === 'stun') {
          if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2);
          else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3);
        }
        this.minions = this.minions.filter((e) => e.alive);
        if (this.graceT > 0) this.graceT -= dt;
        this.mv = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.state = 'fight'; this.T.lift = 0; this.A.lift = Math.min(this.A.lift, 0.5); Object.assign(this.look, { core: 1, wake: 1, stone: 0 }); }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.state === 'statue') this.updStatue(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose();
          const dh = this.playerDistH();
          this.face(P.pos, dt, NUM.turn * this.speedK);
          if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK, dt);
          else if (dh < 5) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.55, dt);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        // a heavy hit rocks it (a burst of damage over a short time)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        if (lost > this.maxHp * 0.01 && this.state === 'fight') { this.A.lean -= Math.min(0.06, lost / this.maxHp * 2); this.A.twist += (Math.random() - 0.5) * 0.06; }
        this.updLances(dt); this.updHeavy(dt);
        this.animate(dt);
        this.updateHits();
        this.bar();
      }
      findHome() {
        const L = this.plinths; this.home = null; if (!L || !L.length) return;
        let best = null, bd = 1e9; for (const p of L) { const d = hd(p, this.pos); if (d < bd) { bd = d; best = p; } }
        if (best && bd < 6) { this.home = best; if (this.state === 'intro') { this.pos.x = best.x; this.pos.z = best.z; } }
        else if (best) this.home = best;
      }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z;
        this.groundMove(dx, dz, sp, dt, NUM.radius);
        const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
        this.mv = Math.max(this.mv, moved / Math.max(dt, 1e-4) / NUM.speed);
        this.walk += moved / (SC * 0.36 * 2) * Math.PI * 2;
      }
      idlePose() {
        const T = this.T, br = Math.sin(this.t * 0.9);
        setPose(T, IDLE);
        T.crouch = 0.03 + br * 0.006; T.lean = 0.03 + this.mv * 0.06; T.twist = Math.sin(this.t * 0.35) * 0.04; T.wF = this.phase >= 3 ? 0.2 : 0.45; T.wU = br * 0.04;
        const lk = this.look; lk.core = 1; lk.stone = 0; lk.charge = Math.max(0, lk.charge - (this._dt || 0.016) * 1.5); lk.blade = this.phase >= 2 ? 0.5 : 0;
        // (a while without moving or striking: the light sinks back and it is stone again, until it moves)
        this._still = this.mv > 0.05 ? 0 : (this._still || 0) + (this._dt || 0.016);
        if (this._still > 2.5) lk.stone = Math.min(0.5, (this._still - 2.5) * 0.4), lk.core = 1 - lk.stone;
      }
      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(), onP = !!this.home;
        setPose(T, PRAY); if (onP) T.lift = PLINTH.h;
        // the light comes on in the broken face, the stone of the plinth splits under it, it straightens, spreads its wings, steps down
        lk.wake = U.clamp(k / 1.6, 0, 1); lk.core = k < 0.5 ? 0 : k < 1.0 ? (Math.random() < 0.5 ? 1 : 0.1) : 1; lk.stone = 1 - U.clamp((k - 1.0) / 2.0, 0, 1);
        if (!this._s1 && k > 0.5) { this._s1 = 1; sfx('chant', 0.2, this.pos.clone().setY(9)); sfx('magic', this.pos.clone().setY(9), 'holy'); }
        if (!this._s2 && k > 1.2) {
          this._s2 = 1; sfx('stoneGrind', this.pos.clone().setY(1), 1.6); sfx('rumble', 1.4, 1.0); P.addShake(0.35);
          if (onP) { const c = V(this.home.x, PLINTH.h, this.home.z); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; FX().dust(V(c.x + Math.cos(a) * PLINTH.r, PLINTH.h * 0.6, c.z + Math.sin(a) * PLINTH.r), YV, 0xc8c0b0, 6); } FX().debris(c.clone(), this.J.M.chip, 14, 0.25, 7); }
        }
        if (k > 1.6) {
          const e = ease((k - 1.6) / 1.6);
          T.headP = lerp(PRAY.headP, 0.05, e); T.wF = lerp(1, 0.1, e); T.wU = lerp(0.15, 0.85, e); T.lean = lerp(0.05, -0.1, e);
          lerp3(T.rh, PRAY.rh, IDLE.rh, e); lerp3(T.rd, PRAY.rd, IDLE.rd, e); lerp3(T.lh, PRAY.lh, [0.32, 0.36, 0.3], e);
        }
        if (!this._s3 && k > 2.6) { this._s3 = 1; sfx('whoosh', 1.2, 1.0, true); FX().dust(this.pos.clone(), YV, 0xc8c0b0, 18); }
        if (onP && k > 3.4) {
          // down off the plinth, toward the hall's middle
          if (!this._st) { this._st = this.pos.clone(); this._sd = T1.set(this.world.arenaCenter.x - this.pos.x, 0, this.world.arenaCenter.z - this.pos.z).normalize().clone(); }
          const e = ease((k - 3.4) / 1.1); this.pos.copy(this._st).addScaledVector(this._sd, 7.5 * e); T.lift = PLINTH.h * (1 - e) + Math.sin(e * Math.PI) * 1.4; T.beat = (1 - e) * 0.7; T.wU = 0.7;
          this.yaw = Math.atan2(this._sd.x, this._sd.z);
        }
        if (!this._s4 && k > (onP ? 4.5 : 3.0)) {
          this._s4 = 1; T.lift = 0; this.A.lift = 0; P.addShake(0.6); sfx('impact', this.pos.clone(), 'stone'); sfx('stone', 'land', this.pos.clone()); FX().dust(this.pos.clone(), YV, 0xc8c0b0, 26);
          sfx('monster', this.pos.clone().setY(9), 'rumble', 0.6, 1.2);
          G.ui.banner && G.ui.banner(this.def.name, '— 神殿の像が台座を降りた —', true);
        }
        if (k > (onP ? 5.2 : 3.6)) { this.state = 'fight'; this.cd = 1.0; lk.stone = 0; this.T.lift = 0; }
      }
      beginShift(n) {
        this.phase = n; this.state = 'shift'; this.shiftT = 0; this.endAct(true);
        this.speedK = n >= 3 ? 1.25 : 1.08;
        sfx('monster', this.pos.clone().setY(9), 'rumble', 0.55, 1.3); Pl().addShake(0.5);
        if (n === 2) G.ui.toast('⚠ 顔の割れ目が広がった — 光が漏れ出す', 'warn');
        else G.ui.toast('💥 石が剥がれた — 光の体がむき出しだ', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, lk = this.look, J = this.J;
        setPose(T, IDLE); T.crouch = 0.08; T.lean = -0.22 + Math.sin(k * 9) * 0.02; T.headP = -0.35; T.wF = 0; T.wU = 1; T.beat = 0.3;
        lerp3(T.rh, IDLE.rh, [-0.38, 0.45, 0.1], 1); lerp3(T.lh, IDLE.lh, [0.4, 0.45, 0.1], 1);
        lk.core = 1.6 + Math.random() * 0.4; lk.charge = Math.min(1, k * 0.8);
        if (Math.random() < dt * 8) FX().sparks(this.partW(J.spine, U.rand(-0.15, 0.15), U.rand(0.1, 0.5), 0.15), null, 4, J.v.glow, 6);
        if (this.phase === 2 && !this._p2 && k > 0.9) {
          this._p2 = 1; this.look.crack = 2; this.setCracks(2);
          FX().flash(this.partW(J.head, 0, 0.2, 0.05), J.v.glow, 80, 0.3, 30); sfx('breakObj', this.partW(J.head, 0, 0.2, 0), 'stone'); FX().debris(this.partW(J.head, -0.05, 0.2, 0.08), J.M.chip, 8, 0.2, 6);
        }
        if (this.phase === 3 && !this._p3 && k > 1.2) {
          this._p3 = 1; this.look.crack = 4; this.setCracks(4);
          J.robe.visible = false; J.robeB.visible = true; J.inner.visible = true; for (const m of J.upperS) m.visible = false; for (const m of J.upperB) m.visible = true;
          const c = this.partW(J.spine, 0, 0.3, 0.1); FX().explosion(c, 3, J.v.glow, { decal: false }); FX().debris(c, J.M.chip, 24, 0.5, 12); for (const A of J.arms) FX().debris(this.partW(A.sh, 0, -0.15, 0), J.M.chip, 8, 0.35, 8);
          sfx('breakObj', c, 'stone'); sfx('explosion', c, 1.2); Pl().addShake(0.9); FX().flash(c, J.v.glow, 140, 0.35, 40);
        }
        if (k > 2.6) { this.state = 'fight'; this.cd = 0.6; lk.charge = 0; this.recover(0.6); }
      }
      // which cracks show: 0 none, 2 the face and the breast, 4 the skirts and more of the breast too, 5 all (its fall)
      setCracks(n) { const C = this.J.cracks; if (C[0]) C[0].visible = n >= 2; if (C[1]) C[1].visible = n >= 2; if (C[2]) C[2].visible = n >= 4; if (C[3]) C[3].visible = n >= 4; if (C[4]) C[4].visible = n >= 5; for (const wg of this.J.wings) if (wg.ck) wg.ck.visible = n >= 2; }
      stun(t) {
        if (this.dead) return; this.endAct(true);
        this.state = 'stun'; this.stunT = t || NUM.stun;
        FX().flash(this.partW(this.J.head, 0, 0.2, 0), this.J.v.glow, 100, 0.3, 30); sfx('shieldBreak', this.partW(this.J.head, 0, 0.2, 0)); sfx('monster', this.pos.clone().setY(9), 'rumble', 0.7, 1.0);
        G.ui.toast(`💫 ${this.def.name}の光が乱れた！ 好機だ`, 'good');
      }
      updStun(dt) {
        const T = this.T, lk = this.look;
        this.stunT -= dt;
        setPose(T, IDLE); T.crouch = 0.24; T.lean = 0.42; T.twist = 0.1; T.roll = 0.06; T.headP = 0.5; T.wF = 0.1; T.wU = -0.4; T.kneel = 1;
        lerp3(T.rh, IDLE.rh, [-0.3, -0.05, 0.35], 1); T.rd[0] = 0.2; T.rd[1] = -0.2; T.rd[2] = 1; lerp3(T.lh, IDLE.lh, [0.3, 0.0, 0.3], 1);
        lk.core = Math.random() < 0.4 ? 0.2 : 1.3; lk.charge = 0;
        if (Math.random() < dt * 5) FX().sparks(this.partW(this.J.head, -0.03, 0.2, 0.05), null, 4, this.J.v.glow, 5);
        if (this.stunT <= 0) { this.state = 'fight'; this.recover(1.0); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this);
        const list = ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (a.min ?? 0) <= dh && dh <= (a.max ?? 99) && (free || a.plain)
          && !(a.k === 'statue' && (this.minions.length > 0 || this.t - (this.lastAt.statue || -99) < 32))
          && !(a.k === 'radiance' && this.t - (this.lastAt.radiance || -99) < 14) && !(a.diff && a.diff > rank));
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick);
      }
      startAct(spec) {
        this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t;
        if (this.phase >= 3 && (spec.k === 'swipe' || spec.k === 'thrust')) this.act.combo = spec.k === 'thrust' ? 3 : 2;
      }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null;
        // (cut short: its warnings, those on the plinths' tops too, and a lance of light on its way down)
        if (a && quiet) { BS.callOff(this); for (const p of a.pts || []) if (p.m) { this.lancesL.push({ m: p.m, t: 0.4 }); p.m = null; } }
        if (a && a.ray) { a.ray = null; }
        this.T.lift = 0; this.look.charge = 0;
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = this.atkRate();
        G.fx.teleK = rate;
        let done = false;
        try {
          a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true;
          if (this.plinths) { this.onPlinths(a.tc); for (const t of a.tele || []) this.onPlinths(t); for (const p of a.pts || []) this.onPlinths(p.tc); if (this.heavy) this.onPlinths(this.heavy.tl); }
        } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      // a warning laid on the hall's floor lies on the tops of the plinths it takes in too: the same one again up there, cut to the round
      onPlinths(o) {
        if (!o || !o.active || !o.m) return;
        if (o._pg !== o.gen) { o._pg = o.gen; o.ups = []; }
        const m = o.m, u = m.material.uniforms, lane = u.uLane.value > 0.5, left = (o.ml - o.t) * (G.fx.teleK || 1), sa = Math.sin(m.rotation.y), ca = Math.cos(m.rotation.y);
        for (let i = 0; i < this.plinths.length; i++) {
          const p = this.plinths[i], had = o.ups[i];
          if (had) { if (had[0].active && had[0].gen === had[1]) { const n = had[0].m; n.position.x = m.position.x; n.position.z = m.position.z; n.rotation.y = m.rotation.y; } continue; }   // (it goes where the one below goes)
          const dx = p.x - m.position.x, dz = p.z - m.position.z, clip = [p.x, p.z, TOPR];
          if (lane ? Math.abs(dx * ca - dz * sa) > u.uHW.value + TOPR || Math.abs(dx * sa + dz * ca) > u.uHL.value + TOPR : Math.hypot(dx, dz) > o.r + TOPR) continue;
          if (!G.fx.teleAll().some((z) => !z.active && (z.m.material.uniforms.uLane.value > 0.5) === lane)) return;   // (none to spare: those on the floor come first)
          const c = V(m.position.x, TOP, m.position.z), L = u.uHL.value, q = lane ? G.fx.teleLine(c.clone().add(V(-sa * L, 0, -ca * L)), c.clone().add(V(sa * L, 0, ca * L)), u.uHW.value * 2, left, o.col, clip) : G.fx.telegraph(c, o.r, left, o.col, u.uFan.value < 3.15 ? [m.rotation.y, u.uFan.value] : undefined, clip);
          if (q) { o.ups[i] = [q, q.gen]; if (o.free) BS.loose(q); }
        }
      }
      offPlinths(o) { if (!o || !o.ups || o._pg !== o.gen) return; for (const e of o.ups) if (e && e[0].active && e[0].gen === e[1]) G.fx.endTelegraph(e[0]); o.ups = null; }
      // a shock running out along the floor from c to r in T seconds: over the plinths it meets it runs along their tops
      shock(c, r, T, o) {
        const q = Object.assign({ style: 'shock', dome: false, lin: true, hw: 1.0 }, o);
        VX().nova(c.clone(), r, T, q);
        for (const p of this.plinths || []) if (hd(p, c) < r + TOPR) VX().nova(V(c.x, TOP, c.z), r, T, Object.assign({}, q, { clip: [p.x, p.z, TOPR] }));
      }
      // how far your feet are over the floor a shock runs along, be it the hall's or a plinth's top
      feet() { const y = BS.standY(); return Pl().pos.y - (y > 0 && y <= SHOCK_UP && !(this.aside && Math.abs(y - this.aside.y) > 0.1) ? y : 0); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      spearTip(o) { this.J.spear.updateWorldMatrix(true, false); return (o || V()).set(0, 0, 1.3).applyMatrix4(this.J.spear.matrixWorld); }
      faceOff(target, dt, rate, off) { const want = Math.atan2(target.x - this.pos.x, target.z - this.pos.z) + off; this.yaw += U.wrapAngle(want - this.yaw) * Math.min(1, dt * rate); }
      arenaClamp(p, m) { const w = this.world; m = m ?? 4; p.x = U.clamp(p.x, m, w.W - m); p.z = U.clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere)
      floorUnder(x, z, r) {
        const w = this.world; if (!w.tiles || !w.floorBelow) return true;
        for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false;
        return true;
      }
      // a target in the spine's space, from a world point (for a hand to reach toward it)
      toSpine(p, out) { this.J.spine.updateWorldMatrix(true, false); return this.J.spine.worldToLocal(out.copy(p)); }
      aimDir(p, out) { const l = this.toSpine(p, T3).clone(); const g = this.J.spear.position; out[0] = l.x - g.x; out[1] = l.y - g.y; out[2] = l.z - g.z; const n = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= n; out[1] /= n; out[2] /= n; return out; }
      // the fan of a wind or light from the chest: is p within it and in its sight (the pillars give cover)
      inSight(p) { const c = this.partW(this.J.spine, 0, 0.35, 0.15); return G.world.los(c, p); }

      // ================================================================ the attacks
      // the spear's head brought to psi (from where it faces), at the knee over a floor at height y: the shaft let out through the hand,
      // lifted clear of a plinth it comes over
      sweepTo(psi, y) {
        const tp = this.spearTip(), R = U.clamp(Math.hypot(tp.x - this.pos.x, tp.z - this.pos.z), 6.5, 10); // (as far out as its point is)
        const g = this.J.spear.getWorldPosition(T3), an = this.yaw + psi, q = T2.set(this.pos.x + Math.sin(an) * R, y + 0.4, this.pos.z + Math.cos(an) * R);
        if (this.plinths) for (const k of [0.55, 0.7, 0.85, 1]) { const x = lerp(g.x, q.x, k), z = lerp(g.z, q.z, k), lo = TOP + 0.3 - lerp(g.y, q.y, k); if (lo > 0 && this.plinths.some((p) => Math.hypot(p.x - x, p.z - z) < PLINTH.r + 0.1)) q.y += lo / k; }
        this.aimDir(q, this.T.rd);
      }
      // swipe: the spear drawn back across the right side, then swung round low before it (jump it, or be out of its reach): low over the
      // floor, or over the top of the plinth you are on
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        setPose(T, IDLE); T.wF = 0.3;
        const dir = a.n > 1 ? -1 : 1;
        if (a.t < W) {
          this.face(P.pos, rdt, 2.2);
          const e = ease(a.t / W);
          // (at the height of what you stand on, as it is 0.3 s before it comes)
          if (a.fy === undefined || a.t < W - 0.3 * this.atkRate()) { const y = BS.standY(); a.fy = y > 0 && y <= SWING_UP ? y : 0; }
          T.twist = -0.55 * e * dir; T.crouch = 0.06 + 0.15 * e; T.lean = 0.08 * e; T.rs = 0.45 * e; T.roll = 0.04 * e * dir;
          lerp3(T.rh, IDLE.rh, dir > 0 ? [-0.42, 0.22, -0.12] : [0.25, 0.25, 0.2], e); T.rd[0] = -0.9 * dir; T.rd[1] = -0.12; T.rd[2] = -0.35; lerp3(T.lh, IDLE.lh, [0.34, 0.2, 0.12], e);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, (W - a.t), COL.phys, [this.yaw, 2.05]); sfx('attackWind', this.pos.clone().setY(5), true); sfx('stoneGrind', this.pos.clone().setY(4), 0.5); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw); // (the sector the spear goes through, turning with it)
          return false;
        }
        const s = (a.t - W) / 0.5;
        if (s <= 1) {
          const e = ease(s), an = (-1.3 + 2.6 * e) * dir;
          T.twist = (-0.55 + 1.15 * e) * dir; T.crouch = 0.21; T.lean = 0.16; T.roll = -0.04 * dir; T.rs = 0.5;
          T.rh[0] = -0.2 + Math.sin(an) * 0.32; T.rh[1] = 0.08; T.rh[2] = 0.12 + Math.cos(an) * 0.3;
          { const e2 = ease(s + 0.12 * this.atkRate()); this.sweepTo((-1.85 + 3.75 * e2) * dir, a.fy); }   // (the arm follows a little late: sent on ahead by that)
          if (!a.sw) { a.sw = 1; sfx('whoosh', 0.9, 1.2); VX().slash(this.pos.clone().setY(a.fy + 0.5), this.fwd(T1).clone(), a.r, 4.2, this.J.v.glow, { tilt: 0.05, cw: dir < 0, dur: 0.45 }); }
          // the head of the spear is what hits: as it passes you, within its reach and low enough (it passes at the knee over what you
          // stood on: jumped, or down off the plinth, it goes under or over you)
          const psi = an + T.twist, pv = a.psi ?? -1.85 * dir;
          a.psi = psi;
          this.each(a, a.n || 1, { hitP: false }, () => {
            const d = this.playerDistH(), pa = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw);
            if (a.hitP || !(d < a.r && d > 2 && P.pos.y < a.fy + 0.7 && P.pos.y > a.fy - 0.9)) return;
            const tg = T1.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize();
            if (pa > Math.min(pv, psi) - 0.1 && pa < Math.max(pv, psi) + 0.1) { a.hitP = true; this.hit(a.dmg, 'melee', this.spearTip(), null); const side = T2.set(tg.z, 0, -tg.x).multiplyScalar(-dir); P.vel.addScaledVector(side, 8).addScaledVector(tg, 6); P.vel.y = Math.max(P.vel.y, 3.5); sfx('impact', P.pos.clone(), 'stone'); }
          });
          if (Math.random() < 0.6) FX().dust(this.spearTip().setY(a.fy + 0.1), YV, 0xb8b0a0, 2);
          return false;
        }
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.45; a.tc = null; a.hitP = false; a.sw = 0; a.psi = undefined; return false; }
        return a.t > W + 0.5 + a.rec;
      }
      // thrust: the spear drawn back to the shoulder and aimed down a lane, then a lunge along it (step out of the lane)
      a_thrust(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.75;   // (LK: how long the lane lies there before the spear goes down it)
        setPose(T, IDLE); T.wF = 0.35;
        if (a.t < W) {
          if (!a.tl) { a.aim = P.pos.clone(); }
          if (!a.tl && a.t < W - LK) a.aim.lerp(P.pos, Math.min(1, rdt * 6));
          this.face(a.aim, rdt, 3.2);
          const e = ease(a.t / W);
          const q = a.tl ? ease((a.t - W + LK) / LK) : 0;
          T.crouch = 0.05 + 0.08 * e + 0.06 * q; T.lean = -0.12 * e - 0.05 * q; T.twist = -0.35 * e - 0.15 * q; T.headP = 0.05;
          lerp3(T.rh, IDLE.rh, [-0.24, 0.42, -0.2], e); this.aimDir(T2.copy(a.aim).setY(2.5), T.rd); T.rp[0] = -0.9; T.rp[1] = 0.2; T.rp[2] = -0.6;
          lerp3(T.lh, IDLE.lh, [0.3, 0.38, 0.32], e);
          if (!a.tl && a.t >= W - LK) {
            const o = this.pos.clone().setY(0.05), dd = T1.copy(a.aim).sub(o).setY(0).normalize();
            a.dir = dd.clone(); a.a0 = o; a.a1 = o.clone().addScaledVector(dd, a.len);
            a.tl = G.fx.teleLine(o, a.a1, a.wid, (W - a.t) + 0.15, COL.phys); a.tele = [a.tl]; sfx('attackWind', this.pos.clone().setY(6), true);
          }
          return false;
        }
        const s = (a.t - W) / 0.32;
        if (!a.dir) { a.dir = this.fwd(T1).clone(); a.a0 = this.pos.clone(); a.a1 = this.pos.clone().addScaledVector(a.dir, a.len); }
        if (s <= 1) {
          if (!a.go) { a.go = 1; const y = BS.standY(); a.fy = y > 0 && y <= SWING_UP ? y : 0; sfx('whoosh', 0.7, 1.4); sfx('shing'); FX().dust(this.pos.clone(), YV, 0xc8c0b0, 12); }
          const ox = this.pos.x, oz = this.pos.z; this.groundMove(a.dir.x, a.dir.z, a.lunge / 0.32 * (1 - s * 0.6), rdt, NUM.radius); this.walk += Math.hypot(this.pos.x - ox, this.pos.z - oz) / (SC * 0.36);
          T.crouch = 0.2; T.lean = 0.3; T.twist = 0.25; lerp3(T.rh, [-0.24, 0.42, -0.2], [-0.1, 0.12, 0.55], ease(s * 1.6)); T.rs = 0.5;
          this.sweepTo(U.wrapAngle(Math.atan2(a.dir.x, a.dir.z) - this.yaw), a.fy + 0.6); // (its head low down the lane, at whom it is meant for: not over them)
          const tip = this.spearTip();
          const to = (tip.x - a.a0.x) * a.dir.x + (tip.z - a.a0.z) * a.dir.z + 0.9; // (as far as the spear's head has got)
          this.each(a, a.n || 1, { hitP: false }, () => { const al = (P.pos.x - a.a0.x) * a.dir.x + (P.pos.z - a.a0.z) * a.dir.z;
          if (!a.hitP && segDist(P.pos.x, P.pos.z, a.a0, a.a1) < a.wid * 0.5 && al > 0 && al < to && P.pos.y < 3.2 && s > 0.3) {
            a.hitP = true; this.hit(a.dmg, 'melee', tip.clone(), null); P.vel.addScaledVector(a.dir, 12); P.vel.y = Math.max(P.vel.y, 4); FX().sparks(tip.clone(), null, 10, 0xfff0d0, 8); sfx('impact', tip.clone(), 'stone');
          } });
          if (Math.random() < 0.5) FX().sparks(tip, null, 2, this.J.v.glow, 4);
          return false;
        }
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W - LK - 0.1; a.tl = null; a.dir = null; a.hitP = false; a.go = 0; return false; }
        T.crouch = 0.1; T.lean = 0.18; lerp3(T.rh, T.rh, IDLE.rh, 0.04);
        return a.t > W + 0.32 + a.rec;
      }
      // gust: both wings hauled up and back, then one great beat forward - a wind along a fan before it throws you back (behind a
      // pillar or behind it you are out of it)
      a_gust(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, J = this.J, LK = 1.45, FAN = 0.4;   // (LK: how long its fan lies there before the beat)
        setPose(T, IDLE);
        if (a.t < W) {
          this.face(a.f ? T1.copy(this.pos).addScaledVector(a.f, 20) : P.pos, rdt, 2.4);
          // (hauled up and back, then strained further back, the air drawn in under them, till the beat)
          const e = ease(a.t / (W - LK + 0.35)), q = a.f ? ease((a.t - W + LK) / LK) : 0;
          T.wF = 0; T.wU = 1.0 * e + 0.25 * q; T.lean = -0.16 * e - 0.14 * q; T.crouch = 0.04 + 0.06 * e + 0.08 * q; T.headP = -0.1 * e; T.blow = -0.08 * e - 0.14 * q;
          if (a.f && Math.random() < rdt * 16 * q) FX().dust(this.pos.clone().addScaledVector(a.f, U.rand(4, 14)).add(V(U.rand(-3, 3), 0.2, U.rand(-3, 3))), T1.copy(a.f).negate(), 0xd8d4cc, 2);
          if (!a.s1 && a.t > W - LK * 0.45) { a.s1 = 1; sfx('whoosh', 0.8, 0.8, true); }
          lerp3(T.rh, IDLE.rh, [-0.32, 0.35, 0.05], e); lerp3(T.lh, IDLE.lh, [0.34, 0.32, 0.08], e);
          if (!a.tele && a.t >= W - LK) {
            const f = this.fwd(T2).clone(); a.f = f;
            a.tele = [G.fx.telegraph(this.pos.clone().setY(0), a.r, W + 0.22 - a.t, COL.wind, [Math.atan2(f.x, f.z), FAN])];   // (the very sector it throws back, till the beat itself)
            sfx('wind', 0.8);
          }
          if (!a.s0) { a.s0 = 1; sfx('whoosh', 1.0, 0.8, true); }
          return false;
        }
        const s = a.t - W;
        if (s < 0.3) { const e = ease(s / 0.3); T.wU = 1.1 - 1.4 * e; T.wW = 0.55 * e; T.lean = -0.2 + 0.45 * e; T.crouch = 0.1; T.blow = 0.25 * e; lerp3(T.rh, [-0.32, 0.35, 0.05], [-0.3, 0.2, 0.3], e); }
        else { T.wU = -0.3; T.wW = Math.max(0, 0.55 - (s - 0.3) * 0.8); T.lean = 0.25; T.blow = 0.2; }
        if (!a.beat && s > 0.22) {
          a.beat = 1; const f = a.f || this.fwd(T2).clone(), c = this.pos.clone().addScaledVector(f, 2.5).setY(0);
          VX().fan(c, f, a.r, FAN, 0.45, { col: COL.wind }); sfx('whoosh', 1.4, 1.5); sfx('wind', 1.0); Pl().addShake(0.45);
          for (let i = 0; i < 10; i++) FX().dust(this.pos.clone().addScaledVector(f, 3 + i * 2.2).add(V(U.rand(-1, 1) * i * 0.6, 0.2, U.rand(-1, 1) * i * 0.6)), f, 0xd8d4cc, 4);
          for (const wg of J.wings) FX().smoke(this.partW(wg.tip, wg.s * 0.5, 0, -0.3), 4, 1.6, 0xe8e4dc, 0.4, 1.2);
        }
        if (a.beat && s < 1.0) {
          const f = (a.f || this.fwd(T2)).clone(); this.area(() => { const to = T1.copy(P.pos).sub(this.pos).setY(0), d = to.length(); to.normalize();
          if (d < a.r && to.dot(f) > Math.cos(FAN) && P.pos.y < 6 && this.inSight(P.chestPos())) {
            const k = (this.world.tiles ? 0.5 : 1) * (1 - d / a.r * 0.5);
            P.vel.addScaledVector(to, 26 * k * rdt * 4); if (P.vel.length() > 12) P.vel.multiplyScalar(12 / P.vel.length());
            if (!a.hitP) { a.hitP = true; this.hit(a.dmg, 'aoe', P.pos.clone(), 'wind'); }
            if (Math.random() < 0.4) FX().dust(P.pos.clone().setY(0.3), to, 0xd8d4cc, 2);
          } }, a, 0, { hitP: false });
        }
        return s > 1.0 + a.rec;
      }
      // lances: the spear held up to the sky; shafts of light come down onto the marked circles one after another (keep moving)
      a_lances(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look;
        setPose(T, IDLE); T.wF = 0.15; T.wU = 0.5;
        const e = ease(Math.min(1, a.t / W));
        T.headP = -0.4 * e; T.lean = -0.18 * e; lerp3(T.rh, IDLE.rh, [-0.2, 0.78, 0.12], e); T.rd[0] = 0.05; T.rd[1] = 1; T.rd[2] = 0.15; T.rp[0] = -0.8; T.rp[1] = 0.1; T.rp[2] = -0.5;
        lerp3(T.lh, IDLE.lh, [0.36, 0.3, 0.3], e); lk.blade = 1;
        if (!a.n0) { a.n0 = 1; a.n = a.count + (this.phase >= 2 ? 2 : 0) + (this.phase >= 3 ? 2 : 0); a.pts = []; sfx('lanceCharge', W + 0.3); sfx('chant', 0.5, this.pos.clone().setY(10)); }
        if (a.t < W) { this.face(P.pos, rdt, 1.5); if (Math.random() < rdt * 10) FX().sparks(this.spearTip(), null, 3, this.J.v.glow, 5); return false; }
        const gap = 0.3, warn = 1.1;
        while (a.pts.length < a.n && a.t >= W + a.pts.length * gap) {
          const i = a.pts.length; let c = null;
          for (let tr = 0; tr < 6 && !c; tr++) {
            const q = i === 0 ? P.pos.clone() : i % 3 === 1 ? P.pos.clone().addScaledVector(T0.copy(P.vel).setY(0), 0.8) : P.pos.clone().add(V(U.rand(-7, 7), 0, U.rand(-7, 7)));
            this.arenaClamp(q); q.y = 0; if (this.floorUnder(q.x, q.z, 1.5)) c = q;
          }
          if (!c) { a.pts.push({ done: true, at: 0 }); continue; }
          a.pts.push({ c, at: W + i * gap + warn, done: false, tc: G.fx.telegraph(c.clone(), a.r, warn, COL.holy) });
          sfx('chime', c.clone());
        }
        for (const p of a.pts) {
          if (p.done) continue;
          // the shaft is seen coming down in the last moments
          const left = p.at - a.t;
          if (left < 0.25 && !p.m) { p.m = this.lanceMesh(); p.m.position.set(p.c.x, 30, p.c.z); }
          if (p.m) p.m.position.y = Math.max(1.25, 1.25 + 28 * Math.max(0, left) / 0.25);
          if (a.t >= p.at) {
            p.done = true;
            VX().pillar(p.c.clone(), 0.9, 26, this.J.v.glow, 0.45, { ground: false }); VX().nova(p.c.clone(), a.r, 0.25, { style: 'shock', dome: false, ground: this.J.v.glow });
            FX().dust(p.c.clone(), YV, 0xd8d0c0, 8); FX().sparks(p.c.clone().setY(0.4), null, 10, this.J.v.glow, 8);
            sfx('lanceHit', p.c.clone()); Pl().addShake(Math.max(0.05, 0.3 - hd(P.pos, p.c) * 0.02));
            this.area(() => { if (hd(P.pos, p.c) < a.r && P.pos.y < 3) this.hit(a.dmg, 'aoe', p.c.clone(), null); });
            if (p.m) { this.lancesL.push({ m: p.m, t: 1.4 }); p.m = null; }
          }
        }
        return a.pts.length >= a.n && a.pts.every((p) => p.done) && a.t > W + a.n * gap + warn + 0.3;
      }
      lanceMesh() {
        const g = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 4.4, 6, 1), this.J.M.blade); shaft.position.y = 2.2; g.add(shaft);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.4, 4, 1), this.J.M.blade); head.rotation.x = Math.PI; head.position.y = -0.7 + 0.0; g.add(head);
        const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 5.2, 8, 1, true), this.J.M.halo); glow.position.y = 1.8; g.add(glow);
        return this.own(g);
      }
      updLances(dt) {
        for (let i = this.lancesL.length - 1; i >= 0; i--) { const L = this.lancesL[i]; L.t -= dt; if (L.t < 0.4) L.m.scale.setScalar(Math.max(0.01, L.t / 0.4)); if (L.t <= 0) { if (L.m.parent) L.m.parent.remove(L.m); this.owned = this.owned.filter((o) => o !== L.m); this.lancesL.splice(i, 1); } }
      }
      // scales: the scales held out and tipped toward your side; that half of the hall grows heavy - it holds you down, slows you and
      // hurts while you stay in it (cross to the light side)
      a_scales(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        setPose(T, IDLE); T.wF = 0.3;
        if (!a.side) {
          const f = this.fwd(T1), r = T2.set(-f.z, 0, f.x), s = (P.pos.x - this.pos.x) * r.x + (P.pos.z - this.pos.z) * r.z >= 0 ? 1 : -1;
          a.side = s; a.f = f.clone(); a.r = r.clone().multiplyScalar(s);
          const c = this.pos.clone().addScaledVector(a.r, a.wid * 0.5 + 1).setY(0.05);
          a.a0 = c.clone().addScaledVector(a.f, -a.len * 0.4); a.a1 = c.clone().addScaledVector(a.f, a.len * 0.6);
          a.tl = G.fx.teleLine(a.a0, a.a1, a.wid, W, COL.holy); a.tele = [a.tl]; sfx('gravWarn', W / this.atkRate());
        }
        const e = ease(Math.min(1, a.t / W));
        lerp3(T.lh, IDLE.lh, [0.2, 0.5, 0.42], e); T.lp[0] = 0.8; T.lp[1] = 0.2; T.lp[2] = -0.4; T.headP = 0.1; T.twist = 0.15 * e;
        // (the scales' beam tips toward the heavy side: the body's right is the beam's -x)
        T.tilt = -a.side * 0.5 * e; T.lean = 0.06 * e;
        if (a.t < W) { if (Math.random() < rdt * 6) FX().sparks(this.partW(this.J.beam, 0, 0, 0), null, 2, this.J.v.glow, 3); return false; }
        if (!a.on) {
          a.on = 1; a.hT = 0;
          const m = new THREE.Mesh(new THREE.PlaneGeometry(a.wid * 1.15, a.len * 1.1), this.J.M.heavy); m.renderOrder = 2; m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(a.f.x, a.f.z);
          const c = a.a0.clone().lerp(a.a1, 0.5); m.position.set(c.x, 0.08, c.z); this.own(m);
          this.heavy = { m, a0: a.a0.clone(), a1: a.a1.clone(), wid: a.wid, t: a.hold, tick: 0, dmg: a.dmg };
          this.heavy.tl = BS.loose(G.fx.teleLine(a.a0, a.a1, a.wid, a.hold * this.atkRate(), COL.holy)); // (the heavy half marked as long as it lasts: it lasts in real time)
          sfx('gravDrop'); sfx('rumble', 1.2, 0.8); Pl().addShake(0.5);
          for (let i = 0; i < 8; i++) FX().dust(a.a0.clone().lerp(a.a1, i / 7).addScaledVector(a.r, U.rand(-a.wid * 0.4, a.wid * 0.4)), YV, 0xd8d0c0, 6);
        }
        return a.t > W + 0.8;
      }
      updHeavy(dt) {
        const h = this.heavy; if (!h) return;
        h.t -= dt;
        const P = Pl();
        h.m.material.opacity = 0.2 * Math.min(1, h.t / 0.5) * (0.85 + 0.15 * Math.sin(this.t * 7));
        this.area(() => { if (!(segDist(P.pos.x, P.pos.z, h.a0, h.a1) < h.wid * 0.5) || this.dead || !(P.pos.y < 4)) return;
          P.st.slow = Math.max(P.st.slow || 0, 0.4); if (P.vel.y > 2.5) P.vel.y = 2.5; P.vel.y -= 14 * dt;
          h.tick -= dt; if (h.tick <= 0) { h.tick = 0.45; this.hit(h.dmg, 'aoe', P.pos.clone(), null); }
          if (Math.random() < dt * 6) FX().dust(P.pos.clone().setY(0.1), YV, 0xd8d0c0, 2);
        }, h, 0, { tick: 0 });
        // motes of light pressed down onto that half
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 14) { const p = h.a0.clone().lerp(h.a1, Math.random()).addScaledVector(T0.set(h.a1.z - h.a0.z, 0, h.a0.x - h.a1.x).normalize(), U.rand(-0.5, 0.5) * h.wid); FX().sparks(p.setY(U.rand(3, 7)), T1.set(0, -1, 0), 1, this.J.v.glow, 9); }
        if (h.t <= 0) this.dropHeavy();
      }
      putAway() { this.dropHeavy(); }
      dropHeavy() {
        const h = this.heavy; if (!h) return;
        if (h.m.parent) h.m.parent.remove(h.m); this.owned = this.owned.filter((o) => o !== h.m);
        this.offPlinths(h.tl); if (h.tl && h.tl.active && h.tl.t < h.tl.ml) G.fx.endTeleLine(h.tl);
        this.heavy = null;
      }
      // descent: up on its wings over the hall, over you a moment, then down onto the circle; the shock runs out over the floor (jump it)
      a_descent(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        setPose(T, IDLE);
        if (a.t < W) { this.face(P.pos, rdt, 2); const e = ease(a.t / W); T.crouch = 0.04 + 0.14 * e; T.lean = 0.2 * e; T.wF = 0; T.wU = 1.0 * e; lerp3(T.rh, IDLE.rh, [-0.3, 0.3, 0.0], e); if (!a.s0) { a.s0 = 1; sfx('whoosh', 1.2, 1.0, true); } return false; }
        const s = a.t - W;
        if (s < a.rise) {
          const e = ease(s / a.rise); T.lift = a.height * e; T.beat = 1; T.wF = 0; T.wU = 0.3; T.crouch = 0; T.lean = 0.05; T.blow = 0.2;
          if (!a.up) { a.up = 1; FX().dust(this.pos.clone(), YV, 0xd8d0c0, 24); sfx('whoosh', 1.4, 1.3, true); Pl().addShake(0.3); }
          this.face(P.pos, rdt, 2); return false;
        }
        if (!a.c) { a.c = this.landAt(P.pos.clone()); a.from = this.pos.clone(); a.tc = G.fx.telegraph(a.c.clone(), a.r, a.hover + a.fall, COL.phys); sfx('attackWind', a.c.clone().setY(3), true); }
        if (s < a.rise + a.hover) {
          const e = ease((s - a.rise) / a.hover); this.pos.lerpVectors(a.from, a.c, e * 0.85); T.lift = a.height + Math.sin(e * Math.PI) * 1.2; T.beat = 0.8; T.wU = 0.4; T.lean = 0.15;
          lerp3(T.rh, T.rh, [-0.2, 0.2, 0.4], 0.1); T.rd[0] = 0; T.rd[1] = -1; T.rd[2] = 0.25;
          this.faceOff(a.c, rdt, 3, 0); return false;
        }
        if (s < a.rise + a.hover + a.fall) {
          const e = (s - a.rise - a.hover) / a.fall; this.pos.lerpVectors(a.from, a.c, 0.85 + 0.15 * e); T.lift = a.height * (1 - e * e); this.A.lift = T.lift; T.beat = 0; T.wU = 1.0; T.wF = 0; T.lean = 0.3; T.crouch = 0.1;
          T.rd[0] = 0; T.rd[1] = -1; T.rd[2] = 0.1; return false;
        }
        if (!a.land) {
          a.land = 1; T.lift = 0; this.A.lift = 0; this.pos.copy(a.c); a.lt = a.t; T.crouch = 0.25; T.kneel = 1; T.lean = 0.35;
          const c = a.c; FX().explosion(V(c.x, 0.4, c.z), 3.0, this.J.v.glow, { decal: false, noRing: true }); VX().nova(c.clone(), a.r, 0.2, { style: 'shock', dome: false, ground: 0xfff0d0 }); FX().debris(V(c.x, 0.4, c.z), this.J.M.chip, 12, 0.3, 9); FX().dust(c.clone(), YV, 0xd8d0c0, 30);
          sfx('explosion', c, 1.4); sfx('impact', c.clone(), 'stone'); sfx('stone', 'land', c.clone()); Pl().addShake(0.9);
          this.area(() => { if (this.playerDistH() < a.r && P.pos.y < 3) { this.hit(a.dmg, 'aoe', c.clone(), null); const kd = T1.copy(P.pos).sub(c).setY(0).normalize(); P.vel.addScaledVector(kd, 11); P.vel.y = Math.max(P.vel.y, 6); a.hitP = true; } }, a, 0, { hitP: false, rg: 0 });
        }
        // (a breath between the blow and its ring: time to jump it)
        if (!a.rn && a.t - a.lt > 0.25) {
          const c = a.c; a.rn = 1;
          this.shock(c, a.ring, 0.7 / this.atkRate(), { ground: COL.holy });
        }
        const rs = a.t - a.lt - 0.25, rf = a.ring * Math.min(1, rs / 0.7);
        if (rs < 0.75) this.area(() => { const d = this.playerDistH(); if (!a.hitP && !a.rg && d > a.r && Math.abs(d - rf) < 1.0 && this.feet() < 0.6) { a.rg = 1; this.hit(NUM.dmg.ring, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, rg: 0 }, 0.6);
        T.crouch = rs < 0.6 ? 0.25 : 0.12; T.kneel = rs < a.rec * 0.7 ? 1 : 0; T.lean = rs < 0.6 ? 0.35 : 0.15;
        return rs + 0.25 > a.rec;
      }
      // a place on the floor to come down on: in the hall, on whole floor
      landAt(p) {
        this.arenaClamp(p, 6); p.y = 0;
        if (this.floorUnder(p.x, p.z, 3)) return p;
        for (let i = 1; i <= 8; i++) { const q = p.clone().lerp(this.pos, i / 8); q.y = 0; if (this.floorUnder(q.x, q.z, 3)) return q; }
        return this.pos.clone().setY(0);
      }
      // radiance: the wings wrapped round it, the light gathered (shoot the light in its face to break it), then the wings flung open
      // and the light let go over the hall about it: only what stands behind a pillar is spared, or beyond its circle (a hall without pillars: a
      // ring to jump)
      a_radiance(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look, J = this.J;
        setPose(T, IDLE);
        if (!a.h0) { a.h0 = this.hp; a.cover = !!(this.world.bossPillars && this.world.bossPillars.length); a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.cover ? a.r : 16, W, COL.holy); sfx('lanceCharge', W / this.atkRate()); sfx('chant', 0.8, this.pos.clone().setY(9)); G.ui.toastSmall(a.cover ? '✨ 光が満ちる — 柱の陰へ' : '✨ 光が満ちる — 光の輪をジャンプで避けろ'); }
        if (a.t < W) {
          // (the wings shut at once, then it bows deeper and deeper over the light, shaking by the end)
          const e = ease(Math.min(1, a.t / 0.6)), q = ease((a.t - 0.6) / (W - 0.6)), sh = 0.02 * q * q * Math.sin(this.t * 34);
          T.wF = 0; T.wW = e; T.wU = 0.1 - 0.12 * q + sh * 2; T.crouch = 0.06 + 0.12 * q; T.lean = 0.1 * e + 0.2 * q + sh; T.headP = -0.15 * e + 0.4 * q;
          lerp3(T.rh, IDLE.rh, [-0.12, 0.36, 0.16], e); T.rd[0] = 0.15; T.rd[1] = 1; T.rd[2] = 0; lerp3(T.lh, IDLE.lh, [0.12, 0.36, 0.18], e);
          lk.charge = Math.min(1, a.t / W); lk.core = 1 + lk.charge;
          if (Math.random() < rdt * (8 + 22 * q)) { const p = this.partW(J.spine, U.rand(-0.5, 0.5), U.rand(0, 0.8), U.rand(-0.3, 0.6)); FX().sparks(p, T1.copy(this.partW(J.spine, 0, 0.35, 0.1)).sub(p).normalize(), 1, J.v.glow, 4); }
          // shot enough in that time, the light breaks
          if (a.h0 - this.hp >= this.maxHp * NUM.breakAt) { this.stun(NUM.stun); return false; }
          return false;
        }
        if (!a.go) {
          a.go = 1; a.lt = a.t; lk.charge = 0;
          const c = this.partW(J.spine, 0, 0.35, 0.15);
          FX().flash(c, J.v.glow, 260, 0.45, 80); sfx('starBurst'); sfx('explosion', c, 1.2); Pl().addShake(0.7);
          VX().nova(this.pos.clone().setY(0), a.cover ? a.r : 16, a.cover ? 0.6 : 0.6 / this.atkRate(), { style: 'shock', dome: true, ground: J.v.glow, lin: !a.cover, hw: a.cover ? 0 : 1.0 });
          if (a.cover) this.area(() => { if (this.playerDistH() < a.r && this.inSight(P.chestPos())) this.hit(a.dmg, 'aoe', c.clone(), null); });
        }
        const s = a.t - a.lt, e = ease(Math.min(1, s / 0.25));
        T.wW = 1 - e; T.wU = 0.9 * e; T.wF = 0; T.lean = -0.25 * e; T.headP = -0.3 * e; lerp3(T.rh, [-0.12, 0.36, 0.16], [-0.42, 0.42, 0.1], e); lerp3(T.lh, [0.12, 0.36, 0.18], [0.44, 0.44, 0.1], e); T.rd[0] = -0.5; T.rd[1] = 0.8;
        if (!a.cover && s < 0.65) this.area(() => { const rf = 16 * Math.min(1, s / 0.6), d = this.playerDistH(); if (!a.rg && Math.abs(d - rf) < 1.0 && this.feet() < 0.6) { a.rg = 1; this.hit(a.dmg * 0.6, 'aoe', this.pos.clone(), null); } }, a, 0, { rg: 0 }, 0.6);
        return s > a.rec;
      }
      // statue: it goes back up onto its plinth (or kneels where it is) and is stone again; the small statues of the hall wake and fight
      // for it. When they fall (or after a while) it wakes with a shock along the floor (jump it)
      a_statue(a, dt, rdt) {
        const T = this.T, home = this.home, lk = this.look;
        setPose(T, IDLE);
        if (!a.from) { a.from = this.pos.clone(); a.to = home ? V(home.x, 0, home.z) : this.pos.clone(); a.fly = !!home && hd(a.from, a.to) > 1; sfx('chant', 0.1, this.pos.clone().setY(9)); }
        const R = a.fly ? 0.9 : 0, GL = a.fly ? Math.min(2.2, 0.6 + hd(a.from, a.to) / 22) : 0, DN = a.fly ? 0.7 : 0.6;
        if (a.t < R) { const e = ease(a.t / R); T.lift = 15 * e; T.beat = 1; T.wF = 0; T.wU = 0.3; if (!a.s0) { a.s0 = 1; FX().dust(this.pos.clone(), YV, 0xd8d0c0, 20); sfx('whoosh', 1.3, 1.3, true); } return false; }
        if (a.t < R + GL) { const e = ease((a.t - R) / GL); this.pos.lerpVectors(a.from, a.to, e); T.lift = 15; T.beat = 0.7; T.lean = 0.2; this.faceOff(this.world.arenaCenter, rdt, 2, 0); return false; }
        if (a.t < R + GL + DN) {
          const e = ease((a.t - R - GL) / DN); this.pos.copy(a.to); T.lift = lerp(a.fly ? 15 : 0, home && a.fly ? PLINTH.h : 0, e); this.A.lift = damp(this.A.lift, T.lift, 12, rdt);
          setPose(T, PRAY); T.lift = lerp(a.fly ? 15 : 0, home && a.fly ? PLINTH.h : 0, e); if (!home || !a.fly) T.kneel = 1;
          lk.stone = e; lk.core = 1 - e * 0.8; this.yaw += U.wrapAngle(Math.atan2(this.world.arenaCenter.x - this.pos.x, this.world.arenaCenter.z - this.pos.z) - this.yaw) * Math.min(1, rdt * 4);
          return false;
        }
        // stone: the small statues wake
        this.act = null; this.state = 'statue'; this.statT = 0; this.statLift = home && a.fly ? PLINTH.h : 0;
        if (a.fly && home) { sfx('stone', 'land', this.pos.clone()); FX().dust(V(this.pos.x, PLINTH.h, this.pos.z), YV, 0xd8d0c0, 14); }
        this.wakeStatues(a.n + (this.phase >= 3 ? 1 : 0));
        sfx('stoneGrind', this.pos.clone().setY(5), 1.2);
        return false;
      }
      wakeStatues(n) {
        const w = this.world, L = w.fbSanctumDecor || [], def = G.ENEMY_BY_ID.ff_cloudguard; if (!def) return;
        const P = Pl(), spots = [];
        const free = L.map((d, i) => [d, i]).filter(([d]) => !d.awake).sort((x, y) => hd(x[0].p, P.pos) - hd(y[0].p, P.pos));
        for (const [d, i] of free.slice(0, n)) { d.awake = true; this.decorMask |= 1 << i; spots.push(d.p.clone().setY(d.p.y + 0.4)); }
        // (the hall of falling tiles has none: they come down out of the light by it)
        for (let i = spots.length; i < n; i++) { const an = this.yaw + (i - (n - 1) / 2) * 1.4 + Math.PI, q = this.pos.clone().add(V(Math.sin(an) * 9, 0, Math.cos(an) * 9)); this.arenaClamp(q); if (!this.floorUnder(q.x, q.z, 1)) q.copy(this.pos).add(V(Math.sin(an) * 5, 0, Math.cos(an) * 5)); q.y = 1.5; spots.push(q); VX().pillar(q.clone().setY(0), 1.2, 20, this.J.v.glow, 0.6, { ground: false }); }
        for (const p of spots) {
          const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul ? G.Run.bossHpMul(G.game.area || 1) : 1, noLoot: true });
          if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e);
          FX().dust(p.clone(), YV, 0xd8d0c0, 10); FX().sparks(p.clone(), null, 8, this.J.v.glow, 5); sfx('stoneGrind', p.clone(), 0.6);
        }
        G.ui.toastSmall(`${this.def.name}が石に戻った — 像が動き出した`);
      }
      updStatue(dt) {
        const T = this.T, lk = this.look, P = Pl();
        this.statT += dt;
        setPose(T, PRAY); T.lift = this.statLift; if (!this.statLift) T.kneel = 1;
        lk.stone = 1; lk.core = 0.25 + 0.1 * Math.sin(this.statT * 3); lk.charge = 0;
        const gone = this.minions.length === 0 && this.statT > 1.5;
        if (gone || this.statT > NUM.statueMax) {
          if (!this.wakeT) {
            this.wakeT = 0.01;
            this.wakeC = V(this.pos.x, 0, this.pos.z); G.fx.telegraph(V(this.pos.x, this.statLift ? TOP : 0, this.pos.z), 3, 0.6, COL.holy); sfx('chant', 0.9, this.pos.clone().setY(9));
          }
        }
        if (this.wakeT) {
          this.wakeT += dt; lk.stone = Math.max(0, 1 - this.wakeT * 1.5); lk.core = 1.5;
          if (!this._wr && this.wakeT > 0.6) {
            this._wr = { hit: false }; this._wrT = 0; this.shock(this.wakeC, 13, 0.65, { ground: COL.holy }); FX().flash(this.pos.clone().setY(8), this.J.v.glow, 160, 0.3, 40); sfx('starRing'); Pl().addShake(0.6);
          }
          if (this._wr) {
            this._wrT += dt; const rf = 13 * Math.min(1, this._wrT / 0.65), w = this._wr;
            if (this._wrT < 0.7) this.area(() => { if (!w.hit && Math.abs(this.playerDistH() - rf) < 1.0 && this.feet() < 0.6) { w.hit = true; this.hit(NUM.dmg.wake, 'aoe', this.wakeC.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, w, 0, { hit: false }, 0.6);
          }
          // down off the plinth to the front
          if (this.wakeT > 0.9) {
            if (!this._wd) { this._wd = this.pos.clone(); this._wv = T1.set(this.world.arenaCenter.x - this.pos.x, 0, this.world.arenaCenter.z - this.pos.z).normalize().clone(); }
            const e = ease((this.wakeT - 0.9) / 0.9); if (this.statLift) { this.pos.copy(this._wd).addScaledVector(this._wv, 7.5 * e); T.lift = this.statLift * (1 - e) + Math.sin(e * Math.PI) * 1.2; T.beat = 0.6; }
            setPose(T, IDLE); T.lift = this.statLift ? this.statLift * (1 - e) + Math.sin(e * Math.PI) * 1.2 : 0; T.wU = 0.6;
          }
          if (this.wakeT > 1.9) {
            this.state = 'fight'; this.wakeT = 0; this._wr = 0; this._wd = null; this.T.lift = 0; this.A.lift = 0; lk.stone = 0;
            if (gone && this.statT < NUM.statueMax) this.stun(2.0); else this.recover(0.4);
          }
        }
      }
      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J;
        // the pose eased toward what is wanted (a statue: heavy and slow, its spear faster when it strikes)
        const fast = this.act && (this.act.k === 'swipe' || this.act.k === 'thrust') && this.act.t > this.act.wind;
        const k1 = dt ? 4.5 : 1e9, kA = fast ? 18 : 7;
        for (const n of KEYS) { const kk = n === 'lift' ? 6 : n === 'beat' ? 3 : n === 'wW' || n === 'wU' ? (this.act && this.act.k === 'gust' ? 12 : 5) : k1; A[n] = dt ? damp(A[n] || 0, T[n] || 0, kk, dt) : (T[n] || 0); }
        for (const n of VKEYS) for (let i = 0; i < 3; i++) A[n][i] = dt ? damp(A[n][i], T[n][i], kA, dt) : T[n][i];
        // the head looks at you
        const P = Pl();
        if (this.state === 'fight' && !this.dead && P) { const want = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw - A.twist; A.headY = damp(A.headY, U.clamp(U.wrapAngle(want), -0.5, 0.5), 3, dt || 1); }
        // the feet: the gait while it walks, a stance while it stands
        const H = HBo(), walking = this.mv > 0.05 && A.lift < 0.5;
        const g = walking ? H.gait(this.walk, 0.36, 0.1) : GAIT0;
        for (let i = 0; i < 6; i++) A.gait[i] = dt ? damp(A.gait[i], g[i], walking ? 30 : 6, dt) : g[i];
        for (let i = 0; i < 2; i++) { const y = A.gait[i * 3 + 1]; if (this.gFoot[i] > 0.02 && y <= 0.004 && walking) this.footfall(i); this.gFoot[i] = y; }
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw;
        pose(J, A, this.t);
        // the looks on the signal joints
        const lk = this.look;
        J.sig.position.set(U.clamp(lk.core, 0, 2), U.clamp(lk.charge, 0, 1), U.clamp(lk.stone, 0, 1));
        J.sig2.position.set(U.clamp(lk.wake, 0, 1), U.clamp(lk.blade, 0, 1), lk.crack | 0);
        J.sig3.position.set(this.decorMask | 0, this.phase, 0);
      }
      footfall(i) {
        const P = Pl(), f = this.J.L[i].an.getWorldPosition(T3).setY(0), d = hd(P.pos, f);
        FX().dust(f.clone(), YV, 0xc8c0b0, 6);
        if (d < 34) { sfx('stone', 'land', f.clone()); P.addShake(Math.max(0, 0.2 - d * 0.007)); }
      }
      // ---------------------------------------------------------------- the looks, read from the signal joints (here and on a guest's page)
      updateHits() {
        this.readLooks();
        super.updateHits();
      }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000;
        const core = J.sig.position.x, charge = J.sig.position.y, stone = J.sig.position.z, wake = J.sig2.position.x, blade = J.sig2.position.y, mask = J.sig3.position.x | 0;
        const fl = 0.85 + 0.15 * Math.sin(now * 13) * Math.sin(now * 5.3);
        M.core.color.copy(M.coreC).multiplyScalar(0.03 + core * 0.9 * fl * (0.3 + 0.7 * wake));
        M.halo.opacity = (0.04 + core * 0.16 + charge * 0.5) * fl * wake;
        J.halo.scale.setScalar(0.055 + charge * 0.17 + core * 0.01);
        if (G.camera) J.halo.lookAt(G.camera.position);
        M.crack.color.copy(M.crackC).multiplyScalar((0.4 + core * 0.5 + charge * 1.2) * fl * (1 - stone * 0.8));
        M.stone.emissiveIntensity = charge * 0.12;
        const gr = 1 - stone * 0.35; M.stone.color.set(J.v.stone).multiplyScalar(gr);
        M.bare.emissiveIntensity = (0.28 + core * 0.07 + charge * 1.0) * fl * (1 - stone * 0.7);
        M.blade.opacity = blade * 0.55 * fl;
        // the small statues of the hall that woke are gone from their blocks (on every page)
        const D = this.world.fbSanctumDecor;
        if (D && mask) D.forEach((d, i) => { if (mask & (1 << i) && d.g.visible) { d.g.visible = false; d.awake = true; } });
      }
      // ---------------------------------------------------------------- the fall
      // The cracks run all over it and the light pours out of them, then it breaks apart: the wings drop off, the arms fall, the head
      // comes off, what is left sinks into rubble. Done to the joints as they stand (a guest's copy falls the same way from the host's last pose)
      kill() {
        super.kill();
        this.endAct(true); this.state = 'dead';
        this.dropHeavy();
        const J = this.J; this._fall = [];
        const add = (n, vy, spin) => this._fall.push({ n, p0: n.position.clone(), r0: n.rotation.clone(), v: V(U.rand(-0.3, 0.3), vy, U.rand(-0.3, 0.3)), sp: spin, off: V(), dr: V() });
        for (const wg of J.wings) add(wg.sh, 0.4, wg.s * 0.9);
        add(J.head, 0.6, 0.7); add(J.arms[0].sh, 0.1, -0.5); add(J.arms[1].sh, 0.1, 0.5); add(J.spear, 0, 0.3); add(J.scales, 0, -0.4);
        this._hip0 = J.hips.position.y; this._lift0 = J.lift.position.y; this._sp0 = J.spine.rotation.x;
        J.sig.position.set(2, 1, 0); this.readLooks();
        sfx('monster', this.pos.clone().setY(9), 'rumble', 0.5, 1.4); sfx('chant', 1, this.pos.clone().setY(9));
      }
      updateDeath(dt) {
        this.deathT += dt;
        const k = this.deathT, J = this.J, P = Pl();
        // the cracks spread, the light floods them
        if (k < 1.8) {
          const n = k < 0.5 ? 2 : k < 1.1 ? 4 : 5; this.setCracks(n);
          J.sig.position.set(2, Math.min(1, k), 0); J.sig2.position.set(1, 1, 5);
          if (Math.random() < dt * 14) FX().sparks(this.partW(J.spine, U.rand(-0.25, 0.25), U.rand(-0.1, 0.6), U.rand(-0.2, 0.2)), YV, 3, J.v.glow, 5);
          J.hips.position.y = this._hip0 - 0.04 * ease(k / 1.8); J.spine.rotation.x = this._sp0 - 0.25 * ease(k / 1.8);
          if (!this._d0 && k > 0.4) { this._d0 = 1; sfx('breakObj', this.pos.clone().setY(6), 'stone'); P.addShake(0.4); }
        } else if (k < 3.2) {
          // the light goes up out of it; the stone left grey
          const e = (k - 1.8) / 1.4; J.sig.position.set(2 * (1 - e), 1 - e, e); J.sig2.position.set(1, 0, 5);
          if (Math.random() < dt * 20) { const p = this.partW(J.spine, U.rand(-0.3, 0.3), U.rand(-0.2, 0.7), U.rand(-0.25, 0.25)); FX().sparks(p, YV, 2, J.v.glow, 6); FX().smoke(p, 1, 1.2, J.v.glow, 3, 1.5); }
          if (!this._d1) { this._d1 = 1; FX().flash(this.partW(J.head, 0, 0.2, 0), J.v.glow, 200, 0.6, 50); sfx('ascend', 1.4); }
        } else {
          // it breaks: the pieces fall from it, the trunk sinks down into its own rubble
          J.sig.position.set(0, 0, 1); J.sig2.position.set(0.3, 0, 5);
          if (!this._d2) { this._d2 = 1; sfx('breakObj', this.pos.clone().setY(5), 'stone'); sfx('rumble', 2.0, 1.2); sfx('stoneGrind', this.pos.clone().setY(3), 2.0); P.addShake(0.8); }
          const s = k - 3.2;
          for (const f of this._fall) {
            f.v.y -= 2.2 * dt; f.off.addScaledVector(f.v, dt); f.dr.x += f.sp * dt * 0.9; f.dr.z += f.sp * dt * 0.6;
            f.n.position.copy(f.p0).add(f.off); f.n.rotation.set(f.r0.x + f.dr.x, f.r0.y, f.r0.z + f.dr.z);
          }
          const e = ease(s / 2.4);
          J.hips.position.y = this._hip0 - 0.04 - 0.55 * e; J.spine.rotation.x = this._sp0 - 0.25 + 0.7 * e; J.lift.position.y = Math.max(0, this._lift0 * (1 - e)) - 0.6 * e * SC * 0.1;
          if (Math.random() < dt * 12) { const p = this.pos.clone().add(V(U.rand(-4, 4), U.rand(0.2, 4), U.rand(-4, 4))); FX().dust(p, YV, 0xc8c0b0, 4); if (Math.random() < 0.3) FX().debris(p, J.M.chip, 3, 0.3, 4); }
          if (!this._d3 && s > 1.4) { this._d3 = 1; sfx('impact', this.pos.clone(), 'stone'); sfx('explosion', this.pos.clone(), 1.0); FX().dust(this.pos.clone(), YV, 0xc8c0b0, 36); P.addShake(0.7); }
        }
        this.readLooks();
        if (k > 6.0) {
          const c = this.pos.clone().setY(2);
          FX().explosion(c, 4, J.v.glow, { decal: false }); FX().dust(c, YV, 0xc8c0b0, 40); sfx('bell');
          this.dispose(); BS.active = null; BS.defeated(this);
          return true;
        }
        return false;
      }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 0.95, r: 11, dmg: D.swipe, max: 12, w: 2.6, rec: 0.6, plain: true },
      { k: 'thrust', wind: 1.05, dmg: D.thrust, len: 14, wid: 2.6, lunge: 7, min: 5, max: 14, w: 2.2, rec: 0.55, plain: true },
      { k: 'gust', wind: 2.0, r: 26, dmg: D.gust, min: 4, max: 26, w: 1.4, rec: 0.6 },
      { k: 'lances', wind: 0.9, r: 2.8, dmg: D.lance, count: 5, min: 6, w: 1.8 },
      { k: 'scales', wind: 1.9, dmg: D.scales, wid: 18, len: 40, hold: 3.4, w: 1.2 },
      { k: 'descent', wind: 0.7, rise: 1.0, hover: 1.5, fall: 0.38, height: 11, r: 7.5, ring: 15, dmg: D.descent, min: 9, w: 1.5, rec: 1.4, phase: 2 },
      { k: 'radiance', wind: 3.4, r: 26, dmg: D.radiance, w: 1.1, rec: 1.0, phase: 2 },
      { k: 'statue', n: 2, w: 0.8, phase: 2 },
    ];
    BS.CLS[ID] = StatueBoss;
    // in a group the spear's two blows may run beside another's big move (multiboss.js); the rest wait their turn
    if (BS.isBig) { const ib = BS.isBig; BS.isBig = function (b, a) { if (b instanceof StatueBoss) return !!a && !(ATTACKS.find((q) => q.k === a.k) || {}).plain; return ib.apply(this, arguments); }; }
    // the shaders of all its looks (the light body, the cracks, the spearhead's glow, the heavy half, the chips) made with the hall's own
    // (warmup.js lateKit): its hall, or extra's last field when it stands there
    if (G.Warm && G.Warm.lateKit) {
      const lk = G.Warm.lateKit;
      G.Warm.lateKit = function () {
        const kit = lk.apply(this, arguments);
        try {
          const w = G.world;
          if (kit && w && (w.fbSanctumPlinths || (w.abyssIds && w.abyssIds.includes(ID))) && BS.buildModelOnly) {
            const m = BS.buildModelOnly(ID, 5);
            if (m) {
              m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; });
              const M = m.boss && m.boss.J && m.boss.J.M;
              if (M) for (const mt of [M.chip, M.heavy]) m.root.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mt));
              kit.add(m.root);
            }
          }
        } catch (e) { /* made at the fight's start */ }
        return kit;
      };
    }
    if (G.Run && G.Run.BOSS_HOME && !G.Run.BOSS_HOME[ID]) G.Run.BOSS_HOME[ID] = 'ruin'; // (its numbers are the deep tier's: met in another tier it takes that tier's strength, runplan.js bossTierK)

    // ---------------------------------------------------------------- the hall: the inner sanctum's layout, the plinth with the statue praying on it
    const LG = G.LevelGen;
    if (LG && LG.bossStyle && !LG.bossStyle._fbSanctum) {
      const bst = LG.bossStyle;
      LG.bossStyle = function (bossId, seed) { const s = bst.apply(this, arguments); if (bossId === ID) s.arena = 'sanctum'; return s; };
      LG.bossStyle._fbSanctum = true;
    }
    const lb = LG && LG.boss;
    if (lb && !lb._fbSanctum) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) dressHall(w, ids);
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbSanctum = true;
    }
    function dressHall(w, ids) {
      const n = ids.length, sp = SPREAD[n] || [0], cx = w.arenaCenter.x, cz = w.arenaCenter.z, mats = w.mats || {};
      w.fbSanctumPlinths = []; w.fbSanctumProps = []; w.fbSanctumDecor = [];
      const sMat = mats.block || mats.trim || new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.7 });
      ids.forEach((id, i) => {
        if (id !== ID) return;
        const x = cx + (sp[i] || 0), z = cz + PLINTH.z;
        // the plinth (it stays: the statue goes back up onto it)
        const pg = new THREE.Group(), pm = new THREE.Mesh(plinthGeo(), sMat); pm.castShadow = pm.receiveShadow = true; pg.add(pm);
        const top = new THREE.Mesh(GEO.plinthTop, mats.trim || sMat); top.receiveShadow = true; pg.add(top);
        pg.position.set(x, 0, z); w.group.add(pg);
        // (solid as it is drawn: the two steps and the drum, each cut in slices across - a cross of two boxes, world.js roundCollider, would
        // leave near a metre of a round this wide with nothing in it on the slants)
        const disc = (r, y0, y1, k) => { for (let j = 0; j < k; j++) { const t0 = PI * j / k, t1 = PI * (j + 1) / k, hw = r * Math.sin((t0 + t1) / 2); w.addCollider(x - hw, y0, z - r * Math.cos(t0), x + hw, y1, z - r * Math.cos(t1), { surf: 'stone' }); } };
        disc(PLINTH.r + 0.6, 0, 0.23, 14); disc(PLINTH.r + 0.3, 0, 0.45, 14); disc(PLINTH.r + 0.04, 0, PLINTH.h + 0.05, 14);
        w.fbSanctumPlinths.push(V(x, 0, z));
        // the statue praying on it (its surfaces drawn once in the area's warm-up)
        const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0);
        const A = copyPose(PRAY); A.lift = PLINTH.h; pose(J, A, 0);
        J.M.core.color.setHex(0x0a0806); J.M.halo.opacity = 0; J.M.blade.opacity = 0; J.M.stone.color.set(J.v.stone).multiplyScalar(0.65);
        g.position.set(x, 0, z); w.group.add(g); w.fbSanctumProps.push(g);
      });
      // the small statues along the walls, on low blocks (they wake when it turns to stone)
      const def = G.ENEMY_BY_ID.ff_cloudguard;
      DECOR.forEach(([dx, dz]) => {
        const x = cx + dx, z = cz + dz; if (z < 5 || x < 5 || x > w.W - 5) return;
        const blk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.3), sMat); blk.position.set(x, 0.35, z); blk.castShadow = blk.receiveShadow = true; w.group.add(blk);
        w.addCollider(x - 0.65, 0, z - 0.65, x + 0.65, 0.7, z + 0.65, { surf: 'stone' });
        let g = null;
        try { if (def) { const m = G.enemies.buildModel(def, { scale: 1 }); m.animate({ t: 0, wind: 0, atk: 0, flinch: 0, mv: 0 }); g = m.group; g.position.set(x, 0.7 + 0.25, z); g.rotation.y = Math.atan2(cx - x, cz - z); w.group.add(g); } } catch (e) { g = null; }
        w.fbSanctumDecor.push({ p: V(x, 0.7, z), g: g || new THREE.Group(), awake: false });
      });
    }
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
