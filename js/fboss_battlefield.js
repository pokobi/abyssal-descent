'use strict';
// 首無しの騎将 (fb_battlefield): the guardian of the old battlefield, met there every time (G.Run.FIELD_BOSS.battlefield).
// A headless marshal in rusted plate on a war horse of bare bone: a torn caparison over its rump, a rusted chest plate and
// chanfron, the ribs open between. A long lance couched, a heater shield on the left arm, a torn standard on a pole at his back
// and the broken arrows of the field still in him. Horse and man are one guardian.
//  phase 1 (100-50%), mounted: the lance charge down a line (step aside), the lance swept round low (jump it), the horse reared
//    and brought down on its fore hooves (get out of the circle), the standard raised and arrows called down on marks round you
//    (leave the marks; shoot the standard down and the rain stops), javelins thrown while riding round you (leave the marks)
//  phase 2 (50-0%): the horse goes down and crumbles; he fights on foot with sword and shield, nearer and faster - a three blow
//    combination (back off), a rush behind the shield down a line (step aside), and the standard and javelins as before
// Weak: the stump of his neck (part 'head'). Shooting the standard down while it is raised stops the rain and staggers him.
// Every moving piece is a node under the root, so a co-op guest's copy is posed by the host's rows; what is hit (horse and man,
// then the man alone, the standard while raised) is read off nodes too.
(function () {
  const ID = 'fb_battlefield';
  // ---- the numbers in one place (pokobi to look over): the surface tier, R.TIER_POW.grave (4000 health, a blow of 22) ----
  const BASE = { hp: 4000 };
  const DM = { charge: 30, sweep: 24, rear: 30, arrow: 16, jav: 18, combo: 22, rush: 26 };
  const PH = 0.5;                   // phase 2 (on foot) begins at this fraction of health
  const SPEED = [6.5, 5.6];         // mounted, on foot
  const NECK = 1.5, DAZE = 1.4, FLAG_HITS = 8;   // taken at the neck stump; while staggered by the standard's fall; hits to fell it
  const HK = 1.6, K = 1.7;         // the horse over a real horse's measure; the man over a man's
  const GU = 0.2, RU = 0.12;      // the low sweep over a floor 1 m up: the lance's grip so much higher, its head tipped up so much
  const CK = 1.8;                   // the sculpted shapes' cell, over the one written at each
  const HIP_H = 1.35;               // the horse's hind hip above the ground (horse measure)

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _s = V(), _p = V(), _sc = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
  const FWD = V(0, 0, 1);
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const segD = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, k = c01(((x - a.x) * ex + (z - a.z) * ez) / L2); return Math.hypot(x - a.x - ex * k, z - a.z - ez * k); };
  const DUST = 0x7a6a54;

  // the colours of each one of a group: 0 rusted iron / old ivory / faded crimson, 1 blue steel / grey bone / blue, 2 soot black /
  // dark bone / black. ember: the smoulder in the neck stump
  const VAR = [
    { plate: 0xffffff, bone: 0xffffff, cloth: 0xa84a3a, ember: 0xff4a18 },
    { plate: 0xb4c4e4, bone: 0xd4d6d8, cloth: 0x4e66a8, ember: 0xff8a30 },
    { plate: 0x6e6862, bone: 0x9a8a72, cloth: 0x3a3632, ember: 0xff2a10 },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 1.0, hipX: 0.12, L1: 0.48, L2: 0.46, ank: 0.08, spY: 0.1, T: 0.62, shX: 0.3, A1: 0.4, A2: 0.37, g: 1.45, gn: 1.5, hs: 1.35, hd: 1.3, gripY: 0.115, belly: 0.05, foot: 1.25 };
  const IRON = [0.54, 0.53, 0.52], RUST = [0.46, 0.32, 0.22], LEATH = [0.4, 0.3, 0.21], WOOD = [0.46, 0.34, 0.22], MAIL = [0.48, 0.47, 0.46], GREY = [0.82, 0.77, 0.7];
  const BONE = [0.74, 0.68, 0.56], EARTH = [0.45, 0.38, 0.29];
  // the legs: [x, y, z] of the top joint in the horse's space, the three lengths, the rest angles, hind or fore, the gait's phase
  // (walk, gallop)
  const LEGS = [
    { x: -0.2, y: -0.12, z: 1.5, l: [0.4, 0.45, 0.4], r: [0.35, -0.35, 0], hind: false, ph: [0.75, 0.6] },
    { x: 0.2, y: -0.12, z: 1.5, l: [0.4, 0.45, 0.4], r: [0.35, -0.35, 0], hind: false, ph: [0.25, 0.5] },
    { x: -0.22, y: 0, z: 0, l: [0.45, 0.5, 0.42], r: [-0.4, 0.95, -0.55], hind: true, ph: [0.5, 0.1] },
    { x: 0.22, y: 0, z: 0, l: [0.45, 0.5, 0.42], r: [-0.4, 0.95, -0.55], hind: true, ph: [0, 0] },
  ];
  const SEAT = V(0, -0.49, 1.05);   // where the rider's own root sits on the horse (horse measure, off its hind hip)
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, hue, fbm } = H, T = P.T, Gm = {};
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell * CK, col, uvk);
    const rust = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 9, z * 9), r = c01((n - 0.5) * 3) * 0.85; for (let i = 0; i < 3; i++) o[i] = lerp(IRON[i], RUST[i], r) * (0.8 + 0.3 * fbm(x * 40, y * 40 + seed, z * 40)); };
    const bone = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 6 + seed, y * 6, z * 6), d = c01((n - 0.42) * 2.4) * 0.8, k = 0.8 + 0.3 * fbm(x * 26, y * 26 + seed, z * 26) - (ny < -0.3 ? 0.18 : 0); for (let i = 0; i < 3; i++) o[i] = lerp(BONE[i], EARTH[i], d) * k; };
    const cloth = (seed) => (x, y, z, nx, ny, nz, o) => { const k = 0.72 + 0.35 * fbm(x * 8 + seed, y * 8, z * 8) - 0.2 * c01(-y * 0.8); for (let i = 0; i < 3; i++) o[i] = GREY[i] * k; };
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 8);
    // ---- the horse (horse measure, its space off the hind hip: +z forward)
    // the pelvis: a block of bone, the wings of the hip, the sockets
    Gm.pelvis = sculpt((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.06, -0.08, 0.2, 0.13, 0.3);
      d = S.smin(d, S.ell(ax, y, z, 0.17, 0.14, 0.12, 0.1, 0.06, 0.15), 0.06);
      d = S.smin(d, S.cap(ax, y, z, 0.12, -0.02, -0.3, 0.2, 0.02, 0.02, 0.05), 0.05);
      d = S.smax(d, -S.sph(ax, y, z, 0.12, 0.02, -0.15, 0.07), 0.02);
      return d;
    }, [-0.34, -0.16, -0.45], [0.34, 0.26, 0.32], 0.016, bone(1), 4);
    // the backbone from the tail's root to the withers, each with its spine standing up (tallest at the withers), the tail
    {
      const parts = [];
      for (let i = 0; i <= 16; i++) {
        const z = lerp(-0.38, 1.68, i / 16), y = 0.18 + 0.12 * c01((z - 1.1) / 0.5) - 0.03 * Math.sin(c01(z / 1.2) * PI), sp = 0.06 + 0.22 * Math.exp(-Math.pow((z - 1.48) / 0.24, 2));
        parts.push(xf(new THREE.CylinderGeometry(0.048, 0.05, 0.08, 7), [0, y, z], [PI / 2, 0, 0]));
        parts.push(xf(new THREE.BoxGeometry(0.03, sp, 0.05), [0, y + sp * 0.5, z - 0.02], [-0.25, 0, 0]));
        if (i % 2 === 0 && z < 1.2) parts.push(xf(new THREE.BoxGeometry(0.2, 0.022, 0.04), [0, y, z]));
      }
      for (let i = 0; i < 7; i++) { const k = i / 6; parts.push(xf(new THREE.CylinderGeometry(0.04 - 0.022 * k, 0.04 - 0.02 * k, 0.07, 6), [0, 0.12 - 0.62 * k * k - 0.05 * k, -0.42 - 0.22 * k], [PI / 2 + 0.3 + 1.0 * k, 0, 0])); }
      Gm.spine = paint(cmerge(parts), bone(2), 6);
    }
    // the ribs: hoops hung from the backbone, deepest at the front; the breast bone under them
    {
      const parts = [];
      for (let i = 0; i < 11; i++) {
        const k = i / 10, z = lerp(0.5, 1.5, k), ry = lerp(0.4, 0.5, Math.sin(k * PI * 0.8)), rx = lerp(0.33, 0.4, Math.sin(k * PI * 0.7)), y = 0.2 + 0.1 * c01((z - 1.1) / 0.5) - ry;
        parts.push(xf(new THREE.TorusGeometry(0.34, 0.026, 4, 18), [0, y, z], [-0.18, 0, 0], [rx / 0.34, ry / 0.34, 1]));
      }
      parts.push(xf(cap(0.045, 0.85), [0, -0.3, 1.2], [PI / 2 - 0.12, 0, 0]));
      Gm.ribs = paint(cmerge(parts), bone(3), 6);
    }
    // the shoulder blades over the fore legs
    Gm.blade = paint(cmerge([-1, 1].map((s) => xf(new THREE.BoxGeometry(0.03, 0.42, 0.2), [s * 0.33, 0.05, 1.5], [0.35, 0, s * 0.12]))), bone(4), 6);
    // the neck: its bones along +z, and the iron lames over its crest
    {
      const parts = [];
      for (let i = 0; i < 7; i++) { const k = i / 6; parts.push(xf(new THREE.CylinderGeometry(0.08 - 0.02 * k, 0.082 - 0.02 * k, 0.12, 7), [0, 0, 0.07 + k * 0.86], [PI / 2, 0, 0])); parts.push(xf(new THREE.BoxGeometry(0.12, 0.035, 0.06), [0, 0.05, 0.07 + k * 0.86])); }
      Gm.neck = paint(cmerge(parts), bone(5), 6);
      Gm.crinet = sculpt((x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, -0.02, 0.5, 0.16, 0.17, 0.58), -S.ell(x, y, z, 0, -0.02, 0.5, 0.13, 0.14, 0.55), 0.01); d = S.smax(d, 0.02 - y, 0.01); for (let i = 1; i < 6; i++) d = S.smax(d, -S.box(x, y, z, 0, 0, i * 0.17, 0.3, 0.3, 0.006, 0.002), 0.003); return d; }, [-0.19, -0.02, -0.1], [0.19, 0.17, 1.1], 0.012, rust(6), 5);
    }
    // the skull, along +z (the face down the neck's line): the brain case, the long face, the hollows of the eyes and the nose,
    // the upper teeth; the iron chanfron over the face with its spike
    Gm.skull = sculpt((x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, 0.0, 0.06, 0.12, 0.11, 0.13);
      d = S.smin(d, S.cone(x, y, z, 0, -0.01, 0.1, 0, -0.04, 0.52, 0.1, 0.055), 0.06);
      d = S.smin(d, S.cap(ax, y, z, 0.1, -0.02, 0.06, 0.07, -0.08, 0.2, 0.025), 0.03);
      d = S.smax(d, -S.sph(ax, y, z, 0.11, 0.03, 0.12, 0.05), 0.01);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.02, 0.46, 0.035, 0.03, 0.1), 0.01);
      d = S.smin(d, S.box(x, y, z, 0, -0.09, 0.4, 0.045, 0.02, 0.1, 0.01), 0.01);
      return d;
    }, [-0.16, -0.14, -0.1], [0.16, 0.14, 0.6], 0.008, (x, y, z, nx, ny, nz, o) => { bone(7)(x, y, z, nx, ny, nz, o); const ax = Math.abs(x); if ((Math.hypot(ax - 0.11, y - 0.03, z - 0.12) < 0.058) || (Math.abs(x) < 0.05 && Math.abs(y - 0.02) < 0.04 && z > 0.38)) { o[0] *= 0.15; o[1] *= 0.13; o[2] *= 0.11; } }, 5);
    Gm.chanfron = paint(cmerge([xf(new THREE.BoxGeometry(0.15, 0.016, 0.42), [0, 0.085, 0.28], [-0.09, 0, 0]), xf(new THREE.ConeGeometry(0.03, 0.16, 6), [0, 0.15, 0.1], [-0.5, 0, 0]), xf(new THREE.TorusGeometry(0.06, 0.012, 4, 10, PI), [0, 0.07, 0.12], [0, 0, 0])]), rust(8), 5);
    Gm.jaw = paint(cmerge([-1, 1].map((s) => xf(new THREE.BoxGeometry(0.025, 0.05, 0.46), [s * 0.06, -0.03, 0.22], [0, -s * 0.08, 0])).concat([xf(new THREE.BoxGeometry(0.12, 0.03, 0.12), [0, -0.01, 0.42])])), bone(9), 6);
    // a leg's three bones (each from its joint down -y), the knob of the joint, the iron shod hoof
    Gm.legs = LEGS.map((L, i) => L.l.map((l, j) => paint(cmerge([xf(cap(j === 0 ? 0.065 : 0.05, l - 0.08), [0, -l * 0.5, 0]), xf(new THREE.SphereGeometry(j === 0 ? 0.095 : 0.075, 8, 6), [0, 0, 0])]), bone(10 + i * 3 + j), 6)));
    Gm.hoof = paint(cmerge([xf(new THREE.CylinderGeometry(0.06, 0.08, 0.09, 9), [0, -0.035, 0.02]), xf(new THREE.SphereGeometry(0.055, 7, 5), [0, 0.03, 0])]), rust(30), 5);
    // the caparison over the rump: a shell of cloth, its hem torn, cut away where the saddle sits; the chest plate
    Gm.capar = sculpt((x, y, z) => {
      const e = S.ell(x, y, z, 0, 0.12, 0.3, 0.43, 0.34, 0.85);
      let d = S.smax(e, -(e + 0.045), 0.005);
      const hem = -0.3 + 0.12 * fbm(x * 6, z * 6, 3) + 0.08 * Math.sin(z * 23 + x * 5);
      d = S.smax(d, hem - y, 0.01); d = S.smax(d, z - 0.8, 0.02);
      return d;
    }, [-0.5, -0.44, -0.6], [0.5, 0.5, 0.86], 0.02, cloth(11), 3);
    Gm.peytral = sculpt((x, y, z) => { const e = S.ell(x, y, z, 0, -0.06, 1.56, 0.42, 0.36, 0.32); let d = S.smax(e, -(e + 0.04), 0.005); d = S.smax(d, 1.62 - z, 0.01); d = S.smax(d, y - 0.14, 0.01); d = S.smax(d, -0.36 - y, 0.01); return d; }, [-0.46, -0.44, 1.56], [0.46, 0.2, 1.92], 0.014, rust(12), 5);
    Gm.saddle = paint(cmerge([xf(new THREE.BoxGeometry(0.34, 0.08, 0.5), [0, 0.45, 1.05]), xf(new THREE.BoxGeometry(0.3, 0.16, 0.06), [0, 0.52, 1.29], [-0.3, 0, 0]), xf(new THREE.BoxGeometry(0.34, 0.2, 0.06), [0, 0.54, 0.8], [0.35, 0, 0]),
      xf(new THREE.BoxGeometry(0.02, 0.44, 0.36), [-0.29, 0.26, 1.07], [0, 0, 0.18]), xf(new THREE.BoxGeometry(0.02, 0.44, 0.36), [0.29, 0.26, 1.07], [0, 0, -0.18])]), hue(LEATH, 0.25, 8, 13), 6);
    // ---- the rider (a man's measure, his own skeleton off fieldbody_c.js)
    const trunk = H.trunkFn(P);
    Gm.coat = sculpt((x, y, z) => trunk(x, y, z) - 0.03, [-0.5, -0.22, -0.36], [0.5, T + 0.12, 0.36], 0.013, hue(LEATH, 0.2, 12, 3), 6);
    Gm.plate = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.08, -(t - 0.045), 0.006);
      d = S.smax(d, y - T * 0.94, 0.01); d = S.smax(d, 0.04 - y, 0.01);
      d = S.smax(d, -S.sph(Math.abs(x), y, z, P.shX + 0.02, T - 0.06, -0.01, 0.15), 0.02);
      d = S.smin(d, S.smax(S.cap(x, y, z, 0, 0.1, 0.0, 0, T * 0.85, 0.0, 0.2), S.smax(t - 0.095, 0.02 - z, 0.01), 0.01) + Math.abs(x) * 0.9, 0.01);
      for (const yy of [0.12, 0.22]) d = S.smax(d, -S.box(x, y, z, 0, yy, 0.25, 0.4, 0.004, 0.1, 0.002), 0.003);
      return d;
    }, [-0.52, -0.05, -0.38], [0.52, T + 0.08, 0.38], 0.012, rust(14), 5);
    // the gorget round the stump of the neck, and the stump itself (its own material: it smoulders)
    Gm.gorget = sculpt((x, y, z) => { let d = S.tor(x, y, z, 0, T + 0.01, -0.005, 0, 1, 0, 0.1, 0.045); d = S.smin(d, S.cone(x, y, z, 0, T - 0.04, 0, 0, T + 0.05, 0, 0.16, 0.14), 0.02); d = S.smax(d, -S.cone(x, y, z, 0, T - 0.06, 0, 0, T + 0.12, 0, 0.1, 0.1), 0.01); return d; }, [-0.22, T - 0.1, -0.22], [0.22, T + 0.12, 0.22], 0.009, rust(15), 5);
    Gm.stump = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, T + 0.04, 0, 0.1, 0.05, 0.1); d += 0.012 * Math.sin(x * 70) * Math.sin(z * 60); return d; }, [-0.13, T - 0.03, -0.13], [0.13, T + 0.11, 0.13], 0.008, (x, y, z, nx, ny, nz, o) => { const k = 0.4 + 0.6 * fbm(x * 30, y * 30, z * 30); o[0] = 0.32 * k; o[1] = 0.08 * k; o[2] = 0.05 * k; }, 8);
    Gm.paul = sculpt((x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, 0.01, 0, 0.18, 0.15, 0.18), -S.ell(x, y, z, 0, 0.0, 0, 0.14, 0.11, 0.14), 0.008); d = S.smax(d, -(y + 0.15), 0.01); for (const yy of [-0.04, -0.09]) d = S.smax(d, -S.box(x, y, z, 0, yy, 0, 0.3, 0.004, 0.3, 0.002), 0.003); return d; }, [-0.21, -0.19, -0.21], [0.21, 0.19, 0.21], 0.011, rust(16), 5);
    const ua = H.upperArmFn(P), fa = H.forearmFn(P);
    Gm.sleeve = sculpt((x, y, z) => ua(x, y, z) - 0.035 - 0.003 * Math.sin(y * 120), [-0.16, -P.A1 - 0.1, -0.16], [0.16, 0.12, 0.16], 0.013, (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.2 * Math.sin(y * 120); for (let i = 0; i < 3; i++) o[i] = MAIL[i] * k; }, 6);
    Gm.vamb = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.042; d = S.smax(d, -(y + P.A2 - 0.06), 0.01); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.12, 0, 0, -P.A2 + 0.05, 0, 0.09, 0.105), 0.015); return d; }, [-0.16, -P.A2 - 0.06, -0.16], [0.16, 0.1, 0.16], 0.012, rust(17), 5);
    Gm.handR = sculpt((x, y, z) => H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.016, [-0.11, -0.3, -0.12], [0.15, 0.08, 0.14], 0.0085, hue(LEATH, 0.25, 30, 12), 16);
    Gm.handL = H.flipX(Gm.handR);
    Gm.seat = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.04, [-0.34, -0.24, -0.28], [0.34, 0.26, 0.28], 0.013, hue(LEATH, 0.2, 12, 6), 6);
    // the torn tabard hung from the belt, front and back
    Gm.tabard = sculpt((x, y, z) => { const hem = -0.62 + 0.1 * fbm(x * 9, 5, 1) + 0.06 * Math.sin(x * 31); let d = S.box(Math.abs(x), y, Math.abs(z), 0, -0.25, 0.2, 0.2, 0.4, 0.016, 0.01); d = S.smax(d, hem - y, 0.01); return d; }, [-0.24, -0.7, -0.26], [0.24, 0.18, 0.26], 0.011, cloth(18), 4);
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.035 - 0.003 * Math.sin(y * 120), [-0.19, -P.L1 - 0.1, -0.19], [0.19, 0.1, 0.19], 0.013, (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.2 * Math.sin(y * 120); for (let i = 0; i < 3; i++) o[i] = MAIL[i] * k; }, 6);
    Gm.knee = sculpt((x, y, z) => S.smax(S.ell(x, y, z, 0, 0, 0.05, 0.1, 0.09, 0.08), -z + 0.01, 0.01), [-0.13, -0.12, -0.06], [0.13, 0.12, 0.16], 0.01, rust(19), 5);
    Gm.greave = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.042; d = S.smax(d, y + 0.04, 0.01); return d; }, [-0.16, -P.L2 - 0.05, -0.16], [0.16, 0.08, 0.16], 0.012, rust(20), 5);
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.025, [-0.12, -P.ank - 0.05, -0.15], [0.12, 0.1, 0.34], 0.01, rust(21), 5);
    // the heater shield (face +z): planks under an iron rim, battered
    Gm.shield = sculpt((x, y, z) => { const ax = Math.abs(x); let d = S.box(x, y, z, 0, 0.1, 0, 0.27, 0.22, 0.025, 0.01); const tip = S.smax(ax - 0.27 * c01((y + 0.42) / 0.3), S.box(x, y, z, 0, -0.2, 0, 0.27, 0.22, 0.025, 0.01), 0.01); d = Math.min(d, tip); d = S.smax(d, -S.sph(x, y, z, 0.12, 0.2, 0.05, 0.035), 0.01); return d - 0.004 * Math.max(0, Math.sin(x * 40)); }, [-0.31, -0.48, -0.05], [0.31, 0.36, 0.05], 0.011, (x, y, z, nx, ny, nz, o) => { const ax = Math.abs(x), edge = ax > 0.23 || y > 0.27 || (y < -0.1 && ax > 0.27 * c01((y + 0.42) / 0.3) - 0.04); if (edge) rust(22)(x, y, z, nx, ny, nz, o); else { hue(WOOD, 0.3, 8, 23)(x, y, z, nx, ny, nz, o); const k = 0.75 + 0.25 * Math.abs(Math.sin(x * 38)); o[0] *= k; o[1] *= k; o[2] *= k; } }, 5);
    // the weapons, each with its grip at 0 and pointing +z: the lance (ash and iron, its pennant long torn away), the sword, a
    // javelin
    Gm.lanceW = paint(cmerge([xf(new THREE.CylinderGeometry(0.03, 0.045, 3.4, 8), [0, 0, 1.0], [PI / 2, 0, 0]), xf(new THREE.CylinderGeometry(0.04, 0.035, 0.5, 8), [0, 0, -0.55], [PI / 2, 0, 0])]), hue(WOOD, 0.3, 6, 24), 6);
    Gm.lanceI = paint(cmerge([xf(new THREE.ConeGeometry(0.16, 0.42, 10, 1, true), [0, 0, 0.2], [-PI / 2, 0, 0]), xf(new THREE.ConeGeometry(0.045, 0.34, 6), [0, 0, 2.86], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.04, 0.012, 4, 8), [0, 0, 2.66])]), rust(25), 5);
    Gm.sword = paint(cmerge([xf(new THREE.BoxGeometry(0.075, 0.014, 1.0), [0, 0, 0.62]), xf(new THREE.ConeGeometry(0.038, 0.12, 4), [0, 0, 1.17], [PI / 2, 0, 0], [1, 0.25, 1]), xf(new THREE.BoxGeometry(0.34, 0.03, 0.04), [0, 0, 0.11]), xf(new THREE.SphereGeometry(0.035, 6, 5), [0, 0, -0.12])]), rust(26), 5);
    Gm.grip = paint(xf(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 6), [0, 0, 0], [PI / 2, 0, 0]), hue(LEATH, 0.2, 20, 27));
    Gm.jav = paint(cmerge([xf(new THREE.CylinderGeometry(0.018, 0.022, 1.5, 6), [0, 0, 0.3], [PI / 2, 0, 0]), xf(new THREE.ConeGeometry(0.035, 0.2, 5), [0, 0, 1.12], [PI / 2, 0, 0])]), hue(WOOD, 0.3, 6, 28), 6);
    // the standard: its pole (along +y), the crossbar, and the cloth hung from it in torn strips
    Gm.pole = paint(cmerge([xf(new THREE.CylinderGeometry(0.024, 0.03, 2.5, 6), [0, 0.95, 0]), xf(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 5), [0, 2.1, 0], [0, 0, PI / 2]), xf(new THREE.ConeGeometry(0.03, 0.16, 5), [0, 2.28, 0])]), hue(WOOD, 0.3, 6, 29), 6);
    { const parts = []; const N = 6; for (let i = 0; i < N; i++) { const len = 0.75 + 0.55 * Math.abs(Math.sin(i * 2.7 + 1)), x = lerp(-0.34, 0.34, i / (N - 1)); parts.push(xf(new THREE.BoxGeometry(0.12, len, 0.012, 1, 3, 1), [x, -len * 0.5, 0], [0, 0, (i - 2.5) * 0.02])); } Gm.flag = paint(cmerge(parts), cloth(31), 3); }
    Gm.arrow = paint(cmerge([xf(new THREE.CylinderGeometry(0.006, 0.006, 0.32, 4), [0, 0.16, 0]), xf(new THREE.BoxGeometry(0.002, 0.07, 0.03), [0, 0.28, 0]), xf(new THREE.BoxGeometry(0.03, 0.07, 0.002), [0, 0.28, 0])]), hue([0.55, 0.48, 0.36], 0.2, 20, 32));
    GEO = Gm;
    return Gm;
  }
  function mkMat(list, tex, o) { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }); HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m; }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint, T = P.T;
    const all = [];
    const M = b.M = {
      plate: mkMat(all, 'steel', { roughness: 0.6, metalness: 0.45 }), bone: mkMat(all, 'rock', { roughness: 1 }), cloth: mkMat(all, 'wool', { roughness: 1 }),
      leath: mkMat(all, 'leather', { roughness: 0.8 }), mail: mkMat(all, 'steel', { roughness: 0.65, metalness: 0.45 }), wood: mkMat(all, 'walnut', { roughness: 0.85 }),
      stump: mkMat(all, 'leather', { roughness: 0.7 }),
    };
    M.stump.emissive = new THREE.Color(0xff4a18); M.stump.emissiveIntensity = 0.6;
    M.all = all;
    // ---- the horse
    const hk = joint(r, 0, 0, -0.75 * HK); hk.scale.setScalar(HK);
    const hp = joint(hk, 0, HIP_H, 0);
    put(hp, Gm.pelvis, M.bone); put(hp, Gm.spine, M.bone); put(hp, Gm.ribs, M.bone); put(hp, Gm.blade, M.bone);
    put(hp, Gm.capar, M.cloth); put(hp, Gm.peytral, M.plate); put(hp, Gm.saddle, M.leath);
    const neck = joint(hp, 0, 0.34, 1.62); put(neck, Gm.neck, M.bone); put(neck, Gm.crinet, M.plate);
    const head = joint(neck, 0, 0, 1.0); head.scale.setScalar(1.15); put(head, Gm.skull, M.bone); put(head, Gm.chanfron, M.plate);
    const jaw = joint(head, 0, -0.07, 0.06); put(jaw, Gm.jaw, M.bone);
    const legs = LEGS.map((L, i) => {
      const a = joint(hp, L.x, L.y, L.z), bj = joint(a, 0, -L.l[0], 0), cj = joint(bj, 0, -L.l[1], 0), f = joint(cj, 0, -L.l[2], 0);
      put(a, Gm.legs[i][0], M.bone); put(bj, Gm.legs[i][1], M.bone); put(cj, Gm.legs[i][2], M.bone); put(f, Gm.hoof, M.plate);
      return { a, b: bj, c: cj, f, L };
    });
    for (const [x, y, z, rx, rz] of [[0.34, 0.1, 0.25, -1.2, 0.5], [-0.28, 0.25, 0.5, -0.9, -0.6], [0.36, 0.0, 1.25, -1.4, 0.8]]) put(hp, Gm.arrow, M.wood, x, y, z, rx, 0, rz);
    const seat = joint(hp, SEAT.x, SEAT.y, SEAT.z);
    // ---- the rider (his own root, placed each frame on the saddle or on the ground)
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, arms, L } = J;
    put(spine, Gm.coat, M.leath); put(hips, Gm.seat, M.leath); put(hips, Gm.tabard, M.cloth);
    const plate = joint(spine, 0, 0, 0); put(plate, Gm.plate, M.plate); put(spine, Gm.gorget, M.plate); put(spine, Gm.stump, M.stump);
    for (const A of arms) { put(A.sh, Gm.sleeve, M.mail); put(A.el, Gm.vamb, M.plate); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.leath); const pj = joint(A.sh, A.s * 0.02, 0.02, 0); put(pj, Gm.paul, M.plate); pj.rotation.z = A.s * -0.25; }
    for (const l of L) { put(l.hip, Gm.thigh, M.mail); put(l.kn, Gm.knee, M.plate); put(l.kn, Gm.greave, M.plate); put(l.an, Gm.foot, M.plate); }
    put(arms[1].el, Gm.shield, M.wood, 0.1, -P.A2 * 0.5, 0.02, 0, PI / 2, 0);
    for (const [x, y, rx, rz] of [[0.16, T * 0.45, -2.0, 0.4], [-0.22, T * 0.7, -2.3, -0.3], [0.05, T * 0.25, -1.8, 0.1]]) put(spine, Gm.arrow, M.wood, x, y, -0.2, rx, 0, rz);
    // the standard at his back (raised high to call the arrows)
    const ban = joint(spine, 0.1, T * 0.3, -0.2); put(ban, Gm.pole, M.wood);
    const flag = joint(ban, 0, 2.1, 0.0); put(flag, Gm.flag, M.cloth);
    // the weapon in his right hand: the lance (mounted), the sword (on foot), a javelin (thrown)
    const wpn = joint(rk, 0, 0, 0);
    const lance = joint(wpn, 0, 0, 0); put(lance, Gm.lanceW, M.wood); put(lance, Gm.lanceI, M.plate);
    const sword = joint(wpn, 0, 0, 0); put(sword, Gm.sword, M.plate); put(sword, Gm.grip, M.leath); sword.visible = false;
    const jav = joint(wpn, 0, 0, -0.25); put(jav, Gm.jav, M.wood); jav.visible = false;
    const sheath = joint(hips, 0.24, 0.02, 0.05); sheath.rotation.set(1.9, 0, 0.15); put(sheath, Gm.sword, M.plate); put(sheath, Gm.grip, M.leath);
    const J2 = Object.assign(J, { hk, hp, neck, head2: head, jaw, legs, seat, rk, plate, ban, flag, wpn, lance, sword, jav, sheath });
    const HR = (n, rr, o, part) => ({ n, r: rr, part: part || 'body', o });
    J2.hitsHorse = [
      HR(hp, 0.6 * HK, V(0, 0.0, 0.95)), HR(hp, 0.5 * HK, V(0, 0.02, 0.15)), HR(hp, 0.42 * HK, V(0, -0.05, 1.55)),
      HR(neck, 0.24 * HK, V(0, 0, 0.5)), HR(head, 0.2 * HK, V(0, -0.02, 0.25)),
      ...legs.map((l) => HR(l.b, 0.14 * HK, V(0, -l.L.l[1] * 0.5, 0))),
    ];
    J2.hitsMan = [
      HR(spine, 0.17 * K, V(0, T + 0.04, 0), 'head'),
      HR(spine, 0.3 * K, V(0, T * 0.62, 0.02)), HR(spine, 0.27 * K, V(0, T * 0.2, 0.02)), HR(hips, 0.26 * K, V(0, -0.02, 0)),
      HR(L[0].hip, 0.13 * K, V(0, -P.L1 * 0.5, 0)), HR(L[1].hip, 0.13 * K, V(0, -P.L1 * 0.5, 0)),
      HR(L[0].kn, 0.11 * K, V(0, -P.L2 * 0.5, 0)), HR(L[1].kn, 0.11 * K, V(0, -P.L2 * 0.5, 0)),
      HR(arms[0].sh, 0.1 * K, V(0, -P.A1 * 0.5, 0)), HR(arms[1].el, 0.22 * K, V(0.1, -P.A2 * 0.5, 0)),
    ];
    J2.hitFlag = HR(flag, 0.01, V(0, -0.5, 0), 'flag');
    J2.hits = [...J2.hitsMan, J2.hitFlag, ...J2.hitsHorse];
    return J2;
  }

  // ---------------- posing ----------------
  //  rider: hy (hips lowered), pit, yaw, roll (the back), lf, rf (feet, on foot), gx, gy, gz (the right hand's grip, his own
  //  space), ry, re, rr (the weapon's way), lm (the left hand: 0 at the reins / shield carried, 2 at lx2, ly2, lz2), ban (the
  //  standard raised); horse: rear, nk (the neck raised, negative), jaw, fold (all four legs folded under), ff (the fore legs
  //  folded), hpit (the body pitched), paw (a fore hoof struck); mount (1 in the saddle, 0 on the ground), dis (where he lands)
  const POSE0 = { hy: 0, pit: 0.08, yaw: 0, roll: 0, lf: 0.14, rf: -0.12, gx: -0.24, gy: 1.12, gz: 0.05, ry: 0.06, re: 0.32, rr: 0, lm: 0, lx2: 0.3, ly2: 1.2, lz2: 0.45, ban: 0,
    rear: 0, nk: 0, jaw: 0, fold: 0, ff: 0, hpit: 0, paw: 0, mount: 1, dis: 0 };
  const ANG = { ry: 1, yaw: 1 }, NOSM = { mount: 1, dis: 1, lm: 1 };
  const dirOf = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
  function anim(b, dt) {
    const H = HB(), J = b.J, s = b.ps, c = b.pc, rate = b.pr || 7;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt || NOSM[k]) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * rate);
    }
    const mv = Math.min(1, b.mv || 0), w = b.walk || 0, gal = b.gal || 0, t = b.t || 0;
    const breath = Math.sin(t * 1.3) * 0.012;
    // ---- the horse: its gait, rearing, folding
    if (J.hk.visible) {
      const rear = c.rear, fold = c.fold, ff = Math.max(c.ff, fold);
      const bob = Math.sin(w * 2) * (0.03 + 0.06 * gal) * mv;
      J.hp.position.y = HIP_H + bob - 0.95 * fold + 0.06 * rear;
      J.hp.rotation.x = -0.95 * rear + Math.sin(w + 1.2) * 0.07 * gal * mv + c.hpit + 0.4 * c.ff * (1 - fold) + breath * 0.5;
      J.neck.rotation.x = -0.58 + c.nk - 0.25 * rear + 0.5 * fold + Math.sin(w * 2 + 0.5) * 0.08 * mv + breath * 2;
      J.neck.rotation.y = Math.sin(t * 0.4) * 0.08 * (1 - mv);
      J.head2.rotation.x = 1.45 - 0.4 * c.jaw + Math.sin(t * 0.9) * 0.04;
      J.jaw.rotation.x = 0.45 * c.jaw;
      for (let i = 0; i < 4; i++) {
        const l = J.legs[i], L = l.L, ph = lerp(L.ph[0], L.ph[1], gal), f = w + ph * 2 * PI;
        const A = (0.3 + 0.38 * gal) * mv, sw = Math.sin(f) * A, lift = Math.max(0, Math.cos(f)) * mv * (0.6 + 0.6 * gal);
        let a = L.r[0] + sw, bb = L.r[1], cc = L.r[2];
        if (L.hind) {
          a += 0.95 * rear - 0.15 * c.hpit; bb += 0.6 * lift + 0.3 * rear; cc += -0.35 * lift - 0.2 * rear;
          a += -0.9 * fold; bb += 1.3 * fold; cc += -0.7 * fold;
        } else {
          const thr = rear * (0.5 + 0.5 * Math.sin(t * 9 + i * 2));
          a += -0.7 * rear - 0.4 * c.paw * (i === 1 ? 1 : 0.3); bb += -0.3 * lift - 0.3 * rear; cc += 1.4 * lift + 1.1 * thr + 0.9 * c.paw * (i === 1 ? 1 : 0.2);
          a += -0.5 * ff; bb += 0.8 * ff; cc += 1.9 * ff;
        }
        l.a.rotation.x = a; l.b.rotation.x = bb; l.c.rotation.x = cc; l.f.rotation.x = -(a + bb + cc) * 0.5 * (1 - fold);
      }
    }
    // ---- the rider: in the saddle (mount 1) or on the ground (mount 0)
    const m = c.mount, { hips, spine, arms, L, rk } = J;
    if (m > 0.001) {
      J.hk.updateMatrix(); J.hp.updateMatrix(); J.seat.updateMatrix();
      _m.multiplyMatrices(J.hk.matrix, J.hp.matrix).multiply(J.seat.matrix); _m.decompose(_p, _q, _sc);
    } else { _p.set(0, 0, 0); _q.identity(); }
    _v.set(0, 0, c.dis);
    rk.position.copy(_v).lerp(_p, m); rk.position.y += 4 * m * (1 - m) * (m < 1 && m > 0 ? 1.0 : 0);
    rk.quaternion.copy(_q0).slerp(_q, m);
    const ride = m > 0.5 ? 1 : 0, rgal = gal * mv * ride;
    const gf = H.gait(w, 0.8 * mv * (1 - ride), 0.12);
    const hy = P.hipY + c.hy + (ride ? Math.abs(Math.sin(w)) * 0.05 * rgal : Math.cos(w * 2) * 0.035 * mv) + breath * 0.5;
    hips.position.set(0, hy, 0);
    hips.rotation.set(0, c.yaw * 0.25 + (ride ? 0 : Math.sin(w) * 0.1 * mv), ride ? 0 : Math.sin(w) * 0.06 * mv);
    spine.rotation.set(c.pit + 0.06 * rgal * Math.sin(w * 2) + 0.5 * c.rear * ride + breath, c.yaw * 0.75, c.roll);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv), gf[1] * mv, gf[2] * mv, 0);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv), gf[4] * mv, gf[5] * mv, 0);
    if (ride) for (const l of L) { l.hip.rotation.set(-1.25, 0, l.s * 0.42); l.kn.rotation.set(1.45, 0, 0); l.an.rotation.set(-0.15, 0, -l.s * 0.2); }
    // the weapon, the right hand on its grip
    const d = dirOf(c.ry, c.re, _s);
    J.wpn.position.set(c.gx, c.gy, c.gz);
    _q.setFromUnitVectors(FWD, d); _q2.setFromAxisAngle(d, c.rr); J.wpn.quaternion.copy(_q2.multiply(_q));
    const R = arms[0], Lf = arms[1];
    _v.set(c.gx, c.gy, c.gz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, V(-0.8, -0.4, -0.3), _w, 0);
    if (c.lm > 1.5) _v.set(c.lx2, c.ly2, c.lz2); else _v.set(0.2, P.hipY + 0.22, 0.42);
    H.toSpine(J, _v); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.4, -0.3), null, 0);
    // the standard: raised high and upright to call the arrows, its cloth stirring
    J.ban.position.y = P.T * 0.3 + 0.75 * c.ban; J.ban.rotation.set(-0.22 * (1 - c.ban) - 0.1 * rgal, 0, 0.12 * (1 - c.ban));
    J.flag.scale.setScalar(1 + 0.6 * c.ban);
    J.flag.rotation.set(0.15 * Math.sin(t * 1.3) + 0.25 * rgal, 0.3 * Math.sin(t * 1.7), 0.06 * Math.sin(t * 2.3));
  }

  // ================================================================ the guardian
  let Marshal = null;
  function define() {
    const BS = G.bosses;
    Marshal = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.6, speed: SPEED[0], stride: 3.6, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x3a2a1c;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits.slice(), blood: this.bloodColor });
        this.main.dmgMul = (info) => this.takeMul(info);
        this.main.struck = (info) => this.flagHit(info);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        this.yaw = 0; this.gal = 0; this.walk = 0; this.flagHits = 0; this.dazeT = 0;
        if (world.isBoss) this.pickStart(world);
        this.yOff = 0; this.seen = {}; this.speedK = 1; this.vk = 0; this.horseOn = true;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      // where he waits: on the far side of the hall from its entry, facing it, with room behind for the ride in
      pickStart(w) {
        const c = w.arenaCenter, ex = c.x, ez = (w.arenaD || w.D) - 6;
        for (const dz of [-5, 0, -9, 4]) for (const dx of [0, -6, 6]) {
          const x = c.x + dx, z = c.z + dz;
          if (!this.inHall(x, z, 6) || (w.boxFree && !w.boxFree(x - 2.4, 0.4, z - 2.4, x + 2.4, 5, z + 2.4))) continue;
          this.pos.set(x, 0, z); this.yaw = Math.atan2(ex - x, ez - z); return;
        }
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.plate.color.setHex(v.plate); M.mail.color.setHex(v.plate); M.bone.color.setHex(v.bone); M.cloth.color.setHex(v.cloth); M.stump.emissive.setHex(v.ember);
      }
      // the standard counts the hits it takes while he calls with it
      flagHit(info) {
        if (!info || info.part !== 'flag' || !this.act || this.act.id !== 'banner' || this.act.fell) return;
        this.flagHits++; G.fx.sparks(this.J.flag.getWorldPosition(_w), null, 3, 0xd0c0a0, 3);
      }
      // what a hit takes: the neck stump, staggered after the standard falls; the standard itself little
      takeMul(info) {
        const p = info && info.part;
        if (p === 'flag') return 0.5;
        let k = this.dazeT > 0 ? DAZE : 1;
        if (p === 'head') { k *= NECK; if (info && info.src === 'bullet' && Math.random() < 0.25) G.fx.dmgNum(this.main.centerRef.clone().add(V(0, 0.6, 0)), '弱点！', 'crit'); }
        return k;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.dazeT > 0) return '旗が倒れた — 撃ちどき';
        const HINT = { charge: '⚠ 突撃 — 線から横へ', sweep: '⚠ 槍の薙ぎ — 跳べ', rear: '⚠ 竿立ち — 円から離れろ', banner: '⚠ 矢の雨 — 印から出て旗を撃て', jav: '⚠ 投げ槍 — 印から離れろ', combo: '⚠ 連撃 — 下がれ', rush: '⚠ 盾の突進 — 線から横へ' };
        const id = this.act && this.act.id;
        if (id && HINT[id]) return HINT[id];
        return this.horseOn ? '首の切り口が弱点' : '首の切り口が弱点　|　近く速い';
      }
      hint(id, text) { if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      tipW(out, z) { return this.J.wpn.localToWorld((out || V()).set(0, 0, z ?? 2.8)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      end(cd) { this.act = null; if (this.horseOn) { this.J.lance.visible = true; } this.J.jav.visible = false; this.cd = cd ?? [1.5, 0.95][this.phase - 1] / this.speedK; }
      inHall(x, z, m) { const w = this.world; return x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m && floorOK(x, z); }
      move(dx, dz, spd, dt) { const bx = this.pos.x, bz = this.pos.z; this.groundMove(dx, dz, spd, dt, this.S.radius); if (!floorOK(this.pos.x, this.pos.z)) { this.pos.x = bx; this.pos.z = bz; } return Math.hypot(this.pos.x - bx, this.pos.z - bz); }
      // the gait's clock and the hooves' beat (the horse's or his own)
      gaitOn(spd, dt) {
        this.mv = 1; this.gal += ((this.horseOn && spd > 7 ? 1 : 0) - this.gal) * Math.min(1, dt * 4);
        this.walk += dt * (this.horseOn ? (2.2 + spd * 0.75) : spd * 1.1);
        const ph = Math.sin(this.walk * 2), was = this.ph0 || 0; this.ph0 = ph;
        if ((was < 0) !== (ph < 0)) { Pl().addShake(this.horseOn ? 0.05 : 0.03); if (Math.random() < 0.5) G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), DUST, 2); if (this.horseOn && Math.random() < 0.35) G.sfx.impact(this.pos, 'metal'); }
      }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.ps.mount = this.horseOn ? 1 : 0; this.pr = 7; this.mv = 0;
        if (!this.horseOn) Object.assign(this.ps, { gx: -0.22, gy: 1.05, gz: 0.2, ry: 0.2, re: 0.55, pit: 0.12 });
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt; if (this.dazeT > 0) this.dazeT -= dt;
        this.main.invuln = this.state === 'intro';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH) this.beginShift();
          else {
            const dh = this.playerDistH(), near = this.horseOn ? 7.2 : 3.2; // (the rearing horse's hooves get as far as one who stands there)
            this.face(Pp.pos, dt, this.horseOn ? 1.6 : 2.6);
            if (dh > near) { const l = dh || 1, spd = SPEED[this.phase - 1] * this.speedK; this.move((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, spd, dt); this.gaitOn(spd, dt); }
            else this.gal *= 0.9;
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv && !this.act && this.horseOn) Object.assign(this.ps, { pit: 0.18, re: 0.15 });
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      choose(dh) {
        const free = !G.bosses.bigFree || G.bosses.bigFree(this), ph = this.horseOn ? 1 : 2;
        const list = G.bosses.reach(ATTACKS.filter((a) => (!a.m || a.m === ph) && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.id === this.last ? 0.2 : 1) * (a.heavy && G.bosses.heavyMul ? G.bosses.heavyMul() : 1);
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
      // where you will be a moment from now
      lead(k) { const Pp = Pl(); return Pp.pos.clone().addScaledVector(Pp.vel, k).setY(0); }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 突撃: the lance couched, the horse gathers and runs down a line through you (step aside); it skids and wheels round after
      a_charge(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.15, 0.8), AIM = 0.22, Pp = Pl(); // (AIM: his line is set this early, to leave time to step off it)
        const couch = { pit: 0.32, gx: -0.26, gy: 1.08, gz: 0.1, ry: 0.03, re: -0.03, rr: 0, nk: 0.35 };
        if (a.t < AIM) this.face(this.lead(0.35), dt, 5);
        if (!a.e && a.t >= AIM) {
          const f = this.fwd(); a.f = f; a.o = this.pos.clone().setY(0); a.e = a.o.clone();
          for (let d = 1; d <= 34; d++) { const x = a.o.x + f.x * d, z = a.o.z + f.z * d; if (!this.inHall(x, z, 3.2)) break; a.e.set(x, 0, z); }
          a.tele = G.fx.teleLine(a.o, a.e.clone().addScaledVector(f, 4.4), 3.4, W - AIM, 0xff5030); // (to where the lance's head stops)
          G.sfx.attackWind(this.pos, true); this.hint('charge', '⚠ 突撃 — 線から横へ');
          G.sfx.monster(this.pos, 'roar', 1.5, 0.35);
        }
        if (a.t < W) { const k = seg(a.t, 0, W * 0.7); Object.assign(s, couch, { pit: lerp(0.08, 0.32, k), re: lerp(0.32, -0.03, k), paw: Math.max(0, Math.sin(a.t * 9)), hpit: 0.05 * k }); this.pr = 8; return false; }
        if (!a.stop) {
          Object.assign(s, couch); this.pr = 12;
          const left = Math.max(0, (a.e.x - this.pos.x) * a.f.x + (a.e.z - this.pos.z) * a.f.z), moved = left > 0.4 ? this.move(a.f.x, a.f.z, Math.min(21, left / Math.max(dt, 1e-3)), dt) : 0;
          this.gaitOn(21, dt); this.gal = 1;
          if (Math.random() < dt * 14) G.fx.dust(this.pos.clone().setY(0.15), V(0, 1, 0), DUST, 2);
          this.each(a, 0, { hitP: false }, () => { const al = (Pp.pos.x - this.pos.x) * a.f.x + (Pp.pos.z - this.pos.z) * a.f.z, lat = Math.abs((Pp.pos.x - this.pos.x) * a.f.z - (Pp.pos.z - this.pos.z) * a.f.x); // (the horse, from its croup to its chest and the lance over it: as wide as the lane drawn)
          if (!a.hitP && al > -2.6 && al < 4.4 && lat < 1.7 && (Pp.pos.x - a.o.x) * a.f.x + (Pp.pos.z - a.o.z) * a.f.z > -0.4 && Pp.pos.y < 3.6) { // (not one behind him as he sets off)
            a.hitP = true; this.hit(DM.charge, 'melee', this.pos.clone()); Pp.vel.addScaledVector(a.f, 10); Pp.vel.x += -a.f.z * 6; Pp.vel.z += a.f.x * 6; Pp.vel.y = Math.max(Pp.vel.y, 5); G.sfx.impact(Pp.pos, 'metal'); } });
          if (left <= 0.5 || (moved < 0.02 && a.t > W + 0.2) || a.t > W + 2.6) { a.stop = a.t; G.fx.endTeleLine && G.fx.endTeleLine(a.tele); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), DUST, 10); Pp.addShake(0.3); }
          return false;
        }
        // skid to a stop and wheel round
        const k = seg(a.t, a.stop, a.stop + 0.5);
        Object.assign(s, { pit: 0.1, re: 0.2, rear: 0.3 * (1 - k) * k * 4, hpit: -0.1 * (1 - k) });
        if (a.t > a.stop + 0.3) { this.face(Pp.pos, dt, 2.2); this.mv = 0.4; this.walk += dt * 4; }
        return a.t > a.stop + 1.1;
      }
      // 槍の薙ぎ: he leans out of the saddle and sweeps the lance round low across the front (jump it)
      a_sweep(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.9, 0.75), SW = 0.38, R = 6, fy = this.swingY(a, W); // (fy: the floor it goes over, theirs: bosses.js)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone().setY(0), R, W, 0xff5030, [this.yaw, 1.8]); G.sfx.attackWind(this.pos, true); this.hint('sweep', '⚠ 槍の薙ぎ — 跳べ'); } else if (a.t < W) G.fx.teleMove(a.tele, this.pos.clone().setY(0), this.yaw); // (the sector the lance goes through, turning with him)
        if (a.t < W) {
          this.face(Pl().pos, dt, 2.5);
          const k = seg(a.t, 0, W * 0.75);
          Object.assign(s, { pit: lerp(0.08, 0.35, k), yaw: -0.9 * k, roll: -0.25 * k, gx: -0.32, gy: lerp(1.12, 0.85 + fy * GU, k), gz: lerp(0.05, -0.2, k), ry: lerp(0.06, -1.9, k), re: lerp(0.32, -0.5 + fy * RU, k), nk: 0.2 * k });
          this.pr = 6; return false;
        }
        const k = sm(c01((a.t - W) / SW)), th = lerp(-1.9, 1.7, k);
        Object.assign(s, { pit: 0.35, yaw: lerp(-0.9, 0.8, k), roll: lerp(-0.25, 0.15, k), gx: Math.sin(th) * 0.3 - 0.05, gy: 0.85 + fy * GU, gz: Math.cos(th) * 0.3, ry: th, re: -0.5 + fy * RU, nk: 0.2 });
        this.pr = 34;
        const g = this.tipW(V(), 0), tp = this.tipW(); this.each(a, 0, { hitP: false, _sw: null }, () => { if (!a.hitP && a.t < W + SW + 0.06 && this.swung(a, g, tp, 0.95) && this.swept(a, 0.7)) { a.hitP = true; const Pp = Pl(), f = this.fwd(); this.hit(DM.sweep, 'melee', this.pos.clone()); Pp.vel.x += -f.z * 10; Pp.vel.z += f.x * 10; Pp.vel.y = Math.max(Pp.vel.y, 4); } });
        if (!a.done && k > 0.5) {
          a.done = true;
          const f = this.fwd();
          G.sfx.whoosh(0.8, 0.45); G.vfx.slash(this.pos.clone().setY(fy + 0.5), f, R, 2.4, 0xc8b090, { tilt: 0.05, dur: 0.18, r0: 2.4, cw: false });
          for (let i = 0; i < 5; i++) { const an = this.yaw + lerp(-1.3, 1.3, i / 4); G.fx.dust(V(this.pos.x + Math.sin(an) * 5.5, 0.2, this.pos.z + Math.cos(an) * 5.5), V(0, 1, 0), DUST, 2); }
        }
        return a.t > W + SW + 0.7;
      }
      // 竿立ち: the horse rears screaming, fore hooves thrashing, and crashes down on the circle before it (get out of the circle)
      a_rear(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.15, 0.9), R = 4.4;
        if (!a.c) {
          this.face(Pl().pos, dt, 8);
          a.c = this.pos.clone().addScaledVector(this.fwd(), 3.0).setY(0);
          a.tele = G.fx.telegraph(a.c, R, W + 0.12, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('rear', '⚠ 竿立ち — 円から離れろ');
        }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.8);
          if (!a.cry && a.t > 0.2) { a.cry = true; G.sfx.monster(this.pos, 'roar', 1.6, 0.5); }
          Object.assign(s, { rear: k, jaw: k, pit: lerp(0.08, 0.1, k), gx: -0.2, gy: lerp(1.12, 1.6, k), gz: 0.0, ry: 0.1, re: lerp(0.32, 1.1, k), lm: 2, lx2: 0.2, ly2: 1.5, lz2: 0.3 });
          this.pr = 6; return false;
        }
        const k = c01((a.t - W) / 0.14);
        Object.assign(s, { rear: 0, jaw: 0.3, nk: 0.3, hpit: 0.12, pit: 0.35, gx: -0.2, gy: 1.0, gz: 0.3, ry: 0.05, re: -0.3 });
        this.pr = k < 1 ? 30 : 8;
        if (k >= 1 && !a.done) {
          a.done = true; const Pp = Pl(), c = a.c;
          G.fx.explosion(c.clone().setY(0.3), 1.8, 0x7a5a3a, { decal: false, noRing: true }); G.fx.debris(c.clone().setY(0.4), (G.world.mats && G.world.mats.rock) || this.M.bone, 10, 0.25, 8);
          G.fx.ring(c.clone().setY(0.15), R, 0xc0a080, 0.4); G.sfx.explosion(c, 1.1); Pp.addShake(0.6);
          this.area(() => { if (hd(Pp.pos, c) < R + 0.3 && this.over() < 2.2) { this.hit(DM.rear, 'aoe', c); Pp.vel.y = Math.max(Pp.vel.y, 6); } });
        }
        return a.t > W + 0.95;
      }
      // 矢の雨: the standard raised high; volleys of arrows fall on marks round you until it is shot down or the call ends (leave the
      // marks; shoot the standard: it falls, the rain stops and he reels)
      a_banner(a, dt) {
        const s = this.ps, RAISE = Math.max(a.wind || 0.8, 0.7), DUR = this.horseOn ? 4.6 : 5.6, GAP = this.horseOn ? 0.55 : 0.45, Pp = Pl();
        if (!a.init) { a.init = true; this.flagHits = 0; a.vol = []; a.next = RAISE; G.sfx.monster(this.pos, 'roar', 0.55, 0.45); this.hint('banner', '⚠ 矢の雨 — 印から出て旗を撃て'); }
        this.face(Pp.pos, dt, 1.2);
        if (!a.fell) {
          const k = seg(a.t, 0, RAISE);
          Object.assign(s, { ban: k, pit: lerp(0.08, -0.1, k), lm: 2, lx2: 0.15, ly2: lerp(1.2, 1.75, k), lz2: -0.05, re: 0.5, nk: -0.15 });
          this.pr = 6;
          const need = FLAG_HITS * BS.party();
          if (this.flagHits >= need) {
            a.fell = a.t; this.dazeT = 2.2; G.sfx.breakObj && G.sfx.breakObj(this.J.flag.getWorldPosition(_w), 'wood'); G.ui.toastSmall('旗が倒れた');
            for (const v of a.vol) if (!v.done) { v.done = true; G.fx.endTelegraph && G.fx.endTelegraph(v.tele); }
          } else if (a.t >= a.next && a.t < RAISE + DUR) {
            a.next += GAP;
            const n = this.horseOn ? 3 : 4, ld = this.lead(0.6), w = this.world;
            for (let i = 0; i < n; i++) {
              let p = null;
              for (let tr = 0; tr < 6 && !p; tr++) { const q = i === 0 ? ld.clone().add(V(U.rand(-0.8, 0.8), 0, U.rand(-0.8, 0.8))) : Pp.pos.clone().add(V(U.rand(-7, 7), 0, U.rand(-7, 7))); q.y = 0; if (this.inHall(q.x, q.z, 1.5)) { q.y = this.landY(q); p = q; } }
              if (!p) continue;
              const T = 0.95;
              a.vol.push({ c: p, T: a.t + T * this.atkRate(), done: false, tele: this.mark(p, 2.1, T * this.atkRate(), 0xff5030, 2.6) });
              for (let j = 0; j < 3; j++) { const from = p.clone().add(V(U.rand(-0.8, 0.8) - 3, 16, U.rand(-0.8, 0.8))); C().spawnProjectile({ kind: 'arrow', pos: from, vel: V(3 / T, -16 / T, 0), owner: 'enemy', dmg: 0, radius: 0.1, life: T, attacker: this.main }); }
            }
            G.sfx.whoosh(0.5, 0.5);
          }
        } else {
          const k = seg(a.t, a.fell, a.fell + 0.4);
          Object.assign(s, { ban: 1 - k, pit: 0.5 * k, roll: 0.2 * k, hy: -0.1 * k, nk: 0.4 * k, re: -0.2 });
          this.pr = 8;
        }
        // (each volley strikes whoever it comes down by, however high, and where it lands nobody who is under a roof)
        for (const v of a.vol) if (!v.done && a.t < v.T) this.downOn(v, v.c, 2.1, v.c.y + 16 * (v.T - a.t) / (0.95 * this.atkRate()), { up: 2.6 }, () => this.hit(DM.arrow, 'aoe', v.c));
        for (const v of a.vol) if (!v.done && a.t >= v.T) {
          v.done = true; G.fx.dust(v.c.clone().setY(v.c.y + 0.2), V(0, 1, 0), DUST, 4); G.sfx.impact(v.c, 'wood');
          this.area(() => { if (!v.air && hd(Pp.pos, v.c) < 2.1 && this.felt(v.c, 2.1, 2.6) && !G.enemies.roofOver(Pp.pos, v.c)) this.hit(DM.arrow, 'aoe', v.c); }, v, 0, { air: false });
        }
        const over = a.fell ? a.t > a.fell + 1.4 : a.t > RAISE + DUR + 0.4;
        return over && a.vol.every((v) => v.done);
      }
      // 投げ槍: the lance put up, javelins drawn and thrown at where you are going - mounted he rides round you as he throws (leave
      // the marks)
      a_jav(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.7, 0.6), n = this.horseOn ? 3 : 4, CY = this.horseOn ? 0.7 : 0.55, Pp = Pl();
        if (!a.h) { a.h = true; this.hint('jav', '⚠ 投げ槍 — 印から離れろ'); a.land = []; a.thrown = 0; a.sg = Math.random() < 0.5 ? -1 : 1; this.J.lance.visible = false; }
        const dh = this.playerDistH(), tx = (Pp.pos.x - this.pos.x) / (dh || 1), tz = (Pp.pos.z - this.pos.z) / (dh || 1);
        if (this.horseOn) {
          // ride round: across the line to you, drawing in or out to keep 8-14 away
          const rad = dh < 8 ? -0.6 : dh > 14 ? 0.6 : 0, mx = -tz * a.sg + tx * rad, mz = tx * a.sg + tz * rad, l = Math.hypot(mx, mz) || 1;
          const spd = 8 * this.speedK, moved = this.move(mx / l, mz / l, spd, dt);
          if (moved < 0.01 * spd * dt * 10 && a.t > 0.3) a.sg = -a.sg;
          this.face(_v.set(this.pos.x + mx, 0, this.pos.z + mz), dt, 4); this.gaitOn(spd, dt);
        } else this.face(Pp.pos, dt, 4);
        const tw = U.wrapAngle(Math.atan2(tx, tz) - this.yaw), yaw = U.clamp(tw, -1.3, 1.3);
        if (a.thrown < n) {
          const tn = W + a.thrown * CY, u = a.thrown ? 1 - c01((tn - a.t) / CY) : c01(a.t / W), kr = seg(u, 0, 0.5), kt = seg(u, 0.8, 1);
          this.J.jav.visible = true;
          Object.assign(s, { yaw: yaw * 0.6, pit: lerp(-0.05, 0.25, kt), roll: -0.1, gx: lerp(-0.3, -0.18, kt), gy: lerp(lerp(1.3, 1.75, kr), 1.55, kt), gz: lerp(lerp(0.1, -0.4, kr), 0.55, kt), ry: yaw, re: lerp(0.3, 0.15, kt) });
          this.pr = kt > 0 ? 22 : 9;
          if (a.t >= tn) {
            a.thrown++;
            const from = this.tipW(V(), 0.8), aim = this.lead(0.55), w = this.world;
            aim.x += U.rand(-1, 1); aim.z += U.rand(-1, 1); aim.x = U.clamp(aim.x, 3, w.W - 3); aim.z = U.clamp(aim.z, 3, (w.arenaD || w.D) - 3); aim.y = this.landY(aim);
            const T = U.clamp(hd(from, aim) / 24, 0.55, 1.1), g = 16;
            const vel = V((aim.x - from.x) / T, (aim.y - from.y + 0.5 * g * T * T) / T, (aim.z - from.z) / T);
            C().spawnProjectile({ kind: 'spear', pos: from.clone(), vel, grav: g, owner: 'enemy', dmg: DM.jav * 0.5 * this.dmgScale, radius: 0.35, life: T + 0.05, attacker: this.main });
            a.land.push({ c: aim, T: a.t + T * this.atkRate(), done: false });
            this.mark(aim, 1.9, T * this.atkRate(), 0xff5030, 2.4); G.sfx.whoosh(0.7, 0.8);
          }
        } else { this.J.jav.visible = false; Object.assign(s, { yaw: yaw * 0.6, pit: 0.2, gx: -0.2, gy: 1.4, gz: 0.4, ry: yaw, re: 0.1 }); }
        for (const l of a.land) if (!l.done && a.t >= l.T) { l.done = true; G.fx.dust(l.c.clone().setY(l.c.y + 0.2), V(0, 1, 0), DUST, 5); G.sfx.impact(l.c, 'wood'); this.area(() => { if (hd(Pp.pos, l.c) < 1.9 && this.felt(l.c, 1.9, 2.4)) this.hit(DM.jav, 'aoe', l.c); }); }
        return a.thrown >= n && a.land.every((l) => l.done) && a.t > W + (n - 1) * CY + 0.4;
      }
      // 連撃 (on foot): three blows, each with a lunge - right to left, left to right, then brought down overhead (back off)
      a_combo(a, dt) {
        const s = this.ps, W0 = Math.max(a.wind || 0.95, 0.5), W1 = Math.max(0.42, 0.42 * this.atkRate()), SW = 0.2, Pp = Pl(), LN = 0.96 / this.atkRate(); // (LN: how far it has stepped in when the blow is dealt - the circle lies where the blow falls, not where the step begins)
        if (!a.h) { a.h = true; a.i = 0; a.t0 = 0; this.hint('combo', '⚠ 連撃 — 下がれ'); }
        const i = a.i, W = i ? W1 : W0, lt = a.t - a.t0, R = i === 2 ? 3.3 : 3.5, FW = i === 2 ? 2.0 + LN : LN; // (the first two: the sector the sword goes through, about him; the third: where it comes down)
        if (!a.tele) { a._sw = null; a.c = this.pos.clone().addScaledVector(this.fwd(), FW).setY(0); a.tele = G.fx.telegraph(a.c, R, W + SW * 0.5, 0xff5030, i === 2 ? null : [this.yaw, 1.7]); G.sfx.attackWind(this.pos, i === 0); }
        const side = i === 1 ? -1 : 1;
        if (lt < W) {
          this.face(Pp.pos, dt, 6); a.c = this.pos.clone().addScaledVector(this.fwd(), FW).setY(0); G.fx.teleMove(a.tele, a.c, i < 2 ? this.yaw : undefined);
          const k = seg(lt, 0, W * 0.8);
          if (i < 2) Object.assign(s, { pit: 0.2, yaw: 0.7 * side * k, hy: -0.08 * k, gx: lerp(-0.22, -0.1 - 0.2 * side, k), gy: 1.25, gz: lerp(0.2, -0.1, k), ry: lerp(0.2, 1.6 * side, k), re: 0.25, lm: 2, lx2: 0.2, ly2: 1.15, lz2: 0.45, lf: 0.3, rf: -0.3 });
          else Object.assign(s, { pit: lerp(0.1, -0.25, k), hy: -0.05, gx: -0.12, gy: lerp(1.2, 1.95, k), gz: -0.1, ry: 0.05, re: lerp(0.5, 1.4, k), lm: 2, lx2: 0.2, ly2: 1.2, lz2: 0.4, lf: 0.35, rf: -0.3 });
          this.pr = 9; return false;
        }
        const k = sm(c01((lt - W) / SW));
        if (lt < W + 0.16) { const f = this.fwd(); this.move(f.x, f.z, 9, dt); this.mv = 0.6; this.walk += dt * 8; }
        if (i < 2) Object.assign(s, { pit: 0.3, yaw: lerp(0.7, -0.6, k) * side, hy: -0.15, gx: -0.1 + 0.2 * side * (2 * k - 1), gy: 1.0, gz: 0.35, ry: lerp(1.6, -1.5, k) * side, re: 0.0, lm: 2, lx2: 0.25, ly2: 1.1, lz2: 0.4, lf: 0.45, rf: -0.35 });
        else Object.assign(s, { pit: 0.75, hy: -0.3, gx: -0.1, gy: 0.9, gz: 0.45, ry: 0.05, re: -0.85, lm: 2, lx2: 0.25, ly2: 1.0, lz2: 0.4, lf: 0.5, rf: -0.4 });
        this.pr = 30;
        const blow = () => { a.hitP = true; this.hit(DM.combo, 'melee', this.pos.clone()); Pp.vel.addScaledVector(this.fwd(), 7); };
        if (i < 2 && lt < W + SW + 0.06) { const g = this.tipW(V(), 0), tp = this.tipW(V(), 1.23); this.each(a, i, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, g, tp, 0.95) && Pp.pos.y < 2.2) blow(); }); }
        if (!a.hitD && k > 0.55) {
          a.hitD = true; const c = this.pos.clone().addScaledVector(this.fwd(), 2.0).setY(0);
          G.sfx.whoosh(0.9, 0.5);
          if (i < 2) G.vfx.slash(this.pos.clone().setY(1.5), this.fwd(), R, 1.6, 0xd0c0a0, { tilt: 0.25 * side, dur: 0.14, r0: 1.2, cw: side > 0 });
          else { G.fx.dust(c.clone().setY(0.2), V(0, 1, 0), DUST, 8); G.fx.ring(c.clone().setY(0.15), R, 0xc0a080, 0.3); G.sfx.explosion(c, 0.6); Pp.addShake(0.4); }
          if (i === 2) this.each(a, i, {}, () => { if (hd(Pp.pos, c) < R + 0.2 && Pp.pos.y < 2.2) blow(); });
        }
        if (lt > W + SW + (i === 2 ? 0.8 : 0.08)) { if (i === 2) return true; a.i++; a.t0 = a.t; a.tele = null; a.hitD = a.hitP = false; }
        return false;
      }
      // 盾の突進 (on foot): the shield brought up before him and a rush down a line (step aside)
      a_rush(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.85, 0.6), AIM = 0.15, Pp = Pl();
        const guard = { pit: 0.35, hy: -0.12, lm: 2, lx2: 0.08, ly2: 1.25, lz2: 0.55, gx: -0.3, gy: 1.0, gz: -0.15, ry: 0.4, re: 0.7, lf: 0.3, rf: -0.35 };
        if (a.t < AIM) this.face(this.lead(0.3), dt, 6);
        if (!a.e && a.t >= AIM) {
          const f = this.fwd(); a.f = f; a.o = this.pos.clone().setY(0); a.e = a.o.clone();
          for (let d = 1; d <= 18; d++) { const x = a.o.x + f.x * d, z = a.o.z + f.z * d; if (!this.inHall(x, z, 2)) break; a.e.set(x, 0, z); }
          a.tele = G.fx.teleLine(a.o, a.e.clone().addScaledVector(f, 2.6), 3.2, W - AIM, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('rush', '⚠ 盾の突進 — 線から横へ');
        }
        Object.assign(s, guard);
        if (a.t < W) { this.pr = 8; return false; }
        if (!a.stop) {
          const left = Math.max(0, (a.e.x - this.pos.x) * a.f.x + (a.e.z - this.pos.z) * a.f.z), moved = left > 0.4 ? this.move(a.f.x, a.f.z, Math.min(16, left / Math.max(dt, 1e-3)), dt) : 0;
          this.gaitOn(16, dt); this.pr = 12;
          this.each(a, 0, { hitP: false }, () => { if (!a.hitP && hd(Pp.pos, this.pos.clone().addScaledVector(a.f, 1.0)) < 1.7 && Pp.pos.y < 2.8) { a.hitP = true; this.hit(DM.rush, 'melee', this.pos.clone()); Pp.vel.addScaledVector(a.f, 13); Pp.vel.y = Math.max(Pp.vel.y, 4); G.sfx.impact(this.pos, 'metal'); } });
          if (left <= 0.5 || (moved < 0.02 && a.t > W + 0.2) || a.t > W + 1.6) { a.stop = a.t; G.fx.endTeleLine && G.fx.endTeleLine(a.tele); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), DUST, 6); }
          return false;
        }
        return a.t > a.stop + 0.6;
      }

      // ---------------------------------------------------------------- the change of phase: the horse stumbles and goes down; he
      // leaps clear, the lance left in the dirt, and draws his sword; the horse falls apart into its bones and dust
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null; this.dazeT = 0;
        this.speedK = 1.25;
        const f = this.fwd(); this.disZ = 0;
        for (const dz of [2.6, -2.6, 0]) if (this.inHall(this.pos.x + f.x * dz, this.pos.z + f.z * dz, 1.5)) { this.disZ = dz; break; }
        G.ui.toast(`⚔ ${this.def.name}の馬が倒れた`, 'warn');
        G.sfx.monster(this.pos, 'roar', 1.4, 0.55); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT, J = this.J;
        const k1 = seg(t, 0, 0.7), jump = seg(t, 0.6, 1.3), k3 = seg(t, 1.0, 2.0);
        Object.assign(s, { ff: k1, fold: k3, jaw: k1 * (1 - k3), nk: 0.3 * k1, mount: 1 - jump, dis: this.disZ, pit: 0.3 * (1 - jump) + 0.25 * jump * (1 - seg(t, 1.5, 2.2)), hy: -0.35 * jump * (1 - seg(t, 1.4, 2.2)) });
        if (jump > 0.5) Object.assign(s, { gx: -0.22, gy: 1.05, gz: 0.2, ry: 0.2, re: 0.55 });
        this.pr = 6;
        if (!this.sh1 && t > 0.75) { this.sh1 = true; J.lance.visible = false; J.sword.visible = true; J.sheath.visible = false; G.sfx.impact(this.pos, 'metal'); }
        if (!this.sh2 && t > 1.3) { this.sh2 = true; G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), DUST, 14); G.sfx.explosion(this.pos, 0.7); Pl().addShake(0.5); }
        if (!this.sh3 && t > 2.4) {
          this.sh3 = true; const p = this.pos.clone().setY(1.2);
          J.hk.visible = false; J.hk.scale.setScalar(0.001);
          G.fx.debris(p, this.M.bone, 18, 0.35, 6); G.fx.dust(p.clone().setY(0.3), V(0, 1, 0), DUST, 16); G.fx.smoke && G.fx.smoke(p, 8, 2.5, 0x6a5a48, 0.5, 1.2); G.sfx.breakObj && G.sfx.breakObj(p, 'stone');
        }
        if (t > 2.9) {
          const f = this.fwd(); this.pos.x += f.x * this.disZ; this.pos.z += f.z * this.disZ; this.disZ = 0;
          this.horseOn = false; this.S.radius = 1.4; this.state = 'fight'; this.cd = 0.6; this.gal = 0;
          G.sfx.monster(this.pos, 'roar', 0.5, 0.4);
        }
      }

      // ---------------------------------------------------------------- the ride in: hooves out of the dust at the far side, the
      // standard first; he reins in, the horse rears and screams, and he levels the lance
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl();
        if (!this.iS) {
          this.iS = true; this.iEnd = this.pos.clone(); const f = this.fwd(); this.iFrom = this.pos.clone();
          for (let d = 12; d >= 0; d -= 2) { const x = this.pos.x - f.x * d, z = this.pos.z - f.z * d; if (this.inHall(x, z, 3)) { this.iFrom.set(x, 0, z); break; } }
          this.pos.copy(this.iFrom);
        }
        const run = seg(t, 0, 2.2), L = hd(this.iFrom, this.iEnd);
        if (t < 2.3 && L > 0.5) { this.pos.lerpVectors(this.iFrom, this.iEnd, run); const spd = L / 2.2 * 1.4; this.gaitOn(spd * (1 - seg(t, 1.6, 2.3)), dt); this.gal = 1 - seg(t, 1.4, 2.2); if (Math.random() < dt * 10) G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), DUST, 3); }
        Object.assign(s, { ban: 1 - seg(t, 3.4, 4.0), lm: 2, lx2: 0.15, ly2: 1.7, lz2: -0.05, re: 0.6 });
        const r = seg(t, 2.3, 2.9) * (1 - seg(t, 3.5, 3.9));
        if (r > 0) Object.assign(s, { rear: r, jaw: r, gy: 1.5, re: 1.0 });
        if (!this.iR && t > 2.4) { this.iR = true; G.sfx.monster(this.pos, 'roar', 1.6, 0.6); Pp.addShake(0.3); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (!this.iD && t > 3.85) { this.iD = true; G.fx.dust(this.pos.clone().addScaledVector(this.fwd(), 2.5).setY(0.2), V(0, 1, 0), DUST, 10); G.sfx.explosion(this.pos, 0.6); Pp.addShake(0.4); }
        this.pr = 6;
        if (t > 4.5) { this.state = 'fight'; this.cd = 0.9; this.gal = 0; }
      }

      // ---------------------------------------------------------------- the fall: mounted, the horse folds under him and he slumps
      // over its neck; on foot, he goes down on one knee with the sword driven into the ground, and is still
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps, J = this.J;
        Object.assign(s, POSE0); s.mount = this.horseOn ? 1 : 0;
        const k1 = seg(t, 0, 1.2), k2 = seg(t, 1.0, 2.6);
        if (this.horseOn) Object.assign(s, { ff: k1, fold: k2, nk: 0.6 * k2, jaw: k1 * (1 - k2), pit: 0.3 + 0.6 * k2, roll: 0.2 * k2, gy: 1.0 - 0.3 * k2, re: -0.3 - 0.5 * k2, ban: 0 });
        else Object.assign(s, { hy: -0.5 * k1, lf: 0.4, rf: -0.35, pit: 0.25 + 0.4 * k2, roll: 0.1 * k2, gx: 0.0, gy: lerp(1.1, 0.95, k1), gz: lerp(0.2, 0.55, k1), ry: 0, re: lerp(0.5, -1.45, k1), lm: 2, lx2: 0.05, ly2: 1.0, lz2: 0.5 });
        if (!this.dA && t > 1.2) { this.dA = true; G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), DUST, 14); G.sfx.impact(this.pos, 'metal'); Pl().addShake(0.4); }
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 5; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 4.6) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      updateHits() { this.look(); super.updateHits(); }
      // what can be hit, read off the nodes (so a guest's copy agrees): the horse while it stands, the standard while raised
      look() {
        const J = this.J; if (!J || !this.main) return;
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        const horse = J.hk.visible, want = horse ? J.hits.length : J.hitsMan.length + 1;
        if (this.main.hitW.length !== want) { this.main.hitW = horse ? J.hits.slice() : [...J.hitsMan, J.hitFlag]; for (const h of this.main.hitW) { h.w = h.w || V(); h.o = h.o || V(); } }
        J.hitFlag.r = J.flag.scale.x > 1.3 ? 1.3 * K : 0.01;
        this.M.stump.emissiveIntensity = 0.5 + 0.2 * Math.sin(performance.now() * 0.004);
      }
      kill() { super.kill(); this.dazeT = 0; }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: m 1 mounted only, 2 on foot only; k is what the group's big-move rule and the fairness floors read; onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'charge', k: 'charge', m: 1, min: 7, w: 2.4, wind: 1.15, onto: 3.5 },
    { id: 'sweep', k: 'swipe', m: 1, max: 6, w: 2.4, wind: 0.9, onto: 2.4 },
    { id: 'rear', k: 'slam', m: 1, max: 9, w: 2.0, wind: 1.15, onto: 1.9 },
    { id: 'banner', k: 'rain', min: 0, w: 1.1, wind: 0.8, onto: 99 },
    { id: 'jav', k: 'fling', min: 8, w: 1.8, wind: 0.7, onto: 99 },
    { id: 'combo', k: 'swipe', m: 2, max: 4.6, w: 2.8, wind: 0.95, onto: 2.1 },
    { id: 'rush', k: 'charge', m: 2, min: 4, max: 20.5, w: 2.0, wind: 0.85, onto: 2.7 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '首無しの騎将', title: 'THE HEADLESS MARSHAL', icon: '🐎', field: true,
      desc: '首のない鎧の将。骨の軍馬で古戦場を駆け、破れた軍旗で矢を呼ぶ。',
      mech: ['首の切り口が弱点', '突撃は横へ・槍の薙ぎは跳ぶ・竿立ちは円から離れる', '矢の雨は旗を撃ち倒すと止まり将がよろめく', 'HP50%で馬が倒れ剣と盾で迫る'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Marshal;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'wind'];
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_battlefield', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).battlefield = ID; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossBattlefield = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
