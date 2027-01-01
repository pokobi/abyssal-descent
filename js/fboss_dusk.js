'use strict';
// 晩鐘の鐘撞き (fb_dusk): the guardian of the dusk city, met there every time (G.Run.FIELD_BOSS.dusk).
// A hunched giant of a bell-ringer in what is left of a monk's habit: the hood hiding his face, the right arm and shoulder bare, a
// string of small hand bells at his chest, the striker of a belfry (a beam with iron on its end) slung on his back. He drags the
// great bell that fell from the tower on a chain wound round his right fist, and swings it.
//  phase 1 (100-50%): the bell swung round in front (get out of the mark), heaved up and dropped on you with a shock running out
//    over the floor (out of the mark, then jump the shock), struck with the striker so the toll rolls out over the hall (into the
//    lee of his back), thrown at you and hauled back over the floor (out of the mark, then out of the lane)
//  phase 2 (50-0%): the bell smashed down and cracked, its clapper torn out on its own chain - flung at you three times like a
//    chain sickle (keep moving sideways), and the bell whirled round him on the full chain (get in close under it); quicker
// Weak: his back (hit from behind). The bell lying in the floor after a drop / throw: he takes more.
// The body is fieldbody_c.js's human frame (G.enemies._.HB) sculpted to his measure. Everything that moves is a node under the
// root (the chains as segment nodes), so a co-op guest's copy is posed by the host's rows.
(function () {
  const ID = 'fb_dusk';
  // ---- the numbers in one place (pokobi to look over): base health and a blow as R.TIER_POW.grave (4000, 22) ----
  const BASE = { hp: 4000 };
  const DM = { sweep: 26, drop: 30, shock: 20, toll: 22, throw: 28, haul: 18, lash: 20, whirl: 24 };
  const PH = 0.5;                   // phase 2 begins at this fraction of health
  const SPEED = [3.3, 3.9];
  const BACK = 1.5, STUCK = 1.25;   // taken: from behind, while the bell lies in the floor
  const CK = 1.62;                  // the sculpted shapes' cell, over the one written at each
  const K = 2.5;                    // modelled at a man's measure, stood 2.5 times as tall

  const U = G.U, V = U.V, PI = Math.PI;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat;
  const HB = () => G.enemies._.HB;
  const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const _v = V(), _w = V(), _a = V(), _d = V(), _g = V(), _hw = V(), _lw = V(), _bp = V(), _cp = V(), _t = V(), _s = V(), _cr = V();
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
  const UP = V(0, 1, 0), DOWN = V(0, -1, 0), FWD = V(0, 0, 1);
  const POLE_R = V(-0.8, -0.4, -0.3), POLE_L = V(0.8, -0.4, -0.3), POLE_L2 = V(0.5, -0.3, -0.7);
  const floorOK = (x, z) => { const ts = G.world && G.world.tiles; if (!ts || !ts.length || !G.bosses.terrain) return true; const t = G.bosses.terrain.at(x, z); return !!t && t.state === 'up'; };
  const segD = (x, z, a, b) => { const ex = b.x - a.x, ez = b.z - a.z, L2 = ex * ex + ez * ez || 1, k = c01(((x - a.x) * ex + (z - a.z) * ez) / L2); return Math.hypot(x - a.x - ex * k, z - a.z - ez * k); };
  const novaR = (r, t, dur) => { const k = c01(t / dur); return r * (1 - (1 - k) * (1 - k)); };   // (vfx.js VX.nova's curve: the hit uses the band drawn)

  // the colours of each one of a group: 0 brown habit and green-crusted bronze, 1 black habit and a dark iron-grey bell, 2 ochre habit
  // and a bright brass bell
  const VAR = [
    { cloth: 0xc8b6a0, skin: 0xe8dcd4, bell: 0xffffff, iron: 0xffffff },
    { cloth: 0x7c7c92, skin: 0xd8d0d0, bell: 0x98aabb, iron: 0xb8c4d8 },
    { cloth: 0xe6a07a, skin: 0xfff0e0, bell: 0xffe6a0, iron: 0xd8c0a0 },
  ];

  // ================================================================ the shapes (made once, kept)
  const P = { hipY: 1.0, hipX: 0.13, L1: 0.47, L2: 0.46, ank: 0.08, spY: 0.1, T: 0.6, shX: 0.33, A1: 0.41, A2: 0.38, g: 1.5, gn: 1.55, hs: 1.4, hd: 1.3, gripY: 0.12, belly: 0.07, foot: 1.3 };
  const SKIN = [0.58, 0.46, 0.38], CLOTH = [0.6, 0.5, 0.38], RAG = [0.68, 0.61, 0.5], ROPE = [0.55, 0.46, 0.32], WOOD = [0.44, 0.32, 0.2], IRON = [0.46, 0.45, 0.44], RUST = [0.44, 0.3, 0.2];
  const BRZ = [0.5, 0.37, 0.23], VERD = [0.36, 0.5, 0.43], GRIME = [0.2, 0.17, 0.14];
  const CL = 0.2;                   // a chain piece's length (model measure)
  const SH0 = 0.35, SHL = 0.95;     // the bell's lip piece broken out in phase 2: where round the bell it starts, how far it runs
  // the bell's section (radius, height), the crown at 0 and the lip at -1: the inside down from the crown, the lip, the outside up
  const B_IN = [[0.001, -0.07], [0.2, -0.1], [0.25, -0.2], [0.27, -0.35], [0.29, -0.5], [0.305, -0.6], [0.32, -0.65], [0.37, -0.8], [0.43, -0.92]];
  const B_LIP = [[0.46, -1.0], [0.5, -1.02]];
  const B_OUT = [[0.52, -0.99], [0.48, -0.92], [0.42, -0.8], [0.37, -0.65], [0.355, -0.6], [0.34, -0.5], [0.32, -0.35], [0.3, -0.2], [0.26, -0.12], [0.2, -0.06], [0.12, -0.02], [0.001, 0]];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, xf, cmerge, hue, fbm } = H, T = P.T, Gm = {};
    const sculpt = (fn, b0, b1, cell, col, uvk) => H.sculpt(fn, b0, b1, cell * CK, col, uvk);
    const skin = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 12 + seed, y * 12, z * 12), m = fbm(x * 50, y * 50 + seed, z * 50), k = 0.84 + 0.3 * n - (m > 0.65 ? (m - 0.65) * 0.7 : 0); o[0] = SKIN[0] * k; o[1] = SKIN[1] * k * (0.97 + 0.05 * n); o[2] = SKIN[2] * k * (1.02 - 0.08 * n); };
    const cloth = (c, seed) => (x, y, z, nx, ny, nz, o) => { hue(c, 0.22, 10, seed)(x, y, z, nx, ny, nz, o); const st = fbm(x * 7 + seed, y * 2.5, z * 7), k = 0.86 + 0.24 * st - 0.2 * c01((0.1 - y) * 2) * fbm(x * 5, y * 5, z * 5 + seed); o[0] *= k; o[1] *= k; o[2] *= k; };
    const iron = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 9, z * 9), r = c01((n - 0.5) * 3) * 0.8; for (let i = 0; i < 3; i++) o[i] = lerp(IRON[i], RUST[i], r) * (0.85 + 0.3 * fbm(x * 40, y * 40 + seed, z * 40)); };
    const bronze = (seed) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 6 + seed, y * 6, z * 6), st = fbm(x * 16, y * 2.2 + seed, z * 16);
      const g = c01((n - 0.5) * 2.6 + (y > -0.3 ? 0.35 : 0) + (st - 0.5) * 1.3), k = 0.8 + 0.36 * fbm(x * 30, y * 30 + seed, z * 30);
      const gr = c01((-0.55 - y) * 2.2) * 0.6 + c01((fbm(x * 20, y * 3, z * 20 + seed) - 0.55) * 3) * 0.4;
      for (let i = 0; i < 3; i++) o[i] = lerp(lerp(BRZ[i], VERD[i], g * 0.85), GRIME[i], gr) * k;
    };
    const trunk = H.trunkFn(P);
    const torso = (x, y, z) => S.smin(trunk(x, y, z) - 0.035, S.ell(x, y, z, 0, T * 0.74, -0.12, 0.28, 0.21, 0.18), 0.08);
    // the bare chest and back, a hunch over the shoulders
    Gm.torso = sculpt(torso, [-0.58, -0.22, -0.46], [0.58, T + 0.2, 0.42], 0.014, skin(1), 6);
    // the habit's upper part: off the right shoulder, over the left, a ragged edge
    Gm.robeU = sculpt((x, y, z) => {
      const t = torso(x, y, z);
      let d = S.smax(t - 0.06, -(t - 0.022), 0.006);
      const cut = x * 0.9 - (y - T * 0.45) * 0.55 + 0.1 + (fbm(x * 14, y * 14, z * 14) - 0.5) * 0.12;
      d = S.smax(d, -cut, 0.01); d = S.smax(d, y - T - 0.04, 0.01);
      return d;
    }, [-0.6, -0.24, -0.48], [0.6, T + 0.16, 0.44], 0.014, cloth(CLOTH, 2), 6);
    // the hood and its cowl, the face lost in its dark
    Gm.hood = sculpt((x, y, z) => {
      let d = S.smax(S.ell(x, y, z, 0, 0.14, -0.01, 0.2, 0.24, 0.21), -S.ell(x, y, z, 0, 0.13, 0.02, 0.165, 0.205, 0.18), 0.01);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.31, 0.05, 0.11, 0.07, 0.13), -S.ell(x, y, z, 0, 0.13, 0.02, 0.165, 0.205, 0.18), 0.01), 0.05);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.09, 0.2, 0.12, 0.15, 0.13), 0.02);
      const cw = S.smax(S.cone(x, y, z, 0, 0.03, -0.03, 0, -0.17, -0.05, 0.19, 0.34), -S.cone(x, y, z, 0, 0.07, -0.03, 0, -0.21, -0.05, 0.16, 0.31), 0.01);
      d = S.smin(d, S.smax(cw, -(y + 0.17 + 0.04 * Math.abs(Math.sin(Math.atan2(x, z) * 4))), 0.01), 0.04);
      return d;
    }, [-0.42, -0.24, -0.4], [0.42, 0.42, 0.38], 0.011, (x, y, z, nx, ny, nz, o) => {
      cloth(CLOTH, 3)(x, y, z, nx, ny, nz, o);
      const e = Math.hypot(x / 0.17, (y - 0.13) / 0.21, (z - 0.02) / 0.18); if (e < 1.08) { const k = 0.1 + 0.25 * c01((e - 0.9) * 5); o[0] *= k; o[1] *= k; o[2] *= k; }
    }, 6);
    Gm.face = sculpt((x, y, z) => S.smin(S.ell(x, y, z, 0, 0.12, 0.03, 0.12, 0.15, 0.13), S.ell(x, y, z, 0, 0.0, 0.08, 0.08, 0.05, 0.07), 0.04), [-0.15, -0.08, -0.12], [0.15, 0.3, 0.2], 0.012, (x, y, z, nx, ny, nz, o) => { const k = 0.12 + 0.3 * c01((0.06 - y) * 6); o[0] = SKIN[0] * k; o[1] = SKIN[1] * k; o[2] = SKIN[2] * k; }, 6);
    // the habit's skirt from the waist, torn in strips at the hem, split in front for the stride
    Gm.skirt = sculpt((x, y, z) => {
      let d = S.smax(S.cone(x, y, z, 0, 0.16, 0, 0, -0.66, 0, 0.34, 0.5), -S.cone(x, y, z, 0, 0.22, 0, 0, -0.74, 0, 0.31, 0.47), 0.005);
      const an = Math.atan2(x, z), hem = -0.5 - 0.14 * Math.abs(Math.sin(an * 5.5 + 1)) - 0.06 * fbm(an * 3, 0, 1);
      d = S.smax(d, hem - y, 0.01); d = S.smax(d, y - 0.14, 0.01);
      d = S.smax(d, -S.box(x, y, z, 0, -0.55, 0.45, 0.09, 0.3, 0.15, 0.02), 0.02);
      return d + 0.004 * Math.sin(an * 18) * Math.max(0, -y);
    }, [-0.56, -0.76, -0.56], [0.56, 0.2, 0.56], 0.013, cloth(CLOTH, 4), 6);
    Gm.belt = paint(cmerge([xf(new THREE.TorusGeometry(0.355, 0.035, 6, 24), [0, 0.12, 0.0], [PI / 2, 0, 0]), xf(new THREE.CylinderGeometry(0.025, 0.02, 0.42, 5), [0.16, -0.08, 0.3], [0.1, 0, 0.12]), xf(new THREE.CylinderGeometry(0.025, 0.02, 0.32, 5), [0.22, -0.03, 0.28], [0.15, 0, 0.3])]), cloth(ROPE, 5), 6);
    // the small hand bells at his chest on a cord
    const smallBell = () => { const pts = []; for (let i = 0; i <= 7; i++) { const k = i / 7; pts.push(new THREE.Vector2(0.001 + 0.05 * Math.pow(1 - k, 1.6) + 0.02, -0.08 + k * 0.08)); } pts.push(new THREE.Vector2(0.001, 0.005)); return new THREE.LatheGeometry(pts, 8); };
    const BEL = [[-0.12, T * 0.5, 0.32, 0.2], [-0.03, T * 0.44, 0.34, -0.1], [0.07, T * 0.46, 0.33, 0.15], [0.16, T * 0.52, 0.3, -0.2], [0.03, T * 0.36, 0.33, 0.05]];
    Gm.bells = paint(cmerge(BEL.map((b) => xf(smallBell(), [b[0], b[1], b[2]], [0.1, 0, b[3]]))), bronze(6), 8);
    Gm.cord = paint(xf(new THREE.TorusGeometry(0.3, 0.012, 4, 28), [0, T * 0.62, 0.05], [1.2, 0, 0]), cloth(ROPE, 7), 6);
    const ua = H.upperArmFn(P), fa = H.forearmFn(P);
    // the bare right arm, a chain wound round its forearm; the left in the habit's sleeve, its forearm bound in rags
    Gm.armR = sculpt((x, y, z) => ua(x, y, z) - 0.06, [-0.18, -P.A1 - 0.1, -0.18], [0.18, 0.13, 0.18], 0.013, skin(8), 6);
    Gm.foreR = sculpt((x, y, z) => fa(x, y, z) - 0.055, [-0.17, -P.A2 - 0.07, -0.17], [0.17, 0.1, 0.17], 0.012, skin(9), 6);
    Gm.wrap = paint(cmerge([-0.08, -0.15, -0.22, -0.29].map((yy, i) => xf(new THREE.TorusGeometry(0.105 - i * 0.006, 0.02, 4, 12), [0, yy, 0], [PI / 2 + (i & 1 ? 0.25 : -0.25), 0, 0]))), iron(10), 6);
    Gm.sleeveL = sculpt((x, y, z) => { let d = ua(x, y, z) - 0.08; d = S.smax(d, -(y + P.A1 * 0.85 + 0.05 * Math.sin(Math.atan2(x, z) * 5)), 0.01); return d; }, [-0.2, -P.A1 - 0.1, -0.2], [0.2, 0.14, 0.2], 0.013, cloth(CLOTH, 11), 6);
    Gm.foreL = sculpt((x, y, z) => fa(x, y, z) - 0.058 - 0.004 * Math.max(0, Math.sin(y * 70)), [-0.17, -P.A2 - 0.07, -0.17], [0.17, 0.1, 0.17], 0.012, cloth(RAG, 12), 6);
    Gm.hand = sculpt((x, y, z) => H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z) - 0.022, [-0.12, -0.31, -0.13], [0.16, 0.09, 0.15], 0.009, skin(13), 12);
    Gm.handL = H.flipX(Gm.hand);
    const th = H.thighFn(P), sh = H.shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.05, [-0.2, -P.L1 - 0.1, -0.2], [0.2, 0.1, 0.2], 0.013, cloth(RAG, 14), 6);
    Gm.shin = sculpt((x, y, z) => sh(x, y, z) - 0.045 - 0.005 * Math.max(0, Math.sin(y * 60 + x * 20)), [-0.17, -P.L2 - 0.05, -0.17], [0.17, 0.08, 0.17], 0.012, cloth(RAG, 15), 6);
    Gm.foot = sculpt((x, y, z) => H.footFn(P, false)(x, y, z) - 0.035, [-0.13, -P.ank - 0.05, -0.16], [0.13, 0.1, 0.36], 0.011, skin(16), 6);
    // the striker: a beam of the belfry, rope bound, its striking end shod in iron (own space: +z the striking end, the grip at 0)
    Gm.striker = paint(cmerge([xf(new THREE.CylinderGeometry(0.075, 0.085, 1.15, 10, 3), [0, 0, 0.22], [PI / 2, 0, 0])]), (x, y, z, nx, ny, nz, o) => { hue(WOOD, 0.3, 6, 17)(x, y, z, nx, ny, nz, o); const k = 0.75 + 0.25 * Math.sin(Math.atan2(x, y) * 7 + z * 3); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.strikerI = paint(cmerge([xf(new THREE.CylinderGeometry(0.092, 0.092, 0.16, 10), [0, 0, 0.72], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.085, 0.02, 4, 12), [0, 0, -0.25]), xf(new THREE.TorusGeometry(0.085, 0.02, 4, 12), [0, 0, 0.05])]), iron(18), 6);
    // the great bell (its own space: the crown at 0, the lip at -1): the upper part whole, the lower part with the piece that breaks
    // out in phase 2 made on its own; bands cast on it, the loops of its crown
    const lathe = (pts, n, p0, pl) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n, p0, pl);
    const iU = B_IN.findIndex((p) => p[1] <= -0.6), oU = B_OUT.findIndex((p) => p[1] >= -0.6);
    const upper = B_IN.slice(0, iU + 1).concat(B_OUT.slice(oU)), lower = B_IN.slice(iU).concat(B_LIP, B_OUT.slice(0, oU + 1));
    const bands = [[-0.2, 0.302], [-0.24, 0.31], [-0.46, 0.338], [-0.9, 0.47]];
    Gm.bell = paint(cmerge([lathe(upper, 30, 0, PI * 2), lathe(lower, 26, SH0 + SHL, PI * 2 - SHL)].concat(bands.slice(0, 3).map((b) => xf(new THREE.TorusGeometry(b[1], 0.012, 4, 32), [0, b[0], 0], [PI / 2, 0, 0])),
      [xf(new THREE.TorusGeometry(0.07, 0.024, 5, 10), [0, 0.05, 0]), xf(new THREE.TorusGeometry(0.07, 0.024, 5, 10), [0, 0.05, 0], [0, PI / 2, 0])])), bronze(19), 2);
    Gm.shard = paint(lathe(lower, 7, SH0, SHL), bronze(20), 2);
    // the crack that runs up from where the piece broke out
    { const parts = []; let y = -0.6, ph = SH0 + SHL * 0.5; for (let i = 0; i < 7; i++) { const y1 = y + 0.065, ph1 = ph + (i & 1 ? 0.07 : -0.07), r0 = 0.36 - (y + 0.6) * 0.1; const mx = (Math.sin(ph) + Math.sin(ph1)) / 2 * r0, mz = (Math.cos(ph) + Math.cos(ph1)) / 2 * r0; parts.push(xf(new THREE.BoxGeometry(0.018, 0.075, 0.012), [mx, (y + y1) / 2, mz], [0, (ph + ph1) / 2, (ph1 - ph) * 3])); y = y1; ph = ph1; }
      Gm.crack = paint(cmerge(parts), (x, y, z, nx, ny, nz, o) => { o[0] = 0.05; o[1] = 0.04; o[2] = 0.03; }, 6); }
    // the clapper: an iron rod with a ring at its top and a heavy ball (own space: the ring at 0, hanging down)
    Gm.clapper = paint(cmerge([xf(new THREE.CylinderGeometry(0.03, 0.035, 0.5, 6), [0, -0.27, 0]), xf(new THREE.SphereGeometry(0.11, 10, 8), [0, -0.58, 0], [0, 0, 0], [1, 1.25, 1]), xf(new THREE.TorusGeometry(0.045, 0.016, 4, 10), [0, 0.0, 0])]), iron(21), 6);
    // a piece of chain (own space: from 0 up to CL)
    Gm.chain = paint(cmerge([0, 1, 2, 3].map((j) => xf(new THREE.TorusGeometry(0.034, 0.011, 4, 8), [0, j * 0.05 + 0.025, 0], [0, j & 1 ? PI / 2 : 0, 0], [1, 1.45, 1]))), iron(22), 6);
    GEO = Gm;
    return Gm;
  }
  function mkMat(list, tex, o) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    HB().coat(m, tex, o); m.userData.uvk = 1; list.push(m); return m;
  }
  const NCH1 = 8, NCH2 = 5;
  function build(b) {
    const H = HB(), Gm = geo(), r = b.root, put = H.put, joint = H.joint, T = P.T;
    const all = [];
    const M = b.M = {
      skin: mkMat(all, 'skin', { roughness: 0.8 }), cloth: mkMat(all, 'linen', { roughness: 1 }), rope: mkMat(all, 'leather', { roughness: 0.9 }),
      bell: mkMat(all, 'copper', { roughness: 0.8, metalness: 0.25, side: THREE.DoubleSide }), iron: mkMat(all, 'steel', { roughness: 0.65, metalness: 0.4 }),
      wood: mkMat(all, 'walnut', { roughness: 0.85 }), dark: mkMat(all, null, { roughness: 1 }),
    };
    M.all = all;
    const rk = joint(r, 0, 0, 0); rk.scale.setScalar(K);
    const J = H.skeleton(rk, P);
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.torso, M.skin); put(spine, Gm.robeU, M.cloth); put(spine, Gm.bells, M.bell); put(spine, Gm.cord, M.rope);
    put(hips, Gm.skirt, M.cloth); put(hips, Gm.belt, M.rope);
    put(head, Gm.hood, M.cloth); put(head, Gm.face, M.dark);
    const R = arms[0], Lf = arms[1];
    put(R.sh, Gm.armR, M.skin); put(R.el, Gm.foreR, M.skin); put(R.el, Gm.wrap, M.iron); put(R.hand, Gm.hand, M.skin);
    put(Lf.sh, Gm.sleeveL, M.cloth); put(Lf.el, Gm.foreL, M.cloth); put(Lf.hand, Gm.handL, M.skin);
    for (const l of L) { put(l.hip, Gm.thigh, M.cloth); put(l.kn, Gm.shin, M.cloth); put(l.an, Gm.foot, M.skin); }
    // the striker: where it rides on the back (cBack), the beam itself (stk: placed from it or brought to the left hand)
    const cBack = joint(spine, 0.02, T * 0.55, -0.36); cBack.rotation.set(0.2, 0, 0.9);
    const stk = joint(rk, 0, 0, 0); put(stk, Gm.striker, M.wood); put(stk, Gm.strikerI, M.iron);
    // the bell, its broken piece and crack; the clapper; the chains as pieces
    const bell = joint(rk, 0, 0, 0); put(bell, Gm.bell, M.bell);
    const shard = joint(bell, 0, 0, 0); put(shard, Gm.shard, M.bell);
    const crack = joint(bell, 0, 0, 0); put(crack, Gm.crack, M.dark); crack.visible = false; crack.scale.setScalar(0.001);
    const clap = joint(rk, 0, 0, 0); put(clap, Gm.clapper, M.iron); clap.visible = false; clap.scale.setScalar(0.001);
    const ch1 = [], ch2 = [];
    for (let i = 0; i < NCH1; i++) { const j = joint(rk, 0, 0, 0); put(j, Gm.chain, M.iron); ch1.push(j); }
    for (let i = 0; i < NCH2; i++) { const j = joint(rk, 0, 0, 0); put(j, Gm.chain, M.iron); j.visible = false; j.scale.setScalar(0.001); ch2.push(j); }
    const J2 = Object.assign(J, { rk, cBack, stk, bell, shard, crack, clap, ch1, ch2 });
    J2.hits = [
      { n: head, r: 0.21 * K, part: 'head', o: V(0, 0.13, 0.0) },
      { n: spine, r: 0.35 * K, part: 'body', o: V(0, T * 0.66, -0.06) },
      { n: spine, r: 0.31 * K, part: 'body', o: V(0, T * 0.22, 0.02) },
      { n: hips, r: 0.3 * K, part: 'body', o: V(0, -0.1, 0) },
      { n: hips, r: 0.3 * K, part: 'body', o: V(0, -0.42, 0) },
      { n: L[0].kn, r: 0.12 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) }, { n: L[1].kn, r: 0.12 * K, part: 'body', o: V(0, -P.L2 * 0.5, 0) },
      { n: R.sh, r: 0.12 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) }, { n: Lf.sh, r: 0.12 * K, part: 'body', o: V(0, -P.A1 * 0.5, 0) },
      { n: R.el, r: 0.11 * K, part: 'body', o: V(0, -P.A2 * 0.5, 0) }, { n: Lf.el, r: 0.11 * K, part: 'body', o: V(0, -P.A2 * 0.5, 0) },
    ];
    return J2;
  }

  // ---------------- posing ----------------
  //  hy, hz: the hips lowered / forward; pit, yaw, roll: the back; hp: the head; lf, rf, lx, rx: the feet
  //  bx, by, bz: the bell's crown (body space; b.bW, a world point, over it while it flies); tg: how far the chain is drawn taut (the bell
  //  then hangs out along it); bt, br: the bell tipped (dragged on its lip, fallen over)
  //  lm: the left hand (0 hanging, 1 on the chain by the right, 2 at lx2, ly2, lz2); st: the striker (0 on the back, 1 in the left hand)
  const POSE0 = { hy: -0.05, hz: 0, pit: 0.34, yaw: 0, roll: 0.04, hp: -0.28, lf: 0.16, rf: -0.14, lx: 0.04, rx: -0.04,
    bx: -1.05, by: 1.0, bz: 0.55, tg: 0, bt: 0.22, br: 0.15, lm: 0, lx2: 0.42, ly2: 1.0, lz2: 0.35, st: 0 };
  const ANG = { yaw: 1 };
  const STK0 = new THREE.Quaternion();
  function layChain(nodes, a, b, sag) {
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const k0 = i / n, k1 = (i + 1) / n;
      _s.copy(a).lerp(b, k0); _s.y -= sag * 4 * k0 * (1 - k0);
      _t.copy(a).lerp(b, k1); _t.y -= sag * 4 * k1 * (1 - k1);
      const nd = nodes[i]; _t.sub(_s); const L = _t.length() || 1e-3; _t.divideScalar(L);
      nd.position.copy(_s); nd.quaternion.setFromUnitVectors(UP, _t); nd.scale.set(1, L / CL, 1);
    }
  }
  function anim(b, dt) {
    const H = HB(), J = b.J, s = b.ps, c = b.pc, rate = b.pr || 7;
    for (const k in s) {
      if (typeof s[k] !== 'number') continue;
      if (c[k] === undefined || !dt) { c[k] = s[k]; continue; }
      const d = ANG[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k];
      c[k] += d * Math.min(1, dt * (k === 'lm' ? 99 : rate));
    }
    const { hips, spine, head, arms, L, rk } = J;
    const mv = Math.min(1, b.mv || 0), w = b.walk || 0, t = b.t || 0;
    const breath = Math.sin(t * 1.1) * 0.014;
    const gf = H.gait(w, 0.8 * mv, 0.12);
    const bob = Math.cos(w * 2) * 0.04 * mv;
    const hy = P.hipY + c.hy + bob + breath * 0.5;
    hips.position.set(0, hy, c.hz);
    hips.rotation.set(0, Math.sin(w) * 0.1 * mv + c.yaw * 0.25, Math.sin(w) * 0.07 * mv);
    spine.rotation.set(c.pit + 0.06 * mv + breath, c.yaw * 0.75 - Math.sin(w) * 0.08 * mv, c.roll);
    head.rotation.set(c.hp + Math.sin(t * 0.45) * 0.03, Math.sin(t * 0.29) * 0.12 * (1 - mv) * (b.act ? 0 : 1), 0);
    H.step(L[0], P, hy, gf[0] * mv + c.rf * (1 - mv) - c.hz, gf[1] * mv, gf[2] * mv, c.rx);
    H.step(L[1], P, hy, gf[3] * mv + c.lf * (1 - mv) - c.hz, gf[4] * mv, gf[5] * mv, c.lx);
    rk.updateMatrixWorld(true);
    // the bell's crown, in the body's space
    const bp = _bp; if (b.bW) { bp.copy(b.bW); rk.worldToLocal(bp); } else bp.set(c.bx, c.by, c.bz);
    // the right fist on the chain, toward the bell
    const R = arms[0], Lf = arms[1];
    R.sh.getWorldPosition(_a); rk.worldToLocal(_a);
    _d.copy(bp).sub(_a); const Ld = _d.length() || 1; _d.divideScalar(Ld);
    _hw.copy(_a).addScaledVector(_d, Math.max(0.2, Math.min(Ld - 0.05, 0.7)));
    _v.copy(_hw); H.toSpine(J, _v); _w.copy(_d); H.dirToSpine(J, _w);
    H.reach(R, P, _v.x, _v.y, _v.z, POLE_R, _w, 0);
    if (c.lm > 1.5) { _v.set(c.lx2, c.ly2, c.lz2); H.toSpine(J, _v); H.reach(Lf, P, _v.x, _v.y, _v.z, POLE_L, null, 0); }
    else if (c.lm > 0.5) { _v.copy(_hw).add(_g.set(0.13, -0.07, 0.03)); H.toSpine(J, _v); _w.copy(_d); H.dirToSpine(J, _w); H.reach(Lf, P, _v.x, _v.y, _v.z, POLE_L, _w, 0); }
    else { H.hangAt(J, Lf, 0.6, _v); _v.z += 0.12; H.reach(Lf, P, _v.x, _v.y, _v.z, POLE_L2, null, 0.3); }
    rk.updateMatrixWorld(true);
    // the bell: upright on its lip when slack, out along the chain when drawn taut
    J.bell.position.copy(bp);
    _g.copy(DOWN); if (c.tg > 0.01) _g.lerp(_d, c.tg).normalize();
    _q.setFromUnitVectors(DOWN, _g); _e.set(c.bt, 0, c.br); _q2.setFromEuler(_e); J.bell.quaternion.copy(_q).multiply(_q2);
    R.hand.localToWorld(_hw.set(0, -P.gripY, 0.02)); rk.worldToLocal(_hw);
    _s.set(0, 0.08, 0).applyQuaternion(J.bell.quaternion).add(bp);
    const sl = hd(_hw, _s) + Math.abs(_hw.y - _s.y);
    layChain(J.ch1, _hw, _cr.copy(_s),(0.14 + 0.1 * c01(1 - sl / 1.2)) * (1 - c.tg * 0.85));
    // the left hand's point
    Lf.hand.localToWorld(_lw.set(0, -P.gripY, 0.02)); rk.worldToLocal(_lw);
    // the striker: on the back, or in the left fist pointing at the bell's waist
    _m.copy(rk.matrixWorld).invert().multiply(J.cBack.matrixWorld);
    _m.decompose(J.stk.position, J.stk.quaternion, _t);
    J.stk.scale.setScalar(1);
    if (c.st > 0.01) {
      _cp.set(0, -0.5, 0).applyQuaternion(J.bell.quaternion).add(bp).sub(_lw).normalize();
      _q.setFromUnitVectors(FWD, _cp);
      J.stk.position.lerp(_lw, c.st); J.stk.quaternion.slerp(_q, c.st);
    }
    // the clapper (phase 2): on its own chain from the left fist
    if (b.clOn) {
      if (b.cW) { _cp.copy(b.cW); rk.worldToLocal(_cp); } else _cp.copy(_lw).add(_t.set(Math.sin(t * 1.7) * 0.04, -0.5, 0.06));
      J.clap.position.copy(_cp); _t.copy(_lw).sub(_cp); const l = _t.length() || 1; _t.divideScalar(l);
      J.clap.quaternion.setFromUnitVectors(UP, _t); J.clap.visible = true; J.clap.scale.setScalar(1);
      layChain(J.ch2, _lw, _cp, 0.05 * c01(1 - l / 0.8));
      for (const n of J.ch2) n.visible = true;
    }
  }

  // ================================================================ the guardian
  let Ringer = null;
  function define() {
    const BS = G.bosses;
    Ringer = class extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.S = { radius: 2.4, speed: SPEED[0], stride: 3.6, attacks: ATTACKS };
        this.maxHp = Math.round(BASE.hp * this.hpScale); this.hp = this.maxHp; this.gates = [PH];
        this.bloodColor = 0x5a1a10;
        this.J = build(this);
        this.ps = Object.assign({}, POSE0); this.pc = Object.assign({}, POSE0); this.pr = 7;
        this.main = this.part({ name: def.name, hitW: this.J.hits, blood: this.bloodColor });
        this.main.dmgMul = (info) => this.takeMul(info);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z);
        // (alone: he stands where he is seen from the hall's way in - not behind a pillar of it)
        if (world.isBoss && !(G.bosses._mbN > 1) && world.raycast) {
          const c = world.arenaCenter, e = V(c.x, 1.7, (world.ledgeZ || world.arenaD || world.D) - 8);
          for (const [dx, dz] of [[0, 0], [4, 2], [-4, 2], [6, -2], [-6, -2], [0, 5], [8, 3], [-8, 3]]) {
            const x = c.x + dx, z = c.z + dz;
            // (his whole breadth and the bell at his side seen, not only his middle)
            const seen = [0, -2.8, 2.8].every((o) => { const t = V(x + o, 3.2, z), dv = t.clone().sub(e), L = dv.length(); dv.normalize(); return !world.raycast(e, dv, L - 2); });
            if (seen && floorOK(x, z)) { this.pos.set(x, 0, z); break; }
          }
        }
        this.yaw = 0; this.yOff = 0; this.seen = {}; this.speedK = 1; this.vk = 0; this.t = 0;
        this.bW = null; this.cW = null; this.clOn = false;
        this.tempo = BS.tempo ? BS.tempo() : 1;
        this.cd = 1.6; this.state = world.isBoss ? 'intro' : 'fight'; this.introT = 0;
        this.setVariant(BS._mbIdx | 0);
        this.anim0();
      }
      anim0() { this.mv = 0; this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw; anim(this, 0); this.updateHits(); }
      setVariant(k) {
        k = Math.max(0, Math.min(VAR.length - 1, k | 0)); this.vk = k; const v = VAR[k], M = this.M;
        M.cloth.color.setHex(v.cloth); M.rope.color.setHex(v.cloth); M.skin.color.setHex(v.skin); M.bell.color.setHex(v.bell); M.iron.color.setHex(v.iron); M.wood.color.setHex(v.cloth);
      }
      // what a hit takes: from behind, while the bell lies in the floor
      takeMul(info) {
        const Pp = Pl(), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), tx = Pp.pos.x - this.pos.x, tz = Pp.pos.z - this.pos.z, l = Math.hypot(tx, tz) || 1, front = (fx * tx + fz * tz) / l;
        let k = this.stuck ? STUCK : 1;
        if (front < -0.3) { k *= BACK; if (info && info.src === 'bullet' && Math.random() < 0.25) G.fx.dmgNum(this.main.centerRef.clone().add(V(0, 1, 0)), '弱点！', 'crit'); }
        return k;
      }
      phaseText() {
        if (this.state === 'intro') return '';
        if (this.hintT > 0 && this.hintS) return this.hintS;
        if (this.stuck) return '鐘が地面に埋まっている — 今だ';
        return '背中が弱点';
      }
      hint(id, text) { this.hintS = text; this.hintT = 1.8; if (this.seen[id]) return; this.seen[id] = 1; G.ui.toastSmall(text); }   // (under the bar every time: a guest's bar shows the host's words)
      fwd(out) { return (out || V()).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      bellW(out) { return this.J.bell.localToWorld((out || V()).set(0, -0.55, 0)); }
      // where the bell rests at his side, on the floor (his own height left out: he may be coming down from the sky)
      restW(out) { const x = POSE0.bx * K, z = POSE0.bz * K, c = Math.cos(this.yaw), s = Math.sin(this.yaw); return (out || V()).set(this.pos.x + x * c + z * s, POSE0.by * K, this.pos.z - x * s + z * c); }
      leftW(out) { return this.J.arms[1].hand.localToWorld((out || V()).set(0, -P.gripY, 0)); }
      // the bell let go of a world point: the pose taken from where it is, so it does not jump
      relBW() {
        if (!this.bW) return; this.root.updateMatrixWorld(true);
        const p = this.J.rk.worldToLocal(this.bW.clone()); this.bW = null;
        this.pc.bx = this.ps.bx = p.x; this.pc.by = this.ps.by = p.y; this.pc.bz = this.ps.bz = p.z;
      }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][G.bosses.diffRank ? G.bosses.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src, pos); }
      blast(c, r, dmg, col, spare) { C().explode(c.clone().setY(c.y + 0.4), r, dmg * this.dmgScale, { enemy: true, top: c.y + r * 0.9, attacker: this.main, color: col || 0x8a6a48, knock: 6, shake: 0.5, spare }); }
      end(cd) { this.act = null; this.stuck = false; this.cW = null; if (this.bW) this.relBW(); this.cd = cd ?? [1.5, 1.1][this.phase - 1] / this.speedK; }
      inHall(x, z, m) { const w = this.world; return x > m && x < w.W - m && z > m && z < (w.arenaD || w.D) - m && floorOK(x, z); }
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt;
        const Pp = Pl();
        Object.assign(this.ps, POSE0); this.pr = 7; this.mv = 0;
        this.cd -= dt * this.speedK * this.tempo; if (this.graceT > 0) this.graceT -= dt; if (this.hintT > 0) this.hintT -= dt;
        this.main.invuln = this.state === 'intro';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (!this.act) {
          if (this.phase < 2 && this.hp / this.maxHp <= PH) this.beginShift();
          else {
            const dh = this.playerDistH();
            this.face(Pp.pos, dt, 2.2);
            if (dh > 6.5) {
              const l = dh || 1, nx = this.pos.x + (Pp.pos.x - this.pos.x) / l * 2, nz = this.pos.z + (Pp.pos.z - this.pos.z) / l * 2;
              if (floorOK(nx, nz)) { this.groundMove((Pp.pos.x - this.pos.x) / l, (Pp.pos.z - this.pos.z) / l, SPEED[this.phase - 1] * this.speedK, dt, this.S.radius); this.mv = 1; this.walk = (this.walk || 0) + dt * 3.4 * this.speedK; this.tread(dt); }
            }
            if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          }
        } else this.run(dt);
        if (this.mv && !this.act) Object.assign(this.ps, { bx: -1.15, bz: -0.35, bt: 0.55, br: 0.2, pit: 0.4 });
        if (this.phase >= 2 && this.ps.lm < 0.5) Object.assign(this.ps, { lm: 2, lx2: 0.45, ly2: 1.05, lz2: 0.3 });
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        anim(this, dt);
        this.updateHits();
        this.bar();
      }
      tread(dt) {
        const ph = Math.sin(this.walk), was = this.ph0 || 0; this.ph0 = ph;
        if ((was < 0) !== (ph < 0)) { Pl().addShake(0.06); G.fx.dust(this.pos.clone().setY(0.1), V(0, 1, 0), 0x6a5a48, 2); if (Math.random() < 0.5) { const p = this.bellW(); p.y = 0.15; G.fx.dust(p, V(0, 1, 0), 0x6a5a48, 2); G.fx.sparks(p, null, 2, 0xffc080, 3); } }
      }
      choose(dh) {
        const free = !G.bosses.bigFree || G.bosses.bigFree(this);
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
          if (!a.go) { a.go = true; this.cW = null; if (this.bW) this.relBW(); }   // (a bell left out in the world by an attack cut short)
          a.t += dt * this.atkRate(); a.rt = (a.rt || 0) + dt;
          const f = this['a_' + a.id];
          if (!f || f.call(this, a, dt)) this.end();
        } finally { G.fx.teleK = 1; }
      }
      // the bell dragged back over the floor from where it lies to his side (dmg: what it does to you in its way)
      haulBack(a, t0, dur, dmg) {
        const k = seg(a.t, t0, t0 + dur);
        if (!a.hb) { a.hb = { from: (this.bW || this.restW()).clone() }; a.ontoLow = Math.max(2.3, a.hb.from.y - K); const e = this.restW(V()), dx = e.x - a.hb.from.x, dz = e.z - a.hb.from.z, l = Math.hypot(dx, dz) || 1; a.hb.ux = dx / l; a.hb.uz = dz / l; if (dmg) a.hb.lane = G.fx.teleLine(a.hb.from.clone().setY(0), e.setY(0), 3.4, // (the way the bell is dragged: to his side, where it rests)
          (Math.max(0.1, t0 - a.t) / this.atkRate() + 0.05) * this.atkRate(), 0xff5030); }
        if (a.t < t0) return false;
        const to = this.restW(_a);
        this.bW = (this.bW || V()).copy(a.hb.from).lerp(to, k);
        const by = Math.max(0, this.world.floorBelow(this.bW.x, a.hb.from.y - K + 0.4, this.bW.z)); this.bW.y = K + by; // (along what it lies on, and off its edge: K, from its rim to where it hangs)
        Object.assign(this.ps, { pit: -0.05, hz: -0.12, hy: -0.12, lm: 1, tg: 0.8, lf: 0.36, rf: -0.4, hp: -0.1 }); this.pr = 10;
        if (Math.random() < 0.5) { const p = this.bW.clone(); p.y = by + 0.2; G.fx.dust(p, V(0, 1, 0), 0x6a5a48, 2); G.fx.sparks(p, null, 2, 0xffc080, 4); }
        const Pp = Pl(), hb = a.hb, bw = this.bW; // (ac: as wide as the lane drawn)
        if (dmg && k > 0.05 && k < 0.95) this.each(hb, 0, { hit: false }, () => { const ac = Math.abs((Pp.pos.x - hb.from.x) * hb.uz - (Pp.pos.z - hb.from.z) * hb.ux); if (!hb.hit && hd(Pp.pos, bw) < 2.6 && ac < 2.0 && Pp.pos.y < by + 2.6 && Pp.pos.y > by - 0.9) { hb.hit = true; this.hit(dmg, 'melee', bw.clone()); Pp.vel.y = Math.max(Pp.vel.y, 5); } });
        if (k >= 1) { if (a.hb.lane) G.fx.endTeleLine(a.hb.lane); this.relBW(); return true; }
        return false;
      }

      // ---------------------------------------------------------------- the attacks (a.t: the attack's own clock; true when over)
      // 鐘の薙ぎ: the bell dragged round behind him, then swung round in front at the end of the chain (get out of the mark - it reaches
      // only a little behind him)
      a_sweep(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.3, 0.8), SW = 0.5, R = 10, AIM = 0.15; // (R: as far as the bell gets at the end of the chain; it goes by outside of one close in to him. AIM: the mark is laid this early)
        if (a.t < AIM) this.face(Pl().pos, dt, 5);
        if (!a.tele && a.t >= AIM) { a.tele = G.fx.telegraph(this.pos.clone().setY(0), R, W - AIM, 0xff5030, [this.yaw, 2.65]); G.sfx.attackWind(this.pos, true); this.hint('sweep', '⚠ 鐘の薙ぎ — 印の外か懐へ'); }
        if (a.t < W) {
          const k = seg(a.t, 0, W * 0.85), th = lerp(-1.2, -2.4, k), rr = lerp(1.2, 2.0, k);
          Object.assign(s, { pit: lerp(0.34, 0.5, k), yaw: -0.75 * k, hy: -0.2 * k, bx: Math.sin(th) * rr, by: lerp(1.0, 0.85, k), bz: Math.cos(th) * rr, tg: 0.6 * k, bt: 0, lf: 0.32, rf: -0.3, lx: 0.14, rx: -0.14 });
          this.pr = 6; return false;
        }
        const k = sm(c01((a.t - W) / SW)), th = lerp(-2.4, 2.3, k);
        Object.assign(s, { pit: 0.42, yaw: lerp(-0.75, 0.85, k), hy: -0.24, bx: Math.sin(th) * 2.75, by: 1.15, bz: Math.cos(th) * 2.75, tg: 1, bt: 0, lm: 0, lf: 0.32, rf: -0.3, lx: 0.14, rx: -0.14 });
        this.pr = 30;
        // (struck where the bell itself goes by, from its crown to its lip)
        const g = this.J.bell.localToWorld(V(0, -0.15, 0)), tp = this.J.bell.localToWorld(V(0, -0.7, 0)); this.each(a, 0, { hitP: false, _sw: null }, () => { if (!a.hitP && a.t < W + SW + 0.06 && this.swung(a, g, tp, 1.75) && Pl().pos.y < 2.8) { a.hitP = true; const Pp = Pl(), f = this.fwd(); this.hit(DM.sweep, 'melee', this.pos.clone()); Pp.vel.x += -f.z * 11; Pp.vel.z += f.x * 11; Pp.vel.y = Math.max(Pp.vel.y, 4); } });
        if (!a.done && k > 0.4) {
          a.done = true;
          G.sfx.whoosh(0.7, 0.5); G.sfx.ordeal && G.sfx.ordeal('bell', this.bellW(), 0.4);
          for (let i = 0; i < 7; i++) { const an = this.yaw + lerp(-1.9, 1.9, i / 6); G.fx.dust(V(this.pos.x + Math.sin(an) * 8, 0.2, this.pos.z + Math.cos(an) * 8), V(0, 1, 0), 0x6a5a48, 2); }
        }
        return a.t > W + SW + 0.6;
      }
      // 鐘落とし: the bell heaved up overhead on the chain and brought down where you are (out of the mark); the shock of it runs out
      // over the floor (jump it). Twice in phase 2. The bell lies in the floor a while, then is dragged back.
      a_drop(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.35, 0.9), DN = 0.22, AIM = W * 0.2, RR = this.phase >= 2 ? 18 : 15, RD = 1.1;
        if (a.t < W) {
          if (a.t < AIM) this.face(Pl().pos, dt, 4);
          if (!a.c && a.t >= AIM) { // (marked early: out of the circle, then up over the shock)
            const Pp = Pl(), aim = Pp.pos.clone().addScaledVector(Pp.vel, 0.35).setY(0), d = aim.clone().sub(this.pos).setY(0), L = d.length() || 1;
            d.divideScalar(L); let r = Math.min(Math.max(L, 3), 9);
            while (r > 3 && !this.inHall(this.pos.x + d.x * r, this.pos.z + d.z * r, 2)) r -= 0.5;
            a.c = this.pos.clone().addScaledVector(d, r).setY(0); a.c.y = this.landY(a.c);
            a.tele = this.mark(a.c, 3.2, W - a.t + DN, 0xff5030, 3); G.sfx.attackWind(this.pos, true);
            this.hint('drop', '⚠ 鐘落とし — 印から出て衝撃を跳べ');
          }
          const k = seg(a.t, 0, W * 0.8);
          Object.assign(s, { pit: lerp(0.34, -0.2, k), hy: lerp(-0.05, -0.02, k), hp: lerp(-0.28, 0.25, k), bx: lerp(-1.05, -0.05, k), by: lerp(1.0, 3.0, k), bz: lerp(0.55, -0.1, k), tg: k, bt: 0, lm: 1, lf: 0.28, rf: -0.22 });
          this.pr = 6; return false;
        }
        if (!a.from) { this.root.updateMatrixWorld(true); a.from = this.J.bell.getWorldPosition(V()); }
        const k = c01((a.t - W) / DN);
        Object.assign(s, { pit: 0.8, hy: -0.32, hz: 0.06, hp: -0.4, tg: 0.9, lm: 1, lf: 0.36, rf: -0.3 });
        this.pr = 30;
        if (!a.hitD) { this.bW = (this.bW || V()).copy(a.from).lerp(_t.copy(a.c).setY(a.c.y + K), k * k); }
        if (k >= 1 && !a.hitD) {
          a.hitD = true; a.r0 = a.rt; const Pp = Pl(), c = a.c, c0 = c.clone().setY(0);
          G.fx.explosion(c.clone().setY(c.y + 0.4), 2, 0x7a5a3a, { decal: false, noRing: true }); G.fx.debris(c.clone().setY(c.y + 0.5), (G.world.mats && G.world.mats.rock) || this.M.bell, 12, 0.28, 9);
          G.fx.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'crack', 5, true); G.sfx.explosion(c, 1.3); G.sfx.ordeal && G.sfx.ordeal('bell', c, 1); Pp.addShake(0.7);
          this.area(() => { if (hd(Pp.pos, c) < 3.3 && (this.felt(c, 3.3, 3) || this.inFall(c, 3.3, { up: 3, top: 3.2 * K }))) { a.rHit = true; this.hit(DM.drop, 'aoe', c); Pp.vel.y = Math.max(Pp.vel.y, 6); } }, a, 0, { rHit: false });
          a.rings = [{ c: c0, t0: a.rt }]; G.vfx.nova(c0.clone(), RR, RD, { style: 'shock', jump: true, hw: 0.9 });
          this.stuck = true;
        }
        if (a.rings && this.phase >= 2 && a.rings.length < 2 && a.rt > a.r0 + 0.55) { const c0 = a.rings[0].c; a.rings.push({ c: c0, t0: a.rt }); G.vfx.nova(c0.clone(), RR, RD, { style: 'shock', jump: true, hw: 0.9 }); G.sfx.explosion(a.c, 0.8); Pl().addShake(0.4); }
        if (a.rings) { const Pp = Pl(); this.area(() => { for (const g of a.rings) { if (a.rHit || a.rt - g.t0 > RD) continue; const R = novaR(RR, a.rt - g.t0, RD), d = hd(Pp.pos, g.c); if (d > 3.5 && Math.abs(d - R) < 0.9 && this.over() < 0.45) { a.rHit = true; this.hit(DM.shock, 'aoe', g.c); Pp.vel.y = Math.max(Pp.vel.y, 5); } } }, a, 0, { rHit: false }, 0.45); }
        const T2 = W + DN + 1.3;
        if (a.t < T2) { this.stuck = true; return false; }
        this.stuck = false;
        return this.haulBack(a, T2, 0.6, 0) && a.rt > a.r0 + RD + 0.6;
      }
      // 鐘の音: the bell hung up before him on the chain, the striker taken off his back and swung into it; the toll rolls out over the
      // hall as a wave of dust and shaken air (his own bulk shields the ground behind him: get into the lee of his back). Twice in phase 2.
      a_toll(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.35, 1.0), N = this.phase >= 2 ? 2 : 1, GAP = 0.9, RR = 17, RD = 1.2;
        if (a.t < 0.2) this.face(Pl().pos, dt, 4);
        if (!a.tele) { a.tele = true; G.fx.telegraph(this.pos.clone().addScaledVector(this.fwd(), 2.6).setY(0), RR, W, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('toll', '⚠ 鐘の音 — 背中の陰に入れ'); }
        const up = seg(a.t, 0, W * 0.6);
        Object.assign(s, { pit: lerp(0.34, 0.1, up), hp: lerp(-0.28, -0.05, up), bx: lerp(-1.05, -0.2, up), by: lerp(1.0, 2.35, up), bz: lerp(0.55, 1.15, up), tg: 0.15 * up, bt: 0, br: 0, lm: 2, st: c01(a.t / (W * 0.5)), lf: 0.25, rf: -0.25 });
        // each blow: the striker drawn back, then driven in
        let lx = 0.5, ly = 1.3, lz = 0.05;
        for (let i = 0; i < N; i++) { const T0 = W + i * GAP, kb = seg(a.t, T0 - 0.55, T0 - 0.08), kh = seg(a.t, T0 - 0.08, T0); if (a.t > T0 - 0.6 && a.t < T0 + 0.3) { lx = lerp(0.5, 0.62, kb) - 0.55 * kh; ly = 1.3 + 0.1 * kb; lz = lerp(0.05, -0.2, kb) + 0.75 * kh; } }
        Object.assign(s, { lx2: lx, ly2: ly, lz2: lz, yaw: lx - 0.5 });
        this.pr = 14;
        a.rings = a.rings || [];
        for (let i = 0; i < N; i++) {
          if (a.rings.length > i || a.t < W + i * GAP) continue;
          const c = this.bellW().setY(0), Pp = Pl();
          a.rings.push({ c, t0: a.rt, hit: false });
          G.vfx.nova(c.clone(), RR, RD, { style: 'shout', tall: 3.4, hw: 1.0 }); G.sfx.ordeal && G.sfx.ordeal('bell', c, 1); G.sfx.bell && G.sfx.bell(); Pp.addShake(0.5);
          G.fx.dust(this.bellW(), V(0, 1, 0), 0x8a7a60, 10);
        }
        const Pp = Pl(), f = this.fwd();
        for (const g of a.rings) {
          if (a.rt - g.t0 > RD) continue;
          const R = novaR(RR, a.rt - g.t0, RD); this.area(() => {
            const d = hd(Pp.pos, g.c), tx = Pp.pos.x - this.pos.x, tz = Pp.pos.z - this.pos.z, l = Math.hypot(tx, tz) || 1, lee = (f.x * tx + f.z * tz) / l < -0.3 && l < 12;
            if (!g.hit && Math.abs(d - R) < 1.0 && !lee && this.over() < 5) { g.hit = true; this.hit(DM.toll, 'aoe', g.c); const k = 1 / (d || 1); Pp.vel.x += (Pp.pos.x - g.c.x) * k * 8; Pp.vel.z += (Pp.pos.z - g.c.z) * k * 8; Pp.vel.y = Math.max(Pp.vel.y, 3); }
          }, g, 0, { hit: false });
        }
        const last = W + (N - 1) * GAP;
        if (a.t > last + 0.3) Object.assign(s, { st: 1 - seg(a.t, last + 0.5, last + 1.0), lm: a.t > last + 0.9 ? 0 : 2 });
        return a.rings.length >= N && a.rt - a.rings[N - 1].t0 > RD && a.t > last + 1.0;
      }
      // 鐘投げ: the bell whirled overhead and thrown where you are going (out of the mark); then dragged back to him over the floor (out
      // of its lane)
      a_throw(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.25, 0.9), FL = 0.8;
        if (a.t < W) {
          this.face(Pl().pos, dt, 3);
          const th = a.t * 8.5, k = seg(a.t, 0, 0.4);
          Object.assign(s, { pit: lerp(0.34, 0.0, k), hp: 0.2 * k, hy: -0.1, bx: lerp(-1.05, Math.sin(th) * 1.3 - 0.1, k), by: lerp(1.0, 2.75, k), bz: lerp(0.55, Math.cos(th) * 1.3, k), tg: k, bt: 0, lm: 0, lf: 0.3, rf: -0.3 });
          this.pr = 40;
          if (!a.c && a.t > W * 0.5) {
            const Pp = Pl(), w = this.world; let c = Pp.pos.clone().addScaledVector(Pp.vel, 0.6).setY(0);
            if (!this.inHall(c.x, c.z, 2)) c = Pp.pos.clone().setY(0);
            c.x = U.clamp(c.x, 3, w.W - 3); c.z = U.clamp(c.z, 3, (w.arenaD || w.D) - 3);
            c.y = this.landY(c); a.c = c; this.mark(c, 3.5, W - a.t + FL, 0xff5030); G.sfx.attackWind(this.pos, true);
            this.hint('throw', '⚠ 鐘投げ — 印から離れ、戻りの線から出ろ');
          }
          return false;
        }
        if (!a.from) { this.root.updateMatrixWorld(true); a.from = this.J.bell.getWorldPosition(V()); G.sfx.whoosh(0.8, 0.5); }
        const k = c01((a.t - W) / FL);
        if (!a.landed) {
          Object.assign(s, { pit: 0.5, hp: -0.2, hy: -0.15, hz: 0.1, tg: 1, lm: 0, lf: 0.4, rf: -0.4 }); this.pr = 14;
          this.bW = (this.bW || V()).copy(a.from).lerp(_t.copy(a.c).setY(a.c.y + K), k); this.bW.y += 7 * 4 * k * (1 - k);
          const S = a.S || (a.S = {});
          if (k > 0.5 && k < 1) this.downOn(S, V(this.bW.x, a.c.y, this.bW.z), 1.9, this.bW.y - 1.9, { up: 3.5 * 0.9, arc: true }, () => this.hit(DM.throw, 'aoe', a.c));
          if (k >= 1) {
            a.landed = true; const c = a.c, Pp = Pl();
            this.blast(c, 3.5, DM.throw, 0x7a6a58, () => !!S.air); G.fx.debris(c.clone().setY(c.y + 0.5), (G.world.mats && G.world.mats.rock) || this.M.bell, 10, 0.28, 8);
            G.fx.decal(c.clone().setY(c.y + 0.02), V(0, 1, 0), 'crack', 4, true); G.sfx.ordeal && G.sfx.ordeal('bell', c, 0.9); Pp.addShake(0.6);
            a.T2 = a.t + 0.75; this.stuck = true;
          }
          return false;
        }
        this.stuck = a.t < a.T2;
        if (this.stuck) { Object.assign(s, { pit: 0.2, tg: 0.7, lm: 1 }); this.haulBack(a, a.T2, 0.7, DM.haul); return false; }
        return this.haulBack(a, a.T2, 0.7, DM.haul) && a.t > a.T2 + 0.9;
      }
      // 鎖鎌 (phase 2): the clapper whirled at the left side on its chain and flung out at you along a line, three times (keep moving
      // sideways)
      a_lash(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 0.9, 0.6), N = 3, GAP = 0.8, LD = 0.72, // (LD: how long before each throw its line is set)
          LEN = 17, OUT = 0.22, BACKT = 0.3;
        Object.assign(s, { lm: 2, lx2: 0.5, ly2: 1.2, lz2: 0.25, pit: 0.25, hp: -0.15 });
        a.ls = a.ls || [];
        let busy = false;
        for (let i = 0; i < N; i++) {
          const T0 = W + i * GAP, A0 = T0 - Math.min(LD, W);
          if (a.t < A0) continue;
          let l = a.ls[i];
          if (!l) {
            this.face(Pl().pos, dt, 99);
            const Pp = Pl(), o = this.leftW().setY(0), d = Pp.pos.clone().sub(o).setY(0), L = d.length() || 1; d.divideScalar(L);
            let r = LEN; while (r > 4 && !this.inHall(o.x + d.x * r, o.z + d.z * r, 1)) r -= 1;
            l = a.ls[i] = { o, e: o.clone().addScaledVector(d, r), y: this.floorOf(), hit: false }; // (y: the floor it is flung along, theirs)
            G.fx.teleLine(o, l.e, 1.9, T0 - a.t, 0xff5030); G.sfx.attackWind(this.pos, false);
            this.hint('lash', '⚠ 鎖鎌 — 横へ動き続けろ');
          }
          if (a.t < T0) { busy = true; if (i && a.t < T0 - GAP + OUT + BACKT) continue; // (the chain of the throw before is still out: it is not whirled until it is back)
            const h = this.leftW(), an = a.t * 14; this.cW = (this.cW || V()).set(h.x + Math.cos(an) * 1.6, h.y + 0.6 + Math.sin(an) * 1.2, h.z); Object.assign(s, { lx2: 0.55, ly2: 1.65, lz2: 0.0 }); continue; }
          if (a.t < T0 + OUT + BACKT) {
            busy = true; const ko = c01((a.t - T0) / OUT), kb = c01((a.t - T0 - OUT) / BACKT), kk = ko < 1 ? ko : 1 - kb;
            this.cW = (this.cW || V()).copy(l.o).lerp(l.e, sm(kk)); this.cW.y = l.y + 1.2;
            Object.assign(s, { lx2: 0.35, ly2: 1.35, lz2: 0.75, pit: 0.4, yaw: 0.15 });
            const Pp = Pl();
            const cw = this.cW.clone(), hand = this.leftW(); if (ko > 0.5) this.each(l, 0, { hit: false }, () => { if (!l.hit && segD(Pp.pos.x, Pp.pos.z, l.o, cw) < 1.2 && segD(Pp.pos.x, Pp.pos.z, hand, cw) < 1.2 && Pp.pos.y < l.y + 2.6 && Pp.pos.y > l.y - 0.9) { l.hit = true; this.hit(DM.lash, 'melee', cw.clone()); Pp.vel.y = Math.max(Pp.vel.y, 3); } });
            if (!l.sfx && ko >= 1) { l.sfx = true; G.fx.dust(l.e.clone().setY(l.y + 0.3), V(0, 1, 0), 0x6a5a48, 5); G.sfx.impact(l.e, 'metal'); }
          }
        }
        if (!busy) this.cW = null;
        this.pr = 18;
        return a.t > W + (N - 1) * GAP + OUT + BACKT + 0.4;
      }
      // 大回し (phase 2): he turns on the spot with the bell out on the full chain; it sweeps a wide band round him (get in close under it)
      a_whirl(a, dt) {
        const s = this.ps, W = Math.max(a.wind || 1.0, 0.8), SPIN = 2.6, RIN = 6.2, ROUT = 10.5; // (RIN: the bell's crown; the chain within it goes round over their head)
        if (!a.tele) { a.tele = true; G.fx.telegraph(this.pos.clone().setY(0), ROUT, W + SPIN, 0xff5030); G.sfx.attackWind(this.pos, true); this.hint('whirl', '⚠ 大回し — 懐に飛び込め'); }
        const k = seg(a.t, 0, W), sp = a.t > W && a.t < W + SPIN ? 1 : 0;
        const th = lerp(-1.3, -2.1, k);
        Object.assign(s, { pit: lerp(0.34, 0.05, k), hy: -0.15, yaw: -0.3 * k, bx: Math.sin(th) * lerp(1.2, 3.1, k), by: lerp(1.0, 1.2, k), bz: Math.cos(th) * lerp(1.2, 3.1, k), tg: k, bt: 0, lm: 1, lf: 0.3, rf: -0.3, lx: 0.15, rx: -0.15 });
        this.pr = 20;
        if (sp) {
          this.yaw += dt * 6.5 * Math.min(1, (a.t - W) * 3);
          const Pp = Pl(), b = this.bellW(); b.y = 0.2;
          if (Math.random() < 0.6) G.fx.dust(b, V(0, 1, 0), 0x6a5a48, 2);
          if (!a.ws || a.rt - a.ws > 0.9) { a.ws = a.rt; G.sfx.whoosh(0.6, 0.55); }
          // (struck where the bell passes)
          const bt = Math.atan2(b.x - this.pos.x, b.z - this.pos.z);
          this.each(a, 0, { cd: 0 }, () => { const d = hd(Pp.pos, this.pos), pt = Math.atan2(Pp.pos.x - this.pos.x, Pp.pos.z - this.pos.z); a.cd = (a.cd || 0) - dt;
          if (a.cd <= 0 && d > RIN && d < ROUT && Math.abs(U.wrapAngle(bt - pt)) < 0.23 && Pp.pos.y < 2.8) { a.cd = 0.7; this.hit(DM.whirl, 'melee', b.clone()); Pp.vel.x += (Pp.pos.x - this.pos.x) / d * 10; Pp.vel.z += (Pp.pos.z - this.pos.z) / d * 10; Pp.vel.y = Math.max(Pp.vel.y, 4); } });
        }
        if (a.t >= W + SPIN) { this.stuck = a.t < W + SPIN + 0.9; Object.assign(s, { pit: 0.55, hp: -0.4, hy: -0.15, tg: 0.2, bx: -1.6, bz: 0.4, by: 0.95 }); this.pr = 4; }
        return a.t > W + SPIN + 1.1;
      }

      // ---------------------------------------------------------------- the change of phase: the bell heaved up and smashed down; a
      // piece breaks out of its lip, and he tears the clapper out on its chain
      beginShift() {
        this.phase = 2; this.state = 'shift'; this.shT = 0; this.act = null; this.stuck = false; this.cW = null; if (this.bW) this.relBW();
        this.speedK = 1.18;
        G.ui.toast(`🔔 ${this.def.name}が鐘を叩き割った`, 'warn');
        G.sfx.monster(this.pos, 'roar', 0.4, 0.8); Pl().addShake(0.4);
      }
      updShift(dt) {
        this.shT += dt; const s = this.ps, t = this.shT, J = this.J;
        const k1 = seg(t, 0, 0.8), k2 = seg(t, 1.0, 1.2), k3 = seg(t, 1.7, 2.4);
        Object.assign(s, { pit: lerp(0.34, -0.2, k1) + 1.0 * k2 - 0.5 * k3, hy: -0.3 * k2, hp: lerp(-0.28, 0.3, k1) - 0.6 * k2, bx: lerp(-1.05, -0.1, k1) + 0.0 * k2, by: lerp(1.0, 2.9, k1) - 1.9 * k2, bz: lerp(0.55, 0.2, k1) + 1.4 * k2, tg: k1 * (1 - k2), bt: 0, br: 0,
          lm: k3 > 0 ? 2 : 1, lx2: lerp(0.1, 0.45, k3), ly2: lerp(0.7, 1.05, k3), lz2: lerp(1.2, 0.3, k3) });
        this.pr = t > 1.0 && t < 1.2 ? 30 : 6;
        if (!this.shHit && t > 1.2) {
          this.shHit = true; this.clOn = true; const c = this.bellW();
          J.shard.visible = false; J.shard.scale.setScalar(0.001); J.crack.visible = true; J.crack.scale.setScalar(1);
          G.fx.debris(c, this.M.bell, 12, 0.35, 7); G.fx.dust(c.clone().setY(0.3), V(0, 1, 0), 0x8a7a60, 14); G.sfx.explosion(c, 1.3); G.sfx.breakObj && G.sfx.breakObj(c, 'metal');
          G.sfx.ordeal && G.sfx.ordeal('bell', c, 0.6); Pl().addShake(0.8); G.vfx.nova(c.clone().setY(0), 9, 0.7, { style: 'shock' });
        }
        if (t > 3.0) { this.state = 'fight'; this.shHit = false; this.cd = 0.8; }
      }

      // ---------------------------------------------------------------- the coming: the bell falls out of the sky and rings on the floor,
      // he comes down after it on its chain, lands, and rises
      updIntro(dt) {
        this.introT += dt; const t = this.introT, s = this.ps, Pp = Pl();
        const rest = this.restW(_w), kb = c01(t / 0.8);
        if (t < 1.6) this.bW = (this.bW || V()).set(rest.x, rest.y + 26 * (1 - kb * kb), rest.z);
        if (t >= 0.8 && !this.iB) {
          this.iB = true; const c = rest.clone().setY(0);
          G.sfx.ordeal && G.sfx.ordeal('bell', c, 1); G.sfx.explosion(c, 1.0); Pp.addShake(0.6); G.fx.dust(c.clone().setY(0.3), V(0, 1, 0), 0x8a7a60, 16); G.fx.decal(c.clone().setY(0.02), V(0, 1, 0), 'crack', 4, true);
        }
        const kd = c01((t - 1.0) / 0.6);
        this.yOff = t < 1.0 ? 30 : 18 * (1 - kd * kd);
        if (t < 1.6) Object.assign(s, { pit: 0.1, hp: 0.1, tg: 0.9, lm: 1, hy: 0.05, lf: 0.0, rf: 0.2 });
        if (t >= 1.6 && !this.iL) { this.iL = true; this.yOff = 0; this.root.position.set(this.pos.x, 0, this.pos.z); this.relBW();G.sfx.explosion(this.pos, 1.1); Pp.addShake(0.7); G.fx.dust(this.pos.clone().setY(0.2), V(0, 1, 0), 0x6a5a48, 18); }
        if (t >= 1.6 && t < 2.6) { const k = seg(t, 1.6, 2.5); Object.assign(s, { hy: lerp(-0.45, -0.05, k), pit: lerp(0.8, 0.34, k), hp: lerp(-0.5, -0.28, k), lf: 0.4, rf: -0.3 }); this.pr = t < 1.7 ? 40 : 5; }
        if (t > 1.8) this.face(Pp.pos, dt, 1.2);
        if (t > 2.6 && !this.iS) { this.iS = true; G.sfx.monster(this.pos, 'roar', 0.36, 0.85); Pp.addShake(0.4); G.ui.banner && G.ui.banner(this.def.name, '— ' + this.def.title + ' —'); }
        if (t > 2.6 && t < 3.4) { Object.assign(s, { pit: -0.1, hp: 0.25, lm: 2, lx2: 0.45, ly2: 1.6, lz2: 0.3 }); this.pr = 5; }
        if (t > 3.6) { this.state = 'fight'; this.yOff = 0; this.cd = 1.0; }
      }

      // ---------------------------------------------------------------- the fall: he sinks to his knees, the bell topples over against him,
      // and he slumps forward onto it
      updateDeath(dt) {
        if (!this.dI) { this.dI = true; if (this.bW) this.relBW(); this.cW = null; this.stuck = false; }
        this.deathT += dt; const t = this.deathT, s = this.ps;
        Object.assign(s, POSE0);
        const k1 = seg(t, 0, 1.1), tip = seg(t, 0.9, 1.7), k3 = seg(t, 2.2, 3.4);
        Object.assign(s, { hy: -0.5 * k1, pit: lerp(0.34, 0.65, k1) + 0.45 * k3, hp: -0.3 * k1 - 0.5 * k3, lf: 0.36, rf: -0.4, bx: lerp(-1.05, -0.85, tip), by: lerp(1.0, 0.55, tip), bz: lerp(0.55, 0.9, tip), bt: lerp(0.22, 1.45, tip), br: lerp(0.15, 0.3, tip), tg: 0, lm: this.phase >= 2 ? 2 : 0, lx2: 0.4, ly2: 0.5, lz2: 0.5 });
        if (t > 1.7 && !this.dB) { this.dB = true; const c = this.bellW().setY(0.2); G.fx.dust(c, V(0, 1, 0), 0x8a7a60, 12); G.sfx.ordeal && G.sfx.ordeal('bell', c, 0.5); Pl().addShake(0.3); }
        this.J.rk.rotation.x = 0.3 * k3;
        if (t > 3.4 && !this.dE) { this.dE = true; G.fx.dust(this.pos.clone().setY(0.3), V(0, 1, 0), 0x6a5a48, 12); G.sfx.impact(this.pos, 'metal'); Pl().addShake(0.3); }
        this.root.position.set(this.pos.x, this.yOff, this.pos.z); this.root.rotation.y = this.yaw;
        this.pr = 5; this.mv = 0;
        anim(this, dt);
        this.updateHits();
        if (t > 4.4) {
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
      }
      kill() { super.kill(); this.stuck = false; }
      extraDispose() { for (const m of (this.M && this.M.all) || []) m.dispose(); }
    };
  }

  // the attacks: k is what the group's big-move rule reads (multiboss.js: a swipe is a plain blow, all else a big move) and what the
  // fairness floors read (bosses5.js); onto, how high a floor it gets to (ontoLow: its shock on the floor; bosses.js)
  const ATTACKS = [
    { id: 'sweep', k: 'swipe', max: 10, w: 2.6, wind: 1.3, onto: 2.7 },
    { id: 'drop', k: 'slam', min: 2, max: 24, w: 1.8, wind: 1.35, onto: 99, ontoLow: 1.6 },
    { id: 'toll', k: 'slam', min: 3, w: 1.2, wind: 1.35, onto: 5 },
    { id: 'throw', k: 'charge', min: 9, w: 2, wind: 1.25, onto: 99 },
    { id: 'lash', k: 'swipe', min: 4, max: 20, w: 2.4, wind: 0.9, phase: 2, onto: 3.5 },
    { id: 'whirl', k: 'charge', max: 11, w: 1.8, wind: 1.0, phase: 2, onto: 2.7 },
  ];

  // ================================================================ setting up (every script has run)
  function install() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    define();
    const def = { id: ID, name: '晩鐘の鐘撞き', title: 'THE VESPER RINGER', icon: '🔔', field: true,
      desc: '鐘楼から落ちた大鐘を鎖で引きずる鐘撞き。鐘を振り回し打ち鳴らす。',
      mech: ['背中が弱点・鐘が埋まっている間は被ダメージ増', '薙ぎは印の外か懐へ・鐘落としの衝撃は跳ぶ', '鐘の音は背中の陰に入る・鐘投げは戻りの線から出る', 'HP50%で鐘が割れ鎖鎌と大回しが加わる・大回しは懐へ'] };
    if (!G.BOSS_BY_ID[ID]) G.BOSSES.push(def);
    G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b]));
    BS.CLS[ID] = Ringer;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'earth'];
    // two or three of it may share a hall (extra's nightmare / abyss)
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // its shapes and materials made behind the black of the area's warm-up, not as it falls in
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { const m = BS.buildModelOnly(ID, 5); if (m && m.root) kit.add(m.root); } } catch (e) { if (W.log) console.warn('warm kit fb_dusk', e); }
      return kit;
    }; }
  }
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {}).dusk = ID; }   // (this field's own guardian, every time: runplan.js)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);
  G.FBossDusk = { BASE, DM, VAR, geo, POSE0, anim: (b, dt) => anim(b, dt) };
})();
