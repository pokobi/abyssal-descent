'use strict';
// The figures of two classes, seen from outside (js/avatar.js AV.dress, with its tools AV.KC):
//   para      a flying suit of faded grey-green cloth, a sheepskin collar, a harness of brown leather over it, laced boots, goggles pushed up on
//             the forehead; on the back two tanks with a burner under each (AV.jetNozzles, AV.jetGlow)
//   engineer  blue overalls stained with oil, the sleeves rolled over bare forearms, a leather apron split over the thighs, a tool belt, welder's
//             goggles on the forehead; on the back a box full of parts (AV.engPack)
// Their clothes are cut to the man (AV.SHAPE own). What is on the back stays on over armour, its straps laid anew over the plates.
(function () {
  const AV = G.avatar; if (!AV || !AV.KC || !AV.DRESS) return;
  const KC = AV.KC, MEN = AV.Men, nz = AV.B.nz, nz2 = AV.B.nz2, TAU = Math.PI * 2, UPY = new THREE.Vector3(0, 1, 0);
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), COL = (h) => new THREE.Color(h), arr = (c, k) => { k = k === undefined ? 1 : k; return [c.r * k, c.g * k, c.b * k]; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), ksm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bump = (x, w) => Math.exp(-(x / w) * (x / w));
  // a table [[x, y, z ..], ...] read at x along a smooth curve, its column c
  const tab = (T, x, c) => {
    c = c || 1; const n = T.length; if (x <= T[0][0]) return T[0][c]; if (x >= T[n - 1][0]) return T[n - 1][c];
    let i = 1; while (x > T[i][0]) i++; const a = T[i - 1], b = T[i], h = b[0] - a[0], t = (x - a[0]) / h, t2 = t * t, t3 = t2 * t;
    const m = (k) => { const p = T[Math.max(0, k - 1)], q = T[Math.min(n - 1, k + 1)]; return (q[c] - p[c]) / (q[0] - p[0]); };
    return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * m(i - 1) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * m(i);
  };
  AV.PAL.para = { suit: 0x1a5c66, main: 0x1f7480, dark: 0x12363e, accent: 0x45c8d8, leather: 0x4a3222 };
  AV.PAL.engineer = { suit: 0x3c4a56, main: 0x4a5a68, dark: 0x2a323a, accent: 0xd09a4a, leather: 0x5e4028 };
  { const T = AV.SHAPE.priest.C; for (const k of ['para', 'engineer']) AV.SHAPE[k] = { at: [0.171, 0.462], C: T, fall: 0.03, own: true }; }
  // from the high valleys of the Andes, thirty: a lean face, strong cheekbones, a straight strong nose, dark eyes under level brows, a day unshaven,
  // black hair cropped short
  Object.assign(MEN.WHO, {
    para: { gs: [0.985, 1.01, 1.01], sw: 0.0762, fw: 0.061, fz: 0.0005, fs: 0.06, br: 1.1, bz: 0.0024, by: -0.0024, ex: 0.032, ez: -0.0008, op: 0.6, ol: 0.68, tilt: 0.06, hd: 0.15, ckx: 0.0482, cky: 0.0995, ckr: 1.02, fl: 0.76, hol: 1.4, lw: 0.86,
      ny: 0.0004, nl: 0.002, nb: 0.0016, hump: 0.0018, nw: 1, nt: 1, ww: 1, wh: 0.98, my: 0.001, mw: 1.04, lu: 0.7, ll: 0.85, lz: -0.0014, jt: 0.0552, jw: 0.0415, jy: 0.0375, jr: 0.01, cy: 0.0042, cz: 0.0026, cw: 0.92, cr: 0.92, cleft: 0.25, nr: 0.0445, es: 0.95, fold: 0.6, crow: 0.3,
      skin: 0x9c6c4e, red: 0.9, tan: 0.6, ring: 0.45, lip: 0x84503f, lk: 0.6, iris: 0x2c1a10, white: 0xbeb4a6, hair: 0x1c1614, gloss: 0.78, line: 0.192, rec: 0.003, hv: 0.0034, sty: 0.35, bth: 1.15, bar: 0.4, bgp: 0.0092, bk: 0.96, bc: 0x15100d, mo: 0.75, ch: 0.82, ja: 0.7, scar: [[0.028, 0.149, 0.041, 0.128, 0.0011]] },
    // from the coast of the North Sea, fifty: a broad weathered face with laughter round the eyes, a big nose, a short grizzled beard, brown hair
    // going grey and back at the temples
    engineer: { gs: [1.01, 1.02, 1.02], sw: 0.0778, fw: 0.0635, fs: 0.1, br: 1.15, bz: 0.001, by: -0.0006, ex: 0.0322, ez: -0.0014, op: 0.62, ol: 0.66, tilt: -0.05, hd: 0.45, bag: 0.6, ckx: 0.0482, cky: 0.0985, ckr: 1.1, fl: 0.92, hol: 0.7, lw: 0.92,
      ny: -0.0012, nl: 0.0035, nb: -0.0006, hump: 0.001, nw: 1.16, nt: 1.24, ww: 1.16, wh: 1.12, mw: 1.12, lu: 0.7, ll: 0.95, crn: 0.0022, jt: 0.057, jw: 0.0445, jy: 0.036, jr: 0.0112, cy: 0.002, cz: 0.0015, cw: 1.05, cr: 0.98, nr: 0.048, es: 1.05, fold: 1.25, fwr: 0.7, crow: 1.5,
      skin: 0xb0826a, red: 1.5, frk: 0.2, ring: 0.6, lip: 0x8e5548, lk: 0.5, iris: 0x4e6a78, white: 0xbeb6aa, hair: 0x5a4838, gloss: 0.8, line: 0.197, rec: 0.012, hv: 0.0044, sty: 0.5, bth: 1.35, bar: 0.7, bk: 0.85, bc: 0x5c5046, mo: 0.95, ch: 0.98, ja: 0.92, ml: 0.0016, cl: 0.003, jl: 0.0016 },
  });

  // ==== the tools both are dressed with ====
  const DUST = COL(0x8c8470), MUD = COL(0x3c3226), OIL = COL(0x14110e), THR = COL(0x9a8a68), STEEL = COL(0x7c8084), DARK = COL(0x34363a), BRASS = COL(0x86703e), COPPER = COL(0x74503a), LEA = COL(0x5a3a22), LEAD = COL(0x33211a), RUB = COL(0x1e1c1a), _c = new THREE.Color();
  function tools(J, K, cls) {
    const T = { K, J }, { mat } = K;
    T.cloth = KC.grain(mat('k2_cloth', 0xffffff, { roughness: 1 }), 'weave', 0.9); T.hide = KC.grain(mat('k2_hide', 0xfffffc, { roughness: 0.78 }), 'leather', 0.9);
    T.fur = KC.grain(mat('k2_fur', 0xfffffb, { roughness: 1 }), 'wool', 1); T.paint = KC.grain(mat('k2_paint', 0xfffffa, { roughness: 0.6, metalness: 0.35 }), 'steel', 0.5, true);
    T.iron = KC.grain(mat('k2_iron', 0xfffff9, { roughness: 0.55, metalness: 0.8 }), 'steel', 0.7); T.matte = mat('k2_matte', 0xffffff, { roughness: 0.85 }); T.metal = mat('k2_metal', 0xffffff, { roughness: 0.45, metalness: 0.85 });
    T.skin = KC.grain(mat('k2_skin', 0xfffff8, { roughness: 0.72 }), 'skin', 0.7, true); T.glass = mat('k2_glass', 0xfffff7, { roughness: 0.1, metalness: 0.5 });
    T.grp = (parent, mirror) => { const g = new THREE.Group(); if (mirror) g.scale.x = -1; parent.add(g); J.dressed.push(g); return g; };
    T.mk = (g, geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    // (how finely all of it is cut: a figure of these is no heavier than the others')
    const few = (n) => (n > 14 ? Math.max(14, Math.round(n * 0.8)) : n);
    T.sheet = (g, key, f, o, m) => T.mk(g, KC.memo('k2:' + cls + key, () => KC.sheet(f, o.fine ? o : Object.assign({}, o, o.nu ? { nu: few(o.nu) } : {}, o.nv ? { nv: few(o.nv) } : {}))), m || T.cloth);
    T.band = (g, key, path, w, th, n, o, m) => T.mk(g, KC.memo('k2:' + cls + key, () => KC.band(path(), w, th, few(n), o)), m || T.hide);
    T.tint = (key, fn, c) => KC.memo('k2:' + key + c.getHexString(), () => KC.tint(fn(), arr(c)));
    // a small shape of one colour: stood at p, its z along n, turned by roll
    T.face = (g, geo, m, p, n, sx, sy, sz, roll) => { const Z = n.clone().normalize(), X = Math.abs(Z.y) > 0.98 ? V3(1, 0, 0) : V3().crossVectors(UPY, Z).normalize(), Y = V3().crossVectors(Z, X), o = T.mk(g, geo, m); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); if (roll) o.rotateZ(roll); o.position.copy(p); o.scale.set(sx, sy, sz); return o; };
    T.box = (c) => T.tint('bx', softBox, c); T.sharp = (c) => T.tint('bs', () => new THREE.BoxGeometry(1, 1, 1), c); T.cyl = (c) => T.tint('cy', () => new THREE.CylinderGeometry(1, 1, 1, 18, 1), c); T.ball = (c) => T.tint('bl', () => new THREE.SphereGeometry(1, 9, 5), c); T.dome = (c) => T.tint('dm', () => new THREE.SphereGeometry(1, 14, 5, 0, TAU, 0, Math.PI / 2), c); T.ring = (c, t) => T.tint('rg' + t, () => new THREE.TorusGeometry(1, t, 6, 20), c);
    T.at = (g, geo, m, x, y, z, sx, sy, sz, rx, ry, rz) => { const o = T.mk(g, geo, m); o.position.set(x, y, z); o.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz); o.rotation.set(rx || 0, ry || 0, rz || 0); return o; };
    T.tube = (g, key, pts, r, c, m, seg) => T.mk(g, KC.memo('k2:' + cls + key, () => KC.tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), seg || 20, r, 8), arr(c))), m);
    // carved whole from what it is made of: fn a distance, col(p, n) its colour; the picture laid on from the side each point faces, uvk to the metre
    T.carve = (g, key, fn, lo, hi, cell, col, uvk, m) => T.mk(g, KC.memo('k2:' + cls + key, () => {
      const q = G.GFX.S.mesh(fn, lo, hi, cell > 0.006 ? cell * 1.25 : cell), P = q.attributes.position, N = q.attributes.normal, n = P.count, uv = new Float32Array(n * 2), c = new Float32Array(n * 3), p = V3(), v = V3();
      for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); v.fromBufferAttribute(N, i); const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z); uv[i * 2] = (ax >= ay && ax >= az ? p.z : p.x) * uvk; uv[i * 2 + 1] = (ay > ax && ay >= az ? p.z : p.y) * uvk; const k = col(p, v); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
      q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q;
    }), m || T.hide);
    // cloth: its dye uneven, paler where the weather falls on it, dirt in patches; oil: how much of it; dirt: at this place besides
    T.dye = (base, o) => (p, n, dirt, k) => {
      const n1 = nz2(p.x * 1.7 + 2.7, p.y * 1.4 + 0.4 + (o.s || 0), p.z * 1.7 + 1.9), n2 = nz(p.x * 6, p.y * 5 + 1, p.z * 6 + 3);
      _c.copy(base).multiplyScalar(0.97 + 0.07 * n1 + 0.04 * n2).lerp(DUST, Math.max(0, n.y) * (o.fade || 0.16)).lerp(MUD, clamp((dirt || 0) * (0.7 + 0.5 * n1) + 0.16 * ksm(0, 0.9, nz2(p.x * 0.7 + 4, p.y * 0.6 + (o.s || 0), p.z * 0.7 + 2)), 0, 0.85));
      if (o.oil) _c.lerp(OIL, o.oil * clamp(ksm(0.34, 0.62, nz2(p.x * 1.1 + 1, p.y * 0.9 + 3 + (o.s || 0), p.z * 1.1 + 5) + 0.12 * n2) * 0.75 + 0.35 * ksm(0.2, 0.8, n1), 0, 0.85));
      return arr(_c, k);
    };
    // leather: darker at its edges (e: how far from one, 0..1), rubbed pale in places
    T.lea = (base, o) => (p, e, k) => { const q = nz2(p.x * 1.3 + 3, p.y * 1.1, p.z * 1.3 + 1), r = nz(p.x * 5, p.y * 5, p.z * 5); _c.copy(base).multiplyScalar(0.94 + 0.12 * q + 0.05 * r).lerp(LEAD, clamp((1 - ksm(0, 0.16, e)) * 0.6 + 0.25 * ksm(0.1, 0.8, nz2(p.x * 0.7 + 1, p.y * 0.7, p.z * 0.7)), 0, 0.8)); if (o && o.oil) _c.lerp(OIL, 0.55 * o.oil * ksm(0.05, 0.8, nz2(p.x * 0.6 + 6, p.y * 0.5, p.z * 0.6))); return arr(_c, k); };
    T.strapCol = (base) => { const L = T.lea(base); return (u, v, p) => L(p, Math.min(u, 1 - u) * 2); };
    T.stitch = (rep) => (u, v) => arr(THR, (v * rep) % 1 < 0.55 ? 1.1 : 0.45);
    // a smooth line through { p, n }
    T.along = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => q.p), false, 'centripetal'), N = pts.length - 1; return (t) => { const x = clamp(t * N, 0, N - 1e-4), i = x | 0; return { p: c.getPoint(clamp(t, 0, 1)), n: pts[i].n.clone().lerp(pts[i + 1].n, x - i).normalize() }; }; };
    // a strap along such a line: leather of width w, a row of stitches down each side of it
    T.strap = (g, key, pts, w, n, o) => {
      o = o || {}; const th = o.th || 0.0038, base = o.c || LEA; let L = null; const path = () => L || (L = T.along(typeof pts === 'function' ? pts() : pts));
      T.band(g, key, path, w, th, n, { us: [0, 0.07, 0.5, 0.93, 1], crown: 0.0012, lift: o.lift || 0, tile: [0.09, 0.09], col: T.strapCol(base) });
      if (!o.plain) for (const s of [-1, 1]) T.band(g, key + 's' + s, () => { const P = path(); return (t) => { const q = P(t), d = P(Math.min(1, t + 0.01)).p.clone().sub(P(Math.max(0, t - 0.01)).p).normalize(), x = V3().crossVectors(d, q.n).normalize(); return { p: q.p.clone().addScaledVector(x, s * (w / 2 - 0.0045)), n: q.n }; }; }, 0.0016, 0, n * 2, { us: [0, 1], edges: NOEDGE, lift: th + (o.lift || 0) + 0.0008, col: T.stitch(n) }, T.matte);
    };
    // a buckle: a frame and its tongue, at p facing n
    T.buckle = (g, p, n, w, h, roll, c) => { const q = new THREE.Group(), Z = n.clone().normalize(), X = V3().crossVectors(UPY, Z).normalize(), Y = V3().crossVectors(Z, X); q.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); q.rotateZ(roll || 0); q.position.copy(p); g.add(q); const b = T.sharp(c || BRASS), t = 0.0048; for (const s of [-1, 1]) { T.at(q, b, T.metal, 0, s * h / 2, 0, w, t, 0.0055); T.at(q, b, T.metal, s * w / 2, 0, 0, t, h, 0.0055); } T.at(q, b, T.metal, 0, 0, 0.0025, w * 0.95, 0.004, 0.004); return q; };
    return T;
  }
  // a trunk by its rows [v, height, half its width, depth in front, depth behind]: surf(a, v), a the way round from the front
  function trunkOf(R, off, pw) {
    pw = pw || 0.9;
    const surf = (a, v) => { const s = Math.sin(a), c = Math.cos(a), o = off ? off(a, v) : 0, W = tab(R, v, 2) + o, D = tab(R, v, c >= 0 ? 3 : 4) + o; return [W * Math.sign(s) * Math.pow(Math.abs(s), pw), tab(R, v, 1), D * Math.sign(c) * Math.pow(Math.abs(c), pw)]; };
    const vOf = (y) => { let lo = 0, hi = 1; const up = R[R.length - 1][1] > R[0][1]; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (tab(R, m, 1) < y === up) lo = m; else hi = m; } return (lo + hi) / 2; };
    const on = (a, v, o) => { const q = KC.at(surf, a, v); if (R[R.length - 1][1] < R[0][1]) q.n.negate(); q.p.addScaledVector(q.n, o || 0); return q; };
    return { surf, vOf, on, y: (a, y, o) => on(a, vOf(y), o), x: (x, y, o, back) => { const v = vOf(y), t = Math.min(1, Math.abs(x) / tab(R, v, 2)); let a = Math.sign(x) * Math.asin(Math.pow(t, 1 / pw)); if (back) a = Math.PI - a; return on(a, v, o); } };
  }
  const CHEST = [[0, -0.02, 0.148, 0.117, 0.112], [0.12, 0.035, 0.147, 0.117, 0.112], [0.34, 0.17, 0.158, 0.127, 0.124], [0.54, 0.3, 0.167, 0.137, 0.136], [0.68, 0.39, 0.173, 0.133, 0.134], [0.78, 0.447, 0.175, 0.115, 0.12], [0.86, 0.492, 0.156, 0.092, 0.103], [0.93, 0.529, 0.108, 0.075, 0.09], [1, 0.561, 0.062, 0.058, 0.07]];
  const HIPS = [[0, 0.125, 0.15, 0.118, 0.113], [0.24, 0.05, 0.16, 0.121, 0.128], [0.46, -0.03, 0.176, 0.117, 0.142], [0.62, -0.085, 0.176, 0.096, 0.134], [0.78, -0.13, 0.14, 0.066, 0.098], [0.92, -0.157, 0.08, 0.034, 0.052], [1, -0.166, 0.004, 0.004, 0.004]];
  const _leg = new THREE.Vector3();
  // a unit box with its edges bevelled: a normal for each corner of each face, so that the bevel between two of them is lit as a round one
  const softBox = () => {
    const c = 0.5, e = 0.39, P = [], N = [], uv = [], I = [], id = {}, V = [];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = [0, 0, 0], n = [0, 0, 0]; p[ax] = s * c; p[(ax + 1) % 3] = a * e; p[(ax + 2) % 3] = b * e; n[ax] = s; const k = [0, 0, 0]; k[ax] = s; k[(ax + 1) % 3] = a; k[(ax + 2) % 3] = b; id[ax + ':' + k] = V.length; V.push(p); P.push(...p); N.push(...n); uv.push(p[(ax + 1) % 3] + 0.5, p[(ax + 2) % 3] + 0.5); }
    const tri = (i, j, k) => { const A = V[i], B = V[j], C = V[k], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (A[0] + B[0] + C[0]) + n[1] * (A[1] + B[1] + C[1]) + n[2] * (A[2] + B[2] + C[2]) > 0) I.push(i, j, k); else I.push(i, k, j); };
    const at = (ax, k) => id[ax + ':' + k];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const k = (a, b) => { const q = [0, 0, 0]; q[ax] = s; q[(ax + 1) % 3] = a; q[(ax + 2) % 3] = b; return at(ax, q); }; tri(k(-1, -1), k(1, -1), k(1, 1)); tri(k(-1, -1), k(1, 1), k(-1, 1)); }
    for (let ax = 0; ax < 3; ax++) for (const a of [-1, 1]) for (const b of [-1, 1]) { const o = (ax + 1) % 3, r = (ax + 2) % 3, k = (s) => { const q = [0, 0, 0]; q[ax] = s; q[o] = a; q[r] = b; return q; }; tri(at(o, k(-1)), at(r, k(-1)), at(r, k(1))); tri(at(o, k(-1)), at(r, k(1)), at(o, k(1))); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) { const k = [a, b, d]; tri(at(0, k), at(1, k), at(2, k)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(I); return g;
  };
  // the trousers: the seat on the pelvis, each leg's thigh and shin with a round top under the cloth above it
  // (each joint of the leg is a ball of cloth, and what is above it and what is below it both end in that same ball: however far it is bent the
  // two lie in one surface, with no hem to be seen. HB: the hip's, on the pelvis; KB: the knee's)
  const HB = 0.0915, KB = 0.0745;
  function trousers(T, col, o) {
    const J = T.J, H0 = trunkOf(HIPS, (a, v) => (0.0035 * Math.sin(a * 9 + 2 * v) + 0.002 * Math.sin(a * 16 - v * 6)) * ksm(1, 0.6, v) + (Math.cos(a) > 0.4 ? 0.003 * Math.exp(-Math.pow(Math.sin(a) * 9, 4)) * ksm(0.86, 0.7, v) : 0)), gB = T.grp(J.body);
    const hipS = (a, v) => {
      const q = H0.surf(a, v), l = Math.hypot(q[0], q[2]); if (l < 1e-4) return q; const dx = q[0] / l, dy = q[1] + 0.06, b = Math.abs(dx) * 0.1, D = HB * HB - dy * dy - 0.01 + b * b; if (D <= 0) return q;
      const r = b + Math.sqrt(D), h = clamp(0.5 + (r - l) / 0.016, 0, 1), k = (l + (r - l) * h + 0.004 * h * (1 - h)) / l; return [q[0] * k, q[1], q[2] * k];
    }, H = Object.assign({}, H0);
    T.sheet(gB, 'hips', (u, v) => hipS(-(u - 0.5) * TAU, v), { nu: 52, nv: 24, closedU: true, tile: [0.06, 0.06], col: (u, v, p, n) => col(p, n, 0.05, 1) });
    const TH = [[0, 0.0911, 0.004], [0.05, 0.083, 0.0385], [0.11, 0.06, 0.0691], [0.17, 0.03, 0.08645], [0.23, 0, HB], [0.36, -0.1, 0.0925], [0.58, -0.22, 0.085], [0.76, -0.35, 0.0775], [0.86, -0.43, KB], [0.91, -0.468, 0.0641], [0.96, -0.493, 0.0398], [1, -0.5044, 0.004]];
    const thF = (u, v) => { const a = (u - 0.5) * TAU, y = tab(TH, v, 1), s = Math.sin(a), f = ksm(0, -0.08, y) * ksm(-0.42, -0.35, y), k = ksm(-0.02, -0.12, y) * ksm(-0.41, -0.34, y), r = tab(TH, v, 2) + k * ((0.0022 + 0.002 * v) * Math.sin(a * 5 + 5 * v + 0.7) + 0.0018 * Math.sin(a * 3 - y * 60) * ksm(0.6, 0.95, v) + 0.0022 * Math.sin(y * 75 + 2 * Math.cos(a)) * ksm(0.4, -0.6, s) * ksm(0.75, 0.95, v)); return [r * Math.cos(a) + 0.002 * f, y, r * (1 + 0.04 * f) * s + 0.002 * f]; };
    const KN = [[0, 0.0741, 0.004], [0.06, 0.063, 0.0393], [0.14, 0.038, 0.0637], [0.25, 0, KB - 0.0003], [0.42, -0.07, 0.0735], [0.62, -0.15, 0.068], [0.8, -0.205, 0.067], [0.92, -0.236, 0.0705], [1, -0.25, 0.054]];
    const knF = (u, v) => { const a = (u - 0.5) * TAU, y = tab(KN, v, 1), s = Math.sin(a), f = ksm(-0.005, -0.09, y), k = ksm(-0.01, -0.1, y), r = tab(KN, v, 2) + k * ((0.002 + 0.003 * v) * Math.sin(a * 6 + v * 5 + 1) + 0.0032 * Math.sin(y * 85 + 1.6 * Math.sin(a * 2 + 1)) * ksm(0.45, 0.95, v)); return [r * Math.cos(a), y, r * (1 + 0.02 * f) * s - 0.006 * f]; };
    T.thF = thF; T.knF = knF;
    const gT = J.legs.map((l, i) => T.grp(l.hip, i === 0)), gK = J.legs.map((l, i) => T.grp(l.kn, i === 0));
    for (let i = 0; i < 2; i++) {
      T.sheet(gT[i], 'th', thF, { nu: 30, nv: 30, closedU: true, tile: [0.06, 0.06], col: (u, v, p, n) => col(_leg.set(p.x + 0.1, p.y - 0.06, p.z), n, 0.12 * ksm(0, -0.43, p.y) + 0.3 * bump(p.y + 0.43, 0.05) * ksm(0, 0.05, p.z), 1) });
      T.sheet(gK[i], 'kn', knF, { nu: 30, nv: 26, closedU: true, tile: [0.06, 0.06], col: (u, v, p, n) => col(_leg.set(p.x + 0.1, p.y - 0.49, p.z), n, 0.12 + 0.3 * bump(p.y, 0.05) * ksm(0, 0.05, p.z) + 0.35 * ksm(0.5, 1, v), 1 - 0.3 * ksm(0.94, 1, v)) });
      // the seam down the outside
      T.band(gT[i], 'ths', () => (t) => { const q = KC.at(thF, 0.5, 0.27 + 0.55 * t); return { p: q.p, n: q.n }; }, 0.0055, 0.0012, 40, { us: [0, 0.5, 1], col: (u, v, p) => col(p, UPY.clone().set(1, 0, 0), 0.1, 0.8) }, T.cloth);
    }
    return { gB, gT, gK, hips: H };
  }
  // a boot of leather, the leg of it (laced, a tongue behind the laces), a welted rubber sole; cap: a toe of bare steel
  function boots(T, gK, base, o) {
    const S = G.GFX.S, L = T.lea(base, { oil: 0.3 }), foot = (x, z) => { const t = clamp((z + 0.02) / 0.13, 0, 1), w = 0.036 + 0.01 * Math.sin(t * Math.PI * 0.62), c = 0.004 * t; return Math.hypot(x - c, Math.max(0, z - 0.112, -0.028 - z)) - w; };
    const top = o.top || -0.185, fn = (x, y, z) => {
      let d = S.cone(x, y, z, 0, top + 0.03, -0.006, 0, -0.375, -0.014, 0.0575, 0.043);
      d = Math.max(d, y - top);
      d = S.smin(d, S.ell(x, y, z, 0, -0.41, -0.026, 0.038, 0.04, 0.042), 0.02); d = S.smin(d, S.ell(x, y, z, 0.002, -0.392, 0.04, 0.0385, 0.042, 0.075), 0.03); d = S.smin(d, S.ell(x, y, z, 0.004, -0.415, 0.104, 0.0435, 0.031, 0.046), 0.022);
      d += 0.0022 * Math.sin((y + 0.36) * 210 + z * 60) * bump(y + 0.365, 0.03) * ksm(-0.04, 0.03, z + 0.02);
      d = Math.max(d, -0.436 - y);
      const e = Math.max(foot(x, z), Math.abs(y + 0.4435) - 0.0085, -Math.max(Math.abs(z - 0.008) - 0.011, y + 0.4445)); return Math.min(d, e);
    };
    const col = (p, n) => { if (p.y < -0.4352) return arr(RUB, 0.9 + 0.3 * nz(p.x * 20, p.y * 40, p.z * 20)); const cap = o.cap && p.z > 0.096 && p.y < -0.39; const c = cap ? arr(STEEL, 0.5 + 0.2 * nz2(p.x * 9, p.y * 9, p.z * 9)) : L(p, ksm(-0.432, -0.415, p.y) * ksm(top, top - 0.012, p.y)); const m = 0.55 * ksm(-0.38, -0.43, p.y) * (0.6 + 0.5 * nz2(p.x * 7, p.y * 7, p.z * 7)); return [c[0] + (MUD.r - c[0]) * m, c[1] + (MUD.g - c[1]) * m, c[2] + (MUD.b - c[2]) * m]; };
    for (let i = 0; i < 2; i++) {
      T.carve(gK[i], 'boot', fn, [-0.075, -0.458, -0.085], [0.075, top + 0.01, 0.165], 0.0072, col, 7);
      const at = (x, y) => { let z = 0.12; for (let k = 0; k < 40; k++) { const d = fn(x, y, z); if (d < 0.0004) break; z -= d * 0.8; } return V3(x, y, z); };
      const N = 7, eye = T.ring(BRASS, 0.35), kn = [];
      for (let k = 0; k <= N; k++) { const y = top - 0.016 - k * (0.375 + top - 0.016 + (o.lace || 0.012)) / N, w = 0.017 + 0.002 * (k < 3 ? 1 : 0); kn.push([at(-w, y), at(w, y)]); }
      for (let k = 0; k <= N; k++) { for (const s of [0, 1]) { const p = kn[k][s]; T.at(gK[i], eye, T.metal, p.x, p.y, p.z + 0.001, 0.0032, 0.0032, 0.003); } if (k < N) for (const s of [0, 1]) { const a = kn[k][s], b = kn[k + 1][1 - s], m = a.clone().add(b).multiplyScalar(0.5); m.z = at(m.x, m.y).z + 0.004; T.tube(gK[i], 'lc' + k + s, [[a.x, a.y, a.z + 0.002], m.toArray(), [b.x, b.y, b.z + 0.002]], 0.0019, COL(o.laces || 0x2a221a), T.matte, 5); } }
    }
  }
  // the suit under the clothes and the common boots are not drawn
  const NOEDGE = { v0: false, v1: false, u0: false, u1: false };
  const hideSuit = (J, more) => KC.hide(J, [[J.chest, J.M.skin], [J.chest, J.M.suit], [J.body, J.M.suit]].concat(J.arms.flatMap((a) => [[a.sh, J.M.suit], [a.el, J.M.suit]]), J.legs.flatMap((l) => [[l.hip, J.M.suit], [l.kn, J.M.suit], [l.kn, J.M.boot]]), more || []));
  // the way round the head at a height: a point on his hair or his brow (in the frame of what is worn there)
  function headAt(cls, a, y, off) {
    const f = MEN.inHead(cls), d = V3(Math.sin(a), 0, Math.cos(a)), p = (r) => f(d.x * r, y, -0.008 + d.z * r); let lo = 0.03, hi = 0.17; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (p(m) < 0) lo = m; else hi = m; }
    const q = V3(d.x * hi, y, -0.008 + d.z * hi), e = 0.004, n = V3(f(q.x + e, q.y, q.z) - f(q.x - e, q.y, q.z), f(q.x, q.y + e, q.z) - f(q.x, q.y - e, q.z), f(q.x, q.y, q.z + e) - f(q.x, q.y, q.z - e)).normalize(); n.lerp(d, 0.5).normalize(); q.addScaledVector(n, off || 0); return { p: q, n };
  }
  // goggles pushed up on the forehead, their strap round the back of the head
  function goggles(T, cls, o) {
    const g = T.grp(T.J.head), S = G.GFX.S, y0 = o.y, m = headAt(cls, 0, y0, 0), tilt = o.tilt;
    T.band(g, 'gstrap', () => { const P = []; for (let i = 0; i <= 28; i++) { const a = o.a0 + (TAU - 2 * o.a0) * i / 28, k = (1 - Math.cos(a)) / 2; P.push(headAt(cls, a, y0 + (o.yb - y0) * ksm(0.05, 0.95, k), 0.0012)); } return T.along(P); }, o.sw, 0.0026, 90, { us: [0, 0.12, 0.5, 0.88, 1], tile: [0.05, 0.05], col: (u, v, p) => arr(o.strap, (Math.abs(u - 0.5) > 0.4 ? 0.6 : 1) * (0.9 + 0.2 * nz(p.x * 40, p.y * 60, p.z * 40))) }, T.cloth);
    for (const s of [-1, 1]) { const b = headAt(cls, s * (o.a0 + 0.16), y0 + (o.yb - y0) * 0.03, 0.004); T.buckle(g, b.p, b.n, 0.014, o.sw + 0.004, 0, STEEL); }
    const q = new THREE.Group(); q.position.copy(m.p); q.rotation.x = -tilt; g.add(q);
    const L = T.lea(o.pad || LEA);
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); e.position.set(s * o.dx, 0, o.dz); e.rotation.set(0, s * o.turn, 0); q.add(e);
      const w = o.w, h = o.h, sd = (x, y, r) => { const k = o.round; return Math.pow(Math.pow(Math.abs(x) / (w + r), k) + Math.pow(Math.abs(y + (o.drop || 0) * x * s) / (h + r), k), 1 / k); };
      // the pad between the rim and the brow, the rim, the glass
      T.carve(e, 'gpad' + s, (x, y, z) => { const r = (sd(x, y, 0.004) - 1) * Math.min(w, h), t = Math.abs(z + o.deep / 2) - o.deep / 2; return S.smax(Math.max(r, -((sd(x, y, -0.004) - 1) * Math.min(w, h))), t, 0.004); }, [-w - 0.012, -h - 0.012, -o.deep - 0.006], [w + 0.012, h + 0.012, 0.006], 0.0036, (p) => L(p, ksm(-o.deep, -o.deep + 0.01, p.z)), 12);
      T.carve(e, 'grim' + s, (x, y, z) => { const r = (sd(x, y, 0) - 1) * Math.min(w, h); return Math.hypot(r, (z - 0.002) * 0.9) - o.rim; }, [-w - 0.012, -h - 0.012, -0.008], [w + 0.012, h + 0.012, 0.012], 0.0028, (p) => arr(o.metal, 0.8 + 0.3 * nz2(p.x * 12, p.y * 12, p.z * 12)), 9, T.iron);
      const gl = KC.memo('k2:' + cls + 'glass' + s, () => { const f = (u, v) => { const a = (u - 0.5) * TAU, c = Math.cos(a), n = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c) / w, o.round) + Math.pow(Math.abs(n) / h, o.round), -1 / o.round) * v; return [k * c, k * n - (o.drop || 0) * k * c * s, 0.001 + 0.005 * (1 - v * v)]; }; return KC.sheet(f, { nu: 30, vs: [0.001, 0.4, 0.75, 1], closedU: true, col: (u, v, p) => arr(o.glass, 0.7 + 0.5 * ksm(-h, h, p.y)) }); });
      const lens = T.mk(e, gl, T.glass); lens.userData.lens = 1;
      if (o.cups) { for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; T.at(e, T.sharp(o.metal), T.metal, Math.cos(a) * (w + 0.002), Math.sin(a) * (h + 0.002), 0.003, 0.003, 0.003, 0.007, 0, 0, a); } }
    }
    T.at(q, T.box(o.metal), T.metal, 0, 0.002, o.dz + 0.002, Math.max(0.012, (o.dx - o.w) * 2 + 0.01), 0.006, 0.006);
    return g;
  }
  // ---- what is on the back stays there over armour: it is set back by the plate's thickness, and its straps lie on whatever is under them.
  // lines: each strap's { key, w, c, pts: [{ p, n }] } as it lies on the clothes; laid anew by rays from outside onto the armour's own shapes
  const LAID = {};
  function strapped(T, pack, lines, cls) {
    const J = T.J, over = new THREE.Group(); over.userData.pack = 1; J.chest.add(over); J.dressed.push(over); pack.userData.pack = 1;
    const z0 = pack.position.z;
    J.afterShape = () => {
      const ch = (J.alCode || '-----')[1] + (J.alCode || '-----')[0], on = ch[0] !== '-', key = cls + (on ? ch : ''); while (over.children.length) over.remove(over.children[0]); pack.position.z = z0; if (!on) return;
      let L = LAID['k2:' + key]; if (!L) {
        const ms = [], ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), q = V3(), d = V3(), top = J.body.parent; top.updateMatrixWorld(true); inv.copy(J.chest.matrixWorld).invert();
        J.chest.traverse((o) => { if (o.isMesh && o.visible && o.userData.al && (o.userData.alSlot === 'chest' || o.userData.alSlot === 'head')) { o.updateMatrixWorld(true); if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ms.push(o); } });
        const s0 = new Map(); for (const m of ms) if (!s0.has(m.material)) { s0.set(m.material, m.material.side); m.material.side = THREE.DoubleSide; }
        const lay = (p, n, far) => { q.copy(n).multiplyScalar(far).add(p).applyMatrix4(J.chest.matrixWorld); d.copy(p).applyMatrix4(J.chest.matrixWorld).sub(q); const l = d.length(); ray.set(q, d.divideScalar(l)); ray.near = 0; ray.far = l + 0.03; const h = ray.intersectObjects(ms, false)[0]; return h ? h.point.clone().applyMatrix4(inv) : null; };
        let dz = 0; for (const x of [-0.09, 0, 0.09]) for (const y of [0.12, 0.22, 0.32, 0.4]) { const h = lay(V3(x, y, -0.12), V3(0, 0, -1), 0.2); if (h) dz = Math.max(dz, -0.142 - h.z); }
        L = { dz: Math.min(0.06, dz), lines: lines.map((l) => {
          // (nearer the neck than on the clothes, off the shoulder's plates; felt for under its middle and both its edges, and tilted as they lie)
          const C = l.pts.map((o) => { const p = o.p.clone(); p.x *= 1 - 0.17 * ksm(0.2, 0.36, p.y); return { p, n: o.n }; });
          const P = C.map((o, i) => {
            const t = C[Math.min(C.length - 1, i + 1)].p.clone().sub(C[Math.max(0, i - 1)].p).normalize(), b = V3().crossVectors(o.n, t).normalize(), r = [-0.45, 0, 0.45].map((k) => { const p = o.p.clone().addScaledVector(b, k * l.w), h = lay(p, o.n, 0.1); return h ? Math.max(0, h.sub(p).dot(o.n)) : 0; });
            return { o, b, r: Math.max(r[1], (r[0] + r[2]) / 2), s: clamp((r[2] - r[0]) / (0.9 * l.w), -0.9, 0.9) };
          });
          for (let pass = 0; pass < 3; pass++) { const r = P.map((o) => o.r), s = P.map((o) => o.s); P.forEach((o, i) => { const a = Math.max(0, i - 1), c = Math.min(P.length - 1, i + 1); o.r = Math.max(r[i], (r[a] + r[c]) / 2); o.s = (s[a] + 2 * s[i] + s[c]) / 4; }); }
          return P.map((o) => ({ p: o.o.p.clone().addScaledVector(o.o.n, o.r + 0.0035), n: o.o.n.clone().addScaledVector(o.b, -o.s).normalize() }));
        }) };
        for (const [m, s] of s0) m.side = s; LAID['k2:' + key] = L;
      }
      pack.position.z = z0 - L.dz; const g = new THREE.Group(); over.add(g);
      lines.forEach((l, i) => T.strap(g, 'ov' + ch + l.key, L.lines[i], l.w, 46, { c: l.c, plain: true, th: 0.0045 }));
      KC.merge(J, [g], 'k2:' + cls + 'ov' + ch); over.traverse((o) => { o.userData.pack = 1; });
    };
  }

  // ==== the para ====
  function dressPara(J, K) {
    const cls = 'para', T = tools(J, K, cls), { grp, mk, sheet, strap, box, at, face, metal, matte } = T, Ch = J.chest, A = J.arms;
    J.hood.visible = false;
    const SUIT = COL(0x1c7886), col = T.dye(SUIT, { fade: 0.1 }), T6 = [0.06, 0.06], WOOL = COL(0xc2b494), WOOLD = COL(0x6e5c40);
    const B = trunkOf(CHEST, (a, v) => { const c = Math.cos(a), s = Math.sin(a); return 0.004 + 0.011 * bump(v - 0.24, 0.07) + (0.004 * Math.sin(a * 9 + 3 * v) + 0.0025 * Math.sin(a * 15 + v * 12)) * ksm(0.6, 0.15, v) + 0.003 * Math.sin(v * 38 + a * 3) * bump(Math.abs(s) - 0.95, 0.25) * ksm(0.3, 0.45, v) * ksm(0.8, 0.65, v) + (c > 0.5 ? 0.0025 * Math.exp(-Math.pow(s * 11, 6)) : 0); });
    const gC = grp(Ch);
    sheet(gC, 'torso', (u, v) => B.surf((u - 0.5) * TAU, v), { nu: 64, nv: 34, closedU: true, tile: T6, col: (u, v, p, n) => col(p, n, 0.1 * ksm(0.3, 0.05, v), 1 - 0.25 * ksm(0.16, 0.08, v)) });
    // the zip down the front, its flap; a slanted pocket on each breast with a zip; a name tape
    { const line = (x, y0, y1, n) => () => { const P = []; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; P.push(B.x(typeof x === 'function' ? x(i / n) : x, y, 0.001)); } return T.along(P); };
      T.band(gC, 'zipf', line(0.012, 0.44, 0.04, 14), 0.026, 0.002, 50, { us: [0, 0.1, 0.5, 0.9, 1], tile: T6, col: (u, v, p, n) => col(p, n, 0, u < 0.15 || u > 0.85 ? 0.75 : 1.03) }, T.cloth);
      T.band(gC, 'zip', line(-0.003, 0.46, 0.04, 14), 0.0052, 0.0022, 150, { us: [0, 0.5, 1], lift: 0.0006, col: (u, v) => arr(BRASS, ((v * 75) % 1 < 0.5 ? 1.1 : 0.45)) }, metal);
      for (const s of [-1, 1]) { const pk = line((t) => s * (0.052 + 0.062 * t), 0.25, 0.212, 6);
        T.band(gC, 'pk' + s, pk, 0.014, 0.0018, 16, { us: [0, 0.2, 0.5, 0.8, 1], tile: T6, col: (u, v, p, n) => col(p, n, 0, 0.72) }, T.cloth); T.band(gC, 'pz' + s, pk, 0.0042, 0.0016, 44, { us: [0, 0.5, 1], lift: 0.0014, col: (u, v) => arr(STEEL, (v * 22) % 1 < 0.5 ? 1 : 0.4) }, metal);
        const e = B.x(s * 0.114, 0.207, 0.005); at(gC, box(STEEL), metal, e.p.x, e.p.y - 0.01, e.p.z, 0.005, 0.02, 0.0025, 0, s * 0.6, 0); } }
    // ---- the collar of sheepskin, turned down: thick at the nape, its two ends lying on the breast
    { const W = [[Math.PI, 0.955, 0.03], [2.6, 0.955, 0.031], [2.0, 0.945, 0.03], [1.45, 0.935, 0.028], [0.95, 0.905, 0.029], [0.62, 0.845, 0.031], [0.44, 0.76, 0.031], [0.36, 0.68, 0.024], [0.32, 0.64, 0.01]];
      const full = T.along(W.map((q) => B.on(q[0], q[1], 0.006)));
      const wool = (s) => (u, v) => { const q = full(v), d = full(Math.min(1, v + 0.01)).p.clone().sub(full(Math.max(0, v - 0.01)).p).normalize(), x = V3().crossVectors(d, q.n).normalize(), a = u * TAU, r = tab(W.map((w, i) => [i / (W.length - 1), w[2]]), v), curl = 0.0034 * Math.abs(nz(q.p.x * 4 + Math.cos(a) * 0.3, q.p.y * 4 + Math.sin(a) * 0.3, q.p.z * 4 + 2)) + 0.0011 * nz(q.p.x * 9 + Math.cos(a) * 0.7, q.p.y * 9, q.p.z * 9 + Math.sin(a) * 0.7), k = r + curl;
        const p = q.p.addScaledVector(x, Math.cos(a) * k * 1.08).addScaledVector(q.n, (Math.sin(a) * 0.66 + 0.56) * k); return [p.x * s, p.y, p.z]; };
      for (const s of [-1, 1]) sheet(gC, 'wool' + s, (u, v) => wool(s)(s > 0 ? 1 - u : u, v), { nu: 20, nv: 64, closedU: true, tile: [0.05, 0.05], col: (u, v, p) => { const c = nz(p.x * 7, p.y * 7, p.z * 7), d = nz2(p.x, p.y, p.z); _c.copy(WOOL).multiplyScalar(0.97 + 0.06 * c).lerp(WOOLD, clamp(0.12 + 0.14 * d, 0, 0.5)); return arr(_c); } }, T.fur);
    }
    // a knit neck showing inside it
    sheet(gC, 'neck', (u, v) => { const a = (u - 0.5) * TAU, r = 0.058 - 0.004 * v + 0.0011 * Math.cos(a * 34); return [r * 1.02 * Math.sin(a), 0.5 + 0.082 * v - 0.012 * Math.cos(a) * v, 0.001 + r * Math.cos(a)]; }, { nu: 110, nv: 5, fine: true, closedU: true, th: 0.003, rim: 0.01, edges: { v0: false }, tile: [0.04, 0.04], col: (u, v, p) => arr(COL(0x3a342c), 0.9 + 0.25 * Math.cos((u - 0.5) * TAU * 34)) }, T.fur);

    // ======== the trousers, their belt, the boots
    const leg = trousers(T, col, {}), { gB, gT, gK } = leg; boots(T, gK, COL(0x46301f), { top: -0.17, laces: 0x6a5a40 });
    // (a pocket on the thigh with a map under a clear cover, on the right leg; a sheath with a knife on the left shin)
    { const q = KC.at(T.thF, 0.62, 0.62), n = V3(q.n.x, 0, q.n.z).normalize(), g = gT[1]; face(g, box(COL(0x17525e)), T.cloth, q.p.clone().addScaledVector(n, 0.006), n, 0.105, 0.135, 0.018); face(g, box(COL(0x9a9274)), matte, q.p.clone().addScaledVector(n, 0.0155).add(V3(0, -0.008, 0)), n, 0.08, 0.092, 0.003);
      for (const [x, y, w, h, c] of [[-0.012, 0.012, 0.05, 0.002, 0x5a6a5a], [0.006, -0.012, 0.06, 0.002, 0x7a4a3a], [0.012, 0.0, 0.002, 0.07, 0x5a6a5a], [-0.02, -0.024, 0.026, 0.002, 0x4a5a6a]]) { const X = V3().crossVectors(UPY, n); face(g, box(COL(c)), matte, q.p.clone().addScaledVector(n, 0.0172).addScaledVector(X, x).add(V3(0, y - 0.008, 0)), n, w, h, 0.0008); }
      face(g, box(COL(0x12464f)), T.cloth, q.p.clone().addScaledVector(n, 0.012).add(V3(0, 0.056, 0)), n, 0.109, 0.028, 0.02); for (const x of [-0.035, 0.035]) face(g, T.ball(BRASS), metal, q.p.clone().addScaledVector(n, 0.022).addScaledVector(V3().crossVectors(UPY, n), x).add(V3(0, 0.052, 0)), n, 0.005, 0.005, 0.003); }
    // ======== the harness of leather: over the shoulders and down to the belt, across the breast with the round lock in the middle, round the
    // ribs, a loop round each thigh
    const shoulder = (s) => [[2.66, 0.52], [2.66, 0.68], [2.5, 0.79], [2.1, 0.865], [1.57, 0.882], [1.16, 0.87], [0.94, 0.81], [0.82, 0.73], [0.75, 0.64], [0.71, 0.54], [0.69, 0.42], [0.69, 0.3], [0.69, 0.18], [0.69, 0.08]].map(([a, v]) => B.on(s * a, v, 0.0035));
    const across = () => { const P = []; for (let i = 0; i <= 12; i++) P.push(B.y(-0.72 + 1.44 * i / 12, 0.305 - 0.012 * Math.cos((i - 6) / 6 * 1.5), 0.0075)); return P; };
    const ribs = (s) => { const P = []; for (let i = 0; i <= 10; i++) { const t = i / 10; P.push(B.y(s * (0.74 + 1.9 * t), 0.262 - 0.1 * t, 0.0045)); } return P; };
    for (const s of [-1, 1]) { strap(gC, 'hs' + s, () => shoulder(s), 0.04, 60); strap(gC, 'hr' + s, () => ribs(s), 0.03, 34); }
    strap(gC, 'hx', across, 0.034, 30);
    strap(gC, 'belt', () => { const P = []; for (let i = 0; i <= 32; i++) P.push(B.y((i / 32 - 0.5) * TAU, 0.0, 0.0085)); return P; }, 0.05, 72, { th: 0.0045 });
    { const c = B.y(0, 0.293, 0.013); for (const [r, h, k, m] of [[0.031, 0.008, LEAD, T.hide], [0.0265, 0.013, STEEL, metal], [0.018, 0.0165, DARK, metal]]) { const o = mk(gC, T.cyl(k), m); o.position.copy(c.p); o.rotation.x = Math.PI / 2; o.scale.set(r, h, r); } at(gC, box(COL(0x8e2a1c)), matte, 0, c.p.y, c.p.z + 0.0085, 0.026, 0.0055, 0.004, 0, 0, 0.7); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; at(gC, T.ball(STEEL), metal, Math.cos(a) * 0.022, c.p.y + Math.sin(a) * 0.022, c.p.z + 0.0068, 0.0022, 0.0022, 0.0018); }
      for (const s of [-1, 1]) { const q = B.y(s * 0.62, 0.302, 0.0125); T.buckle(gC, q.p, q.n, 0.028, 0.038, 0, STEEL); const r = B.y(s * 0.69, 0.15, 0.0095); T.buckle(gC, r.p, r.n, 0.046, 0.028, 0, BRASS); face(gC, box(LEAD), T.hide, B.y(s * 0.69, 0.12, 0.0085).p, r.n, 0.046, 0.01, 0.006); }
      const b = B.y(0, 0.0, 0.0145); T.buckle(gC, b.p, b.n, 0.05, 0.062, 0, STEEL);
      // (a pouch on the belt at each side, a coil of line hung from it on the left)
      for (const s of [-1, 1]) { const q = B.y(s * 1.12, -0.012, 0.03), N = V3(q.n.x, 0, q.n.z).normalize(); face(gC, box(COL(0x4a3020)), T.hide, q.p, N, 0.078, 0.082, 0.04); face(gC, box(COL(0x5a3a24)), T.hide, q.p.clone().addScaledVector(N, 0.004).add(V3(0, 0.024, 0)), N, 0.083, 0.042, 0.042); face(gC, T.ball(BRASS), metal, q.p.clone().addScaledVector(N, 0.026).add(V3(0, 0.01, 0)), N, 0.006, 0.006, 0.004); } }
    for (let i = 0; i < 2; i++) { const pts = () => { const P = []; for (let k = 0; k <= 24; k++) { const u = k / 24, q = KC.at(T.thF, u, 0.4 - 0.05 * Math.cos((u - 0.5) * TAU)); P.push({ p: q.p.addScaledVector(q.n, 0.003), n: q.n }); } return P; }; strap(gT[i], 'tl', pts, 0.034, 44); const q = KC.at(T.thF, 0.66, 0.4 - 0.05 * Math.cos(0.16 * TAU)); T.buckle(gT[i], q.p.clone().addScaledVector(q.n, 0.009), q.n, 0.03, 0.042, 0, STEEL);
      strap(gT[i], 'td', () => [0.2, 0.26, 0.32, 0.38].map((v) => { const r = KC.at(T.thF, 0.53, v); return { p: r.p.addScaledVector(r.n, 0.004), n: r.n }; }), 0.028, 12, { plain: true }); }

    // ======== the sleeves, a pocket for pens on the left one, the gloves' cuffs
    const upF = (u, v) => { const a = (u - 0.5) * TAU, r = (0.0585 - 0.007 * v + 0.0035 * ksm(0.1, 0.4, v) * Math.sin(a * 4 + v * 7 + 1.4) + 0.0028 * Math.sin(v * 34 + 2 * Math.sin(a + 1)) * ksm(0.55, 0.95, v)) * Math.sqrt(1 - Math.pow(1 - Math.min(1, v / 0.22 + 0.02), 2)); return [0.001 + r * Math.cos(a), 0.044 - 0.349 * v - 0.012 * ksm(0.3, 0, v) * Math.cos(a), r * Math.sin(a)]; };
    const foF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.0485 - 0.009 * v + ksm(0, 0.2, v) * (0.0024 * Math.sin(a * 5 + 1.5 + v * 5) + 0.0034 * Math.sin(v * 40 + 1.5 * Math.sin(a * 2)) * (1 - ksm(0.4, 0.6, v) * ksm(0.85, 0.7, v)) * ksm(0.98, 0.9, v)); return [r * 0.97 * Math.cos(a), 0.035 - 0.275 * v, r * Math.sin(a)]; };
    const elF = (R) => (u, v) => { const a = (u - 0.5) * TAU, b = v * Math.PI, r = R * Math.sin(b); return [r * Math.cos(a), R * 1.05 * Math.cos(b), r * Math.sin(a)]; };
    const cuF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.0435 + 0.007 * ksm(0.75, 0, v) - 0.004 * v + 0.0009 * Math.sin(a * 3); return [r * 0.92 * Math.cos(a), -0.195 - 0.102 * v, r * Math.sin(a)]; };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0)), GL = T.lea(COL(0x553722));
    for (let i = 0; i < 2; i++) {
      sheet(gS[i], 'up', upF, { nu: 30, vs: KC.ends(20, 0.6, 'lo'), closedU: true, tile: T6, col: (u, v, p, n) => col(p, n, 0.03, 1) });
      sheet(gE[i], 'elb', elF(0.0492), { nu: 18, nv: 8, closedU: true, tile: T6, col: (u, v, p, n) => col(p, n, 0.1, 1) });
      sheet(gE[i], 'fo', foF, { nu: 30, nv: 28, closedU: true, tile: T6, col: (u, v, p, n) => col(p, n, 0.08 + 0.2 * ksm(0.8, 1, v), 1) });
      sheet(gE[i], 'cuff', cuF, { nu: 26, nv: 8, closedU: true, th: 0.003, inner: 'full', tile: [0.09, 0.09], col: (u, v, p) => GL(p, Math.min(v * 1.5, 1)) }, T.hide);
      strap(gE[i], 'cst', () => { const P = []; for (let k = 0; k <= 20; k++) { const q = KC.at(cuF, k / 20, 0.62); P.push({ p: q.p.addScaledVector(q.n, 0.0012), n: q.n }); } return P; }, 0.017, 26, { c: LEAD, plain: true });
      { const q = KC.at(cuF, 0.5, 0.62); T.buckle(gE[i], q.p.clone().addScaledVector(q.n, 0.006), q.n, 0.014, 0.022, 0, BRASS); }
      // (the band sewn on the sleeve in the class's colour, faded)
      T.band(gS[i], 'arm', () => (t) => { const q = KC.at(upF, t, 0.5); return { p: q.p, n: q.n }; }, 0.028, 0.0016, 36, { us: [0, 0.14, 0.5, 0.86, 1], tile: T6, col: (u, v, p, n) => { _c.set(0xe0a63c).multiplyScalar((u < 0.18 || u > 0.82 ? 0.5 : 0.92) + 0.16 * nz(p.x * 30, p.y * 30, p.z * 30)).lerp(MUD, 0.18); return arr(_c); } }, T.cloth);
    }
    { const q = KC.at(upF, 0.5, 0.74), n = q.n, p = q.p.clone().addScaledVector(n, 0.004); face(gS[0], box(COL(0x17525e)), T.cloth, p, n, 0.05, 0.062, 0.01); for (const [x, c] of [[-0.012, 0x9a9a92], [0.002, 0x7a2e22], [0.014, 0x2a2a2a]]) { face(gS[0], T.cyl(COL(c)), matte, p.clone().addScaledVector(n, 0.004).add(V3(0, 0.026, x)), n, 0.0034, 0.034, 0.0034); } }

    goggles(T, cls, { y: 0.205, yb: 0.152, a0: 0.62, sw: 0.021, tilt: 0.62, dx: 0.031, dz: 0.017, turn: 0.3, w: 0.0275, h: 0.02, round: 2.7, drop: 0.12, deep: 0.018, rim: 0.0034, metal: COL(0x8c8070), glass: COL(0x8a5420), strap: COL(0x3c3228) });
    const gH = J.dressed[J.dressed.length - 1];

    // ======== the jet pack: a padded back plate, two tanks of worn cream paint held by steel bands, the valves and the gauge between them, a burner
    // and its nozzle under each
    const pk = new THREE.Group(); pk.position.z = -0.142; Ch.add(pk); J.dressed.push(pk);
    const PX = 0.079, PZ = -0.098, PR = 0.066, CREAM = COL(0xb2a684), RED = COL(0x7a2c1e);
    { const L = T.lea(COL(0x4a3020)), S = G.GFX.S;
      T.carve(pk, 'pad', (x, y, z) => { let d = S.ell(x, y, z, 0, 0, 0, 1, 1, 1); const qx = Math.abs(x) - 0.105, qy = Math.abs(y - 0.27) - 0.155, qz = Math.abs(z + 0.012) - 0.006; d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.012; const c = Math.min(Math.abs(((y - 0.27) / 0.075 + 20) % 1 - 0.5), Math.abs(((x) / 0.075 + 20) % 1 - 0.5)); return d + 0.004 * bump(c, 0.12); }, [-0.13, 0.09, -0.04], [0.13, 0.45, 0.014], 0.0095, (p) => L(p, 0.5), 9);
      // (the frame: two rails of steel and three rungs)
      for (const s of [-1, 1]) at(pk, T.cyl(DARK), metal, s * 0.112, 0.275, -0.026, 0.0085, 0.36, 0.0085); for (const y of [0.13, 0.28, 0.42]) at(pk, box(DARK), metal, 0, y, -0.03, 0.23, 0.024, 0.01); }
    const TK = [[0, 0.075, 0.02], [0.04, 0.082, 0.042], [0.1, 0.1, 0.0605], [0.16, 0.125, PR], [0.5, 0.28, PR], [0.84, 0.425, PR], [0.91, 0.455, 0.0585], [0.96, 0.475, 0.04], [1, 0.484, 0.012]];
    const NZ = [[0, 0.088, 0.047], [0.12, 0.066, 0.045], [0.26, 0.04, 0.032], [0.36, 0.022, 0.0215], [0.46, 0.008, 0.022], [0.62, -0.014, 0.031], [0.82, -0.04, 0.0385], [1, -0.062, 0.0425]];
    J.jet = { noz: [], mat: T.K.mat('k2_glow', 0x15110f, { roughness: 0.9, emissive: 0xff5a1a, emissiveIntensity: 0 }) };
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * PX, 0, PZ); pk.add(g); if (s < 0) g.scale.x = -1;
      sheet(g, 'tank', (u, v) => { const a = (u - 0.5) * TAU, r = tab(TK, v, 2) - 0.0012 * bump(v - 0.5, 0.006); return [r * Math.sin(a), tab(TK, v, 1), r * Math.cos(a)]; }, { nu: 34, nv: 44, closedU: true, tile: [0.16, 0.16], col: (u, v, p, n) => {
        const e = nz2(p.x * 7 + 1, p.y * 6, p.z * 7), f = nz(p.x * 28 + 2, p.y * 26, p.z * 28), chip = ksm(0.42, 0.55, e + 0.35 * f + 0.55 * (bump(p.y - 0.115, 0.016) + bump(p.y - 0.445, 0.02))), rd = p.y > 0.335 && p.y < 0.372;
        _c.copy(rd ? RED : CREAM).multiplyScalar(0.95 + 0.1 * e).lerp(MUD, clamp(0.12 + 0.25 * ksm(0.2, 0.9, nz2(p.x * 3, p.y * 2 + 4, p.z * 3)) + 0.5 * ksm(0.15, 0.08, p.y), 0, 0.7)); if (chip) _c.lerp(f > 0.1 ? STEEL : COL(0x4a2e1e), chip * 0.8); return arr(_c); } }, T.paint);
      // the clamps round it, their bolts; the cap on top with its pipe
      for (const y of [0.165, 0.395]) { T.band(g, 'cl' + y, () => (t) => { const a = (t - 0.5) * TAU; return { p: V3(PR * Math.sin(a), y, PR * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.02, 0.003, 40, { us: [0, 0.08, 0.5, 0.92, 1], tile: [0.1, 0.1], col: (u, v, p) => arr(DARK, 0.9 + 0.4 * nz(p.x * 20, p.y * 20, p.z * 20)) }, T.iron); at(g, box(STEEL), metal, 0.04, y, -0.058, 0.02, 0.016, 0.014, 0, 0.6, 0); at(g, T.cyl(STEEL), metal, 0.044, y, -0.066, 0.0045, 0.02, 0.0045, Math.PI / 2, 0, 0); }
      at(g, T.cyl(BRASS), metal, 0, 0.488, 0, 0.015, 0.014, 0.015); at(g, T.cyl(DARK), metal, 0, 0.5, 0, 0.0085, 0.014, 0.0085);
      T.tube(g, 'pipe', [[0, 0.5, 0], [-0.004, 0.518, 0], [-0.03, 0.524, 0], [-0.058, 0.512, 0], [-PX + 0.004, 0.485, 0.002], [-PX + 0.004, 0.44, 0.002]], 0.0055, COPPER, metal, 26);
      // the burner and the nozzle, blued by the heat, tipped a little out and back
      const q = new THREE.Group(); q.position.set(0, 0.075, 0); q.rotation.set(0.1, 0, 0.07); g.add(q); const inn = new THREE.Group(); inn.position.y = -0.075; q.add(inn);
      sheet(inn, 'noz', (u, v) => { const a = (u - 0.5) * TAU, r = tab(NZ, v, 2); return [r * Math.cos(a), tab(NZ, v, 1), r * Math.sin(a)]; }, { nu: 36, nv: 32, closedU: true, th: 0.002, rim: 0.004, tile: [0.1, 0.1], col: (u, v, p) => { const e = nz2(p.x * 10, p.y * 10, p.z * 10); _c.copy(STEEL).multiplyScalar(0.62 + 0.14 * e); const h = ksm(0.35, 0.95, v + 0.08 * e); _c.lerp(COL(0x5a4a7a), 0.5 * bump(h - 0.35, 0.18)).lerp(COL(0x7a5226), 0.55 * bump(h - 0.62, 0.16)).lerp(OIL, 0.6 * ksm(0.75, 1, h)); return arr(_c); } }, T.iron);
      for (const [y, r] of [[0.066, 0.047], [0.022, 0.0245]]) { const o = at(inn, T.ring(DARK, 0.12), metal, 0, y, 0, r); o.rotation.x = Math.PI / 2; }
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; at(inn, T.sharp(DARK), metal, 0.047 * Math.cos(a), 0.078, 0.047 * Math.sin(a), 0.005, 0.02, 0.005, 0, -a, 0); }
      T.tube(g, 'feed', [[-PX + 0.012, 0.19, -0.01], [-0.055, 0.12, -0.03], [-0.052, 0.05, -0.02], [-0.03, 0.045, -0.006]], 0.0058, COL(0x4a4238), matte, 18);
      // (its inside, which reddens as it burns: a shape of its own, not put together with the rest)
      const throat = mk(inn, KC.memo('k2:' + cls + 'thr', () => KC.sheet((u, v) => { const a = -(u - 0.5) * TAU, r = (0.0205 + (0.0405 - 0.0205) * Math.pow(v, 0.7)) * (v < 0.02 ? 0.02 : 1); return [r * Math.cos(a), 0.012 - 0.0725 * v, r * Math.sin(a)]; }, { nu: 28, vs: [0, 0.03, 0.3, 0.6, 1], closedU: true, col: () => [1, 1, 1] })), J.jet.mat); throat.userData.keepIt = 1;
      const nz0 = new THREE.Group(); nz0.position.y = -0.062; inn.add(nz0); J.jet.noz[s > 0 ? 1 : 0] = nz0;
    }
    // between them: the block with its hand wheel and the gauge
    at(pk, box(COL(0x4c4e50)), metal, 0, 0.3, PZ + 0.02, 0.034, 0.24, 0.05); at(pk, box(DARK), metal, 0, 0.415, PZ - 0.012, 0.05, 0.05, 0.05);
    { at(pk, T.ring(COL(0x7a2c1e), 0.17), T.paint, 0, 0.415, PZ - 0.052, 0.024); for (let k = 0; k < 3; k++) at(pk, box(COL(0x7a2c1e)), matte, 0, 0.415, PZ - 0.052, 0.046, 0.005, 0.005, 0, 0, k * Math.PI / 3); at(pk, T.cyl(STEEL), metal, 0, 0.415, PZ - 0.044, 0.006, 0.03, 0.006, Math.PI / 2, 0, 0);
      const f = (r, h, c, m, z) => at(pk, T.cyl(c), m, 0, 0.3, z, r, h, r, Math.PI / 2, 0, 0); f(0.026, 0.026, BRASS, metal, PZ - 0.018); f(0.022, 0.003, COL(0xbdb6a0), matte, PZ - 0.0315); at(pk, box(COL(0x8e2a1c)), matte, 0.004, 0.306, PZ - 0.0338, 0.003, 0.021, 0.001, 0, 0, -0.6); for (let k = 0; k < 9; k++) { const a = -0.9 + k * 0.63; at(pk, T.sharp(OIL), matte, Math.sin(a) * 0.018, 0.3 + Math.cos(a) * 0.018, PZ - 0.0333, 0.0014, 0.005, 0.0008, 0, 0, -a); }
      at(pk, box(COL(0x4c4e50)), metal, 0, 0.17, PZ - 0.004, 0.04, 0.04, 0.05); for (const y of [0.35, 0.25]) for (const x of [-0.011, 0.011]) at(pk, T.ball(STEEL), metal, x, y, PZ - 0.006, 0.004, 0.004, 0.003); }
    hideSuit(J);
    KC.merge(J, [gC], 'k2:paC'); KC.merge(J, [gB], 'k2:paB'); KC.merge(J, [gH], 'k2:paH');
    gS.forEach((g, i) => KC.merge(J, [g], 'k2:paS' + i)); gE.forEach((g) => KC.merge(J, [g], 'k2:paE')); gT.forEach((g, i) => KC.merge(J, [g], 'k2:paT' + i)); gK.forEach((g) => KC.merge(J, [g], 'k2:paK'));
    packMerge(J, pk, 'k2:paP');
    strapped(T, pk, [-1, 1].flatMap((s) => [{ key: 'a' + s, w: 0.042, c: LEA, pts: shoulder(s).filter((q, i, l) => i < l.length - 3) }]).concat([-1, 1].map((s) => ({ key: 'b' + s, w: 0.034, c: LEA, pts: ribs(s) })), [{ key: 'c', w: 0.036, c: LEA, pts: across() }]), cls);
  }
  // the pieces of a pack put together, but for what must stay its own (a burner's glowing inside, the empty things that mark a place)
  function packMerge(J, pk, key) {
    const own = []; pk.traverse((o) => { if (o.userData.keepIt || (o.isGroup && !o.children.length && o !== pk)) own.push([o, o.parent]); });
    J.body.parent.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(pk.matrixWorld).invert(), put = own.map(([o, p]) => { const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); p.remove(o); return [o, m]; });
    KC.merge(J, [pk], key);
    for (const c of pk.children.slice()) if (!c.isMesh) pk.remove(c);
    for (const [o, m] of put) { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(m); g.matrixWorldNeedsUpdate = true; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); g.add(o); pk.add(g); }
  }
  AV.jetNozzles = (J) => (J && J.jet && J.dressed && J.dressCls === 'para' ? J.jet.noz : null);
  AV.jetGlow = (J, k) => { if (J && J.jet && J.jet.mat) J.jet.mat.emissiveIntensity = 2.6 * clamp(k || 0, 0, 1); };

  AV.DRESS.para = dressPara;

  // ==== the engineer ====
  function dressEngineer(J, K) {
    const cls = 'engineer', T = tools(J, K, cls), { grp, mk, sheet, strap, box, at, face, metal, matte } = T, Ch = J.chest, A = J.arms;
    J.hood.visible = false;
    const BLUE = COL(0x47586a), col = T.dye(BLUE, { fade: 0.24, oil: 0.55, s: 3 }), T6 = [0.06, 0.06], HIDE = COL(0x74502f), HL = T.lea(HIDE, { oil: 0.75 });
    const B = trunkOf(CHEST, (a, v) => { const c = Math.cos(a), s = Math.sin(a); return 0.006 + 0.012 * bump(v - 0.24, 0.08) + (0.0045 * Math.sin(a * 8 + 4 * v + 1) + 0.0025 * Math.sin(a * 14 + v * 11)) * ksm(0.6, 0.15, v) + 0.003 * Math.sin(v * 34 + a * 3 + 1) * bump(Math.abs(s) - 0.95, 0.25) * ksm(0.3, 0.45, v) * ksm(0.8, 0.65, v) + 0 * c; });
    const gC = grp(Ch), CREAM = COL(0xa89c84);
    // (open at the throat: the overalls part in front from below the collar, a shirt of undyed cotton in it)
    const open = (v) => 0.004 + 0.78 * Math.pow(clamp((v - 0.66) / 0.34, 0, 1), 0.85);
    sheet(gC, 'torso', (u, v) => { const o = open(v); return B.surf(o + u * (TAU - 2 * o), v); }, { nu: 60, nv: 32, th: 0.004, rim: 0.02, edges: { v0: false, v1: false }, tile: T6, col: (u, v, p, n) => { const e = Math.min(u, 1 - u); return col(p, n, 0.1 * ksm(0.3, 0.05, v), (1 - 0.25 * ksm(0.16, 0.08, v)) * (e < 0.012 ? 0.72 : 1)); } });
    sheet(gC, 'shirt', (u, v) => { const a = (u - 0.5) * 2.2, y = 0.62 + 0.38 * v, q = B.surf(a, y), k = 0.965 - 0.02 * v; return [q[0] * k, q[1] - 0.002, q[2] * k]; }, { nu: 26, nv: 20, tile: [0.05, 0.05], col: (u, v, p) => { _c.copy(CREAM).multiplyScalar(0.92 + 0.05 * nz(p.x * 5, p.y * 5, p.z * 5)).lerp(OIL, 0.12 + 0.12 * ksm(0, 0.8, nz2(p.x, p.y, 1))); return arr(_c); } });
    sheet(gC, 'neck', (u, v) => { const a = (u - 0.5) * TAU, r = 0.0585 - 0.003 * v; return [r * 1.04 * Math.sin(a), 0.505 + 0.045 * v - 0.02 * Math.cos(a) * v, 0.002 + r * Math.cos(a)]; }, { nu: 40, nv: 6, closedU: true, th: 0.003, rim: 0.01, edges: { v0: false }, tile: [0.05, 0.05], col: (u, v, p) => { _c.copy(CREAM).multiplyScalar(0.86 + 0.1 * nz(p.x * 30, p.y * 30, p.z * 30) - 0.15 * bump(v - 0.75, 0.08)).lerp(OIL, 0.15); return arr(_c); } });
    for (let i = 0; i < 3; i++) { const q = B.on(0, 0.7 + 0.05 * i, -0.003); face(gC, T.ball(COL(0x5a5040)), matte, q.p, q.n, 0.0055, 0.0055, 0.003); }
    // the collar, turned down flat, its points on the breast
    for (const s of [-1, 1]) {
      const cF = (u, v) => { const a = Math.PI - (Math.PI - 0.52) * u, e = ksm(0.72, 1, u), w = 0.115 + 0.06 * e, v1 = 0.985 - 0.02 * e, q = B.on(a, v1 - w * v, 0.0045 + 0.012 * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.06)) * (1 - 0.35 * v)); const p = q.p; p.y += 0.014 * (1 - v) * (1 - v) * (1 - 0.6 * e); return [p.x * s, p.y, p.z]; };
      sheet(gC, 'col' + s, (u, v) => cF(s > 0 ? u : 1 - u, v), { nu: 34, nv: 9, th: 0.0035, inner: 'full', tile: T6, col: (u, v, p, n) => col(p, n, 0.03, v > 0.86 ? 0.75 : 1.04) });
    }
    const leg = trousers(T, col, {}), { gB, gT, gK } = leg; boots(T, gK, COL(0x4c3524), { top: -0.215, laces: 0x8a7a5a, cap: 1, lace: 0.016 });

    // ======== the apron of thick leather: a bib to the breast on two straps crossed behind, burnt and oiled; below the belt it is split over the
    // legs, each half tied round its thigh
    const bibF = (u, v) => { const y = 0.02 + 0.345 * v, w = 0.148 - 0.052 * ksm(0.35, 0.95, v), x = (u - 0.5) * 2 * w, q = B.x(x, y, 0.0105 + 0.002 * Math.sin(y * 34 + x * 20) + 0.0025 * nz(x * 0.8, y * 0.8, 1)); return [q.p.x, y, q.p.z]; };
    const scorch = (p, c) => { for (const q of [[0.05, 0.12, 0.03], [-0.06, 0.24, 0.022], [0.02, -0.2, 0.04], [-0.03, -0.31, 0.03]]) { const d = Math.hypot(p.x - q[0], p.y - q[1]) / q[2] * (1 + 0.3 * nz(p.x * 3, p.y * 3, 1)); if (d < 1.6) { const k = 1 - 0.4 * Math.exp(-d * d * 1.6); c[0] *= k; c[1] *= k; c[2] *= k; } } return c; };
    const edge = (u, v) => Math.min(Math.min(u, 1 - u) * 2.4, Math.min(v, 1 - v) * 3.4);
    sheet(gC, 'bib', bibF, { nu: 34, nv: 30, th: 0.0045, inner: 'full', tile: [0.1, 0.1], col: (u, v, p) => scorch(p, HL(p, edge(u, v), 1)) }, T.hide);
    { const path = () => { const P = []; for (const [u, v] of [[0.03, 0.03], [0.03, 0.4], [0.035, 0.7], [0.04, 0.965], [0.3, 0.965], [0.7, 0.965], [0.96, 0.965], [0.965, 0.7], [0.97, 0.4], [0.97, 0.03]]) { const q = KC.at(bibF, u, v); P.push(q); } return T.along(P); }; T.band(gC, 'bibst', path, 0.0022, 0.0009, 200, { us: [0, 1], lift: 0.0004, col: T.stitch(100) }, matte); }
    // (its pocket with a folding rule and pencils; a rivet at each corner)
    { const pF = (u, v) => { const q = KC.at(bibF, 0.27 + 0.42 * u, 0.42 + 0.27 * v); q.p.addScaledVector(q.n, 0.0065 + 0.004 * Math.sin(Math.PI * u) * ksm(0, 0.3, v)); return q.p.toArray(); }; sheet(gC, 'bpk', pF, { nu: 14, nv: 10, th: 0.005, rim: 0, tile: [0.1, 0.1], col: (u, v, p) => HL(p, edge(u, v), 0.9) }, T.hide);
      for (const [u, h, c, w] of [[0.36, 0.05, 0xb08a3a, 0.011], [0.46, 0.032, 0x8e3a22, 0.0055], [0.52, 0.04, 0x9a8a50, 0.0055], [0.6, 0.026, 0x6a7076, 0.008]]) { const q = KC.at(bibF, u, 0.69), o = face(gC, w > 0.01 ? box(COL(c)) : T.cyl(COL(c)), matte, q.p.clone().addScaledVector(q.n, 0.0055).add(V3(0, h / 2 - 0.012, 0)), q.n, w > 0.01 ? w : w / 2, w > 0.01 ? h : h / 2, w > 0.01 ? 0.005 : w / 2, 0.05 * (u - 0.46) * 9); void o; }
      for (const [u, v] of [[0.06, 0.95], [0.94, 0.95], [0.28, 0.67], [0.68, 0.67]]) { const q = KC.at(bibF, u, v); face(gC, T.ball(BRASS), metal, q.p.addScaledVector(q.n, 0.004), q.n, 0.0065, 0.0065, 0.004); } }
    const brace = (s) => [[0.55, 0.62], [0.56, 0.72], [0.6, 0.8], [0.78, 0.87], [1.3, 0.905], [1.75, 0.905], [2.3, 0.87], [2.7, 0.78], [2.95, 0.66], [3.14, 0.54]].map(([a, v]) => B.on(s * a, v, 0.0055));
    for (const s of [-1, 1]) { strap(gC, 'br' + s, () => brace(s), 0.03, 44, { c: HIDE }); const q = B.on(s * 0.56, 0.7, 0.012); T.buckle(gC, q.p, q.n, 0.032, 0.03, 0, BRASS); }
    // (the lower halves, on the thighs)
    { const H = leg.hips, fF = (u, v) => { const a = (0.5 - u) * 2 * (1.12 + 0.2 * v), y = 0.12 - (0.235 - 0.012 * Math.cos(u * 9)) * v; const q = H.surf(a, H.vOf(Math.max(y, 0.01))), k = 1.1 + 0.05 * ksm(0.4, 1, v) + 0.012 * Math.sin(a * 7 + 1) * ksm(0.3, 1, v); return [q[0] * k + Math.sign(q[0]) * 0.012 * ksm(0.4, 1, v), y, q[2] * k + 0.006 * ksm(0.35, 1, v) * Math.cos(a)]; };
      sheet(gB, 'apf', fF, { nu: 22, nv: 14, th: 0.0045, inner: 'full', tile: [0.1, 0.1], col: (u, v, p) => HL(p, Math.min(1, edge(u, Math.max(v, 0.4)))) }, T.hide); }
    const apF = (u, v) => { const w = 1.5 - 0.12 * v, a = Math.PI / 2 + (u - 0.5) * 2 * w * (1 - 0.05 * v) + 0.12, y = 0.045 - 0.42 * v - 0.012 * Math.sin(u * Math.PI), q = [0, 0, 0], r = 0.099 - 0.004 * v + 0.004 * Math.sin(a * 5 + v * 4) * v + 0.006 * ksm(0.7, 1, v), top = ksm(0.24, 0, v); q[0] = (r - 0.006 * top) * Math.cos(a) + 0.002; q[1] = y; q[2] = (r * 1.06 + 0.022 * top) * Math.sin(a) + 0.004; return q; };
    for (let i = 0; i < 2; i++) {
      sheet(gT[i], 'ap', apF, { nu: 24, nv: 22, th: 0.0045, inner: 'full', tile: [0.1, 0.1], col: (u, v, p) => { const c = scorch(p, HL(p, edge(u, v + 0.15), 1 - 0.25 * ksm(0.15, 0, v))); const m = 0.4 * ksm(0.75, 1, v); return [c[0] * (1 - m) + MUD.r * m, c[1] * (1 - m) + MUD.g * m, c[2] * (1 - m) + MUD.b * m]; } }, T.hide);
      for (const v of [0.42, 0.78]) { strap(gT[i], 'at' + v, () => { const P = [], y = apF(0.5, v)[1]; let vt = 0.5; for (let k = 0, lo = 0, hi = 1; k < 20; k++) { vt = (lo + hi) / 2; if (T.thF(0.5, vt)[1] > y) lo = vt; else hi = vt; } for (let k = 0; k <= 14; k++) { const u = (k / 14 - 0.5) * 0.62, q = KC.at(T.thF, u + 0.25 < 0 ? u + 1.25 : u + 0.25, vt); P.push({ p: q.p.addScaledVector(q.n, 0.004), n: q.n }); } return P; }, 0.022, 22, { c: LEAD, plain: true }); const e = KC.at(apF, 0.04, v); T.buckle(gT[i], e.p.addScaledVector(e.n, 0.004), e.n, 0.02, 0.028, 0, BRASS); }
      // (pads of leather on the knees)
      sheet(gK[i], 'pad', (u, v) => { const a = Math.PI / 2 + (u - 0.5) * 2.3, y = 0.05 - 0.125 * v, r = 0.0775 + 0.013 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.6) * Math.pow(Math.sin(Math.PI * clamp(v, 0, 1)), 0.6) - 0.012 * ksm(0.35, 0, v); return [r * Math.cos(a), y, r * 1.03 * Math.sin(a)]; }, { nu: 18, nv: 14, th: 0.004, rim: 0.01, tile: [0.1, 0.1], col: (u, v, p) => T.lea(COL(0x4a3222), { oil: 0.4 })(p, edge(u, v), 1) }, T.hide);
      strap(gK[i], 'ps', () => { const P = []; for (let k = 0; k <= 14; k++) { const q = KC.at(T.knF, ((k / 14 - 0.5) * 0.66 + 1.25) % 1, 0.31); P.push({ p: q.p.addScaledVector(q.n, 0.003), n: q.n }); } return P; }, 0.02, 20, { c: LEAD, plain: true });
    }

    // ======== the belt of tools: pliers, screwdrivers and a hammer in their loops on the right, a pouch and a rag on the left, a tape in front
    strap(gC, 'belt', () => { const P = []; for (let i = 0; i <= 32; i++) P.push(B.y((i / 32 - 0.5) * TAU, 0.004 - 0.006 * Math.cos((i / 32 - 0.5) * TAU), 0.017)); return P; }, 0.054, 72, { th: 0.005, c: COL(0x4e3220) });
    { const b = B.y(0, -0.002, 0.0245); T.buckle(gC, b.p, b.n, 0.06, 0.062, 0, STEEL);
      const hang = (a, y, off) => { const q = B.y(a, y, off), N = V3(q.n.x, 0, q.n.z).normalize(), g = new THREE.Group(); g.position.copy(q.p); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(UPY, N), UPY, N)); gC.add(g); return g; }, H1 = box(COL(0x5c3b24)), H2 = box(COL(0x432b1b));
      // the frog on the right: a thick holder, the tools' handles standing out of it
      { const g = hang(1.2, -0.03, 0.036); at(g, H2, T.hide, 0, 0, 0, 0.12, 0.09, 0.03); at(g, H1, T.hide, 0, -0.012, 0.012, 0.11, 0.07, 0.02); at(g, box(COL(0x432b1b)), T.hide, 0, 0.012, 0.0235, 0.124, 0.02, 0.006); for (const x of [-0.05, 0.05]) at(g, T.ball(BRASS), metal, x, 0.012, 0.027, 0.005, 0.005, 0.003);
        const dr = (x, h, r, c, lean) => { const e = new THREE.Group(); e.position.set(x, 0.045, 0.006); e.rotation.set(0.04, 0, lean); g.add(e); at(e, T.cyl(COL(c)), matte, 0, h / 2, 0, r, h, r); at(e, T.ball(COL(c)), matte, 0, h, 0, r, r * 0.6, r); at(e, T.cyl(STEEL), metal, 0, 0.004, 0, r * 0.75, 0.012, r * 0.75); }; dr(-0.044, 0.045, 0.0085, 0x8e2f1e, 0.1); dr(-0.021, 0.036, 0.0075, 0xa27a2e, -0.04);
        for (const s of [-1, 1]) { at(g, T.cyl(COL(0x35506a)), matte, 0.008 + s * 0.008, 0.066, 0.006, 0.0058, 0.05, 0.0058, 0, 0, -s * 0.14); }
        // (the hammer, head up)
        at(g, T.cyl(COL(0x7a5a34)), matte, 0.044, 0.0, 0.004, 0.0085, 0.2, 0.0085, 0, 0, 0.05); at(g, box(DARK), metal, 0.036, 0.106, 0.004, 0.08, 0.024, 0.025); at(g, T.cyl(STEEL), metal, -0.008, 0.106, 0.004, 0.0148, 0.018, 0.0148, 0, 0, Math.PI / 2); }
      // the pouch on the left, a rag tucked in beside it
      { const g = hang(-1.18, -0.052, 0.042); at(g, H1, T.hide, 0, 0, 0, 0.105, 0.115, 0.052); at(g, H2, T.hide, 0, 0.032, 0.004, 0.111, 0.056, 0.056); at(g, box(COL(0x4e3220)), T.hide, 0, 0.004, 0.0335, 0.02, 0.05, 0.006); at(g, box(BRASS), metal, 0, 0.0, 0.0375, 0.026, 0.014, 0.004);
        const r = hang(-0.62, -0.07, 0.03); T.carve(r, 'rag', (x, y, z) => { const w = 0.026 + 0.01 * ksm(0.06, -0.08, y), f = 0.007 * Math.sin(x * 190 + y * 18) * ksm(0.07, -0.02, y); return Math.max(Math.abs(z - f) - 0.0065, Math.abs(x + 0.004 * Math.sin(y * 40)) - w, Math.abs(y + 0.004 * Math.sin(x * 150)) - 0.078) * 0.6; }, [-0.045, -0.095, -0.02], [0.045, 0.09, 0.02], 0.0064, (p, n) => { _c.set(0x5e2c22).multiplyScalar(0.9 + 0.25 * nz(p.x * 30, p.y * 30, p.z * 30)).lerp(OIL, 0.55 * ksm(0, 0.7, nz2(p.x * 9, p.y * 8, 1))); return arr(_c); }, 16, T.cloth); }
      { const g = hang(0.55, -0.03, 0.036); at(g, T.cyl(COL(0x7e6a34)), T.paint, 0, 0, 0, 0.024, 0.02, 0.024, Math.PI / 2, 0, 0); at(g, T.cyl(DARK), metal, 0, 0, 0.012, 0.014, 0.003, 0.014, Math.PI / 2, 0, 0); at(g, box(DARK), metal, 0.021, -0.017, 0, 0.012, 0.014, 0.016); at(g, H2, T.hide, 0, 0.032, -0.006, 0.026, 0.03, 0.012); } }

    // ======== the arms: the sleeves rolled up over the elbows, the forearms bare, a strap on one wrist, cuffed gloves
    const upF = (u, v) => { const a = (u - 0.5) * TAU, r = (0.0595 - 0.005 * v + 0.0035 * ksm(0.1, 0.4, v) * Math.sin(a * 4 + v * 6 + 0.6) + 0.003 * Math.sin(v * 26 + 2 * Math.sin(a + 1)) * ksm(0.4, 0.95, v)) * Math.sqrt(1 - Math.pow(1 - Math.min(1, v / 0.26 + 0.02), 2)); return [0.001 + r * Math.cos(a), 0.045 - 0.259 * v - 0.012 * ksm(0.35, 0, v) * Math.cos(a), r * Math.sin(a)]; };
    const roF = (u, v) => { const a = (u - 0.5) * TAU, t = v * 3, k = t - Math.floor(Math.min(2.999, t)), l = Math.floor(Math.min(2.999, t)), r = 0.0562 - 0.002 * l + 0.0058 * Math.pow(Math.sin(Math.PI * k), 0.55) + 0.0016 * Math.sin(a * 5 + l * 2) + 0.002 * Math.sin(a * 2 + l); return [0.001 + r * Math.cos(a), -0.196 - 0.056 * v + 0.004 * Math.sin(a * 2 + 1 + l), r * Math.sin(a)]; };
    const SK = COL(MEN.of('engineer').skin).multiplyScalar(0.62), skin = (p, n, k) => { const e = nz2(p.x * 3, p.y * 2, p.z * 3); _c.copy(SK).multiplyScalar(0.94 + 0.07 * e).lerp(OIL, 0.12 + 0.22 * ksm(0.1, 0.8, nz2(p.x * 0.9 + 2, p.y * 0.8 + 1, p.z * 0.9))); return arr(_c, k); };
    const R1 = [[0, 0.004], [0.06, 0.028], [0.13, 0.0395], [0.2, 0.0412], [0.36, 0.0435], [0.55, 0.04], [0.75, 0.033], [0.9, 0.0295], [1, 0.029]];
    const foF = (u, v) => { const a = (u - 0.5) * TAU, y = 0.045 - 0.335 * v, r = tab(R1, v) + 0.0022 * bump(v - 0.36, 0.16) * Math.cos(a * 2 + 0.6); return [r * 0.95 * Math.cos(a), y, r * 1.04 * Math.sin(a) + 0.002]; };
    const cuF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.0445 + 0.008 * ksm(0.6, 0, v) - 0.004 * v + 0.0012 * Math.sin(a * 3 + 1); return [r * 0.92 * Math.cos(a), -0.215 - 0.084 * v, r * Math.sin(a)]; };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0)), GL = T.lea(COL(0x7a5a34), { oil: 0.6 });
    for (let i = 0; i < 2; i++) {
      sheet(gS[i], 'up', upF, { nu: 30, vs: KC.ends(18, 0.6, 'lo'), closedU: true, tile: T6, col: (u, v, p, n) => col(p, n, 0.03, 1) });
      sheet(gS[i], 'roll', roF, { nu: 30, nv: 21, closedU: true, th: 0.004, rim: 0.014, tile: T6, col: (u, v, p, n) => { const c = col(p, n, 0.02, 1.22 - 0.55 * bump((v * 3) % 1, 0.12) - 0.55 * bump((v * 3) % 1 - 1, 0.12)); return c; } });
      sheet(gS[i], 'arm', (u, v) => { const a = (u - 0.5) * TAU, r = 0.0415 - 0.002 * v; return [r * Math.cos(a), -0.225 - 0.08 * v, r * Math.sin(a)]; }, { nu: 22, nv: 5, closedU: true, tile: [0.12, 0.12], col: (u, v, p, n) => skin(p, n, 1 - 0.55 * ksm(0.7, 0.2, v)) }, T.skin);
      sheet(gE[i], 'fo', foF, { nu: 26, nv: 22, closedU: true, tile: [0.12, 0.12], col: (u, v, p, n) => skin(p, n, 1) }, T.skin);
      sheet(gE[i], 'cuff', cuF, { nu: 26, nv: 8, closedU: true, th: 0.0035, inner: 'full', tile: [0.09, 0.09], col: (u, v, p) => GL(p, Math.min(v * 1.5, 1)) }, T.hide);
      T.band(gE[i], 'cst', () => (t) => { const q = KC.at(cuF, t, 0.12); return { p: q.p, n: q.n }; }, 0.0022, 0.0009, 90, { us: [0, 1], col: T.stitch(45) }, matte);
    }

    goggles(T, cls, { y: 0.2, yb: 0.146, a0: 0.6, sw: 0.02, tilt: 0.55, dx: 0.0315, dz: 0.02, turn: 0.2, w: 0.0245, h: 0.0245, round: 2, deep: 0.022, rim: 0.0042, metal: BRASS, glass: COL(0x16302a), strap: COL(0x54402a), pad: COL(0x3a2a1e), cups: 1 });
    const gH = J.dressed[J.dressed.length - 1];

    // ======== the box on the back: a wooden case bound in iron, open at the top, full of parts: pipes, a gear, a spring, a coil of copper wire, a
    // rolled plan; a drawer below, a can and a spool strapped to its sides
    const pk = new THREE.Group(); pk.position.z = -0.146; Ch.add(pk); J.dressed.push(pk);
    { const W = 0.31, H0 = 0.33, D = 0.15, Y = 0.245, Z = -0.028 - D / 2, WD = COL(0x6a4c2e), GN = COL(0x4a5646), L = T.lea(COL(0x4a3020));
      T.carve(pk, 'pad', (x, y, z) => { const qx = Math.abs(x) - 0.11, qy = Math.abs(y - Y) - 0.13, qz = Math.abs(z + 0.012) - 0.006; const c = Math.abs(((y - Y) / 0.07 + 20) % 1 - 0.5); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.012 + 0.004 * bump(c, 0.12); }, [-0.14, 0.09, -0.04], [0.14, 0.4, 0.014], 0.0095, (p) => L(p, 0.5), 9);
      // the boards: painted green once, bare where they are rubbed; each a sheet fine enough to carry its wear
      const board = (key, o, ux, uy, w, h, th, seed) => { const N = V3().crossVectors(ux, uy), nb = Math.max(1, Math.round(h / 0.085)); sheet(pk, 'bd' + key, (u, v) => { const g = 0.0022 * bump(((v * nb) % 1) - (v * nb % 1 > 0.5 ? 1 : 0), 0.06) * (v > 0.02 && v < 0.98 ? 1 : 0), p = o.clone().addScaledVector(ux, (u - 0.5) * w).addScaledVector(uy, (v - 0.5) * h).addScaledVector(N, -g); return p.toArray(); }, { nu: Math.round(w / 0.014), nv: Math.round(h / 0.0095), th, inner: 'full', inCol: 0.45, tile: [0.12, 0.12], col: (u, v, p) => { const a = p.dot(ux), b = p.dot(uy), gr = nz(a * 3 + seed, b * 60, 1) * 0.5 + nz(a * 9, b * 130 + seed, 2) * 0.5, e = Math.min(u, 1 - u, v, 1 - v), bare = ksm(0.2, 0.55, nz2(a * 7 + seed, b * 8, 3) + 0.4 * gr + 0.5 * bump(e, 0.05)); _c.copy(GN).multiplyScalar(0.92 + 0.12 * gr).lerp(COL(0x5c4a34).multiplyScalar(0.85 + 0.3 * gr), bare * 0.85); const s = v * nb % 1; _c.multiplyScalar(1 - 0.6 * (bump(s, 0.05) + bump(s - 1, 0.05)) * (v > 0.02 && v < 0.98 ? 1 : 0)).lerp(OIL, 0.4 * ksm(0.3, 0.8, nz2(a * 4, b * 4 + seed, 7))); return arr(_c); } }, T.paint); };
      const X = V3(1, 0, 0), U = V3(0, 1, 0), F = V3(0, 0, 1), nX = V3(-1, 0, 0), nF = V3(0, 0, -1);
      board('b', V3(0, Y, Z - D / 2), nX, U, W, H0, 0.012, 1); board('f', V3(0, Y, Z + D / 2), X, U, W, H0, 0.012, 2); board('r', V3(W / 2, Y, Z), nF, U, D, H0, 0.012, 3); board('l', V3(-W / 2, Y, Z), F, U, D, H0, 0.012, 4);
      at(pk, box(WD), matte, 0, Y - H0 / 2 + 0.008, Z, W - 0.01, 0.014, D - 0.01); at(pk, box(COL(0x15110d)), matte, 0, Y + H0 / 2 - 0.055, Z, W - 0.022, 0.01, D - 0.022);
      // iron at its edges and corners, rivets; a drawer with a ring at the bottom
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { at(pk, box(DARK), T.iron, sx * (W / 2 + 0.0005), Y, Z + sz * (D / 2 + 0.0005), 0.014, H0 + 0.006, 0.014); for (const y of [-0.13, 0, 0.13]) at(pk, T.ball(STEEL), metal, sx * (W / 2 + 0.0015), Y + y, Z + sz * (D / 2 + 0.008), 0.0036, 0.0036, 0.0025); }
      for (const y of [-H0 / 2 + 0.008, H0 / 2 - 0.006]) { for (const sz of [-1, 1]) at(pk, box(DARK), T.iron, 0, Y + y, Z + sz * (D / 2 + 0.0015), W + 0.012, 0.018, 0.006); for (const sx of [-1, 1]) at(pk, box(DARK), T.iron, sx * (W / 2 + 0.0015), Y + y, Z, 0.006, 0.018, D + 0.006); }
      for (const x of [-0.068, 0.068]) { at(pk, box(COL(0x59462c)), T.paint, x, Y - 0.105, Z - D / 2 - 0.003, 0.118, 0.066, 0.008); at(pk, T.ring(BRASS, 0.17), metal, x, Y - 0.112, Z - D / 2 - 0.01, 0.011); at(pk, box(BRASS), metal, x, Y - 0.099, Z - D / 2 - 0.0085, 0.018, 0.01, 0.004); }
      // (a strap of leather over the front with its buckle)
      for (const x of [-0.085, 0.085]) { at(pk, box(COL(0x4e3220)), T.hide, x, Y + 0.045, Z - D / 2 - 0.006, 0.026, 0.2, 0.006); at(pk, box(BRASS), metal, x, Y + 0.0, Z - D / 2 - 0.0105, 0.034, 0.024, 0.004); at(pk, box(LEAD), T.hide, x, Y + 0.0, Z - D / 2 - 0.0115, 0.022, 0.014, 0.004); }
      // ---- the parts standing out of it
      const top = Y + H0 / 2; const pipe = (x, z, r, h, c, lx, lz) => { const g = new THREE.Group(); g.position.set(x, top - 0.06, z); g.rotation.set(lx || 0, 0, lz || 0); pk.add(g); at(g, T.cyl(c), metal, 0, h / 2, 0, r, h, r); at(g, T.cyl(c), metal, 0, h - 0.008, 0, r * 1.3, 0.018, r * 1.3); at(g, T.cyl(OIL), matte, 0, h + 0.0012, 0, r * 0.8, 0.0016, r * 0.8); return g; };
      pipe(-0.115, Z + 0.03, 0.013, 0.2, COPPER, 0.05, 0.09); pipe(-0.085, Z + 0.038, 0.0095, 0.155, STEEL, 0.02, -0.05); pipe(-0.12, Z - 0.02, 0.0085, 0.13, DARK, -0.1, 0.16);
      { const g = new THREE.Group(); g.position.set(0.045, top + 0.012, Z - 0.022); g.rotation.set(-0.12, 0.25, 0.3); pk.add(g); const gear = KC.memo('k2:gear', () => { const s = new THREE.Shape(), n = 14; for (let i = 0; i < n * 4; i++) { const a = (i + 0.5) / (n * 4) * TAU, r = i % 4 < 2 ? 0.066 : 0.054; if (i) s.lineTo(r * Math.cos(a), r * Math.sin(a)); else s.moveTo(r * Math.cos(a), r * Math.sin(a)); } s.closePath(); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, h = new THREE.Path(); h.absarc(0.033 * Math.cos(a), 0.033 * Math.sin(a), 0.0105, 0, TAU); s.holes.push(h); } return KC.tint(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0018, bevelSegments: 1, curveSegments: 10 }), arr(STEEL, 0.8)); }); at(g, gear, T.iron, 0, 0, -0.006, 1); at(g, T.cyl(DARK), metal, 0, 0, 0, 0.014, 0.03, 0.014, Math.PI / 2, 0, 0); }
      { const P = []; for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * TAU * 7; P.push([-0.03 + 0.017 * Math.cos(a), top - 0.05 + 0.12 * t, Z - 0.03 + 0.017 * Math.sin(a)]); } T.tube(pk, 'spring', P, 0.0028, STEEL, metal, 72); }
      { const g = new THREE.Group(); g.position.set(0.098, top - 0.03, Z + 0.036); g.rotation.set(0.1, 0, -0.14); pk.add(g); const c = COL(0xb8ab88); at(g, T.cyl(c), T.cloth, 0, 0.075, 0, 0.019, 0.21, 0.019); at(g, T.cyl(COL(0x6a604a)), matte, 0, 0.181, 0, 0.013, 0.002, 0.013); at(g, T.cyl(COL(0x7c3426)), matte, 0, 0.09, 0, 0.0198, 0.012, 0.0198); }
      { at(pk, T.ring(COPPER, 0.3), metal, 0.0, top + 0.004, Z + 0.036, 0.036, 0.036, 0.036, 1.1, 0, 0.4); }
      // (on its sides: an oil can on the right, a spool of wire on the left)
      { const x = W / 2 + 0.036; at(pk, T.cyl(COL(0x5c3226)), T.paint, x, Y - 0.05, Z, 0.034, 0.11, 0.034); at(pk, T.dome(COL(0x5c3226)), T.paint, x, Y + 0.005, Z, 0.034, 0.022, 0.034); at(pk, T.cyl(BRASS), metal, x, Y + 0.034, Z, 0.008, 0.02, 0.008); T.tube(pk, 'spout', [[x, Y + 0.04, Z], [x + 0.004, Y + 0.07, Z], [x + 0.014, Y + 0.1, Z - 0.006], [x + 0.03, Y + 0.122, Z - 0.012]], 0.0032, STEEL, metal, 14); at(pk, T.cyl(COL(0x4e3220)), T.hide, x, Y - 0.05, Z, 0.0352, 0.02, 0.0352); at(pk, box(COL(0x4e3220)), T.hide, W / 2 + 0.004, Y - 0.05, Z, 0.006, 0.02, 0.08); }
      { const x = -W / 2 - 0.026, z = Z; for (const [dx, r, h, c, m] of [[0, 0.03, 0.03, COPPER, metal], [0.018, 0.046, 0.005, WD, matte], [-0.018, 0.046, 0.005, WD, matte], [0, 0.009, 0.048, DARK, metal]]) at(pk, T.cyl(c), m, x + dx, Y + 0.02, z, r, h, r, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) { const o = at(pk, T.ring(COPPER, 0.09), metal, x - 0.0125 + i * 0.005, Y + 0.02, z, 0.0305); o.rotation.y = Math.PI / 2; } } }
    const shoulder = (s) => [[2.5, 0.55], [2.5, 0.68], [2.4, 0.79], [2.05, 0.87], [1.57, 0.888], [1.12, 0.87], [0.9, 0.81], [0.84, 0.72], [0.86, 0.62], [0.95, 0.5], [1.12, 0.4], [1.4, 0.33], [1.8, 0.29], [2.2, 0.27], [2.5, 0.26]].map(([a, v]) => B.on(s * a, v, 0.008));
    for (const s of [-1, 1]) { strap(gC, 'ps' + s, () => shoulder(s), 0.046, 80, { c: COL(0x4a2e1c), th: 0.005 }); const q = B.on(s * 0.85, 0.66, 0.016); T.buckle(gC, q.p, q.n, 0.05, 0.034, 0.1 * s, STEEL); }
    J.engPack = pk;
    hideSuit(J);
    KC.merge(J, [gC], 'k2:enC'); KC.merge(J, [gB], 'k2:enB'); KC.merge(J, [gH], 'k2:enH');
    gS.forEach((g) => KC.merge(J, [g], 'k2:enS')); gE.forEach((g) => KC.merge(J, [g], 'k2:enE')); gT.forEach((g) => KC.merge(J, [g], 'k2:enT')); gK.forEach((g) => KC.merge(J, [g], 'k2:enK'));
    packMerge(J, pk, 'k2:enP');
    strapped(T, pk, [-1, 1].map((s) => ({ key: 'a' + s, w: 0.046, c: COL(0x4a2e1c), pts: shoulder(s) })), cls);
  }
  AV.engPack = (J) => (J && J.dressCls === 'engineer' && J.engPack) || null;
  AV.DRESS.engineer = dressEngineer;
  // (the same tools for the figures of another file: classlook3.js)
  AV.KT = { tools, trunkOf, CHEST, HIPS, trousers, boots, goggles, headAt, hideSuit, tab, ksm, bump };
})();
