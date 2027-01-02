'use strict';
// 鉱脈の女王 (fb_mine): the guardian of the mine (G.Run.FIELD_BOSS.mine), met there every time. The mother of the ore beetles
// (fieldfoes_beasts.js 鉱石虫): a beetle nine metres long that has eaten its way through the old diggings. A shield of rock over the
// thorax with two blunt horns, wing cases of rock grown over with the ore it eats (crystals a man's height), a black head with great
// sickle jaws and faceted eyes, six legs of black chitin crusted with rock, and behind them a swollen pale egg sac, ringed with plates,
// the eggs glowing through it.
//  phase 1 (100-65%): the jaws (back off), a charge down a lane (step aside; into a pillar or a wall she is dazed and the roof comes
//    down round her), crystals stamped up out of the floor in a lane (step aside), shards loosed off her back in fans (strafe, cover),
//    acid spat in arcs that leaves pools (leave the marks)
//  phase 2 (65-33%): the crystals on her back grow, the roof falls; eggs laid (shoot them before they hatch), curled into a ball and
//    rolled at you (step aside), down into the floor and up under you (leave the mark, jump the ring)
//  phase 3 (33-0%): the wing cases burst open, wings out: up into the air and down on you (leave the mark, jump the ring); the
//    spikes come in three lanes, a charge that misses turns for a second
// Weak: the egg sac (always), the mouth while the jaws are open, the soft back under the opened wing cases (phase 3); dazed after a
// crash she takes more from everything.
// The body is its own: every moving piece is a node under the root (the legs worked out by the host, the guest's copy posed by its
// rows). What lies in the world (the crystals stamped up, eggs, the mound of her tunnel, the shock rings) is a node too, laid out
// again from its carrier on both sides (updateHits). A hint, an impact and the glow of the crystals reach a guest through the scale of
// a node of their own (a scale is sent exactly).
// (set up at DOMContentLoaded, once every script has run)
(function () {
  const ID = 'fb_mine';
  // ---- the numbers in one place (pokobi to look over). Middle depths (R.TIER_POW.halls: 4550 health, a blow of about 23) ----
  const BASE = { hp: 4550 };
  const DM = { snap: 24, charge: 28, rock: 17, spike: 22, shard: 10, acid: 14, acidDps: 5, roll: 26, erupt: 28, ring: 16, dive: 30 };
  const PH = [2 / 3, 1 / 3];         // phase 2 / 3 begin at these fractions of health
  const SPEED = [3.4, 3.8, 4.4];
  const DAZE = 2.6;                // seconds dazed after a charge into a pillar or a wall
  const SAC = 1.2, MAW = 1.35, CORE = 1.4, DAZEK = 1.25, BALLK = 0.5;   // damage taken: the egg sac, the open mouth, the back (phase 3), dazed, curled up
  const EGG_N = 4, EGG_HP = 0.012, HATCH = 5.5;                        // eggs laid at most at once, each one's health (of hers), seconds to hatch
  const FLINCH = 0.06;             // of her health taken in the sac within 2.5 s: she flinches (a wind-up is broken off)
  const BH = 1.55;                 // the body's height over the floor
  const FEM = 1.65, TIB = 2.0;     // the legs: thigh, shin

  const U = G.U, PI = Math.PI;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _u = V(), _k = V(), _d = V(), _p = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const UP = V(0, 1, 0);
  // whole floor here (extra's last hall: its tiles fall away - bosses6.js BS.terrain; any other hall: everywhere)
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const rockMat = (b) => (G.world && G.world.mats && G.world.mats.rock) || b.M.rock;

  // the colours of each one of a group (extra's nightmare / abyss: the same guardian two or three times), after the mine's three ores:
  // 0 grey rock and blue crystal, 1 rust-red iron and amber, 2 coal-black slate and green. rock/chit/sac: tints over the painted body;
  // xtal: the crystals' light; sac2: the eggs' glow; eye: the eyes; rim: the edge light
  const VAR = [
    { rock: 0xffffff, chit: 0xffffff, sac: 0xffffff, xtal: 0x4ad8ff, xb: 0x1a4a5e, egg: 0xffb050, eye: 0x7af0ff, rim: 0x5a9ab8 },
    { rock: 0xd08a66, chit: 0xc89078, sac: 0xfff0c0, xtal: 0xffa030, xb: 0x5a3010, egg: 0xff7a30, eye: 0xffc060, rim: 0xb8784a },
    { rock: 0x82848e, chit: 0xa8aea8, sac: 0xc8d8b0, xtal: 0x7aff60, xb: 0x1e4a18, egg: 0xc8ff70, eye: 0xa0ff80, rim: 0x70a860 },
  ];

  // ================================================================ the legs (bod space: the body's own frame, +z forward)
  // hip: the socket; rest: where the foot stands (the floor plan about her middle); tuck: where it is drawn in to; grp: its tripod
  const LEGS = [];
  for (const [hx, hy, hz, rx, rz, tx, tz, g] of [[1.05, -0.2, 1.05, 2.55, 2.85, 1.45, 1.5, 0], [1.22, -0.25, 0.1, 3.05, 0.3, 1.7, 0.15, 1], [1.1, -0.25, -0.8, 2.85, -2.15, 1.55, -0.95, 0]]) {
    for (const s of [1, -1]) LEGS.push({ s, hip: V(hx * s, hy, hz), rest: V(rx * s, 0, rz), tuck: V(tx * s, -0.62, tz), grp: s > 0 ? g : 1 - g, front: hz > 0.5 });
  }

  // ================================================================ the shapes (made once, kept)
  let GEO = null;
  // a crystal of the ore: six-sided, its foot at the origin, drawn in to a point at 1 (as the veins of field_mine.js)
  function crystal() {
    const p = [], ring = (r, yy, tw) => { const o = []; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + tw; o.push([Math.cos(a) * r, yy, Math.sin(a) * r]); } return o; };
    const b = ring(0.5, 0, 0), m = ring(0.46, 0.68, 0.05), tip = [0.04, 1, 0.02];
    const tri = (A, B, Cc) => { p.push(...A, ...B, ...Cc); };
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri(b[i], m[i], m[j]); tri(b[i], m[j], b[j]); tri(m[i], tip, m[j]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    return g;
  }
  // crystals together: each [x, y, z, dx, dy, dz, length, width]
  function cluster(X, list, col) {
    const out = [];
    list.forEach((c, i) => {
      const g = X.clone(); _d.set(c[3], c[4], c[5]).normalize();
      _q.setFromUnitVectors(UP, _d).multiply(new THREE.Quaternion().setFromAxisAngle(UP, i * 1.7));
      g.applyMatrix4(_m.compose(V(c[0], c[1], c[2]), _q, V(c[7], c[6], c[7])));
      out.push(g);
    });
    return HB().paint(HB().cmerge(out), col || ((x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 0.9 + 0.1 * Math.sin(x * 13 + z * 7); }));
  }
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { sculpt, paint, cmerge, fbm, vn } = H, Gm = {};
    // the rock she is crusted in: lumps, strata, a net of cracks
    const rocky = (x, y, z, k) => {
      const c = Math.abs(vn(x * 2.3 + 11, y * 2.3, z * 2.3) - 0.5), c2 = Math.abs(vn(x * 5.1 + 3, y * 5.1 + 7, z * 5.1) - 0.5);
      return (k || 1) * (0.075 * (fbm(x * 1.5, y * 1.5, z * 1.5) - 0.5) + 0.028 * (fbm(x * 4.6 + 5, y * 4.6, z * 4.6) - 0.5) + 0.012 * (Math.abs(Math.sin(y * 9 + fbm(x, y, z) * 4)) - 0.5))
        + (c < 0.03 ? (0.03 - c) * 1.1 : 0) + (c2 < 0.025 ? (0.025 - c2) * 0.6 : 0);
    };
    const ROCK = [0.6, 0.55, 0.48], DUST = [0.7, 0.62, 0.5], CHIT = [0.2, 0.17, 0.15], CHIT2 = [0.36, 0.29, 0.23], SACC = [0.58, 0.44, 0.33], VEIN = [0.48, 0.24, 0.16];
    const rockPaint = (seed) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 2.2 + seed, y * 2.2, z * 2.2), f = fbm(x * 9 + seed, y * 9, z * 9), k = 0.82 + 0.36 * n;
      for (let i = 0; i < 3; i++) o[i] = lerp(ROCK[i] * k, DUST[i], c01((ny - 0.45) * 1.6) * 0.55 * f);
      const c = Math.abs(vn(x * 2.3 + 11, y * 2.3, z * 2.3) - 0.5); if (c < 0.035) { const d = 0.45 + c * 10; o[0] *= d; o[1] *= d; o[2] *= d; }
      if (vn(x * 7 + seed, y * 7, z * 7) > 0.84) { o[0] *= 0.7; o[1] *= 0.95; o[2] *= 1.15; }
    };
    const chitPaint = (seed, crustY) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 6 + seed, y * 6, z * 6), k = 0.85 + 0.3 * n;
      for (let i = 0; i < 3; i++) o[i] = lerp(CHIT[i], CHIT2[i], c01(n * 1.4 - 0.3)) * k;
      if (crustY !== undefined && ny > 0.35 && fbm(x * 3 + 4, y * 3, z * 3) > 0.48 + (crustY - y) * 0.6) rockPaint(seed)(x, y, z, nx, ny, nz, o);
    };
    // ---- the thorax's shield (bod space): domed, drawn out over the head in a broad lip notched in the middle, two humps at the
    // shoulders, two blunt horns at the front; flat underneath
    Gm.pron = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.42, 0.5, 1.85, 0.98, 1.55);
      d = S.smin(d, S.ell(x, y, z, 0, 0.1, 1.55, 1.6, 0.3, 0.8), 0.4);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.05, 2.42, 0.36, 0.55, 0.4), 0.1);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 1.02, 0.88, 0.15, 0.62, 0.52, 0.72), 0.3);
      for (const s of [-1, 1]) d = S.smin(d, S.cone(x, y, z, s * 0.52, 1.0, 1.05, s * 0.78, 1.55, 1.95, 0.24, 0.05), 0.14);
      d = S.smax(d, -0.12 - y, 0.05);
      return d + rocky(x, y, z);
    }, [-2.4, -0.3, -1.3], [2.4, 1.95, 2.75], 0.07, (x, y, z, nx, ny, nz, o) => { rockPaint(1)(x, y, z, nx, ny, nz, o); if (y < 0.0) { o[0] *= 0.55; o[1] *= 0.52; o[2] *= 0.5; } }, 1.2);
    // the underside: black chitin, the plates of the breast with their seams, the sockets of the legs, the neck
    Gm.under = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, -0.12, 0.35, 1.32, 0.56, 1.85);
      d = S.smin(d, S.ell(x, y, z, 0, -0.05, -0.65, 1.1, 0.5, 0.85), 0.3);
      d = S.smin(d, S.cap(x, y, z, 0, 0.0, 1.3, 0, -0.04, 2.05, 0.56), 0.25);
      for (const L of LEGS) d = S.smin(d, S.sph(x, y, z, L.hip.x, L.hip.y, L.hip.z, 0.34), 0.18);
      d += Math.abs(Math.sin(z * 5.2)) < 0.12 ? 0.014 : 0;
      return d + 0.006 * (fbm(x * 10, y * 10, z * 10) - 0.5);
    }, [-1.8, -0.8, -1.6], [1.8, 0.55, 2.4], 0.09, chitPaint(2), 2);
    // ---- the head (its own space: the neck at the origin, +z forward): broad and black, a crust of rock on the crown, a brow over
    // each eye socket, the mouth a hollow under the front plate
    Gm.head = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.02, 0.35, 0.88, 0.56, 0.64);
      d = S.smin(d, S.ell(x, y, z, 0, 0.1, 0.86, 0.62, 0.3, 0.3), 0.2);
      for (const s of [-1, 1]) d = S.smax(d, -S.ell(x, y, z, s * 0.68, 0.13, 0.52, 0.27, 0.23, 0.23), 0.06);
      d = S.smax(d, -S.ell(x, y, z, 0, -0.24, 0.95, 0.38, 0.22, 0.36), 0.08);
      for (const s of [-1, 1]) d = S.smin(d, S.cap(x, y, z, s * 0.22, 0.43, 0.55, s * 0.8, 0.33, 0.6, 0.09), 0.08);
      d = S.smin(d, S.ell(x, y, z, 0, 0.42, 0.25, 0.6, 0.2, 0.45) + rocky(x, y, z, 0.7), 0.06);
      return d + 0.006 * (fbm(x * 12, y * 12, z * 12) - 0.5) + (vn(x * 30, y * 30, z * 30) > 0.8 ? 0.004 : 0);
    }, [-1.1, -0.6, -0.4], [1.1, 0.75, 1.3], 0.042, chitPaint(3, 0.5), 3);
    // the eyes: faceted
    Gm.eye = paint(new THREE.IcosahedronGeometry(1, 1), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.3 * vn(x * 6, y * 6, z * 6); o[0] = o[1] = o[2] = k; });
    Gm.maw = new THREE.SphereGeometry(1, 12, 8);
    // a jaw (the right one: from its socket forward, hooking in to -x): flat, a row of teeth along the inside, rock on its root
    const JP = [[0, 0, 0], [0.12, -0.02, 0.45], [0.07, -0.05, 0.9], [-0.16, -0.07, 1.26], [-0.5, -0.08, 1.44]];
    Gm.jawR = sculpt((x, y, z) => {
      let d = S.chain(x, y * 1.7, z, JP, 0.21, 0.03, 0.08) * 0.62;
      for (const [px, py, pz, l] of [[0.06, -0.03, 0.55, 0.2], [0.0, -0.05, 0.85, 0.18], [-0.12, -0.06, 1.1, 0.16], [-0.3, -0.07, 1.28, 0.12]]) d = S.smin(d, S.cone(x, y, z, px, py, pz, px - l, py, pz + l * 0.3, 0.06, 0.008), 0.02);
      d = S.smin(d, S.ell(x, y, z, 0.12, 0.05, 0.12, 0.22, 0.15, 0.28) + rocky(x, y, z, 0.6), 0.05);
      return d + 0.003 * (fbm(x * 20, y * 20, z * 20) - 0.5);
    }, [-0.7, -0.35, -0.3], [0.45, 0.3, 1.62], 0.03, chitPaint(4, 0.1), 4);
    Gm.jawL = H.flipX(Gm.jawR);
    // the palps beside the mouth
    Gm.palp = paint(H.cmerge([H.xf(new THREE.CylinderGeometry(0.045, 0.06, 0.32, 6), [0, 0, 0.16], [PI / 2, 0, 0]), H.xf(new THREE.CylinderGeometry(0.03, 0.045, 0.26, 6), [0, -0.08, 0.4], [PI / 2 + 0.6, 0, 0]), H.xf(new THREE.SphereGeometry(0.05, 6, 4), [0, -0.16, 0.5])]), chitPaint(5));
    // a feeler: its stalk, and the beaded whip with the club of plates at its end
    Gm.ant1 = sculpt((x, y, z) => S.smin(S.cone(x, y, z, 0, 0, 0, 0, 0, 0.85, 0.08, 0.055), S.sph(x, y, z, 0, 0, 0.86, 0.07), 0.04), [-0.12, -0.12, -0.12], [0.12, 0.12, 0.98], 0.024, chitPaint(6), 6);
    Gm.ant2 = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, 0, 0.7, 0.05, 0.042) - 0.008 * Math.max(0, Math.sin(z * 40));
      for (let i = 0; i < 4; i++) d = S.smin(d, S.ell(x, y, z, 0, 0, 0.78 + i * 0.1, 0.11 - i * 0.012, 0.045, 0.05), 0.02);
      return d;
    }, [-0.14, -0.1, -0.08], [0.14, 0.1, 1.2], 0.022, chitPaint(7), 6);
    // ---- a wing case (the right one, about its hinge by the middle of the back): a dome of rock with ridges along it, hollow under
    Gm.elyR = sculpt((x, y, z) => {
      const e = S.ell(x, y, z, 0.82, -0.28, -1.55, 1.1, 0.86, 1.78);
      let d = S.smax(e, -x + 0.03, 0.04);
      d = Math.max(d, -(e + 0.17));
      d = S.smax(d, -0.92 - y, 0.04);
      d -= 0.016 * Math.max(0, Math.cos(x * 15)) * c01(y + 0.4);
      return d + rocky(x, y, z, 0.9);
    }, [-0.1, -1.05, -3.6], [2.1, 0.7, 0.35], 0.075, (x, y, z, nx, ny, nz, o) => { rockPaint(8)(x, y, z, nx, ny, nz, o); if (ny < -0.2) { o[0] *= 0.35; o[1] *= 0.32; o[2] *= 0.3; } }, 1.2);
    Gm.elyL = H.flipX(Gm.elyR);
    // the soft back under the wing cases (seen only once they burst open): ringed, glowing at its seams
    Gm.core = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.62, -1.35, 0.95, 0.42, 1.45);
      d += Math.abs(Math.sin(z * 6)) < 0.18 ? 0.02 : 0;
      return d + 0.01 * (fbm(x * 6, y * 6, z * 6) - 0.5);
    }, [-1.1, 0.1, -3.0], [1.1, 1.15, 0.2], 0.08, (x, y, z, nx, ny, nz, o) => { const s = Math.abs(Math.sin(z * 6)); const k = s < 0.2 ? 1.6 : 0.6 + 0.3 * fbm(x * 8, y * 8, z * 8); o[0] = 0.62 * k; o[1] = 0.42 * k; o[2] = 0.3 * k; }, 3);
    // ---- the egg sac (its own space: the waist at the origin): swollen, ringed, the tail drawn to a blunt point
    const sacE = (x, y, z) => S.ell(x, y, z, 0, 0.15, -2.55, 1.68, 1.3, 2.62);
    Gm.sac = sculpt((x, y, z) => {
      let d = sacE(x, y, z);
      d = S.smin(d, S.ell(x, y, z, 0, 0.02, -0.2, 0.95, 0.65, 0.6), 0.45);
      d = S.smin(d, S.cone(x, y, z, 0, 0.0, -4.85, 0, -0.18, -5.75, 0.5, 0.14), 0.35);
      const f = (z + 0.35 + 0.08 * y) / 0.62, g = Math.abs(f - Math.floor(f) - 0.5);
      d += g > 0.42 ? (g - 0.42) * 0.5 : 0;
      d -= 0.035 * c01((vn(x * 2.4, y * 2.4, z * 2.4) - 0.55) * 6) * c01(0.4 - y);
      return d + 0.006 * (fbm(x * 9, y * 9, z * 9) - 0.5);
    }, [-2.0, -1.4, -5.95], [2.0, 1.65, 0.6], 0.085, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 3, y * 3, z * 3), v = Math.abs(vn(x * 4.5 + 2, y * 4.5, z * 4.5) - 0.5), v2 = Math.abs(vn(x * 11, y * 11 + 5, z * 11) - 0.5);
      for (let i = 0; i < 3; i++) o[i] = SACC[i] * (0.82 + 0.3 * n);
      if (v < 0.04 || v2 < 0.025) { const k = v < 0.04 ? 1 - (0.04 - v) * 12 : 0.7; for (let i = 0; i < 3; i++) o[i] = lerp(VEIN[i], o[i], k); }
    }, 2.5);
    // the plates over the top of the sac, one over the next
    Gm.terg = sculpt((x, y, z) => {
      const e = sacE(x, y, z);
      let d = Math.max(e - 0.1, -(e - 0.005));
      const f = (z + 0.35 + 0.08 * y) / 0.62, g = Math.abs(f - Math.floor(f) - 0.5);
      d = Math.max(d, (g - 0.37) * 0.62);
      d = S.smax(d, 0.42 - y + 0.25 * Math.abs(x), 0.06);
      d = Math.max(d, z + 0.5, -4.6 - z);
      return d + rocky(x, y, z, 0.7);
    }, [-1.9, 0.0, -4.8], [1.9, 1.62, -0.3], 0.07, rockPaint(9), 1.2);
    // the eggs showing through the sac (glowing): half in it, on its sides and underneath
    { const list = []; let s = 7;
      const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      for (let i = 0; i < 70 && list.length < 26; i++) {
        const th = rnd() * PI * 2, ph = 0.35 + rnd() * 2.6, px = Math.sin(ph) * Math.cos(th) * 1.68, py = 0.15 + Math.cos(ph) * 1.3, pz = -2.55 + Math.sin(ph) * Math.sin(th) * 2.62;
        if (py > 0.55 - 0.25 * Math.abs(px) || pz > -0.7 || pz < -4.9) continue;
        const r = 0.16 + rnd() * 0.12; list.push(H.xf(new THREE.SphereGeometry(1, 7, 5), [px * 0.97, py * 0.97, pz], [rnd(), rnd(), 0], [r, r * 1.25, r]));
      }
      Gm.eggs = paint(cmerge(list), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.3 * vn(x * 8, y * 8, z * 8); o[0] = o[1] = o[2] = k; }); }
    Gm.ovi = sculpt((x, y, z) => S.smin(S.cone(x, y, z, 0, 0, 0, 0, -0.08, -0.7, 0.2, 0.06), S.tor(x, y, z, 0, -0.03, -0.25, 0, 0.1, 1, 0.16, 0.03), 0.04), [-0.28, -0.3, -0.85], [0.28, 0.25, 0.12], 0.03, chitPaint(10), 5);
    // ---- the legs (along +z): a thigh with a plate of rock on its back and spines under; a shin toothed like a saw, spurs at its end,
    // the foot of three joints with its pair of hooks
    Gm.fem = sculpt((x, y, z) => {
      let d = S.cone(x * 1.22, y, z, 0, 0, 0, 0, 0, FEM, 0.33, 0.23) * 0.85;
      d = S.smin(d, S.ell(x, y, z, 0, 0.15, FEM * 0.5, 0.2, 0.1, FEM * 0.45) + rocky(x, y, z, 0.5), 0.05);
      for (let i = 0; i < 5; i++) d = S.smin(d, S.cone(x, y, z, 0, -0.13, 0.3 + i * 0.28, 0, -0.36, 0.4 + i * 0.28, 0.055, 0.004), 0.02);
      d = S.smin(d, S.sph(x, y, z, 0, 0, FEM, 0.2), 0.06);
      return d + 0.004 * (fbm(x * 14, y * 14, z * 14) - 0.5);
    }, [-0.42, -0.46, -0.36], [0.42, 0.36, FEM + 0.3], 0.05, chitPaint(11, 0.05), 4);
    Gm.tib = sculpt((x, y, z) => {
      let d = S.cone(x * 1.15, y, z, 0, 0, 0, 0, 0, TIB, 0.21, 0.11) * 0.9;
      for (let i = 0; i < 6; i++) d = S.smin(d, S.cone(x, y, z, 0, 0.12 - i * 0.004, 0.3 + i * 0.27, 0, 0.23 - i * 0.008, 0.42 + i * 0.27, 0.035, 0.003), 0.012);
      for (const s of [-1, 1]) d = S.smin(d, S.cone(x, y, z, s * 0.05, -0.05, TIB - 0.15, s * 0.14, -0.12, TIB + 0.12, 0.04, 0.004), 0.015);
      const T = [[0, 0, TIB], [0, -0.06, TIB + 0.22], [0, -0.13, TIB + 0.4], [0, -0.17, TIB + 0.55]];
      d = S.smin(d, S.chain(x, y, z, T, 0.07, 0.045, 0.012, 1.25), 0.02);
      for (const s of [-1, 1]) d = S.smin(d, S.chain(x, y, z, [[0, -0.17, TIB + 0.55], [s * 0.07, -0.18, TIB + 0.68], [s * 0.09, -0.3, TIB + 0.74]], 0.035, 0.006, 0.006), 0.01);
      return d + 0.003 * (fbm(x * 16, y * 16, z * 16) - 0.5);
    }, [-0.3, -0.44, -0.28], [0.3, 0.34, TIB + 0.85], 0.042, chitPaint(12, 0.2), 4);
    // ---- a wing (the right one, out along +x): a long membrane, veined, its leading edge stiff
    Gm.wing = paint(H.sheet((u, v, o) => {
      const w = 1.3 * Math.pow(Math.sin(PI * (0.06 + 0.9 * u)), 0.7);
      o[0] = u * 3.4; o[1] = 0.04 * Math.sin(u * PI) + 0.03 * (v - 0.5); o[2] = -(v - 0.15) * w - u * 0.55;
    }, 18, 8, 0.02), (x, y, z, nx, ny, nz, o) => {
      const vein = Math.abs(Math.sin(x * 3.1 + z * 0.6)) < 0.08 || Math.abs(Math.sin(z * 4.2 - x * 0.8)) < 0.06;
      const k = vein ? 0.35 : 0.85 + 0.15 * vn(x * 4, 0, z * 4); o[0] = 0.75 * k; o[1] = 0.56 * k; o[2] = 0.36 * k;
    });
    // ---- the crystals of her back: on each wing case (the right; the left turned over), the crown on the shield, a scatter on the
    // sac's plates
    const X = crystal();
    Gm.xEly = cluster(X, [[0.85, 0.56, -1.0, 0.25, 1, 0.1, 1.15, 0.36], [0.72, 0.6, -1.55, 0.1, 1, -0.1, 1.85, 0.5], [1.05, 0.5, -1.35, 0.7, 1, 0.0, 1.25, 0.38], [0.62, 0.55, -2.15, 0.15, 1, -0.45, 1.45, 0.42],
      [1.2, 0.38, -2.0, 0.9, 1, -0.3, 0.95, 0.3], [0.95, 0.5, -2.6, 0.4, 1, -0.7, 1.05, 0.32], [0.45, 0.62, -1.2, -0.2, 1, 0.2, 0.75, 0.26], [1.45, 0.15, -1.1, 1, 0.6, 0.2, 0.7, 0.24], [0.6, 0.45, -2.95, 0.2, 0.7, -1, 0.65, 0.22]]);
    Gm.xElyL = H.flipX(Gm.xEly);
    Gm.xCrown = cluster(X, [[0, 1.3, 0.05, 0, 1, -0.35, 1.25, 0.42], [0.35, 1.25, 0.25, 0.45, 1, -0.1, 0.85, 0.3], [-0.38, 1.22, 0.2, -0.5, 1, -0.15, 0.95, 0.32], [0.15, 1.28, -0.35, 0.2, 1, -0.6, 0.7, 0.25], [-0.2, 1.25, -0.3, -0.3, 1, -0.7, 0.6, 0.22]]);
    // ore showing through the shield here and there: small crystals sat in it (on the dome: ell (0, 0.42, 0.5) r (1.85, 0.98, 1.55))
    { const L = []; for (const [x, z, h] of [[1.25, 0.9, 0.32], [-1.1, 1.2, 0.28], [0.7, 1.6, 0.22], [-1.45, -0.1, 0.36], [1.5, -0.35, 0.3], [-0.6, 1.75, 0.2], [0.35, -0.75, 0.26], [-0.95, -0.7, 0.24], [1.0, 0.1, 0.18]]) {
      const a = x / 1.85, b = (z - 0.5) / 1.55, y = 0.42 + 0.98 * Math.sqrt(Math.max(0, 1 - a * a - b * b));
      L.push([x * 0.97, y - 0.06, z, a * 0.8, 1 - 0.5 * (a * a + b * b), b * 0.8, h * 1.6, h * 0.55], [x * 0.97 + 0.12, y - 0.06, z - 0.08, a + 0.3, 0.8, b, h, h * 0.4]); }
      Gm.xSpeck = cluster(X, L); }
    Gm.xTerg = cluster(X, [[0.5, 1.35, -3.4, 0.3, 1, -0.3, 0.55, 0.2], [-0.4, 1.38, -3.0, -0.2, 1, -0.2, 0.45, 0.18], [0.1, 1.3, -3.95, 0, 1, -0.6, 0.62, 0.22], [-0.7, 1.15, -3.75, -0.6, 1, -0.4, 0.4, 0.16], [0.85, 1.1, -2.8, 0.7, 1, 0, 0.38, 0.15], [-0.15, 1.12, -4.4, 0, 0.8, -1, 0.42, 0.16]]);
    // ---- the ball she rolls up into: a round of plates (their seams round it like hoops), crystals out of it
    Gm.ball = sculpt((x, y, z) => {
      let d = S.sph(x, y, z, 0, 0, 0, 2.25);
      const a = Math.atan2(y, z); d += Math.abs(Math.sin(a * 3.5)) < 0.1 ? 0.035 : 0;
      d = S.smax(d, Math.abs(x) - 1.85, 0.3);
      return d + rocky(x, y, z);
    }, [-2.55, -2.55, -2.55], [2.55, 2.55, 2.55], 0.12, (x, y, z, nx, ny, nz, o) => { rockPaint(13)(x, y, z, nx, ny, nz, o); if (Math.abs(x) > 1.55) { o[0] *= 0.45; o[1] *= 0.4; o[2] *= 0.38; } }, 1.2);
    { const L = []; for (let i = 0; i < 10; i++) { const a = i * 2.39, e = Math.sin(i * 1.3) * 0.5, dx = Math.sin(e) * 0.8, dy = Math.cos(a) * Math.cos(e), dz = Math.sin(a) * Math.cos(e); L.push([dx * 2.0, dy * 2.0, dz * 2.0, dx, dy, dz, 0.8 + 0.4 * ((i * 7) % 3) / 2, 0.3]); } Gm.xBall = cluster(X, L); }
    // ---- in the world: a cluster stamped up out of the floor, with the broken floor about its foot
    Gm.spk = cluster(X, [[0, -0.2, 0, 0.05, 1, 0.05, 2.1, 0.62], [0.32, -0.2, 0.18, 0.6, 1, 0.3, 1.45, 0.46], [-0.3, -0.2, -0.12, -0.55, 1, -0.2, 1.25, 0.42], [0.05, -0.2, -0.34, 0.1, 1, -0.7, 0.95, 0.36]]);
    Gm.spkBase = sculpt((x, y, z) => {
      const r = Math.hypot(x, z);
      let d = y - 0.28 * Math.exp(-Math.pow((r - 0.75) * 3, 2)) - 0.08 * fbm(x * 4, 0.5, z * 4);
      d = Math.max(d, r - 1.25, -y);
      return d;
    }, [-1.35, -0.02, -1.35], [1.35, 0.45, 1.35], 0.12, rockPaint(14), 1.5);
    // the mound over her tunnel
    Gm.mound = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0, 0, 2.1, 0.75, 2.1) + 0.18 * (fbm(x * 1.6, y * 1.6, z * 1.6) - 0.5);
      for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.8 + (i % 3) * 0.45; d = S.smin(d, S.sph(x, y, z, Math.cos(a) * r, 0.35 + (i % 2) * 0.2, Math.sin(a) * r, 0.32 + (i % 3) * 0.08) + rocky(x, y, z, 0.6), 0.05); }
      return Math.max(d, -y);
    }, [-2.5, -0.05, -2.5], [2.5, 1.2, 2.5], 0.11, rockPaint(15), 1.2);
    // an egg laid
    Gm.egg = paint(H.xf(new THREE.SphereGeometry(1, 14, 10), [0, 0.62, 0], null, [0.46, 0.62, 0.46]), (x, y, z, nx, ny, nz, o) => { const v = Math.abs(vn(x * 8, y * 8, z * 8) - 0.5); const k = v < 0.04 ? 0.5 : 0.85 + 0.15 * vn(x * 3, y * 3, z * 3); o[0] = o[1] = o[2] = k; });
    Gm.X = X;
    return (GEO = Gm);
  }

  // ================================================================ the body
  // a light at the edges of the body (where it turns away from you), so its shape reads against the dark of the mine
  function rim(m, col, k) {
    m.userData.rim = { value: new THREE.Color(col).multiplyScalar(k) };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRim = m.userData.rim;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRim * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.4) * smoothstep(0.06, 0.28, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)));');
    };
    m.customProgramCacheKey = () => 'fbmine-rim';
    return m;
  }
  function mkMat(list, tex, o) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  // the ore's crystals, as they are lit before her colours are set (setVariant)
  const xtalMat = () => new THREE.MeshStandardMaterial({ color: 0x1a4a5e, emissive: 0x4ad8ff, emissiveIntensity: 0.9, roughness: 0.18, metalness: 0.05, flatShading: true, vertexColors: true });
  // the mine's hall dressed as hers: the ore of the diggings (field_mine.js, ore0) broken up through the masonry, rock and all, in the
  // corners its pilasters make with the walls - shafts a man's height standing close against the stone, smaller ones over them higher up.
  // Drawn only, and never further out of the stone than a body is wide, so none is walked through. Laid with the hall itself, so they
  // are there whether she is still to come or beaten already (a run taken up again, someone come in later)
  function dress(w, seed) {
    const M = G.FieldGen && G.FieldGen._mine, PG = G.Props && G.Props.PG;
    if (w.field !== 'mine' || (w.tiles && w.tiles.length) || w._fbMine || !w.batch || !M || !PG || !(w.mats && w.mats.ore0)) return;
    w._fbMine = true;
    const AD = w.arenaD || w.D, r = new G.RNG(((seed || 1) ^ 0x6f7265) >>> 0), X = M.crystal(), Y = V(0, 1, 0), ex = w.exits || [];
    // (each wall: a point of it at t along it and v out of it, and how far out the stone stands there at a height)
    const walls = [[(t, v) => [v, t], 1, 0, AD - 6], [(t, v) => [w.W - v, t], -1, 0, AD - 6], [(t, v) => [t, v], 0, 1, w.W - 6]];
    for (const [at, nx, nz, len] of walls) {
      const out = (t, y) => { const [x, z] = at(t, 4), h = w.raycast(V(x, y, z), V(-nx, 0, -nz), 5); return h ? 4 - h.t : -1; };
      const st = 0.1, dep = []; for (let t = 5; t <= len; t += st) dep.push(out(t, 1.3));
      const flat = (k, s) => { for (let q = 0; q < 14; q++) { const d = dep[k + q * s]; if (!(d > -0.05 && d < 0.3)) return false; } return true; };
      let last = -99;
      for (let k = 1; k < dep.length; k++) {
        const a = dep[k - 1], b = dep[k], s = b < a ? 1 : -1, deep = Math.max(a, b);
        if (Math.abs(a - b) < 0.45 || deep > 1.7 || !flat(s > 0 ? k : k - 1, s)) continue;
        const t0 = 5 + (k - 0.5) * st; // (the corner; the open wall runs from it the way of s)
        if (nz && ex.some((e) => Math.abs(e.x - t0) < 4.5)) continue;
        if (t0 - last < 3 || r.next() < 0.2) continue; last = t0;
        const big = r.range(0.8, 1.15);
        const put = (mk, g, u, y, v, du, dy, dv, wd, ln) => { const [x, z] = at(t0 + s * u, v), dt = s * du, D = V(nx * dv + (nz ? dt : 0), dy, nz * dv + (nz ? 0 : dt)).normalize();
          w.batch.geo(mk, g, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(Y, D).multiply(new THREE.Quaternion().setFromAxisAngle(Y, r.range(0, 6.3))), V(wd, ln, wd))); };
        const ore = (u, y, v, du, dy, dv, ln) => { const wd = ln * r.range(0.17, 0.25); put('ore0', X, u, y, v, du, dy, dv, wd, ln); };
        // the rock it broke up with: lumps sunk in the corner and along the wall's foot
        for (let i = 0; i < 10; i++) { const q = r.range(0.2, 0.36), u = i < 4 ? r.range(-0.08, 0.06) : r.range(0.12, 1.3); put('rock', PG.dode, u, i < 4 ? r.range(0, 1.1) : r.range(0.3, 0.72), i < 4 ? r.range(0.05, Math.max(0.1, deep - 0.3)) : r.range(0.02, 0.2), r.range(-1, 1), 1, r.range(-1, 1), q, q * 0.8); }
        // up the pilaster's side, the tallest of them
        for (let i = 0; i < 5; i++) ore(r.range(0, 0.1), r.range(-0.1, 0.35), 0.1 + (deep - 0.3) * (i + r.range(0.1, 0.9)) / 5, r.range(0, 0.09), 1, r.range(-0.15, 0.12), r.range(1.1, 1.9) * big);
        // along the wall, out of the course of stones at its foot (0.35 proud of it, 0.6 high), lower as they run out
        for (let i = 0; i < 7; i++) { const u = 0.2 + i * 0.17 + r.range(-0.06, 0.06); ore(u, r.range(0.35, 0.55), r.range(0.03, 0.2), r.range(0.1, 0.6), 1, r.range(0, 0.12), (1.2 - 0.13 * i) * r.range(0.7, 1.15) * big); }
        // higher up in the corner, over a head: out into the hall
        const up = r.range(2.7, 3.6);
        for (let i = 0; i < 3; i++) put('rock', PG.dode, r.range(0, 0.1), up + r.range(-0.35, 0.35), r.range(0.05, 0.4), r.range(-1, 1), 1, r.range(-1, 1), r.range(0.25, 0.42), r.range(0.2, 0.36));
        for (let i = 0; i < 6; i++) ore(r.range(-0.05, 0.12), up + r.range(-0.35, 0.4), r.range(0.02, 0.4), r.range(0.3, 1), r.range(-0.1, 1.1), r.range(0.3, 1), r.range(0.45, 1) * big);
        const [lx, lz] = at(t0 + s * 0.9, 0.9); w.addLight(lx, 1.3, lz, { flame: 0, intensity: 3, range: 6.5, color: '#4ad8ff', emit: false, prio: 0.45 });
      }
    }
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint;
    const all = [];
    const M = b.M = {
      rock: rim(mkMat(all, 'rock', { roughness: 0.95 }), 0x5a9ab8, 1.0), chit: rim(mkMat(all, 'chitin', { roughness: 0.38, metalness: 0.1 }), 0x5a9ab8, 1.2),
      sac: rim(mkMat(all, 'flesh', { roughness: 0.5 }), 0xc08050, 0.3), core: mkMat(all, 'flesh', { roughness: 0.4 }),
      xtal: xtalMat(),
      eye: new THREE.MeshStandardMaterial({ color: 0x0a1216, emissive: 0x7af0ff, emissiveIntensity: 0.5, roughness: 0.15, flatShading: true, vertexColors: true }),
      maw: new THREE.MeshBasicMaterial({ color: 0xff8a30 }),
      eggIn: new THREE.MeshStandardMaterial({ color: 0x6a4a20, emissive: 0xffb050, emissiveIntensity: 0.9, roughness: 0.3, vertexColors: true }),
      egg: new THREE.MeshStandardMaterial({ color: 0xc8a070, emissive: 0xffb050, emissiveIntensity: 0.55, roughness: 0.35, vertexColors: true }),
      wing: new THREE.MeshStandardMaterial({ color: 0xc8a070, emissive: 0x3a2a10, roughness: 0.4, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, vertexColors: true }),
      glow: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0x4ad8ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    M.all = all.concat([M.xtal, M.eye, M.maw, M.eggIn, M.egg, M.wing, M.glow]);
    const bod = joint(r, 0, BH, 0); bod.rotation.order = 'YXZ';
    put(bod, Gm.pron, M.rock); put(bod, Gm.under, M.chit);
    const crown = joint(bod, 0, 0, 0); put(crown, Gm.xCrown, M.xtal); put(crown, Gm.xSpeck, M.xtal);
    // the head and what is on it
    const head = joint(bod, 0, 0.02, 1.95); put(head, Gm.head, M.chit);
    for (const s of [-1, 1]) { put(head, Gm.eye, M.eye, s * 0.66, 0.14, 0.55, 0, s * 0.5, 0, [0.21, 0.19, 0.2]); put(head, Gm.eye, M.eye, s * 0.36, 0.36, 0.86, 0, 0, 0, 0.06); }
    const maw = put(head, Gm.maw, M.maw, 0, -0.24, 0.8, 0, 0, 0, [0.2, 0.1, 0.12]);
    const jaws = [1, -1].map((s) => { const j = joint(head, s * 0.42, -0.22, 0.92); put(j, s > 0 ? Gm.jawR : Gm.jawL, M.chit); return j; });
    const palps = [1, -1].map((s) => { const j = joint(head, s * 0.24, -0.34, 0.98); put(j, Gm.palp, M.chit); return j; });
    const ants = [1, -1].map((s) => { const a1 = joint(head, s * 0.5, 0.36, 0.92); put(a1, Gm.ant1, M.chit); const a2 = joint(a1, 0, 0, 0.86); put(a2, Gm.ant2, M.chit); return { a1, a2, s }; });
    // the wing cases with their crystals, the wings folded under them, the soft back
    const core = put(bod, Gm.core, M.core);
    const ely = [1, -1].map((s) => { const e = joint(bod, s * 0.06, 1.08, -0.45); e.rotation.order = 'ZYX'; put(e, s > 0 ? Gm.elyR : Gm.elyL, M.rock); const x = joint(e, 0, 0, 0); put(x, s > 0 ? Gm.xEly : Gm.xElyL, M.xtal); return { e, x, s }; });
    const wings = [1, -1].map((s) => { const w = joint(bod, s * 0.32, 0.78, -0.55); w.rotation.order = 'YXZ'; const m = put(w, Gm.wing, M.wing, 0, 0, 0, 0, 0, 0, s > 0 ? 1 : [-1, 1, 1]); m.castShadow = false; w.visible = false; return { w, s }; });
    // the sac
    const abd = joint(bod, 0, 0.05, -0.92); put(abd, Gm.sac, M.sac); put(abd, Gm.eggs, M.eggIn); put(abd, Gm.terg, M.rock);
    const xT = joint(abd, 0, 0, 0); put(xT, Gm.xTerg, M.xtal);
    const ovi = joint(abd, 0, -0.12, -5.55); put(ovi, Gm.ovi, M.chit);
    // glows over the biggest crystals
    const glows = [];
    for (const [p, x, y, z, s] of [[ely[0].x, 0.75, 1.9, -1.65, 1.3], [ely[1].x, -0.75, 1.9, -1.65, 1.3], [crown, 0, 2.2, -0.2, 1.0]]) { const g = new THREE.Sprite(M.glow); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g); glows.push(g); }
    // the legs: thigh and shin, each a node of the root (laid out from the body every frame)
    const legs = LEGS.map((L) => { const f = joint(r, 0, 0, 0); put(f, Gm.fem, M.chit); const t = joint(r, 0, 0, 0); put(t, Gm.tib, M.chit); return { L, f, t }; });
    // the ball (shown only while she rolls), turning about its own middle
    const ball = joint(r, 0, 2.25, 0); const spin = joint(ball, 0, 0, 0); put(spin, Gm.ball, M.rock); put(spin, Gm.xBall, M.xtal); ball.visible = false; ball.scale.setScalar(0.001);
    // the shock ring running out over the floor
    const wave = joint(r, 0, 0, 0); wave.visible = false;
    // what a guest is told through a scale: the hint shown, an impact, the crystals' light, the mouth's, how far she has dimmed
    const sig = joint(r, 0, 0, 0), ev = joint(r, 0, 0, 0), vGl = joint(r, 0, 0, 0), vMw = joint(r, 0, 0, 0), vDim = joint(r, 0, 0, 0), vAc = joint(r, 0, 0, 0);
    const J = { bod, crown, head, maw, jaws, palps, ants, core, ely, wings, abd, xT, ovi, glows, legs, ball, spin, wave, sig, ev, vGl, vMw, vDim, vAc };
    J.hits = [
      { n: bod, r: 1.75, part: 'body', o: V(0, 0.55, 0.45) }, { n: bod, r: 1.3, part: 'body', o: V(0, 0.75, -1.4) },
      ...legs.map((l) => ({ n: l.f, r: 0.4, part: 'body', o: V(0, 0, FEM * 0.5) })),
    ];
    return J;
  }

  // ---------------- posing ----------------
  //  by, bz: the body raised / forward; bp, br, byw: pitched (nose down +), rolled, turned; hp, hyw: the head; jaw: 0 shut - 1 wide;
  //  ant: the feelers (-1 laid back, 1 up and forward); ap: the sac lifted; ov: the egg-tube out; ely: the wing cases open; wing: the
  //  wings out; tuck: the legs drawn in; fr: the front legs raised to frx/fry/frz (bod space); curl: rolled up; gl: the crystals' light
  const POSE0 = { by: 0, bz: 0, bp: 0, br: 0, byw: 0, hp: 0, hyw: 0, jaw: 0.08, ant: 0, ap: 0, ov: 0, ely: 0, wing: 0, tuck: 0, fr: 0, frx: 1.7, fry: 1.2, frz: 3.1, curl: 0, gl: 1, mw: 0.35 };
  const ANG = { byw: 1, hyw: 1 };
  // a node aimed from `from` to `to` (its +z), its +y as near `up` as it can be (root space)
  function aimNode(n, from, to, up) {
    _z.subVectors(to, from); if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1); _z.normalize();
    _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
    _m.makeBasis(_x, _y, _z); n.quaternion.setFromRotationMatrix(_m); n.position.copy(from);
  }
  function anim(b, dt) {
    const J = b.J, s = b.ps, c = b.pc, rate = b.pr || 6;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * (k === 'curl' ? 9 : rate));
    }
    const t = b.t, mv = Math.min(1, b.mv || 0), br = Math.sin(t * 1.3);
    const bob = Math.sin((b.walk || 0) * 2) * 0.05 * mv;
    const { bod, head, jaws, ants, ely, wings, abd } = J;
    bod.position.set(0, BH + c.by + bob + br * 0.025, c.bz);
    bod.rotation.set(c.bp + br * 0.012 + Math.sin((b.walk || 0) * 2 + 1) * 0.02 * mv, c.byw + Math.sin(b.walk || 0) * 0.04 * mv, c.br + Math.sin(b.walk || 0) * 0.03 * mv);
    bod.scale.setScalar(1 - 0.45 * c.curl);
    head.rotation.set(c.hp + Math.sin(t * 0.7) * 0.03, c.hyw + Math.sin(t * 0.43) * 0.06 * (b.act ? 0 : 1), Math.sin(t * 0.5) * 0.03);
    const jw = c.jaw + (b.act ? 0 : 0.05 * Math.max(0, Math.sin(t * 2.2)));
    jaws[0].rotation.y = -0.1 + jw * 0.78; jaws[1].rotation.y = 0.1 - jw * 0.78;
    jaws[0].rotation.x = jaws[1].rotation.x = -0.05 * jw;
    J.palps.forEach((p, i) => { p.rotation.set(0.2 + 0.25 * Math.sin(t * 5 + i * 2), (i ? -1 : 1) * 0.15, 0); });
    for (const a of ants) {
      const tw = Math.sin(t * 2.3 + a.s) * 0.08 + Math.sin(t * 5.1 + a.s * 2) * 0.03;
      a.a1.rotation.set(-0.12 - c.ant * 0.3 + tw + (c.ant < 0 ? -c.ant * 1.2 : 0), a.s * (0.85 + 0.12 * c.ant), 0);
      a.a2.rotation.set(0.5 - c.ant * 0.3 + tw * 1.4, -a.s * 0.3, 0);
    }
    for (const e of ely) { e.e.rotation.set(-0.1 * c.ely, -e.s * 0.45 * c.ely, e.s * 1.05 * c.ely); }
    for (const w of wings) {
      w.w.visible = c.wing > 0.03;
      const fl = (b.buzz || 0) * Math.sin(t * 55 + (w.s > 0 ? 0 : 0.4));
      w.w.rotation.set(0, w.s * (-1.5 * (1 - c.wing) + 0.15 * c.wing), w.s * (0.25 * c.wing + 0.5 * fl));
      w.w.scale.setScalar(0.45 + 0.55 * c.wing);
    }
    abd.rotation.set(-c.ap * 0.55 + Math.sin(t * 0.9) * 0.025, Math.sin(t * 0.6) * 0.06 - Math.sin(b.walk || 0) * 0.05 * mv, 0);
    abd.scale.setScalar(1 + 0.022 * Math.sin(t * 2.1));
    J.ovi.position.set(0, -0.12, -5.55 - 0.45 * c.ov); J.ovi.rotation.x = 0.3 * c.ov;
    J.crown.scale.setScalar(b.xs || 1); for (const e of ely) e.x.scale.setScalar(b.xs || 1); J.xT.scale.setScalar(b.xs || 1);
    // the ball
    const cb = c.curl, bv = cb > 0.55;
    J.ball.visible = bv; J.ball.scale.setScalar(bv ? lerp(0.6, 1, seg(cb, 0.55, 1)) : 0.001);
    J.spin.rotation.x = b.rollA || 0;
    bod.visible = cb < 0.96 && !b.hidden;
    legs(b);
    // the values a guest's copy reads
    J.vGl.scale.setScalar(Math.max(0.01, c.gl)); J.vMw.scale.setScalar(Math.max(0.01, c.mw));
  }
  // the legs: each foot where the gait (or the pose) puts it, the knee up and out between
  function legs(b) {
    const J = b.J, c = b.pc, r = b.root, bod = J.bod;
    r.updateMatrixWorld(true); bod.updateMatrix();
    _q.copy(bod.quaternion);
    const bodUp = _u.set(0, 1, 0).applyQuaternion(_q), t = b.t;
    const tw = b.twitch || 0;
    for (let i = 0; i < J.legs.length; i++) {
      const l = J.legs[i], L = l.L, f = b.feet[i];
      const hip = _v.copy(L.hip).applyMatrix4(bod.matrix);
      // the foot: planted (world), drawn in, or raised
      const ft = _w;
      if (f) { ft.copy(f.p); r.worldToLocal(ft); } else ft.copy(L.rest);
      ft.y += 0.42;   // (the shin ends at the ankle: the foot's joints go on down to the floor)
      const tk = Math.min(1, c.tuck + (c.curl > 0.3 ? 1 : 0));
      if (tk > 0) { _k.copy(L.tuck); if (tw) { _k.y -= 0.35 * Math.max(0, Math.sin(t * 9 + i * 1.7)) * tw; _k.x += L.s * 0.2 * Math.sin(t * 7 + i) * tw; } _k.applyMatrix4(bod.matrix); ft.lerp(_k, tk); }
      if (L.front && c.fr > 0) { _k.set(L.s * c.frx, c.fry, c.frz).applyMatrix4(bod.matrix); ft.lerp(_k, c.fr); }
      // the knee: up from the body's back and out to its side
      _p.set(L.s, 0, 0).applyQuaternion(_q).multiplyScalar(1.1).addScaledVector(bodUp, 0.55);
      _d.subVectors(ft, hip); const Ld = _d.length(), Lc = Math.min(Math.max(Ld, Math.abs(FEM - TIB) + 0.05), FEM + TIB - 0.02); _d.divideScalar(Ld || 1);
      const xx = (FEM * FEM - TIB * TIB + Lc * Lc) / (2 * Lc), hh = Math.sqrt(Math.max(0, FEM * FEM - xx * xx));
      _p.addScaledVector(_d, -_p.dot(_d)).normalize();
      _k.copy(hip).addScaledVector(_d, xx).addScaledVector(_p, hh);
      aimNode(l.f, hip, _k, bodUp);
      aimNode(l.t, _k, ft, _p.set(L.s * 0.3, 0, 0).applyQuaternion(_q).add(bodUp));
      const show = c.curl < 0.9 && !b.hidden; l.f.visible = show; l.t.visible = show;
    }
  }
  // the gait (the host's): two tripods by turns, each foot stepping on to where it should stand when it has fallen behind
  function gait(b, dt) {
    const yaw = b.yaw, cs = Math.cos(yaw), sn = Math.sin(yaw), sp = Math.hypot(b.vel.x, b.vel.z), stepT = U.clamp(0.34 / (1 + sp * 0.09), 0.15, 0.34);
    const home = (L, out) => out.set(b.pos.x + L.rest.x * cs + L.rest.z * sn + b.vel.x * 0.32, 0.12, b.pos.z - L.rest.x * sn + L.rest.z * cs + b.vel.z * 0.32);
    const free = b.pc.curl > 0.3 || b.hidden || b.yOff > 0.6 || b.pc.tuck > 0.6;
    const busy = [0, 0];
    for (const f of b.feet) if (f.st >= 0) busy[f.L.grp] = 1;
    for (const f of b.feet) {
      home(f.L, _v);
      if (free || (f.L.front && b.pc.fr > 0.4)) { f.p.copy(_v); f.st = -1; continue; }
      if (f.st >= 0) {
        f.st += dt / stepT; const k = Math.min(1, f.st);
        f.p.copy(f.from).lerp(f.to, sm(k)); f.p.y = 0.12 + Math.sin(k * PI) * (0.45 + sp * 0.05);
        if (k >= 1) { f.st = -1; f.p.y = 0.12; if (sp > 6 || b.stomp) G.fx.dust(f.p.clone().setY(0.1), UP, 0x6a5a48, 2); }
        continue;
      }
      const far = hd(f.p, _v);
      if (far > (sp > 0.5 ? 0.85 : 0.35) && !busy[1 - f.L.grp]) { f.st = 0; f.from.copy(f.p); f.to.copy(_v); busy[f.L.grp] = 1; }
    }
  }

  // ================================================================ things in the world (carriers under the root, laid out from them)
  // A carrier keeps its place in the world (its position the world's, its rotation.y the world's yaw, its scale how big it is shown);
  // what is drawn is placed from it on both sides every frame, standing still however the root moves.
  function mkW(b, geos, kind) {
    const H = HB(), r = b.root, car = H.joint(r, 0, 0, 0); car.visible = false; car.scale.setScalar(0.001);
    const vis = H.joint(r, 0, 0, 0); vis.visible = false;
    for (const [g, m] of geos) H.put(vis, g, m);
    const o = { car, vis, kind, t: 0, on: 0, life: 0, sz: 1, seen: false };
    b.wn.push(o);
    return o;
  }
  function setW(o, x, y, z, ry, sz) { o.car.position.set(x, y, z); o.car.rotation.set(0, ry || 0, 0); o.car.scale.setScalar(Math.max(0.001, sz)); }
  function placeW(b) {
    const r = b.root; r.updateMatrixWorld(true);
    for (const o of b.wn) {
      const sc = o.car.scale.x, on = sc > 0.01;
      o.vis.visible = on;
      if (on) { _v.copy(o.car.position); r.worldToLocal(_v); o.vis.position.copy(_v); o.vis.rotation.set(0, o.car.rotation.y - r.rotation.y, 0); o.vis.scale.setScalar(sc / (r.scale.x || 1)); }
      // (on both sides: a crystal stamped up, an egg, the mound, as they come and go)
      if (on !== o.seen) { o.seen = on; wFx(b, o, on); }
    }
  }
  function wFx(b, o, on) {
    const p = o.car.position.clone().setY(0.3);
    if (o.kind === 'spk') {
      if (on) { G.fx.dust(p, UP, 0x6a5a48, 6); G.fx.debris(p, rockMat(b), 4, 0.18, 6); G.sfx.breakObj && G.sfx.breakObj(p, 'stone'); }
      else { G.fx.sparks(p.setY(0.9), null, 8, VAR[b.vk].xtal, 5); G.sfx.chime && G.sfx.chime(p); }
    } else if (o.kind === 'egg' && !on) { G.fx.explosion(p.setY(0.6), 0.8, VAR[b.vk].egg, { decal: false, noRing: true }); G.fx.decal && G.fx.decal(p.setY(0.02), UP, 'splat', 1.4, true, 0x8a7040); }
    else if (o.kind === 'mound') { G.fx.dust(p, UP, 0x5a4a38, 12); }
  }

  // ================================================================ the guardian
  // what a guest is shown in words (the first time each is seen), and the impacts it is shown in dust and sound
  const HINTS = [
    ['snap', '⚠ 大顎 — 下がれ'], ['charge', '⚠ 突進 — 横へ　柱に当てると隙'], ['spikes', '⚠ 結晶の柱 — 線から出ろ'], ['shards', '⚠ 結晶の礫 — 物陰か横へ'],
    ['acid', '⚠ 酸 — 印から離れろ'], ['eggs', '🥚 卵を撃て — 孵ると幼虫が出る'], ['roll', '⚠ 転がり — 線から出ろ'], ['burrow', '⚠ 地中から来る — 印から離れ衝撃はジャンプ'],
    ['dive', '⚠ 飛びかかり — 印から離れ衝撃はジャンプ'], ['rocks', '⚠ 落盤 — 印から離れろ'],
  ];
  const HI = Object.fromEntries(HINTS.map((h, i) => [h[0], i]));
  let Queen = null;
  function define() {
    const BS = G.bosses;
    Queen = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.6, speed: SPEED[0], attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = PH;
        this.bloodColor = 0x8a7040;
        this.wn = [];
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 6;
        const J = this.J;
        // what can be hit: the body (shield, wing cases, legs), the head (the mouth inside it), the sac, the soft back, the ball
        this.main = this.part({ name: def.name, hitW: J.hits, blood: this.bloodColor });
        this.main.dmgMul = () => (this.state === 'dazed' ? DAZEK : 1);
        this.headP = this.part({ name: '頭', hitW: [{ n: J.head, r: 0.82, part: 'head', o: V(0, 0.05, 0.45) }, { n: J.maw, r: 0.6, part: 'head', o: V(0, 0, 0) }], blood: 0x6a5a30 });
        this.headP.dmgMul = () => (this.pc.jaw > 0.5 ? MAW : 1) * (this.state === 'dazed' ? DAZEK : 1);
        this.sacLog = [];
        this.sacP = this.part({ name: '卵嚢', shared: false, hitW: [{ n: J.abd, r: 1.45, part: 'body', o: V(0, 0.2, -2.0) }, { n: J.abd, r: 1.3, part: 'body', o: V(0, 0.1, -3.6) }, { n: J.abd, r: 0.8, part: 'body', o: V(0, -0.05, -4.85) }], blood: 0xc8a040 });
        this.sacP.dmgMul = () => SAC * (this.state === 'dazed' ? DAZEK : 1);
        // (its health is hers; what it takes is noted, for the flinch)
        Object.defineProperty(this.sacP, 'hp', { get: () => this.hp, set: (v) => { const d = this.hp - v; if (d > 0) this.sacLog.push([this.t, d]); this.hp = this.toGate(v); } });
        Object.defineProperty(this.sacP, 'maxHp', { get: () => this.maxHp });
        this.coreP = this.part({ name: '背', hitW: [{ n: J.bod, r: 0.95, part: 'body', o: V(0, 1.0, -1.4) }], blood: 0xc87040 });
        this.coreP.dmgMul = () => CORE * (this.state === 'dazed' ? DAZEK : 1);
        this.ballP = this.part({ name: def.name, hitW: [{ n: J.ball, r: 2.3, part: 'body', o: V(0, 0, 0) }], blood: this.bloodColor });
        this.ballP.dmgMul = () => BALLK;
        // the eggs she lays: each its own small health, taken nothing off hers
        const Gm = geo();
        this.eggs = [];
        for (let i = 0; i < EGG_N; i++) {
          const w = mkW(this, [[Gm.egg, this.M.egg]], 'egg');
          const p = this.part({ name: '卵', shared: false, hp: 1, maxHp: 1, hitW: [{ n: w.vis, r: 0.75, part: 'body', o: V(0, 0.6, 0) }], radius: 0.5, height: 1.2, blood: 0xc8a040 });
          p.die = () => false; p.untargetable = true; p.invuln = true;
          this.eggs.push({ w, p, i });
        }
        // the crystals she stamps up, the mound of her tunnel
        this.spikes = []; for (let i = 0; i < 22; i++) this.spikes.push(mkW(this, [[Gm.spk, this.M.xtal], [Gm.spkBase, this.M.rock]], 'spk'));
        this.mound = mkW(this, [[Gm.mound, this.M.rock]], 'mound');
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        this.yaw = 0; this.yOff = 0; this.waveC = V(); this.waveR = 0; this.minions = []; this.seen = {}; this.speedK = 1; this.vk = 0; this.xs = 1;
        this.vel = V(); this.lp = this.pos.clone(); this.hidden = false; this.buzz = 0;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        if (world.isBoss) this.pickIntro(world);
        this.feet = LEGS.map((L) => ({ L, p: V(), from: V(), to: V(), st: -1 }));
        this.placeFeet();
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      placeFeet() { const cs = Math.cos(this.yaw), sn = Math.sin(this.yaw); for (const f of this.feet) f.p.set(this.pos.x + f.L.rest.x * cs + f.L.rest.z * sn, 0.12, this.pos.z - f.L.rest.x * sn + f.L.rest.z * cs); }
      // where she lies at first: at the back of the hall, seen clear from the way in (no pillar between)
      pickIntro(w) {
        const c = w.arenaCenter, pil = w.bossPillars || [], ez = (w.arenaD || w.D) - 6;
        // (seen from the way in: three lines of sight from the door to her body, its middle and both flanks, none stopped by a pillar)
        const wr = w.raycast ? (o, d, m) => w.raycast(o, d, m) : null;
        const see = (x, z) => { if (!wr) return true; for (const sx of [0, -2.6, 2.6]) { const o = V(c.x, 1.7, ez), d = V(x + sx - c.x, 0.3, z - ez), L = d.length(); d.normalize(); const h = wr(o, d, L); if (h && h.t < L - 3.2) return false; } return true; };
        const clear = (x, z) => see(x, z) && pil.every((p) => { const t = U.clamp((p.z - ez) / (z - ez), 0, 1), px = lerp(c.x, x, t); return Math.hypot(p.x - px, p.z - lerp(ez, z, t)) > 3.0 && Math.hypot(p.x - x, p.z - z) > 5.5; });
        for (const dz of [-8, -4, 0, 4]) for (const dx of [0, 6, -6, 3, -3, 10, -10, 14, -14]) { const x = c.x + dx, z = Math.max(12, c.z + dz); if (x > 8 && x < w.W - 8 && floorOK(x, z) && clear(x, z)) { this.pos.set(x, 0, z); return; } }
      }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.rock.color.setHex(v.rock); M.chit.color.setHex(v.chit); M.sac.color.setHex(v.sac);
        M.xtal.color.setHex(v.xb); M.xtal.emissive.setHex(v.xtal); M.glow.color.setHex(v.xtal); M.eye.emissive.setHex(v.eye);
        M.eggIn.emissive.setHex(v.egg); M.egg.emissive.setHex(v.egg);
        for (const m of [M.rock, M.chit]) if (m.userData.rim) m.userData.rim.value.setHex(v.rim).multiplyScalar(m === M.chit ? 1.2 : 1.0);
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.state === 'dazed') return '💫 激突して動けない — 総攻撃！';
        if (this.hidden) return '⚠ 地中を進んでいる';
        if (this.pc.curl > 0.5) return '殻を閉じている — 卵嚢が出るまで待て';
        return this.phase >= 3 ? '卵嚢と割れた殻の下が弱点' : '卵嚢と開いた口の中が弱点';
      }
      // a hint the first time each move is seen (a guest's copy reads it off the node: puppetTick)
      hint(id) { const i = HI[id]; if (i === undefined) return; this.J.sig.scale.setScalar(2 + i); if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(HINTS[i][1]); }
      // an impact: shown here, and sent on to a guest through the node's scale
      ev(code) { this.evN = ((this.evN || 0) + 1) % 500; this.J.ev.scale.setScalar(1 + this.evN * 16 + code); this.evFx(code); }
      evFx(code) {
        const p = this.pos.clone(), f = this.fwd(), Pp = Pl();
        if (code === 1) { for (const s of [-1, 1]) { const q = p.clone().addScaledVector(f, 3.2).add(_v.set(-f.z * s * 1.8, 0, f.x * s * 1.8)).setY(0.2); G.fx.dust(q, UP, 0x6a5a48, 8); G.fx.debris(q, rockMat(this), 4, 0.2, 6); } G.sfx.explosion(p, 0.7); Pp.addShake(0.35); }
        else if (code === 2) { const q = p.clone().addScaledVector(f, 3.5).setY(1.4); G.fx.explosion(q, 2, 0x8a7050, { decal: false, noRing: true }); G.fx.debris(q, rockMat(this), 14, 0.3, 10); G.sfx.explosion(q, 1.3); G.sfx.breakObj && G.sfx.breakObj(q, 'stone'); Pp.addShake(0.7); }
        else if (code === 3) { G.fx.dust(p.clone().setY(0.3), UP, 0x5a4a38, 18); G.fx.debris(p.clone().setY(0.5), rockMat(this), 12, 0.28, 8); G.sfx.rumble && G.sfx.rumble(1.2, 0.8); Pp.addShake(0.4); }
        else if (code === 4) { G.fx.explosion(p.clone().setY(0.6), 3, 0x8a7050, { decal: false, noRing: true }); G.fx.debris(p.clone().setY(0.6), rockMat(this), 18, 0.32, 11); G.sfx.explosion(p, 1.5); G.sfx.monster(p, 'screech', 0.55, 1.1); Pp.addShake(0.8); }
        else if (code === 5) { G.fx.explosion(p.clone().setY(0.4), 2.6, 0x8a7050, { decal: false, noRing: true }); G.fx.dust(p.clone().setY(0.2), UP, 0x5a4a38, 20); G.sfx.explosion(p, 1.4); Pp.addShake(0.8); }
        else if (code === 6) { G.sfx.monster(p, 'screech', 0.42, 1.2); G.sfx.monster(p, 'chitter', 0.5, 1.0); }
        else if (code === 7) { G.fx.dust(p.clone().setY(0.4), UP, 0x5a4a38, 10); G.sfx.breakObj && G.sfx.breakObj(p, 'stone'); Pp.addShake(0.45); }
        else if (code === 8) { G.fx.dust(p.clone().setY(0.3), UP, 0x5a4a38, 12); G.sfx.stoneGrind && G.sfx.stoneGrind(p, 0.6); }
      }
      // (a guest's copy, every frame: what it is told through the nodes)
      puppetTick(dt) {
        this.t += dt;
        const kp = this._kPose, kn = this._kNodes;
        if (kp && kn) { if (!this._wi) this._wi = this.wn.map((o) => kn.indexOf(o.car)); this.wn.forEach((o, i) => { const a = kp[this._wi[i]]; if (a) o.car.position.set(a[1], a[2], a[3]); }); }
        const h = Math.round(this.J.sig.scale.x) - 2;
        if (h >= 0 && HINTS[h] && !this.seen[HINTS[h][0]]) { this.seen[HINTS[h][0]] = 1; G.ui.toastSmall(HINTS[h][1]); }
        const e = Math.round(this.J.ev.scale.x);
        if (this._ev === undefined) this._ev = e;
        else if (e !== this._ev) { this._ev = e; const code = (e - 1) % 16; if (code > 0) this.evFx(code); }
        this.pc.jaw = c01((this.J.jaws[0].rotation.y + 0.1) / 0.78);
      }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      headW(out) { return this.J.head.localToWorld((out || V()).set(0, -0.1, 1.0)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col) { C().explode(c.clone().setY(0.4), r, dmg * this.dmgScale, { enemy: true, attacker: this.main, color: col || 0x8a7050, knock: 6, shake: 0.4 }); }
      tg(a, o) { (a.tg || (a.tg = [])).push(o); return o; }
      end(cd) { this.act = null; this.cd = cd ?? [1.6, 1.35, 1.1][this.phase - 1] / this.speedK; }
      inArena(p, m) { const w = this.world; p.x = U.clamp(p.x, m, w.W - m); p.z = U.clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // a point on whole floor near p (none: p)
      onFloor(p) { if (floorOK(p.x, p.z)) return p; for (let i = 1; i < 30; i++) { const a = i * 2.4, r = 1 + i * 0.5, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (floorOK(x, z)) return p.set(x, p.y, z); } return p; }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 6; this.mv = 0; this.stomp = false;
        if (dt > 0) { this.vel.set((this.pos.x - this.lp.x) / dt, 0, (this.pos.z - this.lp.z) / dt); if (this.vel.lengthSq() > 900) this.vel.set(0, 0, 0); } this.lp.copy(this.pos);
        this.tickW(dt); this.tickRocks(dt);
        this.minions = this.minions.filter((e) => e.alive);
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt;
        this.watchSac();
        const curled = this.pc.curl > 0.5, intro = this.state === 'intro';
        this.main.invuln = this.headP.invuln = this.sacP.invuln = intro || this.hidden; this.ballP.invuln = this.hidden;
        this.main.untargetable = this.headP.untargetable = this.sacP.untargetable = curled || this.hidden;
        this.ballP.untargetable = !curled || this.hidden;
        this.coreP.untargetable = !(this.phase >= 3 && this.pc.ely > 0.3) || curled || this.hidden; this.coreP.invuln = this.coreP.untargetable;
        if (intro) this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'dazed') this.updDaze(dt);
        else if (this.state === 'flinch') this.updFlinch(dt);
        else if (!this.act) {
          if (this.phase < 3 && this.hp / this.maxHp <= PH[this.phase - 1]) this.beginShift(this.phase + 1);
          else {
            const dh = this.playerDistH();
            this.face(Pp.pos, dt, 1.8);
            const sp = SPEED[this.phase - 1] * this.speedK;
            if (dh > 8) { const l = dh || 1; this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, sp, dt, this.S.radius); this.mv = 1; }
            else if (dh < 4.5 && this.cd > 0.4) { const l = dh || 1; this.groundMove(-(Pp.pos.x - this.pos.x) / l, -(Pp.pos.z - this.pos.z) / l, sp * 0.5, dt, this.S.radius); this.mv = 0.6; }
            if (this.mv) this.walk = (this.walk || 0) + dt * 3.2 * this.speedK;
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (!this.act && this.state === 'fight') this.idlePose(dt);
        if (this.phase >= 3 && this.state !== 'shift') { this.ps.ely = Math.max(this.ps.ely, 0.55); this.ps.wing = Math.max(this.ps.wing, 0.5); }
        this.ps.hyw += this.lookAt(Pp);
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        gait(this, dt);
        anim(this, dt);
        this.J.vAc.scale.setScalar(this.acidOn ? 2 : 1);
        if (!(this.act && this.act.ring && this.act.ring.sr)) this.waveR = 0;
        this.showWave();
        this.updateHits();
        this.bar();
      }
      // the head turned after you while it can
      lookAt(Pp) { if (this.state === 'intro' && this.introT < 3.6) return 0; const want = Math.atan2(Pp.pos.x - this.pos.x, Pp.pos.z - this.pos.z); return U.clamp(U.wrapAngle(want - this.yaw), -0.55, 0.55) * (this.act ? 0.4 : 0.8); }
      idlePose() { const s = this.ps; s.ant = 0.2 + 0.2 * Math.sin(this.t * 0.8); if (this.phase >= 3) { s.ely = 0.55; s.wing = 0.5; } }
      showWave() { const wv = this.J.wave; wv.visible = this.waveR > 0; if (wv.visible) { this.root.updateMatrixWorld(true); wv.position.copy(this.waveC).setY(0.12); this.root.worldToLocal(wv.position); wv.rotation.set(0, -this.root.rotation.y, 0); wv.scale.setScalar(this.waveR / (this.root.scale.x || 1)); } }
      // the ring of shock running out from c (jump it)
      ringTick(a, dt, max) {
        const w = a.ring; if (!w || !w.sr) return;
        if (w.hold > 0) { w.hold -= dt * this.atkRate(); if (w.hold > 0) return; this.waveR = w.r; }   // (a breath between the blow and its ring: time to jump it)
        w.r += 13 * dt * this.atkRate(); this.waveR = w.r;
        const P = Pl(); this.runs(w, w.c, w.r, 13 * this.atkRate(), max || 16, VAR[this.vk].xtal, 1.6);
        this.area(() => { if (!w.hit && Math.abs(hd(P.pos, w.c) - w.r) < 0.8 && this.over(1.6) < 0.6) { w.hit = true; this.hit(DM.ring, 'aoe', w.c); P.vel.y = Math.max(P.vel.y, 4); } }, w, 0, { hit: false }, 0.6);
        if (Math.random() < 0.6) { const an = Math.random() * PI * 2; G.fx.dust(V(w.c.x + Math.cos(an) * w.r, 0.2, w.c.z + Math.sin(an) * w.r), UP, 0x6a5a48, 1); }
        if (w.r >= (max || 16)) { w.sr = null; this.waveR = 0; }
      }
      startRing(a, c) { a.ring = { r: 1.5, hit: false, sr: true, c: c.clone(), hold: 0.25 }; this.waveC.copy(c); this.waveR = 0; }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && !(a.minions && (this.minions.length >= 3 || this.eggs.some((e) => e.on))) && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.2 : 1) * (a.id === this.last2 ? 0.6 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last2 = this.last; this.last = pick.id;
        this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, pick), this) : Object.assign({ t: 0, step: 0 }, pick);
      }
      run(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) { this.cleanAct(a); this.end(); }
        } finally { G.fx.teleK = 1; }
      }
      cleanAct(a) { if (a && a.tg) for (const o of a.tg) G.fx.endTelegraph(o); this.hidden = false; this.buzz = 0; this.acidOn = false; if (this.yOff !== 0 && !(this.state === 'intro')) this.yOff = 0; }
      // the sac shot hard: she flinches (a wind-up is broken off)
      watchSac() {
        const now = this.t;
        while (this.sacLog.length && this.sacLog[0][0] < now - 2.5) this.sacLog.shift();
        let s = 0; for (const q of this.sacLog) s += q[1];
        if (s >= this.maxHp * FLINCH && this.state === 'fight' && !(this.flinchCd > now)) {
          const a = this.act;
          if (!a || a.t < (a.brk ?? 0.7)) { this.sacLog.length = 0; this.flinchCd = now + 6; if (a) { this.cleanAct(a); this.act = null; } this.state = 'flinch'; this.flT = 0; this.ev(6); }
        }
      }
      updFlinch(dt) {
        this.flT += dt; const s = this.ps, k = seg(this.flT, 0, 0.2) * (1 - seg(this.flT, 0.6, 1.0));
        Object.assign(s, { by: 0.35 * k, bp: -0.3 * k, ap: 0.6 * k, jaw: 0.9 * k, ant: 1, hp: -0.3 * k, br: 0.12 * Math.sin(this.flT * 20) * k });
        this.pr = 12;
        if (this.flT > 1.0) { this.state = 'fight'; this.cd = Math.max(this.cd, 0.6); }
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 大顎: up on her legs, the jaws thrown wide (the mouth open: shoot it), then a lunge and the jaws slammed shut in front of her
      // (back off or step aside). From phase 2 a second bite from the other side
      a_snap(a, dt) {
        const s = this.ps, W0 = Math.max(a.wind || 0, 0.95), LU = 0.2, n = this.phase >= 2 ? 2 : 1, B1 = W0 + LU + 0.2, W1 = 0.9;
        const i = n > 1 && a.t >= B1 ? 1 : 0, W = i ? W1 : W0, t = a.t - (i ? B1 : 0), sd = i ? -1 : 1;
        a.brk = W0;
        if (!a.tl) { a.tl = []; this.hint('snap'); G.sfx.attackWind(this.pos, true); }
        // (its warning: the very sector the jaws close on, from where the lunge ends, turning with it)
        const c = this.pos.clone().addScaledVector(this.fwd(), 11 * LU * 0.6).setY(0);
        if (!a.tl[i]) { a.tl[i] = G.fx.telegraph(c, 7.2, W + LU * 0.6, 0xff5030, [this.yaw, 0.99]); this.tg(a, a.tl[i]); if (i) G.sfx.monster(this.pos, 'chitter', 0.6, 1); } else if (t < W) { G.fx.teleMove(a.tl[i], c); a.tl[i].m.rotation.y = this.yaw; }
        if (t < W) {
          if (t < W * 0.75) this.face(Pl().pos, dt, 3);
          const k = seg(t, 0, W * 0.8);
          Object.assign(s, { by: 0.35 * k, bz: -0.5 * k, bp: -0.22 * k, byw: 0.18 * sd * k, hp: -0.35 * k, jaw: lerp(0.1, 1, k), ant: 1, fr: 0.25 * k, frx: 2.0, fry: 0.6, frz: 3.4, mw: 0.35 + 0.65 * k });
          this.pr = 7; return false;
        }
        const k = seg(t, W, W + LU);
        Object.assign(s, { by: lerp(0.35, -0.15, k), bz: lerp(-0.5, 1.1, k), bp: lerp(-0.22, 0.2, k), byw: -0.15 * sd * k, hp: lerp(-0.35, 0.25, k), jaw: k > 0.6 ? 0 : 1, ant: 1, mw: 0.6 });
        this.pr = 30;
        if (t < W + LU) { const f = this.fwd(); this.groundMove(f.x, f.z, 11 * this.atkRate(), dt, this.S.radius); }
        if (!a['h' + i] && k > 0.6) {
          a['h' + i] = true;
          const P = Pl(), f = this.fwd();
          G.sfx.swing && G.sfx.swing(true); G.sfx.breakObj && G.sfx.breakObj(this.headW(), 'stone');
          G.vfx.slash && G.vfx.slash(this.pos.clone().setY(1.2), f, 6.5, 2.4, 0xd8d0c0, { tilt: 0.1 * sd, dur: 0.12, r0: 3, cw: sd < 0 });
          this.each(a, i, {}, () => { const dh = this.playerDistH(), tx = (P.pos.x - this.pos.x) / (dh || 1), tz = (P.pos.z - this.pos.z) / (dh || 1); if (dh < 7.2 && f.x * tx + f.z * tz > 0.55 && P.pos.y < 2.8) { this.hit(DM.snap, 'melee', this.pos.clone()); P.vel.addScaledVector(f, 9); P.vel.y = Math.max(P.vel.y, 4); } });
        }
        return a.t > (n > 1 ? B1 + W1 : W0) + LU + 0.6;
      }
      // 突進: the front legs scrape, the head and the shield lowered like a ram, then down a lane at speed. Into a pillar or a wall: she
      // is dazed and stones come down from the roof about her (step aside of the lane; lead her into a pillar)
      a_charge(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, 1.0), SPD = 19, MAXL = 30;
        a.brk = W;
        if (!a.dir) {
          const P = Pl(); a.dir = P.pos.clone().sub(this.pos).setY(0); a.dir.normalize();
          a.yaw = Math.atan2(a.dir.x, a.dir.z);
          a.from = this.pos.clone(); let L = MAXL;
          const h = G.world.raycast ? G.world.raycast(V(a.from.x, 1.2, a.from.z), a.dir, MAXL, { bars: true }) : null; if (h && h.t < L) L = Math.max(4, h.t);
          a.to = a.from.clone().addScaledVector(a.dir, L); this.inArena(a.to, 2.6);
          this.tg(a, G.fx.teleLine(a.from, a.to, 6.0, W - a.t, 0xff4020)); this.hint('charge'); G.sfx.monster(this.pos, 'chitter', 0.5, 1); a.run = 0;
        }
        this.yaw += U.wrapAngle(a.yaw - this.yaw) * Math.min(1, dt * 7);
        if (a.t < W) {
          const sc = Math.sin(a.t * 16);
          Object.assign(s, { by: -0.35, bp: 0.2, hp: 0.32, jaw: 0.45, ant: -0.5, fr: 0.35 + 0.25 * sc, frx: 2.4, fry: 0.2, frz: 3.6, ap: 0.2 });
          if (Math.random() < dt * 12) G.fx.dust(this.pos.clone().addScaledVector(a.dir, 3.4).setY(0.2), UP, 0x6a5a48, 2);
          this.pr = 10; return false;
        }
        if (!a.done) {
          Object.assign(s, { by: -0.3, bp: 0.25, hp: 0.35, jaw: 0.5, ant: -0.8, ap: 0.15 });
          this.mv = 1; this.walk = (this.walk || 0) + dt * 12; this.pr = 10;
          const step = SPD * dt * this.atkRate(), before = this.pos.clone();
          const blocked = this.groundMove(a.dir.x, a.dir.z, SPD * this.atkRate(), dt, this.S.radius);
          a.run += hd(before, this.pos);
          const stopped = hd(before, this.pos) < step * 0.45; a.held = stopped ? (a.held || 0) + dt : 0;
          const P = Pl(); this.each(a, 0, { hitP: false }, () => { if (!a.hitP && this.playerDistH() < 3.4 && P.pos.y < 2.6) { a.hitP = true; this.hit(DM.charge, 'melee', this.pos.clone()); const side = (P.pos.x - this.pos.x) * a.dir.z - (P.pos.z - this.pos.z) * a.dir.x > 0 ? 1 : -1; P.vel.x += a.dir.z * 12 * side + a.dir.x * 6; P.vel.z += -a.dir.x * 12 * side + a.dir.z * 6; P.vel.y = Math.max(P.vel.y, 5); } });
          if (Math.random() < dt * 20) G.fx.dust(this.pos.clone().setY(0.2), UP, 0x6a5a48, 2);
          if ((blocked || stopped) && a.run > 1) { a.done = 'crash'; this.crash(); return true; }
          if (a.run >= hd(a.from, a.to) - 0.5 || a.held > 0.3) { // (held where it stood, before it had got going: over)
            a.done = 'miss';
            // the last phase: turned about and down a second lane
            if (this.phase >= 3 && !a.again) { this.act = Object.assign({ t: W * 0.45, step: 0 }, { id: 'charge', k: 'charge', onto: a.onto, again: true }); return false; }
          }
          return false;
        }
        const k = seg(a.t, a.missT || (a.missT = a.t), a.missT + 0.5);
        Object.assign(s, { by: -0.3 * (1 - k), bp: 0.3 * (1 - k) - 0.1 * k, jaw: 0.2 });
        if (k < 0.6) { this.groundMove(a.dir.x, a.dir.z, SPD * 0.5 * (1 - k), dt, this.S.radius); if (Math.random() < dt * 25) G.fx.dust(this.pos.clone().setY(0.2), UP, 0x6a5a48, 2); }
        return k >= 1 && a.t > a.missT + 0.7;
      }
      // the crash: dazed, the roof comes down about her
      crash() {
        this.ev(2); this.state = 'dazed'; this.dzT = 0; this.act = null;
        this.hint('rocks');
        const c = this.pos.clone(), P = Pl(), n = 6;
        for (let i = 0; i < n; i++) {
          const p = i === 0 ? P.pos.clone() : c.clone().add(V(U.rand(-9, 9), 0, U.rand(-9, 9)));
          this.inArena(p, 3); p.y = 0; this.onFloor(p);
          if (i > 0 && hd(p, c) < 3.5) continue;
          this.rock(p, 1.2 + i * 0.12);
        }
      }
      // a stone from the roof onto p in T seconds (its mark first)
      rock(p, T) {
        const H = 16, g = 2 * H / (T * T); p.y = this.landY(p, 99);
        this.mark(p, 1.9, T * (G.fx.teleK || 1), 0xff4020); // (T: real seconds, as the stone falls)
        const rm = rockMat(this);
        const v = { c: p, t: 0, T, H }; (this.rk || (this.rk = [])).push(v);
        C().spawnProjectile({ kind: 'boulder', pos: V(p.x, p.y + H, p.z), vel: V(0, 0, 0), grav: g, owner: 'enemy', dmg: DM.rock * this.dmgScale, explode: 1.9, radius: 0.7, life: T + 0.6, attacker: this.main, info: { color: 0x8a7a60 },
          onEnd: (q) => { v.end = true; v.q = q.pos.clone(); G.fx.debris(q.pos.clone().setY(p.y + 0.4), rm, 8, 0.25, 7); G.fx.dust(q.pos.clone().setY(p.y + 0.2), UP, 0x6a5a48, 6); } });
      }
      // (and whoever they come down by, over the blast where they land. One that has met somebody has burst there: on a head it is too far from
      // their feet for its blast, and strikes them by itself)
      tickRocks(dt) {
        if (!this.rk || !this.rk.length) return; const P = Pl();
        for (const v of this.rk) { v.t += dt; if (!v.end && v.t < v.T) this.downOn(v, v.c, 1.9, v.c.y + v.H * (1 - v.t * v.t / (v.T * v.T)) - 0.7, { up: 3.6, top: v.H }, () => this.hit(DM.rock, 'aoe', v.c)); }
        for (const v of this.rk) if (v.q && v.q.y > v.c.y + 1) this.area(() => { const y = v.q.y - P.pos.y; if (!v.air && hd(P.pos, v.q) < 1.2 && y > 0 && y < 3.2 && P.pos.distanceTo(v.q) >= 2.3) { v.air = true; this.hit(DM.rock, 'aoe', v.q); } }, v, 0, { air: false });
        this.rk = this.rk.filter((v) => !v.end && v.t < v.T);
      }
      updDaze(dt) {
        this.dzT += dt; const s = this.ps, k = seg(this.dzT, 0, 0.35), up = seg(this.dzT, DAZE - 0.5, DAZE);
        Object.assign(s, { by: -0.75 * k * (1 - up), bp: (0.35 * k - 0.1) * (1 - up), br: 0.15 * Math.sin(this.dzT * 3) * (1 - up), hp: 0.45 * (1 - up), jaw: 0.7 * (1 - up), ant: -0.9 * (1 - up), tuck: 0.25 * k * (1 - up), mw: 0.8 });
        this.pr = 7;
        if (Math.random() < dt * 5) G.fx.sparks(this.headW().setY(3.2), null, 2, 0xfff0a0, 2);
        if (this.atGate()) this.state = 'fight'; // (it changes at once)
        else if (this.dzT >= DAZE) { this.state = 'fight'; this.recover(1.0); }
      }
      // 結晶の柱: reared up on her hind legs, the front legs stamped down, and crystals burst up out of the floor in a lane towards you
      // (in two more lanes from phase 2: step out of them)
      a_spikes(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, 0.95), DN = 0.16, nL = this.phase >= 3 ? 3 : this.phase >= 2 ? 2 : 1, N = this.phase >= 3 ? 10 : 8, GAP = 1.9;
        a.brk = W;
        if (!a.lanes) {
          const P = Pl(), d0 = a.yaw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), offs = nL === 1 ? [0] : nL === 2 ? [-0.22, 0.22] : [-0.42, 0, 0.42];
          a.lanes = offs.map((o) => { const d = V(Math.sin(d0 + o), 0, Math.cos(d0 + o)), from = this.pos.clone().addScaledVector(d, 3.2), to = from.clone().addScaledVector(d, (N - 1) * GAP); this.tg(a, G.fx.teleLine(from, to, 2.8, W + DN, 0xff4020)); return { d, from }; });
          this.hint('spikes'); G.sfx.attackWind(this.pos, true); G.sfx.monster(this.pos, 'screech', 0.5, 0.8);
        }
        this.yaw += U.wrapAngle(a.yaw - this.yaw) * Math.min(1, dt * 6);
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.85);
          Object.assign(s, { by: 0.9 * k, bz: -0.4 * k, bp: -0.5 * k, hp: -0.2 * k, jaw: 0.5 * k, ant: 1, ap: -0.3 * k, fr: k, frx: 1.8, fry: 2.2 + 0.4 * k, frz: 2.6, gl: 1 + 1.2 * k });
          this.pr = 6; return false;
        }
        const k = seg(a.t, W, W + DN);
        Object.assign(s, { by: lerp(0.9, -0.35, k), bz: lerp(-0.4, 0.3, k), bp: lerp(-0.5, 0.25, k), hp: 0.2, jaw: 0.4, ant: 0.5, fr: 1 - k, frx: 1.8, fry: 2.6, frz: 2.6, gl: 2.2 - k });
        this.pr = k < 1 ? 35 : 8; this.stomp = true;
        if (k >= 1 && !a.down) { a.down = a.t; this.ev(1); }
        if (a.down) {
          const P = Pl();
          for (const L of a.lanes) {
            L.i = L.i || 0;
            while (L.i < N && a.t >= a.down + L.i * 0.075) {
              const c = L.from.clone().addScaledVector(L.d, L.i * GAP); L.i++;
              if (!floorOK(c.x, c.z) || c.x < 1 || c.z < 1 || c.x > this.world.W - 1 || c.z > (this.world.arenaD || this.world.D) - 1) continue;
              c.y = this.landY(c); this.spike(c, U.rand(0, PI * 2), 1 + U.rand(-0.1, 0.15), 1.6);
              this.area(() => { if (!a.hitP && hd(P.pos, c) < 1.55 && this.over() < 2.2) { a.hitP = true; this.hit(DM.spike, 'aoe', c); P.vel.y = Math.max(P.vel.y, 7); } }, a, 0, { hitP: false });
            }
          }
        }
        return a.down && a.t > a.down + N * 0.075 + 0.7;
      }
      spike(c, ry, sz, life) { const o = this.spikes.find((q) => !q.on) || this.spikes.reduce((m, q) => (q.t > m.t ? q : m)); o.on = 1; o.t = 0; o.life = life; o.sz = sz; setW(o, c.x, c.y, c.z, ry, 0.001); return o; }
      // (the host's: the crystals grow, stand and go; the eggs, the mound)
      tickW(dt) {
        for (const o of this.spikes) {
          if (!o.on) continue;
          o.t += dt; const k = seg(o.t, 0, 0.12) * (1 - seg(o.t, o.life, o.life + 0.25));
          o.car.scale.setScalar(Math.max(0.001, o.sz * k));
          if (o.t > o.life + 0.25 || !floorOK(o.car.position.x, o.car.position.z)) { o.on = 0; o.car.scale.setScalar(0.001); }
        }
        for (const e of this.eggs) this.tickEgg(e, dt);
      }
      // 結晶の礫: hunched, the crystals of her back flare, and shards fly off them at you in fans (strafe between, or behind a pillar)
      a_shards(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, 0.85), nV = this.phase >= 2 ? 4 : 3, GAP = 0.42;
        a.brk = W;
        if (!a.hn) { a.hn = 1; this.hint('shards'); G.sfx.chime && G.sfx.chime(this.pos); }
        const k = seg(a.t, 0, W);
        Object.assign(s, { by: -0.2 * k, bp: 0.15 * k, ely: 0.14 * k + (this.phase >= 3 ? 0.4 : 0), hp: -0.1, ant: 0.6, gl: 1 + 2 * k, jaw: 0.2 });
        this.face(Pl().pos, dt, 2.2);
        if (a.t < W) { if (Math.random() < dt * 10) G.fx.sparks(this.J.ely[0].x.localToWorld(V(0.7, 1.5, -1.6)), null, 1, VAR[this.vk].xtal, 2); this.pr = 6; return false; }
        while ((a.step || 0) < nV && a.t >= W + (a.step || 0) * GAP) {
          const i = a.step = (a.step || 0) + 1, P = Pl(), n = a.n || 4, spr = a.spread || 0.3;
          const from = (i % 2 ? this.J.ely[0] : this.J.ely[1]).x.localToWorld(V(i % 2 ? 0.75 : -0.75, 1.9, -1.6));
          const aim = P.chestPos().addScaledVector(P.vel, 0.25), base = aim.sub(from).normalize();
          for (let j = 0; j < n; j++) { const off = (j - (n - 1) / 2) * spr * 2 / Math.max(1, n - 1) + (i % 2 ? 0.08 : -0.08), d = base.clone().applyAxisAngle(UP, off); C().spawnProjectile({ kind: 'icespear', pos: from.clone(), vel: d.multiplyScalar(24), owner: 'enemy', dmg: DM.shard * this.dmgScale, radius: 0.35, life: 3, attacker: this.main }); }
          G.fx.sparks(from, null, 8, VAR[this.vk].xtal, 4); G.sfx.ice ? G.sfx.ice(from) : G.sfx.chime && G.sfx.chime(from); s.by -= 0.1;
        }
        return a.t > W + nV * GAP + 0.4;
      }
      // 酸: the head thrown back, the throat filling with acid (the mouth glows green), then gobs spat in arcs that burst into pools
      // (leave the marks; the pools stay a while)
      a_acid(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, 0.9), n = this.phase >= 2 ? 5 : 3;
        a.brk = W; this.acidOn = true;
        if (!a.hn) { a.hn = 1; this.hint('acid'); G.sfx.monster(this.pos, 'hiss', 0.7, 1); }
        if (a.t < W) {
          this.face(Pl().pos, dt, 2.4);
          const k = seg(a.t, 0, W);
          Object.assign(s, { by: 0.3 * k, bz: -0.3 * k, bp: -0.25 * k, hp: -0.55 * k, jaw: 0.65 * k, ant: 0.8, mw: 0.4 + 0.6 * k, ap: -0.15 * k });
          this.pr = 6; return false;
        }
        const k = seg(a.t, W, W + 0.18);
        Object.assign(s, { by: 0.3 - 0.4 * k, bz: -0.3 + 0.6 * k, bp: -0.25 + 0.4 * k, hp: -0.55 + 0.75 * k, jaw: 0.7, ant: 0.8, mw: 1 });
        this.pr = 22;
        if (!a.spat && k > 0.5) {
          a.spat = true; a.land = [];
          const P = Pl(), from = this.headW(), aim = P.pos.clone().addScaledVector(P.vel, 0.5).setY(0), dir = aim.clone().sub(this.pos).setY(0).normalize(), side = V(-dir.z, 0, dir.x);
          for (let i = 0; i < n; i++) {
            const t = aim.clone().addScaledVector(side, (i - (n - 1) / 2) * 3.1 + U.rand(-0.4, 0.4)).addScaledVector(dir, U.rand(-1.8, 1.8) + (i % 2 ? 1.2 : -0.6));
            this.inArena(t, 3); t.y = 0; this.onFloor(t); t.y = this.landY(t);
            const T = U.clamp(hd(from, t) / 19, 0.7, 1.35), g = 18, vel = V((t.x - from.x) / T, (t.y - from.y + 0.5 * g * T * T) / T, (t.z - from.z) / T);
            const dps = DM.acidDps * this.dmgScale;
            C().spawnProjectile({ kind: 'acid', pos: from.clone(), vel, grav: g, owner: 'enemy', dmg: DM.acid * this.dmgScale, explode: 2.1, radius: 0.45, life: T + 0.6, attacker: this.main, info: { color: 0x9ad040 },
              onEnd: (q) => { if (q.pos.y < -1) return; const [c, r] = BS.poolAt(q.pos, 2.2); c.y += 0.05; C().zone(c, r, 5, 'acid', dps, { enemy: true, flat: true }); } });
            a.land.push({ c: t, T: a.t + T * this.atkRate(), done: false });
            this.tg(a, this.mark(t, 2.3, T * this.atkRate(), 0xa8e040));
          }
          G.sfx.spit && G.sfx.spit(from); G.fx.smoke(from, 6, 0.8, 0x9ad040, 0.4, 0.6);
        }
        if (a.land) for (const l of a.land) if (!l.done && a.t >= l.T) l.done = true;
        return a.land && a.land.every((l) => l.done) && a.t > W + 0.6;
      }
      // 産卵: the sac raised, the tube out, eggs laid about her one by one; each hatches a young one a few seconds later unless shot
      a_eggs(a, dt) {
        const s = this.ps, W = a.wind || 0.9, n = this.phase >= 3 ? 4 : 3, GAP = 0.3;
        a.brk = W;
        if (!a.hn) { a.hn = 1; this.hint('eggs'); G.sfx.monster(this.pos, 'chitter', 0.45, 1); }
        const k = seg(a.t, 0, W);
        Object.assign(s, { by: 0.25 * k, bp: 0.2 * k, ap: 0.75 * k, ov: k, hp: 0.15, ant: 0.3, jaw: 0.3 });
        this.pr = 5;
        if (a.t < W) return false;
        while ((a.step || 0) < n && a.t >= W + (a.step || 0) * GAP) {
          a.step = (a.step || 0) + 1;
          const e = this.eggs.find((q) => !q.on); if (!e) { a.step = n; break; }
          const from = this.J.ovi.localToWorld(V(0, 0, -0.6)), back = this.fwd().negate(), side = V(-back.z, 0, back.x), sd = (a.step % 2 ? 1 : -1) * (1 + Math.floor((a.step - 1) / 2) * 0.8);
          const to = this.pos.clone().addScaledVector(back, U.rand(6, 9)).addScaledVector(side, sd * U.rand(2.5, 4)); this.inArena(to, 3); to.y = 0; this.onFloor(to);
          this.layEgg(e, from, to);
          s.ap += 0.15; G.sfx.monster(from, 'gurgle', 0.8, 0.8);
        }
        return a.step >= n && a.t > W + n * GAP + 0.5;
      }
      layEgg(e, from, to) {
        e.on = 1; e.t = 0; e.from = from.clone(); e.to = to.clone();
        const p = e.p; p.maxHp = Math.max(30, Math.round(this.maxHp * EGG_HP)); p.hp = p.maxHp; p.untargetable = false; p.invuln = false;
        setW(e.w, from.x, from.y, from.z, Math.random() * PI, 0.9);
      }
      tickEgg(e, dt) {
        if (!e.on) return;
        e.t += dt; const w = e.w, FL = 0.6;
        if (e.t < FL) { const k = e.t / FL; w.car.position.copy(e.from).lerp(e.to, k); w.car.position.y = lerp(e.from.y, 0, k) + Math.sin(k * PI) * 2.2; w.car.scale.setScalar(0.9); }
        else { w.car.position.copy(e.to); const k = c01((e.t - FL) / (HATCH - FL)), pul = 1 + 0.05 * Math.sin(e.t * (4 + k * 14)) * (0.3 + k); w.car.scale.setScalar(pul); w.car.rotation.y += Math.sin(e.t * 9) * 0.02 * k; }
        if (e.p.hp <= 0) { this.dropEgg(e, false); return; }
        if (e.t >= HATCH) this.dropEgg(e, true);
      }
      dropEgg(e, hatch) {
        e.on = 0; e.p.untargetable = true; e.p.invuln = true; setW(e.w, e.w.car.position.x, 0, e.w.car.position.z, 0, 0.001);
        if (!hatch || this.minions.length >= 4) return;
        const def = G.ENEMY_BY_ID.ff_orebeetle; if (!def) return;
        const p = e.to.clone();
        const m = G.enemies.spawn(def, Math.max(1, this.level - 2), p, { hpMul: 0.7 * (G.Run.bossHpMul ? G.Run.bossHpMul(G.game.area || 1) : 1), noLoot: true });
        if (m) { m.noLoot = true; m.state = 'chase'; this.minions.push(m); }
        G.sfx.monster(p, 'chitter', 0.9, 0.8);
      }
      // 転がり: curled up into a ball of rock and rolled at you down a lane, off the walls and on again (step aside of each lane)
      a_roll(a, dt) {
        const s = this.ps, CU = 0.7, AIM = 0.8, SPD = 17, n = this.phase >= 3 ? 3 : 2;
        a.brk = CU;
        if (a.t < CU) {
          const k = seg(a.t, 0, CU);
          Object.assign(s, { by: -0.6 * k, bp: 0.45 * k, hp: 0.6 * k, ap: -0.5 * k, tuck: k, ant: -1, jaw: 0, curl: a.t > CU * 0.7 ? 1 : 0 });
          if (!a.hn) { a.hn = 1; this.hint('roll'); this.ev(8); }
          this.pr = 7; return false;
        }
        if (a.unT !== undefined) {
          const k = seg(a.t, a.unT, a.unT + 0.7);
          Object.assign(s, { curl: k > 0.25 ? 0 : 1, tuck: 1 - k, by: -0.6 * (1 - k), ant: k * 0.5 });
          if (k > 0.25 && !a.opened) { a.opened = true; this.placeFeet(); this.ev(8); }
          return k >= 1;
        }
        Object.assign(s, { curl: 1, tuck: 1, by: -0.6, ant: -1 });
        if (!a.leg) a.leg = { i: 0, t: 0 };
        const L = a.leg; L.t += dt * this.atkRate();
        if (L.t < AIM) {
          if (!L.dir) {
            const P = Pl(); L.dir = P.pos.clone().sub(this.pos).setY(0).normalize(); L.from = this.pos.clone(); let len = 32;
            const h = G.world.raycast ? G.world.raycast(V(L.from.x, 1.5, L.from.z), L.dir, len, { bars: true }) : null; if (h && h.t < len) len = Math.max(3, h.t);
            // (the lane goes on to where its front comes, past the middle of it: brought up short by a ledge, it still strikes one at the edge)
            L.to = L.from.clone().addScaledVector(L.dir, len); this.inArena(L.to, 2.6); L.run = 0;
            this.tg(a, G.fx.teleLine(L.from, L.to.clone().addScaledVector(L.dir, 2.6), 5.4, AIM, 0xff4020)); G.sfx.stoneGrind && G.sfx.stoneGrind(this.pos, 0.5);
          }
          this.yaw += U.wrapAngle(Math.atan2(L.dir.x, L.dir.z) - this.yaw) * Math.min(1, dt * 8);
          this.rollA = (this.rollA || 0) + dt * (2 + 9 * seg(L.t, AIM * 0.4, AIM)); if (L.t > AIM * 0.4 && Math.random() < dt * 18) G.fx.dust(this.pos.clone().addScaledVector(L.dir, -2).setY(0.2), UP, 0x6a5a48, 1); return false;   // (it spins up on the spot before it is let go)
        }
        const step = SPD * dt * this.atkRate(), before = this.pos.clone();
        const blocked = this.groundMove(L.dir.x, L.dir.z, SPD * this.atkRate(), dt, 2.3);
        const moved = hd(before, this.pos); L.run += moved; this.rollA = (this.rollA || 0) + moved / 2.25;
        if (Math.random() < dt * 25) G.fx.dust(this.pos.clone().setY(0.2), UP, 0x6a5a48, 2);
        const P = Pl(); this.each(L, 0, { hitP: false }, () => { if (!L.hitP && this.playerDistH() < 3.1 && P.pos.y < 3.3) { L.hitP = true; this.hit(DM.roll, 'melee', this.pos.clone()); P.vel.addScaledVector(L.dir, 10); P.vel.y = Math.max(P.vel.y, 6); } });
        if ((blocked || moved < step * 0.45 || L.run >= hd(L.from, L.to) - 0.3) && L.t > AIM + 0.1) {
          this.ev(7);
          if (L.i + 1 < n) { a.leg = { i: L.i + 1, t: 0 }; return false; }
          a.unT = a.t;
        }
        return false;
      }
      // 潜行: nose down into the floor, a ridge of rubble runs at you under it, then she bursts up where it stops (leave the mark;
      // the ring of the burst: jump it)
      a_burrow(a, dt) {
        const s = this.ps, DIG = 1.1, CH = 2.3, MK = 1.2, UPT = 0.28;
        a.brk = DIG;
        if (a.t < DIG) {
          const k = seg(a.t, 0, DIG);
          Object.assign(s, { bp: 0.9 * k, hp: 0.5 * k, by: -0.4 * k, jaw: 0.6, ant: -0.8, fr: 0.6 + 0.4 * Math.sin(a.t * 18), frx: 1.4, fry: -1.2, frz: 2.6 });
          this.yOff = -3.2 * seg(a.t, DIG * 0.35, DIG);
          if (!a.dug && a.t > DIG * 0.3) { a.dug = true; this.ev(3); this.hint('burrow'); }
          if (Math.random() < dt * 14) G.fx.dust(this.pos.clone().setY(0.2), UP, 0x5a4a38, 3);
          this.pr = 6; return false;
        }
        this.hidden = true; this.yOff = -5;
        const m = this.mound;
        if (a.t < DIG + CH) {
          if (!a.mOn) { a.mOn = 1; setW(m, this.pos.x, 0, this.pos.z, 0, 1); }
          const P = Pl(), d = P.pos.clone().sub(this.pos).setY(0), L = d.length();
          if (L > 0.3) { const sp = 9.5 * this.atkRate() * dt; this.pos.addScaledVector(d.normalize(), Math.min(L, sp)); this.inArena(this.pos, 3); this.groundMove(0, 0, 0, dt, this.S.radius); }
          setW(m, this.pos.x, 0, this.pos.z, this.t * 0.7, 0.9 + 0.1 * Math.sin(this.t * 12));
          if (Math.random() < dt * 16) G.fx.dust(this.pos.clone().setY(0.3), UP, 0x5a4a38, 3);
          if (Math.random() < dt * 3) Pl().addShake(0.12);
          return false;
        }
        if (!a.mark) { a.mark = this.onFloor(this.pos.clone()); this.pos.copy(a.mark); this.tg(a, this.mark(a.mark, 3.8, MK, 0xff4020, 2.6)); G.sfx.rumble && G.sfx.rumble(MK, 0.9); }
        if (a.t < DIG + CH + MK) { const q = seg(a.t, DIG + CH, DIG + CH + MK); setW(m, this.pos.x, 0, this.pos.z, this.t, 1.0 + 0.3 * q + (0.05 + 0.06 * q) * Math.sin(this.t * 30)); if (Math.random() < dt * 14 * q) G.fx.dust(this.pos.clone().setY(0.3), UP, 0x5a4a38, 2); return false; }   // (the mound swells and shakes till it breaks)
        // up
        const k = seg(a.t, DIG + CH + MK, DIG + CH + MK + UPT);
        this.hidden = false; this.yOff = lerp(-4.5, 0, k);
        if (!a.up) { a.up = true; setW(m, this.pos.x, 0, this.pos.z, 0, 0.001); this.face(Pl().pos, 1, 99); this.placeFeet(); this.ev(4); this.startRing(a, this.pos.clone().setY(0)); const P = Pl(); this.area(() => { if (hd(P.pos, this.pos) < 3.9 && P.pos.y < 2.7) { this.hit(DM.erupt, 'aoe', this.pos.clone()); P.vel.y = Math.max(P.vel.y, 9); P.vel.addScaledVector(P.pos.clone().sub(this.pos).setY(0).normalize(), 7); } }); }
        Object.assign(s, { bp: lerp(-0.7, 0, seg(a.t, DIG + CH + MK + UPT, DIG + CH + MK + UPT + 0.6)), hp: -0.4, jaw: 1, ant: 1, by: 0.4 * (1 - seg(a.t, DIG + CH + MK + UPT, DIG + CH + MK + UPT + 0.6)) });
        this.pr = 14;
        this.ringTick(a, dt);
        return a.t > DIG + CH + MK + UPT + 0.8 && !(a.ring && a.ring.sr);
      }
      // 飛びかかり: the wing cases thrown open, the wings out, up into the air, over you, and down (leave the mark; jump its ring)
      a_dive(a, dt) {
        const s = this.ps, OP = 0.6, UPT = 0.8, FLY = 1.3, LOCK = 1.0, DN = 0.24, HY = a.arc ?? (a.arc = BS.arcOf(this, this.pos, Pl().pos.clone().setY(0), 7.5));
        a.brk = OP;
        Object.assign(s, { ely: 1, wing: 1, ant: 1, jaw: 0.4 });
        this.buzz = a.t > OP * 0.6 ? 1 : 0;
        if (a.t < OP) { const k = seg(a.t, 0, OP); Object.assign(s, { by: -0.3 * k, bp: 0.1 }); if (!a.hn) { a.hn = 1; this.hint('dive'); G.sfx.monster(this.pos, 'buzz', 0.6, 1); } this.pr = 8; return false; }
        if (a.t < OP + UPT) { const k = seg(a.t, OP, OP + UPT); this.yOff = HY * k; Object.assign(s, { tuck: 0.8 * k, bp: -0.15 * k, ap: -0.3 * k }); if (!a.lift) { a.lift = true; G.fx.dust(this.pos.clone().setY(0.2), UP, 0x5a4a38, 16); G.sfx.whoosh(0.8, 0.8); } return false; }
        Object.assign(s, { tuck: 0.8, bp: -0.1, ap: -0.3 });
        const P = Pl();
        if (a.t < OP + UPT + FLY) {
          const d = P.pos.clone().sub(this.pos).setY(0), L = d.length();
          if (L > 0.2) { this.pos.addScaledVector(d.normalize(), Math.min(L, 14 * this.atkRate() * dt)); this.inArena(this.pos, 3); }
          this.face(P.pos, dt, 3); this.yOff = HY + Math.sin(a.t * 6) * 0.25;
          if (Math.random() < dt * 4) G.sfx.monster(this.pos, 'buzz', 0.6, 0.5);
          return false;
        }
        if (!a.mark) { a.mark = this.onFloor(this.pos.clone().setY(0)); this.pos.copy(a.mark); this.tg(a, this.mark(a.mark, 4.3, LOCK + DN, 0xff4020, 2.6)); G.sfx.attackWind(this.pos, true); }
        if (a.t < OP + UPT + FLY + LOCK) { this.yOff = HY + 0.6 * seg(a.t, OP + UPT + FLY, OP + UPT + FLY + LOCK); Object.assign(s, { bp: -0.35, hp: -0.3, jaw: 1 }); return false; }
        const k = c01((a.t - OP - UPT - FLY - LOCK) / DN);
        this.yOff = (HY + 0.6) * (1 - k * k); Object.assign(s, { bp: 0.25, tuck: 0.8 * (1 - k), jaw: 1 }); this.pr = 20;
        if (k >= 1 && !a.down) {
          a.down = true; this.yOff = 0; this.placeFeet(); this.ev(5); this.startRing(a, this.pos.clone().setY(0));
          this.area(() => { if (hd(P.pos, this.pos) < 4.3 && P.pos.y < 2.7) { this.hit(DM.dive, 'aoe', this.pos.clone()); P.vel.y = Math.max(P.vel.y, 7); P.vel.addScaledVector(P.pos.clone().sub(this.pos).setY(0).normalize(), 9); } });
          for (let i = 0; i < 7; i++) { const an = i / 7 * PI * 2 + this.yaw, c = this.pos.clone().add(V(Math.sin(an) * 5.4, 0, Math.cos(an) * 5.4)); if (floorOK(c.x, c.z)) this.spike(c, an, 0.85, 1.4); }
        }
        if (a.down) { Object.assign(s, { by: -0.5 * (1 - seg(a.t, a.dT || (a.dT = a.t), a.dT + 0.9)), bp: 0.2, jaw: 0.3, ely: this.phase >= 3 ? 0.55 : 0, wing: this.phase >= 3 ? 0.5 : 0 }); this.buzz = 0; this.ringTick(a, dt); }
        return a.down && a.t > a.dT + 1.0 && !(a.ring && a.ring.sr);
      }

      // ---------------------------------------------------------------- the change of phase
      // phase 2: she rears and screams, the crystals of her back grow, the roof comes down. Phase 3: the wing cases burst open and
      // stand apart, the wings out, the soft back showing
      beginShift(ph) {
        this.phase = ph; this.state = 'shift'; this.shT = 0; this.act = null;
        this.speedK = ph >= 3 ? 1.2 : 1.08;
        G.ui.toast(ph >= 3 ? `🪲 ${this.def.name}の殻が割れて羽が出た` : `💎 ${this.def.name}の背の結晶が育った`, 'warn');
        this.ev(6); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT, k1 = seg(t, 0, 0.7), k2 = seg(t, 1.5, 1.7);
        Object.assign(s, { by: 0.8 * k1 * (1 - k2) - 0.3 * k2, bp: -0.45 * k1 * (1 - k2) + 0.2 * k2, hp: -0.4 * k1, jaw: k1, ant: 1, fr: k1 * (1 - k2), frx: 1.9, fry: 2.6, frz: 2.4, gl: 1 + 2 * k1, ap: -0.3 * k1 });
        this.pr = k2 > 0 && k2 < 1 ? 30 : 6;
        if (this.phase === 2) this.xs = 1 + 0.35 * seg(t, 0.6, 1.5);
        if (this.phase >= 3) { const k3 = seg(t, 0.9, 1.3); s.ely = 0.55 + 0.45 * k3 * (1 - seg(t, 2.0, 2.6)); s.wing = k3; this.buzz = t > 1.2 && t < 2.2 ? 1 : 0; if (!this.shB && t > 0.95) { this.shB = true; const p = this.pos.clone().setY(2.6); G.fx.explosion(p, 2.4, 0xd08040, { decal: false }); G.fx.debris(p, rockMat(this), 16, 0.3, 9); G.sfx.breakObj && G.sfx.breakObj(p, 'stone'); } }
        if (!this.shS && t > 1.7) {
          this.shS = true; this.ev(1);
          if (this.phase === 2) { this.hint('rocks'); const w = this.world, P = Pl(); for (let i = 0; i < 7; i++) { const p = i === 0 ? P.pos.clone() : V(U.rand(6, w.W - 6), 0, U.rand(6, (w.arenaD || w.D) - 6)); p.y = 0; this.onFloor(p); this.rock(p, 1.3 + i * 0.15); } }
        }
        if (t > 2.8) { this.state = 'fight'; this.shS = false; this.shB = false; this.buzz = 0; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the beginning: what looked like a seam of ore at the back of the
      // hall stirs - the crystals light one after another, the rock slides off, the legs unfold, the head comes up and she screams
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl();
        const kR = seg(t, 2.4, 3.8), kH = seg(t, 3.6, 4.4);
        if (t < 3.6) this.face(Pp.pos, dt, 0.25); else this.face(Pp.pos, dt, 1.5);
        this.yOff = -0.45 * (1 - kR);
        Object.assign(s, { by: lerp(-1.05, 0, kR), tuck: 1 - kR, bp: 0.15 * (1 - kR), hp: lerp(0.55, -0.35, kH) + 0.35 * seg(t, 4.6, 5.3), ant: lerp(-1, 1, kH), jaw: kH * (1 - seg(t, 4.8, 5.3)) + 0.08, gl: lerp(0.12, 1, seg(t, 1.3, 2.7)) + 1.2 * Math.max(0, Math.sin(PI * c01((t - 2.4) / 0.6))) });
        this.pr = 4;
        if (t < 3.9) setW(this.mound, this.pos.x, 0, this.pos.z, this.yaw + 0.3, 2.1 * (1 - seg(t, 2.6, 3.9)) + 0.001);
        if (t < 2.4 && Math.random() < dt * 6) G.fx.dust(this.pos.clone().add(V(U.rand(-3, 3), 2.5, U.rand(-3, 3))), V(0, -1, 0), 0x6a5a48, 2);
        if (!this.iS0 && t > 1.3) { this.iS0 = true; G.sfx.chime && G.sfx.chime(this.pos); G.sfx.rumble && G.sfx.rumble(1.5, 0.6); }
        if (!this.iS1 && t > 2.5) { this.iS1 = true; this.ev(3); }
        if (t > 2.5 && t < 3.8 && Math.random() < dt * 10) G.fx.debris(this.pos.clone().add(V(U.rand(-2.5, 2.5), 2, U.rand(-3, 3))), rockMat(this), 2, 0.25, 4);
        if (!this.iS2 && t > 4.0) { this.iS2 = true; this.ev(6); Pp.addShake(0.5); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 3.8) this.placeFeetIfFar();
        if (t > 5.4) { this.state = 'fight'; this.yOff = 0; this.cd = 1.0; setW(this.mound, 0, 0, 0, 0, 0.001); }
      }
      placeFeetIfFar() { if (!this._pf) { this._pf = true; this.placeFeet(); } }

      // ---------------------------------------------------------------- the fall: her legs give, she goes over on her back, the legs
      // draw in and kick, and the crystals cloud and go dark
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps;
        if (!this.dS) { this.dS = true; this.dSide = Math.random() < 0.5 ? 1 : -1; this.placeFeet(); G.sfx.monsterDie && G.sfx.monsterDie(this.pos, 'chitter', 0.5); this.yOff = 0; this.hidden = false; this.waveR = 0; for (const o of this.wn) setW(o, o.car.position.x, 0, o.car.position.z, 0, 0.001); for (const e of this.eggs) { e.on = 0; e.p.untargetable = true; } }
        Object.assign(s, POSE0);
        const k1 = seg(t, 0, 0.7), k2 = seg(t, 0.7, 1.9), dim = 1 - seg(t, 1.6, 3.8);
        Object.assign(s, { by: -0.7 * k1 * (1 - k2) + 0.15 * k2, bp: 0.3 * k1 * (1 - k2), br: this.dSide * PI * k2, hp: 0.4, jaw: 0.9 * (1 - seg(t, 2.5, 3.5)), ant: -1 * k2, tuck: seg(t, 0.5, 1.4), ely: 0.2 * k2, gl: Math.max(0.03, dim), mw: 0.35 * dim });
        this.twitch = k2 * (1 - seg(t, 2.5, 4.2));
        if (!this.dT1 && t > 1.6) { this.dT1 = true; this.ev(7); G.fx.dust(this.pos.clone().setY(0.3), UP, 0x5a4a38, 18); }
        this.J.vDim.scale.setScalar(Math.max(0.01, dim));
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 5; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 4.6) {
          this._disp = true;
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      // (both sides, every frame: what is laid out from the nodes)
      updateHits() {
        placeW(this);
        this.look();
        super.updateHits();
      }
      look() {
        const J = this.J; if (!J) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        this.ringAt(0, J.wave, J.wave.visible ? J.wave.scale.x * this.root.scale.x : 0, VAR[this.vk].xtal, 0.8, 16);
        const v = VAR[this.vk], M = this.M, gl = J.vGl.scale.x, dim = J.vDim.scale.x, pul = 0.9 + 0.1 * Math.sin(this.t * 2.6);
        M.xtal.emissiveIntensity = 0.95 * gl * pul * dim; M.glow.opacity = Math.min(0.6, 0.2 * gl * dim);
        if (dim < 0.99) M.xtal.color.setHex(v.xb).lerp(_c.set(0x4a4a4a), 1 - dim);
        M.eye.emissiveIntensity = 0.55 * dim; M.eggIn.emissiveIntensity = (0.35 + 0.2 * Math.sin(this.t * 2.1)) * dim;
        const ac = J.vAc.scale.x > 1.5;
        M.maw.color.setHex(ac ? 0xb0ff40 : 0xff8a30).multiplyScalar(0.12 + 0.75 * J.vMw.scale.x * dim);
        M.core.emissive.setHex(0xff7030); M.core.emissiveIntensity = (this.phase >= 3 ? 0.55 + 0.25 * Math.sin(this.t * 3) : 0) * dim;
      }
      kill() { super.kill(); this.waveR = 0; if (this.J) this.J.wave.visible = false; for (const e of this.eggs || []) { e.on = 0; e.p.untargetable = true; } this.hidden = false; }
      // (the materials go with the body, not at the blow that fells it: the fall is still drawn with them)
      extraDispose() { if (this._disp || !this.dead) for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }
  const _c = new THREE.Color();

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe and a volley are plain blows, all else a big move); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'snap', k: 'swipe', max: 9, w: 3, onto: 2.7 },
    { id: 'charge', k: 'charge', min: 8, max: 45, w: 2, onto: 2.5 },
    { id: 'spikes', k: 'slam', max: 24, w: 2, onto: 1.6 },
    { id: 'shards', k: 'volley', min: 6, max: 45, w: 1.8, n: 4, onto: 99 },
    { id: 'acid', k: 'breath', min: 5, max: 30, w: 1.7, onto: 99 },
    { id: 'eggs', k: 'summon', w: 0.9, phase: 2, minions: true, onto: 99 },
    { id: 'roll', k: 'roll', min: 7, max: 45, w: 1.6, phase: 2, onto: 3.2 },
    { id: 'burrow', k: 'burrow', min: 9, w: 1.3, phase: 2, onto: 2.6 },
    { id: 'dive', k: 'leap', min: 4, w: 1.8, phase: 3, onto: 2.6 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '鉱脈の女王', title: 'THE LODE QUEEN', icon: '🪲', field: true,
      desc: '廃坑の奥で鉱石を食べて育った甲虫の女王。背に鉱石の結晶が生え腹は卵で膨れている。',
      mech: ['卵嚢が弱点', '口を開けた時は頭も弱点', '突進を柱に当てると動けなくなる', '卵は孵る前に撃て', 'HP65%で背の結晶が育つ', 'HP33%で殻が割れて飛ぶ'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Queen;
    { const LG = G.LevelGen, lb = LG && LG.boss;
      if (lb) LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try { if (w && (Array.isArray(bossId) ? bossId : [bossId]).includes(ID)) dress(w, seed); } catch (e) { console.error(e); }
        return w;
      };
    }
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'volt'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as it rises
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { if (W.log) console.warn('warm kit fb_mine', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).mine = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossMine = { BASE, DM, VAR, geo, POSE0, ATTACKS, anim: (b, dt) => anim(b, dt), gait: (b, dt) => gait(b, dt) };
})();
