'use strict';
// 鎖の双子 (fb_fightpit): the guardian of the fighting pit under the ground, met there every time (G.Run.FIELD_BOSS.fightpit).
// Two gladiators on one chain: the heavy one (a brimmed helm with a grille and a fin, a tall curved shield, a maul) and the quick one (a
// steel mask with a horse's tail, two hooked swords, throwing knives across the chest). One bar of health for the two of them.
//  form 1 (100-50%): the chain between them run through the pit - low along the sand (jump it) or taut at the breast (crouch under it); the
//    heavy one whirls the quick one round on it (crouch, or stand off) and lets go; each has blows of its own, never both at once
//  form 2 (50-25%): the one who was struck more falls, and the other tears the chain loose: it comes down in a line, goes round him low and
//    high by turns, and is thrown to drag you in
//  form 3 (25-0%): his helm is gone, the chain is hot; he is quicker and the chain comes down three times
// Two bodies, one guardian: this.W = [heavy, quick], each with a place, a way it faces, a pose and a part (what is aimed at, marked, struck,
// set on fire) of its own; both parts read and take the one health. this.pos is the place of the one that leads (the heavy one while he lives).
// Both are groups under the root, and so are the sixteen nodes of the chain: a guest's copy is posed by the host's rows, and lays the links
// of its chain along those nodes itself (readLooks). Blows of the chain are looked at on the nodes: where it is seen is where it strikes.
// Caught on a pillar, the chain pulls them both up short.
// (set up at DOMContentLoaded, once every script has run - the element table, the warm-up and the group rule are later files)
(function () {
  const ID = 'fb_fightpit';
  // ---------------------------------------------------------------- the numbers in one place (the middle tier: R.TIER_POW.halls, 4550 health, a blow of 23)
  const NUM = {
    hp: 4550, p2: 0.5, p3: 0.25, radius: 2.1, cd: [0.95, 1.15, 0.85], speed: [3.4, 4.6], run: 8.5,
    dmg: { sweep: 25, swing: 24, land: 24, slam: 27, shock: 18, bash: 26, blade: 15, leap: 24, knife: 9, whip: 26, burn: 7, spin: 21, hook: 14, finish: 30 },
    mul: { head: 1.25, bare: 1.5, shield: 0.55, open: 1.3, stun: 1.5 },
    low: 0.28, high: 1.58,     // how high over the sand the chain is run: jumped / crouched under
    chain: 0.17,               // half the thickness of what strikes along it
  };
  const KH = 2.55, KF = 2.32;  // modelled at a man's measure, stood well over twice as tall
  const U = G.U, V = U.V, PI = Math.PI, UP = V(0, 1, 0);
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, HB = () => G.enemies._.HB;
  const sfx = (n, ...a) => { const f = G.sfx && G.sfx[n]; if (typeof f === 'function') try { return f.apply(G.sfx, a); } catch (e) { /* no sound */ } };
  const snd = (n, p, ...a) => sfx('foeMove', n, p, ...a);
  const T0 = V(), T1 = V(), T2 = V(), T3 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), M0 = new THREE.Matrix4(), FWD = V(0, 0, 1);
  const SAND = 0x9a8258, IRONC = 0xffb060;

  // the colours of each of a group (extra's nightmare / abyss: the same guardian two or three times): 0 bronze and red, 1 black iron and
  // ochre on dark skins, 2 pale steel and blue on ashen ones
  const VARS = [
    { skinH: 0xffffff, skinF: 0xffffff, metal: 0xffffff, mask: 0xffffff, cloth: 0xffffff, crest: 0xffffff, chain: 0xffffff },
    { skinH: 0x8a6a58, skinF: 0x94725e, metal: 0x6a6468, mask: 0x8a7a60, cloth: 0xe8b848, crest: 0x403a38, chain: 0x8a7c70 },
    { skinH: 0xc8ccd0, skinF: 0xd4d4d8, metal: 0xb8c4d4, mask: 0xd8e0ea, cloth: 0x5878b8, crest: 0xe8e8ec, chain: 0xb0bcc8 },
  ];

  // ================================================================ the shapes (made once, kept)
  const PH = { hipY: 0.98, hipX: 0.135, L1: 0.45, L2: 0.45, ank: 0.08, spY: 0.1, T: 0.64, shX: 0.325, A1: 0.37, A2: 0.34, g: 1.55, gn: 1.75, hs: 1.5, hd: 1.12, gripY: 0.13, foot: 1.3, belly: 0.03 };
  const PF = { hipY: 1.03, hipX: 0.108, L1: 0.49, L2: 0.47, ank: 0.078, spY: 0.1, T: 0.6, shX: 0.252, A1: 0.355, A2: 0.335, g: 1.14, gn: 1.25, hs: 1.3, hd: 1.1, gripY: 0.112, foot: 1.18, belly: 0 };
  const SKH = [0.53, 0.355, 0.265], SKF = [0.63, 0.46, 0.36], LEATH = [0.36, 0.23, 0.14], DARKL = [0.21, 0.145, 0.1], BRONZE = [0.66, 0.47, 0.24], IRON = [0.34, 0.33, 0.33], STEEL = [0.66, 0.66, 0.68], RED = [0.52, 0.1, 0.07], WOOD = [0.42, 0.28, 0.17], BONE = [0.78, 0.7, 0.56], HAIR = [0.1, 0.07, 0.055], BLOODC = [0.3, 0.05, 0.035];
  const MAUL = 1.02, BLADE = 1.0;
  let GEO = null;
  // a fighter's trunk, in the spine's space: ribs, the wedge of the back, the breast in two slabs, the belly's squares, the slope of the neck
  function trunkOf(P, o) {
    const S = G.GFX.S, g = P.g, w = P.shX, T = P.T, smin = S.smin, smax = S.smax, cut = o.cut, bl = P.belly || 0;
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.ell(x, y, z, 0, T * 0.66, -0.006, w * 0.8, T * 0.33, 0.118 * g);
      d = smin(d, S.ell(x, y, z, 0, T * 0.2, 0.004 + bl * 0.5, w * o.waist, T * 0.3, 0.096 * g + bl), 0.08);
      d = smin(d, S.ell(x, y, z, 0, -0.02, 0, w * o.waist * 1.06, 0.1, 0.104 * g), 0.06);
      d = smin(d, S.ell(ax, y, z, w * 0.72, T * 0.6, -0.034 * g, w * 0.27, T * 0.28, 0.07 * g), 0.05);
      d = smin(d, S.cone(ax, y, z, w * 0.1, T + 0.055, -0.022, w * 0.9, T * 0.9, -0.014, 0.05 * P.gn, 0.05 * g), 0.05);
      let p = S.ell(ax, y, z, w * 0.4, T * 0.765, 0.084 * g, w * 0.37, T * 0.13, 0.047 * g);
      p = smin(p, S.sph(ax, y, z, w * 0.8, T * 0.86, 0.042 * g, 0.048 * g), 0.05);
      d = smin(d, p, 0.014 / cut);
      for (let i = 0; i < 4; i++) d = smin(d, S.ell(ax, y, z, 0.037 * g, T * (0.52 - 0.132 * i), (0.088 - 0.002 * i) * g + bl * (i * 0.33), 0.034 * g, T * 0.058, 0.026 * g * cut), 0.011);
      for (let i = 0; i < 4; i++) d = smin(d, S.ell(ax, y, z, w * (0.68 - i * 0.035), T * (0.6 - 0.1 * i), (0.06 - i * 0.004) * g, 0.022 * g, T * 0.045, 0.032 * g * cut), 0.014);
      d = smin(d, S.ell(ax, y, z, w * 0.5, T * 0.14, 0.03 * g, 0.045 * g, T * 0.16, 0.062 * g), 0.03);
      d = smin(d, S.ell(ax, y, z, w * 0.47, T * 0.76, -0.09 * g, w * 0.33, T * 0.15, 0.038 * g), 0.028);
      d = smin(d, S.ell(ax, y, z, w * 0.3, T * 0.5, -0.098 * g, w * 0.16, T * 0.22, 0.03 * g), 0.025);
      d = smin(d, S.cap(ax, y, z, 0.034 * g, 0.02, -0.082 * g, 0.036 * g, T * 0.5, -0.1 * g, 0.027 * g), 0.02);
      d = smin(d, S.cap(x, y, z, 0, T * 0.86, -0.012, 0, T + 0.04, 0, 0.052 * P.gn), 0.04);
      d = smax(d, -S.cap(x, y, z, 0, T * 0.06, 0.142 * g + bl, 0, T * 0.84, 0.146 * g, 0.014 * g), 0.014);
      d = smax(d, -S.cap(x, y, z, 0, T * 0.1, -0.128 * g, 0, T * 0.84, -0.148 * g, 0.016 * g), 0.02);
      return smax(d, -S.sph(x, y, z, 0, T * 0.17, 0.118 * g + bl, 0.011), 0.008);
    };
  }
  const upperOf = (P) => { const S = G.GFX.S, g = P.g, L = P.A1, smin = S.smin; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0, 0, -L, 0, 0.045 * g, 0.036 * g);
    d = smin(d, S.ell(x, y, z, -0.012 * g, -0.035, 0.0, 0.066 * g, 0.1, 0.07 * g), 0.025);
    d = smin(d, S.ell(x, y, z, 0.004, -L * 0.56, 0.026 * g, 0.041 * g, L * 0.26, 0.036 * g), 0.014);
    d = smin(d, S.ell(x, y, z, -0.014 * g, -L * 0.46, -0.026 * g, 0.038 * g, L * 0.28, 0.034 * g), 0.014);
    d = smin(d, S.ell(x, y, z, 0.016 * g, -L * 0.42, -0.02 * g, 0.03 * g, L * 0.26, 0.032 * g), 0.014);
    return smin(d, S.sph(x, y, z, 0, -L, -0.006, 0.035 * g), 0.02); }; };
  const foreOf = (P) => { const S = G.GFX.S, g = P.g, L = P.A2, smin = S.smin; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0, 0, -L + 0.01, 0, 0.038 * g, 0.026 * g);
    d = smin(d, S.ell(x, y, z, -0.014 * g, -L * 0.22, 0.014 * g, 0.034 * g, L * 0.26, 0.034 * g), 0.016);
    d = smin(d, S.ell(x, y, z, 0.014 * g, -L * 0.28, 0.0, 0.032 * g, L * 0.28, 0.032 * g), 0.016);
    d = smin(d, S.ell(x, y, z, 0, -L + 0.018, 0, 0.032 * g, 0.03, 0.022 * g), 0.015);
    return smin(d, S.sph(x, y, z, 0, 0, -0.012, 0.033 * g), 0.016); }; };
  const thighOf = (P) => { const S = G.GFX.S, g = P.g, L = P.L1, smin = S.smin; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0.02, 0, 0, -L, 0.004, 0.078 * g, 0.046 * g);
    d = smin(d, S.ell(x, y, z, 0, -L * 0.4, 0.034 * g, 0.042 * g, L * 0.36, 0.044 * g), 0.018);
    for (const s of [-1, 1]) d = smin(d, S.ell(x, y, z, s * 0.034 * g, -L * (s < 0 ? 0.52 : 0.58), 0.022 * g, 0.034 * g, L * 0.3, 0.04 * g), 0.014);
    for (const s of [-1, 1]) d = smin(d, S.ell(x, y, z, s * 0.024 * g, -L * 0.5, -0.034 * g, 0.032 * g, L * 0.32, 0.036 * g), 0.014);
    return smin(d, S.sph(x, y, z, 0, -L, 0.01, 0.048 * g), 0.02); }; };
  const shinOf = (P) => { const S = G.GFX.S, g = P.g, L = P.L2, smin = S.smin; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0.004, 0, -L + 0.01, 0, 0.046 * g, 0.027 * g);
    d = smin(d, S.ell(x, y, z, -0.02 * g, -L * 0.28, -0.026 * g, 0.033 * g, L * 0.24, 0.04 * g), 0.014);
    d = smin(d, S.ell(x, y, z, 0.022 * g, -L * 0.33, -0.024 * g, 0.033 * g, L * 0.25, 0.04 * g), 0.014);
    d = smin(d, S.ell(x, y, z, 0, 0.004, 0.032 * g, 0.03 * g, 0.032, 0.02 * g), 0.016);
    return smin(d, S.sph(Math.abs(x), y, z, 0.024 * g * 0.8, -L + 0.004, 0, 0.021 * g), 0.014); }; };
  // a link of the chain, along z: a bar bent round, `a` half its length between the bends, r the bend, w the bar
  function linkGeo(a, r, w) {
    const n = 14, m = 6, pos = [], nor = [], idx = [], P = [];
    for (let i = 0; i < n; i++) { const t = i / n * 2 * PI, s = Math.sin(t), c = Math.cos(t); P.push([r * s, 0, (c > 0 ? a : -a) + r * c, s, c]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = P[i], h = j / m * 2 * PI, cs = Math.cos(h), sn = Math.sin(h); pos.push(q[0] + q[3] * cs * w, sn * w, q[2] + q[4] * cs * w); nor.push(q[3] * cs, sn, q[4] * cs); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const i2 = (i + 1) % n, j2 = (j + 1) % m, A = i * m + j, B = i2 * m + j, D = i * m + j2, E = i2 * m + j2; idx.push(A, D, B, B, D, E); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  // an iron weight from the belt: a ball with a seam about it, an eye, and the three links left on it, which trail behind as it goes to +z
  function weightParts() {
    const A = [new THREE.SphereGeometry(0.25, 18, 12), new THREE.TorusGeometry(0.245, 0.022, 6, 26), new THREE.TorusGeometry(0.07, 0.022, 6, 12)]; A[1].rotateX(PI / 2); A[2].rotateY(PI / 2); A[2].translate(0, 0, -0.29);
    for (let i = 0; i < 3; i++) { const g = new THREE.TorusGeometry(0.062, 0.019, 5, 12); g.scale(1, 1.35, 1); g.rotateX(PI / 2); if (i % 2) g.rotateZ(PI / 2); g.translate(0, 0, -0.41 - i * 0.12); A.push(g); } return A.map((g) => ({ g, m: 'iron' }));
  }
  // (the blade, the guard, the grip, the ring: also what flies, combat.js projMesh by its name fpknife)
  function knifeParts(k) {
    const Z = [[0.05, 0.014], [0.12, 0.021], [0.2, 0.031], [0.26, 0.026], [0.34, 0]], P = [], t = (z, w) => 0.007 * (1 - 0.6 * (z - 0.05) / 0.29) * (w || z < 0.1 ? 1 : 0.1); for (let i = 0; i < Z.length - 1; i++) for (const s of [1, -1]) for (const q of [1, -1]) { const [z0, w0] = Z[i], [z1, w1] = Z[i + 1], a = [0, q * t(z0, w0), z0], b = [s * w0, 0, z0], c = [s * w1, 0, z1], d = [0, q * t(z1, w1), z1], f = s * q > 0 ? [b, a, d, b, d, c] : [a, b, d, d, b, c]; for (const v of f) P.push(v[1] * k, v[0] * k, v[2] * k); }
    const b = new THREE.BufferGeometry(); for (let i = 0; i < P.length; i += 9) { const e = [0, 1, 2].map((j) => P.slice(i + j * 3, i + j * 3 + 3)), u = e[1].map((v, j) => v - e[0][j]), v = e[2].map((q, j) => q - e[0][j]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (e[0][0] + e[1][0] + e[2][0]) < 0) for (let j = 0; j < 3; j++) { const q = P[i + 3 + j]; P[i + 3 + j] = P[i + 6 + j]; P[i + 6 + j] = q; } }
    b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); b.computeVertexNormals();
    const g = new THREE.BoxGeometry(0.014 * k, 0.062 * k, 0.014 * k); g.translate(0, 0, 0.048 * k); const h = new THREE.CylinderGeometry(0.0105 * k, 0.0125 * k, 0.12 * k, 7); h.rotateX(PI / 2); h.translate(0, 0, -0.015 * k); const r = new THREE.TorusGeometry(0.019 * k, 0.0048 * k, 5, 10); r.rotateY(PI / 2); r.translate(0, 0, -0.093 * k); return [b, g, h, r];
  }
  function geo() {
    if (GEO) return GEO;
    const H = HB(), S = G.GFX.S, { paint, sheet, xf, cmerge, hue, fbm, vn, flipX } = H, sculpt = (f, a, b, c, col, k) => H.sculpt(f, a, b, c * 1.28, col, k), smin = S.smin, smax = S.smax, Gm = {};
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n, o) => new THREE.CylinderGeometry(a, b, h, n || 10, 1, !!o), tor = (R, r, n, m, arc) => new THREE.TorusGeometry(R, r, n || 6, m || 16, arc || PI * 2);
    // a throwing knife, its point to +z: a leaf of steel with a ridge down it, a small guard, a wrapped grip, a ring
    const knifeGeo = (k, st, br, le) => { const [b, g, h, r] = knifeParts(k); return cmerge([paint(b, st, 10), paint(g, br, 10), paint(h, le, 10), paint(r, st, 10)]); };
    // skin: weathered, redder where the blood is near, dust on what faces up, old scars pale across it
    const skin = (c, seed, scars, dirtY) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 16 + seed, y * 16, z * 16), m = fbm(x * 60, y * 60 + seed, z * 60), k = 0.82 + 0.3 * n + 0.1 * (m - 0.5), r = vn(x * 7 + seed, y * 7, z * 7);
      o[0] = c[0] * k * (1 + 0.08 * r); o[1] = c[1] * k * (1 - 0.06 * r); o[2] = c[2] * k * (1 - 0.08 * r);
      for (const q of scars || []) { const d = S.cap(x, y, z, q[0], q[1], q[2], q[3], q[4], q[5], 0) ; if (d < q[6]) { const e = 1 - d / q[6]; o[0] = lerp(o[0], 0.74, e * 0.7); o[1] = lerp(o[1], 0.46, e * 0.7); o[2] = lerp(o[2], 0.4, e * 0.7); } }
      const du = c01(ny * 0.5 + (dirtY !== undefined ? (dirtY - y) * 2.2 : 0)) * 0.5 * n; o[0] = lerp(o[0], 0.5, du); o[1] = lerp(o[1], 0.4, du); o[2] = lerp(o[2], 0.27, du);
    };
    // metal: worn bright along what stands out, dark in the hollows, scratches
    const metal = (c, seed, bright) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 22 + seed, y * 22, z * 22), s = vn(x * 140, y * 18 + seed, z * 140) > 0.82 ? 0.14 : 0, k = 0.62 + 0.55 * n + s + (bright || 0); for (let i = 0; i < 3; i++) o[i] = Math.min(1, c[i] * k); if (n < 0.36) { o[0] = lerp(o[0], 0.24, 0.5); o[1] = lerp(o[1], 0.15, 0.5); o[2] = lerp(o[2], 0.09, 0.5); } };
    const leath = (c, seed) => hue(c, 0.24, 24, seed, (x, y, z, n) => (n - 0.62) * 1.2);
    const body = (q, P, K, sk, sc) => {
      const tr = trunkOf(P, K), T = P.T, w = P.shX, g = P.g;
      Gm[q + 'trunk'] = sculpt(tr, [-w - 0.14, -0.15, -0.27], [w + 0.14, T + 0.14, 0.29], q === 'h' ? 0.0168 : 0.0145, skin(sk, q === 'h' ? 3 : 41, sc), 5);
      Gm[q + 'seat'] = sculpt((x, y, z) => H.pelvisFn(P)(x, y, z) - 0.006, [-0.34, -0.22, -0.26], [0.34, 0.24, 0.26], 0.026, hue(RED, 0.25, 14, 4), 6);
      Gm[q + 'up'] = sculpt(upperOf(P), [-0.17, -P.A1 - 0.08, -0.16], [0.16, 0.12, 0.16], 0.0132, skin(sk, 7), 6);
      Gm[q + 'fo'] = sculpt(foreOf(P), [-0.11, -P.A2 - 0.04, -0.11], [0.11, 0.09, 0.11], 0.0122, skin(sk, 9), 6);
      Gm[q + 'th'] = sculpt(thighOf(P), [-0.18, -P.L1 - 0.08, -0.17], [0.18, 0.12, 0.17], 0.0158, skin(sk, 11, null, -0.2), 6);
      Gm[q + 'sh'] = sculpt(shinOf(P), [-0.12, -P.L2 - 0.04, -0.14], [0.12, 0.08, 0.12], 0.0142, skin(sk, 13, null, -0.1), 6);
      Gm[q + 'hand'] = sculpt((x, y, z) => smin(H.handFn(P, H.HAND.grip, [0.9, 0.6])(x, y, z), S.cone(x, y, z, 0, 0.03, 0, 0, -0.03, 0, 0.03 * g, 0.028 * g), 0.015), [-0.1, -0.3, -0.12], [0.15, 0.06, 0.13], 0.0105, skin(sk, 15), 12);
      // boots of hide laced to the calf: the toes bare
      const ft = H.footFn(P, true);
      Gm[q + 'foot'] = sculpt(ft, [-0.1, -P.ank - 0.02, -0.13], [0.1, 0.06, 0.28], 0.0105, skin(sk, 17, null, 0.2), 8);
      Gm[q + 'sand'] = sculpt((x, y, z) => { const f = ft(x, y, z); let d = smax(f - 0.015, y + P.ank - 0.014, 0.004); for (const [zz, ww] of [[0.1 * P.foot, 0.013], [0.045 * P.foot, 0.014], [-0.04, 0.02]]) d = smin(d, smax(f - 0.011, Math.abs(z - zz - (y + P.ank) * 0.25) - ww, 0.003), 0.004); return smin(d, smax(S.cone(x, y, z, 0, 0.05, 0, 0, -0.03, 0, 0.046 * g, 0.044 * g), Math.abs(y - 0.012) - 0.035, 0.003), 0.004); }, [-0.12, -P.ank - 0.03, -0.14], [0.12, 0.07, 0.29], 0.0125, leath(DARKL, 18), 10);
      // the broad belt, its plates and studs, the strips of the kilt under it
      const at = (a, r) => [Math.sin(a) * r * w * 1.02, Math.cos(a) * r * 0.137 * g];
      Gm[q + 'belt'] = sculpt((x, y, z) => { const t = tr(x, y, z); let d = smax(smax(t - 0.022, -(t + 0.024), 0.003), Math.abs(y - 0.015) - 0.062, 0.006); return smin(d, smax(smax(t - 0.032, -(t + 0.01), 0.003), Math.abs(Math.abs(y - 0.015) - 0.052) - 0.012, 0.003), 0.003); }, [-w - 0.08, -0.1, -0.27], [w + 0.08, 0.12, 0.27], 0.0165, leath(LEATH, 6), 8);
      const plates = []; for (let i = -3; i <= 3; i++) { const a = i * 0.36, [px, pz] = at(a, K.waist * 1.17); plates.push(xf(box(0.062, 0.095, 0.014), [px, 0.015, pz + 0.012], [0, a * 0.95, 0])); plates.push(xf(new THREE.SphereGeometry(0.016, 8, 5), [px, 0.015, pz + 0.022])); }
      Gm[q + 'plates'] = paint(cmerge(plates), metal(BRONZE, 8, 0.1), 8);
      const strip = (a0, a1, n, seed) => { const L = []; for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + 0.5) / n), wd = Math.abs(a1 - a0) / n * 0.46, ln = 0.27 + 0.025 * Math.sin(i * 2.3 + seed), R0 = K.waist * 1.14, R1 = K.waist * 1.14 + 0.2; L.push(paint(sheet((u, v, o) => { const q2 = a + (u - 0.5) * 2 * wd, r = lerp(R0, R1, v), [px, pz] = at(q2, r); o[0] = px; o[1] = -0.02 - v * ln * (1 - 0.12 * Math.pow(Math.abs(u - 0.5) * 2, 2)); o[2] = pz; }, 2, 4, 0.011), leath(LEATH, seed + i), 9)); const [bx, bz] = at(a, R1 + 0.02); L.push(paint(xf(new THREE.SphereGeometry(0.014, 6, 5), [bx, -0.02 - ln * 0.86, bz]), metal(BRONZE, i, 0.15), 8)); } return cmerge(L); };
      Gm[q + 'kFR'] = strip(-0.16, -1.5, 4, 1); Gm[q + 'kFL'] = strip(0.16, 1.5, 4, 2); Gm[q + 'kBR'] = strip(-1.62, -3.0, 4, 3); Gm[q + 'kBL'] = strip(1.62, 3.0, 4, 4);
      // the loincloth before and behind, its hem torn
      const loin = (f, ln, wd, seed) => paint(sheet((u, v, o) => { const s = (u - 0.5) * 2, tear = v > 0.9 ? 0.03 * vn(u * 9, seed, 3) : 0; o[0] = s * wd * (1 + 0.15 * v) + 0.01 * Math.sin(v * 9 + seed); o[1] = -0.03 - ln * v + tear; o[2] = f * ((0.128 * g + 0.035) * (1 - 0.18 * s * s) + 0.05 * v + 0.012 * Math.sin(s * 7 + seed) * v); }, 8, 7, 0.008), (x, y, z, nx, ny, nz, o) => { hue(RED, 0.3, 12, seed)(x, y, z, nx, ny, nz, o); const e = c01((-y - ln * 0.72) * 5), b = Math.abs(Math.abs(x) - wd * 0.72) < 0.012 ? 0.5 : 0; o[0] = lerp(lerp(o[0], 0.7, b), 0.3, e * 0.7); o[1] = lerp(lerp(o[1], 0.5, b), 0.22, e * 0.7); o[2] = lerp(lerp(o[2], 0.25, b), 0.14, e * 0.7); }, 6);
      Gm[q + 'lf'] = loin(1, 0.5, 0.085, 2); Gm[q + 'lb'] = loin(-1, 0.44, 0.1, 5);
      // the iron on the wrist the chain is fast to: a shackle with its hinge and its eye
      Gm[q + 'irons'] = paint(cmerge([xf(cyl(0.064 * g * 0.84, 0.062 * g * 0.84, 0.085, 12), [0, -P.A2 + 0.065, 0]), xf(tor(0.055 * g, 0.009, 5, 14), [0, -P.A2 + 0.105, 0], [PI / 2, 0, 0]), xf(tor(0.053 * g, 0.009, 5, 14), [0, -P.A2 + 0.025, 0], [PI / 2, 0, 0]), xf(box(0.022, 0.07, 0.03), [0.054 * g, -P.A2 + 0.065, 0]), xf(tor(0.03, 0.01, 6, 12), [-0.078 * g, -P.A2 + 0.065, 0], [PI / 2, 0, 0])]), metal(IRON, 21), 8);
      // the head: a broken nose, a heavy jaw, cropped hair; scars
      const k = P.hd, hf = H.headFn(P, {});
      Gm[q + 'head'] = sculpt((x, y, z) => { let d = smin(hf(x, y, z), S.ell(Math.abs(x), y, z, 0.046 * k, 0.118 * k, 0.03 * k, 0.018 * k, 0.03 * k, 0.03 * k), 0.02); d = smin(d, S.cap(Math.abs(x), y, z, 0.012 * k, 0.196 * k, 0.088 * k, 0.044 * k, 0.203 * k, 0.07 * k, 0.011 * k), 0.008); return q === 'h' ? smin(d, S.ell(x, y, z, 0, 0.088 * k, 0.062 * k, 0.046 * k, 0.036 * k, 0.036 * k), 0.014) : d; }, [-0.14, -0.09, -0.17], [0.14, 0.35, 0.16], 0.0098, (x, y, z, nx, ny, nz, o) => {
        skin(sk, 23, [[0.05 * k, 0.24 * k, 0.07 * k, 0.03 * k, 0.11 * k, 0.1 * k, 0.006]])(x, y, z, nx, ny, nz, o);
        const beard = q === 'h' && y < 0.128 * k && y > 0.03 * k && z > 0.0, crop = y > 0.215 * k + Math.max(0, z) * 0.35 || (y > 0.15 * k && z < -0.03 * k); if (beard || crop) { const n = vn(x * 160, y * 160, z * 160), e = (q === 'f' ? 0.85 : 0.72) * (0.6 + 0.5 * n); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], HAIR[i], c01(e)); }
        if (Math.hypot(Math.abs(x) - 0.031 * k, y - 0.174 * k) < 0.02 * k && z > 0.05) { o[0] *= 0.5; o[1] *= 0.42; o[2] *= 0.4; } if (Math.abs(y - 0.12 * k) < 0.006 && Math.abs(x) < 0.026 && z > 0.07) { o[0] *= 0.45; o[1] *= 0.3; o[2] *= 0.3; }
      }, 12);
    };
    body('h', PH, { waist: 0.66, cut: 0.9 }, SKH, [[-0.2, 0.52, 0.18, 0.1, 0.36, 0.2, 0.011], [0.08, 0.2, 0.2, 0.2, 0.1, 0.16, 0.009], [0.1, 0.5, -0.2, -0.16, 0.3, -0.19, 0.012], [-0.05, 0.56, -0.2, -0.22, 0.42, -0.18, 0.01]]);
    body('f', PF, { waist: 0.6, cut: 1.15 }, SKF, [[0.14, 0.5, 0.15, 0.02, 0.28, 0.13, 0.008], [-0.15, 0.36, -0.13, 0.08, 0.2, -0.13, 0.008]]);
    Gm.eye = new THREE.SphereGeometry(1, 8, 6);
    // ---- the heavy one's gear
    { const P = PH, k = P.hd, g = P.g, T = P.T, tr = trunkOf(P, { waist: 0.66, cut: 0.9 });
      // the helm: a deep bowl, a broad brim dipping before and behind, a visor of two grilles, cheek plates to the collar, a tall fin
      const bowl = (x, y, z, e) => S.ell(x, y, z, 0, 0.205 * k, -0.008, 0.102 * k + e, 0.112 * k + e, 0.122 * k + e);
      Gm.helmH = sculpt((x, y, z) => {
        const ax = Math.abs(x); let d = smin(bowl(x, y, z, 0.004), S.cone(x, y, z, 0, 0.17 * k, 0.006, 0, 0.035 * k, 0.012, 0.106 * k, 0.118 * k), 0.02);
        d = smax(d, 0.03 * k - y, 0.005);
        for (const s of [1]) { const wy = y - 0.165 * k; d = smax(d, -S.ell(ax, wy, z, 0.047 * k, 0, 0.125 * k, 0.034 * k, 0.03 * k, 0.05 * k) * s, 0.004); }
        const r = Math.hypot(x / 1.0, z / 1.16), by = 0.222 * k - 0.05 * Math.pow(Math.abs(z) / 0.2, 2) * (z > 0 ? 0.5 : 1.3) + 0.02 * (ax / 0.2);
        d = smin(d, smax(Math.abs(y - by) - 0.011, r - 0.2 * k, 0.005), 0.012);
        d = smin(d, smax(Math.abs(Math.hypot(r - 0.198 * k, y - by)) - 0.015, 0, 0.001), 0.004);
        d = smin(d, S.cap(x, y, z, 0, 0.05 * k, 0.128 * k, 0, 0.215 * k, 0.126 * k, 0.012), 0.008);
        for (let i = 0; i < 5; i++) d = smin(d, S.sph(ax, y, z, 0.086 * k - i * 0.006, (0.055 + i * 0.001) * k, 0.055 * k + i * 0.016, 0.0075), 0.003);
        const fy = (y - 0.3 * k), arch = Math.hypot(z + 0.01, fy * 1.15 + 0.1) ;
        d = smin(d, smax(smax(Math.abs(x) - 0.011, arch - 0.205 * k, 0.006), 0.085 * k - arch + (y < 0.26 * k ? 0.2 : 0), 0.006), 0.01);
        return d;
      }, [-0.26, 0.0, -0.28], [0.26, 0.46, 0.28], 0.0106, (x, y, z, nx, ny, nz, o) => { metal(BRONZE, 31, 0.08)(x, y, z, nx, ny, nz, o); if (S.ell(Math.abs(x), y - 0.165 * k, z, 0.047 * k, 0, 0.125 * k, 0.034 * k, 0.03 * k, 0.05 * k) < 0.004) { o[0] = 0.07; o[1] = 0.05; o[2] = 0.04; } }, 9);
      // (the grilles: bars let into the eyes of the visor)
      const bars = []; for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { bars.push(xf(cyl(0.0042, 0.0042, 0.07 * k, 5), [s * 0.047 * k + i * 0.014 * k, 0.165 * k, 0.118 * k - Math.abs(s * 0.047 * k + i * 0.014 * k) * 0.32])); } for (const s of [-1, 1]) for (const j of [-1, 1]) bars.push(xf(cyl(0.0042, 0.0042, 0.07 * k, 5), [s * 0.047 * k, (0.165 + j * 0.013) * k, 0.106 * k], [0, s * 0.33, PI / 2]));
      Gm.grille = paint(cmerge(bars), metal(IRON, 32, 0.15), 12);
      // (the fin's brush: short stiff hair along it)
      Gm.brush = paint(cmerge(Array.from({ length: 15 }, (_, i) => { const a = lerp(-1.15, 1.25, i / 14), R = 0.2 * k; return xf(new THREE.ConeGeometry(0.02, 0.085, 5), [0, (0.3 * k - 0.1) + Math.cos(a) * (R + 0.02) / 1.05 + 0.005, -0.01 + Math.sin(a) * (R + 0.022)], [a, 0, 0], [0.75, 1, 1.25]); })), (x, y, z, nx, ny, nz, o) => { const n = vn(x * 200, y * 30, z * 90); o[0] = 0.5 * (0.6 + 0.6 * n); o[1] = 0.09 * (0.6 + 0.6 * n); o[2] = 0.06 * (0.6 + 0.6 * n); }, 8);
      // the plate on his left shoulder, its high rim beside the neck; the jointed sleeve on his right arm
      const dl = upperOf(P);
      Gm.pauld = flipX(sculpt((x, y, z) => { const u = dl(x, y, z); let d = smax(u - 0.032, -(u + 0.014), 0.003); d = smax(d, -0.13 - y, 0.006); d = smax(d, x - 0.045, 0.006); for (const yy of [-0.03, -0.085, -0.128]) d = smin(d, smax(u - 0.04, Math.abs(y - yy) - 0.008, 0.003) + Math.max(0, x - 0.04), 0.004); d = smin(d, smax(Math.abs(S.sph(x, y, z, 0.0, 0.0, 0, 0.15)) - 0.008, Math.max(Math.abs(x - 0.03) - 0.05, 0.05 - y, Math.abs(z) - 0.1), 0.006), 0.01); return d; }, [-0.19, -0.16, -0.18], [0.13, 0.18, 0.18], 0.0115, metal(BRONZE, 33, 0.06), 8));
      const seg1 = (fn, y0, y1, n, e) => (x, y, z) => { const u = fn(x, y, z), t = (y0 - y) / (y0 - y1) * n, f = t - Math.floor(t); let d = smax(u - e - 0.016 * f, -(u + 0.018), 0.003); return smax(smax(d, y - y0, 0.004), y1 - y, 0.004); };
      Gm.manU = sculpt(seg1(dl, -0.1, -P.A1 + 0.03, 5, 0.012), [-0.16, -P.A1, -0.16], [0.16, -0.06, 0.16], 0.0098, metal(IRON, 34, 0.12), 8);
      Gm.manF = sculpt(seg1(foreOf(P), -0.03, -P.A2 + 0.1, 5, 0.012), [-0.13, -P.A2 + 0.06, -0.13], [0.13, 0.0, 0.13], 0.0095, metal(IRON, 35, 0.12), 8);
      // greaves to over the knee, bound behind with straps
      const sf = shinOf(P);
      Gm.greH = sculpt((x, y, z) => { const u = sf(x, y, z); let d = smax(u - 0.024, -(u + 0.016), 0.003); d = smax(d, -0.012 - z - c01((y + 0.1) * 4) * 0.01, 0.006); d = smax(d, -P.L2 + 0.05 - y, 0.005); d = smin(d, S.ell(x, y, z, 0, 0.012, 0.045 * g, 0.056 * g, 0.066, 0.03 * g), 0.008); d = smin(d, S.cap(x, y, z, 0, -0.05, 0.066 * g, 0, -P.L2 + 0.08, 0.044 * g, 0.008), 0.008); return d; }, [-0.14, -P.L2, -0.06], [0.14, 0.11, 0.17], 0.0102, metal(BRONZE, 36, 0.06), 8);
      Gm.greHs = sculpt((x, y, z) => { const u = sf(x, y, z); let d = 9; for (const yy of [-0.09, -0.2, -0.32]) d = Math.min(d, smax(smax(u - 0.015, -(u + 0.02), 0.002), Math.abs(y - yy) - 0.017, 0.003)); return d; }, [-0.13, -P.L2, -0.16], [0.13, 0, 0.13], 0.0105, leath(DARKL, 37), 10);
      // the harness: two straps crossed over the back and breast, a ring of iron where they meet, studs
      Gm.harnH = sculpt((x, y, z) => { const t = tr(x, y, z), q1 = (x * 0.74 + (y - T * 0.47) * 0.67), q2 = (x * 0.74 - (y - T * 0.47) * 0.67); let d = smax(smax(t - 0.018, -(t + 0.024), 0.002), Math.abs(q1) - 0.032, 0.004); d = smin(d, smax(smax(t - 0.022, -(t + 0.022), 0.002), Math.abs(q2) - 0.032, 0.004), 0.003); return smax(d, 0.06 - y, 0.004); }, [-0.47, 0.02, -0.27], [0.47, T + 0.14, 0.3], 0.0165, leath(DARKL, 38), 9);
      Gm.ringH = paint(cmerge([xf(tor(0.058, 0.014, 7, 18), [0, T * 0.47, 0.117 * g + 0.026]), xf(tor(0.058, 0.014, 7, 18), [0, T * 0.47, -0.135 * g - 0.022])]), metal(IRON, 39, 0.12), 8);
      // the shield: a tall curved board, its face painted and hacked, rim and boss of bronze (its middle at the origin, its face to +z)
      const SW = 0.33, SH = 0.56, cv = (x) => -Math.pow(Math.abs(x) / SW, 2) * 0.13;
      Gm.shield = paint(sheet((u, v, o) => { const x = (0.5 - u) * 2 * SW; o[0] = x; o[1] = (0.5 - v) * 2 * SH; o[2] = cv(x); }, 14, 18, 0.024), (x, y, z, nx, ny, nz, o) => {
        const n = fbm(x * 14, y * 14, 5), gr = vn(x * 90, y * 7, 2); if (nz < -0.2) { for (let i = 0; i < 3; i++) o[i] = WOOD[i] * (0.7 + 0.5 * gr); return; }
        const edge = Math.abs(x) > SW - 0.055 || Math.abs(y) > SH - 0.06;
        const c = edge ? [0.2, 0.12, 0.08] : [0.66, 0.085, 0.045]; const hack = Math.abs(Math.sin(x * 31 + y * 23 + 4 * vn(x * 5, y * 5, 1))) < 0.05 && n > 0.45, bare = n > 0.66; for (let i = 0; i < 3; i++) o[i] = hack || bare ? WOOD[i] * (0.8 + 0.5 * gr) : c[i] * (0.65 + 0.6 * n);
      }, 4);
      const rim = []; const ed = (fn, n, r) => { for (let i = 0; i < n; i++) { const A = fn(i / n), B = fn((i + 1) / n), m = new THREE.Vector3((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2), d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L = d.length(), c = cyl(r, r, L * 1.12, 6); c.applyMatrix4(new THREE.Matrix4().compose(m, new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new THREE.Vector3(1, 1, 1))); rim.push(c); } };
      for (const s of [-1, 1]) { ed((t) => [s * SW, (t - 0.5) * 2 * SH, cv(SW) - 0.012], 3, 0.021); ed((t) => [(t - 0.5) * 2 * SW, s * SH, cv((t - 0.5) * 2 * SW) - 0.012], 10, 0.021); }
      rim.push(xf(new THREE.SphereGeometry(0.088, 16, 8, 0, PI * 2, 0, PI / 2), [0, 0, 0.0], [PI / 2, 0, 0], [1, 1, 0.9]), xf(cyl(0.125, 0.13, 0.016, 18), [0, 0, 0.0], [PI / 2, 0, 0]), xf(box(0.05, SH * 1.9, 0.02), [0, 0, -0.002])); for (const s of [-1, 1]) for (const yy of [-0.42, -0.2, 0.2, 0.42]) rim.push(xf(new THREE.SphereGeometry(0.019, 7, 5), [s * 0.22, yy, cv(0.22) + 0.006]));
      rim.push(xf(new THREE.ConeGeometry(0.03, 0.1, 8), [0, 0, 0.11], [PI / 2, 0, 0]));
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let i = 0; i < 4; i++) { const a = 0.5 + i * 0.27, L = 0.2 - i * 0.012, r0 = 0.15 + i * 0.012, cx = Math.cos(a) * (r0 + L / 2), cy = Math.sin(a) * (r0 + L / 2) * 1.15; rim.push(xf(new THREE.ConeGeometry(0.02, L, 4), [sx * cx, sy * cy, cv(cx) + 0.008], [0, 0, sx * sy * a - sx * sy * PI / 2 + (sy < 0 ? PI : 0)], [1, 1, 0.5])); }
      Gm.shRim = paint(cmerge(rim), metal(BRONZE, 42, 0.1), 7);
      // the maul: the grip at the origin, the haft along z; an iron head bound with straps, its two faces studded
      const hx = (x) => x, hd = [xf(box(0.19, 0.19, 0.42), [0, 0, 0], [0, PI / 2, 0]), xf(box(0.225, 0.225, 0.06), [0.17, 0, 0], [0, PI / 2, 0]), xf(box(0.225, 0.225, 0.06), [-0.17, 0, 0], [0, PI / 2, 0]), xf(box(0.205, 0.205, 0.05), [0, 0, 0], [0, PI / 2, 0])]; for (const s of [-1, 1]) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) hd.push(xf(new THREE.ConeGeometry(0.03, 0.05, 4), [s * 0.225, a * 0.068, b * 0.068], [0, PI / 4, -s * PI / 2]));
      hd.push(xf(new THREE.ConeGeometry(0.045, 0.17, 6), [0, 0, 0.17], [PI / 2, 0, 0])); void hx;
      Gm.maulHd = paint(cmerge(hd.map((q) => xf(q, [0, 0, MAUL]))), (x, y, z, nx, ny, nz, o) => { metal(IRON, 43, 0.05)(x, y, z, nx, ny, nz, o); if (Math.abs(x) > 0.2 && vn(x * 14, y * 14, z * 14) > 0.5) { o[0] = lerp(o[0], BLOODC[0], 0.6); o[1] = lerp(o[1], BLOODC[1], 0.6); o[2] = lerp(o[2], BLOODC[2], 0.6); } }, 6);
      const hf2 = [xf(cyl(0.03, 0.034, MAUL + 0.38, 9), [0, 0, (MAUL - 0.38) / 2], [PI / 2, 0, 0]), xf(cyl(0.045, 0.045, 0.05, 9), [0, 0, -0.38], [PI / 2, 0, 0])]; for (let i = 0; i < 9; i++) hf2.push(xf(tor(0.033, 0.006, 4, 10), [0, 0, -0.16 + i * 0.04]));
      for (const s of [-1, 1]) hf2.push(xf(box(0.012, 0.05, 0.3), [s * 0.036, 0, MAUL - 0.22]));
      Gm.maulHf = paint(cmerge(hf2), (x, y, z, nx, ny, nz, o) => { if (Math.abs(z) < 0.2) leath(DARKL, 44)(x, y, z, nx, ny, nz, o); else if (z > MAUL - 0.38 && Math.abs(x) > 0.029 || z < -0.34) metal(IRON, 45)(x, y, z, nx, ny, nz, o); else hue(WOOD, 0.3, 9, 46)(x, y, z, nx, ny, nz, o); }, 6);
    }
    // ---- the quick one's gear
    { const P = PF, k = P.hd, g = P.g, T = P.T, tr = trunkOf(P, { waist: 0.6, cut: 1.15 }), hf = H.headFn(P, {});
      // the mask: a man's face in steel, still; a skull cap of the same with a ridge, a socket for the tail
      Gm.maskF = sculpt((x, y, z) => {
        const ax = Math.abs(x), u = hf(x, y, z); let d = u - 0.0125;
        d = smin(d, S.ell(x, y, z, 0, 0.205 * k, -0.014, 0.094 * k, 0.103 * k, 0.115 * k), 0.008);
        d = smax(d, 0.06 * k - y + (z < 0 ? 0.02 : 0), 0.005);
        d = smin(d, smax(u - 0.021, smax(Math.abs(y - 0.212 * k - 0.1 * ax) - 0.008, -z, 0.003), 0.003), 0.004);
        d = smin(d, S.cap(x, y, z, 0, 0.215 * k, 0.1 * k, 0, 0.313 * k, -0.02, 0.011), 0.008); d = smin(d, S.cap(x, y, z, 0, 0.313 * k, -0.02, 0, 0.24 * k, -0.118 * k, 0.011), 0.008);
        d = smin(d, S.cone(x, y, z, 0, 0.3 * k, -0.05, 0, 0.38 * k, -0.095, 0.02, 0.017), 0.008);
        for (const yy of [0.1, 0.15]) d = smin(d, S.sph(ax, y, z, 0.083 * k, yy * k, 0.0, 0.009), 0.003);
        d = smax(d, -S.ell(ax, y - 0.1 * (ax - 0.032 * k), z, 0.032 * k, 0.173 * k, 0.112 * k, 0.019 * k, 0.0085 * k, 0.03), 0.002);
        return smax(d, -S.box(x, y, z, 0, 0.12 * k, 0.125 * k, 0.02 * k, 0.0035, 0.022, 0.001), 0.001);
      }, [-0.15, 0.0, -0.18], [0.15, 0.46, 0.17], 0.0068, (x, y, z, nx, ny, nz, o) => { metal(STEEL, 51, 0.06)(x, y, z, nx, ny, nz, o); const d = Math.abs(Math.abs(x) - 0.032 * k); if (S.ell(Math.abs(x), y - 0.1 * (Math.abs(x) - 0.032 * k), z, 0.032 * k, 0.173 * k, 0.112 * k, 0.019 * k, 0.0085 * k, 0.03) < 0.003 || (Math.abs(y - 0.12 * k) < 0.005 && Math.abs(x) < 0.02 * k && z > 0.07)) { o[0] = 0.05; o[1] = 0.04; o[2] = 0.035; return; } if (z > 0.07 && y < 0.166 * k && y > 0.1 * k && d < 0.007) { o[0] = 0.28; o[1] = 0.07; o[2] = 0.05; } }, 10);
      const hair = (seed, n, r0, r1, L) => paint(cmerge(Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI + seed, r = 0.55 + 0.45 * ((i * 0.618) % 1); return xf(new THREE.CylinderGeometry(0.012, 0.009, L * 1.06, 4), [Math.sin(a) * r * (r0 + r1) / 2, -L / 2, Math.cos(a) * r * (r0 + r1) / 2], [Math.cos(a) * r * (r1 - r0) / L * -1, 0, Math.sin(a) * r * (r1 - r0) / L]); })), (x, y, z, nx, ny, nz, o) => { const n = vn(x * 120, y * 5, z * 120); o[0] = 0.5 * (0.45 + 0.8 * n); o[1] = 0.07 * (0.45 + 0.8 * n); o[2] = 0.05 * (0.45 + 0.8 * n); }, 6);
      Gm.tail0 = hair(0.1, 14, 0.014, 0.036, 0.16); Gm.tail1 = hair(0.7, 14, 0.036, 0.04, 0.17); Gm.tail2 = hair(1.3, 12, 0.04, 0.014, 0.2);
      // wraps on the forearms and shins, a strap with six knives across the breast, a small plate over the right shoulder
      const wrap = (fn, y0, y1, e, n) => (x, y, z) => { const u = fn(x, y, z), a = Math.atan2(x, z), b = Math.abs(((y / n + a / (2 * PI)) % 1 + 1) % 1 - 0.5) * 2; return smax(smax(smax(u - e - 0.007 * Math.pow(b, 0.5), -(u + 0.018), 0.002), y - y0, 0.003), y1 - y, 0.003); };
      Gm.wrapF = sculpt(wrap(foreOf(P), -0.05, -P.A2 + 0.01, 0.006, 0.05), [-0.1, -P.A2, -0.1], [0.1, 0, 0.1], 0.0086, hue([0.52, 0.43, 0.31], 0.3, 24, 52), 9);
      Gm.wrapS = sculpt(wrap(shinOf(P), -0.06, -P.L2 + 0.02, 0.007, 0.06), [-0.11, -P.L2, -0.12], [0.11, 0, 0.11], 0.0095, hue([0.48, 0.38, 0.27], 0.3, 24, 53), 9);
      const sx = (y) => lerp(-0.19, 0.17, c01(y / (T * 0.95)));
      Gm.bando = sculpt((x, y, z) => { const t = tr(x, y, z); return smax(smax(smax(t - 0.018, -(t + 0.024), 0.002), Math.abs(x - sx(y)) * 0.86 - 0.035, 0.004), 0.03 - y, 0.004); }, [-0.3, 0.0, -0.22], [0.3, T + 0.1, 0.23], 0.0145, leath(DARKL, 54), 9);
      const kn = []; for (let i = 0; i < 6; i++) { const y = T * (0.16 + i * 0.115), x = sx(y); let z = 0.3; while (tr(x, y, z) > 0.018 && z > 0) z -= 0.004; kn.push(xf(box(0.022, 0.085, 0.008), [x, y - 0.02, z + 0.006], [0, x * 1.4, 0.5]), xf(cyl(0.009, 0.01, 0.065, 6), [x - 0.034, y + 0.045, z + 0.01], [0, 0, 0.5]), xf(new THREE.SphereGeometry(0.013, 6, 5), [x - 0.052, y + 0.078, z + 0.01])); }
      Gm.knives = paint(cmerge(kn), metal(STEEL, 55, 0.05), 10);
      const dl = upperOf(P); Gm.spauld = sculpt((x, y, z) => { const u = dl(x, y, z); let d = smax(u - 0.026, -(u + 0.014), 0.003); d = smax(smax(d, -0.1 - y, 0.006), x - 0.035, 0.006); for (const yy of [-0.045, -0.096]) d = smin(d, smax(u - 0.033, Math.abs(y - yy) - 0.007, 0.003) + Math.max(0, x - 0.03), 0.004); return d; }, [-0.15, -0.13, -0.14], [0.1, 0.12, 0.14], 0.0098, metal(STEEL, 56), 8);
      // a hooked sword: the grip at the origin, its way along z, the edge turning forward (+y)
      const cz = 0.42, cy = -0.62, R = 0.72;
      Gm.sword = sculpt((x, y, z) => { const r = Math.hypot(z - cz, y - cy), a = Math.atan2(z - cz, y - cy), u = c01((a + 0.62) / 1.5), wd = 0.03 + 0.022 * Math.sin(u * PI) - 0.034 * Math.pow(u, 5), e = Math.abs(r - R - 0.012 * u); let d = Math.max(e - wd, Math.abs(x) - 0.011 * (1 - 0.75 * c01(e / 0.055)), (-0.62 - a) * R, (a - 0.9) * R); d = smin(d, S.box(x, y, z, 0, 0, 0.085, 0.03, 0.05, 0.013, 0.008), 0.006); return d; }, [-0.045, -0.2, 0.05], [0.045, 0.17, 1.04], 0.0092, (x, y, z, nx, ny, nz, o) => { const r = Math.hypot(z - cz, y - cy), e = c01((Math.abs(r - R) - 0.022) * 60), n = fbm(x * 30, y * 30, z * 30); for (let i = 0; i < 3; i++) o[i] = lerp(0.42, 0.86, e) * (0.75 + 0.4 * n); if (n > 0.63) { o[0] = lerp(o[0], BLOODC[0], 0.5); o[1] = lerp(o[1], BLOODC[1], 0.5); o[2] = lerp(o[2], BLOODC[2], 0.5); } }, 9);
      Gm.hilt = paint(cmerge([xf(cyl(0.02, 0.022, 0.2, 8), [0, 0, -0.01], [PI / 2, 0, 0]), xf(new THREE.SphereGeometry(0.034, 9, 7), [0, 0, -0.125]), ...Array.from({ length: 5 }, (_, i) => xf(tor(0.022, 0.0045, 4, 9), [0, 0, -0.07 + i * 0.033]))]), (x, y, z, nx, ny, nz, o) => (z < -0.095 ? metal(BRONZE, 57, 0.1) : leath(DARKL, 58))(x, y, z, nx, ny, nz, o), 9);
      Gm.weight = paint(cmerge(weightParts().map((q) => q.g)), metal(IRON, 61, 0.14), 8);
      // a knife in flight is the game's own (combat.js): the one in the hand
      Gm.knife = knifeGeo(1, metal(STEEL, 59, 0.1), metal(BRONZE, 60), leath(DARKL, 61));
    }
    // ---- the chain: a link, and the weight at its torn end (a shackle bent open)
    Gm.link = linkGeo(0.135, 0.105, 0.05); H.coat && 0; { const n = Gm.link.attributes.position.count, c = new Float32Array(n * 3).fill(1), uv = new Float32Array(n * 2), p = Gm.link.attributes.position; for (let i = 0; i < n; i++) { const e = Math.abs(p.getZ(i)) > 0.2 ? 0.34 : 0.13, v = e * (0.8 + 0.4 * vn(p.getX(i) * 40, p.getY(i) * 40, p.getZ(i) * 40)); c[i * 3] = v * 1.02; c[i * 3 + 1] = v * 0.96; c[i * 3 + 2] = v * 0.9; uv[i * 2] = p.getZ(i) * 2; uv[i * 2 + 1] = p.getX(i) * 2 + p.getY(i) * 2; } Gm.link.setAttribute('color', new THREE.BufferAttribute(c, 3)); Gm.link.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    Gm.hook = paint(cmerge([xf(tor(0.2, 0.055, 7, 14, PI * 1.45), [0, 0, 0.24], [PI / 2, 0, 0.9]), xf(box(0.2, 0.15, 0.2), [0, 0, 0.02]), xf(new THREE.ConeGeometry(0.06, 0.22, 7), [0.14, 0, 0.42], [PI / 2, 0, -0.5]), xf(new THREE.ConeGeometry(0.05, 0.16, 7), [-0.2, 0, 0.3], [PI / 2, 0, 0.9])]), metal(IRON, 61, 0.05), 3);
    // the gate they come out by, where the hall has none of its own: two posts, a beam, bars that go up
    Gm.gateF = paint(cmerge([xf(box(0.7, 7.6, 0.8), [-3.1, 3.8, 0]), xf(box(0.7, 7.6, 0.8), [3.1, 3.8, 0]), xf(box(7.6, 0.9, 1.0), [0, 7.9, 0]), ...[-1, 1].flatMap((s) => [0.6, 2.6, 4.6, 6.6].map((y) => xf(box(0.84, 0.16, 0.94), [s * 3.1, y, 0])))]), (x, y, z, nx, ny, nz, o) => { if (Math.abs(((y - 0.6) % 2 + 2) % 2) < 0.09) metal(IRON, 63)(x * 0.2, y * 0.2, z * 0.2, nx, ny, nz, o); else { const n = fbm(x * 1.5, y * 6, z * 1.5); for (let i = 0; i < 3; i++) o[i] = WOOD[i] * (0.5 + 0.55 * n); } }, 0.5);
    const gb = []; for (let i = -4; i <= 4; i++) { gb.push(xf(box(0.15, 7.1, 0.15), [i * 0.6, 3.75, 0])); gb.push(xf(new THREE.ConeGeometry(0.11, 0.4, 4), [i * 0.6, 0.06, 0], [PI, PI / 4, 0])); } for (const y of [1.2, 3.1, 5.0, 6.9]) gb.push(xf(box(5.5, 0.17, 0.22), [0, y, 0]));
    Gm.gateB = paint(cmerge(gb), (x, y, z, nx, ny, nz, o) => metal(IRON, 64)(x * 0.3, y * 0.3, z * 0.3, nx, ny, nz, o), 1);
    for (const q in Gm) Gm[q].userData.shared = true;
    return (GEO = Gm);
  }

  // ================================================================ the bodies
  function mats() {
    const H = HB(), A = { all: [] }, mk = (tex, o) => H.mkMat(A, o, tex);
    const M = { skinH: mk('skin', { roughness: 0.62 }), skinF: mk('skin', { roughness: 0.6 }), metal: mk('steel', { roughness: 0.42, metalness: 0.72 }), mask: mk('steel', { roughness: 0.34, metalness: 0.78 }), steel: mk('steel', { roughness: 0.32, metalness: 0.8 }), iron: mk('castIron', { roughness: 0.6, metalness: 0.62 }),
      leather: mk('leather', { roughness: 0.78 }), cloth: mk('wool', { roughness: 0.95 }), crest: mk('fur', { roughness: 0.95 }), wood: mk('leather', { roughness: 0.75 }), shield: mk('leather', { roughness: 0.85 }), chain: mk('castIron', { roughness: 0.5, metalness: 0.7 }), eye: new THREE.MeshStandardMaterial({ color: 0x9a8c7c, roughness: 0.3, emissive: 0xff6a20, emissiveIntensity: 0 }) };
    for (const k of ['cloth', 'shield']) M[k].side = THREE.DoubleSide;
    M.chain.emissive = new THREE.Color(0xff4a10); M.chain.emissiveIntensity = 0; M.all = A.all; return M;
  }
  const LINKS = 46, NODES = 16;
  function buildBody(root) {
    const H = HB(), Gm = geo(), M = mats(), put = H.put, joint = H.joint;
    const one = (q, P, K, heavy) => {
      const g = joint(root, heavy ? -2.6 : 2.6, 0, 0), tip = joint(g, 0, 0, 0), rk = joint(tip, 0, 0, 0); rk.scale.setScalar(K);
      const J = H.skeleton(rk, P), { hips, spine, head, arms, L } = J, sk = heavy ? M.skinH : M.skinF, fl = (n, m) => H.flipU(m, 'fpb' + n);
      J.g = g; J.tip = tip; J.rk = rk; J.P = P; J.K = K;
      put(spine, Gm[q + 'trunk'], sk); put(hips, Gm[q + 'seat'], M.cloth); put(spine, Gm[q + 'belt'], M.leather, 0, 0, 0); put(spine, Gm[q + 'plates'], M.metal);
      J.kilt = {}; for (const n of ['FR', 'FL', 'BR', 'BL']) { J.kilt[n] = joint(hips, 0, 0.08, 0); put(J.kilt[n], Gm[q + 'k' + n], M.leather); }
      J.lf = joint(hips, 0, 0.09, 0); put(J.lf, Gm[q + 'lf'], M.cloth); J.lb = joint(hips, 0, 0.09, 0); put(J.lb, Gm[q + 'lb'], M.cloth);
      for (const A of arms) {
        const r = A.s < 0, f = (n) => (r ? Gm[q + n] : fl(q + n, Gm[q + n])); put(A.sh, f('up'), sk); put(A.el, f('fo'), sk); put(A.hand, f('hand'), sk);
        if (r === !heavy) put(A.el, f('irons'), M.iron);      // (the chain's shackle: on the heavy one's left wrist, the quick one's right)
      }
      for (const l of L) { const r = l.s < 0, f = (n) => (r ? Gm[q + n] : fl(q + n, Gm[q + n])); put(l.hip, f('th'), sk); put(l.kn, f('sh'), sk); put(l.an, f('foot'), sk); put(l.an, f('sand'), M.leather); }
      put(head, Gm[q + 'head'], sk); J.eyes = joint(head, 0, 0, 0); for (const s of [-1, 1]) put(J.eyes, Gm.eye, M.eye, s * 0.031 * P.hd, 0.1735 * P.hd, 0.0865 * P.hd, 0, 0, 0, 0.0108);
      J.helm = joint(head, 0, 0, 0); J.eyes.visible = false; J.arm = [];
      const ar = (par, geo2, m) => { const o = put(par, geo2, m); J.arm.push(o); return o; };
      if (heavy) {
        put(J.helm, Gm.helmH, M.metal); put(J.helm, Gm.grille, M.iron); put(J.helm, Gm.brush, M.crest);
        put(spine, Gm.harnH, M.leather); put(spine, Gm.ringH, M.iron); ar(arms[1].sh, Gm.pauld, M.metal); ar(arms[0].sh, Gm.manU, M.iron); ar(arms[0].el, Gm.manF, M.iron);
        for (const l of L) { const r = l.s < 0; ar(l.kn, r ? Gm.greH : fl('greH', Gm.greH), M.metal); put(l.kn, r ? Gm.greHs : fl('greHs', Gm.greHs), M.leather); }
        J.wr = joint(rk, 0, 0, 0); put(J.wr, Gm.maulHd, M.iron); put(J.wr, Gm.maulHf, M.wood);
        J.wl = joint(rk, 0, 0, 0); put(J.wl, Gm.shield, M.shield); put(J.wl, Gm.shRim, M.metal);
        J.wt = joint(rk, 0, 0, 0); { const o = put(J.wt, Gm.weight, M.iron); o.scale.setScalar(1.3 / K); o.castShadow = false; } J.wt.visible = false;
      } else {
        put(J.helm, Gm.maskF, M.mask); put(spine, Gm.bando, M.leather); J.belt6 = put(spine, Gm.knives, M.steel); ar(arms[1].sh, H.flipU(Gm.spauld, 'fpbspa'), M.mask);
        for (const A of arms) if (A.s > 0) put(A.el, H.flipU(Gm.wrapF, 'fpbwf'), M.cloth); for (const l of L) put(l.kn, l.s < 0 ? Gm.wrapS : H.flipU(Gm.wrapS, 'fpbws'), M.cloth);
        J.tail = []; { let p = joint(J.helm, 0, 0.385 * P.hd, -0.105); for (let i = 0; i < 3; i++) { put(p, Gm['tail' + i], M.crest); J.tail.push(p); p = joint(p, 0, [-0.15, -0.16][i] || 0, 0); } p.removeFromParent(); }
        J.wr = joint(rk, 0, 0, 0); put(J.wr, Gm.sword, M.steel); put(J.wr, Gm.hilt, M.leather);
        J.wl = joint(rk, 0, 0, 0); put(J.wl, Gm.sword, M.steel); put(J.wl, Gm.hilt, M.leather);
        J.kn = joint(rk, 0, 0, 0); put(J.kn, Gm.knife, M.steel); for (const q of [-1, 1]) { const o = put(J.kn, Gm.knife, M.steel, q * 0.02, 0, 0, 0, q * 0.3, 0); o.castShadow = false; } J.kn.visible = false;
      }
      J.cuff = joint(arms[heavy ? 1 : 0].el, (heavy ? 1 : -1) * 0.078 * P.g, -P.A2 + 0.065, 0);
      const R = (n, r, part, x, y, z) => ({ n, r: r * K, part, o: V(x || 0, y || 0, z || 0) }), T = P.T, w = P.shX;
      J.hits = [R(spine, w * 0.72, 'body', 0, T * 0.62, 0), R(head, 0.135 * P.hd, 'head', 0, 0.19 * P.hd, 0), R(spine, w * 0.62, 'body', 0, T * 0.2, 0.01), R(hips, w * 0.62, 'body', 0, -0.02, 0)];
      for (const A of arms) J.hits.push(R(A.sh, 0.078 * P.g, 'body', 0, -0.05, 0), R(A.sh, 0.062 * P.g, 'body', 0, -P.A1 * 0.72, 0), R(A.el, 0.056 * P.g, 'body', 0, -P.A2 * 0.5, 0));
      for (const l of L) J.hits.push(R(l.hip, 0.085 * P.g, 'body', 0, -P.L1 * 0.35, 0), R(l.hip, 0.07 * P.g, 'body', 0, -P.L1 * 0.8, 0), R(l.kn, 0.065 * P.g, 'body', 0, -P.L2 * 0.35, 0), R(l.kn, 0.058 * P.g, 'body', 0, -P.L2 * 0.85, 0));
      if (heavy) for (const y of [-0.34, 0, 0.34]) J.hits.push(R(J.wl, 0.25, 'shield', 0, y, -0.14));
      return J;
    };
    const B = [one('h', PH, KH, true), one('f', PF, KF, false)], J = { B, M, height: 5.6 };
    // the chain: its nodes (under the root, so they are sent to a guest), and the links laid along them on every page
    J.nd = []; for (let i = 0; i < NODES; i++) J.nd.push(joint(root, 0, 0.1, 0));
    J.hook = joint(root, 0, 0.2, 0); put(J.hook, Gm.hook, M.chain); J.hook.visible = false;
    J.links = new THREE.InstancedMesh(Gm.link, M.chain, LINKS); J.links.castShadow = true; J.links.frustumCulled = false; J.links.count = 0; root.add(J.links);
    // (what the looks of it are read from, here and on a guest's page: heat, eyes, how the chain lies)
    J.sig = joint(root, 0, 0, 0);
    J.gate = [0, 1].map(() => { const g = joint(root, 0, 0, 0); put(g, Gm.gateF, M.wood); const b = joint(g, 0, 0, 0); put(b, Gm.gateB, M.iron); g.bars = b; g.visible = false; return g; });
    return J;
  }
  function applyVariant(J, k) { const v = VARS[k % VARS.length], M = J.M; for (const n of ['skinH', 'skinF', 'metal', 'mask', 'cloth', 'crest', 'chain']) M[n].color.setHex(v[n]); M.shield.color.setHex(k ? v.cloth : 0xffffff); M.iron.color.setHex(k ? v.metal : 0xffffff); J.vk = k; }

  // ---------------------------------------------------------------- the pose of one body (its own measure)
  //  hy, hx, hz: the hips lowered, aside, forward; pit, yaw, roll: the back; hp, hyw: the head; tx, ty, tr: the whole body tipped, turned, rolled
  //  rf, lf, rx, lx, ru, lu: the feet forward, out, up; ax..az, ay2, ae: the right hand, and its weapon's way (turned, raised), ar: rolled; b..: the left
  const IDLE = [
    { hy: -0.1, hx: 0, hz: 0, pit: 0.16, yaw: 0.12, roll: 0, hp: -0.06, hyw: 0, tx: 0, ty: 0, tr: 0, rf: -0.24, lf: 0.24, rx: -0.1, lx: 0.08, ru: 0, lu: 0, ax: -0.5, ay: 1.3, az: 0.22, aw: -0.35, ae: 1.95, ar: 0, bx: 0.46, by: 1.04, bz: 0.42, bw: 0.5, be: 0.05, br: -0.06 },
    { hy: -0.17, hx: 0, hz: 0, pit: 0.28, yaw: -0.22, roll: 0, hp: -0.2, hyw: 0.1, tx: 0, ty: 0, tr: 0, rf: 0.3, lf: -0.3, rx: -0.12, lx: 0.14, ru: 0, lu: 0, ax: -0.3, ay: 1.02, az: 0.48, aw: 0.25, ae: 0.3, ar: 0, bx: 0.42, by: 1.5, bz: 0.2, bw: -0.5, be: 0.55, br: 0.2 },
  ];
  const TURN = { ty: 1, aw: 1, bw: 1, ae: 1, be: 1 };
  const _v = V(), _w = V(), _d = V(), _x = V(), _y = V(), _z = V(), POLR = V(-0.75, -0.35, -0.55), POLL = V(0.75, -0.35, -0.55);
  const way = (yaw, el, out) => out.set(Math.sin(yaw) * Math.cos(el), Math.sin(el), Math.cos(yaw) * Math.cos(el));
  function holdAt(o, x, y, z, d, roll) { o.position.set(x, y, z); _y.copy(UP).addScaledVector(d, -d.y); if (_y.lengthSq() < 1e-3) _y.set(0, 0, -Math.sign(d.y) || 1); _y.normalize(); _x.crossVectors(_y, d); M0.makeBasis(_x, _y, d); o.quaternion.setFromRotationMatrix(M0); if (roll) o.quaternion.multiply(Q0.setFromAxisAngle(FWD, roll)); }
  function poseBody(w, dt, t) {
    const H = HB(), J = w.J, P = J.P, c = w.pc, s = w.ps, rate = w.pr || 8, K = J.K;
    for (const k in s) { if (c[k] === undefined || !dt) { c[k] = s[k]; continue; } const d = TURN[k] ? U.wrapAngle(s[k] - c[k]) : s[k] - c[k]; c[k] += d * (1 - Math.exp(-dt * rate)); }
    const mv = w.mv, W = w.walk, run = c01((w.sp - 4.5) / 4), br = Math.sin(t * (1.5 + w.rage * 1.2) + w.i * 1.7) * (0.011 + 0.012 * w.rage + 0.02 * w.pant);
    const S = lerp(0.95, 1.5, run), gf = H.gait(W, S, lerp(0.13, 0.26, run)), ca = Math.cos(w.ma), sa = Math.sin(w.ma), bob = -Math.abs(Math.sin(W)) * lerp(0.035, 0.09, run) * mv, k0 = 1 - mv;
    const hy = P.hipY + c.hy + bob - br * 0.4 - 0.05 * mv;
    J.g.position.set(w.pos.x - w.ox, w.y, w.pos.z - w.oz); J.g.rotation.y = w.yaw;
    J.tip.position.y = 1.0 * K; J.rk.position.y = -1.0 * K; J.tip.rotation.set(c.tx, c.ty, c.tr, 'YXZ');
    J.hips.position.set(c.hx, hy, c.hz); J.hips.rotation.set(run * mv * 0.14, c.yaw * 0.3 + Math.sin(W) * 0.13 * mv, c.roll * 0.3 + Math.cos(W) * 0.05 * mv);
    J.spine.rotation.set(c.pit + br + run * mv * 0.2, c.yaw * 0.7 - Math.sin(W) * 0.2 * mv, c.roll * 0.7 - Math.cos(W) * 0.04 * mv);
    J.head.rotation.set(c.hp - run * mv * 0.22 - br * 0.6, clamp(c.hyw + w.look, -1.1, 1.1), -c.roll * 0.5);
    const lg = P.L1 + P.L2; for (let i = 0; i < 2; i++) { const L = J.L[i], f = i ? c.lf : c.rf, x = i ? c.lx : c.rx, u = i ? c.lu : c.ru, z0 = gf[i * 3]; H.step(L, P, hy, z0 * ca * mv + f * k0 - c.hz, gf[i * 3 + 1] * mv + u, gf[i * 3 + 2] * mv + (u > 0.02 ? Math.min(0.6, u * 1.4) : 0), (x + c.hx * -1) * (1 - mv * 0.5) + z0 * sa * mv / lg); }
    const lt = J.L[1].hip.rotation.x, rt = J.L[0].hip.rotation.x, Q = J.kilt; Q.FL.rotation.set(Math.min(0.05, lt) * 0.72, 0, 0.05); Q.FR.rotation.set(Math.min(0.05, rt) * 0.72, 0, -0.05); Q.BL.rotation.set(Math.max(-0.05, lt) * 0.66, 0, 0.05); Q.BR.rotation.set(Math.max(-0.05, rt) * 0.66, 0, -0.05);
    const fm = Math.min(lt, rt), bm = Math.max(lt, rt); J.lf.rotation.set(Math.min(0, fm) * 0.55 - 0.03 + Math.sin(t * 2.1 + w.i) * 0.02, 0, 0); J.lb.rotation.set(Math.max(0, bm) * 0.5 + 0.05 + 0.25 * run * mv, 0, 0);
    // the arms: each hand to its place, what it holds the way it is to point
    const sw = Math.sin(W) * 0.1 * mv;
    _d.set(0, 0, 0); way(c.aw, c.ae, _d); _v.set(c.ax, c.ay + bob, c.az + sw); H.toSpine(J, _v); _w.copy(_d); H.dirToSpine(J, _w); H.reach(J.arms[0], P, _v.x, _v.y, _v.z, POLR, _w, 0); gripOf(J, 0, P, _v); holdAt(J.wr, _v.x, _v.y, _v.z, _d, c.ar);
    way(c.bw, c.be, _d); _v.set(c.bx, c.by + bob, c.bz - sw); H.toSpine(J, _v); _w.copy(_d); H.dirToSpine(J, _w);
    if (w.i === 0 && J.wl.visible) { _z.set(_w.z, 0, -_w.x); if (_z.lengthSq() < 0.01) _z.set(1, 0, 0); H.reach(J.arms[1], P, _v.x, _v.y, _v.z, POLL, _z.negate(), 0); gripOf(J, 1, P, _v); holdAt(J.wl, _v.x + _d.x * 0.13, _v.y + _d.y * 0.13, _v.z + _d.z * 0.13, _d, c.br); } // (the shield: its face along the way, the arm behind it)
    else { H.reach(J.arms[1], P, _v.x, _v.y, _v.z, POLL, _w, 0); gripOf(J, 1, P, _v); holdAt(J.wl, _v.x, _v.y, _v.z, _d, c.br); if (J.kn) holdAt(J.kn, _v.x, _v.y, _v.z, _d, 0); if (J.wt) holdAt(J.wt, _v.x, _v.y, _v.z, _d, 0); }
    if (J.tail) { // (the horse's tail on the helm: it streams behind him)
      const v = Math.min(1, w.sp / 10), tg = 0.35 + v * 1.0 - J.spine.rotation.x * 0.4; w.tl = w.tl || [0, 0, 0]; for (let i = 0; i < 3; i++) { w.tl[i] = dt ? U.damp(w.tl[i], (i ? 0.15 + v * 0.1 : tg) + Math.sin(t * (3 + v * 6) - i * 1.1) * (0.05 + 0.1 * v), 7 - i, dt) : tg * (i ? 0.3 : 1); J.tail[i].rotation.set(w.tl[i] * (i ? 1 : 1), 0, clamp(-w.spin * 0.06, -0.8, 0.8) + Math.sin(t * 2.3 - i) * 0.04); } }
  }
  // where the middle of a closed hand has come to, in the body's own space (what it holds is put there: an arm too short leaves nothing in the air)
  function gripOf(J, i, P, out) { const A = J.arms[i]; for (const n of [A.sh, A.el, A.hand]) n.updateMatrix(); M0.multiplyMatrices(J.hips.matrix, J.spine.matrix).multiply(A.sh.matrix).multiply(A.el.matrix).multiply(A.hand.matrix); return out.set(0.012, -P.gripY, 0).applyMatrix4(M0); }

  // ---------------------------------------------------------------- the chain: sixteen weights on a line, from the heavy one's wrist to the quick one's
  // len: how much of it is let out (the rest is wound about the arm). pin: which ends are held. gd (0..1) draws every weight to where a move
  // wants it (way(i, u, out)); what is left is its own weight and the floor. p: where they are, o: where they were a frame ago (the blow is
  // looked at between the two)
  class Chain {
    constructor(w) { this.w = w; this.n = NODES; this.p = []; this.q = []; this.o = []; for (let i = 0; i < NODES; i++) { this.p.push(V()); this.q.push(V()); this.o.push(V()); } this.len = 11; this.A = V(); this.B = V(); this.pinA = true; this.pinB = true; this.gd = 0; this.way = null; this.hit = 0; this.tens = 0; this.fl = new Float32Array(NODES); this.ft = 0; this.stuck = null; this.t = V(); }
    lay() { for (let i = 0; i < this.n; i++) { const u = i / (this.n - 1); this.p[i].lerpVectors(this.A, this.B, u); this.p[i].y = Math.max(0.12, this.p[i].y - Math.sin(u * PI) * 1.6); this.q[i].copy(this.p[i]); this.o[i].copy(this.p[i]); } }
    step(dt, ground) {
      const N = this.n, p = this.p, q = this.q; if (!(dt > 0)) return; const w = this.w;
      for (let i = 0; i < N; i++) this.o[i].copy(p[i]);
      // (the floor under it, and what stands on the floor, looked up a few of them a frame)
      for (let j = 0; j < 4; j++) { const i = (this.ft = (this.ft + 1) % N); this.fl[i] = ground ? ground(p[i].x, p[i].y, p[i].z) : 0; }
      const sub = 2, h = dt / sub, rest = this.len / (N - 1), dr = Math.pow(0.35, h);
      for (let s = 0; s < sub; s++) {
        for (let i = 0; i < N; i++) { const a = p[i], b = q[i]; this.t.copy(a).sub(b).multiplyScalar(dr); const m = this.t.length(); if (m > 1.1) this.t.multiplyScalar(1.1 / m); if (a.y <= this.fl[i] + 0.14) { this.t.x *= 0.9; this.t.z *= 0.9; } b.copy(a); a.add(this.t); a.y -= 26 * h * h; }
        if (this.gd > 0 && this.way) for (let i = 0; i < N; i++) { this.way(i, i / (N - 1), this.t); p[i].lerp(this.t, 1 - Math.pow(1 - this.gd, h * 60)); }
        for (let k = 0; k < 14; k++) {
          if (this.pinA) p[0].copy(this.A); if (this.pinB) p[N - 1].copy(this.B);
          for (let i = 0; i < N - 1; i++) { const a = p[i], b = p[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || 1e-5; if (L <= rest) continue; const e = (L - rest) / L, ka = i === 0 && this.pinA ? 0 : i === N - 2 && this.pinB ? 1 : 0.5, kb = i === N - 2 && this.pinB ? 0 : 1 - ka; a.x += dx * e * ka; a.y += dy * e * ka; a.z += dz * e * ka; b.x -= dx * e * kb; b.y -= dy * e * kb; b.z -= dz * e * kb; }
        }
        for (let i = 0; i < N; i++) { const f = this.fl[i] + 0.12; if (p[i].y < f && f > -5) p[i].y = f; }
      }
      // pillars and crates it is drawn against: pushed out of them, and told (a move that runs it is pulled up short by that)
      this.stuck = null;
      if (w && w.query) for (let i = 1; i < N - 1; i++) { const a = p[i], L = w.query(a.x - 0.15, a.y - 0.05, a.z - 0.15, a.x + 0.15, a.y + 0.15, a.z + 0.15); for (const c of L) { if (c.y1 < a.y + 0.05 || c.y1 - c.y0 < 0.3) continue; const l = a.x - c.x0 + 0.16, r = c.x1 + 0.16 - a.x, u = a.z - c.z0 + 0.16, d = c.z1 + 0.16 - a.z, m = Math.min(l, r, u, d); if (m < 0 || m > 3) continue; if (m === l) a.x -= l; else if (m === r) a.x += r; else if (m === u) a.z -= u; else a.z += d; if (c.y1 - a.y > 0.9) this.stuck = c; } }
      let T = 0; for (let i = 0; i < N - 1; i++) T = Math.max(T, p[i].distanceTo(p[i + 1]) / rest); this.tens = T;
    }
    // whether it went through the one it goes for in the last frame: r, half its thickness with their own half breadth; from node a to node b
    struck(P, r, a, b) {
      const x = P.pos.x, z = P.pos.z, top = P.pos.y + (P.crouching ? 1.1 : 1.72), ft = P.pos.y + 0.1, a0 = a || 0, b0 = b ?? this.n - 1; let mx = 0; for (let i = a0; i <= b0; i++) mx = Math.max(mx, Math.hypot(this.p[i].x - this.o[i].x, this.p[i].z - this.o[i].z));
      const n = Math.max(1, Math.ceil(mx / 0.3));
      for (let j = 1; j <= n; j++) { const k = j / n; for (let i = a0; i < b0; i++) { const A = this.p[i], B = this.p[i + 1], a1 = this.o[i], b1 = this.o[i + 1], ax = lerp(a1.x, A.x, k), az = lerp(a1.z, A.z, k), bx = lerp(b1.x, B.x, k), bz = lerp(b1.z, B.z, k), dx = bx - ax, dz = bz - az, e = c01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)); if (Math.hypot(x - ax - dx * e, z - az - dz * e) > r) continue; const y = lerp(lerp(a1.y, A.y, k), lerp(b1.y, B.y, k), e); if (y - NUM.chain < top && y + NUM.chain > ft) return true; } }
      return false;
    }
  }
  // the links laid along the nodes as they are (on every page: only the nodes are sent). L: how long the line of them is to be
  const PITCH = 0.335, cm = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  function layLinks(J, tot) {
    const N = NODES, nd = J.nd, L = J.links; let n = 0, acc = 0; const px = _v, last = _w; let have = false; const at = (i) => nd[clamp(i, 0, N - 1)].position;
    let all = 0; for (let i = 0; i < N - 1; i++) all += at(i).distanceTo(at(i + 1)); const pitch = Math.max(PITCH, all / LINKS * 1.001); void tot;
    for (let i = 0; i < N - 1 && n < LINKS; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), m = Math.max(2, Math.ceil(b.distanceTo(c) / 0.12)); for (let j = 0; j < m && n < LINKS; j++) { const t = j / m; px.set(cm(a.x, b.x, c.x, d.x, t), cm(a.y, b.y, c.y, d.y, t), cm(a.z, b.z, c.z, d.z, t)); if (!have) { last.copy(px); have = true; continue; } const D = px.distanceTo(last); if (D < pitch) continue; acc++; _z.copy(px).sub(last).normalize(); _d.copy(last).addScaledVector(_z, pitch / 2); _y.set(0, 1, 0).addScaledVector(_z, -_z.y); if (_y.lengthSq() < 0.02) _y.set(1, 0, 0).addScaledVector(_z, -_z.x); _y.normalize(); _x.crossVectors(_y, _z); M0.makeBasis(_x, _y, _z); Q0.setFromRotationMatrix(M0); Q1.setFromAxisAngle(FWD, (n % 2 ? PI / 2 : 0) + 0.35); Q0.multiply(Q1); _x.setScalar(1); M0.compose(_d, Q0, _x); M0.toArray(L.instanceMatrix.array, n * 16); n++; last.addScaledVector(_z, pitch); } }
    L.count = n; L.instanceMatrix.needsUpdate = true;
  }

  // ================================================================ the guardian
  function setup() {
    const BS = G.bosses; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const DEF = { id: ID, name: '鎖の双子', title: 'THE UNBEATEN PAIR', icon: '⛓️', desc: '地下闘技場で一度も負けなかった二人組。一本の鎖でつながれたまま戦い、片方が倒れても残りは止まらない。',
      mech: ['体力は2人で1本・どちらを撃っても減る', '低い鎖は跳ぶ・高い鎖はしゃがむ', '鎖が柱に絡むと2人とも怯む', 'HP50%で多く傷ついた方が倒れ残りが鎖を振り回す', 'HP25%で兜が割れ鎖が焼ける'] };
    if (!G.BOSS_BY_ID[ID]) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
    const RN = (G.Run = G.Run || {}); (RN.FIELD_BOSS = RN.FIELD_BOSS || {}).fightpit = ID;
    if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = [null, 'ice'];
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { ...G.Blame.BOSS[ID], sweep: '鎖の薙ぎ払い', swing: '鎖の振り回し', slam: '大槌', bash: '盾の突進', swipe: '二刀の連斬', leap: '飛びかかり', volley: '投げナイフ', whip: '鎖の打ち下ろし', spin: '鎖の旋回', hook: '鎖の引き寄せ' };
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    if (G.FoeMoves && G.FoeMoves.shotShape) G.FoeMoves.shotShape('fpknife', () => knifeParts(1.75).map((g, i) => { g.rotateY(PI); g.translate(0, 0, 0.16); return { g, m: ['iron', 'brass', 'woodDark', 'iron'][i] }; }));
    if (G.FoeMoves && G.FoeMoves.shotShape) G.FoeMoves.shotShape('fpweight', weightParts);
    // ---------------------------------------------------------------- what it sounds like (foemoves.js: heard on every page)
    const S = G.FoeMoves && G.FoeMoves.S;
    if (S && !S.fpTaut) {
      const ring = (k, t, f, g, d) => { for (const [m, q] of [[1, 1], [1.52, 0.6], [2.31, 0.4], [3.4, 0.22]]) k.tn({ t, type: 'triangle', f0: f * m, f1: f * m * 0.99, g: g * q, a: 0.001, d: d / m }); };
      S.fpTaut = (p) => G.sfx.make(p, 0.8, 0.95, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 700]], g: 0.9, d: 0.1 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + i * 0.012, f: [['bandpass', k.vr(1900, 0.4), 6]], g: 0.8, d: 0.03 }); ring(k, k.t + 0.02, k.vr(410, 0.1), 0.12, 0.6); });
      S.fpDrag = (p, d) => { d = d || 0.5; return G.sfx.make(p, d, 0.7, (k) => { const n = Math.round(d * 44); for (let i = 0; i < n; i++) { const t = k.t + i / n * d + Math.random() * 0.014; k.nz({ t, f: [['bandpass', k.vr(i % 3 ? 1500 : 2900, 0.35), 5]], g: 0.35 + 0.6 * Math.random(), d: 0.022 }); } k.nz({ buf: 'pink', f: [['bandpass', 620, 0.8]], g: 0.5, a: d * 0.3, d: d * 0.7 }); }); };
      S.fpThud = (p) => G.sfx.make(p, 0.9, 1.0, (k) => { k.tn({ f0: 105, f1: 34, g: 0.9, d: 0.32 }); k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1.3, d: 0.28 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 1500, 0.8]], g: 0.5, d: 0.09 }); ring(k, k.t + 0.006, k.vr(260, 0.08), 0.13, 0.5); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.08 + Math.random() * 0.35, f: [['bandpass', k.vr(2400, 0.5), 2]], g: 0.18, d: 0.04 }); });
      S.fpCut = (p) => G.sfx.make(p, 0.45, 0.8, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 900, 1.6, 3600, 0.12]], g: 1, a: 0.05, d: 0.16 }); k.tn({ t: k.t + 0.03, type: 'triangle', f0: k.vr(2900, 0.1), f1: 2500, g: 0.06, a: 0.02, d: 0.3 }); });
      S.fpDraw = (p) => G.sfx.make(p, 0.3, 0.6, (k) => { k.nz({ f: [['bandpass', 2600, 4, 5200, 0.1]], g: 0.6, a: 0.02, d: 0.1 }); k.tn({ t: k.t + 0.06, type: 'triangle', f0: k.vr(3300, 0.06), f1: 3100, g: 0.05, a: 0.004, d: 0.2 }); });
      S.fpStep = (p) => G.sfx.make(p, 0.3, 0.55, (k) => { k.tn({ f0: 88, f1: 42, g: 0.6, d: 0.12 }); k.nz({ buf: 'pink', f: [['bandpass', k.vr(700, 0.2), 0.9]], g: 0.5, d: 0.09 }); if (Math.random() < 0.6) k.nz({ t: k.t + 0.03, f: [['bandpass', k.vr(2600, 0.3), 7]], g: 0.25, d: 0.03 }); });
      S.fpSnap = (p) => G.sfx.make(p, 1.3, 1.0, (k) => { k.nz({ f: [['highpass', 1300]], g: 1.2, d: 0.03 }); k.tn({ f0: 190, f1: 50, g: 0.7, d: 0.2 }); ring(k, k.t + 0.005, 620, 0.2, 1.1); for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.06 + Math.pow(Math.random(), 1.4) * 0.8, f: [['bandpass', k.vr(2200, 0.5), 6]], g: 0.5, d: 0.03 }); });
      S.fpGate = (p, d) => { d = d || 1.2; return G.sfx.make(p, d + 0.3, 0.9, (k) => { const n = Math.round(d * 9); for (let i = 0; i < n; i++) { const t = k.t + i / n * d; k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(1150, 0.2), 4]], g: 0.9, d: 0.05 }); k.tn({ t, f0: k.vr(150, 0.1), f1: 90, g: 0.22, d: 0.07 }); } k.nz({ buf: 'brown', f: [['bandpass', 240, 1]], g: 0.9, a: 0.1, d }); k.tn({ t: k.t + d, f0: 90, f1: 40, g: 0.6, d: 0.2 }); }); };
    }
    const HINT = { swing: '⚠ 鎖の振り回し — しゃがむか離れろ', slam: '⚠ 大槌 — 円から出て衝撃は跳べ', bash: '⚠ 突進 — 線から横へ', swipe: '⚠ 連斬 — 下がれ', leap: '⚠ 飛びかかり — 円から出ろ', volley: '⚠ 投げナイフ — 横へ', whip: '⚠ 鎖の打ち下ろし — 線から横へ', hook: '⚠ 鎖を投げる — 線から横へ' };
    const LOW = '⚠ 低い鎖 — 跳べ', HIGH = '⚠ 高い鎖 — しゃがめ', CLOW = 0xff4020, CHIGH = 0xffa428;
    const other = (w) => w.b.W[1 - w.i];
    // which blow is at work on one of them (Pair.once goes by it). A guest's comes counted from its own page. The smaller of two shows no number
    let blow = null; const clock = (b) => (G.game && G.game.time) || b.t || 0;
    { const cb = C(); if (cb && cb.damageEnemy && !cb._fpOnce) { cb._fpOnce = true; const d0 = cb.damageEnemy; cb.damageEnemy = function (e, a, info) {
      const w = e && e._pairW; if (!w || (info && info.remote !== undefined)) { if (!w) return d0.apply(this, arguments); const u0 = blow; blow = null; try { return d0.apply(this, arguments); } finally { blow = u0; } }
      const f = info || {}, up = blow, src = f.src || 'bullet', u = (blow = { w, a, k: 'x', win: 0 }); if (src === 'dot') { u.k = 'd' + f.elem; u.win = 0.49; } else if (f.pj) { u.k = f.pj; u.win = 4; } else if (src === 'bullet' && !f.proc && !f.blast && f.dir) u.k = 'r' + f.dir.x.toFixed(6) + f.dir.z.toFixed(6) + f.dir.y.toFixed(6);
      const r = w.b.cr && w.b.cr.get(u.k), o = r && r[1 - w.i], hush = info && !info.silent && o && o.raw >= a && clock(w.b) - o.t <= u.win + 1e-6; if (hush) info.silent = true;
      try { return d0.apply(this, arguments); } finally { blow = up; if (hush) info.silent = false; }
    }; } }

    class Pair extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0x6a0c0a;
        this.S = { radius: NUM.radius, speed: NUM.speed[0], stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)), c = world.arenaCenter, full = typeof world.query === 'function'; J.anim = (b, dt) => b.animate(dt);
        if (world.fbFightpitProps) { for (const g of world.fbFightpitProps) if (g.parent) g.parent.remove(g); world.fbFightpitProps = null; }
        this.pos.set(c.x, 0, c.z - 8); this.yaw = 0; this.lead = 0; this.solo = false;
        this.W = J.B.map((j, i) => ({ i, b: this, J: j, pos: V(this.pos.x + (i ? 2.9 : -2.9), 0, this.pos.z), y: 0, vy: 0, yaw: 0, ps: Object.assign({}, IDLE[i]), pc: Object.assign({}, IDLE[i]), pr: 8, walk: i, mv: 0, ma: 0, sp: 0, look: 0, rage: 0, pant: 0, spin: 0, open: 0, stun: 0, took: 0, up: true, ox: 0, oz: 0, lx: 0, lz: 0, ly: 0, side: i ? 1 : -1, st: 0, hurt: 0 }));
        for (const w of this.W) { w.lx = w.pos.x; w.lz = w.pos.z; }
        // the two parts: one health, each its own share of what was done to it (this is what decides who falls)
        this.parts2 = this.W.map((w) => {
          const p = this.part({ name: def.name, shared: false, hitW: w.J.hits, blood: this.bloodColor, radius: w.i ? 1.2 : 1.5, height: w.i ? 4.6 : 5 });
          Object.defineProperty(p, 'hp', { get: () => this.hp, set: (v) => { const h = this.hp, n = this.toGate(v); if (n < h) { w.took += h - n; w.hurt = Math.min(1, w.hurt + (h - n) / this.maxHp * 14); const k = this.once(w, h - n); this.hp = k < h - n ? h - k : n; } else this.hp = n; } });
          Object.defineProperty(p, 'maxHp', { get: () => this.maxHp });
          p.dmgMul = (info) => this.dmgMulOf(w, info); w.part = p; p._pairW = w; return p;
        });
        this.main = this.parts2[0];
        this.state = 'intro'; this.introT = 0; this.cd = 1.4; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.minions = []; this.lastK = null; this.lastAt = {}; this.hiN = Math.random() < 0.5; this.seen = {}; this.teles = []; this.cr = new Map(); this.heat = 0; this.caughtT = 0;
        this.ch = new Chain(full ? world : null); this.way0 = (i, u, o) => o.lerpVectors(this.ch.A, this.ch.B, u);
        this.light = { pos: V(), color: new THREE.Color(0xff7030), intensity: 0, range: 13, flame: 0, emit: false, ph: 0, prio: 5, steady: true }; if (world.lightSources) world.lightSources.push(this.light);
        this.gateW = null; this._lx = this.pos.x; this._lz = this.pos.z;
        this.animate(0); this.ends(); this.ch.len = 7.5; this.ch.lay(); this.animate(0); if (!full) this.showPose(); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      // the codex, an echo: the two of them side by side, the chain lying between
      showPose() {
        const c = this.pos; this.state = 'fight'; this.W.forEach((w, i) => { w.pos.set(c.x + (i ? 2.5 : -2.5), 0, c.z + (i ? 0.5 : 0)); w.lx = w.pos.x; w.lz = w.pos.z; w.yaw = i ? -0.28 : 0.28; w.ps = Object.assign({}, IDLE[i]); w.pc = Object.assign({}, IDLE[i]); });
        this.animate(0); this.ends(); this.ch.len = 6.6; this.ch.lay(); for (let i = 0; i < 90; i++) { this.ch.step(1 / 60, null); } this.animate(0);
      }
      phaseText() {
        if (this.state === 'intro') return ''; if (this.state === 'shift') return '';
        if (this.W.some((w) => w.up && w.stun > 0)) return '💫 怯んでいる — 総攻撃！';
        const a = this.act; if (a) { if (a.k === 'sweep' || a.k === 'spin') return a.say === undefined ? '⚠ 鎖を構えている' : a.say ? HIGH : LOW; if (HINT[a.k]) return HINT[a.k]; }
        if (this.W.some((w) => w.up && w.open > 0.1)) return '息が上がっている（被ダメージ+30%）';
        return this.phase >= 3 ? '兜が割れている（頭 被ダメージ+50%）' : this.solo ? '切れた鎖を振り回している' : '鎖が柱に絡むと2人とも怯む';
      }
      dmgMulOf(w, info) { const M = NUM.mul, p = info && info.part; let m = p === 'head' || (info && info.head && p !== 'shield') ? (this.phase >= 3 ? M.bare : M.head) : p === 'shield' ? M.shield : 1; if (w.stun > 0) m *= M.stun; else if (w.open > 0) m *= M.open; return m; }
      // One blow, one loss: what reaches both of them - a blast, a ground that burns, a swing, a round that goes through one into the other, the
      // leap of a chain - takes from the one health what the worse of the two took, not both. w loses L now: what of it is to count.
      // (the same blow: the same tick - a flight: the same flight, however long after; burning and poison: within one of their beats)
      once(w, L) {
        const u = blow; if (!u || u.w !== w || !u.k) return L; const now = clock(this), rec = (k, win) => { let r = this.cr.get(k); if (!r) { if (this.cr.size > 30) this.cr.clear(); this.cr.set(k, (r = [{ t: -9, a: 0, raw: 0 }, { t: -9, a: 0, raw: 0 }])); } for (const q of r) if (now - q.t > win + 1e-6 || now < q.t) q.a = q.raw = 0; return r; };
        const r = rec(u.k, u.win), o = r[1 - w.i], me = r[w.i], use = Math.min(L, o.a), left = L - use; o.a -= use; o.raw = o.a > 0 ? Math.max(0, o.raw - u.a) : 0; me.a += left; if (left > 0) me.raw += u.a; me.t = now;
        if (u.k !== 'x' && u.k[0] !== 'd') { const q = rec('x', 0)[w.i]; q.a += left; if (left > 0) q.raw += u.a; q.t = now; }
        return left;
      }
      onLine() { return this.parts2.filter((p) => p.alive !== false); } // (what is on either of them is told at their name: nuihud.js)
      hint(k, text) { if (this.seen[k]) return; this.seen[k] = 1; G.ui.toastSmall(text || HINT[k]); }
      who() { return this.W[this.lead]; }
      // ---- one of the two taken for the guardian, while something of bosses.js that goes by this.pos and this.yaw is run
      as(w, f) { const p = this.pos, y = this.yaw; this.pos = w.pos; this.yaw = w.yaw; try { return f(); } finally { w.yaw = this.yaw; this.pos = p; this.yaw = y; } }
      dist(w) { const P = Pl(); return Math.hypot(P.pos.x - w.pos.x, P.pos.z - w.pos.z); }
      fw(w, o) { return (o || V()).set(Math.sin(w.yaw), 0, Math.cos(w.yaw)); }
      turn(w, x, z, rate, dt) { const d = U.wrapAngle(Math.atan2(x - w.pos.x, z - w.pos.z) - w.yaw); w.yaw += d * Math.min(1, dt * rate); return Math.abs(d); }
      floorAt(x, z, r) { const w = this.world; if (!w.tiles || !w.tiles.length) return true; if (!w.floorBelow) return true; for (const [a, b] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) if (!(w.floorBelow(x + a, 3, z + b) > -1)) return false; return true; }
      // a step of one of them: round what stands in the way, not out over a hole, not into another guardian. True when held back
      go(w, dx, dz, sp, dt, r) {
        const ox = w.pos.x, oz = w.pos.z, hit = this.as(w, () => BS.Boss.prototype.groundMove.call(this, dx, dz, sp, dt, r || (w.i ? 1.15 : 1.45)));
        if (!this.floorAt(w.pos.x, w.pos.z, 1.1) && this.floorAt(ox, oz, 0)) { if (this.floorAt(w.pos.x, oz, 1.1)) w.pos.z = oz; else if (this.floorAt(ox, w.pos.z, 1.1)) w.pos.x = ox; else { w.pos.x = ox; w.pos.z = oz; } return true; }
        return hit;
      }
      toward(w, x, z, sp, dt, near) { const dx = x - w.pos.x, dz = z - w.pos.z, d = Math.hypot(dx, dz); if (d <= (near || 0.3)) return 0; this.go(w, dx / d, dz / d, Math.min(sp, d / Math.max(dt, 1e-3)), dt); return d; }
      // a push from outside (multiboss.js: two of a group eased apart): the one that leads, and the other with it
      groundMove(dx, dz, sp, dt) { const L = this.who(); this.go(L, dx, dz, sp, dt); this.pos.copy(L.pos); this._lx = this.pos.x; this._lz = this.pos.z; return false; }
      // how far the way from (x, z) along (dx, dz) is open, for something r wide
      free(x, z, dx, dz, max, r) { const w = this.world, zM = (w.arenaD || w.D) - r - 0.3; for (let s = 0; s <= max; s += 1) { const px = x + dx * s, pz = z + dz * s; if (px < r + 0.3 || px > w.W - r - 0.3 || pz < r + 0.3 || pz > zM || !this.floorAt(px, pz, 0)) return s - 1; if (w.query && w.query(px - r, 0.9, pz - r, px + r, 5, pz + r).length) return s - 1; } return max; }
      hit(w, dmg, src) { this.hurtPlayer(dmg, src || 'melee', w.pos.clone()); }
      tele(o) { if (o) this.teles.push(o); return o; }
      circle(c, r, t, col, fan) { return this.tele(FX().telegraph(c, r, t, col || 0xff5030, fan)); }
      line(a, b, wid, t, col) { return this.tele(FX().teleLine(a, b, wid, t, col || 0xff5030)); }
      dropTeles() { for (const o of this.teles) if (o && o.active) { try { FX().endTelegraph(o); } catch (e) { /* ended already */ } } this.teles.length = 0; }

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt; const P = Pl(), W = this.W;
        { const ex = this.pos.x - this._lx, ez = this.pos.z - this._lz; if (Math.abs(ex) + Math.abs(ez) > 1e-4) { for (const w of W) { if (w.i === this.lead || this.floorAt(w.pos.x + ex, w.pos.z + ez, 0.8)) { w.pos.x += ex; w.pos.z += ez; } if (Math.hypot(ex, ez) > 2) { w.lx += ex; w.lz += ez; } } if (Math.hypot(ex, ez) > 2) { for (const q of [this.ch.p, this.ch.q, this.ch.o]) for (const v of q) { v.x += ex; v.z += ez; } } } }
        if (this.act && this.state !== 'fight') { if (this.state === 'intro') this.introEnd(); this.state = 'fight'; } // (an attack set from outside: the tests)
        if (this.state !== 'intro' && this.gateW && this.gateOut === undefined) { this.gateOut = 0; this.lift = 0; for (const w of this.W) if (w.y < 0 && w.up) w.y = 0; }
        const fr = this.hp / this.maxHp; if (this.state === 'fight') { if (this.phase === 1 && fr <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && fr <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt;
        for (const w of W) { w.busy = false; w.pr = 8; w.fast = 0; w.ps = Object.assign(w.ps, w.up ? this.idleOf(w) : null); w.hurt = Math.max(0, w.hurt - dt * 2.5); }
        this.ch.gd = 0; this.ch.way = null; this.lenTo = null;
        if (this.state === 'intro') this.updIntro(dt); else if (this.state === 'shift') this.updShift(dt);
        else {
          if (this.act) this.runAct(dt);
          for (const w of W) { if (!w.up) continue; if (w.stun > 0) this.updStun(w, dt); else if (w.open > 0) this.updOpen(w, dt); else if (!w.busy && !(this.act && this.act.by && this.act.by.includes(w.i))) this.roam(w, dt); }
          if (!this.act) { this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(); }
        }
        if (this.solo) this.updDown(dt);
        // (the floor gone from under the one who does not lead: at a run to what is left of it - the other is seen to by bossabyss.js)
        if (this.world.tiles && this.world.tiles.length && BS.terrain && BS.terrain.nearestSafe) for (const w of this.W) if (w.up && w.i !== this.lead && w.y < 0.3 && !this.floorAt(w.pos.x, w.pos.z, 0)) { const t = BS.terrain.nearestSafe(w.pos); if (t) { const dx = t.cx - w.pos.x, dz = t.cz - w.pos.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, 11 * dt); w.pos.x += dx / l * m; w.pos.z += dz / l * m; } }
        this.apart(dt); this.after(dt);
        this.animate(dt); this.updateHits(); this.bar();
      }
      idleOf(w) {
        const p = IDLE[w.i]; if (!this.solo) return p;
        // (alone: the chain's hand low and out, the chain trailing from it)
        return w.i ? SOLOF : SOLOH;
      }
      // where each of them stands while nobody has given him anything to do: the heavy one before you, the quick one off to the side of him, never
      // right behind you (a way is always open on the far side)
      roam(w, dt) {
        const P = Pl(), d = this.dist(w), sp = NUM.speed[w.i] * this.speedK, a = Math.atan2(w.pos.x - P.pos.x, w.pos.z - P.pos.z); this.turn(w, P.pos.x, P.pos.z, w.i ? 6 : 3.4, dt);
        if (!w.i || this.solo) { const far = this.solo ? 6.5 : 6; if (d > far + 1) this.toward(w, P.pos.x, P.pos.z, d > 13 ? NUM.run * 0.8 : sp, dt, far); else if (d < 3.6) this.go(w, Math.sin(a), Math.cos(a), sp * 0.6, dt); return; }
        const H = other(w), ha = Math.atan2(H.pos.x - P.pos.x, H.pos.z - P.pos.z); w.st -= dt; if (w.st <= 0) { w.st = 4 + Math.random() * 4; w.side = Math.random() < 0.5 ? -1 : 1; }
        const tx = P.pos.x + Math.sin(ha + w.side * 1.15) * 7.6, tz = P.pos.z + Math.cos(ha + w.side * 1.15) * 7.6, dx = tx - w.pos.x, dz = tz - w.pos.z, D = Math.hypot(dx, dz), hd = Math.hypot(w.pos.x - H.pos.x, w.pos.z - H.pos.z);
        if (hd > 12.5) this.toward(w, H.pos.x, H.pos.z, NUM.run * 1.3, dt); else if (D > 1.4) { if (this.toward(w, tx, tz, D > 6 ? NUM.run : sp, dt) && Math.hypot(w.pos.x - w.lx, w.pos.z - w.lz) < 0.01) w.side *= -1; }
      }
      // the bodies do not stand in one another, nor in another guardian's
      apart(dt) {
        const all = []; for (const b of BS.list && BS.list.length ? BS.list : [this]) { if (!b || b.dead || b._gone) continue; if (b.W && b.ch) { for (const w of b.W) if (w.up) all.push([w.pos.x, w.pos.z, w.i ? 1.3 : 1.6, w]); } else if (b.pos) all.push([b.pos.x, b.pos.z, BS.radiusOf(b), null]); }
        for (const w of this.W) { if (!w.up || w.y > 0.3) continue; for (const q of all) { if (q[3] === w) continue; const dx = w.pos.x - q[0], dz = w.pos.z - q[1], d = Math.hypot(dx, dz), ov = (w.i ? 1.3 : 1.6) + q[2] - d; if (ov > 0) this.go(w, d > 0.01 ? dx / d : 1, d > 0.01 ? dz / d : 0, Math.min(5, ov / Math.max(dt, 1e-3) * 0.5), dt); } }
      }
      falling(w, dt) { if (!(w.drop > 0)) return; w.dv += 32 * dt; w.drop = Math.max(0, w.drop - w.dv * dt); w.y = (w.up ? 0 : w.y) + w.drop; w.noStep = true; if (!w.drop) { const c = w.pos.clone().setY(0.2); snd('fpThud', c); FX().dust(c, UP, SAND, 12); } }
      // what the frame's steps came to: the pace each of them goes at, his stride, his feet on the sand; the chain let out and taken in
      after(dt) {
        const P = Pl();
        for (const w of this.W) {
          this.falling(w, dt);
          const vx = (w.pos.x - w.lx) / Math.max(dt, 1e-4), vz = (w.pos.z - w.lz) / Math.max(dt, 1e-4), v = Math.min(18, Math.hypot(vx, vz)); w.lx = w.pos.x; w.lz = w.pos.z; w.spin = U.wrapAngle(w.yaw - (w.py0 ?? w.yaw)) / Math.max(dt, 1e-4); w.py0 = w.yaw; const tn = Math.min(1, Math.abs(w.spin) * 0.35);
          w.sp = U.damp(w.sp, v, 10, dt); const air = w.y > 0.25 || !w.up || w.noStep; w.mv = U.damp(w.mv, air ? 0 : Math.max(c01(v / 1.6), v < 0.4 ? tn * 0.45 : 0), 12, dt); if (v > 0.5) w.ma += U.wrapAngle(Math.atan2(vx, vz) - w.yaw - w.ma) * Math.min(1, dt * 10); else w.ma += U.wrapAngle(0 - w.ma) * Math.min(1, dt * 4);
          const run = c01((w.sp - 4.5) / 4), S = lerp(0.95, 1.5, run) * w.J.K, w0 = w.walk; if (!air) w.walk += (Math.max(v, tn * 1.6) * dt) / S * 2 * PI * 0.55; if (Math.floor(w0 / PI) !== Math.floor(w.walk / PI) && w.mv > 0.3) this.foot(w, run);
          w.look = U.damp(w.look, w.up && this.state !== 'intro' ? clamp(U.wrapAngle(Math.atan2(P.pos.x - w.pos.x, P.pos.z - w.pos.z) - w.yaw), -0.9, 0.9) * 0.8 : 0, 5, dt); w.rage = U.damp(w.rage, this.solo ? (this.phase >= 3 ? 1 : 0.6) : 0, 2, dt); w.pant = U.damp(w.pant, w.open > 0 || w.stun > 0 ? 1 : 0, 4, dt); w.noStep = false;
        }
        const L = this.who(); this.pos.set(L.pos.x, 0, L.pos.z); this.yaw = L.yaw; this._lx = this.pos.x; this._lz = this.pos.z;
        this.heat = U.damp(this.heat, this.phase >= 3 ? 0.75 + 0.25 * Math.sin(this.t * 3) : 0, 1.5, dt);
      }
      foot(w, run) { const p = w.pos.clone(), d = this.dist(w), s = Math.floor(w.walk / PI) % 2 ? 1 : -1; p.x += Math.cos(w.yaw) * s * 0.4; p.z -= Math.sin(w.yaw) * s * 0.4; p.y = 0.05; FX().dust(p, UP, SAND, run > 0.4 ? 5 : 2); if (d < 30) { snd('fpStep', p); if (!w.i || run > 0.5) Pl().addShake(Math.max(0, 0.1 - d * 0.006)); } }
      // ---------------------------------------------------------------- out of the gates
      toPlaces() {
        // (a group's guardian is moved aside after it is made, multiboss.js: so this is looked at in its first frame)
        const w = this.world, g = w.pitGates, grp = BS.list && BS.list.filter(Boolean).length > 1, fin = w.final || w.abyssIds || (w.tiles && w.tiles.length); this._placed = 1;
        const at = [[-4.4, -7], [4.4, -7]]; this.gateW = null;
        if (!grp && !fin && w.query) {
          const G2 = g && g.length > 1 ? g.slice(0, 2).map((q) => ({ x: q.x, z: q.z, yaw: q.yaw || 0, own: true })) : at.map(([x]) => { const px = this.pos.x + x * 1.15; for (const dz of [-6, -4, -8, -2, 0, 2]) { const z = this.pos.z + dz; if (z > 3 && !w.query(px - 3.4, 0.5, z - 4.4, px + 3.4, 7.5, z + 8.2).length) return { x: px, z, yaw: 0 }; } return null; });
          if (G2[0] && G2[1]) { this.gateW = G2; if (G2[0].x > G2[1].x) G2.reverse(); this.W.forEach((q, i) => { const o = G2[i]; q.pos.set(o.x - Math.sin(o.yaw) * 2.6, 0, o.z - Math.cos(o.yaw) * 2.6); q.yaw = o.yaw; q.to = V(o.x + Math.sin(o.yaw) * 6.5, 0, o.z + Math.cos(o.yaw) * 6.5); }); }
        }
        if (!this.gateW) this.W.forEach((q, i) => { let x = this.pos.x + (i ? 2.7 : -2.7), z = this.pos.z; if (!this.floorAt(x, z, 1)) { x = this.pos.x; } q.pos.set(x, 0, z); q.to = null; });
        for (const q of this.W) { q.lx = q.pos.x; q.lz = q.pos.z; q.py0 = q.yaw; } this.pos.set(this.W[0].pos.x, 0, this.W[0].pos.z); this.ends(); this.ch.len = 9.5; this.ch.lay();
      }
      updIntro(dt) {
        if (!this._placed) this.toPlaces(); const k0 = this.introT, k = (this.introT += dt), on = (t) => k0 < t && k >= t, g = this.gateW, N = this.W;
        for (const p of this.parts) p.invuln = true; const L = g ? 6.0 : 2.6, q = g ? 2.0 : 0, up = g ? 7 * (1 - sm(c01((k - 0.1) / 1.0))) : 0; // (two cages on lifts come up through the sand, the bars go up, they walk out)
        this.lift = up; for (const w of N) { w.y = -up; if (up > 0.01) w.noStep = true; }
        if (g) { if (on(0.05)) { sfx('stoneGrind', this.pos, 1.1); sfx('rumble', 1.0, 0.7); } if (k < 1.1) for (const o of g) for (let i = 0; i < 2; i++) FX().dust(V(o.x + U.rand(-3, 3), 0.1, o.z + U.rand(-0.6, 0.6)), UP, SAND, 3); if (on(1.1)) for (const o of g) { snd('fpThud', V(o.x, 1, o.z)); snd('fpGate', V(o.x, 3, o.z), 0.9); } if (on(2.0)) for (const o of g) { snd('fpTaut', V(o.x, 6, o.z)); FX().dust(V(o.x, 0.3, o.z), UP, SAND, 16); Pl().addShake(0.12); }
          if (k > q && k < L - 1.5) for (const w of N) { const s = this.toward(w, w.to.x, w.to.z, w.i ? 4.4 : 3.6, dt, 0.25); if (s < 0.3 || s === 0) this.turn(w, Pl().pos.x, Pl().pos.z, 4, dt); } }
        const e = k - (L - 1.5); if (e > 0) { // (the heavy one beats the maul on his shield, the quick one draws his blades across each other, and the chain comes up taut)
          const [H, F] = N; this.turn(H, Pl().pos.x, Pl().pos.z, 4, dt); this.turn(F, Pl().pos.x, Pl().pos.z, 5, dt); const b = Math.sin(c01(e / 0.9) * PI * 3);
          Object.assign(H.ps, { pit: -0.1, hp: -0.25, ax: -0.16, ay: 1.2, az: 0.62 + 0.1 * b, aw: 0.55, ae: 0.25 + 0.25 * b, bx: 0.3, by: 1.25, bz: 0.55, bw: -0.25 }); H.pr = 12; Object.assign(F.ps, { pit: 0.05, hy: -0.12, ax: lerp(-0.1, -0.5, c01(e / 0.5)), ay: 1.35, az: 0.5, aw: 0.9, ae: 0.35, bx: lerp(0.1, 0.5, c01(e / 0.5)), by: 1.4, bz: 0.5, bw: -0.9, be: 0.35 }); F.pr = 12;
          for (const t of [0.15, 0.45, 0.75]) if (on(L - 1.5 + t)) { snd('fpTaut', H.pos.clone().setY(3)); FX().sparks(this.tipOf(H, 1.0), null, 8, IRONC, 6); } if (on(L - 1.3)) { snd('fpCut', F.pos.clone().setY(3)); FX().sparks(this.tipOf(F, 0.3), null, 12, 0xffe0b0, 7); } if (on(L - 0.9)) { sfx('monster', H.pos, 'roar', 0.62, 1.1); sfx('monster', F.pos, 'roar', 0.95, 0.8); Pl().addShake(0.3); }
          this.lenTo = Math.max(5, N[0].pos.distanceTo(N[1].pos) * lerp(1.1, 0.92, c01(e / 0.8))); }
        if (k > L) this.introEnd();
      }
      introEnd() { if (!this._placed) this.toPlaces(); this.state = 'fight'; this.lift = 0; for (const w of this.W) w.y = 0; for (const p of this.parts) p.invuln = false; this.introT = 99; if (this.gateW) this.gateOut = 0; this.cd = 0.8; }
      // ---------------------------------------------------------------- the change of form
      beginShift(n) {
        this.endAct(true); this.state = 'shift'; this.shT = 0; this.shN = n; BS.purgeHazards(this);
        for (const w of this.W) { w.open = w.stun = 0; w.y = 0; }
        if (n === 2) { const [H, F] = this.W; this.fall = this.fallWho !== undefined ? this.fallWho : H.took > F.took * 1.15 ? 0 : F.took > H.took * 1.15 ? 1 : Math.random() < 0.5 ? 0 : 1; const d = this.W[this.fall], s = other(d); d.up = false; d.dn = 0; d.part.alive = false; d.part.untargetable = true; d.part.st = {}; this.main = s.part; sfx('monster', d.pos, 'die', d.i ? 0.95 : 0.6, 1.3); FX().sparks(d.pos.clone().setY(3), null, 14, IRONC, 7); this.solo = true; this.sv = s; this.cut = false; if (!d.i) for (const k of ['au', 'st']) Object.defineProperty(d.part, k, { get: () => s.part[k], set: () => {}, configurable: true }); } // (what lies on the guardian is read from its first part: ui.js)
        else { this.phase = 3; sfx('monster', this.sv.pos, 'roar', this.sv.i ? 0.8 : 0.5, 1.4); }
      }
      updShift(dt) {
        const k0 = this.shT, k = (this.shT += dt), on = (t) => k0 < t && k >= t, s = this.sv, d = other(s), m = s.i ? -1 : 1, P = Pl(); // (m: the side the chain's hand is on: the heavy one's left, the quick one's right)
        if (this.shN === 2) {
          this.lenTo = Math.max(6, s.pos.distanceTo(d.pos) * (k < 2.2 ? 1.25 : 0.97));
          if (k < 1.0) { this.turn(s, d.pos.x, d.pos.z, 6, dt); Object.assign(s.ps, { hp: 0.15, pit: 0.2 }); }
          else if (k < 2.0) { const e = seg(k, 1.0, 1.3); Object.assign(s.ps, this.hands(s, { pit: lerp(0.3, -0.35, e), hy: -0.08, hp: lerp(0.2, -0.55, e), rf: -0.3, lf: 0.3, rx: -0.16, lx: 0.16, cx: 0.75, cy: 1.15, cz: 0.15, cw: 0.9, ce: 0.2, wx: 0.75, wy: 1.25, wz: 0.1, ww: 0.8, we: 0.9 })); s.pr = 12; if (on(1.3)) { sfx('monster', s.pos, 'roar', s.i ? 0.9 : 0.5, 1.6); P.addShake(0.45); } }
          else if (k < 2.55) { const e = seg(k, 2.0, 2.45); this.turn(s, d.pos.x, d.pos.z, 9, dt); Object.assign(s.ps, this.hands(s, { pit: 0.35 - 0.5 * e, yaw: m * (0.5 - 1.2 * e), hy: -0.24, rf: -0.4, lf: 0.4, cx: 0.35, cy: lerp(0.7, 1.5, e), cz: lerp(0.7, -0.15, e), cw: 0, ce: 0.2, wx: 0.1, wy: lerp(0.75, 1.5, e), wz: lerp(0.75, 0.1, e), ww: 0, we: 1.2 })); s.pr = 16; if (on(2.02)) snd('fpTaut', this.ch.p[8].clone()); }
          else { const e = c01((k - 2.55) / 0.8); this.turn(s, P.pos.x, P.pos.z, 5, dt); this.lenTo = 9; void e; }
          if (on(2.5) && !this.cut) this.tear();
          if (k > 3.5) this.shiftEnd(2);
        } else {
          this.turn(s, P.pos.x, P.pos.z, 4, dt); const e = seg(k, 0, 0.5);
          if (k < 0.8) { Object.assign(s.ps, this.hands(s, { pit: 0.55 * e, hy: -0.2 * e, hp: 0.3, wx: 0.12, wy: 1.5, wz: 0.35, ww: -0.3, we: 1.5, cx: 0.14, cy: 1.55, cz: 0.3, cw: 0, ce: 0.5, rf: -0.25, lf: 0.25 })); s.pr = 9; }
          else { Object.assign(s.ps, this.hands(s, { pit: -0.34, hp: -0.5, hy: -0.06, cx: 0.8, cy: 1.2, cz: 0.1, cw: 0.9, ce: 0.1, wx: 0.8, wy: 1.3, wz: 0.05, ww: 0.9, we: 0.7, rf: -0.3, lf: 0.3, rx: -0.16, lx: 0.16 })); s.pr = 14; }
          if (on(0.85)) this.bare();
          if (k > 2.2) this.shiftEnd(3);
        }
      }
      // the chain torn out of the fallen one's iron
      tear() {
        this.cut = true; const s = this.sv, d = other(s), e = this.endOf(d), p = e.clone(); snd('fpSnap', p); sfx('shieldBreak', p); FX().sparks(p, null, 26, IRONC, 10); FX().debris(p, this.J.M.iron, 9, 0.16, 7); Pl().addShake(0.35);
        const N = this.ch.n; if (s.i === 0) this.ch.pinB = false; else this.ch.pinA = false; for (let i = 0; i < N; i++) { const u = s.i ? 1 - i / (N - 1) : i / (N - 1); this.ch.q[i].addScaledVector(T0.copy(s.pos).sub(d.pos).setY(0).normalize(), -0.16 * u); this.ch.q[i].y -= 0.09 * u; }
        this.J.hook.visible = true;
        if (s.i === 0) { const c = this.J.B[0].wl.getWorldPosition(V()); this.J.B[0].wl.visible = false; FX().debris(c, this.J.M.shield, 16, 0.4, 7); snd('fpThud', c); FX().dust(c, UP, 0x6a4a30, 14); } else { this.J.B[1].wr.visible = false; }
      }
      // the helm gone, and the plates on him
      bare() {
        const s = this.sv, p = s.J.head.getWorldPosition(V()).add(V(0, 0.5, 0)); s.J.helm.visible = false; s.J.eyes.visible = true; s.J.arm.forEach((o, i) => { if (i % 2 === 0) o.visible = false; }); FX().debris(p, this.J.M.metal, 12, 0.3, 9); FX().debris(s.pos.clone().setY(3), this.J.M.metal, 10, 0.26, 7); FX().sparks(p, null, 24, IRONC, 9); snd('fpSnap', p); sfx('shieldBreak', p); sfx('monster', s.pos, 'roar', s.i ? 0.75 : 0.45, 1.7); Pl().addShake(0.5);
      }
      shiftEnd(n) { if (n === 2) { if (!this.cut) this.tear(); this.phase = 2; this.lead = this.sv.i; } this.state = 'fight'; this.cd = 0.5; this.graceT = 0.5; this.speedK = n === 3 ? 1.1 : 1; }
      // the fallen one: to his knees, then down on his face, and there he lies (where the floor goes, he goes with it)
      updDown(dt) {
        const d = other(this.sv), k = (d.dn += dt), e = seg(k, 0.55, 1.15); d.noStep = true; d.pr = k < 0.5 ? 7 : 9;
        Object.assign(d.ps, { hy: lerp(lerp(-0.1, -0.5, seg(k, 0, 0.5)), -0.02, e), rf: lerp(-0.3, 0.02, e), lf: lerp(0.1, -0.03, e), pit: lerp(0.3, 0.0, e), hp: 0.25 * e, hyw: 0.75 * e, yaw: 0.06, roll: 0.05, tx: 1.5 * e, ax: -0.55, ay: lerp(0.75, 1.55, e), az: lerp(0.3, 0.13, e), aw: lerp(-0.4, -1.5, e), ae: lerp(0.1, 0.7, e), bx: 0.5, by: lerp(0.7, 1.8, e), bz: lerp(0.28, 0.13, e), bw: lerp(0.3, d.i ? 1.5 : 0, e), be: lerp(0.1, d.i ? 0.5 : 0, e), ru: 0, lu: 0 });
        d.yL = -0.83 * d.J.K * e; if (k - dt < 1.1 && k >= 1.1) { snd('fpThud', d.pos.clone()); FX().dust(d.pos.clone().setY(0.2), UP, SAND, 26); Pl().addShake(0.25); }
        if (k > 1.4 && !this.floorAt(d.pos.x, d.pos.z, 0)) { d.fv = (d.fv || 0) + 20 * dt; d.fy = (d.fy || 0) - d.fv * dt; if (d.fy < -14) d.J.g.visible = false; } d.y = d.yL + (d.fy || 0);
      }
      // a pose told by what each hand does, for the one and the other alike: c.. the chain's hand, w.. the weapon's (x out to its own side)
      hands(w, o) { const m = w.i ? -1 : 1, q = {}; for (const k in o) { const h = k[0], r = k.slice(1); if (k.length === 2 && (h === 'c' || h === 'w') && 'xyzwe'.includes(r)) { const L = (h === 'c') === (m > 0); q[(L ? 'b' : 'a') + r] = (r === 'x' || r === 'w' ? (L ? 1 : -1) : 1) * o[k]; } else q[k] = o[k]; } return q; }
      // ---------------------------------------------------------------- the openings
      updOpen(w, dt) { w.open -= dt; w.busy = true; Object.assign(w.ps, w.i ? { pit: 0.62, hy: -0.2, hp: -0.3, rf: 0.24, lf: -0.2, ax: -0.3, ay: 0.72, az: 0.42, aw: 0.2, ae: -0.9, bx: 0.24, by: 0.78, bz: 0.36, bw: -0.2, be: -0.9 } : { pit: 0.55, hy: -0.16, hp: -0.25, ax: -0.34, ay: 0.95, az: 0.5, aw: 0.1, ae: -1.2, bx: 0.36, by: 0.9, bz: 0.4, bw: 0.3, be: -0.2 }); w.pr = 6; }
      updStun(w, dt) { w.stun -= dt; w.busy = true; const o = Math.sin(this.t * 2.6 + w.i) * 0.14; Object.assign(w.ps, { hy: -0.47, hz: -0.05, rf: -0.42, lf: 0.2, pit: 0.5, roll: o, hp: 0.25, hyw: o * 1.5, ax: -0.44, ay: 0.62, az: 0.34, aw: -0.5, ae: -0.5, bx: 0.44, by: 0.66, bz: 0.3, bw: 0.5, be: -0.4 }); w.pr = 7; w.noStep = true; if (w.stun <= 0) { w.stun = 0; this.cd = Math.max(this.cd, 0.5); } }
      daze(w, t) { w.open = 0; w.stun = t; FX().dust(w.pos.clone().setY(0.2), UP, SAND, 14); sfx('monster', w.pos, 'hurt', w.i ? 1.0 : 0.65, 1.0); }
      // the chain run against a pillar: both of them pulled up short
      caught() { const p = this.ch.p[8].clone(); this.endAct(true); snd('fpSnap', p); snd('fpTaut', p); FX().sparks(p, null, 18, IRONC, 8); Pl().addShake(0.3); for (const w of this.W) if (w.up) this.daze(w, 2.4); this.cd = 0.8; G.ui.toastSmall('鎖が柱に絡んだ'); }
      // ---------------------------------------------------------------- which, and how it is run
      choose() {
        const W = this.W, ok = (w) => w.up && !(w.open > 0.15) && !(w.stun > 0), free = !BS.bigFree || BS.bigFree(this), hv = BS.heavyMul ? BS.heavyMul() : 1, M = [], d0 = this.dist(W[this.lead]);
        for (const a of ATTACKS) {
          if (a.solo && !this.solo || a.duo && this.solo || (a.phase || 1) > this.phase) continue; if (!free && BS.isBig && BS.isBig(this, a)) continue; if (a.gap && this.t - (this.lastAt[a.k] ?? -99) < a.gap) continue;
          const w = a.duo ? W[0] : a.solo ? this.sv : W[a.who]; if (!ok(w) || (a.duo && !ok(W[1]))) continue;
          // (each is as far from you as he himself is: told as if from where the first of them stands)
          const e = d0 - this.dist(w); M.push(Object.assign({}, a, { min: (a.min || 0) + e, max: (a.max ?? 99) + e, of: a }));
        }
        const L = M.length ? BS.reach(M, d0).map((q) => q.of) : M;
        if (!L.length) { this.cd = 0.3; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy ? hv : 1) * (a.who !== undefined && a.who === this.lastWho ? 0.6 : 1); let x = Math.random() * L.reduce((s, a) => s + wt(a), 0), q = L[0]; for (const a of L) { x -= wt(a); if (x <= 0) { q = a; break; } } this.startAct(q);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastWho = spec.who; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      // one of them left up in the air by a blow cut short: down he falls from where he is (after)
      letDown() { for (const w of this.W) if (w.y > 0 && w.up) { if (w.y > 0.6) { w.drop = Math.max(w.drop || 0, w.y); w.dv = 0; } w.y = 0; } }
      // what they have thrown and is still on its way goes with them
      dropShots() { for (const p of C().projectiles) if (p.owner === 'enemy' && (p.look === 'fpknife' || p.look === 'fpweight') && (!p.attacker || this.parts2.includes(p.attacker))) { p.dmg = 0; p.life = 0; } }
      endAct() { this.dropTeles(); this.act = null; this.letDown(); for (const w of this.W) { w.pc.tx = U.wrapAngle(w.pc.tx || 0); w.ps.tx = 0; } const k = this.J.B[1].kn; if (k) { k.visible = false; this.J.B[1].wl.visible = true; } this.J.B[0].wt.visible = false; }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[this.phase - 1]; }
      runAct(dt) {
        const a = this.act, r = this.atkRate();
        if (a.airB) { if (!a.by) a.by = a.sp.by ? a.sp.by(this) : [0, 1]; if (a.by.some((i) => !this.W[i].up)) this.end(0.1); else if (this['a_' + a.k](a) && this.act === a) this.end(0.3); return; } // (a blow at one up in the air, fboss_air.js: it keeps its own time, and its `who` is the player it goes for)
        if (a.solo && !this.solo || a.duo && this.solo || (a.who !== undefined && !this.W[a.who].up)) { this.end(0.1); return; } // (one the tests force out of its form)
        FX().teleK = r; try { a.t += dt * r; if (!a.by) a.by = a.duo ? [0, 1] : a.solo ? [this.sv.i] : [a.who]; if (this['a_' + a.k](a, dt * r, dt)) { if (this.act === a) this.end(a.cdN); } } finally { FX().teleK = 1; }
      }
      wall(w, t, o) { w.open = Math.max(w.open, t); void o; }
      // ---------------------------------------------------------------- the blows
      // 鎖の薙ぎ払い: the two of them run to either side and through the pit with the chain between: low along the sand, or taut at the breast
      lanes() {
        const P = Pl(), [H, F] = this.W, hs = 5.1, mx = (H.pos.x + F.pos.x) / 2, mz = (H.pos.z + F.pos.z) / 2, a0 = Math.atan2(P.pos.x - mx, P.pos.z - mz); let best = null, bs = 6.5;
        for (let i = 0; i < 16; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 8, dx = Math.sin(a), dz = Math.cos(a), lx = dz, lz = -dx; for (const back of [8.5, 6.5]) { const cx = P.pos.x - dx * back, cz = P.pos.z - dz * back, hx = cx - lx * hs, hz = cz - lz * hs, fx = cx + lx * hs, fz = cz + lz * hs, n = Math.min(this.free(hx, hz, dx, dz, 19, 1.5), this.free(fx, fz, dx, dz, 19, 1.3)); if (n < back + 2) continue; const far = Math.max(Math.hypot(hx - H.pos.x, hz - H.pos.z), Math.hypot(fx - F.pos.x, fz - F.pos.z)), sc = n + 4 - far * 0.55 - Math.abs(U.wrapAngle(a - a0)) * 0.8; if (sc > bs || (!best && sc > -3)) { bs = Math.max(bs, sc); best = { dx, dz, lx, lz, cx, cz, n, hs, yaw: a, at: [[hx, hz], [fx, fz]] }; } } }
        return best;
      }
      a_sweep(a, dt, rdt) {
        const W = this.W, ch = this.ch, P = Pl(); if (!a.go) { a.go = this.lanes(); if (!a.go) { this.lastAt.sweep = this.t; a.cdN = 0.1; return true; } a.t = 0; a.st = 0; if (a.hi === undefined) { this.hiN = !this.hiN; a.hi = this.hiN; } a.n = a.n ?? (this.hp / this.maxHp < 0.78 ? 2 : 1); a.step = 0; }
        const g = a.go, pose = (k, run) => { for (const w of W) { const s = w.i ? -1 : 1; w.pr = run ? 14 : 8; // (the chain's arm out toward the other, low or at the breast; the weight thrown away from it)
          const hnd = a.hi ? { cx: 0.78, cy: 0.72, cz: -0.02, hy: -0.3, pit: 0.5 } : { cx: 0.66, cy: 0.44, cz: 0.02, hy: -0.4, pit: 0.62 }; Object.assign(w.ps, this.hands(w, { hy: hnd.hy * k, pit: lerp(0.2, hnd.pit, k), roll: -s * 0.1 * k, hp: -0.4 * k, cx: hnd.cx, cy: lerp(1.0, hnd.cy, k), cz: hnd.cz, cw: 0.2, ce: 0, wx: 0.4, wy: 1.0, wz: w.i ? 0.45 : 0.3, ww: 0.3, we: w.i ? 0.3 : 1.2, rf: -0.34, lf: 0.34 })); } };
        const guide = (k) => { const y = a.hi ? NUM.high : NUM.low, bow = a.hi ? 0.35 : 1.5; ch.gd = 0.55 * k; ch.way = (i, u, o) => { o.lerpVectors(ch.A, ch.B, u); const e = c01(Math.min(u, 1 - u) * (a.hi ? 14 : 9)); o.y = lerp(o.y, y, e); const q = Math.sin(u * PI) * bow * (a.st === 2 ? 1 : 0.3); o.x -= g.dx * q; o.z -= g.dz * q; }; this.lenTo = W[0].pos.distanceTo(W[1].pos) * (a.hi ? 1.0 : 1.1); };
        if (a.st === 0) { // to their places
          let far = 0; for (const w of W) { const [x, z] = g.at[w.i], d = Math.hypot(x - w.pos.x, z - w.pos.z); far = Math.max(far, d); if (d > 0.5) { this.turn(w, x, z, 12, rdt); this.toward(w, x, z, NUM.run * 1.15, dt, 0.2); } else this.turn(w, w.pos.x + g.dx, w.pos.z + g.dz, 12, rdt); } this.lenTo = Math.max(7, W[0].pos.distanceTo(W[1].pos) * 1.12);
          if (far < 0.5 || a.t > 2.6) { if (far > 3) { a.cdN = 0.1; return true; } a.st = 1; a.t = 0; a.say = a.hi; for (const w of W) w.sx = w.pos.x, w.sz = w.pos.z; const mx = (W[0].pos.x + W[1].pos.x) / 2, mz = (W[0].pos.z + W[1].pos.z) / 2; a.w = a.wind; this.line(V(mx, 0, mz), V(mx + g.dx * g.n, 0, mz + g.dz * g.n), g.hs * 2 - 0.6, a.w, a.hi ? CHIGH : CLOW); this.hint(a.hi ? 'high' : 'low', a.hi ? HIGH : LOW); sfx('attackWind', W[0].pos, true); snd(a.hi ? 'fpTaut' : 'fpDrag', V(mx, 1, mz), 0.9); }
          return false;
        }
        if (a.st === 1) { // the chain laid low or drawn taut: seen before they go
          for (const w of W) { this.turn(w, w.pos.x + g.dx, w.pos.z + g.dz, 12, rdt); } pose(seg(a.t, 0, 0.35), false); guide(seg(a.t, 0.05, 0.45)); a.fx = (a.fx || 0) - rdt; if (a.fx <= 0) { a.fx = 0.07; const i = 2 + Math.floor(Math.random() * (ch.n - 4)); if (a.hi) FX().sparks(ch.p[i].clone(), null, 2, CHIGH, 2); else FX().dust(ch.p[i].clone().setY(0.1), UP, SAND, 2); }
          if (a.t >= a.w) { a.st = 2; a.t = 0; a.s = 0; a.pass = (a.pass || 0) + 1; a.hitP = false; for (const w of W) snd('fpCut', w.pos.clone().setY(2)); sfx('whoosh', 0.9, 0.9); } return false;
        }
        if (a.st === 2) {
          const v = 15.5 * Math.min(1, 0.45 + a.t * 3.2); a.s += v * dt; let bl = false; for (const w of W) { w.yaw = g.yaw; if (this.go(w, g.dx, g.dz, v, dt)) bl = true; } pose(1, true); guide(1);
          a.fx -= rdt; if (a.fx <= 0) { a.fx = 0.035; for (const i of [3, 6, 9, 12]) { const p = ch.p[i].clone(); if (a.hi) { if (Math.random() < 0.3) FX().sparks(p, null, 2, CHIGH, 3); } else { p.y = 0.15; FX().dust(p, UP, SAND, 2); if (Math.random() < 0.5) FX().sparks(p, null, 3, IRONC, 5); } } } a.sn = (a.sn || 0) - rdt; if (a.sn <= 0) { a.sn = 0.3; snd('fpDrag', ch.p[8].clone(), 0.4); }
          const ps = a.pass; this.each(a, ps, { hitP: false }, () => { if (a.hitP) return; const P2 = Pl(), nr = W.find((w) => Math.hypot(P2.pos.x - w.pos.x, P2.pos.z - w.pos.z) < 1.55 && P2.pos.y < 3.4); if (nr || ch.struck(P2, 0.5, 0, ch.n - 1)) { a.hitP = true; this.hit(nr || W[0], a.dmg); P2.vel.x += g.dx * 8; P2.vel.z += g.dz * 8; P2.vel.y = Math.max(P2.vel.y, a.hi ? 2.5 : 5); snd('fpTaut', P2.pos.clone()); } });
          if (ch.stuck && a.s > 1 && ch.tens > 1.08) { a.cg = (a.cg || 0) + rdt; if (a.cg > 0.07) { this.caught(); return true; } } else a.cg = 0;
          if (a.s >= g.n - 1.2 || bl || a.t > 2) { a.st = 3; a.t = 0; } return false;
        }
        // they dig their heels in
        const q = 1 - c01(a.t / 0.4); for (const w of W) if (q > 0) this.go(w, g.dx, g.dz, 11 * q * q, dt); pose(0.6, false); if (a.t < 0.3) for (const w of W) if (Math.random() < 0.5) FX().dust(w.pos.clone().setY(0.1), UP, SAND, 3);
        if (a.t > 0.45) { a.step++; if (a.step < a.n) { a.hi = !a.hi; a.say = undefined; const n = this.lanes(); if (n) { a.go = n; a.st = 0; a.t = 0; return false; } } for (const w of W) w.open = 1.15; return true; } return false;
      }
      // 鎖の振り回し: the heavy one whirls the quick one round him on the chain at the height of a man's breast, and lets him go at you
      a_swing(a, dt, rdt) {
        const [H, F] = this.W, ch = this.ch, P = Pl(), W0 = a.wind;
        if (!a.st) { const d = this.dist(H); this.turn(H, P.pos.x, P.pos.z, 6, rdt); const hx = H.pos.x, hz = H.pos.z; let R = 9.2; for (let i = 0; i < 12; i++) { const q = i * PI / 6; R = Math.min(R, this.free(hx, hz, Math.sin(q), Math.cos(q), 10, 0.9) - 0.9); } if (d > 6.5 && a.t < 1.6) { this.toward(H, P.pos.x, P.pos.z, NUM.run * 0.85, dt, 6); this.lenTo = Math.max(6, H.pos.distanceTo(F.pos) * 1.1); this.toward(F, H.pos.x, H.pos.z, NUM.run, dt, 6.5); return false; } if (R < 6) { a.cdN = 0.1; return true; }
          a.st = 1; a.t = 0; a.R = R; a.th = Math.atan2(F.pos.x - hx, F.pos.z - hz); a.c = H.pos.clone().setY(0); this.circle(a.c, R + 1.5, W0 + 0.35, CHIGH); this.hint('swing'); sfx('attackWind', H.pos, true); snd('chainUp', H.pos.clone().setY(2)); }
        const R = a.R, L = R - 1.9, sp2 = 2 * PI / 1.05;
        const set = (lift) => { // (he lies out along the chain, his feet to the outside, head in)
          F.noStep = true; const r = R; F.pos.x = a.c.x + Math.sin(a.th) * r; F.pos.z = a.c.z + Math.cos(a.th) * r; F.yaw = U.wrapAngle(a.th + PI); F.y = lerp(0, -0.52, lift); Object.assign(F.ps, { tx: 1.32 * lift, pit: 0.1, hy: 0, hp: -0.6 * lift, rf: lerp(-0.3, 0.06, lift), lf: lerp(0.3, -0.12, lift), ax: -0.12, ay: lerp(1.3, 2.05, lift), az: lerp(0.5, 0.12, lift), aw: 0, ae: lerp(0.3, 1.5, lift), bx: 0.55, by: 1.35, bz: 0.3, bw: 1.1, be: 0.1 }); F.pr = 12; };
        const hold = (k) => { H.yaw = U.wrapAngle(a.th - 0.5); H.noStep = a.st === 1; Object.assign(H.ps, { hy: -0.28, pit: 0.34, yaw: 0.35, roll: -0.16 * k, hp: -0.2, rf: -0.34, lf: 0.34, rx: -0.14, lx: 0.14, bx: 0.5, by: 0.66, bz: 0.55, bw: 0.5, be: 0, ax: -0.5, ay: 1.05, az: -0.2, aw: -2.4, ae: 0.2 }); H.pr = 12; ch.gd = 0.6 * k; const y = NUM.high; ch.way = (i, u, o) => { o.lerpVectors(ch.A, ch.B, u); o.y = lerp(o.y, y, c01(Math.min(u, 1 - u) * 14)); }; this.lenTo = L; };
        if (a.st === 1) { const k = a.t / W0, tx = a.c.x + Math.sin(a.th) * (R - 0.6), tz = a.c.z + Math.cos(a.th) * (R - 0.6), d = Math.hypot(tx - F.pos.x, tz - F.pos.z); hold(seg(k, 0.35, 0.9)); this.turn(F, H.pos.x, H.pos.z, 9, rdt); if (d > 0.3) this.toward(F, tx, tz, NUM.run * 1.3, dt, 0.2); Object.assign(F.ps, { hy: -0.3 * k, pit: -0.2, rf: 0.35, lf: -0.3, ax: -0.1, ay: 1.0, az: 0.65, aw: 0, ae: 0.4 }); if (k > 0.75) { a.th += sp2 * 0.5 * (k - 0.75) * 4 * 0.5 * dt; set(seg(k, 0.75, 1)); } if (k >= 1) { a.st = 2; a.t = 0; a.a0 = a.th; a.nh = 0; } return false; }
        if (a.st === 2) { const T = 2 * 1.05 + 0.1; a.th += sp2 * Math.min(1, 0.6 + a.t * 1.2) * dt; set(1); hold(1); a.sn = (a.sn || 0) - rdt; if (a.sn <= 0) { a.sn = 0.52; sfx('whoosh', 0.55, 0.9); snd('chainWhirl', H.pos.clone().setY(2)); } if (Math.random() < rdt * 20) FX().dust(H.pos.clone().setY(0.1), UP, SAND, 2);
          this.each(a, 0, { nh: 0 }, () => { a.nh -= dt; if (a.nh > 0) return; const Q = Pl(), nb = Math.hypot(Q.pos.x - F.pos.x, Q.pos.z - F.pos.z) < 1.7 && !Q.crouching && Q.pos.y < 2.3; if (nb || ch.struck(Q, 0.5, 1, ch.n - 1)) { a.nh = 0.7; this.hit(nb ? F : H, a.dmg); const ox = Q.pos.x - a.c.x, oz = Q.pos.z - a.c.z, l = Math.hypot(ox, oz) || 1; Q.vel.x += ox / l * 9; Q.vel.z += oz / l * 9; Q.vel.y = Math.max(Q.vel.y, 4); } });
          if (ch.stuck && ch.tens > 1.12) { this.caught(); return true; }
          if (a.t > T) { a.st = 3; a.t = 0; this.fly(a, F, 12.5, 1.25, H); } return false; }
        if (a.st === 3) { H.busy = true; Object.assign(H.ps, { hy: -0.2, pit: 0.5, yaw: -0.3, bx: 0.3, by: 1.0, bz: 0.8, bw: 0, rf: -0.3, lf: 0.4 }); this.lenTo = 14; if (!this.flying(a, F, dt)) return false; this.landed(a, F, 3.4, a.dmgL); H.open = 0.9; F.open = 1.1; return true; }
        return true;
      }
      // a leap at you: where it comes down is marked as he leaves the ground
      fly(a, w, max, T, from) {
        const P = Pl(), o = from || w, dx = P.pos.x + P.vel.x * 0.25 - o.pos.x, dz = P.pos.z + P.vel.z * 0.25 - o.pos.z, d = Math.hypot(dx, dz) || 1, m = Math.min(d, max), to = V(o.pos.x + dx / d * m, 0, o.pos.z + dz / d * m), wd = this.world; if (!this.solo) { const H = other(w), hx = to.x - H.pos.x, hz = to.z - H.pos.z, hd = Math.hypot(hx, hz); if (hd > 13.5) { to.x = H.pos.x + hx / hd * 13.5; to.z = H.pos.z + hz / hd * 13.5; } } to.x = clamp(to.x, 2, wd.W - 2); to.z = clamp(to.z, 2, (wd.arenaD || wd.D) - 2);
        const p = this.as(w, () => (BS.leapTo && wd.query ? BS.leapTo(this, to, 4.2) : to)); if (!this.floorAt(p.x, p.z, 0.9)) { p.x = w.pos.x; p.z = w.pos.z; } a.f0 = w.pos.clone(); a.f1 = V(p.x, 0, p.z); a.fh = Math.min(4.2, p.arc || 4.2); a.fT = T; a.ft = 0; a.y0 = w.y; w.yaw = d > 0.5 ? Math.atan2(p.x - w.pos.x, p.z - w.pos.z) : w.yaw; this.circle(a.f1, a.k === 'leap' ? a.r : 3.4, T, 0xff5030); snd('fpCut', w.pos.clone().setY(3)); sfx('monster', w.pos, 'grunt', 1.0, 0.8);
      }
      flying(a, w, dt) {
        a.ft += dt; const k = c01(a.ft / a.fT), e = seg(k, 0.1, 0.72); w.noStep = true; w.pos.x = lerp(a.f0.x, a.f1.x, k); w.pos.z = lerp(a.f0.z, a.f1.z, k); w.y = lerp(a.y0, 0, k) + Math.sin(k * PI) * a.fh; w.ps.tx = e * 2 * PI; w.pc.tx = w.ps.tx; const c = Math.sin(c01(k * 1.3) * PI);
        Object.assign(w.ps, { hy: 0.05, pit: 0.3 + 0.5 * c, rf: 0.2, lf: -0.1, ru: 0.45 * c, lu: 0.5 * c, hp: -0.1, ax: -0.3, ay: lerp(1.3, 2.0, k), az: lerp(0.4, 0.1, k), aw: -0.1, ae: lerp(0.6, 1.9, k), bx: 0.3, by: lerp(1.3, 2.0, k), bz: lerp(0.4, 0.1, k), bw: 0.1, be: lerp(0.6, 1.9, k) }); w.pr = 16; return k >= 1;
      }
      landed(a, w, r, dmg) {
        w.y = 0; w.pc.tx = w.ps.tx = 0; const c = V(w.pos.x, 0, w.pos.z); Object.assign(w.ps, { hy: -0.45, pit: 0.8, ax: -0.25, ay: 0.55, az: 0.7, aw: 0, ae: -0.3, bx: 0.25, by: 0.55, bz: 0.7, bw: 0, be: -0.3, rf: -0.4, lf: 0.35 }); Object.assign(w.pc, { hy: -0.4, pit: 0.7, ay: 0.7, by: 0.7, ae: -0.2, be: -0.2 }); snd('fpThud', c); FX().dust(c.clone().setY(0.2), UP, SAND, 26); FX().debris(c.clone().setY(0.3), this.J.M.leather, 6, 0.16, 6); sfx('impact', c, 'stone'); Pl().addShake(Math.max(0.1, 0.45 - this.dist(w) * 0.02));
        this.area(() => { const P = Pl(), q = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (q < r + 0.1 && this.over() < 2) { this.hurtPlayer(dmg, 'aoe', c.clone()); const l = q || 1; P.vel.x += (P.pos.x - c.x) / l * 7; P.vel.z += (P.pos.z - c.z) / l * 7; P.vel.y = Math.max(P.vel.y, 4); } });
      }
      // 大槌: brought down on a mark before him, and the shock runs out over the sand (jump it)
      a_slam(a, dt, rdt) {
        const w = this.W[0], P = Pl(), W = a.step ? 0.98 : a.wind, t = a.t;
        if (!a.go) { a.go = 1; a.m = V(); a.c = null; a.hitD = false; sfx('attackWind', w.pos, true); this.hint('slam'); sfx('monster', w.pos, 'grunt', 0.6, 0.8); }
        if (t < W) { const k = t / W, lock = k > 0.62; if (!lock) { this.turn(w, P.pos.x, P.pos.z, 7, rdt); const d = this.dist(w); if (d > 4.4) this.go(w, Math.sin(w.yaw), Math.cos(w.yaw), Math.min(7.5, (d - 4) * 4), dt); } if (!a.c) { this.fw(w, a.m).multiplyScalar(3.9).add(w.pos).setY(0); if (lock) a.c = a.m.clone(); } if (!a.tele) a.tele = this.circle(a.m.clone(), a.r, W, 0xff5030); else FX().teleMove(a.tele, a.c || a.m);
          const e = seg(k, 0.05, 0.7); Object.assign(w.ps, { pit: lerp(0.1, -0.3, e), yaw: -0.25 * e, hy: -0.04, hp: -0.05, rf: -0.32, lf: 0.3, rx: -0.12, lx: 0.12, ax: -0.24, ay: lerp(1.3, 2.05, e), az: lerp(0.2, -0.12, e), aw: 0, ae: lerp(1.9, 2.55, e), bx: 0.42, by: 1.3, bz: 0.5, bw: 0.3 }); w.pr = 9; return false; }
        const u = t - W, k = c01(u / 0.13); Object.assign(w.ps, { pit: 0.85, yaw: 0.18, hy: -0.34, hz: 0.12, hp: -0.35, rf: -0.45, lf: 0.45, rx: -0.14, lx: 0.14, ax: -0.1, ay: lerp(1.7, 0.72, k), az: lerp(0.5, 0.75, k), aw: 0, ae: lerp(1.2, -0.42, k), bx: 0.45, by: 0.95, bz: 0.15, bw: 0.7 }); w.pr = 34;
        if (k >= 1 && !a.hitD) { a.hitD = true; const c = (a.c = a.c || a.m).clone(); a.t1 = a.t; snd('fpThud', c); sfx('impact', c, 'metal'); FX().dust(c.clone().setY(0.2), UP, SAND, 34); FX().debris(c.clone().setY(0.3), this.J.M.leather, 10, 0.2, 8); FX().sparks(c.clone().setY(0.4), null, 14, IRONC, 8); if (G.vfx.quake) G.vfx.quake(c, 3, 0.4); G.vfx.nova(c, a.rw, a.rw / 11, { style: 'shock', dome: false, ground: SAND, lin: true, hw: 0.7 }); Pl().addShake(Math.max(0.15, 0.7 - this.dist(w) * 0.02));
          this.area(() => { const Q = Pl(), d = Math.hypot(Q.pos.x - c.x, Q.pos.z - c.z); if (d < a.r + 0.1 && this.over() < 2.4) { a.by0 = 1; this.hurtPlayer(a.dmg, 'aoe', c.clone()); const l = d || 1; Q.vel.x += (Q.pos.x - c.x) / l * 8; Q.vel.z += (Q.pos.z - c.z) / l * 8; Q.vel.y = Math.max(Q.vel.y, 5); } }); }
        if (a.hitD) { const r1 = (a.t - a.t1) * 11, r0 = r1 - 11 * dt; if (r1 < a.rw + 0.5) this.area(() => { const Q = Pl(), d = Math.hypot(Q.pos.x - a.c.x, Q.pos.z - a.c.z); if (!a.rh && d > a.r - 0.3 && d < a.rw && d > r0 - 0.7 && d < r1 + 0.3 && this.over(a.ontoLow) < 0.45) { a.rh = 1; this.hurtPlayer(a.dmgS, 'aoe', a.c.clone()); Q.vel.y = Math.max(Q.vel.y, 5); } }, a, a.step, { rh: 0 }, 0.45); }
        if (u > 0.13 + (a.step + 1 < a.n ? 0.55 : 0.75)) { const n = this.phase >= 3 ? 2 : 1; a.n = n; if (a.step + 1 < n) { a.step++; a.t = 0; a.go = 0; a.tele = null; a.hitD = false; a.rh = 0; return false; } w.open = 1.0; return true; } return false;
      }
      // 盾の突進: behind the shield down a lane; what stands in it stops him, and he is the worse for it
      a_bash(a, dt, rdt) {
        const w = this.W[0], P = Pl(), W = a.wind, t = a.t; const tuck = { pit: 0.5, hy: -0.22, yaw: 0.3, hp: -0.3, rf: -0.45, lf: 0.35, bx: 0.1, by: 1.08, bz: 0.66, bw: 0, be: 0.05, ax: -0.5, ay: 1.05, az: -0.2, aw: 0.3, ae: 1.5 };
        if (!a.go) { if (t < W * 0.45) { this.turn(w, P.pos.x, P.pos.z, 8, rdt); Object.assign(w.ps, tuck); this.hint('bash'); return false; } a.go = this.fw(w); a.n = Math.max(3, Math.min(14, this.free(w.pos.x, w.pos.z, a.go.x, a.go.z, 14, 1.1) + 1.2)); this.line(w.pos.clone().setY(0), w.pos.clone().addScaledVector(a.go, a.n + 1.5).setY(0), a.wid, W * 0.55 + 0.05, 0xff5030); sfx('attackWind', w.pos, true); a.s = 0; }
        Object.assign(w.ps, tuck); w.pr = 12; if (t < W) { w.ps.hz = -0.15; if (Math.random() < rdt * 12) FX().dust(w.pos.clone().setY(0.1), UP, SAND, 2); return false; }
        if (!a.st) { if (!a.s) { sfx('monster', w.pos, 'roar', 0.7, 0.9); sfx('whoosh', 0.8, 0.9); } const v = 14 * Math.min(1, 0.4 + (t - W) * 3); a.s += v * dt; w.yaw = Math.atan2(a.go.x, a.go.z); const bl = this.go(w, a.go.x, a.go.z, v, dt); if (Math.random() < rdt * 30) FX().dust(w.pos.clone().setY(0.1), UP, SAND, 3);
          const f = a.go; this.each(a, 0, { hitP: false }, () => { const Q = Pl(), rx = Q.pos.x - w.pos.x, rz = Q.pos.z - w.pos.z, al = rx * f.x + rz * f.z, lt = Math.abs(rx * f.z - rz * f.x); if (!a.hitP && al > -1.2 && al < 2.5 && lt < a.wid / 2 && Q.pos.y < 3) { a.hitP = true; this.hit(w, a.dmg); Q.vel.x += f.x * 13; Q.vel.z += f.z * 13; Q.vel.y = Math.max(Q.vel.y, 5); snd('fpThud', Q.pos.clone()); } });
          if (bl && typeof bl === 'object' && a.s > 1) { const c = w.pos.clone().addScaledVector(f, 1.8).setY(2); snd('fpThud', c); sfx('impact', c, 'metal'); FX().debris(c, this.J.M.wood, 10, 0.3, 7); FX().dust(c, UP, SAND, 18); Pl().addShake(0.4); this.daze(w, 1.9); return true; } if (bl || a.s >= a.n) { a.st = 1; a.t1 = t; } return false; }
        const q = c01((t - a.t1) / 0.45); if (q < 1 && this.floorAt(w.pos.x + a.go.x * 2, w.pos.z + a.go.z * 2, 0)) this.go(w, a.go.x, a.go.z, 8 * (1 - q) * (1 - q), dt); if (q >= 1) { w.open = 1.15; return true; } return false;
      }
      // 二刀の連斬: one blade, the other, then both, with a step in behind each
      a_swipe(a, dt, rdt) {
        const w = this.W[1], P = Pl(), n = this.phase >= 3 ? 4 : 3, last = a.step === n - 1, W = a.step ? (last ? 0.72 : 0.6) : a.wind, t = a.t, r = last ? a.r + 0.5 : a.r, hf = last ? 1.25 : 1.15, L = a.step % 2 === 1;
        if (!a.go) { a.go = 1; a.hitD = false; if (!a.step) { this.hint('swipe'); sfx('attackWind', w.pos, false); } a.tele = this.circle(w.pos.clone().setY(0), r, W, 0xff5030, [w.yaw, hf]); }
        const wind = last ? { ax: -0.5, ay: 1.75, az: -0.1, aw: -0.8, ae: 2.2, bx: 0.5, by: 1.75, bz: -0.1, bw: 0.8, be: 2.2, pit: -0.12, yaw: 0 } : L ? { bx: 0.6, by: 1.5, bz: -0.12, bw: 2.0, be: 0.5, ax: -0.3, ay: 0.95, az: 0.3, aw: 0.2, ae: 0.1, yaw: 0.75, pit: 0.2 } : { ax: -0.6, ay: 1.5, az: -0.12, aw: -2.0, ae: 0.5, bx: 0.3, by: 0.95, bz: 0.3, bw: -0.2, be: 0.1, yaw: -0.75, pit: 0.2 };
        const cut = last ? { ax: 0.12, ay: 0.75, az: 0.6, aw: 0.7, ae: -0.5, bx: -0.12, by: 0.8, bz: 0.6, bw: -0.7, be: -0.5, pit: 0.7, yaw: 0, hy: -0.3 } : L ? { bx: -0.3, by: 0.9, bz: 0.52, bw: -1.5, be: -0.15, ax: -0.5, ay: 1.1, az: -0.1, aw: -1.4, ae: 0.2, yaw: -0.8, pit: 0.45 } : { ax: 0.3, ay: 0.9, az: 0.52, aw: 1.5, ae: -0.15, bx: 0.5, by: 1.1, bz: -0.1, bw: 1.4, be: 0.2, yaw: 0.8, pit: 0.45 };
        if (t < W) { const k = t / W, d = this.dist(w); if (k < 0.55) { this.turn(w, P.pos.x, P.pos.z, 9, rdt); if (d > 3.5) this.go(w, Math.sin(w.yaw), Math.cos(w.yaw), Math.min(a.step ? 6 : 7, (d - 3.3) * 4), dt); } FX().teleMove(a.tele, w.pos.clone().setY(0), w.yaw); Object.assign(w.ps, { hy: -0.2, hp: -0.2, rf: L ? 0.35 : -0.35, lf: L ? -0.35 : 0.35 }, wind); w.pr = 13; return false; }
        const u = t - W; Object.assign(w.ps, { hy: -0.26, hp: -0.25, rf: L ? -0.3 : 0.4, lf: L ? 0.4 : -0.3 }, cut); w.pr = 30;
        if (!a.hitD && u > 0.07) { a.hitD = true; snd('fpCut', w.pos.clone().setY(2)); const f = this.fw(w), c = w.pos.clone().setY(1.7), yaw = w.yaw; G.vfx.slash && G.vfx.slash(c, f, r, last ? 1.6 : 1.1, 0xe8dcc8, { tilt: last ? 1.3 : L ? -0.25 : 0.25, dur: 0.14, r0: 1.2 });
          this.each(a, a.step, {}, () => { const Q = Pl(), dx = Q.pos.x - w.pos.x, dz = Q.pos.z - w.pos.z, d = Math.hypot(dx, dz); if (d < r && Math.abs(U.wrapAngle(Math.atan2(dx, dz) - yaw)) < hf + 0.4 / Math.max(0.6, d) && Q.pos.y < 3) { this.hit(w, last ? a.dmg * 1.35 : a.dmg); Q.vel.x += f.x * 4; Q.vel.z += f.z * 4; } }); if (last) { FX().sparks(c.clone().addScaledVector(f, 2.6).setY(0.3), null, 12, IRONC, 7); FX().dust(c.clone().addScaledVector(f, 2.6).setY(0.1), UP, SAND, 8); } }
        if (u > (last ? 0.5 : 0.2)) { if (!last) { a.step++; a.t = 0; a.go = 0; return false; } w.open = 1.05; return true; } return false;
      }
      // 飛びかかり: up and over, both blades down where he lands
      a_leap(a, dt, rdt) {
        const w = this.W[1], P = Pl(); if (!a.st) { this.turn(w, P.pos.x, P.pos.z, 9, rdt); const k = a.t / a.wind; this.hint('leap'); Object.assign(w.ps, { hy: -0.42 * k, pit: 0.7, hp: -0.5, rf: 0.25, lf: -0.3, ax: -0.5, ay: 0.95, az: -0.3, aw: -2.7, ae: 0.1, bx: 0.5, by: 0.95, bz: -0.3, bw: 2.7, be: 0.1 }); w.pr = 9; if (!a.sn) { a.sn = 1; sfx('attackWind', w.pos, true); } if (k >= 1) { a.st = 1; FX().dust(w.pos.clone().setY(0.1), UP, SAND, 12); this.fly(a, w, 16, a.air); } return false; }
        this.lenTo = Math.max(7, this.W[0].pos.distanceTo(w.pos) * 1.15); if (a.st === 1) { if (this.flying(a, w, dt)) { this.landed(a, w, a.r, a.dmg); a.st = 2; a.t1 = a.t; } return false; } Object.assign(w.ps, { hy: -0.42, pit: 0.8, ax: -0.25, ay: 0.6, az: 0.65, aw: 0, ae: -0.35, bx: 0.25, by: 0.6, bz: 0.65, bw: 0, be: -0.35, rf: -0.4, lf: 0.35 }); if (a.t - a.t1 > 0.35) { w.open = 0.9; return true; } return false;
      }
      // 投げナイフ: a fan of them from the strap across his breast
      a_volley(a, dt, rdt) {
        const w = this.W[1], P = Pl(), n = this.phase >= 3 ? 2 : 1, W = a.step ? 0.85 : a.wind, t = a.t, J = w.J; if (!a.dir) this.turn(w, P.pos.x, P.pos.z, 9, rdt); if (!a.go) { a.go = 1; a.hitD = false; a.dir = null; this.hint('volley'); sfx('attackWind', w.pos, false); } J.kn.visible = t < W; J.wl.visible = false;
        if (t < W) { const k = seg(t / W, 0, 0.7); Object.assign(w.ps, { pit: 0.1, yaw: 0.8 * k, hy: -0.16, rf: 0.3, lf: -0.34, bx: lerp(0.1, 0.62, k), by: lerp(1.3, 1.75, k), bz: lerp(0.3, -0.2, k), bw: 0.3, be: 0.5, ax: -0.35, ay: 1.3, az: 0.5, aw: 0.1, ae: 0.2 }); w.pr = 13;
          if (!a.dir && t > W * 0.35) { a.dir = this.fw(w); a.to = P.pos.y + 1.1; a.dd = Math.max(3, this.dist(w)); const q = V(); for (let i = -2; i <= 2; i++) { q.copy(a.dir).applyAxisAngle(UP, i * 0.13); this.line(V(w.pos.x + q.x * 1.9, 0, w.pos.z + q.z * 1.9), V(w.pos.x + q.x * 20, 0, w.pos.z + q.z * 20), 0.34, W * 0.65 + 0.06, 0xff5030); } } return false; }
        Object.assign(w.ps, { pit: 0.5, yaw: -0.75, hy: -0.24, rf: -0.3, lf: 0.42, bx: -0.05, by: 1.15, bz: 0.75, bw: -0.3, be: -0.1, ax: -0.5, ay: 1.1, az: -0.1, aw: -1, ae: 0.3 }); w.pr = 30;
        if (!a.hitD && t > W + 0.06) { a.hitD = true; const D0 = a.dir || this.fw(w), dd = a.dd || 10; snd('fpCut', w.pos.clone().setY(2.5)); for (let i = -2; i <= 2; i++) { const e = D0.clone().applyAxisAngle(UP, i * 0.13), f = w.pos.clone().addScaledVector(e, 1.9).setY(2.5), to = V(e.x * (dd - 1.9), (a.to || 1.1) - 2.5, e.z * (dd - 1.9)).normalize(); C().spawnProjectile({ kind: 'nail', look: 'fpknife', pos: f, vel: to.multiplyScalar(25), owner: 'enemy', dmg: a.dmg * this.dmgScale, radius: 0.16, life: 2.4, attacker: w.part }); } }
        if (t > W + 0.42) { if (a.step + 1 < n) { a.step++; a.t = 0; a.go = 0; return false; } J.wl.visible = true; w.open = 0.35; return true; } return false;
      }
      // ---- alone, with the torn chain
      // the chain put where a move wants it: way(u, out), u from the hand to the torn end
      lead2(k, f) { const ch = this.ch, s = this.sv; ch.gd = k; ch.way = (i, u, o) => { const q = s.i ? 1 - u : u; if (q < 0.001) o.copy(s.i ? ch.B : ch.A); else f(q, o); }; }
      handW() { return this.sv.i ? this.ch.B : this.ch.A; }
      // 鎖の打ち下ろし: swung up behind him and brought down its whole length in a line (three in the last form, and the sand burns where it lay)
      a_whip(a, dt, rdt) {
        const w = this.sv, P = Pl(), n = this.phase >= 3 ? 3 : 1, W = a.step ? 0.68 : a.wind, t = a.t, L = a.len, m = w.i ? -1 : 1, h = this.handW(); this.lenTo = L;
        if (!a.go) { a.go = 1; a.hitD = false; a.dir = null; this.hint('whip'); sfx('attackWind', w.pos, true); snd('chainUp', w.pos.clone().setY(3)); }
        const lay = (phi, lag, k) => { const d = a.dir || this.fw(w, T3), c = Math.cos(w.yaw), s = Math.sin(w.yaw); void c; void s; this.lead2(k, (u, o) => { const f = phi + lag * u * u, r = L * u * (1 - 0.12 * Math.sin(u * PI)); o.set(h.x + d.x * Math.cos(f) * r, Math.max(0.14, h.y * (1 - u * 0.6) + Math.sin(f) * r), h.z + d.z * Math.cos(f) * r); }); };
        if (t < W) { const k = t / W, lock = k > 0.55; if (!lock) { this.turn(w, P.pos.x, P.pos.z, 8, rdt); const d = this.dist(w); if (d > 8) this.go(w, Math.sin(w.yaw), Math.cos(w.yaw), 5, dt); } else if (!a.dir) { a.dir = this.fw(w); this.line(V(w.pos.x, 0, w.pos.z), V(w.pos.x + a.dir.x * (L + 0.5), 0, w.pos.z + a.dir.z * (L + 0.5)), a.wid, W * 0.45 + 0.14, 0xff5030); }
          const e = seg(k, 0, 0.75); Object.assign(w.ps, this.hands(w, { pit: lerp(0.15, -0.35, e), yaw: m * 0.5 * e, hy: -0.12, hp: -0.1, rf: -0.34, lf: 0.34, cx: 0.3, cy: lerp(1.1, 2.0, e), cz: lerp(0, -0.15, e), cw: 0, ce: lerp(0.5, 1.9, e), wx: 0.45, wy: 1.1, wz: 0.45, ww: 0.1, we: 0.5 })); w.pr = 9; lay(lerp(2.9, 2.05, e), 0.5, 0.4 * e); return false; }
        const u = t - W, k = c01(u / 0.16); Object.assign(w.ps, this.hands(w, { pit: 0.75, yaw: -m * 0.25, hy: -0.32, hp: -0.3, rf: -0.45, lf: 0.45, cx: 0.12, cy: lerp(1.8, 0.75, k), cz: lerp(0.4, 0.75, k), cw: 0, ce: -0.3, wx: 0.5, wy: 1.0, wz: -0.2, ww: 1.8, we: 0.2 })); w.pr = 32; lay(lerp(2.05, -0.1, k), 0.9 * (1 - k), k < 1 || u < 0.3 ? 0.85 : 0);
        if (k >= 1 && !a.hitD) { a.hitD = true; const d = a.dir || this.fw(w), x0 = w.pos.x, z0 = w.pos.z, c = V(x0 + d.x * L * 0.6, 0.2, z0 + d.z * L * 0.6); snd('fpTaut', c); snd('fpThud', c); Pl().addShake(Math.max(0.1, 0.5 - this.dist(w) * 0.02)); for (let i = 1; i <= 6; i++) { const q = V(x0 + d.x * L * i / 6, 0.15, z0 + d.z * L * i / 6); FX().dust(q, UP, SAND, 7); FX().sparks(q, null, 5, IRONC, 6); }
          this.area(() => { const Q = Pl(), rx = Q.pos.x - x0, rz = Q.pos.z - z0, al = rx * d.x + rz * d.z, lt = Math.abs(rx * d.z - rz * d.x); if (al > 0.3 && al < L + 0.6 && lt < a.wid / 2 && this.over() < 1.6) { this.hurtPlayer(a.dmg, 'aoe', V(x0 + d.x * al, 0, z0 + d.z * al)); const s = (rx * d.z - rz * d.x) >= 0 ? 1 : -1; Q.vel.x += d.z * s * 6; Q.vel.z -= d.x * s * 6; Q.vel.y = Math.max(Q.vel.y, 4); } });
          if (this.phase >= 3) for (let i = 1; i <= 4; i++) { const q = V(x0 + d.x * L * (i - 0.3) / 4, 0.02, z0 + d.z * L * (i - 0.3) / 4); if (this.floorAt(q.x, q.z, 0)) C().zone(q, 1.35, 2.6, 'fire', a.dmgB * this.dmgScale, { enemy: true, attacker: w.part }); } }
        if (u > (a.step + 1 < n ? 0.42 : 0.6)) { if (a.step + 1 < n) { a.step++; a.t = 0; a.go = 0; return false; } w.open = 1.15; return true; } return false;
      }
      // 鎖の旋回: whirled over his head, then let down about him - along the sand, or at the breast - once round, and up again; by turns
      a_spin(a, dt, rdt) {
        const w = this.sv, P = Pl(), n = this.phase >= 3 ? 4 : 3, L = a.r, m = w.i ? -1 : 1, om = 2 * PI / 1.12, h = this.handW(); this.lenTo = L; if (!a.st) { a.st = 1; a.th = w.yaw; a.h = 2.5; a.t = 0; a.hi = a.hi ?? Math.random() < 0.5; a.T = a.wind; a.an = false; this.lead0 = 0; } const hd = (y) => Object.assign(w.ps, this.hands(w, { hy: a.st === 3 ? (a.hi ? -0.26 : -0.4) : -0.08, pit: a.st === 3 ? (a.hi ? 0.3 : 0.6) : 0.05, hp: -0.15, rf: -0.34, lf: 0.34, rx: -0.14, lx: 0.14, cx: a.st === 3 ? 0.62 : 0.3, cy: y, cz: a.st === 3 ? 0.3 : 0.1, cw: 0.5, ce: a.st === 3 ? 0 : 1.2, wx: 0.5, wy: 1.05, wz: 0.1, ww: 1.2, we: 0.3 }));
        const sweepAt = (k) => { const d = a.h; this.lead2(k, (u, o) => { const r = L * u, q = a.th - 0.55 * u * (a.st === 3 ? 0.5 : 1); o.set(h.x + Math.sin(q) * r, lerp(h.y, d, c01(u * 12)), h.z + Math.cos(q) * r); }); };
        a.th += om * (a.st === 1 && !a.an ? 0.8 : 1) * dt; w.pr = 12;
        if (a.st === 3) w.yaw = U.wrapAngle(a.th - m * 0.6); else this.turn(w, P.pos.x, P.pos.z, 5, rdt);
        if (a.st === 1) { // overhead: harmless; the next height is told and the circle fills
          a.h = lerp(a.h, h.y + 1.6, Math.min(1, dt * 7)); hd(1.95); sweepAt(0.5); const d = this.dist(w); if (d > 7.2 && a.t < a.T * 0.6) this.go(w, Math.sin(w.yaw), Math.cos(w.yaw), 4.2, dt); if (!a.an && a.t > Math.max(0, a.T - 0.85)) { a.an = true; a.say = a.hi; this.hint(a.hi ? 'high' : 'low', a.hi ? HIGH : LOW); snd('chainWhirl', w.pos.clone().setY(4)); a.tele = this.circle(w.pos.clone().setY(0), L + 0.6, a.T - a.t + 0.2, a.hi ? CHIGH : CLOW); } if (a.tele) FX().teleMove(a.tele, w.pos.clone().setY(0)); a.sn = (a.sn || 0) - rdt; if (a.sn <= 0) { a.sn = 0.56; sfx('whoosh', 0.5, 0.6); }
          // (it comes down on the far side of him from you: it is seen coming round)
          const pa = Math.atan2(P.pos.x - w.pos.x, P.pos.z - w.pos.z), q = Math.abs(U.wrapAngle(a.th - 0.3 - pa - PI * 0.95)); if (a.t >= a.T && (q < 0.35 || a.t > a.T + 1.2)) { a.st = 2; a.t = 0; a.h0 = a.h; } return false; }
        if (a.st === 2) { const k = sm(c01(a.t / 0.16)); a.h = lerp(a.h0, a.hi ? NUM.high : NUM.low, k); a.st = 3; hd(lerp(1.95, a.hi ? 0.66 : 0.3, k)); sweepAt(0.75); a.st = 2; if (k >= 1) { a.st = 3; a.t = 0; a.pass = (a.pass || 0) + 1; a.hitP = false; a.a0 = a.th; } return false; }
        if (a.st === 3) { a.h = a.hi ? NUM.high : NUM.low; hd(a.hi ? 0.66 : 0.3); sweepAt(a.hi ? 0.8 : 0.94); a.fx = (a.fx || 0) - rdt; if (a.fx <= 0) { a.fx = 0.04; for (const u of [0.45, 0.75, 0.98]) { const i = Math.round((w.i ? 1 - u : u) * (this.ch.n - 1)), p = this.ch.p[i].clone(); if (a.hi) { if (Math.random() < 0.35) FX().sparks(p, null, 2, CHIGH, 3); } else { FX().dust(p.clone().setY(0.12), UP, SAND, 2); if (Math.random() < 0.4) FX().sparks(p, null, 3, IRONC, 5); } } } a.sn -= rdt; if (a.sn <= 0) { a.sn = 0.5; snd('chainWhirl', w.pos.clone().setY(1.5)); snd('fpDrag', this.ch.p[w.i ? 1 : 14].clone(), 0.4); }
          this.each(a, a.pass, { hitP: false }, () => { const Q = Pl(); if (!a.hitP && this.ch.struck(Q, 0.5, 0, this.ch.n - 1)) { a.hitP = true; this.hit(w, a.dmg); const ox = Q.pos.x - w.pos.x, oz = Q.pos.z - w.pos.z, l = Math.hypot(ox, oz) || 1; Q.vel.x += ox / l * 7; Q.vel.z += oz / l * 7; Q.vel.y = Math.max(Q.vel.y, a.hi ? 2.5 : 5); snd('fpTaut', Q.pos.clone()); } });
          if (this.ch.stuck && this.ch.tens > 1.15) { this.caught(); return true; }
          if (a.th - a.a0 > 2 * PI * 0.98) { a.step++; if (a.step >= n) { a.st = 4; a.t = 0; return false; } a.st = 1; a.t = 0; a.T = 0.85; a.an = false; a.tele = null; a.hi = Math.random() < 0.75 ? !a.hi : a.hi; } return false; }
        hd(1.0); if (a.t > 0.35) { w.open = 1.3; return true; } return false;
      }
      // 鎖の引き寄せ: the torn end thrown out in a line; whom it catches is dragged in, to a blow that takes its time
      a_hook(a, dt, rdt) {
        const w = this.sv, P = Pl(), W = a.wind, t = a.t, L = a.len, m = w.i ? -1 : 1, h = this.handW(); this.lenTo = L * 0.9;
        if (!a.st) { const k = t / W; if (k < 0.5) this.turn(w, P.pos.x, P.pos.z, 9, rdt); else if (!a.dir) { a.dir = this.fw(w); a.n = Math.min(L, this.free(w.pos.x, w.pos.z, a.dir.x, a.dir.z, L, 0.3) + 1); this.line(V(w.pos.x, 0, w.pos.z), V(w.pos.x + a.dir.x * a.n, 0, w.pos.z + a.dir.z * a.n), a.wid, W * 0.5 + 0.05, 0xff5030); } if (!a.sn) { a.sn = 1; this.hint('hook'); sfx('attackWind', w.pos, true); snd('chainWhirl', w.pos.clone().setY(2)); }
          const q = this.t * 11; Object.assign(w.ps, this.hands(w, { pit: 0.05, yaw: m * 0.7, hy: -0.16, rf: -0.34, lf: 0.34, cx: 0.66, cy: 1.35, cz: -0.25, cw: 0.5, ce: 0.3, wx: 0.3, wy: 1.3, wz: 0.55, ww: 0, we: 0.5 })); w.pr = 10; // (the end of it whirled at his side)
          const c = Math.cos(w.yaw), s = Math.sin(w.yaw); this.lead2(0.5, (u, o) => { const r = u * 3.6, e = q - u * 1.2; o.set(h.x + s * Math.cos(e) * r + c * m * 0.4 * u, Math.max(0.2, h.y + Math.sin(e) * r), h.z + c * Math.cos(e) * r - s * m * 0.4 * u); }); if (k >= 1) { a.st = 1; a.t = 0; a.s = 2; snd('fpTaut', h.clone()); sfx('whoosh', 0.6, 1); } return false; }
        const d = a.dir, tip = (s, y) => this.lead2(0.95, (u, o) => o.set(h.x + d.x * s * u, lerp(h.y, y, Math.min(1, u * 1.1)) + Math.sin(u * PI) * 0.25, h.z + d.z * s * u)), ps = (k) => { Object.assign(w.ps, this.hands(w, { pit: 0.45 - 0.5 * k, yaw: -m * 0.55 * (1 - 1.8 * k), hy: -0.24, rf: -0.42, lf: 0.42, cx: 0.1, cy: lerp(1.25, 1.1, k), cz: lerp(0.78, 0.0, k), cw: 0, ce: 0, wx: 0.45, wy: 1.1, wz: 0.1, ww: 0.6, we: 0.5 })); w.pr = 18; };
        if (a.st === 1) { const s0 = a.s; a.s = Math.min(a.n, a.s + 34 * dt); tip(a.s, 1.2); ps(0); this.each(a, 0, { hitP: false }, () => { const Q = Pl(), rx = Q.pos.x - w.pos.x, rz = Q.pos.z - w.pos.z, al = rx * d.x + rz * d.z, lt = Math.abs(rx * d.z - rz * d.x); if (!a.hitP && al > s0 - 0.8 && al < a.s + 0.5 && lt < a.wid / 2 && Q.pos.y < 2.3) { a.hitP = true; this.hit(w, a.dmg); const v = Math.max(0, al - 4.2) / 0.5; Q.vel.x = -d.x * v; Q.vel.z = -d.z * v; Q.vel.y = 5.2; a.got = 1; snd('fpTaut', Q.pos.clone()); sfx('chain', 0.5, 0.8); } });
          if (a.s >= a.n || a.got) { a.st = 2; a.t = 0; if (!a.got) { const p = V(w.pos.x + d.x * a.n, 0.8, w.pos.z + d.z * a.n); FX().sparks(p, null, 10, IRONC, 7); FX().dust(p, UP, SAND, 8); snd('fpTaut', p); } } return false; }
        if (a.st === 2) { const k = c01(a.t / 0.45); tip(lerp(a.s, 2.5, sm(k)), lerp(1.2, 0.3, k)); ps(k); if (k >= 1) { if (!a.got) { w.open = 1.5; return true; } a.st = 3; a.t = 0; a.go = 0; } return false; }
        // (caught: the blow after it, with a mark and a moment to be gone from it)
        const F = a.windF, c = (a.c = a.c || V()); if (!a.hitD) { if (a.t < F * 0.5) this.turn(w, P.pos.x, P.pos.z, 5, rdt); this.fw(w, c).multiplyScalar(w.i ? 3.0 : 3.9).add(w.pos).setY(0); if (!a.tele) { a.tele = this.circle(c.clone(), a.r, F, 0xff3020); sfx('attackWind', w.pos, true); } else if (a.t < F * 0.55) FX().teleMove(a.tele, c); }
        const k = a.t / F; if (k < 1) { const e = seg(k, 0, 0.7); Object.assign(w.ps, this.hands(w, { pit: lerp(0.1, -0.32, e), hy: -0.06, hp: -0.05, rf: -0.34, lf: 0.34, wx: 0.2, wy: lerp(1.3, 2.0, e), wz: lerp(0.3, -0.1, e), ww: 0, we: lerp(1.2, 2.5, e), cx: 0.5, cy: 1.0, cz: 0.2, cw: 0.3, ce: 0 })); w.pr = 9; return false; }
        const u = a.t - F; Object.assign(w.ps, this.hands(w, { pit: 0.85, hy: -0.34, hz: 0.1, hp: -0.3, rf: -0.45, lf: 0.45, wx: 0.08, wy: 0.72, wz: 0.75, ww: 0, we: -0.42, cx: 0.5, cy: 0.9, cz: -0.1, cw: 0.5, ce: 0 })); w.pr = 34;
        if (!a.hitD && u > 0.1) { a.hitD = true; snd('fpThud', c.clone()); FX().dust(c.clone().setY(0.2), UP, SAND, 26); FX().sparks(c.clone().setY(0.4), null, 14, IRONC, 8); Pl().addShake(0.5); const q = c.clone(); this.area(() => { const Q = Pl(), D = Math.hypot(Q.pos.x - q.x, Q.pos.z - q.z); if (D < a.r + 0.1 && this.over() < 2.2) { this.hurtPlayer(a.dmgF, 'aoe', q.clone()); Q.vel.y = Math.max(Q.vel.y, 6); } }); }
        if (u > 0.6) { w.open = 1.2; return true; } return false;
      }

      // ---------------------------------------------------------------- drawn
      tipOf(w, z) { return w.J.wr.localToWorld(V(0, 0, z)); }
      endOf(w) { return w.J.cuff.getWorldPosition(V()); }
      ends() { this.root.updateMatrixWorld(true); this.J.B[0].cuff.getWorldPosition(this.ch.A); this.J.B[1].cuff.getWorldPosition(this.ch.B); }
      // what he has thrown up out of his hand (flung: { o: its joint, at: where the point z along it is, d: the way it goes, a: how far it has turned
      // over, mix: 0 in the air - 1 in the hand, home: nobody sees to it any more, it comes back by itself })
      putFlung(w, dt) {
        const f = w.flung, rk = w.J.rk; if (f.home) { f.mix = Math.min(1, f.mix + dt / 0.35); if (f.mix >= 1) { w.flung = null; return; } }
        rk.updateWorldMatrix(true, false); T0.copy(f.o.position); T1.set(f.d.z, 0, -f.d.x); if (T1.lengthSq() < 1e-4) T1.set(1, 0, 0); T1.normalize(); // (T1: the level line it turns over about)
        T2.copy(UP).applyAxisAngle(T1, f.a); M0.makeBasis(T1, T3.crossVectors(T2, T1), T2); Q0.setFromRotationMatrix(M0); rk.getWorldQuaternion(Q1); Q1.invert().multiply(Q0);
        T3.copy(f.at).addScaledVector(T2, -f.z * w.J.K); rk.worldToLocal(T3); const k = sm(f.mix); f.o.position.copy(T3).lerp(T0, k); f.o.quaternion.copy(Q1.slerp(f.o.quaternion, k));
      }
      animate(dt) {
        const J = this.J, W = this.W, ch = this.ch; J.gate[0].parent.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = 0;
        for (const w of W) { w.ox = this.pos.x; w.oz = this.pos.z; poseBody(w, dt, this.t); if (w.flung) this.putFlung(w, dt); if (w.hurt > 0.03 && w.up) { w.J.spine.rotation.x -= w.hurt * 0.12; w.J.head.rotation.x -= w.hurt * 0.15; } }
        this.ends();
        if (dt > 0) { const d = ch.A.distanceTo(ch.B), want = this.lenTo ?? (this.solo && this.cut ? 7.5 : clamp(d * 1.16 + 0.8, 6, 14.5)); ch.len = U.damp(ch.len, want, this.act ? 14 : 4, dt); ch.step(dt, this.world.tiles && this.world.tiles.length && this.world.floorBelow ? (x, y, z) => { const f = this.world.floorBelow(x, Math.max(y, 0) + 0.6, z); return f > -1 ? f : -30; } : null); }
        for (let i = 0; i < NODES; i++) J.nd[i].position.set(ch.p[i].x - this.pos.x, Math.max(-20, ch.p[i].y), ch.p[i].z - this.pos.z);
        if (J.hook.visible) { const s = this.sv ? this.sv.i : 0, e = J.nd[s ? 0 : NODES - 1].position, f = J.nd[s ? 1 : NODES - 2].position; J.hook.position.copy(e); T0.copy(e).sub(f); if (T0.lengthSq() > 1e-4) J.hook.quaternion.setFromUnitVectors(FWD, T0.normalize()); }
        J.sig.position.set(this.heat, W[this.lead].rage, this.solo ? 1 : 0);
        // the gates: their bars go up, and when the two are out they sink into the sand
        const g = this.gateW; if (g) { let any = false; if (this.gateOut !== undefined) this.gateOut += dt; J.gate.forEach((o, i) => { const q = g[i], out = this.gateOut || 0; o.visible = !q.own && out < 2.2; if (!o.visible) return; any = true; o.position.set(q.x - this.pos.x, -9 * sm(c01(out / 2.1)) - (this.state === 'intro' ? this.lift || 0 : 0), q.z - this.pos.z); o.rotation.y = q.yaw; o.bars.position.y = 6.3 * seg(this.introT, 1.1, 2.0); if (out > 0 && Math.random() < dt * 20) FX().dust(V(q.x + U.rand(-3, 3), 0.1, q.z), UP, SAND, 3); }); if (!any && this.introT > 1) this.gateW = null; } else for (const o of J.gate) o.visible = false;
      }
      updateHits() { this.readLooks(); super.updateHits(); }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && BS.list && BS.list.filter(Boolean).length > 1) { this._vI = this.mbI; applyVariant(this.J, this.mbI); }
        const J = this.J, M = J.M, h = J.sig.position.x, e = J.sig.position.y; layLinks(J); M.chain.emissiveIntensity = h * 0.85; M.eye.emissiveIntensity = e * 0.14;
        const L = this.light; if (!this._off) { const n = J.nd[J.sig.position.z > 0.5 ? 9 : 8].position; L.pos.set(this.root.position.x + n.x, Math.max(1.2, n.y + 0.6), this.root.position.z + n.z); L.intensity = h * 9 / (G.LIGHT_K || 1); }
      }
      dispose() { super.dispose(); this.dropShots(); const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); this._off = 1; }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: where each of them stands is taken back from its joints)
      adoptPose() {
        const J = this.J, r = this.root.position; this.root.updateMatrixWorld(true); this.pos.set(r.x, 0, r.z); this.solo = J.sig.position.z > 0.5; this.lead = this.solo && J.B[0].tip.rotation.x > J.B[1].tip.rotation.x ? 1 : 0; this.sv = this.W[this.lead];
        for (const w of this.W) { const g = w.J.g; w.pos.set(r.x + g.position.x, 0, r.z + g.position.z); w.lx = w.pos.x; w.lz = w.pos.z; w.yaw = w.py0 = g.rotation.y; w.y = g.position.y; w.up = !this.solo || w === this.sv; if (!w.up) { w.dn = 9; Object.assign(w.pc, { tx: 1.5, hy: -0.5 }); } else Object.assign(w.pc, { hy: w.J.hips.position.y - w.J.P.hipY, pit: w.J.spine.rotation.x }); }
        for (let i = 0; i < NODES; i++) { const p = this.ch.p[i].copy(J.nd[i].position); p.x += r.x; p.z += r.z; this.ch.q[i].copy(p); this.ch.o[i].copy(p); } this.cut = this.solo; if (this.solo) { if (this.lead) this.ch.pinA = false; else this.ch.pinB = false; } this.ch.len = 8; this.heat = J.sig.position.x;
      }
      kill() {
        const own = !this._kPose; super.kill(); this.dropShots(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; if (!this.sv) this.sv = this.W[0]; this.lenTo = null; for (const w of this.W) { w.stun = w.open = 0; if (w.up) { w.y = Math.max(0, w.y); w.dk = 0; } } snd('fpTaut', this.ch.p[8].clone());
      }
      updateDeath(dt) {
        this.t += dt; const k0 = this.deathT, k = (this.deathT += dt), on = (t) => k0 < t && k >= t; this.ch.gd = 0; this.ch.way = null; this.lenTo = 8;
        for (const w of this.W) { w.noStep = true; if (!w.up) { continue; } const d = w.i && !this.solo ? 0.3 : 0, q = k - d; if (w.y > 0) w.y = Math.max(0, w.y - dt * 12); this.falling(w, dt); w.ps.tx = w.ps.tr = 0;
          // he goes to one knee, tries to rise on his weapon, and it does not hold him
          if (q < 1.1) Object.assign(w.ps, { hy: -0.46, rf: -0.42, lf: 0.24, pit: 0.55, hp: 0.3, yaw: 0, roll: 0, hz: 0, ax: -0.3, ay: 0.85, az: 0.52, aw: 0, ae: -1.3, bx: 0.3, by: 0.62, bz: 0.4, bw: 0, be: -1.2, ru: 0, lu: 0 });
          else if (q < 2.2) { const e = Math.sin(c01((q - 1.1) / 1.1) * PI); Object.assign(w.ps, { hy: -0.46 + 0.26 * e, pit: 0.55 - 0.45 * e, hp: 0.3 - 0.7 * e, hyw: Math.sin(q * 9) * 0.1, ax: -0.28, ay: 0.9 + 0.2 * e, az: 0.5 }); }
          else { const e = seg(q, 2.2, 2.85); Object.assign(w.ps, { hy: lerp(-0.48, -0.02, e), rf: lerp(-0.3, -0.04, e), lf: lerp(0.05, 0.02, e), pit: lerp(0.4, 0.0, e), hp: 0.1, hyw: 0.75 * e, tx: 1.5 * e, ax: -0.55, ay: lerp(0.9, 1.75, e), az: lerp(0.5, 0.13, e), aw: -1.5 * e, ae: lerp(-1.3, 0.6, e), bx: 0.52, by: lerp(0.7, 1.45, e), bz: lerp(0.4, 0.13, e), bw: (w.i || this.solo ? 1.5 : 0) * e, be: lerp(-1.2, w.i || this.solo ? 0.5 : 0, e) }); w.y = -0.83 * w.J.K * e; if (k0 - d < 2.8 && q >= 2.8) { snd('fpThud', w.pos.clone()); FX().dust(w.pos.clone().setY(0.2), UP, SAND, 34); Pl().addShake(0.5); } } w.pr = q > 2.2 ? 12 : 6; }
        if (this.solo) this.updDown(dt); if (on(0.05)) sfx('monster', this.pos, 'die', 0.55, 1.5); if (k > 3.0) this.heat = Math.max(0, this.heat - dt); this.pos.copy(this.who().pos).setY(0);
        for (const w of this.W) { w.mv = U.damp(w.mv, 0, 10, dt); w.sp = 0; w.lx = w.pos.x; w.lz = w.pos.z; } this.animate(dt); this.readLooks(); this.root.updateMatrixWorld(true);
        if (k > 5.0) { const c = this.pos.clone().setY(1.2); FX().explosion(c, 5, 0xffb060); FX().debris(c, this.J.M.metal, 16, 0.3, 10); FX().dust(c.clone().setY(0.2), UP, SAND, 40); sfx('explosion', c, 2.0); sfx('bell'); Pl().addShake(0.6); this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
    }
    const SOLOH = { ...IDLE[0], bx: 0.52, by: 0.98, bz: 0.22, bw: 0.2, be: -0.5, ax: -0.5, ay: 1.3, az: 0.22, pit: 0.24, hy: -0.13, yaw: -0.1 }, SOLOF = { ...IDLE[1], ax: -0.52, ay: 0.95, az: 0.2, aw: -0.2, ae: -0.5, bx: 0.36, by: 1.2, bz: 0.48, bw: -0.3, be: 0.5, yaw: 0.16, rf: -0.3, lf: 0.3 };
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; who: 0 the heavy one,
    // 1 the quick one, duo: the two of them, solo: the one that is left; onto: how high a floor it gets to, ontoLow: its shock there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'sweep', duo: 1, p1: 1, wind: 1.05, dmg: D.sweep, min: 2, max: 22, w: 2.4, gap: 6, onto: 1.4 },
      { k: 'swing', duo: 1, p1: 1, wind: 1.35, dmg: D.swing, dmgL: D.land, max: 15, w: 1.6, gap: 13, heavy: 1, onto: 1.4 },
      { k: 'slam', who: 0, wind: 1.3, r: 3.1, rw: 9, dmg: D.slam, dmgS: D.shock, max: 9, w: 2.0, onto: 2.4, ontoLow: 1.6 },
      { k: 'bash', who: 0, wind: 1.15, wid: 3.5, dmg: D.bash, min: 5, max: 16, w: 1.6, gap: 5, onto: 2.4 },
      { k: 'swipe', who: 1, wind: 1.18, r: 4.1, dmg: D.blade, max: 9, w: 2.0, onto: 2.4 },
      { k: 'leap', who: 1, wind: 0.55, air: 1.25, r: 3.2, dmg: D.leap, min: 4.5, max: 20, w: 1.7, gap: 4, onto: 2.2 },
      { k: 'volley', who: 1, wind: 1.05, dmg: D.knife, min: 6, max: 34, w: 1.2, gap: 4, onto: 99 },
      { k: 'whip', solo: 1, phase: 2, wind: 1.05, len: 12.5, wid: 2.1, dmg: D.whip, dmgB: D.burn, max: 13, w: 2.4, onto: 1.6 },
      { k: 'spin', solo: 1, phase: 2, wind: 1.3, r: 9.2, dmg: D.spin, max: 10, w: 2.2, gap: 9, heavy: 1, onto: 1.4 },
      { k: 'hook', solo: 1, phase: 2, wind: 1.1, windF: 1.05, len: 15, wid: 1.7, r: 2.9, dmg: D.hook, dmgF: D.finish, min: 6, max: 15, w: 1.8, gap: 7, onto: 1.6 },
    ];
    BS.CLS[ID] = Pair;
    // (a model on its own - the codex, by whose box it is framed and measured - goes without what is not shown of it)
    if (BS.buildModelOnly) { const bm = BS.buildModelOnly; BS.buildModelOnly = function () { const m = bm.apply(this, arguments); if (m && m.boss instanceof Pair) { try { m.boss.pos.set(0, 0, 0); m.boss.showPose(); m.boss.updateHits(); const off = []; m.root.traverse((o) => { if (!o.visible) off.push(o); }); for (const o of off) o.removeFromParent(); } catch (e) { console.error(e); } } return m; }; }
    // ---------------------------------------------------------------- the hall: they are drawn once in the warm-up, under the floor
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbFight) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try { const ids = Array.isArray(bossId) ? bossId : [bossId]; if (w && w.group && ids.includes(ID) && w.arenaCenter) { const g = new THREE.Group(), J = buildBody(g); for (const o of J.gate) o.visible = true; J.hook.visible = true; J.nd.forEach((n, i) => n.position.set(i * 0.5 - 4, 1, 0)); layLinks(J); g.position.set(w.arenaCenter.x, -16, w.arenaCenter.z); g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); w.group.add(g); w.fbFightpitProps = [g]; } } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbFight = true;
    }
  }
  G.FBossFightpit = { NUM, VARS, IDLE, buildBody, applyVariant, poseBody, Chain, layLinks, geo };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
