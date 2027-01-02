'use strict';
// 二輪兵 seen from outside (js/avatar.js AV.dress, with the tools of classlook2.js AV.KT): a short jacket of black hide crossed over the breast,
// quilted at the shoulders and the elbows, a burning wheel painted on its back; dark trousers with cups of iron at the knees, high buckled boots;
// goggles down over the eyes, a kerchief over the mouth, and a long scarf whose two ends fly in the wind (AV.scarf: it moves of itself wherever
// it is drawn).
(function () {
  const AV = G.avatar; if (!AV || !AV.KC || !AV.DRESS || !AV.KT) return;
  const KC = AV.KC, KT = AV.KT, MEN = AV.Men, nz = AV.B.nz, nz2 = AV.B.nz2, TAU = Math.PI * 2, UPY = new THREE.Vector3(0, 1, 0), { trunkOf, tab, ksm, bump } = KT;
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), COL = (h) => new THREE.Color(h), arr = (c, k) => { k = k === undefined ? 1 : k; return [c.r * k, c.g * k, c.b * k]; }, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  AV.PAL.rider = { suit: 0x24201f, main: 0x3a2a24, dark: 0x171413, accent: 0xff7a30, leather: 0x2a1e18 };
  AV.SHAPE.rider = { at: [0.171, 0.462], C: AV.SHAPE.priest.C, fall: 0.03, own: true };
  // from the plains of the south, thirty: a long hard face burnt by the wind, straight brows, hair of dark copper blown back off the brow
  Object.assign(MEN.WHO, { rider: { gs: [0.985, 1.02, 1.01], sw: 0.0764, fw: 0.061, fz: 0.0005, fs: 0.06, br: 1.1, bz: 0.0022, by: -0.0024, ex: 0.032, ez: -0.0006, op: 0.6, ol: 0.68, tilt: 0.04, hd: 0.15, ckx: 0.0482, cky: 0.0995, ckr: 1.02, fl: 0.78, hol: 1.2, lw: 0.88,
    ny: 0.0002, nl: 0.0022, nb: 0.0014, hump: 0.0012, nw: 1, nt: 1, ww: 1, wh: 0.98, my: 0.001, mw: 1.04, lu: 0.7, ll: 0.85, lz: -0.0014, jt: 0.0555, jw: 0.042, jy: 0.037, jr: 0.01, cy: 0.0042, cz: 0.0026, cw: 0.94, cr: 0.94, cleft: 0.2, nr: 0.0445, es: 0.95, fold: 0.6, crow: 0.5,
    skin: 0xa8785c, red: 1.2, tan: 0.7, frk: 0.3, ring: 0.45, lip: 0x8a5544, lk: 0.6, iris: 0x4a5a3a, white: 0xbeb4a6, hair: 0x54301e, gloss: 0.8, line: 0.196, rec: 0.006, hv: 0.0058, sty: 0.65, bth: 1.2, bar: 0.4, bgp: 0.0092, bk: 0.96, bc: 0x3a2216, mo: 0.75, ch: 0.82, ja: 0.7 } });

  const BLK = COL(0x2b2625), RUST = COL(0x8c2f1a), BONE = COL(0xb8a888), STEEL = COL(0x85888b), DARK = COL(0x34363a), BRASS = COL(0x9a7a3e), LEA = COL(0x3a2418), THR = COL(0x8a7a5c), MUD = COL(0x3c3226), _c = new THREE.Color();
  const NOEDGE = { v0: false, v1: false, u0: false, u1: false };

  // ---------------- the burning wheel on the back: painted by hand once, worn off at the folds
  let emT = null; function emblem() {
    if (emT) return emT; const c = document.createElement('canvas'), W = 512; c.width = c.height = W; const g = c.getContext('2d'); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.translate(W / 2, W / 2 + 22); const ink = '#c9a04a', red = '#a8391c';
    // (tongues of fire leaning back from the rim)
    for (const [col, k, n, o] of [[red, 1, 15, 0], [ink, 0.66, 15, 0.1]]) { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = i / n * TAU + o, L = (62 + 34 * Math.abs(Math.sin(i * 2.4 + 1))) * k, R0 = 128; g.save(); g.rotate(a); g.beginPath(); g.moveTo(-24, -R0); g.quadraticCurveTo(-34, -R0 - L * 0.5, 16, -R0 - L); g.quadraticCurveTo(4, -R0 - L * 0.55, 20, -R0 - L * 0.34); g.quadraticCurveTo(34, -R0 - L * 0.14, 24, -R0); g.fill(); g.restore(); } }
    g.strokeStyle = ink; g.lineWidth = 22; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.stroke(); g.strokeStyle = '#171110'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.stroke(); g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 96, 0, 7); g.stroke();
    for (let i = 0; i < 5; i++) { g.save(); g.rotate(i / 5 * TAU); g.fillStyle = ink; g.beginPath(); g.moveTo(-9, -26); g.lineTo(-14, -100); g.lineTo(14, -100); g.lineTo(9, -26); g.fill(); g.restore(); } g.fillStyle = ink; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill(); g.fillStyle = red; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill();
    // (cracked and rubbed away)
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 620; i++) { g.globalAlpha = 0.35 + 0.65 * r(); g.fillRect(r() * W, r() * W, 1 + r() * 9, 1 + r() * 2.4); } for (let i = 0; i < 70; i++) { g.globalAlpha = 0.5; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * W, y = r() * W; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += (r() - 0.3) * 40; g.lineTo(x, y); } g.stroke(); }
    emT = new THREE.CanvasTexture(c); emT.colorSpace = THREE.SRGBColorSpace; emT.anisotropy = 4; return emT;
  }

  // ---------------- the scarf's two ends: each a strip of cloth hung at the nape, its nodes carried by the wind of his going
  const TAIL = [{ x: 0.045, L: 1.05, w: 0.082, n: 13, s: 0.3 }, { x: -0.03, L: 0.82, w: 0.07, n: 11, s: 2.1 }], CX = 5, ANC = V3(0, 0.515, -0.105), _inv = new THREE.Matrix4(), _a = V3(), _b = V3(), _d = V3(), _n = V3(), _t = V3(), _w = V3(), _m3 = new THREE.Matrix3();
  function makeScarf(cloth) {
    // (both faces of it: the second half is the first seen from behind)
    const H = TAIL.reduce((a, t) => a + (t.n + 1) * CX, 0), V = H * 2, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uv = new Float32Array(V * 2), col = new Float32Array(V * 3), I = []; let b = 0;
    for (const t of TAIL) { for (let i = 0; i <= t.n; i++) for (let j = 0; j < CX; j++) { const k = b + i * CX + j, v = i / t.n, u = j / (CX - 1), e = Math.abs(u - 0.5) * 2, band = v > 0.86 && v < 0.955; uv[k * 2] = u * t.w * 2 / 0.06; uv[k * 2 + 1] = v * t.L / 0.06; _c.copy(band ? BONE : RUST).multiplyScalar((band ? 0.5 : 0.78) + 0.1 * nz(v * 9 + t.s, u * 3, 1) - 0.1 * (e > 0.9 ? 1 : 0)).lerp(MUD, clamp(0.08 + 0.45 * ksm(0.75, 1, v) * (0.5 + nz2(v * 5, u * 2 + t.s, 3)), 0, 0.6)); col.set(arr(_c), k * 3); if (i && j) { const q = k - CX; I.push(q - 1, q, k - 1, q, k, k - 1, H + q - 1, H + k - 1, H + q, H + q, H + k - 1, H + k); } } b += (t.n + 1) * CX; }
    uv.copyWithin(H * 2, 0, H * 2); col.copyWithin(H * 3, 0, H * 3);
    const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.BufferAttribute(a, s)); g.setIndex(I); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    const o = new THREE.Mesh(g, cloth); o.frustumCulled = false; o.castShadow = true; o.userData.keep = o.userData.pack = 1;
    const S = { at: -1, back: 0, wind: V3(), last: V3(), P: TAIL.map((t) => Array.from({ length: t.n + 1 }, (_, i) => ({ p: V3(t.x, 0.515 - i * t.L / t.n, -0.16), q: V3() }))) }; o.userData.scarf = S; S.fresh = true; lay(o, S);
    o.onBeforeRender = () => { const now = performance.now() / 1000; if (now - S.at < 0.004) return; const dt = S.at < 0 ? 0.016 : Math.min(0.05, now - S.at); S.at = now; step(o, S, dt, now); lay(o, S); };
    return o;
  }
  // its nodes are kept in the breast's own space of the last frame, moved against the world as the breast moves
  function step(o, S, dt, now) {
    o.updateWorldMatrix(true, false); const M = o.matrixWorld, sc = _a.setFromMatrixColumn(M, 1).length() || 1; _a.copy(ANC).applyMatrix4(M);
    const jump = S.fresh || _a.distanceTo(S.last) > 2.5 * sc; if (jump) { S.fresh = false; S.P.forEach((T, k) => T.forEach((e, i) => { e.p.set(TAIL[k].x, 0.515 - i * TAIL[k].L / TAIL[k].n, -0.15 - 0.02 * i / TAIL[k].n).applyMatrix4(M); e.q.copy(e.p); })); S.wind.set(0, 0, 0); } else { _w.copy(_a).sub(S.last).divideScalar(-Math.max(dt, 0.004)); if (_w.length() > 24) _w.setLength(24); S.wind.lerp(_w, Math.min(1, dt * 9)); } S.last.copy(_a);
    const wl = S.wind.length() / sc, N2 = dt > 0.02 ? 3 : 2, h = dt / N2; _inv.copy(M).invert();
    for (let it = 0; it < N2; it++) S.P.forEach((T, k) => {
      const t = TAIL[k], sg = t.L / t.n * sc; T[0].p.set(t.x, 0.52, -0.1 - S.back).applyMatrix4(M); T[1].p.set(t.x * 1.15, 0.505, -0.155 - S.back).applyMatrix4(M);
      for (let i = 2; i < T.length; i++) { const e = T[i], f = i / t.n, flap = (Math.sin(now * (7 + wl * 0.9) - i * 0.95 + t.s) * 0.7 + Math.sin(now * (11 + wl * 1.3) - i * 1.5 + t.s * 2) * 0.3) * (0.35 + Math.min(9, wl) * 1.15) * f;
        _d.copy(e.p).sub(e.q).multiplyScalar(Math.exp(-2.2 * h)); e.q.copy(e.p); _t.copy(S.wind).multiplyScalar(4.2); _t.y += -7.5 * sc + Math.min(7.5, wl * 0.85) * sc * 0.75 + flap * 5 * sc; _b.setFromMatrixColumn(M, 0).normalize(); _t.addScaledVector(_b, flap * 7 * sc); e.p.add(_d).addScaledVector(_t, h * h); }
      for (let c = 0; c < 4; c++) { for (let i = 1; i < T.length - 1; i++) { const a = T[i], b = T[i + 1]; _d.copy(b.p).sub(a.p); const l = _d.length() || 1e-5, e = (l - sg) / l; if (i === 1) b.p.addScaledVector(_d, -e); else { a.p.addScaledVector(_d, e * 0.4); b.p.addScaledVector(_d, -e * 0.6); } }
        // (never through his back or his hips)
        for (let i = 2; i < T.length; i++) { const e = T[i]; _b.copy(e.p).applyMatrix4(_inv); if (_b.y < 0.56 && _b.y > -0.75 && Math.abs(_b.x) < 0.26) { const z = -0.148 - S.back - 0.03 * bump(_b.y + 0.2, 0.2) + 0.9 * Math.max(0, Math.abs(_b.x) - 0.1) * 0.6; if (_b.z > z) { _b.z = z; e.p.copy(_b.applyMatrix4(M)); } } } }
    });
  }
  function lay(o, S) {
    const P = o.geometry.attributes.position, Nn = o.geometry.attributes.normal, rest = S.at < 0, H = P.count / 2; let b = 0; if (!rest) _m3.setFromMatrix4(_inv);
    S.P.forEach((T, k) => { const t = TAIL[k], L = T.map((e) => (rest ? e.p.clone() : e.p.clone().applyMatrix4(_inv))), X = V3(1, 0, 0);
      for (let i = 0; i <= t.n; i++) { _d.copy(L[Math.min(t.n, i + 1)]).sub(L[Math.max(0, i - 1)]).normalize(); X.addScaledVector(_d, -X.dot(_d)).normalize(); _a.copy(X); _n.crossVectors(_a, _d).normalize(); const f = i / t.n, w = t.w * (0.42 + 0.58 * ksm(0, 0.35, f)), fold = 0.03 * (1 - 0.75 * ksm(0, 0.6, f)) + 0.006;
        for (let j = 0; j < CX; j++) { const u = j / (CX - 1) * 2 - 1, c = Math.cos(u * Math.PI * 1.5) * fold, q = b + i * CX + j, sl = -Math.sin(u * Math.PI * 1.5) * Math.PI * 1.5 * fold / w; for (const h of [q, H + q]) P.setXYZ(h, L[i].x + _a.x * u * w + _n.x * c, L[i].y + _a.y * u * w + _n.y * c, L[i].z + _a.z * u * w + _n.z * c); _t.copy(_n).addScaledVector(_a, -sl).normalize(); Nn.setXYZ(q, _t.x, _t.y, _t.z); Nn.setXYZ(H + q, -_t.x, -_t.y, -_t.z); } }
      b += (t.n + 1) * CX; });
    P.needsUpdate = true; Nn.needsUpdate = true;
  }
  AV.scarf = (J) => (J && J.dressCls === 'rider' && J.scarf) || null;

  // ==== the rider ====
  function dressRider(J, K) {
    const cls = 'rider', T = KT.tools(J, K, cls), { grp, mk, sheet, strap, box, at, face, metal, matte } = T, Ch = J.chest, A = J.arms; J.hood.visible = false;
    const H0 = T.lea(BLK), hide = (p, e, k) => { const c = H0(p, e, k), w = ksm(0.35, 0.75, nz2(p.x * 2.1 + 5, p.y * 1.7, p.z * 2.1)) * 0.3; return [c[0] + (0.1 - c[0]) * w, c[1] + (0.07 - c[1]) * w, c[2] + (0.052 - c[2]) * w]; }, T9 = [0.09, 0.09], col = T.dye(COL(0x2c2b30), { fade: 0.12, s: 3 });
    // ======== the jacket: its trunk, the two fronts crossed, the turned lapels, the zip run slantwise, pockets, a belt at its hem
    const open = (x, y) => ksm(0.006, -0.006, Math.abs(x) - 0.062 * ksm(0.27, 0.47, y)) * (y > 0.27 ? 1 : 0);
    const B = trunkOf(KT.CHEST, (a, v) => { const c = Math.cos(a), s = Math.sin(a); return 0.0095 + 0.008 * bump(v - 0.13, 0.06) + 0.0032 * Math.sin(v * 46 + Math.sin(a * 2) * 2) * ksm(0.34, 0.18, v) + 0.002 * Math.sin(a * 11 + v * 9) * ksm(0.6, 0.2, v) + 0.0035 * Math.sin(v * 40 + a * 2.5) * bump(Math.abs(s) - 0.95, 0.25) * ksm(0.3, 0.45, v) * ksm(0.8, 0.65, v) - (c > 0 ? 0.007 * open(Math.abs(s) * 0.15, tab(KT.CHEST, v, 1)) : 0); });
    const gC = grp(Ch), WOOL = COL(0x5a5148);
    sheet(gC, 'torso', (u, v) => B.surf((u - 0.5) * TAU, v), { nu: 68, nv: 38, closedU: true, tile: T9, col: (u, v, p, n) => (p.z > 0 && open(p.x, p.y) > 0.5 ? arr(WOOL, 0.55 + 0.25 * Math.cos(p.x * 900)) : hide(p, 0.5, 1 - 0.3 * ksm(0.1, 0.03, v))) }, T.hide);
    const line = (x, y0, y1, n, off) => () => { const P = []; for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; P.push(B.x(typeof x === 'function' ? x(i / n) : x, y, off || 0.001)); } return T.along(P); };
    for (const s of [-1, 1]) {
      // (a lapel: from the neck down to the crossing, notched at the top, snapped down at its point)
      const LP = [[0, 0.046, 0.082], [0.16, 0.05, 0.112], [0.3, 0.05, 0.132], [0.38, 0.049, 0.108], [0.44, 0.047, 0.126], [0.7, 0.03, 0.088], [1, 0.012, 0.026]];
      sheet(gC, 'lap' + s, (w, v) => { const u = s > 0 ? 1 - w : w, y = 0.485 - 0.235 * v, x = (1 - u) * tab(LP, v, 1) + u * tab(LP, v, 2), q = B.x(s * x, y, 0.0185 + 0.0072 * open(x * 0.985, y) + 0.006 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.8))); return q.p.toArray(); }, { nu: 8, nv: 26, th: 0.004, rim: 0.006, tile: T9, col: (u, v, p) => hide(p, Math.min(u, 1 - u) * 1.3, 1.12) }, T.hide);
      for (const v of [0.3, 0.44]) { const q = B.x(s * (v < 0.4 ? 0.118 : 0.112), 0.485 - 0.235 * v, 0.0262); face(gC, T.ball(STEEL), metal, q.p, q.n, 0.0055, 0.0055, 0.0035); }
      // (the shoulder: three rolls of quilting, a strap buttoned over it with studs)
      for (let k = 0; k < 4; k++) T.band(gC, 'qs' + s + k, () => { const P = []; for (let i = 0; i <= 12; i++) { const a = s * (0.95 + 1.35 * i / 12); P.push(B.on(a, 0.79 + k * 0.028, 0.001)); } return T.along(P); }, 0.019, 0.001, 22, { us: [0, 0.2, 0.5, 0.8, 1], crown: 0.0065, tile: T9, col: (u, v, p) => hide(p, Math.min(u, 1 - u) * 1.1, 1.06) });
      strap(gC, 'ep' + s, () => [0.93, 0.9, 0.87, 0.84, 0.815].map((v) => B.on(s * 1.52, v, 0.0095)), 0.034, 18, { c: COL(0x2c201a), th: 0.004 }); for (const v of [0.915, 0.89, 0.865, 0.84]) for (const d of [-0.1, 0.1]) { const q = B.on(s * 1.52 + d, v, 0.0145); face(gC, T.ball(BRASS), metal, q.p, q.n, 0.0042, 0.0042, 0.0042); }
      // (the slanted pocket, its zip; a seam down the flank)
      { const pk = line((t) => s * (0.07 + 0.058 * t), 0.19, 0.115, 6, 0.001); T.band(gC, 'pk' + s, pk, 0.015, 0.0022, 16, { us: [0, 0.2, 0.5, 0.8, 1], tile: T9, col: (u, v, p) => hide(p, 0.1, 0.8) }); T.band(gC, 'pz' + s, pk, 0.0046, 0.0018, 44, { us: [0, 0.5, 1], lift: 0.0018, col: (u, v) => arr(STEEL, (v * 22) % 1 < 0.5 ? 1 : 0.4) }, metal); const e = B.x(s * 0.128, 0.106, 0.006); at(gC, box(BRASS), metal, e.p.x, e.p.y - 0.008, e.p.z, 0.006, 0.022, 0.003, 0, s * 0.6, 0); }
      T.band(gC, 'sm' + s, () => { const P = []; for (let i = 0; i <= 12; i++) P.push(B.on(s * 2.25, 0.12 + 0.62 * i / 12, 0.0006)); return T.along(P); }, 0.0035, 0.0012, 40, { us: [0, 0.5, 1], col: T.stitch(60) }, matte);
    }
    // (the collar, stood up behind the neck)
    sheet(gC, 'col', (u, v) => { const a = Math.PI + (u - 0.5) * 3.9, r = 0.078 + 0.012 * v + 0.006 * Math.cos(a), y = 0.487 + 0.062 * v - 0.014 * Math.cos(a); return [r * 1.12 * Math.sin(a), y, -0.006 + r * Math.cos(a)]; }, { nu: 34, nv: 6, th: 0.005, rim: 0.012, tile: T9, col: (u, v, p) => hide(p, Math.min(1, (1 - v) * 1.4), 1.05) }, T.hide);
    { const z = line((t) => 0.014 + 0.05 * t, 0.045, 0.25, 12, 0.002); T.band(gC, 'zf', z, 0.03, 0.0026, 30, { us: [0, 0.12, 0.5, 0.88, 1], tile: T9, col: (u, v, p) => hide(p, Math.min(u, 1 - u) * 2, 1.05) }); T.band(gC, 'z', z, 0.0066, 0.0024, 120, { us: [0, 0.5, 1], lift: 0.0026, col: (u, v) => arr(BRASS, (v * 60) % 1 < 0.5 ? 1.15 : 0.45) }, metal); const e = B.x(0.063, 0.243, 0.012); at(gC, box(BRASS), metal, e.p.x + 0.002, e.p.y - 0.014, e.p.z, 0.007, 0.03, 0.003); }
    strap(gC, 'belt', () => { const P = []; for (let i = 0; i <= 32; i++) P.push(B.y((i / 32 - 0.5) * TAU, 0.012, 0.005)); return P; }, 0.042, 72, { th: 0.0045, c: COL(0x33231a) }); { const b = B.y(0, 0.012, 0.012); T.buckle(gC, b.p, b.n, 0.056, 0.054, 0, STEEL); for (const a of [-0.9, -0.6, 0.6, 0.9, 1.2, -1.2]) { const q = B.y(a, 0.012, 0.0105); face(gC, T.ball(BRASS), metal, q.p, q.n, 0.005, 0.005, 0.004); } }
    // (a chain from the belt down to the hip, a wrench in a loop on the other side)
    { const P = []; for (let i = 0; i <= 22; i++) { const t = i / 22, a = 0.75 + 1.1 * t, q = B.y(a, 0.0, 0.016); P.push([q.p.x, -0.004 - 0.075 * Math.sin(Math.PI * t), q.p.z]); } for (let i = 0; i < P.length; i++) { const o = at(gC, T.ring(STEEL, 0.28), metal, ...P[i], 0.0078); o.rotation.set(0.5, (i % 2) * 1.5 + 0.7, 0.4); } }
    { const q = B.y(-1.75, -0.02, 0.018), N = V3(q.n.x, 0, q.n.z).normalize(); face(gC, box(LEA), T.hide, q.p, N, 0.04, 0.05, 0.022); const p = q.p.clone().addScaledVector(N, 0.004); face(gC, box(STEEL), metal, p.clone().add(V3(0, -0.05, 0)), N, 0.017, 0.15, 0.008); for (const d of [-1, 1]) { const o = face(gC, box(STEEL), metal, p.clone().add(V3(0, 0.034, 0)), N, 0.01, 0.032, 0.01, d * 0.45); o.translateX(d * 0.011); } }
    // the painted wheel on the back: a sheet of its own just over the hide
    { const geo = KC.memo('k3:emb', () => KC.sheet((u, v) => { const x = (0.5 - u) * 0.235, y = 0.135 + 0.235 * v; return B.x(x, y, 0.0022, true).p.toArray(); }, { nu: 16, nv: 16, col: () => [1, 1, 1] })); const u = geo.attributes.uv; if (!geo.userData.uv) { geo.userData.uv = 1; for (let j = 0, i = 0; j <= 16; j++) for (let k = 0; k <= 16; k++, i++) u.setXY(i, k / 16, j / 16); u.needsUpdate = true; } const m = J.riderMat || (J.riderMat = new THREE.MeshStandardMaterial({ map: emblem(), transparent: true, alphaTest: 0.12, roughness: 0.7, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide })); const o = mk(gC, geo, m); o.castShadow = false; }

    // ======== the trousers of waxed cloth, cups of iron at the knees; boots to below the knee with three buckles and a toe of steel, a plate at the shin
    const leg = KT.trousers(T, col, {}), { gB, gT, gK } = leg; KT.boots(T, gK, COL(0x2a211d), { top: -0.13, laces: 0x1c1713, cap: true });
    for (let i = 0; i < 2; i++) {
      const g = gK[i]; sheet(g, 'cup', (u, v) => { const a = (u - 0.5) * 2.5, b = (v - 0.5) * 2.1, r = 0.083 + 0.007 * Math.cos(a * 1.2) * Math.cos(b); return [r * Math.sin(a) * Math.cos(b * 0.55), r * 1.12 * Math.sin(b), r * Math.cos(a) * Math.cos(b * 0.75) + 0.002]; }, { nu: 18, nv: 16, th: 0.005, rim: 0.008, tile: [0.2, 0.2], col: (u, v, p) => { const e = Math.min(u, 1 - u, v, 1 - v), q = nz2(p.x * 9, p.y * 9, p.z * 9); _c.copy(DARK).multiplyScalar(0.95 + 0.4 * q).lerp(STEEL, 0.55 * ksm(0.12, 0, e) + 0.35 * bump(Math.hypot(u - 0.5, v - 0.5), 0.2)); return arr(_c); } }, T.iron);
      T.band(g, 'cupr', () => (t) => { const a = (t - 0.5) * 2.3, r = 0.0905; return { p: V3(r * Math.sin(a), 0, r * Math.cos(a) + 0.002), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.008, 0.004, 20, { us: [0, 0.5, 1], col: () => arr(BRASS) }, metal);
      for (const y of [0.05, -0.055]) T.band(g, 'cs' + y, () => (t) => { const q = KC.at(T.knF, t, y > 0 ? 0.1 : 0.37); return { p: q.p.addScaledVector(q.n, 0.002), n: q.n }; }, 0.02, 0.003, 30, { us: [0, 0.1, 0.5, 0.9, 1], tile: T9, col: T.strapCol(LEA) });
      const sh = (y) => [Math.max(0.0455, 0.0555 - 0.045 * Math.max(0, -0.16 - y)), -0.007 - 0.03 * Math.max(0, -0.2 - y)];
      for (const y of [-0.165, -0.225, -0.285]) { const [r, cz] = sh(y), rr = r + 0.0065; T.band(g, 'bk' + y, () => (t) => { const a = (t - 0.5) * TAU; return { p: V3(rr * Math.sin(a), y, cz + rr * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }; }, 0.021, 0.0034, 30, { us: [0, 0.1, 0.5, 0.9, 1], tile: T9, col: T.strapCol(COL(0x40291c)) }); T.buckle(g, V3((rr + 0.004) * 0.86, y, cz + (rr + 0.004) * 0.5), V3(0.86, 0, 0.5), 0.024, 0.027, 0, BRASS); }
      sheet(g, 'shin', (u, v) => { const y = -0.15 - 0.17 * v, [r, cz] = sh(y), a = (0.5 - u) * 1.25 * (1 - 0.35 * v * v), q = r + 0.0105 + 0.003 * Math.cos(a * 2); return [q * Math.sin(a), y, cz + q * Math.cos(a)]; }, { nu: 10, nv: 12, th: 0.004, rim: 0.006, tile: [0.2, 0.2], col: (u, v, p) => { const e = Math.min(u, 1 - u, v, 1 - v); _c.copy(DARK).multiplyScalar(0.9 + 0.35 * nz2(p.x * 9, p.y * 9, p.z * 9)).lerp(STEEL, 0.6 * ksm(0.1, 0, e)); return arr(_c); } }, T.iron);
    }
    // ======== the sleeves: hide, two rolls of quilting at the elbow, a zip at the wrist, a red band in the class's colour; gauntlets with studs
    const upF = (u, v) => { const a = (u - 0.5) * TAU, r = (0.0605 - 0.0065 * v + 0.0028 * ksm(0.1, 0.4, v) * Math.sin(a * 4 + v * 7 + 1.4) + 0.0026 * Math.sin(v * 38 + 2 * Math.sin(a + 1)) * ksm(0.55, 0.95, v)) * Math.sqrt(1 - Math.pow(1 - Math.min(1, v / 0.22 + 0.02), 2)); return [0.001 + r * Math.cos(a), 0.046 - 0.351 * v - 0.012 * ksm(0.3, 0, v) * Math.cos(a), r * Math.sin(a)]; };
    const foF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.0505 - 0.009 * v + ksm(0, 0.2, v) * (0.002 * Math.sin(a * 5 + 1.5 + v * 5) + 0.003 * Math.sin(v * 42 + 1.5 * Math.sin(a * 2)) * (1 - ksm(0.4, 0.6, v))); return [r * 0.97 * Math.cos(a), 0.035 - 0.275 * v, r * Math.sin(a)]; };
    const elF = (R) => (u, v) => { const a = (u - 0.5) * TAU, b = v * Math.PI, r = R * Math.sin(b); return [r * Math.cos(a), R * 1.05 * Math.cos(b), r * Math.sin(a)]; };
    const cuF = (u, v) => { const a = (u - 0.5) * TAU, r = 0.045 + 0.011 * ksm(0.7, 0, v) - 0.004 * v; return [r * 0.92 * Math.cos(a), -0.172 - 0.126 * v, r * Math.sin(a)]; };
    const gS = A.map((a, i) => grp(a.sh, i === 0)), gE = A.map((a, i) => grp(a.el, i === 0));
    for (let i = 0; i < 2; i++) {
      sheet(gS[i], 'up', upF, { nu: 30, vs: KC.ends(20, 0.6, 'lo'), closedU: true, tile: T9, col: (u, v, p) => hide(p, 0.5, 1) }, T.hide); sheet(gE[i], 'elb', elF(0.0512), { nu: 18, nv: 8, closedU: true, tile: T9, col: (u, v, p) => hide(p, 0.5, 1) }, T.hide); sheet(gE[i], 'fo', foF, { nu: 30, nv: 28, closedU: true, tile: T9, col: (u, v, p) => hide(p, 0.5, 1) }, T.hide);
      for (let k = 0; k < 4; k++) T.band(gE[i], 'qe' + k, () => (t) => { const a = -HPI + (t - 0.5) * 2.5, y = 0.03 - k * 0.0215, r = 0.0505 - 0.0006 * k; return { p: V3(r * Math.cos(a), y, r * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }; }, 0.02, 0.001, 16, { us: [0, 0.2, 0.5, 0.8, 1], crown: 0.006, tile: T9, col: (u, v, p) => hide(p, Math.min(u, 1 - u) * 1.1, 1.08) });
      T.band(gS[i], 'arm', () => (t) => { const q = KC.at(upF, t, 0.5); return { p: q.p, n: q.n }; }, 0.026, 0.002, 36, { us: [0, 0.14, 0.5, 0.86, 1], tile: T9, col: (u, v, p) => { _c.copy(RUST).multiplyScalar((u < 0.18 || u > 0.82 ? 0.5 : 1.05) + 0.16 * nz(p.x * 30, p.y * 30, p.z * 30)).lerp(MUD, 0.15); return arr(_c); } });
      sheet(gE[i], 'cuff', cuF, { nu: 28, nv: 10, closedU: true, th: 0.0034, inner: 'full', tile: T9, col: (u, v, p) => { const c = T.lea(COL(0x4a2e1e))(p, Math.min(v * 1.5, 1)); return c; } }, T.hide);
      strap(gE[i], 'cst', () => { const P = []; for (let k = 0; k <= 20; k++) { const q = KC.at(cuF, k / 20, 0.66); P.push({ p: q.p.addScaledVector(q.n, 0.0012), n: q.n }); } return P; }, 0.018, 26, { c: COL(0x2a1a12), plain: true }); { const q = KC.at(cuF, 0.5, 0.66); T.buckle(gE[i], q.p.clone().addScaledVector(q.n, 0.006), q.n, 0.015, 0.024, 0, BRASS); }
      for (let k = 0; k < 7; k++) { const q = KC.at(cuF, 0.2 + k * 0.1, 0.24); face(gE[i], T.ball(BRASS), metal, q.p.clone().addScaledVector(q.n, 0.001), q.n, 0.0055, 0.0055, 0.0055); }
    }
    // ======== the head: goggles down on the eyes, a kerchief from under them over the nose and the chin, knotted behind
    KT.goggles(T, cls, { y: 0.1275, yb: 0.136, a0: 0.78, sw: 0.022, tilt: 0.02, dx: 0.0315, dz: -0.002, turn: 0.34, w: 0.0285, h: 0.0225, round: 2.5, drop: 0.1, deep: 0.02, rim: 0.0038, metal: COL(0x9a7a44), glass: COL(0x5a2408), strap: COL(0x3a2c22), pad: COL(0x2a1e18) });
    const gH = J.dressed[J.dressed.length - 1];
    { // (how far out the face is at each height and way round, once; under the chin the cloth hangs free of it)
      const A0 = 2.25, NA = 26, NY = 9, YS = Array.from({ length: NY }, (_, j) => 0.112 - 0.098 * j / (NY - 1)); let R = null;
      const rad = () => R || (R = YS.map((y) => Array.from({ length: NA + 1 }, (_, i) => { const a = (i / NA * 2 - 1) * A0, q = KT.headAt(cls, a, y, 0); return Math.hypot(q.p.x, q.p.z + 0.008); }))), at2 = (a, y) => { const r = rad(), fi = clamp((a / A0 + 1) / 2 * NA, 0, NA - 1e-4), i = fi | 0, fj = clamp((0.112 - y) / 0.098 * (NY - 1), 0, NY - 1.0001), j = fj | 0, u = fi - i, v = fj - j; return (r[j][i] * (1 - u) + r[j][i + 1] * u) * (1 - v) + (r[j + 1][i] * (1 - u) + r[j + 1][i + 1] * u) * v; };
      const f = (u, v) => { const a = (0.5 - u) * 2 * A0, c = Math.cos(a), top = 0.103 + 0.008 * bump(a, 0.28) - 0.004 * Math.abs(a) + 0.016 * ksm(1.2, 2.2, Math.abs(a)), low = 0.004 - 0.074 * ksm(1.15, 0, Math.abs(a)) + 0.06 * ksm(1.2, 2.2, Math.abs(a)), y = top + (low - top) * v; let r = at2(a, Math.max(0.016, y)) + 0.0082 + 0.0046 * ksm(0.15, 0.5, v) * ksm(1.9, 1.2, Math.abs(a)) + 0.0075 * bump(a, 0.22) * ksm(0.62, 0.2, v); if (y < 0.02) r = Math.max(r - (0.02 - y) * 0.42, 0.06); r += (0.0026 * Math.sin(a * 7 + v * 9) + 0.0018 * Math.sin(a * 13 - v * 14)) * ksm(0.12, 0.6, v) * (0.35 + c * 0.4 + 0.25); return [r * Math.sin(a), y, -0.008 + r * c]; };
      sheet(gH, 'ker', f, { nu: 46, nv: 20, th: 0.0022, rim: 0.006, tile: [0.05, 0.05], col: (u, v, p) => { const e = Math.min(v, 1 - v), a = (u - 0.5) * 2 * A0, L = (x) => Math.abs(((x % 1) + 1) % 1 - 0.5); _c.set(0x38302c).multiplyScalar(0.92 + 0.12 * nz(p.x * 30, p.y * 30, p.z * 30)); if (e > 0.1 && e < 0.17) _c.lerp(BONE, 0.6); else if (e > 0.22 && Math.hypot(L(a * 2.6 + (Math.floor(v * 6) % 2) * 0.5), L(v * 6)) < 0.17) _c.lerp(BONE, 0.55); _c.lerp(MUD, 0.12 + 0.2 * nz2(p.x * 6, p.y * 6, p.z * 6)); return arr(_c); } }, T.cloth);
      const q = KT.headAt(cls, Math.PI, 0.09, 0.008); at(gH, T.ball(COL(0x38302c)), T.cloth, q.p.x, q.p.y, q.p.z, 0.017, 0.014, 0.012); for (const s of [-1, 1]) T.band(gH, 'kn' + s, () => (t) => ({ p: V3(q.p.x + s * (0.008 + 0.022 * t), q.p.y - 0.062 * t, q.p.z - 0.004 - 0.008 * Math.sin(t * 3)), n: V3(0, 0.1, -1).normalize() }), 0.022, 0.0018, 8, { us: [0, 0.5, 1], col: () => arr(COL(0x332b28)) }, T.cloth); }
    // ======== the scarf: twice round the neck, its ends behind
    const gN = grp(Ch); gN.userData.pack = 1; const RS = (p, k) => { _c.copy(RUST).multiplyScalar(k * (0.94 + 0.12 * nz(p.x * 24, p.y * 24, p.z * 24))).lerp(MUD, 0.08 + 0.16 * nz2(p.x * 5, p.y * 5, p.z * 5)); return arr(_c); };
    for (const [key, y0, R0, r0, tl, ph] of [['sc0', 0.503, 0.083, 0.03, 0.2, 0], ['sc1', 0.535, 0.073, 0.026, -0.12, 1.7]]) sheet(gN, key, (u, v) => { const a = v * TAU, b = -u * TAU, rr = r0 * (1 + 0.1 * Math.sin(a * 2 + ph)), fo = 0.0042 * Math.sin(b * 5 + a * 3 + ph) + 0.002 * Math.sin(b * 9 - a * 5), q = rr + fo, R = R0 + q * 0.78 * Math.cos(b) + 0.005 * Math.cos(a); return [R * 1.1 * Math.sin(a), y0 - tl * 0.08 * Math.cos(a) + q * 0.95 * Math.sin(b) - 0.012 * Math.cos(a), -0.004 + R * Math.cos(a) + 0.008 * ksm(0.5, 1, Math.cos(a))]; }, { nu: 22, nv: 46, closedU: true, tile: [0.06, 0.06], col: (u, v, p) => RS(p, 0.82 + 0.28 * Math.sin(u * TAU * 5 + v * TAU * 3 + ph)) }, T.cloth);
    at(gN, T.ball(COL(0x7c2a18)), T.cloth, 0.01, 0.52, -0.112, 0.034, 0.03, 0.022);
    KT.hideSuit(J);
    KC.merge(J, [gC], 'k3:riC'); KC.merge(J, [gB], 'k3:riB'); KC.merge(J, [gH], 'k3:riH'); KC.merge(J, [gN], 'k3:riN'); gS.forEach((g) => KC.merge(J, [g], 'k3:riS')); gE.forEach((g) => KC.merge(J, [g], 'k3:riE')); gT.forEach((g) => KC.merge(J, [g], 'k3:riT')); gK.forEach((g) => KC.merge(J, [g], 'k3:riK'));
    // (its ends after the rest is made into one: they move of themselves)
    J.scarf = makeScarf(T.cloth); gN.add(J.scarf); gN.traverse((o) => { o.userData.pack = 1; });
    // (over armour the ends hang clear of the back plate)
    J.afterShape = () => { const on = (J.alCode || '-----')[1] !== '-'; if (J.scarf) J.scarf.userData.scarf.back = on ? 0.045 : 0; gN.scale.setScalar(on ? 1.12 : 1); gN.position.y = on ? -0.05 : 0; };
  }
  const HPI = Math.PI / 2;
  AV.DRESS.rider = dressRider;
})();

