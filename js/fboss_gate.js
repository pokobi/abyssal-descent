'use strict';
// 門破りの巨兵 (fb_gate): the guardian of the gate, met there every time (G.Run.FIELD_BOSS.gate).
// A siege giant who carries a battering ram alone: a log with an iron ram's head on its front end, chains hung from its bands. A
// heavy breastplate and pauldrons over a quilted coat, a closed helm, three shields lashed to his back with a broken ladder and the
// arrows of the walls still stuck in them. Slow and heavy; every blow is wide.
//  phase 1 (100-50%): the ram driven straight out down a long lane (step aside; the haul back after it is the time to shoot), swept
//    round low at knee height (jump it), brought down overhead and the floor split in three lanes toward you (leave the lanes), a
//    charge down a line that ends in falling rubble (step aside, then out of the marks), rubble torn up and thrown (leave the marks)
//  phase 2 (50-0%): the breastplate and pauldrons torn off, the ram's head red hot - the split lanes burn on, more rubble, and the
//    shields brought round in front and walked forward as a wall (its front takes little: go round behind)
// Weak: his back (hit from behind). The ram's haul back after a thrust / slam / charge: he takes more.
// The body is fieldbody_c.js's human frame (G.enemies._.HB) sculpted to his measure. Everything that moves is a node under the
// root, so a co-op guest's copy is posed by the host's rows (the gate he breaks in through as well).
(function () {
  const ID = 'fb_gate';
  // ---- the numbers in one place (pokobi to look over): base health and a blow as R.TIER_POW.gate (4400, 22) ----
  const BASE = { hp: 4400 };
  const DM = { thrust: 26, sweep: 22, slam: 28, crack: 22, charge: 30, rubble: 18, hurl: 18, wall: 20, fire: 8 };
  const PH = 0.5;                   // phase 2 begins at this fraction of health
  const SPEED = [3.0, 3.5];
  const BACK = 1.5, HAUL = 1.3, WALLF = 0.15;   // taken: from behind, while hauling the ram back, the shield wall's front
  const CK = 1.55;                  // the sculpted shapes' cell, over the one written at each
  const K = 2.2;                    // modelled at a man's measure, stood 2.2 times as tall
  const GU = 0.25, RU = 0.125;      // the low sweep over a floor 1 m up: the ram's grip so much higher, its head tipped up so much

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _s = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const UP = V(0, 1, 0), FWD = V(0, 0, 1);
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  // distance from (x, z) to the segment a-b and how far along it
  const segD = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, k = c01(((x - a.x) * ex + (z - a.z) * ez) / L2); return Math.hypot(x - a.x - ex * k, z - a.z - ez * k); };

  // the colours of each one of a group: 0 rusted iron, 1 blue steel, 2 soot black. heat: the ram's head in phase 2
  const VAR = [
    { plate: 0xffffff, cloth: 0xffffff, wood: 0xffffff, heat: 0xff5a1a },
    { plate: 0xc4d4f4, cloth: 0xa8b4cc, wood: 0xb0b0b4, heat: 0xffa040 },
    { plate: 0x86807a, cloth: 0x7a706a, wood: 0x80766c, heat: 0xff2a10 },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 1.0, hipX: 0.12, L1: 0.48, L2: 0.46, ank: 0.08, spY: 0.1, T: 0.62, shX: 0.3, A1: 0.4, A2: 0.37, g: 1.45, gn: 1.5, hs: 1.35, hd: 1.3, gripY: 0.115, belly: 0.05, foot: 1.25 };
  const IRON = [0.5, 0.5, 0.5], RUST = [0.42, 0.3, 0.22], CLOTH = [0.5, 0.42, 0.3], LEATH = [0.4, 0.3, 0.21], WOOD = [0.42, 0.3, 0.19], MAIL = [0.44, 0.43, 0.42], STONE = [0.5, 0.48, 0.44];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, hue, fbm } = H, T = P.T, Gm = {};
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell * CK, col, uvk);   // (cells coarser than the model's own: the light build's triangle budget)
    const rust = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 9, z * 9), r = c01((n - 0.58) * 3) * 0.8; for (let i = 0; i < 3; i++) o[i] = lerp(IRON[i], RUST[i], r) * (0.85 + 0.3 * fbm(x * 40, y * 40 + seed, z * 40)); };
    const trunk = H.trunkFn(P);
    // the quilted coat under the plate, its stitching in rows
    Gm.coat = sculpt((x, y, z) => trunk(x, y, z) - 0.035 - 0.004 * Math.max(0, Math.sin(y * 50)), [-0.5, -0.22, -0.36], [0.5, T + 0.16, 0.36], 0.013, hue(CLOTH, 0.2, 12, 3), 6);
    // the breastplate and backplate: a shell off the coat, a ridge down the front, lames over the belly, holes for the arms
    Gm.plate = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.085, -(t - 0.05), 0.006);
      d = S.smax(d, y - T * 0.93, 0.01); d = S.smax(d, 0.06 - y, 0.01);
      d = S.smax(d, -S.sph(Math.abs(x), y, z, P.shX + 0.02, T - 0.06, -0.01, 0.15), 0.02);
      d = S.smin(d, S.smax(S.cap(x, y, z, 0, 0.1, 0.0, 0, T * 0.85, 0.0, 0.2) - 0.0, S.smax(t - 0.1, 0.02 - z, 0.01), 0.01) + Math.abs(x) * 0.9, 0.01);
      for (const yy of [0.14, 0.24]) d = S.smax(d, -S.box(x, y, z, 0, yy, 0.25, 0.4, 0.004, 0.1, 0.002), 0.003);
      return d;
    }, [-0.52, -0.05, -0.38], [0.52, T + 0.08, 0.38], 0.012, rust(1), 5);
    Gm.gorget = sculpt((x, y, z) => S.tor(x, y, z, 0, T + 0.0, -0.005, 0, 1, 0, 0.1, 0.04), [-0.18, T - 0.07, -0.18], [0.18, T + 0.07, 0.18], 0.01, rust(2), 5);
    // a pauldron (at the shoulder's pivot): three lames
    Gm.paul = sculpt((x, y, z) => {
      let d = S.smax(S.ell(x, y, z, 0, 0.01, 0, 0.19, 0.16, 0.19), -S.ell(x, y, z, 0, 0.0, 0, 0.15, 0.12, 0.15), 0.008);
      d = S.smax(d, -(y + 0.16), 0.01);
      for (const yy of [-0.05, -0.1]) d = S.smax(d, -S.box(x, y, z, 0, yy, 0, 0.3, 0.004, 0.3, 0.002), 0.003);
      return d;
    }, [-0.22, -0.2, -0.22], [0.22, 0.2, 0.22], 0.011, rust(3), 5);
    const ua = H.upperArmFn(P), fa = H.forearmFn(P);
    Gm.sleeve = sculpt((x, y, z) => ua(x, y, z) - 0.04 - 0.004 * Math.max(0, Math.sin(y * 45)), [-0.16, -P.A1 - 0.1, -0.16], [0.16, 0.12, 0.16], 0.013, hue(CLOTH, 0.2, 12, 5), 6);
    Gm.vamb = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.045; d = S.smax(d, -(y + P.A2 - 0.06), 0.01); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.12, 0, 0, -P.A2 + 0.05, 0, 0.09, 0.105), 0.015); return d; }, [-0.16, -P.A2 - 0.06, -0.16], [0.16, 0.1, 0.16], 0.012, rust(4), 5);
    Gm.handR = sculpt((x, y, z) => H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.016, [-0.11, -0.3, -0.12], [0.15, 0.08, 0.14], 0.0085, hue(LEATH, 0.25, 30, 12), 16);
    Gm.handL = H.flipX(Gm.handR);
    Gm.seat = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.045, [-0.34, -0.24, -0.28], [0.34, 0.26, 0.28], 0.013, hue(CLOTH, 0.2, 12, 6), 6);
    // the mail skirt, from the belt to mid-thigh
    Gm.mail = sculpt((x, y, z) => { const c = S.cone(x, y, z, 0, 0.14, 0, 0, -0.3, 0, 0.3, 0.37); return S.smax(S.smax(c, -S.cone(x, y, z, 0, 0.2, 0, 0, -0.36, 0, 0.27, 0.34), 0.005), y - 0.12, 0.01) - 0.002 * Math.sin(y * 160); }, [-0.42, -0.34, -0.42], [0.42, 0.18, 0.42], 0.012, (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.25 * Math.sin(y * 160) * Math.sin(Math.atan2(x, z) * 60); o[0] = MAIL[0] * k; o[1] = MAIL[1] * k; o[2] = MAIL[2] * k; }, 6);
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.04, [-0.19, -P.L1 - 0.1, -0.19], [0.19, 0.1, 0.19], 0.013, hue(LEATH, 0.2, 14, 7), 6);
    Gm.knee = sculpt((x, y, z) => S.smax(S.ell(x, y, z, 0, 0, 0.05, 0.1, 0.09, 0.08), -z + 0.01, 0.01), [-0.13, -0.12, -0.06], [0.13, 0.12, 0.16], 0.01, rust(8), 5);
    Gm.greave = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.045; d = S.smax(d, y + 0.04, 0.01); d = S.smin(d, S.cone(x, y, z, 0, -P.L2 + 0.02, 0, 0, -P.L2 + 0.12, 0, 0.1, 0.085), 0.02); return d; }, [-0.16, -P.L2 - 0.05, -0.16], [0.16, 0.08, 0.16], 0.012, rust(9), 5);
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.03, [-0.12, -P.ank - 0.05, -0.15], [0.12, 0.1, 0.34], 0.01, rust(10), 5);
    // the closed helm: a barrel of iron, a domed crown with a ridge, a slit for the eyes, breaths punched on the right
    Gm.helm = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, -0.04, 0.01, 0, 0.26, 0.0, 0.17, 0.155);
      d = S.smin(d, S.ell(x, y, z, 0, 0.26, 0.0, 0.155, 0.09, 0.155), 0.03);
      d = S.smin(d, S.box(x, y, z, 0, 0.27, 0, 0.012, 0.09, 0.16, 0.006), 0.01);
      d = S.smax(d, -S.box(x, y, z, 0, 0.17, 0.17, 0.12, 0.013, 0.06, 0.003), 0.004);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) d = S.smax(d, -S.sph(x, y, z, -0.04 - j * 0.035, 0.07 - i * 0.03, 0.17, 0.011), 0.003);
      return d;
    }, [-0.22, -0.08, -0.22], [0.22, 0.38, 0.24], 0.0085, (x, y, z, nx, ny, nz, o) => { rust(11)(x, y, z, nx, ny, nz, o); if (Math.abs(y - 0.17) < 0.02 && z > 0.1 && Math.abs(x) < 0.12) { o[0] *= 0.08; o[1] *= 0.08; o[2] *= 0.08; } }, 5);
    // the ram (its own space: +z forward, the rear grip at 0): the log, its iron bands, the ram's head
    Gm.log = paint(xf(new THREE.CylinderGeometry(0.105, 0.12, 2.0, 14, 6), [0, 0, 0.4], [PI / 2, 0, 0]), (x, y, z, nx, ny, nz, o) => { hue(WOOD, 0.3, 6, 13)(x, y, z, nx, ny, nz, o); const k = 0.75 + 0.25 * Math.sin(Math.atan2(x, y) * 9 + z * 2); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.bands = paint(cmerge([-0.5, 0.25, 0.95].map((zz) => xf(new THREE.TorusGeometry(0.125, 0.022, 6, 18), [0, 0, zz]))), rust(14));
    Gm.rhead = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 1.28, 0, 0, 1.46, 0.13, 0.15);
      d = S.smin(d, S.ell(x, y, z, 0, 0.02, 1.56, 0.15, 0.15, 0.19), 0.04);
      d = S.smin(d, S.cone(x, y, z, 0, -0.01, 1.62, 0, -0.06, 1.86, 0.11, 0.07), 0.04);
      const ax = Math.abs(x);
      d = S.smin(d, S.tor(ax, y, z, 0.16, 0.03, 1.5, 1, 0, 0, 0.09, 0.034), 0.02);
      d = S.smin(d, S.ell(ax, y, z, 0.07, 0.1, 1.62, 0.04, 0.025, 0.06), 0.02);
      d = S.smax(d, -S.sph(ax, y, z, 0.075, 0.055, 1.7, 0.022), 0.005);
      return d;
    }, [-0.3, -0.2, 1.22], [0.3, 0.25, 1.95], 0.011, rust(15), 5);
    // shields lashed on the back: three round shields of planks, iron rim and boss; a broken ladder; arrows
    const disc = (x, y, r) => xf(new THREE.CylinderGeometry(r, r, 0.04, 20), [x, y, 0], [PI / 2, 0, 0]);
    const SH = [[-0.24, 0.08, 0.25], [0.02, -0.06, 0.27], [0.25, 0.1, 0.24]];
    Gm.shW = paint(cmerge(SH.map((s) => disc(s[0], s[1], s[2]))), (x, y, z, nx, ny, nz, o) => { hue(WOOD, 0.25, 8, 16)(x, y, z, nx, ny, nz, o); const k = 0.78 + 0.22 * Math.abs(Math.sin(x * 40)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.shI = paint(cmerge(SH.flatMap((s) => [xf(new THREE.TorusGeometry(s[2], 0.02, 5, 24), [s[0], s[1], 0]), xf(new THREE.SphereGeometry(0.06, 10, 6), [s[0], s[1], 0.02], [0, 0, 0], [1, 1, 0.6])])), rust(17));
    Gm.ladder = paint(cmerge([xf(new THREE.BoxGeometry(0.035, 1.0, 0.03), [-0.14, 0, 0]), xf(new THREE.BoxGeometry(0.035, 0.6, 0.03), [0.14, -0.2, 0], [0, 0, 0.06]),
      xf(new THREE.BoxGeometry(0.3, 0.026, 0.026), [0, -0.38, 0]), xf(new THREE.BoxGeometry(0.3, 0.026, 0.026), [0, -0.08, 0]), xf(new THREE.BoxGeometry(0.16, 0.026, 0.026), [-0.07, 0.22, 0], [0, 0, -0.2])]), hue(WOOD, 0.3, 10, 18));
    Gm.arrow = paint(cmerge([xf(new THREE.CylinderGeometry(0.006, 0.006, 0.36, 4), [0, 0.18, 0]), xf(new THREE.BoxGeometry(0.002, 0.07, 0.03), [0, 0.32, 0]), xf(new THREE.BoxGeometry(0.03, 0.07, 0.002), [0, 0.32, 0])]), hue([0.55, 0.48, 0.36], 0.2, 20, 19));
    // the gate he breaks in through (world measure): a leaf of planks with iron straps, the stone of the frame
    Gm.leaf = paint(cmerge([xf(new THREE.BoxGeometry(2.7, 5.8, 0.32), [0, 2.9, 0])]), (x, y, z, nx, ny, nz, o) => { hue(WOOD, 0.25, 1.5, 20)(x, y, z, nx, ny, nz, o); const k = 0.7 + 0.3 * Math.abs(Math.sin(x * 5.2)); o[0] *= k; o[1] *= k; o[2] *= k; }, 2);
    Gm.strap = paint(cmerge([0.9, 2.9, 4.9].map((yy) => xf(new THREE.BoxGeometry(2.6, 0.28, 0.06), [0, yy, 0.18]))), rust(21), 2);
    Gm.frame = paint(cmerge([xf(new THREE.BoxGeometry(0.9, 7.2, 1.0), [-3.2, 3.6, 0]), xf(new THREE.BoxGeometry(0.9, 7.2, 1.0), [3.2, 3.6, 0]), xf(new THREE.BoxGeometry(7.3, 1.0, 1.0), [0, 7.0, 0])]), hue(STONE, 0.2, 2, 22), 2);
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
      plate: mkMat(all, 'steel', { roughness: 0.5, metalness: 0.55 }), cloth: mkMat(all, 'wool', { roughness: 1 }), leath: mkMat(all, 'leather', { roughness: 0.75 }),
      mail: mkMat(all, 'steel', { roughness: 0.6, metalness: 0.5 }), wood: mkMat(all, 'walnut', { roughness: 0.85 }), stone: mkMat(all, 'rock', { roughness: 1 }),
      head: mkMat(all, 'steel', { roughness: 0.5, metalness: 0.5 }),
    };
    M.head.emissive = new THREE.Color(0xff5a1a); M.head.emissiveIntensity = 0;
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, M.cloth); put(hips, Gm.seat, M.cloth); put(hips, Gm.mail, M.mail);
    const plate = joint(spine, 0, 0, 0); put(plate, Gm.plate, M.plate); put(spine, Gm.gorget, M.plate);
    const pauls = [];
    for (const A of arms) { put(A.sh, Gm.sleeve, M.cloth); put(A.el, Gm.vamb, M.plate); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.leath); const pj = joint(A.sh, A.s * 0.02, 0.02, 0); put(pj, Gm.paul, M.plate); pj.rotation.z = A.s * -0.25; pauls.push(pj); }
    for (const l of L) { put(l.hip, Gm.thigh, M.leath); put(l.kn, Gm.knee, M.plate); put(l.kn, Gm.greave, M.plate); put(l.an, Gm.foot, M.plate); }
    put(head, Gm.helm, M.plate);
    // the shields, ladder and arrows on the back (cBack: where they ride; shg: the shields, placed from it or brought round in front)
    const cBack = joint(spine, 0.0, T * 0.55, -0.3); cBack.rotation.set(-0.12, PI, 0);
    const shg = joint(rk, 0, 0, 0); put(shg, Gm.shW, M.wood); put(shg, Gm.shI, M.plate);
    for (const [x, y, rx, rz] of [[-0.2, 0.15, 0.5, 0.3], [0.05, 0.02, 0.8, -0.4], [0.3, 0.2, 0.4, -0.7], [0.22, -0.02, 0.9, 0.2]]) put(shg, Gm.arrow, M.wood, x, y, 0.02, rx, 0, rz);
    put(spine, Gm.ladder, M.wood, 0.05, T * 0.62, -0.36, -0.1, 0.1, 0.55);
    for (const [x, y, rx, rz] of [[0.18, T * 0.4, -1.9, 0.4], [-0.25, T * 0.75, -2.2, -0.3]]) put(spine, Gm.arrow, M.wood, x, y, -0.22, rx, 0, rz);
    // the ram
    const ram = joint(rk, 0, 0, 0); put(ram, Gm.log, M.wood); put(ram, Gm.bands, M.plate); put(ram, Gm.rhead, M.head);
    { const ch = H.chainOn(ram, M.plate, 60); let n = 0; for (const [z0, z1] of [[-0.5, 0.25], [0.25, 0.95]]) { const pts = []; for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(V(0.11, -0.12 - 0.14 * 4 * k * (1 - k), lerp(z0, z1, k))); } n = H.layChain(ch, pts, pts.length, n); } ch.count = n; ch.instanceMatrix.needsUpdate = true; }
    // the gate (world measure, a node of the root: a guest's copy is shown it too)
    const gate = joint(r, 0, 0, 3.6); put(gate, Gm.frame, M.stone);
    const leaves = [-1, 1].map((s) => { const lj = joint(gate, s * 1.37, 0, 0); put(lj, Gm.leaf, M.wood); put(lj, Gm.strap, M.plate); return lj; });
    gate.visible = false; gate.scale.setScalar(0.001);
    const J2 = Object.assign(J, { rk, plate, pauls, cBack, shg, ram, gate, leaves });
    J2.hits = [
      { n: head, r: 0.19 * K, part: 'head', o: V(0, 0.15, 0.0) },
      { n: spine, r: 0.3 * K, part: 'body', o: V(0, T * 0.62, 0.02) },
      { n: spine, r: 0.27 * K, part: 'body', o: V(0, T * 0.2, 0.02) },
      { n: hips, r: 0.26 * K, part: 'body', o: V(0, -0.02, 0) },
      { n: L[0].hip, r: 0.13 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) }, { n: L[1].hip, r: 0.13 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) },
      { n: L[0].kn, r: 0.11 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) }, { n: L[1].kn, r: 0.11 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) },
      { n: arms[0].sh, r: 0.1 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) }, { n: arms[1].sh, r: 0.1 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) },
    ];
    return J2;
  }

  // ---------------- posing ----------------
  //  hy, hz: the hips lowered / forward; pit, yaw, roll: the back; hp: the head; lf, rf, lx, rx: the feet
  //  gx, gy, gz: the ram's rear grip (body space); ry, re, rr: the ram's way (turned, raised, rolled)
  //  lm: the left hand (0 hanging, 1 on the ram, 2 at lx2, ly2, lz2); sh: the shields (0 on the back, 1 held in front), shp: shoved out ahead
  const POSE0 = { hy: -0.03, hz: 0, pit: 0.14, yaw: 0, roll: 0, hp: -0.06, lf: 0.16, rf: -0.14, lx: 0.04, rx: -0.04,
    gx: -0.22, gy: 1.12, gz: -0.04, ry: 0.36, re: 0.04, rr: 0, lm: 1, lx2: 0.3, ly2: 1.2, lz2: 0.45, sh: 0, shp: 0 };
  const ANG = { ry: 1, yaw: 1 };
  const dirOf = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
  const SHF = { p: V(0, 1.05, 0.62), q: new THREE.Quaternion() };
  function anim(b, dt) {
    const H = HB(), J = b.J, s = b.ps, c = b.pc, rate = b.pr || 7;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * (k === 'lm' ? 99 : rate));
    }
    const { hips, spine, head, arms, L, rk } = J;
    const mv = Math.min(1, b.mv || 0), w = b.walk || 0, t = b.t;
    const breath = Math.sin(t * 1.2) * 0.012;
    const gf = H.gait(w, 0.8 * mv, 0.12);
    const bob = Math.cos(w * 2) * 0.035 * mv;
    const hy = P.hipY + c.hy + bob + breath * 0.5;
    hips.position.set(0, hy, c.hz);
    hips.rotation.set(0, Math.sin(w) * 0.1 * mv + c.yaw * 0.25, Math.sin(w) * 0.06 * mv);
    spine.rotation.set(c.pit + 0.05 * mv + breath, c.yaw * 0.75 - Math.sin(w) * 0.07 * mv, c.roll);
    head.rotation.set(c.hp + Math.sin(t * 0.5) * 0.03, Math.sin(t * 0.31) * 0.1 * (1 - mv) * (b.act ? 0 : 1), 0);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv) - c.hz, gf[1] * mv, gf[2] * mv, c.rx);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv) - c.hz, gf[4] * mv, gf[5] * mv, c.lx);
    // the ram, the right hand on its rear grip, the left further along it
    const d = dirOf(c.ry, c.re, _s);
    J.ram.position.set(c.gx, c.gy, c.gz);
    _q.setFromUnitVectors(FWD, d); _q2.setFromAxisAngle(d, c.rr); J.ram.quaternion.copy(_q2.multiply(_q));
    const R = arms[0], Lf = arms[1];
    _v.set(c.gx, c.gy, c.gz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, V(-0.8, -0.4, -0.3), _w, 0);
    if (c.lm > 1.5) { _v.set(c.lx2, c.ly2, c.lz2); H.toSpine(J, _v); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.4, -0.3), null, 0); }
    else if (c.lm > 0.5) { _v.set(c.gx, c.gy, c.gz).addScaledVector(d, 0.42); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.3, -0.2), _w, 0); }
    else { H.hangAt(J, Lf, 0.6, _v); _v.z += 0.1; H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.5, -0.3, -0.7), null, 0.3); }
    // the shields: riding on the back, or brought round in front
    rk.updateMatrixWorld(true);
    _m.copy(rk.matrixWorld).invert().multiply(J.cBack.matrixWorld);
    _m.decompose(J.shg.position, J.shg.quaternion, _w);
    if (c.sh > 0.01) { J.shg.position.lerp(SHF.p, c.sh); J.shg.quaternion.slerp(SHF.q, c.sh); J.shg.position.z += 0.65 * c.shp * c.sh; }
    J.shg.scale.setScalar(1 + 0.25 * c.sh);
  }

  // ================================================================ the guardian
  let Giant = null;
  function define() {
    const BS = G.bosses;
    Giant = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.4, speed: SPEED[0], stride: 3.6, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x3a2016;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = (info) => this.takeMul(info);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        this.yaw = 0;
        if (world.isBoss) this.pickStart(world);
        this.yaw0 = this.yaw; this.yOff = 0; this.seen = {}; this.speedK = 1; this.vk = 0; this.heat = 0;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      // where he breaks in: seen from the hall's entry (no pillar between), room for the gate before him
      pickStart(w) {
        const c = w.arenaCenter, ex = c.x, ez = (w.arenaD || w.D) - 6, free = (x0, y0, z0, x1, y1, z1) => !w.boxFree || w.boxFree(x0, y0, z0, x1, y1, z1);
        for (const dz of [0, -6, 5]) for (const dx of [0, -7, 7, -12, 12]) {
          const x = c.x + dx, z = c.z + dz, yaw = Math.atan2(ex - x, ez - z), fx = Math.sin(yaw), fz = Math.cos(yaw);
          if (!this.inHall(x, z, 8) || !free(x - 2.2, 0.4, z - 2.2, x + 2.2, 4.5, z + 2.2)) continue;
          const gx = x + fx * 3.6, gz = z + fz * 3.6;
          if (!free(gx - 3.8, 0.4, gz - 1.2, gx + 3.8, 6, gz + 1.2) || !free(gx - 1.2, 0.4, gz - 3.8, gx + 1.2, 6, gz + 3.8)) continue;
          let seen = true; const L = Math.hypot(ex - gx, ez - gz);
          for (let d = 2; d < L - 1 && seen; d += 1) { const k = d / L, px = lerp(gx, ex, k), pz = lerp(gz, ez, k), py = lerp(3, 1.7, k); seen = free(px - 0.4, py - 0.4, pz - 0.4, px + 0.4, py + 0.4, pz + 0.4); }
          if (!seen) continue;
          this.pos.set(x, 0, z); this.yaw = yaw; return;
        }
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.plate.color.setHex(v.plate); M.mail.color.setHex(v.plate); M.head.color.setHex(v.plate); M.cloth.color.setHex(v.cloth); M.leath.color.setHex(v.cloth); M.wood.color.setHex(v.wood);
        M.head.emissive.setHex(v.heat);
      }
      // what a hit takes: from behind, while the ram is hauled back, the shield wall's front
      takeMul(info) {
        const Pp = Pl(), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tx = Pp.pos.x - this.pos.x, tz = Pp.pos.z - this.pos.z, l = Math.hypot(tx, tz) || 1, front = (fx * tx + fz * tz) / l;
        let k = this.stuck ? HAUL : 1;
        if (front < -0.3) { k *= BACK; if (info && info.src === 'bullet' && Math.random() < 0.25) G.fx.dmgNum(this.main.centerRef.clone().add(V(0, 1, 0)), '弱点！', 'crit'); }
        else if (this.wallOn && front > 0.3) { k *= WALLF; if (info && info.src === 'bullet' && Math.random() < 0.25) { G.fx.sparks(info.pos || this.main.centerRef, null, 4, 0xffe0b0, 5); G.sfx.impact(this.pos, 'metal'); } }
        return k;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.wallOn) return '🛡 盾の壁 — 背中に回れ';
        if (this.stuck) return '槌を引き戻している — 今だ';
        return '背中が弱点';
      }
      hint(id, text) { if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      headW(out) { return this.J.ram.localToWorld((out || V()).set(0, 0, 1.6)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col, fall) { C().explode(c.clone().setY(c.y + 0.4), r, dmg * this.dmgScale, { enemy: true, top: c.y + r * 0.9, attacker: this.main, color: col || 0x8a6a48, knock: 6, shake: 0.5, fall }); }
      end(cd) { this.act = null; this.stuck = false; this.wallOn = false; this.cd = cd ?? [1.6, 1.2][this.phase - 1] / this.speedK; }
      inHall(x, z, m) { const w = this.world; return x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m && floorOK(x, z); }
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
            this.face(Pp.pos, dt, 2.0);
            if (dh > 5.1) { const l = dh || 1; this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk = (this.walk || 0) + dt * 3.3 * this.speedK; this.tread(dt); }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv) Object.assign(this.ps, { gy: 1.05, gz: 0.05, re: 0.0, ry: 0.3, pit: 0.2 });
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      tread(dt) { const ph = Math.sin(this.walk), was = this.ph0 || 0; this.ph0 = ph; if ((was < 0) !== (ph < 0)) { Pl().addShake(0.06); if (Math.random() < 0.5) G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x6a5a48, 2); } }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.25 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0];
        for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.last = pick.id;
        this.act = G.bosses.fair ? G.bosses.fair(Object.assign({ t: 0, step: 0 }, pick), this) : Object.assign({ t: 0, step: 0 }, pick);
      }
      run(dt) {
        const a = this.act; G.fx.teleK = this.atkRate();
        try {
          a.t += dt * this.atkRate();
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) this.end();
        } finally { G.fx.teleK = 1; }
      }
      // the haul back after a blow: the ram dragged back to the hip, the weak time
      haul(a, t0, dur) {
        const k = seg(a.t, t0, t0 + dur); this.stuck = k < 1;
        Object.assign(this.ps, { gy: lerp(this.ps.gy, POSE0.gy, k), gz: lerp(this.ps.gz, POSE0.gz, k), re: lerp(this.ps.re, POSE0.re, k), ry: lerp(this.ps.ry, POSE0.ry, k), pit: lerp(this.ps.pit, POSE0.pit, k), hy: lerp(this.ps.hy, POSE0.hy, k) });
        this.pr = 4;
        return k >= 1;
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 突き: the ram drawn back, then driven straight out down a long lane with a lunge (step aside); hauled back after
      a_thrust(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.05, 0.75), AIM = 0.22, ST = 0.25, LEN = 7.4, WID = 1.3; // (AIM: his line is set this early, to leave time to step off it; LEN: as far as the ram's head gets, his lunge with it)
        if (a.t < AIM) this.face(Pl().pos, dt, 4);
        if (!a.o && a.t >= AIM) {
          a.o = this.pos.clone().setY(0); a.e = a.o.clone().addScaledVector(this.fwd(), LEN); a.f = this.fwd();
          a.tele = G.fx.teleLine(a.o, a.e, WID * 2, W - AIM, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('thrust', '⚠ 突き — 横に出ろ');
        }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.14, -0.05, k), yaw: -0.25 * k, hz: -0.1 * k, hy: -0.1 * k, gx: -0.24, gy: 1.12, gz: lerp(-0.04, -0.38, k), ry: lerp(0.36, 0.12, k), re: lerp(-0.1, 0.0, k), lf: 0.32, rf: -0.34 });
          this.pr = 6; return false;
        }
        if (a.t < W + ST) {
          const k = seg(a.t, W, W + 0.12);
          Object.assign(s, { pit: 0.32, yaw: 0.1, hz: 0.14, hy: -0.16, gx: -0.12, gy: 1.12, gz: lerp(-0.38, 0.5, k), ry: 0.04, re: -0.03, lf: 0.5, rf: -0.42 });
          this.pr = 30;
          if (a.t < W + 0.15 && a.f) this.groundMove(a.f.x, a.f.z, 14, dt, this.S.radius);
          if (!a.done && k > 0.7) {
            a.done = true; const Pp = Pl(), hp = this.headW();
            G.sfx.whoosh(0.9, 0.4); G.fx.dust(hp.setY(0.3), a.f, 0x6a5a48, 8); Pp.addShake(0.3);
            this.each(a, 0, {}, () => { const al = (Pp.pos.x - a.o.x) * a.f.x + (Pp.pos.z - a.o.z) * a.f.z;
            if (al > 0 && al < LEN && segD(Pp.pos.x, Pp.pos.z, a.o, a.e) < WID && Pp.pos.y < 3) { // (not one behind him)
              this.hit(DM.thrust, 'melee', this.pos.clone()); Pp.vel.addScaledVector(a.f, 12); Pp.vel.y = Math.max(Pp.vel.y, 3.5); } });
          }
          return false;
        }
        Object.assign(s, { pit: 0.32, hz: 0.14, hy: -0.16, gx: -0.12, gy: 1.12, gz: 0.5, ry: 0.04, re: -0.03, lf: 0.5, rf: -0.42 });
        return this.haul(a, W + ST, this.phase >= 2 ? 0.75 : 0.95) && a.t > W + ST + 0.3;
      }
      // 横薙ぎ: the ram swung round low at knee height in front (jump it)
      a_sweep(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.0, 0.8), SW = 0.4, R = 5.2, fy = this.swingY(a, W); // (fy: the floor it goes over, theirs: bosses.js)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone().setY(0), R, W, 0xff5030, [this.yaw, 2.05]); G.sfx.attackWind(this.pos, true); this.hint('sweep', '⚠ 横薙ぎ — 跳んでかわせ'); } else if (a.t < W) G.fx.teleMove(a.tele, this.pos.clone().setY(0), this.yaw); // (the sector the ram goes through, turning with him)
        if (a.t < W) {
          this.face(Pl().pos, dt, 2.5);
          const k = seg(a.t, 0, W * 0.75);
          Object.assign(s, { pit: lerp(0.14, 0.45, k), yaw: -0.8 * k, hy: -0.22 * k, gx: -0.3, gy: lerp(1.12, 0.78 + fy * GU, k), gz: lerp(-0.04, -0.2, k), ry: lerp(0.36, -1.7, k), re: lerp(-0.1, -0.32 + fy * RU, k), lf: 0.3, rf: -0.25, lx: 0.12, rx: -0.12 });
          this.pr = 6; return false;
        }
        const k = sm(c01((a.t - W) / SW)), th = lerp(-1.7, 1.9, k);
        Object.assign(s, { pit: 0.45, yaw: lerp(-0.8, 0.9, k), hy: -0.24, gx: Math.sin(th) * 0.3 - 0.05, gy: 0.78 + fy * GU, gz: Math.cos(th) * 0.3, ry: th, re: -0.34 + fy * RU, lf: 0.3, rf: -0.25, lx: 0.12, rx: -0.12 });
        this.pr = 34;
        const g = this.J.ram.getWorldPosition(V()), tp = this.headW(); this.each(a, 0, { hitP: false, _sw: null }, () => { if (!a.hitP && a.t < W + SW + 0.06 && this.swung(a, g, tp, 1.15) && this.swept(a, 0.7)) { a.hitP = true; const Pp = Pl(), f = this.fwd(); this.hit(DM.sweep, 'melee', this.pos.clone()); Pp.vel.x += -f.z * 10; Pp.vel.z += f.x * 10; Pp.vel.y = Math.max(Pp.vel.y, 4); } });
        if (!a.done && k > 0.5) {
          a.done = true;
          const f = this.fwd();
          G.sfx.whoosh(0.8, 0.45); G.vfx.slash(this.pos.clone().setY(fy + 0.9), f, R, 2.4, 0xc8b090, { tilt: 0.05, dur: 0.18, r0: 2.4, cw: false });
          for (let i = 0; i < 6; i++) { const an = this.yaw + lerp(-1.4, 1.4, i / 5); G.fx.dust(V(this.pos.x + Math.sin(an) * 4.2, 0.2, this.pos.z + Math.cos(an) * 4.2), V(0, 1, 0), 0x6a5a48, 2); }
        }
        return a.t > W + SW + 0.75;
      }
      // 打ちつけ: the ram raised overhead and brought down; the floor splits in three lanes toward you (leave the lanes). In phase 2
      // the lanes burn on. Hauled out of the floor after.
      a_slam(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.1, 0.9), DN = 0.18, CR = 0.6, LEN = 26, WID = 2.6;
        if (!a.L) {
          this.face(Pl().pos, dt, 6);
          const Pp = Pl(), o = this.pos.clone().addScaledVector(this.fwd(), 3.4).setY(0), base = Math.atan2(Pp.pos.x - o.x, Pp.pos.z - o.z);
          a.c = o; a.L = [];
          for (let i = 0; i < 3; i++) { const an = base + (i - 1) * 0.4, e = o.clone().add(V(Math.sin(an) * LEN, 0, Math.cos(an) * LEN)); a.L.push({ o, e, tele: G.fx.teleLine(o, e, WID, W + DN + CR, this.phase >= 2 ? 0xff3010 : 0xff5030) }); }
          G.fx.telegraph(o, 2.8, W + DN, 0xff5030); // (the ram's own blow, before the floor splits)
          G.sfx.attackWind(this.pos, true); this.hint('slam', '⚠ 地割れ — 線から出ろ');
        }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.14, -0.25, k), hy: lerp(-0.03, 0.02, k), hp: lerp(-0.06, 0.25, k), gx: -0.12, gy: lerp(1.12, 1.95, k), gz: lerp(-0.04, -0.2, k), ry: 0.05, re: lerp(-0.1, 1.25, k), lf: 0.25, rf: -0.2 });
          this.pr = 6; return false;
        }
        const k = c01((a.t - W) / DN);
        Object.assign(s, { pit: 0.85, hy: -0.32, hz: 0.06, hp: -0.4, gx: -0.12, gy: 1.05, gz: 0.4, ry: 0.05, re: -0.62, lf: 0.34, rf: -0.28 });
        this.pr = k < 1 ? 40 : 10;
        if (k >= 1 && !a.hitD) {
          a.hitD = true; const Pp = Pl(), c = a.c;
          G.fx.explosion(c.clone().setY(0.3), 1.8, 0x7a5a3a, { decal: false, noRing: true }); G.fx.debris(c.clone().setY(0.4), (G.world.mats && G.world.mats.rock) || this.M.stone, 12, 0.28, 9);
          G.fx.decal(c.clone().setY(0.02), V(0, 1, 0), 'scorch', 3.4, true, 0x2a2018); G.sfx.explosion(c, 1.2); Pp.addShake(0.6);
          this.area(() => { if (hd(Pp.pos, c) < 2.8 && this.over() < 2.2) { this.hit(DM.slam, 'aoe', c); Pp.vel.y = Math.max(Pp.vel.y, 5); } });
          this.stuck = true;
        }
        if (a.t >= W + DN + CR && !a.done) {
          a.done = true; const Pp = Pl();
          G.sfx.explosion(this.pos, 1); Pp.addShake(0.5);
          const one = { hit: false }; // (the three run together near their root: one blow, not one for each)
          for (const l of a.L) {
            G.fx.endTeleLine && G.fx.endTeleLine(l.tele);
            const pts = []; for (let i = 1, n = Math.round(LEN / 2); i <= n; i++) { const p = l.o.clone().lerp(l.e, i / n); if (this.inHall(p.x, p.z, 1)) { p.y = this.landY(p); pts.push(p); } }
            if (pts.length) G.vfx.spikes(pts, { kind: 'rock', r: WID / 2 + 0.2, h: 1.6, n: 3, dur: 0.6, step: 0.012 });
            for (let i = 1; i <= 4; i++) { const p = l.o.clone().lerp(l.e, i / 4.5); G.fx.dust(p, V(0, 1, 0), 0x6a5a48, 4); }
            this.area(() => { if (!one.hit && segD(Pp.pos.x, Pp.pos.z, l.o, l.e) < WID / 2 + 0.4 && this.over() < 1.8) { one.hit = true; this.hit(DM.crack, 'aoe', l.o); Pp.vel.y = Math.max(Pp.vel.y, 5); } }, one, 0, { hit: false });
            if (this.phase >= 2) for (let i = 2; i <= 8; i += 3) { const p = l.o.clone().lerp(l.e, i / 9); if (this.inHall(p.x, p.z, 1)) C().zone(p, 1.8, 4, 'fire', DM.fire * this.dmgScale, { enemy: true, elem: 'fire', flat: true }); }
          }
        }
        if (a.t < W + DN + CR + 0.9) { this.stuck = true; return false; }
        return this.haul(a, W + DN + CR + 0.9, 0.6);
      }
      // 突進: the ram lowered, a run down a line (step aside); where it ends it strikes and rubble falls round it (out of the marks)
      a_charge(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.1, 0.8), AIM = 0.2;
        if (a.t < AIM) this.face(Pl().pos, dt, 4);
        if (!a.e && a.t >= AIM) {
          const f = this.fwd(); a.f = f; a.o = this.pos.clone().setY(0); a.e = a.o.clone();
          for (let d = 1; d <= 26; d++) { const x = a.o.x + f.x * d, z = a.o.z + f.z * d; if (!this.inHall(x, z, 4)) break; a.e.set(x, 0, z); }
          a.tele = G.fx.teleLine(a.o, a.e, 4, W - AIM, 0xff5030); a.sm = a.e.clone().addScaledVector(f, 3.5); a.smT = G.fx.telegraph(a.sm, 3, W - AIM + hd(a.o, a.e) / 16 * this.atkRate(), 0xff5030); // (where the ram strikes as the run ends)
          G.sfx.attackWind(this.pos, true); this.hint('charge', '⚠ 突進 — 横に出ろ');
        }
        const lowered = { pit: 0.42, hy: -0.18, hz: 0.06, hp: -0.1, gx: -0.16, gy: 1.0, gz: 0.25, ry: 0.06, re: -0.06 };
        if (a.t < W) { const k = seg(a.t, 0, W * 0.7); Object.assign(s, { pit: lerp(0.14, 0.42, k), hy: -0.18 * k, gx: -0.16, gy: lerp(1.12, 1.0, k), gz: lerp(-0.04, 0.25, k), ry: lerp(0.36, 0.06, k), re: -0.06, lf: 0.3, rf: -0.4 }); this.pr = 6; if (Math.random() < dt * 8) G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x6a5a48, 1); return false; }
        if (!a.stop) {
          Object.assign(s, lowered); this.mv = 1; this.walk = (this.walk || 0) + dt * 7; this.pr = 12;
          const bx = this.pos.x, bz = this.pos.z;
          const left = Math.max(0, (a.e.x - this.pos.x) * a.f.x + (a.e.z - this.pos.z) * a.f.z); // (what is left of the way itself: turned aside by a pillar he ran on past its end)
          if (left > 0.4) this.groundMove(a.f.x, a.f.z, Math.min(16, left / Math.max(dt, 1e-3)), dt, this.S.radius);
          const moved = Math.hypot(this.pos.x - bx, this.pos.z - bz);
          this.tread(dt * 2); if (Math.random() < dt * 14) G.fx.dust(this.pos.clone().setY(0.15), V(0, 1, 0), 0x6a5a48, 2);
          const Pp = Pl();
          this.each(a, 0, { hitP: false }, () => { const al = (Pp.pos.x - this.pos.x) * a.f.x + (Pp.pos.z - this.pos.z) * a.f.z, lat = Math.abs((Pp.pos.x - this.pos.x) * a.f.z - (Pp.pos.z - this.pos.z) * a.f.x); // (as wide as the lane drawn; from his back to the ram's head)
          if (!a.hitP && al > -1.2 && al < 3.6 && lat < 2 && Pp.pos.y < 3.3) { a.hitP = true; this.hit(DM.charge, 'melee', this.pos.clone()); Pp.vel.addScaledVector(a.f, 9); Pp.vel.x += -a.f.z * 6; Pp.vel.z += a.f.x * 6; Pp.vel.y = Math.max(Pp.vel.y, 5); } });
          if (left <= 0.5 || (moved < 0.02 && a.t > W + 0.2) || a.t > W + 3) {
            a.stop = a.t; const c = this.headW().setY(0), Pp2 = Pl();
            if (hd(c, a.sm) >= 1.5) G.fx.endTelegraph(a.smT);
            G.fx.explosion(c.clone().setY(0.6), 2.2, 0x7a5a3a, { decal: false, noRing: true }); G.fx.debris(c.clone().setY(1.2), (G.world.mats && G.world.mats.rock) || this.M.stone, 14, 0.3, 9); G.sfx.explosion(c, 1.4); Pp2.addShake(0.7);
            // (only at its mark - not where a pillar stopped it short - and not on one the run itself has struck)
            if (hd(c, a.sm) < 1.5) this.area(() => { if (!a.hitP && hd(Pp2.pos, a.sm) < 3 && Pp2.pos.y < 3) this.hit(DM.charge * 0.6, 'aoe', c); }, a, 0, { hitP: false });
            // rubble shaken down: two on you, three round where it struck
            a.rocks = []; const n = this.phase >= 2 ? 7 : 5;
            for (let i = 0; i < n; i++) {
              let p = null;
              for (let tr = 0; tr < 8 && !p; tr++) { const q = i < 2 ? Pp2.pos.clone().add(V(U.rand(-1.5, 1.5), 0, U.rand(-1.5, 1.5))) : c.clone().add(V(U.rand(-8, 8), 0, U.rand(-8, 8))); q.y = 0; if (this.inHall(q.x, q.z, 2)) p = q; }
              if (p) { p.y = this.landY(p, 99); a.rocks.push({ c: p, T: a.t + 1.1 + i * 0.12, done: false, tele: this.mark(p, 2.4, 1.1 + i * 0.12, 0xff5030) }); }
            }
            this.hint('rubble', '⚠ 瓦礫 — 印から離れろ');
          }
          return false;
        }
        Object.assign(s, lowered, { pit: 0.55, hp: -0.35 });
        if (a.rocks) for (const r of a.rocks) if (!r.done && a.t >= r.T) { r.done = true; this.blast(r.c, 2.4, DM.rubble, 0x7a6a58, 60); // (out of the roof: at any height)
          G.fx.debris(r.c.clone().setY(r.c.y + 3), (G.world.mats && G.world.mats.rock) || this.M.stone, 6, 0.3, 4); }
        if (a.t < a.stop + 0.9) { this.stuck = true; return false; }
        return this.haul(a, a.stop + 0.9, 0.6) && (!a.rocks || a.rocks.every((r) => r.done));
      }
      // 瓦礫投げ: the ram's head dug in and heaved up, the paving and stones flung in an arc onto where you are going (leave the marks)
      a_hurl(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.95, 0.8);
        if (a.t < W) {
          this.face(Pl().pos, dt, 3);
          const k1 = seg(a.t, 0, W * 0.55), k2 = seg(a.t, W * 0.55, W);
          Object.assign(s, { pit: lerp(0.14, 0.7, k1) - 0.2 * k2, hy: -0.2 * k1, hp: -0.3, gx: -0.2, gy: lerp(1.12, 0.95, k1) + 0.2 * k2, gz: 0.2, ry: 0.1, re: lerp(-0.1, -0.75, k1) + 0.3 * k2, lf: 0.3, rf: -0.25 });
          this.pr = 8;
          if (!a.dug && a.t > W * 0.5) { a.dug = true; const tp = this.headW(); G.fx.dust(tp.setY(0.2), V(0, 1, 0), 0x6a5a48, 8); G.sfx.breakObj && G.sfx.breakObj(tp, 'stone'); this.hint('hurl', '⚠ 瓦礫 — 印から離れろ'); }
          return false;
        }
        const k = seg(a.t, W, W + 0.2);
        Object.assign(s, { pit: lerp(0.55, -0.1, k), hy: -0.08, hp: 0.1, gx: -0.1, gy: lerp(1.1, 1.7, k), gz: lerp(0.2, 0.1, k), ry: 0.05, re: lerp(-0.45, 0.9, k), lf: 0.32, rf: -0.18 });
        this.pr = 26;
        if (!a.thrown && k > 0.6) {
          a.thrown = true;
          const Pp = Pl(), from = this.headW(), aim = Pp.pos.clone().addScaledVector(Pp.vel, 0.5).setY(0), dir = aim.clone().sub(this.pos).setY(0), L = dir.length() || 1; dir.divideScalar(L);
          const side = V(-dir.z, 0, dir.x), n = this.phase >= 2 ? 5 : 3, w = this.world;
          a.land = [];
          for (let i = 0; i < n; i++) {
            const t = aim.clone().addScaledVector(side, (i - (n - 1) / 2) * 3.2 + U.rand(-0.4, 0.4)).addScaledVector(dir, U.rand(-1.5, 1.5));
            t.x = U.clamp(t.x, 3, w.W - 3); t.z = U.clamp(t.z, 3, (w.arenaD || w.D) - 3); t.y = this.landY(t);
            const T = U.clamp(hd(from, t) / 20, 0.8, 1.35), g = 18;
            const vel = V((t.x - from.x) / T, (t.y - from.y + 0.5 * g * T * T) / T, (t.z - from.z) / T);
            C().spawnProjectile({ kind: 'boulder', pos: from.clone(), vel, grav: g, owner: 'enemy', dmg: DM.hurl * 0.5 * this.dmgScale, radius: 0.5, life: T + 0.05, attacker: this.main });
            a.land.push({ c: t, T: a.t + T * this.atkRate(), done: false, tele: this.mark(t, 2.2, T * this.atkRate(), 0xff5030) });
          }
          G.sfx.whoosh(0.7, 0.6); G.fx.dust(from, V(0, 1, 0), 0x6a5a48, 8);
        }
        if (a.land) for (const l of a.land) if (!l.done && a.t >= l.T) { l.done = true; this.blast(l.c, 2.2, DM.hurl, 0x7a6a58); G.fx.dust(l.c.clone().setY(l.c.y + 0.2), V(0, 1, 0), 0x6a5a48, 6); }
        return a.land && a.land.every((l) => l.done) && a.t > W + 0.6;
      }
      // 盾の壁 (phase 2): the shields brought round in front and walked forward; the front takes little (go round behind him)
      a_wall(a, dt) {
        const s = this.ps, SET = 0.8, GO = 3.4, OFF = 0.6, Pp = Pl();
        if (!a.init) { a.init = true; G.sfx.attackWind(this.pos, true); this.hint('wall', '⚠ 盾の壁 — 背中に回れ'); G.sfx.impact(this.pos, 'metal'); }
        const kin = seg(a.t, 0, SET), kout = seg(a.t, SET + GO, SET + GO + OFF);
        a.push = Math.max(0, (a.push || 0) - dt); const sv = a.push > 0.12 ? 1 : 0; // (the shields shoved into the one they strike, and drawn back)
        Object.assign(s, { sh: kin * (1 - kout), shp: sv, lm: 2, lx2: 0.12, ly2: 1.1, lz2: 0.5 + 0.25 * sv, pit: 0.3 + 0.1 * sv, hy: -0.12, hp: -0.15, gx: -0.36, gy: 1.05, gz: -0.25, ry: 0.15, re: 1.1, lf: 0.25, rf: -0.25 });
        this.pr = a.push > 0 ? 24 : 5;
        this.wallOn = a.t > SET * 0.5 && a.t < SET + GO + OFF * 0.5;
        const c = this.pos.clone().addScaledVector(this.fwd(), 2.1).setY(0), R = 2.1; // (as far as the shields get, shoved out before him: their top is 3.6 m up)
        if (!a.tele && a.t > 0.1) a.tele = G.fx.telegraph(c, R, SET + GO, 0xff5030); else if (a.tele) G.fx.teleMove(a.tele, c);
        if (a.t > SET && a.t < SET + GO) {
          this.face(Pp.pos, dt, 0.9);
          const f = this.fwd(); this.groundMove(f.x, f.z, 4.6 * this.speedK, dt, this.S.radius); this.mv = 0.6; this.walk = (this.walk || 0) + dt * 3.4; this.tread(dt);
          this.each(a, 0, { cd: 0 }, () => { a.cd = (a.cd || 0) - dt;
          if (a.cd <= 0 && hd(Pp.pos, c) < R && Pp.pos.y < 2.8) { a.cd = 0.9; a.push = 0.32; this.hit(DM.wall, 'melee', c); Pp.vel.addScaledVector(f, 13); Pp.vel.y = Math.max(Pp.vel.y, 3); G.sfx.impact(this.pos, 'metal'); } });
        }
        if (a.t >= SET + GO && a.tele) { G.fx.endTelegraph && G.fx.endTelegraph(a.tele); a.tele = null; }
        return a.t > SET + GO + OFF + 0.2;
      }

      // ---------------------------------------------------------------- the change of phase: he roars and tears the plate off; the
      // ram's head is struck on the floor and glows red
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null; this.stuck = false; this.wallOn = false;
        this.speedK = 1.15;
        G.ui.toast(`🔥 ${this.def.name}が鎧を捨てた`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.4, 1.0); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT;
        const k1 = seg(t, 0, 0.7), k2 = seg(t, 1.3, 1.5);
        Object.assign(s, { pit: lerp(0.14, -0.3, k1) + 0.9 * k2, hy: -0.28 * k2, hp: lerp(-0.06, 0.4, k1) - 0.7 * k2, lm: k1 < 1 ? 2 : 1, lx2: 0.15, ly2: 1.55, lz2: 0.2, gx: -0.2, gy: lerp(1.12, 1.6, k1) - 0.6 * k2, gz: 0.1 + 0.3 * k2, ry: 0.1, re: lerp(-0.1, 1.0, k1) - 1.6 * k2 });
        this.pr = t > 1.3 && t < 1.5 ? 30 : 6;
        if (!this.shOff && t > 0.75) {
          this.shOff = true; const J = this.J, p = this.pos.clone().setY(2.8);
          J.plate.visible = false; J.plate.scale.setScalar(0.001); for (const q of J.pauls) { q.visible = false; q.scale.setScalar(0.001); }
          G.fx.debris(p, this.M.plate, 10, 0.4, 6); G.sfx.breakObj && G.sfx.breakObj(p, 'metal'); G.sfx.impact(this.pos, 'metal');
        }
        if (!this.shHit && t > 1.5) { this.shHit = true; const c = this.headW().setY(0); G.fx.explosion(c.clone().setY(0.3), 2, 0xff6020, { decal: false, noRing: true }); G.fx.sparks(c.clone().setY(0.5), null, 16, 0xffa040, 7); G.sfx.explosion(c, 1.2); Pl().addShake(0.7); G.fx.ring(c.clone().setY(0.2), 10, 0xff6020, 0.6); }
        if (t > 2.6) { this.state = 'fight'; this.shHit = false; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the gate struck from behind: two blows shake it, the third
      // breaks it open and he steps through
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, J = this.J, Pp = Pl();
        const gate = J.gate; if (!this.iG) { this.iG = true; gate.visible = true; gate.scale.setScalar(1); }
        const HITS = [0.9, 1.9, 2.9];
        // drawn back and driven into the gate three times
        let k = 0; for (const h of HITS) { if (t > h - 0.6 && t < h + 0.25) k = t < h ? seg(t, h - 0.6, h - 0.05) : 1 - seg(t, h + 0.05, h + 0.25) * 0.2; }
        Object.assign(s, { pit: 0.25, hy: -0.1, gx: -0.2, gy: 1.12, gz: k > 0.95 ? 0.45 : lerp(-0.04, -0.38, k), ry: 0.06, re: -0.02, lf: 0.4, rf: -0.35 });
        this.pr = k > 0.95 ? 30 : 6;
        HITS.forEach((h, i) => {
          if (t < h || this['iH' + i]) return; this['iH' + i] = true;
          const c = this.pos.clone().addScaledVector(this.fwd(), 3.6).setY(2.5);
          G.sfx.breakObj && G.sfx.breakObj(c, 'wood'); G.sfx.explosion(c, 0.7 + i * 0.3); Pp.addShake(0.25 + i * 0.2);
          G.fx.dust(c.clone().setY(0.4), V(0, 1, 0), 0x6a5a48, 8 + i * 4); G.fx.debris(c, this.M.wood, 4 + i * 6, 0.25, 6);
          if (i === 2) G.fx.debris(c, this.M.wood, 14, 0.35, 10);
        });
        // the leaves shudder, then go down flat
        const fall = seg(t, HITS[2], HITS[2] + 0.45);
        J.leaves.forEach((lj, i) => { const sh = t < HITS[2] ? Math.sin(t * 40) * 0.02 * Math.max(0, 1 - Math.min(...HITS.map((h) => Math.abs(t - h))) * 3) : 0; lj.rotation.set(sh + fall * (PI / 2 - 0.05), (i ? -1 : 1) * fall * 0.25, 0); lj.position.z = fall * 0.6; lj.position.y = fall * 0.15; });
        if (t > HITS[2] + 0.2) { this.face(Pp.pos, dt, 1.2); }
        if (t > 3.5 && !this.iS2) { this.iS2 = true; G.sfx.monster(this.pos, 'roar', 0.36, 1.2); Pp.addShake(0.5); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 3.5 && t < 4.4) { Object.assign(s, { pit: -0.15, hp: 0.3, gy: 1.6, re: 0.9, gz: 0.1 }); this.pr = 5; }
        // the broken gate goes down into its dust
        const gone = seg(t, 4.4, 4.9);
        if (gone > 0) { gate.position.y = -7 * gone; if (!this.iD) { this.iD = true; G.fx.smoke(gate.getWorldPosition(V()).setY(1), 10, 3, 0x6a5a48, 0.5, 1.4); } }
        if (t > 4.9) { gate.visible = false; gate.scale.setScalar(0.001); this.state = 'fight'; this.yOff = 0; this.cd = 1.0; }
      }

      // ---------------------------------------------------------------- the fall: the ram planted head down like a staff, he leans
      // on it and dies standing; then the ram tips over and he goes down on his knees
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps;
        Object.assign(s, POSE0);
        const k1 = seg(t, 0, 1.0), sag = seg(t, 1.0, 2.6), tip = seg(t, 3.0, 3.8), knee = seg(t, 3.4, 4.3);
        Object.assign(s, { pit: lerp(0.14, 0.55, k1) + 0.25 * sag, hp: -0.3 * k1 - 0.5 * sag, hy: -0.12 * k1 - 0.55 * knee, lf: 0.3, rf: -0.2,
          gx: lerp(-0.22, -0.05, k1), gy: lerp(1.12, 1.45, k1) - 0.6 * tip, gz: lerp(-0.04, 0.5, k1) + 0.9 * tip, ry: lerp(0.36, 0.0, k1), re: lerp(-0.1, -1.45, k1) + 1.4 * tip, lm: tip > 0.3 ? 0 : 1 });
        if (t > 1.0 && !this.dP) { this.dP = true; const c = this.headW().setY(0.1); G.fx.dust(c, V(0, 1, 0), 0x6a5a48, 8); G.sfx.breakObj && G.sfx.breakObj(c, 'stone'); }
        if (t > 3.8 && !this.dT) { this.dT = true; const c = this.headW().setY(0.2); G.fx.dust(c, V(0, 1, 0), 0x6a5a48, 12); G.sfx.explosion(c, 0.8); Pl().addShake(0.4); }
        if (t > 4.3 && !this.dK) { this.dK = true; G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x6a5a48, 12); G.sfx.impact(this.pos, 'metal'); }
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 5; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 5.4) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      updateHits() { this.look(); super.updateHits(); }
      look() {
        if (!this.J) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        // the ram's head red hot from phase 2 (read off the plate gone: a guest's copy is shown that by the host's rows)
        const hot = this.J.plate.visible ? 0 : 1;
        this.heat += ((hot ? 1 : 0) - this.heat) * 0.05;
        this.M.head.emissiveIntensity = this.heat * (1.1 + 0.25 * Math.sin(performance.now() * 0.006));
      }
      kill() { super.kill(); this.stuck = false; this.wallOn = false; }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move) and what the
  // fairness floors read (bosses5.js); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'thrust', k: 'swipe', max: 7.4, w: 2.6, wind: 1.05, onto: 2.9 },
    { id: 'sweep', k: 'swipe', max: 5.2, w: 2.4, wind: 1.0, onto: 2.4 },
    { id: 'slam', k: 'slam', min: 4, max: 40, w: 2, wind: 1.1, onto: 1.6 },
    { id: 'charge', k: 'charge', min: 9, w: 1.6, wind: 1.1, onto: 3.2 },
    { id: 'hurl', k: 'fling', min: 10, w: 1.6, wind: 0.95, onto: 99 },
    { id: 'wall', k: 'charge', min: 5, max: 22, w: 1.5, phase: 2, onto: 2.7 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '門破りの巨兵', title: 'THE GATEBREAKER', icon: '🛡️', field: true,
      desc: '城門を独りで打ち破る攻城の巨兵。鉄の頭を付けた破城槌を振るう。',
      mech: ['背中が弱点', '突きは横へ・横薙ぎは跳ぶ・地割れは線から出る', '突きや打ちつけの後は槌を引き戻す — 撃ちどき', 'HP50%で鎧を捨て槌の頭が焼ける・盾の壁は回り込む'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Giant;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'volt'];
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_gate', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).gate = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossGate = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
