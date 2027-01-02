'use strict';
// 墓掘り (fb_grave): the guardian of the graveyard, met there every time (G.Run.FIELD_BOSS.grave).
// A giant of a man, twice a man's height, who has dug this ground longer than anyone remembers: stooped under a hump, a long oiled
// coat caked with clay to the knee, a leather apron, his face wound in sacking under a broad hat. A great spade in his right hand, a
// coffin bound in chain on his back, an iron lantern on his left hip - its light is what to shoot.
//  phase 1 (100-65%): the spade swept round at chest height (crouch, or back off), brought down overhead (sidestep; jump its shock
//    ring - and the blade stays stuck in the ground a moment), dirt and stones flung in an arc (step aside), the coffin whirled
//    round on its chain at knee height (jump it, or stand off)
//  phase 2 (65-33%): three graves dug open across the hall; the coffin hurled down a lane and dragged back up it (leave the lane
//    both ways), graves caving in under you (leave the marks), the dead called up out of the open graves
//  phase 3 (33-0%): the lantern burns blue, three more graves; the sweep comes back the other way, the coffin set on end and its
//    lid torn open to loose the dead in a cone (take cover)
// Weak: the lantern (a crit spot; broken, he goes down on one knee), the coffin on his back, the spade stuck after a slam.
// The body is fieldbody_c.js's human frame (G.enemies._.HB) sculpted to his own measure. Everything that moves is a node under the
// root, so a co-op guest's copy is posed by the host's rows; what is laid out from those (the chain, the graves set in the world,
// the lantern's colour) is laid out again in updateHits, which a guest's copy runs every frame as well.
// (set up at DOMContentLoaded, once every script has run - the element table, the warm-up and the group rule are later files)
(function () {
  const ID = 'fb_grave';
  // ---- the numbers in one place (pokobi to look over): base health and the blows its attacks are set about. R.BOSS_POOLS.grave's
  // big guardians average 4020 health (ガルム 3900, 骸の王 4300, 女王蜘蛛 3900, 大蛇 3800, 巨像 4200) and a blow of about 26 ----
  const BASE = { hp: 4000 };
  const DM = { sweep: 27, slam: 34, ring: 20, clod: 20, whirl: 30, throw: 32, drag: 22, pit: 26, soul: 14, grasp: 8 };
  const PH = [2 / 3, 1 / 3];          // phase 2 / 3 begin at these fractions of health
  const STUCK = [1.5, 1.25, 1.05];  // seconds the spade stays in the ground after a slam, by phase
  const LANTERN = 0.05;             // the lantern's own health, of the guardian's (broken: STUN seconds down, lit again after RELIT)
  const STUN = 3.2, RELIT = 12;
  const SPEED = [3.3, 3.6, 4.0];
  const K = 2.35;                   // modelled at a man's measure, stood well over twice as tall
  const CS = 1.3;                   // the coffin, a size up from a man's (a giant's coffin)
  const SPL = 1.3;                  // the spade: grip to blade tip

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _s = V();
  const DOWN = V(0, -1, 0), UP = V(0, 1, 0);
  // whole floor here (extra's last hall: its tiles fall away - bosses6.js BS.terrain; any other hall: everywhere)
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };

  // the colours of each one of a group (extra's nightmare / abyss: the same guardian two or three times): 0 rust and clay, 1 soot
  // black with a white light, 2 moss-grey with a red one. fire: the lantern's flame [phases 1-2, phase 3]
  const VAR = [
    { coat: 0xffffff, apron: 0xffffff, wrap: 0xffffff, hat: 0xffffff, iron: 0xffffff, wood: 0xffffff, fire: [0xffa040, 0x4a90ff] },
    { coat: 0x8a8c9c, apron: 0x707078, wrap: 0xb8bcc4, hat: 0x7c7e8c, iron: 0xa8b0c0, wood: 0x8a8a90, fire: [0xdde8f4, 0x7a7cff] },
    { coat: 0xa8c890, apron: 0xb0a870, wrap: 0xd0d4a8, hat: 0xa0b888, iron: 0xd09868, wood: 0x9cb07a, fire: [0xff5a24, 0x38d8c0] },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 0.98, hipX: 0.115, L1: 0.46, L2: 0.44, ank: 0.08, spY: 0.1, T: 0.6, shX: 0.26, A1: 0.37, A2: 0.33, g: 1.3, gn: 1.3, hs: 1.3, hd: 1.25, gripY: 0.115, belly: 0.03, foot: 1.2 };
  const COAT = [0.4, 0.33, 0.26], APRON = [0.56, 0.36, 0.2], WRAP = [0.52, 0.45, 0.33], HAT = [0.32, 0.29, 0.26], GLOVE = [0.44, 0.33, 0.22], BOOT = [0.34, 0.25, 0.17], TROUS = [0.4, 0.37, 0.31];
  const WOOD = [0.56, 0.42, 0.28], IRON = [0.44, 0.41, 0.37], COFW = [0.55, 0.4, 0.26], SOIL = [0.36, 0.28, 0.2], BONE = [0.72, 0.66, 0.55];
  const COF = [[-0.12, -0.5], [0.12, -0.5], [0.17, 0.24], [0.12, 0.52], [-0.12, 0.52], [-0.17, 0.24]];   // the coffin's outline (foot to head)
  // signed distance to a closed outline in the plane
  function poly(x, y, pts) {
    let d = Infinity, s = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const ax = pts[j][0], ay = pts[j][1], bx = pts[i][0], by = pts[i][1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay;
      const h = c01((wx * ex + wy * ey) / (ex * ex + ey * ey)), dx = wx - ex * h, dy = wy - ey * h;
      d = Math.min(d, dx * dx + dy * dy);
      const c1 = y >= ay, c2 = y < by, c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  }
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { sculpt, paint, sheet, xf, cmerge, hue, fbm, vn } = H, T = P.T, Gm = {};
    const mud = (y0, top) => (x, y, z, n) => (top - (y + y0)) * 2.4 + (n - 0.5) * 0.7;
    // the trunk as the coat hangs on it: one heavy mass, the chest and shoulders thrown forward over a thick waist (no muscle under it)
    const trunk = (x, y, z) => {
      let d = S.ell(x, y, z, 0, T * 0.64, 0.0, 0.31, 0.25, 0.21);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.22, 0.015, 0.28, 0.3, 0.21), 0.12);
      d = S.smin(d, S.cap(x, y, z, -P.shX, T - 0.07, -0.01, P.shX, T - 0.07, -0.01, 0.115), 0.1);
      return d;
    };
    // the coat over the trunk: thick, a hump over the shoulders, its collar turned up about the neck and open at the throat, a seam
    // down the back, folds about the waist
    Gm.coat = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.004 * Math.sin(a * 6 + y * 8) * c01(1 - Math.abs(y - 0.08) * 3) - 0.003 * Math.sin(y * 60 + a * 2) * c01(1 - Math.abs(y - 0.05) * 7);
      d = S.smin(d, S.ell(x, y, z, 0.025, T * 0.8, -0.085, 0.2, 0.17, 0.13), 0.08);
      let col = S.cone(x, y, z, 0, T * 0.84, -0.02, 0, T + 0.15, -0.035, 0.135, 0.155);
      col = S.smax(col, -S.cone(x, y, z, 0, T * 0.82, -0.01, 0, T + 0.2, -0.025, 0.1, 0.128), 0.01);
      col = S.smax(col, -S.box(x, y, z, 0, T + 0.06, 0.16, 0.055, 0.2, 0.09, 0.01), 0.02);
      d = S.smin(d, col, 0.03);
      d = S.smax(d, -S.box(x, y, z, 0, T * 0.45, -0.22, 0.003, T * 0.5, 0.03, 0.002), 0.003);
      return d;
    }, [-0.44, -0.16, -0.38], [0.44, T + 0.24, 0.32], 0.015, hue(COAT, 0.18, 12, 3, mud(P.hipY + P.spY, 0.05)), 6);
    // the apron's bib, laid over the coat's front, and the belt with its buckle; a strap up over each side of the chest
    Gm.bib = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.06, -(t - 0.044), 0.004);
      d = S.smax(d, Math.abs(x) - (0.19 - 0.075 * c01(y / T)), 0.008);
      d = S.smax(d, 0.04 - z, 0.01); d = S.smax(d, y - T * 0.86, 0.006); d = S.smax(d, -y - 0.04, 0.006);
      for (const s of [-1, 1]) d = S.smin(d, S.smax(t - 0.058, Math.abs(x - s * lerp(0.1, 0.15, c01((y - T * 0.8) / (T * 0.25)))) - 0.018, 0.004) + Math.max(0, T * 0.82 - y) * 4, 0.004);
      return d;
    }, [-0.3, -0.08, -0.25], [0.3, T + 0.12, 0.32], 0.0095, (x, y, z, nx, ny, nz, o) => { hue(APRON, 0.25, 16, 5)(x, y, z, nx, ny, nz, o); const st = vn(x * 18, y * 18, z * 18); if (st > 0.6) { const k = 1 - (st - 0.6) * 1.2; o[0] *= k; o[1] *= k; o[2] *= k; } }, 7);
    Gm.belt = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.064, Math.abs(y - 0.035) - 0.034, 0.004);
      d = S.smin(d, S.box(x, y, z, 0.0, 0.035, 0.205, 0.04, 0.036, 0.01, 0.006), 0.004);
      d = S.smin(d, S.ell(x, y, z, -0.24, -0.03, 0.08, 0.05, 0.07, 0.045), 0.012);   // a pouch on the right hip
      return d;
    }, [-0.34, -0.12, -0.3], [0.34, 0.12, 0.3], 0.0095, hue([0.12, 0.09, 0.07], 0.2, 20, 6), 8);
    Gm.buckle = paint(xf(new THREE.TorusGeometry(0.03, 0.007, 4, 12), [0, 0.035, 0.218], [0, 0, 0], [1.2, 1, 1]), hue([0.4, 0.36, 0.3], 0.2, 30, 7));
    // the bell of the dead at the right hip, hung by a thong
    Gm.bell = paint(cmerge([xf(new THREE.CylinderGeometry(0.018, 0.045, 0.07, 12, 1, true), [0, -0.035, 0]), xf(new THREE.SphereGeometry(0.012, 6, 4), [0, -0.075, 0]), xf(new THREE.TorusGeometry(0.012, 0.004, 4, 8), [0, 0.008, 0])]), hue([0.36, 0.28, 0.16], 0.3, 40, 8));
    Gm.seat = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.04, [-0.32, -0.22, -0.26], [0.32, 0.24, 0.26], 0.012, hue(COAT, 0.18, 12, 4, mud(P.hipY, 0.0)), 6);
    // the coat's skirts, from the belt to the shin in four, ragged at the hem; the apron's skirt over the front
    const hem = (a, seed) => -0.8 + 0.05 * Math.sin(a * 3 + seed) + 0.06 * (vn(a * 4 + seed, 1.3, 0.7) - 0.5) - 0.035 * Math.max(0, Math.sin(a * 23 + seed * 3));
    const skirt = (a0, a1, seed) => paint(sheet((u, v, o) => {
      const a = lerp(a0, a1, u), r = lerp(0.215, 0.34, Math.pow(v, 0.8)) + 0.02 * Math.sin(a * 7 + seed) * v + 0.024 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.12; o[1] = lerp(0.12, hem(a, seed), v); o[2] = Math.cos(a) * r * 0.9;
    }, 12, 9, 0.02), (x, y, z, nx, ny, nz, o) => { hue(COAT, 0.18, 10, seed, mud(P.hipY, -0.2))(x, y, z, nx, ny, nz, o); const k = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 7 + seed)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skFR = skirt(-0.16, -1.6, 1); Gm.skFL = skirt(1.6, 0.16, 2); Gm.skBR = skirt(-1.56, -3.1, 3); Gm.skBL = skirt(3.1, 1.56, 4);
    Gm.apron = paint(sheet((u, v, o) => {
      const s = u * 2 - 1;
      o[0] = s * (0.2 + 0.05 * v); o[1] = lerp(0.1, -0.7 - 0.02 * Math.sin(u * 9), v); o[2] = 0.21 + 0.06 * v * v - 0.07 * s * s + 0.008 * Math.sin(u * 15) * v;
    }, 10, 8, 0.014), (x, y, z, nx, ny, nz, o) => { hue(APRON, 0.25, 14, 9, mud(P.hipY, -0.35))(x, y, z, nx, ny, nz, o); const st = vn(x * 14 + 3, y * 14, z * 14); if (st > 0.62) { const k = 0.65; o[0] *= k; o[1] *= k; o[2] *= k; } }, 6);
    // the sleeves, heavy, creased in the crook; the gloves; trousers; boots with the mud dried on them
    Gm.slU = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = S.cone(x, y, z, 0, 0.03, 0, 0, -P.A1 - 0.02, 0, 0.122, 0.1) - 0.005 * Math.sin(y * 34 + a * 2) - 0.006 * c01((y + P.A1 - 0.08) * -12) * Math.sin(a * 5 + 1);
      d = S.smin(d, S.sph(x, y, z, 0, 0.0, -0.01, 0.125), 0.05);
      return d;
    }, [-0.17, -P.A1 - 0.1, -0.17], [0.17, 0.15, 0.17], 0.011, hue(COAT, 0.18, 12, 10), 6);
    Gm.slF = sculpt((x, y, z) => {
      const a = Math.atan2(x, z);
      let d = S.cone(x, y, z, 0, 0.03, 0, 0, -P.A2 + 0.05, 0, 0.098, 0.088) - 0.005 * Math.sin(y * 40 + a * 3);
      d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.11, 0, 0, -P.A2 + 0.03, 0, 0.098, 0.112), 0.015);
      d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.08, 0, 0, -P.A2 + 0.0, 0, 0.065, 0.075), 0.004);
      return S.smax(d, -(y + P.A2 - 0.03), 0.004);
    }, [-0.15, -P.A2 - 0.06, -0.15], [0.15, 0.1, 0.15], 0.01, hue(COAT, 0.18, 12, 11, mud(P.hipY + 0.3, -0.25)), 6);
    Gm.handR = sculpt((x, y, z) => { let d = H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.006; d = S.smin(d, S.cone(x, y, z, 0, 0.03, 0, 0, -0.05, 0, 0.052, 0.046), 0.01); return d; }, [-0.09, -0.27, -0.1], [0.13, 0.07, 0.12], 0.0092, hue(GLOVE, 0.25, 40, 12), 16);
    Gm.handL = H.flipX(Gm.handR);
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.02 - 0.003 * Math.sin(y * 40 + x * 20), [-0.17, -P.L1 - 0.1, -0.17], [0.17, 0.09, 0.17], 0.012, hue(TROUS, 0.2, 14, 13, mud(P.hipY, 0.45)), 6);
    Gm.boot = sculpt((x, y, z) => {
      let d = sh(x, y, z) - 0.028 - 0.005 * Math.max(0, Math.sin(y * 40)) * c01((-y - P.L2 * 0.6) * 8);
      d = S.smax(d, y + 0.12, 0.01);
      d = S.smin(d, S.cone(x, y, z, 0, -0.1, 0.004, 0, -0.17, 0.006, 0.08, 0.075), 0.012);
      d = S.smin(d, S.cap(x, y, z, 0, 0.03, 0.0, 0, -0.13, 0.0, 0.075), 0.02);
      return d;
    }, [-0.14, -P.L2 - 0.04, -0.14], [0.14, 0.12, 0.14], 0.011, (x, y, z, nx, ny, nz, o) => hue(y > -0.15 ? TROUS : BOOT, 0.25, 18, 14, (x2, y2, z2, n) => (-y2 - P.L2 * 0.3) * 2.2 + (n - 0.5))(x, y, z, nx, ny, nz, o), 7);
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.016, [-0.1, -P.ank - 0.03, -0.13], [0.1, 0.08, 0.3], 0.009, hue(BOOT, 0.25, 18, 15, (x2, y2, z2, n) => 0.6 + (n - 0.5) * 0.6 - (y2 + P.ank) * 4), 8);
    // the head wound in sacking, the bands of it going round a little askew, a slit left over the eyes, a knot behind with its ends
    const k = P.hd;
    Gm.wrap = sculpt((x, y, z) => {
      let d = S.cap(x, y, z, 0, -0.03, -0.012, 0, 0.1 * k, 0.0, 0.07 * k);
      d = S.smin(d, S.ell(x, y, z, 0, 0.195 * k, -0.005, 0.09 * k, 0.102 * k, 0.108 * k), 0.04);
      d = S.smin(d, S.ell(x, y, z, 0, 0.128 * k, 0.04 * k, 0.07 * k, 0.062 * k, 0.078 * k), 0.035);
      const b = Math.sin((y + x * 0.16 - z * 0.08) * 92);
      d += 0.0035 * (1 - Math.abs(b)) - 0.0015 + 0.0025 * (fbm(x * 30, y * 30, z * 30) - 0.5);
      d = S.smax(d, -S.ell(x, y, z, 0.022 * k, 0.178 * k, 0.1 * k, 0.07 * k, 0.012 * k, 0.04), 0.008);
      d = S.smin(d, S.ell(x, y, z, 0.02, 0.2 * k, -0.105 * k, 0.032, 0.026, 0.026), 0.012);
      d = S.smin(d, S.cap(x, y, z, 0.02, 0.19 * k, -0.115 * k, 0.05, 0.05, -0.16, 0.012), 0.01);
      d = S.smin(d, S.cap(x, y, z, 0.0, 0.19 * k, -0.115 * k, -0.025, 0.07, -0.15, 0.01), 0.01);
      return d;
    }, [-0.17, -0.07, -0.24], [0.17, 0.38, 0.2], 0.0095, (x, y, z, nx, ny, nz, o) => { hue(WRAP, 0.2, 30, 16)(x, y, z, nx, ny, nz, o); if (Math.abs(y - 0.178 * k) < 0.02 && z > 0.06) { o[0] *= 0.35; o[1] *= 0.32; o[2] *= 0.3; } }, 12);
    // the hat: a battered crown, dented, a band; the brim broad, drooping at the front, a piece torn out of it
    Gm.hat = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.27 * k, -0.01, 0.1 * k, 0.085 * k, 0.116 * k);
      d = S.smax(d, -S.ell(x, y, z, 0.01, 0.36 * k, -0.01, 0.03, 0.04, 0.09), 0.02);
      d = S.smax(d, -S.ell(x, y, z, -0.11, 0.31 * k, 0.05, 0.035, 0.04, 0.035), 0.02);
      d = S.smax(d, 0.235 * k - y, 0.004);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.25 * k, -0.01, 0.104 * k, 0.02 * k, 0.12 * k), 0.237 * k - y, 0.003), 0.004);
      return d;
    }, [-0.17, 0.27, -0.19], [0.17, 0.5, 0.18], 0.011, (x, y, z, nx, ny, nz, o) => { hue(HAT, 0.2, 18, 17)(x, y, z, nx, ny, nz, o); if (y < 0.25 * k) { o[0] *= 0.55; o[1] *= 0.5; o[2] *= 0.48; } }, 8);
    Gm.brim = paint(sheet((u, v, o) => {
      const a = u * PI * 2, cut = 1 - 0.3 * Math.exp(-((a - 2.5) * (a - 2.5)) / 0.012) * v, r = lerp(0.1 * k, (0.25 + 0.015 * Math.cos(a)) * k * cut, v);
      const droop = v * v * (0.03 + 0.05 * Math.cos(a) - 0.02 * Math.cos(a * 2)) + 0.007 * Math.sin(a * 5) * v;
      o[0] = Math.sin(a) * r; o[1] = 0.238 * k - droop; o[2] = Math.cos(a) * r * 1.06 - 0.012;
    }, 32, 4, 0.008, true), hue(HAT, 0.22, 16, 18), 8);
    Gm.eye = new THREE.SphereGeometry(1, 8, 6);
    // the spade: the D-grip at the origin, the haft down -y, the blade's face toward +z; square in the shoulder, dished, its edge
    // worn bright, a socket and a strap of iron up the haft, rivets
    Gm.haft = paint(cmerge([
      xf(new THREE.CylinderGeometry(0.026, 0.023, SPL - 0.42, 8, 8), [0, -0.08 - (SPL - 0.42) / 2, 0]),
      xf(new THREE.TorusGeometry(0.075, 0.017, 6, 12, PI), [0, -0.0, 0], [0, 0, PI]),
      xf(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), [0, 0.0, 0], [0, 0, PI / 2]),
    ]), (x, y, z, nx, ny, nz, o) => hue(WOOD, 0.3, 9, 19)(x, y, z, nx, ny, nz, o), 5);
    const yb = -SPL;
    Gm.blade = sculpt((x, y, z) => {
      const dz = 0.03 * (x * x) / 0.0225;
      let d = S.box(x, y, z - dz, 0, yb + 0.19, 0, 0.152, 0.19, 0.0055, 0.004);
      d = S.smax(d, Math.abs(x) - 0.152 + 0.5 * Math.max(0, yb + 0.07 - y), 0.01);
      d = S.smin(d, S.cone(x, y, z, 0, yb + 0.36, 0.004, 0, yb + 0.56, 0.002, 0.034, 0.028), 0.02);
      d = S.smin(d, S.box(x, y, z, 0, yb + 0.5, 0.026, 0.012, 0.16, 0.004, 0.003), 0.004);
      for (const [rx, ry] of [[-0.1, 0.3], [0.1, 0.3], [0, 0.34], [0, yb + 0.62 - yb]]) d = S.smin(d, S.sph(x, y, z, rx, yb + ry, 0.008 + 0.03 * (rx * rx) / 0.0225, 0.009), 0.003);
      for (const [dx, dy] of [[0.06, 0.1], [-0.08, 0.17], [0.02, 0.22]]) d = S.smax(d, -S.sph(x, y, z - dz, dx, yb + dy, 0.02, 0.018), 0.006);
      return d;
    }, [-0.19, yb - 0.03, -0.05], [0.19, yb + 0.66, 0.07], 0.007, (x, y, z, nx, ny, nz, o) => {
      const e = c01(Math.max((yb + 0.05 - y) * 18, (Math.abs(x) - 0.125) * 30)), n = fbm(x * 40, y * 40, z * 40);
      const rust = [0.27 + 0.1 * n, 0.15 + 0.04 * n, 0.08], bright = [0.55, 0.53, 0.5], dirt = c01((yb + 0.24 - y) * 6 + (n - 0.5) * 2) * (1 - e);
      for (let i = 0; i < 3; i++) o[i] = lerp(lerp(rust[i], bright[i], e), SOIL[i], dirt * 0.8);
    }, 14);
    Gm.clod = sculpt((x, y, z) => S.ell(x, y, z, 0, 0, 0, 0.14, 0.06, 0.15) + 0.02 * fbm(x * 30, y * 30, z * 30), [-0.18, -0.08, -0.19], [0.18, 0.09, 0.19], 0.012, hue(SOIL, 0.3, 30, 20), 10);
    // the coffin: six-sided, planks with their grooves, three iron bands, a ring at the head for the chain; its lid a piece of its own
    // hung on a hinge down one long side (the lid's origin), a raised cross on it
    Gm.coffin = sculpt((x, y, z) => {
      const p = poly(x, y, COF);
      let d = S.smax(p - 0.004, Math.abs(z - 0.03) - 0.12, 0.012);
      d = S.smax(d, -S.smax(p + 0.018, -(z + 0.06), 0.004), 0.004);
      d = S.smax(d, -S.smax(Math.abs(Math.cos(x * 52)) < 0.08 ? -1 : 1, -(Math.abs(z) - 0.0), 0.0) * 0, 0);
      for (const yb2 of [-0.33, 0.0, 0.34]) d = S.smin(d, S.smax(S.smax(p - 0.014, Math.abs(z - 0.03) - 0.134, 0.006), Math.abs(y - yb2) - 0.024, 0.004), 0.004);
      d = S.smin(d, S.tor(x, y, z, 0, 0.565, 0.03, 1, 0, 0, 0.035, 0.009), 0.004);
      return d;
    }, [-0.22, -0.56, -0.13], [0.22, 0.62, 0.19], 0.0095, (x, y, z, nx, ny, nz, o) => {
      const band = [-0.33, 0, 0.34].some((b) => Math.abs(y - b) < 0.026) || y > 0.53;
      if (band) { hue(IRON, 0.4, 30, 21)(x, y, z, nx, ny, nz, o); return; }
      hue(COFW, 0.25, 10, 22, (x2, y2, z2, n) => (n - 0.62) * 3)(x, y, z, nx, ny, nz, o);
      const gr = Math.abs(Math.cos(x * 52)); if (gr < 0.12) { o[0] *= 0.55; o[1] *= 0.55; o[2] *= 0.55; }
    }, 7);
    Gm.lid = sculpt((x, y, z) => {
      const p = poly(x - 0.17, y, COF);
      let d = S.smax(p + 0.002, Math.abs(z - 0.017) - 0.017, 0.006);
      d = S.smin(d, S.box(x, y, z, 0.17, 0.14, 0.04, 0.025, 0.24, 0.008, 0.004), 0.005);
      d = S.smin(d, S.box(x, y, z, 0.17, 0.25, 0.04, 0.1, 0.022, 0.008, 0.004), 0.005);
      for (const [cx, cy] of [[0.02, 0.24], [0.32, 0.24], [0.06, -0.48], [0.28, -0.48]]) d = S.smin(d, S.sph(x, y, z, cx, cy, 0.035, 0.012), 0.004);
      return d;
    }, [-0.03, -0.53, -0.02], [0.37, 0.55, 0.06], 0.0095, (x, y, z, nx, ny, nz, o) => { hue(COFW, 0.25, 10, 23, (x2, y2, z2, n) => (n - 0.6) * 3)(x, y, z, nx, ny, nz, o); if (z > 0.033) { o[0] *= 1.15; o[1] *= 1.1; o[2] *= 1.05; } }, 7);
    // the lantern: an iron box with four panes, a pitched cap, a bail; the flame in it. Its origin: the bail's top
    Gm.lanIron = paint(cmerge([
      xf(new THREE.BoxGeometry(0.11, 0.02, 0.11), [0, -0.2, 0]),
      xf(new THREE.ConeGeometry(0.085, 0.06, 4), [0, -0.055, 0], [0, PI / 4, 0]),
      xf(new THREE.BoxGeometry(0.1, 0.012, 0.1), [0, -0.085, 0]),
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => xf(new THREE.BoxGeometry(0.012, 0.115, 0.012), [sx * 0.048, -0.142, sz * 0.048])),
      xf(new THREE.TorusGeometry(0.045, 0.005, 4, 12, PI), [0, -0.025, 0]),
      xf(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 6), [0, -0.017, 0]),
    ]), hue([0.15, 0.13, 0.11], 0.35, 25, 24), 12);
    Gm.lanGlass = paint(xf(new THREE.BoxGeometry(0.088, 0.106, 0.088), [0, -0.142, 0]), (x, y, z, nx, ny, nz, o) => { o[0] = 1; o[1] = 0.85; o[2] = 0.65; });
    Gm.flame = paint(cmerge([xf(new THREE.SphereGeometry(0.02, 8, 6), [0, -0.165, 0], null, [0.8, 1.2, 0.8]), xf(new THREE.ConeGeometry(0.015, 0.05, 8), [0, -0.128, 0])]), (x, y, z, nx, ny, nz, o) => { o[0] = 1; o[1] = 1; o[2] = 1; });
    // a hand of bone reaching up out of a grave, and its forearm (the hand frame's own fingers, thin)
    { const PB = { hs: 1.7, g: 0.42, fing: 1.25, A2: 0.3, gripY: 0.09 };
      Gm.bone = sculpt((x, y, z) => { let d = H.handFn(PB, H.HAND.claw, [0.5, 0.4])(x, y, z); d = S.smin(d, S.cap(x, y, z, 0.01, 0.0, 0, 0.02, 0.32, 0.0, 0.012), 0.01); d = S.smin(d, S.cap(x, y, z, -0.012, 0.0, 0.01, -0.01, 0.32, 0.012, 0.01), 0.01); return d; }, [-0.1, -0.24, -0.1], [0.14, 0.36, 0.12], 0.0105, hue(BONE, 0.2, 40, 25, (x2, y2, z2, n) => (y2 - 0.12) * 4 + (n - 0.5)), 14); }
    // an open grave: the earth heaped round the hole, higher at the foot where it was thrown; cut flat at the floor
    Gm.pit = sculpt((x, y, z) => {
      const rim = Math.pow(Math.pow(Math.abs(x) / 0.95, 4) + Math.pow(Math.abs(z - 0.05) / 1.5, 4), 0.25) + 0.06 * (fbm(x * 2 + 9, 0.3, z * 2) - 0.5);
      let d = y - 0.22 * Math.exp(-Math.pow((rim - 0.82) * 4.2, 2)) - 0.05 * fbm(x * 3 + 3, 0.5, z * 3);
      d = Math.max(d, -(rim - 0.66) * 0.6);
      d = S.smin(d, S.ell(x, y, z, 0.15, -0.05, 1.8, 0.95, 0.55, 0.62) + 0.08 * (fbm(x * 5, y * 5, z * 5 + 7) - 0.5), 0.2);
      d = S.smin(d, S.ell(x, y, z, -0.85, -0.05, 0.6, 0.4, 0.28, 0.6), 0.15);
      d = Math.max(d, rim - 1.25);
      d += 0.04 * (fbm(x * 4 + 3, y * 4, z * 4) - 0.5) + 0.012 * (vn(x * 30, y * 30, z * 30) - 0.5);
      return S.smax(d, -y, 0.01);
    }, [-1.4, -0.02, -1.95], [1.4, 0.62, 2.5], 0.06, (x, y, z, nx, ny, nz, o) => { hue(SOIL, 0.35, 6, 26)(x, y, z, nx, ny, nz, o); const k = 0.75 + 0.35 * c01(y * 2.5); o[0] *= k; o[1] *= k; o[2] *= k; }, 1.5);
    Gm.hole = paint(xf(new THREE.PlaneGeometry(1.22, 2.32, 6, 10), [0, 0.06, 0], [-PI / 2, 0, 0]), (x, y, z, nx, ny, nz, o) => { const e = c01(Math.min(0.61 - Math.abs(x), 1.16 - Math.abs(z)) * 6); o[0] = lerp(0.09, 0.015, e); o[1] = lerp(0.065, 0.01, e); o[2] = lerp(0.045, 0.008, e); });
    return (GEO = Gm);
  }

  // ================================================================ the body
  function mkMat(list, tex, o, M) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint, T = P.T;
    const all = [];
    const M = b.M = {
      coat: mkMat(all, 'wool', { roughness: 1 }), apron: mkMat(all, 'leather', { roughness: 0.7 }), wrap: mkMat(all, 'linen', { roughness: 1 }),
      hat: mkMat(all, 'wool', { roughness: 1 }), glove: mkMat(all, 'leather', { roughness: 0.75 }), iron: mkMat(all, 'steel', { roughness: 0.55, metalness: 0.55 }),
      wood: mkMat(all, 'walnut', { roughness: 0.8 }), cof: mkMat(all, 'walnut', { roughness: 0.85 }), soil: mkMat(all, 'rock', { roughness: 1 }), bone: mkMat(all, 'skin', { roughness: 0.6 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 1.6, vertexColors: true, roughness: 0.3, transparent: true, opacity: 0.85 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xffa040, vertexColors: true }),
      eye: new THREE.MeshBasicMaterial({ color: 0xffb060 }),
      inner: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0x6a8a9a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }),
      halo: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xffb060, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
      hole: new THREE.MeshBasicMaterial({ vertexColors: true }),
      glow: new THREE.SpriteMaterial({ map: G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, color: 0xffa040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.coat, M.coat); put(spine, Gm.bib, M.apron); put(spine, Gm.belt, M.apron); put(spine, Gm.buckle, M.iron); put(hips, Gm.seat, M.coat);
    const bell = joint(spine, -0.2, -0.05, 0.16); put(bell, Gm.bell, M.iron, 0, -0.03, 0);
    const sk = {}; for (const q of ['FR', 'FL', 'BR', 'BL']) { sk[q] = joint(hips, 0, 0, 0); put(sk[q], Gm['sk' + q], M.coat); }
    const apr = joint(hips, 0, 0, 0); put(apr, Gm.apron, M.apron);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.slU : H.flipU(Gm.slU, 'fbgsu'), M.coat); put(A.el, A.s < 0 ? Gm.slF : H.flipU(Gm.slF, 'fbgsf'), M.coat); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, M.glove); }
    for (const l of L) { put(l.hip, Gm.thigh, M.coat); put(l.kn, Gm.boot, M.glove); put(l.an, Gm.foot, M.glove); }
    put(head, Gm.wrap, M.wrap); put(head, Gm.hat, M.hat); put(head, Gm.brim, M.hat);
    const halo = new THREE.Sprite(M.halo); halo.position.set(0.033 * P.hd, 0.178 * P.hd, 0.1 * P.hd); halo.scale.setScalar(0.12); head.add(halo);
    const eye = put(head, Gm.eye, M.eye, 0.033 * P.hd, 0.178 * P.hd, 0.09 * P.hd, 0, 0, 0, 0.013);
    // the chain he is bound in: over the left shoulder, across the chest to the right hip, round behind to the coffin
    const chainB = H.chainOn(spine, M.iron, 70);
    { const pts = [V(0.13, T * 0.9, -0.22), V(0.21, T + 0.05, -0.04), V(0.16, T * 0.85, 0.2), V(0.0, T * 0.45, 0.24), V(-0.2, 0.08, 0.2), V(-0.29, 0.02, 0.0), V(-0.24, 0.05, -0.2), V(-0.08, T * 0.3, -0.26)]; chainB.count = H.layChain(chainB, pts, pts.length, 0); chainB.instanceMatrix.needsUpdate = true; }
    // the lantern on its hook at the left hip, swinging
    const lanJ = joint(hips, 0.27, 0.03, 0.07), lan = joint(lanJ, 0, 0, 0);
    put(lan, Gm.lanIron, M.iron); const glass = put(lan, Gm.lanGlass, M.glass); const flame = put(lan, Gm.flame, M.flame);
    const glow = new THREE.Sprite(M.glow); glow.position.set(0, -0.14, 0); glow.scale.setScalar(0.9); lan.add(glow);
    // the spade (body space)
    const sp = joint(rk, 0, 0, 0); put(sp, Gm.haft, M.wood); put(sp, Gm.blade, M.iron); const clod = put(sp, Gm.clod, M.soil, 0, -SPL + 0.18, 0.06); clod.visible = false;
    // the coffin (body space): where it rides on the back, and the coffin itself with its lid and the chain bound round it
    const cBack = joint(spine, 0.15, T * 0.84, -0.4); cBack.rotation.set(-0.16, PI, -0.78);
    const cof = joint(rk, 0, 0, 0); cof.scale.setScalar(CS); put(cof, Gm.coffin, M.cof);
    const lidJ = joint(cof, -0.17, 0, 0.15); put(lidJ, Gm.lid, M.cof);
    const ring = joint(cof, 0, 0.57, 0.03);
    // what lies in it, seen through the lid's gap: a cold light
    const inner = new THREE.Sprite(M.inner); inner.position.set(0, 0.05, 0.06); inner.scale.set(0.3, 0.75, 1); cof.add(inner);
    { const cc = H.chainOn(cof, M.iron, 90); let n = 0; for (const yy of [0.12, -0.26]) { const pts = [V(-0.19, yy, -0.11), V(0.19, yy + 0.02, -0.11), V(0.19, yy + 0.03, 0.17), V(-0.19, yy + 0.01, 0.17), V(-0.19, yy, -0.11)]; n = H.layChain(cc, pts, pts.length, n); } cc.count = n; cc.instanceMatrix.needsUpdate = true; }
    // the chain between his left hand and the coffin's ring, laid every frame when the coffin is off his back (body space)
    const chain = H.chainOn(rk, M.iron, 280); chain.visible = false;
    // the slam's shock ring running out over the floor: a node of the root, so a guest's copy is shown it where the host's runs
    const wave = joint(r, 0, 0, 0); wave.visible = false;
    const J2 = Object.assign(J, { wave, rk, sk, apr, eye, lanJ, lan, glass, flame, glow, sp, clod, cBack, cof, lidJ, ring, chain, bell });
    J2.hits = [
      { n: head, r: 0.17 * K, part: 'head', o: V(0, 0.19, 0.02) },
      { n: spine, r: 0.27 * K, part: 'body', o: V(0, T * 0.62, 0.02) },
      { n: spine, r: 0.24 * K, part: 'body', o: V(0, T * 0.2, 0.02) },
      { n: hips, r: 0.24 * K, part: 'body', o: V(0, -0.02, 0) },
      { n: L[0].hip, r: 0.12 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) }, { n: L[1].hip, r: 0.12 * K, part: 'body', o: V(0, -P.L1 * 0.5, 0) },
      { n: L[0].kn, r: 0.1 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) }, { n: L[1].kn, r: 0.1 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) },
      { n: arms[0].sh, r: 0.09 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) }, { n: arms[1].sh, r: 0.09 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) },
    ];
    return J2;
  }

  // ---------------- posing ----------------
  // the pose aimed at this frame (the stance, overridden by what it is doing) and the one shown, eased toward it
  //  hy, hz: the hips lowered / forward; pit, yaw, roll: the back bent forward / turned / leaned; hp, hyw: the head; lf, rf: each foot
  //  forward of its hip, lx, rx out; gx, gy, gz: the spade's grip (body space); sy, se, sr: the haft's way (turned, raised, rolled);
  //  lm: the left hand (0 hanging, 1 on the haft, 2 at lx2, ly2, lz2); cm: the coffin (0 on the back, 1 at cx, cy, cz turned crx,
  //  cry, crz in body space, 2 at b.cofW in the world); lid: how far open
  const POSE0 = { hy: -0.03, hz: 0, pit: 0.42, yaw: 0, roll: 0, hp: -0.32, hyw: 0, lf: 0.14, rf: -0.12, lx: 0.03, rx: -0.03,
    gx: -0.3, gy: 1.28, gz: 0.44, sy: 0.1, se: -1.36, sr: 0, lm: 0, lx2: 0.3, ly2: 0.7, lz2: 0.2, cm: 0, cx: 0, cy: 0.6, cz: 0.9, crx: 0, cry: 0, crz: 0, lid: 0.16 };
  const ANG = { sy: 1, cry: 1, yaw: 1 };
  const dirOf = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
  function anim(b, dt) {
    const H = HB(), J = b.J, s = b.ps, c = b.pc, rate = b.pr || 7;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * (k === 'lm' || k === 'cm' ? 99 : rate));
    }
    const { hips, spine, head, arms, L, rk } = J;
    const mv = Math.min(1, b.mv || 0), w = b.walk || 0, t = b.t;
    const breath = Math.sin(t * 1.4) * 0.012;
    const gf = H.gait(w, 0.82 * mv, 0.13);
    const bob = Math.cos(w * 2) * 0.03 * mv;
    const hy = P.hipY + c.hy + bob + breath * 0.5;
    hips.position.set(0, hy, c.hz);
    hips.rotation.set(0, Math.sin(w) * 0.1 * mv + c.yaw * 0.25, Math.sin(w) * 0.05 * mv);
    spine.rotation.set(c.pit + 0.05 * mv + breath, c.yaw * 0.75 - Math.sin(w) * 0.07 * mv, c.roll);
    head.rotation.set(c.hp + Math.sin(t * 0.6) * 0.03, c.hyw + Math.sin(t * 0.37) * 0.12 * (1 - mv) * (b.act ? 0 : 1), 0);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv) - c.hz, gf[1] * mv, gf[2] * mv, c.rx);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv) - c.hz, gf[4] * mv, gf[5] * mv, c.lx);
    // the skirts ride the thighs
    const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x, S = J.sk;
    S.FL.rotation.set(Math.min(0, lt) * 0.85, 0, 0.03); S.FR.rotation.set(Math.min(0, rt) * 0.85, 0, -0.03);
    S.BL.rotation.set(Math.max(0, lt) * 0.7 - 0.04, 0, 0.03); S.BR.rotation.set(Math.max(0, rt) * 0.7 - 0.04, 0, -0.03);
    J.apr.rotation.set(Math.min(lt, rt, 0) * 0.6 - 0.04 * mv, 0, 0);
    // the spade, and the right hand on its grip
    const d = dirOf(c.sy, c.se, _s);
    J.sp.position.set(c.gx, c.gy, c.gz);
    _q.setFromUnitVectors(DOWN, d); _q2.setFromAxisAngle(d, c.sr); J.sp.quaternion.copy(_q2.multiply(_q));
    const R = arms[0], Lf = arms[1];
    _v.set(c.gx, c.gy, c.gz); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, V(-0.8, -0.3, -0.4), _w, 0);
    // the left hand: hanging by the lantern, on the haft below the right, or where it is put
    if (c.lm > 1.5) { _v.set(c.lx2, c.ly2, c.lz2); H.toSpine(J, _v); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.4, -0.3), null, 0); }
    else if (c.lm > 0.5) { _v.set(c.gx, c.gy, c.gz).addScaledVector(d, 0.46); H.toSpine(J, _v); _w.copy(d); H.dirToSpine(J, _w); H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.8, -0.3, -0.2), _w, 0); }
    else { H.hangAt(J, Lf, 0.6, _v); _v.x += 0.05; _v.z += 0.12 + 0.05 * mv; _v.y += 0.1 + Math.sin(w) * 0.03 * mv; H.reach(Lf, P, _v.x, _v.y, _v.z, V(0.5, -0.3, -0.7), null, 0.3); }
    // the lantern swings on its hook
    const ls = b.lsw || (b.lsw = { a: 0, v: 0, b: 0, u: 0 });
    if (dt) {
      const fa = -Math.cos(w) * 0.5 * mv - (b.act ? 0.2 * Math.sin(t * 5) : 0), fb = Math.sin(w * 0.5) * 0.25 * mv;
      ls.v += (-ls.a * 30 - ls.v * 3 + fa * 18) * dt; ls.a += ls.v * dt; ls.u += (-ls.b * 30 - ls.u * 3 + fb * 18) * dt; ls.b += ls.u * dt;
    }
    J.lanJ.rotation.set(-hips.rotation.x + ls.a * 0.6, 0, ls.b * 0.5 - 0.05);
    // the coffin
    const cof = J.cof;
    if (c.cm < 0.5) {
      rk.updateMatrixWorld(true);
      _m.copy(rk.matrixWorld).invert().multiply(J.cBack.matrixWorld);
      _m.decompose(cof.position, cof.quaternion, _w);
    } else if (c.cm < 1.5) {
      cof.position.set(c.cx, c.cy, c.cz); _e.set(c.crx, c.cry, c.crz, 'YXZ'); cof.quaternion.setFromEuler(_e);
    } else if (b.cofW) {
      b.root.updateMatrixWorld(true);
      _v.copy(b.cofW); rk.worldToLocal(_v); cof.position.copy(_v);
      _e.set(b.cofR.x, b.cofR.y - b.yaw, b.cofR.z, 'YXZ'); cof.quaternion.setFromEuler(_e);
    }
    J.lidJ.rotation.set(0, -c.lid, 0);
    J.chain.visible = c.cm > 0.5;
  }

  // ================================================================ the graves he digs (set in the world)
  // Each is a node under the root: a carrier holding its place in the world (its position the world's, its scale how open it is:
  // nothing else reads it) and what is drawn, placed every frame from the carrier - so the host's rows say where each one lies and
  // both sides draw it standing still however the root moves.
  function makeSlot(b, kind) {
    const Gm = geo(), H = HB(), r = b.root, w = b.world;
    const car = H.joint(r, 0, 0, 0); car.visible = false; car.scale.setScalar(0.001);
    const vis = H.joint(r, 0, 0, 0); vis.visible = false;
    H.put(vis, Gm.pit, b.M.soil); H.put(vis, Gm.hole, b.M.hole);
    const hands = [];
    for (let i = 0; i < 3; i++) { const h = H.joint(vis, (i - 1) * 0.3, 0, (i - 1) * 0.55 + 0.1); h.rotation.set(0.1 * (i - 1), i * 2.1, 0.15 * (1 - i)); h.scale.setScalar(0.001); H.put(h, Gm.bone, b.M.bone, 0, 0.0, 0, 0, 0, 0, 1.2); hands.push(h); }
    let stone = null;
    if (kind === 'perm' && w.mats && G.GFX.propGeo) {
      const pg = G.GFX.propGeo('grave' + (b.slots.length % 3));
      if (pg) { stone = H.joint(vis, 0.05, 0, -1.55); stone.rotation.set(-0.12, 0.08, 0.1); for (const q of pg) { const m = new THREE.Mesh(q.g, w.mats[q.m] || b.M.soil); m.castShadow = true; stone.add(m); } }
    }
    const s = { kind, car, vis, hands, stone, sc: kind === 'intro' ? 1.7 : 1, open: 0, t: 0, x: 0, z: 0, ry: 0, zone: null, life: 0 };
    b.slots.push(s);
    return s;
  }
  // a slot opened at (x, z): now (k 1) or rising over a moment
  function openSlot(b, s, x, z, ry, life) {
    s.x = x; s.z = z; s.ry = ry; s.t = 0; s.open = 1; s.life = life || 0;
    s.car.position.set(x, ry, z); s.car.scale.setScalar(1);
    s.vis.visible = true;
    const c = V(x, 0, z);
    G.fx.dust(c.clone().setY(0.3), V(0, 1, 0), 0x5a4a38, 14); G.fx.debris(c.clone().setY(0.4), (G.world.mats && G.world.mats.rock) || b.M.soil, 8, 0.22, 7);
    G.fx.smoke(c.clone().setY(0.5), 6, 1.6, 0x3a3026, 0.5, 1.4);
    G.sfx.explosion(c, 0.45); G.sfx.bones && G.sfx.bones(c, 0.6);
  }
  function closeSlot(s) { s.open = 0; s.car.scale.setScalar(0.001); s.vis.visible = false; if (s.zone) { s.zone.t = s.zone.dur; s.zone = null; } }
  // (both sides) each grave drawn where its carrier says, the hands in it reaching
  function placeSlots(b) {
    if (!b.slots.length) return;
    const r = b.root; r.updateMatrixWorld(true);
    const ry = r.rotation.y, now = b.t;
    for (const s of b.slots) {
      if (!s.vis.visible) continue;
      const cx = s.car.position.x, cz = s.car.position.z;
      if (s.fx !== cx || s.fz !== cz) { s.fx = cx; s.fz = cz; const f = G.world && G.world.floorBelow ? G.world.floorBelow(cx, 2, cz) : 0; s.fy = f > -1 && f < 1.5 ? Math.max(0, f) : 0; }   // (on the floor it is dug into: a raised slab too)
      _v.set(cx, s.fy, cz); r.worldToLocal(_v);
      s.vis.position.copy(_v); s.vis.rotation.set(0, s.car.position.y - ry, 0);
      s.vis.scale.set(s.sc / r.scale.x, s.sc / r.scale.y, s.sc / r.scale.z);
    }
  }
  function tickSlots(b, dt) {
    for (const s of b.slots) {
      if (!s.open) continue;
      s.t += dt;
      s.hands.forEach((h, i) => { const k = seg(s.t, 0.1 + i * 0.12, 0.5 + i * 0.12) * (s.life ? 1 - seg(s.t, s.life - 0.8, s.life) : 1); const sw = Math.sin(b.t * 3 + i * 2) * 0.08; h.scale.setScalar(Math.max(0.001, k)); h.position.y = -0.3 + 0.32 * k; h.rotation.z = 0.15 * (1 - i) + sw; });
      if ((s.life && s.t > s.life) || !floorOK(s.x, s.z)) closeSlot(s);   // (a grave whose floor fell away goes with it)
    }
  }

  // ================================================================ the guardian
  let Digger = null;
  function define() {
    const BS = G.bosses;
    Digger = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.8, speed: SPEED[0], stride: 3.4, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = PH;
        this.bloodColor = 0x3a2016;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = () => (this.state === 'stunned' ? 1.4 : this.stuck ? 1.3 : 1);
        // the lantern: a crit spot with health of its own (what it takes is taken off the guardian as well, update)
        const lh = Math.round(this.maxHp * LANTERN);
        this.lantern = this.part({ name: 'カンテラ', shared: false, hp: lh, maxHp: lh, hitW: [{ n: this.J.glass, r: 0.13 * K, part: 'head', o: V(0, -0.14, 0) }], radius: 0.3, height: 0.5, blood: 0xffa040 });
        this.lantern.die = () => false;
        this.lanHp = lh;
        // the coffin on his back: a bigger mark, struck harder
        this.cofP = this.part({ name: '棺', hitW: [{ n: this.J.cof, r: 0.2 * K * CS, part: 'body', o: V(0, 0.22, 0.03) }, { n: this.J.cof, r: 0.2 * K * CS, part: 'body', o: V(0, -0.22, 0.07) }], blood: 0x2a1a10 });
        this.cofP.dmgMul = () => 1.3 * (this.state === 'stunned' ? 1.4 : this.stuck ? 1.3 : 1);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        // (alone: it comes up where it is seen from the hall's way in - not behind a pillar of it)
        if (world.isBoss && !(G.bosses._mbN > 1) && world.raycast) {
          const c = world.arenaCenter, e = V(c.x, 1.7, (world.ledgeZ || world.arenaD || world.D) - 8);
          for (const [dx, dz] of [[0, 0], [4, 2], [-4, 2], [6, -2], [-6, -2], [0, 5], [8, 3], [-8, 3]]) {
            const x = c.x + dx, z = c.z + dz, t = V(x, 3.2, z), dv = t.clone().sub(e), L = dv.length(); dv.normalize();
            if (!world.raycast(e, dv, L - 2) && floorOK(x, z)) { this.pos.set(x, 0, z); break; }
          }
        }
        this.yaw = 0; this.yOff = 0; this.waveC = V(); this.waveR = 0; this.minions = []; this.slots = []; this.seen = {}; this.speedK = 1; this.vk = 0;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0; this.lanOut = 0;
        // the graves: one he climbs out of, six dug open as the fight goes on (their places drawn now, from the guardian's own seed
        // in co-op), five for those he caves in under you
        if (world.isBoss) {
          this.introS = makeSlot(this, 'intro');
          this.perm = []; for (let i = 0; i < 6; i++) this.perm.push(makeSlot(this, 'perm'));
          this.temp = []; for (let i = 0; i < 5; i++) this.temp.push(makeSlot(this, 'temp'));
          this.permAt = this.pickGraves(world);
        }
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      anim0() { this.mv = 0; anim(this, 0); this.updateHits(); }
      pickGraves(w) {
        const out = [], c = w.arenaCenter, pil = w.bossPillars || [];
        for (let t = 0; t < 300 && out.length < 6; t++) {
          const a = Math.random() * PI * 2, d = 11 + Math.random() * 14, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
          if (x < 6 || x > w.W - 6 || z < 6 || z > (w.arenaD || w.D) - 12) continue;
          if (!floorOK(x, z) || !floorOK(x, z - 1.4) || !floorOK(x, z + 1.4) || Math.hypot(this.pos.x - x, this.pos.z - z) < 6) continue;
          if (pil.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5) || out.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue;
          if (w.boxFree && !w.boxFree(x - 1.2, 0.2, z - 1.8, x + 1.2, 1.4, z + 1.8)) continue;
          out.push({ x, z, ry: Math.random() * PI });
        }
        return out;
      }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.coat.color.setHex(v.coat); M.apron.color.setHex(v.apron); M.wrap.color.setHex(v.wrap); M.hat.color.setHex(v.hat); M.iron.color.setHex(v.iron); M.wood.color.setHex(v.wood); M.cof.color.setHex(v.wood); M.glove.color.setHex(v.apron);
        this.lookPh = -1;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.hintT > 0 && this.hintS) return this.hintS;
        if (this.state === 'stunned') return '💫 カンテラが割れた — 総攻撃！';
        if (this.stuck) return '鋤が抜けない — 今だ';
        return this.lanOut > 0 ? '背中の棺が弱点' : 'カンテラと背中の棺が弱点';
      }
      // a hint the first time each move is seen
      hint(id, text) { this.hintS = text; this.hintT = 1.8; if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }   // (under the bar every time: a guest's bar shows the host's words)
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      tipW(out) { return this.J.sp.localToWorld((out || V()).set(0, -SPL + 0.1, 0)); }
      handW(out) { return this.J.arms[1].hand.localToWorld((out || V()).set(0, -P.gripY, 0)); }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col) { C().explode(c.clone().setY(c.y + 0.4), r, dmg * this.dmgScale, { enemy: true, top: c.y + r * 0.9, attacker: this.main, color: col || 0x8a6a48, knock: 6, shake: 0.5 }); }
      end(cd) { this.act = null; this.stuck = false; this.cd = cd ?? [1.7, 1.4, 1.15][this.phase - 1] / this.speedK; }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 7; this.mv = 0;
        tickSlots(this, dt); this.tickLands(dt);
        this.minions = this.minions.filter((e) => e.alive);
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt; if (this.hintT > 0) this.hintT -= dt;
        // what the lantern took is taken off the guardian too; broken, he goes down
        const lan = this.lantern;
        if (this.lanMx !== lan.maxHp) { this.lanMx = lan.maxHp; this.lanHp = lan.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (lan.hp < this.lanHp) { const dd = this.lanHp - Math.max(0, lan.hp); this.lanHp = Math.max(0, lan.hp); if (this.state !== 'intro') this.hp = this.toGate(Math.max(1, this.hp - dd)); }
        if (lan.hp <= 0 && !(this.lanOut > 0) && this.state !== 'intro') this.breakLantern();
        if (this.lanOut > 0) { this.lanOut -= dt; if (this.lanOut <= 0) this.relight(); }
        this.main.invuln = this.state === 'intro'; lan.invuln = this.state === 'intro' || this.lanOut > 0; lan.untargetable = this.lanOut > 0;
        this.cofP.untargetable = this.pc.cm > 0.5;
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stunned') this.updStun(dt);
        else if (!this.act) {
          if (this.phase < 3 && this.hp / this.maxHp <= PH[this.phase - 1]) this.beginShift(this.phase + 1);
          else {
            const dh = this.playerDistH();
            this.face(Pp.pos, dt, 2.2);
            if (dh > 4.5) { const l = dh || 1; this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk = (this.walk || 0) + dt * 3.6 * this.speedK; this.scrape(dt); }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv) this.walkPose(); else if (!this.act && this.state === 'fight') this.idlePose();
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        if (this.state === 'intro' && this.introS) this.introS.vis.visible = this.introS.open > 0;
        { const on = !(this.lanOut > 0); this.J.flame.visible = on; this.J.glow.visible = on; }   // (nodes: a guest's copy is shown them)
        if (!(this.act && this.act.ring && this.act.ring.sr)) this.waveR = 0;
        { const wv = this.J.wave; wv.visible = this.waveR > 0; if (wv.visible) { this.root.updateMatrixWorld(true); wv.position.copy(this.waveC).setY(0.12); this.root.worldToLocal(wv.position); wv.rotation.set(0, 0, 0); wv.scale.setScalar(this.waveR); } }
        this.updateHits();
        this.bar();
      }
      idlePose() { }
      walkPose() { Object.assign(this.ps, { gx: -0.38, gy: 0.9, gz: -0.04, sy: PI - 0.35, se: -0.74, sr: 0, pit: 0.5, hp: -0.42 }); }
      scrape(dt) { if (Math.random() < dt * 9) { const tp = this.tipW(); if (tp.y < 0.4) { G.fx.dust(tp.setY(0.1), V(0, 1, 0), 0x5a4a38, 1); if (Math.random() < 0.15) G.fx.sparks(tp, null, 2, 0xffc080, 3); } } }
      choose(dh) {
        const rank = G.bosses.diffRank ? G.bosses.diffRank() : 1, free = !G.bosses.bigFree || G.bosses.bigFree(this);
        const list = G.bosses.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (a.diff || 0) <= rank && !(a.minions && this.minions.length >= 3) && (free || !G.bosses.isBig || !G.bosses.isBig(this, a))), dh);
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
          if (!f || f.call(this, a, dt)) { this.end(); }
        } finally { G.fx.teleK = 1; }
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 薙ぎ払い: the spade cocked back to the right, swept round in front at chest height (crouch under it or step back); in the
      // last phase it comes back the other way
      a_sweep(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, this.phase >= 3 ? 0.8 : 0.95), SW = 0.42, rev = !!a.rev, th0 = rev ? 1.75 : -2.3, th1 = rev ? -2.3 : 1.75, fy = this.swingY(a, W); // (fy: the floor they stand on: the blade goes round as high over it; bosses.js)
        // (its warning: the very sector the blade goes through, about him, turning with him; full as the blade is half way round)
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone().setY(0), 5.1, W + SW / 2 - a.t, 0xff5030, [this.yaw, 2.05]); G.sfx.attackWind(this.pos, true); this.hint('sweep', '⚠ 薙ぎ払い — しゃがむか下がれ'); } else if (a.t < W) { G.fx.teleMove(a.tele, this.pos.clone().setY(0)); a.tele.m.rotation.y = this.yaw; }
        if (a.t < W) {
          this.face(Pl().pos, dt, 3);
          const k = seg(a.t, 0, W * 0.7);
          Object.assign(s, { pit: lerp(0.42, 0.55, k), yaw: (rev ? 0.8 : -0.8) * k, hy: -0.1 * k, hp: -0.4, gx: rev ? 0.38 : -0.5, gy: 1.08 + fy / K, gz: -0.12, sy: th0, se: 0.02, sr: rev ? -0.5 : 0.5, lm: 1, lf: 0.22, rf: -0.2, lx: 0.06, rx: -0.06 });
          this.pr = 5;
          return false;
        }
        const k = sm(c01((a.t - W) / SW)), th = lerp(th0, th1, k);
        Object.assign(s, { pit: 0.6, yaw: lerp(rev ? 0.8 : -0.8, rev ? -0.9 : 0.9, k), hy: -0.14, hp: -0.4, gx: Math.sin(th) * 0.46, gy: 1.02 + fy / K, gz: Math.cos(th) * 0.46 + 0.05, sy: th, se: -0.1, sr: rev ? -0.3 : 0.3, lm: 1, lf: 0.24, rf: -0.22, lx: 0.07, rx: -0.07 });
        this.pr = 34;
        const g = this.J.sp.getWorldPosition(V()), tp = this.tipW(); this.each(a, 0, { hitP: false, _sw: null }, () => { if (!a.hitP && a.t < W + SW + 0.06 && this.swung(a, g, tp, 1.1) && !Pl().crouching && this.swept(a, 2.2)) { a.hitP = true; const P = Pl(), f = this.fwd(), sx = rev ? 1 : -1; this.hit(DM.sweep, 'melee', this.pos.clone()); P.vel.x += -f.z * 11 * sx; P.vel.z += f.x * 11 * sx; P.vel.y = Math.max(P.vel.y, 4); } });
        if (!a.done && k > 0.5) {
          a.done = true;
          const f = this.fwd();
          G.sfx.whoosh(0.8, 0.5); G.sfx.swing && G.sfx.swing(true);
          G.vfx.slash(this.pos.clone().setY(fy + 1.7), f, 5.1, 2.6, 0xb8a488, { tilt: rev ? -0.12 : 0.12, dur: 0.16, r0: 2.4, cw: rev });
          for (let i = 0; i < 5; i++) { const an = this.yaw + lerp(-1.2, 1.2, i / 4); G.fx.dust(V(this.pos.x + Math.sin(an) * 4, 0.3, this.pos.z + Math.cos(an) * 4), V(0, 1, 0), 0x6a5a48, 2); }
        }
        if (a.t > W + SW && this.phase >= 3 && !rev && !a.rev) { this.act = Object.assign({}, a, { t: W - 0.55, wind: W, rev: true, done: false, hitP: false, _sw: null, tele: null, fy: undefined }); return false; }
        return a.t > W + SW + 0.7;
      }
      // 叩きつけ: up overhead and down in front - the blow where it lands (sidestep), a ring of shock out across the floor (jump it);
      // the blade then stuck in the ground while he hauls it out
      a_slam(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0, this.phase >= 3 ? 0.9 : 1.05), DN = 0.2, ST = STUCK[this.phase - 1];
        if (!a.c) { a.c = V(); a.tele = G.fx.telegraph(a.c.copy(this.pos).addScaledVector(this.fwd(), 3.8), 2.9, W + DN, 0xff4020); G.sfx.attackWind(this.pos, true); this.hint('slam', '⚠ 叩きつけ — 衝撃はジャンプ'); }
        if (a.t < W) {
          if (a.t < W * 0.6) { this.face(Pl().pos, dt, 2.4); a.c.copy(this.pos).addScaledVector(this.fwd(), 3.8).setY(0); G.fx.teleMove(a.tele, a.c); }
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.42, -0.12, k), hy: lerp(-0.03, 0.02, k), hp: lerp(-0.3, 0.05, k), gx: -0.1, gy: lerp(1.3, 2.05, k), gz: lerp(0.4, -0.08, k), sy: 0, se: lerp(-1.3, 1.95, k), sr: 0, lm: 1, lf: 0.2, rf: -0.15 });
          this.pr = 6; return false;
        }
        const k = c01((a.t - W) / DN);
        if (a.t < W + DN + ST) {
          Object.assign(s, { pit: 0.95, hy: -0.28, hz: 0.05, hp: -0.7, gx: -0.1, gy: 0.98, gz: 0.82, sy: 0, se: -0.92, sr: 0, lm: 1, lf: 0.3, rf: -0.25 });
          this.pr = k < 1 ? 40 : 10;
          if (k >= 1 && !a.done) {
            a.done = true; const P = Pl(), c = a.c.clone(); c.y = this.landY(c);
            G.fx.explosion(c.clone().setY(c.y + 0.3), 1.8, 0x7a5a3a, { decal: false, noRing: true }); G.fx.debris(c.clone().setY(c.y + 0.4), (G.world.mats && G.world.mats.rock) || this.M.soil, 12, 0.28, 9); G.fx.dust(c.clone().setY(c.y + 0.2), V(0, 1, 0), 0x5a4a38, 16);
            G.vfx.spikes(G.vfx.ringPts(c.clone(), 1.6, 7), { kind: 'rock', r: 0.5, h: 0.6, n: 1, dur: 0.6 }); G.fx.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'scorch', 3.4, true, 0x2a2018);
            G.sfx.explosion(c, 1.2); P.addShake(0.6);
            this.area(() => { if (hd(P.pos, c) < 2.9 && this.over() < 2.2) { this.hit(DM.slam, 'aoe', c); const kd = P.pos.clone().sub(c).setY(0).normalize(); P.vel.addScaledVector(kd, 10); P.vel.y = Math.max(P.vel.y, 5); } });
            a.ring = { r: 1.2, hit: false, sr: true }; this.waveC.copy(a.c); this.waveR = 1.2;
            this.stuck = true;
          }
          if (k >= 1) { const tug = Math.sin(a.t * 10) * 0.035 * seg(a.t, W + DN + 0.3, W + DN + 0.5); s.gy += tug; s.pit += tug * 2; s.hz -= Math.abs(tug); if (Math.random() < dt * 6) G.fx.dust(a.c.clone().setY(0.15), V(0, 1, 0), 0x5a4a38, 2); }
        } else {
          if (this.stuck) { this.stuck = false; G.fx.debris(a.c.clone().setY(0.3), (G.world.mats && G.world.mats.rock) || this.M.soil, 6, 0.2, 6); G.sfx.breakObj && G.sfx.breakObj(a.c, 'stone'); }
          Object.assign(s, { pit: 0.5, gx: -0.25, gy: 1.3, gz: 0.4, se: -1.2, lm: 0 }); this.pr = 8;
        }
        if (a.ring && a.ring.sr) {
          const w = a.ring; w.r += 13 * dt * this.atkRate(); this.waveR = w.r;
          const P = Pl(); this.runs(w, a.c, w.r, 13 * this.atkRate(), 16, 0xc89058);
          this.area(() => { if (!w.hit && Math.abs(hd(P.pos, a.c) - w.r) < 0.8 && this.over() < 0.6) { w.hit = true; this.hit(DM.ring, 'aoe', a.c); P.vel.y = Math.max(P.vel.y, 4); } }, w, 0, { hit: false }, 0.6);
          if (Math.random() < 0.6) { const an = Math.random() * PI * 2; G.fx.dust(V(a.c.x + Math.cos(an) * w.r, 0.2, a.c.z + Math.sin(an) * w.r), V(0, 1, 0), 0x6a5a48, 1); }
          if (w.r >= 16) { w.sr = null; this.waveR = 0; }
        }
        return a.t > W + DN + ST + 0.5 && !(a.ring && a.ring.sr);
      }
      // 土くれ投げ: the blade driven into the ground and heaved up, earth and stones thrown in an arc onto where you are going
      // (step aside of the marks)
      a_fling(a, dt) {
        const s = this.ps, W = a.wind || 0.85;
        if (a.t < W) {
          this.face(Pl().pos, dt, 3);
          const k1 = seg(a.t, 0, W * 0.55), k2 = seg(a.t, W * 0.55, W);
          Object.assign(s, { pit: lerp(0.5, 0.85, k1) - 0.2 * k2, hy: -0.16 * k1, hp: -0.5, gx: -0.22, gy: lerp(1.1, 0.92, k1) + 0.2 * k2, gz: 0.42, sy: -0.12, se: lerp(-0.8, -1.08, k1) + 0.45 * k2, sr: 0, lm: 1, lf: 0.24, rf: -0.2 });
          this.J.clod.visible = a.t > W * 0.6; this.pr = 8;
          if (!a.dug && a.t > W * 0.5) { a.dug = true; const tp = this.tipW(); G.fx.dust(tp.setY(0.2), V(0, 1, 0), 0x5a4a38, 6); G.sfx.breakObj && G.sfx.breakObj(tp, 'stone'); this.hint('fling', '⚠ 土くれ — 印から離れろ'); }
          return false;
        }
        const k = seg(a.t, W, W + 0.18);
        Object.assign(s, { pit: lerp(0.65, 0.1, k), hy: -0.08, hp: -0.2, gx: lerp(-0.22, -0.02, k), gy: lerp(1.12, 1.65, k), gz: lerp(0.42, 0.55, k), sy: -0.05, se: lerp(-0.63, 0.55, k), sr: 0, lm: 1, lf: 0.28, rf: -0.16 });
        this.pr = 28;
        if (!a.thrown && k > 0.6) {
          a.thrown = true; this.J.clod.visible = false;
          const P = Pl(), from = this.tipW(), aim = P.pos.clone().addScaledVector(P.vel, 0.55).setY(0), dir = aim.clone().sub(this.pos).setY(0), L = dir.length() || 1; dir.divideScalar(L);
          const side = V(-dir.z, 0, dir.x), n = this.phase >= 2 ? 6 : 5, w = this.world;
          a.land = [];
          for (let i = 0; i < n; i++) {
            const off = (i - (n - 1) / 2) * 2.2 + U.rand(-0.4, 0.4), dep = U.rand(-1.6, 1.6);
            const t = aim.clone().addScaledVector(side, off).addScaledVector(dir, dep); t.x = U.clamp(t.x, 3, w.W - 3); t.z = U.clamp(t.z, 3, (w.arenaD || w.D) - 3); t.y = this.landY(t);
            const T = U.clamp(hd(from, t) / 21, 0.92, 1.3), g = 18;
            const vel = V((t.x - from.x) / T, (t.y - from.y + 0.5 * g * T * T) / T, (t.z - from.z) / T);
            C().spawnProjectile({ kind: 'boulder', pos: from.clone(), vel, grav: g, owner: 'enemy', dmg: DM.clod * 0.5 * this.dmgScale, radius: 0.4, life: T + 0.05, attacker: this.main });
            a.land.push({ c: t, t: T, done: false }); G.bosses.loose(this.mark(t, 1.8, T * this.atkRate(), 0xff5030));
          }
          this.lands = a.land; G.sfx.whoosh(0.6, 0.7); G.fx.dust(from, V(0, 1, 0), 0x5a4a38, 8);
        }
        return a.land && a.land.every((l) => l.done) && a.t > W + 0.6;
      }
      // (once thrown it comes down on its marks, whatever becomes of him: his lantern shot out while it is in the air)
      tickLands(dt) {
        if (!this.lands) return;
        for (const l of this.lands) if (!l.done && (l.t -= dt) <= 0) { l.done = true; this.blast(l.c, 1.8, DM.clod, 0x7a5a3a); G.fx.dust(l.c.clone().setY(l.c.y + 0.2), V(0, 1, 0), 0x5a4a38, 6); }
        if (this.lands.every((l) => l.done)) this.lands = null;
      }
      putAway() { this.lands = null; }
      // the coffin off his back on its chain (start) and onto it again (back): shared by the coffin's moves
      unhook(a, t, s) { const k = seg(t, 0, 0.5); Object.assign(s, { lm: 2, lx2: lerp(0.25, 0.32, k), ly2: lerp(P.hipY + P.T + 0.25, P.hipY + 0.6, k), lz2: lerp(-0.15, 0.3, k), pit: 0.3, roll: 0.1 }); if (t > 0.3) { s.cm = 1; Object.assign(s, { cx: 0.42, cy: 0.62, cz: 0.32, crx: 0.1, cry: 0.3, crz: 0 }); } }
      // 棺振り回し: the coffin swung round and round on its chain at knee height, the whole floor about him swept (jump the
      // chain or stand off)
      a_whirl(a, dt) {
        const s = this.ps, UN = 0.55, SP = 0.7, n = this.phase >= 3 ? 2.5 : 1.5, DUR = n * 0.82, R = 4.0, Rw = R * K + 0.5, fy = this.swingY(a, UN + SP); // (fy: the floor it goes over, theirs)
        if (a.t < UN) { this.face(Pl().pos, dt, 2.5); this.unhook(a, a.t, s); this.pr = 9; return false; }
        if (!a.tele) { a.tele = G.fx.telegraph(this.pos.clone(), Rw, SP, 0xff5030); this.hint('whirl', '⚠ 棺の鎖 — 跳ぶか離れろ'); G.sfx.chain && G.sfx.chain(0.5, 0.7); a.yaw0 = this.yaw; a.pa = null; a.hits = 0; }
        const t = a.t - UN, k = seg(t, 0, SP), spin = t < SP ? 0 : (t - SP) / DUR, rr = lerp(0.9, R, k);
        const ang = t < SP ? 0.4 * k : 0.4 + sm(Math.min(1, spin)) * n * PI * 2;
        if (t < SP + DUR) this.yaw = a.yaw0 + ang;
        const α = 1.25;
        Object.assign(s, { cm: 1, cx: Math.sin(α) * rr, cy: lerp(0.62, 0.36 + fy / K, k), cz: Math.cos(α) * rr, crx: PI / 2, cry: α, crz: 0, pit: lerp(0.3, -0.05, k), roll: -0.25 * k, yaw: 0.4 * k, hy: -0.12 * k, lm: 2, lx2: Math.sin(α) * 0.72, ly2: P.hipY + 0.48, lz2: Math.cos(α) * 0.72, gx: -0.36, gy: 0.95, gz: 0.05, sy: -0.3, se: -1.25, lf: 0.18, rf: -0.22, lx: 0.1, rx: -0.1 });
        this.pr = 14;
        if (t >= SP && t < SP + DUR) {
          // a pass of the coffin over where you stand (anywhere inside its round): unless you are in the air
          this.each(a, 0, { pa: null, hits: 0, hitT: undefined }, () => { const P = Pl(), dh = this.playerDistH(), pa = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), ca = this.yaw + α;
          if (a.pa !== null && dh < Rw) { const was = U.wrapAngle(a.pa - pa), now = U.wrapAngle(ca - pa); if (Math.sign(was) !== Math.sign(now) && Math.abs(now) < 1.2 && this.swept(a, 0.7) && a.hits < (this.phase >= 3 ? 2 : 1) && !(a.hitT > a.t - 0.5)) { a.hits++; a.hitT = a.t; this.hit(DM.whirl, 'melee', this.pos.clone()); const kd = P.pos.clone().sub(this.pos).setY(0).normalize(); P.vel.addScaledVector(kd, 12); P.vel.y = Math.max(P.vel.y, 5); } }
          a.pa = ca; });
          a.sq = (a.sq || 0) - dt; if (a.sq <= 0) { a.sq = 0.2; G.sfx.whoosh(0.4, 0.6); G.sfx.chain && G.sfx.chain(0.2, 0.4); }
          if (Math.random() < dt * 20) { const cp = this.J.cof.getWorldPosition(V()); G.fx.dust(cp.setY(fy + 0.15), V(0, 1, 0), 0x6a5a48, 1); }
        }
        if (t > SP + DUR) { const k2 = seg(t, SP + DUR, SP + DUR + 0.6); s.cx = lerp(Math.sin(α) * R, 0.42, k2); s.cz = lerp(Math.cos(α) * R, 0.32, k2); s.cy = lerp(0.36 + fy / K, 0.62, k2); s.crx = lerp(PI / 2, 0.1, k2); if (k2 >= 1) { s.cm = 0; s.lm = 0; } this.pr = 8; }
        return t > SP + DUR + 0.75;
      }
      // 棺投げ: the coffin swung once round and hurled down a lane at you, then dragged back up it on its chain (leave the lane,
      // and keep out of it as it comes back)
      a_throw(a, dt) {
        const s = this.ps, UN = 0.5, W = 1.35, FL = 0.45, LIE = 0.55, DW = 0.85, DR = 0.6;
        if (a.t < UN) { this.face(Pl().pos, dt, 2.5); this.unhook(a, a.t, s); this.pr = 9; return false; }
        if (!a.dir) {
          const P = Pl(); a.dir = P.pos.clone().sub(this.pos).setY(0); const L = U.clamp(a.dir.length() + 4, 10, 24); a.dir.normalize();
          a.from = this.pos.clone().setY(0); a.to = a.from.clone().addScaledVector(a.dir, L);
          const w = this.world; a.to.x = U.clamp(a.to.x, 3, w.W - 3); a.to.z = U.clamp(a.to.z, 3, (w.arenaD || w.D) - 3);
          const sy = this.floorOf(5); // (one up on something: it comes down there with them, not past them on the floor beyond)
          if (sy > 0.2 && !this.landY(a.to)) a.to.set(P.pos.x, 0, P.pos.z);
          const h = G.world.raycast ? G.world.raycast(V(a.from.x, sy + 1, a.from.z), a.dir, hd(a.to, a.from), { bars: true }) : null; if (h && h.t < L) a.to.copy(a.from).addScaledVector(a.dir, Math.max(4, h.t - 1.2));
          for (let k = 0; k < 12 && !floorOK(a.to.x, a.to.z) && hd(a.to, a.from) > 4; k++) a.to.addScaledVector(a.dir, -1.5);   // (it lands on floor)
          G.fx.teleLine(a.from, a.to, 3.4, W - UN, 0xff4020); a.to.y = this.landY(a.to); this.mark(a.to, 3, W - UN + FL, 0xff4020);   // (the lane it flies down, and the blast where it lands)
          this.hint('throw', '⚠ 棺投げ — 線から出ろ'); G.sfx.chain && G.sfx.chain(0.6, 0.7);
          a.yaw = Math.atan2(a.dir.x, a.dir.z);
        }
        this.yaw += U.wrapAngle(a.yaw - this.yaw) * Math.min(1, dt * 5);
        if (a.t < W) {
          const k = seg(a.t, UN, W), sw = k * PI * 2 + 1.25;
          Object.assign(s, { cm: 1, cx: Math.sin(sw) * 1.5, cy: 0.9 + 0.3 * k, cz: Math.cos(sw) * 1.5, crx: PI / 2, cry: sw, pit: 0.2, yaw: -0.5 * k, roll: -0.15, lm: 2, lx2: Math.sin(sw) * 0.65, ly2: P.hipY + 0.65, lz2: Math.cos(sw) * 0.65, lf: 0.25, rf: -0.25 });
          this.pr = 16; return false;
        }
        const t = a.t - W, c = this.J.cof;
        if (t < FL + LIE + DW + DR) { s.cm = 2; Object.assign(s, { pit: 0.35, yaw: 0.35, lm: 2, lx2: 0.2, ly2: P.hipY + 0.55, lz2: 0.65, lf: 0.3, rf: -0.3 }); this.pr = 12; }
        this.cofR = this.cofR || V();
        if (t < FL) {
          const k = t / FL; this.cofW = (this.cofW || V()).copy(a.from).lerp(a.to, k); this.cofW.y += 0.5 + Math.sin(k * PI) * 2.2; this.cofR.set(PI / 2 + k * 3, a.yaw, 0);
          const P = Pl(); this.each(a, 0, { hit1: false }, () => { if (!a.hit1 && hd(P.pos, this.cofW) < 1.7 && P.pos.y < this.cofW.y + 0.6 && P.pos.y > this.cofW.y - 2.8) { a.hit1 = true; this.hit(DM.throw, 'melee', this.cofW.clone()); P.vel.addScaledVector(a.dir, 12); P.vel.y = 5; } });
        } else if (t < FL + LIE) {
          if (!a.landed) { a.landed = true; this.cofW.copy(a.to).setY(a.to.y + 0.36); this.cofR.set(PI / 2, a.yaw, 0.15); this.blast(a.to, 3, DM.throw, 0x7a5a3a); G.fx.debris(a.to.clone().setY(a.to.y + 0.3), (G.world.mats && G.world.mats.rock) || this.M.soil, 10, 0.25, 8); G.sfx.breakObj && G.sfx.breakObj(a.to, 'wood'); Pl().addShake(0.5); }
        } else if (t < FL + LIE + DW) {
          if (!a.tl2) { a.tl2 = true; G.fx.teleLine(a.to.clone().setY(0), a.from, 2.6, DW, 0xff4020); G.sfx.chain && G.sfx.chain(0.7, 0.8); }
          this.cofW.copy(a.to).addScaledVector(a.dir, -Math.sin((t - FL - LIE) * 30) * 0.08).setY(a.to.y + 0.36);
        } else if (t < FL + LIE + DW + DR) {
          const k = sm((t - FL - LIE - DW) / DR), hand = this.handW();
          this.cofW.copy(a.to).lerp(hand.setY(0.36), k); const by = Math.max(0, this.world.floorBelow(this.cofW.x, a.to.y + 0.4, this.cofW.z)); this.cofW.y = by + 0.36 + Math.abs(Math.sin(k * 9)) * 0.25; this.cofR.set(PI / 2, a.yaw, 0.15 * (1 - k));
          s.pit = 0.6 - 0.4 * k; s.lz2 = 0.65 - 0.5 * k; s.hz = -0.06;
          const P = Pl(); this.each(a, 0, { hit2: false }, () => { if (!a.hit2 && hd(P.pos, this.cofW) < 1.5 && P.pos.y < by + 1.3 && P.pos.y > by - 0.9) { a.hit2 = true; this.hit(DM.drag, 'melee', this.cofW.clone()); P.vel.addScaledVector(a.dir, -9); P.vel.y = 4; } });
          if (Math.random() < dt * 25) G.fx.dust(this.cofW.clone().setY(by + 0.1), V(0, 1, 0), 0x6a5a48, 2);
        } else {
          const k = seg(t, FL + LIE + DW + DR, FL + LIE + DW + DR + 0.5);
          if (!a.held) { a.held = true; Object.assign(this.pc, { cx: 0.32, cy: 0.62, cz: 0.6, crx: PI / 2, cry: 0.3, crz: 0 }); }
          Object.assign(s, { cm: k >= 1 ? 0 : 1, cx: 0.42, cy: 0.62, cz: 0.32, crx: 0.1, cry: 0.3, crz: 0, lm: k >= 1 ? 0 : 2, lx2: 0.3, ly2: P.hipY + 0.75, lz2: 0.0 });
          this.pr = 8;
        }
        void c;
        return t > FL + LIE + DW + DR + 0.6;
      }
      // 墓穴: the spade driven upright into the ground, and graves marked out about you cave in a moment later; those caught are held
      // by the hands in them (leave the marks)
      a_pits(a, dt) {
        const s = this.ps, W = 0.8, TL = 1.25;
        const k = seg(a.t, 0, W * 0.7);
        Object.assign(s, { pit: lerp(0.42, 0.75, k), hy: -0.12 * k, hp: -0.25, gx: -0.08, gy: lerp(1.6, 1.28, seg(a.t, W * 0.6, W)), gz: 0.62, sy: 0, se: -1.5, sr: 0, lm: 1, lf: 0.25, rf: -0.2 });
        if (a.t < W) { this.face(Pl().pos, dt, 2.5); this.pr = 7; return false; }
        if (!a.marks) {
          const P = Pl(), w = this.world, n = this.phase >= 3 ? 5 : 3; a.marks = [];
          G.fx.dust(this.tipW().setY(0.2), V(0, 1, 0), 0x5a4a38, 10); G.sfx.explosion(this.pos, 0.5); P.addShake(0.3);
          this.hint('pits', '⚠ 墓穴 — 印から離れろ');
          for (let i = 0, tr = 0; i < n && tr < 60; tr++) {
            const c = i === 0 ? P.pos.clone().addScaledVector(P.vel, 0.3) : P.pos.clone().add(V(Math.cos(i * 2.4 + tr) * U.rand(3.2, 6.5), 0, Math.sin(i * 2.4 + tr) * U.rand(3.2, 6.5)));
            c.y = 0; c.x = U.clamp(c.x, 3, w.W - 3); c.z = U.clamp(c.z, 3, (w.arenaD || w.D) - 3);
            if (a.marks.some((m) => hd(m.c, c) < 2.6) || !floorOK(c.x, c.z)) continue;
            const ry = Math.random() * PI, dv = V(Math.sin(ry), 0, Math.cos(ry));
            G.fx.teleLine(c.clone().addScaledVector(dv, -1.35), c.clone().addScaledVector(dv, 1.35), 1.6, TL, 0xff4020);
            a.marks.push({ c, ry, dv }); i++;
          }
        }
        if (!a.fell && a.t >= W + TL) {
          a.fell = true; const P = Pl();
          for (const m of a.marks) {
            const sl = this.temp.find((q) => !q.open) || this.temp[0];
            if (sl.open) closeSlot(sl);
            openSlot(this, sl, m.c.x, m.c.z, m.ry, 4.6);
            sl.zone = C().zone(m.c.clone(), 1.05, 4.2, 'grasp', DM.grasp * this.dmgScale, { enemy: true, flat: true });
            this.area(() => { const lx = (P.pos.x - m.c.x), lz = (P.pos.z - m.c.z), u = lx * m.dv.z - lz * m.dv.x, v = lx * m.dv.x + lz * m.dv.z;
            if (Math.abs(u) < 0.9 && Math.abs(v) < 1.45 && this.over() < 1.5 && !a.hitP) { a.hitP = true; this.hit(DM.pit, 'aoe', m.c); P.st.slow = Math.max(P.st.slow || 0, 1.6); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false });
          }
          P.addShake(0.4);
        }
        if (a.fell) { Object.assign(s, { pit: 0.5, gy: 1.32, se: -1.45 }); this.pr = 6; }
        return a.t > W + TL + 0.8;
      }
      // 呼び起こし: the spade driven in, the bell rung, and the dead crawl out of the open graves
      a_summon(a, dt) {
        const s = this.ps, W = 1.1;
        const k = seg(a.t, 0, 0.5);
        Object.assign(s, { pit: 0.55, hp: -0.1 - 0.2 * k, gx: -0.08, gy: lerp(1.55, 1.3, seg(a.t, 0.35, 0.5)), gz: 0.62, sy: 0, se: -1.5, lm: 2, lx2: 0.18, ly2: P.hipY + P.T + 0.45 + Math.sin(a.t * 18) * 0.04 * seg(a.t, 0.5, 0.6), lz2: 0.35, lf: 0.2, rf: -0.2 });
        this.J.bell.rotation.z = Math.sin(a.t * 22) * 0.5 * seg(a.t, 0.5, 0.7) * (1 - seg(a.t, W, W + 0.4));
        if (a.t < W) { this.face(Pl().pos, dt, 2); if (!a.rung && a.t > 0.55) { a.rung = true; G.sfx.bell && G.sfx.bell(); } this.pr = 8; return false; }
        if (!a.done) {
          a.done = true;
          const open = (this.perm || []).filter((q) => q.open), room = Math.max(0, 3 - this.minions.length);
          for (let i = 0; i < Math.min(3, room); i++) {
            let p;
            if (open.length) { const q = open[(i + Math.floor(this.t)) % open.length]; p = V(q.x + U.rand(-0.4, 0.4), 0, q.z + U.rand(-0.4, 0.4)); }
            else { const an = Math.random() * PI * 2; p = this.pos.clone().add(V(Math.cos(an) * U.rand(5, 8), 0, Math.sin(an) * U.rand(5, 8))); }
            const def = G.ENEMY_BY_ID.skeleton_normal; if (!def) break;
            const e = G.enemies.spawn(def, Math.max(1, this.level - 1), p, { hpMul: G.Run.bossHpMul(G.game.area || 1), noLoot: true });
            if (!e) continue; e.noLoot = true; e.state = 'chase'; this.minions.push(e);
            G.fx.dust(p.clone().setY(0.3), V(0, 1, 0), 0x5a4a38, 10); G.fx.debris(p.clone().setY(0.3), (G.world.mats && G.world.mats.rock) || this.M.soil, 6, 0.2, 5); G.fx.smoke(p.clone().setY(0.5), 6, 1.2, 0x2a2420, 0.6, 1.2);
          }
          G.ui.toastSmall('💀 墓から骸が這い出た');
        }
        return a.t > W + 0.7;
      }
      // 棺開け: the coffin stood on end before him and its lid torn open: the dead pour out of it in a cone (get behind cover)
      a_burst(a, dt) {
        const s = this.ps, UN = 0.5, SET = 0.4, W = 1.05, n = 3, GAP = 0.38;
        if (a.t < UN) { this.face(Pl().pos, dt, 2.5); this.unhook(a, a.t, s); this.pr = 9; return false; }
        const t = a.t - UN;
        Object.assign(s, { cm: 1, cx: 0.1, cy: 0.55, cz: 1.0, crx: 0, cry: 0, crz: 0, pit: 0.55, hp: -0.35, lm: 2, lx2: 0.24, ly2: 1.2, lz2: 0.75, gx: -0.4, gy: 1.2, gz: 0.4, sy: 0.1, se: -1.35, lf: 0.25, rf: -0.15 });
        this.pr = t < SET ? 10 : 7;
        if (!a.set && t >= SET) { a.set = true; const f = this.fwd(), c = this.pos.clone().addScaledVector(f, 2).setY(0.1); G.fx.dust(c, V(0, 1, 0), 0x5a4a38, 10); G.sfx.breakObj && G.sfx.breakObj(c, 'wood'); Pl().addShake(0.35); }
        if (t < SET + W) {
          this.face(Pl().pos, dt, 1.4);
          if (!a.fan && t >= SET) { a.fan = true; { const f0 = this.pos.clone().setY(0), dv = Pl().pos.clone().sub(this.pos).setY(0).normalize(); G.fx.teleLine(f0, f0.clone().addScaledVector(dv, 17), 5, W, 0xff4020); } G.vfx.fan(this.pos.clone().setY(0), Pl().pos.clone().sub(this.pos).setY(0).normalize(), 17, 0.42, W, {}); this.hint('burst', '⚠ 棺が開く — 物陰へ'); G.sfx.magic && G.sfx.magic(this.pos, 'dark'); }
          s.lid = 0.1 * Math.max(0, Math.sin(t * 30)) * seg(t, SET, SET + W);
          return false;
        }
        s.lid = 2.1; s.lx2 = -0.05; s.lz2 = 0.9;
        const from = this.J.cof.localToWorld(V(0, 0.1, 0.25));
        while ((a.step || 0) < n && t >= SET + W + (a.step || 0) * GAP) {
          a.step = (a.step || 0) + 1;
          const P = Pl(), dir = P.chestPos().sub(from).normalize();
          for (let i = 0; i < 5; i++) { const off = (i - 2) * 0.19 + (a.step % 2 ? 0.095 : 0), d = dir.clone().applyAxisAngle(UP, off); C().spawnProjectile({ kind: 'soul', pos: from.clone(), vel: d.multiplyScalar(15), owner: 'enemy', dmg: DM.soul * this.dmgScale, radius: 0.45, life: 3, attacker: this.main }); }
          G.sfx.magic && G.sfx.magic(from, 'dark'); G.fx.smoke(from.clone(), 8, 1.4, 0x8a9ab0, 0.5, 1.2);
        }
        if (t > SET + W + n * GAP + 0.3) { const k = seg(t, SET + W + n * GAP + 0.3, SET + W + n * GAP + 0.9); s.lid = 2.1 * (1 - k); if (k >= 1) { s.cx = 0.42; s.cy = 0.62; s.cz = 0.32; s.crx = 0.1; s.cry = 0.3; } }
        if (t > SET + W + n * GAP + 1.1) { s.cm = 0; s.lm = 0; }
        return t > SET + W + n * GAP + 1.4;
      }

      // ---------------------------------------------------------------- the lantern
      breakLantern() {
        this.lanOut = RELIT;
        const p = this.J.glass.localToWorld(V(0, -0.14, 0));
        G.fx.explosion(p, 1.2, VAR[this.vk].fire[this.phase >= 3 ? 1 : 0], { decal: false }); G.fx.sparks(p, null, 14, 0xffc080, 6); G.sfx.breakObj && G.sfx.breakObj(p, 'ceramic');
        G.bosses.callOff(this); this.J.clod.visible = false;
        if (this.act && this.act.ring) this.act.ring.sr = null; this.waveR = 0;
        this.act = null; this.stuck = false; this.state = 'stunned'; this.stunT = 0;
        G.ui.toast(`💫 ${this.def.name}のカンテラが砕けた！ 好機だ`, 'good'); G.sfx.monster(this.pos, 'roar', 0.42, 1.1);
      }
      relight() { const lan = this.lantern; lan.maxHp = Math.round(this.maxHp * LANTERN); lan.hp = lan.maxHp; this.lanHp = lan.hp; this.lanMx = lan.maxHp; this.lanOut = 0; }
      updStun(dt) {
        this.stunT += dt; const s = this.ps, k = seg(this.stunT, 0, 0.5), up = seg(this.stunT, STUN - 0.6, STUN);
        Object.assign(s, { hy: -0.42 * (1 - up), pit: lerp(0.42, 0.85, k * (1 - up)), hp: -0.6, lf: 0.36, rf: -0.4, rx: -0.08, gx: -0.25, gy: 1.0, gz: 0.5, sy: 0.1, se: -1.42, lm: 2, lx2: 0.22, ly2: P.hipY - 0.1, lz2: 0.3 });
        this.pr = 6;
        if (Math.random() < dt * 5) G.fx.sparks(this.pos.clone().setY(3.6 * (1 - 0.3 * k)), null, 2, 0xfff0a0, 2);
        if (this.atGate()) this.state = 'fight'; // (it changes at once)
        else if (this.stunT >= STUN) { this.state = 'fight'; this.recover(1.2); }
      }

      // ---------------------------------------------------------------- the change of phase: he roars, hammers the spade in, and
      // graves burst open across the hall; at the last the lantern flares blue
      beginShift(ph) {
        this.phase = ph; this.state = 'shift'; this.shT = 0; this.act = null; this.stuck = false;
        this.speedK = ph >= 3 ? 1.2 : 1.08;
        G.ui.toast(ph >= 3 ? `🔵 ${this.def.name}のカンテラが青く燃え上がった` : `⚰️ ${this.def.name}が墓を掘り返した`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.4, 1.3); Pl().addShake(0.4);
        this.shGr = (this.perm || []).slice((ph - 2) * 3, (ph - 1) * 3);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT;
        const k1 = seg(t, 0, 0.6), k2 = seg(t, 1.0, 1.25);
        Object.assign(s, { pit: lerp(0.42, -0.2, k1) + 1.0 * k2, hy: -0.25 * k2, hp: lerp(-0.3, 0.35, k1) - 0.9 * k2, gx: -0.08, gy: lerp(1.3, 2.0, k1) - 0.7 * k2, gz: lerp(0.4, 0.0, k1) + 0.62 * k2, sy: 0, se: lerp(-1.3, 1.9, k1) - 3.4 * k2, lm: 1, lf: 0.25, rf: -0.2 });
        this.pr = t > 1.0 && t < 1.25 ? 30 : 6;
        if (!this.shHit && t > 1.25) { this.shHit = true; const c = this.tipW().setY(0); G.fx.explosion(c.clone().setY(0.3), 2, 0x7a5a3a, { decal: false, noRing: true }); G.sfx.explosion(c, 1.2); Pl().addShake(0.7); G.fx.ring(c.clone().setY(0.2), 10, 0x8a6a48, 0.6); }
        const gr = this.shGr || [], at = this.permAt || [];
        gr.forEach((q, i) => {
          if (q.open || t < 1.4 + i * 0.35) return;
          const p = at[this.perm.indexOf(q)]; if (!p) return;
          openSlot(this, q, p.x, p.z, p.ry, 0);
          q.zone = C().zone(V(p.x, 0, p.z), 1.15, 9999, 'grasp', DM.grasp * this.dmgScale, { enemy: true, flat: true });
        });
        if (this.phase >= 3 && !this.shFl && t > 0.6) { this.shFl = true; const p = this.J.glass.localToWorld(V(0, -0.14, 0)); G.fx.flash(p, VAR[this.vk].fire[1], 8, 0.6, 14); G.fx.sparks(p, null, 10, VAR[this.vk].fire[1], 5); }
        if (t > 2.8) { this.state = 'fight'; this.shHit = false; this.shFl = false; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- coming up out of the grave in the middle of the hall
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl();
        if (this.introS && !this.introS.open && t > 0.05) { openSlot(this, this.introS, this.pos.x, this.pos.z + 0.4, 0, 0); this.introS.hands.forEach((h) => { h.visible = false; }); }
        this.face(Pp.pos, dt, t > 3.4 ? 2 : 0.6);
        if (t < 1.0) { this.yOff = -5.4; if (Math.random() < dt * 8) G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x5a4a38, 3); Pp.addShake(dt * 0.6); }
        // the spade first, blade up out of the ground; then a hand on the edge, and he hauls himself up
        const k1 = seg(t, 1.0, 1.4), k2 = seg(t, 1.7, 3.4), k3 = seg(t, 3.4, 4.2);
        if (t >= 1.0) this.yOff = lerp(lerp(-4.0, -2.6, k1), 0, k2);
        Object.assign(s, { pit: lerp(1.1, 0.42, k2) - 0.4 * k3 * (1 - seg(t, 4.2, 4.8)), hp: lerp(-0.9, -0.2, k2) + 0.5 * k3 * (1 - seg(t, 4.2, 4.8)), hy: -0.2 * (1 - k2), gx: lerp(-0.2, -0.3, k2), gy: lerp(2.35, 1.28, k2), gz: lerp(0.55, 0.44, k2), sy: 0.1, se: lerp(1.5, -1.36, seg(t, 2.6, 3.6)), lm: k2 < 1 ? 2 : 0, lx2: 0.3, ly2: lerp(2.3, 1.6, k2), lz2: lerp(0.7, 0.4, k2), lf: 0.2, rf: -0.3 });
        this.pr = 5;
        if (t > 1.0 && !this.iS1) { this.iS1 = true; G.fx.debris(this.pos.clone().setY(0.4), (G.world.mats && G.world.mats.rock) || this.M.soil, 10, 0.25, 7); G.fx.dust(this.pos.clone().setY(0.3), V(0, 1, 0), 0x5a4a38, 12); G.sfx.breakObj && G.sfx.breakObj(this.pos, 'stone'); }
        if (t > 1.7 && t < 3.4 && Math.random() < dt * 10) G.fx.dust(this.pos.clone().setY(0.3), V(0, 1, 0), 0x5a4a38, 2);
        if (t > 3.5 && !this.iS2) { this.iS2 = true; G.sfx.monster(this.pos, 'roar', 0.38, 1.4); Pp.addShake(0.5); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 4.9) { this.state = 'fight'; this.yOff = 0; this.cd = 1.0; }
      }

      // ---------------------------------------------------------------- the fall: down on his knees, the spade let go and the coffin
      // sliding off his back on its chain, then forward into a grave of his own digging, the earth closing over him
      updateDeath(dt) {
        this.deathT += dt; const t = this.deathT, s = this.ps;
        Object.assign(s, POSE0);
        const k1 = seg(t, 0, 0.9), k3 = seg(t, 2.0, 3.3);
        Object.assign(s, { hy: -0.45 * k1, pit: lerp(0.42, 0.75, k1) + 0.5 * k3, hp: -0.6 * k1, lf: 0.36, rf: -0.4, gx: lerp(-0.3, -0.75, k1), gy: lerp(1.28, 0.08, seg(t, 0.5, 1.2)), gz: lerp(0.44, 0.3, k1), sy: lerp(0.1, -1.4, k1), se: lerp(-1.36, -0.05, seg(t, 0.5, 1.2)), lm: 2, lx2: 0.3, ly2: P.hipY - 0.2 * k1, lz2: 0.4 });
        if (t > 0.9) Object.assign(s, { cm: 1, cx: lerp(0.3, 0.2, seg(t, 0.9, 1.5)), cy: lerp(1.2, 0.14, seg(t, 0.9, 1.5)), cz: lerp(-0.4, -1.2, seg(t, 0.9, 1.5)), crx: lerp(-0.3, -PI / 2, seg(t, 0.9, 1.5)), cry: 0.4, crz: 0 });
        if (t > 0.9 && !this.dCof) { this.dCof = true; this.pc.cm = 1; Object.assign(this.pc, { cx: 0.3, cy: 1.2, cz: -0.4, crx: -0.3, cry: 0.4, crz: 0 }); G.sfx.chain && G.sfx.chain(0.6, 0.8); }
        if (t > 1.5 && !this.dThud) { this.dThud = true; G.sfx.breakObj && G.sfx.breakObj(this.pos, 'wood'); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x5a4a38, 10); }
        if (t > 1.9 && !this.dGr) {
          this.dGr = true; const f = this.fwd(), c = this.pos.clone().addScaledVector(f, 2.2);
          const sl = (this.temp || []).find((q) => !q.open) || (this.temp || [])[0];
          if (sl) { if (sl.open) closeSlot(sl); openSlot(this, sl, c.x, c.z, this.yaw, 0); sl.hands.forEach((h) => { h.visible = false; }); }
        }
        // forward, down into it
        this.root.rotation.x = 0;
        this.J.rk.rotation.x = 0.9 * k3; this.J.rk.position.z = 0.6 * k3; this.yOff = -4.5 * seg(t, 2.6, 3.9);
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 7; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 2.6 && t < 3.9 && Math.random() < dt * 12) G.fx.dust(this.pos.clone().addScaledVector(this.fwd(), 2).setY(0.2), V(0, 1, 0), 0x5a4a38, 3);
        if (t > 3.9 && !this.dEnd) { this.dEnd = true; G.fx.smoke(this.pos.clone().addScaledVector(this.fwd(), 2).setY(0.5), 10, 2, 0x3a3026, 0.6, 1.6); G.sfx.bell && G.sfx.bell(); Pl().addShake(0.4); }
        if (t > 4.6) {
          this.dispose();
          G.bosses.active = null;
          G.bosses.defeated(this);
          return true;
        }
        return false;
      }
      // (both sides, every frame: what is laid out from the nodes)
      updateHits() {
        placeSlots(this);
        this.look();
        super.updateHits();
      }
      look() {
        const J = this.J; if (!J) return;
        // the variant of one of a group (its place in the group)
        if (this.mbI !== undefined && (this.mbI | 0) !== this.vk) this.setVariant(this.mbI | 0);
        this.ringAt(0, J.wave, J.wave.visible ? J.wave.scale.x : 0, 0xc89058, 0.8, 16);
        const ph = this.phase >= 3 ? 1 : 0;
        if (this.lookPh !== ph) {
          this.lookPh = ph; const col = VAR[this.vk].fire[ph];
          this.M.flame.color.setHex(col); this.M.glass.emissive.setHex(col); this.M.glow.color.setHex(col); this.M.eye.color.setHex(ph ? VAR[this.vk].fire[1] : 0xffb060); this.M.halo.color.setHex(ph ? VAR[this.vk].fire[1] : VAR[this.vk].fire[0]); this.M.inner.color.setHex(ph ? VAR[this.vk].fire[1] : 0x6a8a9a);
        }
        const lit = J.flame.visible ? 1 : 0, fl = 0.85 + 0.15 * Math.sin(performance.now() * 0.023) + 0.08 * Math.sin(performance.now() * 0.037);
        this.M.glass.emissiveIntensity = 1.6 * lit * fl; J.glow.material.opacity = 0.55 * lit * fl;
        // the chain from his left hand to the coffin's ring, sagging
        if (J.chain.visible) {
          const rk = J.rk; this.root.updateMatrixWorld(true);
          const a = J.arms[1].hand.localToWorld(_v.set(0, -P.gripY, 0)), b2 = J.ring.localToWorld(_w.set(0, 0, 0));
          rk.worldToLocal(a); rk.worldToLocal(b2);
          const L = a.distanceTo(b2), n = 12, pts = this._cpts || (this._cpts = Array.from({ length: n + 1 }, () => V()));
          for (let i = 0; i <= n; i++) { const k = i / n; pts[i].copy(a).lerp(b2, k); pts[i].y -= Math.min(0.5, L * 0.08) * 4 * k * (1 - k); }
          J.chain.count = HB().layChain(J.chain, pts, n + 1, 0); J.chain.instanceMatrix.needsUpdate = true;
        }
      }
      kill() { super.kill(); this.waveR = 0; if (this.J) this.J.wave.visible = false; for (const s of this.slots) if (s.zone) { s.zone.t = s.zone.dur; s.zone = null; } this.stuck = false; }
      extraDispose() { for (const s of this.slots) if (s.zone) { s.zone.t = s.zone.dur; s.zone = null; } for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move); onto, how high a floor it gets to (ontoLow: its lanes; bosses.js)
  const ATTACKS = [
    { id: 'sweep', k: 'swipe', max: 5, w: 3, onto: 2.4 },
    { id: 'slam', k: 'slam', max: 12, w: 2.2, onto: 1.6 },
    { id: 'fling', k: 'fling', min: 6, max: 45, w: 2, onto: 99 },
    { id: 'whirl', k: 'whirl', max: 10, w: 1.6, onto: 2.4 },
    { id: 'throw', k: 'throw', min: 8, max: 45, w: 1.8, phase: 2, onto: 99, ontoLow: 20 },
    { id: 'pits', k: 'pits', w: 1.5, phase: 2, onto: 0.3 },
    { id: 'summon', k: 'summon', w: 0.9, phase: 2, minions: true, onto: 99 },
    { id: 'burst', k: 'burst', min: 4, max: 32, w: 1.7, phase: 3, onto: 99, ontoLow: 20 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '棺担ぎ', title: 'THE PALLBEARER', icon: '⚰️', field: true,
      desc: '墓地を掘り続けてきた大男。大鋤を振るい鎖でつないだ棺を振り回す。腰のカンテラを割られると膝をつく。',
      mech: ['カンテラが弱点 — 割ると膝をつく', '背中の棺 被ダメージ+30%', '薙ぎ払いはしゃがむ・叩きつけの衝撃はジャンプ', 'HP65%で墓を掘り返す・HP33%でカンテラの火が青くなる'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Digger;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['earth', 'fire'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as it climbs out
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_grave', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).grave = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossGrave = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
