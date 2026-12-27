'use strict';
// Optics: what each sight looks like on the gun and through it (built from weapons.js buildGun).
// - Dot sights (no magnification): a window brought close to the eye while aiming (it covers M.dotQ of the screen's height, more the better the
//   sight), the reticle drawn on the glass. All that stands round the window is one thin lip: nothing over it, nothing beside it.
// - Scopes 2x to 4x: a lens that shows the world magnified (picture in picture, weapons.js) in a thin turned rim, each with its own reticle and its own
//   body; the world around the lens stays in view.
// - The 8x (sniper rifles only): the one sight that blacks the screen out around a full eyepiece, with a rangefinder (the SVG here, ui.js scope).
// The bodies are machined things: outlines swept into housings with chamfered lips, turned tubes with crisp steps, clamps with their nuts and screws,
// in anodised, cerakoted and rubber finishes. One geometry for each finish of each sight, shared by every gun that carries it.
(function () {
  const O = (G.Optics = {});
  // the share of the screen's height each dot sight's window takes while aiming
  const DOT_Q = { reddot: 0.27, reflex: 0.26, holo: 0.29, hunter: 0.31, seer: 0.33, god: 0.35 };
  const tq = (q) => Math.tan((q * 50) / 2 * Math.PI / 180); // (the view model's camera is 50° tall while aiming, weapons.js render)
  O.DOT_Q = DOT_Q; O.DOT_T = tq(0.26); // (DOT_T: for a sight that names none, weapons.js)
  O.PIPK = { x2: 0, x25: 1, x3: 2, x4: 3 }; // the reticle each scope's lens draws (weapons.js PIP_FRAG)
  // how much of the screen's height each scope's lens takes while aiming: more the stronger the scope, the world still seen around it
  // (the 8x alone blacks the screen out, at 0.88: css #scope-overlay)
  O.LENS_Q = { x2: 0.64, x25: 0.68, x3: 0.72, x4: 0.78 };
  const DOTK = { reddot: 0, reflex: 1, holo: 2, hunter: 3, seer: 4, god: 5 };
  O.isDot = (v) => DOTK[v] !== undefined;
  const TAU = Math.PI * 2, HX = Math.PI / 2;

  // ---- finishes: the guns' own surfaces (weapons.js mats: grain, scratches, wear) in the colours sights are made in
  let mats = null;
  const MATS = () => {
    if (mats) return mats;
    const W = G.weapons.mats, of = (m, c, o, k) => { const q = m.clone(); q.color.setHex(c); if (k) q.color.multiplyScalar(k); q.emissive.setHex(0); return Object.assign(q, o || {}); }; // (k: the guns' steel is a dark picture: a bright finish is laid on it more than once over)
    const ms = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2.2; return m; };
    const mb = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    mats = {
      alu: of(W.gun, 0x3d4046, { metalness: 0.45 }), alu2: of(W.gun, 0x5a5e66, { metalness: 0.6 }), inn: of(W.poly, 0x1b1c1f), rub: of(W.poly, 0x1f2022),
      edge: of(W.gun, 0x9aa0a8, { metalness: 0.7 }, 1.5), steel: of(W.steel, 0x8b9098), sand: of(W.gun, 0xb39a6c, { metalness: 0.12 }, 1.7), bronze: of(W.gun, 0x9a7650, { metalness: 0.4 }, 1.6),
      bronzeE: of(W.gun, 0xd0a878, { metalness: 0.6 }, 2.2), titan: of(W.gun, 0xc4b496, { metalness: 0.7 }, 2.3), titanE: of(W.gun, 0xfff0d0, { metalness: 0.7 }, 3), slate: of(W.gun, 0x46525c, { metalness: 0.5 }, 1.5), slateE: of(W.gun, 0xa8bcc6, { metalness: 0.7 }, 2),
      wood: W.wood, brass: W.brass,
      glass: ms({ color: 0x0c1828, metalness: 0.5, roughness: 0.05, emissive: 0x050f1c }), coat: ms({ color: 0x1c1430, metalness: 0.6, roughness: 0.05, emissive: 0x140a24 }), germ: ms({ color: 0x8a3f1c, metalness: 0.9, roughness: 0.08, emissive: 0x1e0800 }),
      white: ms({ color: 0xb8bab4, metalness: 0, roughness: 0.6 }), fibre: mb(0xd8781c), red: mb(0xd02818), cyan: mb(0x3fb4c8), warm: mb(0xe0b060), green: mb(0x3fae60),
    };
    return mats;
  };

  // ---- shapes
  // a closed outline from a polygon (counter-clockwise, [x, y, r]): each corner rounded by its r. [x, y, nx, ny] all round
  const outline = (poly, n) => {
    const out = []; n = n || 5;
    poly.forEach((p, i) => {
      const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length];
      let dx = p[0] - a[0], dy = p[1] - a[1], l = Math.hypot(dx, dy); dx /= l; dy /= l;
      let ex = b[0] - p[0], ey = b[1] - p[1]; l = Math.hypot(ex, ey); ex /= l; ey /= l;
      const a0 = Math.atan2(-dx, dy), tn = Math.atan2(dx * ey - dy * ex, dx * ex + dy * ey), r = p[2] || 0, t = r * Math.tan(tn / 2);
      const cx = p[0] - dx * t - dy * r, cy = p[1] - dy * t + dx * r;
      for (let k = 0; k <= n; k++) { const q = a0 + tn * k / n, c = Math.cos(q), s = Math.sin(q); out.push([cx + c * r, cy + s * r, c, s]); }
    });
    return out;
  };
  const rrect = (hw, hh, r, n) => outline([[hw, -hh, r], [hw, hh, r], [-hw, hh, r], [-hw, -hh, r]], n);
  const superell = (hw, hh, e, n) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * hw, y = Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * hh; let nx = Math.sign(c) * Math.pow(Math.abs(x / hw), e - 1) / hw, ny = Math.sign(s) * Math.pow(Math.abs(y / hh), e - 1) / hh; const l = Math.hypot(nx, ny) || 1; out.push([x, y, nx / l, ny / l]); } return out; };
  const round = (r, n) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); out.push([c * r, s * r, c, s]); } return out; };
  // an outline carried through a profile of [out from the outline, forward from the back]: every step of the profile crisp, the way round smooth.
  // k: how much it widens for each metre forward (the lines of sight through a window)
  const sweep = (ol, prof, k) => {
    const pos = [], nor = [], idx = [], N = ol.length; let o = 0; k = k || 0;
    for (let j = 0; j + 1 < prof.length; j++) {
      const A = prof[j], B = prof[j + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]); if (d < 1e-7) continue;
      const no = (B[1] - A[1]) / d, nz = (B[0] - A[0]) / d;
      for (let i = 0; i <= N; i++) { const p = ol[i % N]; for (const q of [A, B]) { const f = 1 + q[1] * k; pos.push((p[0] + p[2] * q[0]) * f, (p[1] + p[3] * q[0]) * f, -q[1]); nor.push(p[2] * no, p[3] * no, nz); } }
      for (let i = 0; i < N; i++) { const a = o + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
      o += (N + 1) * 2;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
  };
  const turned = (prof, seg) => sweep(round(0, seg || 40), prof); // a turned part about the line of the bore: [radius, forward]
  const at = (g, x, y, z) => { g.translate(x || 0, y || 0, z || 0); return g; };
  const bx = (w, h, d, x, y, z, r, rz) => { const g = G.GFX.makeRbox(w, h, d, r === undefined ? Math.min(w, h, d) * 0.22 : r, 1); if (rz) g.rotateZ(rz); return at(g, x, y, z); };
  const slab = (w, h, d, x, y, z, rz) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); return at(g, x, y, z); };
  // a turned part lying across the gun, its foot at x and its head out to side s; one standing up; one facing the eye
  const across = (prof, s, x, y, z, seg) => at(turned(prof, seg || 24).rotateY(s > 0 ? -HX : HX), x, y, z);
  const upright = (prof, x, y, z, seg) => at(turned(prof, seg || 24).rotateX(HX), x, y, z);
  const screwX = (s, x, y, z, r) => across([[r, 0], [r, r * 0.4], [r * 0.8, r * 0.6], [r * 0.45, r * 0.6], [r * 0.42, r * 0.2], [0, r * 0.2]], s, x, y, z, 10);
  const screwZ = (x, y, z, r) => at(turned([[0, r * 0.35], [r * 0.45, r * 0.35], [r * 0.5, 0], [r * 0.82, 0], [r, r * 0.25], [r, r * 0.9]], 12), x, y, z);
  // ribs round a turned part: n of them, r out, len long, centred at z
  const knurl = (n, r, h, len, x, y, z, ax) => { const l = [], w = TAU * r / n * 0.52; for (let i = 0; i < n; i++) { const a = i / n * TAU, g = new THREE.BoxGeometry(h * 2, w, len); g.rotateZ(a); g.translate(Math.cos(a) * r, Math.sin(a) * r, 0); if (ax === 'x') g.rotateY(HX); else if (ax === 'y') g.rotateX(HX); l.push(at(g, x, y, z)); } return l; };

  // what a sight is made of, kept once made: { parts: [{ g, m }], and whatever it says of its window or its lens }, its foot at y = 0, its middle at z = 0
  const made = {};
  const make = (v) => {
    if (made[v]) return made[v];
    const L = {}, put = (m, g) => { (L[m] = L[m] || []).push(...(Array.isArray(g) ? g : [g])); }, info = (BUILD[v] || BUILD.reddot)(put, v), K = MATS();
    const parts = Object.keys(L).map((m) => { const g = G.GFX.Geo.merge(L[m]); if (G.GFX._kit) G.GFX._kit.boxUV(g, 9); const w = G.GFX.Geo.weld(g); w.userData.shared = true; return { g: w, m: K[m] || K.alu }; });
    if (info.ol) { info.glassG = glassGeo(info); info.glassG.userData.shared = true; }
    return (made[v] = Object.assign(info, { parts }));
  };

  // ---- dot sights
  // the hood round a window: its lip chamfered on both sides, its walls lying along the lines of sight (so they are seen edge on while aiming), dark inside
  const hood = (put, S, m, mEdge) => {
    const { ol, t, D, cy, zr, k } = S, c = Math.min(0.0007, t * 0.36), b = (g) => at(g, 0, cy, zr);
    put(mEdge, b(sweep(ol, [[0, c * 0.9], [c, 0]], k)));
    // (grooves turned round it, dark at the bottom: S.grv, each [from, to] in shares of its depth)
    const wall = [[t, c * 1.2]], gd = Math.min(0.0007, t * 0.42), out = [];
    for (const [a, e] of S.grv || [[0.3, 0.36], [0.8, 0.86]]) { wall.push([t, D * a], [t - gd, D * a + gd]); out.push(wall.splice(0)); put('inn', b(sweep(ol, [[t - gd, D * a + gd], [t - gd, D * e - gd]], k))); wall.push([t - gd, D * e - gd], [t, D * e]); }
    wall.push([t, D - c], [t - c, D], [c, D], [0, D - c]); out[0] = [[c, 0], [t - c, 0]].concat(out[0] || []); out.push(wall);
    for (const w of out) put(m, b(sweep(ol, w, k)));
    put('inn', b(sweep(ol, [[0, D - c], [0, c * 0.9]], k)));
  };
  // a block under the window: a cross-section (seen from behind) pushed forward, its top falling away along the line of sight so that none of it shows in the window
  const block = (S, pts, z0, z1, bev) => {
    const g = G.GFX._kit.ext(pts, z0 - z1, bev === undefined ? 0.0011 : bev, null, 2), p = g.attributes.position, top = S.cy - S.hh - S.t; g.translate(0, 0, (z0 + z1) / 2);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), dz = Math.max(0, S.zr - p.getZ(i)); p.setY(i, y - (S.hh + S.t) * S.k * dz * Math.max(0, Math.min(1, y / top))); }
    return g;
  };
  // the clamp on the rail: a foot, the jaw on the right with its two nuts, screws on the left
  const clamp = (put, m, w, L, h) => {
    put(m, at(G.GFX._kit.ext([[-w, 0], [w, 0], [w + 0.0012, h * 0.35], [w - 0.001, h], [-w + 0.001, h], [-w - 0.0012, h * 0.35]], L, 0.0009, null, 1), 0, 0, 0));
    put('alu2', bx(0.0034, h * 0.92, L * 0.82, w + 0.0014, h * 0.44, 0, 0.0009));
    for (const s of [-1, 1]) { put('steel', across([[0.0036, 0], [0.0036, 0.003], [0.003, 0.0036], [0.0016, 0.0036], [0.0015, 0.0022], [0, 0.0022]], 1, w + 0.003, h * 0.46, s * L * 0.26, 6)); put('steel', screwX(-1, -w - 0.0008, h * 0.46, s * L * 0.26, 0.0022)); }
  };
  // buttons on the face turned to the eye: a rubber pad with the two signs moulded in it
  const pads = (put, y, z, dx, w) => { for (const s of [-1, 1]) { put('rub', bx(w, w * 0.72, 0.0016, s * dx, y, z, 0.0007)); put('white', slab(w * 0.36, w * 0.075, 0.0002, s * dx, y, z + 0.0009)); if (s > 0) put('white', slab(w * 0.075, w * 0.36, 0.0002, s * dx, y, z + 0.0009)); } };
  const sightOf = (v, ol, hw, hh, base, o) => Object.assign({ v, dot: true, ol, hw, hh, q: DOT_Q[v], T: tq(DOT_Q[v]), k: tq(DOT_Q[v]) / hh, t: 0.0017, D: 0.024, cy: base + hh, zr: 0.015 }, o || {});

  const BUILD = {
    // common: a closed box round a square window, the battery on the right, two pads on the left
    reddot(put) {
      const S = sightOf('reddot', rrect(0.0205, 0.0185, 0.0042), 0.0205, 0.0185, 0.0152), by = S.cy - S.hh - S.t;
      hood(put, S, 'alu', 'edge'); clamp(put, 'alu', 0.0142, 0.036, 0.0075);
      put('alu', block(S, [[-0.0135, 0.0068], [0.0135, 0.0068], [0.0175, by - 0.0015], [0.0175, by + 0.0006], [-0.0175, by + 0.0006], [-0.0175, by - 0.0015]], 0.0146, -0.0085));
      const sx = (S.hw + S.t) * (1 + 0.012 * S.k);
      put('alu', across([[0.0062, 0], [0.0062, 0.004], [0.0057, 0.0046], [0, 0.0046]], 1, sx - 0.0006, S.cy - 0.0085, S.zr - 0.0125)); put('alu2', across([[0.0052, 0.0044], [0.0052, 0.0072], [0.0046, 0.0078], [0, 0.0078]], 1, sx - 0.0006, S.cy - 0.0085, S.zr - 0.0125)); put('rub', slab(0.0007, 0.0062, 0.0011, sx + 0.0073, S.cy - 0.0085, S.zr - 0.0125));
      for (const dz of [0.0075, 0.0165]) put('rub', bx(0.0022, 0.0058, 0.0062, -(S.hw + S.t) * (1 + dz * S.k) - 0.0004, S.cy - 0.0045, S.zr - dz, 0.0008));
      for (const s of [-1, 1]) put('steel', screwZ(s * 0.0118, (0.0068 + by) / 2 + 0.0002, 0.0147, 0.0014));
      return S;
    },
    // common: an open frame, wide and low, on a flat plate; the light that throws the dot sits in the plate behind the glass
    reflex(put) {
      const S = sightOf('reflex', rrect(0.0268, 0.0158, 0.0055), 0.0268, 0.0158, 0.0118, { D: 0.0085, zr: -0.004, grv: [[0.36, 0.62]] }), by = S.cy - S.hh - S.t;
      hood(put, S, 'alu', 'edge'); clamp(put, 'alu', 0.0142, 0.04, 0.0062);
      put('alu', block(S, [[-0.0165, 0.0056], [0.0165, 0.0056], [0.0218, by - 0.001], [0.0218, by + 0.0004], [-0.0218, by + 0.0004], [-0.0218, by - 0.001]], 0.0175, -0.013));
      put('inn', bx(0.012, 0.0012, 0.009, 0, by - 0.0002, 0.006, 0.0004)); put('fibre', slab(0.0016, 0.0003, 0.0016, 0, by + 0.0005, 0.005));
      for (const s of [-1, 1]) { put('steel', upright([[0.0021, -0.001], [0.0021, 0.0004], [0.0018, 0.0006], [0.0011, 0.0006], [0.001, 0], [0, 0]], s * 0.0158, by + 0.0003, 0.0085, 12)); put('rub', bx(0.0016, 0.0036, 0.008, s * 0.0205, (0.0056 + by) / 2, 0.007, 0.0006)); }
      return S;
    },
    // uncommon: a round tube, a turret under its cap on the right, the clamp's lever on the left
    holo(put) {
      const S = sightOf('holo', round(0.0215, 64), 0.0215, 0.0215, 0.0152, { D: 0.034, zr: 0.019, grv: [[0.16, 0.21], [0.78, 0.83], [0.88, 0.93]] }), by = S.cy - S.hh - S.t;
      hood(put, S, 'alu', 'edge'); clamp(put, 'alu', 0.0142, 0.04, 0.0075);
      put('alu', block(S, [[-0.013, 0.0068], [0.013, 0.0068], [0.0112, by - 0.0005], [0.0128, by + 0.0022], [-0.0128, by + 0.0022], [-0.0112, by - 0.0005]], 0.0165, -0.014));
      const sx = (S.hw + S.t) * (1 + 0.016 * S.k) - 0.0012, zt = S.zr - 0.0165;
      put('alu', across([[0.0068, 0], [0.0068, 0.0032], [0.006, 0.004], [0, 0.004]], 1, sx, S.cy - 0.004, zt)); put('alu2', across([[0.0056, 0.0038], [0.0056, 0.0078], [0.0049, 0.0086], [0, 0.0086]], 1, sx, S.cy - 0.004, zt)); put('rub', knurl(18, 0.0057, 0.0005, 0.0034, sx + 0.0059, S.cy - 0.004, zt, 'x'));
      put('rub', bx(0.0026, 0.0062, 0.013, -(S.hw + S.t) * (1 + 0.016 * S.k) - 0.0003, S.cy - 0.0025, zt, 0.0009));
      put('alu2', bx(0.0032, 0.0056, 0.022, -0.0172, 0.0036, 0.004, 0.0012)); put('steel', screwZ(0, (0.0068 + by) / 2, 0.0166, 0.0015));
      return S;
    },
    // 猟師の照準器 (epic): a wide window in burnt bronze, walnut let into the sides of its body
    hunter(put) {
      const S = sightOf('hunter', rrect(0.0315, 0.0215, 0.0105, 8), 0.0315, 0.0215, 0.0178, { D: 0.03, zr: 0.018 }), by = S.cy - S.hh - S.t;
      hood(put, S, 'bronze', 'bronzeE'); clamp(put, 'alu', 0.0142, 0.046, 0.0072);
      put('bronze', block(S, [[-0.0178, 0.0066], [0.0178, 0.0066], [0.0208, 0.0098], [0.0212, by + 0.0008], [-0.0212, by + 0.0008], [-0.0208, 0.0098]], 0.0176, -0.0165, 0.0014));
      put('alu', block(S, [[-0.0125, 0.0082], [0.0125, 0.0082], [0.0138, by - 0.0012], [-0.0138, by - 0.0012]], 0.0183, 0.01, 0.0007)); pads(put, (0.0082 + by - 0.0012) / 2, 0.0186, 0.0072, 0.0062); put('fibre', slab(0.0012, 0.0012, 0.0004, 0, (0.0082 + by - 0.0012) / 2, 0.0184));
      for (const s of [-1, 1]) { const wp = [[0.0196, 0.0086], [0.0222, 0.0086], [0.0226, 0.0092], [0.0226, by - 0.0016], [0.0222, by - 0.001], [0.0196, by - 0.001]].map((p) => [p[0] * s, p[1]]); if (s < 0) wp.reverse(); put('wood', block(S, wp, 0.0145, -0.0135, 0.0005)); for (const e of [-1, 1]) put('brass', screwX(s, s * 0.0225, 0.0104, 0.0005 + e * 0.0108, 0.0012)); }
      return S;
    },
    // 千里眼 (legendary): a day sight with a heat camera beside it: the window with its corners cut, the camera's germanium eye low on the right, its battery on the left
    seer(put) {
      const hw = 0.034, hh = 0.023, c = 0.0075, r = 0.0016, S = sightOf('seer', outline([[hw, -hh + c, r], [hw, hh - c, r], [hw - c, hh, r], [-hw + c, hh, r], [-hw, hh - c, r], [-hw, -hh + c, r], [-hw + c, -hh, r], [hw - c, -hh, r]], 3), hw, hh, 0.0178, { D: 0.03, zr: 0.018, grv: [[0.24, 0.29], [0.4, 0.44], [0.8, 0.85]] }), by = S.cy - S.hh - S.t;
      hood(put, S, 'slate', 'slateE'); clamp(put, 'alu', 0.0142, 0.05, 0.0072);
      put('alu', block(S, [[-0.0205, 0.0064], [0.0205, 0.0064], [0.0258, 0.0088], [0.0252, by + 0.0006], [-0.0252, by + 0.0006], [-0.0258, 0.0088]], 0.0174, -0.02, 0.0013));
      put('slate', block(S, [[-0.0142, 0.0078], [0.0142, 0.0078], [0.0158, 0.0092], [0.0158, by - 0.0012], [-0.0158, by - 0.0012], [-0.0158, 0.0092]], 0.0182, 0.008, 0.0007)); pads(put, (0.0078 + by - 0.0012) / 2, 0.0185, 0.0088, 0.0062);
      put('inn', bx(0.0066, 0.0028, 0.0008, 0, (0.0078 + by - 0.0012) / 2, 0.0183, 0.0003)); put('cyan', slab(0.0038, 0.0005, 0.0002, 0, (0.0078 + by - 0.0012) / 2, 0.0188));
      const cz = [0.0272, 0.0056]; put('alu', at(turned([[0, 0], [0.0056, 0], [0.0062, 0.0008], [0.0062, 0.0185], [0.0068, 0.02], [0.0068, 0.0295], [0.0062, 0.0302], [0.0053, 0.0302], [0.0051, 0.0282]], 28), cz[0], cz[1], 0.0145)); put('germ', at(turned([[0.0053, 0.028], [0.004, 0.0288], [0.0022, 0.0294], [0, 0.0296]], 24), cz[0], cz[1], 0.0145)); put('slate', knurl(20, 0.0068, 0.0004, 0.0055, cz[0], cz[1], -0.0103)); put('steel', screwZ(cz[0], cz[1], 0.0146, 0.002));
      put('alu', at(turned([[0, 0], [0.0056, 0], [0.0062, 0.0008], [0.0062, 0.026], [0.0056, 0.027], [0, 0.027]], 24), -cz[0], cz[1], 0.0145)); put('slate', at(turned([[0, -0.0024], [0.0048, -0.0024], [0.0054, -0.0018], [0.0054, 0.0004]], 20), -cz[0], cz[1], 0.0145)); put('rub', knurl(16, 0.0054, 0.0004, 0.0018, -cz[0], cz[1], 0.0156));
      return S;
    },
    // 神の眼 (mythic): the thinnest frame of all, champagne titanium cut to its bones, on a black foot
    god(put) {
      const S = sightOf('god', superell(0.036, 0.025, 3.5, 96), 0.036, 0.025, 0.0182, { D: 0.028, zr: 0.017, t: 0.0015, grv: [[0.22, 0.27], [0.34, 0.66], [0.73, 0.78]] }), by = S.cy - S.hh - S.t;
      hood(put, S, 'titan', 'titanE'); clamp(put, 'alu', 0.0142, 0.05, 0.0072);
      put('alu', block(S, [[-0.0165, 0.0064], [0.0165, 0.0064], [0.0178, 0.0082], [0.0132, by + 0.0004], [-0.0132, by + 0.0004], [-0.0178, 0.0082]], 0.0158, -0.02, 0.0011));
      for (const s of [-1, 1]) {
        const pts = [[0.0168, 0.0068], [0.0212, 0.0068], [0.0252, by - 0.0006], [0.0262, by + 0.0024], [0.0142, by + 0.0008], [0.0142, by - 0.0016]].map((p) => [p[0] * s, p[1]]); if (s < 0) pts.reverse();
        for (const [z0, z1] of [[0.0168, 0.009], [0.001, -0.0068]]) put('titan', block(S, pts, z0, z1, 0.0009));
        put('titan', bx(0.0024, 0.0034, 0.0225, s * 0.0197, 0.0086, 0.005, 0.0008)); put('steel', screwX(s, s * 0.0208, 0.0086, 0.0128, 0.0013)); put('steel', screwX(s, s * 0.0208, 0.0086, -0.0028, 0.0013));
      }
      put('titan', block(S, [[-0.0092, 0.0086], [0.0092, 0.0086], [0.0092, by - 0.0014], [-0.0092, by - 0.0014]], 0.0164, 0.008, 0.0006)); put('inn', bx(0.0148, (by - 0.0014 - 0.0086) * 0.62, 0.0006, 0, (0.0086 + by - 0.0014) / 2, 0.0165, 0.0002)); put('warm', slab(0.0058, 0.0004, 0.0002, 0, (0.0086 + by - 0.0014) / 2, 0.0169));
      return S;
    },
    x2: (put) => prism(put), x25: (put) => tube(put, 'x25'), x3: (put) => tube(put, 'x3'), x4: (put) => tube(put, 'x4'), x8: (put) => tube(put, 'x8'),
  };

  // ---- scopes with a lens
  // the end the eye looks into: a turned ring whose lip closes on the lens, thin round it
  const eyecup = (put, R, cy, zl, L, m) => {
    put('edge', at(turned([[R * 0.972, 0.0006], [R * 0.99, -0.0004]], 72), 0, cy, zl)); put(m || 'rub', at(turned([[R * 0.99, -0.0004], [R * 1.045, -0.0004], [R * 1.075, 0.0012], [R * 1.075, L], [R * 1.03, L + 0.001]], 72), 0, cy, zl));
  };
  // a ring on the rail that holds a tube: the split at its middle, two screws a side
  const holdRing = (put, r, cy, zz, m, w) => {
    w = w || 0.018; put(m, bx(0.03, 0.0085, w + 0.006, 0, 0.0042, zz, 0.0012)); put(m, at(G.GFX._kit.ext([[-0.0105, 0], [0.0105, 0], [r * 0.82, cy - r * 0.62 - 0.007], [-r * 0.82, cy - r * 0.62 - 0.007]], w, 0.001), 0, 0.007, zz));
    put(m, at(turned([[r, 0], [r * 1.16, 0], [r * 1.2, 0.0008], [r * 1.2, w - 0.0008], [r * 1.16, w], [r, w]], 40), 0, cy, zz + w / 2));
    for (const s of [-1, 1]) { put(m, bx(r * 0.34, r * 0.62, w, s * r * 1.24, cy, zz, 0.001)); put('inn', slab(r * 0.345, 0.0006, w + 0.0002, s * r * 1.24, cy, zz)); for (const e of [-1, 1]) put('steel', upright([[0.0017, 0], [0.0017, 0.0012], [0.0014, 0.0016], [0.0008, 0.0016], [0.0007, 0.0006], [0, 0.0006]], s * r * 1.26, cy + r * 0.3, zz + e * w * 0.27, 10)); }
    put('steel', across([[0.0044, 0], [0.0044, 0.0036], [0.0036, 0.0044], [0.0018, 0.0044], [0.0016, 0.003], [0, 0.003]], 1, 0.0148, 0.0046, zz, 6));
  };
  const lensFace = (put, m, r, cy, zz) => put(m, at(turned([[r, 0], [r * 0.7, 0.0014], [r * 0.35, 0.0022], [0, 0.0024]], 36), 0, cy, zz));

  // 2x (common): a compact prism sight, cast in one with its foot: a bell in front, a fibre let into its spine
  function prism(put) {
    const cy = 0.0335, R = 0.0165, zl = 0.058, K = G.GFX._kit;
    eyecup(put, R, cy, zl, 0.0095);
    put('alu', at(turned([[R * 1.02, 0.009], [R * 1.09, 0.01], [R * 1.09, 0.019], [R * 1.0, 0.026], [R * 0.98, 0.034]], 48), 0, cy, zl));
    put('alu', at(K.ext([[-0.0125, 0.0165], [0.0125, 0.0165], [0.0182, 0.024], [0.0182, 0.0405], [0.0118, 0.05], [-0.0118, 0.05], [-0.0182, 0.0405], [-0.0182, 0.024]], 0.062, 0.0018, null, 2), 0, 0, -0.0045));
    put('alu', at(turned([[0.0165, 0], [0.0165, 0.006], [0.0186, 0.012], [0.0194, 0.016], [0.0194, 0.032], [0.0186, 0.0332], [0.0172, 0.0332], [0.017, 0.03]], 48), 0, cy, -0.0325)); put('edge', at(turned([[0.0198, 0.0255], [0.0198, 0.0285]], 48), 0, cy, -0.0325)); lensFace(put, 'coat', 0.0171, cy, -0.0612);
    put('alu', bx(0.0088, 0.0046, 0.058, 0, 0.0512, -0.004, 0.0012)); put('inn', bx(0.0036, 0.0012, 0.046, 0, 0.0534, -0.004, 0.0004)); put('fibre', at(new THREE.CylinderGeometry(0.0008, 0.0008, 0.043, 8).rotateX(HX), 0, 0.054, -0.004));
    put('alu', bx(0.0285, 0.0096, 0.07, 0, 0.0048, -0.002, 0.0014)); put('alu', at(K.ext([[-0.0118, 0], [0.0118, 0], [0.0095, 0.009], [-0.0095, 0.009]], 0.05, 0.001), 0, 0.009, -0.004));
    for (const s of [-1, 1]) { put('alu2', across([[0.0064, 0], [0.0064, 0.0052], [0.0056, 0.006], [0, 0.006]], -1, -0.0142, 0.0048, -0.002 + s * 0.02)); put('rub', knurl(16, 0.0064, 0.0005, 0.0036, -0.0142 - 0.0026, 0.0048, -0.002 + s * 0.02, 'x')); }
    put('alu', across([[0.0062, 0], [0.0062, 0.0044], [0.0054, 0.0052], [0, 0.0052]], 1, 0.0178, 0.0325, -0.008)); put('inn', slab(0.0004, 0.0078, 0.0012, 0.0231, 0.0325, -0.008)); put('steel', screwX(-1, -0.018, 0.0325, -0.008, 0.0028));
    return { lens: true, cy, R, zl };
  }
  // the tubed ones. r: the tube; len: its length; bell / eye: the ends' radii; m: the finish; everything measured from the middle of the tube
  const TUBE = {
    x25: { r: 0.0152, len: 0.155, bell: 0.021, bellL: 0.034, eye: 0.0194, R: 0.0194, zl: 0.13, m: 'alu', ring: 'alu', trim: 'alu2', glass: 'glass' },
    x3: { r: 0.019, len: 0.205, bell: 0.0282, bellL: 0.055, eye: 0.0237, R: 0.0237, zl: 0.166, m: 'sand', ring: 'alu', trim: 'alu', glass: 'coat', cap: true, tall: true, lever: true },
    x4: { r: 0.0205, len: 0.255, bell: 0.0322, bellL: 0.062, eye: 0.0272, R: 0.0272, zl: 0.2, m: 'alu', ring: 'alu2', trim: 'alu2', glass: 'glass', shade: 0.045, side: true },
    x8: { r: 0.0255, len: 0.345, bell: 0.0412, bellL: 0.085, eye: 0.0338, R: 0.0338, zl: 0.2465, m: 'alu', ring: 'alu', trim: 'bronze', glass: 'coat', shade: 0.075, side: true, wheel: true, tall: true, rail: true },
  };
  function tube(put, v) {
    const T = TUBE[v], r = T.r, h = T.len / 2, cy = 0.021 + r, zl = T.zl, m = T.m, R = T.R, F = (z) => zl - z;
    eyecup(put, R, cy, zl, 0.014);
    // from the eye forward: the eyepiece, its focus ring, the ring that sets the power, the tube, the bell and its lip
    const bz = -h - 0.012, be = bz - T.bellL;
    put(m, at(turned([[R * 1.03, 0.0135], [R * 1.05, 0.0145], [R * 1.05, F(h + 0.022)], [R * 0.99, F(h + 0.02)], [R * 0.99, F(h + 0.012)], [r * 1.2, F(h - 0.004)], [r * 1.14, F(h - 0.006)], [r * 1.14, F(h - 0.05)], [r, F(h - 0.053)], [r, F(bz + 0.022)], [T.bell * 0.985, F(bz)], [T.bell, F(bz - 0.003)], [T.bell, F(be + 0.012)], [T.bell * 1.03, F(be + 0.0105)], [T.bell * 1.03, F(be + 0.001)], [T.bell * 1.0, F(be)], [T.bell * 0.93, F(be)], [T.bell * 0.92, F(be + 0.006)]], 56), 0, cy, zl));
    lensFace(put, T.glass, T.bell * 0.925, cy, be + 0.0075); put(T.trim, at(turned([[T.bell * 1.035, F(be + 0.008)], [T.bell * 1.035, F(be + 0.0045)]], 56), 0, cy, zl));
    put(T.trim, at(turned([[r * 1.14, F(h - 0.012)], [r * 1.24, F(h - 0.013)], [r * 1.24, F(h - 0.039)], [r * 1.14, F(h - 0.04)]], 48), 0, cy, zl)); put('rub', knurl(34, r * 1.245, 0.0006, 0.021, 0, cy, h - 0.026)); put('white', slab(0.0011, 0.0004, 0.006, 0, cy + r * 1.145, h - 0.0455));
    if (T.shade) { put('alu', at(turned([[T.bell * 0.98, 0], [T.bell * 1.0, 0.001], [T.bell * 1.0, T.shade - 0.001], [T.bell * 0.98, T.shade], [T.bell * 0.94, T.shade]], 56), 0, cy, be)); put('inn', at(turned([[T.bell * 0.94, T.shade], [T.bell * 0.94, 0]], 48), 0, cy, be)); }
    for (const zz of [h * 0.42, -h * 0.5]) holdRing(put, r, cy, zz, T.ring, v === 'x25' ? 0.015 : 0.02);
    if (T.rail) { put('alu', bx(0.034, 0.0115, h * 1.3, 0, 0.0058, -h * 0.02, 0.0016)); for (let i = 0; i < 5; i++) put('inn', bx(0.0344, 0.0046, 0.0085, 0, 0.0062, h * 0.42 - 0.026 - i * 0.0155, 0.001)); }
    // the saddle and its turrets: the height on top, the windage to the right, the side focus to the left
    const ts = r * 0.6, tz = -h * 0.04, tall = T.tall ? 0.026 : 0.0135;
    put(m, bx(r * 2.16, r * 2.16, r * 1.7, 0, cy, tz, r * 0.4));
    put(m, upright([[ts * 1.18, r * 1.05], [ts * 1.18, r * 1.05 + 0.004], [ts * 1.08, r * 1.05 + 0.005], [0, r * 1.05 + 0.005]], 0, cy, tz, 32)); put(T.tall ? m : 'alu2', upright([[ts, r * 1.05 + 0.0052], [ts, r * 1.05 + 0.005 + tall], [ts * 0.9, r * 1.05 + 0.0062 + tall], [0, r * 1.05 + 0.0062 + tall]], 0, cy, tz, 32));
    put('rub', knurl(26, ts * 1.005, 0.0005, tall * 0.42, 0, cy + r * 1.05 + 0.005 + tall * 0.72, tz, 'y'));
    if (T.tall) { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, l = i % 5 ? 0.0022 : 0.0042; put('white', at(slab(0.0004, l, 0.0005, 0, 0, 0).rotateY(HX - a), Math.cos(a) * ts * 1.008, cy + r * 1.05 + 0.0064 + l / 2, tz + Math.sin(a) * ts * 1.008)); } put(T.trim, upright([[ts * 1.02, r * 1.05 + 0.0146], [ts * 1.02, r * 1.05 + 0.0166]], 0, cy, tz, 32)); }
    put(m, across([[ts * 1.12, r * 1.04], [ts * 1.12, r * 1.05 + 0.004], [ts, r * 1.05 + 0.005], [0, r * 1.05 + 0.005]], 1, 0, cy, tz, 28)); put('alu2', across([[ts * 0.92, r * 1.05 + 0.0048], [ts * 0.92, r * 1.05 + 0.015], [ts * 0.82, r * 1.05 + 0.0162], [0, r * 1.05 + 0.0162]], 1, 0, cy, tz, 28)); put('rub', knurl(24, ts * 0.925, 0.0005, 0.0062, r * 1.05 + 0.0108, cy, tz, 'x'));
    if (T.side || v === 'x25') { put(m, across([[ts * 1.12, r * 1.04], [ts * 1.12, r * 1.05 + 0.004], [ts, r * 1.05 + 0.005], [0, r * 1.05 + 0.005]], -1, 0, cy, tz, 28)); put('alu2', across([[ts * 0.98, r * 1.05 + 0.0048], [ts * 0.98, r * 1.05 + 0.0125], [ts * 0.86, r * 1.05 + 0.0138], [ts * 0.42, r * 1.05 + 0.0138], [ts * 0.4, r * 1.05 + 0.013], [0, r * 1.05 + 0.013]], -1, 0, cy, tz, 28)); put('rub', knurl(24, ts * 0.985, 0.0005, 0.0052, -(r * 1.05 + 0.0088), cy, tz, 'x')); }
    if (T.wheel) { const wx = -(r * 1.05 + 0.017), wr = r * 1.18; put('alu', across([[wr * 0.72, 0], [wr, 0], [wr * 1.03, 0.001], [wr * 1.03, 0.0046], [wr, 0.0056], [wr * 0.72, 0.0056], [wr * 0.72, 0]], -1, wx + 0.0028, cy, tz, 48)); for (let i = 0; i < 3; i++) put('alu', at(slab(0.0036, wr * 1.5, 0.0042, 0, 0, 0).rotateX(i * Math.PI / 3), wx, cy, tz)); put('rub', knurl(44, wr * 1.03, 0.0005, 0.0036, wx, cy, tz, 'x')); put(T.trim, across([[r * 0.34, 0.0024], [r * 0.34, 0.0066], [r * 0.28, 0.0074], [0, 0.0074]], -1, wx + 0.0028, cy, tz, 24)); put('red', at(slab(0.0006, 0.0012, 0.0012, 0, 0, 0), -(r * 1.05 + 0.0245) - 0.0006, cy, tz)); }
    if (T.cap) { put('alu', at(turned([[0, 0], [T.bell * 0.98, 0], [T.bell * 1.02, 0.0008], [T.bell * 1.02, 0.0034], [T.bell * 0.98, 0.0042], [0, 0.0042]], 40).translate(0, T.bell * 1.02, 0.0021).rotateX(0.35), 0, cy + T.bell * 1.07, be + 0.003)); put('alu', bx(0.0085, 0.0052, 0.0075, 0, cy + T.bell * 1.05, be + 0.0035, 0.001)); }
    if (T.lever) { put('alu', at(bx(0.0062, 0.021, 0.0072, 0, 0, 0, 0.0018).rotateZ(-1.05), r * 1.24 + 0.0068, cy + r * 0.62, h - 0.026)); }
    return { lens: v !== 'x8', x8: v === 'x8', cy, R, zl };
  }

  // ---- the glass of a dot sight: nearly nothing, a touch more at its edge, and the reticle. The glass is sized to the lines of sight at its depth,
  // so the marks are drawn in units of 20% of the screen's height (180 px of 900) on any sight: uK is the window's half height in them.
  // The marks are small and fine (a head 25 m off must stay in view beside them): the dots about 4-5 px across, the lines
  // about 1.5 px, a hot core in each dot so it reads on a bright sky, and almost no halo (a wide glow would only make them look big again).
  const GLASS_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const GLASS_F = `
    uniform float uTime; uniform float uKind; uniform float uRound; uniform float uK; uniform vec2 uAsp; uniform vec3 uTint; varying vec2 vUv;
    float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
    float ln(float d, float w, float aa) { return smoothstep(w + aa, w, d); }
    void main() {
      vec2 u = vUv * 2.0 - 1.0; vec2 p = u * uAsp * uK; float r = length(p); vec2 b = abs(p);
      float aa = fwidth(p.y) * 1.1;
      int k = int(uKind + 0.5);
      float ret = 0.0, glow = 0.0, core = 0.0; vec3 rc = vec3(1.0, 0.04, 0.02);
      if (k == 0) { // red dot
        ret = ln(r, 0.0125, aa); core = ln(r, 0.005, aa); glow = exp(-r * 120.0) * 0.3;
      } else if (k == 1) { // reflex: an amber dot inside four short fine ticks
        rc = vec3(1.0, 0.45, 0.04);
        float tk = min(seg(b, vec2(0.075, 0.0), vec2(0.13, 0.0)), seg(b, vec2(0.0, 0.075), vec2(0.0, 0.13)));
        ret = max(ln(r, 0.011, aa), ln(tk, 0.0032, aa) * 0.9); core = ln(r, 0.0045, aa); glow = exp(-r * 120.0) * 0.25;
      } else if (k == 2) { // holographic: the ring, its four ticks outside it, and the dot
        rc = vec3(1.0, 0.12, 0.06);
        float tk = min(seg(b, vec2(0.0, 0.345), vec2(0.0, 0.4)), seg(b, vec2(0.345, 0.0), vec2(0.4, 0.0)));
        ret = max(max(ln(r, 0.011, aa), ln(abs(r - 0.34), 0.0038, aa) * 0.9), ln(tk, 0.0034, aa) * 0.9);
        core = ln(r, 0.0045, aa); glow = exp(-r * 120.0) * 0.25;
      } else if (k == 3) { // 猟師の照準器: the dot between two brackets, a mark for the drop under it
        rc = vec3(1.0, 0.56, 0.08);
        float br = ln(abs(r - 0.3), 0.0034, aa) * smoothstep(0.70, 0.73, b.x / max(r, 1e-4));
        float tk = min(seg(b, vec2(0.3, 0.0), vec2(0.35, 0.0)), seg(p, vec2(0.0, -0.12), vec2(0.0, -0.17)));
        ret = max(max(ln(r, 0.0125, aa), br * 0.92), ln(tk, 0.003, aa) * 0.92);
        core = ln(r, 0.005, aa); glow = exp(-r * 110.0) * 0.28;
      } else if (k == 4) { // 千里眼: the dot in the corners of a frame, a fine level line to either side
        rc = vec3(0.28, 0.92, 1.0);
        vec2 c = b - vec2(0.31, 0.25);
        float fr = min(seg(c, vec2(0.0), vec2(-0.075, 0.0)), seg(c, vec2(0.0), vec2(0.0, -0.075)));
        float tk = min(seg(b, vec2(0.07, 0.0), vec2(0.13, 0.0)), seg(p, vec2(0.0, -0.07), vec2(0.0, -0.11)));
        ret = max(max(ln(r, 0.0115, aa), ln(fr, 0.0032, aa) * 0.9), ln(tk, 0.0028, aa) * 0.85);
        core = ln(r, 0.0045, aa); glow = exp(-r * 110.0) * 0.26;
      } else { // 神の眼: the dot, three fine arms short of it, a thin ring open at its top
        rc = vec3(1.0, 0.9, 0.66);
        float arm = min(seg(b, vec2(0.075, 0.0), vec2(0.165, 0.0)), seg(p, vec2(0.0, -0.075), vec2(0.0, -0.165)));
        float ring = ln(abs(r - 0.42), 0.0026, aa) * smoothstep(0.62, 0.55, p.y / max(r, 1e-4));
        ret = max(max(ln(r, 0.0115, aa), ln(arm, 0.003, aa) * 0.95), ring * 0.7);
        core = ln(r, 0.005, aa); glow = exp(-r * 110.0) * 0.26;
      }
      float edge = mix(max(abs(u.x), abs(u.y)), length(u), uRound);
      float ga = 0.002 + 0.012 * smoothstep(0.86, 1.0, edge) + 0.01 * smoothstep(0.5, 1.0, u.y); // (barely there: on a dark ground any more reads as a haze over the view)
      vec3 lit = mix(rc, vec3(1.0, 0.8, 0.7), core * 0.35);
      vec3 col = mix(uTint, lit, clamp(ret, 0.0, 1.0)) + rc * glow;
      gl_FragColor = vec4(col, clamp(max(ga, max(ret, glow * 0.8)), 0.0, 1.0));
    }`;
  const glassMats = {};
  const TINT = { reddot: 0x8ab4d0, reflex: 0xd8a868, holo: 0x88c8c0, hunter: 0xd0a070, seer: 0x70b8d0, god: 0xe0d0a8 };
  O.glassMat = function (v, asp, rnd) {
    const key = v + ':' + asp.toFixed(2);
    if (!glassMats[key]) {
      glassMats[key] = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uKind: { value: DOTK[v] }, uRound: { value: rnd ? 1 : 0 }, uK: { value: DOT_Q[v] / 0.4 }, uAsp: { value: new THREE.Vector2(asp, 1) }, uTint: { value: new THREE.Color(TINT[v]) } },
        vertexShader: GLASS_V, fragmentShader: GLASS_F, transparent: true, depthWrite: false, toneMapped: false,
      });
    }
    return glassMats[key];
  };
  // the pane, cut to the window's own outline and set inside the hood, sized to the lines of sight there so that its edge never shows
  const glassGeo = (S) => {
    const dz = S.D * 0.55, f = 1 + dz * S.k, sh = new THREE.Shape(S.ol.map((p) => new THREE.Vector2(p[0], p[1]))), g = new THREE.ShapeGeometry(sh, 1), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / S.hw + 1) / 2, (p.getY(i) / S.hh + 1) / 2);
    g.scale(f, f, 1); g.translate(0, S.cy, S.zr - dz); return g;
  };

  // ---- one on a gun: ctx = { g, M, y (the rail's top), z (along the gun), pipMat }
  O.build = function (ctx, v) {
    const { g, M } = ctx, S = make(v), y = ctx.y, z = ctx.z, add = (q, m) => { const o = new THREE.Mesh(q, m); o.position.set(0, y, z); g.add(o); return o; };
    M.spin = []; M.pulse = []; M.optic = v;
    for (const p of S.parts) add(p.g, p.m);
    M.sightY = y + S.cy;
    if (S.dot) { add(S.glassG, O.glassMat(v, S.hw / S.hh, v !== 'seer' && v !== 'reddot' && v !== 'reflex')); M.dotSight = true; M.winH = S.hh; M.winZ = z + S.zr; M.dotQ = S.q; M.dotT = S.T; return; }
    M.scopeKind = v; M.scopeOptic = true; M.lensZ = z + S.zl; M.lensR = S.R;
    if (S.x8) { M.pip = false; const c = new THREE.Mesh(x8face || (x8face = Object.assign(new THREE.CircleGeometry(1, 48), { userData: { shared: true } })), MATS().glass); c.scale.setScalar(S.R); c.position.set(0, y + S.cy, z + S.zl); g.add(c); return; }
    M.pipKind = O.PIPK[v]; M.lensQ = O.LENS_Q[v]; M.pip = true;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(S.R, 64), ctx.pipMat); lens.position.set(0, y + S.cy, z + S.zl); lens.renderOrder = 5; g.add(lens); M.pipLens = lens;
  };
  let x8face = null;

  // the reticles that live, and whatever a sight moves
  O.tick = function (model, dt, t) {
    for (const k in glassMats) glassMats[k].uniforms.uTime.value = t;
    if (model && model.spin) for (const s of model.spin) s.o.rotation.z += s.w * dt;
  };

  // ---- the 8x eyepiece (ui.js scope): a fine cross that thickens into posts at three sides, mil marks, a lit centre, and the rangefinder's
  // readout. Each black line lies on a faint pale one, so that it reads on dark ground as well as on the sky
  O.x8Svg = function () {
    // (one unit is about 4 px on a 900 px screen: posts about 5 px, the fine cross 1 px, the lit centre about 4 px across)
    const L = [], P = []; for (let i = 1; i <= 7; i++) { const d = i * 6, h = i % 5 ? 1.1 : 2.2; for (const s of [-1, 1]) L.push([s * d, -h, s * d, h]); L.push([-h, d, h, d]); if (i < 6) L.push([-h * 0.7, -d, h * 0.7, -d]); }
    L.push([-46, 0, -2.6, 0], [2.6, 0, 46, 0], [0, 2.6, 0, 46], [0, -40, 0, -2.6]); P.push([-100, -0.6, 54, 1.2], [46, -0.6, 54, 1.2], [-0.6, 46, 1.2, 54]);
    const ln = (w) => L.map((l) => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke-width="${w}"/>`).join(''), ps = (e) => P.map((p) => `<rect x="${p[0] - e}" y="${p[1] - e}" width="${p[2] + e * 2}" height="${p[3] + e * 2}"/>`).join('');
    return `<svg viewBox="-100 -100 200 200" xmlns="http://www.w3.org/2000/svg">
<defs><radialGradient id="x8v" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100"><stop offset="0.86" stop-color="#000" stop-opacity="0"/><stop offset="0.955" stop-color="#000" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="1"/></radialGradient></defs>
<g fill="#b9c4c8" stroke="#b9c4c8" stroke-opacity="0.3" fill-opacity="0.26"><g stroke="none">${ps(0.22)}</g>${ln(0.72)}</g>
<g fill="#040506" stroke="#040506"><g stroke="none">${ps(0)}</g>${ln(0.28)}</g>
<g stroke="#ff3a22" stroke-width="0.34"><line x1="-2.2" y1="0" x2="-1" y2="0"/><line x1="1" y1="0" x2="2.2" y2="0"/><line x1="0" y1="1" x2="0" y2="2.2"/></g><circle r="0.46" fill="#ff3a22"/>
<circle r="100" fill="url(#x8v)"/>
<text class="x8rng" x="9" y="58" text-anchor="start" font-family="inherit" font-weight="600" font-size="5.6" letter-spacing="0.2" fill="#ffb040" fill-opacity="0.92">--- m</text>
</svg>`;
  };
})();
