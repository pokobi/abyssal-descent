'use strict';
// The armour's pieces as they are worn (armorlook.js puts them on): made with the tools the classes' clothes are made with (classlook1.js
// AV.K1), laid out round the figure standing with every joint straight, in the pelvis' own frame. Under each set there is cloth in the
// class's own colour - a padded coat's sleeves, hose from the waist to the boot - so that no joint is bare; what is stiff goes with its
// bone, what is soft bends with the joints. Cloth armour is ties, pads and wrappings over the class's own clothes.
//   AL.P1[slot][mat](T): lays its parts into the workshop T; the surfaces' names are roles of armorlook.js (ROLE)
(function () {
  const AL = G.ArmorLook, AV = G.avatar; if (!AL || !AV || !AV.K1 || !AV.K1.trousers) return;
  const K1 = AV.K1, KC = AV.KC, { trunkOf, sleeveF, legF, foldAt, trousers, boots, pouch, girth, tab } = K1, nz2 = AV.B.nz2, TAU = Math.PI * 2, PI = Math.PI;
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), COL = (h) => new THREE.Color(h), arr = (c, k) => { k = k === undefined ? 1 : k; return [c.r * k, c.g * k, c.b * k]; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, ksm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bump = (x, w) => Math.exp(-(x / w) * (x / w)), frac = (x) => x - Math.floor(x), aOf = (u) => -(u - 0.5) * TAU;
  const ST = COL(0xa4a8ac), SD = COL(0x7c8084), BR = COL(0x9c7a3c), LE = COL(0x5e3f27), LD = COL(0x33241a), LX = COL(0x46301f), DY = COL(0xb9b3a7), GREY = COL(0xb4b0a8), SC = COL(0x8e8c84), LIN = COL(0x8a7c62), GRIME = COL(0x1c1814);
  const P = (AL.P1 = { chest: {}, legs: {}, hands: {}, feet: {} }), UPY = V3(0, 1, 0);
  const B2 = (T) => (m, g, w) => T.put('B', m, g, w), C2 = (T) => (m, g, w) => T.put('C', m, g, w === undefined ? T.W.trunk : w), two = (T, b, w) => (m, g) => T.pair(b, m, g, w);
  // how a skirt goes: with the pelvis at the belt, with the thighs lower down
  const skirtW = (p) => { const t = 0.92 * ksm(0.0, -0.22, p.y); return [[0, 1 - t], [9, t * ksm(0.05, -0.05, p.x)], [10, t * ksm(-0.05, 0.05, p.x)]]; };

  // ---- what they are cut from ----
  // a plate of iron: bright at its turned edge, dark beside it and in its hollows, rust where the wet stands. e: how far from an edge (0..1)
  function iron(T, put, f, o) {
    o = o || {}; const M = T.met(o.c || ST), k = o.k || 1;
    put('iron', T.sheet(f, { nu: o.nu || 22, nv: o.nv || 10, us: o.us, vs: o.vs, closedU: !!o.closed, th: o.th || 0.0045, rim: 0.01, inner: o.inner, inCol: 0.3, tile: [0.22, 0.22], flip: o.flip, hole: o.hole, col: (u, v, p, n) => {
      const e = Math.min(v, 1 - v, o.closed ? 1 : Math.min(u, 1 - u)), q = M(p, ksm(0.05, 0, e) * 0.9, k * (0.66 + 0.34 * ksm(0.02, 0.16, e < 0.05 ? 0.16 : e)) * (o.shade ? o.shade(u, v, p) : 1)), r = 0.5 * ksm(0.25, 0.9, nz2(p.x * 5 + 2, p.y * 4, p.z * 5) + 0.25 * ksm(0.12, 0.04, e));
      return [mix(q[0], 0.2, r), mix(q[1], 0.115, r), mix(q[2], 0.065, r)]; } }));
  }
  // a piece of thick leather: its edges dark and burnished, rubbed pale beside them, scuffed; a line of stitches inside the edge (st)
  function hide(T, put, f, o) {
    o = o || {}; const L = T.lea(o.c || LE), sc = o.st === undefined ? 1 : o.st;
    put(o.m || 'hide', T.sheet(f, { nu: o.nu || 16, nv: o.nv || 10, us: o.us, vs: o.vs, closedU: !!o.closed, th: o.th || 0.0055, rim: 0.012, inner: o.inner, inCol: 0.35, tile: [0.14, 0.14], flip: o.flip, hole: o.hole, col: (u, v, p) => {
      const e = Math.min(v, 1 - v, o.closed ? 1 : Math.min(u, 1 - u)), q = L(p, e * 1.4, (o.k || 1) * (0.9 + 0.3 * ksm(0.3, 0.9, nz2(p.x * 4, p.y * 5, p.z * 4 + 3))) * (o.shade ? o.shade(u, v, p) : 1)), t = bump(e - 0.075, 0.013) * 0.45 * sc; return q.map((x) => x * (1 - t)); } }));
  }
  const rivets = (T, put, L, r, c) => { for (const q of L) T.stud(put, q.p.clone().addScaledVector(q.n, 0.0008), q.n, r || 0.0046, c || BR); };
  // rings of iron, in relief; the picture goes round whole times
  function mail(T, put, f, o) {
    const g = T.sheet(f, { nu: o.nu, nv: o.nv, closedU: o.open ? false : true, us: o.us, th: 0.0035, inner: o.inner, inCol: 0.3, tile: [0.085, 0.085], col: (u, v, p, n) => { const k = 0.92 + 0.22 * nz2(p.x * 5, p.y * 4, p.z * 5), r = 0.45 * ksm(0.3, 0.9, nz2(p.x * 3 + 1, p.y * 3, p.z * 3)), b = (o.shade ? o.shade(u, v, p) : 1) * k; return [mix(SD.r * 1.25, 0.2, r) * b, mix(SD.g * 1.25, 0.12, r) * b, mix(SD.b * 1.25, 0.07, r) * b]; } });
    if (!o.open) { const U = g.attributes.uv; let m = 0; for (let i = 0; i < U.count; i++) m = Math.max(m, U.getX(i)); for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) * Math.max(1, Math.round(m)) / m); }
    put('mail', g);
  }
  // scales on leather, each row over the one below
  const scales = (T, put, f, o) => put('scale', T.sheet(f, { nu: o.nu, nv: o.nv, closedU: o.open ? false : true, us: o.us, th: 0.006, rim: 0.012, inner: o.inner, inCol: 0.3, hole: o.hole, tile: o.tile || [0.2, 0.18], col: (u, v, p) => { const k = (0.95 + 0.2 * nz2(p.x * 6, p.y * 5, p.z * 6)) * (o.shade ? o.shade(u, v, p) : 1); return arr(SC, k); } }));
  // quilted cloth; c: none - in the class's colour (role pquilt)
  const quilt = (T, put, f, o) => { const d = T.dye(o.c || GREY, { soil: 0.2, fade: 0.1 }); put(o.c ? 'quilt' : 'pquilt', T.sheet(f, { nu: o.nu, nv: o.nv, closedU: o.open ? false : true, us: o.us, th: 0.006, rim: 0.01, inner: o.inner, inCol: 0.4, edges: o.edges, tile: o.tile || [0.16, 0.2], col: (u, v, p, n) => d(p, n, o.dirt || 0, (o.k || 1) * (o.shade ? o.shade(u, v, p) : 1)) })); };
  // a binding sewn over an edge: dyed (the rarity's colour in it); L: its line
  const bind = (T, put, L, w, n, o) => { o = o || {}; put('trim', T.band(Array.isArray(L) ? T.along(L) : L, w, o.th || 0.003, n, { us: [0, 0.14, 0.5, 0.86, 1], crown: 0.0014, lift: o.lift || 0, tile: [0.1, 0.1], col: (u, v, p) => arr(DY, (u < 0.1 || u > 0.9 ? 0.62 : 1) * (0.92 + 0.14 * nz2(p.x * 8, p.y * 8, p.z * 8))) })); };
  const along = (f, a, b, n, off) => { const L = []; for (let i = 0; i <= n; i++) { const t = i / n, q = KC.at(f, typeof a === 'function' ? a(t) : mix(a[0], b[0], t), typeof a === 'function' ? b(t) : mix(a[1], b[1], t)); q.p.addScaledVector(q.n, off || 0); L.push(q); } return L; };
  const ringAt = (cx, y, cz, rx, rz, n, off) => { const L = []; for (let i = 0; i <= (n || 24); i++) { const a = i / (n || 24) * TAU, c = Math.cos(a), s = Math.sin(a); L.push({ p: V3(cx + (rx + (off || 0)) * c, y, cz + (rz + (off || 0)) * s), n: V3(c / rx, 0, s / rz).normalize() }); } return L; };
  const roll = (T, put, L, r, n, c) => put('iron', KC.tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L.map((q) => q.p)), n || 30, r, 6), arr(c || ST, 1.12)));

  // ---- what every set has under it ----
  // a man's trunk in a shirt, his sleeves to the wrist
  const MAN = [[0, 0.682, 0.05, 0.041, 0.071], [0.06, 0.65, 0.1, 0.068, 0.089], [0.13, 0.612, 0.153, 0.094, 0.104], [0.2, 0.566, 0.172, 0.116, 0.121], [0.3, 0.5, 0.174, 0.135, 0.134], [0.45, 0.4, 0.166, 0.137, 0.134], [0.62, 0.28, 0.151, 0.123, 0.12], [0.8, 0.15, 0.143, 0.112, 0.11], [0.9, 0.08, 0.149, 0.114, 0.114], [1, 0, 0.162, 0.118, 0.127]];
  const SLV = [[0, 0.048, 0.056], [0.18, 0.05, 0.056], [0.3, 0.047, 0.052], [0.5, 0.046, 0.05], [0.6, 0.045, 0.048], [0.9, 0.036, 0.04], [1, 0.035, 0.039]];
  function shirt(T, pad, k) {
    const C = C2(T), d = T.dye(GREY, { soil: 0.16, fade: 0.05, s: 5 }), F = trunkOf(MAN);
    C('pcloth', T.sheet((u, v) => F.surf(aOf(u), v), { nu: 36, nv: 16, closedU: true, tile: [0.2, 0.2], col: (u, v, p, n) => d(p, n, 0, 0.6) }));
    const f = sleeveF(T, { end: 0.565, k: pad ? 0.25 : 0.75, R: SLV, off: pad ? null : (a, v, b) => 0.004 * ksm(0.3, 0.36, b) * ksm(0.56, 0.5, b) }), A = two(T, 'S', T.W.arm);
    if (pad) quilt(T, A, f, { nu: 30, nv: 34, k: 0.95 * (k || 1), tile: [0.15, 0.2] });
    else A('limb', T.sheet(f, { nu: 30, nv: 36, closedU: true, th: 0.004, uv: (u, v) => [0.4 * u, (v * (0.0757 + 0.465) + 0.03) / 0.6], col: (u, v, p, n) => d(p, n, 0.06, 0.95 * (k || 1)) }));
    return f;
  }
  const LEGH = [[-0.86, 0.041, 0.046, 0.1, -0.014], [-0.74, 0.049, 0.055, 0.1, -0.011], [-0.6, 0.06, 0.067, 0.1, -0.008], [-0.49, 0.064, 0.07, 0.1, 0], [-0.38, 0.073, 0.081, 0.098, 0], [-0.27, 0.083, 0.092, 0.095, -0.002], [-0.18, 0.088, 0.098, 0.092, -0.003], [-0.1, 0.09, 0.101, 0.09, 0], [0.13, 0.09, 0.1, 0.088, 0]];
  function hose(T, k, o) {
    const d = T.dye(GREY, { soil: 0.2, fade: 0.05, s: 9 }), pair = T.pair; T.pair = (b, m, g, w) => pair(b, m === 'cloth' ? 'pcloth' : m, g, w);
    try { trousers(T, (p, n, e, q) => d(p, n, e, q * (k || 0.8)), Object.assign({ k: 0.55, y1: -0.86, R: LEGH }, o)); } finally { T.pair = pair; }
  }
  // the hips and below: what hangs there lies on this
  const HIP = [[0, 0.14, 0.158, 0.136, 0.13], [0.2, 0.05, 0.174, 0.141, 0.147], [0.5, -0.09, 0.2, 0.152, 0.172], [1, -0.36, 0.224, 0.18, 0.2]], WR = trunkOf(HIP, null, 0.94);
  function belt(T, y, w, c, o) {
    o = o || {}; const B = B2(T), F = o.F || WR, off = o.off || 0.01; T.strap(B, girth(F, y, off), w, 56, { c: c || LX, th: 0.005 });
    const q = F.y(0, y, off + 0.008); T.buckle(B, q.p, q.n, w * 1.05, w * 1.15, 0, o.b || BR);
    T.strap(B, [q, F.y(-0.14, y - 0.004, off + 0.007), F.y(-0.24, y - 0.03, off + 0.011), F.y(-0.27, y - 0.1, off + 0.014)], w * 0.62, 12, { c: c || LX });
    for (const a of [0.5, -0.62, 1.9, -1.9]) { const r = F.y(a, y, off + 0.006); B('hide', T.solid(T.slab(0.014, w * 1.22, 0.006, 0.001), arr(LD), r.p, T.lay(V3(r.n.x, 0, r.n.z)), 1)); }
  }
  // the edge of an armhole, seen from the side
  const armhole = (x, y, z) => !(Math.abs(x) > 0.09 && y > 0.4 && Math.hypot((Math.min(y, 0.64) - 0.55) / 0.098, z / 0.083) < 1), ID = new THREE.Matrix4();
  // (the shape cut along it)
  const armed = (T, put) => (m, g) => put(m, AL.cutGeo(g, ID, armhole, 'arm'));
  const holeLine = (F, s, off, pw) => { const Q = []; for (let i = 0; i <= 32; i++) { const t = i / 32 * TAU, y = Math.min(0.64, 0.55 + 0.1 * Math.cos(t)), z = 0.085 * Math.sin(t), v = F.vOf(y), p0 = F.surf(0, v), p1 = F.surf(PI, v), D = z > 0 ? p0[2] : -p1[2], c = clamp(z / D, -0.95, 0.95); Q.push(F.on(s * Math.acos(Math.sign(c) * Math.pow(Math.abs(c), 1 / (pw || 0.9))), v, off || 0.001)); } return Q; };
  // a cap over the shoulder, from the neck's side outward and down: ph0..ph1 the way down, R how big, a0 how far round
  const capOf = (T, ph0, ph1, R, a0) => (x, y) => { const ph = mix(ph0, ph1, y), a = (x - 0.5) * a0, cz = Math.sin(a), cx = Math.cos(a); return [T.sx - 0.052 + (0.052 + R * 0.98) * Math.sin(ph) * (0.35 + 0.65 * cx), T.sy - 0.034 + (0.034 + R * 0.76) * Math.cos(ph) * (0.42 + 0.58 * cx), 0.0885 * cz * (0.8 + 0.2 * Math.sin(ph)) * (R / 0.062)]; };
  // round an arm (d: m below the shoulder's joint) and round a leg (height y), closed or from a0 to a1 (0 out, a quarter ahead)
  const armF = (T, d0, d1, R, a0, a1) => (u, v) => { const a = a0 === undefined ? PI + TAU * u : mix(a0, a1, u), r = R(v, a); return [T.sx + r[0] * Math.cos(a), T.sy - mix(d0, d1, v), r[1] * Math.sin(a)]; };
  const legR = (y0, y1, R, a0, a1, off) => (u, v) => { const a = a0 === undefined ? PI + TAU * u : mix(a0, a1, u), y = mix(y0, y1, v), o = off ? off(a, v) : 0; return [0.1 + (tab(R, v, 1) + o) * Math.cos(a), y, tab(R, v, 3) + (tab(R, v, 2) + o) * Math.sin(a)]; };
  // (on the guard before, on the cloth behind it; bu: where its buckle is, full: on the guard all round)
  const strapLeg = (T, put, y, R, v, a0, a1, w, c, bu, full) => { const L = [], f = legR(y, y, R, a0, a1, () => 0.002); for (let i = 0; i <= 16; i++) { const t = i / 16, a = mix(a0, a1, t), q = f(t, v), k = full ? 0 : ksm(0.05, -0.45, Math.sin(a)); q[0] = mix(q[0], tab(LEGH, y, 3) + (tab(LEGH, y, 1) + 0.0045) * Math.cos(a), k); q[2] = mix(q[2], tab(LEGH, y, 4) + (tab(LEGH, y, 2) + 0.0045) * Math.sin(a), k); L.push({ p: V3(q[0], y, q[2]), n: V3(Math.cos(a), 0, Math.sin(a)) }); } T.strap(put, L, w, 18, { c: c || LD, plain: true }); if (bu) { const q = L[bu]; T.buckle(put, q.p.clone().addScaledVector(q.n, 0.007), q.n, w * 1.05, w * 1.3, 0, BR); } };

  // ======== the breast ========
  // plate: a cuirass with a ridge down its breast and a second plate over the belly, straps and buckles at its sides, a gorget; lames at the
  // waist over a skirt of mail, a plate hung on each thigh; pauldrons of three lames, the upper arm in plate
  P.chest.plate = (T) => {
    const C = C2(T), B = B2(T), Th = two(T, 'T'), S = two(T, 'S'), Bs = (m, g) => T.put('B', m, g, skirtW); shirt(T, true, 0.8);
    mail(T, C, (u, v) => { const a = aOf(u), c = Math.cos(a), k = Math.pow(v, 0.7); return [mix(0.06, 0.15, k) * Math.sin(a), 0.7 - 0.085 * v - 0.012 * c * v, (c > 0 ? mix(0.06, 0.104, k) : mix(0.068, 0.11, k)) * c]; }, { nu: 42, nv: 8 });
    const CR = [[0, 0.642, 0.126, 0.092, 0.108], [0.08, 0.622, 0.15, 0.108, 0.116], [0.18, 0.575, 0.172, 0.138, 0.134], [0.34, 0.485, 0.186, 0.168, 0.152], [0.52, 0.38, 0.181, 0.172, 0.151], [0.72, 0.26, 0.163, 0.151, 0.135], [0.88, 0.165, 0.154, 0.132, 0.126], [1, 0.115, 0.161, 0.135, 0.133]];
    const CU = trunkOf(CR, (a, v) => { a = Math.atan2(Math.sin(a), Math.cos(a)); return 0.013 * Math.pow(Math.max(0, Math.cos(a)), 26) * ksm(0.05, 0.3, v); }, 0.94);
    iron(T, armed(T, C), (u, v) => CU.surf(aOf(u), v), { nu: 76, nv: 34, closed: true, th: 0.005, shade: (u, v, p) => { const a = Math.abs(aOf(u)); return (1 - 0.5 * bump(a - 1.5, 0.018)) * (1 - 0.22 * bump(Math.abs(a - 0.06), 0.03) * ksm(0.1, 0.3, v)) * (0.86 + 0.14 * ksm(0.1, 0.3, v)); } });
    for (const s of [-1, 1]) roll(T, C, holeLine(CU, s, 0.001, 0.94), 0.0058, 46);
    // (over the belly, drawn up to a point; behind, over the small of the back)
    for (const bk of [0, 1]) { const top = (a) => (bk ? 0.3 - 0.05 * bump(a, 0.5) : 0.315 + 0.1 * Math.pow(Math.max(0, 1 - Math.abs(a) / 1.35), 1.6)), f = (x, y) => { const a = (0.5 - x) * 2.72, Y = mix(top(a), 0.118, y); return CU.y(bk ? PI + a : a, Y, 0.0055 + 0.002 * bump(y, 0.06)).p.toArray(); };
      iron(T, C, f, { nu: 30, nv: 12, k: 0.94, shade: (u, v) => 1 - 0.3 * bump(v - 0.14, 0.035) }); rivets(T, C, [0.08, 0.3, 0.5, 0.7, 0.92].map((x) => KC.at(f, x, 0.1)), 0.0052); }
    for (const s of [-1, 1]) for (const y of [0.345, 0.2]) { const L = []; for (let i = 0; i <= 8; i++) L.push(CU.y(s * mix(1.15, 1.98, i / 8), y, 0.008)); T.strap(C, L, 0.022, 12, { c: LX }); const q = L[3]; T.buckle(C, q.p.clone().addScaledVector(q.n, 0.007), q.n, 0.026, 0.028, 0, BR); }
    for (const s of [-1, 1]) { const L = []; for (let i = 0; i <= 8; i++) { const t = i / 8, z = mix(0.07, -0.07, t); L.push({ p: V3(s * (0.1 + 0.004 * Math.sin(t * PI)), 0.632 + 0.026 * Math.sin(t * PI), z), n: V3(s * 0.3, 1, (0.5 - t) * 1.5).normalize() }); } T.strap(C, L, 0.03, 14, { c: LX }); }
    for (const [y0, y1, r0, r1, k] of [[0.712, 0.668, 0.078, 0.092, 1], [0.678, 0.63, 0.094, 0.126, 0.92]]) { const f = (u, v) => { const a = aOf(u), c = Math.cos(a), r = mix(r0, r1, Math.pow(v, 0.8)); return [r * 1.02 * Math.sin(a), mix(y0, y1, v) - 0.014 * Math.max(0, c) * (0.4 + v * 0.6), r * (c > 0 ? 0.9 : 1.02) * c]; }; iron(T, C, f, { nu: 40, nv: 7, closed: true, k, inner: 'full' }); rivets(T, C, [0.2, 0.36, 0.64, 0.8].map((u) => KC.at(f, u, 0.72)), 0.0045); }
    // ---- below it
    for (let i = 0; i < 3; i++) { const y0 = 0.132 - i * 0.052, f = (u, v) => { const q = WR.y(aOf(u), y0 - 0.066 * v, 0.0085 + 0.0035 * (2 - i) + 0.006 * v); return [q.p.x, y0 - 0.066 * v, q.p.z]; }; iron(T, B, f, { nu: 46, nv: 5, closed: true, k: 0.95 - 0.03 * i, th: 0.004 }); rivets(T, B, [0.33, 0.67, 0.17, 0.83].map((u) => KC.at(f, u, 0.5)), 0.005); }
    mail(T, Bs, (u, v) => { const a = aOf(u), y = -0.02 - (0.245 + 0.012 * Math.sin(a * 12)) * v, q = WR.y(a, y, -0.006 + 0.01 * v + 0.007 * v * Math.sin(a * 9 + 1)); return [q.p.x, y, q.p.z]; }, { nu: 56, nv: 14, inner: 'full', shade: (u, v) => 0.7 + 0.3 * ksm(0, 0.3, v) });
    { const tf = (x, y) => { const a = 0.98 + (0.5 - x) * 1.22, w = 1 - 0.24 * Math.pow(y, 2.4) * Math.abs(2 * x - 1), Y = -0.046 - 0.205 * y - 0.024 * (1 - Math.pow(2 * x - 1, 2)) * y, q = WR.y(0.98 + (a - 0.98) * w, Y, 0.012 + 0.006 * y + 0.004 * bump(x - 0.5, 0.06)); return [q.p.x, Y, q.p.z]; };
      iron(T, Th, tf, { nu: 18, nv: 16, shade: (u, v) => 1 - 0.28 * bump(Math.abs(u - 0.5) - 0.24, 0.02) }); bind(T, Th, along(tf, (t) => mix(0.97, 0.03, t), (t) => 0.985, 14, -0.006), 0.018, 20);
      for (const x of [0.24, 0.76]) { const q = KC.at(tf, x, 0.05); T.strap(Th, [0.05, 0.02, -0.028].map((y, i) => ({ p: q.p.clone().addScaledVector(q.n, i === 2 ? 0.004 : 0.002).add(V3(0, y, 0)), n: q.n })), 0.021, 6, { c: LX, plain: true }); T.buckle(Th, q.p.clone().addScaledVector(q.n, 0.008).add(V3(0, -0.012, 0)), q.n, 0.025, 0.022, 0, BR); } }
    // ---- the shoulders
    { const c0 = capOf(T, -0.42, 0.98, 0.07, 2.8); iron(T, S, c0, { nu: 22, nv: 14, inner: 'full', shade: (u, v) => 1 - 0.25 * bump(v - 0.78, 0.02) }); iron(T, S, capOf(T, 0.9, 1.42, 0.0675, 2.7), { nu: 20, nv: 5, k: 0.92 }); iron(T, S, capOf(T, 1.34, 1.95, 0.065, 2.6), { nu: 20, nv: 5, k: 0.97 });
      roll(T, S, along(c0, [0.02, 0.965], [0.98, 0.965], 16), 0.0042, 24); rivets(T, S, [0.12, 0.31, 0.5, 0.69, 0.88].map((u) => KC.at(c0, u, 0.86)), 0.0056); { const q = KC.at(c0, 0.5, 0.52); S('iron', T.solid(T.G.ring(0.14, 18, 5), BR, q.p.clone().addScaledVector(q.n, 0.003), T.lay(q.n), [0.02, 0.02, 0.008])); S('iron', T.solid(T.G.dome, BR, q.p, new THREE.Quaternion().setFromUnitVectors(UPY, q.n), [0.0095, 0.006, 0.0095])); }
      iron(T, S, armF(T, 0.088, 0.262, (v) => [0.056 - 0.003 * v + 0.0025 * bump(v - 0.1, 0.05), 0.06 - 0.003 * v]), { nu: 24, nv: 10, closed: true, shade: (u, v) => (1 - 0.3 * bump(u - 0.27, 0.012)) * (1 - 0.3 * bump(v - 0.88, 0.02)) }); }
  };
  // chain: a shirt of mail to the thigh over a quilted coat, its weight taken by a broad belt; a round plate on the breast and the back held by
  // four straps, a pouch
  P.chest.chain = (T) => {
    const C = C2(T), B = B2(T), W = (p) => (p.y > 0.1 ? T.W.trunk(p) : skirtW(p)), Cm = (m, g) => T.put('C', m, g, W); shirt(T, true, 1);
    const R = [[0, 0.668, 0.078, 0.066, 0.085], [0.06, 0.642, 0.124, 0.088, 0.101], [0.12, 0.604, 0.163, 0.11, 0.117], [0.2, 0.55, 0.182, 0.134, 0.133], [0.28, 0.48, 0.186, 0.154, 0.147], [0.4, 0.38, 0.179, 0.157, 0.148], [0.52, 0.27, 0.171, 0.15, 0.142], [0.62, 0.175, 0.171, 0.148, 0.141], [0.68, 0.11, 0.16, 0.131, 0.13], [0.74, 0.05, 0.174, 0.138, 0.145], [0.86, -0.08, 0.204, 0.156, 0.176], [1, -0.27, 0.226, 0.18, 0.2]];
    const M = trunkOf(R, (a, v) => 0.0055 * Math.sin(a * 11 + 2 * Math.sin(a * 3)) * ksm(0.45, 0.6, v) * ksm(0.69, 0.64, v) + 0.012 * ksm(0.74, 1, v) * (0.6 * Math.sin(a * 9 + 1) + 0.4 * Math.sin(a * 14)) + 0.5 * foldAt('coat', 0.5 - a / TAU, v) * ksm(0.1, 0.2, v) * ksm(0.7, 0.6, v), 0.92);
    mail(T, Cm, (u, v) => { const q = M.surf(aOf(u), v); q[1] -= 0.012 * ksm(0.9, 1, v) * Math.sin(aOf(u) * 16); return q; }, { nu: 84, nv: 58, shade: (u, v) => (1 - 0.4 * bump(v - 0.68, 0.025)) * (1 - 0.25 * bump(v - 0.14, 0.04)) });
    // (the coat under it, seen at its hem and at the neck)
    const q2 = trunkOf([[0, -0.2, 0.205, 0.16, 0.18], [1, -0.335, 0.222, 0.178, 0.198]], (a, v) => 0.01 * Math.sin(a * 9 + 1) * v, 0.92), Bs = (m, g) => T.put('B', m, g, skirtW); quilt(T, Bs, (u, v) => q2.surf(aOf(u), v), { nu: 54, nv: 6, inner: 'full', dirt: 0.15, k: 1 }); bind(T, Bs, girth(q2, -0.327, 0.003, 54), 0.016, 60);
    quilt(T, C, (u, v) => { const a = aOf(u), c = Math.cos(a), q = Math.sin(v * PI); return [(0.075 - 0.006 * v + 0.006 * q) * Math.sin(a), 0.655 + (0.052 - 0.016 * Math.max(0, c)) * v, ((c > 0 ? 0.064 : 0.08) - 0.004 * v + 0.006 * q) * c]; }, { nu: 36, nv: 7, inner: 'full', tile: [0.08, 0.12] }); bind(T, C, ringAt(0, 0.699, -0.008, 0.07, 0.071, 30).map((q) => { q.p.y -= 0.014 * ksm(0, 0.06, q.p.z); return q; }), 0.012, 36);
    // the sleeves, to below the elbow, wide
    const s0 = sleeveF(T, { end: 0.365, k: 0.5, R: [[0, 0.056, 0.064], [0.3, 0.058, 0.064], [0.6, 0.058, 0.063], [1, 0.064, 0.07]], off: (a, v) => 0.004 * v * Math.sin(a * 5 + 1) }); mail(T, two(T, 'S', T.W.arm), s0, { nu: 30, nv: 26, inner: 'full', shade: (u, v) => 0.75 + 0.25 * ksm(0, 0.25, v) });
    bind(T, two(T, 'S', T.W.arm), along(s0, [0, 0.985], [1, 0.985], 20, 0.001), 0.014, 30);
    // the plate on the breast, and its like behind
    for (const bk of [0, 1]) { const o0 = M.y(bk ? PI : 0, 0.445, 0.006), q = T.lay(V3(0, o0.n.y * 0.3, o0.n.z)), at = (x, y, z) => V3(x, y, z).applyQuaternion(q).add(o0.p), r0 = bk ? 0.07 : 0.076;
      iron(T, C, (x, y) => { const a = x * TAU, r = r0 * y; return at(r * Math.cos(a), r * Math.sin(a), 0.016 * (1 - y * y) + 0.005 * bump(y - 0.72, 0.07)).toArray(); }, { nu: 30, nv: 9, closed: true, flip: false, shade: (u, v) => 1 - 0.35 * bump(v - 0.58, 0.05) - 0.2 * bump(v - 0.86, 0.03) }); C('iron', T.solid(T.G.dome, BR, at(0, 0, 0.014), new THREE.Quaternion().setFromUnitVectors(UPY, V3(0, 0, 1).applyQuaternion(q)), [0.017, 0.012, 0.017]));
      for (const sx of [-1, 1]) for (const up of [0, 1]) { const e = up ? [sx * 0.115, 0.628] : [sx * 1.45, 0.3], L = []; for (let i = 0; i <= 8; i++) { const t = i / 8; if (up) { const x = mix(sx * 0.05, e[0], t), y = mix(0.495, e[1], t), r = M.x(x, y, 0.005, !!bk); L.push(r); } else { const a = mix(sx * 0.34, e[0], t), y = mix(0.4, e[1], t); L.push(M.y(bk ? PI - a : a, y, 0.005)); } } T.strap(C, L, 0.022, 12, { c: LX }); const b = L[up ? 4 : 3]; T.buckle(C, b.p.clone().addScaledVector(b.n, 0.006), b.n, 0.026, 0.026, up ? sx * -0.5 : sx * 0.4, BR); } }
    for (const s of [-1, 1]) T.strap(C, [0, 1, 2, 3, 4].map((i) => { const t = i / 4, z = mix(0.092, -0.1, t); return { p: V3(s * 0.115, 0.632 + 0.024 * Math.sin(t * PI), z), n: V3(s * 0.4, 1, (0.5 - t) * 1.3).normalize() }; }), 0.022, 10, { c: LX });
    belt(T, 0.088, 0.046, LX, { off: 0.008 }); belt1(T, 0.05);
    { const q = WR.y(1.02, 0.035, 0.02); pouch(B, T, q, 0.085, 0.09, 0.04, LE, { up: 1, m: 'hide', strap: LD, fh: 0.045 }); }
  };
  // (a second strap, slung lower on one side)
  function belt1(T, y) { const B = B2(T); T.strap(B, girth(WR, (a) => y - 0.045 * Math.cos(a - 1) * 0.6, 0.0155), 0.024, 54, { c: LD }); }
  // scale: a shirt of scales under a yoke of leather, studded; strips of leather hang from its shoulders and from the belt
  P.chest.scale = (T) => {
    const C = C2(T), B = B2(T), Bs = (m, g) => T.put('B', m, g, skirtW), A = two(T, 'S', T.W.arm); shirt(T, false, 0.9);
    const R = [[0, 0.655, 0.1, 0.08, 0.098], [0.08, 0.624, 0.15, 0.102, 0.113], [0.2, 0.566, 0.178, 0.13, 0.131], [0.34, 0.485, 0.184, 0.154, 0.146], [0.52, 0.38, 0.177, 0.156, 0.146], [0.7, 0.26, 0.163, 0.143, 0.134], [0.84, 0.15, 0.158, 0.134, 0.128], [0.92, 0.08, 0.17, 0.138, 0.14], [1, -0.02, 0.19, 0.15, 0.162]], F = trunkOf(R, (a) => 0.006 * Math.pow(Math.max(0, Math.cos(a)), 18), 0.92);
    scales(T, armed(T, C), (u, v) => F.surf(aOf(u), v), { nu: 54, nv: 30, tile: [0.21, 0.19], shade: (u, v) => 1 - 0.3 * bump(v - 0.86, 0.04) });
    // the yoke: over the shoulders, its lower edge cut in three waves before and behind
    const yk = (u, v) => { const a = aOf(u), c = Math.cos(a), lo = 0.505 - 0.05 * Math.abs(c) + 0.016 * Math.cos(a * 6), y = mix(0.652, lo, v); return F.y(a, y, 0.006).p.toArray(); };
    hide(T, armed(T, C), yk, { nu: 60, nv: 12, closed: true, c: LE }); for (const bk of [0, 1]) rivets(T, C, [-0.2, -0.155, -0.11, -0.066, -0.022, 0.022, 0.066, 0.11, 0.155, 0.2].map((x) => KC.at(yk, frac(bk ? x * 0.72 : 0.5 + x * 0.72), 0.86)), 0.0062);
    for (const s of [-1, 1]) bind(T, C, holeLine(F, s, 0.006, 0.92), 0.018, 46);
    hide(T, C, (u, v) => { const a = aOf(u), c = Math.cos(a); return [(0.084 - 0.01 * v) * Math.sin(a), 0.648 + (0.056 - 0.02 * Math.max(0, c)) * v, ((c > 0 ? 0.072 : 0.086) - 0.006 * v) * c]; }, { nu: 34, nv: 5, closed: true, c: LX, inner: 'full' });
    // (down the front, a strip of leather closed with three buckles)
    { const L = []; for (let i = 0; i <= 10; i++) L.push(F.y(0, mix(0.45, 0.11, i / 10), 0.005)); T.strap(C, L, 0.036, 22, { c: LX }); for (const y of [0.4, 0.3, 0.2]) { T.strap(C, [-0.34, -0.17, 0, 0.17, 0.34].map((a) => F.y(a, y, 0.01)), 0.021, 8, { c: LD }); const q = F.y(0.02, y, 0.017); T.buckle(C, q.p, q.n, 0.027, 0.027, 0, BR); } }
    // the shoulders: scales to the middle of the upper arm, and strips below them
    const s0 = sleeveF(T, { end: 0.185, k: 0, R: [[0, 0.056, 0.07], [0.3, 0.066, 0.072], [0.6, 0.066, 0.07], [1, 0.069, 0.073]] }); scales(T, A, s0, { nu: 26, nv: 14, tile: [0.14, 0.13], inner: 'full' }); bind(T, A, along(s0, [0, 0.97], [1, 0.97], 20, 0.002), 0.015, 30);
    { const c = capOf(T, -0.38, 0.8, 0.0735, 2.6); hide(T, two(T, 'S'), c, { nu: 20, nv: 10, c: LE, inner: 'full' }); rivets(T, two(T, 'S'), [0.1, 0.3, 0.5, 0.7, 0.9].map((u) => KC.at(c, u, 0.88)), 0.0055); }
    for (let i = 0; i < 9; i++) strip(T, A, (x, y) => { const a = (i + 0.5) / 9 * TAU + (x - 0.5) * 0.62, r = 0.063 + 0.005 * y, d = 0.17 + 0.115 * y; return [T.sx + r * Math.cos(a), T.sy - d, r * 1.06 * Math.sin(a)]; }, i);
    // the belt and two rows of strips, the lower the longer
    for (const [n, len, o, k] of [[13, 0.33, 0.004, 0.85], [14, 0.2, 0.013, 1]]) for (let i = 0; i < n; i++) { const am = (i + (n & 1 ? 0 : 0.5)) / n * TAU; strip(T, Bs, (x, y) => { const a = am + (0.5 - x) * TAU / n * 0.96, Y = 0.07 - len * y, q = WR.y(a, Y, o + 0.0012 * Math.sin(i * 2.4) * y); return [q.p.x, Y, q.p.z]; }, i, k, n); }
    belt(T, 0.082, 0.05, LX, { off: 0.018 });
  };
  // a strip of thick leather hanging free, an iron end on it and a stud
  function strip(T, put, f, i, k) {
    const c = T.lea(i % 3 ? LE : LX); put('hide', T.sheet(f, { us: [0, 0.14, 0.5, 0.86, 1], vs: [0, 0.25, 0.5, 0.75, 0.93, 1], th: 0.005, rim: 0, inner: 'full', inCol: 0.4, tile: [0.14, 0.14], col: (u, v, p) => c(p, Math.min(u, 1 - u) * 1.4, (k || 1) * (1 - 0.3 * bump(Math.min(u, 1 - u) - 0.16, 0.03))) }));
    const g = (x, y) => f(x, mix(0.84, 1.01, y)), e = T.sheet((x, y) => { const q = KC.at(g, x, y); return q.p.addScaledVector(q.n, 0.004).toArray(); }, { us: [0, 0.14, 0.5, 0.86, 1], vs: [0, 0.5, 1], th: 0.004, tile: [0.2, 0.2], col: (u, v, p) => arr(ST, 0.75 + 0.25 * Math.abs(v - 0.5)) }); put('iron', e); rivets(T, put, [KC.at(f, 0.5, 0.45)], 0.0052);
  }
  // leather: a coat of boiled leather, its front lapped over and buckled down the side, seams sewn twice; three lames on each shoulder, a skirt
  // of broad panels, a belt with a pouch
  P.chest.leather = (T) => {
    const C = C2(T), B = B2(T), S = two(T, 'S'), Bs = (m, g) => T.put('B', m, g, skirtW); shirt(T, false, 1);
    const R = [[0, 0.655, 0.1, 0.08, 0.098], [0.08, 0.624, 0.15, 0.102, 0.113], [0.2, 0.566, 0.178, 0.13, 0.131], [0.34, 0.485, 0.184, 0.153, 0.145], [0.52, 0.38, 0.175, 0.153, 0.143], [0.72, 0.26, 0.159, 0.137, 0.13], [0.88, 0.155, 0.153, 0.127, 0.123], [1, 0.07, 0.17, 0.136, 0.14]];
    const F = trunkOf(R, (a, v) => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return 0.006 * bump(d - 0.55, 0.3) * bump(v - 0.34, 0.12) - 0.004 * bump(d, 0.12) * bump(v - 0.4, 0.2) + 0.35 * foldAt('coat', 0.5 - a / TAU, 0.05 + 0.75 * v) * ksm(0.55, 0.75, v); }, 0.92);
    hide(T, armed(T, C), (u, v) => F.surf(aOf(u), v), { nu: 58, nv: 32, closed: true, c: LX });
    // (the front, one piece lapped far over to the right side)
    const fr = (x, y) => { const a = mix(1.36, -0.5 - 0.12 * ksm(0.5, 1, y), x), yt = 0.63 - 0.05 * bump(a, 0.45) - 0.115 * ksm(0.75, 1.25, a), Y = mix(yt, 0.085, y); return F.y(a, Y, 0.0065).p.toArray(); };
    hide(T, C, fr, { nu: 26, nv: 26, c: LE, th: 0.006, shade: (u, v, p) => 1 - 0.3 * bump(p.y - 0.33, 0.004) }); rivets(T, C, [0.1, 0.24, 0.38, 0.52, 0.66, 0.8, 0.93].map((v) => KC.at(fr, 0.955, v)), 0.005);
    // (a darker piece sewn over the breast, its foot cut to a point; two seams from it down to the belt)
    const yk = (x, y) => { const a = mix(1.2, -0.5, x), d = a - 0.2, yt = 0.618 - 0.05 * bump(a, 0.45) - 0.115 * ksm(0.75, 1.25, a), yb = 0.447 + 0.03 * Math.pow(Math.abs(d), 1.3) + 0.012 * bump(Math.abs(d) - 0.42, 0.16); return F.y(a, mix(yt, Math.min(yb, yt - 0.01), y), 0.0108).p.toArray(); };
    hide(T, C, yk, { nu: 26, nv: 8, c: LX, th: 0.004, k: 0.9 }); rivets(T, C, [0.1, 0.24, 0.38, 0.52, 0.66, 0.8].map((u) => KC.at(yk, u, 0.91)), 0.0045);
    for (const a of [0.68, -0.14]) { const L = []; for (let i = 0; i <= 8; i++) L.push(F.y(a * (1 - 0.14 * i / 8), mix(0.462, 0.085, i / 8), 0.0092)); T.strap(C, L, 0.02, 24, { c: LD }); }
    for (const y of [0.53, 0.42, 0.31, 0.2]) { const L = []; for (let i = 0; i <= 8; i++) L.push(F.y(mix(-0.12, -1.08, i / 8), y - 0.01 * i / 8, mix(0.0135, 0.007, ksm(0.3, 0.6, i / 8)))); T.strap(C, L, 0.022, 12, { c: LD }); const q = L[5]; T.buckle(C, q.p.clone().addScaledVector(q.n, 0.007), q.n, 0.028, 0.028, 0, BR); }
    // (seams down the sides and the back: a welt with a row of stitches at each side)
    for (const a of [PI, 1.62, -1.62, PI - 0.62, PI + 0.62]) { const L = [], y0 = Math.abs(Math.sin(a)) > 0.9 ? 0.43 : 0.6; for (let i = 0; i <= 10; i++) L.push(F.y(a, mix(y0, 0.085, i / 10), 0.004)); T.strap(C, L, a === PI ? 0.034 : 0.018, 24, { c: a === PI ? LE : LD }); }
    for (const s of [-1, 1]) bind(T, C, holeLine(F, s, 0.005, 0.92), 0.016, 44);
    hide(T, C, (u, v) => { const a = aOf(u), c = Math.cos(a), q = Math.sin(v * PI); return [(0.082 - 0.008 * v + 0.003 * q) * Math.sin(a), 0.645 + (0.062 - 0.026 * Math.max(0, c)) * v, ((c > 0 ? 0.072 : 0.086) - 0.005 * v + 0.003 * q) * c]; }, { nu: 34, nv: 6, closed: true, c: LE, inner: 'full' }); bind(T, C, ringAt(0, 0.703, -0.008, 0.0755, 0.0755, 30).map((q) => { q.p.y -= 0.024 * ksm(-0.01, 0.065, q.p.z); return q; }), 0.01, 36);
    // the shoulders
    [[-0.38, 0.86, 0.067, 2.5, 12, LE], [0.72, 1.3, 0.066, 2.5, 6, LX], [1.14, 1.72, 0.065, 2.4, 6, LE]].forEach(([p0, p1, r, a0, nv, c], i) => { const f = capOf(T, p0, p1, r - i * 0.001, a0); hide(T, S, f, { nu: 20, nv, c, inner: i ? undefined : 'full', th: 0.006 }); rivets(T, S, [0.1, 0.5, 0.9].map((u) => KC.at(f, u, i ? 0.62 : 0.86)), 0.0054); });
    { const L = ringAt(T.sx, T.sy - 0.2, 0, 0.053, 0.057, 20, 0.001); T.strap(S, L, 0.02, 20, { c: LD, plain: true }); T.buckle(S, L[2].p.clone().addScaledVector(L[2].n, 0.006), L[2].n, 0.022, 0.026, 0, BR); }
    // the skirt: seven panels, those at the sides over those before and behind
    [[0, 0.34, 0.31, 0.002], [PI - 0.42, 0.46, 0.28, 0.002], [PI + 0.42, 0.46, 0.28, 0.006], [0.72, 0.48, 0.3, 0.009], [-0.72, 0.48, 0.3, 0.009], [1.68, 0.52, 0.27, 0.014], [-1.68, 0.52, 0.27, 0.014]].forEach(([am, hw, len, o], i) => { const f = (x, y) => { const a = am + (0.5 - x) * 2 * hw * (1 - 0.1 * y), Y = 0.085 - (len + 0.085) * y + 0.02 * Math.pow(2 * x - 1, 2) * ksm(0.6, 1, y), q = WR.y(a, Y, o + 0.006 * y * y); return [q.p.x, Y, q.p.z]; }; hide(T, Bs, f, { nu: 9, nv: 12, c: i % 2 ? LE : LX, inner: 'full', k: i ? 1 : 0.85 }); rivets(T, Bs, [[0.12, 0.93], [0.88, 0.93], [0.5, 0.95]].map(([x, y]) => KC.at(f, x, y)), 0.005); });
    belt(T, 0.088, 0.05, LD, { off: 0.02 }); { const q = WR.y(1.0, 0.03, 0.03); pouch(B, T, q, 0.09, 0.1, 0.042, LE, { up: 1, m: 'hide', strap: LD, fh: 0.05 }); } { const q = WR.y(-1.05, 0.035, 0.028); pouch(B, T, q, 0.06, 0.075, 0.032, LX, { up: 1, m: 'hide', strap: LD, fh: 0.04 }); }
  };
  // cloth: a quilted pad on each shoulder, tied round the arm with a dyed band, its ends hanging
  P.chest.cloth = (T) => {
    const S = two(T, 'S'); [[-0.3, 1.0, 0.0735, 2.3], [0.86, 1.6, 0.0715, 2.3]].forEach(([a, b, r, w], i) => { const f = capOf(T, a, b, r, w); quilt(T, S, f, { nu: 20, nv: i ? 7 : 12, open: true, inner: 'full', c: LIN, tile: [0.1, 0.12] }); bind(T, S, along(f, [0.02, 0.97], [0.98, 0.97], 14, 0.002), 0.014, 22); });
    tie(T, S, ringAt(T.sx, T.sy - 0.205, 0, 0.066, 0.07, 22), 0.03, 3);
  };
  // a band tied round something, knotted, two ends hanging from the knot; i: where on the ring the knot is
  function tie(T, put, L, w, i) {
    bind(T, put, L, w, 30, { th: 0.004 }); bind(T, put, L.map((q) => ({ p: q.p.clone().addScaledVector(q.n, 0.002).add(V3(0, 0.008 * Math.sin(q.n.x * 3), 0)), n: q.n })), w * 0.6, 30);
    const q = L[i], X = V3().crossVectors(UPY, q.n).normalize(), k = q.p.clone().addScaledVector(q.n, 0.008); put('trim', T.solid(T.slab(0.022, 0.024, 0.016, 0.004), arr(DY, 0.95), k, T.lay(q.n, 0.2), 1));
    for (const s of [-1, 1]) put('trim', T.sheet((x, y) => k.clone().addScaledVector(X, s * (0.006 + 0.016 * y) + (x - 0.5) * 0.02).addScaledVector(q.n, -0.002 + 0.006 * Math.sin(y * 5 + s)).add(V3(0, -(0.085 + 0.02 * s) * y, 0)).toArray(), { us: [0, 0.5, 1], nv: 7, th: 0.002, inner: 'full', inCol: 0.8, tile: [0.1, 0.1], col: (u, v) => arr(DY, 1 - 0.25 * v) }));
  }

  // ======== the legs ========
  const TH = [[0, 0.096, 0.104, 0.002], [0.5, 0.0895, 0.098, 0.002], [1, 0.0775, 0.085, 0.003]], SH = [[0, 0.071, 0.076, 0], [0.2, 0.072, 0.081, -0.007], [0.5, 0.063, 0.071, -0.01], [0.85, 0.0505, 0.056, -0.013], [1, 0.055, 0.062, -0.012]];
  // a knee of plates, each over the next: R how big, n how many, o.wing a fan at its outer side
  function knee(T, mk, o) {
    const Kn = two(T, 'K', T.W.knee), f = (h0, h1, R, w, pk) => (x, y) => { const a = PI / 2 + (x - 0.5) * w, h = mix(h0, h1, y) * (1 - 0.13 * Math.pow(2 * x - 1, 2)), r = R + (pk || 0) * bump(h - 0.002, 0.03); return [0.1 + r * 0.94 * Math.cos(a), -0.49 + h, 0.002 + r * 1.03 * Math.sin(a) + (pk ? 0.5 * pk * bump(x - 0.5, 0.06) : 0)]; };
    mk(Kn, f(0.1, 0.038, 0.083, 2.7), { nu: 16, nv: 5, k: 0.95 }); mk(Kn, f(-0.036, -0.098, 0.0805, 2.7), { nu: 16, nv: 5, k: 0.95 }); const c = f(0.056, -0.056, 0.0855, 3.5, 0.014); mk(Kn, c, { nu: 22, nv: 14 }); rivets(T, Kn, [[0.09, 0.5], [0.91, 0.5]].map(([x, y]) => KC.at(c, x, y)), 0.0065);
    if (o && o.wing) { const M = T.met(ST); Kn('iron', T.sheet((x, y) => { const a = x * TAU, r = 0.05 * y * (1 - 0.25 * Math.pow(Math.abs(Math.cos(a)), 6)); return [0.1 + 0.083 + 0.012 * (1 - y * y), -0.488 + r * Math.sin(a), r * 1.08 * Math.cos(a)]; }, { nu: 22, nv: 5, closedU: true, th: 0.004, flip: true, tile: [0.22, 0.22], col: (x, y, p) => M(p, ksm(0.85, 1, y), 0.75 + 0.25 * Math.abs(Math.sin(x * TAU * 4))) })); T.stud(Kn, V3(0.196, -0.488, 0), V3(1, 0, 0), 0.01, BR); }
    // (its strap, behind)
    const L = []; for (let i = 0; i <= 10; i++) { const a = PI + 0.25 + i / 10 * (PI - 0.5); { const k = ksm(-0.25, -0.7, Math.sin(a)); L.push({ p: V3(0.1 + mix(0.08, 0.07, k) * Math.cos(a), -0.49, mix(0.085, 0.0755, k) * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }); } } T.strap(Kn, L, 0.022, 12, { c: LD, plain: true });
  }
  // plate: cuisses with a ridge, knees of lames with a fan, greaves closed round the shin; straps to a belt under the breastplate
  P.legs.plate = (T) => {
    const Q = two(T, 'T'), K = two(T, 'K'); hose(T, 0.7); const ridge = (a) => 0.006 * bump(a - PI / 2, 0.09);
    const c0 = legR(-0.232, -0.405, [[0, 0.095, 0.103, 0.002], [0.5, 0.088, 0.097, 0.002], [1, 0.0775, 0.085, 0.003]], undefined, 0, ridge), c1 = legR(-0.125, -0.225, [[0, 0.1, 0.109, 0.002], [1, 0.101, 0.11, 0.002]], -0.55, PI + 0.1, ridge); iron(T, Q, c0, { nu: 30, nv: 14, closed: true, shade: (u, v) => 1 - 0.25 * bump(v - 0.1, 0.02) }); iron(T, Q, c1, { nu: 20, nv: 7, k: 0.95 }); rivets(T, Q, [[0.08, 0.7], [0.92, 0.7], [0.5, 0.75]].map(([x, y]) => KC.at(c1, x, y)), 0.0052);
    strapLeg(T, Q, -0.175, [[0, 0.098, 0.106, 0.002], [1, 0.098, 0.106, 0.002]], 0, PI + 0.1, TAU - 0.45, 0.02, LD); knee(T, (p, f, o) => iron(T, p, f, o), { wing: 1 });
    const g = legR(-0.56, -0.87, SH, undefined, 0, ridge); iron(T, K, g, { nu: 30, nv: 20, closed: true, shade: (u, v) => (1 - 0.35 * bump(u - 0.5, 0.008)) * (1 - 0.35 * bump(u, 0.008)) * (1 - 0.2 * bump(v - 0.08, 0.015)) }); roll(T, K, along(g, [0, 0.015], [1, 0.015], 20), 0.004, 24);
    for (const [y, v] of [[-0.63, 0.22], [-0.78, 0.71]]) { strapLeg(T, K, y, SH, v, 0.9, -PI, 0.018, LD, 0, 1); const r = tab(SH, v, 1) + 0.008; T.buckle(K, V3(0.1 + r, y, tab(SH, v, 3)), V3(1, 0, 0), 0.02, 0.022, 0, BR); }
    garter(T);
  };
  // (from the belt to the top of each thigh; a belt of its own, hidden when there is a coat over it)
  function garter(T, c) { const Q = (m, g) => { const w = (p) => skirtW(p); T.put('B', m, g, w); }; belt(T, 0.05, 0.036, c || LX, { off: 0.001 }); for (const a of [0.55, 1.35, -0.55, -1.35]) { const L = [0.045, -0.02, -0.08, -0.14].map((y, i) => WR.y(a, y, i === 3 ? 0.0 : 0.002)); T.strap(Q, L, 0.018, 10, { c: LD, plain: true }); T.buckle(Q, L[2].p.clone().addScaledVector(L[2].n, 0.006), L[2].n, 0.022, 0.022, 0, BR); } }
  // chain: hose of mail from the hips to the ankle, sagging over a strap below the knee; a disc of iron on a pad at each knee
  P.legs.chain = (T) => {
    const A = two(T, 'T', T.W.leg), Kn = two(T, 'K', T.W.knee), K = two(T, 'K'), R = [[-0.875, 0.05, 0.056, 0.1, -0.014], [-0.8, 0.052, 0.059, 0.1, -0.013], [-0.7, 0.063, 0.071, 0.1, -0.012], [-0.61, 0.071, 0.08, 0.1, -0.008], [-0.56, 0.067, 0.074, 0.1, -0.002], [-0.5, 0.074, 0.08, 0.1, 0.001], [-0.38, 0.081, 0.089, 0.098, 0], [-0.27, 0.09, 0.099, 0.095, -0.002], [-0.18, 0.095, 0.105, 0.092, -0.003], [-0.1, 0.095, 0.107, 0.09, 0], [0.13, 0.095, 0.105, 0.088, 0]];
    hose(T, 0.6, { k: 0.1, R: LEGH }); mail(T, A, legF({ y0: 0.1, y1: -0.875, R, seat: [[-0.2, 0.187, 0.11, 0.13], [-0.1, 0.184, 0.116, 0.144], [-0.03, 0.18, 0.123, 0.147], [0.05, 0.165, 0.124, 0.133], [0.13, 0.154, 0.119, 0.118]], k: 0.7 }), { nu: 34, nv: 56, shade: (u, v) => 0.8 + 0.2 * ksm(0.02, 0.15, v) });
    hide(T, Kn, (x, y) => { const a = PI / 2 + (x - 0.5) * 2.7, h = mix(0.088, -0.088, y) * (1 - 0.3 * Math.pow(Math.abs(2 * x - 1), 2.5)), r = 0.086 + 0.008 * bump(h, 0.045); return [0.1 + r * 0.94 * Math.cos(a), -0.49 + h, 0.002 + r * 1.03 * Math.sin(a)]; }, { nu: 18, nv: 12, c: LE });
    iron(T, Kn, (x, y) => { const a = x * TAU, r = 0.048 * y, X = r * Math.cos(a), t = X / 0.086; return [0.1 + 0.1 * 0.94 * Math.sin(t), -0.49 + r * Math.sin(a), 0.002 + 0.108 * Math.cos(t) + 0.014 * (1 - y * y) + 0.003 * bump(y - 0.72, 0.08)]; }, { nu: 24, nv: 7, closed: true, shade: (u, v) => 1 - 0.3 * bump(v - 0.58, 0.05) }); T.stud(Kn, V3(0.1, -0.49, 0.1245), V3(0, 0, 1), 0.01, BR);
    for (const [y, r] of [[-0.415, 0.0815], [-0.565, 0.071]]) { const L = ringAt(0.1, y, 0, r, r * 1.09, 20, 0.001); T.strap(y > -0.5 ? two(T, 'T') : K, L, 0.02, 22, { c: LD, plain: true }); const q = L[1]; T.buckle(y > -0.5 ? two(T, 'T') : K, q.p.clone().addScaledVector(q.n, 0.006), q.n, 0.022, 0.026, 0, BR); }
    { const L = ringAt(0.1, -0.845, -0.013, 0.0515, 0.058, 18, 0.001); T.strap(K, L, 0.016, 20, { c: LD, plain: true }); } belt(T, 0.05, 0.036, LX, { off: 0.006 });
  };
  // scale: an apron of scales on the front of each thigh, bound in leather; an iron knee; the shin in leather with splints of iron down it
  P.legs.scale = (T) => {
    const Q = two(T, 'T'), K = two(T, 'K'); hose(T, 0.75); const f = legR(-0.19, -0.41, [[0, 0.094, 0.103, 0.002], [0.3, 0.095, 0.104, 0.002], [1, 0.0835, 0.0915, 0.003]], -0.6, PI - 0.05); scales(T, Q, f, { nu: 22, nv: 16, open: true, tile: [0.14, 0.13], inner: 'full' });
    bind(T, Q, along(f, (t) => (t < 0.35 ? 0.01 : t < 0.65 ? mix(0.01, 0.99, (t - 0.35) / 0.3) : 0.99), (t) => (t < 0.35 ? mix(0.02, 0.985, t / 0.35) : t < 0.65 ? 0.985 : mix(0.985, 0.02, (t - 0.65) / 0.35)), 30, 0.003), 0.018, 50); hide(T, Q, (x, y) => { const q = KC.at(f, x, mix(-0.03, 0.1, y)); return q.p.addScaledVector(q.n, 0.004).toArray(); }, { nu: 18, nv: 4, c: LX }); rivets(T, Q, [0.1, 0.3, 0.5, 0.7, 0.9].map((x) => { const q = KC.at(f, x, 0.035); q.p.addScaledVector(q.n, 0.004); return q; }), 0.005);
    for (const [y, v] of [[-0.2, 0.1], [-0.33, 0.6]]) strapLeg(T, Q, y, TH, v, PI - 0.1, TAU - 0.55, 0.02, LD);
    knee(T, (p, h, o) => (o.nv > 9 ? iron(T, p, h, o) : hide(T, p, h, { nu: o.nu, nv: o.nv, c: LX })));
    const s = legR(-0.565, -0.86, [[0, 0.069, 0.074, 0], [0.2, 0.07, 0.079, -0.007], [0.5, 0.0635, 0.0725, -0.01], [0.85, 0.061, 0.0695, -0.011], [1, 0.062, 0.07, -0.01]]); hide(T, K, s, { nu: 26, nv: 14, closed: true, c: LE });
    for (const a of [-0.35, 0.28, 0.9, PI / 2, PI - 0.9, PI - 0.28, PI + 0.35]) { const u = frac((a - PI) / TAU), h = (x, y) => { const q = KC.at(s, u + (x - 0.5) * 0.062, mix(0.05, 0.93, y)); return q.p.addScaledVector(q.n, 0.003 + 0.004 * (1 - Math.pow(2 * x - 1, 2))).toArray(); }; iron(T, K, h, { us: [0, 0.2, 0.5, 0.8, 1], nv: 9, th: 0.003, k: 0.92 }); rivets(T, K, [0.05, 0.95].map((y) => KC.at(h, 0.5, y)), 0.0045); }
    for (const v of [0.24, 0.76]) { const L = along(s, [0, v], [1, v], 22, 0.0075); T.strap(K, L, 0.02, 24, { c: LD, plain: true }); const q = L[9]; T.buckle(K, q.p.clone().addScaledVector(q.n, 0.007), q.n, 0.022, 0.026, 0, BR); } garter(T);
  };
  // leather: a guard of boiled leather on the front of each thigh, a knee of three lames, one on the shin; straps and buckles
  P.legs.leather = (T) => {
    const Q = two(T, 'T'), K = two(T, 'K'); hose(T, 0.9, { k: 0.9 }); const f = legR(-0.15, -0.405, [[0, 0.092, 0.1, 0.002], [0.4, 0.094, 0.102, 0.002], [1, 0.0845, 0.0925, 0.003]], -0.5, PI - 0.2, (a, v) => 0.004 * bump(v - 0.45, 0.25) * bump(a - 1.3, 0.6)); hide(T, Q, f, { nu: 20, nv: 16, c: LE, th: 0.0065, inner: 'full' });
    const f2 = (x, y) => { const q = KC.at(f, mix(0.2, 0.8, x), mix(0.1, 0.72 - 0.12 * Math.abs(2 * x - 1), y)); return q.p.addScaledVector(q.n, 0.0055).toArray(); }; hide(T, Q, f2, { nu: 13, nv: 11, c: LX }); rivets(T, Q, [[0.1, 0.07], [0.9, 0.07], [0.1, 0.82], [0.9, 0.82], [0.5, 0.94]].map(([x, y]) => KC.at(f2, x, y)), 0.0055);
    for (const [y, v] of [[-0.19, 0.06], [-0.345, 0.66]]) { strapLeg(T, Q, y, [[0, 0.099, 0.108, 0.002], [1, 0.082, 0.091, 0.003]], v, 0.25, -PI - 0.15, 0.022, LD, 2); }
    knee(T, (p, h, o) => hide(T, p, h, { nu: o.nu, nv: o.nv, c: o.nv > 9 ? LE : LX, th: 0.006 }));
    const s = legR(-0.56, -0.865, [[0, 0.071, 0.077, 0], [0.2, 0.073, 0.083, -0.007], [0.5, 0.066, 0.075, -0.01], [0.85, 0.055, 0.062, -0.013], [1, 0.058, 0.066, -0.012]], -0.1, PI + 0.1, (a) => 0.003 + 0.006 * bump(a - PI / 2, 0.14)), s1 = legR(-0.575, -0.86, [[0, 0.067, 0.073, 0], [0.2, 0.069, 0.079, -0.007], [0.5, 0.062, 0.071, -0.01], [0.85, 0.051, 0.058, -0.013], [1, 0.053, 0.061, -0.012]]); hide(T, K, s1, { nu: 26, nv: 12, closed: true, c: LX }); hide(T, K, s, { nu: 20, nv: 16, c: LE, th: 0.0065 });
    for (const e of [0.045, 0.955]) rivets(T, K, [0.1, 0.3, 0.5, 0.7, 0.9].map((v) => KC.at(s, e, v)), 0.0045); for (const [y, v] of [[-0.63, 0.23], [-0.715, 0.5], [-0.8, 0.79]]) strapLeg(T, K, y, [[0, 0.071, 0.077, 0], [0.2, 0.073, 0.083, -0.007], [0.5, 0.066, 0.075, -0.01], [0.85, 0.055, 0.062, -0.013], [1, 0.058, 0.066, -0.012]], v, 0.42, -PI - 0.42, 0.019, LD, 2, 1);
    garter(T, LE);
  };
  // cloth: a dyed band tied round each thigh, a quilted pad on each knee
  P.legs.cloth = (T) => {
    const Q = two(T, 'T'), Kn = two(T, 'K', T.W.knee); tie(T, Q, ringAt(0.097, -0.3, 0, 0.097, 0.107, 24), 0.032, 3);
    const f = (x, y) => { const a = PI / 2 + (x - 0.5) * 3, h = mix(0.085, -0.085, y) * (1 - 0.2 * Math.pow(2 * x - 1, 2)), r = 0.096 + 0.008 * bump(h, 0.05); return [0.1 + r * 0.96 * Math.cos(a), -0.49 + h, 0.002 + r * 1.03 * Math.sin(a)]; }; quilt(T, Kn, f, { nu: 20, nv: 12, open: true, inner: 'full', c: LIN, tile: [0.1, 0.12] });
    for (const y of [0.05, 0.95]) bind(T, Kn, along(f, [0.01, y], [0.99, y], 14, 0.002), 0.013, 22); for (const h of [0.055, -0.055]) { const L = []; for (let i = 0; i <= 10; i++) { const a = PI + i / 10 * PI; L.push({ p: V3(0.1 + 0.083 * Math.cos(a), -0.49 + h, 0.089 * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }); } bind(T, Kn, L, 0.014, 16); }
  };

  // ======== the forearms and the hands ========
  const FA = [[0, 0.05, 0.053], [0.25, 0.0535, 0.0565], [0.7, 0.0455, 0.0485], [1, 0.0425, 0.046]], fa = (k) => (v) => [tab(FA, v, 1) + (k || 0), tab(FA, v, 2) + (k || 0)];
  const cuff = (T, r0, r1, l) => armF(T, 0.6 - (l || 0.045), 0.634, (v) => { const r = mix(r0, r1, Math.pow(v, 0.8)); return [r, r * 1.08]; });
  const handF = (T, w, l, o) => (x, y) => [T.sx + (0.5 - x) * w, T.sy - 0.632 - l * y, 0.031 + (o || 0) + 0.0125 * (1 - Math.pow(2 * x - 1, 2)) - 0.004 * y];
  const wrist = (T, put, d, r, w, c) => { const L = ringAt(T.sx, T.sy - d, 0, r, r * 1.06, 20, 0.001); T.strap(put, L, w || 0.016, 22, { c: c || LD, plain: true }); T.buckle(put, L[1].p.clone().addScaledVector(L[1].n, 0.006), L[1].n, (w || 0.016) * 1.15, (w || 0.016) * 1.4, 0, BR); };
  P.hands.plate = (T) => {
    const E = two(T, 'E'), N = two(T, 'N'), M = T.met(ST); iron(T, E, (x, y) => { const a = -PI / 2 + 0.25 + (x - 0.5) * 3.6, h = mix(0.054, -0.054, y) * (1 - 0.18 * Math.pow(2 * x - 1, 2)), r = 0.0605 + 0.013 * bump(h, 0.02) + 0.004 * bump(Math.abs(h) - 0.034, 0.006); return [T.sx + r * Math.cos(a), T.sy - 0.302 + h, r * 1.04 * Math.sin(a)]; }, { nu: 22, nv: 13 });
    E('iron', T.sheet((x, y) => { const a = x * TAU, r = 0.046 * y * (1 - 0.22 * Math.pow(Math.abs(Math.cos(a)), 6)); return [T.sx + 0.068 + 0.011 * (1 - y * y), T.sy - 0.302 + r * Math.sin(a), 0.004 + r * 1.05 * Math.cos(a)]; }, { nu: 22, nv: 5, closedU: true, th: 0.004, flip: true, tile: [0.22, 0.22], col: (x, y, p) => M(p, ksm(0.85, 1, y), 0.75 + 0.25 * Math.abs(Math.sin(x * TAU * 4))) })); T.stud(E, V3(T.sx + 0.079, T.sy - 0.302, 0.004), V3(1, 0, 0), 0.009, BR);
    iron(T, E, armF(T, 0.345, 0.545, fa(0)), { nu: 26, nv: 14, closed: true, shade: (u, v) => (1 - 0.3 * bump(u - 0.02, 0.014)) * (1 - 0.25 * bump(v - 0.16, 0.025)) * (1 - 0.2 * bump(v - 0.86, 0.025)) }); wrist(T, E, 0.41, 0.0545, 0.015); wrist(T, E, 0.5, 0.0475, 0.015);
    iron(T, N, cuff(T, 0.058, 0.042), { nu: 22, nv: 7, closed: true, inner: 'full' }); for (let i = 0; i < 3; i++) iron(T, N, (x, y) => handF(T, 0.078 - i * 0.003, 0.03, 0.002 * (3 - i))(x, y + i * 0.75), { nu: 9, nv: 4, k: 0.95 }); rivets(T, N, [[0.1, 1.5], [0.9, 1.5]].map(([x, y]) => KC.at(handF(T, 0.076, 0.03, 0.005), x, y)), 0.004);
  };
  P.hands.leather = (T) => {
    const E = two(T, 'E'), N = two(T, 'N'), f = armF(T, 0.36, 0.55, fa(0.002)); hide(T, E, f, { nu: 24, nv: 12, closed: true, c: LE, th: 0.006, inner: 'full' });
    const p2 = (x, y) => { const q = KC.at(f, mix(0.3, 0.72, x), mix(0.08, 0.92, y)); return q.p.addScaledVector(q.n, 0.005).toArray(); }; hide(T, E, p2, { nu: 9, nv: 10, c: LX }); rivets(T, E, [[0.1, 0.06], [0.9, 0.06], [0.1, 0.94], [0.9, 0.94]].map(([x, y]) => KC.at(p2, x, y)), 0.0045);
    for (const d of [0.395, 0.455, 0.515]) wrist(T, E, d, tab(FA, (d - 0.345) / 0.2, 1) + 0.0075, 0.014);
    const c = cuff(T, 0.062, 0.042, 0.06); hide(T, N, c, { nu: 22, nv: 7, closed: true, c: LE, inner: 'full' }); bind(T, N, along(c, [0, 0.03], [1, 0.03], 20, 0.001), 0.011, 26); hide(T, N, handF(T, 0.07, 0.07, 0.001), { nu: 9, nv: 7, c: LX, th: 0.004 }); rivets(T, N, [0.14, 0.38, 0.62, 0.86].map((x) => KC.at(handF(T, 0.07, 0.07, 0.001), x, 0.86)), 0.0048);
  };
  P.hands.scale = (T) => {
    const E = two(T, 'E'), N = two(T, 'N'), f = armF(T, 0.365, 0.55, fa(0.0025)); scales(T, E, f, { nu: 24, nv: 10, tile: [0.1, 0.095], inner: 'full' }); for (const v of [0.03, 0.97]) bind(T, E, along(f, [0, v], [1, v], 20, 0.002), 0.016, 26);
    iron(T, E, (x, y) => { const a = -PI / 2 + 0.25 + (x - 0.5) * 3.1, h = mix(0.05, -0.05, y) * (1 - 0.25 * Math.pow(2 * x - 1, 2)), r = 0.0605 + 0.012 * bump(h, 0.022); return [T.sx + r * Math.cos(a), T.sy - 0.302 + h, r * 1.04 * Math.sin(a)]; }, { nu: 18, nv: 11 }); wrist(T, E, 0.455, 0.0555, 0.016);
    const c = cuff(T, 0.059, 0.042); hide(T, N, c, { nu: 22, nv: 6, closed: true, c: LX, inner: 'full' }); scales(T, N, handF(T, 0.074, 0.075, 0.001), { nu: 9, nv: 8, open: true, tile: [0.07, 0.066] }); wrist(T, N, 0.622, 0.0435, 0.013);
  };
  P.hands.chain = (T) => {
    const E = two(T, 'E'), N = two(T, 'N'), f = armF(T, 0.335, 0.575, (v, a) => { const r = tab([[0, 0.053], [0.3, 0.0535], [0.8, 0.045], [1, 0.047]], v, 1) + 0.0025 * Math.sin(v * 34 + 1.5 * Math.sin(a)) * ksm(0.5, 0.9, v); return [r, r * 1.06]; }); mail(T, E, f, { nu: 24, nv: 22, inner: 'full' });
    hide(T, E, (x, y) => { const a = mix(-0.75, 1.7, x), r = 0.0565 - 0.006 * y; return [T.sx + r * Math.cos(a), T.sy - mix(0.385, 0.53, y), r * 1.06 * Math.sin(a)]; }, { nu: 12, nv: 10, c: LE, inner: 'full' }); wrist(T, E, 0.41, 0.0575, 0.016); wrist(T, E, 0.5, 0.0525, 0.016);
    mail(T, N, cuff(T, 0.052, 0.043), { nu: 22, nv: 6, inner: 'full' }); mail(T, N, handF(T, 0.076, 0.085, 0.001), { nu: 9, nv: 8, open: true }); wrist(T, N, 0.618, 0.044, 0.015);
  };
  // cloth: strips of linen wound up the forearm, a dyed one over them
  P.hands.cloth = (T) => {
    const E = two(T, 'E'), d = T.dye(LIN, { soil: 0.3 }), n = 7; E('cloth', T.sheet((u, v) => { const a = PI + TAU * u, s = frac(v * n + u), r = mix(0.0575, 0.0475, v) + 0.0036 * (1 - s); return [T.sx + r * Math.cos(a), T.sy - mix(0.385, 0.565, v), r * 1.06 * Math.sin(a)]; }, { nu: 26, nv: 34, closedU: true, th: 0.003, tile: [0.15, 0.15], inner: 'full', col: (u, v, p, q) => d(p, q, 0.1 + 0.15 * v, 0.62 + 0.5 * Math.pow(1 - frac(v * n + u), 0.6)) })); tie(T, E, ringAt(T.sx, T.sy - 0.4, 0, 0.06, 0.0635, 20), 0.018, 2);
    // (and round the palm)
    const N = two(T, 'N'), m = 3; N('cloth', T.sheet((u, v) => { const a = PI + TAU * u, q = frac(v * m + u), o = 0.003 * (1 - q); return [T.sx + (0.0435 + o) * Math.cos(a), T.sy - mix(0.634, 0.684, v) - 0.004 * Math.cos(a), 0.017 + (0.0265 + o) * Math.sin(a)]; }, { nu: 22, nv: 14, closedU: true, th: 0.002, tile: [0.15, 0.15], inner: 'full', col: (u, v, p, q) => d(p, q, 0.25, 0.62 + 0.5 * Math.pow(1 - frac(v * m + u), 0.6)) }));
  };

  // ======== the feet ========
  const PR = (t) => [tab([[0, 0.047], [0.25, 0.049], [0.6, 0.054], [0.85, 0.047], [0.95, 0.03], [1, 0.004]], t, 1), tab([[0, 0.108], [0.25, 0.117], [0.45, 0.113], [0.6, 0.1], [0.75, 0.074], [0.88, 0.054], [1, 0.008]], t, 1)], shoe = (t0, t1, l, w) => (x, y) => { const t = mix(t0, t1, y), q = PR(t), a = (0.5 - x) * PI * (w || 1.02), z = -0.07 + 0.238 * t; return [0.102 + (q[0] + l) * Math.sin(a), -0.936 + (q[1] + l) * Math.pow(Math.max(0, Math.cos(a)), 0.75), z]; };
  const heel = (T, mk) => mk((u, v) => { const a = u * PI - PI, y = mix(-0.842, -0.944, v), r = mix(0.053, 0.0505, v); return [0.1 + r * Math.cos(a), y, -0.026 + r * 0.98 * Math.sin(a)]; }, { nu: 16, nv: 6, flip: true });
  P.feet.leather = (T) => { const b = boots(T, { c: LE, top: -0.2, lace: COL(0x9a8a68), n: 7, r: 0.056 }); const L = ringAt(0.1, -0.702, -0.01, 0.0565, 0.058, 20, 0.003); bind(T, two(T, 'K'), L, 0.018, 24); return b; };
  P.feet.scale = (T) => {
    const K = two(T, 'K'); boots(T, { c: LX, top: -0.2, buckles: [-0.245], r: 0.056 }); scales(T, K, shoe(0.3, 0.86, 0.004, 0.82), { nu: 16, nv: 10, open: true, tile: [0.085, 0.08] }); const f = shoe(0.3, 0.86, 0.006, 0.82); bind(T, K, along(f, [0.02, 0.02], [0.98, 0.02], 14), 0.014, 20); bind(T, K, along(f, [0.02, 0.97], [0.98, 0.97], 14), 0.012, 20);
    const g = (x, y) => { const a = PI / 2 + (x - 0.5) * 2.4, r = mix(0.06, 0.0535, y); return [0.1 + r * Math.cos(a), mix(-0.72, -0.84, y), -0.008 + r * 1.08 * Math.sin(a)]; }; scales(T, K, g, { nu: 12, nv: 7, open: true, tile: [0.085, 0.08] });
  };
  P.feet.chain = (T) => {
    const K = two(T, 'K'); boots(T, { c: LD, top: -0.2, buckles: [], r: 0.055 }); mail(T, K, shoe(0.0, 0.97, 0.003, 1.0), { nu: 20, nv: 16, open: true }); mail(T, K, (u, v) => { const a = PI + TAU * u, r = tab([[0, 0.057], [0.6, 0.0495], [1, 0.053]], v, 1); return [0.1 + r * Math.cos(a), mix(-0.7, -0.875, v), -0.012 + r * 1.08 * Math.sin(a)]; }, { nu: 24, nv: 12, inner: 'full' });
    { const L = ringAt(0.1, -0.838, -0.012, 0.0515, 0.056, 18, 0.002); T.strap(K, L, 0.02, 20, { c: LX, plain: true }); T.buckle(K, L[1].p.clone().addScaledVector(L[1].n, 0.006), L[1].n, 0.022, 0.026, 0, BR); } T.strap(K, along(shoe(0.3, 0.5, 0.006), [0.02, 0.5], [0.98, 0.5], 14), 0.022, 18, { c: LX, plain: true });
  };
  P.feet.plate = (T) => {
    const K = two(T, 'K'); boots(T, { c: LD, top: -0.2, buckles: [], r: 0.054 }); iron(T, K, shoe(0, 0.4, 0.004), { nu: 18, nv: 7 }); for (let i = 0; i < 4; i++) { const f = shoe(0.35 + i * 0.118, 0.51 + i * 0.118, 0.0042 - i * 0.0008); iron(T, K, f, { nu: 18, nv: 4, k: 0.95 }); rivets(T, K, [0.06, 0.94].map((x) => KC.at(f, x, 0.6)), 0.004); } iron(T, K, shoe(0.82, 1, 0.0015), { nu: 18, nv: 7 }); heel(T, (f, o) => iron(T, K, f, o));
    const a = (u, v) => { const t = PI + TAU * u, r = mix(0.0545, 0.0575, v); return [0.1 + r * Math.cos(t), mix(-0.8, -0.866, v), -0.012 + r * 1.07 * Math.sin(t)]; }; iron(T, K, a, { nu: 24, nv: 6, closed: true, inner: 'full' });
  };
  // cloth: linen wound round the ankle and over the boot's leg, a dyed tie
  P.feet.cloth = (T) => {
    const K = two(T, 'K'), d = T.dye(LIN, { soil: 0.35, s: 3 }), n = 6; K('cloth', T.sheet((u, v) => { const a = PI + TAU * u, s = frac(v * n + u), r = mix(0.068, 0.054, v) + 0.004 * (1 - s); return [0.1 + r * Math.cos(a), mix(-0.705, -0.855, v), -0.012 + r * 1.06 * Math.sin(a)]; }, { nu: 26, nv: 30, closedU: true, th: 0.003, tile: [0.15, 0.15], inner: 'full', col: (u, v, p, q) => d(p, q, 0.15 + 0.35 * v, 0.62 + 0.5 * Math.pow(1 - frac(v * n + u), 0.6)) })); tie(T, K, ringAt(0.1, -0.725, -0.012, 0.0705, 0.0745, 20), 0.02, 2);
  };
})();