// ================================================================ the drawings of 二輪兵 ('cls:rider', 'rd:*'): his own keys, used by nothing else
(function () {
  const IC = G.Icons; if (!IC || !IC.def) return;
  const f1 = (v) => Math.round(v * 10) / 10, L = (d, c, o) => Object.assign({ d, c }, o), OR = '#ff7a26', YE = '#ffdf86', BK = '#2c2e33', GR = '#5b6068', LT = '#c9ced4', AU = '#c4923e', RD = '#a8321f', LE = '#7a4a30';
  // shapes in a space of their own (0,0 the middle, up is -y), turned by a (deg), put at x, y, k times as large; m: -1 looks to the left
  const T = (x, y, a, k, m) => { const c = Math.cos(a * Math.PI / 180) * k, s = Math.sin(a * Math.PI / 180) * k, q = (px, py) => [x + (m || 1) * (px * c - py * s), y + px * s + py * c]; const P = (...p) => { let o = 'M'; for (let i = 0; i < p.length; i += 2) { const v = q(p[i], p[i + 1]); o += f1(v[0]) + ' ' + f1(v[1]) + (i < p.length - 2 ? 'L' : 'Z'); } return o; }; P.q = q; P.O = (px, py, r) => { const v = q(px, py), R = f1(r * k); return `M${f1(v[0] - r * k)} ${f1(v[1])}a${R} ${R} 0 1 1 ${f1(2 * r * k)} 0a${R} ${R} 0 1 1 ${f1(-2 * r * k)} 0Z`; }; P.C = (...p) => { const v = []; for (let i = 0; i < p.length; i += 2) v.push(q(p[i], p[i + 1]).map(f1).join(' ')); let o = 'M' + v[0]; for (let i = 1; i + 2 < v.length; i += 3) o += 'C' + v[i] + ' ' + v[i + 1] + ' ' + v[i + 2]; return o + 'Z'; }; return P; };
  const fire = (x, y, a, k, c, c2) => { const t = T(x, y, a, k); return [L(t.C(-62, 70, -110, 20, -70, -40, -46, -96, -40, -70, -34, -56, -22, -44, -14, -84, -2, -120, 22, -160, 20, -110, 34, -84, 50, -62, 60, -66, 64, -90, 104, -30, 96, 40, 56, 78, 20, 100, -28, 100, -62, 70), c || OR), L(t.C(-30, 72, -58, 40, -34, 10, -18, -20, -6, -4, 4, -24, 8, -62, 30, -30, 36, -4, 44, 20, 58, 44, 36, 72, 16, 90, -14, 90, -30, 72), c2 || YE)]; };
  const wheel = (t, x, y, r) => [L(t.O(x, y, r) + t.O(x, y, r * 0.6), BK, { ev: 1 }), L(t.O(x, y, r * 0.64) + t.O(x, y, r * 0.53), AU, { ev: 1 }), L(t(x - r * 0.56, y - 5, x + r * 0.56, y - 5, x + r * 0.56, y + 5, x - r * 0.56, y + 5) + t(x - 5, y - r * 0.56, x + 5, y - r * 0.56, x + 5, y + r * 0.56, x - 5, y + r * 0.56), GR), L(t.O(x, y, r * 0.17), LT)];
  // the machine from the side, its nose to the right; fl: 1 burning at its tail
  const bike = (x, y, a, k, m, fl) => { const t = T(x, y, a, k, m), o = []; if (fl) o.push(L(t.C(-150, 40, -240, 60, -270, 20, -330, 26, -290, -6, -280, -20, -310, -40, -240, -46, -230, -20, -190, -24, -170, -30, -140, 0, -130, 20, -150, 40), OR), L(t.C(-150, 30, -210, 40, -230, 14, -270, 10, -230, -4, -210, -14, -170, -16, -140, -8, -130, 14, -150, 30), YE));
    o.push(...wheel(t, -138, 62, 78), ...wheel(t, 150, 62, 78)); o.push(L(t(96, -96, 116, -100, 162, 58, 142, 66), LT), L(t.C(-226, 14, -214, -50, -130, -62, -74, -14, -96, -18, -130, -30, -150, -22, -180, -14, -200, 0, -206, 20, -214, 20, -220, 18, -226, 14), BK), L(t.C(72, 12, 90, -40, 180, -52, 230, 22, 200, -4, 150, -20, 110, 0, 96, 6, 86, 14, 72, 12), BK));
    o.push(L(t(-60, -10, 76, -24, 82, 74, -40, 86), GR), L(t(-40, -2, -8, -8, 6, 60, -26, 66) + t(36, -14, 66, -18, 54, 56, 24, 60), LT), L(t.O(14, 20, 34), AU), L(t.O(14, 20, 26), OR), L(t.O(14, 20, 13), YE), L(t.C(-46, 92, 10, 104, 40, 92, 70, 50, 84, 60, 74, 110, 20, 126, -50, 112, -140, 104, -200, 82, -230, 40, -214, 32, -190, 70, -130, 88, -46, 92), AU));
    o.push(L(t.C(-34, -42, 0, -96, 70, -106, 112, -76, 108, -44, 40, -26, -34, -42), BK), L(t.C(-6, -56, 20, -84, 62, -90, 92, -72, 70, -66, 30, -60, -6, -56), AU), L(t.C(-150, -40, -120, -24, -80, -46, -36, -44, -30, -22, -60, -6, -110, -8, -140, -16, -156, -26, -150, -40), LE), L(t(84, -116, 30, -136, 26, -122, 82, -96), LT), L(t.O(132, -76, 24), LT), L(t.O(136, -74, 15), YE)); return o; };
  const trail = (d, c, o) => L(d, c, o), arrow = (x, y, a, k, c) => L(T(x, y, a, k)(0, -100, 74, -14, 30, -14, 30, 96, -30, 96, -30, -14, -74, -14), c || '#72d46a');
  const burst = (x, y, k, c) => { const p = (n, a, b, o) => { let s = 'M'; for (let i = 0; i < n * 2; i++) { const t = i / n * Math.PI + o, r = (i % 2 ? b : a) * k; s += f1(x + Math.cos(t) * r) + ' ' + f1(y + Math.sin(t) * r) + (i < n * 2 - 1 ? 'L' : 'Z'); } return s; }; return [L(p(9, 150, 84, 0.1), c || OR), L(p(8, 84, 46, 0.3), YE)]; };
  const arc = (x, y, r, w, a0, a1, c, o) => { const p = (a, q) => f1(x + Math.cos(a) * q) + ' ' + f1(y + Math.sin(a) * q), big = Math.abs(a1 - a0) > Math.PI ? 1 : 0; return L(`M${p(a0, r - w * 0.12)}A${r} ${r} 0 ${big} 1 ${p(a1, r)}L${p(a1, r - w)}A${r - w} ${r - w} 0 ${big} 0 ${p(a0, r - w * 0.2)}Z`, c, o); };
  const skull = (x, y, k) => { const t = T(x, y, 0, k); return [L(t.C(-62, -10, -70, -86, 70, -86, 62, -10, 62, 20, 48, 26, 40, 34, 38, 50, 38, 60, 36, 70, 12, 76, -12, 76, -36, 70, -38, 60, -38, 50, -40, 34, -48, 26, -62, 20, -62, -10), '#e6e0d0'), L(t.O(-25, -6, 16) + t.O(25, -6, 16) + t(0, 14, 9, 32, -9, 32), BK)]; };
  const D = (k, l, fb) => IC.def('rd:' + k, l, fb);
  const wh = T(256, 270, 0, 1);
  IC.def('cls:rider', [L(wh.O(0, 22, 182) + wh.C(-166, 124, -244, 20, -180, -90, -160, -140, -156, -116, -150, -112, -138, -120, -100, -190, -50, -220, -40, -190, -44, -160, -20, -150, 10, -170, 0, -220, 40, -250, 50, -190, 60, -150, 90, -140, 120, -130, 130, -170, 150, -190, 160, -140, 246, -40, 220, 90, 150, 152, 70, 244, -90, 236, -166, 124), OR, { ev: 1 }), L(wh.O(0, 22, 168) + wh.O(0, 22, 108), BK, { ev: 1 }), L(wh.O(0, 22, 114) + wh.O(0, 22, 94), AU, { ev: 1 }), ...[0, 60, 120].map((a) => L(T(256, 292, a, 1)(-12, -98, 12, -98, 12, 98, -12, 98), LT)), L(wh.O(0, 22, 34), AU), L(wh.O(0, 22, 18), YE)], '🏁');
  D('ride', bike(284, 268, 0, 1.0, 1, 1), '🔥'); D('leap', [...burst(256, 430, 0.62), L('M20 432L176 404L150 448ZM492 432L336 404L362 448Z', '#8a7460'), ...bike(276, 222, 52, 0.64, 1, 1)], '🌋');
  D('core', [L(wh.O(0, -14, 206) + wh.O(0, -14, 166), AU, { ev: 1 }), ...[0, 90, 180, 270].map((a) => L(T(256, 256, a, 1)(-26, -236, 26, -236, 20, -196, -20, -196), GR)), ...fire(256, 274, 0, 1.12)], '🔥');
  D('1a', [L('M40 452Q30 220 220 110Q190 190 250 210Q270 130 360 84Q350 160 404 176Q430 130 478 110Q500 300 420 452Z', OR), L('M110 452Q110 300 232 232Q226 290 272 290Q300 230 356 206Q360 262 410 258Q424 360 372 452Z', YE), L('M20 440H492V474H20Z', '#8a7460')], '🌊');
  D('1b', [L('M392 20H492V492H392Z', '#7d756c'), L('M392 20H408V492H392ZM408 130H492V142H408ZM408 262H492V274H408ZM408 390H492V402H408Z', '#4c4741'), ...bike(262, 286, -90, 0.94, 1, 1)], '🧱');
  D('2a', [...bike(330, 206, 0, 0.72, 1, 0), L('M24 130H150L196 206L150 282H24L70 206Z', OR), L('M24 330H170L226 404L170 478H24L80 404ZM230 330H300L356 404L300 478H230L286 404Z', YE)], '⏩');
  D('2b', [L('M214 236L420 74L432 88L226 252Z', LT), L('M392 112L404 40L424 62L484 50L470 110L490 130L420 144L440 94Z', GR), ...bike(196, 330, -24, 0.78, 1, 1)], '🪝');
  D('tank', [L('M150 76H362V120H150Z', AU), L('M122 116H390Q416 116 416 144V420Q416 450 388 450H124Q96 450 96 420V144Q96 116 122 116Z', GR), L('M128 148H384V418H128Z', BK), L('M128 214Q180 182 256 214T384 214V418H128Z', OR), L('M128 292Q200 262 256 292T384 292V418H128Z', YE), L('M96 236H416V254H96ZM96 340H416V358H96Z', AU)], '🛢️');
  D('swing', [arc(256, 256, 232, 96, 2.5, 6.0, OR), arc(256, 256, 214, 50, 2.9, 5.95, YE), ...bike(300, 320, 24, 0.72, 1, 0)], '💥'); D('ram', [...bike(206, 262, 0, 0.8, 1, 0), ...burst(430, 250, 0.58)], '🐏');
  D('wide', [arc(256, 330, 244, 66, 3.4, 6.02, OR), arc(256, 330, 160, 36, 3.5, 5.92, YE), L('M256 40L316 116H278V190H234V116H196Z', '#72d46a'), ...bike(262, 370, 0, 0.7, 1, 0)], '🌀');
  D('first', [...skull(396, 236, 1.18), ...bike(190, 282, 0, 0.68, 1, 0), L('M300 70L330 130L300 120L286 168L270 118L232 132L268 88Z', YE)], '🎯'); D('slide', [...bike(250, 220, 66, 0.84, 1, 0), L('M30 430H482V456H30Z', '#8a7460'), L('M40 404Q140 360 210 404ZM300 404Q380 346 480 404Z', '#b8ab9a')], '🛡️');
  D('eco', [...fire(196, 270, 0, 1.5), L('M330 180H482V330H330Z', BK), L('M342 192H470V318H342Z', '#72d46a'), L('M378 166H434V182H378Z', LT), L('M398 212H414V246H448V262H414V296H398V262H364V246H398Z', '#e8ffe6')], '♻️'); D('blast', [...burst(256, 256, 1.55), ...bike(256, 268, 0, 0.72, 1, 0)], '💣');
  D('kill', [...skull(190, 210, 1.5), ...fire(372, 336, 0, 1.15)], '💀'); D('double', [...bike(196, 166, 0, 0.66, 1, 1), ...bike(316, 356, 0, 0.66, 1, 1)], '⏩');
})();
