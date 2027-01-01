'use strict';
// Bodies of their own for four of fieldfoes_a.js's foes (they borrowed the villager's and the knight's):
//   人喰いの村人 a starved villager bent double: long arms, big raw hands with black nails, a smock gone to rags off one shoulder,
//               breeches tied at the knee, bare feet; a drag rake with four hooked tines
//   墓荒らし     a lean man in a heavy greatcoat caked with mud to the knee, a slouch hat, a scarf up to the nose, boots; an iron
//               lantern in his left hand (it goes with the throw, and its light with it), a spade strapped across his back
//   牢番         a big heavy man: a mail shirt under a leather apron, a spectacled iron cap, gloves and boots of hide; a ring of
//               brass keys at his hip, a chain wound about his shoulder
//   囚人         a barefoot starveling in a tunic of sacking; an iron on his left ankle and, on its chain, a ball half a metre across
// They share one frame (a human's, sculpted part by part as gfx.js distance fields with a colour at each corner; each part is one
// shape for each of its materials, shared by every body of the kind) and one way of standing on it: the legs set their feet where
// the gait puts them, the arms reach for what they hold. What they do is fieldfoes_a.js's: the poses read only what every screen has
// of a foe (atk, wind, how it moves), so a guest's copy moves as the host's does. Of the two strikes each has, the longer wind-up is
// the far one: it is told by how fast wind climbs.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V;
  const GX = () => G.GFX, SS = () => G.GFX.S;
  const PI = Math.PI;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k, fract = (x) => x - Math.floor(x);
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));

  // ---------------------------------------------------------------- shapes made once (kept: a body's removal throws away its materials, never these)
  const GEO = {};
  const gk = (k, f) => GEO[k] || (GEO[k] = f());
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mxh = (h) => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10; };
  const vn = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k);
    // (hsh at the eight corners, their sums carried over: asked half a million times while a guardian is made)
    const h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0, hj = (h + 668265263) | 0, hk = (h + 1440662683) | 0, hl = (hj + 1440662683) | 0;
    const a = mxh(h), b = mxh((h + 374761393) | 0), c = mxh(hj), d = mxh((hj + 374761393) | 0), e = mxh(hk), f = mxh((hk + 374761393) | 0), p = mxh(hl), q = mxh((hl + 374761393) | 0);
    const ab = a + (b - a) * u, cd = c + (d - c) * u, ef = e + (f - e) * u, pq = p + (q - p) * u, l = ab + (cd - ab) * v, m = ef + (pq - ef) * v;
    return l + (m - l) * w;
  };
  const CELLK = 1.6, lin = (v) => Math.pow(Math.max(0, v), 2.2);
  const fbm = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 7.3, y * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3.1, z * 4.3) * 0.15;
  // the texture laid on from the side a surface faces most, k to the metre
  function boxUV(g, k) {
    const ps = g.attributes.position, nr = g.attributes.normal, n = ps.count, uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)), x = ps.getX(i) * k, y = ps.getY(i) * k, z = ps.getZ(i) * k; if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  function tint(g, col) {
    const ps = g.attributes.position, nr = g.attributes.normal, n = ps.count, c = new Float32Array(n * 3), o = [1, 1, 1];
    for (let i = 0; i < n; i++) { col(ps.getX(i), ps.getY(i), ps.getZ(i), nr.getX(i), nr.getY(i), nr.getZ(i), o); c[i * 3] = lin(o[0]); c[i * 3 + 1] = lin(o[1]); c[i * 3 + 2] = lin(o[2]); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  // a distance field made into a shape, coloured at each corner
  // (each corner darkened by how near the shape's own surface comes round it: the folds, the crook of an arm, under a brim)
  function sculpt(fn, b0, b1, cell, col, uvk) {
    const g = SS().mesh(fn, b0, b1, cell * CELLK);
    boxUV(g, uvk || 3); tint(g, col);
    const ps = g.attributes.position, nr = g.attributes.normal, c = g.attributes.color.array;
    for (let i = 0; i < ps.count; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), nx = nr.getX(i), ny = nr.getY(i), nz = nr.getZ(i);
      const a1 = c01(fn(x + nx * 0.018, y + ny * 0.018, z + nz * 0.018) / 0.018), a2 = c01(fn(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) / 0.05), k = (0.5 + 0.5 * a1) * (0.72 + 0.28 * a2);
      c[i * 3] *= k; c[i * 3 + 1] *= k; c[i * 3 + 2] *= k;
    }
    return g;
  }
  // a shape made otherwise, coloured (a copy without an index)
  function paint(g0, col, uvk) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv || uvk) boxUV(g, uvk || 3);
    return tint(g, col);
  }
  const xf = (g, p, r, s) => GX().Geo.xf(g, p, r, s);
  function cmerge(list) {
    let n = 0; const P = list.filter(Boolean).map((g) => { g = g.index ? g.toNonIndexed() : g; if (!g.attributes.normal) g.computeVertexNormals(); n += g.attributes.position.count; return g; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3).fill(1); let o = 0;
    for (const g of P) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); if (g.attributes.color) col.set(g.attributes.color.array, o * 3); o += c; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }
  // the same shape for the other side (x turned over, the triangles' winding with it)
  function flipX(g0) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(), A = Object.values(g.attributes), p = g.attributes.position, nr = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (nr) nr.setX(i, -nr.getX(i)); }
    for (const a of A) { const s = a.itemSize, arr = a.array; for (let t = 0; t < a.count; t += 3) for (let c = 0; c < s; c++) { const q = arr[(t + 1) * s + c]; arr[(t + 1) * s + c] = arr[(t + 2) * s + c]; arr[(t + 2) * s + c] = q; } }
    g.computeBoundingSphere(); return g;
  }
  // a sheet with a thickness (a coat's skirt, a hat's brim, an apron): at(u, v, out) the outer face's point, u across 0..1, v down
  // 0..1; the inner face t in from it; the edges closed (the hem has its thickness). wrap: u runs all the way round
  function sheet(at, nu, nv, t, wrap) {
    const W = nu + 1, H = nv + 1, P = new Float32Array(W * H * 3), N = new Float32Array(W * H * 3), o = [0, 0, 0], q = [0, 0, 0], r = [0, 0, 0];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { at(wrap && i === nu ? 0 : i / nu, j / nv, o); P.set(o, (j * W + i) * 3); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(nu, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1), a = (j * W + i0) * 3, b = (j * W + i1) * 3, c = (j0 * W + i) * 3, d = (j1 * W + i) * 3;
      if (wrap && (i === 0 || i === nu)) { const pa = (j * W + nu - 1) * 3, pb = (j * W + 1) * 3; q[0] = P[pb] - P[pa]; q[1] = P[pb + 1] - P[pa + 1]; q[2] = P[pb + 2] - P[pa + 2]; } else { q[0] = P[b] - P[a]; q[1] = P[b + 1] - P[a + 1]; q[2] = P[b + 2] - P[a + 2]; }
      r[0] = P[d] - P[c]; r[1] = P[d + 1] - P[c + 1]; r[2] = P[d + 2] - P[c + 2];
      let nx = q[1] * r[2] - q[2] * r[1], ny = q[2] * r[0] - q[0] * r[2], nz = q[0] * r[1] - q[1] * r[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      N[(j * W + i) * 3] = nx; N[(j * W + i) * 3 + 1] = ny; N[(j * W + i) * 3 + 2] = nz;
    }
    const pos = [], idx = [], nor = [];
    const vtx = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
    const outer = [], inner = [];
    for (let k = 0; k < W * H; k++) { const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2]; outer.push(vtx(x, y, z, nx, ny, nz)); inner.push(vtx(x - nx * t, y - ny * t, z - nz * t, -nx, -ny, -nz)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx.push(outer[a], outer[c], outer[b], outer[b], outer[c], outer[d]); idx.push(inner[a], inner[b], inner[c], inner[b], inner[d], inner[c]);
    }
    // the edges: the hem (v = 1), the top (v = 0) and, if it does not go round, the sides
    const edge = (list) => {
      for (let k = 0; k + 1 < list.length; k++) {
        const a = list[k], b = list[k + 1], pa = a * 3, pb = b * 3;
        let ex = P[pb] - P[pa], ey = P[pb + 1] - P[pa + 1], ez = P[pb + 2] - P[pa + 2];
        const nx0 = N[pa], ny0 = N[pa + 1], nz0 = N[pa + 2];
        let sx = ey * nz0 - ez * ny0, sy = ez * nx0 - ex * nz0, sz = ex * ny0 - ey * nx0; const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
        const v0 = vtx(P[pa], P[pa + 1], P[pa + 2], sx, sy, sz), v1 = vtx(P[pb], P[pb + 1], P[pb + 2], sx, sy, sz);
        const v2 = vtx(P[pa] - N[pa] * t, P[pa + 1] - N[pa + 1] * t, P[pa + 2] - N[pa + 2] * t, sx, sy, sz), v3 = vtx(P[pb] - N[pb] * t, P[pb + 1] - N[pb + 1] * t, P[pb + 2] - N[pb + 2] * t, sx, sy, sz);
        idx.push(v0, v1, v2, v1, v3, v2, v0, v2, v1, v1, v2, v3);
      }
    };
    const row = (j) => { const o2 = []; for (let i = 0; i < W; i++) o2.push(j * W + i); return o2; }, col = (i) => { const o2 = []; for (let j = 0; j < H; j++) o2.push(j * W + i); return o2; };
    edge(row(nv)); edge(row(0)); if (!wrap) { edge(col(0)); edge(col(nu)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  }
  const put = (parent, geo, mat, x, y, z, rx, ry, rz, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); if (s) { if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s); } m.castShadow = true; parent.add(m); return m; };
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  // the body's own material: its colour at the corners, over one of gfx.js's surfaces
  function coat(mat, texName, o) {
    const t = texName && GX().tex ? GX().tex(texName) : null;
    mat.vertexColors = true; mat.color.set(0xffffff); mat.metalness = 0; Object.assign(mat, o || {});
    mat.map = t ? t.map : null; mat.normalMap = t ? t.normalMap : null; mat.roughnessMap = t ? t.orm : null; mat.aoMap = t ? t.orm : null;
    mat.needsUpdate = true; return mat;
  }
  const mkMat = (M, o, texName) => { const m = coat(new THREE.MeshStandardMaterial({ roughness: 0.9 }), texName, o); M.all.push(m); return m; };
  // a time step from the model's own clock (animate is given no dt): 0 when the clock jumps (the codex, the fuse's trial poses)
  const clock = (st, t) => { const d = t - (st.t0 ?? t); st.t0 = t; return d > 0 && d < 0.1 ? d : 0; };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- colours
  // c: a base colour (0..1, as painted), j: how much it varies, f: how fine; dirt(x, y, z): 0..1 of mud (MUD) over it
  const MUD = [0.2, 0.16, 0.115];
  const hue = (c, j, f, seed, dirt) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * f + seed, y * f, z * f + seed * 0.3), m = 1 + (n - 0.5) * j * 2, d = dirt ? c01(dirt(x, y, z, n)) : 0;
    o[0] = lerp(c[0] * m, MUD[0], d); o[1] = lerp(c[1] * m, MUD[1], d); o[2] = lerp(c[2] * m, MUD[2], d);
  };
  // dead skin: grey-yellow, mottled, darker where it folds and at the ends of the fingers
  const deadSkin = (c, seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 30 + seed, y * 30, z * 30), m = vn(x * 90, y * 90 + seed, z * 90), k = 0.86 + 0.28 * n - (m > 0.7 ? (m - 0.7) * 0.8 : 0);
    o[0] = c[0] * k; o[1] = c[1] * k * (0.97 + 0.06 * n); o[2] = c[2] * k * (1.05 - 0.1 * n);
  };

  // ---------------------------------------------------------------- the human frame
  // P (a kind's measure in model space, before its size): hipY (the hip joints' height), hipX, L1 (thigh), L2 (shin), ank (the ankle
  // over the sole), spY (the small of the back over the hips), T (from there to the root of the neck), shX (a shoulder's pivot off
  // the middle), A1, A2 (upper arm, forearm), g (girth), hs (the hand), gripY (wrist to the middle of a closed hand)
  function skeleton(root, P) {
    const hips = joint(root, 0, P.hipY, 0), spine = joint(hips, 0, P.spY, -0.01), head = joint(spine, 0, P.T, P.nz || 0);
    const arms = [], L = [];
    for (const s of [-1, 1]) {
      const sh = joint(spine, s * P.shX, P.T - 0.05, -0.012), el = joint(sh, 0, -P.A1, 0), hand = joint(el, 0, -P.A2, 0);
      arms.push({ s, sh, el, hand });
      const hip = joint(hips, s * P.hipX, -0.03, 0), kn = joint(hip, 0, -P.L1, 0), an = joint(kn, 0, -P.L2, 0);
      L.push({ s, hip, kn, an });
    }
    return { root, hips, spine, head, arms, L };
  }
  // the trunk, in the spine's space (its root at the small of the back): ribs, belly, breast, shoulder blades, the slope to the
  // shoulders, the root of the neck. Clothes are this taken out by their thickness
  const trunkFn = (P) => { const S = SS(), g = P.g, w = P.shX, T = P.T, bl = P.belly || 0; return (x, y, z) => {
    let d = S.ell(x, y, z, 0, T * 0.62, 0.004, w * 0.8, T * 0.36, 0.112 * g);
    d = S.smin(d, S.ell(x, y, z, 0, T * 0.24, 0.012 + bl * 0.6, w * 0.66 + bl * 0.3, T * 0.32, 0.096 * g + bl), 0.07);
    d = S.smin(d, S.ell(x, y, z, 0, 0.0, 0.0, w * 0.72, 0.09, 0.1 * g), 0.06);
    const ax = Math.abs(x);
    d = S.smin(d, S.cap(ax, y, z, w * 0.18, T * 0.95, -0.016, w * 0.9, T * 0.86, -0.01, 0.05 * g), 0.05);
    d = S.smin(d, S.ell(ax, y, z, w * 0.42, T * 0.74, 0.068 * g, w * 0.4, T * 0.12, 0.045 * g), 0.04);
    d = S.smin(d, S.ell(ax, y, z, w * 0.44, T * 0.72, -0.068 * g, w * 0.42, T * 0.17, 0.042 * g), 0.04);
    d = S.smin(d, S.sph(ax, y, z, w, T - 0.05, -0.012, 0.055 * g), 0.05);
    d = S.smin(d, S.cap(x, y, z, 0, T * 0.86, -0.012, 0, T + 0.03, 0.0, 0.052 * P.gn), 0.04);
    return d; }; };
  // the pelvis and the seat, in the hips' space (the hip joints' height)
  const pelvisFn = (P) => { const S = SS(), g = P.g; return (x, y, z) => {
    const ax = Math.abs(x);
    let d = S.ell(x, y, z, 0, 0.07, 0.0, P.hipX * 1.75, 0.1, 0.1 * g);
    d = S.smin(d, S.ell(ax, y, z, 0.068, -0.0, -0.05 * g, 0.075 * g, 0.09, 0.07 * g), 0.04);
    d = S.smin(d, S.cap(ax, y, z, P.hipX, 0.0, 0.0, P.hipX, -0.12, 0.004, 0.08 * g), 0.04);
    d = S.smin(d, S.ell(x, y, z, 0, 0.06, 0.035, 0.12 * g, 0.075, 0.085 * g), 0.05);
    return d; }; };
  // a thigh from the hip down to the knee (-y)
  const thighFn = (P) => { const S = SS(), g = P.g, L = P.L1; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0.02, 0, 0, -L, 0.006, 0.079 * g, 0.047 * g);
    d = S.smin(d, S.ell(x, y, z, 0, -L * 0.38, 0.022 * g, 0.064 * g, L * 0.32, 0.058 * g), 0.03);
    d = S.smin(d, S.ell(x, y, z, 0, -L * 0.46, -0.02 * g, 0.058 * g, L * 0.3, 0.05 * g), 0.03);
    d = S.smin(d, S.sph(x, y, z, 0, -L, 0.008, 0.049 * g), 0.025);
    return d; }; };
  // a shin from the knee down to the ankle: the calf behind, the shin bone's edge before, the knobs of the ankle
  const shinFn = (P) => { const S = SS(), g = P.g, L = P.L2; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0.006, 0, -L + 0.01, 0, 0.047 * g, 0.027 * g);
    d = S.smin(d, S.ell(x, y, z, 0.002, -L * 0.3, -0.026 * g, 0.046 * g, L * 0.24, 0.045 * g), 0.03);
    d = S.smin(d, S.ell(x, y, z, 0, 0.005, 0.03 * g, 0.03 * g, 0.03, 0.022 * g), 0.02);
    d = S.smin(d, S.sph(Math.abs(x), y, z, 0.024, -L + 0.004, 0, 0.02 * g), 0.015);
    return d; }; };
  // a foot (from the ankle): heel, instep, ball, toes; the sole flat at -ank. bare: the toes one by one
  const footFn = (P, bare) => { const S = SS(), g = P.g, a = P.ank, fl = P.foot || 1; return (x, y, z) => {
    let d = S.ell(x, y, z, 0, -a + 0.04, -0.03, 0.034 * g, 0.04, 0.045);
    d = S.smin(d, S.ell(x, y, z, 0.0, -a + 0.035, 0.055 * fl, 0.042 * g, 0.032, 0.095 * fl), 0.03);
    d = S.smin(d, S.sph(x, y, z, 0, -0.006, 0.0, 0.032 * g), 0.03);
    if (bare) for (let i = 0; i < 5; i++) { const tx = (i - 1.6) * 0.016 * g, tz = (0.15 - Math.abs(i - 1.2) * 0.012) * fl, r = i === 0 ? 0.012 : 0.009; d = S.smin(d, S.cap(x, y, z, tx * 0.8, -a + 0.02, tz - 0.04, tx, -a + 0.011, tz, r), 0.012); }
    else d = S.smin(d, S.ell(x, y, z, 0.003, -a + 0.025, 0.13 * fl, 0.044 * g, 0.026, 0.05), 0.02);
    return S.smax(d, -(y + a), 0.006);
  }; };
  const upperArmFn = (P) => { const S = SS(), g = P.g, L = P.A1; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0, 0, -L, 0, 0.045 * g, 0.035 * g);
    d = S.smin(d, S.ell(x, y, z, 0, -0.04, 0, 0.056 * g, 0.085, 0.058 * g), 0.03);
    d = S.smin(d, S.ell(x, y, z, 0, -L * 0.5, 0.016, 0.038 * g, L * 0.28, 0.038 * g), 0.025);
    d = S.smin(d, S.ell(x, y, z, 0, -L * 0.42, -0.02, 0.04 * g, L * 0.3, 0.036 * g), 0.025);
    d = S.smin(d, S.sph(x, y, z, 0, -L, -0.004, 0.034 * g), 0.02);
    return d; }; };
  const forearmFn = (P) => { const S = SS(), g = P.g, L = P.A2; return (x, y, z) => {
    let d = S.cone(x, y, z, 0, 0, 0, 0, -L + 0.012, 0, 0.037 * g, 0.023 * g);
    d = S.smin(d, S.ell(x, y, z, 0, -L * 0.26, 0.004, 0.043 * g, L * 0.24, 0.036 * g), 0.03);
    d = S.smin(d, S.ell(x, y, z, 0, -L + 0.018, 0, 0.029 * g, 0.026, 0.019 * g), 0.015);
    d = S.smin(d, S.sph(x, y, z, 0, 0, -0.008, 0.032 * g), 0.02);
    return d; }; };
  // a right hand (the left is it in a mirror): from the wrist down, the palm toward +x (the body's middle as it hangs), the thumb
  // forward (+z). curl: each finger's three bends (0 straight); a hand shut on a haft holds it along z at (GX, -gripY). nail: long black
  // nails (a ghoul's)
  const HAND = { open: [[0.25, 0.35, 0.25], [0.3, 0.4, 0.3], [0.35, 0.45, 0.3], [0.4, 0.5, 0.35]], grip: [[1.25, 1.55, 0.95], [1.3, 1.6, 0.95], [1.35, 1.6, 0.95], [1.4, 1.6, 0.95]], claw: [[0.45, 0.7, 0.55], [0.5, 0.75, 0.6], [0.55, 0.8, 0.6], [0.6, 0.85, 0.65]] };
  function handFn(P, curl, thumb) {
    const S = SS(), k = P.hs, g = P.g * 0.92 + 0.08, fl = P.fing || 1, F = [];
    for (let i = 0; i < 4; i++) {
      const z0 = (0.03 - i * 0.02) * k, L = [0.044, 0.027, 0.021].map((v) => v * k * fl * (i === 1 ? 1.06 : i === 3 ? 0.8 : 1)), pts = [[0.002 * k, -0.082 * k + Math.abs(i - 1.3) * 0.004 * k, z0]];
      let a = 0, x = pts[0][0], y = pts[0][1]; const spread = (i - 1.5) * 0.05 * (1 - curl[i][0] * 0.5);
      for (let j = 0; j < 3; j++) { a += curl[i][j]; x += Math.sin(a) * L[j]; y -= Math.cos(a) * L[j]; pts.push([x, y, z0 + spread * (j + 1) * 0.02]); }
      F.push({ pts, r0: 0.0095 * k * g * (i === 3 ? 0.85 : 1), r1: 0.0068 * k * g * (i === 3 ? 0.85 : 1) });
    }
    const tc = thumb || [0.5, 0.5], tb = [0.006 * k, -0.03 * k, 0.026 * k], t1 = [tb[0] + 0.012 * k + Math.sin(tc[0]) * 0.025 * k, tb[1] - 0.028 * k, tb[2] + 0.02 * k], t2 = [t1[0] + Math.sin(tc[0] + tc[1]) * 0.028 * k, t1[1] - 0.02 * k, t1[2] + 0.004 * k];
    return (x, y, z) => {
      let d = S.box(x, y, z, 0.0, -0.05 * k, 0.0, 0.013 * k * g, 0.034 * k, 0.038 * k * g, 0.012 * k);
      d = S.smin(d, S.ell(x, y, z, 0.006 * k, -0.05 * k, 0.018 * k, 0.017 * k, 0.03 * k, 0.018 * k), 0.01);
      d = S.smin(d, S.ell(x, y, z, 0, -0.006 * k, 0, 0.02 * k * g, 0.018 * k, 0.026 * k * g), 0.012);
      for (const f of F) d = S.smin(d, S.chain(x, y, z, f.pts, f.r0, f.r1, 0.004, 1.12), 0.008 * k);
      d = S.smin(d, S.chain(x, y, z, [tb, t1, t2], 0.012 * k * g, 0.008 * k * g, 0.004, 1.1), 0.012 * k);
      return d;
    };
  }
  // where the fingertips of a hand end (for the nails)
  function tips(P, curl) {
    const k = P.hs, fl = P.fing || 1, out = [];
    for (let i = 0; i < 4; i++) { const z0 = (0.03 - i * 0.02) * k, L = [0.044, 0.027, 0.021].map((v) => v * k * fl * (i === 1 ? 1.06 : i === 3 ? 0.8 : 1)); let a = 0, x = 0.002 * k, y = -0.082 * k + Math.abs(i - 1.3) * 0.004 * k; for (let j = 0; j < 3; j++) { a += curl[i][j]; x += Math.sin(a) * L[j]; y -= Math.cos(a) * L[j]; } out.push([x, y, z0, a]); }
    return out;
  }
  // a head on its neck, from the root of the neck (its pivot): skull, brow, the eyes sunk, cheekbones, nose, jaw and chin, ears.
  // o.gaunt: the cheeks fallen in; o.gape: the mouth open that far; o.bald
  function headFn(P, o) {
    const S = SS(), k = P.hd || 1, gn = P.gn || 1, gaunt = o.gaunt || 0, gape = o.gape || 0;
    return (x, y, z) => {
      const ax = Math.abs(x);
      let d = S.cap(x, y, z, 0, -0.03, -0.012, 0, 0.1 * k, 0.0, 0.05 * gn);
      d = S.smin(d, S.ell(x, y, z, 0, 0.2 * k, -0.016 * k, 0.073 * k, 0.087 * k, 0.095 * k), 0.03);
      // the face: the jaw's mass, the chin, the cheekbones, the brow
      d = S.smin(d, S.ell(x, y, z, 0, 0.128 * k - gape * 0.01, 0.03 * k, (0.058 - gaunt * 0.008) * k, 0.052 * k, 0.07 * k), 0.025);
      d = S.smin(d, S.ell(x, y, z, 0, 0.092 * k - gape * 0.03, 0.078 * k - gape * 0.008, 0.026 * k, 0.022 * k, 0.02 * k), 0.02);
      d = S.smin(d, S.ell(ax, y, z, 0.045 * k, 0.168 * k, 0.058 * k, 0.022 * k, 0.017 * k, 0.022 * k), 0.015);
      d = S.smin(d, S.cap(x, y, z, -0.044 * k, 0.197 * k, 0.074 * k, 0.044 * k, 0.197 * k, 0.074 * k, 0.015 * k), 0.02);
      // the nose: its bridge and its tip, the wings
      d = S.smin(d, S.cone(x, y, z, 0, 0.192 * k, 0.088 * k, 0, 0.152 * k, 0.108 * k, 0.009 * k, 0.012 * k), 0.008);
      d = S.smin(d, S.ell(x, y, z, 0, 0.148 * k, 0.1 * k, 0.017 * k, 0.009 * k, 0.012 * k), 0.008);
      // the ears
      d = S.smin(d, S.ell(ax, y, z, 0.073 * k, 0.168 * k, -0.008 * k, 0.01 * k, 0.027 * k, 0.017 * k), 0.008);
      // the sockets, the hollows under the cheekbones and at the temples, the mouth
      d = S.smax(d, -S.ell(ax, y, z, 0.031 * k, 0.174 * k, 0.096 * k, 0.019 * k, 0.012 * k, 0.016 * k), 0.012);
      if (gaunt) { d = S.smax(d, -S.ell(ax, y, z, 0.052 * k, 0.128 * k, 0.07 * k, 0.018 * k, 0.022 * k, 0.016 * k), 0.02 * gaunt + 0.004); d = S.smax(d, -S.ell(ax, y, z, 0.078 * k, 0.2 * k, 0.04 * k, 0.012 * k, 0.02 * k, 0.02 * k), 0.015); }
      d = S.smax(d, -S.ell(x, y, z, 0, 0.12 * k - gape * 0.012, 0.094 * k, 0.022 * k, (0.003 + gape * 0.016) * k, 0.03 * k), 0.006);
      return d;
    };
  }
  const EYE = (k) => [0.031 * k, 0.172 * k, 0.088 * k];
  const eyeGeo = () => gk('eye', () => new THREE.SphereGeometry(1, 8, 6));
  const flipU = (g, k) => gk(k, () => flipX(g));

  // ---------------------------------------------------------------- reaching and stepping
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _t = V(), _u = V(), _p = V(), _e = V(), _f = V(), _x = V(), _y = V(), _z = V(), _d = V(), _w = V();
  const _ex = new THREE.Euler();
  // an arm's hand to (tx, ty, tz) in the spine's space, its elbow out toward pole; dir: the way the haft in the hand runs (its z),
  // else the hand hangs on from the forearm (turned twist about it). The wrist is kept straight: the grip lies on the forearm's line
  function reach(A, P, tx, ty, tz, pole, dir, twist) {
    const S0 = A.sh.position, a = P.A1, b = P.A2 + P.gripY;
    _t.set(tx - S0.x, ty - S0.y, tz - S0.z);
    let D = _t.length(); const mx = a + b - 0.002, mn = Math.abs(a - b) + 0.03;
    if (D > mx) { _t.multiplyScalar(mx / D); D = mx; } else if (D < mn) { _t.multiplyScalar(mn / (D || 1)); D = mn; }
    _u.copy(_t).divideScalar(D);
    const ca = cl((a * a + D * D - b * b) / (2 * a * D), -1, 1), sa = Math.sqrt(1 - ca * ca);
    _p.copy(pole).addScaledVector(_u, -pole.dot(_u)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, -1); _p.normalize();
    _e.copy(_u).multiplyScalar(ca * a).addScaledVector(_p, sa * a);
    _y.copy(_e).normalize().negate();
    _f.copy(_t).sub(_e).normalize();
    _z.copy(_f).addScaledVector(_y, -_f.dot(_y)); if (_z.lengthSq() < 1e-6) _z.copy(_p).negate(); _z.normalize();
    _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
    _m.makeBasis(_x, _y, _z); A.sh.quaternion.setFromRotationMatrix(_m);
    const th = Math.acos(cl(-_y.dot(_f), -1, 1));
    A.el.rotation.set(-th, 0, 0);
    // the hand: straight on from the forearm, turned about it so that the haft runs along dir
    if (dir) {
      _y.copy(_f).negate(); _z.copy(dir).addScaledVector(_y, -dir.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1); _z.normalize(); _x.crossVectors(_y, _z);
      _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m);
      _q2.copy(A.sh.quaternion).multiply(A.el.quaternion).invert(); A.hand.quaternion.copy(_q2.multiply(_q));
    } else A.hand.rotation.set(0, twist || 0, 0);
  }
  // a leg's ankle to (fz forward of its hip, fy over the ground), the hips at hy over it; the sole turned pitch from flat (+: the toes down)
  function step(Lg, P, hy, fz, fy, pitch, fx) {
    const dy = hy - 0.03 - fy - P.ank, L1 = P.L1, L2 = P.L2;
    let D = Math.hypot(dy, fz); const mx = L1 + L2 - 0.004; if (D > mx) D = mx;
    const al = Math.atan2(fz, dy), be = Math.acos(cl((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    const kn = PI - Math.acos(cl((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1));
    Lg.hip.rotation.set(-(al + be), 0, fx || 0); Lg.kn.rotation.set(kn, 0, 0); Lg.an.rotation.set(al + be - kn + (pitch || 0), 0, -(fx || 0));
  }
  // the gait: where each foot is at walk phase w with stride S (m), lift h; out: [z, y, pitch] for the right foot then the left
  const _gf = [0, 0, 0, 0, 0, 0];
  function gait(w, S, h, drag) {
    for (let i = 0; i < 2; i++) {
      const c = fract(w / (2 * PI) + (i ? 0.5 : 0)), dk = drag && i === 1 ? drag : 0;
      let z, y, p;
      if (c < 0.55) { const u = c / 0.55; z = S * (0.5 - u); y = 0; p = u > 0.7 ? (u - 0.7) * 1.4 * (1 - dk) : 0; }
      else { const u = (c - 0.55) / 0.45; z = S * (-0.5 + sm(u)); y = Math.sin(u * PI) * h * (1 - dk * 0.8); p = (1 - u) * 0.4 * (1 - dk) - Math.sin(u * PI) * 0.25 * (1 - dk) + dk * 0.15; }
      _gf[i * 3] = z; _gf[i * 3 + 1] = y; _gf[i * 3 + 2] = p;
    }
    return _gf;
  }
  // the spine's space from the root's: (x, y, z) in the root's space to the spine's (the hips and spine as they are posed now)
  const _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4();
  function toSpine(J, v) { J.hips.updateMatrix(); J.spine.updateMatrix(); _m2.multiplyMatrices(J.hips.matrix, J.spine.matrix); _m3.copy(_m2).invert(); return v.applyMatrix4(_m3); }
  // where a hand hangs to (len below its shoulder, straight down whatever the spine does), in the spine's space
  function hangAt(J, A, len, out) { _d.set(0, -1, 0); dirToSpine(J, _d); return out.copy(A.sh.position).addScaledVector(_d, len); }
  const dirToSpine = (J, v) => { J.hips.updateMatrix(); J.spine.updateMatrix(); _q.setFromRotationMatrix(_m2.multiplyMatrices(J.hips.matrix, J.spine.matrix)).invert(); return v.applyQuaternion(_q); };

  // ---------------------------------------------------------------- what every one of them does: which strike, and how far in it
  // wind climbs 0..1 over the wind-up (fieldfoes.js), atk is 1 while it strikes and runs down after. The wind-up's length tells the
  // two apart (each kind: the far strike's is the longer); before it can be told, the nearer the player, the likelier the near one
  function phase(st, a, dt, longer, near) {
    const w = a.wind || 0, k = a.atk || 0;
    if (w > 0 && !(st.pw > 0)) { st.wt = 0; st.w0 = w; st.W = 0; st.far = near ? 0 : 1; st.sT = 0; }
    if (w > 0) { st.wt += dt; if (w > st.w0 + 0.04) { st.W = st.wt / (w - st.w0); st.far = st.W > longer ? 1 : 0; } }
    const strike = k > 0.985 && !(w > 0);
    if (strike && !(st.pk > 0.985)) { st.sT = 0; if (!(st.pw > 0)) st.far = near ? 0 : 1; }
    if (strike) st.sT += dt;
    if (!strike && k < 0.985) st.rT = (st.pk > 0.985 ? 0 : (st.rT || 0) + dt);
    st.pw = w; st.pk = k;
    return w > 0 ? 1 : strike ? 2 : k > 0.01 ? 3 : 0;
  }
  const nearPlayer = (root, d) => { const P = G.player, g = root.parent; if (!P || !P.pos || !g) return false; return Math.hypot(P.pos.x - g.position.x, P.pos.z - g.position.z) < d; };

  // ---------------------------------------------------------------- 墓荒らし
  X.PLANCOL.digger = { skin: '#7a7266', sec: '#2a241e', rough: 0.9, blood: 0x4a3a20, tex: 'skin' };
  const PD = { hipY: 0.925, hipX: 0.088, L1: 0.43, L2: 0.42, ank: 0.075, spY: 0.1, T: 0.47, shX: 0.172, A1: 0.3, A2: 0.255, g: 0.88, gn: 0.86, hs: 1.02, hd: 1.0, gripY: 0.088 };
  const COATC = [0.3, 0.27, 0.22], HATC = [0.17, 0.155, 0.14], BOOTC = [0.17, 0.13, 0.095], SCARFC = [0.34, 0.2, 0.14], SKIND = [0.56, 0.52, 0.45];
  // (the spade: from the grip at its top (the origin) down the haft (-y) to the blade's edge at SPL)
  const SPL = 1.27;
  const diggerGeo = () => gk('digger', () => {
    const P = PD, S = SS(), Gm = {}, T = P.T;
    const mud = (y0, top) => (x, y, z, n) => (top - (y + y0)) * 2.6 + (n - 0.5) * 0.7;
    const wool = (seed, y0, top) => hue(COATC, 0.16, 14, seed, mud(y0, top || 0.55));
    // the trunk in the greatcoat: thick, its front lapped over (the left over the right) and buttoned, lapels, the collar turned up
    // about the neck, a seam down the back; drawn in at the belt, folds above and below it
    const trunk = trunkFn(P);
    const coatFn = (x, y, z) => {
      const a = Math.atan2(x, z);
      let d = trunk(x, y, z) - 0.024 - 0.0035 * Math.sin(a * 7 + y * 9) * c01(1 - Math.abs(y - 0.05) * 4) - 0.004 * Math.sin(y * 70 + a * 3) * c01(1 - Math.abs(y - 0.05) * 9);
      d = S.smin(d, S.cone(x, y, z, 0, T * 0.84, -0.012, 0, T + 0.11, -0.004, 0.1, 0.082), 0.03);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.9, 0.006, 0, T + 0.15, 0.01, 0.058, 0.062), 0.01);
      // the lapels and the lapped front
      for (const s of [-1, 1]) d = S.smin(d, S.smax(trunk(x, y, z) - 0.034, S.box(x, y, z, s * 0.055, T * 0.72, 0.1, 0.048, T * 0.2, 0.06, 0.01), 0.006), 0.006);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.03, Math.abs(x - 0.018) - 0.014, 0.004), 0.004);
      d = S.smax(d, -S.box(x, y, z, 0, T * 0.5, -0.135, 0.003, T * 0.5, 0.01, 0.002), 0.003);
      return d;
    };
    Gm.coat = sculpt(coatFn, [-0.3, -0.12, -0.2], [0.3, T + 0.17, 0.22], 0.0171, wool(3, P.hipY + P.spY), 6);
    Gm.belt = sculpt((x, y, z) => {
      const t = trunk(x, y, z);
      let d = S.smax(t - 0.036, Math.abs(y - 0.05) - 0.026, 0.004);
      // the strap of the spade: from the left shoulder down across to the right hip
      const sx = lerp(0.13, -0.17, c01((T * 0.95 - y) / (T * 0.95)));
      d = S.smin(d, S.smax(t - 0.034, Math.abs(x - sx) - 0.022, 0.004), 0.006);
      d = S.smin(d, S.box(x, y, z, 0.0, 0.05, 0.123, 0.026, 0.026, 0.008, 0.004), 0.004);
      // the buttons down the lapped front
      for (let i = 0; i < 4; i++) d = S.smin(d, S.sph(x, y, z, 0.03, T * (0.25 + i * 0.16), 0.112 + 0.015 * Math.sin(i * 0.9 + 0.4), 0.011), 0.002);
      return d;
    }, [-0.3, -0.06, -0.2], [0.3, T + 0.05, 0.2], 0.011, hue(BOOTC, 0.25, 20, 5), 8);
    Gm.buckle = paint(xf(new THREE.TorusGeometry(0.019, 0.0045, 4, 10), [0.0, 0.05, 0.133], [0, 0, 0], [1, 0.8, 1]), hue([0.42, 0.38, 0.32], 0.2, 30, 2));
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.03, [-0.24, -0.2, -0.2], [0.24, 0.22, 0.2], 0.0171, wool(4, P.hipY), 6);
    // the coat's skirts, from the belt to below the knee in four: lapped over before, split behind; heavy folds
    const skirt = (a0, a1, seed) => paint(sheet((u, v, o) => {
      const a = lerp(a0, a1, u), r = lerp(0.168, 0.25, Math.pow(v, 0.85)) + 0.016 * Math.sin(a * 8 + seed) * v + 0.02 * v * vn(a * 3 + seed, v * 2, 1);
      o[0] = Math.sin(a) * r * 1.12; o[1] = lerp(0.1, -0.5 + 0.03 * Math.sin(a * 3 + seed), v); o[2] = Math.cos(a) * r * 0.9;
    }, 10, 8, 0.018), (x, y, z, nx, ny, nz, o) => { wool(seed, P.hipY)(x, y, z, nx, ny, nz, o); const k = 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 8 + seed)); o[0] *= k; o[1] *= k; o[2] *= k; }, 6);
    Gm.skirtFR = skirt(-0.05, -1.55, 1); Gm.skirtFL = skirt(1.62, 0.12, 2); Gm.skirtBR = skirt(-1.52, -3.08, 3); Gm.skirtBL = skirt(3.1, 1.5, 4);
    // the sleeves, thick, creased in the crook of the arm, their cuffs turned back; the gloved hands; the trousers and the boots
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeveU = sculpt((x, y, z) => ua(x, y, z) - 0.022 - 0.003 * Math.sin(y * 55 + z * 20) - 0.004 * c01((y + P.A1 - 0.08) * -12) * Math.sin(Math.atan2(x, z) * 5), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.1, 0.11], 0.0146, wool(5, P.hipY + 0.5), 6);
    Gm.sleeveF = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.02 - 0.003 * Math.sin(y * 50 + x * 30); d = S.smin(d, S.cone(x, y, z, 0, -P.A2 + 0.085, 0, 0, -P.A2 + 0.03, 0, 0.048, 0.054), 0.01); d = S.smax(d, -S.cone(x, y, z, 0, -P.A2 + 0.06, 0, 0, -P.A2 + 0.02, 0, 0.03, 0.04), 0.004); return S.smax(d, -(y + P.A2 - 0.03), 0.004); }, [-0.1, -P.A2 - 0.04, -0.1], [0.1, 0.07, 0.1], 0.0134, wool(6, P.hipY + 0.3), 6);
    Gm.handR = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.2, -0.07], [0.09, 0.03, 0.08], 0.0067, hue([0.2, 0.16, 0.12], 0.25, 40, 7), 16);
    Gm.handL = flipX(Gm.handR);
    const th = thighFn(P), sh = shinFn(P);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.014 - 0.002 * Math.sin(y * 40 + x * 20), [-0.12, -P.L1 - 0.08, -0.12], [0.12, 0.07, 0.12], 0.0171, hue([0.18, 0.17, 0.155], 0.2, 14, 8, mud(P.hipY, 0.6)), 6);
    Gm.boot = sculpt((x, y, z) => {
      let d = sh(x, y, z) - 0.02 - 0.004 * Math.max(0, Math.sin(y * 45)) * c01((-y - P.L2 * 0.6) * 8);
      d = S.smax(d, y + 0.1, 0.01);
      d = S.smin(d, S.cone(x, y, z, 0, -0.09, 0.004, 0, -0.15, 0.006, 0.06, 0.057), 0.012);
      d = S.smin(d, S.cap(x, y, z, 0, 0.03, 0.0, 0, -0.12, 0.0, 0.058), 0.02);
      return d;
    }, [-0.1, -P.L2 - 0.03, -0.1], [0.1, 0.1, 0.1], 0.0146, (x, y, z, nx, ny, nz, o) => { const top = y > -0.13; hue(top ? [0.18, 0.17, 0.155] : BOOTC, 0.25, 18, 9, (x2, y2, z2, n) => (-y2 - P.L2 * 0.5) * 2.2 + (n - 0.5))(x, y, z, nx, ny, nz, o); }, 7);
    Gm.foot = sculpt((x, y, z) => footFn(P, false)(x, y, z) - 0.012, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.24], 0.011, hue(BOOTC, 0.25, 18, 10, (x2, y2, z2, n) => 0.5 + (n - 0.5) * 0.6 - (y2 + P.ank) * 4), 8);
    // the head: a thin face, the eyes deep; a scarf up over the mouth; a slouch hat, its crown pinched and dented, its brim down at the front
    const hd = headFn(P, { gaunt: 0.7 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.14], 0.0085, (x, y, z, nx, ny, nz, o) => {
      deadSkin(SKIND, 3)(x, y, z, nx, ny, nz, o);
      const st = y < 0.15 && y > 0.07 ? 0.75 + 0.25 * vn(x * 300, y * 300, z * 300) : 1; o[0] *= st; o[1] *= st; o[2] *= st;
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.45; o[1] *= 0.42; o[2] *= 0.42; }
    }, 12);
    Gm.scarf = sculpt((x, y, z) => {
      let d = S.cap(x, y, z, 0, -0.02, -0.01, 0, 0.06, 0.0, 0.076);
      d = S.smin(d, S.ell(x, y, z, 0, 0.11, 0.035, 0.074, 0.06, 0.082), 0.03);
      d = S.smax(d, y - 0.15 - 0.004 * Math.sin(x * 60), 0.006);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.2, -0.016, 0.07, 0.085, 0.09), 0.01);
      d += 0.003 * Math.sin(Math.atan2(x, z) * 10 + y * 40);
      return d;
    }, [-0.1, -0.05, -0.1], [0.1, 0.17, 0.13], 0.0098, hue(SCARFC, 0.22, 26, 11), 10);
    Gm.hat = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.262, -0.014, 0.082, 0.078, 0.098);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.35, -0.014, 0.018, 0.04, 0.08), 0.02);
      for (const s of [-1, 1]) d = S.smax(d, -S.ell(x, y, z, s * 0.07, 0.31, 0.06, 0.03, 0.04, 0.03), 0.02);
      d = S.smax(d, 0.212 - y, 0.004);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.23, -0.014, 0.086, 0.019, 0.102), 0.215 - y, 0.003), 0.004);
      return d;
    }, [-0.11, 0.2, -0.13], [0.11, 0.35, 0.11], 0.0092, (x, y, z, nx, ny, nz, o) => { hue(HATC, 0.2, 18, 12)(x, y, z, nx, ny, nz, o); if (y < 0.245) { o[0] *= 0.6; o[1] *= 0.55; o[2] *= 0.52; } }, 8);
    Gm.brim = paint(sheet((u, v, o) => {
      const a = u * PI * 2, r = lerp(0.084, 0.19 + 0.012 * Math.cos(a), v), droop = v * v * (0.02 + 0.03 * Math.cos(a) - 0.03 * Math.cos(a * 2)) + 0.005 * Math.sin(a * 5) * v;
      o[0] = Math.sin(a) * r; o[1] = 0.216 - droop; o[2] = Math.cos(a) * r * 1.08 - 0.014;
    }, 24, 3, 0.007, true), hue(HATC, 0.22, 16, 13), 8);
    Gm.haft = paint(cmerge([xf(new THREE.CylinderGeometry(0.018, 0.016, 0.98, 7, 1), [0, -0.52, 0]), xf(new THREE.TorusGeometry(0.05, 0.012, 5, 9, PI), [0, -0.04, 0], [PI, 0, 0]), xf(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 6), [0, 0.01, 0], [0, 0, PI / 2])]), hue([0.42, 0.33, 0.24], 0.25, 9, 14), 5);
    Gm.blade = paint(cmerge([sheet((u, v, o) => { const x = (u - 0.5) * 0.2 * (1 - 0.15 * v * v), y = -1.0 - v * 0.27 - 0.03 * Math.pow(Math.abs(u - 0.5) * 2, 3) * v; o[0] = x; o[1] = y; o[2] = 0.02 * (1 - Math.pow((u - 0.5) * 2, 2)); }, 8, 5, 0.006), xf(new THREE.CylinderGeometry(0.02, 0.026, 0.1, 7, 1), [0, -0.98, 0.008])]), (x, y, z, nx, ny, nz, o) => { const e = c01((-y - 1.2) * 14); hue([0.24, 0.22, 0.2], 0.3, 22, 15)(x, y, z, nx, ny, nz, o); o[0] = lerp(o[0], 0.5, e); o[1] = lerp(o[1], 0.47, e); o[2] = lerp(o[2], 0.43, e); }, 10);
    Gm.clod = sculpt((x, y, z) => S.ell(x, y, z, 0, 0, 0, 0.08, 0.03, 0.1) + 0.012 * fbm(x * 40, y * 40, z * 40), [-0.1, -0.05, -0.12], [0.1, 0.06, 0.12], 0.011, hue([0.21, 0.16, 0.11], 0.3, 30, 16), 10);
    return Gm;
  });
  // the lantern: an iron box with four panes, a pitched cap with a ring, a bail to carry it by; a flame in it. Its origin: the bail's top
  const lanternGeo = () => gk('lantern', () => {
    const w = GX().wareGeo && GX().wareGeo('revive'), o = { iron: [], glass: null };
    if (w) for (const q of w) { if (q.m === 'iron') o.iron.push(q.g.clone()); else o.glass = q.g.clone(); }
    o.iron.push(xf(new THREE.TorusGeometry(0.075, 0.006, 4, 12, PI), [0, 0.27, 0], [0, PI / 2, 0]));
    const iron = paint(cmerge(o.iron.map((g) => xf(g, [0, -0.345, 0]))), hue([0.2, 0.17, 0.14], 0.35, 25, 17), 12);
    const glass = o.glass ? paint(xf(o.glass, [0, -0.345, 0]), (x, y, z, nx, ny, nz, q) => { q[0] = 1; q[1] = 0.78; q[2] = 0.5; }) : null;
    const flame = paint(cmerge([xf(new THREE.SphereGeometry(0.03, 8, 6), [0, -0.345, 0], null, [0.8, 1.2, 0.8]), xf(new THREE.ConeGeometry(0.022, 0.07, 8), [0, -0.285, 0])]), (x, y, z, nx, ny, nz, q) => { q[0] = 1; q[1] = 0.85; q[2] = 0.55; });
    return { iron, glass, flame };
  });
  const glowMat = (M, k) => { const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa050, emissiveIntensity: k, vertexColors: true, roughness: 0.4 }); M.all.push(m); return m; };
  function lanternOn(parent, mats) {
    const LG = lanternGeo(), g = joint(parent, 0, 0, 0);
    put(g, LG.iron, mats.iron);
    const gl = LG.glass ? put(g, LG.glass, mats.glass) : null, fl = put(g, LG.flame, mats.flame);
    return { g, gl, fl };
  }

  B.digger = function (root, M) {
    const P = PD, Gm = diggerGeo(), J = skeleton(root, P);
    const skin = coat(M.skin, 'skin', { roughness: 0.75 }), wool = mkMat(M, { roughness: 1 }, 'wool'), wovenS = mkMat(M, { roughness: 1 }, 'wool');
    const hide = mkMat(M, { roughness: 0.8 }, 'leather'), iron = mkMat(M, { roughness: 0.6, metalness: 0.6 }, 'steel'), wood = mkMat(M, { roughness: 0.8 }, 'walnut');
    const glass = glowMat(M, 1.6), flame = glowMat(M, 3.2);
    const { hips, spine, head, arms, L } = J, T = P.T, hy0 = P.hipY;
    put(spine, Gm.coat, wool); put(spine, Gm.belt, hide); put(spine, Gm.buckle, iron); put(hips, Gm.seat, wool);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['skirt' + k], wovenS); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.sleeveU : flipU(Gm.sleeveU, 'dsu'), wool); put(A.el, A.s < 0 ? Gm.sleeveF : flipU(Gm.sleeveF, 'dsf'), wool); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, hide); }
    for (const l of L) { put(l.hip, Gm.thigh, wool); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.scarf, wool); put(head, Gm.hat, wool); put(head, Gm.brim, wovenS);
    for (const s of [-1, 1]) { const e = EYE(1); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.004, 0, 0, 0, 0.0085); }
    // the lantern, hung from the left hand's grip; the spade across the back, its blade up behind the right shoulder (and a second
    // one, in the hands while it digs)
    const lh = joint(arms[1].hand, -0.012, -P.gripY, 0), lant = lanternOn(lh, { iron, glass, flame });
    const back = joint(spine, 0.17, -0.24, -0.215); _d.set(-0.4, 1.06, -0.02).normalize(); back.quaternion.setFromUnitVectors(_y.set(0, -1, 0), _d); back.rotateY(0.3);
    put(back, Gm.haft, wood); put(back, Gm.blade, iron);
    const spade = joint(spine, 0, 0, 0); put(spade, Gm.haft, wood); put(spade, Gm.blade, iron); const clod = put(spade, Gm.clod, hide, 0, -1.16, 0.05); clod.visible = false; spade.visible = false;
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, swing: 0, swv: 0, lit: 1, gone: 0, lo: 0 };
    const fa = { vy: 0, blood: 0x3a1a12 };
    const pole = V(), dir = V(), tg = V(), tg2 = V(), bp = V();
    const hang = (g, A, tilt, yaw) => { _q.copy(hips.quaternion).multiply(spine.quaternion).multiply(A.sh.quaternion).multiply(A.el.quaternion).multiply(A.hand.quaternion).invert(); _ex.set(tilt, yaw, 0, 'YXZ'); _q2.setFromEuler(_ex); g.quaternion.copy(_q).multiply(_q2); };
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const far = st.far, near = 1 - far;
      // the throw: the arm up (0..0.3 of the wind), the lantern whirled over the head, let go (sT 0), followed through
      const thr = far ? (ph === 1 ? seg(w, 0, 0.3) : ph === 2 ? 1 - seg(st.sT, 0.05, 0.4) : 0) : 0;
      const rel = far && ph === 2 ? seg(st.sT, 0, 0.12) * (1 - seg(st.sT, 0.35, 0.8)) : far && ph === 3 ? 0 : 0;
      // the dirt: over the shoulder for the spade (0..0.3), down to dig (..0.85), held; flung up and across; and back over the shoulder
      const grab = near && ph === 1 ? seg(w, 0, 0.3) : 0, dig = near && ph === 1 ? seg(w, 0.25, 0.8) : near && ph === 2 ? 1 : near && ph === 3 ? c01(a.atk * 1.6) : 0;
      const fling = near && (ph === 2 || ph === 3) ? (ph === 2 ? seg(st.sT, 0, 0.18) : 1) : 0;
      const busy = Math.max(thr, rel, dig);
      // the body: stooped, lower as it digs, back as the lantern goes round, into the throw
      const sw = gait(wk, 0.6 * mv * (1 - busy), 0.1);
      const bob = Math.cos(wk * 2) * 0.016 * mv;
      const hy = hy0 - 0.02 - 0.13 * dig * (1 - fling * 0.7) - 0.05 * rel + bob - fl * 0.03 + Math.sin(t * 1.3) * 0.004;
      hips.position.set(0, hy, -0.04 * dig);
      hips.rotation.set(0, Math.sin(wk) * 0.08 * mv - 0.4 * dig * (1 - fling) + 0.45 * fling * dig + 0.2 * thr - 0.3 * rel, 0);
      spine.rotation.set(0.22 + 0.06 * mv + 0.5 * dig * (1 - fling * 0.8) - 0.2 * thr + 0.38 * rel - fl * 0.35 + Math.sin(t * 1.3) * 0.012, -Math.sin(wk) * 0.06 * mv + (ph === 1 && far ? 0.12 * Math.sin(Math.max(0, w - 0.25) * 9.5) : 0), 0);
      head.rotation.set(-0.18 - 0.25 * dig * (1 - fling) + 0.12 * thr - 0.1 * rel - fl * 0.3 + Math.sin(t * 0.7) * 0.05 * (1 - mv), Math.sin(t * 0.43) * 0.35 * (1 - mv) * (1 - busy), 0);
      // the legs: the stance opened to dig and to throw
      const wide = Math.max(dig, thr * 0.6, rel);
      step(L[0], P, hy, sw[0] - 0.2 * wide, sw[1], sw[2], -0.05 * wide);
      step(L[1], P, hy, sw[3] + 0.22 * wide, sw[4], sw[5], 0.05 * wide);
      // the skirts ride the thighs
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.85, 0, 0.02); sk.FR.rotation.set(Math.min(0, rt) * 0.85, 0, -0.02);
      sk.BL.rotation.set(Math.max(0, lt) * 0.7 - 0.03, 0, 0.02); sk.BR.rotation.set(Math.max(0, rt) * 0.7 - 0.03, 0, -0.02);
      const R = arms[0], Lf = arms[1];
      lant.g.visible = st.lit > 0.01;
      // the left arm and the lantern: carried low before it, swinging as it walks; up and round over the head; thrown
      if (thr > 0 || rel > 0) {
        const spin = ph === 1 ? Math.max(0, w - 0.25) * 9.5 : 6.2, up = thr, r0 = 0.2 * up;
        tg.set(0.16 * (1 - up) + Math.cos(spin + 1) * r0, lerp(T * 0.2, T + 0.36, up), lerp(0.2, 0.0, up) + Math.sin(spin + 1) * r0);
        if (rel > 0) tg.lerp(tg2.set(0.0, T * 0.55, 0.58), rel);
        reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.7, -0.3, -0.5), null, 0);
        hang(lant.g, Lf, ph === 1 ? 1.15 * seg(w, 0.25, 0.5) : 0.2, ph === 1 ? -spin - 1 : 0);
      } else {
        hangAt(J, Lf, 0.5, tg); tg.x += 0.04; tg.z += 0.16 + 0.04 * mv; tg.y += 0.12;
        if (dig > 0) tg.lerp(tg2.set(0.05, -0.1, 0.42), dig * 0.6);
        reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.5, -0.3, -0.7), null, 0);
        const sv = -Math.sin(wk) * 0.22 * mv;
        st.swv += ((sv - st.swing) * 30 - st.swv * 3) * dt; st.swing += st.swv * dt; if (!dt) st.swing = sv;
        hang(lant.g, Lf, st.swing, 0);
      }
      // the right arm: on the spade (planted, or shouldered; then on the haft with the left to dig)
      const onBack = !(near && (ph === 1 ? w > 0.28 : ph === 2 || (ph === 3 && a.atk > 0.3)));
      spade.visible = true; back.visible = false;
      if (onBack) {
        // the spade in the right hand: standing, planted before him with the hand on its top; walking, throwing, about to dig,
        // shouldered, the haft over the right shoulder and the blade up behind it
        const sh = c01(Math.max(mv * 2.5, thr * 3, rel * 3, near && (ph === 1 || ph === 3) ? 1 : 0));
        bp.set(-0.3, 0.01, 0.6); tg.set(-0.23, hy + 0.27, 0.27); dir.copy(tg).sub(bp).normalize(); tg.copy(bp).addScaledVector(dir, SPL - 0.02);
        toSpine(J, tg); toSpine(J, bp); dir.copy(bp).sub(tg).normalize();
        tg2.set(-0.13, T * 0.42 + Math.sin(wk * 2) * 0.012 * mv, 0.27); _w.set(-0.19, T + 0.09, -0.02).sub(tg2).normalize();
        tg.lerp(tg2, sh); dir.lerp(_w, sh).normalize();
        spade.position.copy(tg); spade.quaternion.setFromUnitVectors(_y.set(0, -1, 0), dir);
        reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.8, -0.3 + 0.2 * sh, -0.5), _w.copy(dir), 0);
        clod.visible = false;
      } else {
        // the spade: its blade in the ground before and to the right, then swept up and across to the left, the dirt thrown
        const f = fling;
        bp.set(lerp(-0.22, 0.42, f), lerp(0.03, hy0 + T * 0.65, f), lerp(0.72, 0.6, f));
        tg.set(lerp(-0.28, -0.24, f), lerp(hy - 0.02, hy + 0.08, f), lerp(-0.12, 0.05, f));
        dir.copy(tg).sub(bp).normalize(); tg.copy(bp).addScaledVector(dir, SPL - 0.02);
        toSpine(J, tg); toSpine(J, bp); dir.copy(bp).sub(tg).normalize();
        spade.position.copy(tg); spade.quaternion.setFromUnitVectors(_y.set(0, -1, 0), dir);
        reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.8, -0.2, -0.4), _w.copy(dir), 0);
        tg.addScaledVector(dir, 0.5); reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.8, -0.3, -0.2), _w.copy(dir), 0);
        clod.visible = (ph === 1 && w > 0.7) || (ph === 2 && st.sT < 0.09);
      }
      // the lantern's light: gone with the throw, lit again a while after
      if (far && ph === 2) { st.gone = 1; st.lo = 0; }
      if (st.gone && ph !== 2) st.lo += dt;
      if (st.gone && st.lo > 1.2) st.gone = 0;
      st.lit = st.gone ? 0 : damp(st.lit, 1, 2.5, dt);
      lant.fl.scale.setScalar(Math.max(0.01, st.lit * (0.9 + 0.12 * Math.sin(t * 23) + 0.06 * Math.sin(t * 37))));
      glass.emissiveIntensity = 1.6 * st.lit; flame.emissiveIntensity = 3.2 * st.lit;
    }
    function die(k) {
      // falls back: the knees go, he sits, then over on his back, the arms flung out
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.25, 0.85);
      root.rotation.set(-k2 * PI * 0.48, 0, 0); root.position.set(0, k2 * 0.16, -k2 * 0.25);
      const hy = lerp(hy0, hy0 - 0.35, k1) + k2 * 0.3;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.2, -0.3, k1) + k2 * 0.25, 0, 0); head.rotation.set(-0.4 * k1 + 0.5 * k2, 0.3 * k2, 0);
      step(L[0], P, hy, lerp(0, 0.25, k1), 0, 0, 0); step(L[1], P, hy, lerp(0, 0.1, k1), 0, 0, 0);
      if (k2 > 0) { L[0].hip.rotation.x *= 1 - k2 * 0.7; L[0].kn.rotation.x *= 1 - k2 * 0.6; L[1].hip.rotation.x *= 1 - k2 * 0.4; L[1].kn.rotation.x *= 1 - k2 * 0.3; }
      for (const A of arms) { A.sh.rotation.set(-0.6 * k1 - 1.6 * k2, 0, A.s * (0.2 + 0.9 * k2)); A.el.rotation.set(-0.5 * k1 + 0.3 * k2, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      hang(lant.g, arms[1], 0, 0);
      spade.visible = false; back.visible = true;
    }
    const model = {
      J, h: P.hipY + P.spY + T + 0.3, r: 0.42, fa, core: { r: 0.2, o: V(0, P.hipY + 0.25, 0) },
      hits: [{ n: head, r: 0.11, part: 'head', o: V(0, 0.18, 0.01) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.5, 0) }, { n: hips, r: 0.19, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.16, -0.16], backY: T * 0.6 },
      mats: [wool, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, phase(st, a, dt, 0.72, nearPlayer(root, 4.8)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- a chain (links laid along a line; one draw however long it runs)
  const UPY = V(0, 1, 0), ONE = V(1, 1, 1), _q3 = new THREE.Quaternion(), _a = V(), _b = V(), LP = 0.056;
  const linkGeo = () => gk('link', () => paint(xf(new THREE.TorusGeometry(0.024, 0.0075, 3, 6), [0, 0, 0], [0, 0, 0], [1, 1.45, 1]), hue([0.24, 0.22, 0.2], 0.35, 60, 21), 30));
  function chainOn(parent, mat, max) { const im = new THREE.InstancedMesh(linkGeo(), mat, max); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.userData.max = max; parent.add(im); return im; }
  // along the points (the parent's space) from link k on; returns the next free link
  function layChain(im, pts, n, k) {
    let carry = 0;
    for (let i = 0; i + 1 < n; i++) {
      const a = pts[i], b = pts[i + 1]; _d.subVectors(b, a); const L = _d.length(); if (L < 1e-4) continue; _d.divideScalar(L);
      _q.setFromUnitVectors(UPY, _d);
      let s = carry;
      for (; s < L && k < im.userData.max; s += LP) { _p.copy(a).addScaledVector(_d, s); _q2.setFromAxisAngle(UPY, k & 1 ? PI / 2 : 0); _q3.copy(_q).multiply(_q2); _m.compose(_p, _q3, ONE); im.setMatrixAt(k++, _m); }
      carry = s - L;
    }
    return k;
  }
  const endChain = (im, k) => { im.count = k; im.instanceMatrix.needsUpdate = true; };
  // a slack run from a to b (sagging by sag, never below the floor at fy): n points into out from i
  function sag(a, b, s, fy, out, i, n) {
    for (let j = 0; j < n; j++) { const u = j / (n - 1), o = out[i + j]; o.copy(a).lerp(b, u); o.y -= Math.sin(u * PI) * s; if (o.y < fy) o.y = fy; }
    return i + n;
  }
  const PTS = []; for (let i = 0; i < 40; i++) PTS.push(V());
  // a point of a joint in the root's space
  const _wm = new THREE.Matrix4();
  function inRoot(root, j, x, y, z, out) { root.updateWorldMatrix(true, false); j.updateWorldMatrix(false, false); out.set(x, y, z).applyMatrix4(j.matrixWorld); _wm.copy(root.matrixWorld).invert(); return out.applyMatrix4(_wm); }
  // fix the joints' matrices from the root down (the chain is laid from where the hands are this frame)
  const settle = (root) => root.updateMatrixWorld(true);
  // a point on the floor where the body lies (its parent's space, as if not turned) in the root's space while it falls
  function unturned(root, x, y, z, out) { root.updateMatrix(); _wm.copy(root.matrix).invert(); const k = root.scale.x; return out.set(x * k, y * k, z * k).applyMatrix4(_wm); }

  // ---------------------------------------------------------------- 人喰いの村人
  X.PLANCOL.ghoulv = { skin: '#6e695c', sec: '#4a3a2a', rough: 0.85, blood: 0x4a3a20, tex: 'skin' };
  const PG_ = { hipY: 0.88, hipX: 0.085, L1: 0.41, L2: 0.4, ank: 0.07, spY: 0.1, T: 0.46, shX: 0.165, A1: 0.355, A2: 0.325, g: 0.76, gn: 0.72, hs: 1.22, fing: 1.22, hd: 0.97, gripY: 0.105 };
  const GSKIN = [0.5, 0.5, 0.42], SMOCK = [0.42, 0.38, 0.3], BREECH = [0.26, 0.22, 0.17];
  const RAKE = 1.9;
  const ghoulGeo = () => gk('ghoulv', () => {
    const P = PG_, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    const dirt = (y0) => (x, y, z, n) => (0.45 - (y + y0)) * 2.2 + (n - 0.5) * 0.9;
    // the bare trunk: the ribs standing out, the belly fallen in
    Gm.trunk = sculpt((x, y, z) => {
      let d = trunk(x, y, z);
      const rib = Math.sin((y - T * 0.3) * 62) * c01(1 - Math.abs(y - T * 0.6) / (T * 0.3)) * c01(Math.abs(x) * 9 - 0.2);
      d += 0.0035 * rib;
      d = S.smax(d, -S.ell(x, y, z, 0, T * 0.2, 0.11, 0.09, 0.07, 0.03), 0.02);
      return d;
    }, [-0.25, -0.12, -0.16], [0.25, T + 0.08, 0.17], 0.0135, deadSkin(GSKIN, 1), 9);
    // the smock: off the left shoulder, rent and holed; a noose of rope still about the neck
    Gm.smock = sculpt((x, y, z) => {
      let d = trunk(x, y, z) - 0.014 - 0.003 * Math.sin(Math.atan2(x, z) * 6 + y * 14);
      const edge = y - (T * 0.95 - (x + 0.1) * 1.4);
      d = S.smax(d, edge, 0.01);
      d = S.smax(d, (fbm(x * 16 + 3, y * 16, z * 16) - 0.66) * 0.06, 0.004);
      return S.smax(d, -0.06 - y, 0.01);
    }, [-0.26, -0.1, -0.17], [0.26, T + 0.06, 0.18], 0.012, hue(SMOCK, 0.22, 16, 2, (x, y, z, n) => 0.25 + (n - 0.5) * 0.8), 6);
    Gm.rope = sculpt((x, y, z) => {
      let d = S.tor(x, y, z, 0, T + 0.02, 0.01, 0.1, 0.995, 0.0, 0.062, 0.012);
      d = S.smin(d, S.cap(x, y, z, 0.03, T + 0.0, 0.06, 0.05, T - 0.16, 0.08, 0.01), 0.01);
      return d + 0.002 * Math.sin(Math.atan2(x, z) * 20 + y * 80);
    }, [-0.1, T - 0.2, -0.1], [0.1, T + 0.1, 0.12], 0.0055, hue([0.38, 0.32, 0.22], 0.25, 50, 3), 12);
    Gm.seat = sculpt((x, y, z) => S.smin(pelvisFn(P)(x, y, z) - 0.016, S.tor(x, y, z, 0, 0.07, 0.0, 0, 1, 0, P.hipX * 1.75 + 0.03, 0.012), 0.01), [-0.22, -0.18, -0.18], [0.22, 0.2, 0.18], 0.016, hue(BREECH, 0.2, 14, 4), 6);
    // the smock's skirt, in four rags to the middle of the thigh
    const rag = (a0, a1, seed) => paint(sheet((u, v, o) => {
      const a = lerp(a0, a1, u), cut = 0.75 + 0.25 * vn(u * 5 + seed, seed, 2), vv = v * cut, r = lerp(0.15, 0.2, vv) + 0.012 * Math.sin(a * 7 + seed) * vv;
      o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.12, -0.3, vv); o[2] = Math.cos(a) * r * 0.9;
    }, 8, 5, 0.008), hue(SMOCK, 0.25, 16, seed, (x, y, z, n) => 0.1 - y * 1.2 + (n - 0.5)), 6);
    Gm.ragFR = rag(-0.05, -1.6, 1); Gm.ragFL = rag(1.6, 0.05, 2); Gm.ragBR = rag(-1.55, -3.1, 3); Gm.ragBL = rag(3.1, 1.55, 4);
    // long bare arms, all sinew; big hands, the nails black and long
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.upper = sculpt(ua, [-0.1, -P.A1 - 0.06, -0.1], [0.1, 0.1, 0.1], 0.01, deadSkin(GSKIN, 5), 9);
    Gm.fore = sculpt((x, y, z) => fa(x, y, z) - 0.0015 * Math.sin(Math.atan2(x, z) * 5 + y * 10), [-0.08, -P.A2 - 0.03, -0.08], [0.08, 0.06, 0.08], 0.009, deadSkin(GSKIN, 6), 9);
    const nails = (curl, g) => { const tp = tips(P, curl); const o = []; for (const q of tp) o.push(xf(new THREE.ConeGeometry(0.007, 0.03, 5), [q[0], q[1], q[2]], [0, 0, PI + q[3]])); return paint(cmerge(o), (x, y, z, nx, ny, nz, c) => { c[0] = 0.08; c[1] = 0.07; c[2] = 0.06; }); };
    Gm.handG = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.07, -0.25, -0.08], [0.11, 0.03, 0.1], 0.007, deadSkin(GSKIN, 7), 16);
    Gm.nailG = nails(HAND.grip);
    Gm.handC = sculpt(handFn(P, HAND.claw, [0.4, 0.3]), [-0.07, -0.27, -0.08], [0.11, 0.03, 0.1], 0.007, deadSkin(GSKIN, 8), 16);
    Gm.nailC = flipX(nails(HAND.claw)); Gm.handC = flipX(Gm.handC);
    // breeches to the knee, tied there; bare shins wound with rags; bare feet
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, true);
    Gm.thigh = sculpt((x, y, z) => S.smin(th(x, y, z) - 0.012 - 0.002 * Math.sin(y * 40 + x * 30), S.tor(x, y, z, 0, -P.L1 + 0.04, 0.008, 0, 1, 0, 0.056, 0.008), 0.006), [-0.11, -P.L1 - 0.07, -0.11], [0.11, 0.07, 0.11], 0.012, hue(BREECH, 0.22, 14, 9, (x, y, z, n) => (-y - 0.25) * 2 + (n - 0.5)), 6);
    Gm.shin = sculpt(sh, [-0.08, -P.L2 - 0.04, -0.09], [0.08, 0.06, 0.08], 0.01, (x, y, z, nx, ny, nz, o) => { deadSkin(GSKIN, 10)(x, y, z, nx, ny, nz, o); const d = c01((-y - P.L2 * 0.4) * 4); o[0] = lerp(o[0], MUD[0], d * 0.8); o[1] = lerp(o[1], MUD[1], d * 0.8); o[2] = lerp(o[2], MUD[2], d * 0.8); }, 9);
    Gm.wrap = sculpt((x, y, z) => { const d = sh(x, y, z) - 0.008; return S.smax(d, Math.abs(y + P.L2 * 0.55) - 0.07 - 0.02 * Math.sin(Math.atan2(x, z) + 1), 0.006) + 0.002 * Math.sin(y * 120 + Math.atan2(x, z) * 2); }, [-0.08, -P.L2 - 0.02, -0.09], [0.08, 0.0, 0.08], 0.008, hue([0.3, 0.26, 0.2], 0.3, 30, 11), 8);
    Gm.foot = sculpt(ft, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.22], 0.0085, (x, y, z, nx, ny, nz, o) => { deadSkin(GSKIN, 12)(x, y, z, nx, ny, nz, o); o[0] = lerp(o[0], MUD[0], 0.6); o[1] = lerp(o[1], MUD[1], 0.6); o[2] = lerp(o[2], MUD[2], 0.6); }, 10);
    // the head: bald and blotched, the cheeks fallen in, the jaw hanging too far open; teeth
    const hd = headFn(P, { gaunt: 1, gape: 1 });
    Gm.head = sculpt(hd, [-0.1, -0.07, -0.13], [0.1, 0.3, 0.14], 0.0078, (x, y, z, nx, ny, nz, o) => {
      deadSkin(GSKIN, 13)(x, y, z, nx, ny, nz, o);
      const b = fbm(x * 18 + 2, y * 18, z * 18); if (b > 0.58 && y > 0.18) { o[0] *= 0.7; o[1] *= 0.65; o[2] *= 0.62; }
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.4; o[1] *= 0.38; o[2] *= 0.38; }
      if (Math.abs(x) < 0.024 && y > 0.08 && y < 0.115 && z > 0.06) { o[0] *= 0.25; o[1] *= 0.2; o[2] *= 0.2; }
    }, 12);
    const tq = []; for (let i = 0; i < 6; i++) { const x0 = (i - 2.5) * 0.008; tq.push(xf(new THREE.ConeGeometry(0.0045, 0.014, 4), [x0, 0.117, 0.088 - Math.abs(x0) * 0.4], [PI, 0, 0])); tq.push(xf(new THREE.ConeGeometry(0.0045, 0.013, 4), [x0, 0.089, 0.083 - Math.abs(x0) * 0.4], [0, 0, 0])); }
    Gm.teeth = paint(cmerge(tq), (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.4 * vn(x * 400, y * 400, z * 400); o[0] = 0.62 * k; o[1] = 0.56 * k; o[2] = 0.4 * k; });
    // the drag rake: a long ash haft, an iron head with four tines bent down like fingers (its origin at the head; the haft up +y to RAKE)
    const tines = []; for (let i = 0; i < 4; i++) { const x0 = (i - 1.5) * 0.06, pts = [V(x0, 0, 0), V(x0, -0.005, -0.07), V(x0, 0.02, -0.14), V(x0, 0.055, -0.175)]; tines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.0075, 4, false)); }
    tines.push(xf(new THREE.BoxGeometry(0.22, 0.022, 0.026), [0, 0, 0]), xf(new THREE.CylinderGeometry(0.022, 0.026, 0.09, 6), [0, 0.04, 0]));
    Gm.rakeIron = paint(cmerge(tines), hue([0.2, 0.17, 0.15], 0.4, 40, 14), 10);
    Gm.rakeHaft = paint(xf(new THREE.CylinderGeometry(0.018, 0.02, RAKE - 0.06, 7, 1), [0, RAKE / 2 + 0.03, 0]), hue([0.36, 0.29, 0.21], 0.3, 6, 15), 4);
    return Gm;
  });

  B.ghoulv = function (root, M) {
    const P = PG_, Gm = ghoulGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.7 }), cloth = mkMat(M, { roughness: 1 }, 'linen'), rope = mkMat(M, { roughness: 1 }, 'weave');
    const iron = mkMat(M, { roughness: 0.75, metalness: 0.5 }, 'steel'), wood = mkMat(M, { roughness: 0.85 }, 'walnut'), horn = mkMat(M, { roughness: 0.4 });
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.trunk, skin); put(spine, Gm.smock, cloth); put(spine, Gm.rope, rope); put(hips, Gm.seat, cloth);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['rag' + k], cloth); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.upper : flipU(Gm.upper, 'gu'), skin); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'gf'), skin); }
    put(arms[0].hand, Gm.handG, skin); put(arms[0].hand, Gm.nailG, horn); put(arms[1].hand, Gm.handC, skin); put(arms[1].hand, Gm.nailC, horn);
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.shin, skin); put(l.kn, Gm.wrap, cloth); put(l.an, Gm.foot, skin); }
    put(head, Gm.head, skin); put(head, Gm.teeth, horn);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.006, 0, 0, 0, 0.008); }
    const rake = joint(root, 0, 0, 0); put(rake, Gm.rakeIron, iron); put(rake, Gm.rakeHaft, wood);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, air: 0, land: 9, was: 0, crouch: 0 };
    const fa = { vy: 0, blood: 0x3a2a14 };
    const pole = V(), dir = V(), tg = V(), tg2 = V(), hp = V(), bp = V();
    // the rake laid from its head (h) toward its butt end (b), the tines down; both in the root's space
    function rakeAt(h, b) { rake.position.copy(h); _y.copy(b).sub(h).normalize(); _z.set(0, 1, 0).addScaledVector(_y, -_y.y); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1); _z.normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); rake.quaternion.setFromRotationMatrix(_m); }
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const far = st.far, near = 1 - far;
      // in the air (the drop): from how fast it rises and falls
      const airNow = Math.abs(fa.vy) > 0.8 ? 1 : 0;
      if (st.air > 0.5 && !airNow && ph === 2) st.land = 0;
      st.air = damp(st.air, airNow, airNow ? 20 : 12, dt); if (st.land < 9) st.land += dt;
      if (ph !== 2 && ph !== 3) st.land = 9;
      const drop = far && ph === 1 ? seg(w, 0, 0.7) : 0, air = far && ph === 2 ? st.air : 0, land = far && (ph === 2 || ph === 3) && st.land < 0.9 ? (1 - seg(st.land, 0.35, 0.9)) * (1 - air) : 0;
      // the rake: low before it and drawn back (wind), driven out (sT 0..0.1), hooked and hauled in (..0.35)
      const cock = near && ph === 1 ? seg(w, 0, 0.8) : 0, out = near && ph === 2 ? seg(st.sT, 0, 0.09) : near && ph === 3 ? 0 : 0, haul = near && (ph === 2 || ph === 3) ? (ph === 2 ? seg(st.sT, 0.1, 0.32) : 1) : 0;
      const rk = Math.max(cock, near && (ph === 2 || ph === 3) ? (ph === 3 ? c01(a.atk * 1.5) : 1) : 0);
      const crouch = Math.max(drop, land, 0.25 * rk);
      // the body: bent double, lower to spring or to land; the head thrust up and out to look ahead
      const sw = gait(wk, 0.7 * mv * (1 - crouch) * (1 - air), 0.12);
      const bob = Math.cos(wk * 2) * 0.025 * mv;
      let hy = hy0 - 0.06 - 0.42 * drop - 0.38 * land - 0.1 * rk + 0.05 * out + bob - fl * 0.04 + Math.sin(t * 1.7) * 0.006;
      if (air > 0) hy = lerp(hy, hy0 - 0.12, air);
      const lunge = near ? 0.35 * out * (1 - haul) + 0.1 * haul * (1 - c01(st.sT)) : 0;
      hips.position.set(0, hy, lunge - 0.08 * drop);
      hips.rotation.set(0, Math.sin(wk) * 0.12 * mv + 0.25 * rk * (1 - out), Math.sin(wk) * 0.05 * mv);
      spine.rotation.set(0.62 + 0.1 * mv + 0.35 * drop + 0.3 * land - 0.25 * air + 0.15 * rk - 0.2 * haul - fl * 0.4 + Math.sin(t * 1.7) * 0.02, -Math.sin(wk) * 0.1 * mv - 0.2 * rk * (1 - out), 0);
      head.rotation.set(-0.55 - 0.3 * drop - 0.3 * land + 0.15 * air - 0.08 * rk + fl * 0.25 + Math.sin(t * 2.3) * 0.04, Math.sin(t * 0.9) * 0.25 * (1 - mv) * (1 - crouch), Math.sin(t * 0.6) * 0.15);
      // the legs: wide and deep to spring, flung apart in the air, bent under on landing
      const wide = Math.max(drop, land, rk * 0.6);
      if (air > 0) {
        step(L[0], P, hy, -0.15, 0.25 * air, 0.4, -0.15 * air); step(L[1], P, hy, 0.12, 0.3 * air, 0.3, 0.18 * air);
      } else {
        step(L[0], P, hy, sw[0] - 0.22 * wide, sw[1], sw[2], -0.08 * wide);
        step(L[1], P, hy, sw[3] + 0.22 * wide, sw[4], sw[5], 0.08 * wide);
      }
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.9, 0, 0.03); sk.FR.rotation.set(Math.min(0, rt) * 0.9, 0, -0.03);
      sk.BL.rotation.set(Math.max(0, lt) * 0.7, 0, 0.03); sk.BR.rotation.set(Math.max(0, rt) * 0.7, 0, -0.03);
      const R = arms[0], Lf = arms[1];
      // the free (left) arm: hanging long and swinging; down to the roof's edge before it springs; out in the air; to the floor as it lands
      hangAt(J, Lf, 0.72, tg); tg.z -= Math.sin(wk) * 0.18 * mv; tg.x += 0.05;
      if (drop > 0 || land > 0) { const k = Math.max(drop, land); tg2.set(0.2, 0.02, 0.45); toSpine(J, tg2); tg.lerp(tg2, k); }
      if (air > 0) tg.lerp(tg2.set(0.55, T * 0.6, 0.1), air);
      if (rk > 0) tg.lerp(tg2.set(0.12, -0.05, 0.35), rk * 0.5);
      reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.6, 0, -0.8), null, 0.2);
      // the rake: dragged behind it, or the drawn-back strike and the haul; in the air held out wide
      if (rk > 0) {
        const d0 = lerp(0.5, -0.05, cock) + lerp(0, 1.25, out) - 1.05 * haul * (ph === 2 ? 1 : 1);
        hp.set(-0.1, 0.18 + 0.12 * cock - 0.08 * out, 0.45 + d0); bp.set(-0.22, hy - 0.05, -0.3 + d0 * 0.55);
        _d.copy(bp).sub(hp).normalize(); bp.copy(hp).addScaledVector(_d, RAKE);
      } else {
        hp.set(-0.4, 0.04, -1.25 - 0.1 * mv); bp.set(-0.24, hy - 0.08, 0.15);
        if (air > 0) { hp.lerp(tg2.set(-1.1, hy + 0.2, 0.3), air); bp.lerp(tg2.set(-0.15, hy + 0.3, -0.4), air); }
        if (drop > 0 || land > 0) { const k = Math.max(drop, land); hp.lerp(tg2.set(-0.5, 0.03, -0.9), k); bp.lerp(tg2.set(-0.25, hy + 0.05, 0.4), k); }
        _d.copy(hp).sub(bp).normalize(); hp.copy(bp).addScaledVector(_d, RAKE - 0.15); _d.negate(); bp.copy(hp).addScaledVector(_d, RAKE);
      }
      rakeAt(hp, bp);
      // the right hand near the butt, and the left on the haft too while it strikes
      _d.copy(hp).sub(bp).normalize(); tg.copy(bp).addScaledVector(_d, 0.22); toSpine(J, tg); dir.copy(_d); dirToSpine(J, dir);
      reach(R, P, tg.x, tg.y, tg.z, pole.set(-0.7, -0.2, -0.6), _w.copy(dir), 0);
      if (rk > 0) { tg.copy(bp).addScaledVector(_d, 0.85); toSpine(J, tg); const k = c01(rk * 2); _a.copy(tg); hangAt(J, Lf, 0.7, tg2); tg2.lerp(_a, k); reach(Lf, P, tg2.x, tg2.y, tg2.z, pole.set(0.7, -0.3, -0.5), k > 0.5 ? dir : null, 0); }
    }
    function die(k) {
      // the legs go; down on the knees, forward on its face, the long arms under and beside it
      const k1 = seg(k, 0, 0.3), k2 = seg(k, 0.2, 0.75);
      root.rotation.set(k2 * PI * 0.47, 0, k2 * 0.15); root.position.set(0, k2 * 0.1, k2 * 0.35);
      const hy = lerp(hy0 - 0.06, hy0 - 0.42, k1) + 0.36 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.62, 0.9, k1) * (1 - k2) + 0.05 * k2, 0, 0.1 * k2); head.rotation.set(-0.5 * (1 - k2) + 0.2 * k2, 0.9 * k2, 0);
      step(L[0], P, hy, -0.1 * k1, 0, 0.3 * k1, 0); step(L[1], P, hy, 0.05 * k1, 0, 0.3 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.8; l.kn.rotation.x *= 1 - k2 * 0.7; }
      for (const A of arms) { A.sh.rotation.set(-1.2 * k1 - 1.2 * k2, 0, A.s * (0.3 + 0.5 * k2)); A.el.rotation.set(-0.3 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      for (const q of Object.values(sk)) q.rotation.set(0, 0, 0);
      unturned(root, lerp(-0.5, -0.75, k), lerp(0.3, 0.04, k2), lerp(-0.9, 0.2, k), hp); unturned(root, lerp(-0.25, 0.9, k), lerp(hy0, 0.03, k2), lerp(0.4, 1.5, k), bp);
      _d.copy(bp).sub(hp).normalize(); bp.copy(hp).addScaledVector(_d, RAKE); rakeAt(hp, bp);
    }
    const model = {
      J, h: 1.6, r: 0.42, fa, core: { r: 0.18, o: V(0, hy0 + 0.15, 0.05) },
      hits: [{ n: head, r: 0.105, part: 'head', o: V(0, 0.17, 0.02) }, { n: spine, r: 0.19, part: 'body', o: V(0, T * 0.5, 0.02) }, { n: hips, r: 0.17, part: 'body', o: V(0, -0.06, 0) }],
      orn: { head, back: spine, backZ: [-0.12, -0.12], backY: T * 0.55 },
      mats: [cloth],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, phase(st, a, dt, 0.65, !(G.player && root.parent && G.player.pos.y < root.parent.position.y - 1.2)));
      },
      die(e) { die(c01(e.deathT / 0.9)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 牢番
  X.PLANCOL.jailer = { skin: '#6a5e52', sec: '#2a2420', rough: 0.8, blood: 0x3a1a12, tex: 'skin' };
  const PJ = { hipY: 1.0, hipX: 0.11, L1: 0.47, L2: 0.45, ank: 0.08, spY: 0.11, T: 0.54, shX: 0.235, A1: 0.34, A2: 0.29, g: 1.32, gn: 1.45, hs: 1.2, hd: 1.08, belly: 0.045, gripY: 0.105 };
  const MAILC = [0.47, 0.46, 0.44], APRON = [0.25, 0.17, 0.11], HIDE = [0.2, 0.15, 0.11], TROU = [0.17, 0.16, 0.15], BRASS = [0.62, 0.48, 0.24];
  const jailGeo = () => gk('jailer', () => {
    const P = PJ, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P), rust = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 20 + seed, y * 20, z * 20), r = c01((vn(x * 9, y * 9 + seed, z * 9) - 0.55) * 3); const k = 0.8 + 0.35 * n; o[0] = lerp(MAILC[0] * k, 0.34, r); o[1] = lerp(MAILC[1] * k, 0.2, r); o[2] = lerp(MAILC[2] * k, 0.12, r); };
    // the mail shirt over the padding; the aventail of mail about the neck and over the shoulders
    Gm.mail = sculpt((x, y, z) => trunk(x, y, z) - 0.03 - 0.003 * Math.sin(Math.atan2(x, z) * 9 + y * 20), [-0.36, -0.12, -0.24], [0.36, T + 0.1, 0.27], 0.0189, rust(1), 5);
    Gm.coif = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, T * 0.82, -0.01, 0, T + 0.09, -0.01, 0.2, 0.1);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.86, -0.01, 0.25, 0.07, 0.17), 0.05);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.8, 0.0, 0, T + 0.25, 0.0, 0.1, 0.07), 0.01);
      d = S.smax(d, y - T - 0.04 - 0.05 * c01(-z * 8), 0.01);
      return d + 0.004 * Math.sin(Math.atan2(x, z) * 12);
    }, [-0.32, T * 0.7, -0.24], [0.32, T + 0.24, 0.24], 0.0149, rust(2), 5);
    // the leather apron: a bib on the breast on a strap about the neck, its lower half on the hips; the belt, the ring of keys
    Gm.bib = sculpt((x, y, z) => {
      let d = S.smax(trunk(x, y, z) - 0.042, S.box(x, y, z, 0, T * 0.45, 0.2, 0.15 - y * 0.05, T * 0.42, 0.2, 0.02), 0.01);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.04, Math.abs(Math.abs(x) - 0.1 + (y - T) * 0.25) - 0.016, 0.004), 0.004);
      d = S.smax(d, y - T - 0.04, 0.004);
      d = S.smin(d, S.smax(trunk(x, y, z) - 0.05, Math.abs(y - 0.06) - 0.034, 0.004), 0.006);
      return d;
    }, [-0.34, -0.04, -0.26], [0.34, T + 0.08, 0.28], 0.018, (x, y, z, nx, ny, nz, o) => { const belt = Math.abs(y - 0.06) < 0.035; hue(belt ? HIDE : APRON, 0.3, 12, 3, (x2, y2, z2, n) => (n - 0.62) * 2)(x, y, z, nx, ny, nz, o); }, 7);
    Gm.apron = paint(sheet((u, v, o) => { const a = lerp(0.95, -0.95, u), r = 0.22 + 0.02 * v + 0.008 * Math.sin(u * 13); o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.05, -0.56, v); o[2] = Math.cos(a) * r * 0.85 + 0.03 * v; }, 8, 6, 0.012), hue(APRON, 0.3, 12, 4, (x, y, z, n) => (n - 0.6) * 2 - y), 7);
    // the mail's skirt to the middle of the thigh, split before and behind
    const mailSk = (a0, a1) => paint(sheet((u, v, o) => { const a = lerp(a0, a1, u), r = lerp(0.24, 0.27, v) + 0.005 * Math.sin(a * 12); o[0] = Math.sin(a) * r * 1.08; o[1] = lerp(0.12, -0.3, v) - 0.03 * v * v * (0.5 + 0.5 * Math.cos(a * 2)) - 0.012 * v * v * Math.abs(Math.sin(a * 9)); o[2] = Math.cos(a) * r * 0.86; }, 14, 5, 0.014), rust(5), 5);
    Gm.skL = mailSk(3.0, 0.15); Gm.skR = mailSk(-0.15, -3.0);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.022, [-0.3, -0.2, -0.24], [0.3, 0.24, 0.24], 0.026, hue(TROU, 0.2, 14, 6), 6);
    // the keys: a great ring, six keys of brass on it
    const ks = [xf(new THREE.TorusGeometry(0.065, 0.007, 5, 16), [0, 0, 0], [0, PI / 2, 0])];
    for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36, L0 = 0.12 + (i % 3) * 0.03, kx = Math.sin(a) * 0.065, ky = -Math.cos(a) * 0.065; const g = cmerge([xf(new THREE.TorusGeometry(0.016, 0.005, 4, 8), [0, -0.018, 0], [0, PI / 2, 0]), xf(new THREE.CylinderGeometry(0.005, 0.005, L0, 5), [0, -0.034 - L0 / 2, 0]), xf(new THREE.BoxGeometry(0.004, 0.024, 0.02), [0, -0.025 - L0, 0.012])]); ks.push(xf(g, [0, ky, kx], [a * 0.5, 0, 0])); }
    Gm.keys = paint(cmerge(ks), hue(BRASS, 0.35, 30, 7), 20);
    // the chain wound twice from the right shoulder down across to the left hip
    const lk = []; for (let r = 0; r < 1; r++) for (let i = 0; i < 36; i++) { const u = i / 36, a = u * PI * 2, cx = Math.cos(a) * (0.26 + r * 0.01), cz = Math.sin(a) * 0.21; const p = V(cx, 0, cz); p.applyAxisAngle(V(0, 0, 1), 0.75 + r * 0.08); p.y += T * 0.62 - r * 0.05; const tg = V(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(V(0, 0, 1), 0.75); const g = xf(new THREE.TorusGeometry(0.034, 0.01, 3, 6), [0, 0, 0], [0, i & 1 ? PI / 2 : 0, 0], [1, 1.45, 1]); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPY, tg.normalize())); g.translate(p.x, p.y, p.z + 0.012); lk.push(g); }
    Gm.wound = paint(cmerge(lk), rust(8), 30);
    // arms: mail to the elbow, then the shirt's sleeve under a bracer of hide; great gloves
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.upper = sculpt((x, y, z) => S.smin(ua(x, y, z) - 0.02 - 0.003 * Math.sin(y * 60), S.sph(x, y, z, 0, -0.01, 0, 0.09), 0.04), [-0.14, -P.A1 - 0.07, -0.14], [0.14, 0.12, 0.14], 0.0162, rust(3), 5);
    Gm.fore = sculpt((x, y, z) => { let d = fa(x, y, z) - 0.016; d = S.smin(d, S.smax(fa(x, y, z) - 0.026, Math.abs(y + P.A2 * 0.62) - P.A2 * 0.3, 0.006), 0.006); return d; }, [-0.11, -P.A2 - 0.04, -0.11], [0.11, 0.07, 0.11], 0.0149, (x, y, z, nx, ny, nz, o) => hue(y < -P.A2 * 0.3 ? HIDE : [0.3, 0.26, 0.2], 0.25, 16, 9)(x, y, z, nx, ny, nz, o), 7);
    Gm.hand = sculpt((x, y, z) => handFn(P, HAND.grip, [0.9, 0.6])(x, y, z) - 0.004, [-0.08, -0.25, -0.09], [0.11, 0.04, 0.1], 0.0081, hue(HIDE, 0.25, 30, 10), 12);
    Gm.handL = flipX(Gm.hand);
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, false);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.016 - 0.003 * Math.sin(y * 30 + x * 20), [-0.15, -P.L1 - 0.08, -0.15], [0.15, 0.08, 0.15], 0.024, hue(TROU, 0.2, 14, 11), 6);
    Gm.boot = sculpt((x, y, z) => { let d = sh(x, y, z) - 0.022; d = S.smax(d, y + 0.08, 0.01); d = S.smin(d, S.cone(x, y, z, 0, -0.07, 0.005, 0, -0.12, 0.006, 0.075, 0.07), 0.012); d = S.smin(d, S.cap(x, y, z, 0, 0.03, 0, 0, -0.1, 0, 0.07), 0.02); return d; }, [-0.12, -P.L2 - 0.03, -0.12], [0.12, 0.1, 0.12], 0.0162, (x, y, z, nx, ny, nz, o) => hue(y > -0.1 ? TROU : HIDE, 0.25, 16, 12)(x, y, z, nx, ny, nz, o), 7);
    Gm.foot = sculpt((x, y, z) => ft(x, y, z) - 0.015, [-0.08, -P.ank - 0.02, -0.11], [0.08, 0.07, 0.27], 0.0121, hue(HIDE, 0.25, 18, 13), 8);
    // the head under an iron cap: its spectacles over the eyes and a nasal, the face dark behind them
    const hd = headFn(P, { gaunt: 0.3 });
    Gm.head = sculpt(hd, [-0.12, -0.07, -0.14], [0.12, 0.34, 0.15], 0.0125, (x, y, z, nx, ny, nz, o) => { deadSkin([0.42, 0.36, 0.3], 14)(x, y, z, nx, ny, nz, o); if (y > 0.13) { o[0] *= 0.35; o[1] *= 0.33; o[2] *= 0.32; } }, 12);
    const k = P.hd;
    Gm.cap = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.215 * k, -0.016 * k, 0.083 * k, 0.098 * k, 0.106 * k);
      d = S.smax(d, 0.19 * k - y - 0.02 * Math.max(0, z / k - 0.03) * 0, 0.004);
      d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.21 * k, -0.016 * k, 0.088 * k, 0.03, 0.111 * k), Math.abs(y - 0.205 * k) - 0.016, 0.003), 0.004);
      // the spectacles and the nasal
      for (const s of [-1, 1]) d = S.smin(d, S.tor(x, y, z, s * 0.032 * k, 0.178 * k, 0.1 * k, 0, 0.15, 0.99, 0.021 * k, 0.0065), 0.004);
      d = S.smin(d, S.box(x, y, z, 0, 0.16 * k, 0.104 * k, 0.008, 0.042, 0.007, 0.003), 0.004);
      d = S.smin(d, S.box(x, y, z, 0, 0.3 * k, -0.016 * k, 0.012, 0.012, 0.11, 0.004), 0.008);
      return d;
    }, [-0.12, 0.12, -0.14], [0.12, 0.33, 0.16], 0.0105, rust(4), 14);
    return Gm;
  });

  B.jailer = function (root, M) {
    const P = PJ, Gm = jailGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.75 }), mail = mkMat(M, { roughness: 1, metalness: 1 }, 'al_mail'), hide = mkMat(M, { roughness: 0.75 }, 'leather'), cloth = mkMat(M, { roughness: 1 }, 'wool');
    const iron = mkMat(M, { roughness: 0.6, metalness: 0.7 }, 'steel'), brass = mkMat(M, { roughness: 0.4, metalness: 0.85 });
    // (the mail: rings the size of a fingernail, bright iron on the rings, dark in the holes between them)
    if (mail.roughnessMap) mail.metalnessMap = mail.roughnessMap;
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.mail, mail); put(spine, Gm.coif, mail); put(spine, Gm.bib, hide); put(spine, Gm.wound, iron); put(hips, Gm.seat, cloth);
    const ap = joint(hips, 0, 0, 0); put(ap, Gm.apron, hide);
    const skL = joint(hips, 0, 0, 0), skR = joint(hips, 0, 0, 0); put(skL, Gm.skL, mail); put(skR, Gm.skR, mail);
    const keys = joint(hips, 0.25, 0.04, 0.02); put(keys, Gm.keys, brass);
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.upper : flipU(Gm.upper, 'ju'), mail); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'jf'), hide); put(A.hand, A.s < 0 ? Gm.hand : Gm.handL, hide); }
    for (const l of L) { put(l.hip, Gm.thigh, cloth); put(l.kn, Gm.boot, hide); put(l.an, Gm.foot, hide); }
    put(head, Gm.head, skin); put(head, Gm.cap, iron);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.012, 0, 0, 0, 0.008); }
    // the chain he hauls on to drop the cage (it comes down out of the vault into his hands)
    const pull = chainOn(root, iron, 110);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, sway: 0 };
    const fa = { vy: 0, blood: 0x3a1a12 };
    const pole = V(), tg = V(), tg2 = V(), hl = V(), hr = V();
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const far = st.far, near = 1 - far;
      // the shove: the left shoulder down and before him, gathered; driven in; back on his feet
      const gath = near && ph === 1 ? seg(w, 0, 0.85) : 0, drive = near && ph === 2 ? seg(st.sT, 0, 0.1) : 0, rec = near && ph === 3 ? c01(a.atk) : 0;
      const sh = Math.max(gath, drive, rec);
      // the cage: up for the chain (..0.3), a first pull (..0.65), the great haul as it drops (sT 0..0.12), held
      const up = far && ph === 1 ? seg(w, 0, 0.3) : 0, tug = far && ph === 1 ? Math.sin(c01((w - 0.4) / 0.25) * PI) * 0.5 : 0, haul = far && (ph === 2 || ph === 3) ? (ph === 2 ? seg(st.sT, 0, 0.12) : c01(a.atk * 2)) : 0;
      const cg = Math.max(up, haul > 0 ? 1 : 0);
      const lunge = near ? 0.55 * drive * (ph === 2 ? 1 : 0) + 0.55 * rec : 0;
      const sw = gait(wk, 0.75 * mv * (1 - sh) * (1 - cg), 0.09);
      const bob = Math.cos(wk * 2) * 0.02 * mv;
      const hy = hy0 - 0.02 - 0.14 * gath - 0.1 * drive * (1 - rec) - 0.18 * haul - 0.06 * tug + bob - fl * 0.03 + Math.sin(t * 1.1) * 0.005;
      hips.position.set(0, hy, lunge);
      hips.rotation.set(0, Math.sin(wk) * 0.06 * mv - 0.5 * sh, Math.sin(wk) * 0.04 * mv);
      spine.rotation.set(0.08 + 0.04 * mv + 0.38 * gath + 0.25 * drive - 0.18 * up + 0.3 * haul + 0.15 * tug - fl * 0.25, -0.3 * sh + Math.sin(wk) * 0.05 * mv, -0.12 * sh);
      head.rotation.set(-0.06 - 0.3 * gath - 0.15 * drive - 0.15 * up + 0.4 * up * (1 - haul) - 0.25 * haul * 0 + fl * 0.3, 0.5 * sh + Math.sin(t * 0.37) * 0.25 * (1 - mv) * (1 - sh) * (1 - cg), 0.1 * sh);
      const wide = Math.max(sh, cg * 0.7);
      step(L[0], P, hy, sw[0] - 0.3 * sh + 0.05 * cg - 0.1 * haul, sw[1], sw[2] + 0.2 * sh, -0.06 * wide);
      step(L[1], P, hy, sw[3] + 0.32 * sh - 0.05 * cg, sw[4], sw[5], 0.08 * wide);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      skL.rotation.set(lt * 0.45, 0, 0.02); skR.rotation.set(rt * 0.45, 0, -0.02); ap.rotation.set(Math.min(lt, rt) * 0.75, 0, 0);
      keys.rotation.set(Math.sin(wk * 2) * 0.2 * mv + Math.sin(t * 2) * 0.03 + 0.3 * drive, 0, -0.08);
      const R = arms[0], Lf = arms[1];
      if (cg > 0) {
        // both hands up on the chain over his head, then hauled down to the breast
        const yy = lerp(T * 0.3, T + 0.42, up) - tug * 0.18 - haul * 0.5, zz = lerp(0.2, 0.22, up);
        reach(Lf, P, 0.03, yy + 0.09, zz, pole.set(0.8, -0.2, -0.3), _w.set(0, 1, 0), 0);
        reach(R, P, -0.03, yy - 0.06, zz, pole.set(-0.8, -0.2, -0.3), _w.set(0, 1, 0), 0);
        // the chain: down out of the vault through his hands, its end hanging below them
        settle(root); inRoot(root, Lf.hand, 0.0, -P.gripY, 0, hl); inRoot(root, R.hand, 0.0, -P.gripY, 0, hr);
        PTS[0].copy(hl).setY(hl.y + 5.5); PTS[1].copy(hl); PTS[2].copy(hr); PTS[3].copy(hr).setY(Math.max(0.02, hr.y - 0.5)); PTS[3].z += 0.05;
        endChain(pull, layChain(pull, PTS, 4, 0));
      } else {
        endChain(pull, 0);
        // hanging, heavy; tucked in for the shove, the left fist braced at the breast and the right drawn back
        hangAt(J, Lf, 0.58, tg); tg.x += 0.06; tg.z += -Math.sin(wk) * 0.12 * mv;
        hangAt(J, R, 0.58, tg2); tg2.x -= 0.06; tg2.z += Math.sin(wk) * 0.12 * mv;
        if (sh > 0) { tg.lerp(_a.set(-0.02, T * 0.6, 0.24 + 0.08 * drive), sh); tg2.lerp(_b.set(-0.12, T * 0.38, 0.22 + 0.05 * drive), sh); }
        reach(Lf, P, tg.x, tg.y, tg.z, pole.set(lerp(0.6, 0.6, sh), lerp(-0.2, -0.8, sh), lerp(-0.8, -0.1, sh)), null, 0.3);
        reach(R, P, tg2.x, tg2.y, tg2.z, pole.set(lerp(-0.6, -0.6, sh), lerp(-0.2, -0.8, sh), lerp(-0.8, -0.1, sh)), null, -0.3);
      }
    }
    function die(k) {
      // down on his knees, then forward on his face like a felled tree
      const k1 = seg(k, 0, 0.35), k2 = seg(k, 0.3, 0.85);
      root.rotation.set(k2 * PI * 0.48, 0, 0); root.position.set(0, k2 * 0.22, k2 * 0.3);
      const hy = lerp(hy0, hy0 - 0.48, k1) + 0.45 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.08, 0.3, k1) * (1 - k2), 0, 0); head.rotation.set(0.3 * k1 * (1 - k2) - 0.3 * k2, -0.8 * k2, 0);
      step(L[0], P, hy, -0.15 * k1, 0, 0.4 * k1, 0); step(L[1], P, hy, -0.1 * k1, 0, 0.4 * k1, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.85; l.kn.rotation.x *= 1 - k2 * 0.8; }
      for (const A of arms) { A.sh.rotation.set(-0.3 * k1 - 0.3 * k2, 0, A.s * (0.15 + 0.25 * k2)); A.el.rotation.set(-0.4 * k1, 0, 0); A.hand.rotation.set(0, 0, 0); }
      endChain(pull, 0); ap.rotation.set(0, 0, 0); skL.rotation.set(0, 0, 0); skR.rotation.set(0, 0, 0);
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.33, r: 0.5, fa, core: { r: 0.25, o: V(0, hy0 + 0.3, 0) },
      hits: [{ n: head, r: 0.125, part: 'head', o: V(0, 0.2, 0.0) }, { n: spine, r: 0.27, part: 'body', o: V(0, T * 0.52, 0.01) }, { n: hips, r: 0.23, part: 'body', o: V(0, -0.08, 0) }],
      orn: { head, back: spine, backZ: [-0.2, -0.2], backY: T * 0.6 },
      mats: [mail, hide],
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        pose(a, dt, phase(st, a, dt, 0.8, nearPlayer(root, 3.2)));
      },
      die(e) { die(c01(e.deathT / 1.0)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 囚人
  X.PLANCOL.convict = { skin: '#6e665a', sec: '#3a3228', rough: 0.85, blood: 0x4a2a1a, tex: 'skin' };
  const PC = { hipY: 0.875, hipX: 0.084, L1: 0.41, L2: 0.395, ank: 0.07, spY: 0.095, T: 0.45, shX: 0.165, A1: 0.3, A2: 0.255, g: 0.8, gn: 0.78, hs: 1.02, hd: 0.98, gripY: 0.088 };
  const SACK = [0.4, 0.36, 0.29], CSKIN = [0.55, 0.5, 0.43], BALLR = 0.25;
  const convictGeo = () => gk('convict', () => {
    const P = PC, S = SS(), Gm = {}, T = P.T;
    const trunk = trunkFn(P);
    Gm.trunk = sculpt(trunk, [-0.24, -0.12, -0.16], [0.24, T + 0.08, 0.17], 0.0149, deadSkin(CSKIN, 1), 9);
    // the tunic of sacking: no sleeves left to speak of, holed, a rope for a belt
    Gm.tunic = sculpt((x, y, z) => {
      let d = trunk(x, y, z) - 0.016 - 0.003 * Math.sin(Math.atan2(x, z) * 8 + y * 16);
      d = S.smax(d, -S.cone(x, y, z, 0, T * 0.85, 0.01, 0, T + 0.1, 0.01, 0.07, 0.11), 0.01);
      for (const s of [-1, 1]) d = S.smax(d, -S.ell(x, y, z, s * P.shX * 1.12, T * 0.78, 0, 0.06, 0.09, 0.09), 0.01);
      d = S.smax(d, (fbm(x * 14 + 9, y * 14, z * 14) - 0.68) * 0.05, 0.004);
      d = S.smin(d, S.tor(x, y, z, 0, 0.04, 0.0, 0, 1, 0, P.shX * 0.78 + 0.03, 0.011), 0.006);
      return d;
    }, [-0.25, -0.1, -0.17], [0.25, T + 0.08, 0.18], 0.0138, (x, y, z, nx, ny, nz, o) => { hue(SACK, 0.25, 14, 2, (x2, y2, z2, n) => (n - 0.6) * 2)(x, y, z, nx, ny, nz, o); if (Math.abs(y - 0.04) < 0.014) { o[0] = 0.3; o[1] = 0.25; o[2] = 0.17; } }, 6);
    Gm.seat = sculpt((x, y, z) => pelvisFn(P)(x, y, z) - 0.018, [-0.22, -0.18, -0.18], [0.22, 0.2, 0.18], 0.0149, hue(SACK, 0.25, 14, 3), 6);
    const rag = (a0, a1, seed) => paint(sheet((u, v, o) => { const a = lerp(a0, a1, u), cut = 0.7 + 0.3 * vn(u * 6 + seed, seed, 5), vv = v * cut, r = lerp(0.155, 0.19, vv) + 0.01 * Math.sin(a * 7 + seed) * vv; o[0] = Math.sin(a) * r * 1.1; o[1] = lerp(0.1, -0.26, vv); o[2] = Math.cos(a) * r * 0.9; }, 8, 4, 0.009), hue(SACK, 0.25, 16, seed, (x, y, z, n) => (n - 0.6) * 2 - y), 6);
    Gm.ragFR = rag(-0.05, -1.6, 1); Gm.ragFL = rag(1.6, 0.05, 2); Gm.ragBR = rag(-1.55, -3.1, 3); Gm.ragBL = rag(3.1, 1.55, 4);
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.upper = sculpt((x, y, z) => S.smin(ua(x, y, z), S.smax(ua(x, y, z) - 0.014, y + 0.09 + 0.02 * Math.sin(Math.atan2(x, z) * 3), 0.006), 0.004), [-0.1, -P.A1 - 0.06, -0.1], [0.1, 0.1, 0.1], 0.0115, (x, y, z, nx, ny, nz, o) => (y > -0.085 ? hue(SACK, 0.25, 14, 4) : deadSkin(CSKIN, 4))(x, y, z, nx, ny, nz, o), 8);
    Gm.fore = sculpt(fa, [-0.08, -P.A2 - 0.03, -0.08], [0.08, 0.06, 0.08], 0.0103, deadSkin(CSKIN, 5), 9);
    Gm.cuff = paint(cmerge([xf(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 10, 1, true), [0, -P.A2 + 0.03, 0]), xf(new THREE.TorusGeometry(0.042, 0.006, 4, 10), [0, -P.A2 + 0.008, 0], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.042, 0.006, 4, 10), [0, -P.A2 + 0.052, 0], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.016, 0.006, 4, 8), [0.045, -P.A2 + 0.03, 0], [0, 0, 0], [1, 1.4, 1]), xf(new THREE.TorusGeometry(0.016, 0.006, 4, 8), [0.05, -P.A2 + 0.0, 0.0], [0, PI / 2, 0.3], [1, 1.4, 1])]), hue([0.18, 0.17, 0.16], 0.4, 40, 6), 20);
    Gm.hand = sculpt(handFn(P, HAND.grip, [0.9, 0.6]), [-0.06, -0.2, -0.07], [0.09, 0.03, 0.08], 0.0063, deadSkin(CSKIN, 7), 16);
    Gm.handL = flipX(Gm.hand);
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, true);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.013 - 0.002 * Math.sin(y * 40 + x * 30), [-0.11, -P.L1 - 0.07, -0.11], [0.11, 0.07, 0.11], 0.0138, hue(SACK, 0.25, 14, 8, (x, y, z, n) => (n - 0.6) * 2), 6);
    Gm.shin = sculpt((x, y, z) => S.smin(sh(x, y, z), S.smax(sh(x, y, z) - 0.013, -P.L2 * 0.45 - y + 0.02 * Math.sin(Math.atan2(x, z) * 4), 0.005), 0.004), [-0.08, -P.L2 - 0.04, -0.09], [0.08, 0.06, 0.08], 0.0115, (x, y, z, nx, ny, nz, o) => { if (y > -P.L2 * 0.45) hue(SACK, 0.25, 14, 9)(x, y, z, nx, ny, nz, o); else { deadSkin(CSKIN, 9)(x, y, z, nx, ny, nz, o); const d = c01((-y - P.L2 * 0.5) * 5) * 0.6; o[0] = lerp(o[0], MUD[0], d); o[1] = lerp(o[1], MUD[1], d); o[2] = lerp(o[2], MUD[2], d); } }, 8);
    Gm.foot = sculpt(ft, [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.06, 0.22], 0.0075, (x, y, z, nx, ny, nz, o) => { deadSkin(CSKIN, 10)(x, y, z, nx, ny, nz, o); o[0] = lerp(o[0], MUD[0], 0.55); o[1] = lerp(o[1], MUD[1], 0.55); o[2] = lerp(o[2], MUD[2], 0.55); }, 10);
    // the shackle on the left ankle, its eye behind
    Gm.shackle = paint(cmerge([xf(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12, 1, true), [0, -0.012, 0]), xf(new THREE.TorusGeometry(0.05, 0.007, 4, 12), [0, 0.008, 0], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.05, 0.007, 4, 12), [0, -0.032, 0], [PI / 2, 0, 0]), xf(new THREE.TorusGeometry(0.016, 0.006, 4, 8), [0, -0.012, -0.062], [0, PI / 2, 0], [1, 1.3, 1])]), hue([0.17, 0.16, 0.15], 0.4, 40, 11), 20);
    const hd = headFn(P, { gaunt: 0.9 });
    Gm.head = sculpt(hd, [-0.1, -0.06, -0.13], [0.1, 0.3, 0.14], 0.0075, (x, y, z, nx, ny, nz, o) => {
      deadSkin(CSKIN, 11)(x, y, z, nx, ny, nz, o);
      const scalp = y > 0.205 || (y > 0.15 && z < -0.03), beard = y < 0.14 && z > 0.0 && y > 0.06;
      if (scalp || beard) { const s = 0.55 + 0.25 * vn(x * 400, y * 400, z * 400); o[0] *= s; o[1] *= s; o[2] *= s * 0.95; }
      if (Math.abs(Math.abs(x) - 0.031) < 0.02 && Math.abs(y - 0.174) < 0.016 && z > 0.07) { o[0] *= 0.45; o[1] *= 0.42; o[2] *= 0.42; }
    }, 12);
    return Gm;
  });
  // the ball: cast iron, pitted, an eye on it for the chain
  const ballGeo = () => gk('ball', () => sculpt((x, y, z) => { let d = Math.hypot(x, y, z) - BALLR + 0.004 * fbm(x * 30, y * 30, z * 30); d += Math.max(0, vn(x * 40, y * 40, z * 40) - 0.74) * 0.04; return S_().smin(d, S_().tor(x, y, z, 0, BALLR + 0.02, 0, 0, 0, 1, 0.03, 0.01), 0.008); }, [-0.28, -0.28, -0.28], [0.28, 0.33, 0.28], 0.019, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 12, y * 12, z * 12), r = c01((vn(x * 7 + 3, y * 7, z * 7) - 0.55) * 3); o[0] = lerp(0.15 + 0.06 * n, 0.3, r); o[1] = lerp(0.145 + 0.05 * n, 0.18, r); o[2] = lerp(0.14 + 0.05 * n, 0.11, r); }, 10));
  const S_ = () => SS();
  // (a prisoner throwing his ball is found by the ball's flight: fieldfoes_a.js's 'bl' is laid from his feet)
  const THROWERS = new Map();

  B.convict = function (root, M) {
    const P = PC, Gm = convictGeo(), J = skeleton(root, P), T = P.T, hy0 = P.hipY;
    const skin = coat(M.skin, 'skin', { roughness: 0.7 }), sack = mkMat(M, { roughness: 1 }, 'weave'), iron = mkMat(M, { roughness: 0.65, metalness: 0.6 }, 'steel');
    const { hips, spine, head, arms, L } = J;
    put(spine, Gm.trunk, skin); put(spine, Gm.tunic, sack); put(hips, Gm.seat, sack);
    const sk = {}; for (const k of ['FR', 'FL', 'BR', 'BL']) { sk[k] = joint(hips, 0, 0, 0); put(sk[k], Gm['rag' + k], sack); }
    for (const A of arms) { put(A.sh, A.s < 0 ? Gm.upper : flipU(Gm.upper, 'cu'), skin); put(A.el, A.s < 0 ? Gm.fore : flipU(Gm.fore, 'cf'), skin); put(A.el, Gm.cuff, iron); put(A.hand, A.s < 0 ? Gm.hand : Gm.handL, skin); }
    for (const l of L) { put(l.hip, Gm.thigh, sack); put(l.kn, Gm.shin, skin); put(l.an, Gm.foot, skin); }
    put(L[1].an, Gm.shackle, iron, 0, -0.005, 0);
    put(head, Gm.head, skin);
    for (const s of [-1, 1]) { const e = EYE(P.hd); put(head, eyeGeo(), M.eye, s * e[0], e[1], e[2] - 0.006, 0, 0, 0, 0.008); }
    const ball = joint(root, 0.3, BALLR, -0.8); put(ball, ballGeo(), iron);
    const chain = chainOn(root, iron, 200);
    const st = { pw: 0, pk: 0, far: 1, sT: 0, rT: 9, bx: 0.3, bz: -0.8, fxT: -9, fxB: V(), fx: false, back: 1, spin: 0 };
    const fa = { vy: 0, blood: 0x3a1a12 };
    const pole = V(), tg = V(), tg2 = V(), an = V(), hl = V(), hr = V(), bp = V(), hm = V();
    let model = null;
    function pose(a, dt, ph) {
      const t = a.t || 0, mv = a.mv || 0, fl = a.flinch || 0, w = a.wind || 0, wk = a.walk || 0;
      const far = st.far, near = 1 - far;
      // the ball: down for the chain (..0.25), up and whirled over the head (..1), let go (sT 0); the arms out after it, hauling in
      // hand over hand (sT 0.95..1.3)
      const grab = far && ph === 1 ? seg(w, 0, 0.25) : 0, whirl = far && ph === 1 ? seg(w, 0.2, 0.45) : 0, thrown = far && (ph === 2 || ph === 3) ? 1 : 0;
      const reel = far && ph === 2 ? c01((st.sT - 0.95) / 0.35) : far && ph === 3 ? 1 : 0;
      // the sweep: crouched on the chain by his foot, wound up the other way; round once with the ball out low (sT 0..0.3)
      const coil = near && ph === 1 ? seg(w, 0, 0.9) : 0, spinK = near && ph === 2 ? c01(st.sT / 0.3) : near && ph === 3 ? 1 : 0, sweepOn = near && (ph === 2 || ph === 3) ? 1 : 0;
      const busy = Math.max(grab, whirl, thrown, coil, sweepOn);
      const sw = gait(wk, 0.5 * mv * (1 - busy), 0.08, 0.6);
      const bob = Math.cos(wk * 2) * 0.02 * mv;
      const hy = hy0 - 0.03 - 0.18 * grab * (1 - whirl) - 0.04 * whirl - 0.16 * coil - 0.1 * sweepOn * (1 - c01(st.sT * 2 - 0.6)) - 0.06 * thrown + bob - fl * 0.03 + Math.sin(t * 1.2) * 0.005;
      hips.position.set(0, hy, 0);
      // (the spin: the whole of him once round, the ball out at the chain's length)
      const spin = sweepOn ? sm(spinK) * PI * 2 : 0;
      root.rotation.set(0, spin, 0);
      hips.rotation.set(0, Math.sin(wk) * 0.07 * mv + 0.7 * coil * (1 - sweepOn) - 0.25 * whirl, Math.sin(wk) * 0.06 * mv);
      spine.rotation.set(0.14 + 0.05 * mv + 0.45 * grab * (1 - whirl) - 0.15 * whirl + 0.3 * coil + 0.25 * thrown * (1 - reel) - 0.25 * reel - fl * 0.35, 0.4 * coil * (1 - sweepOn) + Math.sin(t * 9) * 0.06 * whirl * (ph === 1 ? 1 : 0), 0);
      head.rotation.set(-0.1 - 0.3 * grab * (1 - whirl) - 0.1 * coil + fl * 0.3 + Math.sin(t * 0.8) * 0.05 * (1 - mv), -0.7 * coil * (1 - sweepOn) + Math.sin(t * 0.4) * 0.3 * (1 - mv) * (1 - busy), 0);
      const wide = Math.max(grab, whirl, coil, sweepOn, thrown);
      step(L[0], P, hy, sw[0] - 0.18 * wide, sw[1], sw[2], -0.06 * wide);
      step(L[1], P, hy, sw[3] + 0.2 * wide, sw[4], sw[5], 0.07 * wide);
      const lt = L[1].hip.rotation.x, rt = L[0].hip.rotation.x;
      sk.FL.rotation.set(Math.min(0, lt) * 0.9, 0, 0.03); sk.FR.rotation.set(Math.min(0, rt) * 0.9, 0, -0.03);
      sk.BL.rotation.set(Math.max(0, lt) * 0.7, 0, 0.03); sk.BR.rotation.set(Math.max(0, rt) * 0.7, 0, -0.03);
      const R = arms[0], Lf = arms[1];
      // where the ball is (the root's space): behind on the floor, dragged; out on the chain
      let bx = 0.3, by = BALLR, bz = -0.75 - 0.15 * mv;
      if (grab > 0 && whirl <= 0) { bx = lerp(bx, 0.25, grab); bz = lerp(bz, -0.55, grab); }
      if (whirl > 0) { const th = Math.max(0, w - 0.25) * 12, r = 1.05 * whirl; bx = lerp(0.25, Math.cos(th) * r, whirl); bz = lerp(-0.55, Math.sin(th) * r, whirl); by = lerp(BALLR, hy + 0.75 + 0.25 * Math.sin(th), whirl); }
      if (coil > 0 && !sweepOn) { const th = -PI / 2 - coil * 1.2; bx = lerp(0.3, Math.cos(th) * 1.6, coil); bz = lerp(-0.75, Math.sin(th) * 1.6, coil); by = BALLR + 0.05 * coil; }
      if (sweepOn) { const th = -PI / 2 - 1.2 + spinK * 0.4, r = lerp(1.6, 2.55, c01(spinK * 4)) * (ph === 3 ? lerp(0.45, 1, c01(a.atk)) : 1); bx = Math.cos(th) * r; bz = Math.sin(th) * r; by = BALLR + 0.12 * (ph === 2 ? 1 : 0); }
      st.bx = bx; st.bz = bz;
      ball.position.set(bx, by, bz);
      // its own flight belongs to the strike (fieldfoes_a.js): hidden while that ball is out
      const out = thrown && G.game && st.fxT > (G.game.time || 0) - 0.08;
      ball.visible = !(thrown && (out || st.sT < 0.3 || ph === 3 && !out && a.atk > 0.6));
      // the hands: hanging (the left dragged a little by the chain); on the chain low; up whirling; out after the throw; reeling
      hangAt(J, Lf, 0.55, tg); tg.x += 0.04; tg.z -= Math.sin(wk) * 0.1 * mv;
      hangAt(J, R, 0.55, tg2); tg2.x -= 0.04; tg2.z += Math.sin(wk) * 0.1 * mv;
      if (grab > 0 || coil > 0) { const k = Math.max(grab * (1 - whirl), coil); _a.set(0.18, 0.28, 0.18); toSpine(J, _a); _b.set(0.08, 0.32, 0.28); toSpine(J, _b); tg.lerp(_a, k); tg2.lerp(_b, k); }
      if (whirl > 0) { const th = Math.max(0, w - 0.25) * 12; _a.set(Math.cos(th) * 0.12, T + 0.32, 0.05 + Math.sin(th) * 0.12); tg.lerp(_a, whirl); tg2.lerp(_a, whirl); tg2.y -= 0.08 * whirl; }
      if (sweepOn) { _a.set(Math.cos(-PI / 2 - 1.2 + spinK * 0.4) * 0.6, 0.55, Math.sin(-PI / 2 - 1.2 + spinK * 0.4) * 0.6); toSpine(J, _a); tg.lerp(_a, 0.9); tg2.lerp(_a, 0.9); tg2.y += 0.04; }
      if (thrown) {
        const s0 = ph === 2 ? st.sT : 2, ex = 1 - c01((s0 - 0.6) * 3);
        _a.set(0.02, T * 0.5, 0.55); tg.lerp(_a, ex); tg2.lerp(_a, ex); tg2.y -= 0.06 * ex;
        if (reel > 0 && reel < 1) { const c = Math.sin(reel * PI * 4); tg.lerp(_a.set(0.06, T * 0.4 + 0.08 * c, 0.45 - 0.25 * c), 0.9); tg2.lerp(_b.set(-0.06, T * 0.4 - 0.08 * c, 0.45 + 0.25 * c - 0.25), 0.9); }
      }
      reach(Lf, P, tg.x, tg.y, tg.z, pole.set(0.6, -0.2, -0.8), null, 0.2);
      reach(R, P, tg2.x, tg2.y, tg2.z, pole.set(-0.6, -0.2, -0.8), null, -0.2);
      // the chain: from the shackle, through the hands when they hold it, to the ball (or to the ball in flight)
      settle(root);
      inRoot(root, L[1].an, 0, -0.012, -0.065, an);
      const holds = grab > 0.5 || whirl > 0 || coil > 0.4 || sweepOn || thrown;
      let n = 0;
      PTS[n++].copy(an); PTS[n++].set(an.x + 0.02, 0.015, an.z - 0.12);
      if (holds) {
        inRoot(root, Lf.hand, 0, -P.gripY, 0, hl); inRoot(root, R.hand, 0, -P.gripY, 0, hr); hm.copy(hl).lerp(hr, 0.5);
        n = sag(PTS[1], hm, 0.0, 0.015, PTS, 1, 6);
        if (thrown && st.fx) bp.copy(st.fxB); else bp.set(bx, by + BALLR + 0.03, bz);
        n = sag(hm, bp, thrown ? (st.fx ? 0.25 : 0) : whirl > 0 || sweepOn ? 0.02 : 0.2, 0.015, PTS, n, 8);
      } else {
        bp.set(bx, by + BALLR + 0.02, bz);
        n = sag(PTS[1], _a.set(bx * 0.7, 0.015, bz * 0.7), 0.0, 0.015, PTS, 1, 3);
        n = sag(_a, bp, 0.0, 0.015, PTS, n, 4);
      }
      endChain(chain, layChain(chain, PTS, n, 0));
      if (thrown && ph === 2 && G.game) THROWERS.set(model, G.game.time || 0);
    }
    function die(k) {
      // over forward on his face, the chain still on his foot
      const k1 = seg(k, 0, 0.3), k2 = seg(k, 0.15, 0.75);
      root.rotation.set(k2 * PI * 0.47, 0, -k2 * 0.1); root.position.set(0, k2 * 0.11, k2 * 0.25);
      const hy = lerp(hy0, hy0 - 0.3, k1) + 0.28 * k2;
      hips.position.set(0, hy, 0); hips.rotation.set(0, 0, 0);
      spine.rotation.set(lerp(0.14, 0.5, k1) * (1 - k2), 0, 0); head.rotation.set(-0.3 * k2, 0.9 * k2, 0);
      step(L[0], P, hy, 0.1 * k1, 0, 0.2, 0); step(L[1], P, hy, -0.15 * k1, 0, 0.2, 0);
      if (k2 > 0) for (const l of L) { l.hip.rotation.x *= 1 - k2 * 0.85; l.kn.rotation.x *= 1 - k2 * 0.7; }
      for (const A of arms) { A.sh.rotation.set(-0.8 * k1 - 1.8 * k2, 0, A.s * (0.2 + 0.5 * k2)); A.el.rotation.set(-0.6 * k1 + 0.4 * k2, 0, 0); A.hand.rotation.set(0, 0, 0); }
      ball.visible = true; unturned(root, st.bx, BALLR, st.bz, bp); ball.position.copy(bp); ball.rotation.copy(root.rotation); ball.rotation.x = -ball.rotation.x;
      settle(root); inRoot(root, L[1].an, 0, -0.012, -0.065, an); unturned(root, st.bx, BALLR * 1.95, st.bz, bp);
      endChain(chain, layChain(chain, PTS, sag(an, bp, 0.15, -9, PTS, 0, 8), 0));
    }
    model = {
      J, h: hy0 + P.spY + T + 0.28, r: 0.42, fa, core: { r: 0.19, o: V(0, hy0 + 0.22, 0) },
      hits: [{ n: head, r: 0.105, part: 'head', o: V(0, 0.17, 0.01) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.5, 0) }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.07, 0) }],
      orn: { head, back: spine, backZ: [-0.13, -0.13], backY: T * 0.55 },
      mats: [sack],
      // (fieldfoes_a.js's ball in flight, each frame: where it is; the chain then runs to it)
      ballAt(p) { st.fxT = G.game ? G.game.time || 0 : 0; root.updateWorldMatrix(true, false); _wm.copy(root.matrixWorld).invert(); st.fxB.copy(p).setY(p.y + BALLR).applyMatrix4(_wm); st.fx = true; },
      animate(a) {
        const dt = clock(st, a.t || 0);
        root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
        const ph = phase(st, a, dt, 0.75, nearPlayer(root, 3.4));
        if (ph !== 2 && ph !== 3) st.fx = false;
        pose(a, dt, ph);
      },
      die(e) { die(c01(e.deathT / 0.9)); },
    };
    return model;
  };

  // ---------------------------------------------------------------- what the strikes show (fieldfoes_a.js): the lantern, the ball and the cage made to match
  const FXM = {};
  const fxMat = (k) => FXM[k] || (FXM[k] = k === 'glow' ? new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa050, emissiveIntensity: 2.4, vertexColors: true }) : coat(new THREE.MeshStandardMaterial({ roughness: 0.6 }), 'steel', { metalness: 0.65, roughness: 0.6 }));
  // the cage: a round cage of flat bars on three bands, a domed top on six straps to a ring and its chain up into the vault, the bars'
  // feet sharpened to points; made for a radius of 1 and a height of 2.2 (fieldfoes_a.js scales it out to JAIL.R across)
  const CAGE_R = 1.5;
  const cageGeo = () => gk('cage', () => {
    const k = 1 / CAGE_R, parts = [], N = 14;
    for (let i = 0; i < N; i++) {
      const a = i / N * PI * 2, c = Math.cos(a), s = Math.sin(a);
      const bar = xf(new THREE.BoxGeometry(0.05 * k, 2.32, 0.014 * k), [c, 1.14, s], [0, -a + PI / 2, 0]); parts.push(bar);
      parts.push(xf(new THREE.ConeGeometry(0.03 * k, 0.16, 4), [c, -0.06, s], [PI, a, 0]));
      for (const y of [0.18, 1.12, 2.12]) parts.push(xf(new THREE.SphereGeometry(0.012, 4, 3), [c * 1.025, y, s * 1.025], null, [k, 1, k]));
    }
    const band = (y, h) => GX().Geo.lathe([[0.985, y - h], [1.022, y - h], [1.022, y + h], [0.985, y + h], [0.985, y - h]], 28);
    parts.push(band(0.18, 0.035), band(1.12, 0.03), band(2.12, 0.035));
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, pts = []; for (let j = 0; j <= 6; j++) { const u = j / 6, r = Math.cos(u * PI / 2), y = 2.14 + Math.sin(u * PI / 2) * 0.5; pts.push(V(Math.cos(a) * Math.max(r, 0.06), y, Math.sin(a) * Math.max(r, 0.06))); } parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.02, 4, false)); }
    parts.push(xf(new THREE.TorusGeometry(0.08, 0.02, 5, 12), [0, 2.66, 0], [PI / 2, 0, 0], [k, 1, k]), xf(new THREE.TorusGeometry(0.06, 0.016, 4, 10), [0, 2.74, 0], [0, 0, 0], [k, 1, k]));
    for (let i = 0; i < 26; i++) parts.push(xf(new THREE.TorusGeometry(0.03, 0.009, 4, 8), [0, 2.82 + i * 0.065, 0], [0, i & 1 ? PI / 2 : 0, 0], [k, 1.45, k]));
    return paint(cmerge(parts), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 6, y * 6, z * 6), r = c01((vn(x * 5 + 2, y * 5, z * 5) - 0.5) * 2.5); o[0] = lerp(0.2 + 0.06 * n, 0.32, r); o[1] = lerp(0.19 + 0.05 * n, 0.19, r); o[2] = lerp(0.18 + 0.05 * n, 0.12, r); }, 4);
  });
  const FA = G.FieldFoesA;
  if (FA && FA.BUILD && FA.TICK) {
    const BD = FA.BUILD, TK = FA.TICK, b0 = { ln: BD.ln, cg: BD.cg, bl: BD.bl };
    const ok = () => G.GFX && G.GFX.S && G.GFX.Geo;
    BD.ln = function () { if (!ok()) return b0.ln(); try { const g = new THREE.Group(), LG = lanternGeo(), q = joint(g, 0, 0.2, 0); put(q, LG.iron, fxMat('iron')); if (LG.glass) put(q, LG.glass, fxMat('glow')); put(q, LG.flame, fxMat('glow')); return g; } catch (e) { return b0.ln(); } };
    BD.cg = function () { if (!ok()) return b0.cg(); try { const g = new THREE.Group(); put(g, cageGeo(), fxMat('iron')); return g; } catch (e) { return b0.cg(); } };
    BD.bl = function () {
      if (!ok()) return b0.bl();
      try { const g = b0.bl(), B0 = g.userData.ball; B0.geometry = ballGeo(); B0.material = fxMat('iron'); return g; } catch (e) { return b0.bl(); }
    };
    // the ball in flight: the prisoner who threw it (the one standing where it was thrown from) lays his chain to it
    // the lantern in flight: its light thrown about the ground under it as it turns over, a trail of oily smoke and a spark or two
    const tl = TK.ln;
    if (tl) TK.ln = function (o) {
      const r = tl(o);
      if (r && o.t < o.T) {
        const p = o.g.position, R = Math.random;
        if (!(o.lt > o.t - 0.12)) { o.lt = o.t; G.fx.flash(p, 0xffa050, 5, 0.14, 7); }
        if (R() < 0.6) G.fx.smoke(p, 1, 0.3, 0x4a4036, 0.5, 0.9);
        if (R() < 0.25) G.fx.sparks(p.clone(), null, 1, 0xffb060, 1.5);
      } else o.lt = -1;
      return r;
    };
    const tb = TK.bl;
    TK.bl = function (o) {
      const r = tb(o), now = G.game ? G.game.time || 0 : 0;
      if (o.ownKey !== o.a) { o.ownKey = o.a; o.own = null; let best = 1.2; for (const [m, t] of THROWERS) { if (now - t > 1.0) { THROWERS.delete(m); continue; } const g = m.group; if (!g) continue; const d = Math.hypot(g.position.x - o.h.x, g.position.z - o.h.z); if (d < best) { best = d; o.own = m; } } }
      const L0 = o.g.userData.link;
      if (o.own && o.own.ballAt && r) { o.own.ballAt(o.g.userData.ball.position); if (L0) L0.visible = false; } else if (L0) L0.visible = true;
      return r;
    };
  }

  // ---------------------------------------------------------------- who wears which (they keep their plan: the skills a foe may be given,
  // and the rest keyed on it, stay as they were; only the body is its own). fieldbody_a.js builds a body by its look
  const LOOK = { ff_ghoul: 'ghoulv', ff_robber: 'digger', ff_jailer: 'jailer', ff_prisoner: 'convict' };
  // (the frame and the ways of making it, for the bodies of fieldbody_d.js)
  X.HB = { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, damp, hue, deadSkin, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, HAND, handFn, headFn, EYE, eyeGeo, flipU, reach, step, gait, toSpine, hangAt, dirToSpine, phase, nearPlayer, chainOn, layChain, endChain, sag, inRoot, settle };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
})();
