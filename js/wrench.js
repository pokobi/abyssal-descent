'use strict';
// 大型レンチ: big wrenches carried as weapons (data_weapons.js, mcat 'blunt'). Here: the shapes and surfaces of the five, and what is
// theirs alone in a fight - an engineer's machine struck with one is mended (engineer.js), the ram of the hydraulic one, the great spanner
// that takes a foe's armour apart. The swing itself (right, left, brought down) is in melee.js.
(function () {
  const W = G.weapons, X = G.GFX, U = G.U, V = U.V, TAU = Math.PI * 2;
  const WR = (G.Wrench = {}), KINDS = (WR.KINDS = ['wrench', 'monkey', 'chainwrench', 'hydwrench', 'spanner']);
  WR.is = (d) => !!d && KINDS.includes(d.model);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ================================================================ shapes
  // (+y up the wrench, its jaws open to -z, the side it strikes with; an outline is [forward, height])
  if (X && X.armKit) {
    const { MP } = X.armKit(); let T = null; const kit = () => T || (T = X.armKit());
    const side = (pts, w, bv, holes, x) => { const g = kit().ext(pts, w, bv, holes, 2); g.rotateY(Math.PI / 2); if (x) g.translate(x, 0, 0); return g; };
    const tint = (q, f) => { const p = q.g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const v = f(p.getX(i) + q.at[0], p.getY(i) + q.at[1], p.getZ(i) + q.at[2]); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; } q.g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q; };
    const slot = (a, y0, y1, r, n) => { const o = []; for (let i = 0; i <= (n || 6); i++) { const t = Math.PI + i / (n || 6) * Math.PI; o.push([a + Math.cos(t) * r, y0 + Math.sin(t) * r]); } for (let i = 0; i <= (n || 6); i++) { const t = i / (n || 6) * Math.PI; o.push([a + Math.cos(t) * r, y1 + Math.sin(t) * r]); } return o; };
    const circ = (cx, cy, r, n, rev) => Array.from({ length: n || 16 }, (_, i) => { const a = (rev ? -1 : 1) * i / (n || 16) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
    // teeth cut across a jaw: a row of ridges from a to b (forward), at height y, w wide, pointing up (1) or down (-1)
    const teeth = (a, b, y, w, n, s, up) => { const o = []; for (let i = 0; i < n; i++) { const f = a + (b - a) * (i + 0.5) / n; o.push(kit().rbx(w, s, s, 0.0003, 0, y, -f, [Math.PI / 4 + (up > 0 ? 0.25 : -0.25), 0, 0])); } return o; };
    // raised letters cast into a web: small bars, no word to be read
    const letters = (y0, n, s, x, seed) => { const o = [], b = kit().rbx; let q = seed || 7; const rr = () => ((q = (q * 16807) % 2147483647) / 2147483647); for (let i = 0; i < n; i++) { const y = y0 + i * s * 1.35, k = Math.floor(rr() * 4); for (const sx of [-1, 1]) { const X0 = sx * x; o.push(b(0.0016, s * 0.18, s * 1.1, 0.0003, X0, y - s * 0.38, 0)); if (k !== 1) o.push(b(0.0016, s * 0.18, s * 1.1, 0.0003, X0, y + s * 0.38, 0)); if (k !== 2) o.push(b(0.0016, s * 0.9, s * 0.18, 0.0003, X0, y, s * 0.48)); if (k !== 3) o.push(b(0.0016, s * 0.9, s * 0.18, 0.0003, X0, y, -s * 0.48)); if (k === 0) o.push(b(0.0016, s * 0.16, s, 0.0003, X0, y, 0)); } } return o; };
    // a milled nut: a drum with a cross-cut rim
    const nut = (r, h, n) => { const g = X.Geo.lathe([[0.0005, -h / 2], [r * 0.86, -h / 2], [r, -h / 2 + 0.002], [r, h / 2 - 0.002], [r * 0.86, h / 2], [0.0005, h / 2]], n * 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rr = Math.hypot(x, z); if (rr < r * 0.95) continue; const k = i % (n * 2 + 1) % 2 ? 0.93 : 1; p.setX(i, x * k); p.setZ(i, z * k); } const h2 = g.toNonIndexed(); h2.computeVertexNormals(); return h2; };
    const at = (g, x, y, z, r) => X.Geo.xf(g, [x, y, z], r);

    // パイプレンチ: a pipe wrench of cast iron, painted once: an I-section handle with an eye at its end, the heel jaw, the hook jaw that
    // runs up through its housing on a thread, and the milled nut that moves it
    MP.wrench = () => { const { mpart, hl, wrapPts, rbx, ball, prism } = kit();
      const body = [[-0.0125, -0.128], [0, -0.136], [0.0125, -0.128], [0.0155, -0.11], [0.0135, -0.06], [0.0135, 0.09], [0.018, 0.2], [0.023, 0.29], [0.028, 0.325], [0.05, 0.345], [0.058, 0.356], [0.058, 0.382], [0.0, 0.382], [0.0, 0.396], [-0.034, 0.396], [-0.036, 0.3], [-0.024, 0.27], [-0.018, 0.2], [-0.0135, 0.09], [-0.0135, -0.06], [-0.0155, -0.11]];
      const panel = [[-0.0085, 0.1], [0.0085, 0.1], [0.0125, 0.2], [0.0155, 0.27], [-0.0155, 0.255], [-0.0125, 0.2]].reverse(), eye = circ(0, -0.117, 0.0066, 14, true), win = [[-0.031, 0.31], [-0.004, 0.31], [-0.004, 0.346], [-0.031, 0.346]].reverse();
      const thr = []; for (let i = 0; i < 17; i++) thr.push(rbx(0.0185, 0.0034, 0.004, 0.0006, 0, 0.236 + i * 0.0098, 0.0265, [0.22, 0, 0]));
      return { tipY: 0.55, parts: [
        mpart('paint', [side(body, 0.027, 0.0035, [panel, eye, win])]),
        mpart('paintDk', [side([[-0.016, 0.092], [0.016, 0.092], [0.019, 0.28], [-0.019, 0.27]], 0.0095, 0.001)]),
        mpart('worn', letters(0.125, 8, 0.0105, 0.0052, 11)),
        mpart('wrap', hl(wrapPts(-0.072, 0.068, 0.0186, 10), 0.98, 1.0)),
        mpart('iron', [rbx(0.0315, 0.012, 0.034, 0.003, 0, 0.394, 0.017), rbx(0.004, 0.09, 0.012, 0.001, 0.0145, 0.34, 0.03), rbx(0.004, 0.09, 0.012, 0.001, -0.0145, 0.34, 0.03)]),
        mpart('dark', [-1, 1].flatMap((s) => [ball(0.0042, [s * 0.0155, 0.374, 0.03], [0.6, 1, 1]), ball(0.0042, [s * 0.0155, 0.306, 0.03], [0.6, 1, 1])]).concat([prism(0.0034, 0.032, [0, 0.334, -0.03], [0, 0, Math.PI / 2], 8)])),
        mpart('steel', at(nut(0.0195, 0.0285, 22), 0, 0.328, 0.0175)),
        tint(mpart('jaw', [side([[-0.0265, 0.226], [-0.0085, 0.226], [-0.0085, 0.434], [0.05, 0.438], [0.06, 0.446], [0.0635, 0.462], [0.058, 0.488], [0.042, 0.515], [0.016, 0.538], [-0.01, 0.545], [-0.0265, 0.53]], 0.0215, 0.003), side([[0.004, 0.378], [0.057, 0.378], [0.057, 0.3935], [0.004, 0.3935]], 0.0225, 0.0015)].concat(teeth(0.006, 0.056, 0.3945, 0.0215, 10, 0.0042, 1), teeth(-0.002, 0.052, 0.4355, 0.0205, 10, 0.0042, -1), thr)),
          (x, y, z) => 0.5 + 0.55 * ramp(0.02, 0.058, -z) + 0.45 * ramp(0.5, 0.545, y) + 0.3 * ramp(0.0085, 0.0108, Math.abs(x))),
      ] }; };

    // モンキーレンチ: a heavy adjustable wrench, drop-forged: the fixed jaw leaning, the sliding one under it, the worm in its window
    MP.monkey = () => { const { mpart, hl, wrapPts, rbx, prism } = kit(), A = 0.36, HY = 0.425, rot = (L2) => L2.map(([u, v]) => [u * Math.cos(A) + v * Math.sin(A) - 0.004, HY - u * Math.sin(A) + v * Math.cos(A)]);
      const h = [[-0.024, 0.3], [0.022, 0.3]], head = h.concat(rot([[0.05, -0.052], [0.062, -0.03], [0.062, -0.006], [-0.014, -0.006], [-0.014, 0.076], [-0.022, 0.088], [-0.04, 0.09], [-0.056, 0.07], [-0.064, 0.03], [-0.06, -0.02]]));
      const win = rot([[0.004, -0.036], [0.046, -0.036], [0.046, -0.016], [0.004, -0.016]]).reverse();
      const handle = [[-0.0135, -0.125], [0, -0.134], [0.0135, -0.125], [0.0165, -0.108], [0.0135, -0.06], [0.014, 0.09], [0.019, 0.22], [0.024, 0.32], [-0.026, 0.32], [-0.019, 0.22], [-0.014, 0.09], [-0.0135, -0.06], [-0.0165, -0.108]];
      const [wx, wy] = rot([[0.025, -0.026]])[0], ax = [Math.PI / 2 + A, 0, 0], worm = []; for (let i = 0; i < 7; i++) { const [a, b] = rot([[0.009 + i * 0.0053, -0.026]])[0]; const g = new THREE.TorusGeometry(0.0118, 0.0021, 6, 20); worm.push(at(g, 0, b, -a, [A, 0.12, 0])); }
      return { tipY: 0.53, parts: [
        tint(mpart('jaw', [side(handle, 0.024, 0.0035, [[[-0.0085, 0.1], [0.0085, 0.1], [0.0125, 0.22], [0.0145, 0.29], [-0.0155, 0.29], [-0.0125, 0.22]].reverse(), circ(0, -0.115, 0.007, 14, true)]), side(head, 0.031, 0.004, [win]), side(rot([[0.012, -0.003], [0.06, -0.003], [0.062, 0.02], [0.058, 0.058], [0.046, 0.072], [0.03, 0.074], [0.0225, 0.066], [0.0215, 0.012], [0.012, 0.01]]), 0.0255, 0.003)]),
          (x, y, z) => 0.62 + 0.5 * ramp(0.44, 0.51, y) + 0.32 * ramp(0.0125, 0.0155, Math.abs(x)) * (y > 0.33 ? 1 : 0.6)),
        mpart('blued', side([[-0.017, 0.092], [0.017, 0.092], [0.02, 0.3], [-0.021, 0.3]], 0.009, 0.001)),
        mpart('worn', letters(0.125, 9, 0.0105, 0.005, 23)),
        mpart('dark', [prism(0.0085, 0.044, [0, wy, -wx], ax, 12)]),
        mpart('steel', worm.concat([prism(0.0046, 0.0335, [0, 0.352, 0.002], [0, 0, Math.PI / 2], 6)])),
        mpart('leather', hl(wrapPts(-0.074, 0.07, 0.0182, 11), 0.96, 1.02)),
        mpart('brass', [-0.078, 0.074].map((y) => rbx(0.034, 0.0065, 0.0365, 0.003, 0, y, 0))),
      ] }; };

    // チェーンレンチ: a bar with two toothed cheeks at its head and the chain that goes round the pipe
    MP.chainwrench = () => { const { mpart, hl, wrapPts, rbx, ringY, prism } = kit(), H = 0.4;
      const cheek = [[-0.026, H - 0.075], [0.02, H - 0.075]]; for (let i = 0; i <= 22; i++) { const a = -0.95 + i / 22 * 1.9, r = i % 2 ? 0.047 : 0.0535; cheek.push([0.006 + Math.cos(a) * r, H + Math.sin(a) * r * 1.45]); } cheek.push([0.012, H + 0.078], [-0.02, H + 0.074], [-0.034, H + 0.04], [-0.036, H - 0.03]);
      // (the chain: from its pin over the head, round ahead of it, and back up to the hook)
      const L = [], N = 17, cx = 0.066, cy = H - 0.004; for (let i = 0; i < N; i++) { const a = 2.35 - i / (N - 1) * 5.0; L.push([cx + Math.cos(a) * 0.044, cy + Math.sin(a) * 0.063]); }
      L.unshift([0.004, H + 0.064]); L.push([0.012, H - 0.07]);
      const links = [], pins = []; for (let i = 0; i + 1 < L.length; i++) { const [a, b] = L[i], [c, d] = L[i + 1], l = Math.hypot(c - a, d - b), an = Math.atan2(d - b, c - a), st = []; for (let j = 0; j <= 6; j++) { const t = Math.PI / 2 + j / 6 * Math.PI; st.push([Math.cos(t) * 0.0074, Math.sin(t) * 0.0074]); } for (let j = 0; j <= 6; j++) { const t = -Math.PI / 2 + j / 6 * Math.PI; st.push([l + Math.cos(t) * 0.0074, Math.sin(t) * 0.0074]); }
        const pt = st.map(([x, y]) => [a + x * Math.cos(an) - y * Math.sin(an), b + x * Math.sin(an) + y * Math.cos(an)]); for (const s of i % 2 ? [0.0082, 0.0042] : [0.0062, 0.0021]) for (const q of [-1, 1]) links.push(side(pt, 0.0019, 0.0004, null, q * s)); pins.push(prism(0.0034, 0.0225, [0, b, -a], [0, 0, Math.PI / 2], 8)); }
      return { tipY: 0.52, parts: [
        mpart('iron', [hl([[0.0005, -0.13], [0.0125, -0.128], [0.0165, -0.118], [0.0165, -0.1], [0.0135, -0.09], [0.0128, 0.1], [0.0142, 0.26], [0.0155, 0.33], [0.0005, 0.33]], 0.92, 1.12, 20), side([[-0.02, 0.26], [0.018, 0.26], [0.022, 0.33], [0.012, 0.46], [-0.018, 0.46], [-0.026, 0.33]], 0.015, 0.002)]),
        tint(mpart('jaw', [side(cheek, 0.0085, 0.0014, null, 0.0168), side(cheek, 0.0085, 0.0014, null, -0.0168)]), (x, y, z) => 0.52 + 0.85 * ramp(0.03, 0.056, Math.hypot(z + 0.006, (y - H) / 1.45))),
        mpart('blackSteel', links), mpart('steel', pins.concat([[0.0, 0.352, 0.012], [0, 0.448, 0.008], [0, H, 0.016]].map((p) => prism(0.0072, 0.049, p, [0, 0, Math.PI / 2], 6)))),
        mpart('wrap', hl(wrapPts(-0.078, 0.076, 0.0172, 12), 0.96, 1.08)),
        mpart('brass', [ringY(-0.082, 0.0152, 0.0034), ringY(0.081, 0.0152, 0.0034), ringY(0.246, 0.0148, 0.0034)]),
        mpart('worn', [rbx(0.0302, 0.03, 0.012, 0.001, 0, 0.2, 0)]),
      ] }; };

    // 油圧レンチ: the ratchet head for bridge bolts, its cylinder lying along the bar, oil lines and a gauge
    MP.hydwrench = () => { const { mpart, hl, wrapPts, rbx, ringY, prism, ball, tubeR } = kit(), H = 0.445, ring = [], hex = [];
      for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; ring.push([0.008 + Math.cos(a) * 0.056, H + Math.sin(a) * 0.056]); } for (let i = 0; i < 24; i++) { const a = -i / 24 * TAU, r = i % 2 ? 0.0295 : 0.033; hex.push([0.008 + Math.cos(a) * r, H + Math.sin(a) * r]); }
      const inn = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * TAU, r = i % 2 ? 0.034 : 0.037; return [0.008 + Math.cos(a) * r, H + Math.sin(a) * r]; }), six = Array.from({ length: 6 }, (_, i) => { const a = -i / 6 * TAU; return [0.008 + Math.cos(a) * 0.0225, H + Math.sin(a) * 0.0225]; });
      const block = [[-0.034, 0.235], [0.03, 0.235], [0.036, 0.25], [0.046, 0.4], [-0.04, 0.4], [-0.04, 0.25]], bolts = []; for (const y of [0.252, 0.31, 0.368]) for (const f of [-0.027, 0.026]) for (const s of [-1, 1]) bolts.push(prism(0.0046, 0.005, [s * 0.0225, y, -f], [0, 0, Math.PI / 2], 6));
      for (let i = 0; i < 9; i++) { const a = -0.6 + i / 8 * 4.35; for (const s of [-1, 1]) bolts.push(prism(0.0036, 0.004, [s * 0.0212, H + Math.sin(a) * 0.0475, -(0.008 + Math.cos(a) * 0.0475)], [0, 0, Math.PI / 2], 6)); }
      const cyl = hl([[0.0005, 0.085], [0.017, 0.085], [0.0195, 0.09], [0.0195, 0.112], [0.0168, 0.116], [0.0168, 0.226], [0.0195, 0.23], [0.0195, 0.25], [0.0005, 0.25]], 1, 1, 28);
      return { tipY: 0.52, parts: [
        mpart('ochre', [side(block, 0.041, 0.004), side(ring, 0.038, 0.004, [hex])]),
        tint(mpart('jaw', [side(inn, 0.0435, 0.002, [six])]), (x, y, z) => 0.7 + 0.5 * ramp(0.036, 0.022, Math.hypot(z + 0.008, y - H))),
        mpart('steel', [hl([[0.0005, -0.1], [0.0118, -0.1], [0.0118, 0.09], [0.0005, 0.09]], 1, 1, 20), at(hl([[0.0005, 0], [0.0072, 0], [0.0072, 0.09], [0.0005, 0.09]], 1, 1, 16), 0, 0.25, 0.026)].concat(bolts)),
        mpart('blackSteel', [cyl, hl([[0.0005, -0.132], [0.014, -0.13], [0.0205, -0.12], [0.0205, -0.106], [0.0155, -0.096], [0.0005, -0.096]], 1, 1, 8), rbx(0.03, 0.02, 0.03, 0.003, 0, 0.098, 0.018)]),
        mpart('rubber', [hl(wrapPts(-0.092, 0.076, 0.0178, 15), 1, 1), tubeR([[0.011, 0.1, 0.03], [0.018, 0.13, 0.043], [0.02, 0.2, 0.046], [0.016, 0.27, 0.042], [0.008, 0.3, 0.036]], () => 0.0046, 8, 30), tubeR([[-0.011, 0.1, 0.03], [-0.018, 0.135, 0.045], [-0.02, 0.21, 0.049], [-0.016, 0.3, 0.044], [-0.008, 0.335, 0.036]], () => 0.0046, 8, 30)]),
        mpart('brass', [[0.0115, 0.1, 0.029], [-0.0115, 0.1, 0.029], [0.008, 0.302, 0.037], [-0.008, 0.337, 0.037]].map((p) => prism(0.0068, 0.012, p, [0.5, 0, 0], 6)).concat([ringY(0.108, 0.0197, 0.0016), ringY(0.234, 0.0197, 0.0016), at(new THREE.TorusGeometry(0.0135, 0.0026, 8, 24), 0.0225, 0.18, -0.012, [0, Math.PI / 2, 0]), prism(0.0135, 0.007, [0.02, 0.18, -0.012], [0, 0, Math.PI / 2], 24)])),
        mpart('dial', prism(0.0118, 0.0014, [0.0242, 0.18, -0.012], [0, 0, Math.PI / 2], 24)),
        mpart('dark', [rbx(0.0006, 0.0098, 0.0014, 0.0002, 0.0252, 0.1836, -0.0145, [0.6, 0, 0]), ball(0.0016, [0.025, 0.18, -0.012])].concat([0, 1, 2, 3, 4, 5, 6].map((i) => { const a = -0.5 + i / 6 * 4.1; return rbx(0.0006, 0.0024, 0.0008, 0.0001, 0.025, 0.18 + Math.sin(a) * 0.0095, -0.012 - Math.cos(a) * 0.0095, [Math.PI / 2 - a, 0, 0]); }))),
        mpart('worn', letters(0.27, 6, 0.0125, 0.0205, 31)),
      ] }; };

    // 造船所の大スパナ: a slab of forged steel, open jaws a hand wide, a ring at the foot; the yard's letters cut into the shank
    MP.spanner = () => { const { mpart, hl, wrapPts, rbx } = kit(), H = 0.49, A = 0.26, rot = (L2) => L2.map(([u, v]) => [u * Math.cos(A) + v * Math.sin(A), H - u * Math.sin(A) + v * Math.cos(A)]);
      const jaw = []; for (let i = 0; i <= 14; i++) { const a = -2.0 - i / 14 * 2.02; jaw.push([Math.cos(a) * 0.071, Math.sin(a) * 0.071]); }
      const L1 = jaw.concat([[-0.0345, 0.098], [-0.03, 0.092], [-0.03, 0.012], [-0.0185, -0.004], [0.0185, -0.004], [0.03, 0.012], [0.03, 0.086], [0.0345, 0.092]]), R1 = []; for (let i = 0; i <= 14; i++) { const a = 0.86 - i / 14 * 1.98; R1.push([Math.cos(a) * 0.071, Math.sin(a) * 0.071]); }
      const head = rot(L1.concat(R1)), ring = circ(0, -0.142, 0.034, 28), hole = Array.from({ length: 12 }, (_, i) => { const a = -i / 12 * TAU, r = i % 2 ? 0.0172 : 0.0196; return [Math.cos(a) * r, -0.142 + Math.sin(a) * r]; });
      const shank = [[-0.013, -0.12], [0.013, -0.12], [0.013, 0.09], [0.021, 0.2], [0.028, 0.36], [0.036, 0.44], [-0.036, 0.44], [-0.028, 0.36], [-0.021, 0.2], [-0.013, 0.09]], rec = [[-0.0085, 0.13], [0.0085, 0.13], [0.0165, 0.24], [0.0205, 0.38], [-0.0205, 0.38], [-0.0165, 0.24]];
      return { tipY: 0.6, parts: [
        tint(mpart('forged', [side(head, 0.036, 0.0045), side(ring, 0.031, 0.004, [hole]), side(shank, 0.027, 0.004, [rec.slice().reverse()]), side(rec.map(([a, b]) => [a * 1.15, b]), 0.012, 0.001)]),
          (x, y, z) => { const v = (y - H) * Math.cos(A) + (-z) * Math.sin(A), u = (-z) * Math.cos(A) - (y - H) * Math.sin(A); return (y > 0.4 ? 0.62 + 0.95 * ramp(0.05, 0.03, Math.abs(Math.abs(u) - 0.0) ) * ramp(-0.006, 0.02, v) + 0.45 * ramp(0.06, 0.1, v) : y < -0.1 ? 0.75 + 0.5 * ramp(0.026, 0.034, Math.hypot(z, y + 0.142)) : 0.6) + 0.3 * ramp(0.011, 0.018, Math.abs(x)); }),
        mpart('brass', letters(0.16, 11, 0.0145, 0.0064, 5).concat([-0.092, 0.086].map((y) => rbx(0.0335, 0.0085, 0.036, 0.003, 0, y, 0)), [rbx(0.0375, 0.011, 0.011, 0.002, 0, 0.415, 0)])),
        mpart('leather', hl(wrapPts(-0.088, 0.082, 0.0192, 13), 0.94, 1.0)),
        mpart('paint', [side([[-0.0245, 0.388], [0.0245, 0.388], [0.0262, 0.402], [-0.0262, 0.402]], 0.0278, 0.0004)]),
      ] }; };
  }

  // ================================================================ surfaces
  WR.mats = function (def, mk, sx) {
    const it = (n) => (X && X.itemTex ? X.itemTex(n) : null), st = (n) => sx('steel', n) || {}, pw = it('paintWorn'), ci = it('castIron'), k = def.model;
    const painted = (c) => mk(Object.assign({ color: c, roughness: 1 }, pw ? { map: pw.map, normalMap: pw.normalMap, roughnessMap: pw.orm, metalnessMap: pw.orm, metalness: 1 } : { metalness: 0.2, roughness: 0.6 }));
    const o = {
      paint: painted(k === 'spanner' ? 0x8c2a1e : 0x8a2418), paintDk: painted(0x5e1a12), ochre: painted(0xa87a26),
      worn: mk(Object.assign({ color: 0x9a9c9c, metalness: 0.92, roughness: 0.42 }, st(0.4))), brass: mk(Object.assign({ color: 0x94743c, metalness: 0.92, roughness: 0.46 }, st(0.4))),
      rubber: mk({ color: 0x17181a, metalness: 0, roughness: 0.72 }), dial: mk({ color: 0xb4ae9a, metalness: 0, roughness: 0.35 }),
      jaw: mk(Object.assign({ color: k === 'monkey' ? 0xa2a6a8 : k === 'hydwrench' ? 0x9a9ea2 : 0x82868a, metalness: 0.94, roughness: k === 'monkey' ? 0.38 : 0.46, vertexColors: true }, st(0.5))),
      forged: mk(Object.assign({ color: 0x7e8286, metalness: 0.95, roughness: 0.44, vertexColors: true }, ci ? { normalMap: ci.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) } : {}, { map: (st(1) || {}).map || null })),
    };
    return o;
  };

  // ================================================================ in a fight
  // an engineer's machine in the way of the swing is mended by it (anyone's machine, whoever swings)
  WR.mend = (o, f, range, heavy) => !!(G.Engineer && G.Engineer.wrench && G.Engineer.wrench(o, f, range, heavy));
  // the great spanner: each blow takes a little of the foe's armour off
  WR.strip = (e) => { if (e.alive && G.combat.defStack) G.combat.defStack(e, 'm_spanner', 0.06, 0.3, 6); };
  // the hydraulic one: where its heavy blow lands the ram goes off, half as hard as the blow, 3 m round
  WR.PRESS = 3;
  WR.press = function (o, f, dmg, targets, own) {
    let first = null, bd = 1e9; for (const [e] of targets) { const d = e.pos.distanceTo(G.player.pos); if (d < bd) { bd = d; first = e; } }
    if (!first) return;
    const C = G.combat, c = first.centerPos(), y = G.world.floorBelow(c.x, c.y + 0.2, c.z), g = c.clone(); if (y > c.y - 4) g.y = y;
    for (const e of G.enemies.inRadius(c, WR.PRESS + 1)) { if (!e.alive || e.ally || e.centerPos().distanceTo(c) - e.radius > WR.PRESS || (e !== first && !C.openTo(c, e))) continue; const q = e.centerPos(); C.damageEnemy(e, dmg * 0.5, Object.assign({ src: 'melee', proc: true, pos: q, dir: q.clone().sub(o).setY(0).normalize(), knock: 6 }, own)); }
    G.fx.ring(g.clone().setY(g.y + 0.08), WR.PRESS, 0xc8b48c, 0.32); G.fx.dust(g, V(0, 1, 0), 0x8a8478, 12); G.fx.sparks(c, null, 14, 0xffc878, 6);
    G.fx.steam && G.fx.steam(c, 5, 0.7);
    WR.sfxPress(c); G.player.addShake(0.35);
  };
  // the ring of a long iron tool: short, low and a little sour; and the ram: a slam, then the oil let off
  WR.ring = (heavy) => { if (!G.sfx.make) return; const s = heavy ? 0.86 : 1; G.sfx.make(null, 0.5, heavy ? 0.34 : 0.22, (k) => { for (const [f, g, d] of [[612, 0.5, 0.26], [1437, 0.34, 0.34], [2580, 0.2, 0.22], [3910, 0.1, 0.12]]) k.tn({ f0: k.vr(f * s, 0.03), f1: f * s * 0.995, d, g: g * 0.5, a: 0.001 }); k.nz({ buf: 'white', f: [['highpass', 2600]], g: 0.35, d: 0.012 }); }, 0.2); };
  WR.sfxPress = (p) => { if (!G.sfx.make) return; G.sfx.make(p, 0.8, 0.8, (k) => { k.tn({ type: 'triangle', f0: 130, f1: 42, fd: 0.09, g: 0.9, a: 0.001, d: 0.24 }); k.nz({ buf: 'white', f: [['bandpass', 1900, 1.2]], g: 0.5, d: 0.03 }); k.nz({ t: k.t + 0.07, buf: 'white', f: [['bandpass', 5200, 1.6, 2400, 0.4]], g: 0.2, a: 0.02, d: 0.42 }); }, 0.3); };
  // called by melee.js once its swing has been worked out
  WR.after = function (s, o, f, dmg, heavy, targets, own) {
    if (s.trait === 'dismantle') for (const [e] of targets) WR.strip(e);
    if (heavy && s.trait === 'press') WR.press(o, f, dmg, targets, own);
    if (targets.size) WR.ring(heavy);
  };
})();
