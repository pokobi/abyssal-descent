'use strict';
// 畑守りの案山子 (fb_hamlet): the guardian of the hamlet, met there every time (G.Run.FIELD_BOSS.hamlet).
// A great scarecrow of the fields, made of straw, old clothes and farm tools, come down off its stake to walk. Long thin limbs, the
// neck bent over to one side, a sacking face with a mouth sewn shut under a torn straw hat, a patched coat with straw spilling from
// a split in its chest, a scythe in the right hand and a pitchfork in the left; crows ride its shoulders.
//  phase 1 (100-50%): the scythe swept round at chest height (crouch under it, or get out of reach), the fork driven into the field
//    and three furrows of earth run out along the ground (leave the lanes, or jump the ridge), its crows sent up to wheel over you and
//    dive one by one (keep moving; they can be shot down), bundles of straw flung onto you that clog the feet where they land (leave
//    the marks), a leap on its long legs onto where you stand (leave the ring)
//  phase 2 (50-0%): its straw catches fire - faster, the scythe comes round twice, the flung straw burns where it lands, and it runs
//    burning down three lines in turn, the ground burning behind it (step aside out of the lines, keep off the fire)
// Weak: the split in its chest where the straw spills (part 'heart').
// The body is fieldbody_c.js's human frame (G.enemies._.HB) drawn out long and thin. Everything that moves is a node under the root
// (the crows and flung straw too), so a co-op guest's copy is posed by the host's rows; the fire on it is drawn from a node's
// visibility on each machine (look).
(function () {
  const ID = 'fb_hamlet';
  // ---- the numbers in one place (pokobi to look over): base health and a blow as R.TIER_POW.grave (4000, 22) ----
  const BASE = { hp: 4000 };
  const DM = { reap: 26, furrow: 22, crow: 11, straw: 16, pounce: 28, blaze: 24, fire: 8 };
  const PH = 0.5;                   // phase 2 begins at this fraction of health
  const SPEED = [3.6, 4.4];
  const HEART = 1.6;                // taken on the split in the chest
  const CROWK = 0.2;                // what a shot that kills a crow takes off the scarecrow itself
  const CK = 1.55;                  // the sculpted shapes' cell, over the one written at each
  const K = 2.1;                    // modelled at a man's measure, stood 2.1 times as tall

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _s = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const FWD = V(0, 0, 1);
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const segD = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, k = c01(((x - a.x) * ex + (z - a.z) * ez) / L2); return Math.hypot(x - a.x - ex * k, z - a.z - ez * k); };
  const segK = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1; return ((x - a.x) * ex + (z - a.z) * ez) / Math.sqrt(L2); };

  // the colours of each one of a group: 0 field straw and faded brown, 1 grey rain-rotted with a blue coat, 2 soot-blackened.
  // fire: the burning straw's glow
  const VAR = [
    { straw: 0xffffff, cloth: 0xffffff, sack: 0xffffff, fire: 0xff6a1a },
    { straw: 0xb4b0a4, cloth: 0x8aa0c8, sack: 0xc0c0bc, fire: 0xffa040 },
    { straw: 0x7a6a58, cloth: 0x605a56, sack: 0x6a625a, fire: 0xff3010 },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 1.2, hipX: 0.11, L1: 0.58, L2: 0.58, ank: 0.06, spY: 0.1, T: 0.6, shX: 0.3, A1: 0.5, A2: 0.48, g: 0.85, gn: 1.0, hs: 1.5, hd: 1.0, gripY: 0.12, belly: 0, foot: 1.1 };
  const STRAW = [0.74, 0.6, 0.32], COAT = [0.36, 0.3, 0.22], PATCH = [0.42, 0.24, 0.16], SACK = [0.62, 0.52, 0.38], TROU = [0.3, 0.3, 0.32], LEATH = [0.32, 0.24, 0.17], WOOD = [0.4, 0.3, 0.2], IRON = [0.42, 0.4, 0.38], RUST = [0.4, 0.26, 0.16], CROW = [0.07, 0.07, 0.08];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, hue, fbm } = H, T = P.T, Gm = {};
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell * CK, col, uvk);
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    // a tuft of straw: n thin stalks from about the origin, spread round dir (y up by default)
    const tuft = (n, len, spread, dx, dy, dz) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const l = len * (0.6 + 0.6 * rnd()), ax = (dx || 0) + (rnd() - 0.5) * spread, az = (dz || 0) + (rnd() - 0.5) * spread;
        const g = new THREE.ConeGeometry(0.012, l, 3); g.translate(0, l / 2, 0);
        out.push(xf(g, [(rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.06], [az + (dy ? 0 : 0), rnd() * PI, -ax]));
      }
      return cmerge(out);
    };
    const strawCol = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30 + seed, y * 30, z * 30); o[0] = STRAW[0] * (0.75 + 0.5 * n); o[1] = STRAW[1] * (0.75 + 0.5 * n); o[2] = STRAW[2] * (0.7 + 0.5 * n); };
    const coatCol = (seed) => (x, y, z, nx, ny, nz, o) => {
      hue(COAT, 0.3, 9, seed)(x, y, z, nx, ny, nz, o);
      const px = Math.floor(x * 7 + 3.3), py = Math.floor(y * 6 + 1.7), h = Math.sin(px * 12.9 + py * 78.2 + seed) * 43758.5, p = h - Math.floor(h);
      if (p > 0.84) { o[0] = PATCH[0] * (0.8 + 0.4 * p); o[1] = PATCH[1]; o[2] = PATCH[2]; }
      const st = Math.abs(Math.sin(y * 70)) < 0.06 ? 0.7 : 1; o[0] *= st; o[1] *= st; o[2] *= st;
    };
    const trunk = H.trunkFn(P);
    // the coat: the trunk taken out, a long skirt to below the knees with a ragged hem, a split in the chest
    Gm.coat = sculpt((x, y, z) => {
      let d = trunk(x, y, z) - 0.045;
      const hem = -0.52 + 0.07 * Math.sin(Math.atan2(x, z) * 7 + 1) + 0.04 * Math.sin(Math.atan2(x, z) * 13);
      const sk = S.smax(S.cone(x, y, z, 0, 0.12, 0, 0, -0.6, 0, 0.2, 0.3), hem - y, 0.01);
      d = S.smin(d, S.smax(sk, -S.cone(x, y, z, 0, 0.16, 0, 0, -0.64, 0, 0.17, 0.27), 0.005), 0.05);
      d = S.smax(d, -S.ell(x, y, z, 0.02, T * 0.5, 0.13, 0.07, 0.11, 0.08), 0.01);
      return d;
    }, [-0.46, -0.66, -0.4], [0.46, T + 0.12, 0.4], 0.014, coatCol(3), 6);
    // the straw spilling from the chest, the collar, the hem
    Gm.chest = paint(cmerge([tuft(26, 0.16, 1.2, 0, 0, 0.9)].map((g) => xf(g, [0.02, T * 0.5, 0.1]))), strawCol(1));
    Gm.collar = paint(cmerge([0, 1, 2, 3, 4, 5].map((i) => xf(tuft(5, 0.12, 0.8), [Math.sin(i) * 0.12, T - 0.02, Math.cos(i * 1.1) * 0.1]))), strawCol(2));
    Gm.hem = paint(cmerge([0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = i / 8 * PI * 2; return xf(tuft(4, 0.14, 0.7), [Math.sin(a) * 0.26, -0.5, Math.cos(a) * 0.24], [PI, 0, 0]); })), strawCol(3));
    // the arms: a loose ragged sleeve, an old work glove with straw out of the cuff
    const ua = H.upperArmFn(P), fa = H.forearmFn(P);
    Gm.sleeve = sculpt((x, y, z) => ua(x, y, z) - 0.04, [-0.14, -P.A1 - 0.08, -0.14], [0.14, 0.12, 0.14], 0.014, coatCol(5), 6);
    Gm.fsleeve = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.035; d = S.smin(d, S.cone(x, y, z, 0, -P.A2 * 0.45, 0, 0, -P.A2 + 0.04, 0, 0.06, 0.085), 0.02); d = S.smax(d, -(y + P.A2 - 0.04 + 0.02 * Math.sin(Math.atan2(x, z) * 5)), 0.01); return d; }, [-0.14, -P.A2 - 0.04, -0.14], [0.14, 0.1, 0.14], 0.013, coatCol(6), 6);
    Gm.cuff = paint(xf(tuft(10, 0.1, 1.4), [0, -P.A2 + 0.03, 0], [PI, 0, 0]), strawCol(4));
    Gm.handR = sculpt((x, y, z) => H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.014, [-0.11, -0.3, -0.12], [0.15, 0.08, 0.14], 0.009, hue(LEATH, 0.3, 30, 12), 16);
    Gm.handL = H.flipX(Gm.handR);
    // the legs: patched trousers bound with twine at knee and ankle, old boots
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.seat = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.04, [-0.3, -0.22, -0.26], [0.3, 0.24, 0.26], 0.014, hue(TROU, 0.25, 10, 6), 6);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.035, [-0.16, -P.L1 - 0.08, -0.16], [0.16, 0.1, 0.16], 0.014, hue(TROU, 0.25, 12, 7), 6);
    Gm.shin = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.04; d = S.smin(d, S.tor(x, y, z, 0, -0.02, 0, 0, 1, 0, 0.07, 0.014), 0.005); d = S.smin(d, S.tor(x, y, z, 0, -P.L2 + 0.08, 0, 0, 1, 0, 0.055, 0.012), 0.005); return d; }, [-0.14, -P.L2 - 0.04, -0.14], [0.14, 0.08, 0.14], 0.013, hue(TROU, 0.25, 12, 8), 6);
    Gm.knee = paint(xf(tuft(6, 0.09, 1.6), [0, 0, 0.04], [PI / 2, 0, 0]), strawCol(5));
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.025, [-0.11, -P.ank - 0.04, -0.14], [0.11, 0.1, 0.3], 0.011, hue(LEATH, 0.3, 14, 10), 5);
    // the head: a sack stuffed full, lumpy, tied at the neck; two holes for eyes, the mouth sewn shut with coarse stitches
    Gm.head = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.2, 0.01, 0.15, 0.17, 0.145) - 0.012 * fbm(x * 14, y * 14, z * 14);
      d = S.smin(d, S.cap(x, y, z, 0, -0.04, 0, 0, 0.06, 0, 0.05), 0.04);
      d = S.smin(d, S.tor(x, y, z, 0, 0.05, 0, 0, 1, 0, 0.07, 0.016), 0.01);
      const ax = Math.abs(x);
      d = S.smax(d, -S.ell(ax, y, z, 0.055, 0.23, 0.14, 0.03, 0.026, 0.03), 0.008);
      return d;
    }, [-0.2, -0.08, -0.2], [0.2, 0.4, 0.22], 0.009, (x, y, z, nx, ny, nz, o) => {
      hue(SACK, 0.25, 40, 11)(x, y, z, nx, ny, nz, o);
      const wv = 0.85 + 0.15 * Math.abs(Math.sin(x * 260) * Math.sin(y * 260)); o[0] *= wv; o[1] *= wv; o[2] *= wv;
      const ax = Math.abs(x), eye = Math.hypot((ax - 0.055) / 0.032, (y - 0.23) / 0.03) < 1 && z > 0.08;
      const mouth = Math.abs(y - (0.13 + 0.012 * Math.sin(x * 40))) < 0.008 && ax < 0.08 && z > 0.08;
      if (eye) { o[0] *= 0.06; o[1] *= 0.05; o[2] *= 0.05; } else if (mouth) { o[0] *= 0.2; o[1] *= 0.15; o[2] *= 0.12; }
    }, 10);
    Gm.stitch = paint(cmerge([-0.06, -0.03, 0, 0.03, 0.06].map((x) => xf(new THREE.BoxGeometry(0.006, 0.045, 0.006), [x, 0.13 + 0.012 * Math.sin(x * 40), 0.142], [0, 0, (x * 37 % 1) * 0.4 - 0.2]))), hue([0.12, 0.1, 0.08], 0.2, 20, 12));
    Gm.hat = paint(cmerge([xf(new THREE.CylinderGeometry(0.33, 0.36, 0.02, 18, 1), [0, 0, 0], [0.04, 0, 0.06]), xf(new THREE.CylinderGeometry(0.13, 0.17, 0.17, 12, 2), [0.01, 0.09, 0], [0, 0, 0.1])]), (x, y, z, nx, ny, nz, o) => { strawCol(13)(x, y, z, nx, ny, nz, o); const r = Math.abs(Math.sin(Math.hypot(x, z) * 90)) < 0.2 ? 0.75 : 1; o[0] *= r * 0.85; o[1] *= r * 0.8; o[2] *= r * 0.75; });
    Gm.hatStraw = paint(cmerge([0, 1, 2, 3, 4].map((i) => { const a = i * 1.3 + 0.4; return xf(tuft(3, 0.1, 0.6), [Math.sin(a) * 0.33, 0, Math.cos(a) * 0.33], [PI / 2 * Math.cos(a), 0, -PI / 2 * Math.sin(a)]); })), strawCol(14));
    // the scythe (its own space: +z along the snath from the grip at 0): the snath, the peg for the left hand, the blade at the end
    Gm.snath = paint(cmerge([xf(new THREE.CylinderGeometry(0.022, 0.026, 2.2, 6, 1), [0, 0, 0.85], [PI / 2, 0, 0]), xf(new THREE.BoxGeometry(0.2, 0.025, 0.025), [0.08, 0, 0.55])]), hue(WOOD, 0.3, 8, 15), 4);
    { const b = new THREE.TorusGeometry(0.58, 0.05, 3, 16, 1.55); b.scale(1, 1, 0.22); Gm.blade = paint(xf(b, [-0.58, 0, 1.92], [-PI / 2, 0, 0]), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 16, y * 16, z * 16), r = c01((n - 0.45) * 2.5); for (let i = 0; i < 3; i++) o[i] = lerp(IRON[i], RUST[i], r); }); }
    // the pitchfork (its own space likewise): the shaft, the crosspiece, three tines
    Gm.fshaft = paint(xf(new THREE.CylinderGeometry(0.022, 0.024, 2.0, 6, 1), [0, 0, 0.8], [PI / 2, 0, 0]), hue(WOOD, 0.3, 8, 16), 4);
    Gm.tines = paint(cmerge([xf(new THREE.BoxGeometry(0.3, 0.03, 0.04), [0, 0, 1.8]), ...[-0.13, 0, 0.13].map((x) => xf(new THREE.ConeGeometry(0.014, 0.42, 4), [x, 0, 2.02], [PI / 2, 0, 0]))]), (x, y, z, nx, ny, nz, o) => { const r = c01(fbm(x * 20, y * 20, z * 20) * 1.6 - 0.4); for (let i = 0; i < 3; i++) o[i] = lerp(IRON[i], RUST[i], r); });
    // a crow (world measure, +z forward): body, head and beak, tail; its wings each on their own node
    Gm.crow = paint(cmerge([xf(new THREE.SphereGeometry(0.16, 8, 6), [0, 0, 0], [0, 0, 0], [0.75, 0.7, 1.3]), xf(new THREE.SphereGeometry(0.09, 7, 5), [0, 0.08, 0.2]), xf(new THREE.ConeGeometry(0.035, 0.12, 4), [0, 0.07, 0.32], [PI / 2, 0, 0]), xf(new THREE.BoxGeometry(0.12, 0.02, 0.18), [0, 0.02, -0.24], [0.2, 0, 0])]), hue(CROW, 0.4, 10, 17));
    Gm.wing = paint(xf(new THREE.BoxGeometry(0.34, 0.015, 0.16), [0.17, 0, -0.02], [0, 0, 0], [1, 1, 1]), hue(CROW, 0.4, 10, 18));
    // a bundle of straw (world measure) as it is flung: bound in the middle, the ends splayed
    Gm.bundle = paint(cmerge([xf(new THREE.CylinderGeometry(0.22, 0.26, 0.9, 8, 1), [0, 0, 0], [0, 0, PI / 2]), xf(tuft(10, 0.3, 1.2), [0.42, 0, 0], [0, 0, -PI / 2]), xf(tuft(10, 0.3, 1.2), [-0.42, 0, 0], [0, 0, PI / 2])]), strawCol(19), 3);
    // the stake it hung on (world measure): a post with a crossbar, rope on it
    Gm.post = paint(cmerge([xf(new THREE.CylinderGeometry(0.13, 0.16, 7.0, 7, 1), [0, 3.5, 0]), xf(new THREE.CylinderGeometry(0.09, 0.09, 4.2, 6, 1), [0, 5.2, 0], [0, 0, PI / 2]), xf(new THREE.TorusGeometry(0.16, 0.03, 4, 10), [0, 5.2, 0], [PI / 2, 0, 0])]), hue(WOOD, 0.35, 3, 20), 2);
    GEO = Gm;
    return Gm;
  }
  function mkMat(list, tex, o) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint, T = P.T;
    const all = [];
    const M = b.M = {
      straw: mkMat(all, 'weave', { roughness: 1 }), cloth: mkMat(all, 'wool', { roughness: 1 }), sack: mkMat(all, 'weave', { roughness: 1 }),
      leath: mkMat(all, 'leather', { roughness: 0.8 }), wood: mkMat(all, 'walnut', { roughness: 0.85 }), iron: mkMat(all, 'steel', { roughness: 0.55, metalness: 0.5 }),
      crow: mkMat(all, 'leather', { roughness: 0.5 }),
    };
    for (const k of ['straw', 'cloth']) { M[k].emissive = new THREE.Color(0xff6a1a); M[k].emissiveIntensity = 0; }
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, M.cloth); put(spine, Gm.chest, M.straw); put(spine, Gm.collar, M.straw); put(hips, Gm.seat, M.cloth); put(spine, Gm.hem, M.straw);
    for (const A of arms) { put(A.sh, Gm.sleeve, M.cloth); put(A.el, Gm.fsleeve, M.cloth); put(A.el, Gm.cuff, M.straw); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.leath); }
    for (const l of L) { put(l.hip, Gm.thigh, M.cloth); put(l.kn, Gm.shin, M.cloth); put(l.kn, Gm.knee, M.straw); put(l.an, Gm.foot, M.leath); }
    put(head, Gm.head, M.sack); put(head, Gm.stitch, M.leath);
    const hat = joint(head, 0.01, 0.34, -0.01); hat.rotation.set(-0.08, 0, 0.12); put(hat, Gm.hat, M.straw); put(hat, Gm.hatStraw, M.straw);
    // the tools
    const scy = joint(rk, 0, 0, 0); put(scy, Gm.snath, M.wood); put(scy, Gm.blade, M.iron);
    const fork = joint(rk, 0, 0, 0); put(fork, Gm.fshaft, M.wood); put(fork, Gm.tines, M.iron);
    // the crows: three that ride it (two shoulders and the hat) and the flock it sends up (on the root, world measure)
    const mkCrow = () => { const c = joint(r, 0, -60, 0); put(c, Gm.crow, M.crow); const wl = joint(c, 0.06, 0.04, 0), wr = joint(c, -0.06, 0.04, 0); put(wl, Gm.wing, M.crow); put(wr, Gm.wing, M.crow, 0, 0, 0, 0, PI, 0); return { n: c, wl, wr }; };
    const perch = [[spine, -0.26, T + 0.02, -0.02, 0.4], [spine, 0.27, T + 0.0, 0.0, -0.6], [hat, 0.05, 0.18, 0, 2.6]].map(([p, x, y, z, ry]) => { const c = joint(p, x, y, z); c.rotation.y = ry; c.scale.setScalar(1 / K); put(c, Gm.crow, M.crow); const wl = joint(c, 0.06, 0.04, 0), wr = joint(c, -0.06, 0.04, 0); put(wl, Gm.wing, M.crow, 0, 0, 0, 0, 0, -1.2); put(wr, Gm.wing, M.crow, 0, 0, 0, 0, PI, -1.2); return c; });
    const flock = []; for (let i = 0; i < 7; i++) flock.push(mkCrow());
    const straws = []; for (let i = 0; i < 6; i++) { const s = joint(r, 0, -60, 0); put(s, Gm.bundle, M.straw); straws.push(s); }
    // the stake (world measure, a node of the root: a guest's copy is shown it too); burn: visible while it is on fire
    const post = joint(r, 0, 0, -0.55); put(post, Gm.post, M.wood); post.visible = false; post.scale.setScalar(0.001);
    const burn = joint(r, 0, 0, 0); burn.visible = false;
    const J2 = Object.assign(J, { rk, hat, scy, fork, perch, flock, straws, post, burn });
    const ch = V(0.02, T * 0.5, 0.1);
    J2.hits = [
      { n: spine, r: 0.24 * K, part: 'body', o: V(0, T * 0.62, 0.0) },
      { n: spine, r: 0.14 * K, part: 'heart', o: ch },
      { n: head, r: 0.2 * K, part: 'head', o: V(0, 0.2, 0.0) },
      { n: hat, r: 0.26 * K, part: 'body', o: V(0, 0.06, 0) },
      { n: spine, r: 0.22 * K, part: 'body', o: V(0, T * 0.22, 0.0) },
      { n: hips, r: 0.24 * K, part: 'body', o: V(0, -0.1, 0) },
      { n: hips, r: 0.26 * K, part: 'body', o: V(0, -0.42, 0) },
    ];
    for (const l of L) { J2.hits.push({ n: l.hip, r: 0.1 * K, part: 'body', o: V(0, -P.L1 * 0.3, 0) }, { n: l.hip, r: 0.09 * K, part: 'body', o: V(0, -P.L1 * 0.75, 0) }, { n: l.kn, r: 0.085 * K, part: 'body', o: V(0, -P.L2 * 0.3, 0) }, { n: l.kn, r: 0.08 * K, part: 'body', o: V(0, -P.L2 * 0.75, 0) }); }
    for (const A of arms) { J2.hits.push({ n: A.sh, r: 0.09 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) }, { n: A.el, r: 0.085 * K, part: 'body', o: V(0, -P.A2 * 0.5, 0) }); }
    for (const c of flock) J2.hits.push({ n: c.n, r: 0.75, part: 'crow', o: V(0, 0, 0) });
    return J2;
  }

  // ---------------- posing ----------------
  //  hy, hz: the hips lowered / forward; pit, yaw, roll: the back; hp, hyw, hr: the head (nod, turn, the bent neck); lf, rf, lx, rx: the feet
  //  sx, sy, sz / sry, sre, srr: the scythe's grip (body space) and its way (turned, raised, rolled); fx .. frr: the pitchfork's
  const POSE0 = { hy: -0.05, hz: 0, pit: 0.14, yaw: 0, roll: 0.05, hp: -0.12, hyw: 0, hr: 0.4, lf: 0.18, rf: -0.16, lx: 0.05, rx: -0.05,
    sx: -0.46, sy: 1.12, sz: 0.14, sry: 0.15, sre: 1.15, srr: 0, fx: 0.44, fy: 1.02, fz: 0.18, fry: -0.1, fre: 1.25, frr: 0 };
  const ANG = { sry: 1, fry: 1, yaw: 1 };
  const dirOf = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
  function tool(node, x, y, z, yaw, el, roll) {
    const d = dirOf(yaw, el, _s);
    node.position.set(x, y, z);
    _q.setFromUnitVectors(FWD, d); _q2.setFromAxisAngle(d, roll); node.quaternion.copy(_q2.multiply(_q));
    return d;
  }
  function anim(b, dt) {
    const H = HB(), J = b.J, s = b.ps, c = b.pc, rate = b.pr || 7;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * rate);
    }
    const { hips, spine, head, arms, L } = J;
    const mv = Math.min(1, b.mv || 0), w = b.walk || 0, t = b.t;
    const sway = Math.sin(t * 0.9) * 0.05, breath = Math.sin(t * 1.4) * 0.01;
    const gf = H.gait(w, 0.95 * mv, 0.18);
    const bob = Math.abs(Math.cos(w)) * 0.06 * mv;
    const hy = P.hipY + c.hy + bob + breath;
    hips.position.set(0, hy, c.hz);
    hips.rotation.set(0, Math.sin(w) * 0.14 * mv + c.yaw * 0.25, Math.sin(w) * 0.1 * mv + sway * 0.4);
    spine.rotation.set(c.pit + 0.08 * mv + breath, c.yaw * 0.75 - Math.sin(w) * 0.1 * mv, c.roll + sway);
    head.rotation.set(c.hp + Math.sin(t * 0.5) * 0.04, c.hyw + Math.sin(t * 0.31) * 0.12 * (1 - mv) * (b.act ? 0 : 1), c.hr + Math.sin(t * 0.7) * 0.06);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv) - c.hz, gf[1] * mv, gf[2] * mv, c.rx);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv) - c.hz, gf[4] * mv, gf[5] * mv, c.lx);
    // the scythe in the right hand, the pitchfork in the left
    const R = arms[0], Lf = arms[1];
    let d = tool(J.scy, c.sx, c.sy, c.sz, c.sry, c.sre, c.srr);
    _v.set(c.sx, c.sy, c.sz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, V(-0.8, -0.4, -0.3), _w, 0);
    d = tool(J.fork, c.fx, c.fy, c.fz, c.fry, c.fre, c.frr);
    _v.set(c.fx, c.fy, c.fz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.4, -0.3), _w, 0);
    // the riding crows shift and flap now and then
    J.perch.forEach((p, i) => { const f = Math.max(0, Math.sin(t * 0.7 + i * 2.1) - 0.93) * 14; p.children[1].rotation.z = -1.2 + f * Math.sin(t * 30); p.children[2].rotation.z = -1.2 + f * Math.sin(t * 30); });
  }

  // ================================================================ the guardian
  let Crow = null;
  function define() {
    const BS = G.bosses;
    Crow = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 1.8, speed: SPEED[0], stride: 3.6, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x8a7a40;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = (info) => this.takeMul(info);
        this.main.struck = (info) => { if (info && info.part === 'crow') this.shootCrow(info.pos); };
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        this.yaw = 0;
        if (world.isBoss) this.pickStart(world);
        this.yOff = 0; this.seen = {}; this.speedK = 1; this.vk = 0; this.fireK = 0; this.fT = 0;
        this.crows = this.J.flock.map(() => ({ on: false, p: V(), v: V(), st: 0 }));
        this.bundles = this.J.straws.map(() => ({ on: false, p: V() }));
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.4; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      // where it hangs: seen from the hall's entry (nothing between), a little in from the middle
      pickStart(w) {
        const c = w.arenaCenter, ex = c.x, ez = (w.arenaD || w.D) - 6, free = (x0, y0, z0, x1, y1, z1) => !w.boxFree || w.boxFree(x0, y0, z0, x1, y1, z1);
        for (const dz of [0, -6, 5]) for (const dx of [0, -7, 7, -12, 12]) {
          const x = c.x + dx, z = c.z + dz, yaw = Math.atan2(ex - x, ez - z);
          if (!this.inHall(x, z, 6) || !free(x - 2, 0.4, z - 2, x + 2, 7, z + 2)) continue;
          let seen = true; const L = Math.hypot(ex - x, ez - z);
          for (let d = 2; d < L - 1 && seen; d += 1) { const k = d / L, px = lerp(x, ex, k), pz = lerp(z, ez, k), py = lerp(4, 1.7, k); seen = free(px - 0.4, py - 0.4, pz - 0.4, px + 0.4, py + 0.4, pz + 0.4); }
          if (!seen) continue;
          this.pos.set(x, 0, z); this.yaw = yaw; return;
        }
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.straw.color.setHex(v.straw); M.cloth.color.setHex(v.cloth); M.sack.color.setHex(v.sack);
        M.straw.emissive.setHex(v.fire); M.cloth.emissive.setHex(v.fire);
      }
      // what a hit takes: the split in the chest more; a crow shot down (it falls) and little to the scarecrow
      takeMul(info) {
        const p = info && info.part;
        if (p === 'crow') return CROWK;
        if (p === 'heart') { if (info && info.src === 'bullet' && Math.random() < 0.25) G.fx.dmgNum(this.main.centerRef.clone().add(V(0, 1, 0)), '弱点！', 'crit'); return HEART; }
        return 1;
      }
      shootCrow(at) {
        let best = null, bd = 2.5;
        for (const c of this.crows) if (c.on) { const d = at ? at.distanceTo(c.p) : 0; if (d < bd) { bd = d; best = c; } }
        if (!best) return;
        best.on = false; best.tele && G.fx.endTelegraph && G.fx.endTelegraph(best.tele);
        G.fx.dust(best.p.clone(), V(0, -1, 0), 0x18181a, 6); G.fx.debris(best.p.clone(), this.M.crow, 4, 0.12, 3); G.sfx.impact(best.p, 'flesh');
      }
      phaseText() {
        if (this.state === 'intro') return '';
        const HINT = { reap: '⚠ 大鎌 — しゃがむか離れろ', furrow: '⚠ 畝が走る — 線から出るか跳べ', crows: '🐦 鴉 — 動き続けろ　撃ち落とせる', straw: '⚠ 藁の束 — 印から出ろ', pounce: '⚠ 飛びかかり — 円から出ろ', blaze: '🔥 火走り — 線から横へ' };
        const k = this.act && this.act.id;
        if (k && HINT[k]) return HINT[k];
        return this.phase >= 2 ? '🔥 燃えている　|　胸の藁の裂け目が弱点' : '胸の藁の裂け目が弱点';
      }
      hint(id, text) { if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      tipW(out) { return this.J.fork.localToWorld((out || V()).set(0, 0, 2.1)); }
      bladeW(out) { return this.J.scy.localToWorld((out || V()).set(-0.4, 0, 1.75)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col) { C().explode(c.clone().setY(0.4), r, dmg * this.dmgScale, { enemy: true, attacker: this.main, color: col || 0x8a6a48, knock: 5, shake: 0.4 }); }
      end(cd) { this.act = null; this.cd = cd ?? [1.3, 0.95][this.phase - 1] / this.speedK; }
      inHall(x, z, m) { const w = this.world; return x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m && floorOK(x, z); }
      fireAt(p, r, dur) { if (!this.inHall(p.x, p.z, 1)) return; const [c, r2] = BS.poolAt(p, r); C().zone(c, r2, dur, 'fire', DM.fire * this.dmgScale, { enemy: true, elem: 'fire', flat: true }); }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 7; this.mv = 0;
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt;
        this.main.invuln = this.state === 'intro';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH) this.beginShift();
          else {
            const dh = this.playerDistH();
            this.face(Pp.pos, dt, 2.6);
            if (dh > 4.5) { const l = dh || 1; this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk = (this.walk || 0) + dt * 3.0 * this.speedK; this.tread(dt); }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv && !this.act) Object.assign(this.ps, { sre: 1.0, sry: 0.3, fre: 1.0, pit: 0.24, hp: -0.05 });
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.root.updateMatrixWorld(true);
        this.updFlock(dt);
        this.updateHits();
        this.bar();
      }
      tread(dt) { const ph = Math.sin(this.walk), was = this.ph0 || 0; this.ph0 = ph; if ((was < 0) !== (ph < 0)) { if (Math.random() < 0.5) G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x6a5a40, 2); if (this.phase >= 2 && Math.random() < 0.3) this.fireAt(this.pos, 1.6, 3); } }
      choose(dh) {
        const free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.2 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.id;
        this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, pick), this) : Object.assign({ t: 0, step: 0 }, pick);
      }
      attackList() { return ATTACKS; }
      forceAttack(i) { const a = ATTACKS[i]; if (!a || this.state !== 'fight') return false; if ((a.phase || 1) > this.phase) { this.phase = a.phase; this.speedK = 1.2; this.J.burn.visible = true; } this.last = a.id; this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, a), this) : Object.assign({ t: 0, step: 0 }, a); return true; }
      run(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) this.end();
        } finally { G.fx.teleK = 1; }
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 大鎌: a long step in with the scythe drawn back over the right shoulder, then swept round at chest height before it (crouch
      // under it, or be out of its reach). Twice in phase 2, the second the other way
      a_reap(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.95, 0.75), SW = 0.32, R = 6, n = this.phase >= 2 ? 2 : 1, Pp = Pl(), up = this.swingY(a, W + (a.d0 && n > 1 ? SW + 0.45 : 0)); // (up: the floor they stand on, taken again for the second blow: it goes round as high over it; bosses.js)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone().setY(0), R, W + SW / 2, 0xff5030, [this.yaw, 2.1]); G.sfx.attackWind(this.pos, true); this.hint('reap', '⚠ 大鎌 — しゃがむか離れろ'); }
        if (a.t < W) {
          this.face(Pp.pos, dt, 3);
          const dh = this.playerDistH(); if (dh > 4 && a.t < W * 0.8) { const f = this.fwd(); this.groundMove(f.x, f.z, 6.5 * this.speedK, dt, this.S.radius); this.mv = 0.5; this.walk = (this.walk || 0) + dt * 4; }
          if (a.tele) G.fx.teleMove(a.tele, this.pos.clone().setY(0), this.yaw); // (the sector the blade goes through, going and turning with it)
          const k = seg(a.t, 0, W * 0.75);
          Object.assign(s, { pit: lerp(0.14, 0.05, k), yaw: 0.9 * k, roll: -0.1 * k, hy: -0.16 * k, sx: lerp(-0.46, -0.55, k), sy: lerp(1.12, 1.55, k) + up / K * k * 0.5, sz: lerp(0.14, -0.25, k), sry: lerp(0.15, -2.3, k), sre: lerp(1.15, 0.35, k), srr: 0, lf: 0.3, rf: -0.3, lx: 0.12, rx: -0.12, fre: 1.4, fy: 1.0 });
          this.pr = 6; return false;
        }
        for (let i = 0; i < n; i++) {
          const t0 = W + i * (SW + 0.45), dir = i % 2 ? -1 : 1;
          if (a.t < t0) continue;
          const k = sm(c01((a.t - t0) / SW)), th = dir > 0 ? lerp(-2.3, 1.9, k) : lerp(1.9, -2.3, k);
          if (a.t < t0 + SW + 0.45) {
            Object.assign(s, { pit: 0.3, yaw: lerp(0.9, -0.9, dir > 0 ? k : 1 - k), hy: -0.22, sx: Math.sin(th) * 0.32 - 0.08, sy: 1.18 + up / K, sz: Math.cos(th) * 0.3 + 0.1, sry: th, sre: -0.04, srr: dir > 0 ? 0 : PI, lf: 0.35, rf: -0.3, lx: 0.12, rx: -0.12 });
            this.pr = 34;
          }
          if (!(a.sw >= i)) { a.sw = i; a._sw = null; a.hitP = false; }
          const g = this.J.scy.getWorldPosition(V()), tp = this.bladeW(); if (a.t < t0 + SW + 0.06) this.each(a, i, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, g, tp, 1.2) && !Pp.crouching && this.swept(a, 2.2)) { a.hitP = true; const f = this.fwd(); this.hit(DM.reap * (i ? 0.85 : 1), 'melee', this.pos.clone()); Pp.vel.x += -f.z * 9 * dir; Pp.vel.z += f.x * 9 * dir; Pp.vel.y = Math.max(Pp.vel.y, 3); } });
          if (!a['d' + i] && k > 0.5) {
            a['d' + i] = true;
            const f = this.fwd();
            G.sfx.whoosh(0.85, 0.5); G.vfx.slash(this.pos.clone().setY(up + 2.2), f, R, 2.6, 0xc8c0a8, { tilt: 0.04, dur: 0.18, r0: 2.0, cw: dir < 0 });
            if (i + 1 < n) a.tele2 = G.fx.telegraph(this.pos.clone().setY(0), R, SW + 0.45, 0xff3010, [this.yaw, 2.1]);   // (full as the second blow lands)
          }
        }
        return a.t > W + n * (SW + 0.45) + 0.4;
      }
      // 畝: the fork raised and driven tines down into the field; three ridges of earth run out from it along the ground (leave the
      // lanes, or jump as the ridge passes)
      a_furrow(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.05, 0.9), LEN = 30, SPD = 13, WID = 2.6, Pp = Pl();
        if (!a.L) {
          this.face(Pp.pos, dt, 6);
          const o = this.pos.clone().addScaledVector(this.fwd(), 2.6).setY(0), base = Math.atan2(Pp.pos.x - o.x, Pp.pos.z - o.z);
          a.o = o; a.L = [];
          for (let i = 0; i < 3; i++) { const an = base + (i - 1) * 0.32, e = o.clone().add(V(Math.sin(an) * LEN, 0, Math.cos(an) * LEN)); a.L.push({ o, e, s: 0, tele: G.fx.teleLine(o, e, WID, W + 0.1 + LEN / SPD * this.atkRate(), 0xff5030) }); }   // (the ridges run in real time, whatever his quickness: the lanes stay lit till they have passed)
          G.sfx.attackWind(this.pos, true); this.hint('furrow', '⚠ 畝が走る — 線から出るか跳べ');
        }
        if (a.t < W) {
          this.face(Pp.pos, dt, 1.5);
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.14, -0.2, k), hp: lerp(-0.12, 0.2, k), hy: lerp(-0.05, 0.0, k), fx: lerp(0.44, 0.15, k), fy: lerp(1.02, 1.95, k), fz: lerp(0.18, 0.1, k), fry: 0, fre: lerp(1.25, 0.6, k), sre: 1.3, sy: 1.25, lf: 0.25, rf: -0.25 });
          this.pr = 6; return false;
        }
        Object.assign(s, { pit: 0.75, hy: -0.32, hz: 0.06, hp: -0.3, fx: 0.08, fy: 0.95, fz: 0.5, fry: 0, fre: -1.1, sre: 1.2, sy: 1.1, lf: 0.36, rf: -0.3 });
        this.pr = a.t < W + 0.12 ? 40 : 8;
        if (!a.hitD && a.t >= W + 0.1) {
          a.hitD = true; const c = this.tipW().setY(0);
          G.fx.dust(c, V(0, 1, 0), 0x5a4a32, 12); G.fx.debris(c.clone().setY(0.3), (G.world.mats && G.world.mats.dirt) || this.M.wood, 10, 0.2, 7); G.sfx.explosion(c, 0.9); Pp.addShake(0.5);
          this.area(() => { if (hd(Pp.pos, c) < 2.6 && this.over() < 2) { a.hitP = true; this.hit(DM.furrow, 'aoe', c); Pp.vel.y = Math.max(Pp.vel.y, 5); } }, a, 0, { hitP: false });
        }
        let live = false;
        const tr = (a.t - W - 0.1) / this.atkRate();
        if (tr > 0) for (const l of a.L) {
          const s0 = l.s; l.s = Math.min(LEN, tr * SPD); if (l.s < LEN) live = true;
          if (l.s - s0 > 0 && Math.floor(l.s / 1.6) !== Math.floor(s0 / 1.6)) {
            const p = l.o.clone().lerp(l.e, l.s / LEN);
            if (this.inHall(p.x, p.z, 0.5)) { p.y = this.landY(p); G.fx.dust(p.clone().setY(p.y + 0.2), V(0, 1, 0), 0x5a4a32, 5); G.fx.debris(p.clone().setY(p.y + 0.4), (G.world.mats && G.world.mats.dirt) || this.M.wood, 2, 0.16, 5); if (Math.floor(l.s / 4.8) !== Math.floor(s0 / 4.8)) G.sfx.impact(p, 'stone'); }
          }
          if (l.s > 0 && l.s < LEN) this.area(() => {   // (once in one attack: near its start the three lanes lie over each other)
            if (a.hitP) return; const along = segK(Pp.pos.x, Pp.pos.z, l.o, l.e), side = segD(Pp.pos.x, Pp.pos.z, l.o, l.e);
            if (side < WID / 2 + 0.35 && Math.abs(along - l.s) < 1.3 && this.over() < 0.6) { a.hitP = true; this.hit(DM.furrow, 'aoe', l.o); Pp.vel.y = Math.max(Pp.vel.y, 6); Pp.addShake(0.3); }
          }, a, 0, { hitP: false }, 0.6);
        }
        if (this.phase >= 2 && tr > 0 && !a.fired && !live) { a.fired = true; for (const l of a.L) for (let i = 2; i <= 8; i += 3) this.fireAt(l.o.clone().lerp(l.e, i / 9), 1.6, 3.5); }
        return a.t > W + 0.4 && !live && a.t > W + 1.0;
      }
      // 鴉: its head thrown back, the crows burst up off it and from under its coat, wheel above you, and dive one after another at
      // where you are (keep moving; a crow can be shot down)
      a_crows(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.8, 0.7), n = this.phase >= 2 ? 7 : 5, Pp = Pl();
        this.face(Pp.pos, dt, 2);
        if (!a.init) { a.init = true; G.sfx.attackWind(this.pos, true); this.hint('crows', '🐦 鴉 — 動き続けろ　撃ち落とせる'); G.sfx.monster && G.sfx.monster(this.pos, 'screech', 0.7, 1); }
        const k = seg(a.t, 0, W);
        Object.assign(s, { pit: lerp(0.14, -0.3, k), hp: lerp(-0.12, 0.7, k), roll: Math.sin(a.t * 30) * 0.04 * k, sx: -0.6, sy: lerp(1.12, 1.7, k), sre: 1.4, sry: -0.4, fx: 0.6, fy: lerp(1.02, 1.6, k), fre: 1.4, fry: 0.4 });
        this.pr = 6;
        if (!a.out && a.t >= W) {
          a.out = true; a.T0 = a.t; this.J.perch.forEach((p) => { p.visible = false; });
          const from = this.J.spine.localToWorld(V(0, P.T, 0));
          for (let i = 0; i < n; i++) { const c = this.crows[i]; c.on = true; c.st = 0; c.p.copy(from).add(V(U.rand(-1, 1), U.rand(0, 1), U.rand(-1, 1))); c.v.set(U.rand(-4, 4), 9, U.rand(-4, 4)); c.dive = a.t + 1.2 + i * 0.38; c.ph = i / n * PI * 2; c.hit = false; }
          G.fx.dust(from, V(0, 1, 0), 0x18181a, 12); G.sfx.whoosh(0.6, 0.7);
        }
        if (!a.out) return false;
        let left = false;
        for (let i = 0; i < n; i++) {
          const c = this.crows[i]; if (!c.on) continue; left = true;
          if (c.st === 0) {
            // wheeling above the player
            const an = c.ph + (a.t - a.T0) * 2.2, tx = Pp.pos.x + Math.cos(an) * 4.5, tz = Pp.pos.z + Math.sin(an) * 4.5, ty = this.floorOf(99) + 7 + Math.sin(an * 2) * 0.6;
            c.v.x += (tx - c.p.x) * dt * 3 - c.v.x * dt * 1.5; c.v.y += (ty - c.p.y) * dt * 3 - c.v.y * dt * 1.5; c.v.z += (tz - c.p.z) * dt * 3 - c.v.z * dt * 1.5;
            c.p.addScaledVector(c.v, dt);
            if (a.t >= c.dive) { c.st = 1; c.T = 0.75; c.t = 0; c.a = c.p.clone(); c.g = Pp.pos.clone().addScaledVector(Pp.vel, 0.3).setY(0); c.g.y = this.landY(c.g); c.S = {}; c.b = c.g.clone().setY(c.g.y + 0.6); c.tele = this.mark(c.g, 2.1, c.T * this.atkRate(), 0xff5030, 2.4); G.sfx.whoosh(1.4, 0.3); }
          } else if (c.st === 1) {
            c.t += dt; const k2 = c01(c.t / c.T), q = k2 * k2;
            c.v.copy(c.b).sub(c.a).normalize().multiplyScalar(20);
            c.p.copy(c.a).lerp(c.b, q);
            if (k2 < 1) this.downOn(c.S, V(c.p.x, c.g.y, c.p.z), 1.3, c.p.y - 0.4, { up: 2.4, arc: true }, () => this.hit(DM.crow, 'melee', c.b));
            if (k2 >= 1) {
              c.st = 2; c.t = 0; G.fx.dust(c.g.clone().setY(c.g.y + 0.2), V(0, 1, 0), 0x18181a, 4);
              this.area(() => { if (!c.S.air && hd(Pp.pos, c.b) < 2.2 && this.felt(c.g, 2.1, 2.4)) this.hit(DM.crow, 'melee', c.b); }, c.S, 0, { air: false });
            }
          } else {
            c.t += dt; c.v.set(c.v.x * 0.98, 6, c.v.z * 0.98); c.p.addScaledVector(c.v, dt);
            if (c.t > 1.2) c.on = false;
          }
        }
        if (!left || a.t > a.T0 + 7) { for (const c of this.crows) c.on = false; this.J.perch.forEach((p) => { p.visible = true; }); return true; }
        return false;
      }
      // 藁撒き: it shakes itself and flings bundles of straw from its coat onto you and round you; where one lands it scatters and clogs
      // the feet (in phase 2 it lands burning). Leave the marks; keep off the straw
      a_straw(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.85, 0.7), n = this.phase >= 2 ? 6 : 5, Pp = Pl();
        this.face(Pp.pos, dt, 2.5);
        const k = seg(a.t, 0, W);
        Object.assign(s, { pit: 0.2 + Math.sin(a.t * 26) * 0.06 * k, roll: Math.sin(a.t * 22) * 0.12 * k, hy: -0.1 * k, sx: -0.62, sy: 1.0 + 0.3 * k, sre: 0.9, sry: -0.8, fx: 0.62, fy: 1.0 + 0.3 * k, fre: 0.9, fry: 0.8 });
        this.pr = 10;
        if (!a.init) { a.init = true; G.sfx.attackWind(this.pos, true); this.hint('straw', '⚠ 藁の束 — 印から出ろ'); }
        if (!a.go && a.t >= W) {
          a.go = true; a.B = [];
          const from = this.J.spine.localToWorld(V(0, P.T * 0.5, 0.1)), w = this.world, aim = Pp.pos.clone().addScaledVector(Pp.vel, 0.45).setY(0);
          for (let i = 0; i < n; i++) {
            const t = i === 0 ? aim.clone() : aim.clone().add(V(Math.cos(i * 2.4) * U.rand(3, 6), 0, Math.sin(i * 2.4) * U.rand(3, 6)));
            t.x = U.clamp(t.x, 3, w.W - 3); t.z = U.clamp(t.z, 3, (w.arenaD || w.D) - 3); t.y = this.landY(t);
            const T = U.clamp(hd(from, t) / 16, 0.8, 1.3);
            const b = this.bundles[i]; b.on = true; b.a = from.clone(); b.b = t; b.T = T; b.t = 0; b.spin = U.rand(4, 8);
            a.B.push({ b, done: false, tele: this.mark(t, 2.4, T * this.atkRate(), 0xff5030, 2.2) });
          }
          G.sfx.whoosh(0.6, 0.7); G.fx.dust(from, V(0, 1, 0), 0xb09a60, 10);
        }
        if (a.B) for (const e of a.B) {
          const b = e.b; if (e.done) continue;
          b.t += dt; const q = c01(b.t / b.T);
          b.p.copy(b.a).lerp(b.b, q); b.p.y = lerp(b.a.y, b.b.y + 0.3, q) + Math.sin(q * PI) * 5;
          if (q > 0.5 && q < 1) this.downOn(e, V(b.p.x, b.b.y, b.p.z), 1.2, b.p.y - 0.4, { up: 2.2, arc: true }, () => this.hit(DM.straw, 'aoe', b.b));
          if (q >= 1) {
            e.done = true; b.on = false;
            const c = b.b; G.fx.dust(c.clone().setY(c.y + 0.3), V(0, 1, 0), 0xb09a60, 10);
            this.area(() => { if (!e.air && hd(Pp.pos, c) < 2.4 && this.felt(c, 2.4, 2.2)) { this.hit(DM.straw, 'aoe', c); } }, e, 0, { air: false });
            if (this.phase >= 2) { this.fireAt(c, 2.2, 4); G.fx.fireBurst && G.fx.fireBurst(c.clone().setY(c.y + 0.4), 1.6); }
            else if (this.inHall(c.x, c.z, 1)) { const [q2, r2] = BS.poolAt(c, 2.4); C().zone(q2, r2, 5, 'web', 0, { enemy: true, flat: true }); }
          }
        }
        return a.B && a.B.every((e) => e.done) && a.t > W + 0.5;
      }
      // 跳びかかり: down low on its long legs, then a leap onto where you are, the fork driven down as it lands (leave the ring)
      a_pounce(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.8, 0.6), AIR = 0.85, Pp = Pl();
        if (!a.init) { a.init = true; G.sfx.attackWind(this.pos, true); this.hint('pounce', '⚠ 飛びかかり — 円から出ろ'); }
        if (!a.tgt) this.face(Pp.pos, dt, 8);
        if (!a.tgt && a.t >= W * 0.45) {
          let t = Pp.pos.clone().addScaledVector(Pp.vel, 0.45).setY(0);
          const w = this.world; t.x = U.clamp(t.x, 3, w.W - 3); t.z = U.clamp(t.z, 3, (w.arenaD || w.D) - 3);
          if (!floorOK(t.x, t.z)) t = Pp.pos.clone().setY(0);
          if (!floorOK(t.x, t.z)) t = this.pos.clone().setY(0);
          a.tgt = t; a.o = this.pos.clone();
          a.tele = G.fx.telegraph(t, 4.6, W * 0.55 + AIR, 0xff5030);
        }
        if (a.t < W) {
          if (a.tgt) this.face(a.tgt, dt, 6);
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { hy: -0.5 * k, pit: 0.5 * k, hp: 0.2 * k, lf: 0.35, rf: -0.25, lx: 0.2, rx: -0.2, fx: 0.3, fy: 1.5, fz: 0.2, fre: 0.9, fry: 0, sx: -0.6, sy: 0.9, sz: -0.2, sre: 0.5, sry: -1.4 });
          this.pr = 6; return false;
        }
        if (!a.tgt) { a.tgt = this.pos.clone().setY(0); a.o = this.pos.clone(); }
        if (a.t < W + AIR) {
          const q = c01((a.t - W) / AIR);
          if (!a.up) { a.up = true; a.arc = BS.arcOf(this, a.o, a.tgt, 6); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x6a5a40, 10); G.sfx.whoosh(0.5, 0.8); }
          this.pos.x = lerp(a.o.x, a.tgt.x, q); this.pos.z = lerp(a.o.z, a.tgt.z, q); this.yOff = Math.sin(q * PI) * a.arc;
          Object.assign(s, { hy: -0.1, pit: lerp(-0.2, 0.6, q), hp: 0.1, lf: 0.4, rf: 0.3, fx: 0.15, fy: lerp(1.8, 1.2, q), fz: 0.4, fre: lerp(0.9, -1.2, q), fry: 0, sx: -0.7, sy: 1.4, sre: 0.6, sry: -1.6 });
          this.pr = 12; return false;
        }
        this.yOff = 0;
        if (!a.land) {
          a.land = true; const c = this.pos.clone().setY(0);
          G.fx.explosion(c.clone().setY(0.3), 1.6, 0x6a5a40, { decal: false, noRing: true }); G.fx.dust(c, V(0, 1, 0), 0x6a5a40, 16); G.fx.ring(c.clone().setY(0.2), 4.6, 0xb09a60, 0.4); G.sfx.explosion(c, 1); Pp.addShake(0.6);
          this.area(() => { if (hd(Pp.pos, c) < 4.6 && Pp.pos.y < 2.3) { this.hit(DM.pounce, 'aoe', c); const dx = Pp.pos.x - c.x, dz = Pp.pos.z - c.z, l = Math.hypot(dx, dz) || 1; Pp.vel.x += dx / l * 9; Pp.vel.z += dz / l * 9; Pp.vel.y = Math.max(Pp.vel.y, 5); } });
          if (this.phase >= 2) this.fireAt(c, 3, 3);
        }
        Object.assign(s, { hy: -0.45, pit: 0.7, hp: -0.3, lf: 0.4, rf: -0.3, lx: 0.2, rx: -0.2, fx: 0.15, fy: 0.85, fz: 0.5, fre: -1.2, fry: 0, sx: -0.6, sy: 1.0, sre: 0.4, sry: -1.2 });
        this.pr = 8;
        return a.t > W + AIR + 0.85;
      }
      // 火走り (phase 2): ablaze, it runs down three lines in turn, each shown before it goes, the ground burning behind it (step aside
      // out of the lines; keep off the fire)
      a_blaze(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.9, 0.7), LEGS = 3, AIM = 0.75, Pp = Pl();
        const lay = () => {
          const o = this.pos.clone().setY(0), lead = Pp.pos.clone().addScaledVector(Pp.vel, 0.3), an = Math.atan2(lead.x - o.x, lead.z - o.z), e = o.clone();
          for (let d = 1; d <= 24; d++) { const x = o.x + Math.sin(an) * d, z = o.z + Math.cos(an) * d; if (!this.inHall(x, z, 3)) break; e.set(x, 0, z); if (d > hd(o, lead) + 6) break; }
          return { o, e, t: 0, tele: G.fx.teleLine(o, e, 4, a.step ? AIM : W, 0xff3010) };   // (as wide as its body strikes)
        };
        if (!a.L) { a.L = lay(); G.sfx.attackWind(this.pos, true); this.hint('blaze', '🔥 火走り — 線から横へ'); G.sfx.monster && G.sfx.monster(this.pos, 'roar', 0.35, 1.4); }
        const pose = { pit: 0.5, hy: -0.15, hp: -0.1, sre: 0.2, sry: -0.9, sy: 0.9, fre: 0.2, fry: 0.9, fy: 0.9 };
        if (a.step >= LEGS) { Object.assign(s, pose, { pit: 0.3 }); return a.t > (a.endT || 0) + 0.6; }
        const L = a.L, hold = a.step ? AIM : W;
        L.t += dt * this.atkRate();
        if (L.t < hold) { this.face(L.e, dt, 8); Object.assign(s, pose, { pit: 0.45, hy: -0.22, lf: 0.3, rf: -0.4 }); this.pr = 8; if (Math.random() < dt * 10) G.fx.flameLick && G.fx.flameLick(this.pos.x, 1.5, this.pos.z, 0.9, VAR[this.vk].fire); return false; }
        this.face(L.e, dt, 12);
        Object.assign(s, pose); this.mv = 1; this.walk = (this.walk || 0) + dt * 9; this.pr = 12;
        const left = hd(this.pos, L.e), dx = L.e.x - this.pos.x, dz = L.e.z - this.pos.z;
        if (left > 0.4) this.groundMove(dx / left, dz / left, Math.min(15, left / Math.max(dt, 1e-3)), dt, this.S.radius);
        L.d = (L.d || 0) + 15 * dt; if (L.d > 2.4) { L.d = 0; this.fireAt(this.pos, 1.8, 4.5); }
        if (Math.random() < dt * 12) G.fx.dust(this.pos.clone().setY(0.15), V(0, 1, 0), 0x3a2a1a, 2);
        this.each(L, 0, { hitP: false }, () => { const al = ((Pp.pos.x - this.pos.x) * dx + (Pp.pos.z - this.pos.z) * dz) / (left || 1), lat = Math.abs((Pp.pos.x - this.pos.x) * dz - (Pp.pos.z - this.pos.z) * dx) / (left || 1);
        if (!L.hitP && al > -1.2 && al < 2.4 && lat < 2 && Pp.pos.y < 3.3) { L.hitP = true; this.hit(DM.blaze, 'melee', this.pos.clone()); Pp.vel.x += -dz / (left || 1) * 8; Pp.vel.z += dx / (left || 1) * 8; Pp.vel.y = Math.max(Pp.vel.y, 4); } });
        if (left <= 0.5 || L.t > hold + 2.4) {
          G.fx.endTeleLine && G.fx.endTeleLine(L.tele); G.fx.fireBurst && G.fx.fireBurst(this.pos.clone().setY(0.5), 1.8);
          a.step++; if (a.step >= LEGS) a.endT = a.t; else a.L = lay();
        }
        return false;
      }

      // ---------------------------------------------------------------- the crows and the straw in the air: placed on the root's
      // nodes (world to the root's space), so a guest's copy is shown them
      updFlock(dt) {
        const J = this.J, t = this.t, id = this.act && this.act.id;
        if (id !== 'crows' && !J.perch[0].visible) { for (const c of this.crows) { c.on = false; c.tele && G.fx.endTelegraph && G.fx.endTelegraph(c.tele); } J.perch.forEach((p) => { p.visible = true; }); }
        if (id !== 'straw') for (const b of this.bundles) b.on = false;
        this.crows.forEach((c, i) => {
          const n = J.flock[i];
          if (!c.on) { n.n.position.set(0, -60, 0); return; }
          _v.copy(c.p); this.root.worldToLocal(_v); n.n.position.copy(_v);
          const vy = c.v.y, h = Math.hypot(c.v.x, c.v.z) || 1, yw = Math.atan2(c.v.x, c.v.z) - this.yaw;
          n.n.rotation.set(-Math.atan2(vy, h) * 0.7, yw, 0);
          const f = c.st === 1 ? 0.1 : Math.sin(t * 22 + i * 1.7) * 0.9;
          n.wl.rotation.z = f; n.wr.rotation.z = -f;
        });
        this.bundles.forEach((b, i) => {
          const n = J.straws[i];
          if (!b.on) { n.position.set(0, -60, 0); return; }
          _v.copy(b.p); this.root.worldToLocal(_v); n.position.copy(_v); n.rotation.set(b.t * b.spin, b.t * 2, b.t * b.spin * 0.6);
        });
      }

      // ---------------------------------------------------------------- the change of phase: it shudders, a spark in the chest's
      // straw, and the fire runs up through it
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null;
        for (const c of this.crows) c.on = false; for (const b of this.bundles) b.on = false; this.J.perch.forEach((p) => { p.visible = true; });
        this.speedK = 1.2;
        G.ui.toast(`🔥 ${this.def.name}に火がついた`, 'warn');
        G.sfx.monster(this.pos, 'screech', 0.55, 1); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT;
        const k1 = seg(t, 0, 0.8), k2 = seg(t, 1.2, 1.6);
        Object.assign(s, { pit: lerp(0.14, 0.5, k1) - 0.8 * k2, hy: -0.3 * k1 + 0.25 * k2, roll: Math.sin(t * 28) * 0.1 * (1 - k2), hp: lerp(-0.12, -0.5, k1) + 1.0 * k2, sx: -0.7, sy: lerp(1.12, 1.7, k2), sre: 1.4, fx: 0.7, fy: lerp(1.02, 1.7, k2), fre: 1.4 });
        this.pr = 8;
        if (!this.shF && t > 0.9) {
          this.shF = true; this.J.burn.visible = true; const p = this.J.spine.localToWorld(V(0, P.T * 0.5, 0.1));
          G.fx.fireBurst && G.fx.fireBurst(p, 2.2); G.sfx.explosion(p, 0.8); G.fx.ring(this.pos.clone().setY(0.2), 8, 0xff6020, 0.5);
        }
        if (t > 1.6 && !this.shR) { this.shR = true; G.sfx.monster(this.pos, 'roar', 0.35, 1.3); Pl().addShake(0.6); this.fireAt(this.pos, 3.2, 3); }
        if (t > 2.4) { this.state = 'fight'; this.cd = 0.7; }
      }

      // ---------------------------------------------------------------- hung on its stake in the field: still, then the head turns
      // round to you, the crows go up, it pulls itself off the stake and drops to the ground
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, J = this.J, Pp = Pl();
        if (!this.iP) { this.iP = true; J.post.visible = true; J.post.scale.setScalar(1); }
        const drop = seg(t, 2.7, 3.15);
        this.yOff = (1 - drop) * 1.3;
        const turn = seg(t, 1.0, 1.9);
        Object.assign(s, { hy: 0.02, pit: 0.25 * (1 - drop), hp: lerp(-0.5, 0.0, turn), hyw: lerp(0, 0.6, turn) * (1 - drop), hr: lerp(0.9, 0.4, turn), lf: 0.02, rf: -0.02,
          sx: -0.75, sy: 1.75, sz: -0.1, sry: -1.6, sre: -0.3, fx: 0.75, fy: 1.75, fz: -0.1, fry: 1.6, fre: -0.3 });
        if (t > 2.4) { const k = seg(t, 2.4, 3.2); Object.assign(s, { sx: lerp(-0.75, -0.46, k), sy: lerp(1.75, 1.12, k), sry: lerp(-1.6, 0.15, k), sre: lerp(-0.3, 1.15, k), fx: lerp(0.75, 0.44, k), fy: lerp(1.75, 1.02, k), fry: lerp(1.6, -0.1, k), fre: lerp(-0.3, 1.25, k) }); }
        this.pr = t > 2.6 && t < 3.3 ? 14 : 5;
        if (t > 2.1 && !this.iC) { this.iC = true; G.sfx.whoosh(0.5, 0.6); G.fx.dust(this.pos.clone().setY(5), V(0, 1, 0), 0x18181a, 10); G.sfx.monster && G.sfx.monster(this.pos, 'screech', 0.8, 0.8); }
        if (t > 3.15 && !this.iL) { this.iL = true; G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x6a5a40, 14); G.sfx.impact(this.pos, 'wood'); Pp.addShake(0.4); }
        if (t > 3.15) this.face(Pp.pos, dt, 2);
        if (t > 3.5 && !this.iS) { this.iS = true; G.sfx.monster(this.pos, 'screech', 0.5, 1.1); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 3.5 && t < 4.3) { Object.assign(s, { pit: -0.2, hp: 0.4, hr: 0.7, sy: 1.6, sre: 1.4, fy: 1.5 }); this.pr = 5; }
        const gone = seg(t, 4.3, 4.9);
        if (gone > 0) { J.post.position.y = -7.5 * gone; if (!this.iD) { this.iD = true; G.fx.dust(J.post.getWorldPosition(V()).setY(0.3), V(0, 1, 0), 0x6a5a40, 10); } }
        if (t > 4.9) { J.post.visible = false; J.post.scale.setScalar(0.001); J.post.position.y = 0; this.state = 'fight'; this.yOff = 0; this.cd = 0.9; }
      }

      // ---------------------------------------------------------------- the fall: the stake comes back up behind it, it sags back
      // onto it, its straw comes loose and pours out of the clothes until only the stake and rags are left
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps, J = this.J;
        if (!this.dI) { this.dI = true; for (const c of this.crows) c.on = false; for (const b of this.bundles) b.on = false; this.yOff = 0; J.post.visible = true; J.post.scale.setScalar(0.001); J.post.position.y = 0; }
        Object.assign(s, POSE0);
        const up = seg(t, 0, 0.8), sag = seg(t, 0.8, 2.2), go = seg(t, 2.4, 4.6);
        J.post.scale.setScalar(Math.max(0.001, up));
        Object.assign(s, { pit: lerp(0.14, -0.25, sag) + 0.6 * go, hy: -0.1 * sag - 0.9 * go, hp: -0.6 * sag, hr: 0.4 + 0.6 * sag, roll: 0.2 * sag, lf: 0.3, rf: -0.2,
          sx: -0.6, sy: lerp(1.12, 0.5, sag), sre: lerp(1.15, -0.6, sag), fx: 0.6, fy: lerp(1.02, 0.4, sag), fre: lerp(1.25, -0.5, sag) });
        J.rk.scale.set(K * (1 - 0.35 * go), K * (1 - 0.85 * go), K * (1 - 0.35 * go));
        this.dS = (this.dS || 0) - dt;
        if (t > 1.0 && t < 4.6 && this.dS <= 0) { this.dS = 0.15; const p = this.J.spine.localToWorld(V(U.rand(-0.2, 0.2), U.rand(0, P.T), 0.1)); G.fx.debris(p, this.M.straw, 3, 0.12, 3); G.fx.dust(p, V(0, -1, 0), 0xb09a60, 2); }
        if (t > 2.4 && !this.dD) { this.dD = true; G.sfx.breakObj && G.sfx.breakObj(this.pos, 'wood'); G.fx.dust(this.pos.clone().setY(0.4), V(0, 1, 0), 0xb09a60, 16); }
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 5; this.mv = 0;
        anim(this, dt);
        this.root.updateMatrixWorld(true);
        this.updFlock(dt);
        this.updateHits();
        if (t > 5.2) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      updateHits() { this.look(); super.updateHits(); }
      // on each machine: the fire on it (read off the burn node, shown a guest by the host's rows)
      look() {
        if (!this.J) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        const on = this.J.burn.visible && !this.dead ? 1 : 0, now = performance.now(), dt = Math.min(0.1, (now - (this.lkT || now)) / 1000); this.lkT = now;
        this.fireK += (on - this.fireK) * Math.min(1, dt * 3);
        const fl = this.fireK * (0.9 + 0.3 * Math.sin(now * 0.011) + 0.15 * Math.sin(now * 0.031));
        this.M.straw.emissiveIntensity = fl * 0.9; this.M.cloth.emissiveIntensity = fl * 0.25;
        if (this.fireK > 0.3) {
          this.fT -= dt;
          if (this.fT <= 0) {
            this.fT = 0.07;
            const hs = this.J.hits, h = hs[(Math.random() * Math.min(hs.length, 7 + 8)) | 0];
            if (h && h.w && h.part !== 'crow') G.fx.flameLick(h.w.x + U.rand(-0.4, 0.4), h.w.y + U.rand(-0.2, 0.5), h.w.z + U.rand(-0.4, 0.4), U.rand(0.6, 1.1), VAR[this.vk].fire);
          }
        }
      }
      kill() { super.kill(); for (const c of this.crows || []) c.on = false; }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move) and what the
  // fairness floors read (bosses5.js); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'reap', k: 'swipe', max: 10.5, w: 2.8, wind: 0.95, onto: 2.4 },
    { id: 'furrow', k: 'slam', min: 5, max: 40, w: 2, wind: 1.05, onto: 1.6 },
    { id: 'crows', k: 'fling', min: 8, w: 1.5, wind: 0.8, onto: 99 },
    { id: 'straw', k: 'fling', min: 5, max: 30, w: 1.5, wind: 0.85, onto: 99 },
    { id: 'pounce', k: 'leap', min: 7, w: 1.8, wind: 0.8, onto: 2.2 },
    { id: 'blaze', k: 'charge', min: 4, w: 1.8, phase: 2, wind: 0.9, onto: 3.2 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '畑守りの案山子', title: 'THE FIELD WARDEN', icon: '🌾', field: true,
      desc: '廃村の畑に立っていた大きな案山子。大鎌と熊手を手に支柱から降りてくる。',
      mech: ['胸の藁の裂け目が弱点', '大鎌はしゃがむ・畝は線から出るか跳ぶ', '鴉は撃ち落とせる', 'HP50%で体に火がつき通った跡が燃える'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Crow;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'fire'];
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_hamlet', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).hamlet = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossHamlet = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
