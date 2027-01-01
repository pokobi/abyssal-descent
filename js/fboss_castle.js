'use strict';
// 狩りの城伯 (fb_castle): the guardian of the old castle, met there every time (G.Run.FIELD_BOSS.castle).
// The lord of the castle, out for the hunt: a big living man, twice a man's height, in a hunting coat under a wolf-pelt mantle, a
// fur-banded cap with a feather, a beard, tall riding boots, a gold chain of office. A boar spear (leaf blade, its lugs crosswise)
// in his right hand, a horn at his belt, javelins in a quiver on his back, and a hawk on his left shoulder.
//  phase 1 (100-50%): the spear thrust down a lane (step aside), the spear swung round low at the ankles (jump it), javelins thrown
//    onto where you are going (leave the marks), the hawk loosed to stoop on you (leave its mark), the horn blown for two hounds
//  phase 2 (50-0%): he throws off the mantle and is faster; the thrust comes three times, and he charges with the spear levelled
//    (step out of the lane)
// Weak: his breath after the sweep, the triple thrust and the charge (struck harder while he catches it).
// The body is fieldbody_c.js's human frame (G.enemies._.HB) sculpted to his own measure. Everything that moves is a node under the
// root, so a co-op guest's copy is posed by the host's rows (the hawk too: its place is put on its node every frame).
// (set up at DOMContentLoaded, once every script has run - the element table, the warm-up and the group rule are later files)
(function () {
  const ID = 'fb_castle';
  // ---- the numbers in one place (pokobi to look over): the gate tier's guardians (R.TIER_POW.gate: 4400 health, a blow of 22) ----
  const BASE = { hp: 4400 };
  const DM = { thrust: 24, sweep: 22, jav: 18, hawk: 18, charge: 30 };
  const PH2 = 0.5;                  // phase 2 begins at this fraction of health
  const BREATH = { sweep: 1.0, thrust: 0.9, charge: 1.7 };   // seconds he stands catching his breath after these
  const WEAK = 1.35;                // struck harder while he catches his breath
  const SPEED = [3.6, 4.2];
  const JAV_LEAD = 13;              // a javelin is thrown at most this far ahead of you (a run all the way through its flight: 12.5)
  const K = 2.3;                    // modelled at a man's measure, stood well over twice as tall
  const GU = 0.2, RU = 0.135;      // the low sweep over a floor 1 m up: the spear's grip so much higher, its head tipped up so much
  const SPF = 1.75, SPB = 0.78;     // the spear: grip to blade tip, grip to butt

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = V(), _d = V();
  const DOWN = V(0, -1, 0);
  // whole floor here (extra's last hall: its tiles fall away - bosses6.js BS.terrain; any other hall: everywhere)
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const inHall = (w, x, z, m) => x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m;

  // the colours of each one of a group (extra's nightmare / abyss: the same guardian two or three times): 0 a green coat under a
  // grey wolf's pelt, 1 crimson under a black bear's, 2 slate blue under a white one
  const VAR = [
    { coat: 0x7c9a5c, fur: 0xb0a090, leather: 0xffffff, brass: 0xffffff },
    { coat: 0xb03a30, fur: 0x4a4440, leather: 0x8a7a70, brass: 0xd8d8e0 },
    { coat: 0x4c6488, fur: 0xf4f4f4, leather: 0xb8a890, brass: 0xffffff },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 0.98, hipX: 0.12, L1: 0.46, L2: 0.45, ank: 0.08, spY: 0.1, T: 0.62, shX: 0.27, A1: 0.36, A2: 0.33, g: 1.3, gn: 1.25, hs: 1.3, hd: 1.2, gripY: 0.115, belly: 0.02, foot: 1.2 };
  const CLOTH = [0.8, 0.8, 0.74], FUR = [0.8, 0.76, 0.7], LEATH = [0.5, 0.34, 0.2], BOOT = [0.3, 0.21, 0.14], SKIN = [0.66, 0.48, 0.4], BEARD = [0.34, 0.27, 0.22], BRASS = [0.78, 0.6, 0.28], WOOD = [0.5, 0.36, 0.22], STEEL = [0.62, 0.62, 0.64];
  const HAWK = [0.46, 0.33, 0.22], BREAST = [0.82, 0.74, 0.6];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { sculpt, paint, sheet, xf, cmerge, hue, fbm, vn } = H, T = P.T, Gm = {};
    // the trunk: a broad chest, a belly a lord can afford, the shoulders square
    const trunk = (x, y, z) => {
      let d = S.ell(x, y, z, 0, T * 0.64, 0.0, 0.31, 0.25, 0.21);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.25, 0.03, 0.27, 0.27, 0.22), 0.12);
      d = S.smin(d, S.cap(x, y, z, -P.shX, T - 0.06, -0.01, P.shX, T - 0.06, -0.01, 0.12), 0.1);
      return d;
    };
    // the hunting coat: buttoned down the front, a standing collar, quilted seams
    Gm.coat = sculpt((x, y, z) => {
      let d = trunk(x, y, z) - 0.003 * Math.abs(Math.sin(y * 40)) * c01(1 - Math.abs(x) * 3);
      let col = S.cone(x, y, z, 0, T * 0.86, -0.02, 0, T + 0.1, -0.03, 0.13, 0.12);
      col = S.smax(col, -S.cone(x, y, z, 0, T * 0.84, -0.01, 0, T + 0.15, -0.02, 0.095, 0.095), 0.01);
      d = S.smin(d, col, 0.03);
      for (let i = 0; i < 6; i++) d = S.smin(d, S.sph(x, y, z, 0, T * (0.12 + i * 0.13), 0.22 + 0.02 * Math.sin(i), 0.014), 0.004);
      return d;
    }, [-0.44, -0.16, -0.34], [0.44, T + 0.2, 0.32], 0.018, (x, y, z, nx, ny, nz, o) => { hue(CLOTH, 0.12, 10, 3)(x, y, z, nx, ny, nz, o); if (Math.abs(x) < 0.02 && z > 0.15) { o[0] = BRASS[0]; o[1] = BRASS[1]; o[2] = BRASS[2]; } }, 6);
    Gm.belt = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.06, Math.abs(y - 0.04) - 0.04, 0.004);
      d = S.smin(d, S.box(x, y, z, 0.0, 0.04, 0.215, 0.05, 0.045, 0.012, 0.006), 0.004);
      d = S.smin(d, S.ell(x, y, z, -0.25, -0.04, 0.08, 0.05, 0.075, 0.045), 0.012);
      return d;
    }, [-0.34, -0.14, -0.3], [0.34, 0.12, 0.3], 0.014, (x, y, z, nx, ny, nz, o) => { if (Math.abs(x) < 0.055 && z > 0.18) { hue(BRASS, 0.15, 30, 7)(x, y, z, nx, ny, nz, o); return; } hue(LEATH, 0.2, 20, 6)(x, y, z, nx, ny, nz, o); }, 8);
    Gm.seat = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.035, [-0.32, -0.22, -0.26], [0.32, 0.24, 0.26], 0.017, hue(CLOTH, 0.12, 12, 4), 6);
    // the coat's skirts, split for the saddle, to the knee
    const skirt = (a0, a1, seed) => paint(sheet((u, v, o) => {
      const a = lerp(a0, a1, u), r = lerp(0.225, 0.33, Math.pow(v, 0.8)) + 0.015 * Math.sin(a * 6 + seed) * v;
      o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.1, -0.5 + 0.03 * Math.sin(a * 3 + seed), v); o[2] = Math.cos(a) * r * 0.92;
    }, 10, 7, 0.02), (x, y, z, nx, ny, nz, o) => { hue(CLOTH, 0.12, 10, seed)(x, y, z, nx, ny, nz, o); if (y < -0.44) { o[0] *= 0.75; o[1] *= 0.75; o[2] *= 0.75; } }, 6);
    Gm.skFR = skirt(-0.12, -1.6, 1); Gm.skFL = skirt(1.6, 0.12, 2); Gm.skBR = skirt(-1.56, -3.05, 3); Gm.skBL = skirt(3.05, 1.56, 4);
    // the mantle: a wolf's pelt over the shoulders and down the back to the knee, a thick roll of fur about the neck
    Gm.mantle = paint(sheet((u, v, o) => {
      const a = PI + (u - 0.5) * 3.9, r = lerp(0.36, 0.48, Math.pow(v, 0.7)) + 0.03 * (vn(a * 3, v * 4, 2) - 0.5) + 0.02 * Math.sin(a * 9) * v;
      o[0] = Math.sin(a) * r * 1.08; o[1] = lerp(T + 0.02, -0.62 - 0.06 * vn(a * 5, 3, 1), v); o[2] = Math.cos(a) * r * 0.85 - 0.04;
    }, 16, 9, 0.025), (x, y, z, nx, ny, nz, o) => { hue(FUR, 0.22, 26, 30)(x, y, z, nx, ny, nz, o); const k = 0.8 + 0.25 * vn(x * 40, y * 12, z * 40); o[0] *= k; o[1] *= k; o[2] *= k; }, 5);
    Gm.collar = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, T - 0.0, -0.03, 0.38, 0.11, 0.3);
      d = S.smax(d, -S.ell(x, y, z, 0, T - 0.0, -0.02, 0.2, 0.3, 0.16), 0.03);
      d += 0.022 * (fbm(x * 30, y * 30, z * 30) - 0.5);
      return d;
    }, [-0.46, T - 0.16, -0.38], [0.46, T + 0.16, 0.32], 0.02, (x, y, z, nx, ny, nz, o) => { hue(FUR, 0.25, 30, 31)(x, y, z, nx, ny, nz, o); }, 5);
    // the sleeves, the gloves; the breeches, the riding boots to the knee with their turned-down tops
    Gm.slU = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0.03, 0, 0, -P.A1 - 0.02, 0, 0.118, 0.098) - 0.004 * Math.sin(y * 30); d = S.smin(d, S.sph(x, y, z, 0, 0.0, -0.01, 0.125), 0.05); return d; }, [-0.17, -P.A1 - 0.1, -0.17], [0.17, 0.15, 0.17], 0.016, hue(CLOTH, 0.12, 12, 10), 6);
    Gm.slF = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0.03, 0, 0, -P.A2 + 0.06, 0, 0.094, 0.084);
      d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.14, 0, 0, -P.A2 + 0.02, 0, 0.1, 0.12), 0.015);
      return S.smax(d, -(y + P.A2 - 0.03), 0.004);
    }, [-0.15, -P.A2 - 0.06, -0.15], [0.15, 0.1, 0.15], 0.015, (x, y, z, nx, ny, nz, o) => hue(y < -P.A2 + 0.15 ? LEATH : CLOTH, 0.15, 14, 11)(x, y, z, nx, ny, nz, o), 6);
    Gm.handR = sculpt((x, y, z) => { let d = H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.006; d = S.smin(d, S.cone(x, y, z, 0, 0.03, 0, 0, -0.05, 0, 0.052, 0.046), 0.01); return d; }, [-0.09, -0.27, -0.1], [0.13, 0.07, 0.12], 0.012, hue(LEATH, 0.2, 40, 12), 16);
    Gm.handL = H.flipX(Gm.handR);
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.02, [-0.17, -P.L1 - 0.1, -0.17], [0.17, 0.09, 0.17], 0.017, hue(LEATH, 0.15, 14, 13), 6);
    Gm.boot = sculpt((x, y, z) => {
      let d = sh(x, y, z) - 0.03;
      d = S.smin(d, S.cone(x, y, z, 0, 0.06, 0.01, 0, -0.04, 0.008, 0.1, 0.085), 0.01);
      d = S.smin(d, S.cap(x, y, z, 0, 0.03, 0.0, 0, -0.13, 0.0, 0.075), 0.02);
      return d;
    }, [-0.15, -P.L2 - 0.04, -0.15], [0.15, 0.12, 0.15], 0.016, (x, y, z, nx, ny, nz, o) => hue(y > -0.04 ? LEATH : BOOT, 0.2, 18, 14)(x, y, z, nx, ny, nz, o), 7);
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.016, [-0.1, -P.ank - 0.03, -0.13], [0.1, 0.08, 0.3], 0.013, hue(BOOT, 0.2, 18, 15), 8);
    // the head: a face weathered by the hunt, a full beard, the cap with its band of fur and a pheasant's feather
    const k = P.hd, hf = H.headFn(P, {});
    Gm.head = sculpt((x, y, z) => {
      let d = hf(x, y, z);
      let bd = S.ell(x, y, z, 0, 0.085 * k, 0.05 * k, 0.07 * k, 0.07 * k, 0.06 * k);
      bd = S.smin(bd, S.ell(Math.abs(x), y, z, 0.05 * k, 0.12 * k, 0.04 * k, 0.03 * k, 0.05 * k, 0.04 * k), 0.02);
      bd = S.smax(bd, -S.ell(x, y, z, 0, 0.12 * k, 0.105 * k, 0.03 * k, 0.012 * k, 0.03 * k), 0.006);
      bd += 0.008 * (fbm(x * 60, y * 25, z * 60) - 0.5);
      d = S.smin(d, bd, 0.01);
      d = S.smin(d, S.ell(x, y, z, 0, 0.2 * k, -0.03 * k, 0.082 * k, 0.07 * k, 0.09 * k), 0.02);
      return d;
    }, [-0.13, -0.07, -0.16], [0.13, 0.33, 0.16], 0.0105, (x, y, z, nx, ny, nz, o) => {
      const beard = (y < 0.135 * k && z > -0.01) || (y < 0.2 * k && Math.abs(x) > 0.06 * k && z > -0.02 && z < 0.06 * k) || (y > 0.22 * k && z < 0.04 * k);
      hue(beard ? BEARD : SKIN, beard ? 0.2 : 0.1, beard ? 50 : 20, 16)(x, y, z, nx, ny, nz, o);
    }, 14);
    Gm.cap = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.275 * k, -0.01, 0.092 * k, 0.085 * k, 0.1 * k);
      d = S.smax(d, 0.235 * k - y, 0.004);
      let band = S.ell(x, y, z, 0, 0.245 * k, -0.01, 0.112 * k, 0.04 * k, 0.122 * k);
      band = S.smax(band, -S.ell(x, y, z, 0, 0.245 * k, -0.01, 0.08 * k, 0.08 * k, 0.09 * k), 0.006);
      band += 0.008 * (fbm(x * 50, y * 50, z * 50) - 0.5);
      return S.smin(d, band, 0.006);
    }, [-0.16, 0.2, -0.17], [0.16, 0.42, 0.16], 0.012, (x, y, z, nx, ny, nz, o) => { if (y < 0.285 * k) hue(FUR, 0.25, 40, 18)(x, y, z, nx, ny, nz, o); else hue([0.3, 0.2, 0.14], 0.15, 20, 17)(x, y, z, nx, ny, nz, o); }, 8);
    Gm.feather = paint(sheet((u, v, o) => { const s = u * 2 - 1; o[0] = 0.1 * k + s * 0.018 * Math.sin(v * PI) - 0.02 * v; o[1] = 0.26 * k + v * 0.3; o[2] = -0.06 - v * v * 0.2; }, 2, 10, 0.004), (x, y, z, nx, ny, nz, o) => { const b = Math.sin(y * 90) > 0.3; o[0] = b ? 0.55 : 0.82; o[1] = b ? 0.35 : 0.66; o[2] = b ? 0.18 : 0.42; }, 8);
    Gm.eye = new THREE.SphereGeometry(1, 8, 6);
    // the boar spear: the grip at the origin, the haft along y (blade at -y, butt at +y); a leaf blade, the lugs across under it,
    // a socket with a tuft of red
    Gm.haft = paint(cmerge([
      xf(new THREE.CylinderGeometry(0.024, 0.026, SPF + SPB - 0.34, 8, 6), [0, (SPB - (SPF - 0.34)) / 2, 0]),
      xf(new THREE.CylinderGeometry(0.032, 0.026, 0.06, 8), [0, SPB, 0]),
      ...[-0.06, 0.06, 0.18].map((yy) => xf(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8), [0, yy, 0])),
    ]), (x, y, z, nx, ny, nz, o) => { if (Math.abs(y - 0.06) < 0.13 && Math.abs(y - 0.06) > 0.11 || y > SPB - 0.04) { hue(STEEL, 0.2, 30, 19)(x, y, z, nx, ny, nz, o); return; } hue(WOOD, 0.25, 9, 19)(x, y, z, nx, ny, nz, o); }, 5);
    const yb = -SPF;
    Gm.blade = sculpt((x, y, z) => {
      const v = (y - yb) / 0.48, wdt = 0.085 * Math.sin(c01(v) * PI * 0.95 + 0.08) * (v > 0 ? 1 : 0);
      let d = Math.max(Math.abs(x) - wdt, Math.abs(z) - 0.012 * (1 - Math.abs(x) / 0.09), y - (yb + 0.48), yb - y);
      d = S.smin(d, S.cone(x, y, z, 0, yb + 0.44, 0, 0, yb + 0.66, 0, 0.03, 0.028), 0.01);
      d = S.smin(d, S.cap(x, y, z, -0.15, yb + 0.6, 0, 0.15, yb + 0.6, 0, 0.018), 0.008);
      return d;
    }, [-0.19, yb - 0.02, -0.05], [0.19, yb + 0.7, 0.05], 0.0085, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), e = c01((Math.abs(x) - 0.05) * 30); o[0] = lerp(0.5, 0.78, e) + 0.08 * n; o[1] = lerp(0.5, 0.78, e) + 0.08 * n; o[2] = lerp(0.52, 0.8, e) + 0.08 * n; }, 14);
    Gm.tuft = paint(cmerge([0, 1, 2, 3, 4].map((i) => xf(new THREE.ConeGeometry(0.02, 0.16, 4), [Math.sin(i * 1.3) * 0.025, yb + 0.75, Math.cos(i * 1.3) * 0.025], [PI + Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3]))), (x, y, z, nx, ny, nz, o) => { o[0] = 0.72; o[1] = 0.12; o[2] = 0.08; }, 8);
    // a javelin: the grip at the origin, its point at -y
    Gm.jav = paint(cmerge([xf(new THREE.CylinderGeometry(0.014, 0.014, 1.2, 6), [0, 0.2, 0]), xf(new THREE.ConeGeometry(0.03, 0.16, 6), [0, -0.48, 0], [PI, 0, 0])]), (x, y, z, nx, ny, nz, o) => { if (y < -0.38) { o[0] = 0.7; o[1] = 0.7; o[2] = 0.72; } else hue(WOOD, 0.2, 9, 21)(x, y, z, nx, ny, nz, o); }, 6);
    // the quiver on his back, three javelins standing out of it
    Gm.quiver = paint(cmerge([
      xf(new THREE.CylinderGeometry(0.07, 0.06, 0.62, 10, 1), [0, 0, 0]),
      xf(new THREE.TorusGeometry(0.072, 0.01, 4, 12), [0, 0.3, 0], [PI / 2, 0, 0]),
      ...[[-0.03, 0.02], [0.03, 0.0], [0.0, -0.03]].map(([dx, dz], i) => xf(new THREE.CylinderGeometry(0.014, 0.014, 0.8, 6), [dx, 0.55 + i * 0.03, dz])),
      ...[[-0.03, 0.02], [0.03, 0.0], [0.0, -0.03]].map(([dx, dz], i) => xf(new THREE.ConeGeometry(0.028, 0.12, 6), [dx, 1.0 + i * 0.03, dz])),
    ]), (x, y, z, nx, ny, nz, o) => { if (y > 0.93) { o[0] = 0.72; o[1] = 0.72; o[2] = 0.74; } else if (y > 0.31) hue(WOOD, 0.2, 9, 22)(x, y, z, nx, ny, nz, o); else hue(LEATH, 0.2, 20, 23)(x, y, z, nx, ny, nz, o); }, 6);
    // the hunting horn: a bull's horn bound in brass, the mouthpiece at its origin
    Gm.horn = paint(cmerge([
      xf(new THREE.TorusGeometry(0.11, 0.022, 6, 12, PI * 0.8), [0.11, 0, 0], [0, 0, PI]),
      xf(new THREE.ConeGeometry(0.045, 0.09, 10, 1, true), [0.2, 0.06, 0], [0, 0, 0.5]),
      xf(new THREE.CylinderGeometry(0.012, 0.016, 0.05, 6), [0.0, 0.0, 0], [0, 0, 0.2]),
    ]), (x, y, z, nx, ny, nz, o) => { if (x > 0.17 || x < 0.02) hue(BRASS, 0.15, 30, 24)(x, y, z, nx, ny, nz, o); else { const n = fbm(x * 30, y * 30, z * 30); o[0] = 0.82 - 0.2 * n; o[1] = 0.74 - 0.2 * n; o[2] = 0.58 - 0.2 * n; } }, 10);
    // the hawk (at a hawk's own measure under a man's frame, so twice a hawk's size beside him): the body, its head and hooked beak,
    // the tail fanned; the wings each a piece of their own (hinged at the shoulder)
    Gm.hawk = paint(cmerge([
      xf(new THREE.SphereGeometry(0.05, 10, 8), [0, 0, 0], [0.25, 0, 0], [1, 1.05, 1.9]),
      xf(new THREE.SphereGeometry(0.036, 10, 8), [0, 0.06, 0.08]),
      xf(new THREE.ConeGeometry(0.013, 0.045, 6), [0, 0.05, 0.125], [PI / 2 + 0.5, 0, 0]),
      xf(new THREE.BoxGeometry(0.075, 0.01, 0.13), [0, -0.02, -0.15], [-0.25, 0, 0]),
      xf(new THREE.BoxGeometry(0.03, 0.035, 0.15), [0.045, 0.01, -0.03], [0.2, 0.08, 0.1]),
      xf(new THREE.BoxGeometry(0.03, 0.035, 0.15), [-0.045, 0.01, -0.03], [0.2, -0.08, -0.1]),
      ...[-1, 1].map((sx) => xf(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 5), [sx * 0.02, -0.065, 0.02])),
    ]), (x, y, z, nx, ny, nz, o) => {
      if (y < -0.05) { o[0] = 0.85; o[1] = 0.72; o[2] = 0.25; return; }
      if (z > 0.11 && y < 0.06) { o[0] = 0.25; o[1] = 0.25; o[2] = 0.28; return; }
      if (z > 0.075 && y > 0.06 && y < 0.075 && Math.abs(x) > 0.02) { o[0] = 0.95; o[1] = 0.75; o[2] = 0.2; return; }
      const br = (nz > 0.3 && y < 0.04 && z > -0.02) || ny < -0.4; hue(br ? BREAST : HAWK, 0.2, 40, 25)(x, y, z, nx, ny, nz, o);
      if (br && Math.sin(y * 160) > 0.5) { o[0] *= 0.7; o[1] *= 0.7; o[2] *= 0.7; }
    }, 16);
    Gm.wing = paint(sheet((u, v, o) => { const span = 0.26, ch = lerp(0.09, 0.05, u) * (1 - 0.3 * u * u); o[0] = u * span; o[1] = 0.01 * Math.sin(u * PI); o[2] = lerp(0.04, -ch, v) - 0.03 * u; }, 8, 3, 0.008), (x, y, z, nx, ny, nz, o) => { const b = Math.sin(x * 60) > 0.6 || z < -0.06; hue(b ? [0.3, 0.21, 0.14] : HAWK, 0.2, 40, 26)(x, y, z, nx, ny, nz, o); }, 12);
    return (GEO = Gm);
  }

  // ================================================================ the body
  function mkMat(list, tex, o) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint, T = P.T;
    const all = [];
    const M = b.M = {
      coat: mkMat(all, 'wool', { roughness: 0.95 }), fur: mkMat(all, 'fur', { roughness: 1 }), leather: mkMat(all, 'leather', { roughness: 0.7 }),
      skin: mkMat(all, 'skin', { roughness: 0.6 }), brass: mkMat(all, 'steel', { roughness: 0.4, metalness: 0.7 }), wood: mkMat(all, 'walnut', { roughness: 0.75 }),
      steel: mkMat(all, 'steel', { roughness: 0.35, metalness: 0.75 }), hawk: mkMat(all, 'fur', { roughness: 0.9 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x1a1410 }),
    };
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, M.coat); put(spine, Gm.belt, M.leather); put(hips, Gm.seat, M.coat);
    const sk = {}; for (const q of ['FR', 'FL', 'BR', 'BL']) { sk[q] = joint(hips, 0, 0, 0); put(sk[q], Gm['sk' + q], M.coat); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.slU : H.flipU(Gm.slU, 'fbcsu'), M.coat); put(A.el, A.s < 0 ? Gm.slF : H.flipU(Gm.slF, 'fbcsf'), M.coat); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.leather); }
    for (const l of L) { put(l.hip, Gm.thigh, M.leather); put(l.kn, Gm.boot, M.leather); put(l.an, Gm.foot, M.leather); }
    put(head, Gm.head, M.skin); put(head, Gm.cap, M.fur); put(head, Gm.feather, M.hawk);
    for (const s of [-1, 1]) put(head, Gm.eye, M.eye, s * H.EYE(P.hd)[0], H.EYE(P.hd)[1], H.EYE(P.hd)[2] + 0.004, 0, 0, 0, 0.012);
    // the mantle (thrown off in phase 2) and its collar of fur
    const mantle = joint(spine, 0, 0, 0); put(mantle, Gm.mantle, M.fur); put(mantle, Gm.collar, M.fur);
    // the chain of office across the chest
    const chainC = H.chainOn(spine, M.brass, 60);
    { const pts = [V(-0.24, T * 0.92, 0.1), V(-0.16, T * 0.62, 0.22), V(0, T * 0.5, 0.25), V(0.16, T * 0.62, 0.22), V(0.24, T * 0.92, 0.1)]; chainC.count = H.layChain(chainC, pts, pts.length, 0); chainC.instanceMatrix.needsUpdate = true; }
    // the quiver on his back, the horn at his left hip; a horn and a javelin for the left hand, shown when he takes them
    const quiv = joint(spine, 0.13, T * 0.48, -0.27); quiv.rotation.set(-0.18, 0, -0.32); put(quiv, Gm.quiver, M.leather);
    const hornB = joint(hips, 0.27, -0.02, 0.1); hornB.rotation.set(0.2, 0.3, 1.3); put(hornB, Gm.horn, M.brass);
    const hornH = joint(arms[1].hand, 0, -0.1, 0.02); hornH.rotation.set(0, PI / 2, 0); put(hornH, Gm.horn, M.brass); hornH.visible = false;
    const javH = joint(arms[1].hand, 0, -0.1, 0); javH.rotation.set(PI / 2, 0, 0); put(javH, Gm.jav, M.wood); javH.visible = false;
    // the spear (body space)
    const sp = joint(rk, 0, 0, 0); put(sp, Gm.haft, M.wood); put(sp, Gm.blade, M.steel); put(sp, Gm.tuft, M.leather);
    // the hawk (body space; set on its perch, his fist or out in the world every frame) and where it sits
    const perch = joint(spine, P.shX + 0.03, T + 0.06, -0.03), fist = joint(arms[1].hand, 0, -0.1, 0.03);
    const hkP = joint(perch, 0, 0.1, 0); hkP.rotation.set(0, 0.3, 0); put(hkP, Gm.hawk, M.hawk);
    const hkF = joint(fist, 0, 0.06, 0); put(hkF, Gm.hawk, M.hawk); hkF.visible = false;
    const hk = joint(rk, 0, 0, 0); put(hk, Gm.hawk, M.hawk); hk.visible = false;
    const wl = joint(hk, 0.04, 0.02, 0.01), wr = joint(hk, -0.04, 0.02, 0.01); put(wl, Gm.wing, M.hawk); put(wr, H.flipU(Gm.wing, 'fbcwing'), M.hawk);
    const J2 = Object.assign(J, { rk, sk, sp, mantle, hornB, hornH, javH, perch, fist, hk, hkP, hkF, wl, wr });
    J2.hits = [
      { n: head, r: 0.16 * K, part: 'head', o: V(0, 0.18, 0.02) },
      { n: spine, r: 0.28 * K, part: 'body', o: V(0, T * 0.62, 0.02) },
      { n: spine, r: 0.26 * K, part: 'body', o: V(0, T * 0.2, 0.03) },
      { n: hips, r: 0.24 * K, part: 'body', o: V(0, -0.02, 0) },
      { n: L[0].hip, r: 0.12 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) }, { n: L[1].hip, r: 0.12 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) },
      { n: L[0].kn, r: 0.1 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) }, { n: L[1].kn, r: 0.1 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) },
      { n: arms[0].sh, r: 0.09 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) }, { n: arms[1].sh, r: 0.09 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) },
    ];
    return J2;
  }

  // ---------------- posing ----------------
  //  hy, hz: the hips lowered / forward; pit, yaw, roll: the back; hp, hyw: the head; lf, rf: each foot forward, lx, rx out;
  //  gx, gy, gz: the spear's grip (body space); sy, se, sr: its way (turned, raised, rolled: the blade's way); lm: the left hand
  //  (0 hanging, 1 on the haft ahead of the right, 2 at lx2, ly2, lz2); mt: the mantle swung out
  const POSE0 = { hy: -0.02, hz: 0, pit: 0.12, yaw: 0, roll: 0, hp: -0.08, hyw: 0, lf: 0.14, rf: -0.1, lx: 0.04, rx: -0.04,
    gx: -0.36, gy: 0.98, gz: 0.18, sy: 0.15, se: 1.42, sr: 0, lm: 0, lx2: 0.3, ly2: 1.4, lz2: 0.42, mt: 0 };
  const ANG = { sy: 1, yaw: 1 };
  const dirOf = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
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
    const breath = Math.sin(t * 1.5) * 0.012 + (b.windT > 0 ? Math.sin(t * 7) * 0.03 : 0);
    const gf = H.gait(w, 0.9 * mv, 0.14);
    const bob = Math.cos(w * 2) * 0.03 * mv;
    const hy = P.hipY + c.hy + bob + breath * 0.5;
    hips.position.set(0, hy, c.hz);
    hips.rotation.set(0, Math.sin(w) * 0.1 * mv + c.yaw * 0.25, Math.sin(w) * 0.04 * mv);
    spine.rotation.set(c.pit + 0.05 * mv + breath, c.yaw * 0.75 - Math.sin(w) * 0.07 * mv, c.roll);
    head.rotation.set(c.hp + Math.sin(t * 0.6) * 0.03, c.hyw + Math.sin(t * 0.37) * 0.14 * (1 - mv) * (b.act ? 0 : 1), 0);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv) - c.hz, gf[1] * mv, gf[2] * mv, c.rx);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv) - c.hz, gf[4] * mv, gf[5] * mv, c.lx);
    const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x, S = J.sk;
    S.FL.rotation.set(Math.min(0, lt) * 0.85, 0, 0.03); S.FR.rotation.set(Math.min(0, rt) * 0.85, 0, -0.03);
    S.BL.rotation.set(Math.max(0, lt) * 0.7 - 0.04, 0, 0.03); S.BR.rotation.set(Math.max(0, rt) * 0.7 - 0.04, 0, -0.03);
    // the mantle hangs from the shoulders: back with the stride, out behind when he runs
    J.mantle.rotation.set(-c.pit * 0.35 - 0.05 * mv - c.mt * 0.5 + Math.sin(t * 1.1) * 0.015, 0, Math.sin(w) * 0.03 * mv);
    // the spear, the right hand on its grip
    const d = dirOf(c.sy, c.se, _s);
    J.sp.position.set(c.gx, c.gy, c.gz);
    _q.setFromUnitVectors(DOWN, d); _q2.setFromAxisAngle(d, c.sr); J.sp.quaternion.copy(_q2.multiply(_q));
    const R = arms[0], Lf = arms[1];
    _v.set(c.gx, c.gy, c.gz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, V(-0.8, -0.3, -0.4), _w, 0);
    if (c.lm > 1.5) { _v.set(c.lx2, c.ly2, c.lz2); H.toSpine(J, _v); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.4, -0.3), null, 0); }
    else if (c.lm > 0.5) { _v.set(c.gx, c.gy, c.gz).addScaledVector(d, 0.5); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.3, -0.2), _w, 0); }
    else { H.hangAt(J, Lf, 0.6, _v); _v.x += 0.06; _v.z += 0.08 + 0.05 * mv; _v.y += 0.06 + Math.sin(w) * 0.03 * mv; H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.5, -0.3, -0.7), null, 0.3); }
    placeHawk(b, dt);
  }
  // the hawk: on its perch (0), on his fist (1) or out in the world at b.hawkW (2); its wings folded or beating
  function placeHawk(b, dt) {
    const J = b.J, rk = J.rk, hk = J.hk, m = b.hm | 0;
    rk.updateMatrixWorld(true);
    J.hkP.visible = m === 0; J.hkF.visible = m === 1; hk.visible = m === 2;
    if (m === 2 && b.hawkW) {
      _v.copy(b.hawkW); rk.worldToLocal(_v); hk.position.copy(_v);
      _e.set(b.hawkP || 0, (b.hawkY || 0) - b.yaw, b.hawkR || 0, 'YXZ'); hk.quaternion.setFromEuler(_e);
    }
    hk.scale.setScalar(b.hawkS ?? 1);
    const fl = m === 2 ? 1 : b.hawkF || 0, ft = (b.t || 0) * (m === 2 ? 14 : 18);
    const fold = 1 - fl, beat = Math.sin(ft) * 0.9 * fl;
    J.wl.rotation.set(0, -1.25 * fold, 0.1 + beat - 0.2 * fold); J.wr.rotation.set(0, 1.25 * fold, -(0.1 + beat - 0.2 * fold));
  }

  // ================================================================ the guardian
  let Lord = null;
  function define() {
    const BS = G.bosses;
    Lord = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.6, speed: SPEED[0], stride: 3.4, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH2];
        this.bloodColor = 0x6a0c0c;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = () => (this.windT > 0 ? WEAK : 1);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        // (alone: he stands where he is seen from the hall's way in - not behind a pillar of it)
        if (world.isBoss && !(G.bosses._mbN > 1) && world.raycast) {
          const c = world.arenaCenter, e = V(c.x, 1.7, (world.ledgeZ || world.arenaD || world.D) - 8);
          for (const [dx, dz] of [[0, 0], [4, 2], [-4, 2], [6, -2], [-6, -2], [0, 5], [8, 3], [-8, 3]]) {
            const x = c.x + dx, z = c.z + dz, t = V(x, 3.2, z), dv = t.clone().sub(e), L = dv.length(); dv.normalize();
            if (!world.raycast(e, dv, L - 2) && floorOK(x, z)) { this.pos.set(x, 0, z); break; }
          }
        }
        this.yaw = 0; this.yOff = 0; this.minions = []; this.seen = {}; this.speedK = 1; this.vk = 0; this.windT = 0;
        this.hm = 0; this.hawkW = V(); this.hawkS = 1; this.hawkF = 0; this.hawkHome = false;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.coat.color.setHex(v.coat); M.fur.color.setHex(v.fur); M.leather.color.setHex(v.leather); M.brass.color.setHex(v.brass);
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.hintT > 0 && this.hintS) return this.hintS;
        if (this.windT > 0) return '息が上がっている — 今だ';
        return '技のあとの息継ぎが好機';
      }
      hint(id, text) { this.hintS = text; this.hintT = 1.8; if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }   // (under the bar every time: a guest's bar shows the host's words)
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      tipW(out) { return this.J.sp.localToWorld((out || V()).set(0, -SPF + 0.05, 0)); }
      handW(out) { return this.J.arms[1].hand.localToWorld((out || V()).set(0, -P.gripY, 0)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col) { C().explode(c.clone().setY(c.y + 0.4), r, dmg * this.dmgScale, { enemy: true, top: c.y + r * 0.9, attacker: this.main, color: col || 0x8a6a48, knock: 5, shake: 0.4 }); }
      end(cd, breath) { this.act = null; this.cd = cd ?? [1.6, 1.2][this.phase - 1] / this.speedK; if (breath) this.windT = breath; }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 7; this.mv = 0;
        this.minions = this.minions.filter((e) => e.alive);
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt; if (this.hintT > 0) this.hintT -= dt;
        this.main.invuln = this.state === 'intro';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (!this.act && this.windT > 0 && !this.atGate()) this.updWind(dt);
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH2) this.beginShift(2);
          else {
            const dh = this.playerDistH();
            this.face(Pp.pos, dt, 2.4);
            if (dh > 5) { const l = dh || 1, nx = this.pos.x + (Pp.pos.x - this.pos.x) / l * 2, nz = this.pos.z + (Pp.pos.z - this.pos.z) / l * 2; if (floorOK(nx, nz)) { this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk = (this.walk || 0) + dt * 3.8 * this.speedK; } }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv && !this.act) this.walkPose();   // (the charge runs with its own hold on the spear)
        this.tickHawk(dt);
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      walkPose() { Object.assign(this.ps, { gx: -0.34, gy: 1.02, gz: 0.14, sy: 0.25, se: 0.95, sr: 0, pit: 0.18, hp: -0.1 }); }
      // the hawk going home to its perch when it is let be
      tickHawk(dt) {
        if (this.hm !== 2 || !this.hawkHome) { this.hawkF = Math.max(0, this.hawkF - dt * 2); return; }
        this.root.updateMatrixWorld(true);
        const to = this.J.perch.getWorldPosition(_d), dv = _v.copy(to).sub(this.hawkW), L = dv.length();
        if (L < 0.5) { this.hm = 0; this.hawkHome = false; this.hawkF = 1; return; }
        this.hawkW.addScaledVector(dv, Math.min(1, dt * 16 / L));
        this.hawkY = Math.atan2(dv.x, dv.z); this.hawkP = -0.2; this.hawkR = 0;
      }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && !(a.minions && this.minions.length >= 2) && !(a.id === 'hawk' && this.hm === 2) && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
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
          if (!f || f.call(this, a, dt)) { if (this.act === a) this.end(undefined, a.breath); }
        } finally { G.fx.teleK = 1; }
      }
      updWind(dt) {
        this.windT -= dt;
        Object.assign(this.ps, { pit: 0.5, hy: -0.16, hp: -0.25, gx: -0.4, gy: 0.75, gz: 0.4, sy: 0.1, se: -1.2, lm: 2, lx2: 0.2, ly2: 0.62, lz2: 0.28, lf: 0.26, rf: -0.12 });
        this.pr = 5;
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 突き: the spear drawn back at the hip, then driven down a lane with a step behind it (step aside); three times in phase 2
      a_thrust(a, dt) {
        const s = this.ps, n = this.phase >= 2 ? 3 : 1, W0 = a.wind || 0.85, W = a.step ? 0.6 : W0, ST = 0.22, LEN = 8, WID = 1.05; // (LEN: where the spear's head stops, his step with it)
        if (!a.go) {
          a.go = true; a.t0 = a.t; a.c0 = this.pos.clone();
          this.face(Pl().pos, 1, 99);
          a.tele = G.fx.teleLine(this.pos.clone().setY(0), this.pos.clone().addScaledVector(this.fwd(), LEN).setY(0), WID * 2, W, 0xff4020);
          G.sfx.attackWind(this.pos, true); this.hint('thrust', '⚠ 突き — 横へ');
        }
        const t = a.t - a.t0;
        if (t < W) {
          const k = seg(t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.12, 0.3, k), yaw: -0.35 * k, hy: -0.12 * k, hp: -0.15, gx: -0.22, gy: 1.06, gz: lerp(0.2, -0.32, k), sy: 0, se: -0.04, sr: 0, lm: 1, lf: 0.3, rf: -0.28, lx: 0.06, rx: -0.06 });
          this.pr = 7; return false;
        }
        const k = c01((t - W) / ST);
        Object.assign(s, { pit: 0.32, yaw: 0.25, hy: -0.18, hz: 0.1, hp: -0.15, gx: -0.1, gy: 1.08, gz: lerp(-0.3, 0.62, sm(k)), sy: 0, se: -0.04, sr: 0, lm: 1, lf: 0.42, rf: -0.34, lx: 0.06, rx: -0.06 });
        this.pr = 30;
        if (k < 1) { const f = this.fwd(); if (floorOK(this.pos.x + f.x * 2, this.pos.z + f.z * 2)) this.groundMove(f.x, f.z, 9, dt * this.atkRate(), this.S.radius); }
        if (!a.done && k > 0.6) {
          a.done = true;
          const P = Pl(), f = this.fwd(), c0 = a.c0;
          G.sfx.whoosh(0.9, 0.6); G.sfx.swing && G.sfx.swing(true);
          G.vfx.slash(this.tipW().setY(1.9), f, 3, 0.9, 0xd8d0c0, { tilt: 1.4, dur: 0.12, r0: 0.6 });
          this.each(a, a.step, {}, () => { const rx = P.pos.x - c0.x, rz = P.pos.z - c0.z, al = rx * f.x + rz * f.z, lat = Math.abs(-rx * f.z + rz * f.x); if (al > 0 && al < LEN && lat < WID && P.pos.y < 2.7) { this.hit(DM.thrust, 'melee', this.pos.clone()); P.vel.x += f.x * 9; P.vel.z += f.z * 9; P.vel.y = Math.max(P.vel.y, 3.5); } });
        }
        if (t > W + ST + 0.32) {
          if (a.step + 1 < n) { a.step++; a.go = false; a.done = false; return false; }
          a.breath = this.phase >= 2 ? BREATH.thrust : 0;
          return true;
        }
        return false;
      }
      // 足払い: crouched, the spear swept round once at the ankles, the whole floor about him (jump it, or stand off)
      a_sweep(a, dt) {
        const s = this.ps, W = a.wind || 0.95, SP = 0.55, R = 5.5, fy = this.swingY(a, W); // (fy: the floor it goes over, theirs: bosses.js)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone(), R, W, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('sweep', '⚠ 足払い — 跳べ'); a.yaw0 = this.yaw; a.pa = null; }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.12, 0.5, k), yaw: -0.7 * k, hy: -0.3 * k, hp: -0.2, gx: -0.4, gy: 0.8 + fy * GU * k, gz: -0.1, sy: lerp(0.15, -2.4, k), se: lerp(1.42, -0.32 + fy * RU, k), sr: 0, lm: 1, lf: 0.3, rf: -0.3, lx: 0.14, rx: -0.14 });
          this.pr = 6; return false;
        }
        const t = a.t - W, k = sm(c01(t / SP));
        if (t < SP) this.yaw = a.yaw0 + k * PI * 2;
        Object.assign(s, { pit: 0.5, yaw: 0.4, hy: -0.32, hp: -0.2, gx: -0.36, gy: 0.75 + fy * GU, gz: 0.25, sy: -0.4, se: -0.3 + fy * RU, sr: 0, lm: 1, lf: 0.3, rf: -0.3, lx: 0.16, rx: -0.16 });
        this.pr = 26;
        if (t < SP) {
          this.each(a, 0, { pa: null, hitd: false }, () => { const P = Pl(), dh = this.playerDistH(), pa = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), ca = this.yaw - 0.4;
          if (a.pa !== null && dh < R && !a.hitd) { const was = U.wrapAngle(a.pa - pa), now = U.wrapAngle(ca - pa); if (Math.sign(was) !== Math.sign(now) && Math.abs(now) < 1.2 && this.swept(a, 0.7)) { a.hitd = true; this.hit(DM.sweep, 'melee', this.pos.clone()); const kd = P.pos.clone().sub(this.pos).setY(0).normalize(); P.vel.addScaledVector(kd, 8); P.vel.y = Math.max(P.vel.y, 4); } }
          a.pa = ca; });
          a.sq = (a.sq || 0) - dt; if (a.sq <= 0) { a.sq = 0.15; G.sfx.whoosh(0.5, 0.6); }
          if (Math.random() < dt * 24) { const tp = this.tipW(); G.fx.dust(tp.setY(this.world.floorBelow(tp.x, fy + 0.4, tp.z) + 0.15), V(0, 1, 0), 0x6a5a48, 1); }
        }
        if (t > SP + 0.35) { a.breath = BREATH.sweep; return true; }
        return false;
      }
      // 投げ槍: javelins drawn from the quiver and thrown one after another onto where you are going (leave the marks)
      a_jav(a, dt) {
        const s = this.ps, W = a.wind || 0.8, n = this.phase >= 2 ? 4 : 3, CY = 0.6;
        this.face(Pl().pos, dt, 3);
        if (!a.h) { a.h = true; this.hint('jav', '⚠ 投げ槍 — 印から離れろ'); a.land = []; a.thrown = 0; }
        if (a.thrown < n) {
          // reach back over the shoulder for one, cock it, throw (u: 0 -> 1 up to the throw)
          const tn = W + a.thrown * CY, u = a.thrown ? 1 - c01((tn - a.t) / CY) : c01(a.t / W), kr = seg(u, 0, 0.45), kt = seg(u, 0.78, 1);
          Object.assign(s, { pit: lerp(0.05, 0.2, kt), yaw: lerp(-0.4, 0.35, kt), roll: -0.08, hp: -0.05, lm: 2, lx2: lerp(0.22, 0.26, kt), ly2: lerp(lerp(1.5, 2.05, kr), 1.75, kt), lz2: lerp(lerp(0.2, -0.28, kr), 0.75, kt), lf: 0.28, rf: -0.22 });
          this.J.javH.visible = kr > 0.6;
          this.pr = kt > 0 ? 24 : 9;
          if (a.t >= tn) {
            a.thrown++; this.J.javH.visible = false;
            // (where you will be as it lands, however far off you are - at most JAV_LEAD m ahead of you, so one flung along by a
            // grapple or a dash does not send it across the hall)
            const P = Pl(), from = this.handW(), aim = P.pos.clone().setY(0), w = this.world;
            for (let i = 0; i < 3; i++) { const fly = U.clamp(hd(from, aim) / 24, 0.55, 1.15), k = Math.min(fly, JAV_LEAD / (Math.hypot(P.vel.x, P.vel.z) || 1)); aim.set(P.pos.x + P.vel.x * k, 0, P.pos.z + P.vel.z * k); }
            aim.x += U.rand(-1.2, 1.2); aim.z += U.rand(-1.2, 1.2); aim.x = U.clamp(aim.x, 3, w.W - 3); aim.z = U.clamp(aim.z, 3, (w.arenaD || w.D) - 3); aim.y = this.landY(aim);
            const T = U.clamp(hd(from, aim) / 24, 0.55, 1.15), g = 16;
            const vel = V((aim.x - from.x) / T, (aim.y - from.y + 0.5 * g * T * T) / T, (aim.z - from.z) / T);
            C().spawnProjectile({ kind: 'spear', pos: from.clone(), vel, grav: g, owner: 'enemy', dmg: DM.jav * 0.5 * this.dmgScale, radius: 0.35, life: T + 0.05, attacker: this.main });
            a.land.push({ c: aim, T: a.t + T * this.atkRate(), done: false });
            this.mark(aim, 1.8, T * this.atkRate(), 0xff5030);
            G.sfx.whoosh(0.7, 0.8);
          }
        } else { this.J.javH.visible = false; Object.assign(s, { pit: 0.2, yaw: 0.35, lm: 2, lx2: 0.26, ly2: 1.6, lz2: 0.7 }); }
        for (const l of a.land) if (!l.done && a.t >= l.T) { l.done = true; this.blast(l.c, 1.8, DM.jav, 0x8a7a68); G.fx.dust(l.c.clone().setY(l.c.y + 0.2), V(0, 1, 0), 0x6a5a48, 5); G.fx.debris(l.c.clone().setY(l.c.y + 0.3), (G.world.mats && G.world.mats.rock) || this.M.wood, 4, 0.15, 5); }
        return a.thrown >= n && a.land.every((l) => l.done) && a.t > W + (n - 1) * CY + 0.4;
      }
      // 鷹: the hawk on his fist, loosed; it climbs and stoops on you, again and again (leave its mark)
      a_hawk(a, dt) {
        const s = this.ps, UP = 0.6, n = this.phase >= 2 ? 4 : 3, GAP = this.phase >= 2 ? 1.05 : 1.25, MK = 0.85, DV = Math.min(0.22, GAP - MK), R = 2.2; // (DV: the stoop, done before the next pass begins)
        if (a.t < UP + 0.2) {
          this.face(Pl().pos, dt, 2.5); this.hawkHome = false;
          const k = seg(a.t, 0, UP);
          Object.assign(s, { lm: 2, lx2: lerp(0.3, 0.34, k), ly2: lerp(1.3, 2.1, seg(a.t, UP - 0.1, UP + 0.15)), lz2: lerp(0.35, 0.55, k), hp: lerp(-0.05, 0.2, k) });
          if (a.t > 0.2 && this.hm === 0) this.hm = 1;
          this.hawkF = seg(a.t, 0.25, UP);
          this.pr = 9;
          if (!a.h) { a.h = true; this.hint('hawk', '⚠ 鷹 — 印から離れろ'); }
          return false;
        }
        if (this.hm !== 2) { this.root.updateMatrixWorld(true); this.J.fist.getWorldPosition(this.hawkW); this.hm = 2; this.hawkHome = false; G.sfx.monster && G.sfx.monster(this.hawkW, 'screech', 0.3, 1.8); a.hp = this.hawkW.clone(); a.ht = a.t; }
        Object.assign(s, { lm: 0, hp: 0.25, hyw: 0 });
        const t = a.t - UP - 0.2, i = Math.floor(t / GAP), tt = t - i * GAP, P = Pl();
        // the stoop lands: seen to here, for every pass, not inside the pass itself (from the second stage on the next pass began before it, and it never struck)
        for (const q of a.pass || []) if (!q.done && t >= q.at) {
          q.done = true; G.sfx.whoosh(1, 0.7); G.sfx.monster && G.sfx.monster(q.c, 'screech', 0.25, 2.0);
          G.fx.dust(q.c.clone().setY(q.c.y + 0.3), V(0, 1, 0), 0x8a7a68, 8); G.fx.sparks(q.c.clone().setY(q.c.y + 0.8), null, 6, 0xd8c8a8, 3);
          this.area(() => { if (hd(P.pos, q.c) < R + 0.2 && (this.felt(q.c, R, 3) || this.inFall(q.c, R, { up: 3, top: 9 }))) this.hit(DM.hawk, 'melee', q.c.clone()); });
        }
        if (i >= n) {
          if (!this.hawkHome) { this.hawkHome = true; }
          return t > n * GAP + 0.4;
        }
        // each pass: the mark set where you are going, the hawk up over it, then down onto it
        const ps = a.pass || (a.pass = []);
        if (!ps[i]) {
          const c = P.pos.clone().addScaledVector(P.vel, 0.45).setY(0), w = this.world; c.x = U.clamp(c.x, 3, w.W - 3); c.z = U.clamp(c.z, 3, (w.arenaD || w.D) - 3); c.y = this.landY(c);
          ps[i] = { c, from: this.hawkW.clone(), at: i * GAP + MK + DV, done: false };
          this.mark(c, R, MK + DV, 0xff4020, 3);
        }
        const p = ps[i], top = V(p.c.x, p.c.y + 9, p.c.z + 4);
        if (tt < MK) {
          const k = sm(c01(tt / MK)), q = _v.copy(p.from).lerp(top, k); q.y += Math.sin(k * PI) * 2; this.hawkW.copy(q);
          this.hawkY = Math.atan2(top.x - p.from.x, top.z - p.from.z); this.hawkP = -0.3; this.hawkR = Math.sin(tt * 4) * 0.3;
        } else {
          const k = c01((tt - MK) / DV); this.hawkW.copy(top).lerp(p.c.clone().setY(p.c.y + 0.9), k * k);
          this.hawkY = Math.atan2(p.c.x - top.x, p.c.z - top.z); this.hawkP = 1.0 * (1 - k) + 0.2; this.hawkR = 0;
          if (tt > MK + DV) { const k2 = c01((tt - MK - DV) / 0.4); this.hawkW.copy(p.c).setY(p.c.y + 0.9 + k2 * 4); this.hawkP = -0.6 }
        }
        return false;
      }
      // 角笛: the horn to his lips, and two hounds come running out of the hall's edge
      a_horn(a, dt) {
        const s = this.ps, W = 0.7, BL = 1.3;
        this.face(Pl().pos, dt, 2);
        const k = seg(a.t, 0, W * 0.8);
        Object.assign(s, { lm: 2, lx2: lerp(0.3, 0.06, k), ly2: lerp(1.3, P.hipY + P.spY + P.T + 0.12, k), lz2: lerp(0.3, 0.28, k), hp: 0.25 * seg(a.t, W, W + 0.2), pit: -0.12 * seg(a.t, W, W + 0.2), lf: 0.2, rf: -0.15 });
        this.J.hornH.visible = a.t > W * 0.3 && a.t < W + BL; this.J.hornB.visible = !this.J.hornH.visible;
        this.pr = 8;
        if (!a.blown && a.t > W) { a.blown = true; G.sfx.monster && G.sfx.monster(this.pos, 'wail', 0.45, 0.55); Pl().addShake(0.25); this.hint('horn', '⚠ 角笛 — 猟犬が来る'); }
        if (!a.done && a.t > W + 0.6) {
          a.done = true;
          const def = G.ENEMY_BY_ID.hound_normal, w = this.world, P = Pl();
          for (let i = 0; i < Math.max(0, 2 - this.minions.length) && def; i++) {
            let p = null;
            for (let tr = 0; tr < 30 && !p; tr++) { const an = Math.random() * PI * 2, d = U.rand(10, 15), x = P.pos.x + Math.cos(an) * d, z = P.pos.z + Math.sin(an) * d; if (inHall(w, x, z, 4) && floorOK(x, z) && (!w.boxFree || w.boxFree(x - 0.6, 0.3, z - 0.6, x + 0.6, 1.4, z + 0.6))) p = V(x, 0, z); }
            if (!p) p = this.pos.clone().addScaledVector(this.fwd(), -3);
            const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul(G.game.area || 1), noLoot: true });
            if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e);
            G.fx.dust(p.clone().setY(0.3), V(0, 1, 0), 0x6a5a48, 8);
          }
        }
        if (a.t > W + BL) { this.J.hornH.visible = false; this.J.hornB.visible = true; }
        return a.t > W + BL + 0.3;
      }
      // 突進: the spear levelled, he runs you down along a lane (step out of it), and stands blown at its end
      a_charge(a, dt) {
        const s = this.ps, W = a.wind || 1.0, SPD = 21, w = this.world;
        if (!a.c) {
          const P = Pl(), dv = P.pos.clone().sub(this.pos).setY(0), L = dv.length() || 1; dv.divideScalar(L);
          let len = Math.min(L + 6, 34); const end = this.pos.clone().addScaledVector(dv, len);
          while (len > 4 && !(inHall(w, end.x, end.z, 4) && floorOK(end.x, end.z))) { len -= 1; end.copy(this.pos).addScaledVector(dv, len); }
          a.c = end.setY(0); a.dir = dv; a.len = len;
          this.yaw = Math.atan2(dv.x, dv.z);
          G.fx.teleLine(this.pos.clone().setY(0), a.c.clone().addScaledVector(dv, 5.7), 3, W, 0xff4020); // (to where the spear's head stops, not the rider's own middle: it reaches 4.8 m before that)
          G.sfx.attackWind(this.pos, true); this.hint('charge', '⚠ 突進 — 横へ');
        }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.7);
          Object.assign(s, { pit: lerp(0.12, 0.55, k), hy: -0.22 * k, hp: -0.3, gx: -0.2, gy: 1.0, gz: 0.25, sy: 0, se: -0.12, sr: 0, lm: 1, lf: 0.32, rf: -0.34, lx: 0.08, rx: -0.08, mt: k });
          this.pr = 6; if (Math.random() < dt * 10) G.fx.dust(this.pos.clone().setY(0.15), V(0, 1, 0), 0x6a5a48, 1);
          return false;
        }
        if (!a.ran) {
          const left = Math.max(0, (a.c.x - this.pos.x) * a.dir.x + (a.c.z - this.pos.z) * a.dir.z), step = Math.min(left, SPD * dt * this.atkRate());
          const nx = this.pos.x + a.dir.x * (this.S.radius + 0.5), nz = this.pos.z + a.dir.z * (this.S.radius + 0.5);
          const x0 = this.pos.x, z0 = this.pos.z;
          if (floorOK(nx, nz)) this.groundMove(a.dir.x, a.dir.z, step / Math.max(1e-4, dt), dt, this.S.radius);
          const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
          this.mv = 1; this.walk = (this.walk || 0) + dt * 9;
          Object.assign(s, { pit: 0.55, hy: -0.18, hp: -0.3, gx: -0.2, gy: 1.0, gz: 0.4, sy: 0, se: -0.1, sr: 0, lm: 1, mt: 1 });
          this.pr = 12;
          // (round the spear's head, and only as wide as the lane drawn: the head is carried to one side of its middle)
          const P = Pl(), tp = this.tipW();
          this.each(a, 0, { hitd: false }, () => { const al = (P.pos.x - tp.x) * a.dir.x + (P.pos.z - tp.z) * a.dir.z, ac = Math.abs((P.pos.x - a.c.x) * a.dir.z - (P.pos.z - a.c.z) * a.dir.x); if (!a.hitd && al > -4.6 && al < 0.9 && ac < 1.5 && P.pos.y < 2.7) { a.hitd = true; this.hit(DM.charge, 'melee', this.pos.clone()); P.vel.addScaledVector(a.dir, 14); P.vel.x += -a.dir.z * 4; P.vel.z += a.dir.x * 4; P.vel.y = Math.max(P.vel.y, 6); P.addShake(0.5); } });
          if (Math.random() < dt * 20) G.fx.dust(this.pos.clone().setY(0.15), V(0, 1, 0), 0x6a5a48, 2);
          a.sq = (a.sq || 0) - dt; if (a.sq <= 0) { a.sq = 0.25; G.sfx.whoosh(0.3, 0.4); }
          if (left < 0.6 || moved < step * 0.3 || a.t > W + 3) { a.ran = true; a.te = a.t; G.fx.dust(this.pos.clone().addScaledVector(a.dir, 2).setY(0.2), V(0, 1, 0), 0x6a5a48, 12); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); Pl().addShake(0.3); }
          return false;
        }
        Object.assign(s, { pit: 0.45, hy: -0.2, hp: -0.25, gx: -0.3, gy: 0.9, gz: 0.4, sy: 0, se: -0.6, lm: 1, mt: 0.4 }); this.pr = 8;
        if (a.t > a.te + 0.4) { a.breath = BREATH.charge; return true; }
        return false;
      }

      // ---------------------------------------------------------------- the change of phase: he throws off the mantle with a roar
      beginShift(ph) {
        this.phase = ph; this.state = 'shift'; this.shT = 0; this.act = null; this.windT = 0;
        this.speedK = 1.2;
        G.ui.toast(`🐺 ${this.def.name}が外套を脱ぎ捨てた`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.4, 0.9); Pl().addShake(0.35);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT;
        const k1 = seg(t, 0, 0.6), k2 = seg(t, 0.7, 1.1);
        Object.assign(s, { pit: lerp(0.12, -0.15, k1) + 0.3 * k2, hp: lerp(-0.08, 0.35, k1) - 0.3 * k2, roll: 0.2 * k1 * (1 - k2), lm: 2, lx2: lerp(0.3, -0.1, k1), ly2: lerp(1.3, 1.85, k1), lz2: lerp(0.3, 0.1, k1) + 0.4 * k2, mt: k1 });
        this.pr = 7;
        if (t > 0.9 && this.J.mantle.visible) { this.J.mantle.visible = false; const p = this.pos.clone().setY(3); G.fx.dust(p, V(0, 1, 0), 0x8a7a68, 14); G.fx.smoke(this.pos.clone().setY(2), 6, 1.5, 0x5a5048, 0.5, 1.2); G.sfx.whoosh(0.8, 0.5); }
        if (t > 2.0) { this.state = 'fight'; this.cd = 0.6; }
      }

      // ---------------------------------------------------------------- the opening: the hawk on his fist, the horn
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl();
        this.face(Pp.pos, dt, 1.2);
        if (t < 3.0) this.hm = 1;
        else if (this.hm === 1) { this.root.updateMatrixWorld(true); this.J.fist.getWorldPosition(this.hawkW); this.hm = 2; this.hawkHome = true; }
        const k1 = seg(t, 0.2, 1.0), k2 = seg(t, 2.2, 2.6), k3 = seg(t, 3.4, 3.8);
        Object.assign(s, { lm: 2, lx2: 0.3, ly2: lerp(1.25, 1.55, k1), lz2: lerp(0.3, 0.5, k1), hp: lerp(-0.25, 0.05, k1) + 0.2 * k2 * (1 - k3), hyw: 0.4 * k1 * (1 - k2) });
        this.hawkF = t > 1.0 && t < 1.8 ? 1 : 0;
        if (t > 3.4) { this.J.hornH.visible = t < 4.6; this.J.hornB.visible = !this.J.hornH.visible; Object.assign(s, { lx2: 0.06, ly2: P.hipY + P.spY + P.T + 0.12, lz2: 0.28, hp: 0.25, pit: -0.1 }); }
        this.pr = 5;
        if (t > 3.6 && !this.iS2) { this.iS2 = true; G.sfx.monster(this.pos, 'wail', 0.4, 0.55); Pp.addShake(0.3); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 4.8) { this.state = 'fight'; this.cd = 1.0; this.J.hornH.visible = false; this.J.hornB.visible = true; }
      }

      // ---------------------------------------------------------------- the fall: to one knee, the spear let fall, the hawk away
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps;
        Object.assign(s, POSE0);
        const k1 = seg(t, 0, 0.9), k3 = seg(t, 2.0, 3.2);
        Object.assign(s, { hy: -0.42 * k1, pit: lerp(0.12, 0.5, k1) + 0.35 * k3, hp: -0.5 * k1 - 0.3 * k3, lf: 0.36, rf: -0.4, gx: lerp(-0.36, -0.7, k1), gy: lerp(0.98, 0.1, seg(t, 0.6, 1.3)), gz: lerp(0.18, 0.5, k1), sy: lerp(0.15, -1.2, k1), se: lerp(1.42, -0.05, seg(t, 0.5, 1.3)), lm: 2, lx2: 0.28, ly2: P.hipY - 0.15 * k1, lz2: 0.42 });
        if (t > 1.3 && !this.dThud) { this.dThud = true; G.sfx.breakObj && G.sfx.breakObj(this.pos, 'wood'); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x6a5a48, 8); }
        // the hawk lifts off and goes, circling up
        if (t > 0.6) {
          if (this.hm !== 2) { this.root.updateMatrixWorld(true); this.J.perch.getWorldPosition(this.hawkW); this.hm = 2; G.sfx.monster && G.sfx.monster(this.hawkW, 'screech', 0.25, 1.7); }
          // (away from him already as he falls - loosed on you, or on its way back: it goes from where it is)
          if (!this.dH0) this.dH0 = this.hawkW.clone();
          const k = c01((t - 0.6) / 3.4), a = k * 5;
          this.hawkW.set(this.dH0.x + Math.sin(a) * 6 * k, this.dH0.y + k * 16, this.dH0.z + Math.cos(a) * 6 * k - k * 10);
          this.hawkY = a + PI / 2; this.hawkP = -0.3; this.hawkR = -0.4; this.hawkS = 1 - seg(t, 3.2, 4.0) * 0.999;
        }
        this.root.rotation.x = 0;
        this.J.rk.rotation.x = 0.25 * k3;
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 6; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 3.3 && !this.dEnd) { this.dEnd = true; G.fx.dust(this.pos.clone().setY(0.3), V(0, 1, 0), 0x6a5a48, 10); Pl().addShake(0.3); }
        if (t > 4.3) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      updateHits() {
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        super.updateHits();
      }
      // (fboss_test / bosstest: each attack in turn)
      attackList() { return ATTACKS.map((a) => a.id); }
      forceAttack(i) { const a = ATTACKS[i]; if (!a) return; this.windT = 0; this.act = Object.assign({ t: 0, step: 0 }, a); }
      kill() { super.kill(); this.windT = 0; }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move); onto, how high a floor it gets to (bosses.js)
  const ATTACKS = [
    { id: 'thrust', k: 'swipe', max: 8, w: 3, wind: 0.85, onto: 2.6 },
    { id: 'sweep', k: 'slam', max: 5.5, w: 2.2, wind: 0.95, onto: 2.4 },
    { id: 'jav', k: 'fling', min: 7, max: 50, w: 2, onto: 99 },
    { id: 'hawk', k: 'hawk', min: 4, w: 1.6, onto: 99 },
    { id: 'horn', k: 'summon', w: 0.9, minions: true, onto: 99 },
    { id: 'charge', k: 'charge', min: 9, max: 45, w: 1.8, phase: 2, wind: 1.0, onto: 2.6 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '狩りの城伯', title: 'THE MASTER OF THE HUNT', icon: '🦅', field: true,
      desc: '古城の主。猪槍を振るい猟犬と鷹に獲物を追わせる。',
      mech: ['技のあとの息継ぎは被ダメージ+35%', '足払いはジャンプ・突きと突進は横へ', '鷹と投げ槍は印から離れる', 'HP50%で外套を脱ぎ突進が加わる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Lord;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['wind', 'fire'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as he blows the horn
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_castle', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).castle = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossCastle = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
