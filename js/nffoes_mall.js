'use strict';
// The two foes of ショッピングモール, all of them here: what they are (their numbers, G.ENEMIES, and their variants), their bodies, how they get about,
// their blows (foemoves.js), what comes off them and how they sound.
//   マネキン   a shop's figure of old plastic, jointed with balls, its face rubbed away. It moves only while nobody looks at it (SEE): looked at by
//             anyone, it stands as it stood that instant, the blow it was at given up. Three to be met: in a dress and a wig, in a jacket, bare
//   警備員     the night's guard, still on his round: cap, armlet, a bright vest over the navy. An electric gun in his right hand, whose two darts fly
//             where he pointed it, and a baton in his left for whoever comes close
// What they do in their walk and their waiting is worked out by each screen from how the foe moves there; whether a figure is looked at, by each
// screen from where everyone looks, so a guest sees his own figure stand still the moment he turns to it, whatever the line is like.
// (Read after fieldvars.js and foemoves_*.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB, FF = G.FieldFoes, MV = G.FoeMoves, FV = G.FOE_VARY;
  if (!H || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, hue, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, deadSkin, EYE, HAND, reach, step, gait, hangAt } = H;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['mall'] };
  const add = (o) => {
    const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【ショッピングモール限定】'; G.ENEMIES.push(d);
    // (its variants, as fieldvars.js makes those of the foes before it)
    const F = G.FieldVars, tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0); if (!F || !FV) return d;
    for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!F.fits(d, v.key)) { F.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
    return d;
  };
  if (G.FieldVars) G.FieldVars.BODY.ff_mannequin = ['shell'];   // (nothing in it to get up again as bones)
  add({ id: 'ff_mannequin', plan: 'villager', look: 'mannequin', nf: 'mannequin', name: '忍び寄るマネキン', icon: '🧍', hp: 140, dmg: 16, speed: 7.4, size: 1, attack: 'chop', range: 2.2, cd: 1.6, ai: 'melee', h: 1.85, sound: 'mannequin', pitch: 1, unlockK: 0, rarity: 'common',
    desc: '売り場に残されたマネキン。見られている間は動かず、目を離すと足音を立てて一気に迫ってくる。振り返れば攻撃も止まる。' });
  add({ id: 'ff_guard', plan: 'villager', look: 'guard', nf: 'guard', name: '閉店後の警備員', icon: '🔦', hp: 115, dmg: 12, speed: 4.5, size: 1, attack: 'taser', range: 12, cd: 2.9, ai: 'melee', h: 1.85, undead: true, sound: 'groan', pitch: 0.82, unlockK: 0, rarity: 'common',
    desc: '閉店後も巡回を続ける警備員。離れた相手には電気銃の針を撃ち込んで感電させ、近づくと警棒で薙ぎ払う。' });
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- shapes (cord, tubeOf, tubeOn: as fieldfoes_c.js has them)
  const _p = V(), _q = V(), _t = V(), _u = V(), _s = V();
  const crv = (P, t, out) => {
    const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), k = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], k2 = k * k, k3 = k2 * k;
    const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k3);
    return out.set(f(0), f(1), f(2));
  };
  function cord(P, r, o) {
    o = o || {}; const sides = o.sides || 6, rings = o.rings || Math.max(4, (P.length - 1) * 5), flat = o.flat || 1, rad = typeof r === 'number' ? () => r : r, pos = [], nor = [], uv = [], idx = [];
    _u.set(...(o.up || [0.13, 0.98, 0.11])).normalize();
    for (let j = 0; j <= rings; j++) {
      const t = j / rings; crv(P, t, _p); crv(P, Math.min(1, t + 0.004), _t); crv(P, Math.max(0, t - 0.004), _q); _t.sub(_q).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)); if (_u.lengthSq() < 1e-6) _u.set(_t.y, _t.z, _t.x).addScaledVector(_t, -(_t.y * _t.x + _t.z * _t.y + _t.x * _t.z)); _u.normalize(); _s.crossVectors(_t, _u);
      const R = Math.max(0.0004, rad(t));
      for (let i = 0; i < sides; i++) { const a = i / sides * TAU, c = cos(a), s = sin(a); pos.push(_p.x + (_s.x * c + _u.x * s * flat) * R, _p.y + (_s.y * c + _u.y * s * flat) * R, _p.z + (_s.z * c + _u.z * s * flat) * R); const nx = _s.x * c * flat + _u.x * s, ny = _s.y * c * flat + _u.y * s, nz = _s.z * c * flat + _u.z * s, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); uv.push(i / sides, t * rings * 0.2); }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
    if (!o.open) for (const e of [0, 1]) { const t0 = e ? 1 : 0; crv(P, t0, _p); const c = pos.length / 3; crv(P, e ? 0.99 : 0.01, _q); _t.subVectors(_p, _q).normalize(); pos.push(_p.x, _p.y, _p.z); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); const f = e * rings * sides, first = pos.length / 3; for (let i = 0; i < sides; i++) { pos.push(pos[(f + i) * 3], pos[(f + i) * 3 + 1], pos[(f + i) * 3 + 2]); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); } for (let i = 0; i < sides; i++) { const a = first + i, b = first + (i + 1) % sides; if (e) idx.push(c, a, b); else idx.push(c, b, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  // A sleeve, a trouser leg: one cloth from the shoulder to the cuff, over the joint in its middle. fn: its shape laid out straight, in the
  // upper part's space; Y: where its rings lie, from the top (the first: how high its rounded end stands over the shoulder); yj: the height
  // of the joint, band: how far to either side of it the bend is spread; hem(a): how much higher its last ring stands. A ring has one turn
  // (w: 0 the upper part's .. 1 the lower's), its points their place and the way they face
  function tubeOf(fn, Y, NC, q) {
    const W = NC + 1, R = [], yb = Y[Y.length - 1]; for (let k = 0; k <= q.cap; k++) R.push([0, PI / 2 * (1 - k / (q.cap + 1))]); for (let k = 1; k < Y.length; k++) R.push([Y[k], 0]);
    const n1 = R.length, NR = n1 + 3, A = { W, NR, w: new Float32Array(NR), p: new Float32Array(W * NR * 3), n: new Float32Array(W * NR * 3), uv: new Float32Array(W * NR * 2), col: new Float32Array(W * NR * 3), idx: [], yj: q.yj }, o = [0, 0, 0];
    for (let j = 0; j < NR; j++) {
      const inn = j - n1 + 1, J = Math.min(j, n1 - 1), [y0, ph] = R[J]; A.w[j] = seg(q.yj + q.band - y0, 0, q.band * 2);
      for (let i = 0; i < W; i++) {
        const a = (i % NC) / NC * TAU, v = j * W + i, cy = sin(ph), cr = cos(ph), y1 = y0 + (q.hem ? q.hem(a) * seg(y0, yb + 0.05, yb) : 0); let r = 0.16;
        if (inn > 0) { const f = (n1 - 1) * W + i; for (let c = 0; c < 3; c++) A.col[v * 3 + c] = A.col[f * 3 + c] * (0.6 - 0.15 * inn); const k = 1 - q.inner / (Math.hypot(A.p[f * 3], A.p[f * 3 + 2]) || 1); A.p[v * 3] = A.p[f * 3] * k; A.p[v * 3 + 1] = A.p[f * 3 + 1] + (inn === 1 ? 0.001 : 0.022 * (inn - 1)); A.p[v * 3 + 2] = A.p[f * 3 + 2] * k; A.n.set(inn === 1 ? [-sin(a) * 0.5, -0.87, -cos(a) * 0.5] : [-sin(a), 0, -cos(a)], v * 3); A.uv.set([A.uv[f * 2], A.uv[f * 2 + 1]], v * 2); continue; }
        for (let k = 0; k < 60 && r > 0.01; k++) { const d = fn(sin(a) * cr * r, y1 + cy * r, cos(a) * cr * r); if (d < 0.0004) break; r -= Math.max(0.0006, d * 0.72); }
        const x = sin(a) * cr * r, y = y1 + cy * r, z = cos(a) * cr * r, h = 0.0035, d0 = fn(x, y, z); let nx = fn(x + h, y, z) - d0, ny = fn(x, y + h, z) - d0, nz = fn(x, y, z + h) - d0; const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
        const a1 = c01(fn(x + nx * 0.018, y + ny * 0.018, z + nz * 0.018) / 0.018), a2 = c01(fn(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) / 0.05), oc = (0.5 + 0.5 * a1) * (0.72 + 0.28 * a2);
        A.p.set([x, y, z], v * 3); A.n.set([nx, ny, nz], v * 3); A.uv.set([i / NC * 0.34 * q.uv, (y0 + cy * 0.07) * q.uv], v * 2); q.col(x, y, z, nx, ny, nz, o); for (let c = 0; c < 3; c++) A.col[v * 3 + c] = Math.pow(o[c], 2.2) * oc;
      }
    }
    for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NC; i++) { const p = j * W + i, r = p + W; A.idx.push(p, r, p + 1, p + 1, r, r + 1); }
    return A;
  }
  // a cloth laid anew as the joints under it turn is laid when it is drawn, after whatever has moved them: a blow, a blow taken, a fall.
  // One behind you is left as it is
  const unseen = (b) => { const C = b.on && G.camera; if (!C) return false; const c = C.matrixWorld.elements, dx = b.px - c[12], dy = b.py + 1 - c[13], dz = b.pz - c[14]; return dx * dx + dy * dy + dz * dz > 9 && dx * c[8] + dy * c[9] + dz * c[10] > 1.5; };
  const sew = (parent, geo, mat, lay) => { const mesh = put(parent, geo, mat), up0 = mesh.updateMatrixWorld; mesh.updateMatrixWorld = function (f) { lay(); return up0.call(this, f); }; return { mesh, geo }; };
  const clothGeo = (A, pa, na, name, r, y) => { const g = new THREE.BufferGeometry(), ps = new THREE.BufferAttribute(pa, 3), nr = new THREE.BufferAttribute(na, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(A.uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(A.col), 3)); g.boundingSphere = new THREE.Sphere(V(0, y, 0), r); g.name = name; return g; };
  // a sleeve or a leg over its joint: each ring of it turned about the joint by its share of the bend
  const QI = new THREE.Quaternion(), QR = new THREE.Quaternion(), MR = new THREE.Matrix4();
  function tubeOn(upper, lower, A, mat, b, flip, name) {
    const p0 = new Float32Array(A.p), n0 = new Float32Array(A.n), pa = new Float32Array(p0), na = new Float32Array(n0), W3 = A.W * 3; if (flip) for (let i = 0; i < p0.length; i += 3) { p0[i] = -p0[i]; n0[i] = -n0[i]; }
    pa.set(p0); na.set(n0); const geo = clothGeo(A, pa, na, name, 0.75, -0.35), at = geo.attributes, jx = lower.position.x, jy = lower.position.y, jz = lower.position.z; let qx = 0, qy = 0, qz = 0, laid = false;
    if (flip) { const I = A.idx.slice(); for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } geo.setIndex(I); } else geo.setIndex(A.idx);
    return sew(upper, geo, mat, () => {
      const q = lower.quaternion; if ((Math.abs(q.x - qx) < 2e-4 && Math.abs(q.y - qy) < 2e-4 && Math.abs(q.z - qz) < 2e-4) || (laid && unseen(b))) return; laid = true; qx = q.x; qy = q.y; qz = q.z;
      for (let j = 0, i = 0; j < A.NR; j++) {
        const w = A.w[j]; if (w <= 0) { i += W3; continue; } QR.copy(QI).slerp(q, w); const m = MR.makeRotationFromQuaternion(QR).elements, a = m[0], d = m[1], g = m[2], b1 = m[4], e = m[5], h = m[6], c = m[8], f = m[9], k = m[10];
        for (const E1 = i + W3; i < E1; i += 3) {
          const x = p0[i] - jx, y = p0[i + 1] - jy, z = p0[i + 2] - jz, X = n0[i], Y = n0[i + 1], Z = n0[i + 2];
          pa[i] = jx + a * x + b1 * y + c * z; pa[i + 1] = jy + d * x + e * y + f * z; pa[i + 2] = jz + g * x + h * y + k * z; na[i] = a * X + b1 * Y + c * Z; na[i + 1] = d * X + e * Y + f * Z; na[i + 2] = g * X + h * Y + k * Z;
        }
      }
      at.position.needsUpdate = at.normal.needsUpdate = true;
    });
  }
  const flat = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  const bx = (w, h, d, x, y, z, r) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z], r || [0, 0, 0]);
  const rod = (r0, r1, l, n, p, r) => xf(new THREE.CylinderGeometry(r0, r1, l, n || 10), p || [0, 0, 0], r || [0, 0, 0]);

  // ---------------------------------------------------------------- マネキン
  X.PLANCOL.mannequin = { skin: '#cfc0a8', sec: '#57534c', rough: 0.4, blood: 0xb8ac98, tex: 'smooth' };
  const PM = { hipY: 0.935, hipX: 0.084, L1: 0.445, L2: 0.42, ank: 0.07, spY: 0.1, T: 0.47, shX: 0.172, A1: 0.305, A2: 0.265, g: 0.8, gn: 0.72, hs: 0.98, fing: 1.1, hd: 1.0, gripY: 0.09 };
  const PLASTIC = [0.9, 0.84, 0.75], YELLOWED = [0.83, 0.74, 0.56], GRIME = [0.23, 0.195, 0.16], STEELC = [0.4, 0.385, 0.36];
  // old plastic: yellowed in clouds, grimed where hands have held it and in every hollow, scuffed through to a paler core on what stands out, a hairline
  // of the mould down either side (seam: how wide), cracks running from the joints
  const plastic = (seed, dirt, seam) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 9 + seed, y * 7, z * 9), f = fbm(x * 52 + seed, y * 52, z * 52), ye = c01((n - 0.4) * 2.4) * 0.62, m = 0.93 + 0.12 * f;
    const cr = Math.abs(fbm(x * 21 + seed * 3, y * 15, z * 21) - 0.5), crack = cr < 0.0075 && n > 0.53 && Math.abs(y) > 0.12 ? 0.16 : 0, sc = c01((vn(x * 95 + seed, y * 30, z * 95) - 0.8) * 7) * 0.5;
    let g = c01((dirt ? dirt(x, y, z) : 0) + (f - 0.5) * 0.34 + c01(-ny) * 0.12) * 0.7; if (seam && Math.abs(z - seam) < 0.0032) g = Math.max(g, 0.34); g = Math.max(g, crack);
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(PLASTIC[i], YELLOWED[i], ye) * m, 0.93, sc * 0.35), GRIME[i], g);
  };
  const steelCol = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), r = c01((n - 0.56) * 5), k = 0.7 + 0.6 * n; o[0] = lerp(STEELC[0] * k, 0.3, r * 0.7); o[1] = lerp(STEELC[1] * k, 0.18, r * 0.7); o[2] = lerp(STEELC[2] * k, 0.1, r * 0.7); };
  const DRESSC = [0.66, 0.13, 0.125], JACKC = [0.34, 0.4, 0.5], WIGC = [0.24, 0.145, 0.085];
  const worn = (c, seed, hem) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 8 + seed, y * 6, z * 8), f = fbm(x * 70, y * 70 + seed, z * 70), d = c01((n - 0.5) * 2.2 + (hem ? hem(x, y, z) : 0)) * 0.55, k = 0.8 + 0.42 * f, s = c01(ny) * 0.24; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i] * k, 0.5, s * 0.5), GRIME[i] * 1.1, d); };
  // the hands' four shapes of a shop's window: at rest, held out, pointing, half shut
  const MCURL = [[[0.12, 0.2, 0.12], [0.2, 0.26, 0.16], [0.24, 0.3, 0.2], [0.16, 0.26, 0.16]], [[0.05, 0.12, 0.08], [0.24, 0.42, 0.24], [0.36, 0.52, 0.3], [0.42, 0.56, 0.36]]];
  const manGeo = () => gk('nf_mannequin', () => {
    const P = PM, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P), ball = (r) => paint(new THREE.SphereGeometry(r, 16, 12), steelCol, 9);
    // the trunk: cut flat at the waist and at the root of the neck, a socket for either arm
    const bust = (x, y, z) => { const ax = Math.abs(x); let d = S.smin(trunk(x, y, z) - 0.003, S.ell(ax, y, z, 0.062, T * 0.68, 0.082, 0.056, 0.055, 0.044), 0.035); d = S.smax(d, 0.03 - y, 0.007); d = S.smax(d, y - T - 0.004, 0.006); return S.smax(d, -S.sph(ax, y, z, P.shX + 0.012, T - 0.05, -0.012, 0.05), 0.006); };
    Gm.bust = sculpt(bust, [-0.24, 0.0, -0.17], [0.24, T + 0.03, 0.17], 0.0105, plastic(3, (x, y, z) => 0.3 * c01((0.1 - y) * 9) + 0.3 * c01((y - T * 0.9) * 9), 0.001), 5);
    Gm.waist = paint(xf(new THREE.CylinderGeometry(0.1, 0.1, 0.034, 28), [0, 0.018, 0.004], [0, 0, 0], [1.03, 1, 0.76]), steelCol, 8);
    Gm.collar = paint(rod(0.043, 0.047, 0.03, 20, [0, T + 0.008, 0.0]), steelCol, 8);
    Gm.pelvis = sculpt((x, y, z) => { const ax = Math.abs(x); let d = S.smin(S.ell(x, y, z, 0, 0.045, 0, 0.142, 0.082, 0.094), S.ell(ax, y, z, 0.066, -0.008, -0.034, 0.068, 0.082, 0.068), 0.05); d = S.smin(d, S.ell(x, y, z, 0, -0.03, 0.012, 0.05, 0.07, 0.07), 0.03); d = S.smax(d, y - 0.098, 0.007); return S.smax(d, -S.sph(ax, y, z, P.hipX + 0.008, -0.034, 0, 0.076), 0.006); }, [-0.19, -0.13, -0.14], [0.19, 0.12, 0.13], 0.0105, plastic(7, (x, y) => 0.3 * c01((y - 0.06) * 14), 0.001), 5);
    // limbs: each ends short of its joint, a ball of steel shows in the gap; the top of each is a ball of its own in the socket over it
    const th = thighFn(P), sh = shinFn(P), ua = upperArmFn(P), fa = forearmFn(P), hand = (i) => { const f = handFn(P, MCURL[i], [0.3, 0.25]); return (x, y, z) => f(x, y, z) - (y < -0.07 ? 0.0022 : 0.001); };
    Gm.thigh = sculpt((x, y, z) => S.smax(S.smin(S.smin(th(x, y, z), S.cone(x, y, z, 0, -0.06, 0, 0, -P.L1 + 0.05, 0.004, 0.066, 0.045), 0.02), S.sph(x, y, z, 0, 0, 0, 0.069), 0.015), -(y + P.L1 - 0.026), 0.006), [-0.09, -P.L1, -0.09], [0.09, 0.08, 0.09], 0.0105, plastic(11, (x, y) => 0.35 * c01((-P.L1 + 0.09 - y) * 12), 0.002), 5);
    Gm.knee = ball(0.034);
    Gm.shin = sculpt((x, y, z) => S.smax(S.smax(sh(x, y, z), y + 0.022, 0.006), -(y + P.L2 - 0.03), 0.004), [-0.07, -P.L2, -0.09], [0.07, 0.0, 0.07], 0.0095, plastic(13, (x, y) => 0.5 * c01((-P.L2 * 0.62 - y) * 7), 0.003), 6);
    Gm.ankle = ball(0.025);
    // a foot made for a heeled shoe that is no longer there: the heel off the floor, the toes one block
    Gm.foot = sculpt((x, y, z) => S.smax(S.smin(S.smin(S.ell(x, y, z, 0, -0.018, -0.026, 0.027, 0.028, 0.036), S.cone(x, y, z, 0, -0.018, 0.0, 0.002, -P.ank + 0.02, 0.085, 0.027, 0.023), 0.025), S.ell(x, y, z, 0.002, -P.ank + 0.015, 0.105, 0.035, 0.015, 0.045), 0.02), -(y + P.ank), 0.003), [-0.05, -P.ank - 0.01, -0.08], [0.05, 0.03, 0.17], 0.0078, plastic(17, (x, y) => 0.65 * c01((-0.03 - y) * 22)), 8);
    Gm.arm = sculpt((x, y, z) => S.smax(S.smin(ua(x, y, z), S.sph(x, y, z, 0, 0, 0, 0.047), 0.012), -(y + P.A1 - 0.02), 0.005), [-0.07, -P.A1, -0.07], [0.07, 0.06, 0.07], 0.0092, plastic(19, null, 0.002), 6);
    Gm.elbow = ball(0.0245);
    Gm.fore = sculpt((x, y, z) => S.smax(S.smax(fa(x, y, z), y + 0.017, 0.005), -(y + P.A2 - 0.014), 0.004), [-0.06, -P.A2, -0.06], [0.06, 0.0, 0.06], 0.0085, plastic(23, (x, y) => 0.45 * c01((-P.A2 * 0.7 - y) * 14), 0.002), 7);
    Gm.wrist = ball(0.017);
    const hc = plastic(29, (x, y) => 0.12 + 0.4 * c01((-y - 0.09) * 9));
    Gm.handR = sculpt((x, y, z) => S.smax(hand(0)(x, y, z), y + 0.008, 0.004), [-0.05, -0.24, -0.075], [0.11, 0.01, 0.085], 0.0052, hc, 12); Gm.handL = flipX(sculpt((x, y, z) => S.smax(hand(1)(x, y, z), y + 0.008, 0.004), [-0.05, -0.24, -0.075], [0.11, 0.01, 0.085], 0.0052, hc, 12));
    // the head: a face only hinted at - the brow's edge, a nose without nostrils, the lips one ridge; what was painted on it has worn to a shadow of
    // lashes and a smear of red
    const k = P.hd;
    Gm.head = sculpt((x, y, z) => {
      const ax = Math.abs(x); let d = S.cap(x, y, z, 0, 0.026, -0.008, 0, 0.1, 0.002, 0.041);
      d = S.smin(d, S.ell(x, y, z, 0, 0.205 * k, -0.014, 0.075, 0.09, 0.096), 0.03); d = S.smin(d, S.ell(x, y, z, 0, 0.135 * k, 0.03, 0.054, 0.062, 0.066), 0.035); d = S.smin(d, S.ell(x, y, z, 0, 0.094 * k, 0.07, 0.022, 0.018, 0.018), 0.022);
      d = S.smin(d, S.ell(ax, y, z, 0.042, 0.158 * k, 0.062, 0.02, 0.016, 0.02), 0.02); d = S.smin(d, S.cone(x, y, z, 0, 0.196 * k, 0.086, 0, 0.152 * k, 0.107, 0.007, 0.01), 0.014); d = S.smin(d, S.cap(x, y, z, -0.013, 0.123 * k, 0.092, 0.013, 0.123 * k, 0.092, 0.0062), 0.007);
      d = S.smax(d, -S.ell(ax, y, z, 0.031, 0.178 * k, 0.112, 0.024, 0.014, 0.024), 0.016); d = S.smin(d, S.ell(ax, y, z, 0.075, 0.165 * k, -0.008, 0.008, 0.024, 0.015), 0.008); return S.smax(d, 0.024 - y, 0.004);
    }, [-0.1, 0.01, -0.13], [0.1, 0.31, 0.13], 0.0078, (x, y, z, nx, ny, nz, o) => {
      plastic(31, (a, b) => 0.4 * c01((0.05 - b) * 18), 0.004)(x, y, z, nx, ny, nz, o); const n = fbm(x * 60, y * 60, z * 60), ax = Math.abs(x); if (z < 0.05) return;
      const lip = c01(1.25 - Math.hypot(x / 0.021, (y - 0.123) / 0.0095)) * c01((n - 0.3) * 3), smear = c01(1 - Math.hypot((x - 0.026) / 0.034, (y - 0.112 + x * 0.3) / 0.01)) * 0.4 * n, lash = c01(1.2 - Math.abs(y - 0.172 - 0.004 * cos((ax - 0.031) * 90)) / 0.0032) * c01(1.3 - Math.abs(ax - 0.031) / 0.017) * c01((n - 0.34) * 4), brow = c01(1.2 - Math.abs(y - 0.198 + (ax - 0.03) * (ax - 0.03) * 9) / 0.003) * c01(1.3 - Math.abs(ax - 0.031) / 0.018) * c01((n - 0.42) * 4) * 0.7, r = c01(lip * 0.75 + smear), b = c01(Math.max(lash, brow)) * 0.75;
      o[0] = lerp(lerp(o[0], 0.52, r), 0.13, b); o[1] = lerp(lerp(o[1], 0.1, r), 0.09, b); o[2] = lerp(lerp(o[2], 0.1, r), 0.08, b);
    }, 9);
    // --- what they were dressed in
    // a sleeveless dress: the bodice to the breast, its two straps; the skirt hung from the waist in folds
    const cut = (x, y, z, f) => S.smax(f, y - (T * 0.78 + 0.05 * c01((Math.abs(x) - 0.055) * 12)), 0.004), strap = (b0, x) => S.smax(b0 - 0.0095, Math.abs(Math.abs(x) - 0.088) - 0.017, 0.004);
    Gm.dress = sculpt((x, y, z) => { const b0 = bust(x, y, z); if (b0 > 0.06 && y > 0.06) return b0 - 0.02; const a = Math.atan2(x, z), b = y < 0.06 ? S.smin(b0, trunk(x, y, z), 0.01) : b0; let d = cut(x, y, z, b - 0.011 - 0.0022 * sin(a * 12 + y * 20) * c01((T * 0.45 - y) * 6)); d = Math.min(d, strap(b0, x)); d = S.smin(d, S.smax(b - 0.017, Math.abs(y - 0.055) - 0.017, 0.004), 0.003); return S.smax(S.smax(d, -0.005 - y, 0.003), -S.sph(Math.abs(x), y, z, P.shX + 0.018, T - 0.06, -0.012, 0.066), 0.006); }, [-0.22, -0.02, -0.17], [0.22, T + 0.02, 0.17], 0.0105, worn(DRESSC, 3, (x, y) => 0.12), 9);
    Gm.skirt = paint(sheet((u, v, o) => { const a = u * TAU, w = Math.pow(v, 0.8), f = sin(a * 9 + 0.8 * sin(a * 2)) * 0.017 * w + sin(a * 4 + 1) * 0.012 * w, r = lerp(0.107, 0.232, w) + f, hip = 0.018 * sin(PI * c01(v * 2.4)); o[0] = sin(a) * (r * 1.06 + hip); o[1] = 0.135 - 0.6 * v + 0.012 * sin(a * 3 + 2) * v; o[2] = cos(a) * (r * 0.92 + hip * 0.6); }, 72, 16, 0.006, true), (x, y, z, nx, ny, nz, o) => { worn(DRESSC, 5, (a, b) => 0.75 * c01((-0.33 - b) * 5))(x, y, z, nx, ny, nz, o); const q = 0.93 + 0.07 * sin(Math.atan2(x, z) * 9 + 0.8 * sin(Math.atan2(x, z) * 2)); o[0] *= q; o[1] *= q; o[2] *= q; }, 9);
    // a bobbed wig, set on a little askew
    Gm.wig = sculpt((x, y, z) => { const a = Math.atan2(x, z), st = 0.0032 * sin(a * 34 + y * 9) + 0.0022 * sin(a * 61); let d = S.ell(x, y, z, 0, 0.205, -0.016, 0.092, 0.104, 0.113); d = S.smin(d, S.box(x, y, z, 0, 0.13, -0.032, 0.062, 0.062, 0.05, 0.034), 0.04); d = S.smin(d, S.ell(Math.abs(x), y, z, 0.079, 0.15, 0.0, 0.017, 0.055, 0.032), 0.015); d = S.smax(d, -S.box(x, y, z, 0, 0.11, 0.1, 0.057, 0.098, 0.085, 0.024), 0.012); d = S.smax(d, 0.068 + 0.008 * sin(a * 6) - y, 0.008); return d - st; }, [-0.12, 0.04, -0.16], [0.12, 0.33, 0.13], 0.0078, (x, y, z, nx, ny, nz, o) => { const a = Math.atan2(x, z), n = vn(a * 26, y * 5, 2), q = 0.6 + 0.9 * n * n + 0.35 * c01(1 - Math.abs(y - 0.25) * 22); o[0] = WIGC[0] * q; o[1] = WIGC[1] * q; o[2] = WIGC[2] * q; }, 9);
    // a tailored jacket, open on the bare breast, one button done up
    const jfn = (x, y, z) => { const q = S.ell(x, y, z, 0, 0.2, 0, 0.27, 0.42, 0.17); if (q > 0.035) return q; const a = Math.atan2(x, z); let d = S.smin(trunk(x, y, z) - 0.02, S.cone(x, y, z, 0, 0.1, 0.0, 0, -0.13, 0.0, 0.118, 0.158), 0.05); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.07, T * 0.95, -0.014, P.shX + 0.012, T - 0.03, -0.012, 0.058), 0.03); d = S.smin(d, S.ell(Math.abs(x), y, z, 0.066, T * 0.68, 0.078, 0.074, 0.075, 0.062), 0.05); d -= 0.003 * sin(y * 46 + a * 3) * c01((0.16 - Math.abs(y - 0.06)) * 9) + 0.0025 * sin(a * 7 + y * 6); return d; };
    const VG = (y) => (y > 0.115 ? 0.003 + (y - 0.115) * 0.27 : y < 0.01 ? 0.003 + (0.01 - y) * 0.3 : -0.02), jfz = (x, y) => { let z = 0.24; for (let i = 0; i < 60 && z > 0; i++) { const d = jfn(x, y, z); if (d < 0.0005) break; z -= Math.max(0.0008, d * 0.75); } return z; };
    Gm.jacket = sculpt((x, y, z) => { let d = jfn(x, y, z); const v = VG(y); if (z > 0.02) d = S.smax(d, v - Math.abs(x - 0.004), 0.004); d = S.smin(d, S.smax(S.smax(S.cone(x, y, z, 0, T * 0.93, -0.012, 0, T + 0.04, -0.012, 0.085, 0.07), -S.cone(x, y, z, 0, T * 0.8, 0.0, 0, T + 0.08, 0.004, 0.042, 0.054), 0.004), z > 0 ? 0.05 + z * 0.2 - Math.abs(x) : -1, 0.004), 0.008); return S.smax(S.smax(d, -0.135 + 0.01 * sin(x * 20) - y, 0.004), -S.sph(Math.abs(x), y, z, P.shX + 0.052, T - 0.075, -0.012, 0.06), 0.01); }, [-0.27, -0.15, -0.2], [0.27, T + 0.07, 0.2], 0.0105, worn(JACKC, 9, (x, y) => 0.3 * c01((-0.05 - y) * 8)), 9);
    // its lapels, one either side of the opening, and two buttons
    Gm.lapel = paint(cmerge([-1, 1].map((q) => sheet((u, v, o) => { const uu = q < 0 ? u : 1 - u, y = lerp(T * 0.94, 0.112, v), w = 0.05 * Math.pow(sin(PI * Math.min(1, 0.12 + v * 0.86)), 0.6) * (v < 0.3 && v > 0.22 ? 0.8 : 1), x = 0.004 + q * (Math.max(0.001, VG(y)) + w * (1 - uu) + 0.002); o[0] = x; o[1] = y + 0.012 * (1 - uu); o[2] = jfz(x, y) + 0.0045 + 0.003 * sin(PI * uu); }, 5, 18, 0.004))), worn([JACKC[0] * 0.86, JACKC[1] * 0.86, JACKC[2] * 0.86], 10), 9);
    Gm.jbtn = paint(cmerge([[0.012, 0.09], [0.012, 0.03]].map(([x, y]) => rod(0.0085, 0.0085, 0.006, 12, [x, y, jfz(x, y) + 0.002], [PI / 2, 0, 0]))), flat([0.1, 0.095, 0.09]), 9);
    Gm.jslU = sculpt((x, y, z) => { const a = Math.atan2(x, z); let d = S.smin(ua(x, y, z) - 0.016, S.cone(x, y, z, 0, -0.01, 0, 0, -P.A1 - 0.014, 0, 0.066, 0.051), 0.02); d = S.smin(d, S.sph(x, y, z, 0, 0.002, 0, 0.064), 0.02); return S.smax(d - 0.0032 * sin(y * 58 + a * 2) * c01((-y - 0.12) * 8), -(y + P.A1 + 0.03), 0.01); }, [-0.09, -P.A1 - 0.045, -0.09], [0.09, 0.08, 0.09], 0.0105, worn(JACKC, 12), 9);
    Gm.jslF = sculpt((x, y, z) => { const a = Math.atan2(x, z); let d = S.smin(S.cone(x, y, z, 0, 0, 0, 0, -P.A2 + 0.03, 0, 0.049, 0.041), S.sph(x, y, z, 0, 0, 0, 0.051), 0.01) - 0.003 * sin(y * 60 + a * 2) * c01((y + 0.13) * 9); d = S.smax(d, -(y + P.A2 - 0.026), 0.003); return S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.05, 0, 0, -P.A2 + 0.01, 0, 0.026, 0.036), 0.003); }, [-0.07, -P.A2, -0.07], [0.07, 0.065, 0.07], 0.0098, worn(JACKC, 14, (x, y) => 0.4 * c01((-P.A2 + 0.07 - y) * 16)), 9);
    // the price on a string at its wrist
    Gm.tag = cmerge([paint(cord([[0, 0, 0], [0.004, -0.02, 0.008], [0, -0.042, 0.004]], 0.0011, { sides: 4, rings: 6 }), flat([0.6, 0.56, 0.48])), paint(bx(0.034, 0.054, 0.0016, 0, -0.069, 0.004), flat([0.82, 0.78, 0.68], 0.12)), paint(bx(0.034, 0.013, 0.0018, 0, -0.056, 0.004), flat([0.56, 0.09, 0.08], 0.2)), paint(cmerge([bx(0.022, 0.004, 0.0019, 0, -0.072, 0.004), bx(0.026, 0.0065, 0.0019, 0, -0.083, 0.004)]), flat([0.16, 0.14, 0.13], 0.2))]);
    return named(Gm);
  });

  // what each frame a foe of these tells its own body: how fast it really goes, how far along its stride it is, how far it has risen
  const feeder = (stride) => ({ on: false, v: 0, m: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, pz: 0, stride, rock: 0, rockV: 0, near: 0 });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (!b.on) b.look = Math.floor(hsh(Math.round(p.x * 2) * 3.7 + Math.round(p.z * 2) * 11.3) * 3) % 3;   // (which of the three it is: from where it came up, so that every screen has the same)
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 14 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.ph += d / s * TAU / b.stride;
      b.fw = U.damp(b.fw === undefined ? 1 : b.fw, d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1, 9, dt);
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.s = s; b.on = true;
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
  };
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));   // (a skill's wind-up, foeskill.js: let down in a sixth of a second)
  // the pose of a blow is the body's own, reached for afresh; handed over as what it adds to the pose it had, so that one broken off lets go little by little
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn(); const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z]; o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]);
      for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); }
    }
  };
  const hold = (list) => list.map((o) => [o.position.clone(), o.quaternion.clone()]), back = (list, S0) => { for (let i = 0; i < list.length; i++) { list[i].position.copy(S0[i][0]); list[i].quaternion.copy(S0[i][1]); } };

  // a skirt over the legs under it: at each height, all round, it hangs no nearer than what the thighs and shins there reach to
  const skirtOn = (hips, L, geo0, mat, b, P) => {
    const src = geo0.attributes.position.array, geo = geo0.clone(), pa = geo.attributes.position, n = pa.count, sa = new Float32Array(n), ca = new Float32Array(n), r0 = new Float32Array(n), inn = new Float32Array(n), nm = geo0.attributes.normal.array; pa.setUsage(THREE.DynamicDrawUsage); let was = '', laid = false;
    for (let i = 0; i < n; i++) { const x = src[i * 3], z = src[i * 3 + 2], r = Math.hypot(x, z) || 1e-6; sa[i] = x / r; ca[i] = z / r; r0[i] = r; inn[i] = nm[i * 3] * sa[i] + nm[i * 3 + 2] * ca[i] < 0 ? -0.007 : 0; } geo.boundingSphere = new THREE.Sphere(V(0, -0.2, 0), 0.75);
    const q = V(), pts = [0, 1].map(() => [V(), V(), V()]), RR = [0.092, 0.066, 0.05], NB = 24, Y0 = 0.14, DY = 0.026, bx0 = new Float32Array(NB * 2), bz = new Float32Array(NB * 2), br = new Float32Array(NB * 2);
    return sew(hips, geo, mat, () => {
      const key = L.map((l) => [l.hip.rotation.x, l.hip.rotation.y, l.hip.rotation.z, l.kn.rotation.x].map((v) => v.toFixed(3)).join()).join(); if (key === was || (laid && unseen(b))) return; was = key; laid = true;
      L.forEach((l, i) => { const p = pts[i]; p[0].copy(l.hip.position); l.hip.updateMatrix(); l.kn.updateMatrix(); p[1].copy(l.kn.position).applyMatrix4(l.hip.matrix); p[2].set(0, -P.L2, 0).applyMatrix4(l.kn.matrix).applyMatrix4(l.hip.matrix); });
      for (let k = 0; k < NB; k++) for (let s = 0; s < 2; s++) {
        const y = Y0 - k * DY, p = pts[s], i = k * 2 + s; br[i] = -1; let far = -1;
        for (let j = 0; j < 2; j++) { const a = p[j], c = p[j + 1], u = c01((y - a.y) / (c.y - a.y || 1e-4)); if (j === 0 ? y < c.y : y > a.y) continue; q.copy(a).lerp(c, u); const d = q.x * q.x + q.z * q.z; if (d > far) { far = d; bx0[i] = q.x; bz[i] = q.z; br[i] = lerp(RR[j], RR[j + 1], u) * Math.min(1.9, a.distanceTo(c) / Math.max(1e-3, a.y - c.y)) * (y > a.y ? c01(1 - (y - a.y) / 0.12) : 1); } }
        // (cloth off a knee held up falls straight from it)
        if (k && br[i - 2] > 0 && bz[i - 2] > bz[i]) { bz[i] = lerp(bz[i - 2], bz[i], 0.12); bx0[i] = lerp(bx0[i - 2], bx0[i], 0.12); br[i] = Math.max(br[i], br[i - 2] * 0.94); }
      }
      const A = pa.array;
      for (let i = 0; i < n; i++) { const f = cl((Y0 - src[i * 3 + 1]) / DY, 0, NB - 1.001), k = f | 0, u = f - k; let need = 0; for (let s = 0; s < 2; s++) { const a = k * 2 + s, c = a + 2, X0 = lerp(bx0[a], bx0[c], u), Z0 = lerp(bz[a], bz[c], u), R0 = lerp(br[a], br[c], u); if (R0 > 0) need = Math.max(need, X0 * sa[i] + Z0 * ca[i] + R0); } const e0 = c01((need + inn[i] - r0[i] + 0.03) / 0.06), r = lerp(r0[i], need + inn[i], e0) + 0.015 * e0 * (1 - e0) * 2; A[i * 3] = sa[i] * r; A[i * 3 + 2] = ca[i] * r; }
      pa.needsUpdate = true;
    });
  };

  // how each of them stands in its window, [x, y, z] of a hand from the middle of the breast (the right, the left), how the head is turned, the feet
  const WINDOW = [
    { R: [-0.33, 0.06, 0.12], L: [0.2, -0.03, 0.11], pr: [-1, 0, -0.4], pl: [1, 0.1, -0.5], head: [0.02, 0.5, 0.07], f: [0.1, -0.05], hip: 0.075 },
    { R: [-0.23, 0.24, 0.32], L: [0.33, -0.12, 0.04], pr: [-1, -0.5, -0.3], pl: [1, 0, -0.6], head: [0.05, -0.42, -0.05], f: [-0.06, 0.11], hip: -0.06 },
    { R: [-0.29, -0.13, -0.02], L: [0.27, 0.2, 0.28], pr: [-1, 0, -0.7], pl: [1, -0.6, -0.3], head: [-0.06, 0.3, 0.1], f: [0.09, -0.06], hip: 0.05 },
  ];
  B.mannequin = function (root, M) {
    const P = PM, T = P.T, Gm = manGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const skin = coat(M.skin, 'polymer', { roughness: 0.42 }), st = coat(M.sec, 'steel', { roughness: 0.6, metalness: 0.4 }), cloth = mkMat(M, { roughness: 0.96 }, 'linen'), hair = mkMat(M, { roughness: 0.5 }, null), card = mkMat(M, { roughness: 0.8 }, null);
    skin.map = null; if (skin.normalScale) skin.normalScale.set(0.2, 0.2);   // (its colour is all in the paint; of the sheet only the grain)
    put(spine, Gm.bust, skin); put(hips, Gm.waist, st, 0, 0.09, 0); put(spine, Gm.collar, st); put(hips, Gm.pelvis, skin); put(head, Gm.head, skin);
    for (const l of L) { put(l.hip, Gm.thigh, skin); put(l.kn, Gm.knee, st); put(l.kn, Gm.shin, skin); put(l.an, Gm.ankle, st); put(l.an, Gm.foot, skin); }
    const looks = [[], [], []], dress = (i, m) => { m.visible = false; looks[i].push(m); return m; };
    for (const A of arms) { put(A.sh, Gm.arm, skin); put(A.el, Gm.elbow, st); put(A.el, Gm.fore, skin); put(A.hand, Gm.wrist, st); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); dress(1, put(A.sh, Gm.jslU, cloth)); dress(1, put(A.el, Gm.jslF, cloth)); }
    dress(0, put(spine, Gm.dress, cloth)); const b = feeder(1.75), skirt = skirtOn(hips, L, Gm.skirt, cloth, b, P); dress(0, skirt.mesh); dress(0, put(head, Gm.wig, hair, 0.003, 0, 0, 0.04, 0.09, 0.05)); dress(1, put(spine, Gm.jacket, cloth)); dress(1, put(spine, Gm.lapel, cloth)); dress(1, put(spine, Gm.jbtn, st));
    const tag = joint(arms[1].hand, 0.028, 0.004, 0); put(tag, Gm.tag, card);
    for (const s of [-1, 1]) put(head, H.eyeGeo(), M.eye, s * 0.031, 0.176, 0.05, 0, 0, 0, 0.002).castShadow = false;   // (inside the head, where eyes would be: a variant's horns are set by them, fieldvars.js)
    const ck = {}, all = [root, hips, spine, head, tag, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], tg = V(), to = V(), pole = V();
    const at0 = all.map((o) => o.position.clone()); let last = { t: 0 }, worn0 = -1;
    const wear = () => { const i = b.look === undefined ? 0 : b.look; if (i === worn0) return; worn0 = i; looks.forEach((L0, k) => L0.forEach((m) => { m.visible = k === i; })); };
    const whole = () => { for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); };
    // act: { k: 'chop' | 'hug', w, s }
    function pose(a, act) {
      whole(); const W = WINDOW[b.look || 0], m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, t = a.t || 0, still = 1 - m, nr = b.near * (act ? 1 : 0.85), s1 = sin(w), fw = b.on && b.fw < 0 ? -1 : 1;
      const chop = act && act.k === 'chop', hug = act && act.k === 'hug', aw = act ? act.w : 0, as = act ? act.s : -1;
      const up = !act ? 0 : as < 0 ? seg(aw, 0.05, 0.6) : 1 - seg(as, 0.5, 0.9), hit = as < 0 ? 0 : seg(as, 0, chop ? 0.1 : 0.2) * (1 - seg(as, 0.6, 1.0)), qk = as < 0 && aw > 0.6 ? sin(t * 60) * 0.012 : 0;
      // (stiff legs: the knee gives little, and the whole of it rocks from one foot to the other)
      const g = gait(w, 0.66 * m * fw, 0.07, 0), hy = hy0 - 0.012 - 0.02 * m * Math.abs(cos(w)) - 0.1 * (hug ? hit : 0) - 0.03 * up;
      root.rotation.set(0.05 * m + (chop ? -0.07 * up * (1 - hit) + 0.1 * hit : 0) + (hug ? -0.1 * up * (1 - hit) + 0.2 * hit : 0), 0, 0.055 * s1 * m); root.position.set(0, 0, 0);
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0.1 * s1 * m, W.hip * still); spine.rotation.set(0.03 + 0.05 * nr + (chop ? -0.16 * up * (1 - hit) + 0.42 * hit : 0) + (hug ? -0.12 * up * (1 - hit) + 0.3 * hit : 0), -0.14 * s1 * m + (chop ? -0.34 * up * (1 - hit) + 0.3 * hit : 0) + qk, -W.hip * 1.35 * still);
      // the head: as it was turned for the window; the nearer you are, the straighter at you, and to one side
      const hk = Math.max(nr, m * 0.7); head.rotation.set(lerp(W.head[0], 0.02, hk) - 0.2 * hit, lerp(W.head[1], 0.05, hk) - spine.rotation.y * hk, lerp(W.head[2], 0.24, hk) + 2 * qk);
      const f = W.f; step(L[0], P, hy, g[0] + f[0] * still + (hug || chop ? -0.1 * hit : 0), g[1], g[2] * 0.6, 0.04 * still + 0.02 - hips.rotation.z); step(L[1], P, hy, g[3] + f[1] * still + 0.3 * hit, g[4], g[5] * 0.6, 0.05 * still + 0.02 - hips.rotation.z);
      for (const A of arms) {
        const s = A.s, R = s < 0, q = R ? W.R : W.L, pp = R ? W.pr : W.pl;
        tg.set(q[0], T * 0.55 + q[1], q[2]); pole.set(pp[0], pp[1], pp[2]);
        // on its way: the arms hung stiff, each against its leg; close to you, both out for you, one higher
        to.set(s * 0.27, T - 0.58, 0.06 + 0.16 * (R ? s1 : -s1)); tg.lerp(to, m * (1 - nr) * 0.8);
        to.set(s * (R ? 0.13 : 0.19), T * (R ? 0.98 : 0.66) + 0.02 * s1, R ? 0.5 : 0.43); tg.lerp(to, nr * (act ? 1 - up : 1)); if (nr > 0.01) { pole.x = lerp(pole.x, s, nr); pole.y = lerp(pole.y, -0.6, nr); pole.z = lerp(pole.z, -0.2, nr); }
        if (chop) { to.set(s * (R ? 0.13 : 0.36), R ? T + 0.5 : T * 0.72, R ? -0.02 : 0.24); tg.lerp(to, up * (1 - hit)); if (R) { to.set(0.02, T * 0.34, 0.6); tg.lerp(to, hit); if (as >= 0 && as < 0.1) tg.z += 0.2 * sin(PI * as / 0.1); } else { to.set(0.34, T * 0.5, -0.12); tg.lerp(to, hit); } pole.set(s, R ? 0.2 : -0.4, R ? 0.5 : -0.3); }
        if (hug) { to.set(s * 0.5, T * 0.95 + 0.05 * s, 0.2); tg.lerp(to, up * (1 - hit)); to.set(s * 0.1, T * (0.66 + 0.1 * s), 0.46); tg.lerp(to, hit); pole.set(s, 0.15, -0.1); }
        reach(A, P, tg.x, tg.y, tg.z, pole, null, s * (0.25 + 0.5 * nr)); A.hand.rotation.x = -0.15 - 0.5 * nr * (1 - hit) - (chop && R ? 0.25 * up : 0);
      }
      tag.rotation.set(0, 0, 0);
    }
    // in pieces: u how far over on its back (0..1), k how far what comes loose has come (the head, the right arm, the left hand)
    function pieces(u, k, kb) {
      root.rotation.x += -1.5 * u; root.position.y += 0.115 * u * (b.s || 1); const h = b.seed % 2 < 1 ? 1 : -1;
      head.position.y += 0.34 * k; head.position.x += 0.16 * h * k; head.position.z += -0.02 * k; head.rotation.z += -2.3 * h * k; head.rotation.x += 0.5 * k;
      const A = arms[0], D = arms[1]; A.sh.position.x -= 0.2 * k; A.sh.position.y += 0.1 * k; A.sh.position.z -= 0.05 * k; A.sh.rotation.z += -0.7 * k; D.hand.position.y -= 0.16 * k; D.hand.position.x += 0.05 * k; D.hand.rotation.y += 1.6 * k;
      const l = L[1]; l.kn.position.y -= 0.05 * k; l.kn.rotation.x += 0.35 * k; l.kn.rotation.z += 0.22 * k; if (kb) root.position.y += kb;
    }
    // (one arm that stood out before it falls to the floor with the rest: the arms are laid beside it as it comes down)
    const D0 = { list: null };
    function die(T1) {
      if (!D0.list) D0.list = hold(all); back(all, D0.list);
      const u = Math.pow(c01(T1 / 0.52), 2.2), bn = T1 > 0.52 ? 0.07 * Math.exp(-(T1 - 0.52) * 9) * Math.abs(sin((T1 - 0.52) * 15)) : 0, k = 1 - Math.pow(1 - c01((T1 - 0.5) / 0.7), 2.4), fall = seg(T1, 0.46, 0.72);
      root.rotation.y *= 1 - u; if (fall > 0) for (const A of arms) { const q0 = A.sh.quaternion.clone(); A.sh.rotation.set(0.1, 0, A.s * (A.s < 0 ? 0.35 : 0.75)); const q1 = A.sh.quaternion.clone(); A.sh.quaternion.copy(q0).slerp(q1, fall); A.el.rotation.x *= 1 - 0.75 * fall; }
      for (const l of L) { l.hip.rotation.x *= 1 - 0.8 * fall; l.kn.rotation.x *= 1 - 0.8 * fall; }
      pieces(u - bn, k, 0.05 * sin(PI * c01((T1 - 0.5) / 0.35)) * (T1 > 0.5 ? 1 : 0) * 0.6);
    }
    wear();
    const model = {
      J, h: 1.86, r: 0.38, fa: { vy: 0, blood: 0xb8ac98 }, nf: b, core: { r: 0.17, o: V(0, hy0 + 0.22, 0) }, joints: all,
      hits: [{ n: head, r: 0.115, part: 'head', o: V(0, 0.185, 0) }, { n: spine, r: 0.185, part: 'body', o: V(0, T * 0.55, 0.005) }, { n: hips, r: 0.165, part: 'body', o: V(0, -0.02, 0) }],
      orn: { head, back: spine, backZ: [-0.125, -0.125], backY: T * 0.6 }, mats: [cloth, hair, card], looks, own: [skirt.geo],
      animate(a) {
        const dt = clock(ck, a.t || 0); last = a; wear(); D0.list = null;
        const w = winding(b, a, dt); pose(a, w > 0 ? { k: 'chop', w, s: -1 } : null);
        // put together where it lay: the pieces draw in along the floor, and it is up in one swing, stiff as a board
        if (b.rise < 1) { const k = b.rise, u = 1 - seg(k, 0.4, 0.97); pieces(u, 1 - seg(k, 0.02, 0.42), 0); }
      },
      strike(k, q) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.2); },
    };
    return model;
  };
  G.ENEMY_BY_ID.ff_mannequin.look = 'mannequin';

  // ---------------------------------------------------------------- 警備員
  X.PLANCOL.guard = { skin: '#8a8478', sec: '#1c1a1a', rough: 0.85, blood: 0x4a1a12, tex: 'skin' };
  const PG0 = { hipY: 0.925, hipX: 0.09, L1: 0.435, L2: 0.42, ank: 0.075, spY: 0.1, T: 0.485, shX: 0.182, A1: 0.315, A2: 0.275, g: 0.94, gn: 0.88, hs: 1.06, hd: 1.0, gripY: 0.09, nz: 0.012 };
  const NAVY = [0.2, 0.25, 0.39], VESTC = [0.66, 0.74, 0.1], SILVER = [0.72, 0.73, 0.71], BLACKL = [0.085, 0.08, 0.078], GLOVE = [0.7, 0.68, 0.61], BRASS = [0.6, 0.47, 0.2], PALE = [0.57, 0.545, 0.475], OLDB = [0.2, 0.065, 0.045];
  const soiled = (c, seed, wet) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 7, z * 9), f = fbm(x * 64, y * 64 + seed, z * 64), d = c01((n - 0.5) * 2.4 + (wet ? wet(x, y, z) : 0)) * 0.55, k = 0.8 + 0.42 * f, s = c01(ny) * 0.16; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i] * k, 0.4, s * 0.5), [0.13, 0.105, 0.085][i], d); };
  // the gun in his right hand: its grip along the hand's z at the fingers' bend, its muzzle down the line of the forearm (-y)
  const GUN = [0.02, -0.262, 0.046];
  const guardGeo = () => gk('nf_guard', () => {
    const P = PG0, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P), navy = soiled(NAVY, 3, (x, y) => 0.15 * c01((0.05 - y) * 5));
    const wrk = (d, x, y, z, s) => (d > 0.03 || d < -0.03 ? 0 : 0.009 * (fbm(x * 8 + s, y * 13, z * 8) - 0.5));
    // the jacket: straight, stiff in the shoulder, drawn in at the belt; its collar and the tie; the vest over it, open at the sides, two bands of silver
    // about it and one over either shoulder
    const jack = (x, y, z) => { const q = S.ell(x, y, z, 0, 0.23, 0, 0.29, 0.4, 0.18); if (q > 0.035) return q; const a = Math.atan2(x, z); let d = S.smin(S.smin(trunk(x, y, z) - 0.019, S.ell(x, y, z, 0, T * 0.42, 0.006, P.shX * 0.86, T * 0.5, 0.118), 0.06), S.cone(x, y, z, 0, 0.05, 0.004, 0, -0.09, 0.0, 0.13, 0.142), 0.05); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.07, T * 0.95, -0.014, P.shX + 0.006, T - 0.03, -0.012, 0.06), 0.03); return d - 0.0028 * sin(y * 52 + a * 3) * c01((0.17 - y) * 8) - wrk(d, x, y, z, 3); };
    const V0 = 0.05, vestF = (x, y, z) => { const ax = Math.abs(x), j = jack(x, y, z); if (j > 0.04) return j - 0.012; let d = S.smax(j - 0.0105, V0 - y, 0.004); d = S.smax(d, ax - lerp(0.2, 0.112, c01((y - T * 0.42) / (T * 0.3))), 0.008); if (z > 0) d = S.smax(d, 0.004 + 0.07 * c01((y - T * 0.62) / (T * 0.38)) - ax, 0.004); return S.smax(d, -S.sph(ax, y, z, P.shX + 0.045, T - 0.09, -0.012, 0.088), 0.008); };
    const band = (x, y, z) => { const ax = Math.abs(x); return Math.abs(y - 0.12) < 0.023 || Math.abs(y - 0.235) < 0.02 || (y > 0.235 && Math.abs(ax - 0.088) < 0.018); };
    Gm.jacket = sculpt((x, y, z) => { let d = jack(x, y, z); d = S.smin(d, S.cone(x, y, z, 0, T * 0.9, -0.014, 0, T + 0.045, -0.004, 0.086, 0.066), 0.014); d = S.smax(d, -S.cone(x, y, z, 0, T * 0.82, 0.12, 0, T + 0.1, 0.045, 0.012, 0.062), 0.008); d = S.smin(d, S.smax(d - 0.005, Math.abs(x - 0.006) - 0.014, 0.002), 0.002); return S.smax(d, -0.03 - y, 0.006); }, [-0.28, -0.04, -0.2], [0.28, T + 0.08, 0.2], 0.0112, soiled(NAVY, 5, (x, y, z) => 0.7 * c01(1 - Math.hypot(x - 0.03, y - T * 0.92, z - 0.06) * 9)), 8);
    const dirtV = soiled(VESTC, 9, (x, y) => 0.2 * c01((0.15 - y) * 8)), silv = soiled(SILVER, 4), bloodAt = (x, y, z) => c01((fbm(x * 15 + 4, y * 7, z * 15) - 0.46) * 5) * c01(1.15 - Math.hypot(x + 0.05, (y - T * 0.62) * 0.7, z - 0.13) * 7.5);
    Gm.vest = sculpt(vestF, [-0.25, V0 - 0.02, -0.2], [0.25, T + 0.05, 0.2], 0.0105, (x, y, z, nx, ny, nz, o) => { (band(x, y, z) ? silv : dirtV)(x, y, z, nx, ny, nz, o); if (!band(x, y, z)) for (const h of [0.094, 0.146, 0.211, 0.259]) if (Math.abs(y - h) < 0.004) { o[0] *= 0.55; o[1] *= 0.55; o[2] *= 0.55; } const b = bloodAt(x, y, z) * 0.85; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], OLDB[i], b); }, 9);
    const front = (f, x, y) => { let z = 0.24; for (let i = 0; i < 70 && z > 0; i++) { const d = f(x, y, z); if (d < 0.0005) break; z -= Math.max(0.0008, d * 0.7); } return z; };
    const jz = (x, y) => front(jack, x, y), vz = (x, y) => front(vestF, x, y);
    Gm.shirt = paint(sheet((u, v, o) => { const w = lerp(0.044, 0.012, v), x = (0.5 - u) * 2 * w, y = T * 1.0 - 0.13 * v; o[0] = x; o[1] = y; o[2] = Math.max(jz(x, y) + 0.002, 0.062) - 0.3 * x * x; }, 8, 10, 0.004), soiled([0.62, 0.6, 0.55], 6, (x, y) => 0.3 * c01((y - T * 0.93) * 12)), 9);
    Gm.tie = paint(cmerge([xf(new THREE.CylinderGeometry(0.0185, 0.0115, 0.028, 6, 1), [0, T * 0.945, 0.087], [0.25, 0, 0], [1, 1, 0.55]), sheet((u, v, o) => { const w = lerp(0.012, 0.024, v), y = T * 0.93 - 0.1 * v; o[0] = (0.5 - u) * 2 * w; o[1] = y; o[2] = Math.max(jz(0, y), 0.075) + 0.012; }, 3, 8, 0.004)]), soiled([0.07, 0.075, 0.1], 8), 14);
    // on it: a radio at the left shoulder with its cord, a name over the right pocket, brass buttons, the whistle's chain
    const rz = vz(0.115, T * 0.78);
    Gm.kit = cmerge([paint(cmerge([bx(0.036, 0.062, 0.022, 0.118, T * 0.78, rz + 0.012), bx(0.03, 0.01, 0.026, 0.118, T * 0.78 + 0.03, rz + 0.012), rod(0.004, 0.0045, 0.07, 7, [0.129, T * 0.78 + 0.066, rz + 0.01])]), flat(BLACKL, 0.3)), paint(cmerge([0, 1, 2, 3].map((i) => bx(0.024, 0.0022, 0.002, 0.118, T * 0.78 - 0.004 - i * 0.006, rz + 0.0235))), flat([0.2, 0.2, 0.2])),
      paint(cord([...Array(17)].map((_, i) => { const u = i / 16, a = i * 2.2; return [lerp(0.112, 0.14, u) + 0.006 * cos(a), T * 0.7 - 0.31 * u, Math.max(vz(lerp(0.112, 0.14, u), Math.max(0.06, T * 0.7 - 0.31 * u)), 0.05) + 0.01 + 0.006 * sin(a)]; }), 0.0034, { sides: 5, rings: 80 }), flat(BLACKL, 0.2)),
      paint(bx(0.052, 0.014, 0.003, -0.088, T * 0.57, vz(-0.088, T * 0.57) + 0.003), flat([0.72, 0.7, 0.64], 0.15)), paint(cmerge([bx(0.034, 0.0026, 0.0034, -0.088, T * 0.576, vz(-0.088, T * 0.57) + 0.0034), bx(0.04, 0.0026, 0.0034, -0.088, T * 0.564, vz(-0.088, T * 0.57) + 0.0034)]), flat([0.14, 0.13, 0.13])),
      paint(cmerge([0.12, 0.26, 0.4, 0.54].map((k) => rod(0.0085, 0.0085, 0.005, 12, [0.006, T * k, jz(0.006, T * k) + 0.004], [PI / 2, 0, 0]))), flat(BRASS, 0.3))]);
    // the belt, its buckle, the holster (empty), the torch and the keys
    const pel = pelvisFn(P), beltF = (x, y, z) => S.smin(pel(x, y, z) - 0.034, S.ell(x, y, z, 0, 0.06, 0, 0.165, 0.12, 0.128), 0.03);
    Gm.belt = cmerge([sculpt((x, y, z) => S.smax(beltF(x, y, z), Math.abs(y - 0.07) - 0.022, 0.004), [-0.24, 0.03, -0.19], [0.24, 0.11, 0.19], 0.0095, soiled(BLACKL, 5), 9), paint(bx(0.046, 0.036, 0.01, 0, 0.07, front(beltF, 0, 0.07) + 0.003), flat(BRASS, 0.3)),
      paint(cmerge([bx(0.034, 0.12, 0.05, -0.178, 0.0, 0.014, [0.06, 0, -0.06]), bx(0.038, 0.03, 0.054, -0.176, 0.052, 0.013)]), soiled(BLACKL, 8)), paint(cmerge([rod(0.017, 0.013, 0.13, 12, [0.172, 0.0, 0.055], [0.1, 0, 0.05]), rod(0.02, 0.02, 0.03, 12, [0.169, 0.066, 0.06], [0.1, 0, 0.05])]), flat([0.13, 0.13, 0.14], 0.3)),
      paint(cmerge([xf(new THREE.TorusGeometry(0.02, 0.0028, 6, 16), [0.152, 0.03, 0.105], [0, 0.8, 0]), ...[0, 1, 2].map((i) => bx(0.01, 0.045, 0.003, 0.15 + i * 0.006, -0.008 - i * 0.003, 0.108 - i * 0.004, [0.1 * i, 0.7, 0.16 * (i - 1)]))]), flat(BRASS, 0.35))]);
    Gm.hem = paint(sheet((u, v, o) => { const a = u * TAU, r = lerp(0.128, 0.151, v) + 0.004 * sin(a * 6 + 1) * v; o[0] = sin(a) * r * 1.24; o[1] = 0.062 - 0.135 * v; o[2] = cos(a) * r * 0.95; }, 44, 7, 0.007, true), soiled(NAVY, 15, (x, y) => 0.25 * c01((-0.02 - y) * 12)), 8);
    const slack = soiled([0.165, 0.195, 0.29], 12, (x, y) => c01((-y - 0.1) * 0.5) * 0.4);
    Gm.seat = sculpt((x, y, z) => pel(x, y, z) - 0.018, [-0.24, -0.2, -0.2], [0.24, 0.13, 0.2], 0.0165, slack, 17);
    const ua = upperArmFn(P), fa = forearmFn(P), CU = -P.A2 + 0.004;
    const armF = (x, y, z) => { const a = Math.atan2(x, z), v = y + P.A1, el = Math.exp(-Math.pow(v / 0.075, 2)); let u = S.smin(ua(x, y, z) - 0.013, S.cone(x, y, z, 0, -0.02, 0, 0, -P.A1 - 0.01, 0, 0.069, 0.056), 0.03); let d = S.smin(fa(x, v, z) - 0.013, S.cone(x, v, z, 0, -0.01, 0, 0, CU, 0, 0.053, 0.046), 0.02); d = S.smin(u, d, 0.02) - 0.004 * sin(y * 56 + 2.2 * sin(a + 0.6)) * c01((-y - 0.12) * 9) * c01((v - CU - 0.04) * 20); return d - 0.004 * sin(v * 112 + 1.4 * sin(a * 2)) * el * c01(0.55 + cos(a)) - wrk(d, x, y, z, 8); };
    // (the left one has the armlet; both a line of braid at the cuff)
    const slv = (left) => tubeOf(armF, [0.105, 0, -0.03, -0.06, -0.09, -0.12, -0.15, -0.18, -0.21, -0.235, -0.255, ...[...Array(12)].map((_, k) => -0.27 - k * 0.0118), -0.415, -0.435, -0.46, -0.49, -0.515, -0.535, -0.55, -0.565, -0.58, -P.A1 + CU], 24, { yj: -P.A1, band: 0.062, cap: 3, inner: 0.008, uv: 7, col: (x, y, z, nx, ny, nz, o) => { navy(x, y, z, nx, ny, nz, o); if (left && y < -0.105 && y > -0.2) { const e = Math.min(y + 0.2, -0.105 - y) < 0.009; const c = e ? [0.68, 0.66, 0.6] : [0.16, 0.5, 0.25], f = 0.8 + 0.4 * fbm(x * 60, y * 60, z * 60); o[0] = c[0] * f; o[1] = c[1] * f; o[2] = c[2] * f; } if (Math.abs(y + P.A1 - CU - 0.045) < 0.006) { o[0] = 0.5; o[1] = 0.41; o[2] = 0.2; } } });
    Gm.slvR = slv(false); Gm.slvL = slv(true);
    const gl = soiled(GLOVE, 21, (x, y) => 0.1 + 0.5 * c01((-y - 0.09) * 12)), gf = (x, y, z) => handFn(P, HAND.grip, [0.8, 0.7])(x, y, z) - 0.0015;
    Gm.handR = sculpt((x, y, z) => S.smin(gf(x, y, z), S.cone(x, y, z, 0, 0.035, 0, 0, -0.02, 0, 0.034, 0.029), 0.01), [-0.06, -0.22, -0.08], [0.1, 0.045, 0.09], 0.0066, gl, 14); Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P), HEM = -P.L2 + 0.012;
    const legF = (x, y, z) => { const v = y + P.L1, a = Math.atan2(x, z), kn = Math.exp(-Math.pow(v / 0.085, 2)); let u = S.smin(th(x, y, z) - 0.015, S.cone(x, y, z, 0, -0.1, 0, 0, -P.L1, 0.004, 0.08, 0.064), 0.03) - 0.0032 * sin(y * 40 + x * 26 + z * 10) * c01((-y - 0.2) * 5) * (1 - kn); let d = S.cone(x, v, z, 0, 0.0, 0.004, 0, HEM, -0.002, 0.062, 0.062) - 0.004 * sin(v * 52 + x * 22 + z * 14) * c01((-v - 0.2) * 7); d = S.smin(d, sh(x, v, z) - 0.014, 0.02); d = S.smin(u, d, 0.025); return d - 0.004 * sin(v * 92 + 1.3 * sin(a * 2)) * kn * c01(0.4 - cos(a)) - wrk(d, x, y, z, 15); };
    Gm.leg = tubeOf(legF, [0.1, 0, -0.04, -0.08, -0.12, -0.16, -0.2, -0.24, -0.28, -0.315, -0.342, ...[...Array(12)].map((_, k) => -0.36 - k * 0.0127), -0.525, -0.56, -0.595, -0.63, -0.665, -0.7, -0.735, -0.77, -0.8, -0.825, HEM - P.L1], 24, { yj: -P.L1, band: 0.07, cap: 3, inner: 0.008, hem: (a) => 0.018 * c01(-cos(a) * 1.5), uv: 17, col: (x, y, z, nx, ny, nz, o) => { slack(x, y, z, nx, ny, nz, o); const a = Math.atan2(x, z); if (Math.abs(Math.abs(a) - PI / 2) < 0.13) { o[0] = o[0] * 0.6 + 0.12; o[1] = o[1] * 0.6 + 0.1; o[2] = o[2] * 0.6 + 0.05; } } });
    Gm.shoe = sculpt((x, y, z) => { const a = -P.ank; let d = footFn(P, false)(x, y, z) - 0.01; d = S.smin(d, S.box(x, y, z, 0.0, a + 0.005, 0.045, 0.05, 0.014, 0.135, 0.012), 0.012); d = S.smin(d, S.cap(x, y, z, 0, 0.0, 0, 0, 0.07, -0.002, 0.046), 0.02); return S.smax(d, -(y - a + 0.012), 0.004); }, [-0.08, -P.ank - 0.025, -0.11], [0.08, 0.125, 0.22], 0.0098, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 26, y * 26, z * 26), sole = y < -P.ank + 0.014 ? 0.55 : 1, k = (0.75 + 0.5 * n) * sole, d = c01((n - 0.52) * 4) * c01((-0.02 - y) * 14); for (let i = 0; i < 3; i++) o[i] = lerp(BLACKL[i] * k, [0.2, 0.17, 0.13][i], d * 0.6); }, 9);
    // the head: dead for a good while, grey, the cheeks fallen in, the mouth a little open; the cap's shade over it
    Gm.head = sculpt(headFn(P, { gaunt: 0.75, gape: 0.4 }), [-0.1, -0.06, -0.13], [0.1, 0.31, 0.14], 0.0078, (x, y, z, nx, ny, nz, o) => {
      deadSkin(PALE, 5)(x, y, z, nx, ny, nz, o); const n = fbm(x * 34, y * 34, z * 34), sk = c01(1.3 - Math.hypot((Math.abs(x) - 0.031) / 0.024, (y - 0.174) / 0.018)) * (z > 0.05 ? 1 : 0), sd = c01((y - 0.15) * 14) * c01(z * 14) * 0.45, beard = y < 0.142 && y > 0.05 && z > -0.02 ? 0.25 * vn(x * 260, y * 260, z * 260) : 0, mt = c01(1.2 - Math.hypot(x / 0.024, (y - 0.117) / 0.012)) * (z > 0.07 ? 1 : 0), k = (1 - 0.72 * sk) * (1 - sd) * (1 - beard) * (1 - 0.7 * mt), v = c01((n - 0.6) * 5) * 0.3;
      o[0] = lerp(o[0] * k, 0.3, v * 0.6) + 0.02 * mt; o[1] = lerp(o[1] * k, 0.24, v); o[2] = lerp(o[2] * k, 0.27, v * 0.7);
      const h = S.ell(x, y, z, 0, 0.212, -0.024, 0.074, 0.084, 0.09); if (z < 0.03 && y > 0.11 && y - z * 0.6 > 0.14 && h > -0.004) { const q = 0.6 + 0.8 * vn(x * 190, y * 60, z * 190); o[0] = 0.12 * q; o[1] = 0.105 * q; o[2] = 0.095 * q; }
    }, 12);
    Gm.eyes = paint(cmerge([-1, 1].map((s) => new THREE.SphereGeometry(0.0108, 12, 9).translate(s * 0.031, 0.1735, 0.0728))), (x, y, z, nx, ny, nz, o) => { const s = x < 0 ? -1 : 1, r = Math.hypot(x - s * 0.0305, y - 0.172), k = z > 0.074 && r < 0.0052 ? 0.55 : 1, u = 1 - 0.5 * c01((y - 0.174) * 160); o[0] = 0.4 * k * u; o[1] = 0.39 * k * u; o[2] = 0.35 * k * u; }, 9);
    // the cap: its band, the crown standing up before and falling away behind, a badge, a strap, the peak down over the brow (its own joint: it comes off)
    const capF = (x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, -0.01, -0.004, 0.089, 0.3, 0.109), Math.abs(y - 0.014) - 0.022, 0.004); const yt = 0.062 + 0.22 * (z + 0.02) * (z > -0.02 ? 1 : 0.35), c = S.smax(S.ell(x, y, z, 0, yt - 0.018, 0.004, 0.128, 0.046, 0.144), y - yt - 0.012 - 0.1 * (0.02 - x * x - z * z), 0.01); d = S.smin(d, S.smax(c, 0.03 - y, 0.004), 0.014); return S.smax(d, -S.ell(x, y, z, 0, -0.05, -0.004, 0.079, 0.09, 0.099), 0.004); };
    Gm.cap = cmerge([sculpt(capF, [-0.15, -0.02, -0.17], [0.15, 0.13, 0.17], 0.0092, (x, y, z, nx, ny, nz, o) => { soiled(y < 0.034 ? [0.09, 0.1, 0.14] : NAVY, 31)(x, y, z, nx, ny, nz, o); }, 10), paint(xf(new THREE.TorusGeometry(1, 0.032, 6, 48), [0, 0.034, -0.004], [PI / 2, 0, 0], [0.0905, 0.1105, 0.085]), flat(BRASS, 0.3)),
      paint(sheet((u, v, o) => { const a = (u - 0.5) * 2.1, r0 = [0.086, 0.106], q = v * 0.06 * Math.pow(cos(a * 0.72), 0.7); o[0] = -sin(a) * (r0[0] + q * 0.7); o[1] = 0.0 - 0.6 * q - 0.012 * v * a * a; o[2] = cos(a) * (r0[1] + q) - 0.004; }, 20, 6, 0.0042), flat([0.045, 0.043, 0.045], 0.3), 9),
      paint(cmerge([xf(new THREE.SphereGeometry(1, 12, 8), [0, 0.062, 0.131], [-0.25, 0, 0], [0.017, 0.021, 0.006]), xf(new THREE.TorusGeometry(0.021, 0.0035, 6, 18), [0, 0.062, 0.13], [-0.25, 0, 0]), rod(0.005, 0.005, 0.006, 8, [0.09, 0.012, 0.02], [0, 0, PI / 2]), rod(0.005, 0.005, 0.006, 8, [-0.09, 0.012, 0.02], [0, 0, PI / 2])]), flat(BRASS, 0.35))]);
    // the electric gun: yellow over black, its two darts' cartridge at the muzzle
    const gy = -P.gripY, g0 = [0.02, gy, 0];
    Gm.gun = cmerge([paint(cmerge([bx(0.027, 0.036, 0.098, g0[0], gy - 0.002, -0.012, [0.16, 0, 0]), bx(0.029, 0.05, 0.012, g0[0], gy - 0.006, -0.062, [0.16, 0, 0]), bx(0.0335, 0.036, 0.05, g0[0], gy - 0.142, 0.045), bx(0.012, 0.05, 0.007, g0[0], gy - 0.044, 0.006), bx(0.012, 0.007, 0.03, g0[0], gy - 0.066, 0.018)]), flat(BLACKL, 0.35)),
      paint(cmerge([bx(0.0325, 0.132, 0.042, g0[0], gy - 0.056, 0.048), bx(0.026, 0.11, 0.01, g0[0], gy - 0.05, 0.073), bx(0.034, 0.02, 0.046, g0[0], gy + 0.014, 0.047)]), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 60, y * 60, z * 60), k = 0.76 + 0.44 * n, w = c01((n - 0.6) * 6) * 0.7; o[0] = lerp(0.74 * k, 0.1, w); o[1] = lerp(0.55 * k, 0.09, w); o[2] = lerp(0.05 * k, 0.08, w); }), paint(cmerge([0, 1, 2, 3].map((i) => bx(0.0345, 0.0045, 0.026, g0[0], gy + 0.004 - i * 0.011, 0.05))), flat(BLACKL)), paint(cmerge([-1, 1].map((s) => rod(0.005, 0.005, 0.006, 8, [g0[0], gy - 0.162, 0.045 + s * 0.012]))), flat([0.5, 0.48, 0.44]))]);
    Gm.stick = cmerge([paint(cmerge([rod(0.0155, 0.0155, 0.13, 12, [-0.02, gy, 0.0], [PI / 2, 0, 0]), rod(0.019, 0.019, 0.012, 12, [-0.02, gy, 0.068], [PI / 2, 0, 0]), rod(0.018, 0.018, 0.014, 12, [-0.02, gy, -0.066], [PI / 2, 0, 0])]), flat(BLACKL, 0.4)), paint(cmerge([rod(0.0125, 0.0115, 0.2, 12, [-0.02, gy, 0.17], [PI / 2, 0, 0]), rod(0.0105, 0.0095, 0.19, 12, [-0.02, gy, 0.36], [PI / 2, 0, 0]), xf(new THREE.SphereGeometry(0.0145, 12, 8), [-0.02, gy, 0.458])]), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 50, y * 50, z * 26), k = 0.7 + 0.6 * n, b = c01((z - 0.3) * 6) * c01((n - 0.45) * 5); o[0] = lerp(0.2 * k, OLDB[0], b); o[1] = lerp(0.2 * k, OLDB[1], b); o[2] = lerp(0.21 * k, OLDB[2], b); })]);
    return named(Gm);
  });
  B.guard = function (root, M) {
    const P = PG0, T = P.T, Gm = guardGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const wool = mkMat(M, { roughness: 0.97 }, 'weave'), vest = mkMat(M, { roughness: 0.6 }, 'linen'), kit = mkMat(M, { roughness: 0.5, metalness: 0.15 }, 'polymer'), glove = mkMat(M, { roughness: 0.95 }, 'linen'), skin = coat(M.skin, 'skin', { roughness: 0.72 }), hide = coat(M.sec, 'leather', { roughness: 0.5 }), wet = mkMat(M, { roughness: 0.2 }, null);
    const b = feeder(1.45), ck = {}, sewn = [];
    put(spine, Gm.jacket, wool); put(spine, Gm.vest, vest); put(spine, Gm.shirt, vest); put(spine, Gm.tie, wool); put(spine, Gm.kit, kit); put(hips, Gm.belt, hide); put(hips, Gm.hem, wool); put(hips, Gm.seat, wool);
    for (const A of arms) { sewn.push(tubeOn(A.sh, A.el, A.s < 0 ? Gm.slvR : Gm.slvL, wool, b, A.s > 0, 'sleeve')); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, glove); }
    for (const l of L) { sewn.push(tubeOn(l.hip, l.kn, Gm.leg, wool, b, l.s > 0, 'leg')); put(l.an, Gm.shoe, hide); }
    put(head, Gm.head, skin); put(head, Gm.eyes, wet); const cap = joint(head, 0, 0.222, -0.012); put(cap, Gm.cap, wool);
    for (const s of [-1, 1]) put(head, H.eyeGeo(), M.eye, s * 0.031, 0.19, 0.05, 0, 0, 0, 0.002).castShadow = false;
    const gun = joint(arms[0].hand, 0, 0, 0), stick = joint(arms[1].hand, 0, 0, 0); put(gun, Gm.gun, kit); put(stick, Gm.stick, kit);
    // (the light on the radio: red, small, his own mark in the dark)
    const led = put(spine, H.eyeGeo(), M.eye, 0.128, T * 0.78 + 0.026, 0.0, 0, 0, 0, 0.0038); led.castShadow = false; { let z = 0.25; const p = Gm.kit.attributes.position; let mz = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - 0.118) < 0.02 && Math.abs(p.getY(i) - T * 0.78 - 0.026) < 0.02) mz = Math.max(mz, p.getZ(i)); led.position.z = mz || z; }
    const all = [root, hips, spine, head, cap, gun, stick, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), tg = V(), to = V(), pole = V(), dir = V(), d2 = V(); let last = { t: 0 };
    // act: { k: 'taser' | 'baton', w, s }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); cap.rotation.set(-0.07, 0.03, 0.02); gun.rotation.set(0, 0, 0); stick.rotation.set(0, 0, 0);
      const m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, t = a.t || 0, still = 1 - m, fl = a.flinch || 0, s1 = sin(w), fw = b.on && b.fw < 0 ? -1 : 1, br = sin(t * 1.5 + b.seed);
      const ts = act && act.k === 'taser', bt = act && act.k === 'baton', aw = act ? act.w : 0, as = act ? act.s : -1;
      const aim = !ts ? 0 : as < 0 ? seg(aw, 0, 0.42) : 1 - seg(as, 0.6, 1.0), kick = ts && as >= 0 ? Math.exp(-as * 13) : 0, buzz = ts && as > 0.03 && as < 0.6 ? sin(t * 90) * 0.006 : 0;
      const up = !bt ? 0 : as < 0 ? seg(aw, 0, 0.75) : 1 - seg(as, 0, 0.09), sw = bt && as >= 0 ? seg(as, 0, 0.17) : 0, off = bt && as >= 0 ? 1 - seg(as, 0.42, 0.8) : 0, sl = sw * off;
      // (his eyes go from side to side on his round: slowly over, a stop, slowly back)
      const sc = sin(t * 0.55 + b.seed), scan = still * (1 - aim) * (1 - up) * 0.62 * Math.sign(sc) * Math.pow(Math.abs(sc), 0.45);
      const g = gait(w, 0.64 * m * fw, 0.075, 0.25), hy = hy0 - 0.014 - 0.022 * m * Math.abs(cos(w)) - 0.035 * aim - 0.05 * sl - 0.05 * fl + 0.003 * br;
      root.rotation.set(0, 0, 0.025 * s1 * m); root.position.set(0, 0, 0); hips.position.set(0.02 * still, hy, 0); hips.rotation.set(0.03 * m, 0.1 * s1 * m + 0.32 * aim - 0.3 * up + 0.35 * sl, 0.03 * s1 * m - 0.025 * still);
      spine.rotation.set(0.07 + 0.05 * m + 0.04 * aim - 0.09 * kick - 0.1 * up + 0.26 * sl - 0.34 * fl + 0.008 * br, -0.14 * s1 * m + 0.2 * scan * 0.4 + 0.14 * aim - 0.42 * up + 0.75 * sl + buzz, 0.03 * still - 0.02 * s1 * m + buzz);
      const ry = hips.rotation.y + spine.rotation.y; head.rotation.set(0.05 - 0.05 * aim + 0.1 * kick - 0.25 * fl + 0.03 * m - 0.12 * sl, scan - ry * Math.max(aim, up, sl, m * 0.8) + buzz, 0.08 + 0.13 * aim + 2 * buzz);
      step(L[0], P, hy, g[0] - 0.02 * still - 0.17 * aim + 0.02 * up - 0.12 * sl, g[1], g[2], 0.05 * still + 0.02 - hips.rotation.z); step(L[1], P, hy, g[3] + 0.03 * still + 0.17 * aim - 0.1 * up + 0.3 * sl, g[4], g[5], 0.06 * still + 0.03 - hips.rotation.z);
      const yaw0 = -(hips.rotation.y + spine.rotation.y), tilt = spine.rotation.x + hips.rotation.x;
      for (const A of arms) {
        const s = A.s; let hd = null;
        if (s < 0) {
          // the gun: down before him, both ready and idle; up at the end of a straight arm
          tg.set(-0.235, T * 0.18 + 0.012 * s1 * m, 0.3 + 0.05 * -s1 * m); d2.set(0.03, 1.12 - T - P.spY - hy + T, 0.62); to.set(-0.06 * cos(yaw0) + 0.6 * sin(yaw0), T * 0.86 - tilt * 0.55, 0.6 * cos(yaw0)); tg.lerp(to, aim); tg.z -= 0.09 * kick; tg.y += 0.075 * kick + buzz; pole.set(-0.7, -0.8 + 0.2 * aim, -0.3); if (sl > 0) { to.set(-0.3, T * 0.35, -0.02); tg.lerp(to, sl); }
        } else {
          tg.set(0.245 + 0.015 * m, T - 0.55 + 0.012 * br, 0.05 + 0.13 * s1 * m); dir.set(0.12, -0.42, -0.9); to.set(0.24, T * 0.42, 0.18); tg.lerp(to, aim * 0.7);
          // the baton: back over the left shoulder, then flat across to the right
          to.set(0.33, T + 0.2, -0.06); tg.lerp(to, up); if (sl > 0) { const q = lerp(0.95, -0.85, sw); to.set(0.5 * sin(q) + 0.06, T * 0.62 - 0.1 * sw, 0.52 * cos(q) + 0.05); tg.lerp(to, off * Math.min(1, sw * 5)); d2.set(sin(q * 1.15), -0.14, cos(q * 1.15)); } pole.set(0.8, -0.5 + 0.9 * up, -0.5);
          to.set(0.2, 0.72, -0.62); dir.lerp(to, up); if (sl > 0) dir.lerp(d2, off * Math.min(1, sw * 5)); dir.normalize(); hd = dir;
        }
        if (fl > 0) { tg.x += s * 0.12 * fl; tg.y += 0.08 * fl; tg.z -= 0.06 * fl; }
        reach(A, P, tg.x, tg.y, tg.z, pole, hd, s * 0.1); if (s < 0) { A.hand.rotation.x = -0.32 * (1 - aim) + 0.12 * kick; }
      }
    }
    // laid out on his back: u how far over
    const felled = (u, c) => {
      root.rotation.set(-1.52 * u, 0, 0.06 * u); root.position.set(0, 0.135 * u * (b.s || 1), 0); hips.rotation.set(-0.04 * u, 0.05 * u, 0); spine.rotation.set(0.06 * (1 - u), 0.06 * u, 0.05 * u); head.rotation.set(-0.12 * u, 0.55 * u, 0.1 * u);
      for (const l of L) { l.hip.rotation.set(-0.06 * u - (l.s < 0 ? 0.32 * u : 0), 0, l.s * 0.13 * u + 0.02); l.kn.rotation.set(0.08 + (l.s < 0 ? 0.62 * u : 0), 0, 0); l.an.rotation.set(0.35 * u, l.s * 0.45 * u, 0); }
      for (const A of arms) { const s = A.s; tg.set(s * lerp(0.26, s < 0 ? 0.5 : 0.42, u), lerp(-0.08, s < 0 ? T * 0.95 : -0.02, u), lerp(0.08, -0.03, u)); reach(A, P, tg.x, tg.y, tg.z, pole.set(s * 0.6, s < 0 ? -1 : 0.4, -0.05), null, s * (0.2 - 1.2 * u)); A.hand.rotation.x = -0.2; }
      // the cap goes over the floor on its edge and lies down
      cap.position.set(0.05 * c, 0.222 + 0.3 * c, -0.012 - 0.02 * c); cap.rotation.set(-0.07 + 1.2 * c, 1.5 * c, 0.5 * c);
    };
    function die(T1) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]);
      const u = Math.pow(c01((T1 - 0.16) / 0.55), 2.0), bn = T1 > 0.71 ? 0.05 * Math.exp(-(T1 - 0.71) * 11) * Math.abs(sin((T1 - 0.71) * 17)) : 0, st = c01(T1 / 0.12) * (1 - seg(T1, 0.8, 1.7)), q = sin(T1 * 95) * 0.045 * st;
      hips.position.y = hy0; felled(u - bn, seg(T1, 0.5, 1.15)); spine.rotation.x += -0.12 * st * (1 - u) + q; head.rotation.x -= 0.22 * st * (1 - u); head.rotation.y += q * 1.6; for (const A of arms) A.sh.rotation.x += q * 1.4; for (const l of L) l.hip.rotation.x += q * (l.s < 0 ? 0.7 : -0.7);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.33, r: 0.4, fa: { vy: 0, blood: 0x4a1a12 }, nf: b, core: { r: 0.18, o: V(0, hy0 + 0.22, 0) }, joints: all, gun,
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.18, 0) }, { n: spine, r: 0.195, part: 'body', o: V(0, T * 0.52, 0.01) }, { n: hips, r: 0.175, part: 'body', o: V(0, -0.06, 0) }],
      orn: { head, back: spine, backZ: [-0.155, -0.155], backY: T * 0.6 }, mats: [wool, vest, kit, glove, wet], sewn: sewn.map((q) => q.mesh), own: sewn.map((q) => q.geo),
      animate(a) {
        const dt = clock(ck, a.t || 0); last = a; const w = winding(b, a, dt); pose(a, w > 0 ? { k: 'taser', w, s: -1 } : null);
        // he lay there on his back; up he comes in one piece, heels first
        if (b.rise < 1) { const u = 1 - seg(b.rise, 0.22, 0.97); if (u > 0) { felled(u, 0); cap.position.copy(at0[4]); cap.rotation.set(-0.07, 0.03, 0.02); } }
      },
      strike(k, q) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.6); },
    };
    return model;
  };

  // ---------------------------------------------------------------- who looks at it
  // SEE.on(e): whether anyone sees it now: it stands within somebody's view, and its head, its middle or its feet are in the open to their eyes.
  // self, others: the shared game puts its own there (js/coop/sync.js): whether this page's own player is there to see, and where the others look:
  // [{ id, p (the eye), yaw, pitch, ads }]
  const SEE = { self: () => !G.player.dead, others: () => [], on: null };
  const _e = V(), _r = V(), PTS = [1.62, 1.0, 0.14], WAIT = 0.22, FAR = 90;
  // the others' screens are not known here: a wide one is taken for each, drawn in as they aim down their sights
  const inOther = (o, p, r) => { const x = p.x - o.p.x, y = p.y - o.p.y, z = p.z - o.p.z, sy = sin(o.yaw), cy = cos(o.yaw), sp = sin(o.pitch || 0), cp = cos(o.pitch || 0), f = -(x * sy + z * cy), rt = x * cy - z * sy, dp = f * cp + y * sp, up = y * cp - f * sp, k = o.ads > 0.6 ? 0.7 : 1; return dp > 0 && Math.abs(rt) < dp * 1.3 * k + r && Math.abs(up) < dp * 0.74 * k + r; };
  const inSelf = (C, p, r) => { _r.copy(p).applyMatrix4(C.matrixWorldInverse); const dp = -_r.z, h = Math.tan(C.fov * PI / 360); return dp > 0 && Math.abs(_r.x) < dp * h * C.aspect + r && Math.abs(_r.y) < dp * h + r; };
  SEE.on = (e) => {
    const b = e.model.nf, w = G.world, s = e.model.scale || 1, S0 = b.see || (b.see = new Map()), now = performance.now(); if (!w) return false; let any = false;
    const look = (id, eye, inside) => {
      if (any || Math.hypot(eye.x - e.pos.x, eye.z - e.pos.z) > FAR) return; let q = S0.get(id); if (!q) S0.set(id, (q = { t: -1e9, v: false, was: false }));
      const in0 = PTS.some((h) => inside(_e.set(e.pos.x, e.pos.y + h * s, e.pos.z), 0.3 * s)); if (!in0) { q.was = false; return; }
      if (!q.was || now - q.t > 80) { q.t = now; q.v = PTS.some((h) => inside(_e.set(e.pos.x, e.pos.y + h * s, e.pos.z), 0.3 * s) && w.los(eye, _e)); }
      q.was = true; if (q.v) any = true;
    };
    if (SEE.self() && G.camera) look('me', G.camera.position, (p, r) => inSelf(G.camera, p, r));
    if (!any) for (const o of SEE.others()) look(o.id, o.p, (p, r) => inOther(o, p, r));
    return any;
  };
  // looked at, it stops at once; let go, it stands a moment longer (so that a glance away and back is no way for it to come on)
  const tend = (e, dt) => { const b = e.model.nf; if (SEE.on(e)) { b.halt = true; b.calm = WAIT; } else if (b.halt && (b.calm -= dt) <= 0) b.halt = false; return b.halt; };
  const figure = (e) => e.def.nf === 'mannequin' && e.model && e.model.nf;
  const EP = E.Enemy.prototype, up0 = EP.update, ph0 = EP.physics, try0 = EP.tryAttack, move0 = EP.decideMove, an0 = EP.animate, ud0 = EP.updateDeath, st0 = EP.struck;
  EP.update = function (dt) {
    const b = figure(this); if (!b || this._rep) return up0.call(this, dt);
    if (this.dying || !this.alive || this.state !== 'chase') { b.halt = false; return up0.call(this, dt); }
    if (!tend(this, dt * G.game.enemyTimeScale)) return up0.call(this, dt);
    // (the blow it was at is given up, its marks with it: foemoves.js; not taken up again the instant you look away)
    if (this.attackState) { this.attackState = null; this.atk = this.wind = 0; if (this.tele) { G.fx.endTelegraph(this.tele); this.tele = null; } }
    this.atkCd = Math.max(this.atkCd, 0.75); const y = this.yaw, r = up0.call(this, dt); if (this.alive) this.yaw = y; return r;
  };
  // (stands: what throws it, what carries it, still does)
  EP.physics = function (dt, mx, mz, speed) { const b = figure(this); return b && b.halt ? ph0.call(this, dt, 0, 0, 0) : ph0.call(this, dt, mx, mz, speed); };
  EP.tryAttack = function (tgt, toT, d) { const b = figure(this); if (b && b.halt) return; return try0.call(this, tgt, toT, d); };
  // the guard: in sight and near enough to shoot, he goes sideways at a walk, his gun on you
  EP.decideMove = function (tgt, toT, d, dt) {
    const o = move0.call(this, tgt, toT, d, dt); if (this.def.nf !== 'guard' || o.x || o.z || !this.hasLOS || d < 2.6 || Math.abs(toT.y) > 2) return o;
    this.strafeT -= dt; if (this.strafeT <= 0) { this.strafeT = U.rand(1.4, 3.2); this.strafeDir = Math.random() < 0.3 ? 0 : Math.random() < 0.5 ? -1 : 1; }
    const l = d || 1, x = -toT.z / l * this.strafeDir, z = toT.x / l * this.strafeDir; if (!this.strafeDir || (MV.H.walk && !MV.H.walk(this.pos.x + x * 0.9, this.pos.z + z * 0.9, this.pos.y))) return o; return { x, z, speed: this.speed * 0.42 };
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  // knock: hollow plastic struck, f its pitch; creak: two pieces of it turned in each other
  const knock = (k, t, f, g) => { k.tn({ t, type: 'triangle', f0: f, f1: f * 0.8, g: g * 0.7, a: 0.0008, d: 0.05 }); k.tn({ t, type: 'sine', f0: f * 2.63, f1: f * 2.4, g: g * 0.25, a: 0.0006, d: 0.026 }); k.nz({ t, buf: 'pink', f: [['bandpass', f * 4.2, 2.4]], g: g * 0.6, a: 0.0005, d: 0.018 }); };
  const creak = (k, t, d, g, up) => { const n = Math.round(d * 46); for (let i = 0; i < n; i++) { const u = i / n; k.nz({ t: t + d * u + k.vr(0.004, 0.6), f: [['bandpass', k.vr(1250 + 900 * (up ? u : 1 - u), 0.06), 16]], g: g * (0.5 + 0.5 * sin(PI * u)), a: 0.0006, d: 0.011 }); } };
  const crackle = (k, t, d, n, g) => { for (let i = 0; i < n; i++) k.nz({ t: t + Math.random() * d, f: [['highpass', k.vr(2600, 0.3)]], g: g * (0.4 + 0.6 * Math.random()), a: 0.0005, d: 0.006 + 0.01 * Math.random() }); };
  const SND = {
    tock(pos, v) { mk(pos, 0.13, 0.62 * v, (k) => { knock(k, k.t, k.vr(330, 0.1), 0.9); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 420]], g: 0.7, a: 0.001, d: 0.04 }); if (Math.random() < 0.4) creak(k, k.t + 0.03, 0.06, 0.25, 1); }); },
    halt(pos) { mk(pos, 0.12, 0.4, (k) => { knock(k, k.t, k.vr(470, 0.12), 0.8); knock(k, k.t + 0.035, k.vr(620, 0.12), 0.3); }); },
    voice(pos, v) { mk(pos, 0.5, 0.42 * v, (k) => { creak(k, k.t, 0.34, 0.8, Math.random() < 0.5); knock(k, k.t + 0.36, k.vr(520, 0.15), 0.6); }); },
    clatter(pos) { mk(pos, 1.1, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 480]], g: 1, a: 0.001, d: 0.1 }); let t = 0; for (let i = 0; i < 11; i++) { knock(k, k.t + t, k.vr(i % 3 ? 420 : 250, 0.35), 0.95 * Math.pow(0.86, i)); t += (0.03 + 0.085 * Math.random()) * (i < 7 ? 1 : 0.6); } }); },
    gather(pos) { mk(pos, 0.9, 0.7, (k) => { for (let i = 0; i < 7; i++) knock(k, k.t + 0.05 + 0.33 * Math.pow(i / 7, 0.7), k.vr(430, 0.3), 0.5); creak(k, k.t + 0.38, 0.4, 0.7, true); }); },
    shoe(pos, v) { mk(pos, 0.16, 0.36 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 520]], g: 1, a: 0.0015, d: 0.055 }); k.nz({ t: k.t + 0.002, buf: 'pink', f: [['bandpass', k.vr(1900, 0.2), 1.6]], g: 0.4, a: 0.001, d: 0.02 }); k.nz({ t: k.t + 0.07, buf: 'pink', f: [['bandpass', k.vr(1200, 0.2), 1.2]], g: 0.16, a: 0.004, d: 0.03 }); }); },
    radio(pos) { mk(pos, 0.8, 0.26, (k) => { const d = 0.35 + 0.3 * Math.random(); k.nz({ t: k.t, f: [['bandpass', 1900, 0.9], ['highpass', 700]], g: 0.5, a: 0.004, d }); let t = 0.06; while (t < d - 0.05) { k.tn({ t: k.t + t, type: 'sawtooth', lp: 1700, f0: k.vr(150, 0.25), f1: k.vr(135, 0.25), g: 0.35, a: 0.01, d: 0.05 }); t += 0.06 + 0.07 * Math.random(); } k.tn({ t: k.t + d, type: 'square', lp: 3000, f0: 1320, f1: 1320, g: 0.09, a: 0.002, d: 0.05 }); }); },
    thud(pos) { mk(pos, 0.5, 0.85, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 320]], g: 1, a: 0.002, d: 0.18 }); k.tn({ t: k.t, type: 'sine', f0: 96, f1: 44, g: 0.6, a: 0.002, d: 0.14 }); for (let i = 0; i < 3; i++) k.nz({ t: k.t + 0.03 + 0.06 * i, f: [['bandpass', k.vr(3300, 0.3), 7]], g: 0.3, a: 0.0006, d: 0.03 }); }); },
    spit(pos) { mk(pos, 0.12, 0.35, (k) => crackle(k, k.t, 0.09, 6, 0.7)); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, mdie0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'mannequin') return SND.voice(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'mannequin') return; return mdie0.apply(this, arguments); };   // (heard as it comes down, below)
  }

  // ---------------------------------------------------------------- each frame, on every screen
  const _w = V(), camD = (p) => p.distanceTo(G.camera.position), ARC = 0xcfdcf4, CHIP = 0xc9bca4;
  let chipM = null; const CHIPS = () => chipM || (chipM = new THREE.MeshStandardMaterial({ color: 0xc8b898, roughness: 0.55 }));
  const AMB = {
    mannequin(e, b, d) {
      const st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && b.v > 0.7 && !b.halt && d < 26) SND.tock(e.pos, st & 1 ? 1 : 0.8); b.st0 = st; }
    },
    guard(e, b, d, dt) {
      const st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && b.v > 0.6 && d < 22) SND.shoe(e.pos, st & 1 ? 1 : 0.8); b.st0 = st; }
      if (d < 20 && Math.random() < dt * 0.09) SND.radio(e.centerPos());
    },
  };
  const DFX = {
    mannequin(e, T0, T) { if (T0 < 0.52 && T >= 0.52 && camD(e.pos) < 45) { SND.clatter(e.pos.clone()); const s = e.model.scale || 1; for (const l of [0.5, 1.5]) { _w.set(e.pos.x - sin(e.yaw) * l * s, e.pos.y + 0.1, e.pos.z - cos(e.yaw) * l * s); G.fx.debris(_w, CHIPS(), 4, 0.034, 2.4); G.fx.dust(_w, V(0, 0.3, 0), 0xa09684, 4); } } },
    guard(e, T0, T, dt) {
      const d = camD(e.pos); if (d > 45) return;
      // (his own gun goes off in his hand)
      if (T < 0.8 && Math.random() < dt * 26) { e.model.gun.localToWorld(_w.set(GUN[0], GUN[1], GUN[2])); G.fx.arcsOn(_w, 0.16, 0.2, 1, ARC); if (Math.random() < 0.5) { G.fx.sparks(_w, null, 3, 0xe4eeff, 2.6); SND.spit(_w.clone()); } }
      if (T0 < 0.71 && T >= 0.71) { const s = e.model.scale || 1; _w.set(e.pos.x - sin(e.yaw) * 1.2 * s, e.pos.y + 0.06, e.pos.z - cos(e.yaw) * 1.2 * s); SND.thud(_w.clone()); G.fx.dust(_w, V(0, 0.25, 0), 0x8f887c, 6); }
    },
  };
  EP.animate = function (dt) {
    const m = this.model, b = m && m.nf; if (!b) return an0.call(this, dt);
    const k0 = this.state === 'spawn' && !(b.rT > 0) ? 0 : b.rise, fig = figure(this), alive = this.alive && !this.dying; feed(this, b, dt); const d = camD(this.pos);
    if (this.state === 'spawn' && k0 <= 0.02 && b.rise > 0.02 && d < 40) { if (fig) SND.gather(this.pos.clone()); else SND.shoe(this.pos.clone(), 1.2); }
    if (fig) {
      if (this._rep) { if (alive && this.state !== 'spawn' && dt > 0) tend(this, dt); else b.halt = false; }
      if (!b.halt && dt > 0) { let n = 1e9; const near = (p) => { n = Math.min(n, Math.hypot(p.x - this.pos.x, p.z - this.pos.z)); }; if (SEE.self()) near(MV.at()); for (const o of SEE.others()) near(o.p); b.near = U.damp(b.near, seg(n, 7, 3.2), 9, dt); }
      if (b.halt && alive && this.state !== 'spawn' && b.posed) {
        // it stands as it stood; struck, the whole of it rocks on its feet
        if (!b.snap) { b.snap = hold(m.joints); if (b.v > 1 && d < 24) SND.halt(this.pos.clone()); }
        const r = an0.call(this, dt); back(m.joints, b.snap); if (dt > 0) { const f = this.flinch || 0; if (f > (b.fl0 || 0) + 0.05) b.rockV += 2.1; b.fl0 = f; b.rockV += (-190 * b.rock - 5 * b.rockV) * Math.min(dt, 0.033); b.rock += b.rockV * Math.min(dt, 0.033); }
        const J = m.J.root; J.rotation.x -= b.rock * 0.8; J.rotation.z += b.rock * 0.5 * (b.seed % 2 < 1 ? 1 : -1); return r;
      }
      b.snap = null;
    }
    const r = an0.call(this, dt); b.posed = true; if (dt > 0 && alive && this.state !== 'spawn' && d < 40) AMB[this.def.nf](this, b, d, dt); return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.nf && DFX[this.def.nf]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };

  // ---------------------------------------------------------------- their blows
  const Hm = MV.H, WARN = 0xff6040, R = U.rand, UP = V(0, 1, 0);
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => Hm.flat(toT.x, toT.z);
  const along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  // (a mark lies at the height of the highest floor under it, no more than a step up: the marks are flat)
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = Hm.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return Hm.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  const stance = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q); };

  // chop: the right arm up as far as it goes, and down with the whole of it. The one it is behind hears it, and sees the mark come out past his own feet
  const CH = { r: 2.05, half: 0.62, wind: 0.78 };
  MV.S.mallRaise = (pos) => mk(pos, 0.8, 0.95, (k) => { creak(k, k.t, 0.5, 0.95, true); knock(k, k.t + 0.52, k.vr(560, 0.1), 0.7); });
  MV.S.mallChop = (pos) => mk(pos, 0.4, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 600, 1.1, 2200, 0.1]], g: 0.9, a: 0.03, d: 0.1 }); knock(k, k.t + 0.1, k.vr(240, 0.1), 1); knock(k, k.t + 0.125, k.vr(390, 0.1), 0.6); });
  const chop = {
    id: 'chop', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < CH.r - 0.1 && lvl(toT, 1.5) ? CH.wind : null),
    begin(e, A, t, toT) { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); Hm.fan(A, A.p, A.yaw, CH.r + 0.45, CH.half, A.wind, WARN); MV.sound('mallRaise', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('mallChop', e.centerPos()); }
      if (A.s > 0.05 && A.s < 0.17) MV.each(tgt, (t) => { if (Hm.inFan(t, A.p, A.yaw, CH.r, CH.half, 1.7) && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 1.0, { src: 'melee', knock: 3, shake: 0.4 }); });
      if (A.s > 0.95) MV.end(e); return MV.STAND;
    },
    pose: stance('chop'),
  };
  // hug: both arms thrown wide, and it comes at you along the floor without a step, and shuts them
  const HG = { T: 0.3, max: 4.2, hw: 0.55, wind: 0.85, arm: 0.85 };
  MV.S.mallOpen = (pos) => mk(pos, 0.9, 0.95, (k) => { creak(k, k.t, 0.3, 0.8, true); creak(k, k.t + 0.34, 0.36, 1, true); knock(k, k.t + 0.31, k.vr(480, 0.1), 0.7); });
  MV.S.mallHug = (pos) => mk(pos, 0.6, 0.95, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 1.6, 1900, 0.28]], g: 0.8, a: 0.06, d: 0.24 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 300]], g: 0.7, a: 0.02, d: 0.26 }); knock(k, k.t + 0.27, k.vr(260, 0.1), 1); knock(k, k.t + 0.3, k.vr(410, 0.1), 0.8); });
  const hug = {
    id: 'hug', k: 'n', melee: true, lockYaw: true,
    can(e, t, toT, d) { if (d < 2.3 || d > 5 || !lvl(toT, 1.1) || (e._hugT || 0) > G.game.time) return null; return Hm.run(Hm.onFloor(e.pos), dirTo(toT), d) > d - 0.75 ? HG.wind : null; },
    begin(e, A, t, toT, d) {
      e._hugT = G.game.time + R(4, 7); A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); const L = Hm.run(A.p, A.f, HG.max + 0.5); A.D = U.clamp(d - 0.35, 0.8, Math.max(0.8, Math.min(HG.max, L - 0.3)));
      lane(A, A.p, A.f, A.D + HG.arm, HG.hw * 2, A.wind + 0.1); MV.sound('mallOpen', e.centerPos());
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('mallHug', e.centerPos()); }
      if (A.s < HG.T + 0.08) { const s0 = along(e.pos, A.p, A.f); MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - e.pos.y; if (u > s0 - 0.3 && u < Math.min(A.D + HG.arm, s0 + HG.arm) + 0.1 && off(t.pos, A.p, A.f) < HG.hw + 0.25 && y > -1.2 && y < 1.6 && E.reaches(e, t) && MV.once(A, t)) { Hm.hit(e, t, 1.15, { src: 'melee', slow: 2, shake: 0.45 }); if (t.isPlayer || t.ally || t.decoy) A.D = Math.min(A.D, s0 + 0.2); } }); }
      if (A.s > 1.0) MV.end(e);
      if (A.s < HG.T) { const left = A.D - along(e.pos, A.p, A.f); if (left > 0.02) return { x: A.f.x, z: A.f.z, speed: Math.min(left / Math.max(dt, 1e-3), A.D / HG.T * 1.1) }; }
      return MV.STAND;
    },
    pose: stance('hug'),
  };
  MV.set('ff_mannequin', [chop, hug]);

  // taser: his arm comes up straight, a red line lies along where the darts will go and stays there; then the two of them on their wires. They fly
  // straight and stop at whoever they meet first, or at the wall
  const TZ = { v: 27, L: 12.5, hw: 0.3, h: 1.37, out: 0.78, wind: 0.85 };
  const WL = [], BM = []; let wireM = null, dartM = null, beamM = null, dotM = null, beamG = null, dotG = null, dartG = null; const NP = 15;
  const mats = () => { if (wireM) return; wireM = new THREE.LineBasicMaterial({ color: 0xc8ccd2, transparent: true, opacity: 0.9, depthWrite: false }); dartM = new THREE.MeshStandardMaterial({ color: 0xb8b4a8, roughness: 0.4, metalness: 0.6 }); beamM = new THREE.MeshBasicMaterial({ color: 0xff2a1c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }); dotM = new THREE.MeshBasicMaterial({ color: 0xff3a28, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }); beamG = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(PI / 2).translate(0, 0, 0.5); dotG = new THREE.SphereGeometry(1, 10, 8); dartG = new THREE.ConeGeometry(0.012, 0.055, 6).rotateX(PI / 2); };
  const wireSet = () => { mats(); const g = new THREE.Group(), o = { g, l: [], on: false, n: 0 }; for (let i = 0; i < 2; i++) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3).setUsage(THREE.DynamicDrawUsage)); const line = new THREE.Line(q, wireM); line.frustumCulled = false; const dart = new THREE.Mesh(dartG, dartM); g.add(line, dart); o.l.push({ line, dart }); } return o; };
  const beamSet = () => { mats(); const g = new THREE.Group(), beam = new THREE.Mesh(beamG, beamM), dot = new THREE.Mesh(dotG, dotM); g.add(beam, dot); return { g, beam, dot, on: false, n: 0 }; };
  const take = (list, make) => { let o = list.find((x) => !x.on); if (!o) { if (list.length < 8) list.push((o = make())); else { o = list.reduce((a, x) => (x.n < a.n ? x : a)); } } if (o.g.parent !== G.scene) G.scene.add(o.g); o.on = true; o.n = performance.now(); o.g.visible = true; return o; };
  MV.WARM.push(() => { const g = new THREE.Group(), a = wireSet(), b = beamSet(); g.add(a.g, b.g, new THREE.Mesh(dotG, CHIPS())); return g; });
  // where the darts are, s of the way out: w which of the two, u along the wire 0..1; slack: how far it has come down
  const lay = (o, s, slack, fl) => { const r = V(o.f.z, 0, -o.f.x).normalize(); for (let w = 0; w < 2; w++) { const A = o.l[w].line.geometry.attributes.position, sp = (w ? 1 : -1) * (0.02 + 0.011 * s); for (let i = 0; i < NP; i++) { const u = i / (NP - 1), sag = sin(PI * u) * (0.02 * s + slack * 0.5) + slack * u * 0.9, wob = fl ? sin(u * 21 + fl * 60 + w * 2) * 0.012 * sin(PI * u) : 0; const x = o.p.x + o.f.x * s * u + r.x * (sp * u + wob), z = o.p.z + o.f.z * s * u + r.z * (sp * u + wob); A.setXYZ(i, x, Math.max(o.fy + 0.02, o.p.y + o.f.y * s * u - sag + (w ? -0.012 : 0.012)), z); } A.needsUpdate = true; const d = o.l[w].dart; d.position.set(A.getX(NP - 1), A.getY(NP - 1), A.getZ(NP - 1)); d.lookAt(_w.copy(d.position).add(o.f)); } };
  MV.V.guardDarts = (p, f, L) => {
    const o = take(WL, wireSet), n = o.n; Object.assign(o, { p: p.clone(), f: f.clone().normalize(), L, t: 0, zap: 0 }); const h = Hm.floor(p.x + f.x * L * 0.5, p.y, p.z + f.z * L * 0.5); o.fy = h == null ? p.y - 1.4 : h; lay(o, 0.05, 0, 0);
    G.fx.sparks(p, o.f, 6, 0xffe0a0, 4); G.fx.smoke(p, 2, 0.08, 0xb8b8b8, 0.3, 0.5); G.fx.flash(p, 0xcfe0ff, 5, 0.07, 5);
    MV.goOn(1.5, (dt) => { if (o.n !== n || !o.on) return; o.t += dt; const s = Math.min(o.L, 0.05 + TZ.v * o.t), T1 = o.zap ? 0.75 : o.L / TZ.v + 0.28; lay(o, s, Math.max(0, o.t - T1) * 1.9, o.zap && o.t < T1 ? o.t : 0); if (o.zap && o.t < T1 && Math.random() < dt * 40) { const A = o.l[0].line.geometry.attributes.position, i = (Math.random() * (NP - 3)) | 0; G.fx.arcBolt(V(A.getX(i), A.getY(i), A.getZ(i)), V(A.getX(i + 2), A.getY(i + 2), A.getZ(i + 2)), { col: ARC, w: 0.05, life: 0.07, rough: 0.2, branches: 0, minSeg: 0.08, restrike: 0 }); } if (o.t > 1.4) { o.on = false; o.g.visible = false; } });
  };
  MV.V.guardZap = (p, s) => { for (const o of WL) if (o.on && o.p.distanceToSquared(p) < 0.05) { o.L = s; o.zap = 1; const q = o.p.clone().addScaledVector(o.f, s); G.fx.sparks(q, null, 9, 0xe4eeff, 3.6); G.fx.arcsOn(q, 0.22, 0.4, 2, ARC); G.fx.flash(q, 0xcfe0ff, 7, 0.1, 5); } };
  MV.V.guardAim = (p, f, L, T) => {
    const o = take(BM, beamSet), n = o.n, d = f.clone().normalize(); o.p = p.clone(); o.g.position.copy(p); o.g.lookAt(p.clone().add(d)); o.beam.scale.set(0.0045, 0.0045, L); o.dot.position.set(0, 0, L - 0.03); o.dot.scale.setScalar(0.026); let t = 0; o.g.visible = false;
    MV.goOn(T + 0.4, (dt) => { if (o.n !== n || !o.on) return; t += dt; const u = t / T; o.g.visible = u > 0.3 && u < 1 && (u < 0.75 || Math.floor(t * 26) % 2 === 0); if (u >= 1) { o.on = false; o.g.visible = false; } });
  };
  MV.V.guardOff = (p) => { for (const o of BM) if (o.on && o.p.distanceToSquared(p) < 0.05) { o.on = false; o.g.visible = false; } };
  const cl0 = E.clear; E.clear = function () { const r = cl0.apply(this, arguments); for (const o of WL.concat(BM)) { o.on = false; o.g.visible = false; } return r; };
  MV.S.guardAim = (pos) => mk(pos, 0.9, 0.75, (k) => { k.nz({ t: k.t, f: [['bandpass', 2600, 4]], g: 0.7, a: 0.001, d: 0.02 }); knock(k, k.t + 0.012, 900, 0.3); k.tn({ t: k.t + 0.08, type: 'sine', f0: 900, f1: 3400, fd: 0.7, g: 0.16, a: 0.3, d: 0.3 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.12 + 0.7 * Math.pow(i / 9, 0.7), f: [['highpass', 3000]], g: 0.2 + 0.05 * i, a: 0.0005, d: 0.006 }); });
  MV.S.guardShot = (pos) => mk(pos, 0.7, 1, (k) => { k.nz({ t: k.t, f: [['highpass', 1100]], g: 1, a: 0.0005, d: 0.03 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 700]], g: 1, a: 0.0008, d: 0.05 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 3000, 2, 5200, 0.2]], g: 0.35, a: 0.01, d: 0.2 }); for (let i = 0; i < 13; i++) k.nz({ t: k.t + 0.05 + i * 0.043, f: [['bandpass', k.vr(3400, 0.1), 2]], g: 0.55 * (1 - i / 16), a: 0.0005, d: 0.009 }); });
  // (the current is the gun's, not his: his baton gives none)
  const shockDef = (d) => d._mallZ || (Object.defineProperty(d, '_mallZ', { value: Object.assign(Object.create(d), { elem: 'shock' }), configurable: true }), d._mallZ);
  const zap = (e, t, k, o) => { const d = e.def; e.def = shockDef(d); try { return Hm.hit(e, t, k, o); } finally { e.def = d; } };
  const taser = {
    id: 'taser', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 2.05 || d > TZ.L - 0.8 || Math.abs(toT.y) > d * 0.6) return null; const a = V(e.pos.x, e.pos.y + TZ.h * (e.model.scale || 1), e.pos.z); return G.world.los(a, t.eye) ? TZ.wind : null; },
    begin(e, A, t, toT) {
      const s = e.model.scale || 1; A.p = V(e.pos.x, e.pos.y + TZ.h * s, e.pos.z); const h = t.pos.y + Math.min(1.25, Math.max(0.7, t.eye.y - t.pos.y)); A.f = V(t.pos.x - A.p.x, h - A.p.y, t.pos.z - A.p.z).normalize(); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = Hm.reach(A.p, A.f, TZ.L, 0.001); A.q = A.p.clone().addScaledVector(A.f, Math.min(TZ.out * s, A.L * 0.8));
      const f = Hm.flat(A.f.x, A.f.z); if (Math.abs(A.f.y) < 0.2) lane(A, Hm.onFloor(e.pos), f, Math.max(0.6, A.L * Math.hypot(A.f.x, A.f.z)), TZ.hw * 2, A.wind);
      MV.show('guardAim', A.q, A.f, Math.max(0.3, A.L - A.p.distanceTo(A.q)), A.wind); MV.sound('guardAim', e.centerPos());
    },
    stop(A) { if (A.q && !A.gone) MV.mirror(() => MV.show('guardOff', A.q)); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) e.yaw = A.yaw; if (!A.on) return MV.STAND; const s0 = A.p.distanceTo(A.q);
      if (!A.gone) { A.gone = true; A.t1 = A.s; A.L = Hm.reach(A.p, A.f, TZ.L, 0.001); A.s1 = 0; MV.show('guardDarts', A.q, A.f, Math.max(0.2, A.L - s0)); MV.sound('guardShot', A.q); }
      if (!A.over) {
        const s1 = Math.min(A.L, s0 + TZ.v * (A.s - A.t1)), h = Math.hypot(A.f.x, A.f.z) || 1, g = Hm.flat(A.f.x, A.f.z), a0 = Math.max(0, A.s1 - 0.35); A.s1 = s1;
        MV.each(tgt, (t) => { if (A.over) return; const u = along(t.pos, A.p, g) / h, y = A.p.y + A.f.y * u, tall = Hm.under(t) ? 1.15 : 1.8; if (u > a0 && u <= s1 + 0.3 && off(t.pos, A.p, g) < TZ.hw + 0.3 && y > t.pos.y - 0.1 && y < t.pos.y + tall && E.reaches(e, t) && MV.once(A, t)) { A.over = true; zap(e, t, 1.0, { src: 'aoe', dir: g, knock: 1.5, shake: 0.4 }); MV.show('guardZap', A.q, Math.max(0.2, u - s0 - 0.2)); } });
        if (s1 >= A.L - 0.01) A.over = true;
      }
      if (A.s > 1.0) MV.end(e); return MV.STAND;
    },
    pose: stance('taser'),
    // the charge ticking between the muzzle's two points as it comes up
    fx(e, q) { if (q.ph ? q.k > 0.5 : q.w < 0.35) return; if (Math.random() < q.dt * (q.ph ? 30 : 8 + 22 * q.w)) { const g = e.model.gun, a = Hm.at(g, GUN[0], GUN[1], GUN[2] - 0.014), b = Hm.at(g, GUN[0], GUN[1] - 0.006, GUN[2] + 0.014); G.fx.arcBolt(a, b, { col: ARC, w: 0.02, life: 0.05, rough: 0.4, branches: 0, minSeg: 0.01, restrike: 0 }); } },
  };
  // baton: back over his left shoulder, and flat across
  const BT = { r: 2.0, half: 1.0, wind: 0.52 };
  MV.S.guardLift = (pos) => mk(pos, 0.4, 0.55, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 1.4, 1500, 0.2]], g: 0.7, a: 0.1, d: 0.14 }); k.nz({ t: k.t + 0.2, f: [['bandpass', 3000, 6]], g: 0.4, a: 0.0008, d: 0.03 }); });
  MV.S.guardSwing = (pos) => mk(pos, 0.4, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 1.2, 2600, 0.14]], g: 1, a: 0.06, d: 0.14 }); k.nz({ t: k.t + 0.02, f: [['bandpass', 2400, 3, 900, 0.16]], g: 0.3, a: 0.05, d: 0.12 }); });
  const baton = {
    id: 'baton', k: 'n', melee: true, lockYaw: true, w: 9,
    can: (e, t, toT, d) => (d < BT.r + 0.1 && lvl(toT, 1.5) ? BT.wind : null),
    begin(e, A, t, toT) { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); Hm.fan(A, A.p, A.yaw, BT.r, BT.half, A.wind, WARN); MV.sound('guardLift', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.6); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('guardSwing', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.19) MV.each(tgt, (t) => { if (Hm.inFan(t, A.p, A.yaw, BT.r, BT.half, 1.7) && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 1.1, { src: 'melee', knock: 4, shake: 0.35 }); });
      if (A.s > 0.8) MV.end(e, 1.7); return MV.STAND;
    },
    pose: stance('baton'),
  };
  MV.set('ff_guard', [taser, baton]);
  // (for the field: a figure to stand in a shop's window, the very shape of the foe; and for the shared game, who looks where)
  FF.MALL = { SEE, figure: manGeo };
})();
