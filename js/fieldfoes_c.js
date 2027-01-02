'use strict';
// The two foes of バックルーム: what they are (their numbers, G.ENEMIES), their bodies, how they get about, what comes off them and how they
// sound between their blows. Their blows are in foemoves_h.js.
//   迷い人       somebody who came in here to work and never found the way out. A shirt gone yellow and damp, a tie half undone, a pass on its
//               strap about the neck, wet hair hanging over a face that cannot be made out. It shambles, stops with its head to the
//               nearest wall and jerks; it sees you, stands dead still for half a second, and then it runs
//   切れた配線   a bundle of black flex that has come down from over the ceiling. It has made itself legs of the lamps' own tubes, bound on
//               at the knee, and goes on the pins at their ends; its head is a junction box with its ends sprung out. The tubes are lit:
//               they are seen before anything else of it is. Dead, they burst, and it is only flex again
// The bodies are put together with fieldbody_c.js's tools (X.HB). What they do in their walk and their waiting is worked out by each screen from
// how the foe moves there, so a guest's copy does as the host's does. (Read after fieldbody_g.js and before fieldvars.js, which makes
// their variants.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB, FF = G.FieldFoes;
  if (!H || !FF) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, hue, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, reach, step, gait, toSpine, hangAt } = H;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['backroom'] };
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【バックルーム限定】'; G.ENEMIES.push(d); return d; };
  add({ id: 'ff_lost', plan: 'villager', look: 'lost', br: 'lost', name: '迷い人', icon: '🚪', hp: 130, dmg: 15, speed: 4.6, size: 1, attack: 'clutch', range: 7.5, cd: 2.4, ai: 'melee', h: 1.8, undead: true, sound: 'groan', pitch: 0.95, unlockK: 0, rarity: 'common',
    desc: '出口を探し続けた会社員。よろけて歩き、目が合うと急に走り出す。両手で掴みかかり、額から倒れ込んでくる。' });
  add({ id: 'ff_wiring', plan: 'rover', look: 'wiring', br: 'wiring', name: '這い回る配線', icon: '🔌', hp: 110, dmg: 12, speed: 4.4, size: 1, attack: 'floorarc', range: 16, cd: 3.2, ai: 'ranged', h: 1.0, el: 'volt', elRes: { volt: 0.6 }, elem: 'shock', elecProof: true, sound: 'wiring', pitch: 1, unlockK: 1, rarity: 'uncommon',
    desc: '天井裏から垂れ落ちた電線の束。蛍光管を脚にして歩く。管が明るくなると床に電気を走らせ、近づくと電線で足元を払う。' });
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- shapes
  // a cord along a bent line (points; smooth through them): r its half thickness, a number or by how far along (0..1); o: sides, rings, flat
  // (how thick against how broad), up (the way a flat one's face looks), open (no ends)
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
  const flat = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };

  // ---------------------------------------------------------------- 迷い人
  X.PLANCOL.lost = { skin: '#8a8272', sec: '#241f1a', rough: 0.85, blood: 0x4a1a10, tex: 'skin' };
  const PL = { hipY: 0.915, hipX: 0.086, L1: 0.43, L2: 0.415, ank: 0.07, spY: 0.1, T: 0.475, shX: 0.168, A1: 0.32, A2: 0.285, g: 0.8, gn: 0.74, hs: 1.06, fing: 1.12, hd: 0.98, gripY: 0.095, nz: 0.022 };
  const SHIRTC = [0.62, 0.575, 0.43], STAIN = [0.35, 0.28, 0.145], TROUC = [0.29, 0.268, 0.245], SHOEC = [0.115, 0.08, 0.06], SKINC = [0.5, 0.455, 0.375], TIEC = [0.2, 0.075, 0.07], HAIRC = [0.055, 0.045, 0.038];
  // damp cloth: the colour c gone to the stain's where it has been wet (more by wet(x, y, z)), each patch with a darker line where it dried
  const damped = (c, seed, wet, j) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 6 + seed, y * 5, z * 6 + seed), w = n * 0.75 + (wet ? wet(x, y, z) : 0), k = c01((w - 0.42) * 3.2), ln = Math.exp(-Math.pow((w - 0.47) * 34, 2)) * 0.45, m = 1 + (fbm(x * 60, y * 60 + seed, z * 60) - 0.5) * (j || 0.14);
    for (let i = 0; i < 3; i++) o[i] = lerp(c[i], STAIN[i] * (c[0] < 0.4 ? 0.45 : 1), k * 0.62) * m * (1 - ln * 0.55);
  };
  // hands and what else of the skin shows: grey, the ends of the fingers worn raw and dark (they have been along a great many walls)
  const handCol = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40, y * 40, z * 40), e = c01((-y - 0.115) * 16), k = 0.8 + 0.36 * n; o[0] = lerp(SKINC[0] * k, 0.2, e * 0.85); o[1] = lerp(SKINC[1] * k, 0.09, e * 0.85); o[2] = lerp(SKINC[2] * k, 0.06, e * 0.85); };
  const LCURL = [[0.2, 0.42, 0.34], [0.26, 0.4, 0.3], [0.34, 0.5, 0.36], [0.42, 0.6, 0.4]];
  // The skirt of the shirt: out of the trousers over the left hip and behind, still in the belt at the right of the front, where it is
  // drawn up and hangs over it in a fold. It is held by the breast above and by the hips below, so it is laid anew as the two turn
  // against each other (drape, in B.lost). Here: each point of it as the one and as the other has it at rest, and how much it is whose.
  // SKU round, SKV down to the hem, SKI up again on the inside; the first SKN are the breast's own surface, and shaded as it is
  const SKU = 56, SKV = 14, SKI = 3, SKT = 0.0045, SKN = 5;
  function skirtOf(P, shirtF, col) {
    const seat = pelvisFn(P), th = thighFn(P), S = SS(), W = SKU + 1, n = W * (SKV + 1 + SKI), A = { a: new Float32Array(n * 3), b: new Float32Array(n * 3), w: new Float32Array(n), h: new Float32Array(n), uv: new Float32Array(n * 2), n: new Float32Array(W * SKN * 3), col: new Float32Array(n * 3), idx: [] };
    const under = (x, y, z) => S.smin(seat(x, y, z) - 0.018, th(Math.abs(x) - P.hipX, y + 0.03, z) - 0.015, 0.03), out = (fn, a, y, dz) => { let r = 0.27; for (let i = 0; i < 50 && r > 0.03; i++) { const d = fn(sin(a) * r, y, cos(a) * r + dz); if (d < 0.0005) break; r -= Math.max(0.0008, d * 0.75); } return r; };
    // (cloth goes straight over a hollow: how far out it lies, from what stands out to either side)
    const HU = new Map(), hull = (i, y) => { const k = Math.round(y * 500); if (!HU.has(k)) { const R = [...Array(SKU)].map((_, j) => out(under, j / SKU * TAU, k / 500, 0)); HU.set(k, R.map((r, j) => { let m = r; for (let q = -6; q <= 6; q++) m = Math.max(m, R[(j + q + SKU) % SKU] * cos(q / SKU * TAU)); return lerp(r, m, 0.8); })); } return HU.get(k)[i % SKU]; };
    const o = [0, 0, 0], wr = (a) => a - TAU * Math.round(a / TAU);
    for (let i = 0; i < W; i++) {
      const a = (i % SKU) / SKU * TAU, tk = 1 - seg(Math.abs(wr(a + 0.78)), 0.86, 1.36), bk = c01(-cos(a)), hem = -0.062 - 0.05 * bk * bk - 0.014 * c01(cos(a)) + 0.042 * Math.pow(Math.abs(sin(a)), 6) + 0.006 * sin(a * 5 + 1), rt = out(under, a, 0.075, 0);
      let ar = 0;
      for (let j = 0; j <= SKV; j++) {
        const t = j / SKV, y0 = lerp(0.215, hem, Math.pow(t, 0.92)), rs = out(shirtF, a, Math.max(0.05, y0 - P.spY), 0), q = seg(y0, 0.2, 0.0), rb = hull(i, Math.min(y0, 0.09));
        // out: down over the belt and the seat, its folds deeper toward the hem
        const f7 = 0.5 + 0.5 * sin(a * 8 + 1.7 * sin(a * 2 + 0.6) + t * 1.1), fo = 0.014 * (f7 * f7 - 0.35) + 0.0045 * sin(a * 15 + 2 + t * 3) + 0.0035 * sin(y0 * 78 + a * 4 + 2 * sin(a * 3)) * seg(t, 0.15, 0.4) * (1 - seg(t, 0.6, 0.9)), r0 = S.smin(-lerp(rs, rb + 0.024, q), -(rb + 0.0155 - 0.075 * Math.pow(seg(y0, 0.075, 0.2), 1.4)), 0.035) * -1 - 0.0045 * seg(y0, 0.2, 0.1) + fo * (0.15 + 0.95 * seg(t, 0.3, 1)) + 0.012 * seg(t, 0.55, 1) * bk;
        // in: it falls to just below the belt's upper edge, turns under, and is gone behind the belt
        const k = t / 0.62, y1 = t < 0.62 ? lerp(0.215, 0.09, k) : t < 0.8 ? lerp(0.09, 0.082, seg(t, 0.62, 0.72)) + 0.008 * seg(t, 0.7, 0.8) : lerp(0.09, 0.1, (t - 0.8) / 0.2), fi = 0.0045 * sin(a * 15 + 1.2 * sin(a * 4)) + 0.003 * sin(a * 26 + 1);
        const r1 = t < 0.62 ? lerp(out(shirtF, a, Math.max(0.05, y1 - P.spY), 0), rt + 0.021, seg(k, 0.45, 1)) + 0.016 * sin(PI * c01((k - 0.3) / 0.85)) + 1.5 * fi * seg(k, 0.3, 1) : lerp(rt + 0.024 + fi, rt - 0.008, seg(t, 0.62, 0.84));
        const y = lerp(y0, y1, tk), r = lerp(r0, r1, tk) + (j === 0 ? -0.007 : j === 1 ? 0 : 0.0018) * (1 - seg(t, 0.2, 0.4)), v = j * W + i, x = sin(a) * r, z = cos(a) * r;
        // (the breast's points: in the spine's space, whose joint stands at 0, spY, -0.01 in the hips')
        A.b.set([x, y, z], v * 3); A.a.set([x, y - P.spY, z + (y > 0.15 ? 0 : 0.01 * seg(y, 0.15, 0.05))], v * 3); A.w[v] = 1 - seg(y, 0.075, 0.15); A.h[v] = (1 - tk) * seg(y0, 0.07, hem);
        if (j) ar += 0.022; A.uv[v * 2] = i / SKU * 0.98 * 7; A.uv[v * 2 + 1] = ar * 7;
        let kk = 1; if (y0 > 0.12) { const ys = y - P.spY, f = shirtF, r2 = rs, X = sin(a) * r2, Z = cos(a) * r2, h = 0.004, d0 = f(X, ys, Z); let nx = f(X + h, ys, Z) - d0, ny = f(X, ys + h, Z) - d0, nz = f(X, ys, Z + h) - d0; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (j < SKN) A.n.set([nx, ny, nz], v * 3); const a1 = c01(f(X + nx * 0.018, ys + ny * 0.018, Z + nz * 0.018) / 0.018), a2 = c01(f(X + nx * 0.05, ys + ny * 0.05, Z + nz * 0.05) / 0.05); kk = lerp((0.5 + 0.5 * a1) * (0.72 + 0.28 * a2), 1, seg(y0, 0.17, 0.12)); }
        col(x, y - P.spY, z, x, 0, z, o); const e = kk * 1 - 0.16 * Math.exp(-Math.pow((t - 0.955) * 60, 2)) * (1 - tk), oc = (1 - 0.3 * c01(0.35 - fo * 45) * seg(t, 0.2, 0.7) * (1 - tk) - 0.22 * c01(-fi * 160) * seg(k, 0.4, 0.9) * tk) * (tk > 0.5 && t > 0.7 ? lerp(1, 0.55, (tk - 0.5) * 2) : 1); for (let c = 0; c < 3; c++) A.col[v * 3 + c] = Math.pow(o[c], 2.2) * e * oc;
      }
      for (let j = 1; j <= SKI; j++) { const v = (SKV + j) * W + i, f = (SKV + 1 - j) * W + i; for (let c = 0; c < 3; c++) A.col[v * 3 + c] = A.col[f * 3 + c] * (0.8 - 0.14 * j); A.uv[v * 2] = A.uv[f * 2]; A.uv[v * 2 + 1] = A.uv[f * 2 + 1]; }
    }
    for (let j = 0; j < SKV + SKI; j++) for (let i = 0; i < SKU; i++) { const p = j * W + i, q = p + W; A.idx.push(p, q, p + 1, p + 1, q, q + 1); }
    return A;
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
  const lostGeo = () => gk('c_lost', () => {
    const P = PL, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P);
    // (the creases are worked out only by the surface: they are most of what the shapes cost)
    // the shirt: a size too big and never changed, wet through under the arms and down the back; it hangs in folds from the breast and is
    // bunched over the belt. The collar sprung open, one wing of it up. A pocket on the left breast
    const wrk = (d, x, y, z, s) => (d > 0.03 || d < -0.03 ? 0 : 0.011 * (fbm(x * 8 + s, y * 13, z * 8) - 0.5)), rib = (x, y, z) => 0.0035 * sin(y * 92 + Math.abs(x) * 26) * c01((Math.abs(x) - 0.045) * 14) * c01((y - T * 0.28) * 9) * c01((T * 0.72 - y) * 9) * c01(-z * 20);
    const over = (x, y, z) => { const a = Math.atan2(x, z), d = S.smin(S.smin(trunk(x, y, z) - 0.017, S.ell(x, y, z, 0, T * 0.45, 0.006, P.shX * 0.84, T * 0.5, 0.115), 0.07), S.ell(x, y, z, 0, 0.034, 0.004, 0.153, 0.058, 0.117), 0.05) - 0.0062 * sin(a * 9 + y * 7 + 1.4 * sin(y * 11)) * c01((T * 0.62 - y) * 5) - 0.004 * sin(y * 44 + x * 38) * c01((Math.abs(x) - 0.08) * 12) * c01((y - T * 0.55) * 8); return d - wrk(d, x, y, z, 3) - rib(x, y, z); };
    const shirtF = (x, y, z) => {
      let d = over(x, y, z) + 0.016 * c01((Math.abs(x) - 0.142) * 26) * c01((y - T * 0.62) * 14);
      d = S.smin(d, S.smax(d - 0.0052, Math.abs(x - 0.004) - 0.0155, 0.002), 0.0015);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.88, -0.014, 0, T + 0.05, -0.002, 0.08, 0.064), 0.016);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.84, 0.125, 0, T + 0.1, 0.045, 0.01, 0.07), 0.01);
      return S.smax(d, 0.045 - y, 0.006);   // (below this: its skirt, a cloth of its own)
    };
    const frontZ = (x, y) => { let z = 0.24; for (let i = 0; i < 60 && z > 0; i++) { const d = shirtF(x, y, z); if (d < 0.0006) break; z -= Math.max(0.0008, d * 0.7); } return z; };
    const shirtCol = damped(SHIRTC, 2, (x, y, z) => 0.3 * c01(1 - Math.hypot(Math.abs(x) - 0.15, (y - T * 0.72) * 0.8, z) * 7) + 0.16 * c01(-z * 9) * c01((y - 0.1) * 4) + 0.2 * c01((y - T * 0.93) * 10));
    Gm.shirt = sculpt(shirtF, [-0.27, 0.02, -0.2], [0.27, T + 0.1, 0.21], 0.0125, shirtCol, 7);
    // the collar's two wings: the right laid down, the left standing against the jaw
    const wing = (s, up) => cord([[s * 0.014, T * 0.93, 0.098], [s * 0.045, T * 0.985 + up * 0.012, 0.082 + up * 0.012], [s * 0.076, T + 0.022 + up * 0.03, 0.026], [s * 0.072, T + 0.032 + up * 0.02, -0.03]], (t) => 0.021 * (1 - 0.35 * t) * Math.min(1, t * 9 + 0.35), { flat: 0.22, sides: 7, rings: 12, up: [s * 0.5, 0.3 - up * 0.6, 0.8] });
    Gm.collar = paint(cmerge([wing(-1, 0), wing(1, 1)]), damped(SHIRTC, 5, () => 0.2), 9);
    Gm.studs = paint(cmerge([0.1, 0.26, 0.42, 0.58].map((k) => xf(new THREE.CylinderGeometry(0.0066, 0.0066, 0.004, 9), [0.004, T * k, frontZ(0.004, T * k) + 0.001], [PI / 2, 0, 0]))), flat([0.36, 0.33, 0.26]));
    const kz = frontZ(0.013, T * 0.84) + 0.006, pz = frontZ(-0.022, T * 0.5) + 0.008; Gm.at = { knot: [0.013, T * 0.84, kz], pass: [-0.022, T * 0.5, pz] };
    // the pocket, a pen still in it
    Gm.pocket = paint(sheet((u, v, o) => { const x = 0.112 - 0.068 * u, y = T * 0.75 - 0.078 * v * (1 - 0.1 * Math.abs(u - 0.5)); o[0] = x; o[1] = y; o[2] = frontZ(x, y) + 0.0045 + 0.004 * (1 - v) * sin(u * PI); }, 6, 6, 0.004), damped(SHIRTC, 31, (x, y) => c01((T * 0.62 - y) * 14) * 0.4), 8);
    Gm.pen = cmerge([paint(xf(new THREE.CylinderGeometry(0.0042, 0.0042, 0.05, 7), [0.098, T * 0.755, frontZ(0.098, T * 0.75) + 0.004], [-0.1, 0, 0.06]), flat([0.07, 0.09, 0.16])), paint(xf(new THREE.BoxGeometry(0.0034, 0.034, 0.003), [0.098, T * 0.75, frontZ(0.098, T * 0.75) + 0.0105], [-0.1, 0, 0.06]), flat([0.5, 0.48, 0.42]))]);
    Gm.skirt = skirtOf(P, shirtF, shirtCol);
    Gm.belt = sculpt((x, y, z) => { const h = pelvisFn(P)(x, y, z); let d = S.smax(h - 0.021, Math.abs(y - 0.075) - 0.017, 0.003); d = S.smin(d, S.box(x, y, z, 0.012, 0.075, 0.118, 0.022, 0.018, 0.006, 0.003), 0.002); return d; }, [-0.24, 0.03, -0.17], [0.24, 0.12, 0.17], 0.0085, (x, y, z, nx, ny, nz, o) => { const b = z > 0.112 && Math.abs(x - 0.012) < 0.024, k = 0.8 + 0.4 * vn(x * 80, y * 80, z * 80); o[0] = (b ? 0.45 : 0.1) * k; o[1] = (b ? 0.4 : 0.07) * k; o[2] = (b ? 0.28 : 0.05) * k; }, 9);
    const slack = damped(TROUC, 12, (x, y) => c01((-y - 0.1) * 0.5) * 0.4, 0.2);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.018 - 0.003 * sin(x * 34 + y * 30), [-0.24, -0.2, -0.2], [0.24, 0.13, 0.2], 0.0162, slack, 17);
    const ua = upperArmFn(P), fa = forearmFn(P);
    // long sleeves, stuck to the arm above, the cuffs undone and gone brown
    const CU = -P.A2 - 0.012, armF = (x, y, z) => {
      const a = Math.atan2(x, z), v = y + P.A1, el = Math.exp(-Math.pow(v / 0.075, 2));
      let u = S.smin(ua(x, y, z) - 0.011, S.cone(x, y, z, 0, -0.02, 0, 0, -P.A1 - 0.01, 0, 0.066, 0.053), 0.03) + 0.004 * sin(a * 5 + y * 13);
      let d = S.smin(fa(x, v, z) - 0.012, S.cone(x, v, z, 0, -0.01, 0, 0, CU + 0.07, 0, 0.05, 0.043), 0.02) - 0.003 * sin(a * 5 + v * 20) * c01(-v * 20); d = S.smin(d, S.cone(x, v, z, 0, CU + 0.066, 0, 0, CU, 0.002, 0.045, 0.05), 0.006);
      d = S.smin(u, d, 0.02) - 0.0046 * sin(y * 58 + 2.2 * sin(a + 0.6)) * c01((-y - 0.12) * 9) * c01((v - CU - 0.05) * 20);
      // (gathered in the crook of the elbow, stretched over the point of it)
      return d - 0.0042 * sin(v * 112 + 1.4 * sin(a * 2)) * el * c01(0.55 + cos(a)) - wrk(d, x, y, z, 8) * 0.8;
    };
    Gm.sleeve = tubeOf(armF, [0.105, 0, -0.03, -0.06, -0.09, -0.12, -0.15, -0.18, -0.21, -0.235, -0.255, ...[...Array(12)].map((_, k) => -0.27 - k * 0.0118), -0.415, -0.435, -0.46, -0.485, -0.51, -0.532, -0.547, -0.555, -0.565, -0.585, -0.602, -0.613], 24, { yj: -P.A1, band: 0.062, cap: 3, inner: 0.0065, col: damped(SHIRTC, 14, (x, y) => c01(y * 4 + 0.2) * 0.35 + c01((CU - P.A1 + 0.09 - y) * 9) * 0.34 + 0.1 * Math.exp(-Math.pow((y + P.A1) * 14, 2))), uv: 7 });
    Gm.wrist = sculpt((x, y, z) => fa(x, y, z), [-0.05, -P.A2 - 0.02, -0.05], [0.05, CU + 0.08, 0.05], 0.0075, (x, y, z, nx, ny, nz, o) => handCol(x, 0, z, nx, ny, nz, o), 14);
    Gm.handR = sculpt(handFn(P, LCURL, [0.55, 0.4]), [-0.05, -0.235, -0.075], [0.11, 0.03, 0.085], 0.0062, handCol, 16); Gm.handL = flipX(Gm.handR);
    // the trousers: the seat and the knees gone baggy; trodden down at the heel
    const th = thighFn(P), sh = shinFn(P);
    const HEM = -P.L2 + 0.0, legF = (x, y, z) => {
      const v = y + P.L1, a = Math.atan2(x, z), kn = Math.exp(-Math.pow(v / 0.085, 2));
      let u = S.smin(th(x, y, z) - 0.015, S.cone(x, y, z, 0, -0.1, 0, 0, -P.L1, 0.004, 0.074, 0.058), 0.03) - 0.004 * sin(y * 40 + x * 26 + z * 10) * c01((-y - 0.2) * 5) * (1 - kn);
      let d = S.cone(x, v, z, 0, 0.0, 0.004, 0, HEM + 0.02, -0.004, 0.057, 0.063) - 0.0052 * sin(v * 52 + x * 22 + z * 14) * c01((-v - 0.18) * 7); d = S.smin(d, sh(x, v, z) - 0.016, 0.02); d = S.smin(d, S.sph(x, v, z, 0, 0.004, 0.008, 0.047), 0.035);
      // (baggy at the knee, creased behind it)
      d = S.smin(u, d, 0.025); return d - 0.0045 * sin(v * 92 + 1.3 * sin(a * 2)) * kn * c01(0.4 - cos(a)) - 0.003 * sin(v * 70 + a * 3 + 1) * kn * c01(cos(a)) - wrk(d, x, y, z, 15) * 0.9;
    }, HB = HEM - P.L1 - 0.018;
    Gm.leg = tubeOf(legF, [0.1, 0, -0.04, -0.08, -0.12, -0.16, -0.2, -0.24, -0.28, -0.315, -0.342, ...[...Array(12)].map((_, k) => -0.36 - k * 0.0127), -0.525, -0.56, -0.595, -0.63, -0.665, -0.7, -0.735, -0.77, -0.8, -0.825, -0.845, HB], 24, { yj: -P.L1, band: 0.07, cap: 3, inner: 0.007, hem: (a) => 0.026 * c01(-cos(a) * 1.5) + 0.004 * sin(a * 5) - 0.004 * c01(cos(a)),
      col: (x, y, z, nx, ny, nz, o) => { slack(x, y, z, nx, ny, nz, o); const v = y + P.L1, w = c01((-v - 0.2) * 3) * 0.35, kn = c01(1.12 - Math.hypot(x * 0.9, v * 0.8, z - 0.06) * 13) * (0.6 + 0.6 * fbm(x * 30, y * 30, z * 30)); for (let i = 0; i < 3; i++) o[i] = lerp(lerp(o[i], STAIN[i] * 0.42, w), [0.33, 0.27, 0.15][i], c01(kn) * 0.5); }, uv: 17 });
    Gm.shoe = sculpt((x, y, z) => { const a = -P.ank; let d = footFn(P, false)(x, y, z) - 0.01; d = S.smin(d, S.box(x, y, z, 0.0, a + 0.004, 0.045, 0.048, 0.012, 0.13, 0.012), 0.012); d = S.smin(d, S.box(x, y, z, 0, a + 0.006, -0.045, 0.04, 0.016, 0.035, 0.008), 0.006); d = S.smin(d, S.tor(x, y, z, 0, 0.004, 0.004, 0, 0.98, -0.2, 0.038, 0.009), 0.008); return S.smax(d, -(y - a + 0.012), 0.004); }, [-0.075, -P.ank - 0.025, -0.1], [0.075, 0.05, 0.215], 0.0094, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 26, y * 26, z * 26), sc = c01((z - 0.12) * 12) * c01((vn(x * 60, y * 60, z * 60) - 0.45) * 5) * 0.5, sole = y < -P.ank + 0.012 ? 0.6 : 1, k = (0.75 + 0.5 * n) * sole; o[0] = lerp(SHOEC[0] * k, 0.3, sc); o[1] = lerp(SHOEC[1] * k, 0.22, sc); o[2] = lerp(SHOEC[2] * k, 0.14, sc); }, 9);
    Gm.lace = paint(cmerge([0, 1, 2].map((i) => cord([[-0.022, -0.012 - i * 0.012, 0.045 + i * 0.02], [0, -0.004 - i * 0.012, 0.052 + i * 0.02], [0.022, -0.012 - i * 0.012, 0.045 + i * 0.02]], 0.0026, { sides: 4, rings: 5 }))), flat([0.09, 0.07, 0.055]));
    // the head: a face like any other, all of it in the dark of the hair. Nothing in the eyes; the jaw hangs
    Gm.head = sculpt(headFn(P, { gaunt: 0.6, gape: 0.55 }), [-0.1, -0.06, -0.13], [0.1, 0.31, 0.14], 0.0085, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 40, y * 40, z * 40), f = c01((z - 0.005) * 16) * c01((y - 0.055) * 22), k = (0.8 + 0.36 * n) * lerp(1, 0.1, f); o[0] = SKINC[0] * k; o[1] = SKINC[1] * k * (1 - 0.08 * f); o[2] = SKINC[2] * k * (1 - 0.14 * f);
    }, 12);
    // the hair: matted to the skull, clotted into tails at the nape and over the ears
    const kd = P.hd, tuft = (P0, r, fl) => cord(P0, (t) => r * Math.min(1, 0.55 + t * 2.2) * Math.pow(1 - t, 0.5), { sides: 5, rings: 9, flat: fl || 0.45, up: [P0[0][0] * 5, 0.25, P0[0][2] * 5 + 0.05] });
    const wetHair = (x, y, z, nx, ny, nz, o) => { const n = vn(x * 160, y * 22, z * 160), k = 0.6 + 0.9 * n * n; o[0] = HAIRC[0] * k; o[1] = HAIRC[1] * k; o[2] = HAIRC[2] * k; };
    Gm.hair = cmerge([sculpt((x, y, z) => {
      const a = Math.atan2(x, z); let d = S.ell(x, y, z, 0, 0.206 * kd, -0.017 * kd, 0.081 * kd, 0.094 * kd, 0.103 * kd) - 0.0035 * sin(a * 23 + y * 30) - 0.002 * sin(a * 51);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.13 * kd, 0.085 * kd, 0.058 * kd, 0.098 * kd, 0.07 * kd), 0.012); return S.smax(d, 0.105 * kd - y + Math.min(0, z) * 0.3, 0.012);
    }, [-0.105, 0.08, -0.14], [0.105, 0.32, 0.11], 0.0076, wetHair, 9)].concat([...Array(26)].map((_, i) => { const a = 1.12 + i / 25 * 4.06, r = 0.085 * kd, x = sin(a) * r, z = cos(a) * r * 1.16 - 0.016, bk = c01(-cos(a) * 1.4), l = 0.1 + 0.035 * hsh(i) + 0.02 * bk, w = (hsh(i + 40) - 0.5) * 0.022, cr = i & 1 ? 0.004 : -0.002; return paint(tuft([[x * 0.93, 0.2 * kd, z * 0.93], [x * 1.03, 0.14 * kd, z * (1.03 - 0.04 * bk)], [x * (0.92 - 0.1 * bk) + w * 0.5, 0.14 * kd - l * 0.6, z * (0.92 - 0.16 * bk) - cr], [x * (0.82 - 0.16 * bk) + w, 0.14 * kd - l, z * (0.84 - 0.18 * bk) - cr]], 0.0205, 0.4), wetHair, 9); })));
    // the front of it, hung from the brow (its own joint there: it hangs straight down however the head is held): long tails down over
    // the face, those in the middle past the chin
    Gm.bang = paint(cmerge([...Array(19)].map((_, i) => { const u = i / 18 * 2 - 1, x = u * 0.072 * kd, z = -0.012 - 0.052 * u * u, l = (0.215 - 0.085 * u * u) * (0.78 + 0.34 * hsh(i * 3 + 1)), w = (hsh(i + 9) - 0.5) * 0.03, f = (hsh(i + 70) - 0.4) * 0.018; return tuft([[x * 0.82, 0.03 - 0.02 * u * u, z - 0.022], [x, 0.006 - 0.02 * u * u, z + 0.012 + f], [x + w * 0.4, -l * 0.5, z + 0.014 + f], [x + w, -l, z + 0.004 + f * 0.5]], 0.0125 + 0.004 * hsh(i + 20)); })), wetHair, 9);
    // the tie: its knot dragged down and to one side; its two tails (hung from the knot, a joint of its own)
    Gm.knot = paint(xf(new THREE.SphereGeometry(1, 9, 7), [0, 0, 0], [0.2, 0, 0.16], [0.018, 0.021, 0.013]), damped(TIEC, 21, null, 0.3), 20);
    Gm.noose = paint(cmerge([-1, 1].map((s) => cord([[0.0, 0.0, 0.002], [s * 0.042, 0.052, 0.089 - kz], [s * 0.074, 0.098, 0.036 - kz], [s * 0.062, 0.116, -0.012 - kz]], 0.0085, { flat: 0.35, sides: 6, rings: 9, up: [s * 0.4, 0.3, 0.9] }))), damped(TIEC, 22, null, 0.3), 14);
    const stripe = (x, y, z, nx, ny, nz, o) => { damped(TIEC, 23, () => -0.2, 0.3)(x, y, z, nx, ny, nz, o); if (((y * 1.0 + x * 0.9) * 19 % 1 + 1) % 1 < 0.24) { o[0] = lerp(o[0], 0.46, 0.7); o[1] = lerp(o[1], 0.4, 0.7); o[2] = lerp(o[2], 0.26, 0.7); } };
    const blade = (len, w0, w1, dz, dx) => sheet((u, v, o) => { const w = lerp(w0, w1, Math.pow(v, 0.8)), tip = v > 0.88 ? (1 - (v - 0.88) / 0.12) : 1; o[0] = -(u - 0.5) * 2 * w * Math.max(0.03, tip) + dx * v; o[1] = -0.006 - len * v; o[2] = dz + 0.012 * sin(v * 7 + u) * v + 0.004 * cos((u - 0.5) * 3); }, 5, 34, 0.004);
    Gm.tie = paint(cmerge([blade(0.365, 0.0145, 0.036, 0.006, 0.0), blade(0.3, 0.012, 0.021, -0.004, 0.018)]), stripe, 14);
    // the pass: its strap about the neck down to a clip; the card in its case (hung from the clip)
    Gm.strap = paint(cmerge([-1, 1].map((s) => cord([[-0.022, T * 0.5, pz - 0.002], [s * 0.026 - 0.014, T * 0.62, frontZ(s * 0.026 - 0.014, T * 0.62) + 0.004], [s * 0.048 - 0.006, T * 0.76, frontZ(s * 0.048 - 0.006, T * 0.76) + 0.004], [s * 0.066, T * 0.9, frontZ(s * 0.066, T * 0.9) + 0.004], [s * 0.074, T + 0.025, 0.0], [s * 0.03, T + 0.055, -0.055], [0, T + 0.05, -0.066]], 0.0062, { flat: 0.18, sides: 6, rings: 22, up: [s * 0.3, 0.2, 0.9] }))), flat([0.09, 0.13, 0.19], 0.3), 12);
    const bx = (w, h, d, x, y, z) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z]);
    Gm.card = cmerge([paint(cmerge([bx(0.006, 0.018, 0.006, 0, -0.007, 0), bx(0.014, 0.007, 0.004, 0, -0.018, 0)]), flat([0.42, 0.41, 0.38])), paint(bx(0.062, 0.094, 0.0045, 0, -0.068, 0), flat([0.5, 0.48, 0.38], 0.16)), paint(bx(0.054, 0.084, 0.001, 0, -0.068, 0.0026), flat([0.66, 0.62, 0.48], 0.3)),
      paint(bx(0.024, 0.03, 0.001, -0.011, -0.052, 0.0032), (x, y, z, nx, ny, nz, o) => { const k = 0.2 + 0.12 * vn(x * 300, y * 300, 1); o[0] = k; o[1] = k * 0.95; o[2] = k * 0.8; }), paint(bx(0.054, 0.009, 0.001, 0, -0.03, 0.0032), flat([0.16, 0.24, 0.34], 0.3)), paint(cmerge([bx(0.036, 0.0035, 0.001, -0.006, -0.078, 0.0032), bx(0.044, 0.003, 0.001, -0.002, -0.087, 0.0032), bx(0.03, 0.003, 0.001, -0.009, -0.095, 0.0032)]), flat([0.2, 0.18, 0.15], 0.2))]);
    return named(Gm);
  });

  // now and then a jerk goes through a body: -1..1, quiet between. (From a foe's own clock and the number it is given: nothing to send)
  const jerk = (t, sd) => { const c = Math.floor(t * 0.8 + sd), u = (t * 0.8 + sd - c - hsh(c * 1.7 + sd) * 0.6) / 0.24; return hsh(c + sd * 3) > 0.5 && u > 0 && u < 1 ? sin(u * PI * 5) * (1 - u) : 0; };
  // where a foot is in a run, at w: c as gait() gives it (z, y, pitch, the right first)
  const _rg = [0, 0, 0, 0, 0, 0];
  const rgait = (w, S, lift) => {
    for (let i = 0; i < 2; i++) {
      let c = w / TAU + (i ? 0.5 : 0); c -= Math.floor(c); const j = i * 3;
      if (c < 0.36) { const u = c / 0.36; _rg[j] = S * (0.4 - u); _rg[j + 1] = 0.02 * seg(u, 0.75, 1); _rg[j + 2] = 0.7 * seg(u, 0.55, 1) - 0.12 * (1 - seg(u, 0, 0.3)); }
      else { const u = (c - 0.36) / 0.64; _rg[j] = S * (-0.6 + sm(u)); _rg[j + 1] = lift * Math.pow(sin(PI * Math.pow(u, 0.72)), 1.2) + 0.02 * (1 - u); _rg[j + 2] = 1.15 * Math.pow(1 - u, 1.4) - 0.12 * u; }
    }
    return _rg;
  };
  // what each frame a foe of these tells its own body: how fast it really goes, how far along its stride it is, how far it has risen
  const feeder = (stride) => ({ on: false, v: 0, m: 0, run: 0, ph: 0, fd: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, pz: 0, stride });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 14 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.run = U.damp(b.run, seg(b.v / top, 0.95, 1.3), 9, dt);
      b.fd = d; b.ph += d / s * TAU / lerp(b.stride[0], b.stride[1], b.run);
      // (its body squared to where it goes: +1 straight on, -1 backing)
      b.fw = U.damp(b.fw === undefined ? 1 : b.fw, d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1, 9, dt);
      b.sd = U.damp(b.sd || 0, d > 1e-4 ? cl(((p.x - b.px) * cos(e.yaw) - (p.z - b.pz) * sin(e.yaw)) / d, -1, 1) : 0, 9, dt);
    }
    b.vx = U.damp(b.vx || 0, b.on && dt > 1e-5 ? cl((p.x - b.px) / dt, -14, 14) : 0, 14, dt); b.vz = U.damp(b.vz || 0, b.on && dt > 1e-5 ? cl((p.z - b.pz) / dt, -14, 14) : 0, 14, dt);
    b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = s; b.on = true; b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0;
    if (e.state === 'spawn' && b.top === undefined) { const w = G.world, r = w && w.raycast ? w.raycast(V(p.x, p.y + 1, p.z), V(0, 1, 0), 9) : null; b.top = r ? r.t + 1 : 3.4; }
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    // (stunned, afraid: how far. The flex sags and shrinks by these itself; the lost one is tipped as every other foe is, enemies.js pose)
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk || 0, S && S.stun > 0 && !ice ? 1 : 0, 5, dt); b.fk = U.damp(b.fk || 0, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  // a skill's wind-up (foeskill.js; the only one that comes to these by a.wind: their own blows are laid over them afterwards, foemoves_h.js),
  // let down in a sixth of a second once it is over
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));
  // the poses of a blow (foemoves_h.js) are the body's own, reached for afresh; they are handed over as what they add to the pose it had, so
  // that a blow broken off lets go of them little by little
  const layOver = (J, list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]);
    fn();
    const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z];
      o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]);
      for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); }
    }
  };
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
  // the skirt of its shirt on the body as it now stands: between the breast and the hips, hung by its own weight, off the thighs and the seat
  const sqrt = Math.sqrt, QD = new THREE.Quaternion(), DV = V(), KN = [V(), V()], HJ = [V(), V()];
  function skirtOn(J, Gm, mat, b, lag) {
    const A = Gm.skirt, W = SKU + 1, n = A.w.length, N0 = W * (SKV + 1), pa = new Float32Array(A.b), na = new Float32Array(n * 3), geo = clothGeo(A, pa, na, 'skirt', 0.5, 0.05), ps = geo.attributes.position, nr = geo.attributes.normal, P = PL, { root, hips, spine, L } = J, was = new Float32Array(20).fill(9);
    geo.setIndex(A.idx);
    let laid = false;
    function drape() {
      if (laid && unseen(b)) return;
      // (as it was: nothing to lay)
      let same = true, c = 0; const see = (v) => { const d = was[c] - v; if (d > 1e-4 || d < -1e-4) { same = false; was[c] = v; } c++; };
      for (const o of [root, hips, spine, L[0].hip, L[1].hip]) { see(o.quaternion.x); see(o.quaternion.y); see(o.quaternion.z); } see(lag.x); see(lag.z); if (same) return; laid = true;
      spine.updateMatrix(); const e = spine.matrix.elements;
      QD.copy(root.quaternion).multiply(hips.quaternion).invert(); DV.set(0, -1, 0).applyQuaternion(QD); const gx = cl(DV.x + lag.z * 0.25, -1, 1) * 0.085, gy = (DV.y + 1) * 0.06, gz = cl(DV.z + lag.x * 0.25, -1, 1) * 0.085;
      for (let i = 0; i < 2; i++) { const l = L[i].hip; l.updateMatrix(); HJ[i].copy(l.position); KN[i].set(0, -P.L1, 0).applyMatrix4(l.matrix); }
      const e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], e10 = e[10], e12 = e[12], e13 = e[13], e14 = e[14], WW = A.w, HH = A.h, Aa = A.a, Ab = A.b, An = A.n, W3 = W * 3, LL = P.L1 * P.L1;
      const a0x = HJ[0].x, a0y = HJ[0].y, a0z = HJ[0].z, b0x = KN[0].x - a0x, b0y = KN[0].y - a0y, b0z = KN[0].z - a0z, a1x = HJ[1].x, a1y = HJ[1].y, a1z = HJ[1].z, b1x = KN[1].x - a1x, b1y = KN[1].y - a1y, b1z = KN[1].z - a1z;
      for (let v = 0, i = 0; v < N0; v++, i += 3) {
        const w = WW[v], u = 1 - w, h = HH[v], bx = Ab[i], bz = Ab[i + 2]; let x = bx * w, y = Ab[i + 1] * w, z = bz * w;
        if (u > 0) { const ax = Aa[i], ay = Aa[i + 1], az = Aa[i + 2]; x += u * (e0 * ax + e4 * ay + e8 * az + e12); y += u * (e1 * ax + e5 * ay + e9 * az + e13); z += u * (e2 * ax + e6 * ay + e10 * az + e14); }
        if (h > 0) { const rl = 1 / sqrt(bx * bx + bz * bz), ox = bx * rl, oz = bz * rl, k = h * h, g = gx * ox + gz * oz, d = g > 0 ? g : 0, s = (gx * oz - gz * ox) * 0.35; x += k * (ox * d + oz * s); z += k * (oz * d - ox * s); y += k * gy; }
        // off the seat (its top is a dome), and off the thighs, where they come up under it
        if (h > 0 || (u > 0.02 && w > 0)) { const s = u > 0.02 ? 1 : 0, px = x * (s ? 5.882 : 5.747), py = (y - 0.07) * (s ? 8.333 : 8.065), pz = z * (s ? 10 : 9.615), k2 = px * px + py * py + pz * pz; if (k2 < 1 && k2 > 0.0025) { const k = 1 / sqrt(k2); x *= k; y = 0.07 + (y - 0.07) * k; z *= k; } }
        if (h > 0) {
          const r = x > 0, ax = r ? a1x : a0x, ay = r ? a1y : a0y, az = r ? a1z : a0z, cx = r ? b1x : b0x, cy = r ? b1y : b0y, cz = r ? b1z : b0z; let t = ((x - ax) * cx + (y - ay) * cy + (z - az) * cz) / LL; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const dx = x - ax - cx * t, dy = y - ay - cy * t, dz = z - az - cz * t, D = dx * dx + dy * dy + dz * dz, R = 0.087 - 0.014 * t; if (D < R * R && D > 1e-8) { const g = R / sqrt(D) - 1; x += dx * g; y += dy * g * 0.5; z += dz * g; }
        }
        pa[i] = x; pa[i + 1] = y; pa[i + 2] = z;
      }
      // (where it has been pushed off the seat there is no edge in it)
      for (let q = 0; q < 2; q++) for (let i = W3 * 2, v = W * 2; i < W3 * (SKV - 3); i += 3, v++) { const f = 0.4 * (1 - HH[v]); pa[i] += ((pa[i - W3] + pa[i + W3]) * 0.5 - pa[i]) * f; pa[i + 1] += ((pa[i + 1 - W3] + pa[i + 1 + W3]) * 0.5 - pa[i + 1]) * f; pa[i + 2] += ((pa[i + 2 - W3] + pa[i + 2 + W3]) * 0.5 - pa[i + 2]) * f; }
      for (let j = 0, v = 0; j <= SKV; j++) {
        const up = j ? W3 : 0, dn = j < SKV ? W3 : 0, f = j < SKN ? (j > 1 ? (j - 1) / (SKN - 1) : 0) : 1, g = 1 - f;
        for (let i = 0; i < W; i++, v += 3) {
          const l = i ? v - 3 : v + (SKU - 1) * 3, r = i < SKU ? v + 3 : v - (SKU - 1) * 3, o = v - up, d = v + dn, qx = pa[r] - pa[l], qy = pa[r + 1] - pa[l + 1], qz = pa[r + 2] - pa[l + 2], sx = pa[d] - pa[o], sy = pa[d + 1] - pa[o + 1], sz = pa[d + 2] - pa[o + 2];
          let nx = sy * qz - sz * qy, ny = sz * qx - sx * qz, nz = sx * qy - sy * qx, k = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1);
          if (g > 0) { const a = An[v], c = An[v + 1], h = An[v + 2]; nx = nx * k * f + g * (e0 * a + e4 * c + e8 * h); ny = ny * k * f + g * (e1 * a + e5 * c + e9 * h); nz = nz * k * f + g * (e2 * a + e6 * c + e10 * h); k = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1); }
          na[v] = nx * k; na[v + 1] = ny * k; na[v + 2] = nz * k;
        }
      }
      // the inside of it, up from the hem: the cloth has a thickness
      for (let j = 1; j <= SKI; j++) for (let i = 0, v = (SKV + j) * W3, f = (SKV + 1 - j) * W3; i < W3; i++, v++, f++) { pa[v] = pa[f] - na[f] * SKT; na[v] = -na[f]; }
      ps.needsUpdate = nr.needsUpdate = true;
    }
    return sew(hips, geo, mat, drape);
  }
  B.lost = function (root, M) {
    const P = PL, T = P.T, Gm = lostGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const cloth = mkMat(M, { roughness: 0.96 }, 'linen'), wool = mkMat(M, { roughness: 0.98 }, 'weave'), wet = mkMat(M, { roughness: 0.42 }, null);
    const skin = coat(M.skin, 'skin', { roughness: 0.7 }), hide = coat(M.sec, 'leather', { roughness: 0.62 });
    put(spine, Gm.shirt, cloth); put(spine, Gm.collar, cloth); put(spine, Gm.studs, hide); put(spine, Gm.pocket, cloth); put(spine, Gm.pen, hide); put(hips, Gm.belt, hide); put(hips, Gm.seat, wool);
    const b = feeder([1.22, 2.35]), sewn = [];
    for (const A of arms) { sewn.push(tubeOn(A.sh, A.el, Gm.sleeve, cloth, b, A.s > 0, 'sleeve')); put(A.el, Gm.wrist, skin); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, skin); }
    for (const l of L) { sewn.push(tubeOn(l.hip, l.kn, Gm.leg, wool, b, l.s > 0, 'leg')); put(l.an, Gm.shoe, hide); put(l.an, Gm.lace, hide); }
    put(head, Gm.head, skin); put(head, Gm.hair, wet);
    const bang = joint(head, 0, 0.262 * P.hd, 0.082 * P.hd); put(bang, Gm.bang, wet);
    const knotJ = joint(spine, ...Gm.at.knot); put(knotJ, Gm.knot, wool); put(knotJ, Gm.noose, wool); const tie = joint(knotJ, 0, -0.012, 0.006); put(tie, Gm.tie, wool);
    put(spine, Gm.strap, wool); const pass = joint(spine, ...Gm.at.pass); put(pass, Gm.card, hide);
    const st = {}, all = [root, hips, spine, head, bang, tie, pass, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])];
    const tg = V(), pole = V(), fl0 = V(), inv = new THREE.Matrix4(), sw = [0, 0, 0, 0, 0, 0], lag = { x: 0, z: 0, vx: 0, vz: 0 };
    let last = { t: 0 };
    sewn.push(skirtOn(J, Gm, cloth, b, lag));
    // a point on the floor (x, z from where it stands, y up from the floor) in the spine's space, however the body lies
    const floorAt = (x, y, z, out) => { root.updateMatrix(); inv.copy(root.matrix).invert(); return toSpine(J, out.set(x, y, z).applyMatrix4(inv)); };
    // something hung from a joint: straight down, whatever that joint's tilt (pitch: the tilt of all that carries it), swung by what the
    // body does (lag, a pendulum)
    const swing = (dt, ax, az) => { lag.vx += (-58 * (lag.x - ax) - 5.5 * lag.vx) * dt; lag.x = cl(lag.x + lag.vx * dt, -1, 1); lag.vz += (-58 * (lag.z - az) - 5.5 * lag.vz) * dt; lag.z = cl(lag.z + lag.vz * dt, -1, 1); };
    // act: a blow of its own: { k: 'clutch' | 'topple', w: its wind-up 0..1, s: the time since it struck (-1 before), l: how long since it landed (-1) }
    function pose(a, dt, act) {
      const t = a.t || 0, r = b.on ? b.run : 0, m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, still = 1 - m, tw = jerk(t, b.seed) * (act ? 0 : 1), fl = a.flinch || 0;
      const br = sin(t * 1.35 + b.seed), dr = sin(t * 0.37 + b.seed * 2), fw = b.on && b.fw < 0 ? -1 : 1;
      // the stride: a shamble with the left foot dragged, or a run with nothing held back
      const g = gait(w, 0.6 * m * fw, 0.075, 0.75); for (let i = 0; i < 6; i++) sw[i] = g[i] * (1 - r); if (r > 0.001) { const h = rgait(w, 0.92, 0.33); for (let i = 0; i < 6; i++) sw[i] += h[i] * r; }
      const s1 = sin(w), bob = -Math.abs(cos(w)) * 0.02 * m * (1 - r) + (0.05 * Math.abs(sin(w + 0.9)) - 0.075) * r;
      // blows
      const cw = act && act.k === 'clutch' ? act.w : 0, cs = act && act.k === 'clutch' ? act.s : -1, tk = act && act.k === 'topple', tw0 = tk ? act.w : 0, ts = tk ? act.s : -1;
      // clutch: the arms go up in two jerks (.12, .5) and hang there open, the head comes up; they come down round you and shut (0..0.12), are
      // held shut, and fall
      const lift = cs < 0 ? 0.5 * seg(cw, 0.05, 0.2) + 0.5 * seg(cw, 0.44, 0.6) : 1 - seg(cs, 0.45, 0.85), shut = cs < 0 ? 0 : seg(cs, 0, 0.11) * (1 - seg(cs, 0.45, 0.85)), pop = cw > 0 && cs < 0 ? (cw > 0.2 && cw < 0.3 ? 1 : 0) + (cw > 0.6 && cw < 0.7 ? 1 : 0) : 0, shiver = cs < 0 && cw > 0.62 ? sin(t * 47) : 0;
      // topple: up on its toes and over backward, the head right back; then it goes over in one piece (fall 0..1), lies, and gets itself up
      const rear = ts < 0 ? seg(tw0, 0, 0.75) : 1 - seg(ts, 0, 0.1), fall = ts < 0 ? 0 : act.l < 0 ? 0.93 * Math.pow(c01(ts / act.T), 1.5) : 1, lie = act && act.l >= 0 ? 1 - seg(act.l, 0.5, 1.05) : fall;
      b.fell = Math.min(fall, lie); b.flat = ts >= 0 && act.l >= 0; b.dk = 0;   // (how far over it is by its own doing, and whether it has come down: where its death takes it from)
      rest(t, dt, { r, m, w, still, tw, fl, br, dr, s1, bob, lift, shut, pop, shiver, rear, fall: b.fell, prone: b.flat ? lie : 0, air: ts >= 0 && act.l < 0 ? c01(ts / act.T) : 0, up: act && act.l >= 0 ? act.l : -1 });
    }
    function rest(t, dt, q) {
      const { r, m, still, tw, fl, br, dr, s1, bob, lift, shut, pop, shiver, rear, w } = q, down = q.fall, calm = 1 - Math.max(lift, down, rear);
      // getting up off its face (prone 1..0): folded in the middle, the hands on the floor, then up
      const fold = q.prone > 0 && q.prone < 1 ? sin(PI * Math.pow(q.prone, 0.55)) : 0;
      const phi = 1.5 * Math.pow(down, q.prone > 0 ? 1.3 : 1) - 0.13 * rear;
      const wt = 0.034 * still * calm;   // (its weight on the left leg when it stands)
      const hy = hy0 - 0.02 - 0.012 * still + bob + 0.085 * down * (1 - fold) - 0.05 * fl + 0.004 * br + 0.045 * rear - 0.05 * lift * (1 - shut) - 0.12 * shut - 0.42 * fold;
      root.rotation.set(phi, 0, 0.05 * s1 * m * (1 - r) * calm); root.position.set(0, 0.125 * sin(Math.min(phi, PI / 2)) * (phi > 0 ? 1 : 0), -0.25 * fold);
      hips.position.set(wt, hy, -0.03 * r - 0.1 * fold);
      hips.rotation.set(0.1 * r + 0.55 * fold, (0.1 * m + 0.14 * r) * s1 + 0.1 * dr * still * calm, -0.075 * still * calm + 0.05 * s1 * m * (1 - r));
      spine.rotation.set((0.3 + 0.1 * m * (1 - r) + 0.26 * r) * calm + 0.12 * br * 0.12 - 0.3 * lift * (1 - shut) + 0.62 * shut - 0.38 * rear + 0.05 * down + 0.45 * fold - 0.42 * fl + 0.07 * tw,
        -(0.12 * m + 0.26 * r) * s1 + 0.12 * tw + 0.5 * fl * (b.seed % 2 < 1 ? 1 : -1) * 0.5 + 0.03 * shiver, 0.09 * still * calm + 0.13 * s1 * m * (1 - r) + 0.05 * tw + 0.02 * shiver);
      // the head hangs; it lolls as it goes; only a blow brings it up
      const hp = (0.72 * still + 0.6 * m * (1 - r) - 0.3 * r) * calm, hz = (0.26 * still + 0.2 * sin(w + 0.8) * m + 0.16 * sin(w * 0.5 + 1) * r + 0.1 * dr) * calm;
      head.rotation.set(hp + 0.03 * br - 0.02 * lift - 0.3 * shut - 0.62 * rear + 0.14 * q.air + (q.prone > 0 ? 0.15 * q.prone : 0) - 0.5 * fl + 0.22 * Math.abs(tw) + 0.1 * pop, 0.14 * dr * still * calm + 0.42 * tw + (q.prone > 0 ? 0.55 * q.prone : 0), hz + 0.34 * tw - 0.24 * pop + 0.05 * shiver + 0.2 * lift * (1 - shut));
      // the legs. (The hips' lean to one side is given back at the leg, so that the feet stay under it)
      const stg = still * calm, sp = Math.max(lift, 0) * 0.5 + rear * 0.2, k = 1 - Math.max(down, fold * 0.6);
      step(L[0], P, hy, (sw[0] + 0.075 * stg - 0.15 * shut - 0.08 * lift) * k - 0.3 * fold - 0.05 * down, sw[1] * k + 0.02 * down, sw[2] * k + 0.62 * rear + 0.95 * down * (1 - fold) + 0.9 * fold, 0.075 * stg - 0.05 * sp - 0.03);
      step(L[1], P, hy, (sw[3] - 0.06 * stg + 0.34 * shut + 0.14 * lift) * k - 0.18 * fold + 0.02 * down, sw[4] * k + 0.05 * q.air, sw[5] * k + 0.62 * rear + 0.95 * down * (1 - fold) + 0.9 * fold, 0.085 * stg + 0.05 * sp + 0.03);
      // (getting up, whichever knee or sole is the lowest is on the floor)
      if (q.prone > 0 && q.prone < 1) { root.updateMatrix(); hips.updateMatrix(); let lo = 9; for (const l of L) { l.hip.updateMatrix(); l.kn.updateMatrix(); fl0.set(0, 0, 0).applyMatrix4(l.kn.matrix).applyMatrix4(l.hip.matrix).applyMatrix4(hips.matrix).applyMatrix4(root.matrix); lo = Math.min(lo, fl0.y - 0.065); fl0.copy(l.an.position).applyMatrix4(l.kn.matrix).applyMatrix4(l.hip.matrix).applyMatrix4(hips.matrix).applyMatrix4(root.matrix); lo = Math.min(lo, fl0.y - 0.07); } root.position.y -= lo * c01(fold * 3); }
      L[0].an.rotation.y = -0.16; L[1].an.rotation.y = 0.3 - 0.2 * r;
      // the arms
      for (const A of arms) {
        const s = A.s, sn = s < 0 ? s1 : -s1;
        // hung: straight down from the shoulders, dead weight, swung by the walk; in the run one reaches out for you, the other is thrown about
        hangAt(J, A, 0.683 - 0.012 * still * (s + 1), tg); tg.x += s * (0.028 + 0.04 * r); tg.z += 0.02 + 0.1 * -sn * m * (1 - r) + 0.012 * sin(t * 1.1 + s) + 0.09 * tw * (s < 0 ? 1 : -0.4);
        if (r > 0.001) { if (s < 0) fl0.set(-0.13 + 0.03 * s1, T * 0.62 + 0.07 * sin(w * 2 + 0.6), 0.5 + 0.06 * s1); else fl0.set(0.3 + 0.08 * sin(w + 0.5), T * 0.24 + 0.16 * Math.abs(s1), 0.02 + 0.42 * sin(w + PI)); tg.lerp(fl0, r * calm); }
        if (lift > 0) { fl0.set(s * (0.33 - 0.03 * shut), T + 0.1 + 0.02 * shiver * s, 0.3); tg.lerp(fl0, lift); if (shut > 0) { fl0.set(s * (0.05 + 0.02 * s), T * (0.6 - 0.06 * s), 0.56); tg.lerp(fl0, shut); } }
        if (rear > 0) { fl0.set(s * 0.27, T * 0.12, -0.3); tg.lerp(fl0, rear); }
        if (down > 0) { const lo = q.prone > 0; fl0.set(s * (0.3 - 0.03 * s), T * (lo ? 0.5 : 0.1), lo ? 0.06 : -0.26); tg.lerp(fl0, down * (1 - fold)); if (lo) { floorAt(s * 0.27, 0.05, root.position.z + lerp(0.42, 1.12, q.prone), fl0); tg.lerp(fl0, c01(fold * 1.6)); } }
        if (fl > 0) { tg.x += s * 0.16 * fl; tg.z -= 0.1 * fl; tg.y += 0.1 * fl; }
        const up = Math.max(lift, down * (1 - fold));
        reach(A, P, tg.x, tg.y, tg.z, pole.set(s * (0.45 + 0.5 * up + 0.4 * fold), -0.1 + 0.05 * up, -1 + 0.6 * up), null, s * (0.32 - 0.5 * shut));
        A.hand.rotation.x = -0.12 + 0.3 * r * (s < 0 ? 1 : 0.4) + 0.75 * lift * (1 - shut) - 0.5 * shut - 0.9 * c01(fold * 1.6) * (q.prone > 0 ? 1 : 0);
      }
      hung(dt, phi + spine.rotation.x + hips.rotation.x, m, r, s1, w, tw, down, q.prone);
    }
    // the hair over the face, the tie and the pass: they hang from it
    function hung(dt, tilt, m, r, s1, w, tw, down, prone) {
      swing(dt, -0.16 * m * (1 - r) + 0.1 * sin(w * 2) * m - 0.55 * r + 0.2 * tw, 0.22 * s1 * m + 0.3 * tw);
      const hd = tilt + head.rotation.x, flat = prone > 0 ? prone : 0;
      bang.rotation.set(cl(-hd * 0.94 + lag.x * 0.5, -1.45, 0.24) * (1 - 0.6 * flat), 0, cl(-head.rotation.z * 0.85 + lag.z * 0.6, -0.6, 0.6));
      tie.rotation.set(cl(-tilt + lag.x * 0.8, -1.35, -0.05) * (1 - 0.75 * flat), 0, cl(-spine.rotation.z + lag.z * 0.9, -0.6, 0.6)); pass.rotation.set(cl(-tilt + lag.x * 1.1, -1.4, -0.04) * (1 - 0.75 * flat), 0.12 * lag.z, cl(-spine.rotation.z + lag.z * 1.2, -0.8, 0.8));
    }
    const Q0 = { r: 0, m: 0, w: 0, still: 1, tw: 0, fl: 0, br: 0, dr: 0, s1: 0, bob: 0, lift: 0, shut: 0, pop: 0, shiver: 0, rear: 0, fall: 0, prone: 0, air: 0 };
    // over on its face, u of the way (up: getting up again from there)
    const felled = (u, up) => rest(0, 0, Object.assign({}, Q0, { fall: u, prone: up || b.flat || u >= 1 ? u : 0 }));
    // its last fall: the knees go, it hangs there on them, and over on to its face (k 0..1); one arm out before it, the other under it
    function die(k) {
      const k1 = seg(k, 0, 0.36), k2 = Math.pow(c01((k - 0.38) / 0.34), 2.1), bn = k > 0.72 ? 0.05 * Math.exp(-(k - 0.72) * 16) * Math.abs(sin((k - 0.72) * 30)) : 0;
      for (let i = 0; i < 6; i++) sw[i] = 0;
      const phi = 1.5 * k2 - bn, hy = lerp(hy0 - 0.05, 0.5, k1);
      // (on its knees the knees are where it turns about; they stay where they came down)
      root.rotation.set(phi, 0.0, 0.05 * k2); root.position.set(0, 0.12 * k2, 0.02);
      hips.position.set(0, hy, 0.02 * k1); hips.rotation.set(0.12 * k1 * (1 - k2), 0.12 * k1, 0.06 * k1);
      spine.rotation.set(lerp(0.3, 0.52, k1) * (1 - k2) + 0.03, 0.14 * k1, 0.1 * k1 * (1 - k2)); head.rotation.set(lerp(0.72, 0.95, k1) * (1 - k2) - 0.05 * k2, 0.95 * k2, 0.3 * (1 - k2));
      for (const l of L) { l.hip.rotation.set(-0.12 * k1 * (1 - k2) - (l.s < 0 ? 0 : 0.08) * k2, 0, l.s * (0.08 + (l.s < 0 ? 0 : 0.2) * k2) * k1); l.kn.rotation.set(Math.max(0.1, 1.5 * k1 * (1 - k2) + (l.s < 0 ? 0.06 : 0.16) * k2), 0, 0); l.an.rotation.set(0.95 * k1, l.s * 0.3 * k2, 0); }
      for (const A of arms) {
        hangAt(J, A, 0.68, tg); tg.x += A.s * 0.04;
        fl0.set(A.s < 0 ? -0.26 : 0.2, A.s < 0 ? T + 0.42 : T * 0.1, A.s < 0 ? 0.02 : 0.06); tg.lerp(fl0, sm(c01(k2 * 1.2)));
        reach(A, P, tg.x, tg.y, tg.z, pole.set(A.s * (0.4 + k2), -0.1, -1 + 0.9 * k2), null, A.s * 0.3); A.hand.rotation.x = -0.1;
      }
      hung(0, phi + spine.rotation.x + hips.rotation.x, 0, 0, 0, 0, 0, k2, k2);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.29, r: 0.4, fa: { vy: 0, blood: 0x5a1a10 }, br: b, core: { r: 0.18, o: V(0, hy0 + 0.22, 0) },
      hits: [{ n: head, r: 0.118, part: 'head', o: V(0, 0.18, 0.0) }, { n: spine, r: 0.19, part: 'body', o: V(0, T * 0.52, 0.01) }, { n: hips, r: 0.17, part: 'body', o: V(0, -0.06, 0) }],
      orn: { head, back: spine, backZ: [-0.14, -0.14], backY: T * 0.6 }, mats: [cloth, wool], sewn: sewn.map((q) => q.mesh), own: sewn.map((q) => q.geo),
      animate(a) {
        const dt = clock(st, a.t || 0); last = a;
        // up off the floor it had lain down on: out of the carpet (it had almost grown into it), then on to its feet
        if (b.rise < 1) { const k = b.rise, pr = 1 - seg(k, 0.24, 0.96); rest(a.t || 0, dt, Object.assign({}, Q0, { fall: pr, prone: Math.max(pr, 0.001), tw: 0.5 * sin(k * 40) * (1 - k) })); root.position.y -= 0.42 * (1 - seg(k, 0, 0.22)); return; }
        const w = winding(b, a, dt); pose(a, dt, w > 0 ? { k: 'clutch', w, s: -1, l: -1, T: 0.4 } : null);   // (a skill: its arms go up in jerks, as before it seizes you)
      },
      strike(k, q, o) { layOver(J, all, q, () => pose(last, 0, Object.assign({ k, w: q.w, s: q.k, l: -1, T: 0.4 }, o))); },
      // (killed as it threw itself over, or lay there: it goes the rest of the way down from where it was, and is not first stood on its knees)
      die(e) { if (b.fell > 0.15) felled(b.fell + (1 - b.fell) * c01(e.deathT / 0.2)); else die(c01(e.deathT / 1.15)); },
      down(k) { const up = k < (b.dk || 0); b.dk = k; if (b.fell > 0.15) felled(up ? k : Math.max(b.fell, k), up); else if (k > 0.002) die(k); },
    };
    return model;
  };
  G.ENEMY_BY_ID.ff_lost.look = 'lost';

  // ---------------------------------------------------------------- 切れた配線
  X.PLANCOL.wiring = { skin: '#6a6862', sec: '#141210', rough: 0.55, blood: 0x2a2420, tex: 'steel' };
  const BLACK = [0.085, 0.08, 0.075], GREY = [0.4, 0.385, 0.34], RED = [0.42, 0.07, 0.05], GREEN = [0.1, 0.3, 0.13], YELL = [0.6, 0.5, 0.1], COPPER = [0.62, 0.32, 0.15], STEELW = [0.4, 0.39, 0.36], WHITEW = [0.62, 0.59, 0.48], BURNT = [0.07, 0.055, 0.045];
  const TUBE = 0.66, UP = 0.5, TAILS = 4, SEGS = 9, SUB = 3, BOW = [1, 2, 3].map((q) => { const t = q / 3, u = t * t, w = u * t; return [(2 * u - w - t) / 2, (3 * w - 5 * u + 2) / 2, (4 * u - 3 * w + t) / 2, (w - u) / 2]; });
  // flex: its covering scuffed and dusty on the upper side; an earth's yellow band on its green
  const flex = (c, seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30 + seed, y * 30, z * 30), d = c01(ny * 0.9 - 0.1) * 0.3 * n, k = 0.75 + 0.5 * n; for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, [0.42, 0.36, 0.24][i], d); };
  const banded = (x, y, z, nx, ny, nz, o) => { const q = ((x + y + z) * 34 % 1 + 1) % 1 < 0.42; flex(q ? YELL : GREEN, 3)(x, y, z, nx, ny, nz, o); };
  const plated = (c, seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 24 + seed, y * 24, z * 24), r = c01((vn(x * 26 + seed, y * 26, z * 26) - 0.62) * 4), k = 0.7 + 0.55 * n; o[0] = lerp(c[0] * k, 0.27, r * 0.7); o[1] = lerp(c[1] * k, 0.15, r * 0.7); o[2] = lerp(c[2] * k, 0.08, r * 0.7); };
  const cyl = (r0, r1, l, n, y) => xf(new THREE.CylinderGeometry(r0, r1, l, n || 10), [0, y || 0, 0]);
  // a tube's broken end, at y going up from it: teeth of glass round the rim
  const jag = (r, y, seed, up) => { const g = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + hsh(seed + i) * 0.5, h = 0.018 + 0.05 * hsh(seed + i * 3 + 1); g.push(xf(new THREE.ConeGeometry(r * 0.42, h, 3), [sin(a) * r * 0.82, y + (up ? 1 : -1) * h * 0.42, cos(a) * r * 0.82], [up ? 0 : PI, a, 0], [1, 1, 0.3])); } return paint(cmerge(g), flat([0.62, 0.66, 0.62], 0.2)); };
  const wiringGeo = () => gk('c_wiring', () => {
    const Gm = {}, S = SS();
    // the trunk: nine runs of flex laid along each other, sagging in the middle, every one of its own thickness, no two quite together
    const runs = [], cu = [], along = (dx, dy, tw, seed) => { const P = []; for (let i = 0; i <= 9; i++) { const u = i / 9, a = tw * (u - 0.5) + seed, z = 0.4 - 0.8 * u, sp = 1 + 0.75 * Math.pow(Math.abs(u - 0.5) * 2, 3) + 0.22 * sin(u * 21 + seed * 3); P.push([(dx * cos(a) - dy * sin(a)) * sp, 0.05 * sin(u * PI) + (dx * sin(a) + dy * cos(a)) * sp * 0.85 + 0.012 * sin(u * 14 + seed), z + 0.05 * (hsh(seed) - 0.5)]); } return P; };
    const kinds = [[BLACK, 0.023], [BLACK, 0.02], [BLACK, 0.024], [GREY, 0.021, 0.5], [BLACK, 0.019], [BLACK, 0.022], [RED, 0.0115], [GREY, 0.019, 0.5], [BLACK, 0.021], [null, 0.011], [BLACK, 0.02], [BLACK, 0.018]];
    kinds.forEach(([c, r, fl], i) => { const a = i * 2.399, d = 0.018 + 0.0165 * Math.sqrt(i * 1.35); runs.push(paint(cord(along(cos(a) * d, sin(a) * d, 1.5, a), r, { sides: 7, rings: 26, flat: fl || 1 }), c ? flex(c, i) : banded, 9)); });
    // a hank of it, wound up once and hung over the back, slipping to the left; loops that have come away
    for (let i = 0; i < 7; i++) { const cz = -0.05 + 0.032 * i, R = 0.155 + 0.022 * sin(i * 2.1), P = []; for (let j = 0; j <= 13; j++) { const a = j / 12 * TAU + i * 0.7, k = i / 6; P.push([0.02 + sin(a) * R * 0.94, 0.045 + cos(a) * R * 0.9 - 0.03 * k, cz + 0.022 * sin(a * 2 + i) + 0.018 * (j / 13)]); } runs.push(paint(cord(P, 0.0145, { sides: 6, rings: 34 }), flex(i === 3 ? GREY : BLACK, 20 + i), 9)); }
    for (let i = 0; i < 5; i++) { const s = i & 1 ? 1 : -1, z0 = 0.26 - i * 0.13, h = 0.1 + 0.1 * hsh(i + 5); runs.push(paint(cord([[s * 0.05, 0.03, z0], [s * (0.13 + h * 0.5), 0.05 + h * 0.5, z0 - 0.05], [s * (0.15 + h * 0.6), -0.08 - h * 0.5, z0 - 0.12], [s * 0.06, -0.05, z0 - 0.2]], 0.012, { sides: 6, rings: 18 }), i === 2 ? flex(RED, 4) : flex(BLACK, 40 + i), 9)); }
    // three ties drawn tight round it, their ends left long
    for (const [z, r] of [[0.25, 0.082], [0.0, 0.1], [-0.27, 0.085]]) { const P = []; for (let j = 0; j <= 14; j++) { const a = j / 14 * TAU; P.push([sin(a) * r, 0.045 * sin((0.4 - z) / 0.8 * PI) + cos(a) * r * 0.86, z]); } runs.push(paint(cord(P, 0.0072, { sides: 5, rings: 30, flat: 0.4, up: [0, 0, 1], open: true }), flat(WHITEW, 0.2), 9), paint(xf(new THREE.BoxGeometry(0.014, 0.012, 0.012), [0.03, 0.05 + r * 0.9, z]), flat(WHITEW)), paint(cord([[0.03, 0.05 + r * 0.9, z], [0.07, 0.07 + r * 1.2, z + 0.03], [0.12, 0.07 + r * 1.15, z + 0.05]], 0.0042, { sides: 4, rings: 8, flat: 0.4 }), flat(WHITEW))); }
    // where it was torn: ends sprung out behind, the copper bare
    const bare = (p, d, n, sd) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + sd, k = 0.02 + 0.012 * hsh(i + sd); cu.push(cord([p, [p[0] + d[0] * 0.03 + cos(a) * k * 0.4, p[1] + d[1] * 0.03 + sin(a) * k * 0.4, p[2] + d[2] * 0.03], [p[0] + d[0] * 0.055 + cos(a) * k, p[1] + d[1] * 0.055 + sin(a) * k, p[2] + d[2] * 0.055]], 0.0026, { sides: 4, rings: 4 })); } };
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = 0.05, e = [cos(a) * (0.13 + 0.05 * hsh(i)), 0.03 + sin(a) * 0.11, -0.58 - 0.08 * hsh(i + 3)]; runs.push(paint(cord([[cos(a) * r, 0.02 + sin(a) * r, -0.38], [cos(a) * r * 1.4, 0.03 + sin(a) * r * 1.5, -0.47], e], 0.0125, { sides: 6, rings: 9 }), flex(i === 1 ? RED : i === 4 ? GREY : BLACK, 60 + i), 9)); bare(e, [cos(a) * 0.5, sin(a) * 0.5, -0.8], 4, i); }
    Gm.trunk = cmerge(runs);
    // the ballast that hung in the lamp with it, in its brackets under the trunk: a block of plate, its label; a sheet of the lamp's own
    // case, bent, and a corner of the ceiling, still caught in the hank
    const bl = sculpt((x, y, z) => { let d = S.box(x, y, z, 0, -0.105, -0.02, 0.043, 0.034, 0.15, 0.008); d = S.smin(d, S.box(x, y, z, 0, -0.132, -0.02, 0.026, 0.006, 0.19, 0.003), 0.003); return d; }, [-0.07, -0.16, -0.24], [0.07, -0.05, 0.2], 0.0092, plated(STEELW, 2), 8);
    const lab = paint(cmerge([-1, 1].map((s) => xf(new THREE.BoxGeometry(0.0016, 0.042, 0.13), [s * 0.0442, -0.105, -0.02]))), (x, y, z, nx, ny, nz, o) => { const ln = ((y + 0.105) * 90 % 1 + 1) % 1 < 0.35 && Math.abs(y + 0.105) < 0.015 && z < 0.02; const c = ln ? [0.14, 0.12, 0.1] : [0.62, 0.52, 0.16]; o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; });
    const pan = paint(sheet((u, v, o) => { const x = (u - 0.5) * 0.15, bend = 0.05 * sin(v * 5) * v; o[0] = -0.045 + x * 0.94; o[1] = 0.162 + bend + (Math.abs(u - 0.5) > 0.42 ? -0.018 : 0); o[2] = -0.02 - 0.36 * v + 0.02 * u; }, 8, 8, 0.0035), plated([0.6, 0.57, 0.46], 9), 6);
    const tile = [[0.0, 0.0], [0.25, 0.0], [0.232, 0.05], [0.2, 0.066], [0.19, 0.11], [0.14, 0.13], [0.118, 0.18], [0.06, 0.2], [0.035, 0.245], [0.0, 0.25]], tg = new THREE.ExtrudeGeometry(new THREE.Shape(tile.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: 0.017, bevelEnabled: false });
    // (its plain face up, pricked all over with the holes such boards have)
    const pin = []; for (let i = 0; i < 46; i++) { const x = 0.012 + 0.022 * (i % 9) + 0.007 * hsh(i), y = 0.012 + 0.024 * Math.floor(i / 9) + 0.007 * hsh(i + 60); if (x + y < 0.235) pin.push(xf(new THREE.CircleGeometry(0.0024 + 0.0018 * hsh(i + 90), 5), [x, y, 0.0177])); }
    const brdAt = (g) => xf(g, [-0.03, 0.2, 0.21], [-1.32, 0.2, 0.35]), brd = cmerge([paint(brdAt(tg), (x, y, z, nx, ny, nz, o) => { const k = 0.86 + 0.2 * fbm(x * 40, y * 40, z * 40), st = c01(1.1 - Math.hypot(x - 0.12, z - 0.12) * 9); o[0] = lerp(0.66, 0.42, st) * k; o[1] = lerp(0.62, 0.32, st) * k; o[2] = lerp(0.5, 0.17, st) * k; }, 6), paint(brdAt(cmerge(pin)), flat([0.2, 0.17, 0.11]))]);
    Gm.steel = cmerge([bl, lab, pan, brd, paint(cmerge(cu), flat(COPPER, 0.2))]);
    // the long tube along its back, in two halves, broken over the middle: glass (what is lit) and what carries it
    const backT = (z0, z1) => xf(new THREE.CylinderGeometry(0.0175, 0.0175, Math.abs(z1 - z0), 10, 1, true), [0, 0, (z0 + z1) / 2], [PI / 2, 0, 0]);
    Gm.backL = backT(0.05, 0.36);
    const capZ = (z, d) => cmerge([paint(xf(new THREE.CylinderGeometry(0.0195, 0.0195, 0.034, 12), [0, 0, z], [PI / 2, 0, 0]), plated(STEELW, 4)), paint(xf(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 12), [0, 0, z - d * 0.036], [PI / 2, 0, 0]), flat(BURNT)), paint(cmerge([-1, 1].map((s) => xf(new THREE.CylinderGeometry(0.0028, 0.0028, 0.022, 5), [s * 0.0085, 0, z + d * 0.026], [PI / 2, 0, 0]))), flat(STEELW))]);
    Gm.backS = cmerge([capZ(0.385, 1), paint(backT(-0.34, -0.07), (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.3 * vn(x * 60, y * 60, z * 30), b = c01((-z - 0.2) * 7); o[0] = lerp(0.46, 0.07, b) * k; o[1] = lerp(0.47, 0.055, b) * k; o[2] = lerp(0.42, 0.045, b) * k; }), capZ(-0.365, -1), xf(jag(0.0175, 0, 3, false), [0, 0, 0.052], [PI / 2, 0, 0]), xf(jag(0.0175, 0, 8, true), [0, 0, -0.072], [PI / 2, 0, 0])]);
    // the head: an eight-sided junction box, its mouth forward; the lid hangs from one screw (a joint of its own). Ends sprung out of it,
    // and in it the starter that lit the lamp
    const oct = (r, z) => [...Array(8)].map((_, i) => { const a = (i + 0.5) / 8 * TAU; return new THREE.Vector2(cos(a) * r, sin(a) * r); });
    const ring8 = (() => { const sh = new THREE.Shape(oct(0.092)), h = new THREE.Path(oct(0.082).reverse()); sh.holes.push(h); return new THREE.ExtrudeGeometry(sh, { depth: 0.075, bevelEnabled: false }); })();
    const plate8 = (r, z, d) => xf(new THREE.ExtrudeGeometry(new THREE.Shape(oct(r)), { depth: d, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.0015, bevelSegments: 1 }), [0, 0, z]);
    const ears = cmerge([-1, 1].map((s) => xf(new THREE.BoxGeometry(0.03, 0.02, 0.004), [s * 0.098, 0, 0.072]))), knock = cmerge([0, 1, 2, 4, 6].map((i) => { const a = i / 8 * TAU; return xf(new THREE.CylinderGeometry(0.019, 0.019, 0.012, 10), [cos(a) * 0.088, sin(a) * 0.088, 0.035], [0, 0, a - PI / 2]); }));
    Gm.box = cmerge([paint(ring8, plated(STEELW, 12), 7), paint(plate8(0.09, 0, 0.004), plated(STEELW, 14), 7), paint(ears, plated(STEELW, 15)), paint(knock, plated([0.3, 0.29, 0.26], 16)), paint(xf(new THREE.BoxGeometry(0.15, 0.15, 0.002), [0, 0, 0.007]), flat([0.035, 0.03, 0.028]))]);
    Gm.lid = cmerge([paint(xf(plate8(0.092, 0, 0.003), [0, -0.092, 0]), plated(STEELW, 18), 7), paint(cmerge([xf(new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 8), [0, 0, 0.004], [PI / 2, 0, 0]), xf(new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 8), [0, -0.178, 0.004], [PI / 2, 0, 0])]), flat([0.12, 0.11, 0.1]))]);
    cu.length = 0; const hd = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.4, r = 0.02 + 0.006 * i, q = 0.075 + 0.075 * hsh(i + 11), l = 0.15 + 0.1 * hsh(i + 2), e = [cos(a) * q * 1.3, sin(a) * q - 0.03, l]; hd.push(paint(cord([[cos(a) * r, sin(a) * r, 0.012], [cos(a) * r * 1.3, sin(a) * r * 1.3 + 0.012, 0.075], [cos(a) * q, sin(a) * q, l * 0.75], e], 0.0085, { sides: 6, rings: 12 }), i % 4 === 1 ? flex(RED, 5) : i % 4 === 3 ? banded : i === 6 ? flex(WHITEW, 6) : flex(BLACK, 70 + i), 9)); bare(e, [cos(a) * 0.5, sin(a) * 0.5 - 0.15, 0.8], 5, i * 1.3); }
    hd.push(paint(cmerge([0, 1, 2].map((i) => xf(new THREE.ConeGeometry(0.0115, 0.028, 8), [-0.03 + i * 0.028, 0.035 - 0.05 * (i & 1), 0.05], [-PI / 2, 0, 0]))), flat([0.6, 0.45, 0.12])));
    Gm.ends = cmerge(hd); Gm.tips = paint(cmerge(cu), flat(COPPER, 0.25));
    Gm.neck = cmerge([0, 1, 2, 3].map((i) => { const a = i / 4 * TAU; return paint(cord([[cos(a) * 0.045, -0.02 + sin(a) * 0.04, -0.17], [cos(a + 0.5) * 0.05, 0.03 + sin(a + 0.5) * 0.045, -0.08], [cos(a + 1) * 0.032, sin(a + 1) * 0.032, 0.004]], 0.017, { sides: 6, rings: 9 }), flex(BLACK, 90 + i), 9); }));
    Gm.starterS = cmerge([paint(cyl(0.0165, 0.0165, 0.016, 12), flat([0.16, 0.34, 0.25])), paint(cyl(0.0165, 0.013, 0.004, 12, 0.038), flat([0.5, 0.5, 0.46]))]); Gm.starterL = cyl(0.0148, 0.0148, 0.03, 12, 0.023);
    // a leg: above the knee a length of a dead tube with flex wound down it; below, a whole tube, lit, going on its pins (both hang from
    // their joint down -y)
    const wind = (r, y0, y1, turns, th, c, seed) => { const P = [], n = Math.round(turns * 8); for (let i = 0; i <= n; i++) { const u = i / n, a = u * turns * TAU + seed, rr = r + 0.004 * sin(u * 17 + seed); P.push([cos(a) * rr, lerp(y0, y1, u), sin(a) * rr]); } return paint(cord(P, th, { sides: 5, rings: n * 2, up: [1, 0, 0] }), flex(c, seed), 9); };
    Gm.up = cmerge([paint(cyl(0.0165, 0.0165, UP * 0.8, 9, -UP * 0.5), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.5 * vn(x * 60, y * 22, z * 60), b = c01((-y - UP * 0.55) * 8); o[0] = lerp(0.44, 0.07, b) * k; o[1] = lerp(0.45, 0.055, b) * k; o[2] = lerp(0.4, 0.045, b) * k; }), jag(0.0165, -UP * 0.1, 5, true),
      wind(0.027, -0.0, -UP * 0.72, 3.2, 0.0145, BLACK, 1), wind(0.028, -0.03, -UP * 0.96, 2.6, 0.0125, BLACK, 3.6), wind(0.03, -0.01, -UP * 0.9, 2.1, 0.0085, RED, 5.2), wind(0.022, -UP + 0.05, -UP - 0.035, 5, 0.0105, BLACK, 2),
      paint(cord([[0, 0.05, 0.02], [0.03, 0.02, 0.03], [0.02, -0.06, 0.02], [-0.01, -0.14, 0.03]], 0.017, { sides: 6, rings: 10 }), flex(BLACK, 7), 9), paint(cord([[0.02, -UP + 0.1, 0.02], [0.06, -UP + 0.02, 0.05], [0.055, -UP - 0.09, 0.05], [0.02, -UP - 0.12, 0.02]], 0.008, { sides: 5, rings: 12 }), flex(GREY, 8), 9)]);
    Gm.tube = xf(new THREE.CylinderGeometry(0.0182, 0.0182, TUBE - 0.075, 12, 1, true), [0, -TUBE / 2, 0]);
    const cap = (y, d) => cmerge([paint(cyl(0.0205, 0.0205, 0.03, 12, y), plated(STEELW, 21)), paint(cmerge([-1, 1].map((s) => xf(new THREE.CylinderGeometry(0.0032, 0.0026, 0.024, 6), [s * 0.0085, y + d * 0.026, 0]))), flat([0.5, 0.47, 0.4]))]);
    Gm.caps = cmerge([cap(-0.026, 1), cap(-TUBE + 0.026, -1)]);
    // what is left of it when it bursts: the two ends, each with its teeth
    Gm.stub = cmerge([Gm.caps, paint(cyl(0.0178, 0.0178, 0.07, 10, -0.075), flat([0.3, 0.29, 0.26], 0.2)), jag(0.0178, -0.11, 13, false), paint(cyl(0.0178, 0.0178, 0.1, 10, -TUBE + 0.09), flat([0.26, 0.25, 0.22], 0.2)), jag(0.0178, -TUBE + 0.14, 17, true)]);
    // (a hundredth of its size: what takes a copy of every part of a foe, a coat of ice or an outline, takes this one as it is)
    Gm.link = paint(xf(new THREE.CylinderGeometry(0.01, 0.01, 0.01, 7, 1), [0, 0, 0]), flex(BLACK, 30)); Gm.end = paint(cmerge([0, 1, 2, 3].map((i) => cord([[0, 0, 0], [cos(i * 1.57) * 0.006, 0.02, sin(i * 1.57) * 0.006], [cos(i * 1.57) * 0.018, 0.05, sin(i * 1.57) * 0.018]], 0.0028, { sides: 4, rings: 4 }))), flat(COPPER, 0.2));
    return named(Gm);
  });
  // a lit tube along its length: dark at the ends, an orange where the filaments are, then white (its emissive map, up the tube)
  let tubeTex = null;
  const tubeMap = () => { if (!tubeTex) { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const u = Math.min(i, n - 1 - i) / n, a = seg(u, 0.0, 0.05), b = seg(u, 0.03, 0.13); d[i * 4] = 255 * a * lerp(0.75, 1, b); d[i * 4 + 1] = 255 * a * lerp(0.34, 1, b); d[i * 4 + 2] = 255 * a * lerp(0.12, 1, b); d[i * 4 + 3] = 255; } tubeTex = new THREE.DataTexture(d, 1, n); tubeTex.colorSpace = THREE.SRGBColorSpace; tubeTex.magFilter = tubeTex.minFilter = THREE.LinearFilter; tubeTex.needsUpdate = true; } return tubeTex; };
  // how a tube that is going burns: near steady, then a run of drops to almost nothing. (sd: which tube; r: how bad it is, 0..1)
  const flick = (t, sd, r) => { const c = Math.floor(t * 1.7 + sd * 7), bad = hsh(c + sd * 13) < 0.22 + 0.7 * r, n = hsh(Math.floor(t * 26) + sd * 31); return bad && n < 0.42 ? 0.12 + 0.5 * n : 0.92 + 0.08 * n; };

  // the sweep of its loose ends (foemoves_h.js strikes by the same): how far round they are s seconds after they are let go, from right
  // behind it; how far out along them (u: 0..1) that is, and how high
  const WHIP = { R: 2.9, T: 0.42, at: (s) => PI - (TAU * 1.06) * Math.pow(c01(s / 0.42), 0.85), y: (u) => lerp(0.5, 0.2, sm(c01(u * 2.6))) };
  FF.WHIP = WHIP;
  B.wiring = function (root, M) {
    const Gm = wiringGeo(), rub = coat(M.sec, 'polymer', { roughness: 0.62 }), st = coat(M.skin, 'steel', { roughness: 0.6, metalness: 0.25 });
    const glow = (col) => { const m = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, emissive: col, emissiveMap: tubeMap(), emissiveIntensity: 1.6, roughness: 0.25 }); M.all.push(m); return m; };
    const lit = [glow(0xe4eeff), glow(0xe4eeff), glow(0xe4eeff)], pilot = new THREE.MeshStandardMaterial({ color: 0x1a0c08, emissive: 0xff8a50, emissiveIntensity: 1, roughness: 0.4 }); M.all.push(pilot);
    const body = joint(root, 0, 0.6, 0), neck = joint(body, 0, 0.0, 0.4), box = joint(neck, 0, 0.01, 0.14), lid = joint(box, 0.062, -0.058, 0.08);
    put(body, Gm.trunk, rub); put(body, Gm.steel, st);
    const back = joint(body, 0.03, 0.225, 0.02); back.rotation.set(0.06, 0.12, 0.3); put(back, Gm.backS, st); const backL = put(back, Gm.backL, lit[2]);
    put(box, Gm.neck, rub); put(box, Gm.box, st); put(lid, Gm.lid, st); put(box, Gm.ends, rub); put(box, Gm.tips, st);
    const nub = joint(box, 0.036, -0.026, 0.012); nub.rotation.set(PI / 2 + 0.25, 0, -0.2); put(nub, Gm.starterS, st); put(nub, Gm.starterL, pilot);
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f], i) => {
      const up = joint(root), low = joint(root), g = lit[i === 0 || i === 3 ? 0 : 1]; put(up, Gm.up, rub);
      const caps = put(low, Gm.caps, st), tube = put(low, Gm.tube, g), stub = put(low, Gm.stub, st); stub.visible = false;
      return { s, f, up, low, caps, tube, stub, pair: i === 0 || i === 3 ? 0 : 1, hx: s * 0.07, hz: f * 0.25 + 0.02, fx: s * 0.57, fz: f * 0.51 + 0.03, x: 0, y: 0, z: 0, x0: 0, y0: 0, z0: 0, u: 1, l: V(), h: V(), k: V() };
    });
    const im = new THREE.InstancedMesh(Gm.link, rub, TAILS * SEGS * SUB), ie = new THREE.InstancedMesh(Gm.end, st, TAILS); for (const q of [im, ie]) { q.frustumCulled = false; q.castShadow = true; root.add(q); }
    const IM = im.instanceMatrix.array; for (let i = 15; i < IM.length; i += 16) IM[i] = 1;
    const tails = [...Array(TAILS)].map((_, i) => ({ ax: (i - 1.5) * 0.05, ay: 0.04 - 0.03 * (i % 2), len: 0.115 + 0.03 * hsh(i + 3), r: 0.0125 - 0.0015 * (i % 2), p: [...Array(SEGS + 1)].map(() => V()), l: [...Array(SEGS + 1)].map(() => V()) }));
    const b = feeder([1, 1]), ck = {}, ev = { tap: 0, at: V() }; b.scan = 0;
    const v1 = V(), v2 = V(), v3 = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), one = V(), DN = V(0, -1, 0), UPV = V(0, 1, 0);
    let set = false, last = { t: 0 };
    // from the floor of the world to the body's own space, and back
    const loc = (x, y, z, out) => { const dx = (x - (b.px || 0)) / (b.s || 1), dz = (z - (b.pz || 0)) / (b.s || 1), c = cos(b.yaw || 0), s = sin(b.yaw || 0); return out.set(dx * c - dz * s, (y - (b.py || 0)) / (b.s || 1), dx * s + dz * c); };
    const wld = (x, y, z, out) => { const k = b.s || 1, c = cos(b.yaw || 0), s = sin(b.yaw || 0); return out.set((b.px || 0) + (x * c + z * s) * k, (b.py || 0) + y * k, (b.pz || 0) + (-x * s + z * c) * k); };
    const floorY = (x, z) => { const w = G.world, y = b.on && w && w.floorBelow ? w.floorBelow(x, b.py + 0.7, z) : NaN; return isFinite(y) && Math.abs(y - b.py) < 0.6 ? y : b.py || 0; };
    // the feet: each stays where it was put until the body has gone on too far from it; two go together, across from each other
    function feet(dt, wide) {
      const far = Math.hypot(b.px - (b.fx0 === undefined ? 1e9 : b.fx0), b.pz - b.fz0); b.fx0 = b.px; b.fz0 = b.pz;
      if (!set || far > 2.5) { set = true; for (const l of legs) { wld(l.fx, 0, l.fz, v1); l.x = v1.x; l.z = v1.z; l.y = floorY(l.x, l.z); l.u = 1; } }
      const T = cl(0.18 - b.v * 0.016, 0.09, 0.18), vx = b.vx || 0, vz = b.vz || 0; let busy = false; const err = [0, 0];
      for (const l of legs) { wld(l.fx * wide, 0, l.fz * wide, v1); if (l.u < 1) busy = true; else err[l.pair] = Math.max(err[l.pair], Math.hypot(v1.x + vx * T * 0.6 - l.x, v1.z + vz * T * 0.6 - l.z)); }
      if (!busy && dt > 0) { const pr = err[0] >= err[1] ? 0 : 1; if (err[pr] > 0.07 + 0.12 * c01(b.v)) for (const l of legs) if (l.pair === pr) { l.u = 0; l.x0 = l.x; l.y0 = l.y; l.z0 = l.z; } }
      for (const l of legs) if (l.u < 1) {
        l.u = Math.min(1, l.u + dt / T); const lead = (1 - l.u) * T + T * 0.55, k = sm(l.u); wld(l.fx * wide, 0, l.fz * wide, v1); v1.x += vx * lead; v1.z += vz * lead;
        l.x = lerp(l.x0, v1.x, k); l.z = lerp(l.z0, v1.z, k); const fy = floorY(l.x, l.z); l.y = lerp(l.y0, fy, k) + sin(l.u * PI) * (0.13 + 0.05 * c01(b.v / 4)) * (b.s || 1);
        if (l.u >= 1) { l.y = fy; ev.tap++; ev.at.set(l.x, l.y, l.z); }
      }
      for (const l of legs) loc(l.x, l.y, l.z, l.l);
    }
    // a leg from its joint h to its foot l, the knee out toward v3
    function leg(l, px, py, pz) {
      const A = UP, C = TUBE; v1.subVectors(l.l, l.h); let D = v1.length(); const mx = A + C - 0.004, mn = C - A + 0.05; if (D > mx) { v1.multiplyScalar(mx / D); D = mx; } else if (D < mn) { if (D < 1e-3) v1.set(0, -mn, 0); else v1.multiplyScalar(mn / D); D = mn; }
      v2.copy(v1).divideScalar(D); const ca = cl((A * A + D * D - C * C) / (2 * A * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
      v3.set(px, py, pz); v3.addScaledVector(v2, -v3.dot(v2)); if (v3.lengthSq() < 1e-6) v3.set(l.s, 0.1, 0); v3.normalize();
      l.k.copy(l.h).addScaledVector(v2, ca * A).addScaledVector(v3, sa * A);
      l.up.position.copy(l.h); l.up.quaternion.setFromUnitVectors(DN, v2.subVectors(l.k, l.h).normalize());
      l.low.position.copy(l.k); l.low.quaternion.setFromUnitVectors(DN, v2.copy(l.h).add(v1).sub(l.k).normalize());
    }
    // the loose ends it drags: each point follows the one before it, and lies on the floor. whirl: 0..1 of the way into the sweep, s: its time
    function drag(dt, whirl, s, lift, trail) {
      body.updateMatrix(); let n = 0; const wa = WHIP.at(Math.max(0, s)), away = tails[0].on && unseen(b);
      // (swung in a narrow place, they get no further than the wall, and ride up it)
      if (!(whirl > 0)) b.W = null; else if (!b.W && b.on && G.world) b.W = G.fx.wallsAt(v1.set(b.px, b.py || 0, b.pz), 1.1, WHIP.R);
      for (let i = 0; i < TAILS; i++) {
        const T = tails[i], k = b.s || 1; v1.set(T.ax, T.ay, -0.5).applyMatrix4(body.matrix); T.l[0].copy(v1); wld(v1.x, v1.y, v1.z, T.p[0]);
        for (let j = 1; j <= SEGS; j++) {
          const p = T.p[j], o = T.p[j - 1], L = T.len * k; if (!T.on) p.set(o.x - sin(b.yaw || 0) * L, b.py || 0, o.z - cos(b.yaw || 0) * L);
          let dx = p.x - o.x, dz = p.z - o.z; const fy = (b.py || 0) + (0.013 + 0.012 * (i & 1)) * k, y = Math.max(fy, o.y - Math.min(L * 0.88, (o.y - fy) * 0.42 + 0.004)), h = Math.sqrt(Math.max(1e-6, L * L - (y - o.y) * (y - o.y))), d = Math.hypot(dx, dz) || 1e-3; p.set(o.x + dx / d * h, y, o.z + dz / d * h); loc(p.x, p.y, p.z, T.l[j]);
          if (lift > 0) { const u = j / SEGS; v2.set(T.l[0].x + (i - 1.5) * 0.16 * u + 0.03 * sin(last.t * 31 + j + i), T.l[0].y + 0.95 * sin(u * 2.1), T.l[0].z - 0.5 * sin(u * 2.6) + 0.25 * u); T.l[j].lerp(v2, lift); }
          if (trail > 0) { v2.set(T.l[0].x + (i - 1.5) * 0.05 + 0.03 * sin(j * 0.9 + i * 2), T.l[0].y + j * T.len * 0.96, T.l[0].z + 0.18 + 0.03 * cos(j * 0.8 + i)); T.l[j].lerp(v2, trail); }
          if (whirl > 0) { const u = j / SEGS, a = wa + 1.15 * u * (1 - 0.55 * c01(s / WHIP.T)) + (i - 1.5) * 0.1, R0 = WHIP.R / k * u * (i === 3 ? 1 : 0.9 + 0.03 * i), R = b.W ? Math.min(R0, Math.max(0.2, b.W.at(PI / 2 - a - (b.yaw || 0)) - 0.16) / k) : R0; v2.set(sin(a) * R, lerp(body.position.y + 0.1, 0.2, sm(c01(u * 2.6))) + 0.03 * sin(j * 1.7 + s * 40 + i) + (R0 - R) * 0.45, cos(a) * R); T.l[j].lerp(v2, whirl); }
        }
        T.on = b.on;
        // (drawn as a bow through its points, not as a rod from each to the next; its links' places are written straight into their list)
        if (away) continue; const r = T.r * 100; let x0 = T.l[0].x, y0 = T.l[0].y, z0 = T.l[0].z;
        for (let j = 0; j < SEGS; j++) {
          const a = T.l[j ? j - 1 : 0], b0 = T.l[j], c = T.l[j + 1], d = T.l[j + 2 > SEGS ? SEGS : j + 2];
          for (let q = 0; q < SUB; q++) {
            const W = BOW[q], x1 = a.x * W[0] + b0.x * W[1] + c.x * W[2] + d.x * W[3], y1 = a.y * W[0] + b0.y * W[1] + c.y * W[2] + d.y * W[3], z1 = a.z * W[0] + b0.z * W[1] + c.z * W[2] + d.z * W[3]; let x = x1 - x0, y = y1 - y0, z = z1 - z0; const L = Math.sqrt(x * x + y * y + z * z) || 1e-4, k = L * 110; x /= L; y /= L; z /= L; const g = 1 / Math.max(1e-3, 1 + y), xz = -x * z * g * r;
            IM[n] = (1 - x * x * g) * r; IM[n + 1] = -x * r; IM[n + 2] = xz; IM[n + 4] = x * k; IM[n + 5] = y * k; IM[n + 6] = z * k; IM[n + 8] = xz; IM[n + 9] = -z * r; IM[n + 10] = (1 - z * z * g) * r; IM[n + 12] = (x0 + x1) / 2; IM[n + 13] = (y0 + y1) / 2; IM[n + 14] = (z0 + z1) / 2; n += 16; x0 = x1; y0 = y1; z0 = z1;
            if (j === SEGS - 1 && q === SUB - 1) q1.setFromUnitVectors(UPV, v2.set(x, y, z));
          }
        }
        m1.compose(T.l[SEGS], q1, one.set(1, 1, 1)); ie.setMatrixAt(i, m1);
      }
      if (!away) im.instanceMatrix.needsUpdate = ie.instanceMatrix.needsUpdate = true;
    }
    const lights = (t, chg, dim, burst) => {
      const r = b.hurt || 0; for (let i = 0; i < 3; i++) { const f = flick(t, i + b.seed, r), k = burst ? burst : lerp(1.75 * f, 4.6 * (0.72 + 0.28 * hsh(Math.floor(t * 40) + i)), chg); lit[i].emissiveIntensity = k * (1 - dim) * (b.on2 ? b.on2[i] : 1); }
      const n = hsh(Math.floor(t * 17) + 5); pilot.emissiveIntensity = (chg > 0.02 ? 2 + 5 * chg * n : n < 0.24 ? 2.6 : 0.25) * (1 - dim);
    };
    // act: a blow of its own: { k: 'floorarc' | 'lash', w: its wind-up 0..1, s: the time since it struck (-1 before) }
    function pose(a, dt, act, step) {
      const t = a.t || 0, fl = a.flinch || 0, tw = jerk(t * 1.3, b.seed) * (act ? 0 : 1), arc = act && act.k === 'floorarc', lash = act && act.k === 'lash', w = act ? act.w : 0, s = act ? act.s : -1;
      // floorarc: the right foreleg up over it, its tube burning up (..0.6), held shaking; then driven into the floor (0..0.06), kept there
      const raise = arc && s < 0 ? seg(w, 0.04, 0.5) : 0, stab = arc && s >= 0 ? 1 - seg(s, 0.5, 0.8) : 0, hold = arc && s < 0 && w > 0.5 ? sin(t * 61) * (w - 0.5) : 0;
      // lash: down on its legs, its loose ends drawn up over it (..0.8); let go, they go round; it rocks after them
      const coil = lash && s < 0 ? seg(w, 0.02, 0.75) : 0, whirl = lash && s >= 0 ? seg(s, 0, 0.05) * (1 - seg(s, WHIP.T, WHIP.T + 0.3)) : 0, spun = lash && s >= 0 ? 1 - seg(s, WHIP.T * 0.6, 0.9) : 0;
      // stunned: it sinks on its legs, its lamp hung down, swaying; afraid: low and drawn back, shaking. (Its feet and its loose ends stay on the floor)
      const sk = b.sk || 0, fk = b.fk || 0, mv = b.on ? c01(b.v / 2.5) : c01(a.mv || 0), low = 0.17 * coil + 0.1 * spun + 0.06 * stab + 0.21 * sk + 0.13 * fk;
      if (step) feet(dt, 1 + 0.16 * (coil + spun)); else if (!set) for (const l of legs) {   // (shown by itself, in the codex: it treads on the spot)
        const u = ((a.walk || 0) / TAU * 0.8 + l.pair * 0.5) % 1, w1 = c01(a.mv || 0) * (b.on ? 0 : 1), up = u > 0.5 ? u * 2 - 1 : 0; l.l.set(l.fx, 0.12 * sin(up * PI) * w1, l.fz + (u > 0.5 ? sm(up) * 2 - 1 : 1 - 4 * u) * 0.1 * w1);
      }
      const mean = legs.reduce((p, l) => p + l.l.y, 0) / 4, fr = (legs[0].l.y + legs[1].l.y - legs[2].l.y - legs[3].l.y) / 2, sd = (legs[1].l.y + legs[3].l.y - legs[0].l.y - legs[2].l.y) / 2;
      body.position.set(0.012 * sin(t * 1.9) * (1 - mv) + 0.05 * tw + 0.012 * hold + 0.05 * sk * sin(t * 2.2) + 0.014 * fk * sin(t * 53), 0.57 + mean * 0.55 + 0.018 * sin(t * 2.3 + b.seed) - low - 0.09 * fl + 0.05 * raise, 0.02 * sin(t * 1.3) - 0.07 * raise + 0.12 * stab - 0.06 * fl - 0.1 * fk);
      body.rotation.set(-cl(fr, -0.3, 0.3) * 0.6 + 0.05 * mv - 0.3 * raise + 0.26 * stab + 0.22 * fl + 0.03 * hold + 0.05 * tw - 0.1 * coil + 0.16 * sk - 0.1 * fk, 0.16 * tw + 0.12 * raise - 0.45 * coil + (spun > 0 ? 0.6 * sin(c01(s / WHIP.T) * TAU) * spun : 0), cl(sd, -0.3, 0.3) * 0.5 - cl(b.sd || 0, -1, 1) * 0.07 * mv + 0.1 * tw + 0.12 * fl + 0.09 * sk * cos(t * 2.2) + 0.03 * fk * sin(t * 47));
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); body.updateMatrix();
      // the head swings about for something, in starts; in a blow it is fixed on you
      const c = Math.floor(t * 1.1 + b.seed), look = act ? 0 : (hsh(c) - 0.5) * 1.3 * (1 - 0.6 * mv) * (1 - sk), nod = act ? 0 : (hsh(c + 50) - 0.5) * 0.5 * (1 - sk); b.scan = damp(b.scan || 0, look, 14, dt); b.nod = damp(b.nod || 0, nod, 14, dt);
      neck.rotation.set(b.nod - 0.1 + 0.2 * raise - 0.2 * stab + 0.3 * fl + 0.42 * sk, b.scan + 0.2 * tw - body.rotation.y * 0.8 * (act ? 1 : 0), 0.2 * tw + 0.05 * hold); box.rotation.set(0.12 * sin(t * 2.7) * 0.3, 0, 0.12 * sin(t * 0.9));
      lid.rotation.set(-0.12 - neck.rotation.x - body.rotation.x - 0.2 * mv, 0.2, 0.2 + 0.35 * sin(t * 3.1 + b.seed) * (0.3 + 0.7 * mv) + 0.6 * tw);
      for (const l of legs) {
        l.h.set(l.hx, 0, l.hz).applyMatrix4(body.matrix); let px = l.s * 0.55, py = 1, pz = l.f * 0.3;
        if (l === legs[0] && (raise > 0 || stab > 0)) { v1.copy(l.l); if (raise > 0) { v2.set(-0.2 + 0.02 * hold, 1.16 + 0.03 * hold, 0.6); l.l.lerpVectors(v1, v2, raise); l.l.z += 0.1 * sin(raise * PI); } else { const d = seg(s, 0, 0.06); v2.set(-0.2, 1.16, 0.6); v3.set(-0.1, 0, 0.94); v2.lerp(v3, d); l.l.lerpVectors(v1, v2, stab); } px = lerp(px, -0.75, raise); pz = lerp(pz, -0.3, raise); }
        leg(l, px, py, pz);
      }
      drag(dt, whirl, s, coil * (1 - whirl));
      lights(t, arc ? (s < 0 ? seg(w, 0.1, 0.95) : c01(1 - s / 0.4)) : lash ? (s < 0 ? 0.45 * w : 0.3 * c01(1 - s / 0.5)) : 0, Math.max(0.75 * fl, a.stunned ? 0.8 : 0), 0);
    }
    // out of the ceiling: it drops, a bundle (..0.34); its legs are flung out as it lands; it pushes itself up on them, its tubes striking one by one
    function born(a, dt) {
      const k = b.rise, t = a.t || 0, top = (b.top || 3.4) / (b.s || 1) - 0.25, f = c01(k / 0.34), up = seg(k, 0.5, 1), sp = seg(k, 0.31, 0.46), y = k < 0.34 ? lerp(top, 0.17, f * f) : lerp(0.17 + 0.07 * sin(c01((k - 0.34) / 0.14) * PI), 0.57, up);
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); body.position.set(0, y, 0); body.rotation.set(0.5 * (1 - f) + 0.09 * sin(k * 50) * (1 - k), 0.7 * (1 - f), 0.3 * (1 - sp) + 0.07 * sin(k * 37) * (1 - k)); body.updateMatrix();
      neck.rotation.set(0.7 * (1 - up), 0.4 * (1 - up), 0); lid.rotation.set(-0.35 + 1.5 * (1 - f) - 0.7 * (1 - up), 0, 0.5 * sin(k * 30) * (1 - k));
      for (const l of legs) { l.h.set(l.hx, 0, l.hz).applyMatrix4(body.matrix); v1.set(l.s * 0.12, y + 0.72, l.f * 0.2 + 0.1); v2.set(l.fx * (1 + 0.25 * (1 - up)), 0.0, l.fz * (1 + 0.25 * (1 - up))); l.l.lerpVectors(v1, v2, sp); l.l.y += 0.12 * sin(sp * PI); leg(l, l.s * 0.8, lerp(0.4, 1, sp), l.f * 0.3); }
      b.on2 = [0, 1, 2].map((i) => { const u = (k - 0.42 - i * 0.13) / 0.16; return u <= 0 ? 0 : u >= 1 ? 1 : hsh(Math.floor(k * 60) + i * 9) < 0.55 ? 0.1 : 1.3; });
      drag(dt, 0, -1, 0, 1 - sm(c01((k - 0.3) / 0.16)));
      lights(t, 0, 0, 0);
    }
    // its end (T, in seconds): the tubes go one after another, whatever held it up with them; it is flex again, thrown down in a heap
    const BURST = [0.1, 0.24, 0.17, 0.33, 0.04];
    function die(T, inst) {
      const k = c01((T - 0.08) / 0.34), dn = k * k, bn = T > 0.42 ? 0.05 * Math.exp(-(T - 0.42) * 9) * Math.abs(sin((T - 0.42) * 17)) : 0, k2 = seg(T, 0.12, 0.62);
      root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
      body.position.set(0.03 * k2, lerp(0.57, 0.15, dn) + bn, 0.05 * k2); body.rotation.set(0.1 * dn, 0.35 * k2, 0.42 * dn - bn * 2); body.updateMatrix();
      neck.rotation.set(0.42 * dn, 0.6 * k2, 0.3 * k2); box.rotation.set(0.1, 0, 0.3 * k2); lid.rotation.set(-0.5 - 0.6 * dn, 0, 0.7 * sin(T * 14) * Math.exp(-T * 4));
      legs.forEach((l, i) => {
        l.h.set(l.hx, 0, l.hz).applyMatrix4(body.matrix); v1.set(l.fx, 0, l.fz); v2.set(l.s * (0.92 + 0.12 * (i & 1)), 0.022, l.f * (0.66 - 0.2 * (i & 2 ? 1 : 0)) + 0.1); l.l.lerpVectors(v1, v2, k2);
        leg(l, l.s * 0.5, lerp(1, 0.1, k2), l.f * (0.3 + k2) * (i & 1 ? 1 : -1)); if (l.up.position.y < 0.05) l.up.position.y = 0.05; if (l.low.position.y < 0.035) l.low.position.y = 0.035;
        const gone = T >= BURST[i]; l.tube.visible = l.caps.visible = !gone; l.stub.visible = gone;
      });
      backL.visible = T < BURST[4]; drag(inst ? 0 : 0.016, 0, -1, 0);
      const n = hsh(Math.floor(T * 45)); for (let i = 0; i < 3; i++) lit[i].emissiveIntensity = 2 + 5 * n; pilot.emissiveIntensity = T < 1.6 && n < 0.5 * (1.6 - T) ? 3 : 0;
    }
    const whole = () => { for (const l of legs) { l.tube.visible = l.caps.visible = true; l.stub.visible = false; } backL.visible = true; };
    const J = { root, body, spine: body, head: box, neck, legs }, all = [body, neck, box, lid, ...legs.flatMap((l) => [l.up, l.low])];
    const model = {
      J, h: 1.0, r: 0.44, span: 1.45, fa: { vy: 0, blood: 0x2a2420 }, br: b, sag: true, wire: { ev, legs, tails, back, box, BURST }, core: { r: 0.17, o: V(0, 0.6, 0) },
      hits: [{ n: box, r: 0.125, part: 'head', o: V(0, 0, 0.05) }, { n: body, r: 0.165, part: 'body', o: V(0, 0.04, 0.2) }, { n: body, r: 0.18, part: 'body', o: V(0, 0.04, -0.12) }, { n: body, r: 0.13, part: 'body', o: V(0, 0.03, -0.38) }].concat(legs.flatMap((l) => [{ n: l.low, r: 0.07, part: 'body', o: V(0, -0.16, 0) }, { n: l.low, r: 0.07, part: 'body', o: V(0, -0.42, 0) }])),
      orn: { head: box, back: body, backZ: [-0.3, 0.26], backY: 0.17 }, mats: [st, rub], own: [{ dispose() { im.dispose(); ie.dispose(); } }],
      animate(a) { const dt = clock(ck, a.t || 0); last = a; if (b.rise < 1) { born(a, dt); set = false; return; } b.on2 = null; whole(); const w = winding(b, a, dt); pose(a, dt, w > 0 ? { k: 'floorarc', w, s: -1 } : null, b.on && (dt > 0 || !set)); },   // (a skill: its foreleg goes up and its tubes burn up)
      strike(k, q) { layOver(J, all, q, () => { for (const l of legs) if (set) loc(l.x, l.y, l.z, l.l); pose(last, 0, { k, w: q.w, s: q.k }, false); }); },
      die(e) { die(e.deathT, false); },
      down(k) { if (k > 0.002) die(k * 0.7, true); else whole(); },
    };
    return model;
  };
  G.ENEMY_BY_ID.ff_wiring.look = 'wiring';

  // ---------------------------------------------------------------- how they get about
  // The lost one shambles, and by fits it runs: somewhat slower than its speed between, half as fast again while it lasts, which comes to its
  // speed over the whole. Seeing you after a while without, it stands still for a moment first. Far off, with nothing to go by, it stops now
  // and then with its face to the nearest wall (a blow or a sight of you has it off again)
  const EP = E.Enemy.prototype, move0 = EP.decideMove;
  const facing = (e, s) => {
    const p = V(e.pos.x, e.pos.y + 1.1, e.pos.z); let best = 2.3, a = null;
    for (let i = 0; i < 8; i++) { const y = i / 8 * TAU, r = G.world.raycast(p, V(sin(y), 0, cos(y)), 2.3, { bars: true }); if (r && r.t < best) { best = r.t; a = y; } }
    if (a === null) { s.next = 1.5; return; }
    s.face = a; s.wall = U.rand(1.5, 2.5); s.next = U.rand(8, 13);
  };
  const shamble = (e, o, d, dt) => {
    const s = e._lost || (e._lost = { seen: -99, halt: 0, run: 0, rest: 0, wall: 0, next: U.rand(4, 9), face: 0 }), now = G.game.time;
    if (e.hasLOS) {
      const anew = now - s.seen > 6; s.seen = now; s.wall = 0;
      if (anew && d > 4) s.halt = 0.45;
      if (s.halt > 0) { s.halt -= dt; if (s.halt <= 0) s.run = U.rand(2.2, 2.9); return { x: 0, z: 0 }; }
      if (s.run > 0) { s.run -= dt; if (s.run <= 0) s.rest = U.rand(1.8, 2.8); } else if ((s.rest -= dt) <= 0 && d > 4.5) s.run = U.rand(2, 2.8);
    } else {
      s.halt = 0; if (s.run > 0) s.run -= dt;
      if (s.wall > 0) { s.wall -= dt; if (now - e.lastHitT < 1) s.wall = 0; else { e.yaw += U.wrapAngle(s.face - e.yaw) * Math.min(1, dt * 5); return { x: 0, z: 0 }; } }
      else if (d > 14 && (s.next -= dt) <= 0) facing(e, s);
    }
    o.speed = (o.speed === undefined ? e.speed : o.speed) * (s.run > 0 ? 1.5 : e.hasLOS ? 0.66 : 0.85);
    return o;
  };
  EP.decideMove = function (tgt, toT, d, dt) { const o = move0.call(this, tgt, toT, d, dt); return this.def.br === 'lost' ? shamble(this, o, d, dt) : o; };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  // hum: what a lamp's ballast gives, a rough hundred to the second, d long; tick: its starter; pop: a tube going
  const hum = (k, t, d, g) => { k.tn({ t, type: 'sawtooth', lp: 900, f0: 100, f1: 101, g: g * 0.5, a: d * 0.3, d: d * 0.7 }); k.tn({ t, type: 'square', lp: 2600, f0: 200, f1: 199, g: g * 0.16, a: d * 0.2, d: d * 0.8 }); k.nz({ t, buf: 'pink', f: [['bandpass', 5200, 3]], g: g * 0.12, a: d * 0.3, d: d * 0.7 }); };
  const tick = (k, t, g) => { k.nz({ t, f: [['bandpass', k.vr(3600, 0.15), 7]], g, d: 0.014 }); k.tn({ t, type: 'triangle', f0: k.vr(1900, 0.1), f1: 1500, g: g * 0.3, d: 0.02 }); };
  const crackle = (k, t, d, n, g) => { for (let i = 0; i < n; i++) k.nz({ t: t + Math.pow(Math.random(), 1.4) * d, f: [['highpass', k.vr(2600, 0.3)]], g: g * (0.4 + 0.6 * Math.random()), a: 0.0005, d: 0.006 + 0.012 * Math.random() }); };
  const SND = {
    lamp(pos, v) { mk(pos, 0.7, 0.34 * v, (k) => { hum(k, k.t, 0.6, 0.6); for (let i = 0; i < 3; i++) tick(k, k.t + 0.05 + i * k.vr(0.13, 0.4), 0.35); crackle(k, k.t + 0.2, 0.3, 5, 0.2); }); },
    pop(pos) { mk(pos, 0.7, 0.8, (k) => { k.nz({ t: k.t, f: [['highpass', 900]], g: 0.9, a: 0.0006, d: 0.035 }); k.tn({ t: k.t, type: 'sine', f0: 260, f1: 90, g: 0.6, d: 0.07 }); for (let i = 0; i < 9; i++) { const t = k.t + 0.02 + Math.pow(Math.random(), 1.6) * 0.5, f = k.vr(4300, 0.45); k.tn({ t, type: 'sine', f0: f, f1: f * 0.98, g: 0.1 * Math.random() + 0.03, a: 0.0008, d: 0.03 + 0.05 * Math.random() }); } crackle(k, k.t, 0.25, 8, 0.4); }); },
    fall(pos) { mk(pos, 0.7, 0.6, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 520]], g: 0.9, a: 0.002, d: 0.16 }); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.01 + i * 0.045 * Math.random(), buf: 'pink', f: [['bandpass', k.vr(1100, 0.4), 2.5]], g: 0.35, d: 0.05 }); crackle(k, k.t + 0.1, 0.4, 8, 0.4); }); },
    pin(pos, v) { mk(pos, 0.07, 0.2 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 700]], g: 0.8, a: 0.001, d: 0.03 }); k.nz({ t: k.t, f: [['bandpass', k.vr(3100, 0.2), 6]], g: 0.4, a: 0.0006, d: 0.012 }); }); },
    shoe(pos, v, hard) { mk(pos, 0.16, 0.34 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', hard ? 480 : 340]], g: hard ? 1 : 0.6, a: 0.002, d: hard ? 0.07 : 0.05 }); k.nz({ t: k.t + (hard ? 0.012 : 0), buf: 'pink', f: [['bandpass', k.vr(hard ? 1500 : 950, 0.2), 1.2]], g: hard ? 0.18 : 0.24, a: hard ? 0.004 : 0.03, d: hard ? 0.05 : 0.11 }); }); },
    // a breath dragged in through a throat long out of use
    gasp(pos) { mk(pos, 0.6, 0.62, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 2.6, 2300, 0.36]], g: 0.75, a: 0.24, d: 0.16 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 2900, 5, 3800, 0.36]], g: 0.3, a: 0.26, d: 0.12 }); k.tn({ t: k.t + 0.05, type: 'sawtooth', lp: 1300, f0: 150, f1: 236, g: 0.1, a: 0.2, d: 0.14 }); }); },
    getup(pos) { mk(pos, 0.9, 0.4, (k) => { for (const [t, d] of [[0, 0.22], [0.26, 0.18], [0.5, 0.26]]) k.nz({ t: k.t + t, buf: 'pink', f: [['bandpass', k.vr(700, 0.2), 1.3, 1200, d]], g: 0.55, a: d * 0.5, d: d * 0.6 }); }); },
  };
  FF.BR = { hum, tick, crackle, SND };   // (for the blows, foemoves_h.js)
  // (the lamp has no voice: what a foe says when it finds you, when it is hit, when it goes, is its ballast and its starter)
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'wiring') return SND.lamp(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'wiring') return; return die0.apply(this, arguments); };   // (its tubes are heard going, DFX below)
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const _w = V(), _d = V(0, -1, 0), ARC = 0xcfdcf4, camD = (p) => p.distanceTo(G.camera.position);
  // (near: within 26 m. Called for a living foe within 40 m each frame: fieldfoes_beasts.js)
  const AMB = {
    lost(e, dt, near) {
      const b = e.model.br, st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && near && b.v > 0.6 && camD(e.pos) < 20) SND.shoe(e.pos, b.run > 0.5 ? 1 : st & 1 ? 0.75 : 0.5, b.run > 0.5); b.st0 = st; }
      const r = b.run > 0.45; if (r && !b.ran && G.game.time - (b.gaspT || -9) > 4) { b.gaspT = G.game.time; SND.gasp(e.centerPos()); } b.ran = r;
    },
    wiring(e, dt, near) {
      const w = e.model.wire, b = e.model.br, R = Math.random;
      if (w.ev.tap) { if (near && camD(e.pos) < 18 && G.game.time - (b.pinT || 0) > 0.075) { b.pinT = G.game.time; SND.pin(w.ev.at, 0.7 + 0.3 * R()); } w.ev.tap = 0; }
      if (near && R() < dt * 0.55) { w.back.localToWorld(_w.set(0, 0.0, 0.04)); G.fx.sparks(_w, _d, 3 + ((R() * 4) | 0), ARC, 2.6); if (R() < 0.5) G.sfx.make && mk(_w, 0.12, 0.22, (k) => crackle(k, k.t, 0.09, 5, 0.7)); }
      if (R() < dt * (0.35 + 1.4 * (b.hurt || 0))) { w.back.localToWorld(_w.set(0, -0.12, (R() - 0.5) * 0.5)); G.fx.arcsOn(_w, 0.13, 0.16, 1, ARC); }
    },
  };
  let glass = null; const GLASS = () => glass || (glass = new THREE.MeshStandardMaterial({ color: 0xb8beb4, roughness: 0.18, metalness: 0.1 }));
  const DFX = {
    wiring(e, T0, T, dt) {
      const w = e.model.wire, R = Math.random, near = camD(e.pos) < 40; if (!near) return;
      w.BURST.forEach((B, i) => {
        if (T0 >= B || T < B) return;
        if (i < 4) w.legs[i].low.localToWorld(_w.set(0, -0.33, 0)); else w.back.localToWorld(_w.set(0, 0, 0.2));
        G.fx.flash(_w, 0xdce8ff, 9, 0.09, 5); G.fx.sparks(_w, null, 9, 0xe4eeff, 5); G.fx.debris(_w, GLASS(), 3, 0.028, 2.6); G.fx.smoke(_w, 1, 0.2, 0xb8b4a4, 0.5, 0.8); if (i < 4 || i === 4) SND.pop(_w.clone());
      });
      if (T0 < 0.42 && T >= 0.42) { SND.fall(e.pos.clone()); G.fx.dust(_w.copy(e.pos).setY(e.pos.y + 0.06), V(0, 0.3, 0), 0x8a7440, 5); G.fx.arcsOn(_w.setY(e.pos.y + 0.2), 0.35, 0.3, 3, ARC); }
      // the ends go on spitting for a while
      if (T > 0.42 && T < 2.6 && R() < dt * 9 * (1 - T / 2.6)) { w.box.localToWorld(_w.set((R() - 0.5) * 0.16, (R() - 0.5) * 0.1, 0.16)); G.fx.sparks(_w, V(0, 1, 0), 2 + ((R() * 4) | 0), ARC, 3); if (R() < 0.4) mk(_w.clone(), 0.12, 0.3, (k) => crackle(k, k.t, 0.09, 5, 0.7)); }
    },
    lost(e, T0, T) {
      const b = e.model.br, over = b.fell > 0.15;   // (thrown over, or lying there: no knees to go, and the floor only if it had not come down yet)
      if (!over && T0 < 0.34 && T >= 0.34) { SND.shoe(e.pos, 1, true); if (camD(e.pos) < 26) G.fx.dust(_w.copy(e.pos).setY(e.pos.y + 0.05), V(0, 0.2, 0), 0x8a7440, 2); }
      const at = over ? (b.flat ? Infinity : 0.2) : 0.83;
      if (T0 < at && T >= at) { _w.set(e.pos.x + sin(e.yaw) * 1.1, e.pos.y + 0.06, e.pos.z + cos(e.yaw) * 1.1); mk(_w.clone(), 0.4, 0.7, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 300]], g: 1, a: 0.002, d: 0.16 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 1100, 1.2]], g: 0.2, a: 0.01, d: 0.12 }); }); if (camD(e.pos) < 26) G.fx.dust(_w, V(0, 0.2, 0), 0x8a7440, 5); }
    },
  };
  // as they come: the lost one gets itself up off the floor; the flex comes down out of the ceiling, and its tubes strike
  const BORN = {
    lost(e, k0, k) { if (k0 <= 0.02 && k > 0.02) SND.getup(e.pos.clone()); },
    wiring(e, k0, k) {
      const p = e.pos;
      if (k0 <= 0.02 && k > 0.02) { _w.set(p.x, p.y + (e.model.br.top || 3.4) - 0.1, p.z); G.fx.dust(_w, _d, 0xb0a070, 6); G.fx.sparks(_w, _d, 10, ARC, 4); mk(_w.clone(), 0.3, 0.6, (q) => { crackle(q, q.t, 0.22, 12, 0.8); q.nz({ t: q.t, buf: 'pink', f: [['bandpass', 500, 1.5]], g: 0.4, d: 0.12 }); }); }
      if (k0 <= 0.34 && k > 0.34) { SND.fall(p.clone()); G.fx.dust(_w.copy(p).setY(p.y + 0.06), V(0, 0.35, 0), 0x8a7440, 7); G.fx.sparks(_w.setY(p.y + 0.2), null, 12, ARC, 5); }
      for (const q of [0.45, 0.58, 0.71]) if (k0 <= q && k > q) mk(p.clone(), 0.3, 0.4, (s) => { tick(s, s.t, 0.6); tick(s, s.t + 0.05, 0.4); hum(s, s.t + 0.05, 0.22, 0.6); });
    },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.br;
    if (b) { const k0 = this.state === 'spawn' && !(b.rT > 0) ? 0 : b.rise; feed(this, b, dt); if (this.state === 'spawn' && b.rise > k0 || k0 < 1 && b.rise === 1 && b.rT > 0) { if (camD(this.pos) < 40) BORN[this.def.br](this, k0, b.rise); } }   // (its rise starts at 1, for the codex: at its first frame here it has yet to begin)
    const r = an0.call(this, dt);
    if (b && dt > 0 && this.alive && !this.dying && this.state !== 'spawn') { const d = camD(this.pos); if (d < 40) AMB[this.def.br](this, dt, d < 26); }
    return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.br && DFX[this.def.br]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };
})();
